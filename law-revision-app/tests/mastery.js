// Mastery core: loads the made-up principle lists + memory, grades, exam-aware scheduling, readiness, queue, streak, saving.
const { chromium } = require('playwright');
const path = require('path');
const T = __dirname;
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
async function boot(b, opts, seeded) {
  const ctx = await b.newContext(opts);
  await ctx.route(/cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net|fonts\.g/, r => r.abort());
  await ctx.addInitScript(() => { window.__mxTest = true; });
  await ctx.addInitScript({ path: path.join(T, 'sample_seed.js') });
  await ctx.addInitScript({ path: path.join(T, 'mockclaude.js') });
  await ctx.addInitScript({ path: path.join(T, 'fixtures', 'mastery_lists.js') });
  const page = await ctx.newPage(); page.errs = [];
  page.on('pageerror', e => page.errs.push(e.message));
  await page.goto('file://' + path.join(T, 'online_wrapped.html'));
  await page.waitForFunction(() => document.querySelector('#statTotal').textContent !== '0');
  return page;
}
(async () => {
  const b = await chromium.launch();
  const page = await boot(b, { viewport: { width: 1280, height: 900 } });
  await page.evaluate(() => window.__mxSeed());
  const n = await page.evaluate(() => window.__mx.load(true).then(l => l.length));
  ok(n === 9, 'loads every principle from the three lists (' + n + ')');
  const it = await page.evaluate(() => { const x = window.__mx.mx.byId; return [x.lxc1p02, x.cr1p02, x.cr1p01]; });
  ok(it[0].head === 'Blue acceptance' && it[0].def === 'Saying yes in blue ink only.' && /Gamma v Delta/.test(it[0].auth), 'uses the stored headword, definition and authorities');
  ok(it[1].head === 'Hats must be voluntary' && /sneeze/.test(it[1].def), 'splits an old "headword – definition" item without h/d (' + it[1].head + ')');
  ok(it[2].head === 'Wobble act' && it[2].unit === 1 && it[2].unitTitle === 'Guilty acts', 'splits "Headword: definition" and keeps the unit');

  // scheduling
  const s = await page.evaluate(() => {
    const D = 86400000, now = Date.UTC(2026, 11, 1, 10);
    const a = window.__mx.schedule(null, 3, now), b = window.__mx.schedule(null, 1, now);
    const c = window.__mx.schedule(a, 3, now + 1 * D), d = window.__mx.schedule(a, 3, now + 2 * D), e = window.__mx.schedule(a, 1, now + D);
    return { a, b, c, d, e, D, now };
  });
  ok(s.a[0] === 2.5 && Math.abs(s.a[3] - s.now - 2.5 * s.D) < 1000, 'a first "good" gives 2.5 days');
  ok(s.b[3] - s.now <= 5 * 60 * 1000, '"again" comes back within minutes');
  ok(s.d[0] > s.c[0] && s.c[0] > s.a[0], 'stability grows more after a longer gap (spacing effect)');
  ok(s.e[0] < s.a[0] && s.e[5] === 1, 'a lapse cuts stability and counts the lapse');
  const r = await page.evaluate(() => { const m = [5, 5, 1000, 0, 1, 0, 3]; return [window.__mx.recall(m, 1000), window.__mx.recall(m, 1000 + 5 * 86400000)]; });
  ok(r[0] === 1 && Math.abs(r[1] - 0.9) < 0.001, 'recall is 90% after S days');

  // exam-aware
  const ex = await page.evaluate(() => {
    const now = Date.now(), d = new Date(now + 4 * 86400000), k = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
    window.__mx.state().prefs.exams.contract = k;
    const big = [60, 3, now - 60 * 86400000, now, 8, 0, 4];
    const m = window.__mx.schedule(big, 4, now, 'contract');
    return { due: m[3], exam: window.__mx.exam('contract'), left: window.__mx.daysLeft('contract'), now };
  });
  ok(ex.left === 4, 'counts the days left to the exam (' + ex.left + ')');
  ok(ex.due < ex.exam - 86400000 + 12 * 3600000 && ex.due > ex.now, 'a long interval is pulled back to the morning before the exam');

  // grading, readiness, queue, saving
  const g = await page.evaluate(async () => {
    const X = window.__mx;
    const q0 = X.queue({ module: 'contract', n: 10 }).map(i => i.id);
    X.grade('lxc1p01', 3, 'drill'); X.grade('lxc1p02', 1, 'drill'); X.grade('lxt1p01', 4, 'dump');
    const rd = X.readiness('contract'), bands = ['lxc1p01', 'lxc1p02', 'lxc1p03'].map(id => X.band(X.mx.byId[id]));
    await X.flush();
    return { q0, rd, bands, today: X.today(), streak: X.streak(), store: window.__mock.store['mxmem/lexicon-contract'], days: window.__mock.store['mxmem/_days'], due: X.dueCount('contract') };
  });
  ok(g.q0.join() === 'lxc1p01,lxc1p02,lxc1p03,lxc2p01,lxc2p02', 'new principles come in poster order (' + g.q0.join() + ')');
  ok(g.rd.n === 5 && g.rd.seen === 2 && g.rd.fresh === 3 && g.rd.score > 0 && g.rd.score < 100, 'readiness counts seen / new and scores exam-day recall (' + JSON.stringify(g.rd) + ')');
  ok(g.bands[2] === 'new' && g.bands[1] !== 'solid', 'bands: unseen = new, an "again" is not solid (' + g.bands.join() + ')');
  ok(g.today[0] === 3 && g.today[1] === 2 && g.streak === 1, 'today counts 3 graded, 2 right; the streak is 1');
  ok(g.store && g.store.t.lxc1p01 && g.store.t.lxc1p02 && !g.store.t.lxt1p01, 'memory is saved per list in mxmem/<list>');
  ok(g.days && g.days.d && Object.values(g.days.d)[0][0] === 3, 'the day log is saved in mxmem/_days');
  ok(g.due === 0, 'nothing is due straight after answering');

  // an update never drops another item
  const g2 = await page.evaluate(async () => { const X = window.__mx; X.grade('lxc2p01', 3); await X.flush(); return window.__mock.store['mxmem/lexicon-contract'].t; });
  ok(g2.lxc1p01 && g2.lxc2p01, 'a later save merges with what is stored');

  // reload: memory comes back
  await page.reload();
  await page.waitForFunction(() => document.querySelector('#statTotal').textContent !== '0');
  const back = await page.evaluate(() => window.__mx.load().then(() => { const X = window.__mx; return { m: X.mx.mem['lexicon-contract'].lxc1p02, rd: X.readiness('contract').seen }; }));
  ok(back.m && back.m[5] === 1 && back.rd === 3, 'after a reload the memory loads back (' + back.rd + ' seen)');

  // cards named by an item's authorities (the sample library has real-looking card names; made-up names match nothing)
  const cards = await page.evaluate(() => window.__mx.cards(window.__mx.mx.byId.lxc1p01).length);
  ok(cards === 0, 'authorities that name no card find none');
  // the day's set never piles up: 30 due + new, budget 10 minutes = 20
  const dp = await page.evaluate(() => {
    const X = window.__mx, now = Date.now(), old = now - 40 * 86400000;
    Object.keys(X.mx.byId).forEach(id => { const it = X.mx.byId[id]; (X.mx.mem[it.list] = X.mx.mem[it.list] || {})[id] = [1, 5, old, old + 86400000, 2, 0, 3]; });
    const k = Object.keys(X.mx.days); k.forEach(x => delete X.mx.days[x]);
    X.mx.cfg.min = 3; const a = X.dayPlan(); X.setMinutes(10); const b = X.dayPlan();
    return { a: a.size, al: a.set.length, b: b.size, w: b.waiting, budget: X.budget(), first: a.set[0] && a.set[0].id };
  });
  ok(dp.a === 6 && dp.al === 6, "3 minutes a day = a set of 6, whatever is due (" + dp.a + ")");
  ok(dp.b === 9 && dp.w === 0, 'a bigger budget takes everything due (9) and nothing waits (' + dp.b + ', ' + dp.w + ')');
  const atom = await page.evaluate(async () => { const db = await window.claude.use('db'); const l = JSON.parse(JSON.stringify(window.__MX_LISTS['lexicon-tort']));
    l.units[0].p[0].x = { plain: 'Care for purple neighbours.', steps: ['Neighbour is purple', 'You could hurt them'], muddle: 'Not lilac.', eg: 'Ann and Bo.', src: [{ t: 'Made-up', u: 'https://example.org/x' }, { t: 'bad', u: 'javascript:alert(1)' }], book: [{ t: 'Textbook §1.2 Purple duty', q: 'All neighbours who are purple are owed care.' }, { t: '' }], more: ['A newer made-up case adds lilac (Made-up)'] };
    await db.collection('bpcheck').doc('lexicon-tort').set(l); await window.__mx.load(true); const x = window.__mx.mx.byId.lxt1p01.x; const div = document.createElement('div'); div.innerHTML = window.__mx.atomHtml(x); return Object.assign({}, x, { html: div.textContent, links: div.querySelectorAll('a').length }); });
  ok(atom && atom.steps.length === 2 && atom.src.length === 1, 'the "nail it down" breakdown loads, and unsafe links are dropped');
  ok(atom.book.length === 1 && atom.more.length === 1 && /Your textbook/.test(atom.html) && /Textbook §1\.2/.test(atom.html) && /Beyond your textbook/.test(atom.html) && atom.links === 1, 'the textbook reference and the beyond-the-textbook points are kept and shown apart');
  const pri = await page.evaluate(async () => {
    const X = window.__mx, db = await window.claude.use('db'), l = JSON.parse(JSON.stringify(window.__MX_LISTS['lexicon-tort']));
    l.units.push({ id: 'lxt2', n: 2, title: 'Snails', p: [{ id: 'lxt2p01', t: 'Shell rule: x', h: 'Shell rule', d: 'x', a: '' }, { id: 'lxt2p02', t: 'Slime rule: y', h: 'Slime rule', d: 'y', a: '' }], c: [], s: [] });
    await db.collection('bpcheck').doc('lexicon-tort').set(l); await X.load(true);
    const D = 86400000, iso = t => new Date(t).toISOString().slice(0, 10), ex = X.state().prefs.exams;
    ex.tort = iso(Date.now() + 10 * D); ex.contract = iso(Date.now() + 11 * D); ex.criminal = iso(Date.now() + 18 * D);
    Object.keys(X.mx.mem).forEach(k => { X.mx.mem[k] = {}; }); X.mx.days = {}; X.mx.cfg.min = 60;
    const set = X.dayPlan().set.map(i => i.id), r = X.readiness('tort');
    return { set, heldCr: X.held('criminal'), heldCo: X.held('contract'), heldTo: X.held('tort'), low: X.low(X.mx.byId.lxt1p01), n: r.n };
  });
  ok(pri.heldCr && !pri.heldCo && !pri.heldTo && !pri.set.some(id => /^cr/.test(id)), 'criminal (exam a week after the others) gets no new principles yet; tort and contract run side by side (' + pri.set.join(',') + ')');
  ok(pri.low && pri.set.indexOf('lxt2p01') >= 0 && pri.set.indexOf('lxt1p01') < 0 && pri.n === 2, 'tort Unit 1 (the introduction) waits until the other units have started, and is left out of tort readiness');
  ok(/^lx[ct]/.test(pri.set[0]) && pri.set[0].slice(0, 3) !== pri.set[1].slice(0, 3), 'new tort and contract principles alternate (' + pri.set.slice(0, 4).join(',') + ')');
  ok(!page.errs.length, 'no page errors (' + page.errs.join(' | ') + ')');
  await b.close();
})();
