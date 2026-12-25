// Levelling the field: weak KINDS of question are tracked (memory/perf.wk), fed back into quizzes (question shapes, cards) and
// Define it (card kinds), a wrong quiz answer brings the principles behind it into the daily set, and the Run-in panel shows it.
// Made-up data only.
const { chromium } = require('playwright');
const path = require('path');
const T = __dirname;
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.route(/cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net|fonts\.g/, r => r.abort());
  await ctx.addInitScript(() => { window.__mxTest = true; });
  for (const f of ['sample_seed.js', 'mockclaude.js', 'fixtures/mastery_lists.js']) await ctx.addInitScript({ path: path.join(T, f) });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' ')));
  await page.goto('file://' + path.join(T, 'online_wrapped.html'));
  await page.waitForFunction(() => document.querySelector('#statTotal').textContent !== '0');
  await page.evaluate(async () => { await window.__mxSeed(); await window.__mx.load(true); });

  // nothing known yet: the panel says so, nothing counts as weak
  ok(/Nothing stands out yet/.test(await page.evaluate(() => window.__wk.html())), 'no evidence yet: the panel says nothing stands out');

  // question shapes: shape 1 mostly wrong, others right -> shape 1 is weak and goes in the bag twice
  const shp = await page.evaluate(() => {
    const W = window.__wk;
    for (let i = 0; i < 5; i++) { W.add('q:1', i === 0); W.add('q:0', true); W.add('q:2', true); W.add('q:3', i !== 4); }
    const weak = W.weakest('q', [0, 1, 2, 3, 4, 5, 6, 7], 3).map(x => x.id), bag = W.bag(), T = W.types();
    return { weak, twice: bag.filter(t => t === T[1]).length, len: bag.length, n: T.length, stored: JSON.stringify(W.perf().wk['q:1']) };
  });
  ok(shp.weak.join() === '1', 'the shape you get wrong is picked out, a mostly-right one is not (' + shp.weak.join() + ')');
  ok(shp.twice === 2 && shp.len === shp.n + 1, 'that shape is in the quiz bag twice, every other shape still once (' + shp.len + ')');
  ok(/^\[5,1,\d+\]$/.test(shp.stored), 'tracked in memory/perf (asked, right, last wrong): ' + shp.stored);

  // a quiz answer records its shape; a guess that happened to be right doesn't count as right
  const qa = await page.evaluate(() => {
    const W = window.__wk, st = window.__mx.state(), e = st.entries[0];
    W.quizAnswer({ cards: [e.id], topic: e.topic, qt: 6, stem: 's', question: 'q', options: ['a', 'b', 'c', 'd', 'e'], answer: 0, level: 3 }, 0, true, 'guess');
    W.quizAnswer({ cards: [e.id], topic: e.topic, qt: 6, stem: 's', question: 'q', options: ['a', 'b', 'c', 'd', 'e'], answer: 0, level: 3 }, 0, true, 'sure');
    return W.perf().wk['q:6'].slice(0, 2).join();
  });
  ok(qa === '2,1', 'quiz answers are counted per question shape; a lucky guess is not counted as right (' + qa + ')');

  // a wrong quiz answer on a card brings the principle behind it (same authority) into today's set, even though it isn't due
  const nd = await page.evaluate(async () => {
    const X = window.__mx, st = X.state(), W = window.__wk;
    const base = st.entries.find(x => x.type === 'case');
    st.entries.push(Object.assign({}, base, { id: 'wkcard1', module: 'contract', name: 'Alpha v Beta', topic: 'Offer' }), Object.assign({}, base, { id: 'wkcard2', module: 'contract', name: 'Gamma v Delta', topic: 'Offer' }));
    X.mx.mem['lexicon-contract'] = { lxc1p01: [30, 5, Date.now() - 86400000, Date.now() + 20 * 86400000, 3, 0, 3] };
    X.mx.days = {}; X.mx.cfg.min = 60;
    const before = X.dayPlan().set.map(i => i.id).indexOf('lxc1p01');
    W.quizAnswer({ cards: ['wkcard1'], topic: 'contract|Offer', qt: 2, stem: 's', question: 'q', options: ['a', 'b', 'c', 'd', 'e'], answer: 0, level: 3 }, 1, false, 'sure');
    X.mx.days = {};
    const after = X.dayPlan().set.map(i => i.id).indexOf('lxc1p01'), nudged = X.nudged(X.mx.byId.lxc1p01);
    X.grade('lxc1p01', 3, 'drill');
    return { before, after, nudged, cleared: !X.nudged(X.mx.byId.lxc1p01), saved: !!(X.mx.cfg.nudge && X.mx.cfg.nudge.lxc1p01) };
  });
  ok(nd.before < 0 && nd.after >= 0 && nd.nudged, 'a wrong quiz answer brings the principle behind that card into today\'s set (' + nd.before + ' → ' + nd.after + ')');
  ok(nd.cleared && nd.saved, 'once that principle is graded again it goes back to its normal schedule');

  // a slip in Define it / Spot / Brain dump makes quizzes draw on the principle's cards more
  const pr = await page.evaluate(() => {
    const X = window.__mx, W = window.__wk;
    W.setQz({ focus: 'mixed', used: {}, topicCount: {}, questions: [] });
    const e = X.state().entries.find(x => x.id === 'wkcard2');
    Math.random = (() => () => 0.5)();
    const a = W.prio(e);
    X.grade('lxc1p02', 1, 'spot');
    const b2 = W.prio(e);
    return { a, b: b2, t: JSON.stringify(W.perf().wk['t:spot']) };
  });
  ok(pr.b > pr.a, 'a missed principle in Spot the issues makes quiz questions on its card more likely (' + pr.a.toFixed(2) + ' → ' + pr.b.toFixed(2) + ')');
  ok(/^\[1,0,\d+\]$/.test(pr.t), 'each tool\'s results are tracked too (' + pr.t + ')');

  // Define it: the card kind you slip on most comes up more in mixed drills
  const dk = await page.evaluate(() => {
    const W = window.__wk, X = window.__mx, it = X.mx.byId.lxc1p01;
    const plain = [0, 1, 2, 3, 4, 5].map(k => W.kind(it, k)).join();
    for (let i = 0; i < 6; i++) { W.add('d:who', i === 0); W.add('d:define', true); W.add('d:name', true); }
    const leaned = [0, 1, 2, 3, 4, 5].map(k => W.kind(it, k)).join();
    return { plain, leaned };
  });
  ok(dk.leaned.split(',')[2] === 'who' && dk.leaned.split(',')[5] === 'who' && dk.plain.split(',')[2] !== 'who', 'Define it gives more "Who said it?" cards once those are the weak kind (' + dk.plain + ' → ' + dk.leaned + ')');

  // the Run-in panel
  await page.evaluate(() => document.querySelector('#riBtn').click());
  await page.waitForSelector('#riWkBox');
  const pan = await page.evaluate(() => ({ t: document.getElementById('riWkBox').textContent, boxes: document.querySelectorAll('#riWkBox .ri-wk').length })); if (process.env.WK_DEBUG) console.log(pan.t);
  ok(/Correct statement/.test(pan.t) && /Who said it\?/.test(pan.t) && /Blue acceptance/.test(pan.t) && pan.boxes >= 3, 'the Run-in shows the weak shapes, card kinds and slipped principles (' + pan.boxes + ' boxes)');
  await page.click('#riWkBox .ri-wk-p');
  await page.waitForTimeout(300);
  ok(await page.evaluate(() => /Blue acceptance/.test((document.getElementById('riPanel') || {}).textContent || '')), 'tapping a slipped principle opens its self-test panel');
  ok(!errs.length, 'no page errors (' + errs.join(' | ') + ')');
  await b.close();
})();
