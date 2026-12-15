// J.U.R.I.S. v2 galaxy: opens full screen with WebGL planets (or the 2D fallback), invented planet names, two clicks to any
// card (planet console lists every card), briefings condensed from the card ONLY and checked, Full card word for word,
// accuracy guards, the 12 transitions, search, star map, filter, Test me, drag/throw spring, scan, stillness, Esc.
const { chromium } = require('playwright');
const path = require('path');
const T = __dirname;
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };

async function start(b, extra) {
  const ctx = await b.newContext({ viewport: { width: 1360, height: 860 } });
  await ctx.route(/cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net|fonts\.g/, r => r.abort());
  await ctx.addInitScript({ path: path.join(T, 'sample_seed.js') });
  await ctx.addInitScript({ path: path.join(T, 'mockclaude.js') });
  await ctx.addInitScript(() => { window.__jrTest = true; });
  if (extra) await ctx.addInitScript(extra);
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.goto('file://' + path.join(T, 'online_wrapped.html'));
  await page.evaluate(() => { window.name = ''; sessionStorage.removeItem('__mockdb'); localStorage.removeItem('lawRevisionApp.v1.jrbriefs'); localStorage.removeItem('lawRevisionApp.v1.jrplanets'); });
  await page.reload();
  await page.waitForFunction(() => document.querySelector('#statTotal').textContent !== '0');
  return { ctx, page, errs };
}
const settle = (page) => page.waitForFunction(() => !window.__jr.fxBusy, null, { timeout: 5000 }).catch(() => {}).then(() => page.waitForTimeout(900));
const cardsOf = 'Object.keys(P.A.topics).map(k => window.__jr.ix.topics[k].cards).flat()';
// a planet whose centre is on screen and clear of the header, the log and the panel
const onScreen = (page, pred) => page.evaluate((pred) => {
  const f = new Function('p', 'return ' + (pred || 'true'));
  const panel = document.querySelector('#jrPanel'), R = panel && !panel.hidden ? panel.getBoundingClientRect().left - 10 : innerWidth - 20;
  const list = window.__jr.planets.filter(f).map(p => ({ p, s: window.__jrW2S(p.x, p.y) })).filter(o => o.s.x > 40 && o.s.x < R && o.s.y > 130 && o.s.y < innerHeight - 40 && !(o.s.x < 560 && o.s.y > innerHeight - 170));
  return list.length ? { key: list[0].p.key, x: list[0].s.x, y: list[0].s.y } : null;
}, pred);
const panelText = (page) => page.evaluate(() => document.querySelector('#jrPanel').textContent);

(async () => {
  const b = await chromium.launch();
  const { ctx, page, errs } = await start(b);
  ok(await page.isVisible('#jrBtn'), 'toolbar has the J.U.R.I.S. button');
  await page.click('#jrBtn'); await page.waitForTimeout(2500);
  ok(await page.isVisible('#jrRoot'), 'opens full screen');
  const info = await page.evaluate(() => ({ gl: !!window.__jr.G, planets: window.__jr.planets.length, areas: Object.keys(window.__jr.ix.areas).length, sys: window.__jr.sys.length, log: document.querySelector('#jrLog').textContent }));
  ok(info.gl, 'the planets are drawn with WebGL');
  ok(info.planets === info.areas && info.sys >= 2, 'one planet per area (' + info.planets + ') in ' + info.sys + ' star systems');
  await page.waitForFunction(() => /J\.U\.R\.I\.S\. online/.test(document.querySelector('#jrLog').textContent), null, { timeout: 4000 }).catch(() => {});
  ok(/J\.U\.R\.I\.S\. online/.test(await page.textContent('#jrLog')), 'it greets you');
  const px = await page.evaluate(() => { const c = document.querySelector('#jrCanvas'), gl = window.__jr.G.gl, W = c.width, H = c.height, d = new Uint8Array(4); let lit = 0; for (const [fx, fy] of [[0.5, 0.5], [0.1, 0.1], [0.9, 0.9], [0.1, 0.9], [0.9, 0.1]]) { gl.readPixels((W * fx) | 0, (H * fy) | 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, d); lit += d[0] + d[1] + d[2] > 6 ? 1 : 0; } return lit; });
  ok(px >= 4, 'space is drawn across the whole screen, not just a corner (' + px + '/5 points lit)');
  // Planet names: invented once by Claude, saved, never real planets
  await page.waitForFunction(() => window.__jr.planets.every(p => /^Mockworld/.test(p.look.name)), null, { timeout: 5000 }).catch(() => {});
  ok(await page.evaluate(() => window.__jr.planets.every(p => /^Mockworld/.test(p.look.name))), 'planets get their invented names');
  ok(await page.evaluate(() => /JURIS PLANET NAMES/.test(window.__mock.jrnames || '') && /Never a real planet/.test(window.__mock.jrnames)), 'the names prompt asks for fictional names inspired by the topic');
  const saved = await page.evaluate(() => window.claude.use('db').then(db => db.collection('jrmeta').doc('planets').get()).then(d => d.exists ? d.data().list.length : 0));
  ok(saved === info.planets, 'the names are saved once for next time (' + saved + ')');
  // Stillness: once settled, planets do not move at all (only their surfaces spin)
  await page.waitForTimeout(2500);
  const snap = () => page.evaluate(() => window.__jr.planets.map(p => window.__jrW2S(p.x, p.y)).map(p => [p.x, p.y]));
  const s1 = await snap(); await page.waitForTimeout(1200); const s2 = await snap();
  const maxMove = Math.max(...s1.map((p, i) => Math.hypot(p[0] - s2[i][0], p[1] - s2[i][1])));
  ok(maxMove < 0.01, 'the galaxy holds still (moved ' + maxMove.toFixed(3) + ' px in 1.2 s)');
  const fit = await page.evaluate(() => window.__jr.planets.filter(p => { const s = window.__jrW2S(p.x, p.y); return s.x < 0 || s.y < 60 || s.x > innerWidth || s.y > innerHeight; }).length);
  ok(fit === 0, 'the whole galaxy fits on screen');

  // Two clicks to a card: click a planet (real mouse) → its console lists every card of that area
  const tgt = await onScreen(page, "p.m === 'contract' && p.A.n >= 4") || await onScreen(page);
  await page.mouse.click(tgt.x, tgt.y); await settle(page);
  ok(await page.evaluate((k) => !!window.__jr.focus && window.__jr.focus.key === k, tgt.key), 'clicking a planet lands on it');
  const listed = await page.evaluate((cardsOf) => { const P = window.__jr.focus; return { items: [...document.querySelectorAll('#jrPanel .jr-item')].map(b => b.getAttribute('data-jrcard')), want: eval(cardsOf).map(e => e.id) }; }, cardsOf);
  ok(listed.items.length === listed.want.length && listed.want.every(id => listed.items.includes(id)), 'the planet console lists every card on it (' + listed.items.length + ')');
  ok(await page.evaluate(() => window.__jr.moons.length > 0), 'its topics orbit as moons');
  // Filter
  const first = await page.evaluate(() => { const id = document.querySelector('#jrPanel .jr-item').getAttribute('data-jrcard'), e = window.__jrCards().find(x => x.id === id); return { id: e.id, name: e.name, ratio: e.ratio }; });
  await page.fill('#jrFilt', first.name.split(' ')[0]);
  const vis = await page.evaluate(() => [...document.querySelectorAll('#jrPanel .jr-item')].filter(b => b.offsetParent).length);
  ok(vis >= 1 && vis < listed.items.length, 'the filter narrows the list (' + vis + ' of ' + listed.items.length + ')');
  await page.fill('#jrFilt', '');
  // Open a card → briefing
  await page.click('#jrPanel .jr-item[data-jrcard="' + first.id + '"]'); await page.waitForTimeout(400);
  await page.waitForFunction((n) => document.querySelector('#jrName').textContent === n, first.name, { timeout: 4000 }).catch(() => {});
  ok((await page.textContent('#jrName')) === first.name, 'clicking a card opens its briefing (the name decodes)');
  await page.waitForFunction(() => /checked against it/.test(document.querySelector('#jrPanel').textContent), null, { timeout: 8000 }).catch(() => {});
  const br = await page.evaluate(() => ({ t: document.querySelector('#jrPanel').textContent, pts: [...document.querySelectorAll('#jrPanel .jr-pts li span')].map(s => s.textContent), gist: (document.querySelector('#jrPanel .jr-gist p') || {}).textContent }));
  ok(/Condensed from your card and checked against it/.test(br.t), 'the briefing is condensed and checked');
  ok(br.gist === 'Mock gist for ' + first.id + '.', 'it has THE GIST');
  ok(br.pts.includes('Mock rule point.') && br.pts.includes('Checked and corrected second point.') && !br.pts.includes('Mock test point.'), 'the checker\'s fix replaces the wrong bullet');
  ok(br.pts.includes('A point the first draft left out.'), 'a point the check found missing is added');
  ok(await page.evaluate(() => /HARD RULES: use ONLY what each card says/.test(window.__mock.jrbrief) && /strict checker/.test(window.__mock.jrcheck)), 'both prompts insist on the card only');
  const bdoc = await page.evaluate(() => Object.keys(JSON.parse(sessionStorage.getItem('__mockdb') || '{}')).filter(k => /jrbrief/.test(k)).length);
  ok(bdoc >= 1, 'checked briefings are saved (' + bdoc + ')');
  const calls = await page.evaluate(() => window.__mock.jrbriefs);
  // Same topic's other cards were done in the same batch: no new call
  if (await page.isEnabled('[data-jr="next"]')) {
    await page.click('[data-jr="next"]'); await page.waitForTimeout(600);
    ok(await page.evaluate((c) => window.__mock.jrbriefs === c, calls) && /checked against it/.test(await panelText(page)), 'the next card is already briefed (batched, no extra call)');
    await page.click('[data-jr="prev"]'); await page.waitForTimeout(400);
  }
  // Full card word for word
  await page.click('[data-jr="full"]'); await page.waitForTimeout(300);
  ok((await page.textContent('#jrPanel .jr-rule p')).trim() === first.ratio.trim(), '"Full card" shows the card word for word');
  await page.click('[data-jr="full"]'); await page.waitForTimeout(200);
  ok(await page.isVisible('#jrPanel .jr-pts'), 'and back to the briefing');
  // Test me on the card
  await page.click('[data-jr="quizme"]'); await page.waitForTimeout(300);
  ok(await page.evaluate(() => document.querySelector('#jrPanel .jr-body').classList.contains('jr-hidden')), 'Test me hides the answer');
  await page.click('[data-jr="reveal"]'); await page.waitForTimeout(200);
  ok(await page.isVisible('#jrPanel .jr-pts'), 'Reveal shows it');
  await page.click('[data-jr="rate"][data-s="1"]'); await page.waitForTimeout(300);
  ok(/Saved to your progress/.test(await panelText(page)), 'your rating is saved to progress');
  await page.evaluate(() => { window.__jr.quiz = false; });
  await page.click('[data-jr="back"]'); await page.waitForTimeout(400);
  ok(await page.isVisible('#jrFilt'), '‹ back returns to the planet console');

  // Accuracy guard: a bullet naming a case that is not on the card is dropped
  await page.evaluate(() => { window.__jrBadCase = true; });
  const fresh = (page) => page.evaluate((cardsOf) => { const done = (P) => eval(cardsOf).some(e => window.__jr.briefs && window.__jr.briefs[e.id]); const P = window.__jr.planets.find(P => P !== window.__jr.focus && !done(P)); return eval(cardsOf)[0].id; }, cardsOf);
  const other = await fresh(page), before = await page.evaluate(() => window.__mock.jrbriefs);
  await page.evaluate((id) => window.__jrGo.card(id), other); await settle(page);
  await page.waitForFunction(() => /checked against it/.test(document.querySelector('#jrPanel').textContent), null, { timeout: 8000 }).catch(() => {});
  ok(await page.evaluate((c) => window.__mock.jrbriefs > c, before) && /checked against it/.test(await panelText(page)) && !/Madeup v Nobody/.test(await panelText(page)), 'a bullet naming a case not on the card is dropped');
  // A failed check: shown as not double-checked
  await page.evaluate(() => { window.__jrBadCase = false; window.__jrCheckFail = true; });
  const third = await fresh(page);
  await page.evaluate((id) => window.__jrGo.card(id), third); await settle(page);
  await page.waitForFunction(() => /not double-checked yet/.test(document.querySelector('#jrPanel').textContent), null, { timeout: 8000 }).catch(() => {});
  ok(/not double-checked yet/.test(await panelText(page)), 'if the check fails the briefing says it is not double-checked');
  await page.evaluate(() => { window.__jrCheckFail = false; });

  // Every transition runs and cleans up
  await page.evaluate(() => window.__jrGo.home()); await settle(page);
  const names = await page.evaluate(() => window.__jrFxNames);
  ok(names.length >= 12, names.length + ' different transitions');
  let n = 0;
  for (const nm of names) {
    await page.evaluate(([nm, i]) => { window.__jrForceFx = nm; const ps = window.__jr.planets; let p = ps[i % ps.length]; if (p === window.__jr.focus) p = ps[(i + 1) % ps.length]; window.__jrGo.planet(p.key); }, [nm, n++]);
    ok(await page.evaluate(() => window.__jr.fxBusy || !!document.querySelector('#jrRoot').getAttribute('data-fx')), 'transition "' + nm + '" starts');
    await page.waitForFunction(() => !window.__jr.fxBusy, null, { timeout: 4000 }).catch(() => {});
    const st = await page.evaluate(() => ({ busy: window.__jr.fxBusy, fx: document.querySelector('#jrRoot').getAttribute('data-fx'), anims: document.querySelector('#jrStage').getAnimations().length, cover: getComputedStyle(document.querySelector('#jrCover')).display, boom: document.querySelectorAll('#jrRoot .jr-shard, #jrRoot .jr-drop').length }));
    ok(!st.busy && st.fx === nm && st.anims === 0 && st.cover === 'none' && !st.boom, 'transition "' + nm + '" plays and cleans up');
  }
  await page.evaluate(() => { window.__jrForceFx = null; window.__jr.fxLast = []; });
  const seq = [];
  for (let i = 0; i < 8; i++) {
    await page.evaluate((i) => { const ps = window.__jr.planets; let p = ps[(i * 3 + 1) % ps.length]; if (p === window.__jr.focus) p = ps[(i * 3 + 2) % ps.length]; window.__jrGo.planet(p.key); }, i); await settle(page);
    seq.push(await page.evaluate(() => document.querySelector('#jrRoot').getAttribute('data-fx')));
  }
  ok(seq.every((x, i) => seq.slice(Math.max(0, i - 3), i).indexOf(x) === -1), 'random each time, never one of the last three: ' + seq.join(', '));
  ok(new Set(seq).size >= 5, 'a good mix of transitions');

  // Search
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await page.keyboard.press('/'); await page.keyboard.type('Carlill');
  ok(/Carlill/.test(await page.textContent('#jrRes')), 'search finds a card');
  await page.keyboard.press('Enter'); await settle(page);
  await page.waitForFunction(() => /Carlill/.test(document.querySelector('#jrName').textContent), null, { timeout: 8000 }).catch(() => {});
  ok(/Carlill/.test(await page.textContent('#jrName')), 'choosing it flies there and opens it ' + (await page.evaluate(() => JSON.stringify({ card: window.__jr.card && window.__jr.card.name, view: window.__jr.view, busy: window.__jr.fxBusy, name: document.querySelector('#jrName') && document.querySelector('#jrName').textContent }))));
  // Star map
  await page.click('[data-jr="map"]'); await page.waitForTimeout(400);
  ok(await page.isVisible('#jrMap'), 'the star map opens');
  const mapCards = await page.evaluate(() => document.querySelectorAll('#jrMap [data-jrcard]').length);
  ok(mapCards === await page.evaluate(() => window.__jrCards().length), 'the star map lists every card (' + mapCards + ')');
  const mc = await page.evaluate(() => { const b = [...document.querySelectorAll('#jrMap [data-jrcard]')].find(b => !/Carlill/.test(b.textContent)); b.closest('details.jr-mpl').open = true; b.closest('details.jr-msys').open = true; return b.getAttribute('data-jrcard'); });
  await page.click('#jrMap [data-jrcard="' + mc + '"]'); await settle(page);
  ok(await page.evaluate((id) => !!window.__jr.card && window.__jr.card.id === id, mc), 'a card in the star map opens it');
  if (await page.isVisible('#jrMap')) { await page.click('#jrMap [data-jr="map"]'); await page.waitForTimeout(300); }
  ok(await page.isHidden('#jrMap'), 'and the map closes');
  // Planet Test me
  await page.click('[data-jr="back"]'); await page.waitForTimeout(400);
  await page.click('[data-jr="ptest"]'); await settle(page);
  ok(await page.evaluate(() => window.__jr.quiz && !!window.__jr.card && document.querySelector('#jrPanel .jr-body').classList.contains('jr-hidden')), '🎯 Test me on a planet quizzes you on one of its cards');
  // Drag and throw a planet: it springs back home and stops dead
  await page.evaluate(() => { window.__jr.quiz = false; window.__jrGo.home(); }); await settle(page);
  const d = await onScreen(page);
  await page.mouse.move(d.x, d.y); await page.mouse.down(); await page.mouse.move(d.x + 50, d.y + 20, { steps: 4 }); await page.mouse.move(d.x + 140, d.y + 40, { steps: 3 }); await page.mouse.up();
  const off1 = await page.evaluate((k) => { const p = window.__jr.pmap[k]; return Math.hypot(p.ox || 0, p.oy || 0); }, d.key);
  ok(off1 > 5, 'planets can be grabbed and thrown (' + off1.toFixed(0) + ')');
  await page.waitForTimeout(4000);
  const off2 = await page.evaluate((k) => { const p = window.__jr.pmap[k]; return [p.ox || 0, p.oy || 0, p.vx || 0, p.vy || 0]; }, d.key);
  ok(off2.every(v => v === 0), 'and it springs back home and stops completely ' + off2.join(','));
  // Scan
  await page.click('[data-jr="scan"]');
  await page.waitForFunction(() => /Memory scan on/.test(document.querySelector('#jrLog').textContent), null, { timeout: 4000 }).catch(() => {});
  ok(/Memory scan on/.test(await page.textContent('#jrLog')), 'memory scan colours the planets');
  // Esc out
  for (let i = 0; i < 5 && await page.isVisible('#jrRoot'); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(700); }
  ok(await page.isHidden('#jrRoot'), 'Esc takes you back out');
  ok(errs.length === 0, 'no page errors ' + errs.join(' | '));
  await ctx.close();

  // Without WebGL: the 2D fallback still works
  const f = await start(b, () => { window.__jrNoGL = true; });
  await f.page.click('#jrBtn'); await f.page.waitForTimeout(2500);
  ok(await f.page.evaluate(() => window.__jr.G === null), 'without WebGL it falls back');
  const lit2 = await f.page.evaluate(() => { const c = document.querySelector('#jrOver'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4 * 97) if (d[i + 3] > 0) n++; return n; });
  ok(lit2 > 200, 'and still draws the galaxy');
  const fp = await onScreen(f.page);
  await f.page.mouse.click(fp.x, fp.y); await settle(f.page);
  ok(await f.page.isVisible('#jrFilt'), 'and clicking a planet still opens its console');
  ok(f.errs.length === 0, 'no page errors without WebGL ' + f.errs.join(' | '));
  await b.close();
})();
