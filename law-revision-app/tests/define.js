// Define it: setup (today's set, modules, units, modes), each mode, Claude marking + local guard, no-Claude path, grading
// into mxmem/<list>, "Again" re-queues, the report, onDone once, ids, "Nail it down", phone layout. Made-up lists only.
const { chromium, devices } = require('playwright');
const path = require('path');
const fs = require('fs');
const T = __dirname;
const SHOTS = process.env.DF_SHOTS || path.join(T, 'define_shots');
fs.mkdirSync(SHOTS, { recursive: true });
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const X = { plain: 'You owe care to purple neighbours you could hurt.', steps: ['Neighbour is purple', 'You could hurt them by what you do'],
  muddle: 'Lilac neighbours are not purple: no duty there.', eg: 'Ann paints her fence; Bo next door is purple, so Ann must take care.',
  src: [{ t: 'Made-up source', u: 'https://example.org/purple' }] };
async function boot(b, opts) {
  const ctx = await b.newContext(Object.assign({ deviceScaleFactor: 1 }, opts));
  await ctx.route(/cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net|fonts\.g/, r => r.abort());
  await ctx.addInitScript(() => {
    window.__mxTest = true; window.__prompts = [];
    window.__mockHooks = [function (text) {
      if (text.indexOf('DEFINE IT MARK') < 0) return undefined;
      window.__prompts.push(text);
      if (text.indexOf('<elements>') >= 0) return { verdict: 'knew', got: ['Neighbour is purple', 'You could hurt them'], missing: [], wrong: [], tip: 'Purple plus harm.' };
      return { verdict: 'partly', got: ['A made-up promise'], missing: ['shown by a green flag'], wrong: [{ said: 'a red flag', right: 'shown by a green flag' }],
        tip: 'Remember Foo v Bar [1999] and its flag.' };
    }];
  });
  await ctx.addInitScript({ path: path.join(T, 'sample_seed.js') });
  await ctx.addInitScript({ path: path.join(T, 'mockclaude.js') });
  await ctx.addInitScript({ path: path.join(T, 'fixtures', 'mastery_lists.js') });
  const page = await ctx.newPage(); page.errs = [];
  page.on('pageerror', e => page.errs.push(e.message));
  await page.goto('file://' + path.join(T, 'online_wrapped.html'));
  await page.waitForFunction(() => document.querySelector('#statTotal').textContent !== '0');
  await page.evaluate(async (x) => {
    await window.__mxSeed();
    const db = await window.claude.use('db'); const l = JSON.parse(JSON.stringify(window.__MX_LISTS['lexicon-tort']));
    l.units[0].p[0].x = x; await db.collection('bpcheck').doc('lexicon-tort').set(l);
    await window.__mx.load(true);
    window.__done = []; window.__open = (o) => { o = o || {}; o.onDone = r => window.__done.push(r); window.__openDefine(o); };
  }, X);
  return page;
}
const shot = async (p, n) => { await p.waitForTimeout(400); return p.screenshot({ path: path.join(SHOTS, n + '.png') }); };
const txt = (p, s) => p.$eval(s, e => e.textContent);
(async () => {
  const b = await chromium.launch();
  const page = await boot(b, { viewport: { width: 1280, height: 900 } });
  const hasOpen = await page.evaluate(() => typeof window.__openDefine === 'function');
  ok(hasOpen, 'test hook to open Define it is there');

  // ---- local checkers ----
  const ck = await page.evaluate(() => {
    const D = window.__df;
    const r = { a: D.nameCheck('zorbing ofer', 'Zorbing offer').v, b: D.nameCheck('Zorbing', 'Zorbing offer').v, c: D.nameCheck('banana', 'Zorbing offer').v,
      d: D.nameCheck('Zorbing-Offer!', 'Zorbing offer').v,
      e: D.whoCheck('Alpha v Beta', 'lxc1p01').v, f: D.whoCheck('gamma', 'lxc1p02').v, g: D.whoCheck('Epsilom Act', 'lxc1p02').v, h: D.whoCheck('Omega', 'lxc1p02').v };
    // a surname two authorities share only counts as partly
    const it = window.__mx.mx.items; it.push({ id: 'zz9p01', list: 'lexicon-contract', module: 'contract', unit: 9, head: 'x', def: 'y', auth: 'Hughes v Zed' });
    window.__mx.mx.items.find(i => i.id === 'lxc1p01').auth = 'Smith v Hughes';
    r.i = D.whoCheck('Hughes', 'lxc1p01').v; r.j = D.whoCheck('Smith', 'lxc1p01').v;
    it.pop(); window.__mx.mx.items.find(i => i.id === 'lxc1p01').auth = 'Alpha v Beta';
    r.k = D.safe('As in Alpha v Beta, a green flag.', 'lxc1p01'); r.l = D.safe('As in Foo v Bar, a green flag.', 'lxc1p01');
    r.m = D.safe('Under s 3 of the Epsilon Act.', 'lxc1p02'); r.n = D.safe('Under s 9 of the Act.', 'lxc1p02');
    return r;
  });
  ok(ck.a === 'knew' && ck.d === 'knew', 'Name it: small typos and punctuation are forgiven');
  ok(ck.b === 'partly' && ck.c === 'missed', 'Name it: half the key words = partly, nothing = missed');
  ok(ck.e === 'knew' && ck.f === 'knew' && ck.g === 'knew' && ck.h === 'missed', 'Who said it: full name, a unique surname and a statute name (with a typo) all count (' + [ck.e, ck.f, ck.g, ck.h] + ')');
  ok(ck.i === 'partly' && ck.j === 'knew', 'Who said it: a surname two authorities share is only partly right (' + ck.i + ', ' + ck.j + ')');
  ok(ck.k && !ck.l && ck.m && !ck.n, 'guard keeps cases/sections on the card and drops invented ones');
  const wh = await page.evaluate(() => {
    const D = window.__df, now = Date.now(), H = 3600000, d = new Date(now + 5 * 86400000);
    window.__mx.state().prefs.exams.contract = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
    const t = new Date(now + 86400000); t.setHours(12, 0, 0, 0);
    const cap = new Date(d.getTime() - 86400000); cap.setHours(8, 0, 0, 0);
    const r = [D.when(now + 4 * 60000, now, 'contract'), D.when(t.getTime(), now, 'tort'), D.when(now + 6 * 86400000 + H, now, 'tort'), D.when(cap.getTime(), now, 'contract')];
    delete window.__mx.state().prefs.exams.contract; return r;
  });
  ok(wh[0] === 'in 4 min' && wh[1] === 'tomorrow' && /^in 6 days$/.test(wh[2]) && wh[3] === 'the day before your exam', 'plain-words timing: ' + wh.join(' | '));

  // ---- setup ----
  await page.evaluate(() => window.__open());
  await page.waitForSelector('#dfStage .df-today');
  const setup = await page.evaluate(() => ({ today: document.querySelector('.df-today').textContent, mods: document.querySelectorAll('.df-mod').length,
    modes: [...document.querySelectorAll('.df-mode b')].map(e => e.textContent), plan: window.__mx.dayPlan() }));
  ok(/Today’s set/.test(setup.today) && new RegExp(setup.plan.left + 'left · ≈ \\d+ min').test(setup.today), 'setup leads with today\'s fixed set: "' + setup.today.slice(0, 60) + '"');
  ok(setup.mods === 3, 'a card per module with readiness');
  ok(setup.modes.join() === 'Define it,Elements,Name it,Who said it?,Mixed', 'five modes: ' + setup.modes.join());
  await shot(page, 'laptop-setup');
  await page.click('.df-mod[data-v="contract"]');
  const units = await page.$$eval('.df-unit', l => l.map(e => e.textContent));
  ok(units.length === 3 && /Making a deal/.test(units[1]) , 'choosing a module lists "All" + each unit with its band bar');
  await page.click('.df-size[data-v="10"]');
  await page.click('.df-mode[data-v="define"]');
  await shot(page, 'laptop-setup-contract');
  await page.click('[data-df="start"]');
  await page.waitForSelector('.df-card');
  const c1 = await page.evaluate(() => ({ head: document.querySelector('.df-head').textContent, stamp: document.querySelector('.df-stamp').textContent, band: document.querySelector('.df-cband').textContent,
    n: window.__df.state().s.todo.length + 1, count: document.querySelector('.df-count').textContent, prog: document.querySelectorAll('.df-prog i').length }));
  ok(c1.head === 'Zorbing offer' && /Define it/.test(c1.stamp) && c1.band === 'New', 'first card: headword, stamp, band swatch (' + c1.head + ', ' + c1.band + ')');
  ok(c1.n === 5 && c1.count === '1 / 5' && c1.prog === 5, 'queue of 5 new contract principles, progress across the top');
  await shot(page, 'laptop-card-ask');

  // typed answer → reveal → Claude marks → guard → suggested grade
  await page.fill('#dfTyped', 'A promise with a red flag');
  await page.press('#dfTyped', 'Enter');
  await page.waitForSelector('.df-def');
  const prev = await page.$$eval('.df-g small', l => l.map(e => e.textContent));
  ok(prev[0] === 'in 4 min' && prev.length === 4 && /day|tomorrow|h$/.test(prev[2]), 'grade buttons say when it comes back: ' + prev.join(' | '));
  ok(await page.$('[data-df="mark"]') !== null, '"Mark my answer" offered after typing');
  await page.keyboard.press('m');
  await page.waitForSelector('.df-mark');
  const mk = await page.evaluate(() => ({ p: window.__prompts[0], sug: document.querySelector('.df-g.sug') && document.querySelector('.df-g.sug').getAttribute('data-v'),
    tip: !!document.querySelector('.df-tip'), dropped: document.querySelector('[data-df-dropped]') && document.querySelector('[data-df-dropped]').textContent,
    miss: document.querySelector('.df-def mark.df-hl-miss') && document.querySelector('.df-def mark.df-hl-miss').textContent, wrong: document.querySelector('.df-wrong') && document.querySelector('.df-wrong').textContent }));
  ok(/<definition>A made-up promise shown by a green flag\.<\/definition>/.test(mk.p) && /<answer>A promise with a red flag<\/answer>/.test(mk.p) && /HARD RULES/.test(mk.p) && !/blue ink/.test(mk.p), 'the prompt sends only this card\'s definition, authorities and the answer');
  ok(mk.sug === '2', '"partly" suggests Hard (' + mk.sug + ')');
  ok(!mk.tip && /1 line was left out/.test(mk.dropped || ''), 'a tip naming an invented case (Foo v Bar) is dropped and the owner is told');
  ok(mk.miss === 'shown by a green flag' && /red flag/.test(mk.wrong || ''), 'missing words are highlighted in the definition; "not quite" shows what was said');
  await shot(page, 'laptop-card-marked');
  // owner overrides: Again → comes back after 3 others
  await page.keyboard.press('1');
  const rq = await page.evaluate(() => window.__df.state().s.todo.map(x => x.id + (x.again ? '*' : '')));
  ok(rq.join() === 'lxc1p03,lxc2p01,lxc1p01*,lxc2p02', 'an "Again" comes back after 3 other cards (' + rq.join() + ')');
  const g1 = await page.evaluate(async () => { await window.__mx.flush(); return window.__mock.store['mxmem/lexicon-contract']; });
  ok(g1 && g1.t.lxc1p01 && g1.t.lxc1p01[6] === 1, 'the grade is written to mxmem/lexicon-contract');
  // untyped path: Space reveals, keys grade
  await page.keyboard.press(' '); await page.waitForSelector('.df-def');
  ok(!(await page.$('[data-df="mark"]')), 'no marking offered when nothing was typed');
  await page.keyboard.press('3');
  for (const g of ['3', '4']) { await page.keyboard.press(' '); await page.waitForSelector('.df-g'); await page.keyboard.press(g); }
  const again = await page.evaluate(() => document.querySelector('.df-stamp').textContent);
  ok(/again/.test(again), 'the re-queued card is marked "again"');
  await page.keyboard.press(' '); await page.keyboard.press('3');
  await page.keyboard.press(' '); await page.keyboard.press('2');
  await page.waitForSelector('.df-rep');
  const rep = await page.evaluate(() => { const v = k => document.querySelector('[data-df-stat="' + k + '"]').textContent;
    return { g: v('graded'), r: v('right'), m: v('moved'), s: v('streak'), tiles: document.querySelectorAll('.df-tile').length, next: document.querySelector('[data-df-next]').textContent,
      missed: document.querySelector('[data-df="missed"]') && document.querySelector('[data-df="missed"]').textContent }; });
  ok(rep.g === '6' && rep.r === '4' && rep.tiles === 5, 'report: 6 graded, 4 right, 5 principles in the strip (' + JSON.stringify(rep) + ')');
  ok(rep.m === '5' && rep.s === '1', 'report: 5 moved up a band (new → better), streak 1');
  ok(/Today’s set/.test(rep.next) && /Again with the 1 I missed/.test(rep.missed || ''), 'report: next due + today\'s set, and "again with the ones I missed"');
  await shot(page, 'laptop-report');
  const t1 = await page.evaluate(async () => { await window.__mx.flush(); return { mem: Object.keys(window.__mock.store['mxmem/lexicon-contract'].t).length, today: window.__mx.today() }; });
  ok(t1.mem === 5 && t1.today[0] === 6 && t1.today[2] > 0, 'all five saved; the day counts 6 graded and the time');
  await page.click('[data-df="missed"]');
  await page.waitForSelector('.df-card');
  const mi = await page.evaluate(() => ({ head: document.querySelector('.df-head').textContent, n: window.__df.state().s.todo.length }));
  ok(mi.head === 'Old favour' && mi.n === 0, '"Again with the ones I missed" drills just those');
  await page.keyboard.press(' '); await page.keyboard.press('3');
  await page.waitForSelector('.df-rep');
  ok((await page.evaluate(() => window.__done.length)) === 0, 'onDone not called before the end');
  await page.click('[data-df="done"]');
  const dn = await page.evaluate(() => window.__done);
  ok(dn.length === 1 && dn[0].kind === 'define' && dn[0].graded === 7 && dn[0].right === 5 && dn[0].ids.length === 5 && dn[0].ms > 0 && dn[0].missed.length === 0,
    'onDone once with the totals (' + JSON.stringify(dn[0]) + ')');
  ok(!(await page.$('#dfStage')), 'Done closes the stage');

  // ---- Name it ----
  await page.evaluate(() => window.__open({ module: 'tort', mode: 'name' }));
  await page.waitForSelector('#dfGiven');
  const nm = await page.evaluate(() => ({ head: document.querySelector('.df-head').textContent, masks: document.querySelectorAll('.df-mask').length, def: document.querySelector('.df-def').textContent }));
  ok(/Which principle/.test(nm.head) && nm.masks === 1 && !/purple/i.test(nm.def), 'Name it hides the headword and masks its words in the definition');
  await shot(page, 'laptop-name-ask');
  await page.fill('#dfGiven', 'purpel duty'); await page.press('#dfGiven', 'Enter');
  await page.waitForSelector('.df-vst');
  const nr = await page.evaluate(() => ({ v: document.querySelector('.df-vst').textContent, sug: document.querySelector('.df-g.sug').getAttribute('data-v'), head: document.querySelector('.df-head').textContent, nail: !!document.querySelector('.df-nail') }));
  ok(nr.v === 'Right' && nr.sug === '3' && nr.head === 'Purple duty', 'a near-miss spelling counts: Right, Good suggested (' + JSON.stringify(nr) + ')');
  ok(nr.nail, '"Nail it down" shows after the reveal when the item has one');
  await page.keyboard.press('Enter');     // takes the suggestion
  await page.waitForSelector('.df-head');
  const n2 = await page.evaluate(() => document.querySelector('.df-head').textContent);
  ok(/Which principle/.test(n2), 'Enter takes the suggested grade and moves on');
  await page.click('[data-df="hint"]');
  ok(await page.$('.df-hint') !== null, '"Show first letters" gives a hint');
  await page.fill('#dfGiven', 'snail test'); await page.press('#dfGiven', 'Enter');
  ok((await page.evaluate(() => document.querySelector('.df-g.sug').getAttribute('data-v'))) === '2', 'right with a hint = Hard');
  await page.keyboard.press('3');
  await page.waitForSelector('.df-rep');
  await page.keyboard.press('Escape');
  ok((await page.evaluate(() => window.__done.length)) === 2 && !(await page.$('#dfStage')), 'Esc closes from the report; onDone again for this new opening');

  // ---- Who said it? ----
  await page.evaluate(() => window.__open({ module: 'contract', mode: 'who' }));
  await page.waitForSelector('#dfGiven');
  const wq = await page.evaluate(() => window.__df.state().s.todo.concat([window.__df.state().s.cur]).map(x => x.id).every(id => window.__mx.mx.byId[id].auth));
  ok(wq, 'Who said it only uses principles with authorities');
  await page.fill('#dfGiven', 'Gamma'); await shot(page, 'laptop-who-ask'); await page.press('#dfGiven', 'Enter');
  await page.waitForSelector('.df-auth');
  const who = await page.evaluate(() => ({ cur: window.__df.state().s.cur.id, v: document.querySelector('.df-vst').textContent, hit: document.querySelector('.df-auth.hit') && document.querySelector('.df-auth.hit').textContent }));
  ok((who.cur === 'lxc1p02' ? who.v === 'Right' && /Gamma v Delta/.test(who.hit) : true), 'a unique surname is right and the matching authority is marked (' + who.cur + ' ' + who.v + ')');
  await page.evaluate(() => window.__df.state().st.close());

  // ---- Elements + Claude marking against the steps ----
  await page.evaluate(() => window.__open({ module: 'tort', mode: 'elements' }));
  await page.waitForSelector('#dfTyped');
  const el = await page.evaluate(() => ({ head: document.querySelector('.df-head').textContent, lab: document.querySelector('.df-lab').textContent, stamp: document.querySelector('.df-stamp').textContent }));
  ok(el.head === 'Purple duty' && /2 elements, in order/.test(el.lab) && /elements/i.test(el.stamp), 'Elements: headword and how many elements to recall');
  await page.fill('#dfTyped', '1. neighbour is purple\n2. could hurt them');
  await page.click('[data-df="reveal"]');
  await page.waitForSelector('.df-steps li');
  const er = await page.evaluate(() => ({ steps: document.querySelectorAll('.df-steps li').length, nail: document.querySelector('.df-nail').textContent,
    link: document.querySelector('.df-src a') && [document.querySelector('.df-src a').getAttribute('href'), document.querySelector('.df-src a').target, document.querySelector('.df-src a').rel] }));
  ok(er.steps === 2, 'reveal shows the numbered elements');
  ok(/In plain words/.test(er.nail) && /Don’t muddle/.test(er.nail) && /Example/.test(er.nail) && !/The elements/.test(er.nail), 'Nail it down: plain words, don\'t muddle, example (steps not repeated)');
  ok(er.link && er.link[0] === 'https://example.org/purple' && er.link[1] === '_blank' && /noopener/.test(er.link[2]), 'sources open in a new tab, rel noopener');
  await page.click('[data-df="mark"]');
  await page.waitForSelector('.df-mark');
  const ep = await page.evaluate(() => ({ p: window.__prompts[window.__prompts.length - 1], sug: document.querySelector('.df-g.sug').getAttribute('data-v') }));
  ok(/<elements>\n1\. Neighbour is purple\n2\. You could hurt them by what you do\n<\/elements>/.test(ep.p) && /ELEMENTS in order/.test(ep.p), 'Elements marking sends the steps + definition');
  ok(ep.sug === '3', '"knew" suggests Good');
  await shot(page, 'laptop-elements-marked');
  await page.keyboard.press('3');
  await page.evaluate(() => window.__df.state() && window.__df.state().st.close());

  // ---- no Claude ----
  await page.evaluate(() => { window.__df.noClaude(); window.__open({ ids: ['lxc1p03'] }); });
  await page.waitForSelector('#dfTyped');
  await page.fill('#dfTyped', 'Silence counts on Tuesdays');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.df-def');
  const nc = await page.evaluate(() => ({ note: document.querySelector('[data-df-noclaude]') && document.querySelector('[data-df-noclaude]').textContent, btn: !!document.querySelector('[data-df="mark"]'),
    sug: !!document.querySelector('.df-g.sug'), n: window.__df.state().s.todo.length }));
  ok(nc.note && /grade it yourself/.test(nc.note) && !nc.btn && !nc.sug, 'no Claude: says why and leaves the grade to the owner');
  ok(nc.n === 0, 'ids option: just the principles asked for');
  await page.keyboard.press('m');
  ok((await page.evaluate(() => window.__prompts.length)) === 2, 'M does nothing without Claude');
  await page.keyboard.press('4');
  await page.waitForSelector('.df-rep');
  await page.click('[data-df="done"]');

  // ---- from a run: mixed, ◀ Run-in, close mid-way ----
  await page.evaluate(() => window.__open({ from: 'run', module: 'contract', n: 8 }));
  await page.waitForSelector('.df-card');
  const run = await page.evaluate(() => { const s = window.__df.state().s; return { back: document.querySelector('#dfStage [data-mx-close]').textContent, mode: s.mode, kinds: [s.cur.kind].concat(s.todo.map(x => x.kind)) }; });
  ok(/Run-in/.test(run.back) && run.mode === 'mixed', 'from a run: "◀ Run-in" and Mixed by default');
  ok(run.kinds[3] === 'name' || run.kinds[3] === 'who', 'Mixed puts a twist on the fourth card (' + run.kinds.join() + ')');
  await page.keyboard.press(' ');
  if (await page.$('#dfGiven')) await page.press('#dfGiven', 'Enter');
  await page.waitForSelector('.df-g'); await page.keyboard.press('3');
  const before = await page.evaluate(() => window.__done.length);
  await page.click('#dfStage [data-mx-close]');
  const rd = await page.evaluate(() => window.__done);
  ok(rd.length === before + 1 && rd[rd.length - 1].graded === 1, 'closing part-way still reports once (graded 1)');

  // ---- today's set + Esc from a card back to the report ----
  await page.evaluate(() => window.__open());
  await page.waitForSelector('[data-df="today"]');
  const plan = await page.evaluate(() => window.__mx.dayPlan());
  const dis = await page.$eval('[data-df="today"]', e => e.disabled);
  if (plan.left) {
    await page.click('[data-df="today"]');
    await page.waitForSelector('.df-card');
    const tn = await page.evaluate(() => window.__df.state().s.todo.length + 1);
    ok(tn === plan.left, 'today\'s set drills exactly the day\'s set (' + tn + ' = ' + plan.left + ')');
    await page.keyboard.press(' '); if (await page.$('#dfGiven')) await page.press('#dfGiven', 'Enter');
    await page.waitForSelector('.df-g'); await page.keyboard.press('3');
    await page.keyboard.press('Escape');
    ok(await page.$('.df-rep') !== null, 'Esc mid-session (from the setup) shows the report so far');
  } else ok(dis, 'today\'s set done: its button is off');
  await page.evaluate(() => window.__df.state() && window.__df.state().st.close());
  // grade buttons by mouse: one press = one grade, the next card is NOT revealed by the same click
  await page.evaluate(() => window.__open({ module: 'contract', n: 5 }));
  await page.waitForTimeout(300); await page.click('[data-df="start"]').catch(() => {});
  await page.waitForSelector('[data-df="reveal"]'); await page.click('[data-df="reveal"]'); await page.waitForSelector('.df-g');
  const gm0 = await page.evaluate(() => window.__df.state().s.graded);
  await page.click('.df-g.g3'); await page.waitForTimeout(250);
  const gm = await page.evaluate(() => ({ g: window.__df.state().s.graded, ph: window.__df.state().s.cur.phase }));
  ok(gm.g === gm0 + 1 && gm.ph === 'ask', 'clicking a grade button grades once and opens the next card unrevealed (' + JSON.stringify(gm) + ')');
  await page.evaluate(() => window.__df.state().st.close());
  ok(!page.errs.length, 'no page errors (' + page.errs.join(' | ') + ')');

  // ---- phone ----
  const ph = await boot(b, { ...devices['iPhone 13'], deviceScaleFactor: 1 });
  await ph.evaluate(() => window.__open());
  await ph.waitForSelector('.df-today');
  const over = () => ph.evaluate(() => { const b = document.querySelector('#dfStage .mx-body'); return { b: b.scrollWidth - b.clientWidth, d: document.documentElement.scrollWidth - window.innerWidth }; });
  let o = await over();
  ok(o.b <= 0 && o.d <= 0, 'phone setup: no sideways scrolling (' + JSON.stringify(o) + ')');
  await shot(ph, 'phone-setup');
  await ph.evaluate(() => document.querySelector('#dfStage .mx-body').scrollTo(0, 99999));
  await shot(ph, 'phone-setup-bottom');
  await ph.tap('.df-mod[data-v="tort"]');
  await ph.tap('.df-mode[data-v="mixed"]');
  await ph.tap('[data-df="start"]');
  await ph.waitForSelector('.df-card');
  o = await over();
  ok(o.b <= 0 && o.d <= 0, 'phone card: no sideways scrolling');
  const foot = await ph.evaluate(() => { const r = document.querySelector('.df-foot').getBoundingClientRect(); return { bottom: r.bottom, h: window.innerHeight, w: r.width, vw: window.innerWidth }; });
  ok(Math.abs(foot.bottom - foot.h) <= 2 && foot.w >= foot.vw - 1, 'phone: the action bar sits along the bottom, full width');
  await shot(ph, 'phone-card-ask');
  await ph.tap('#dfTyped');
  await ph.waitForTimeout(700);
  const ta = await ph.evaluate(() => { const r = document.querySelector('#dfTyped').getBoundingClientRect(), f = document.querySelector('.df-foot').getBoundingClientRect(); return { top: r.top, bottom: r.bottom, foot: f.top }; });
  ok(ta.top >= 0 && ta.top < ta.foot, 'phone: the answer box is scrolled into view when tapped');
  await ph.fill('#dfTyped', '1. neighbour is purple');
  await ph.tap('[data-df="reveal"]');
  await ph.waitForSelector('.df-g');
  const g = await ph.evaluate(() => [...document.querySelectorAll('.df-g')].map(e => { const r = e.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height), Math.round(r.bottom)]; }));
  ok(g.length === 4 && g.every(x => x[0] >= 70 && x[1] >= 44 && x[2] > 664 - 120), 'phone: four big grade buttons in thumb reach (' + JSON.stringify(g) + ')');
  o = await over();
  ok(o.b <= 0 && o.d <= 0, 'phone revealed card: no sideways scrolling');
  await shot(ph, 'phone-card-shown');
  await ph.evaluate(() => document.querySelector('#dfStage .mx-body').scrollTo(0, 99999));
  await shot(ph, 'phone-card-nail');
  for (let i = 0; i < 6; i++) {
    if (await ph.$('.df-rep')) break;
    if (await ph.$('#dfGiven')) await ph.tap('[data-df="giveup"]'); else if (await ph.$('[data-df="reveal"]')) await ph.tap('[data-df="reveal"]');
    await ph.waitForSelector('.df-g'); await ph.tap(i % 2 ? '.df-g.g3' : '.df-g.g1');
  }
  await ph.waitForSelector('.df-rep');
  o = await over();
  ok(o.b <= 0 && o.d <= 0, 'phone report: no sideways scrolling');
  await shot(ph, 'phone-report');
  ok(!ph.errs.length, 'phone: no page errors (' + ph.errs.join(' | ') + ')');
  await b.close();
})();
