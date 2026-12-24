// "How sure?" confidence ratings in SBAQ quizzes: blind spots (sure but wrong) and lucky guesses (guessed and right).
// Laptop + iPhone 13. Made-up data only (sample_seed + the stand-in Claude). SHOTS=dir saves screenshots.
const { chromium, devices } = require('playwright');
const path = require('path');
const fs = require('fs');
const { N } = require('./seedinfo');
const T = __dirname;
const SHOTS = process.env.SHOTS || '';
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const shot = async (page, name, full) => { if (SHOTS) { await page.waitForTimeout(350); fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name + '.png'), fullPage: !!full }); } };

async function boot(ctxOpts, seedOld) {
  const b = await chromium.launch();
  const ctx = await b.newContext(ctxOpts);
  await ctx.addInitScript({ path: path.join(T, 'sample_seed.js') });
  await ctx.addInitScript({ path: path.join(T, 'mockclaude.js') });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message)); page.on('dialog', d => { errs.push('dialog ' + d.message()); d.dismiss(); });
  await page.goto('file://' + path.join(T, 'online_wrapped.html'));
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('lawRevisionApp.migrated', '1'); }); await page.reload();
  await page.waitForFunction(n => document.querySelector('#statTotal').textContent === String(n), N);
  if (seedOld) {
    // Records saved before "How sure?" existed: no conf anywhere. They must still load and render.
    await page.evaluate(() => {
      const s = window.__mock.store, opts = ['Old right option', 'Old wrong one', 'Old wrong two', 'Old wrong three', 'Old wrong four'];
      const item = (ch) => ({ topic: 'contract|Consideration', level: 3, stem: 'An old scenario about a promise.', question: 'What is the old best advice?', options: opts, answer: 0, chosen: ch, explanation: 'An old explanation.', cards: [], mistakeId: ch ? 'm-old-1' : '' });
      s['quizlog/qz-old-1'] = { id: 'qz-old-1', at: Date.now() - 3 * 86400000, updatedAt: Date.now() - 3 * 86400000, mode: 'quiz', timed: false, module: 'contract', topics: ['contract|Consideration'], total: 2, answered: 2, score: 1, timeUsed: 0, finished: true, items: [item(0), item(1)] };
      s['mistakes/m-old-1'] = { id: 'm-old-1', at: Date.now() - 3 * 86400000, topic: 'contract|Consideration', cards: [], stem: 'An old scenario about a promise.', question: 'What is the old best advice?', options: opts, answer: 0, chosen: 1, explanation: 'An old explanation.', level: 3, tries: 0, wins: 0, resolved: false };
      window.name = '__mockdb:' + JSON.stringify(s);
    });
    await page.reload();
    await page.waitForFunction(n => document.querySelector('#statTotal').textContent === String(n), N);
  }
  await page.evaluate(() => { window.__sampleDelay = 2; });
  return { b, ctx, page, errs };
}
const optsOf = page => page.$$eval('.quiz-opt', x => x.map(o => o.textContent.slice(1)));
const idxOf = (opts, t) => opts.findIndex(o => o.includes(t));
const sbaCalls = page => page.evaluate(() => window.__mock.calls.map(c => typeof c.input === 'string' ? c.input : c.input.map(t => t.content).join('\n')).filter(t => t.includes('single-best-answer (SBA)')));
const nextQ = page => page.waitForSelector('.quiz-opt:not([disabled])', { timeout: 15000 });

(async () => {
  /* ================= LAPTOP ================= */
  const { b, page, errs } = await boot({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 }, true);
  await page.click('#quizBtn');
  ok(await page.$eval('#qcAsk', x => x.checked), 'the quiz setup has "Ask “How sure?” after each answer", on by default');
  await page.selectOption('#qzModule', 'contract'); await page.selectOption('#qzN', '5');
  await shot(page, 'laptop-1-setup');
  await page.click('[data-qz="go"]');

  // Q1: right, Sure (key S). Picking shows the "How sure?" row, not the feedback.
  await nextQ(page);
  let o = await optsOf(page);
  await page.click(`.quiz-opt[data-opt="${idxOf(o, 'Right answer')}"]`);
  ok(!(await page.$('#quizBody .quiz-expl')) && await page.isVisible('#quizFoot .qc-ask') && (await page.$$('.quiz-opt.picked')).length === 1 && /You picked [A-E]/.test(await page.textContent('#qcHint')), 'picking an option shows "How sure?" (Sure / Think so / Guessing) before any feedback');
  ok((await page.$$eval('#quizFoot .qc-b', x => x.map(e => e.textContent.replace(/[STG]$/, '').trim()))).join('|') === 'Sure|Think so|Guessing', 'three choices with S / T / G keys: ' + (await page.$$eval('#quizFoot .qc-b', x => x.map(e => e.textContent))).join(' · '));
  await shot(page, 'laptop-2-how-sure');
  await page.keyboard.press('s');
  ok(await page.$('#quizBody .quiz-expl') && await page.$('.qc-fb-sure-ok'), 'key S submits the answer as "Sure" and shows the feedback at once');

  // Q2: wrong ("Wrong answer one"), Guessing (key G): a normal mistake.
  await page.keyboard.press('Enter'); await nextQ(page);
  o = await optsOf(page);
  await page.keyboard.press(String(idxOf(o, 'Wrong answer one') + 1));
  ok(!(await page.$('#quizBody .quiz-expl')), 'a number key picks an option and still waits for "How sure?"');
  await page.keyboard.press('g');
  ok(await page.$('.qc-fb-guess-no') && !(await page.$('.qc-fb-blind')), 'wrong while guessing: honest guess, no blind-spot warning');

  // Q3: wrong ("Wrong answer three"), Sure = a BLIND SPOT.
  await page.keyboard.press('Enter'); await nextQ(page);
  o = await optsOf(page);
  await page.click(`.quiz-opt[data-opt="${idxOf(o, 'Wrong answer three')}"]`);
  const ms = await page.evaluate(() => { const t = performance.now(); document.querySelector('#quizFoot [data-qz="qc-rate"][data-i="sure"]').click(); return performance.now() - t; });
  ok(await page.$('#quizBody .quiz-expl') && ms < 120, 'one tap on Sure checks the answer straight away (' + Math.round(ms) + ' ms)');
  const fb = await page.textContent('.qc-fb-blind').catch(() => '');
  ok(/Blind spot/.test(fb) && /You were sure/.test(await page.textContent('.qc-fb-blind .qc-t-blind')) && /top of your practice/.test(fb), 'sure and wrong: a "Blind spot — You were sure" tag in orange, and it goes to the top of your practice');
  ok(await page.$eval('.qc-t-blind', e => getComputedStyle(e).backgroundColor) === 'rgb(255, 107, 26)', 'the blind-spot tag is orange ink');
  await shot(page, 'laptop-3-blind-spot');

  // Q4: right, Guessing = a LUCKY GUESS.
  await page.keyboard.press('Enter'); await nextQ(page);
  o = await optsOf(page);
  await page.click(`.quiz-opt[data-opt="${idxOf(o, 'Right answer')}"]`); await page.keyboard.press('G');
  ok(await page.$('.qc-fb-lucky') && /Lucky guess/.test(await page.textContent('.qc-fb-lucky')) && /isn't counted as a mistake/.test(await page.textContent('.qc-fb-lucky')), 'guessed and right: "Lucky guess", not counted as a mistake');
  await shot(page, 'laptop-4-lucky');

  // Q5: pick a wrong option, change to the right one, then Think so (tap).
  await page.keyboard.press('Enter'); await nextQ(page);
  o = await optsOf(page);
  await page.click(`.quiz-opt[data-opt="${idxOf(o, 'Wrong answer two')}"]`);
  await page.click(`.quiz-opt[data-opt="${idxOf(o, 'Right answer')}"]`);
  ok((await page.$$('.quiz-opt.picked')).length === 1 && await page.$eval(`.quiz-opt[data-opt="${idxOf(o, 'Right answer')}"]`, e => e.classList.contains('picked')), 'tapping another option changes the pick before rating');
  await page.click('#quizFoot [data-i="think"]');
  ok(/Correct/.test(await page.textContent('#quizBody .quiz-expl')) && await page.$('.qc-fb-think-ok'), 'Think so submits the changed pick (correct)');
  await page.keyboard.press('Enter');

  // Results: the calibration panel.
  await page.waitForSelector('.qc-cal');
  const cells = await page.$$eval('.qc-cell', x => x.map(e => e.textContent));
  ok(cells.length === 5 && /^1Sure & right/.test(cells[0]) && /^1Sure & wrong/.test(cells[1]) && /^1\/1Think so/.test(cells[2]) && /^1Guessed & right/.test(cells[3]) && /^1Guessed & wrong/.test(cells[4]), 'calibration: sure & right 1, sure & WRONG 1, think so 1/1, guessed & right 1, guessed & wrong 1 (' + cells.join(' | ') + ')');
  ok(/50%/.test(await page.textContent('.qc-cal-big')), 'headline: right 50% of the time when sure');
  ok((await page.textContent('.qc-why')).includes('Being sure and wrong is the gap most likely to cost marks: these go to the top of your practice.'), 'the plain line on why it matters');
  ok(/Q3/.test(await page.textContent('.qc-list-blind')) && (await page.$$('.qc-list-blind li')).length === 1 && /Q4/.test(await page.textContent('.qc-list-lucky')) && (await page.$$('.qc-list-lucky li')).length === 1, 'blind spots listed (Q3) and lucky guesses listed (Q4)');
  ok(/You were sure/.test(await page.textContent('.qr-item[data-qn="2"] summary')) && await page.$('.qr-item[data-qn="2"].qc-is-blind'), 'the answers list tags Q3 as a blind spot');
  await page.evaluate(() => document.querySelector('#quizBody .qc-cal').scrollIntoView({ block: 'start' })); await shot(page, 'laptop-5-results');
  await page.click('.qc-list-lucky .qc-li');
  ok(await page.$eval('.qr-item[data-qn="3"]', e => e.open && /Lucky guess/.test(e.textContent)), 'tapping a lucky guess in the panel opens it in the list (switching to All)');

  // Saved: quiz log items and mistakes carry conf; the lucky guess is recorded in memory, not as a mistake.
  await page.waitForTimeout(1600);
  const st = await page.evaluate(() => { const s = window.__mock.store; return { logs: Object.keys(s).filter(k => k.startsWith('quizlog/') && k !== 'quizlog/qz-old-1').map(k => s[k]), mis: Object.keys(s).filter(k => k.startsWith('mistakes/')).map(k => s[k]), perf: s['memory/perf'] }; });
  ok(st.logs.length === 1 && st.logs[0].items.map(q => q.conf).join(',') === 'sure,guess,sure,guess,think', 'conf saved on every quiz-log question: ' + st.logs[0].items.map(q => q.conf).join(','));
  const newMis = st.mis.filter(m => m.id !== 'm-old-1');
  ok(newMis.length === 2 && newMis.some(m => m.conf === 'sure' && m.options[m.chosen] === 'Wrong answer three') && newMis.some(m => m.conf === 'guess'), 'mistakes saved with conf (the blind spot is "sure")');
  ok(st.mis.some(m => m.id === 'm-old-1' && !('conf' in m)), 'the old mistake is unchanged (no conf)');
  ok(st.perf && Array.isArray(st.perf.lk) && st.perf.lk.length === 1 && st.perf.lk[0].right === 'Right answer here', 'the lucky guess is recorded in memory/perf (lk), not as a mistake');

  // Practice: the blind spot is aimed at first; the lucky guess comes back (low priority, last slot).
  const before = (await sbaCalls(page)).length;
  await page.click('[data-qz="practise-all"]');
  await nextQ(page);
  const calls = (await sbaCalls(page)).slice(before);
  const pr = calls[0] || '';
  const targ = pr.match(/PRACTICE ON AN EARLIER MISTAKE[^\n]*?chose "([^"]+)"/);
  ok(targ && targ[1] === 'Wrong answer three', 'practice aims its first question at the blind spot (' + (targ && targ[1]) + '), before the ordinary mistake');
  const planLines = pr.split('\n').filter(l => /^Q\d+:/.test(l));
  ok(/RECHECK A LUCKY GUESS/.test(planLines[planLines.length - 1] || '') && planLines.filter(l => /RECHECK A LUCKY GUESS/.test(l)).length === 1, 'the lucky guess is rechecked once, in the batch\'s last slot');
  ok(/Practice on a blind spot/.test(await page.textContent('.qz-meta')), 'the question says it is practice on a blind spot');
  for (let i = 0; i < 5; i++) {
    if (i) { await page.keyboard.press('Enter'); await nextQ(page); }
    o = await optsOf(page);
    if (i === 4) ok(/Rechecking a lucky guess/.test(await page.textContent('.qz-meta')), 'the last one is marked "Rechecking a lucky guess"');
    await page.keyboard.press(String(idxOf(o, 'Right answer') + 1)); await page.keyboard.press(i === 0 ? 'g' : 't');
  }
  await page.waitForTimeout(1500);
  const after = await page.evaluate(() => { const s = window.__mock.store; return { perf: s['memory/perf'], mis: Object.keys(s).filter(k => k.startsWith('mistakes/')).map(k => s[k]) }; });
  ok(!after.perf.lk || after.perf.lk.length === 0, 'once rechecked, the lucky guess leaves the list');
  const blind = after.mis.find(m => m.conf === 'sure');
  ok(blind && blind.tries >= 2 && blind.wins === blind.tries - 1, 'a guessed right answer in practice does not count towards mastering a mistake (tries ' + (blind && blind.tries) + ', wins ' + (blind && blind.wins) + ')');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.qz-results');
  await page.click('#quizModal [data-close]');

  // Suggestions and the mistakes view.
  await page.click('#progressBtn');
  const sg = await page.textContent('#progressBody .sg-list');
  ok(/1 blind spot \(sure, but wrong\)/.test(sg), 'suggestions give the reason "1 blind spot (sure, but wrong)"');
  const firstSg = await page.textContent('#progressBody .sg-item');
  ok(/blind spot/.test(firstSg), 'the blind spot\'s topic is pushed to the top of the suggestions');
  await page.click('[data-pgtab="mistakes"]');
  ok(/Blind spots \(1\)/.test(await page.textContent('[data-pg="m-blind"]')), 'the mistakes view has a "Blind spots (1)" filter');
  ok(/You were sure/.test(await page.textContent('#progressBody .qr-item summary')), 'blind spots come first in "To master"');
  ok(await page.$$eval('#progressBody .qr-item', x => x.some(e => /old best advice/.test(e.textContent) && !e.querySelector('.qc-tag'))), 'old mistakes without a rating still render, untagged');
  await page.click('[data-pg="m-blind"]');
  ok((await page.$$('#progressBody .qr-item')).length === 1 && await page.$('#progressBody .qr-item .qc-t-blind'), 'the filter shows just the blind spot');
  await shot(page, 'laptop-6-mistakes-blind');
  await page.click('#progressModal [data-close]');
  await page.click('#quizBtn');

  // Setting off: exactly the old one-tap flow, nothing rated.
  await page.click('.qc-switch'); ok(!(await page.$eval('#qcAsk', x => x.checked)), 'tapping the switch turns it off');
  ok(await page.evaluate(() => localStorage.getItem('lawRevisionApp.v1.qcAsk')) === '0' && /checked as soon as you pick/.test(await page.textContent('#qcAskNote')), 'turning it off is remembered in this browser');
  await page.selectOption('#qzModule', 'contract'); await page.selectOption('#qzN', '5');
  await page.click('[data-qz="go"]'); await nextQ(page);
  o = await optsOf(page);
  await page.click(`.quiz-opt[data-opt="${idxOf(o, 'Wrong answer two')}"]`);
  ok(await page.$('#quizBody .quiz-expl') && !(await page.$('.qc-ask')) && !(await page.$('.qc-fb')), 'with it off, one tap shows the feedback straight away (the old flow)');
  await page.keyboard.press('s');
  ok(!(await page.$('.qc-fb')), 'S does nothing when it is off');
  await page.click('[data-qz="finish"]'); await page.waitForSelector('.qz-results');
  ok(!(await page.$('#quizBody .qc-cal')), 'no calibration panel when nothing was rated');
  await page.waitForTimeout(900);
  const offLog = await page.evaluate(() => Object.values(window.__mock.store).filter(r => r && r.items && r.mode === 'quiz' && r.answered === 1 && !r.timed).pop());
  ok(offLog && offLog.items.every(q => !('conf' in q)), 'and nothing is rated in the saved quiz');

  // Timed exam: optional tags, never slow the flow.
  await page.click('[data-qz="again"]');
  await page.click('.qc-switch'); ok(await page.$eval('#qcAsk', x => x.checked), 'and on again');
  await page.selectOption('#qzModule', 'contract'); await page.selectOption('#qzN', '5'); await page.selectOption('#qzTimed', 'timed');
  await page.click('[data-qz="go"]'); await page.waitForSelector('.quiz-opt', { timeout: 15000 });
  ok(!(await page.$('.qc-tagrow')), 'timed: no tags until you pick');
  o = await optsOf(page);
  await page.click(`.quiz-opt[data-opt="${idxOf(o, 'Wrong answer one')}"]`);
  ok(await page.$('.quiz-opt.picked') && !(await page.$('#quizBody .quiz-expl')) && !(await page.$('.qc-ask')) && await page.$('.qc-tagrow'), 'timed: picking works as before (no feedback, no extra step); small optional "How sure?" chips appear');
  await page.keyboard.press('s');
  ok(await page.$('.qc-chip.on[data-i="sure"]'), 'timed: S tags it Sure');
  await shot(page, 'laptop-7-timed-tags');
  await page.keyboard.press('s');
  ok(!(await page.$('.qc-chip.on')), 'timed: pressing it again clears the tag');
  await page.click('.qc-chip[data-i="sure"]');
  await page.click('[data-qz="next"]'); await page.waitForSelector('.quiz-opt', { timeout: 15000 });
  o = await optsOf(page);
  await page.click(`.quiz-opt[data-opt="${idxOf(o, 'Right answer')}"]`);   // untagged
  await page.click('[data-qz="submit"]'); await page.click('#dialogButtons .btn-primary');
  await page.waitForSelector('.qz-results', { timeout: 10000 });
  ok(/^1Sure & wrong/.test((await page.$$eval('.qc-cell', x => x.map(e => e.textContent)))[1] || '') && /1 answer not rated/.test(await page.textContent('.qc-cal')), 'timed results: the tagged blind spot counts; the untagged answer is just "not rated"');
  await page.waitForTimeout(500);
  const tl = await page.evaluate(() => Object.values(window.__mock.store).filter(r => r && r.items && r.timed).pop());
  ok(tl && tl.items[0].conf === 'sure' && !('conf' in tl.items[1]) && tl.items.length === 5, 'timed: the tag is saved on that question only');

  // Past quizzes: tags on each question; old records render without them.
  await page.click('[data-qz="log"]');
  const rows = await page.$$eval('.ql-item', x => x.map(e => e.textContent));
  ok(rows.some(t => /blind spot/.test(t)), 'the Past quizzes list shows how many blind spots a quiz had');
  const firstRated = await page.$$eval('.ql-item', x => x.findIndex(e => /Practice quiz/.test(e.textContent) && /2 blind spot|1 blind spot/.test(e.textContent) && /2\/5|3\/5/.test(e.textContent)));
  await page.click(`.ql-item:nth-child(${firstRated + 1}) [data-qz="log-open"]`);
  ok(await page.$('#quizBody .qc-cal') && (await page.$$('#quizBody .qr-item .qc-tag')).length === 5 && await page.$('#quizBody .qr-item .qc-t-blind') && await page.$('.ql-grp-right .qr-item .qc-t-lucky'), 'a past quiz shows the calibration panel and a confidence tag on each question');
  await page.evaluate(() => document.querySelector('#quizBody .qc-cal').scrollIntoView({ block: 'start' })); await shot(page, 'laptop-8-past-quiz');
  await page.click('[data-qz="log-back"]');
  const oldIdx = await page.$$eval('.ql-item', x => x.findIndex(e => /1\/2/.test(e.textContent)));
  await page.click(`.ql-item:nth-child(${oldIdx + 1}) [data-qz="log-open"]`);
  ok(!(await page.$('#quizBody .qc-cal')) && (await page.$$('#quizBody .qr-item')).length === 2 && !(await page.$('#quizBody .qr-item .qc-tag')) && /old best advice/.test(await page.textContent('#quizBody')), 'an old quiz without ratings still renders (no panel, no tags)');
  ok(errs.length === 0, 'laptop: no page errors ' + errs.join(' | '));
  await b.close();

  /* ================= PHONE (iPhone 13) ================= */
  const P = await boot(Object.assign({}, devices['iPhone 13'], { deviceScaleFactor: 1 }), false);
  const p = P.page;
  await p.click('#quizBtn'); await p.selectOption('#qzModule', 'contract'); await p.selectOption('#qzN', '5');
  await p.click('[data-qz="go"]'); await nextQ(p);
  o = await optsOf(p);
  await p.tap(`.quiz-opt[data-opt="${idxOf(o, 'Wrong answer one')}"]`);
  const geo = await p.evaluate(() => { const r = [...document.querySelectorAll('#quizFoot .qc-b')].map(e => e.getBoundingClientRect()); return { r: r.map(x => [Math.round(x.left), Math.round(x.top), Math.round(x.width), Math.round(x.height)]), vw: innerWidth, vh: innerHeight, sw: document.documentElement.scrollWidth }; });
  ok(geo.r.length === 3 && geo.r.every(x => x[3] >= 44 && x[0] >= 0 && x[0] + x[2] <= geo.vw && x[1] + x[3] <= geo.vh) && geo.sw <= geo.vw, 'phone: the three buttons are big (≥ 44 px), side by side and on screen without scrolling ' + JSON.stringify(geo.r));
  await shot(p, 'phone-1-how-sure');
  await p.tap('#quizFoot [data-i="sure"]');
  ok(await p.$('.qc-fb-blind'), 'phone: one tap on Sure checks it (blind spot)');
  await p.evaluate(() => document.querySelector('.qc-fb').scrollIntoView({ block: 'center' }));
  await shot(p, 'phone-2-blind');
  for (let i = 1; i < 5; i++) {
    await p.tap('[data-qz="next"]'); await nextQ(p);
    o = await optsOf(p);
    await p.tap(`.quiz-opt[data-opt="${idxOf(o, i % 2 ? 'Right answer' : 'Wrong answer two')}"]`);
    await p.tap('#quizFoot [data-i="' + ['sure', 'guess', 'think', 'guess', 'sure'][i] + '"]');
  }
  await p.tap('[data-qz="next"]'); await p.waitForSelector('.qc-cal');
  const ph = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, vw: innerWidth, cal: document.querySelector('.qc-cal').getBoundingClientRect().width, blindSpan: getComputedStyle(document.querySelector('.qc-c-blind')).gridColumnStart }));
  ok(ph.sw <= ph.vw && ph.cal <= ph.vw, 'phone: the calibration panel fits the screen (' + JSON.stringify(ph) + ')');
  await p.evaluate(() => document.querySelector('.qc-cal').scrollIntoView({ block: 'start' }));
  await shot(p, 'phone-3-calibration');
  ok(P.errs.length === 0, 'phone: no page errors ' + P.errs.join(' | '));
  await P.b.close();
})();
