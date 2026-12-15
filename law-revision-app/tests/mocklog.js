// Past mock exams: every problem-question answer and its feedback is kept, and the draft waiting from before is rescued.
const { chromium } = require('playwright');
const path = require('path');
const { N } = require('./seedinfo');
const T = __dirname;
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1360, height: 900 } });
  await ctx.addInitScript({ path: path.join(T, 'sample_seed.js') });
  await ctx.addInitScript({ path: path.join(T, 'mockclaude.js') });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto('file://' + path.join(T, 'online_wrapped.html'));
  // A made-up question + answer left in this browser by the old version (feedback was never stored then).
  await page.evaluate(() => {
    localStorage.clear(); localStorage.setItem('lawRevisionApp.migrated', '1');
    localStorage.setItem('lawRevisionApp.ui', JSON.stringify({ mock: { scenarioId: 'custom-old1', module: 'contract', answer: 'ISSUE: whether Quill Ltd made an offer.\nRULE: an advert is usually an invitation to treat.', custom: {
      id: 'custom-old1', module: 'contract', topic: 'Offer', title: 'Quill Ltd and the Lamp Sale', text: 'Quill Ltd advertises lamps… Advise Quill Ltd.', issues: ['Offer or invitation to treat'], keywords: ['offer'], cardIds: [] } } }));
  });
  await page.reload();
  await page.waitForFunction(n => document.querySelector('#statTotal').textContent === String(n), N);
  await page.evaluate(() => { window.__sampleDelay = 2; });
  const docs = () => page.evaluate(() => Object.keys(window.__mock.store).filter(k => k.startsWith('mocklog/')).map(k => window.__mock.store[k]));
  await page.waitForFunction(() => Object.keys(window.__mock.store).some(k => k.startsWith('mocklog/')), null, { timeout: 8000 });
  let d = await docs();
  ok(d.length === 1 && d[0].title === 'Quill Ltd and the Lamp Sale' && /invitation to treat/.test(d[0].answer) && /wasn't stored/.test(d[0].note) && d[0].marks.length === 0, 'the question and answer waiting in this browser are rescued once into Past mock exams, with a note');
  await page.click('#mockBtn');
  ok(/Past mock exams \(1\)/.test(await page.textContent('#mocklogBtn')), 'the mock exam window shows Past mock exams (1)');
  await page.click('#mocklogBtn');
  ok(/Quill Ltd and the Lamp Sale/.test(await page.textContent('#mlBody')) && /not marked/.test(await page.textContent('.ml-row')), 'the list shows it, not marked yet');
  await page.click('.ml-row');
  ok(/Offer or invitation to treat/.test(await page.textContent('#mlBody')) && /No feedback saved/.test(await page.textContent('#mlBody')), 'one attempt shows the question, issues, answer and no feedback yet');
  await page.click('[data-ml="mark"]');
  await page.waitForFunction(() => /62\/100/.test(document.querySelector('#mlBody').textContent) && !document.querySelector('#mlLive'), null, { timeout: 10000 });
  d = await docs();
  ok(d.length === 1 && d[0].marks.length === 1 && d[0].marks[0].mark === 62 && /Good issue spotting/.test(d[0].marks[0].text), '"Mark it now" marks the saved answer and stores the feedback (62/100)');
  ok(/2:1/.test(await page.textContent('#mlBody')), 'the mark and band are shown');
  // Paste feedback copied from elsewhere
  await page.click('[data-ml="paste"]');
  await page.fill('#mlPasteBox', 'Overall 55/100. Needs more on Partridge v Crittenden.');
  await page.click('[data-ml="pastesave"]');
  await page.waitForTimeout(300);
  d = await docs();
  ok(d[0].marks.length === 2 && d[0].marks[1].status === 'pasted' && d[0].marks[1].mark === 55, 'pasted feedback is added as a second entry (nothing overwritten)');
  ok(/2 markings/.test(await page.textContent('#mlBody')), 'both pieces of feedback are listed');
  // Carry on with it
  await page.click('[data-ml="resume"]');
  await page.waitForTimeout(300);
  ok(await page.isHidden('#mocklogModal') && /invitation to treat/.test(await page.inputValue('#mockAnswer')) && /Quill Ltd/.test(await page.textContent('#scenarioTitle')), '"Carry on with it" puts the question and answer back in the mock exam window');
  await page.fill('#mockAnswer', (await page.inputValue('#mockAnswer')) + '\nAPPLICATION: The advert lacks intent to be bound.');
  await page.click('#gradeBtn');
  await page.waitForFunction(() => /62\/100/.test(document.querySelector('#gradeNote').textContent) && document.querySelector('#gradeNote .ml-saved'), null, { timeout: 10000 });
  d = await docs();
  ok(d.length === 1 && /APPLICATION/.test(d[0].answer) && d[0].marks.length === 3, 'grading the same attempt updates its answer and adds the feedback to the same record');
  // Close and reopen: the feedback is still there (no need to mark again).
  await page.click('#mockModal .modal-foot [data-close]');
  await page.click('#mockBtn');
  ok(await page.isVisible('#gradeNote') && /62\/100/.test(await page.textContent('#gradeNote')) && /saved/.test(await page.textContent('#gradeNote')), 'closing and reopening the mock exam window still shows the saved feedback');
  // Closing while it is still marking: reopening shows the marking carrying on, then the result.
  await page.evaluate(() => { window.__sampleDelay = 600; });
  await page.click('#gradeBtn');
  await page.waitForTimeout(150);
  await page.click('#mockModal .modal-foot [data-close]');
  await page.click('#mockBtn');
  ok(await page.isVisible('#gradeStopBtn'), 'reopening while it is still marking keeps the marking in view');
  await page.waitForFunction(() => !document.querySelector('#gradeStopBtn'), null, { timeout: 15000 });
  await page.evaluate(() => { window.__sampleDelay = 2; });
  ok((await docs())[0].marks.length === 4, 'and that feedback is saved too');
  // A new question: the old answer is kept, the new answer becomes a new record.
  await page.click('#newScenarioBtn');
  ok(/kept in 📚 Past mock exams/.test(await page.textContent('#dialogMessage')), 'starting a new question says the answer is kept');
  await page.click('#dialogButtons .btn-primary');
  await page.waitForTimeout(400);
  ok((await page.inputValue('#mockAnswer')) === '', 'the box is cleared for the new question');
  await page.fill('#mockAnswer', 'ISSUE: a fresh answer to the new question.');
  await page.waitForTimeout(2500);
  d = await docs();
  ok(d.length === 2 && d.some(r => /fresh answer/.test(r.answer) && r.marks.length === 0), 'writing a new answer saves it as its own attempt as you type (no marking needed)');
  await page.click('#gradeBtn');
  await page.waitForFunction(() => document.querySelector('#gradeNote .ml-saved'), null, { timeout: 10000 });
  // Stop part-way keeps what came back
  await page.evaluate(() => { window.__sampleDelay = 80; });
  await page.fill('#mockAnswer', 'ISSUE: a fresh answer to the new question, longer now.');
  await page.click('#gradeBtn');
  await page.waitForFunction(() => { const t = document.querySelector('#gradeNote .ask-text'); return t && !t.classList.contains('thinking') && t.textContent.length > 5; }, null, { timeout: 10000 });
  await page.click('#gradeStopBtn');
  await page.waitForTimeout(600);
  d = await docs();
  const fresh = d.find(r => /fresh answer/.test(r.answer));
  ok(fresh && fresh.marks.length === 2 && fresh.marks[1].status === 'partial', 'stopping the marking part-way still keeps what came back, labelled partial');
  await page.evaluate(() => { window.__sampleDelay = 2; });
  // Reload: all still there.
  await page.reload();
  await page.waitForFunction(n => document.querySelector('#statTotal').textContent === String(n), N);
  await page.waitForTimeout(500);
  d = await docs();
  ok(d.length === 2, 'no duplicate is made on reload (' + d.length + ')');
  await page.click('#mockBtn'); await page.click('#mocklogBtn');
  ok((await page.$$('.ml-row')).length === 2 && /62/.test(await page.textContent('#mlBody')), 'after a reload both attempts are listed with their marks');
  // Delete
  await page.click('.ml-row >> nth=0');
  await page.click('[data-ml="del"]');
  await page.click('#dialogButtons .btn-danger');
  await page.waitForTimeout(400);
  d = await docs();
  ok(d.length === 1 && (await page.$$('.ml-row')).length === 1, 'Delete removes one attempt after asking');
  // Feedback saved before its answer (pasted in for the owner) joins the question waiting in this browser.
  const p2 = await ctx.newPage(); p2.on('pageerror', e => errs.push(e.message));
  await p2.goto('file://' + path.join(T, 'online_wrapped.html'));
  await p2.evaluate(() => { window.name = ''; sessionStorage.removeItem('__mockdb'); localStorage.clear(); localStorage.setItem('lawRevisionApp.migrated', '1'); });
  await p2.reload();
  await p2.waitForFunction(n => document.querySelector('#statTotal').textContent === String(n), N);
  await p2.evaluate(async () => { const db = await window.claude.use('db'); await db.collection('mocklog').doc('mx-wait').set({ id: 'mx-wait', at: 1, updatedAt: 1, module: 'tort', title: 'Harbour Ltd: Ann and Ben', match: 'harbour', answer: '', note: 'waiting', marks: [{ at: 2, text: '**Indicative mark: 30/100 (Fail)**\n* *Issue:* Identified.', mark: 30, status: 'pasted' }] });
    localStorage.setItem('lawRevisionApp.ui', JSON.stringify({ mock: { scenarioId: 'custom-h', module: 'tort', answer: 'My Harbour answer', custom: { id: 'custom-h', module: 'tort', topic: 'OLA', title: 'Ann and Ben', text: 'Harbour Ltd runs a yard. Advise Harbour Ltd.', issues: ['x'], keywords: [], cardIds: [] } } })); });
  await p2.reload();
  await p2.waitForFunction(n => document.querySelector('#statTotal').textContent === String(n), N);
  await p2.waitForTimeout(800);
  const d2 = await p2.evaluate(() => Object.keys(window.__mock.store).filter(k => k.startsWith('mocklog/')).map(k => window.__mock.store[k]));
  ok(d2.length === 1 && d2[0].id === 'mx-wait' && d2[0].answer === 'My Harbour answer' && /Harbour Ltd runs/.test(d2[0].text) && d2[0].marks.length === 1 && !d2[0].match, 'pasted-in feedback is joined to the waiting question and answer (one record, nothing lost)');
  await p2.click('#mockBtn');
  ok(/30\/100/.test(await p2.textContent('#gradeNote')) && (await p2.$$eval('#gradeNote i', x => x.map(e => e.textContent))).includes('Issue:'), 'the mock exam window shows that feedback under the question, with *italics* formatted');
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
})();
