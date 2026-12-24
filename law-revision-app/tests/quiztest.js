const { chromium } = require('playwright');
const path = require('path');
const { N, SRC } = require('./seedinfo');
const T = __dirname;
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1360, height: 900 } });
  await ctx.addInitScript({ path: path.join(T, 'sample_seed.js') });
  await ctx.addInitScript({ path: path.join(T, 'mockclaude.js') });
  // These tests cover the original one-tap answer flow: "How sure?" off (tests/confidence.js covers it on).
  await ctx.addInitScript(() => { try { localStorage.setItem('lawRevisionApp.v1.qcAsk', '0'); } catch (e) { /* file:// */ } });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('dialog', d => { errs.push('dialog ' + d.message()); d.dismiss(); });
  await page.goto('file://' + path.join(T, 'online_wrapped.html'));
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('lawRevisionApp.migrated', '1'); }); await page.reload();
  await page.waitForFunction(n => document.querySelector('#statTotal').textContent === String(n), N);
  await page.evaluate(() => { window.__sampleDelay = 2; window.__giveaways = true; });

  const sbaCalls = () => page.evaluate(() => window.__mock.calls.map(c => typeof c.input === 'string' ? c.input : c.input.map(t => t.content).join('\n')).filter(t => t.includes('single-best-answer (SBA)')));
  const cardTopics = () => page.evaluate(() => { const out = {}; Object.keys(window.__mock.store).forEach(k => { if (k.startsWith('lib/')) Object.values(window.__mock.store[k].e || {}).forEach(e => { out[e.id] = e.module + '|' + e.topic; }); }); return out; });

  // Setup: multi-topic selection, up to 40 questions
  await page.click('#quizBtn');
  await page.selectOption('#qzModule', 'contract');
  const ns = await page.$$eval('#qzN option', o => o.map(x => x.textContent));
  ok(ns.join(',') === '5,10,15,20,30,40', 'question counts offered: ' + ns.join(','));
  const boxes = await page.$$('[data-topic]');
  ok(boxes.length > 5, boxes.length + ' contract topics to tick');
  await page.click('[data-qz="all-topics"]');
  ok((await page.$$eval('[data-topic]', x => x.filter(b => b.checked).length)) === boxes.length, 'Select all ticks every topic');
  await page.click('[data-qz="no-topics"]');
  const picks = [];
  for (const i of [0, 3, 6]) { const bx = (await page.$$('[data-topic]'))[i]; picks.push(await bx.getAttribute('data-topic')); await bx.check(); }
  ok((await page.textContent('.qz-topics-head')).includes('3 selected'), 'counter shows 3 selected');
  await page.selectOption('#qzN', '20');
  await page.click('[data-qz="go"]');
  await page.waitForSelector('.quiz-opt');

  const topics = await cardTopics();
  const seenTopics = {}, levels = [];
  let giveawaysShown = 0, lvChanges = 0;
  for (let i = 0; i < 20; i++) {
    await page.waitForSelector('.quiz-opt:not([disabled])', { timeout: 15000 });
    const info = await page.evaluate(() => ({
      opts: [...document.querySelectorAll('.quiz-opt')].map(x => x.textContent.slice(1)),
      chip: document.querySelector('.qz-meta .chip').textContent, lv: document.querySelector('.qz-lv').textContent,
      prog: document.querySelector('.review-progress span').textContent
    }));
    if (i === 0) ok(/Question 1 of 20/.test(info.prog), 'progress shows "of 20"');
    seenTopics[info.chip] = 1; levels.push(info.lv);
    const words = info.opts.map(o => o.split(/\s+/).filter(Boolean).length);
    if (Math.max(...words) > 2.2 * Math.max(3, Math.min(...words)) || info.opts.some(o => o.includes('exact facts'))) giveawaysShown++;
    const right = info.opts.findIndex(o => o.includes('Right answer'));
    const pick = i < 12 ? right : (right + 1) % 5; // right for 12, then wrong for 8
    await page.keyboard.press(String(pick + 1));
    if (i === 0 || i === 12) {
      // Feedback goes through every option A-E, each lined up with its own (shuffled) option.
      const fb = await page.evaluate(() => {
        const li = [...document.querySelectorAll('.qz-why li')];
        return { n: li.length, text: document.querySelector('#quizBody').textContent,
          rows: li.map(l => ({ t: l.textContent, right: /Best answer/.test(l.textContent), yours: /your answer/.test(l.textContent) })) };
      });
      const label = i === 0 ? 'right answer' : 'wrong answer';
      ok(fb.n === 5, label + ': feedback lists all 5 options (' + fb.n + ')');
      ok(fb.rows.every((r, j) => r.t.trim().startsWith('ABCDE'[j])), label + ': options lettered A-E in the order shown');
      ok(fb.rows.every((r, j) => (j === right) === r.right) && fb.rows[right].t.includes('Right because'), label + ': ✓ Best answer is on the right letter with why it is right');
      ok(fb.rows.every((r, j) => { const w = info.opts[j].match(/Wrong answer (\w+)/); return !w || r.t.includes('Wrong ' + w[1] + ' because'); }), label + ': each wrong option has its own reason, after the shuffle');
      ok(fb.rows.filter(r => r.yours).length === 1 && fb.rows[pick].yours, label + ': "your answer" marks the option you chose');
      ok(!/\b(option|answer|choice)\s*\(?[0-4A-E]\)?(?![\w'])/i.test(fb.text.replace(/best answer is [A-E]|You chose [A-E]|Correct: [A-E]/g, '')), label + ': no "option 1" / "answer B" style references left');
      ok(/The option “Wrong answer one”/.test(fb.text), label + ': a numbered reference is turned into the option\'s own words');
      if (i === 12) ok(new RegExp('You chose ' + 'ABCDE'[pick] + '\\. The best answer is ' + 'ABCDE'[right]).test(fb.text), 'wrong answer: says which you chose and which was best, by letter');
    }
    if (await page.$('.qz-lvchange')) lvChanges++;
    await page.keyboard.press('Enter');
  }
  await page.waitForSelector('.qz-results');
  const body = await page.textContent('#quizBody');
  ok(body.includes('12 / 20'), 'all 20 questions delivered and scored 12/20');
  ok(Object.keys(seenTopics).length === 3, 'questions came from all 3 ticked topics: ' + Object.keys(seenTopics).join(' | '));
  ok((await page.$$('.qz-res')).length === 3, 'per-topic results shown');

  const calls = await sbaCalls();
  ok(calls.length === 4, 'written in ' + calls.length + ' batches of 5');
  const ids = calls.join('\n').match(/mainly tests card \[([^\]]+)\]/g).map(s => s.slice(19, -1));
  ok(ids.every(id => picks.includes(topics[id])), 'every question tests a card from the ticked topics only');
  ok(calls.slice(1).every(c => /Scenario \d+: Ann/.test(c)), 'later batches are told to avoid earlier scenarios');
  const styles = new Set(calls.join('\n').match(/Question style: [^?]+\?/g));
  ok(styles.size >= 6, styles.size + ' different question styles used');
  ok(calls.every(c => c.includes('MUST NOT STAND OUT')), 'every prompt carries the option-parity rules');
  ok(calls.every(c => c.includes('Describe people by role, not by name') && c.includes('the right conclusion for the wrong reason') && /true statement of law that is incomplete/.test(c)), 'every prompt carries the law-school SBA style rules');
  const shapes = new Set(calls.join('\n').match(/Question style: (Reasoned outcome|Correct statement|Several items|Two parties|Concept answer|Calculation|Advice|Does it satisfy)/g));
  ok(shapes.size >= 6, shapes.size + ' of the 8 law-school question shapes used across 20 questions');
  const firstLv = calls[0].match(/Difficulty (\d)/g).map(x => +x.slice(-1));
  ok(firstLv.every(l => l >= 2 && l <= 4) && firstLv.filter(l => l >= 3).length >= 3, 'new topics start around Standard (law-school) level: ' + firstLv);
  const reps = await page.evaluate(() => window.__mock.repairs || 0);
  ok(reps > 0 && giveawaysShown === 0, 'give-away options were rewritten (' + reps + ' repair calls) and none reached you');

  // Adaptive difficulty saved to claude.ai
  const qstats = await page.evaluate(() => (window.__mock.store['meta/prefs'] || {}).qstats || {});
  const keys = Object.keys(qstats);
  ok(keys.length === 3 && keys.every(k => picks.includes(k)), 'topic levels saved to claude.ai prefs');
  ok(keys.reduce((a, k) => a + qstats[k].n, 0) === 20, 'every answer recorded');
  console.log('   levels:', JSON.stringify(qstats), '| shown:', levels.join(','), '| change notices:', lvChanges);
  ok(lvChanges >= 1, 'level change shown to you');
  const lvNums = { Foundation: 1, Developing: 2, Standard: 3, Hard: 4, Expert: 5 };
  const firstPrompt = calls[0].match(/Difficulty (\d)/g).map(s => +s.slice(-1)), thirdPrompt = calls[2].match(/Difficulty (\d)/g).map(s => +s.slice(-1));
  ok(Math.max(...thirdPrompt) > Math.max(...firstPrompt) || thirdPrompt.reduce((a, b) => a + b) > firstPrompt.reduce((a, b) => a + b), 'difficulty rose after a run of right answers: ' + firstPrompt + ' → ' + thirdPrompt);

  // Second quiz: a level that falls after wrong answers; give-aways that can't be fixed are dropped
  await page.click('[data-qz="again"]');
  ok((await page.$$eval('[data-topic]', x => x.filter(b => b.checked).length)) === 3, 'New quiz keeps your topic choice');
  const before = JSON.parse(JSON.stringify(qstats));
  await page.evaluate(() => { window.__badRepair = true; });
  await page.selectOption('#qzN', '10');
  await page.click('[data-qz="go"]');
  let answered = 0;
  for (let i = 0; i < 10; i++) {
    const done = await Promise.race([page.waitForSelector('.quiz-opt:not([disabled])', { timeout: 15000 }).then(() => false), page.waitForSelector('.qz-results', { timeout: 15000 }).then(() => true)]);
    if (done) break;
    const opts = await page.$$eval('.quiz-opt', x => x.map(o => o.textContent));
    if (opts.some(o => o.includes('exact facts'))) giveawaysShown++;
    const right = opts.findIndex(o => o.includes('Right answer'));
    await page.click(`.quiz-opt[data-opt="${(right + 1) % 5}"]`); answered++;
    if (answered === 3) {
      await page.waitForFunction(() => Object.keys(window.__mock.store).some(k => k.startsWith('quizlog/') && window.__mock.store[k].answered === 3), null, { timeout: 5000 }).catch(() => {});
      ok(await page.evaluate(() => Object.keys(window.__mock.store).some(k => k.startsWith('quizlog/') && window.__mock.store[k].answered === 3 && !window.__mock.store[k].finished)), 'a quiz is saved to Past quizzes as you answer (nothing lost if you click away)');
    }
    await page.click('[data-qz="next"]');
  }
  await page.waitForSelector('.qz-results');
  ok(giveawaysShown === 0, 'unfixable give-aways were dropped, not shown');
  ok(answered === 10, 'still got 10 questions (extra written to replace dropped ones)');
  const after = await page.evaluate(() => window.__mock.store['meta/prefs'].qstats);
  ok(Object.keys(after).every(k => after[k].lv <= before[k].lv) && Object.keys(after).some(k => after[k].lv < before[k].lv), 'levels fell after wrong answers');

  // Levels survive a reload
  await page.reload();
  await page.waitForFunction(n => document.querySelector('#statTotal').textContent === String(n), N);
  await page.click('#quizBtn'); await page.selectOption('#qzModule', 'contract');
  await page.waitForFunction(() => /right · (Foundation|Developing|Standard|Hard|Expert)/.test(document.querySelector('.qz-topics').textContent), null, { timeout: 8000 }).catch(() => {});
  ok(/right · (Foundation|Developing|Standard|Hard|Expert)/.test(await page.textContent('.qz-topics')), 'topic list shows your record and level after reload');

  // Past quizzes: both quizzes kept, with every question, your answer, the best answer and the explanation.
  const logs = await page.evaluate(() => Object.keys(window.__mock.store).filter(k => k.startsWith('quizlog/')).map(k => window.__mock.store[k]));
  ok(logs.length === 2 && logs.some(r => r.score === 12 && r.total === 20 && r.items.length === 20 && r.finished) && logs.some(r => r.score === 0 && r.total === 10 && r.items.length === 10), 'both quizzes saved to claude.ai with their marks and all their questions');
  ok(logs.every(r => r.items.every(q => q.stem && q.question && q.options.length === 5 && q.explanation && q.chosen != null)), 'each saved question keeps the scenario, options, your answer and the explanation');
  ok((await page.textContent('[data-qz="log"]')).includes('(2)'), 'the quiz window shows "Past quizzes (2)"');
  await page.click('[data-qz="log"]');
  const items = await page.$$eval('.ql-item', x => x.map(e => e.textContent));
  ok(items.length === 2 && /0\/10/.test(items[0]) && /12\/20/.test(items[1]) && /10 questions to go over/.test(items[0]), 'the list shows each quiz, newest first, with its mark and how many to go over');
  await page.click('.ql-item:nth-child(2) [data-qz="log-open"]');
  ok((await page.textContent('#quizBody')).includes('12 / 20') && (await page.$$('.qr-item')).length === 20 && (await page.$$('.qr-item[open]')).length === 8 && (await page.$$('.ql-grp-right .qr-item')).length === 12, 'opening one shows all 20 questions: the 8 you got wrong first, open to read, then the 12 you got right grouped below');
  ok(await page.$$eval('.qr-item', x => x.every(e => e.querySelectorAll('.qr-why').length === 5)), 'past quizzes show why each option is right or wrong');
  ok(/Key point:/.test(await page.textContent('.qr-item')) && /You chose [A-E] · best answer [A-E]/.test(await page.textContent('.qr-item summary')), 'each shows your answer, the best answer and the explanation');
  ok(!(await page.$eval('.ql-grp-right', d => d.open)) && /Got right \(12\)/.test(await page.textContent('.ql-grp-right summary')), 'the right ones are grouped under "Got right (12)", tucked away until you open them');
  await page.click('.ql-grp-right summary');
  ok(await page.$eval('.ql-grp-right .qr-item', e => e.offsetHeight > 0 && /You answered [A-E] — correct/.test(e.textContent)), 'opening the group shows each right answer with its explanation');
  ok((await page.$('[data-qz="log-practise"]')) !== null, 'it offers to practise those mistakes');
  await page.click('[data-qz="log-back"]'); await page.click('[data-qz="log-close"]');
  ok(await page.$('#qzModule') !== null, '"New quiz" goes back to the quiz setup');

  ok(errs.length === 0, 'no page errors ' + errs.join(' | '));
  await b.close();
})();
