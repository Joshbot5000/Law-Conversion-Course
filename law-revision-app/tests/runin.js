// The Run-in: toolbar button + countdown badge, tickets, today's run (plan + chaining with stubbed tools), the road to the
// exams, the Living Lexicon (tiles, bands, filters, self-test panel, nail-it-down), home strip, laptop + iPhone 13.
// Uses made-up principle lists only (built below; NOT the owner's content).
const { chromium, devices } = require('playwright');
const path = require('path');
const T = __dirname;
const SHOTS = process.env.RI_SHOTS || '/tmp/ri_shots';
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
require('fs').mkdirSync(SHOTS, { recursive: true });

// Big made-up lists, the size of the real ones (tort ~113, contract ~116, criminal ~100).
function bigLists() {
  const W = ['zorb', 'quill', 'pebble', 'lantern', 'marble', 'thistle', 'otter', 'kettle', 'violet', 'harbour', 'sprocket', 'willow', 'ember', 'tundra', 'cobalt'];
  const mk = (id, module, title, units, per, prefix) => {
    const us = [];
    let k = 0;
    for (let u = 1; u <= units; u++) {
      const p = [];
      const n = per[u - 1];
      for (let i = 1; i <= n; i++) {
        k++;
        const h = W[k % W.length][0].toUpperCase() + W[k % W.length].slice(1) + ' ' + W[(k * 7) % W.length] + ' rule ' + u + '.' + i;
        const auth = module === 'contract' && u === 1 && i === 1 ? 'Carlill v Carbolic Smoke Ball Co' : (i % 3 ? 'Alpha' + k + ' v Beta' : '');
        p.push({ id: prefix + u + 'p' + String(i).padStart(2, '0'), t: h + ': made-up definition ' + k + '.', h, d: 'A made-up definition number ' + k + ' about ' + W[(k * 3) % W.length] + 's.', a: auth });
      }
      us.push({ id: prefix + u, n: u, title: 'Made-up unit ' + u + ' (' + W[u % W.length] + ')', p, c: [], s: [] });
    }
    return { id, module, title, units: us };
  };
  return {
    'lexicon-tort': mk('lexicon-tort', 'tort', 'Lexicon: tort', 8, [16, 14, 15, 13, 14, 14, 13, 14], 'lt'),
    'lexicon-contract': mk('lexicon-contract', 'contract', 'Lexicon: contract', 8, [15, 15, 14, 15, 14, 15, 14, 14], 'lc'),
    'cs-criminal': mk('cs-criminal', 'criminal', 'Criminal', 12, [9, 8, 8, 9, 8, 8, 9, 8, 8, 9, 8, 8], 'cr')
  };
}
const LISTS = bigLists();
const ymd = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const inDays = n => { const d = new Date(); d.setDate(d.getDate() + n); return ymd(d); };

async function boot(b, opts) {
  const ctx = await b.newContext(opts);
  await ctx.route(/cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net|fonts\.g/, r => r.abort());
  await ctx.addInitScript(() => { window.__mxTest = true; });
  await ctx.addInitScript({ path: path.join(T, 'sample_seed.js') });
  await ctx.addInitScript({ path: path.join(T, 'mockclaude.js') });
  const page = await ctx.newPage(); page.errs = [];
  page.on('pageerror', e => page.errs.push(e.message));
  await page.goto('file://' + path.join(T, 'online_wrapped.html'));
  await page.waitForFunction(() => document.querySelector('#statTotal').textContent !== '0');
  return page;
}
// Seed the lists, give some principles a memory (some weak, some solid), set the exam dates, a "sure" blind spot.
async function seed(page) {
  await page.evaluate(async ({ lists, ex }) => {
    const db = await window.claude.use('db');
    // one principle with a "nail it down" breakdown
    lists['lexicon-tort'].units[0].p[0].x = { plain: 'Made-up plain words.', steps: ['First made-up element', 'Second made-up element', 'Third made-up element'],
      muddle: 'Do not confuse it with the made-up lilac rule.', eg: 'Ann and Bo, made up.', src: [{ t: 'Made-up source', u: 'https://example.org/a' }] };
    for (const k of Object.keys(lists)) await db.collection('bpcheck').doc(k).set(lists[k]);
    const S = window.__mx.state();
    S.prefs.exams.tort = ex.tort; S.prefs.exams.contract = ex.contract; S.prefs.exams.criminal = ex.criminal;
    await window.__mx.load(true);
    const X = window.__mx, now = Date.now(), D = 86400000;
    // tort units 1-3 seen: unit 1 weak (long ago), unit 2 shaky-ish, unit 3 solid; contract unit 1 seen weak
    const put = (id, S0, ago, dueIn) => { const it = X.mx.byId[id]; (X.mx.mem[it.list] = X.mx.mem[it.list] || {})[id] = [S0, 5, now - ago * D, now + dueIn * D, 2, 0, 3]; };
    X.items('tort', 1).forEach(it => put(it.id, 0.6, 9, -3));
    X.items('tort', 2).forEach(it => put(it.id, 3, 2, 1));
    X.items('tort', 3).forEach(it => put(it.id, 60, 1, 20));
    X.items('contract', 1).forEach(it => put(it.id, 1, 6, -1));
    X.items('contract', 2).forEach(it => put(it.id, 4, 2, 2));
    S.mistakes.push({ id: 'mBlind1', at: now - 3600000, topic: 'tort|Negligence – Duty of care', cards: [], stem: 'x', question: 'q', options: ['a', 'b', 'c', 'd', 'e'], answer: 0, chosen: 1, tries: 0, wins: 0, resolved: false, conf: 'sure' });
    X.mx.cfg.min = 30;
    for (const lid of Object.keys(X.mx.mem)) await db.collection('mxmem').doc(lid).set({ t: X.mx.mem[lid], at: now });
    await X.load(true);
  }, { lists: JSON.parse(JSON.stringify(LISTS)), ex: { tort: inDays(12), contract: inDays(13), criminal: inDays(19) } });
}

(async () => {
  const b = await chromium.launch();
  const page = await boot(b, { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
  await seed(page);
  await page.evaluate(() => window.__ri.badge());
  ok(await page.isVisible('#riBtn'), 'the toolbar has a Run-in button');
  ok(await page.$eval('.controls .btn', e => e.id) === 'riBtn', 'it is the first button in the toolbar');
  ok(await page.textContent('#riBtnDays') === '12d', 'its badge counts the days to the next exam (' + await page.textContent('#riBtnDays') + ')');
  const rows = await page.$$eval('.controls .btn', l => new Set(l.filter(x => x.offsetParent).map(x => Math.round(x.getBoundingClientRect().top))).size);
  ok(rows === 1, 'toolbar stays on one row at 1280 px with the badge (' + rows + ')');

  // home strip
  await page.evaluate(() => window.__mx.load(true));
  await page.waitForSelector('#today .ri-home', { timeout: 5000 }).catch(() => {});
  ok(await page.isVisible('#today .ri-home'), 'the home "Today" panel has a Run-in strip');
  ok(await page.$$eval('#today .ri-home .ri-chip', l => l.length) === 3, 'with a countdown chip per module');
  ok(await page.isVisible('#today [data-ri-home="run"]'), 'and a "Start today\'s run" button');
  await page.waitForTimeout(350); await page.screenshot({ path: SHOTS + '/home_laptop.png' });

  // open
  const t0 = Date.now();
  await page.click('#riBtn');
  await page.waitForSelector('#riStage .ri-ticket');
  await page.waitForSelector('#riWall .ri-tile');
  await page.waitForTimeout(350); await page.screenshot({ path: SHOTS + '/runin_laptop_open.png' });
  await page.evaluate(() => document.getElementById('riRunH').scrollIntoView()); await page.screenshot({ path: SHOTS + '/runin_laptop_run.png' });
  await page.evaluate(() => document.querySelector('#riStage .mx-body').scrollTop = 0);
  ok(Date.now() - t0 < 3000 + 1000, 'opens fast with ~330 principles (' + (Date.now() - t0) + ' ms)');
  const tickets = await page.$$eval('.ri-ticket', l => l.map(t => ({ m: t.getAttribute('data-ri-ticket'), d: (t.querySelector('.ri-days') || {}).textContent, s: (t.querySelector('[data-ri-score]') || {}).textContent })));
  ok(tickets.map(t => t.m).join() === 'tort,contract,criminal', 'tickets in exam order (' + tickets.map(t => t.m).join() + ')');
  ok(tickets.map(t => t.d).join() === '12,13,19', 'big days-left numbers (' + tickets.map(t => t.d).join() + ')');
  const rd = await page.evaluate(() => ['tort', 'contract', 'criminal'].map(m => window.__mx.readiness(m).score + '%'));
  ok(tickets.map(t => t.s).join() === rd.join() && rd[2] === '0%' && parseInt(rd[0]) > 0, 'readiness on each ticket matches the memory (' + rd.join() + ')');
  ok(/remember about \d+% of its \d+ principles/.test(await page.textContent('.ri-ticket[data-ri-ticket="tort"]')), 'readiness explained in plain words');
  ok(!/\bdue now\b/i.test(await page.textContent('#riTickets')), 'tickets never show a raw "due" pile');
  ok(/days to Tort/.test(await page.textContent('.ri-hero h1')), 'the headline counts down to the next exam');

  // the plan
  const plan = await page.evaluate(() => { const p = window.__ri.plan(30); return { kinds: p.steps.map(s => s.kind + (s.blind ? '*' : '')), focus: p.focus, sweep: p.sweep, mins: p.mins, def: p.steps[0], set: window.__mx.dayPlan().set.map(i => i.id) }; });
  ok(plan.kinds[0] === 'define' && plan.def.ids.join() === plan.set.join(), 'step 1 is Define it on today\'s fixed set (' + plan.def.ids.length + ')');
  ok(plan.kinds.indexOf('dump') > 0, 'a Brain dump on the weakest unit is planned (' + plan.kinds.join() + ')');
  ok(plan.kinds[plan.kinds.length - 1] === 'mistakes*', 'blind spots (wrong while sure) come last');
  const want = await page.evaluate(() => window.__ri.ctx()[0].module);
  ok(plan.focus === want && !plan.sweep, 'focus is the most urgent module (' + plan.focus + ')');
  ok(plan.mins <= 33 + 12 && plan.mins >= 10, 'the run is about the chosen time (' + plan.mins + ')');
  const dumpUnit = await page.evaluate(() => window.__ri.plan(30).steps.filter(s => s.kind === 'dump')[0].unit);
  const wantU = await page.evaluate(m => { const X = window.__mx, us = [...new Set(X.items(m).map(i => i.unit))].filter(u => X.readiness(m, u).seen); us.sort((a, b) => X.readiness(m, a).score - X.readiness(m, b).score || a - b); return us[0]; }, plan.focus);
  ok(dumpUnit === wantU, 'the Brain dump is on the weakest unit (' + dumpUnit + ')');
  const plan60 = await page.evaluate(() => window.__ri.plan(60).steps.map(s => s.kind));
  ok(plan60.indexOf('quiz') >= 0, '60 minutes adds an SBAQ quiz (' + plan60.join() + ')');
  const route = await page.$$eval('#riRunBox .ri-step', l => l.length);
  ok(route >= 3 && /≈ \d+ min/.test(await page.textContent('#riRunBox .ri-min')), 'the route shows each step with a time (' + route + ')');
  ok(/today · ≈ \d+ min left/.test(await page.textContent('#riStats')), 'today\'s ring shows the set and minutes');
  // final sweep in the last 2 days
  const sweep = await page.evaluate(() => { const S = window.__mx.state(), old = S.prefs.exams.tort, d = new Date(); d.setDate(d.getDate() + 2);
    S.prefs.exams.tort = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const p = window.__ri.plan(30); S.prefs.exams.tort = old;
    return { sweep: p.sweep, mods: p.steps.map(s => s.module || (s.mods || []).join('+')), first: p.steps[0].label }; });
  ok(sweep.sweep === 'tort' && sweep.mods.every(m => m === 'tort') && /Final sweep/.test(sweep.first), 'two days before an exam the run is that module only: final sweep (' + sweep.mods.join() + ')');

  // minutes a day
  await page.click('[data-ri-mins="15"]');
  ok(await page.evaluate(() => window.__mx.mx.cfg.min) === 15 && await page.getAttribute('[data-ri-mins="15"]', 'aria-pressed') === 'true', 'minutes a day can be set (15)');
  // criminal's new principles now wait until after contract, so 15 min may be enough: squeeze to 5 to check the honest message
  const beh = await page.evaluate(() => { window.__mx.mx.cfg.min = 5; Object.keys(window.__mx.mx.days).forEach(k => { window.__mx.mx.days[k][3] = 0; }); const b = window.__ri.behind(); window.__mx.mx.cfg.min = 15; return b; });
  ok(beh && beh.mins > 5, 'behind: says kindly how many minutes a day would cover everything (' + (beh && beh.mins) + ')');
  await page.click('[data-ri-mins="30"]');

  // road
  const road = await page.evaluate(() => { const r = window.__ri.road(); return { n: r.days.length, ex: r.days.filter(d => d.exams.length).map(d => d.d + d.exams.join()), sw: r.days.filter(d => d.sweep.length).map(d => d.d + d.sweep.join()),
    d0: r.days[0].study.map(s => s.module).sort().join(), d15: r.days[15].study.map(s => s.module).join(), crimEarly: r.days.slice(0, 11).some(d => d.study.some(s => s.module === 'criminal')),
    u0: r.days[0].study.filter(s => s.module === 'tort')[0].units.map(u => u.n) }; });
  ok(road.n === 20, 'a day for every day up to the last exam (' + road.n + ')');
  ok(road.ex.join() === '12tort,13contract,19criminal', 'exam days marked (' + road.ex.join() + ')');
  ok(road.sw.join() === '11tort,12contract,18criminal', 'the day before each exam is its final sweep (' + road.sw.join() + ')');
  ok(road.d0 === 'contract,tort' && !road.crimEarly && road.d15 === 'criminal', 'tort and contract interleaved first, criminal after (' + road.d0 + ' / ' + road.d15 + ')');
  ok(road.u0[0] !== 3, 'weakest units first (today: ' + road.u0.join() + ')');
  ok(await page.$$eval('#riRoad .ri-day', l => l.length) === 20 && await page.isVisible('#riRoad .ri-day.ri-now') && await page.$$eval('#riRoad .ri-day.exam', l => l.length) === 3, 'the strip shows today and the exam days');

  // wall
  await page.click('[data-ri-tab="tort"]');
  const tiles = await page.$$eval('#riWall .ri-tile', l => l.length);
  ok(tiles === 113, 'the Lexicon shows every tort principle as a tile (' + tiles + ')');
  const bands = await page.evaluate(() => { const c = {}; document.querySelectorAll('#riWall .ri-tile').forEach(t => { const b = t.getAttribute('data-band'); c[b] = (c[b] || 0) + 1; if (!t.classList.contains('mx-b-' + b)) c.bad = 1; }); return c; });
  ok(bands.weak > 0 && bands.solid > 0 && bands.new > 0 && !bands.bad, 'tiles are coloured by band (' + JSON.stringify(bands) + ')');
  ok(await page.$$eval('#riWall .ri-unit', l => l.length) === 8, 'grouped by unit');
  ok(await page.$$eval('#riWall .ri-tile i', l => l.length) === 1, 'the principle with a breakdown is marked ◆');
  const gid = await page.evaluate(() => window.__mx.items('tort', 5)[0].id);
  await page.evaluate(id => { window.__mx.grade(id, 4, 'drill'); }, gid);
  const after = await page.$eval('#riWall .ri-tile[data-id="' + gid + '"]', t => t.getAttribute('data-band') + '|' + t.className);
  ok(!/^new/.test(after) && /ri-flip/.test(after), 'a grade from any tool changes the tile at once (' + after + ')');
  // filters + search
  await page.click('[data-ri-f="weak"]');
  const vis = await page.$$eval('#riWall .ri-tile', l => l.filter(t => t.offsetParent).map(t => t.getAttribute('data-band')));
  ok(vis.length === bands.weak && vis.every(b => b === 'weak'), 'filter: weak only (' + vis.length + ')');
  await page.click('[data-ri-f="all"]');
  await page.fill('#riSearch', 'rule 2.3');
  const hit = await page.$$eval('#riWall .ri-tile', l => l.filter(t => t.offsetParent).length);
  ok(hit === 1 && /1 of 113/.test(await page.textContent('#riLexCount')), 'search finds one principle (' + hit + ')');
  await page.fill('#riSearch', '');
  await page.waitForTimeout(350); await page.screenshot({ path: SHOTS + '/runin_laptop_top.png' });

  // tabs
  await page.click('[data-ri-tab="contract"]');
  ok(await page.$$eval('#riWall .ri-tile', l => l.length) === 116, 'module tabs switch the wall (contract 116)');
  // related card from the owner's library
  await page.click('#riWall .ri-tile[data-id="lc1p01"]');
  ok(await page.isVisible('#riPanel [data-ri-card]'), 'the panel lists the owner\'s card its authority names');
  await page.click('#riPanel [data-ri-card]');
  ok(await page.isVisible('#peekModal'), 'and opens it');
  await page.keyboard.press('Escape');
  ok(await page.isVisible('#riPanel') && !(await page.isVisible('#peekModal')), 'Esc closes the card first');
  await page.click('[data-ri-tab="tort"]');

  // detail panel: self-test
  await page.click('#riWall .ri-tile[data-id="lt1p01"]');
  ok(await page.isVisible('#riPanel'), 'tapping a tile opens the panel');
  ok(!(await page.$('#riDefText')) && !/made-up definition number/i.test(await page.textContent('#riPanel')), 'the definition is covered until Reveal');
  ok(/At risk|Weak/.test(await page.textContent('#riPanel .ri-pband')), 'the band is said in plain words');
  ok(!(await page.$('#riPanel [data-ri-nail]')), 'the breakdown waits until after the reveal');
  await page.keyboard.press(' ');
  ok(await page.isVisible('#riDefText'), 'Space reveals the definition');
  const nail = await page.evaluate(() => { const n = document.querySelector('#riPanel [data-ri-nail]'); const a = n && n.querySelector('a'); return n && { t: n.textContent, li: n.querySelectorAll('ol li').length, a: a && [a.getAttribute('href'), a.target, a.rel] }; });
  ok(nail && /Made-up plain words/.test(nail.t) && nail.li === 3 && /lilac rule/.test(nail.t) && /Ann and Bo/.test(nail.t), 'then "Nail it down": plain words, numbered elements, don\'t muddle, example');
  ok(nail && nail.a[0] === 'https://example.org/a' && nail.a[1] === '_blank' && /noopener/.test(nail.a[2]), 'sources open safely in a new tab');
  const before = await page.evaluate(() => window.__mx.today()[0]);
  await page.keyboard.press('3');
  ok(/Saved\. Comes back/.test(await page.textContent('#riPanel .ri-saved')), 'grading with 3 saves and says when it comes back');
  ok(await page.evaluate(() => window.__mx.today()[0]) === before + 1, 'the grade is recorded through the mastery core');
  await page.waitForTimeout(350); await page.screenshot({ path: SHOTS + '/runin_laptop_panel.png' });
  await page.keyboard.press('ArrowRight');
  ok(await page.evaluate(() => window.__ri.ri.sel) === 'lt1p02', '→ moves to the next principle');
  await page.keyboard.press('Escape');
  ok(!(await page.$('#riPanel')) && await page.isVisible('#riStage'), 'Esc closes the panel before the Run-in');

  // run chaining with stubbed tools
  await page.evaluate(() => {
    window.__calls = [];
    const fin = (k, o) => { window.__calls.push(k + ':' + (o.from || '') + ':' + (o.ids ? o.ids.length : o.unit)); setTimeout(() => { if (o.ids) o.ids.slice(0, 4).forEach((id, i) => window.__mx.grade(id, i ? 3 : 1, 'drill')); o.onDone({ kind: k, graded: 4, right: 3 }); }, 60); };
    window.__riTools = {
      define: o => fin('define', o), dump: o => fin('dump', o), spot: o => fin('spot', o),
      quiz: () => { window.__calls.push('quiz'); const m = document.getElementById('quizModal'); m.hidden = false; setTimeout(() => { m.hidden = true; }, 80); return true; },
      mistakes: ids => { window.__calls.push('mistakes:' + ids.join()); const m = document.getElementById('quizModal'); m.hidden = false; setTimeout(() => { m.hidden = true; }, 80); }
    };
  });
  const runPlan = await page.evaluate(() => window.__ri.plan().steps.map(s => s.kind));
  await page.click('#riRunBox [data-ri="start"]');
  ok(await page.isVisible('#riRail'), 'Start shows the progress rail');
  await page.waitForSelector('#riFinish', { timeout: 10000 });
  const calls = await page.evaluate(() => window.__calls);
  ok(calls.length === runPlan.length && /^define:run:\d+/.test(calls[0]) && calls.some(c => /^dump:run:\d/.test(c)) && calls.some(c => c === 'mistakes:mBlind1'), 'each step opens the next tool in order (' + calls.join(' → ') + ')');
  const fin = await page.textContent('#riFinish');
  ok(/4 principles tested/.test(fin) && /Ready for exam day/.test(fin) && /→/.test(fin), 'the finish card sums up: tested, readiness before → after (' + fin.slice(0, 80).replace(/\s+/g, ' ') + '…)');
  ok(!(await page.$('#riRail')), 'the rail goes when the run ends');
  await page.waitForTimeout(350); await page.screenshot({ path: SHOTS + '/runin_laptop_finish.png' });
  await page.click('[data-ri="fin-close"]');
  // skip + end
  await page.evaluate(() => { window.__calls = []; window.__riTools.define = o => { window.__calls.push('define-wait'); }; });
  await page.click('#riRunBox [data-ri="start"]');
  await page.waitForTimeout(150);
  ok(/1 of/.test(await page.textContent('#riRail')), 'a step that is still open waits');
  await page.waitForTimeout(350); await page.screenshot({ path: SHOTS + '/runin_laptop_running.png' });
  await page.click('[data-ri-rail="skip"]');
  await page.waitForFunction(() => window.__calls.length >= 2, null, { timeout: 3000 }).catch(() => {});
  const sk = await page.evaluate(() => ({ c: window.__calls.slice(), r: window.__ri.ri.run && window.__ri.ri.run.steps[0].state }));
  ok(sk.r === 'skipped' && sk.c.length >= 2, 'Skip moves on to the next step (' + sk.c.join(' → ') + ')');
  await page.evaluate(() => { window.__riTools.dump = o => { window.__calls.push('dump-wait'); }; });
  await page.waitForTimeout(200);
  await page.click('[data-ri-rail="end"]');
  await page.waitForSelector('#riFinish');
  ok(/ended early/i.test(await page.textContent('#riFinish')), 'End finishes the run early with a summary');
  await page.keyboard.press('Escape');
  ok(!(await page.$('#riFinish')), 'Esc closes the summary');

  // close and home strip start
  await page.keyboard.press('Escape');
  ok(!(await page.$('#riStage')), 'Esc closes the Run-in');
  await page.evaluate(() => { window.__calls = []; window.__riTools.define = o => { window.__calls.push('define'); }; });
  await page.waitForSelector('#today [data-ri-home="run"]');
  await page.click('#today [data-ri-home="run"]');
  await page.waitForSelector('#riRail');
  ok(await page.evaluate(() => window.__calls[0] === 'define'), '"Start today\'s run" on the home screen opens the Run-in and starts the run');
  await page.click('[data-ri-rail="end"]');
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
  // real quiz window: closing it ends that step
  await page.evaluate(() => { delete window.__riTools.quiz; window.__calls = []; window.__riTools.define = o => setTimeout(() => o.onDone({}), 30); window.__riTools.dump = o => setTimeout(() => o.onDone({}), 30); window.__riTools.spot = o => setTimeout(() => o.onDone({}), 30); });
  await page.click('#riBtn'); await page.waitForSelector('#riRunBox [data-ri="start"]');
  await page.click('[data-ri-mins="60"]');
  const hasQuiz = await page.evaluate(() => window.__ri.plan().steps.some(s => s.kind === 'quiz'));
  if (hasQuiz) {
    await page.click('#riRunBox [data-ri="start"]');
    await page.waitForSelector('#quizModal:not([hidden])', { timeout: 8000 });
    ok(true, 'the SBAQ step opens the real quiz window over the Run-in');
    await page.evaluate(() => { const m = document.getElementById('quizModal'); m.querySelector('[data-close], .modal-close, [aria-label="Close"]') ? m.querySelector('[data-close], .modal-close, [aria-label="Close"]').click() : null; });
    await page.waitForFunction(() => document.getElementById('quizModal').hidden, null, { timeout: 3000 }).catch(async () => { await page.keyboard.press('Escape'); });
    await page.waitForFunction(() => !window.__ri.ri.run || window.__ri.ri.run.steps.filter(s => s.kind === 'quiz')[0].state !== 'on', null, { timeout: 5000 }).catch(() => {});
    ok(await page.evaluate(() => !window.__ri.ri.run || window.__ri.ri.run.steps.filter(s => s.kind === 'quiz')[0].state === 'done'), 'closing the quiz window ends that step and the run moves on');
    if (await page.$('#riRail')) await page.click('[data-ri-rail="end"]');
  } else ok(false, 'a 60-minute run includes an SBAQ quiz');
  await page.click('[data-ri-mins="30"]').catch(() => {});
  ok(page.errs.length === 0, 'no page errors (' + page.errs.join(' | ') + ')');
  await page.waitForTimeout(350); await page.screenshot({ path: SHOTS + '/runin_laptop_full.png', fullPage: false });

  // Phone
  const ph = await boot(b, { ...devices['iPhone 13'], deviceScaleFactor: 1 });
  await seed(ph);
  await ph.evaluate(() => { window.__ri.badge(); return window.__mx.load(true); });
  ok(await ph.isVisible('#riBtn'), 'phone: the Run-in button is in the toolbar');
  await ph.waitForSelector('#today .ri-home').catch(() => {});
  await ph.waitForTimeout(350); await ph.screenshot({ path: SHOTS + '/home_phone.png' });
  await ph.click('#riBtn');
  await ph.waitForSelector('#riWall .ri-tile');
  const over = await ph.evaluate(() => { const b = document.querySelector('#riStage .mx-body'); return { b: b.scrollWidth - b.clientWidth, d: document.documentElement.scrollWidth - innerWidth }; });
  ok(over.b <= 1 && over.d <= 1, 'phone: no sideways scrolling (' + JSON.stringify(over) + ')');
  const fs = await ph.$eval('.ri-route .ri-why', e => parseFloat(getComputedStyle(e).fontSize));
  ok(fs >= 12, 'phone: small print still readable (' + fs + 'px)');
  const tw = await ph.$eval('#riWall .ri-tile', e => e.getBoundingClientRect().height);
  ok(tw >= 44, 'phone: tiles are big enough to tap (' + Math.round(tw) + 'px)');
  await ph.waitForTimeout(350); await ph.screenshot({ path: SHOTS + '/runin_phone_top.png' });
  await ph.evaluate(() => document.getElementById('riRunH').scrollIntoView());
  await ph.waitForTimeout(350); await ph.screenshot({ path: SHOTS + '/runin_phone_run.png' });
  await ph.evaluate(() => document.getElementById('riRoadH').scrollIntoView());
  await ph.waitForTimeout(350); await ph.screenshot({ path: SHOTS + '/runin_phone_road.png' });
  await ph.evaluate(() => document.getElementById('riLexSec').scrollIntoView());
  await ph.waitForTimeout(350); await ph.screenshot({ path: SHOTS + '/runin_phone_lexicon.png' });
  await ph.click('[data-ri-tab="tort"]');
  await ph.click('#riWall .ri-tile[data-id="lt1p01"]');
  await ph.click('#riReveal');
  const pr = await ph.$eval('#riPanel', e => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, b: r.bottom }; });
  ok(pr.l >= 0 && pr.r <= 391 && pr.b <= 845, 'phone: the panel is a bottom sheet that fits the screen');
  await ph.waitForTimeout(350); await ph.screenshot({ path: SHOTS + '/runin_phone_panel.png' });
  ok(ph.errs.length === 0, 'phone: no page errors (' + ph.errs.join(' | ') + ')');
  await b.close();
})();
