// Past quizzes: a timed exam with questions left unanswered is kept in full, and survives a reload.
const { chromium } = require('playwright');
const path = require('path');
const { N } = require('./seedinfo');
const T = __dirname;
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1360, height: 900 } });
  await ctx.addInitScript({ path: path.join(T, 'sample_seed.js') });
  await ctx.addInitScript({ path: path.join(T, 'mockclaude.js') });
  // These tests cover the original one-tap answer flow: "How sure?" off (tests/confidence.js covers it on).
  await ctx.addInitScript(() => { try { localStorage.setItem('lawRevisionApp.v1.qcAsk', '0'); } catch (e) { /* file:// */ } });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto('file://' + path.join(T, 'online_wrapped.html'));
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('lawRevisionApp.migrated', '1'); }); await page.reload();
  await page.waitForFunction(n => document.querySelector('#statTotal').textContent === String(n), N);
  await page.evaluate(() => { window.__sampleDelay = 2; });
  await page.click('#quizBtn');
  ok(/Past quizzes \(0\)/.test(await page.textContent('[data-qz="log"]')), 'Past quizzes (0) before any quiz');
  await page.click('[data-qz="log"]');
  ok(/No past quizzes yet/.test(await page.textContent('#quizBody')), 'an empty list explains what will be kept');
  await page.click('[data-qz="log-close"]');
  await page.selectOption('#qzModule', 'contract'); await page.selectOption('#qzN', '5'); await page.selectOption('#qzTimed', 'timed');
  await page.click('[data-qz="go"]');
  for (let i = 0; i < 3; i++) {
    await page.waitForSelector('.quiz-opt', { timeout: 15000 });
    const opts = await page.$$eval('.quiz-opt', x => x.map(o => o.textContent));
    const right = opts.findIndex(o => o.includes('Right answer'));
    await page.click(`.quiz-opt[data-opt="${i === 2 ? (right + 1) % 5 : right}"]`);
    await page.click('[data-qz="next"]');
  }
  await page.waitForSelector('.quiz-opt', { timeout: 15000 });
  // Pause (owner: the clock stops and the question and scenario are hidden until you carry on).
  const clk = () => page.textContent('#qzClock');
  await page.click('[data-qz="pause"]');
  const t1 = await clk();
  ok(!(await page.$('.quiz-stem')) && !(await page.$('.quiz-q')) && !(await page.$('.quiz-opt')) && /Exam paused/.test(await page.textContent('#quizBody')), 'Pause hides the scenario, the question and the options');
  await page.keyboard.press('1'); await page.keyboard.press('Enter');
  await page.waitForTimeout(2600);
  ok((await clk()) === t1 && /⏸/.test(t1), 'the clock stops while paused (' + t1.trim() + ')');
  ok(await page.evaluate(() => !document.querySelector('.quiz-opt')), 'keys do nothing while paused');
  await page.click('#quizFoot [data-qz="resume"]');
  ok(await page.isVisible('.quiz-stem') && await page.locator('.quiz-opt').count() === 5, 'Resume shows the question again');
  await page.waitForTimeout(2300);
  ok((await clk()) !== t1.replace('⏸', '⏱'), 'and the clock runs again');
  await page.click('[data-qz="submit"]');
  await page.click('#dialogButtons .btn-primary');
  await page.waitForSelector('.qz-results', { timeout: 10000 });
  ok(/2 \/ 5/.test(await page.textContent('#quizBody')) && /Saved to Past quizzes/.test(await page.textContent('#quizBody')), 'the result says it was saved to Past quizzes');
  await page.waitForTimeout(400);
  const rec = await page.evaluate(() => Object.keys(window.__mock.store).filter(k => k.startsWith('quizlog/')).map(k => window.__mock.store[k]));
  ok(rec.length === 1 && rec[0].timed && rec[0].finished && rec[0].score === 2 && rec[0].total === 5 && rec[0].items.length === 5 && rec[0].items.filter(q => q.chosen === null).length === 2, 'the timed exam is kept with all 5 questions, 2 marked not answered (' + JSON.stringify(rec.map(r => [r.score, r.total, r.items.length])) + ')');
  await page.reload();
  await page.waitForFunction(n => document.querySelector('#statTotal').textContent === String(n), N);
  await page.click('#quizBtn');
  await page.click('[data-qz="log"]');
  ok(/2\/5/.test(await page.textContent('.ql-item')) && /Timed exam/.test(await page.textContent('.ql-item')) && /3 questions to go over/.test(await page.textContent('.ql-item')), 'after a reload the list shows it: Timed exam, 2/5, 3 to go over');
  await page.click('[data-qz="log-open"]');
  const sums = await page.$$eval('.ql-grp-wrong + .qr-list .qr-item summary', x => x.map(e => e.textContent));
  ok(sums.length === 3 && (await page.$$('.ql-grp-right .qr-item')).length === 2 && sums.filter(t => /Not answered · best answer [A-E]/.test(t)).length === 2 && /time used/.test(await page.textContent('#quizBody')), 'the wrong one and the 2 not answered come first, the 2 right ones grouped below, with the time used');
  await page.click('[data-qz="log-delete"]');
  await page.click('#dialogButtons .btn-danger');
  await page.waitForFunction(() => !Object.keys(window.__mock.store).some(k => k.startsWith('quizlog/')), null, { timeout: 5000 }).then(() => ok(true, 'Delete removes it (after asking)'), () => ok(false, 'Delete removes it (after asking)'));
  ok(errs.length === 0, 'no page errors ' + errs.join(' | '));
  await b.close();
})();
