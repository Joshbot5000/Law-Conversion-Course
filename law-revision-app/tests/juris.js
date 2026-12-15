// J.U.R.I.S. knowledge hub: opens full screen, the web builds, clicks dive in with a random transition (never one of the last
// three), every transition runs without errors, cards show the card's own text word for word, search, test-me, drag/throw, Esc.
const { chromium } = require('playwright');
const path = require('path');
const T = __dirname;
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1360, height: 860 } });
  await ctx.route(/cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net|fonts\.g/, r => r.abort());
  await ctx.addInitScript({ path: path.join(T, 'sample_seed.js') });
  await ctx.addInitScript({ path: path.join(T, 'mockclaude.js') });
  await ctx.addInitScript(() => { window.__jrTest = true; });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.goto('file://' + path.join(T, 'online_wrapped.html'));
  await page.evaluate(() => { sessionStorage.removeItem('__mockdb'); });
  await page.reload();
  await page.waitForFunction(() => document.querySelector('#statTotal').textContent !== '0');
  ok(await page.isVisible('#jrBtn'), 'toolbar has the J.U.R.I.S. button');
  await page.click('#jrBtn');
  await page.waitForTimeout(1500);
  ok(await page.isVisible('#jrRoot'), 'opens full screen');
  const info = await page.evaluate(() => ({ n: window.__jr.vis.length, mods: window.__jr.vis.filter(x => x.kind === 'mod').length, log: document.querySelector('#jrLog').textContent }));
  ok(info.mods >= 2 && info.n > info.mods, 'the web shows modules and areas (' + info.n + ' nodes)');
  ok(/J\.U\.R\.I\.S\. online/.test(info.log), 'it greets you');
  const lit = await page.evaluate(() => { const c = document.querySelector('#jrCanvas'), g = c.getContext('2d'), d = g.getImageData(c.width / 2 - 40, c.height / 2 - 40, 80, 80).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i + 2]; return s; });
  ok(lit > 50000, 'the core is drawn');
  await page.waitForTimeout(1500);
  const off = await page.evaluate(() => window.__jr.vis.filter(n => { const p = window.__jrW2S(n.x, n.y); return p.x < 0 || p.y < 60 || p.x > innerWidth || p.y > innerHeight; }).map(n => n.label));
  ok(off.length === 0, 'the whole web fits on screen ' + off.join(', '));
  // Nothing shakes: once settled, the bubbles and the camera stand still.
  await page.waitForTimeout(3500);
  const snap = () => page.evaluate(() => window.__jr.vis.map(n => window.__jrW2S(n.x, n.y)).map(p => [p.x, p.y]));
  const s1 = await snap(); await page.waitForTimeout(1200); const s2 = await snap();
  const maxMove = Math.max(...s1.map((p, i) => Math.hypot(p[0] - s2[i][0], p[1] - s2[i][1])));
  ok(maxMove < 0.5, 'the web settles and holds still (moved ' + maxMove.toFixed(2) + ' px in 1.2 s)');
  const pos = async (sel) => page.evaluate((sel) => { const n = window.__jr.vis.filter(new Function('n', 'return ' + sel))[0]; if (!n) return null; const p = window.__jrW2S(n.x, n.y); return { x: p.x, y: p.y, id: n.id, label: n.label, e: n.e ? { name: n.e.name, ratio: n.e.ratio } : null }; }, sel);
  const settle = () => page.waitForFunction(() => !window.__jr.fxBusy, null, { timeout: 4000 }).then(() => page.waitForTimeout(900));
  // Dive: module → area → card
  let m = await pos("n.kind === 'mod' && n.m === 'contract'");
  await page.mouse.click(m.x, m.y); await settle();
  for (let i = 0; i < 4 && !(await page.evaluate(() => !!window.__jr.area)); i++) { const a = await pos("n.kind === 'area' && n.m === 'contract'"); const hit = await page.evaluate((c) => { const h = window.__jrHit(c.x, c.y); return [h && h.id, window.__jr.fxBusy, !!window.__jr.drag, !!window.__jr.pan]; }, a); if (i) console.log('  (retry area: ' + JSON.stringify(hit) + ' ' + a.id + ' ' + Math.round(a.x) + ',' + Math.round(a.y) + ')'); await page.mouse.click(a.x, a.y); await settle(); }
  let topicOpen = await page.evaluate(() => !!window.__jr.area);
  ok(topicOpen, 'clicking an area opens it');
  if (!(await page.evaluate(() => window.__jr.topic))) { const t = await pos("n.kind === 'topic'"); await page.mouse.click(t.x, t.y); await settle(); }
  const cardsShown = await page.evaluate(() => window.__jr.vis.filter(x => x.kind === 'card').length);
  ok(cardsShown > 0, 'a topic blooms into its cards (' + cardsShown + ')');
  let c;
  for (let i = 0; i < 4 && !(await page.isVisible('#jrPanel')); i++) {
    c = await pos("n.kind === 'card'");
    const hit = await page.evaluate((c) => { const h = window.__jrHit(c.x, c.y); return h ? h.id : null; }, c);
    if (i) console.log('  (retry card click: hit ' + hit + ' wanted ' + c.id + ' at ' + Math.round(c.x) + ',' + Math.round(c.y) + ')');
    await page.mouse.click(c.x, c.y); await settle();
  }
  ok(await page.isVisible('#jrPanel'), 'clicking a card opens the panel');
  ok((await page.textContent('#jrName')) === c.e.name, 'the panel shows the card\'s name');
  ok((await page.textContent('#jrPanel .jr-rule p')).trim() === c.e.ratio.trim(), 'the rule is the card\'s own text, word for word');
  ok(/›/.test(await page.textContent('#jrTrail')), 'the trail shows where you are');
  // Every transition runs cleanly.
  const names = await page.evaluate(() => window.__jrFxNames);
  ok(names.length >= 12, names.length + ' different transitions');
  for (const nm of names) {
    await page.evaluate((nm) => { window.__jrForceFx = nm; }, nm);
    await page.evaluate(() => { const v = window.__jr.vis.filter(n => n.kind === 'card'); window.__jrClick(v[(Math.random() * v.length) | 0], { x: 300, y: 300 }); });
    ok(await page.evaluate(() => window.__jr.fxBusy || !!document.querySelector('#jrRoot').getAttribute('data-fx')), 'transition "' + nm + '" starts');
    await page.waitForFunction(() => !window.__jr.fxBusy, null, { timeout: 4000 }).catch(() => {});
    const st = await page.evaluate(() => ({ busy: window.__jr.fxBusy, fx: document.querySelector('#jrRoot').getAttribute('data-fx'), anims: document.querySelector('#jrStage').getAnimations().length, cover: getComputedStyle(document.querySelector('#jrCover')).display, boom: !!document.querySelector('.jr-boom') }));
    ok(!st.busy && st.fx === nm && st.anims === 0 && st.cover === 'none' && !st.boom, 'transition "' + nm + '" plays and cleans up');
  }
  await page.evaluate(() => { window.__jrForceFx = null; window.__jr.fxLast = []; });
  const seq = [];
  for (let i = 0; i < 8; i++) {
    await page.evaluate(() => { const v = window.__jr.vis.filter(n => n.kind === 'card'); window.__jrClick(v[(Math.random() * v.length) | 0], { x: 300, y: 300 }); }); await settle();
    seq.push(await page.evaluate(() => document.querySelector('#jrRoot').getAttribute('data-fx')));
  }
  ok(seq.every((x, i) => seq.slice(Math.max(0, i - 3), i).indexOf(x) === -1), 'random each time, never one of the last three: ' + seq.join(', '));
  ok(new Set(seq).size >= 5, 'a good mix of transitions');
  // Search
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await page.keyboard.press('/');
  await page.keyboard.type('Carlill');
  ok(/Carlill/.test(await page.textContent('#jrRes')), 'search finds a card');
  await page.keyboard.press('Enter'); await settle();
  ok(/Carlill/.test(await page.textContent('#jrName')), 'choosing it flies there and opens it');
  // Test me
  await page.click('[data-jr="quizme"]'); await page.waitForTimeout(700);
  ok(await page.isHidden('#jrPanel .jr-body'), 'Test me hides the answer');
  await page.click('[data-jr="reveal"]');
  ok(await page.isVisible('#jrPanel .jr-rule'), 'Reveal shows it');
  await page.click('[data-jr="rate"][data-s="1"]');
  ok(/Saved to your progress/.test(await page.textContent('#jrPanel')), 'your rating is saved to progress');
  // Drag and throw a node
  await page.click('[data-jr="close"]'); await page.waitForTimeout(400);
  const d = await pos("n.kind !== 'core' && (p => p.x > 60 && p.y > 160 && p.x < innerWidth - 60 && p.y < innerHeight - 160)(window.__jrW2S(n.x, n.y))");
  await page.mouse.move(d.x, d.y); await page.mouse.down(); await page.mouse.move(d.x + 60, d.y + 20, { steps: 4 }); await page.mouse.move(d.x + 160, d.y + 40, { steps: 3 }); await page.mouse.up();
  const moved = await page.evaluate((id) => { const n = window.__jr.nodes[id]; return Math.abs(n.vx) + Math.abs(n.vy); }, d.id);
  if (moved <= 1) console.log('  throw debug', JSON.stringify(d), JSON.stringify(await page.evaluate(() => ({ heat: window.__jr.heat, drag: !!window.__jr.drag, pan: !!window.__jr.pan, k: window.__jr.cam.k }))));
  ok(moved > 1, 'nodes can be grabbed and thrown');
  // Scan mode
  await page.click('[data-jr="scan"]');
  await page.waitForFunction(() => /Memory scan on/.test(document.querySelector('#jrLog').textContent), null, { timeout: 4000 }).catch(() => {});
  ok(/Memory scan on/.test(await page.textContent('#jrLog')), 'memory scan colours the web');
  await page.screenshot({ path: '/tmp/juris-test.png' });
  // Esc out
  await page.keyboard.press('Escape'); await settle();
  await page.keyboard.press('Escape'); await page.waitForTimeout(700);
  ok(await page.isHidden('#jrRoot'), 'Esc takes you back out');
  ok(errs.length === 0, 'no page errors ' + errs.join(' | '));
  await b.close();
})();
