// Big poster whiteboard: draw, notes, stickers, eraser, undo/redo, fact check, explain, saving + reloading, sync, phone.
const { chromium } = require('playwright');
const path = require('path');
const T = __dirname;
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
function sheet(n, name) {
  const col = (j) => '<div class="col"><h2>Part ' + n + '.' + j + ' question?</h2><p>Opening rule for part ' + j + ' of ' + name + '.</p>' +
    '<h3 class="t">Sub-point ' + j + '</h3><ul><li><b class="c">Madeup v Example ' + n + '</b> <span class="y">[2001]</span>: a made-up holding about widgets.</li>' +
    '<li>Second line about <b class="c">Pretend Ltd v Nobody</b>.</li></ul><h3 class="t">Another bit ' + j + '</h3><p>More words here.</p></div>';
  return '<div class="fit"><div class="sheet"><header class="mast"><h1>' + name + '</h1><div class="sub">Made-up subtitle</div></header>' +
    '<div class="cols" style="display:grid;grid-template-columns:1fr 1fr 1fr">' + col(1) + col(2) + col(3) + '</div><div class="foot"><span class="k">REMEMBER</span><span>Made-up reminder ' + n + '.</span></div></div></div>';
}
const HTML = '<!doctype html><html><head><title>Made-up sheet</title><style>.sheet{width:297mm;height:210mm;padding:7mm;box-sizing:border-box;background:#fff;overflow:hidden}</style></head><body>' +
  sheet(1, 'MADE-UP ONE') + sheet(2, 'MADE-UP TWO') + sheet(3, 'MADE-UP THREE') + '</body></html>';
const DOC = { id: 'cs-test', title: 'Made-up cheat sheet', module: 'tort', pages: 3, updatedAt: '2026-01-01T00:00:00Z', html: HTML };
const PFX = 'bpboard/cs-test/items/';

(async () => {
  const b = await chromium.launch();
  for (const tag of ['laptop', 'phone']) {
    const phone = tag === 'phone';
    const ctx = await b.newContext(phone ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1360, height: 900 } });
    await ctx.route(/cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net|fonts\.g/, r => r.abort());
    await ctx.addInitScript({ path: path.join(T, 'sample_seed.js') });
    await ctx.addInitScript({ path: path.join(T, 'mockclaude.js') });
    const page = await ctx.newPage(); const errs = [];
    page.on('pageerror', e => errs.push(e.message));
    await page.goto('file://' + path.join(T, 'online_wrapped.html'));
    await page.evaluate(() => { sessionStorage.removeItem('__mockdb'); });
    await page.reload();
    await page.waitForFunction(() => document.querySelector('#statTotal').textContent !== '0');
    await page.evaluate(async (d) => { const db = await window.claude.use('db'); await db.collection('cheatsheet').doc(d.id).set(d); }, DOC);
    await page.evaluate(() => document.querySelector('#rnBtn').click());
    await page.waitForSelector('#rnBody [data-rn="chbig"]', { timeout: 5000 });
    const open = async () => {
      await page.evaluate(() => document.querySelector('#rnBody [data-rn="chbig"]').click());
      const fr = await (await page.waitForSelector('#bpFrame')).contentFrame();
      await fr.waitForFunction(() => window.__bpwb && window.__bp, null, { timeout: 8000 });
      await fr.evaluate(() => { window.__bpInstant = 1; });
      await fr.waitForTimeout(150);
      return fr;
    };
    const stored = () => page.evaluate((p) => Object.keys(window.__mock.store).filter(k => k.indexOf(p) === 0).map(k => window.__mock.store[k]), PFX);
    const settle = () => page.waitForTimeout(800);
    let fr = await open();
    const off = await page.evaluate(() => { const r = document.querySelector('#bpFrame').getBoundingClientRect(); return { x: r.left, y: r.top }; });
    const cdp = phone ? await ctx.newCDPSession(page) : null;
    const touch = async (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, i) => ({ x: p[0], y: p[1], id: i })) });
    const drag = async (pts) => {
      if (phone) { await touch('touchStart', [pts[0]]); for (const q of pts.slice(1)) await touch('touchMove', [q]); await touch('touchEnd', []); }
      else { await page.mouse.move(pts[0][0], pts[0][1]); await page.mouse.down(); for (const q of pts.slice(1)) await page.mouse.move(q[0], q[1], { steps: 3 }); await page.mouse.up(); }
    };
    const tapAt = async (x, y) => { if (phone) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y); };
    const scr = async (sel) => fr.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height, l: r.left, t: r.top }; }, sel);
    // Zoom to one column so there is room to work.
    await fr.evaluate(() => __bp.tap('.sheet[data-bp-id="s2"] .col:nth-child(2) h3'));
    await fr.evaluate(() => __bp.tap('.sheet[data-bp-id="s2"] .col:nth-child(2) h3'));
    await fr.waitForTimeout(100);
    ok(await fr.isVisible('#wbBar') && (await fr.$$('#wbBar [data-tool]')).length === 10, tag + ': the whiteboard toolbar has 10 tools');

    // Pen.
    await fr.click('#wbBar [data-tool="pen"]');
    const li = await scr('.sheet[data-bp-id="s2"] .col:nth-child(2) li');
    // Live ink: the line is on screen while the pen is still down (drawn on the ink canvas, no waiting for the pen to lift).
    const inkPx = () => fr.evaluate(() => { const c = document.querySelector('#wbInk'); const a = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < a.length; i += 16) if (a[i]) n++; return n; });
    if (phone) { await touch('touchStart', [[li.x - 40, li.y + 30]]); await touch('touchMove', [[li.x, li.y + 50]]); await touch('touchMove', [[li.x + 40, li.y + 30]]); }
    else { await page.mouse.move(li.x - 40, li.y + 30); await page.mouse.down(); await page.mouse.move(li.x, li.y + 50, { steps: 3 }); await page.mouse.move(li.x + 40, li.y + 30, { steps: 3 }); }
    const live = await inkPx();
    ok(live > 20 && (await fr.evaluate(() => Object.keys(__bpwb.items).length)) === 0, tag + ': the ink appears while the pen is still moving (' + live + ' px), before it is saved');
    if (phone) { await touch('touchMove', [[li.x + 60, li.y + 60]]); await touch('touchEnd', []); }
    else { await page.mouse.move(li.x + 60, li.y + 60, { steps: 3 }); await page.mouse.up(); }
    await fr.waitForTimeout(120);
    ok((await inkPx()) === 0 && (await fr.evaluate(() => document.querySelectorAll('#wbSvg path').length)) === 1, tag + ': when the pen lifts it becomes a saved drawing (the live ink is cleared)');
    let its = await fr.evaluate(() => Object.values(__bpwb.items));
    ok(its.length === 1 && its[0].t === 'pen' && its[0].p.length >= 4, tag + ': the pen draws a line');
    await settle();
    ok((await stored()).some(i => i.t === 'pen'), tag + ': the drawing is saved to the database');

    // Two fingers while the pen is out = pinch, not a line.
    if (phone) {
      const k0 = await fr.evaluate(() => __bp.view.k);
      await touch('touchStart', [[150, 500], [240, 500]]); for (let i = 1; i <= 5; i++) await touch('touchMove', [[150 - i * 10, 500], [240 + i * 10, 500]]); await touch('touchEnd', []);
      await fr.waitForTimeout(50);
      ok((await fr.evaluate(() => Object.keys(__bpwb.items).length)) === 1 && (await fr.evaluate(() => __bp.view.k)) > k0, tag + ': two fingers zoom instead of drawing');
      await fr.evaluate(() => { __bp.tap('.sheet[data-bp-id="s2"] .col:nth-child(2) h3'); }); await fr.waitForTimeout(80);
    }

    // Note marker: tap the spot, type the note in the box beside it (not on the poster), done.
    await fr.click('#wbBar [data-tool="note"]');
    const h3 = await scr('.sheet[data-bp-id="s2"] .col:nth-child(2) h3:nth-of-type(2)');
    await tapAt(h3.x, h3.y + 40);
    await fr.waitForSelector('#wbPop textarea');
    await fr.type('#wbPop textarea', 'Madeup v Example 2 was decided in 1066 about widgets.');
    await fr.press('#wbPop textarea', 'Escape');
    its = await fr.evaluate(() => Object.values(__bpwb.items).filter(i => i.t === 'mk'));
    ok(its.length === 1 && /1066/.test(its[0].s) && its[0].m === 'ast', tag + ': a note marker (✱ first) holds what you typed');
    ok(await fr.evaluate(() => __bpwb.tool()) === 'move', tag + ': after placing a note you are back to moving');
    const noteId = its[0].id;
    const mkBox = await scr('.wb-mk[data-id="' + noteId + '"]');
    ok(mkBox.w <= 35 && mkBox.h <= 35 && !(await fr.evaluate(() => /1066/.test(document.querySelector('#bpBoard').textContent))), tag + ': on the poster it is only a small marker (' + Math.round(mkBox.w) + 'px); the words are not on the poster');
    await settle();
    ok((await stored()).some(i => i.id === noteId && i.t === 'mk' && /1066/.test(i.s)), tag + ': the note is saved to the database');
    // Hidden until you tap the marker; tap elsewhere and it hides again.
    const pr = await scr('#wbPop'), W = await fr.evaluate(() => innerWidth);
    await tapAt(W * 0.7, pr.t > 330 ? pr.t - 50 : pr.t + pr.h + 50); await fr.waitForTimeout(80);
    ok(await fr.isHidden('#wbPop'), tag + ': tapping anywhere else hides the note');
    await tapAt(mkBox.x, mkBox.y); await fr.waitForTimeout(80);
    ok(await fr.isVisible('#wbPop') && /1066/.test(await fr.textContent('#wbPop .mb')), tag + ': tapping the marker reveals the note');
    await tapAt(mkBox.x, mkBox.y); await fr.waitForTimeout(80);
    ok(await fr.isHidden('#wbPop'), tag + ': tapping it again hides it');
    // Markers grow and shrink with the poster's text (22 board px), kept between 8 and 34 px on screen.
    const k1 = await fr.evaluate(() => __bp.view.k);
    const sizes = [];
    for (const kk of [0.05, 0.2, 0.6, 1.2, 4]) {
      await fr.evaluate((kk) => { const a = __bp.api; a.view.k = kk; a.apply(); }, kk);
      const b = await scr('.wb-mk[data-id="' + noteId + '"]');
      sizes.push([kk, b.w, Math.min(34, Math.max(8, 22 * kk))]);
    }
    await fr.evaluate((k) => { const a = __bp.api; a.view.k = k; a.apply(); }, k1);
    ok(sizes.every(x => Math.abs(x[1] - x[2]) < 1.5), tag + ': markers scale with the text, 8-34 px on screen (' + sizes.map(x => x[0] + '→' + Math.round(x[1])).join(', ') + ')');
    ok(sizes[0][1] < sizes[2][1] && sizes[2][1] < sizes[4][1], tag + ': zoomed far out the markers get smaller, so they no longer pile up');
    // A second note gets a different shape; delete it from its box.
    await fr.click('#wbBar [data-tool="note"]');
    await tapAt(h3.x + 50, h3.y + 70);
    await fr.waitForSelector('#wbPop textarea');
    await fr.type('#wbPop textarea', 'Second note.');
    await fr.click('#wbPop [data-k="done"]');
    const sec = await fr.evaluate(() => Object.values(__bpwb.items).filter(i => i.t === 'mk' && i.s === 'Second note.')[0]);
    ok(sec && sec.m !== 'ast', tag + ': the next note gets a different shape (' + (sec && sec.m) + ')');
    await fr.click('#wbPop [data-k="del"]');
    ok(!(await fr.evaluate((id) => !!__bpwb.items[id], sec.id)) && await fr.isHidden('#wbPop'), tag + ': 🗑 in the box deletes a note');
    // An old big sticky note (from before markers) still loads and can be made into a marker.
    await page.evaluate(async () => { const db = await window.claude.use('db'); await db.collection('bpboard/cs-test/items').doc('woldnote1').set({ id: 'woldnote1', t: 'note', c: 'yellow', x: 200, y: 200, w: 300, fs: 20, s: 'An old big note', at: Date.now() - 1000 }); });
    await fr.waitForFunction(() => __bpwb.items.woldnote1, null, { timeout: 4000 });
    ok(await fr.isVisible('.wb-note[data-id="woldnote1"]'), tag + ': old big sticky notes still load');
    await fr.evaluate(() => __bpwb.select('woldnote1'));
    await fr.click('#wbMenu [data-m="tomk"]');
    await settle();
    ok(await fr.evaluate(() => __bpwb.items.woldnote1.t === 'mk' && __bpwb.items.woldnote1.s === 'An old big note') && (await stored()).some(i => i.id === 'woldnote1' && i.t === 'mk' && i.m), tag + ': "Make it a marker" shrinks it to a marker, keeping the words');
    await fr.evaluate(() => { __bpwb.select('woldnote1'); }); await fr.click('#wbPop [data-k="del"]'); await settle();

    // Fact check (mock says 1066 is wrong; first check + review = 2 calls).
    await fr.evaluate((id) => __bpwb.select(id), noteId);
    await fr.click('#wbPop [data-k="check"]');
    await fr.waitForSelector('#wbPop .wb-chk.v-wrong', { timeout: 6000 });
    const checks = await page.evaluate(() => window.__mock.bpchecks || []);
    ok(checks.length === 2 && /POSTER NOTE FACT CHECK REVIEW/.test(checks[1]), tag + ': the fact check runs twice (check + independent review)');
    ok(/Madeup v Example 2/.test(checks[0]) && /THE POSTER NEAR THE NOTE/.test(checks[0]), tag + ': it sends the note and the nearby poster text');
    ok(/✗ Not right/.test(await fr.textContent('#wbPop .wb-chk')) && await fr.isVisible('.wb-mk[data-id="' + noteId + '"] .v-wrong'), tag + ': the note shows "✗ Not right" (and a red dot on its marker)');
    const chk = await fr.evaluate((id) => __bpwb.items[id].chk, noteId);
    ok(chk.double && chk.cards.length === 0 && chk.refs[0] === 'Madeup v Example 1' && chk.basis.indexOf('general') !== -1, tag + ': the result is double-checked, keeps its authorities, and drops unknown card ids');
    await fr.click('#wbPop .wb-chk');
    await fr.waitForSelector('#wbPanel.open');
    const ptxt = await fr.textContent('#wbPBody');
    ok(/Made-up wrong year/.test(ptxt) && /Corrected wording/.test(ptxt) && /general knowledge/.test(ptxt) && /Double-checked/.test(ptxt), tag + ': the panel explains what to change, the corrected wording and what it was checked against');
    await fr.click('#wbPBody [data-p="use"]');
    await fr.click('#wbPClose');
    await fr.evaluate((id) => __bpwb.select(id), noteId);
    ok(/2001/.test(await fr.evaluate((id) => __bpwb.items[id].s, noteId)) && /✓ Looks right/.test(await fr.textContent('#wbPop .wb-chk')), tag + ': "Use this wording" fixes the note');
    await settle();
    ok((await stored()).some(i => i.id === noteId && i.chk && i.chk.v === 'correct' && /2001/.test(i.s)), tag + ': the fact-check result is saved with the note');
    // Editing the text again makes the badge "changed".
    await fr.click('#wbPop [data-k="edit"]');
    await fr.type('#wbPop textarea', ' Extra.');
    await fr.press('#wbPop textarea', 'Escape');
    ok(/Changed/.test(await fr.textContent('#wbPop .wb-chk')), tag + ': changing a checked note asks you to check it again');
    await fr.evaluate(() => __bpwb.select(null));

    // Stickers, undo, redo.
    await fr.click('#wbBar [data-tool="stk"]');
    await tapAt(li.x + 80, li.y - 10);
    ok(await fr.evaluate(() => Object.values(__bpwb.items).filter(i => i.t === 'stk' && i.k === 'star').length) === 1 && /Important/.test(await fr.textContent('.wb-stk')), tag + ': a ⭐ Important sticker goes on');
    await settle();
    const stkId = await fr.evaluate(() => Object.keys(__bpwb.items).find(i => __bpwb.items[i].t === 'stk'));
    await fr.click('#wbUndo'); await settle();
    ok(!(await fr.evaluate((id) => !!__bpwb.items[id], stkId)) && !(await stored()).some(i => i.id === stkId), tag + ': undo takes it off (and out of the database)');
    await fr.click('#wbRedo'); await settle();
    ok(await fr.evaluate((id) => !!__bpwb.items[id], stkId) && (await stored()).some(i => i.id === stkId), tag + ': redo puts it back');

    // Eraser rubs out the drawing (not the note).
    const pens = () => fr.evaluate(() => Object.values(__bpwb.items).filter(i => i.t === 'pen').map(i => ({ id: i.id, n: i.p.length / 2, x0: Math.min(...i.p.filter((v, j) => !(j % 2))), x1: Math.max(...i.p.filter((v, j) => !(j % 2))) })));
    const penIds0 = (await pens()).map(q => q.id), pens0 = penIds0.length;
    // A straight test line below the first drawing.
    await fr.click('#wbBar [data-tool="pen"]');
    await drag([[li.x - 70, li.y + 80], [li.x - 20, li.y + 80], [li.x + 30, li.y + 80], [li.x + 70, li.y + 80]]);
    await fr.waitForTimeout(150);
    const lineId = (await pens()).map(q => q.id).filter(id => penIds0.indexOf(id) < 0).pop();
    const full = (await pens()).find(q => q.id === lineId);
    // Precise eraser: rubbing across the middle cuts it in two; the ends stay.
    await fr.click('#wbBar [data-tool="erase"]');
    ok(await fr.isVisible('#wbOpts [data-o="er.m"][data-v="fine"]') && await fr.isVisible('#wbOpts [data-o="er.m"][data-v="big"]') && await fr.isVisible('#wbOpts [data-o="er.m"][data-v="lasso"]'), tag + ': the eraser offers Precise, Big and Lasso');
    await fr.click('#wbOpts [data-o="er.m"][data-v="fine"]');
    await drag([[li.x, li.y + 66], [li.x, li.y + 80], [li.x, li.y + 94]]);
    await fr.waitForTimeout(150);
    let pp = await pens();
    const left = pp.find(q => q.id === lineId), right = pp.filter(q => q.id !== lineId && q.x0 > (full.x0 + full.x1) / 2 - 5 && Math.abs(q.x1 - full.x1) < 3);
    ok(pp.length === pens0 + 2 && left && right.length === 1 && Math.abs(left.x0 - full.x0) < 3 && left.x1 < (full.x0 + full.x1) / 2 && right[0].x0 > (full.x0 + full.x1) / 2, tag + ': the precise eraser removes only the bit you rub (the line is cut in two, the ends are kept)');
    const gap = right[0].x0 - left.x1, kk = await fr.evaluate(() => __bp.view.k);
    ok(gap * kk > 6 && gap * kk < 40, tag + ': the precise cut is small (' + Math.round(gap * kk) + ' screen px)');
    await fr.click('#wbUndo'); await fr.waitForTimeout(100);
    pp = await pens();
    ok(pp.length === pens0 + 1 && pp.some(q => q.id === lineId && Math.abs(q.x1 - full.x1) < 1), tag + ': one undo puts the whole line back');
    await fr.click('#wbRedo'); await fr.waitForTimeout(100);
    ok((await pens()).length === pens0 + 2, tag + ': redo cuts it again');
    // Lasso: a loop round the right-hand piece removes it, the rest stays.
    await fr.click('#wbOpts [data-o="er.m"][data-v="lasso"]');
    const rx = (right[0].x0 + right[0].x1) / 2;
    const rs = await fr.evaluate((px) => { const v = __bp.view, vp = document.querySelector('#bpVp').getBoundingClientRect(); return px * v.k + v.x + vp.left; }, rx);
    const ry = li.y + 80, R = (right[0].x1 - right[0].x0) / 2 * kk + 12;
    const loop = []; for (let a = 0; a <= 360; a += 30) loop.push([rs + R * Math.cos(a * Math.PI / 180), ry + 16 * Math.sin(a * Math.PI / 180)]);
    await drag(loop);
    await fr.waitForTimeout(150);
    pp = await pens();
    ok(pp.length === pens0 + 1 && pp.some(q => q.id === lineId) && !pp.some(q => q.id === right[0].id), tag + ': the lasso removes what is inside the loop and keeps the rest');
    ok(await fr.evaluate(() => !document.querySelector('#wbSvg .lasso')), tag + ': the lasso outline disappears afterwards');
    // Big eraser: one rub clears everything of yours under it.
    await fr.click('#wbOpts [data-o="er.m"][data-v="big"]');
    await drag([[li.x - 80, li.y + 40], [li.x + 80, li.y + 40], [li.x + 80, li.y + 80], [li.x - 80, li.y + 80]]);
    await settle();
    ok(!(await fr.evaluate(() => Object.values(__bpwb.items).some(i => i.t === 'pen'))) && !(await stored()).some(i => i.t === 'pen'), tag + ': the big eraser removes the drawing');
    await fr.click('#wbOpts [data-o="er.m"][data-v="fine"]');
    // CALIBRATION: if the poster ends up shifted on the screen (as iOS can leave it after the keyboard closes), ink and the
    // eraser must still land exactly under the finger / mouse, not above it.
    await fr.evaluate(() => { const v = document.querySelector('#bpVp'); v.style.top = '-120px'; v.style.bottom = '120px'; });
    await fr.click('#wbBar [data-tool="pen"]');
    const cy = li.y + 60;
    await drag([[li.x - 50, cy], [li.x - 10, cy], [li.x + 30, cy], [li.x + 50, cy]]);
    await fr.waitForTimeout(150);
    const pk = await fr.evaluate(() => { const ps = document.querySelectorAll('#wbSvg path:not(.lasso)'); const r = ps[ps.length - 1].getBoundingClientRect(); return { l: r.left, r: r.right, y: r.top + r.height / 2 }; });
    ok(Math.abs(pk.y - cy) < 4 && Math.abs(pk.l - (li.x - 50)) < 5 && Math.abs(pk.r - (li.x + 50)) < 5, tag + ': with the poster shifted on screen, the line is drawn exactly under the pointer (' + Math.round(pk.y - cy) + ' px off)');
    await fr.click('#wbBar [data-tool="erase"]');
    await drag([[li.x, cy - 12], [li.x, cy + 12]]);
    await fr.waitForTimeout(150);
    ok((await pens()).length === 2, tag + ': and the eraser cuts it exactly where you rub');
    await fr.click('#wbOpts [data-o="er.m"][data-v="big"]');
    await drag([[li.x - 70, cy], [li.x + 70, cy]]);
    await fr.waitForTimeout(150);
    ok((await pens()).length === 0, tag + ': the big eraser clears it');
    await fr.click('#wbOpts [data-o="er.m"][data-v="fine"]');
    await fr.evaluate(() => { const v = document.querySelector('#bpVp'); v.style.top = ''; v.style.bottom = ''; });
    // Eraser ring follows the pointer and hides when you change tool.
    if (!phone) {
      await page.mouse.move(li.x + 5, li.y + 5);
      const rg = await fr.evaluate(() => { const r = document.querySelector('#wbRing'); const b = r.getBoundingClientRect(); return { on: getComputedStyle(r).display !== 'none', x: b.left + b.width / 2, y: b.top + b.height / 2 }; });
      ok(rg.on && Math.abs(rg.x - (li.x + 5)) < 2 && Math.abs(rg.y - (li.y + 5)) < 2, tag + ': the eraser shows a circle right where it will rub');
      await fr.click('#wbBar [data-tool="move"]');
      ok(await fr.evaluate(() => getComputedStyle(document.querySelector('#wbRing')).display === 'none'), tag + ': the circle goes when you change tool');
      await fr.click('#wbBar [data-tool="erase"]');
    }
    ok(await fr.evaluate((id) => !!__bpwb.items[id], noteId), tag + ': and leaves the note alone');
    ok(await fr.evaluate(() => document.querySelectorAll('.sheet:not(.bp-hero) li').length) === 18, tag + ': the poster itself is never erased');

    // Explain: tap a point, Claude explains (poster + cards only) and it is checked.
    await page.evaluate(() => { window.__mock.bpchecks = []; });
    await fr.click('#wbBar [data-tool="explain"]');
    const p2 = await scr('.sheet[data-bp-id="s2"] .col:nth-child(2) > p');
    await tapAt(p2.x, p2.y);
    await fr.waitForFunction(() => Object.values(__bpwb.items).some(i => i.ai && /mock explanation/.test(i.s) && i.chk && i.chk.v === 'correct'), null, { timeout: 8000 });
    const ex = await page.evaluate(() => window.__mock.bpexplain);
    ok(/Opening rule for part 2 of MADE-UP TWO/.test(ex) && /Use ONLY what is in the poster text and the cards/.test(ex), tag + ': 💡 explain sends the tapped point and keeps to the poster and cards');
    const exIt = await fr.evaluate(() => Object.values(__bpwb.items).find(i => i.ai));
    ok(exIt.t === 'mk' && await fr.isVisible('#wbPop') && /CLAUDE EXPLAINS/.test(await fr.textContent('#wbPop')) && /mock explanation/.test(await fr.textContent('#wbPop .mb')), tag + ': the explanation is a 💡 marker whose box is labelled as Claude\'s and fact-checked');
    await fr.evaluate(() => __bpwb.select(null));

    // Keys (laptop).
    if (!phone) {
      await fr.click('#wbBar [data-tool="move"]');
      await page.keyboard.press('p'); const t1 = await fr.evaluate(() => __bpwb.tool());
      await page.keyboard.press('Escape'); const t2 = await fr.evaluate(() => __bpwb.tool());
      ok(t1 === 'pen' && t2 === 'move' && await page.$('#bpOverlay'), tag + ': P picks the pen; Esc goes back to moving without closing');
      // Drag a note to move it.
      const nb = await scr('.wb-mk[data-id="' + noteId + '"]');
      const x0 = await fr.evaluate((id) => __bpwb.items[id].x, noteId);
      await drag([[nb.x, nb.y], [nb.x + 60, nb.y + 20], [nb.x + 120, nb.y + 30]]);
      await settle();
      const x1 = await fr.evaluate((id) => __bpwb.items[id].x, noteId);
      ok(x1 > x0 && (await stored()).some(i => i.id === noteId && i.x === x1) && await fr.isHidden('#wbPop'), tag + ': dragging a marker moves it and saves where it is (the note stays hidden)');
    }

    // Unlimited room: put a sticker far to the right of the poster; the space keeps growing.
    const bw = await fr.evaluate(() => __bp.BW);
    await fr.evaluate((bw) => { const a = __bp.api; a.bnd.x1 = bw * 3; const k = a.view.k; a.view.x = a.W() / 2 - (bw + 600) * k; a.apply(); }, bw);
    await fr.click('#wbBar [data-tool="stk"]');
    await tapAt(phone ? 195 : 680, 450);
    await fr.waitForTimeout(100);
    const far = await fr.evaluate(() => { const s = Object.values(__bpwb.items).filter(i => i.t === 'stk').sort((a, b) => b.x - a.x)[0]; const a = __bp.api; return { x: s.x, cnt: a.cnt.x1, bnd: a.bnd.x1 }; });
    ok(far.x > bw + 300 && far.cnt >= far.x && far.bnd > far.cnt + bw, tag + ': space beyond the poster is unlimited (it grows with what you add) ' + JSON.stringify(far));
    await fr.click('#wbBar [data-tool="move"]');

    // Hide my notes.
    await fr.click('#wbHide');
    const shown = () => fr.evaluate(() => getComputedStyle(document.querySelector('#wbLayer')).display !== 'none');
    ok(!(await shown()) && (await fr.isDisabled('#wbBar [data-tool="pen"]')), tag + ': 👁 hides your notes and drawings');
    await fr.click('#wbHide');
    ok(await shown(), tag + ': and shows them again');

    // Index: ✎ Mine lists notes and stickers.
    await fr.click('#bpIdx'); await fr.click('.bp-tabs [data-tab="mine"]');
    const mine = await fr.textContent('#bpList');
    ok(/Notes & text \(2\)/.test(mine) && /Stickers & stars \(2\)/.test(mine) && /2001/.test(mine), tag + ': the index lists your notes and stickers');
    await fr.click('#bpList [data-mine="' + noteId + '"]');
    await fr.waitForTimeout(100);
    ok(await fr.evaluate(() => __bpwb.sel()) === noteId, tag + ': choosing one flies to it');
    if (await fr.isVisible('#bpDrawer.open')) await fr.click('#bpDClose');

    // Another device adds and removes things: it shows up live.
    await page.evaluate(async (p) => { const db = await window.claude.use('db'); await db.collection('bpboard/cs-test/items').doc('wremote1').set({ id: 'wremote1', t: 'text', c: 'blue', x: 100, y: 100, w: 300, fs: 20, s: 'From my other device', at: Date.now() + 5000 }); }, PFX);
    await fr.waitForFunction(() => __bpwb.items.wremote1, null, { timeout: 4000 });
    await page.evaluate(async () => { const db = await window.claude.use('db'); await db.collection('bpboard/cs-test/items').doc('wremote1').delete(); });
    await fr.waitForFunction(() => !__bpwb.items.wremote1, null, { timeout: 4000 });
    ok(true, tag + ': changes from another device appear (and disappear) live');

    // Close, reopen: everything is still there.
    await settle();
    const before = await fr.evaluate(() => Object.values(__bpwb.items).map(i => i.id + ':' + (i.s || i.k || '')).sort().join('|'));
    await page.click('#bpClose');
    fr = await open();
    await fr.waitForFunction((n) => Object.keys(__bpwb.items).length === n, before.split('|').length, { timeout: 4000 }).catch(() => {});
    const after = await fr.evaluate(() => Object.values(__bpwb.items).map(i => i.id + ':' + (i.s || i.k || '')).sort().join('|'));
    ok(before === after && before.split('|').length === 4, tag + ': close and reopen: everything you added is still there (' + before.split('|').length + ' items)');
    ok(await fr.evaluate((id) => !!document.querySelector('.wb-mk[data-id="' + id + '"] .v-stale'), noteId), tag + ': including the fact-check badges');
    const writes = await page.evaluate(() => window.__mock.writes.filter(w => w[1] && w[1].indexOf('bpboard/') === 0 && w[0] !== 'delete').map(w => w[2]));
    ok(writes.every(n => n < 40000), tag + ': each saved item is small (' + Math.max.apply(null, writes) + ' bytes max)');
    // Arrows (owner, 16 Dec: "stay a standard small size so they don't block other parts of the poster"): the same small
    // line and head on the poster whatever the zoom when drawn or viewed; old arrows saved thick are drawn the standard size too.
    const arrowSize = (id) => fr.evaluate((id) => { const g = document.querySelector('#wbSvg g[data-id="' + id + '"]'); const ps = g.querySelectorAll('path');
      const n = ps[1].getAttribute('d').match(/-?[\d.]+/g).map(Number); return { w: +ps[0].getAttribute('stroke-width'), head: Math.hypot(n[0] - n[2], n[1] - n[3]) }; }, id);
    const drawArrow = async () => {
      await fr.evaluate(() => __bpwb.setTool('arrow'));
      const vp = await scr('#bpVp'); const ids0 = await fr.evaluate(() => Object.keys(__bpwb.items));
      await drag([[vp.x - 60, vp.y + 20], [vp.x - 20, vp.y + 10], [vp.x + 60, vp.y - 20]]); await fr.waitForTimeout(120);
      return fr.evaluate((ids0) => Object.values(__bpwb.items).filter(i => i.t === 'arrow' && ids0.indexOf(i.id) < 0)[0], ids0);
    };
    await fr.evaluate(() => __bp.fitAll(0)); await fr.waitForTimeout(150);
    const kOut = await fr.evaluate(() => __bp.view.k);
    const aOut = await drawArrow();
    await fr.evaluate(() => __bp.tap('.sheet[data-bp-id="s2"] .col:nth-child(2) h3')); await fr.evaluate(() => __bp.tap('.sheet[data-bp-id="s2"] .col:nth-child(2) h3')); await fr.waitForTimeout(150);
    const kIn = await fr.evaluate(() => __bp.view.k);
    const aIn = await drawArrow();
    ok(aOut && aIn && aOut.w === 1.6 && aIn.w === 1.6, tag + ': arrows drawn zoomed out (×' + kOut.toFixed(2) + ') and zoomed in (×' + kIn.toFixed(2) + ') have the same thin line');
    const sOut = await arrowSize(aOut.id), sIn = await arrowSize(aIn.id);
    ok(sOut.w === 1.6 && sIn.w === 1.6 && Math.abs(sIn.head - 7) < 0.3 && sOut.head <= 7.3, tag + ': and the same small head on the poster (' + sOut.head.toFixed(1) + ' / ' + sIn.head.toFixed(1) + ' poster px)');
    await fr.evaluate(() => __bp.fitAll(0)); await fr.waitForTimeout(150);
    ok(Math.abs((await arrowSize(aIn.id)).head - sIn.head) < 0.05, tag + ': the head stays the same size when you zoom out to view it');
    await page.evaluate(async () => { const db = await window.claude.use('db'); await db.collection('bpboard/cs-test/items').doc('woldarrow').set({ id: 'woldarrow', t: 'arrow', c: 'orange', w: 9, p: [200, 200, 230, 240], z: 0, at: Date.now() + 5000 }); });
    await fr.waitForFunction(() => document.querySelector('#wbSvg g[data-id="woldarrow"]'), null, { timeout: 4000 });
    const old = await arrowSize('woldarrow');
    ok(old.w === 1.6 && old.head <= 7.3, tag + ': an arrow saved thick earlier is drawn the standard size (' + old.w + ', head ' + old.head.toFixed(1) + ')');
    ok(errs.length === 0, tag + ': no page errors ' + errs.join(' | '));
    await ctx.close();
  }
  await b.close();
})();
