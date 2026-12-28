// SBAQ answer check (owner, 28 Dec): every question is blind-solved and its feedback checked before it is shown.
const { chromium } = require('playwright');
const path = require('path');
const { N } = require('./seedinfo');
const T = __dirname;
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
(async () => {
  const b = await chromium.launch();
  async function run(flags, label) {
    const ctx = await b.newContext({ viewport: { width: 1360, height: 900 } });
    await ctx.addInitScript({ path: path.join(T, 'sample_seed.js') });
    await ctx.addInitScript({ path: path.join(T, 'mockclaude.js') });
    await ctx.addInitScript(() => { try { localStorage.setItem('lawRevisionApp.v1.qcAsk', '0'); } catch (e) {} });
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
    await page.goto('file://' + path.join(T, 'online_wrapped.html'));
    await page.evaluate(() => { localStorage.clear(); localStorage.setItem('lawRevisionApp.migrated', '1'); }); await page.reload();
    await page.waitForFunction(n => document.querySelector('#statTotal').textContent === String(n), N);
    await page.evaluate(f => { window.__sampleDelay = 2; Object.assign(window, f); }, flags);
    await page.click('#quizBtn'); await page.selectOption('#qzModule', 'contract');
    await page.click('[data-qz="all-topics"]'); await page.selectOption('#qzN', '5');
    await page.click('[data-qz="go"]');
    const res = { page, ctx, errs };
    try { await page.waitForSelector('.quiz-opt:not([disabled])', { timeout: 20000 }); res.started = true; } catch (e) { res.started = false; }
    res.mock = await page.evaluate(() => ({ blind: window.__mock.blind || 0, fcheck: window.__mock.fcheck || 0, blindText: window.__mock.blindText || '', fcheckText: window.__mock.fcheckText || '' }));
    return res;
  }
  // 1. normal: both checks run, the blind solve never sees the key or feedback
  let r = await run({}, 'normal');
  ok(r.started, 'quiz starts with checked questions');
  ok(r.mock.blind >= 1 && r.mock.fcheck >= 1, 'blind solve and feedback check both ran (' + r.mock.blind + ', ' + r.mock.fcheck + ')');
  ok(!/KEYED|EXPLANATION:|FEEDBACK PER OPTION|Because of the card/.test(r.mock.blindText), 'blind solve is not shown the key, explanation or feedback');
  ok(/KEYED BEST ANSWER/.test(r.mock.fcheckText) && /CARDS:\n\[/.test(r.mock.fcheckText), 'feedback check gets the key and the cards');
  await r.page.click('.quiz-opt:not([disabled])');
  await r.page.waitForSelector('.qz-why');
  ok(await r.page.$('.qz-checked') !== null, 'feedback says it was independently confirmed');
  const fb = await r.page.textContent('.qz-why');
  ok(!/\b(answer|option) B\b/i.test(fb), 'no option letters left in the feedback');
  ok(!r.errs.length, 'no page errors ' + r.errs.join('; '));
  await r.ctx.close();
  // 2. blind solve disagrees on half the questions: those are never shown
  r = await run({ __blindDisagree: true }, 'disagree');
  ok(r.started, 'quiz still starts when some questions fail the blind solve');
  const shown = await r.page.evaluate(() => (window.qz || {}).questions ? 0 : 0);
  const scen = await r.page.evaluate(() => [...document.querySelectorAll('.qz-stem, .quiz-stem, .qz-scenario')].map(x => x.textContent).join(' '));
  const m = /Scenario (\d+)/.exec(scen || await r.page.textContent('#modal, body'));
  ok(m && +m[1] % 2 === 1, 'the question shown passed the blind solve (scenario ' + (m && m[1]) + ')');
  await r.ctx.close();
  // 3. the feedback check fixes the lines: the corrected text is what the student reads
  r = await run({ __feedbackFix: true }, 'fix');
  await r.page.click('.quiz-opt:not([disabled])'); await r.page.waitForSelector('.qz-why');
  ok((await r.page.textContent('.qz-key')).includes('Corrected key point'), 'corrected explanation is shown');
  ok((await r.page.textContent('.qz-why')).includes('Checked line'), 'corrected option feedback is shown');
  await r.ctx.close();
  // 4. the check says the key is wrong / leaves letters in: nothing is shown
  r = await run({ __feedbackKeyWrong: true }, 'keywrong');
  ok(!r.started, 'questions whose key the check doubts are never shown');
  await r.ctx.close();
  r = await run({ __feedbackLetters: true }, 'letters');
  ok(!r.started, 'feedback still naming options by letter is never shown');
  await r.ctx.close();
  await b.close();
})();
