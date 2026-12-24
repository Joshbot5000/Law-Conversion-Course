// Spot the issues (Part A issue-spotting trainer): setup, writing state, the local guards (inexact trigger, invented case,
// unknown principle), the strict check (a failed issue dropped), marking by tap and by selection, the picker, reveal scoring
// (FOUND / HALF / MISSED / false alarm / red herring), verbatim definitions + elements, answer plan + copy, grades in mxmem,
// saved to mxspot/, replay without Claude, onDone once, the retry + kind failure, and the phone layout. Made-up law only.
const { chromium, devices } = require('playwright');
const path = require('path');
const fs = require('fs');
const T = __dirname;
const SHOTS = process.env.SX_SHOTS || '/tmp/claude-0/-home-user-law-conversion-course/ff892ca1-3d12-537e-8eba-b8ddf816128f/scratchpad/runin/shots/spot';
try { fs.mkdirSync(SHOTS, { recursive: true }); } catch (e) { /* ignore */ }
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };

// The made-up scenario Claude "writes" (see hooks below).
const P1 = 'On 3 March, Wanda waved a green flag at Otto across the market and shouted that her bicycle was his for a pebble. Otto replied in red ink on a napkin, then posted a letter in blue ink the next day.';
const P2 = "Wanda said nothing when Otto's letter arrived on Tuesday. Otto handed her a shiny pebble from the beach. Last year Otto had fixed Wanda's fence, and Wanda now promised him her lawnmower because of it.";
const P3 = "Wanda's neighbour, Pip, wore a purple hat to the market that day.";
const SCEN = {
  title: 'The bicycle at the market', advise: 'Advise Otto.', paras: [P1, P2, P3],
  issues: [
    { n: 1, label: 'Was the flag an offer?', items: ['lxc1p01'], triggers: ['waved a green flag at Otto'], rule: 'An offer is a made-up promise shown by a green flag.', apply: 'Wanda waved a green flag while promising the bicycle.', conclude: 'Probably an offer.' },
    { n: 2, label: 'Did Otto accept?', items: ['lxc1p02'], triggers: ['Otto replied in red ink on a napkin', '  “posted a letter in blue ink”  '], rule: 'Acceptance is saying yes in blue ink only.', apply: 'The napkin was red ink, so not an acceptance; the letter was blue.', conclude: 'Accepted by the letter.', els: [{ id: 'lxc1p02', k: 1, met: 'yes' }, { id: 'lxc1p02', k: 2, met: 'no' }] },
    { n: 3, label: 'Does silence count?', items: ['lxc1p03'], triggers: ["said nothing when Otto's letter arrived on Tuesday"], rule: 'Silence counts on Tuesdays.', apply: 'As in Kappa v Lambda, silence on a Tuesday binds her.', conclude: 'Arguably bound.' },
    { n: 4, label: 'Was the pebble enough?', items: ['lxc2p01'], triggers: ['handed her a shiny pebble'], rule: 'Any pebble is enough value.', apply: 'A pebble was handed over.', conclude: 'Yes.' },
    { n: 5, label: 'Past favour', items: ['lxc2p02'], triggers: ["Otto had fixed Wanda's fence last summer"], rule: 'Old favours do not count.', apply: 'The fence.', conclude: 'No.' },
    { n: 6, label: 'Kappa v Lambda estoppel', items: ['lxc1p01'], triggers: ['shouted that her bicycle was his'], rule: 'x', apply: 'x', conclude: 'x' },
    { n: 7, label: 'Mystery rule', items: ['zz9'], triggers: ['market'], rule: 'x', apply: 'x', conclude: 'x' }
  ],
  herrings: [{ quote: 'wore a purple hat to the market', why: 'This looks like Purple duty, but that is tort and nobody was hurt.' }]
};

async function boot(b, opts) {
  const ctx = await b.newContext(opts);
  await ctx.route(/cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net|fonts\.g/, r => r.abort());
  await ctx.addInitScript(() => { window.__mxTest = true; });
  await ctx.addInitScript({ path: path.join(T, 'sample_seed.js') });
  await ctx.addInitScript({ path: path.join(T, 'mockclaude.js') });
  await ctx.addInitScript({ path: path.join(T, 'fixtures', 'mastery_lists.js') });
  await ctx.addInitScript(() => {
    try { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: t => { window.__copied = t; return Promise.resolve(); } } }); } catch (e) { /* ignore */ }
    // a made-up "nail it down" breakdown on Blue acceptance
    const p = window.__MX_LISTS['lexicon-contract'].units[0].p[1];
    p.x = { plain: 'Yes, in blue.', steps: ['The yes is written down', 'The ink is blue'], muddle: 'Navy is blue; teal is not.', eg: 'Ann writes yes in blue.', src: [{ t: 'Made-up source', u: 'https://example.org/blue' }] };
    window.__done = [];
    window.__mockHooks = [function (text) {
      if (text.indexOf('SPOT THE ISSUES CHECK') === 0) {
        window.__checkText = text;
        const m = /ISSUE (\d+): Was the pebble enough\?/.exec(text), f = /ISSUE (\d+): Was the flag an offer\?/.exec(text);
        return { bad: m ? [{ n: +m[1], reason: 'A pebble given after the promise is not what the rule is about here.' }] : [], fix: f ? [{ n: +f[1], conclude: 'Likely an offer.' }] : [], badHerrings: [] };
      }
      if (text.indexOf('SPOT THE ISSUES SCENARIO') === 0) {
        window.__scenText = text;
        if (window.__sxBad) return { title: 'Thin', paras: ['Ann met Bo.'], advise: 'Advise Bo.', issues: [{ n: 1, label: 'Offer?', items: ['lxc1p01'], triggers: ['Ann met Bo'], rule: 'r', apply: 'a', conclude: 'c' }], herrings: [] };
        return window.__SCEN;
      }
    }];
  });
  const page = await ctx.newPage(); page.errs = [];
  page.on('pageerror', e => page.errs.push(e.message));
  await page.goto('file://' + path.join(T, 'online_wrapped.html'));
  await page.waitForFunction(() => document.querySelector('#statTotal').textContent !== '0');
  await page.evaluate(s => { window.__SCEN = s; }, SCEN);
  await page.evaluate(() => window.__mxSeed());
  await page.evaluate(() => window.__mx.load(true));
  return { ctx, page };
}
const spotCalls = page => page.evaluate(() => window.__mock.calls.filter(c => /^SPOT THE ISSUES/.test(typeof c.input === 'string' ? c.input : '')).length);
const clause = (page, text) => page.locator('#sxPs .sx-cl', { hasText: text }).first();

(async () => {
  const b = await chromium.launch();
  const { page } = await boot(b, { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });

  // ---------- setup ----------
  await page.evaluate(() => window.__sx.open({ module: 'contract', from: 'run', onDone: r => window.__done.push(r) }));
  await page.waitForSelector('.sx-unit');
  ok(/◀ Run-in/.test(await page.textContent('#sxStage [data-mx-close]')), 'opened from the Run-in, the header button reads "◀ Run-in"');
  ok(await page.locator('.sx-tab').count() === 3 && await page.locator('.sx-tab[aria-selected="true"]', { hasText: 'Contract' }).count() === 1, 'module tabs, Contract chosen');
  ok(await page.locator('.sx-unit').count() === 2 && await page.locator('.sx-unit[aria-pressed="true"]').count() === 1, 'the units are listed with one picked to start');
  ok(/Not practised yet|likely to stick/.test(await page.textContent('.sx-unit')), 'each unit shows how ready it is');
  await page.click('.sx-unit[data-v="1"]');   // make sure units 1 and 2 are both on
  if (await page.locator('.sx-unit[data-v="1"][aria-pressed="true"]').count() === 0) await page.click('.sx-unit[data-v="1"]');
  if (await page.locator('.sx-unit[data-v="2"][aria-pressed="true"]').count() === 0) await page.click('.sx-unit[data-v="2"]');
  ok(await page.locator('.sx-unit[aria-pressed="true"]').count() === 2, 'two units can be chosen together');
  ok(await page.locator('.sx-size').count() === 2 && /Quick/.test(await page.textContent('.sx-size[aria-pressed="true"]')), 'two sizes, Quick by default');
  await page.click('.sx-size[data-v="exam"]');
  ok(/Scenarios you write are kept here/.test(await page.textContent('.sx-saved')), '"Your scenarios" is empty to start');
  await page.screenshot({ path: path.join(SHOTS, 'laptop-1-setup.png') });

  // ---------- writing ----------
  await page.evaluate(() => { window.__sampleDelay = 40; });
  await page.click('[data-sx="write"]');
  await page.waitForSelector('.sx-writing');
  ok(/Drafting your scenario/.test(await page.textContent('.sx-writing')) && await page.locator('.sx-phases li').count() === 3, 'a "drafting your scenario…" state with its steps shows while Claude writes');
  await page.waitForTimeout(700);
  await page.screenshot({ path: path.join(SHOTS, 'laptop-2-writing.png') });
  await page.waitForSelector('#sxPs .sx-cl', { timeout: 30000 });
  await page.evaluate(() => { window.__sampleDelay = 0; });
  const st = await page.evaluate(() => window.__scenText), ck = await page.evaluate(() => window.__checkText);
  ok(/\[lxc1p02\] Blue acceptance — Saying yes in blue ink only\. \(Gamma v Delta; Epsilon Act 2001 s 3\)/.test(st), 'the material lists each principle as [id] headword — definition (authorities)');
  ok(/elements \(all must be met, in order\): \(1\) The yes is written down \(2\) The ink is blue/.test(st) && /"els"/.test(st), 'a principle\'s "nail it down" elements are sent so the facts can test one element');
  ok(!/lxt1p01|Purple duty — /.test(st), 'only the chosen units\' principles are sent');
  ok(/Write ONE fresh fact pattern/.test(st) && /4 to 6 issues/.test(st) && /HARD RULES: use ONLY the law in the MATERIAL/.test(st), 'the prompt asks for an exam-style scenario of the chosen size from the material only');
  ok(/^SPOT THE ISSUES CHECK/.test(ck) && /Saying yes in blue ink only/.test(ck) && /¶1 On 3 March/.test(ck), 'a separate strict check gets the material, the scenario and the issues');
  ok(!/Past favour/.test(ck) && !/Kappa v Lambda estoppel/.test(ck) && !/Mystery rule/.test(ck), 'the guard drops an inexact trigger, an invented case in a label and an unknown principle before the check');
  ok(/triggers: "Otto replied in red ink on a napkin" \| "posted a letter in blue ink"/.test(ck), 'a trigger wrapped in quote marks and spaces is trimmed to the exact words');
  const sc = await page.evaluate(() => window.__sx.sx.scen);
  ok(sc.issues.length === 3 && sc.issues.map(x => x.label).join('|') === 'Was the flag an offer?|Did Otto accept?|Does silence count?', 'the issue the check failed is dropped (3 left, in order)');
  ok(sc.issues[2].apply === '' && sc.issues[2].rule === 'Silence counts on Tuesdays.', 'an apply naming a case that isn\'t in the material is cut');
  ok(sc.issues[0].conclude === 'Likely an offer.', 'the check\'s fix is applied');
  ok(sc.herrings.length === 1, 'the red herring is kept');
  ok(!/Kappa/.test(await page.textContent('#sxStage')), 'the invented case appears nowhere');
  ok(/Advise Otto\./.test(await page.textContent('.sx-adv')) && /3 issues hidden/.test(await page.textContent('.sx-ph-r')), 'the exam paper shows "Advise …" and how many issues are hidden');
  const txt = await page.evaluate(() => Array.from(document.querySelectorAll('#sxPs .sx-txt')).map(e => e.textContent));
  ok(txt[0] === sc.paras[0] && txt[1] === sc.paras[1] && txt[2] === sc.paras[2], 'split into clauses, the paragraph text stays exactly as written');
  const stored = await page.evaluate(() => Object.keys(window.__mock.store).filter(k => k.indexOf('mxspot/') === 0));
  ok(stored.length === 1, 'the checked scenario is saved to mxspot/');

  // ---------- marking ----------
  await clause(page, 'Wanda waved a green flag').click();
  ok(await page.isVisible('.sx-pick') && /What issue does this raise\?/.test(await page.textContent('.sx-pick')), 'tapping a phrase marks it and opens the picker');
  ok(/1/.test(await page.textContent('#sxCount')) && await page.locator('#sxPs .sx-m').count() >= 1, 'the fact gets the highlighter and the counter says 1');
  ok(await page.locator('.sx-pick .sx-pc').count() === 5 && /Something else/.test(await page.innerHTML('.sx-pick')), 'the picker offers the chosen units\' headwords plus "Something else"');
  await page.fill('.sx-find', 'pebble');
  ok(await page.locator('.sx-pick .sx-pc:visible').count() === 1, 'the picker can be searched');
  await page.fill('.sx-find', '');
  await page.click('.sx-pc[data-v="lxc1p01"]'); await page.click('.sx-pc[data-v="lxc2p01"]');
  ok(/2/.test(await page.textContent('#sxPs .sx-tag')), 'a fact can carry several issues');
  await page.click('.sx-pc[data-v="lxc2p01"]');
  ok(/1/.test(await page.textContent('#sxPs .sx-tag')), '…and one can be taken off again');
  await page.keyboard.press('Escape');
  ok(!(await page.isVisible('.sx-pick')) && await page.isVisible('#sxStage'), 'Esc closes the picker, not the stage');

  // select words with the mouse
  const pts = await page.evaluate(() => {
    const segs = Array.from(document.querySelectorAll('#sxPs .sx-seg')), s = segs.find(e => e.textContent.indexOf('replied in red ink') >= 0);
    const node = s.firstChild, i = node.textContent.indexOf('replied'), j = node.textContent.indexOf('red ink') + 'red ink'.length;
    const r = document.createRange(); r.setStart(node, i + 1); r.setEnd(node, i + 2); const a = r.getBoundingClientRect();
    r.setStart(node, j - 2); r.setEnd(node, j - 1); const c = r.getBoundingClientRect();
    return { x1: a.left + 1, y1: a.top + a.height / 2, x2: c.right - 1, y2: c.top + c.height / 2 };
  });
  await page.mouse.move(pts.x1, pts.y1); await page.mouse.down(); await page.mouse.move(pts.x2, pts.y2, { steps: 6 }); await page.mouse.up();
  await page.waitForSelector('.sx-pick');
  ok(/replied in red ink/.test(await page.textContent('.sx-pq')) && !/Otto replied/.test(await page.textContent('.sx-pq')), 'selecting words with the mouse marks just those (snapped to whole words)');
  await page.click('.sx-pc[data-v="lxc2p02"]');   // the wrong principle
  await page.click('[data-sx="closepick"]');
  await page.screenshot({ path: path.join(SHOTS, 'laptop-3-marking.png') });

  // remove a mark
  await clause(page, "Last year Otto had fixed").click();
  ok(/3/.test(await page.textContent('#sxCount')), 'a third fact is marked');
  await page.click('[data-sx="unmark"]');
  ok(/2/.test(await page.textContent('#sxCount')) && !(await page.isVisible('.sx-pick')), 'a mark can be removed');

  // something else, typed; Enter adds it, Enter again confirms
  await clause(page, 'Otto handed her a shiny pebble').click();
  await page.fill('.sx-otherin', 'consideration');
  await page.press('.sx-otherin', 'Enter');
  ok(/consideration/.test(await page.textContent('.sx-pick .sx-others')), '"Something else (type it)" adds your own label with Enter');
  await page.keyboard.press('Enter');
  ok(!(await page.isVisible('.sx-pick')), 'Enter confirms the picker');
  await clause(page, 'wore a purple hat').click();
  await page.click('.sx-pc[data-v="lxc1p01"]');
  await page.click('[data-sx="closepick"]');
  ok(/4/.test(await page.textContent('#sxCount')) && await page.locator('.sx-marks li').count() === 4, 'n facts marked, and each mark is listed beside the paper');
  await page.screenshot({ path: path.join(SHOTS, 'laptop-4-marked.png') });
  await clause(page, 'wore a purple hat').click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(SHOTS, 'laptop-4b-picker.png') });
  await page.keyboard.press('Escape');

  // ---------- reveal ----------
  await page.click('[data-sx="reveal"]');
  await page.waitForSelector('.sx-reveal');
  await page.waitForTimeout(1000);
  await page.screenshot({ path: path.join(SHOTS, 'laptop-5-reveal.png') });
  ok(/1 of 3 issues found/.test(await page.textContent('.sx-big-score')), 'the score reads "1 of 3 issues found"');
  const verd = await page.evaluate(() => Array.from(document.querySelectorAll('.sx-icard .sx-ihead .sx-v')).map(e => e.textContent.trim()));
  ok(verd.join('|') === 'Found|Half|Missed', 'FOUND (facts + principle), HALF (right facts, wrong principle), MISSED (' + verd.join(', ') + ')');
  ok(/you called it “Old favour”/.test(await page.textContent('.sx-icard:nth-child(2) .sx-vwhy')), 'a half explains what you called it');
  ok(/False alarms 1/.test(await page.textContent('.sx-tally')) && /shiny pebble/.test(await page.textContent('.sx-alarms')) && /consideration/.test(await page.textContent('.sx-alarms')), 'the false alarm is listed gently');
  ok(/This looks like Purple duty, but/.test(await page.textContent('.sx-herrings')) && /You marked this one/.test(await page.textContent('.sx-herrings')), 'the red herring is explained (and marking it isn\'t a false alarm)');
  ok(await page.locator('.sx-revealed .sx-tr').count() >= 4 && await page.locator('.sx-revealed .sx-n').count() >= 4, 'every trigger is highlighted in its issue\'s colour and numbered');
  ok(await page.locator('.sx-revealed .sx-you').count() >= 3, 'your own marks show on the examiner\'s copy');
  const defs = await page.evaluate(() => Array.from(document.querySelectorAll('.sx-icard .sx-def')).map(e => e.textContent));
  ok(defs.join('|') === 'A made-up promise shown by a green flag.|Saying yes in blue ink only.|Silence counts on Tuesdays.', 'each card shows the verified definition word for word');
  const els = await page.evaluate(() => Array.from(document.querySelectorAll('.sx-icard:nth-child(2) .sx-el')).map(e => e.className + ':' + e.textContent));
  ok(els.length === 2 && /sx-el-yes:✓The yes is written down/.test(els[0]) && /sx-el-no:✗The ink is blue/.test(els[1]), 'the elements are listed under the definition with ✓/✗ on these facts');
  const link = await page.evaluate(() => { const a = document.querySelector('.sx-icard:nth-child(2) .sx-src a'); return a && [a.href, a.target, a.rel]; });
  ok(link && link[0] === 'https://example.org/blue' && link[1] === '_blank' && /noopener/.test(link[2]), 'the breakdown\'s source opens in a new tab');
  ok(/Common muddle/.test(await page.textContent('.sx-icard:nth-child(2)')), 'the common muddle is shown');
  ok(!(await page.locator('.sx-icard:nth-child(3) .sx-lbl', { hasText: 'Apply' }).count()) && /Conclude/.test(await page.textContent('.sx-icard:nth-child(3)')), 'the cut apply isn\'t shown; the rest of that card is');
  ok(await page.locator('.sx-irac > li').count() === 3, 'the answer plan lists the issues in IRAC order');
  await page.click('[data-sx="copy"]');
  await page.waitForTimeout(150);
  await page.evaluate(() => document.querySelectorAll('.toast-stack > *').forEach(t => t.remove()));
  const copied = await page.evaluate(() => window.__copied || (document.querySelector('#clipboardText') || {}).value || '');
  ok(/^ANSWER PLAN — The bicycle at the market/.test(copied) && /R: Acceptance is saying yes in blue ink only\. \[Gamma v Delta; Epsilon Act 2001 s 3\]/.test(copied) && /✗ The ink is blue/.test(copied), '"Copy plan" copies a plan you could write from');
  await page.evaluate(() => { document.querySelector('.sx-icards').scrollIntoView(); });
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(SHOTS, 'laptop-6-reveal-cards.png') });
  await page.evaluate(() => { document.querySelector('#sxPlan').scrollIntoView(); });
  await page.screenshot({ path: path.join(SHOTS, 'laptop-7-plan.png') });

  // grades
  const mem = await page.evaluate(async () => { await window.__mx.flush(); const t = window.__mock.store['mxmem/lexicon-contract'].t; return { a: t.lxc1p01, b: t.lxc1p02, c: t.lxc1p03, d: t.lxc2p01, today: window.__mx.today() }; });
  ok(mem.a && mem.a[6] === 3 && mem.b[6] === 2 && mem.c[6] === 1 && !mem.d, 'grades go to mxmem: found 3, half 2, missed 1 (and nothing for a dropped issue)');
  ok(mem.today[0] === 3 && mem.today[2] > 0, 'each principle is graded once and the time is counted');
  const doc = await page.evaluate(() => { const k = Object.keys(window.__mock.store).find(k => k.indexOf('mxspot/') === 0); return window.__mock.store[k]; });
  ok(doc.plays.length === 1 && doc.plays[0].found === 1 && doc.plays[0].total === 3 && doc.plays[0].marks === 4 && doc.issues.length === 3 && doc.issues[1].els.length === 2, 'the play is saved with the scenario');

  // close → onDone once
  await page.click('#sxStage [data-mx-close]');
  await page.waitForTimeout(100);
  const done = await page.evaluate(() => window.__done);
  ok(done.length === 1 && done[0].kind === 'spot' && done[0].graded === 3 && done[0].right === 1 && done[0].found === 1 && done[0].total === 3 && done[0].module === 'contract' && done[0].units.join() === '1,2' && done[0].ms > 0, 'onDone fires once with the result (' + JSON.stringify(done[0]) + ')');

  // ---------- replay: no Claude ----------
  const before = await spotCalls(page);
  await page.evaluate(() => window.__sx.open({ module: 'contract', onDone: r => window.__done.push(r) }));
  await page.waitForSelector('[data-sx="replay"]');
  ok(/The bicycle at the market/.test(await page.textContent('.sx-saved')) && /best 1 of 3/.test(await page.textContent('.sx-saved')), '"Your scenarios" lists it with your best score');
  await page.screenshot({ path: path.join(SHOTS, 'laptop-8-saved.png') });
  await page.click('[data-sx="replay"]');
  await page.waitForSelector('#sxPs .sx-cl');
  await clause(page, 'Wanda waved a green flag').click(); await page.click('.sx-pc[data-v="lxc1p01"]'); await page.click('[data-sx="closepick"]');
  await clause(page, 'Otto replied in red ink').click(); await page.click('.sx-pc[data-v="lxc1p02"]'); await page.click('[data-sx="closepick"]');
  await clause(page, 'Wanda said nothing').click(); await page.fill('.sx-otherin', 'quiet rule'); await page.click('[data-sx="closepick"]');
  await page.click('[data-sx="reveal"]');
  await page.waitForSelector('.sx-reveal');
  ok(/3 of 3 issues found/.test(await page.textContent('.sx-big-score')), 'a typed label that names the principle counts (3 of 3)');
  ok(await spotCalls(page) === before, 'replaying a saved scenario makes no Claude call');
  const doc2 = await page.evaluate(() => { const k = Object.keys(window.__mock.store).find(k => k.indexOf('mxspot/') === 0); return window.__mock.store[k]; });
  ok(doc2.plays.length === 2, 'the replay is added to its plays');
  await page.keyboard.press('Escape');                       // reveal → setup
  ok(await page.isVisible('.sx-setup'), 'Esc goes back from the results to the setup');
  await page.keyboard.press('Escape');                       // setup → closes
  await page.waitForTimeout(100);
  const done2 = await page.evaluate(() => window.__done);
  ok(done2.length === 2 && done2[1].found === 3 && done2[1].graded === 3 && done2[1].right === 3, 'the second visit calls onDone once too');

  // ---------- retry, then a kind failure ----------
  await page.evaluate(() => { window.__sxBad = true; window.__sx.open({ module: 'contract' }); });
  await page.waitForSelector('[data-sx="write"]');
  const c0 = await spotCalls(page);
  await page.click('[data-sx="write"]');
  await page.waitForSelector('.sx-err', { timeout: 15000 });
  ok(await spotCalls(page) - c0 === 2, 'with fewer than 2 good issues it writes once more (and never checks a bad draft)');
  ok(/couldn.t write a scenario that passed every accuracy check/.test(await page.textContent('.sx-err')) && /Nothing unchecked is ever shown/.test(await page.textContent('.sx-err')), 'then it explains kindly');
  await page.evaluate(() => { window.__sxBad = false; });
  await page.click('#sxStage [data-mx-close]');
  ok(!page.errs.length, 'no page errors on the laptop (' + page.errs.join(' | ') + ')');
  const saved = await page.evaluate(() => { const k = Object.keys(window.__mock.store).find(k => k.indexOf('mxspot/') === 0); return window.__mock.store[k]; });

  // ---------- phone ----------
  const ph = await boot(b, Object.assign({}, devices['iPhone 13'], { deviceScaleFactor: 1 }));
  const pp = ph.page;
  await pp.evaluate(async d => { const db = await window.claude.use('db'); d.plays = []; await db.collection('mxspot').doc(d.id).set(d); }, saved);
  await pp.evaluate(() => window.__sx.open({ module: 'contract', onDone: r => window.__done.push(r) }));
  await pp.waitForSelector('[data-sx="replay"]');
  const wide = () => pp.evaluate(() => { const b = document.querySelector('#sxStage .mx-body'); return Math.max(b.scrollWidth - b.clientWidth, document.documentElement.scrollWidth - window.innerWidth); });
  ok(await wide() <= 0, 'phone setup: no sideways scrolling');
  await pp.screenshot({ path: path.join(SHOTS, 'phone-1-setup.png') });
  await pp.tap('[data-sx="replay"]');
  await pp.waitForSelector('#sxPs .sx-cl');
  ok(await wide() <= 0, 'phone paper: no sideways scrolling');
  const bar = await pp.evaluate(() => { const r = document.querySelector('.sx-railtop').getBoundingClientRect(); return { b: r.bottom, h: innerHeight, pos: getComputedStyle(document.querySelector('.sx-railtop')).position }; });
  ok(bar.pos === 'fixed' && bar.b <= bar.h && bar.b > bar.h - 60, 'the counter and "I\'ve found them all" sit in a bar at the bottom');
  await pp.screenshot({ path: path.join(SHOTS, 'phone-2-paper.png') });
  await clause(pp, 'Wanda waved a green flag').tap();
  await pp.waitForSelector('.sx-pick'); await pp.waitForTimeout(350);
  const sheet = await pp.evaluate(() => { const p = document.querySelector('.sx-pick'), r = p.getBoundingClientRect(), c = document.querySelector('.sx-pick .sx-pc').getBoundingClientRect(); return { pos: getComputedStyle(p).position, bottom: r.bottom, h: innerHeight, left: r.left, w: r.width, chip: c.height }; });
  ok(sheet.pos === 'fixed' && Math.abs(sheet.bottom - sheet.h) < 2 && sheet.left === 0 && sheet.w >= 380, 'the picker is a bottom sheet on the phone ' + JSON.stringify(sheet));
  ok(sheet.chip >= 40, 'picker chips are big enough to tap (' + sheet.chip + ' px)');
  await pp.screenshot({ path: path.join(SHOTS, 'phone-3-picker.png') });
  await pp.tap('.sx-pc[data-v="lxc1p01"]');
  await pp.tap('[data-sx="closepick"]');
  ok(/1/.test(await pp.textContent('#sxCount')), 'tapping a clause marks it on the phone');
  await clause(pp, 'Wanda said nothing').tap(); await pp.tap('.sx-pc[data-v="lxc1p02"]'); await pp.tap('[data-sx="closepick"]');
  await pp.screenshot({ path: path.join(SHOTS, 'phone-4-marked.png') });
  await pp.tap('[data-sx="reveal"]');
  await pp.waitForSelector('.sx-reveal'); await pp.waitForTimeout(900);
  ok(/1 of 3 issues found/.test(await pp.textContent('.sx-big-score')), 'the phone reveal scores the play');
  ok(await wide() <= 0, 'phone reveal: no sideways scrolling ' + await wide() + ' ' + await pp.evaluate(() => Array.from(document.querySelectorAll('.sx-reveal *')).filter(e => e.getBoundingClientRect().right > innerWidth + 1).slice(0, 5).map(e => e.className + ':' + Math.round(e.getBoundingClientRect().right)).join(' ')));
  await pp.screenshot({ path: path.join(SHOTS, 'phone-5-reveal.png') });
  await pp.evaluate(() => document.querySelector('.sx-icards').scrollIntoView());
  await pp.screenshot({ path: path.join(SHOTS, 'phone-6-cards.png') });
  await pp.evaluate(() => document.querySelector('#sxPlan').scrollIntoView());
  await pp.screenshot({ path: path.join(SHOTS, 'phone-7-plan.png') });
  ok(!pp.errs.length, 'no page errors on the phone (' + pp.errs.join(' | ') + ')');
  await b.close();
})();
