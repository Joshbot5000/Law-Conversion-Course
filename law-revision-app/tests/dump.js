// Brain dump: setup, writing (no headwords shown, clock + pause, draft, hints), marking guards, results, history, drill, self-mark, phone.
// Made-up principles only (never the owner's content).
const { chromium, devices } = require('playwright');
const path = require('path');
const T = __dirname;
const SHOTS = process.env.BD_SHOTS || '';
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name + '.png') }); };

// A bigger made-up tort unit so the results look like a real one.
const EXTRA = () => {
  const P = (id, h, d, a) => ({ id, h, d, a: a || '', t: h + ': ' + d });
  const tort = window.__MX_LISTS['lexicon-tort'];
  if (!tort.units.some(u => u.n === 2)) tort.units.push({ id: 'lxt2', n: 2, title: 'Noisy neighbours', c: [], s: [], p: [
    P('lxt2p01', 'Humming nuisance', 'Humming after midnight is an unlawful interference with a neighbour.', 'Kappa v Lambda'),
    P('lxt2p02', 'Hedge height rule', 'A hedge over three metres must be trimmed if the neighbour asks.'),
    P('lxt2p03', 'Barking excuse', 'A dog barking is excused only if the owner was asleep.', 'Mu v Nu'),
    P('lxt2p04', 'Garden gnome defence', 'Gnomes placed before the neighbour arrived are a complete defence.'),
    Object.assign(P('lxt2p05', 'Lantern glare', 'Bright lanterns aimed at a window are a nuisance only if left on all night.', 'Xi v Pi'),
      { x: { plain: 'Lanterns at a window count only when on all night.', steps: ['Bright lantern', 'Aimed at a window', 'Left on all night'], muddle: 'Not any light: it must be aimed and all night.', eg: 'Ann points a lamp at Bo.', src: [{ t: 'Made-up guide', u: 'https://example.org/lantern' }] } }),
    P('lxt2p06', 'Compost smell', 'A compost smell is reasonable if the heap is turned weekly.', 'Omicron Act 1999 s 4'),
    P('lxt2p07', 'Fence lean', 'A leaning fence is the duty of whoever owns the posts.'),
    P('lxt2p08', 'Wind chime limit', 'Wind chimes are allowed up to three at a time.')
  ] });
};
async function boot(b, opts) {
  const ctx = await b.newContext(opts);
  await ctx.route(/cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net|fonts\.g/, r => r.abort());
  await ctx.addInitScript(() => { window.__mxTest = true; });
  await ctx.addInitScript({ path: path.join(T, 'sample_seed.js') });
  await ctx.addInitScript({ path: path.join(T, 'mockclaude.js') });
  await ctx.addInitScript({ path: path.join(T, 'fixtures', 'mastery_lists.js') });
  await ctx.addInitScript(EXTRA);
  const page = await ctx.newPage(); page.errs = [];
  page.on('pageerror', e => page.errs.push(e.message));
  await page.goto('file://' + path.join(T, 'online_wrapped.html'));
  await page.waitForFunction(() => document.querySelector('#statTotal').textContent !== '0');
  return page;
}
const HEADS = ['Humming nuisance', 'Hedge height rule', 'Barking excuse', 'Garden gnome defence', 'Lantern glare', 'Compost smell', 'Fence lean', 'Wind chime limit'];
const TEXT = 'Humming late at night counts as an unlawful interference with your neighbour (Kappa v Lambda).\nHedges taller than three metres have to be cut if the neighbour asks.\nBarking dogs - excused if the owner was awake.\nCompost heaps are fine if turned.\nAlso you can\'t park a tractor on a shared drive.';
const MORE = '\nGnomes are a defence if they were there first.\nWind chimes: you can have a few.';

(async () => {
  const b = await chromium.launch();
  const page = await boot(b, { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
  await page.evaluate(() => window.__mxSeed());
  await page.evaluate(() => window.__mx.load(true));

  // ---------- 1. setup ----------
  await page.evaluate(() => { window.__done = []; window.__bd.open({ onDone: r => window.__done.push(r) }); });
  await page.waitForSelector('#bdStage .bd-units');
  const st = await page.evaluate(() => ({ mods: [...document.querySelectorAll('.bd-mod')].map(x => x.dataset.mod), why: document.querySelector('.bd-why').textContent, times: [...document.querySelectorAll('.bd-time')].map(x => x.textContent) }));
  ok(st.mods.join() === 'contract,tort,criminal', 'setup offers the three modules (' + st.mods.join() + ')');
  ok(/shows the gaps multiple choice hides/.test(st.why), 'setup says why free recall works');
  ok(st.times.join('|') === '3 min|5 min|8 min|No clock', 'time choices: 3 / 5 / 8 minutes or no clock');
  await page.click('.bd-mod[data-mod="tort"]');
  await page.click('.bd-unit[data-unit="2"]');
  const uc = await page.evaluate(() => { const u = document.querySelector('.bd-unit[data-unit="2"]'); return { t: u.textContent, sel: u.classList.contains('bd-sel'), bar: !!u.querySelector('.bd-rbar') }; });
  ok(uc.sel && /8 principles/.test(uc.t) && /Never dumped/.test(uc.t) && uc.bar, 'unit card shows its principle count, readiness bar and dump record');
  ok(!HEADS.some(h => uc.t.includes(h)), 'the setup never shows a headword');
  await page.click('.bd-time[data-secs="180"]');
  await shot(page, 'laptop-1-setup');

  // ---------- 2. dump ----------
  await page.click('[data-bd="start"]');
  await page.waitForSelector('.bd-ta');
  const view = await page.evaluate(() => document.querySelector('#bdStage').innerText);
  ok(/Noisy neighbours/.test(view), 'the unit title is the prompt');
  ok(!HEADS.some(h => view.includes(h)), 'no headword is shown while writing');
  await page.fill('.bd-ta', TEXT);
  await page.waitForTimeout(700);
  const wc = await page.evaluate(() => +document.querySelector('.bd-wc b').textContent);
  ok(wc === 62 || wc > 50, 'live word count (' + wc + ')');
  // the clock runs, and stops while the tab is hidden
  const c0 = await page.evaluate(() => { const S = window.__bd.cur(); return S.used + (S.runFrom ? Date.now() - S.runFrom : 0); });
  await page.waitForTimeout(1200);
  const c1 = await page.evaluate(() => { const S = window.__bd.cur(); return S.used + (S.runFrom ? Date.now() - S.runFrom : 0); });
  ok(c1 - c0 > 900, 'the clock counts down while writing');
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); });
  const h0 = await page.evaluate(() => window.__bd.cur().used);
  await page.waitForTimeout(1200);
  const h1 = await page.evaluate(() => { const S = window.__bd.cur(); return { used: S.used, run: S.runFrom }; });
  ok(h1.used === h0 && !h1.run, 'the clock pauses while the tab is hidden');
  await page.evaluate(() => { delete document.visibilityState; document.dispatchEvent(new Event('visibilitychange')); });
  const back = await page.evaluate(() => !!window.__bd.cur().runFrom);
  ok(back, 'and carries on when it comes back');
  // manual pause hides the booklet
  await page.click('[data-bd="pause"]');
  const pz = await page.evaluate(() => ({ cover: !document.querySelector('.bd-cover').hidden, ro: document.querySelector('.bd-ta').readOnly, run: window.__bd.cur().runFrom }));
  ok(pz.cover && pz.ro && !pz.run, 'Pause stops the clock and covers the page');
  await page.click('[data-bd="resumeclock"]');
  // hints after half the time
  const hb0 = await page.evaluate(() => document.querySelector('.bd-side .bd-hintbtn').hidden);
  ok(hb0, 'no hints in the first half');
  await page.evaluate(() => { window.__bd.cur().used = 100000; });
  await page.waitForTimeout(400);
  await page.click('.bd-side .bd-hintbtn');
  const hn = await page.evaluate(() => ({ chips: [...document.querySelectorAll('.bd-hint')].map(x => x.textContent), ids: Object.keys(window.__bd.cur().hints) }));
  ok(hn.chips.join('|') === 'Garden gnome defence|Lantern glare|Fence lean', 'hints show 3 headwords not yet mentioned (' + hn.chips.join('|') + ')');
  await page.click('.bd-ta'); await page.keyboard.press('End'); await page.keyboard.press('Control+End');
  await page.keyboard.type(MORE);
  await page.waitForTimeout(700);
  await shot(page, 'laptop-2-writing');

  // draft survives a reload
  const typed = await page.evaluate(() => document.querySelector('.bd-ta').value);
  await page.reload();
  await page.waitForFunction(() => document.querySelector('#statTotal').textContent !== '0');
  await page.evaluate(() => window.__mx.load(true));
  await page.evaluate(() => { window.__done = []; window.__bd.open({ onDone: r => window.__done.push(r) }); });
  await page.waitForSelector('.bd-resume');
  await page.click('[data-bd="resume"]');
  await page.waitForSelector('.bd-ta');
  const rs = await page.evaluate(() => ({ v: document.querySelector('.bd-ta').value, hints: Object.keys(window.__bd.cur().hints).length, used: window.__bd.cur().used, secs: window.__bd.cur().secs }));
  ok(rs.v === typed, 'the draft comes back after a reload, word for word');
  ok(rs.hints === 3 && rs.used >= 100000 && rs.secs === 180, 'the hints and the clock come back too');

  // ---------- 3. marking (mocked Claude) ----------
  await page.evaluate(() => {
    window.__prompts = [];
    window.__mockHooks = [function (text) {
      if (text.indexOf('BRAIN DUMP MARK') === 0) { window.__prompts.push(text); return { items: [
        { id: 'lxt2p01', status: 'got', quote: 'Humming late at night counts as an unlawful interference with your neighbour', note: '' },
        { id: 'lxt2p02', status: 'got', quote: 'Hedges over three metres must always be trimmed', note: '' },
        { id: 'lxt2p03', status: 'wrong', quote: 'Barking dogs - excused if the owner was awake', note: 'The owner must be asleep, not awake.' },
        { id: 'lxt2p04', status: 'got', quote: 'Gnomes are a defence if they were there first', note: '' },
        { id: 'lxt2p06', status: 'partly', quote: 'Compost heaps are fine if turned', note: 'Missing weekly, as held in Madeup v Nobody.' },
        { id: 'lxt2p08', status: 'wrong', quote: 'Wind chimes: you can have a few', note: 'Up to three at a time.' },
        { id: 'zz9', status: 'got', quote: 'Humming', note: '' }
      ], extra: ['you can\'t park a tractor on a shared drive', 'a line they never wrote'], summary: 'Strong start on humming; the lantern and fence rules are the gaps.' }; }
      if (text.indexOf('BRAIN DUMP CHECK') === 0) { window.__prompts.push(text); return { items: [
        { id: 'lxt2p01', status: 'got', note: '' }, { id: 'lxt2p03', status: 'wrong', note: 'Excused only if the owner was asleep.' },
        { id: 'lxt2p04', status: 'got', note: '' }, { id: 'lxt2p08', status: 'partly', note: 'Up to three at a time.' }] }; }
    }];
    window.__bdDefine = o => { window.__drill = { ids: o.ids, from: o.from, fn: typeof o.onDone }; };
  });
  await page.keyboard.press('Control+Enter');
  await page.waitForSelector('.bd-res .bd-tile', { timeout: 15000 });
  const pr = await page.evaluate(() => window.__prompts);
  ok(pr.length === 2, 'two passes: mark, then check');
  ok(/\[lxt2p05\] Lantern glare — Bright lanterns.*\(Xi v Pi\) ELEMENTS: 1\) Bright lantern/.test(pr[0]) && pr[0].includes('Gnomes are a defence'), 'the mark prompt sends [id] headword — definition (authorities), the elements and their text');
  ok(/Judge ONLY against the definitions/.test(pr[0]) && /merely named/.test(pr[0]) && /contradicts/.test(pr[0]), 'the mark prompt carries the hard rules');
  const ckIds = (pr[1].match(/\[(lxt2p\d+)\]/g) || []).join();
  ok(ckIds === '[lxt2p01],[lxt2p03],[lxt2p04],[lxt2p08]', 'the check gets only the got / wrong items with real quotes (' + ckIds + ')');
  await page.waitForTimeout(1800);
  await shot(page, 'laptop-3-results');
  const R = await page.evaluate(() => {
    const t = {}; document.querySelectorAll('.bd-res .bd-tile').forEach(x => { t[x.dataset.id] = { s: x.dataset.status, lit: x.classList.contains('bd-lit'), q: (x.querySelector('blockquote') || {}).textContent || '', note: (x.querySelector('.bd-note') || {}).textContent || '' }; });
    return { t, big: document.querySelector('.bd-big').textContent, pct: document.querySelector('.bd-stamp b').textContent, sum: (document.querySelector('.bd-sum') || {}).textContent,
      hl: [...document.querySelectorAll('.bd-hl')].map(m => [m.className.replace('bd-hl ', ''), m.textContent]), drill: (document.querySelector('[data-bd="drill"]') || {}).textContent };
  });
  ok(R.t.lxt2p01.s === 'got' && R.t.lxt2p01.q.includes('Humming late at night'), 'a real quote that shows it = got, quote under the tile');
  ok(R.t.lxt2p02.s === 'partly' && !R.t.lxt2p02.q, 'a made-up quote is dropped and its got becomes partly');
  ok(R.t.lxt2p03.s === 'wrong' && R.t.lxt2p03.note === 'Excused only if the owner was asleep.', 'a confirmed wrong stays wrong with the check\'s note');
  ok(R.t.lxt2p08.s === 'partly', 'a wrong overturned by the check becomes partly');
  ok(R.t.lxt2p04.s === 'partly', 'a hinted principle scores partly at most');
  ok(R.t.lxt2p06.s === 'partly' && R.t.lxt2p06.note === '', 'a note naming an invented case is dropped');
  ok(R.t.lxt2p05.s === 'missed' && R.t.lxt2p07.s === 'missed' && !R.t.zz9, 'items not returned are missed; unknown ids are ignored');
  ok(Object.values(R.t).every(x => x.lit), 'every tile lights up');
  ok(/1 of 8 recalled/.test(R.big) && R.pct === '38%', 'score: 1 of 8 recalled, 38% (' + R.big + ', ' + R.pct + ')');
  ok(/humming/.test(R.sum || ''), 'the summary is shown');
  const kinds = R.hl.map(h => h[0]).sort().join();
  ok(kinds === 'bd-hl-extra,bd-hl-got,bd-hl-partly,bd-hl-partly,bd-hl-partly,bd-hl-wrong', 'their text is highlighted by status, plus the off-list line (' + kinds + ')');
  ok(!R.hl.some(h => /never wrote/.test(h[1])), 'a made-up "extra" line isn\'t highlighted');
  ok(/Drill the 3 I missed/.test(R.drill || ''), 'offers to drill the missed and wrong ones (' + R.drill + ')');
  // Reveal + Nail it down
  await page.click('.bd-tile[data-id="lxt2p05"] [data-rev]');
  const at = await page.evaluate(() => { const d = document.querySelector('.bd-tile[data-id="lxt2p05"] .bd-def'); const a = d.querySelector('.bd-src a'); return { hidden: d.hidden, t: d.textContent, href: a && a.href, tgt: a && a.target, rel: a && a.rel }; });
  ok(!at.hidden && /Bright lanterns aimed/.test(at.t) && /Nail it down/.test(at.t) && /Left on all night/.test(at.t) && /Don't muddle/.test(at.t), 'Reveal shows the definition and the "nail it down" breakdown');
  ok(at.href === 'https://example.org/lantern' && at.tgt === '_blank' && /noopener/.test(at.rel), 'sources open in a new tab, safely');
  await page.waitForTimeout(250);
  await shot(page, 'laptop-4-reveal');
  // grades + history
  const G = await page.evaluate(async () => { await window.__mx.flush(); const m = window.__mock.store['mxmem/lexicon-tort']; const h = Object.keys(window.__mock.store).filter(k => k.indexOf('mxdump/') === 0).map(k => window.__mock.store[k]); return { t: m && m.t, h, today: window.__mx.today() }; });
  const g = id => G.t && G.t[id] && G.t[id][6];
  ok(g('lxt2p01') === 3 && g('lxt2p02') === 2 && g('lxt2p03') === 1 && g('lxt2p05') === 1 && g('lxt2p04') === 2, 'grades written to mxmem: got 3, partly 2, wrong/missed 1');
  ok(G.today[2] > 0, 'time spent is added to today');
  ok(G.h.length === 1 && G.h[0].unit === 2 && G.h[0].module === 'tort' && G.h[0].items.lxt2p03 === 'wrong' && G.h[0].score === 38 && G.h[0].text.includes('Gnomes') && !JSON.stringify(G.h[0]).includes('Bright lanterns'), 'the attempt is saved in mxdump/ with statuses, not definitions');
  const dr = await page.evaluate(() => localStorage.getItem('lawRevisionApp.v1.mxdumpDraft'));
  ok(!dr, 'the draft is cleared once marked');
  await page.click('[data-bd="drill"]');
  const da = await page.evaluate(() => window.__drill);
  ok(da && da.ids.join() === 'lxt2p03,lxt2p05,lxt2p07' && da.fn === 'function', 'Drill calls openDefine with the right ids (' + (da && da.ids.join()) + ')');

  // ---------- again, then self-mark (Claude fails) ----------
  await page.click('[data-bd="again"]');
  await page.waitForSelector('.bd-ta');
  ok(await page.evaluate(() => document.querySelector('.bd-ta').value === ''), 'Dump this unit again starts a clean page');
  await page.fill('.bd-ta', 'Humming after midnight is unlawful interference. Lanterns left on all night aimed at a window.');
  await page.evaluate(() => { window.__mockHooks = [t => (t.indexOf('BRAIN DUMP') === 0 ? 'not json at all' : undefined)]; });
  await page.click('.bd-side [data-bd="done"]');
  await page.waitForSelector('[data-bd="self"]', { timeout: 15000 });
  await page.click('[data-bd="self"]');
  await page.waitForSelector('.bd-sc');
  const sc0 = await page.evaluate(() => document.querySelector('.bd-selflist').innerText);
  ok(!/Humming nuisance/.test(sc0), 'self-mark starts with every principle covered');
  await page.evaluate(() => document.activeElement && document.activeElement.blur());
  await page.keyboard.press('Space');
  const sc1 = await page.evaluate(() => document.querySelector('.bd-sc[data-id="lxt2p01"]').innerText);
  ok(/Humming nuisance/.test(sc1) && /after midnight/.test(sc1), 'Space reveals the next one');
  await shot(page, 'laptop-5-selfmark');
  await page.keyboard.press('1');
  for (const k of ['2', '3', '2', '1', '3', '3', '3']) { await page.keyboard.press('Space'); await page.keyboard.press(k); }
  const sd = await page.evaluate(() => !document.querySelector('[data-bd="selfdone"]').disabled);
  ok(sd, 'all ticked: results unlock');
  await page.click('[data-bd="selfdone"]');
  await page.waitForSelector('.bd-res');
  const S2 = await page.evaluate(() => ({ t: [...document.querySelectorAll('.bd-res .bd-tile')].map(x => x.dataset.status).join(), delta: (document.querySelector('.bd-delta') || {}).textContent || '', gain: !!document.querySelector('.bd-tile[data-id="lxt2p05"] .bd-gain') }));
  ok(S2.t === 'got,partly,missed,partly,got,missed,missed,missed', 'self-marks become the results (' + S2.t + ')');
  ok(/last time/.test(S2.delta) && S2.gain, 'results compare with last time and flag what is newly recalled');
  await page.waitForTimeout(1500);
  await shot(page, 'laptop-6-results-again');
  // done → onDone once
  await page.click('[data-bd="fin"]');
  await page.keyboard.press('Escape');
  const dn = await page.evaluate(() => window.__done);
  ok(dn.length === 1 && dn[0].kind === 'dump' && dn[0].graded === 16 && dn[0].right === 3 && dn[0].module === 'tort' && dn[0].unit === 2 && dn[0].ms > 0 && dn[0].score === 38, 'onDone once with the totals (' + JSON.stringify(dn) + ')');
  ok(!(await page.$('#bdStage')), 'Done closes it');
  // history trend on setup
  await page.evaluate(() => window.__bd.open({}));
  await page.waitForSelector('.bd-units');
  await page.click('.bd-mod[data-mod="tort"]');
  const sp = await page.evaluate(() => { const u = document.querySelector('.bd-unit[data-unit="2"]'); return { bars: u.querySelectorAll('.bd-spark rect').length, t: u.innerText }; });
  ok(sp.bars === 2 && /Last dump 38%/.test(sp.t), 'setup shows the unit\'s last score and trend (' + sp.bars + ' bars)');
  await page.click('.bd-unit[data-unit="2"]');
  await shot(page, 'laptop-7-setup-history');

  // ---------- Esc asks before throwing away; Ctrl/Cmd+Enter; time's up ----------
  await page.click('[data-bd="start"]');
  await page.waitForSelector('.bd-ta');
  await page.fill('.bd-ta', 'Some words here.');
  await page.keyboard.press('Escape');
  await page.waitForSelector('#dialogModal:not([hidden])');
  ok(/Leave this brain dump/.test(await page.textContent('#dialogTitle')), 'Esc with words on the page asks first');
  await page.click('#dialogButtons button:has-text("Keep writing")');
  ok(!!(await page.$('#bdStage .bd-ta')), '"Keep writing" stays');
  await page.evaluate(() => { const S = window.__bd.cur(); S.used = S.secs * 1000 - 300; });
  await page.waitForTimeout(800);
  const tu = await page.evaluate(() => ({ ban: !document.querySelector('.bd-banner').hidden && document.querySelector('.bd-banner').textContent, ro: document.querySelector('.bd-ta').readOnly }));
  ok(/Time\./.test(tu.ban) && !tu.ro, 'time\'s up: a gentle stop, they can still add a line');
  await page.evaluate(() => { window.__bd.cur().upAt -= 61000; });
  await page.waitForTimeout(500);
  ok(await page.evaluate(() => document.querySelector('.bd-ta').readOnly && /Pens down/.test(document.querySelector('.bd-banner').textContent)), 'after a minute: pens down');
  await page.click('#bdStage [data-mx-close]');
  await page.waitForSelector('#dialogModal:not([hidden])');
  await page.click('#dialogButtons button:has-text("Throw it away")');
  await page.waitForTimeout(100);
  ok(!(await page.$('#bdStage')) && !(await page.evaluate(() => localStorage.getItem('lawRevisionApp.v1.mxdumpDraft'))), 'the close button asks too; "Throw it away" leaves and drops the draft');
  // safety helper
  const sf = await page.evaluate(() => [window.__bd.safe('See Kappa v Lambda.', 'Humming Kappa v Lambda'), window.__bd.safe('In Madeup v Nobody.', 'Kappa v Lambda'), window.__bd.safe('Under s 4.', 'Omicron Act 1999 s 4'), window.__bd.safe('Under s 9.', 'Omicron Act 1999 s 4')]);
  ok(sf[0] && !sf[1] && sf[2] && !sf[3], 'case / section guard keeps what the material has and drops the rest');
  ok(!page.errs.length, 'no page errors (' + page.errs.join(' | ') + ')');

  // ---------- phone ----------
  const ph = await boot(b, { ...devices['iPhone 13'], deviceScaleFactor: 1 });
  await ph.evaluate(() => window.__mxSeed());
  await ph.evaluate(() => window.__mx.load(true));
  await ph.evaluate(() => { window.__done = []; window.__bd.open({ module: 'tort', unit: 2, from: 'run', onDone: r => window.__done.push(r) }); });
  await ph.waitForSelector('.bd-units-one');
  const p1 = await ph.evaluate(() => ({ mods: document.querySelectorAll('.bd-mod').length, units: document.querySelectorAll('.bd-unit').length, times: document.querySelectorAll('.bd-time').length, back: document.querySelector('#bdStage [data-mx-close]').textContent, sw: document.querySelector('#bdStage .mx-body').scrollWidth, w: window.innerWidth }));
  ok(p1.mods === 0 && p1.units === 1 && p1.times === 4, 'with module + unit given, setup only asks for the time');
  ok(/Run-in/.test(p1.back), 'from the Run-in the header says "◀ Run-in"');
  ok(p1.sw <= p1.w, 'phone setup: no sideways scroll (' + p1.sw + ' / ' + p1.w + ')');
  await shot(ph, 'phone-1-setup');
  await ph.click('[data-bd="start"]');
  await ph.waitForSelector('.bd-ta');
  await ph.fill('.bd-ta', TEXT);
  await ph.evaluate(() => { window.__bd.cur().used = 160000; });
  await ph.waitForTimeout(500);
  const p2 = await ph.evaluate(() => { const ta = document.querySelector('.bd-ta').getBoundingClientRect(), bar = document.querySelector('.bd-phonebar').getBoundingClientRect(), clk = document.querySelector('.bd-topclock'); return { ta: ta.height, bar: bar.bottom, h: window.innerHeight, clk: getComputedStyle(clk).display, side: getComputedStyle(document.querySelector('.bd-side')).display, sw: document.querySelector('#bdStage .mx-body').scrollWidth, w: window.innerWidth, hint: !document.querySelector('.bd-phonebar .bd-hintbtn').hidden }; });
  ok(p2.ta > p2.h * 0.5 && p2.bar <= p2.h + 1, 'phone: the page fills the screen, the done bar sits at the bottom (' + Math.round(p2.ta) + 'px)');
  ok(p2.clk === 'flex' && p2.side === 'none' && p2.hint, 'phone: compact clock in the header, hints in the bottom bar');
  ok(p2.sw <= p2.w, 'phone writing: no sideways scroll');
  await shot(ph, 'phone-2-writing');
  await ph.evaluate(() => { window.__mockHooks = [function (text) {
    if (text.indexOf('BRAIN DUMP MARK') === 0) return { items: [
      { id: 'lxt2p01', status: 'got', quote: 'Humming late at night counts as an unlawful interference with your neighbour' },
      { id: 'lxt2p02', status: 'got', quote: 'Hedges taller than three metres have to be cut if the neighbour asks' },
      { id: 'lxt2p03', status: 'wrong', quote: 'excused if the owner was awake', note: 'Only if the owner was asleep.' },
      { id: 'lxt2p06', status: 'partly', quote: 'Compost heaps are fine if turned', note: 'Turned weekly.' }], extra: [], summary: 'Good on humming and hedges; lanterns, gnomes and fences are missing.' };
    if (text.indexOf('BRAIN DUMP CHECK') === 0) return { items: [] };
  }]; });
  await ph.click('.bd-phonebar [data-bd="done"]');
  await ph.waitForSelector('.bd-res .bd-tile', { timeout: 15000 });
  await ph.waitForTimeout(1700);
  const p3 = await ph.evaluate(() => ({ sw: document.querySelector('#bdStage .mx-body').scrollWidth, w: window.innerWidth, n: document.querySelectorAll('.bd-tile.bd-lit').length }));
  ok(p3.n === 8 && p3.sw <= p3.w, 'phone results: tiles fit, no sideways scroll');
  await shot(ph, 'phone-3-results');
  await ph.evaluate(() => document.querySelector('.bd-answer').scrollIntoView());
  await shot(ph, 'phone-4-answer');
  await ph.click('#bdStage [data-mx-close]');
  const p4 = await ph.evaluate(() => window.__done);
  ok(p4.length === 1 && p4[0].graded === 8 && p4[0].right === 2, 'phone: onDone once (' + JSON.stringify(p4) + ')');
  ok(!ph.errs.length, 'phone: no page errors (' + ph.errs.join(' | ') + ')');
  await b.close();
})();
