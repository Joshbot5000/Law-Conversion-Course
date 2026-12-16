// Textbook flowcharts around the big poster (made-up drawings only): cards outside the poster, a tab after each heading,
// tap → fly to the card, Back → where you were, Index tab, nothing unsafe gets in, markers don't draw, words unchanged.
const { chromium } = require('playwright');
const path = require('path');
const T = __dirname;
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
function sheet(n, name) {
  const col = (j) => '<div class="col"><h2>Part ' + n + '.' + j + ' question?</h2><p>Opening rule for part ' + j + ' of ' + name + '.</p>' +
    '<h3 class="t">Sub-point ' + n + '.' + j + '</h3><ul><li>A made-up holding about widgets.</li></ul><h3 class="t">Another bit ' + j + '</h3><p>More words here.</p></div>';
  return '<div class="fit"><div class="sheet"><header class="mast"><h1>' + name + '</h1><div class="sub">Made-up subtitle</div></header>' +
    '<div class="cols" style="display:grid;grid-template-columns:1fr 1fr 1fr">' + col(1) + col(2) + col(3) + '</div><div class="foot"><span class="k">REMEMBER</span><span>Made-up reminder ' + n + '.</span></div></div></div>';
}
const HTML = '<!doctype html><html><head><title>Made-up sheet</title><style>.sheet{width:297mm;height:210mm;padding:7mm;box-sizing:border-box;background:#fff;overflow:hidden}</style></head><body>' +
  sheet(1, 'MADE-UP ONE') + sheet(2, 'MADE-UP TWO') + sheet(3, 'MADE-UP THREE') + '</body></html>';
const DOC = { id: 'cs-test', title: 'Made-up cheat sheet', module: 'tort', pages: 3, updatedAt: '2026-01-01T00:00:00Z', html: HTML };
const svg = (words, extra) => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 200" width="300" height="200" font-family="Archivo" fill="#16181d">' +
  '<path d="M10 10h120v40h-120Z" fill="#fff" stroke="#0b6fb8" stroke-width="1.15"/><path d="M70 50L70 90" fill="none" stroke="#ff6b1a" stroke-width="1.1"/>' +
  words.map((w, i) => '<text x="20" y="' + (32 + i * 60) + '" font-size="10" textLength="90" lengthAdjust="spacingAndGlyphs">' + w + '</text>').join('') + (extra || '') + '</svg>';
const FLOWS = [
  { id: 'f0101', n: '1.1', title: 'Made-up flow about widgets', page: 11, book: 'made-up textbook', anchor: 'Part 1.2 question?', svg: svg(['Is it a widget?', 'Yes – liable']), w: 300, h: 200 },
  { id: 'f0102', n: '1.2', title: 'Second made-up flow', page: 12, book: 'made-up textbook', anchor: 'Part 1.2 question?', svg: svg(['Was it ‘reasonable’?', 'No']), w: 300, h: 200 },
  { id: 'f0201', n: '2.1', title: 'Gadget flow', page: 21, book: 'made-up textbook', anchor: 'Sub-point 3.3', svg: svg(['Gadget?'], '<script>window.__pwned=1</script><foreignObject><div>bad</div></foreignObject>').replace('<path ', '<path onload="window.__pwned=2" '), w: 300, h: 200 },
  { id: 'f0301', n: '3.1', title: 'Not anchored', page: 31, book: 'made-up textbook', anchor: 'Nothing like this heading', svg: svg(['Loose flow']), w: 300, h: 200 },
  { id: 'fbad', n: '9.9', title: 'Broken', page: 1, anchor: 'Part 1.1 question?', svg: '<div>not a drawing</div>', w: 10, h: 10 }
];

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
      await fr.waitForFunction(() => window.__bpwb && window.__bp && window.__bpfl, null, { timeout: 8000 });
      await fr.evaluate(() => { window.__bpInstant = 1; });
      await fr.waitForTimeout(250);
      return fr;
    };
    const close = () => page.evaluate(() => document.querySelector('#bpClose').click());
    const tapAt = async (x, y) => { if (phone) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y); };
    const box = (fr, sel) => fr.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height, l: r.left, t: r.top, r: r.right, b: r.bottom }; }, sel);

    // Nothing saved for this poster: nothing is added.
    let fr = await open();
    ok(await fr.evaluate(() => document.getElementById('bpFlTab').hidden && !document.querySelector('.fl-card,.fl-mk')), tag + ': no flowcharts saved – no cards, no tabs, no Index tab');
    await close(); await page.waitForTimeout(300);

    await page.evaluate(async (L) => { const db = await window.claude.use('db'); for (const f of L) await db.collection('bpflow/cs-test/items').doc(f.id).set(f); }, FLOWS);
    fr = await open();
    await fr.waitForFunction(() => window.__bpfl.cards() > 0, null, { timeout: 4000 });
    ok(await fr.evaluate(() => __bpfl.cards()) === 4, tag + ': every good flowchart gets a card; a broken one is left out');
    ok(await fr.evaluate(() => __bpfl.marks()) === 2, tag + ': one tab per heading that has flowcharts (two flowcharts share one heading)');
    ok(/×2/.test(await fr.textContent('.fl-mk[data-ids="f0101,f0102"]')) && /2\.1/.test(await fr.textContent('.fl-mk[data-ids="f0201"]')), tag + ': a shared tab shows ×2, a single one its figure number');
    ok(await fr.evaluate(() => !window.__pwned && !document.querySelector('#flLayer script,#flLayer foreignObject,#flLayer [onload]')), tag + ': nothing but drawing parts gets into the page');
    const words = await fr.evaluate(() => [].slice.call(__bpfl.card('f0102').querySelectorAll('svg text')).map(t => t.textContent));
    ok(JSON.stringify(words) === JSON.stringify(['Was it ‘reasonable’?', 'No']), tag + ': the words are exactly as stored');

    // Cards sit outside the poster, never on top of it or of each other.
    const geo = await fr.evaluate(() => {
      const a = __bp.api, v = a.view, out = [];
      document.querySelectorAll('.fl-card').forEach(c => { const r = c.getBoundingClientRect(); out.push({ x0: (r.left - v.x) / v.k, y0: (r.top - v.y) / v.k, x1: (r.right - v.x) / v.k, y1: (r.bottom - v.y) / v.k }); });
      return { cards: out, BW: a.BW, BH: a.BH, cnt: a.cnt };
    });
    const offPoster = geo.cards.every(c => c.x1 <= 1 || c.x0 >= geo.BW - 1 || c.y1 <= 1 || c.y0 >= geo.BH - 1);
    let overlap = false;
    geo.cards.forEach((c, i) => geo.cards.forEach((d, j) => { if (i < j && c.x0 < d.x1 - 1 && d.x0 < c.x1 - 1 && c.y0 < d.y1 - 1 && d.y0 < c.y1 - 1) overlap = true; }));
    ok(offPoster && !overlap, tag + ': the cards sit around the edge of the poster without covering it or each other');
    ok(geo.cards.every(c => c.x0 >= geo.cnt.x0 - 1 && c.y0 >= geo.cnt.y0 - 1 && c.x1 <= geo.cnt.x1 + 1 && c.y1 <= geo.cnt.y1 + 1), tag + ': zoom-out and "whole poster" include the flowcharts');

    // The tab sits right after its heading's words, on the same line.
    const pos = await fr.evaluate(() => {
      const h = [].slice.call(document.querySelectorAll('.sheet h2')).filter(x => x.textContent === 'Part 1.2 question?')[0];
      const rg = document.createRange(); rg.selectNodeContents(h); const tr = rg.getBoundingClientRect(), hr = h.getBoundingClientRect();
      const g = document.querySelector('.fl-mk[data-ids="f0101,f0102"]').parentNode.getBoundingClientRect();
      return { textR: tr.right, gl: g.left, gy: (g.top + g.bottom) / 2, ht: hr.top, hb: hr.bottom, gh: g.height, fs: parseFloat(getComputedStyle(h).fontSize) * __bp.view.k };
    });
    ok(pos.gl >= pos.textR - 0.5 && pos.gy > pos.ht && pos.gy < pos.hb, tag + ': the tab sits right after the heading text');
    ok(pos.gh < pos.fs * 1.6, tag + ': the tab is about the size of the heading text');

    // Search ignores the flowcharts' own words (the poster's search stays about the poster).
    ok(await fr.evaluate(() => __bp.api.search('Made-up flow')) === 0, tag + ': the poster search does not jump into the flowcharts');
    await fr.evaluate(() => __bp.api.search(''));

    // Zoom to the heading, then tap its tab (a real tap) → the card fills the screen; Back → the same place as before.
    await fr.evaluate(() => { const h = [].slice.call(document.querySelectorAll('.sheet h2')).filter(x => x.textContent === 'Part 1.2 question?')[0]; const a = __bp.api, ch = a.chainFor(h); a.goLevel(ch, ch.length - 1); });
    await fr.waitForTimeout(200);
    const before = await fr.evaluate(() => ({ x: __bp.view.x, y: __bp.view.y, k: __bp.view.k }));
    const mk = await box(fr, '.fl-mk[data-ids="f0101,f0102"]');
    await tapAt(mk.x, mk.y); await fr.waitForTimeout(200);
    ok(await fr.isVisible('#flPick') && (await fr.$$('#flPick button[data-id]')).length === 2, tag + ': a shared tab offers a choice of its flowcharts');
    await fr.click('#flPick button[data-id="f0102"]'); await fr.waitForTimeout(400);
    ok(await fr.isHidden('#flPick'), tag + ': the choice closes once picked');
    const vw = await fr.evaluate(() => ({ w: innerWidth, h: innerHeight }));
    const cd = await box(fr, '.fl-card[data-id="f0102"]');
    ok(cd && Math.abs(cd.x - (vw.w / 2)) < vw.w * 0.12 && cd.l > -2 && cd.r < vw.w + 2 && cd.w > vw.w * (phone ? 0.75 : 0.25), tag + ': tapping the tab flies to the flowchart (' + Math.round(cd.w) + 'px wide)');
    const bk = await box(fr, '.fl-card[data-id="f0102"] .fl-back');
    ok(/Part 1\.2 question\?/.test(await fr.textContent('.fl-card[data-id="f0102"] .fl-back')), tag + ': the card says where Back goes');
    ok(/Figure 1\.2, p 12 · wording exactly as printed/.test(await fr.textContent('.fl-card[data-id="f0102"] .fl-ft')), tag + ': the card names its figure and page');
    await tapAt(bk.x, bk.y); await fr.waitForTimeout(400);
    const after = await fr.evaluate(() => ({ x: __bp.view.x, y: __bp.view.y, k: __bp.view.k }));
    ok(Math.abs(after.k - before.k) < 1e-3 && Math.abs(after.x - before.x) < 1 && Math.abs(after.y - before.y) < 1, tag + ': ◀ Back returns to exactly where you were');

    // With the pen in hand, tapping a tab still jumps and draws nothing.
    const n0 = await fr.evaluate(() => Object.keys(__bpwb.items).length);
    await fr.click('#wbBar [data-tool="pen"]');
    await fr.evaluate(() => { const h = [].slice.call(document.querySelectorAll('.sheet h3')).filter(x => x.textContent === 'Sub-point 3.3')[0]; const a = __bp.api, ch = a.chainFor(h); a.goLevel(ch, ch.length - 1); });
    await fr.waitForTimeout(200);
    const mk2 = await box(fr, '.fl-mk[data-ids="f0201"]');
    await tapAt(mk2.x, mk2.y); await fr.waitForTimeout(500);
    const cd2 = await box(fr, '.fl-card[data-id="f0201"]');
    ok(Math.abs(cd2.x - vw.w / 2) < vw.w * 0.12 && await fr.evaluate(() => Object.keys(__bpwb.items).length) === n0, tag + ': with the pen, a tab still jumps and nothing is drawn');
    await fr.click('#wbBar [data-tool="move"]');

    // Index → Flowcharts lists them all and goes to one.
    await fr.click('#bpIdx');
    ok(!(await fr.evaluate(() => document.getElementById('bpFlTab').hidden)), tag + ': the Index has a Flowcharts tab');
    await fr.click('#bpFlTab');
    const rows = await fr.$$eval('#bpList [data-flgo]', bs => bs.map(b => b.textContent));
    ok(rows.length === 4 && /^1\.1/.test(rows[0]) && /^3\.1/.test(rows[3]), tag + ': it lists every flowchart in figure order');
    await fr.click('#bpList [data-flgo="f0301"]'); await fr.waitForTimeout(400);
    const cd3 = await box(fr, '.fl-card[data-id="f0301"]');
    ok(Math.abs(cd3.x - vw.w / 2) < vw.w * 0.15, tag + ': choosing one flies to it (even one with no tab)');

    await close(); await page.waitForTimeout(300);
    ok(!errs.length, tag + ': no page errors' + (errs.length ? ' – ' + errs.join(' | ') : ''));
    await ctx.close();
  }
  await b.close();
})();
