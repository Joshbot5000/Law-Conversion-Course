// Big poster checklist (made-up data only) + nothing lost when the poster is closed straight after an edit.
const { chromium } = require('playwright');
const path = require('path');
const T = __dirname;
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
function sheet(n, name) {
  const col = (j) => '<div class="col"><h2>Part ' + n + '.' + j + ' question?</h2><p>Opening rule for part ' + j + ' of ' + name + '.</p>' +
    '<h3 class="t">Sub-point ' + j + '</h3><ul><li><b class="c">Madeup v Example ' + n + '</b> <span class="y">[2001]</span>: a made-up holding about widgets.</li>' +
    '<li>Second line about <b class="c">Pretend Ltd v Nobody</b> and the Widgets Act 2001.</li></ul><h3 class="t">Another bit ' + j + '</h3><p>More words here.</p></div>';
  return '<div class="fit"><div class="sheet"><header class="mast"><h1>' + name + '</h1><div class="sub">Made-up subtitle</div></header>' +
    '<div class="cols" style="display:grid;grid-template-columns:1fr 1fr 1fr">' + col(1) + col(2) + col(3) + '</div><div class="foot"><span class="k">REMEMBER</span><span>Made-up reminder ' + n + '.</span></div></div></div>';
}
const HTML = '<!doctype html><html><head><title>Made-up sheet</title><style>.sheet{width:297mm;height:210mm;padding:7mm;box-sizing:border-box;background:#fff;overflow:hidden}</style></head><body>' +
  sheet(1, 'MADE-UP ONE') + sheet(2, 'MADE-UP TWO') + sheet(3, 'MADE-UP THREE') + '</body></html>';
const DOC = { id: 'cs-test', title: 'Made-up cheat sheet', module: 'tort', pages: 3, updatedAt: '2026-01-01T00:00:00Z', html: HTML };
const LIST = { id: 'cs-test', module: 'tort', title: 'Made-up checklist', units: [
  { id: 'to1', n: 1, title: 'Made-up unit about widgets',
    p: [{ id: 'to1p01', t: 'A made-up principle about widgets' }, { id: 'to1p02', t: 'Another made-up principle about sprockets' }],
    c: [{ id: 'to1c01', name: 'Madeup v Example 1 [2001]', pt: 'A made-up holding' }, { id: 'to1c02', name: 'Nowhere v Absent [1999]', pt: 'Not on the poster' }],
    s: [{ id: 'to1s01', name: 'Widgets Act 2001, s 3', pt: 'A made-up section' }] },
  { id: 'to2', n: 2, title: 'Made-up unit about gadgets',
    p: [{ id: 'to2p01', t: 'A made-up gadget principle' }], c: [{ id: 'to2c01', name: 'Pretend Ltd v Nobody (1888)', pt: 'Made-up' }], s: [] }
] };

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
      await fr.waitForFunction(() => window.__bpwb && window.__bp && window.__bpck, null, { timeout: 8000 });
      await fr.evaluate(() => { window.__bpInstant = 1; });
      await fr.waitForTimeout(250);
      return fr;
    };
    const close = () => page.evaluate(() => document.querySelector('#bpClose').click());
    const store = (k) => page.evaluate((k) => window.__mock.store[k], k);

    // No checklist saved for this poster: no button.
    let fr = await open();
    ok(await fr.evaluate(() => document.getElementById('bpCkB').hidden), tag + ': no checklist saved – no Checklist button');
    await close(); await page.waitForTimeout(300);

    await page.evaluate(async (l) => { const db = await window.claude.use('db'); await db.collection('bpcheck').doc(l.id).set(l); }, LIST);
    fr = await open();
    await fr.waitForFunction(() => !document.getElementById('bpCkB').hidden, null, { timeout: 4000 });
    ok(/0%/.test(await fr.textContent('#bpCkB')), tag + ': the Checklist button shows the progress (0%)');
    await fr.click('#bpCkB');
    await fr.waitForSelector('#ckDrawer.open');
    ok((await fr.$$('.ck-u')).length === 2, tag + ': one drop-down per unit');
    ok(/0 of 7 ticked/.test(await fr.textContent('#ckProg')), tag + ': overall progress 0 of 7');
    const dw = await fr.evaluate(() => document.getElementById('ckDrawer').getBoundingClientRect().width);
    ok(phone ? dw >= 389 : dw > 400 && dw < 480, tag + ': the drawer fits the screen (' + Math.round(dw) + 'px)');
    await fr.click('.ck-u[data-u="to1"] > summary');
    ok(await fr.evaluate(() => document.querySelector('.ck-u[data-u="to1"]').open), tag + ': a unit opens');
    const heads = await fr.$$eval('.ck-u[data-u="to1"] .ck-g h4', hs => hs.map(h => h.textContent));
    ok(heads.length === 3 && /Key principles/.test(heads[0]) && /Key cases/.test(heads[1]) && /Key statutes/.test(heads[2]), tag + ': principles, cases and statutes groups');

    // Tick two, untick one.
    await fr.click('[data-row="to1p01"] label');
    await fr.click('[data-row="to1c01"] label');
    ok(/2 of 7/.test(await fr.textContent('#ckProg')) && (await fr.textContent('[data-uc="to1"]')) === '2/5', tag + ': ticks update the unit and overall progress');
    ok(await fr.evaluate(() => document.querySelector('[data-row="to1p01"]').classList.contains('done')), tag + ': a ticked item is crossed through');
    await page.waitForFunction(() => { const d = window.__mock.store['bpticks/cs-test']; return d && d.t.to1p01 === true && d.t.to1c01 === true; }, null, { timeout: 3000 });
    ok(true, tag + ': ticks are saved to the database (first tick creates the record)');
    await fr.click('[data-row="to1c01"] label');
    await page.waitForFunction(() => window.__mock.store['bpticks/cs-test'].t.to1c01 === false, null, { timeout: 3000 });
    ok((await store('bpticks/cs-test')).t.to1p01 === true, tag + ': unticking saves false and keeps the other ticks');
    await fr.waitForFunction(() => /Saved/.test(document.getElementById('ckSave').textContent), null, { timeout: 3000 }).catch(() => {});
    ok(/Saved/.test(await fr.textContent('#ckSave')), tag + ': the drawer says ✓ Saved');

    // Show on poster.
    ok(await fr.$('[data-row="to1c01"] .ck-go') && !(await fr.$('[data-row="to1c02"] .ck-go')), tag + ': 📍 only for cases the poster mentions');
    ok(!!(await fr.$('[data-row="to1s01"] .ck-go')), tag + ': 📍 for a statute the poster mentions');
    await fr.click('[data-row="to1c01"] .ck-go');
    await fr.waitForTimeout(200);
    ok(!(await fr.evaluate(() => __bpck && document.getElementById('ckDrawer').classList.contains('open'))) && (await fr.evaluate(() => __bp.hits())) > 0, tag + ': 📍 closes the drawer and finds it on the poster');
    ok(/Madeup v Example 1/.test(await fr.inputValue('#bpQ')), tag + ': the search box shows what was found');
    await fr.click('#bpCkB');
    await fr.waitForSelector('#ckDrawer.open');
    ok(await fr.evaluate(() => document.querySelector('.ck-u[data-u="to1"]').open), tag + ': reopening the drawer keeps your place');

    // Hide ticked + filter.
    await fr.click('#ckHide');
    ok(!(await fr.$('[data-row="to1p01"]')) && !!(await fr.$('[data-row="to1p02"]')), tag + ': "Hide ticked" hides ticked items');
    await fr.click('#ckHide');
    await fr.fill('#ckF', 'sprockets'); await fr.waitForTimeout(300);
    ok((await fr.$$('.ck-r')).length === 1, tag + ': the filter finds items');
    await fr.fill('#ckF', ''); await fr.waitForTimeout(300);

    // Another device ticks something: it appears live.
    await page.evaluate(async () => { const db = await window.claude.use('db'); await db.collection('bpticks').doc('cs-test').update({ t: { to2p01: true } }); });
    await fr.waitForFunction(() => __bpck.ticks().to2p01 === true, null, { timeout: 3000 });
    ok(/2 of 7/.test(await fr.textContent('#ckProg')), tag + ': ticks from another device appear live');

    // Untick a whole unit (two taps).
    await fr.click('.ck-u[data-u="to2"] > summary');
    await fr.click('[data-untick="to2"]');
    ok(/Tap again/.test(await fr.textContent('[data-untick="to2"]')) && (await fr.evaluate(() => __bpck.ticks().to2p01)) === true, tag + ': "Untick this unit" asks for a second tap');
    await fr.click('[data-untick="to2"]');
    await page.waitForFunction(() => window.__mock.store['bpticks/cs-test'].t.to2p01 === false, null, { timeout: 3000 });
    ok(true, tag + ': the second tap unticks the unit and saves it');

    // Tick, then close at once: still saved.
    await fr.click('[data-row="to1p02"] label');
    await close();
    await page.waitForTimeout(600);
    ok((await store('bpticks/cs-test')).t.to1p02 === true, tag + ': a tick made just before closing is saved');

    // Reopen: remembered.
    fr = await open();
    await fr.waitForFunction(() => __bpck.list(), null, { timeout: 4000 });
    await fr.click('#bpCkB');
    await fr.waitForSelector('#ckDrawer.open');
    ok(await fr.evaluate(() => document.querySelector('[data-row="to1p01"] input').checked && document.querySelector('[data-row="to1p02"] input').checked && !document.querySelector('[data-row="to1c01"] input').checked), tag + ': reopening the poster remembers every tick');
    ok(/2 of 7/.test(await fr.textContent('#ckProg')), tag + ': progress is remembered (2 of 7)');
    await fr.click('#ckClose');

    // A note typed and the poster closed straight away (no Escape, no waiting): still saved.
    await fr.evaluate(() => __bp.tap('.sheet[data-bp-id="s2"] .col:nth-child(2) h3'));
    await fr.evaluate(() => __bp.tap('.sheet[data-bp-id="s2"] .col:nth-child(2) h3'));
    await fr.waitForTimeout(100);
    await fr.click('#wbBar [data-tool="note"]');
    const h3 = await fr.evaluate(() => { const r = document.querySelector('.sheet[data-bp-id="s2"] .col:nth-child(2) h3:nth-of-type(2)').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    const off = await page.evaluate(() => { const r = document.querySelector('#bpFrame').getBoundingClientRect(); return { x: r.left, y: r.top }; });
    if (phone) await page.touchscreen.tap(off.x + h3.x, off.y + h3.y + 40); else await page.mouse.click(off.x + h3.x, off.y + h3.y + 40);
    await fr.waitForSelector('textarea.wb-ed');
    await fr.type('textarea.wb-ed', 'Typed then closed at once');
    await close();
    await page.waitForTimeout(700);
    let notes = await page.evaluate(() => Object.keys(window.__mock.store).filter(k => k.indexOf('bpboard/cs-test/items/') === 0).map(k => window.__mock.store[k]));
    ok(notes.some(n => n.t === 'note' && n.s === 'Typed then closed at once'), tag + ': a note still being typed when the poster closes is saved');
    ok(!(await page.$('#bpOverlayClosing')) && !(await page.$('#bpOverlay')), tag + ': the poster closes fully once everything is sent');

    // A fact check still running when the poster closes: the result is saved onto the note.
    fr = await open();
    const nid = await fr.evaluate(() => Object.values(__bpwb.items).filter(i => i.t === 'note')[0].id);
    await page.evaluate(() => { window.__sampleDelay = 400; });
    await fr.evaluate((id) => __bpwb.check(id), nid);
    await fr.waitForTimeout(60);
    await close();
    await page.waitForFunction((id) => { const n = window.__mock.store['bpboard/cs-test/items/' + id]; return n && n.chk && n.chk.v; }, nid, { timeout: 5000 }).catch(() => {});
    const saved = await store('bpboard/cs-test/items/' + nid);
    ok(saved && saved.chk && /correct|partly|wrong|unsure/.test(saved.chk.v) && saved.chk.txt === 'Typed then closed at once', tag + ': a fact check that finishes after closing is saved on the note');
    await page.evaluate(() => { window.__sampleDelay = 0; });
    fr = await open();
    await fr.waitForSelector('.wb-chk', { timeout: 4000 }).catch(() => {});
    ok(await fr.evaluate((id) => !!(__bpwb.items[id] && __bpwb.items[id].chk && __bpwb.items[id].chk.v !== 'busy'), nid), tag + ': and it shows when you come back');

    // A failed save is retried.
    await page.evaluate(() => { window.__failSets = 1; });
    await fr.evaluate((id) => __bpwb.startEdit(id), nid);
    await fr.waitForSelector('textarea.wb-ed');
    await fr.type('textarea.wb-ed', ' again');
    await fr.press('textarea.wb-ed', 'Escape');
    await fr.waitForFunction(() => /Not saved/.test(document.getElementById('wbSave').textContent), null, { timeout: 3000 }).catch(() => {});
    ok(/Not saved/.test(await fr.textContent('#wbSave')), tag + ': a failed save says so');
    await page.waitForFunction((id) => { const n = window.__mock.store['bpboard/cs-test/items/' + id]; return n && /again$/.test(n.s); }, nid, { timeout: 6000 }).catch(() => {});
    ok(/again$/.test((await store('bpboard/cs-test/items/' + nid)).s), tag + ': and it is tried again until it saves');
    ok(errs.length === 0, tag + ': no page errors ' + errs.join(' | '));
    await ctx.close();
  }
  await b.close();
})();
