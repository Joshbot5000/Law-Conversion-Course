/*
 * Browser tests for uploading an application and the Bright Apply format.
 * Serve law-conversion-hub (python3 -m http.server 8765), then: node test/e2e-application.js
 *
 * - Real PDF, Word and HTML files are read in the browser; HTML scripts never run.
 * - Old .doc files and scanned PDFs get a clear explanation.
 * - Pasted and corrected text is saved and survives a reload.
 * - A Bright Apply interview at Bristows: practice question, questions quoting
 *   the uploaded application, follow-ups, a 1-minute video question, and a
 *   report that leaves the practice unmarked.
 * - With AI, the plan request carries the application and its questions are used.
 */
'use strict';
const path = require('path');
const { chromium } = require('playwright');
if (process.argv[2]) process.env.IT_BASE = process.argv[2];
const { BASE, mockApi, newPage, setPractise, begin, answer, waitEnd } = require('./helpers');
const FIX = path.join(__dirname, 'fixtures');

let failures = 0, checks = 0;
const ok = (c, m) => { checks++; if (!c) { failures++; console.error('FAIL:', m); } else if (process.env.VERBOSE) console.log('ok:', m); };
const STORY = ['I set up weekly calls with the patent attorney and personally wrote the landscaping report.', 'As a result we finished two days early and the company used it in its funding pitch.', 'I learned to keep stakeholders updated before problems grow.'];

async function lastToast(page) {
  await page.waitForSelector('body > .notice[role=status]', { timeout: 15000 });
  await page.waitForTimeout(100);
  const all = await page.$$eval('body > .notice[role=status]', els => els.map(e => e.textContent));
  return all[all.length - 1];
}
async function upload(page, sel, file) {
  await page.evaluate(() => document.querySelectorAll('body > .notice[role=status]').forEach(e => e.remove()));
  await page.setInputFiles(sel, path.join(FIX, file));
  // Wait for the result toast (not the "Reading…" one).
  await page.waitForFunction(() => Array.from(document.querySelectorAll('body > .notice[role=status]')).some(e => !/^Reading /.test(e.textContent)), null, { timeout: 30000 });
  return page.$$eval('body > .notice[role=status]', els => els.map(e => e.textContent).filter(t => !/^Reading /.test(t)).pop());
}

(async () => {
  const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });

  /* ---- uploads ---- */
  {
    const { ctx, page } = await newPage(browser);
    await page.goto(BASE + '#/firm/bristows');
    await page.waitForSelector('#appFile', { state: 'attached' });
    let msg = await upload(page, '#appFile', 'application.pdf');
    ok(/^Read \d+ words from application\.pdf/.test(msg), 'PDF read: ' + msg);
    await page.waitForSelector('#appText');
    let text = await page.inputValue('#appText');
    ok(/president of the university chemistry society/.test(text) && /Bristows IP workshop/.test(text), 'PDF text extracted correctly');

    msg = await upload(page, '#appFile', 'application.docx');
    ok(/^Read \d+ words from application\.docx/.test(msg), 'Word read: ' + msg);
    text = await page.inputValue('#appText');
    ok(/patent landscaping project/.test(text) && /generative AI raises questions about copyright/.test(text), 'Word text extracted correctly');

    msg = await upload(page, '#appFile', 'application.html');
    ok(/^Read \d+ words from application\.html/.test(msg), 'HTML read: ' + msg);
    text = await page.inputValue('#appText');
    ok(/careers fair that attracted 340 students/.test(text) && !/color:red|__ranScript|SCRIPT RAN/.test(text), 'HTML text extracted without styles or scripts');
    ok(!(await page.evaluate(() => window.__ranScript)) && !/SCRIPT RAN/.test(await page.title()), 'scripts inside the uploaded HTML never ran');

    msg = await upload(page, '#appFile', 'old.doc');
    ok(/Old Word files \(\.doc\) cannot be read/.test(msg), 'old .doc explained: ' + msg);
    msg = await upload(page, '#appFile', 'scanned.pdf');
    ok(/Almost no text was found in this PDF/.test(msg), 'scanned PDF explained: ' + msg);
    ok(/careers fair/.test(await page.inputValue('#appText')), 'a failed upload keeps the previous application');

    // Correct the text by hand; it saves.
    await page.fill('#appText', (await page.inputValue('#appText')) + '\nI also mentored two first-year students in organic chemistry.');
    await page.waitForFunction(() => /Saved/.test(document.querySelector('#appSaved').textContent), null, { timeout: 5000 });
    // Paste on a firm with no file.
    await page.goto(BASE + '#/firm/penningtons');
    await page.waitForSelector('#appText');
    await page.fill('#appText', 'Why Penningtons? I am drawn to Penningtons Manches Cooper because it advises both businesses and private clients, which I saw first-hand during my placement in its Cambridge office.');
    await page.waitForFunction(() => /Saved/.test(document.querySelector('#appSaved').textContent), null, { timeout: 5000 });
    await page.reload();
    await page.goto(BASE + '#/firm/bristows');
    await page.waitForSelector('#appText');
    ok(/mentored two first-year students/.test(await page.inputValue('#appText')), 'corrected text survives a reload');
    await page.goto(BASE + '#/');
    await page.waitForSelector('#firm');
    await page.selectOption('#firm', 'penningtons');
    await page.waitForSelector('.approw.ok');
    ok(/Your application to Penningtons Manches Cooper: Pasted text/.test(await page.textContent('#appRow')), 'Practise page shows the pasted application');
    await page.selectOption('#firm', 'cms');
    ok(/No application uploaded for CMS/.test(await page.textContent('#appRow')), 'Practise page offers an upload for a firm without one');
    // Upload straight from the Practise page for a firm not in the list.
    await page.selectOption('#firm', 'custom');
    await page.fill('#customFirm', 'Stephenson Harwood');
    await page.waitForSelector('#appRow input[type=file]', { state: 'attached' });
    msg = await upload(page, '#appRow input[type=file]', 'application.docx');
    await page.waitForSelector('.approw.ok');
    ok(/Your application to Stephenson Harwood: application\.docx/.test(await page.textContent('#appRow')), 'upload works for a firm typed in by name');
    // Backup includes applications.
    const data = await page.evaluate(() => window.IT.store.exportData());
    ok(Object.keys(data.applications).length === 3, 'backup includes the three applications');
    ok(page.errors.length === 0, 'uploads: no page errors: ' + page.errors.join(' | '));
    await ctx.close();
  }

  /* ---- Bright Apply interview without AI ---- */
  {
    const { ctx, page } = await newPage(browser);
    await page.goto(BASE + '#/firm/bristows');
    await page.waitForSelector('#appFile', { state: 'attached' });
    await upload(page, '#appFile', 'application.pdf');
    await setPractise(page, { firm: 'bristows', format: 'brightapply', type: false });
    ok(/questions built from your application/.test(await page.textContent('#fmtNote')), 'format note explains the flow');
    await begin(page);
    const asked = [];
    for (let i = 0; i < 30; i++) {
      if (await page.$('#toReport')) break;
      await page.waitForSelector('#qtext', { timeout: 20000 });
      const chip = await page.textContent('.qmeta .chip');
      const prepOpen = !!(await page.$('#startNow')) && !(await page.$('#phaseLeft'));
      const prepTimer = (await page.$('#phaseLeft')) ? await page.textContent('#phaseLeft') : '';
      const q = await answer(page, STORY);
      asked.push({ q, chip, prepOpen, prepTimer });
      await page.waitForFunction(() => document.querySelector('#toReport') || document.querySelector('#qtext'), null, { timeout: 20000 });
      await page.waitForTimeout(250);
    }
    await waitEnd(page);
    ok(/Practice · not marked/.test(asked[0].chip) && /practice question/.test(asked[0].q), 'starts with the practice question');
    ok(/^Question 1 of 4/.test(asked[1].chip), 'then question 1 of 4: ' + asked[1].chip);
    ok(asked[1].prepOpen, 'application questions are untimed: start when ready');
    ok(asked.slice(1, -1).some(a => /president of the university chemistry society|Bristows IP workshop|drawn to Bristows|patent landscaping/.test(a.q)), 'questions quote the uploaded application');
    ok(asked.filter(a => /Follow-up/.test(a.chip)).length === 12, 'three follow-ups per application question, got ' + asked.filter(a => /Follow-up/.test(a.chip)).length);
    const last = asked[asked.length - 1];
    ok(/Video question/.test(last.chip) && last.prepTimer === '1:00' && /Bristows/.test(last.q), 'ends with the video question and 1 minute to prepare');
    await page.click('#toReport');
    await page.waitForSelector('.verdict', { timeout: 30000 });
    const rep = await page.textContent('main');
    ok(/Based on your application \(application\.pdf\)/.test(rep), 'report names the application');
    ok(/Practice round · not marked/.test(rep), 'practice shown separately, unmarked');
    ok(/5 questions/.test(rep), 'four application questions and the video question are marked');
    ok(page.errors.length === 0, 'Bright Apply offline: no page errors: ' + page.errors.join(' | '));
    await ctx.close();
  }

  /* ---- Bright Apply interview with AI ---- */
  {
    const { ctx, page } = await newPage(browser);
    const api = { mode: 'ok', calls: [], moves: 0, grades: 0, facts: 0, sums: 0 };
    await mockApi(page, api);
    await page.goto(BASE + '#/firm/bristows');
    await page.waitForSelector('#appFile', { state: 'attached' });
    await upload(page, '#appFile', 'application.docx');
    await page.evaluate(() => { window.IT.store.state.settings.apiKey = 'sk-ant-test'; window.IT.store.save(); });
    await setPractise(page, { firm: 'bristows', format: 'brightapply', depth: 1, type: true });
    await begin(page);
    const asked = [];
    for (let i = 0; i < 12; i++) {
      if (await page.$('#toReport')) break;
      asked.push(await answer(page, STORY, { type: true }));
      await page.waitForFunction(() => document.querySelector('#toReport') || document.querySelector('#qtext'), null, { timeout: 20000 });
      await page.waitForTimeout(250);
    }
    await waitEnd(page);
    ok(api.plans === 1, 'one AI plan request');
    ok(/patent landscaping project/.test(api.planBodies[0].system), 'the plan request carries the uploaded application');
    ok(asked.some(q => /^AI plan: you wrote that you were president/.test(q)) && asked.some(q => /^AI plan: you said the Bristows IP workshop/.test(q)), 'AI-planned questions asked');
    ok(/^AI plan video/.test(asked[asked.length - 1]), 'AI video question asked last');
    const moveSys = api.calls.find(c => c.output_config.format.schema.properties.move).system;
    ok(/<application>/.test(moveSys) && /mirrors Bright Apply/.test(moveSys), 'follow-ups use the application and Bright Apply rules');
    await page.click('#toReport');
    await page.waitForSelector('.verdict', { timeout: 30000 });
    const gradeSys = api.calls.filter(c => c.output_config.format.schema.properties.scores).map(c => c.system);
    ok(gradeSys.length === 3 && gradeSys.every(sy => /<application>/.test(sy)), 'every marked answer is compared with the application (' + gradeSys.length + ' marked)');
    ok(page.errors.length === 0, 'Bright Apply AI: no page errors: ' + page.errors.join(' | '));
    await ctx.close();
  }

  await browser.close();
  console.log((failures ? 'FAILED ' + failures : 'All passed') + ' (' + checks + ' application end-to-end checks)');
  process.exit(failures ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
