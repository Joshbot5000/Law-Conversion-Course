// Ratio FM exam-question episodes and show themes (mock Claude, mock database; no recording).
const { chromium } = require('playwright');
const path = require('path');
const T = __dirname;
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const Q = 'Critically evaluate promissory estoppel, presenting arguments for and against the current law, with reference to landlords.';
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1360, height: 900 } });
  await ctx.route(/cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net|fonts\.g/, r => r.abort());
  await ctx.addInitScript({ path: path.join(T, 'sample_seed.js') });
  await ctx.addInitScript(() => { window.__noTts = true; window.__pcExpose = true; try { localStorage.setItem('lawRevisionApp.v1.podcastPrefs', JSON.stringify({ studio: 'off' })); } catch (e) {} });
  await ctx.addInitScript({ path: path.join(T, 'mockclaude.js') });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.goto('file://' + path.join(T, 'online_wrapped.html'));
  await page.evaluate(() => { sessionStorage.removeItem('__mockdb'); });
  await page.reload();
  await page.waitForFunction(() => document.querySelector('#statTotal').textContent !== '0');
  await page.evaluate(() => { window.__sampleDelay = 2; });
  const getDoc = (col, id) => page.evaluate(async ([c, i]) => { const db = await window.claude.use('db'); const s = await db.collection(c).doc(i).get(); return s && s.exists !== false && s.data ? s.data() : null; }, [col, id]);

  await page.click('#pcBtn');
  await page.click('[data-pc="new"]');
  ok(await page.$$eval('.pc-theme', els => els.length) === 9, 'eight themes and "Surprise me" to choose from');
  await page.click('[data-pc="mode"][data-m="question"]');
  ok(await page.$('#pcQ') && await page.$('#pcLeads'), 'an exam question box, and a box for leads');
  ok(await page.isDisabled('#pcFoot [data-pc="make"]'), 'nothing can be made before the question is written and the cards are picked');
  const longQ = Q + ' ' + Array(120).join('Consider also the position of doctors who withdraw treatment. ');
  await page.fill('#pcQ', longQ);
  ok((await page.inputValue('#pcQ')).length === longQ.length && longQ.length > 5000, 'a long question (' + longQ.length + ' characters) can be typed in full');
  await page.fill('#pcQ', Q);
  await page.fill('#pcLeads', 'I think Professor Example and Dr Nobody criticise it');
  await page.waitForSelector('[data-pc="qpick"]');
  await page.evaluate(() => { window.__promptMax = 6000; window.__mock.tooLarge = 0; });
  await page.click('[data-pc="qpick"]');
  await page.waitForSelector('.pc-cover-note', { timeout: 8000 });
  const sizes = await page.evaluate(() => ({ len: (window.__mock.pick || '').length, tl: window.__mock.tooLarge }));
  ok(sizes.tl >= 1 && sizes.len <= 6000 && sizes.len > 1000, 'a library too big to send at once is narrowed to the most relevant cards (' + sizes.len + ' characters after ' + sizes.tl + ' refusals)');
  await page.evaluate(() => { window.__promptMax = 0; });
  const pickPrompt = await page.evaluate(() => window.__mock.pick || '');
  ok(/PODCAST CARD PICK/.test(pickPrompt) && pickPrompt.indexOf(Q) > -1 && /Professor Example/.test(pickPrompt), 'Claude picks the cards for the question (with the leads)');
  const note = await page.textContent('.pc-cover-note');
  ok(/part of this question/.test(note) && /academic criticism/.test(note), 'and says honestly what the cards don\'t cover: ' + note.replace(/\s+/g, ' ').slice(0, 120));
  const n = await page.$$eval('#pcPool [data-pccard]', els => els.length);
  ok(n > 0 && n <= 4, 'only real cards are offered (' + n + ')');
  ok(/Research and make/.test(await page.textContent('#pcFoot [data-pc="make"]')), 'research is needed, so the button says so');
  ok(/reputable legal sources/.test(await page.textContent('#pcBody')), 'and explains how the research works');
  const bd = sel => page.$eval(sel, el => getComputedStyle(el).borderColor + '|' + getComputedStyle(el).backgroundColor);
  const before = await bd('[data-pc="theme"][data-th="kitchen"]');
  await page.click('[data-pc="theme"][data-th="kitchen"] small');
  ok(await page.$eval('[data-pc="theme"][data-th="kitchen"]', el => el.classList.contains('on')) && !(await page.$eval('[data-pc="theme"][data-th="football"]', el => el.classList.contains('on'))), 'clicking anywhere on a theme selects it');
  ok(await bd('[data-pc="theme"][data-th="kitchen"]') !== before && await bd('[data-pc="theme"][data-th="kitchen"]') !== await bd('[data-pc="theme"][data-th="football"]'), 'and the chosen theme is clearly highlighted');
  ok(await page.$eval('.pc-themes', el => getComputedStyle(el).display === 'grid'), 'themes are laid out as cards');
  await page.click('#pcFoot [data-pc="make"]');
  await page.waitForSelector('.pc-resroom', { timeout: 8000 });
  ok(/Waiting for the research desk/.test(await page.textContent('.pc-resroom')), 'the request waits in the research room');
  const rid = await page.evaluate(() => window.__pc.res[0] && window.__pc.res[0].id);
  const rec = await getDoc('pcres', rid);
  ok(rec && rec.question === Q && /Professor Example/.test(rec.leads) && rec.theme === 'kitchen' && rec.status === 'queued' && rec.cards.length === n && rec.needs.length === 2, 'the research request carries the question, leads, theme, needs and card summaries');

  // The research desk answers (one point has no source: it must be dropped).
  await page.evaluate(async id => {
    const db = await window.claude.use('db');
    await db.collection('pcres').doc(id).update({ status: 'ready', doneAt: new Date().toISOString(), brief: { points: [
      { id: 'r1', kind: 'against', text: 'Professor Example argues the doctrine is too narrow.', who: 'Professor Example', work: 'An Article on Estoppel', title: 'An Article', url: 'https://example.ac.uk/article', quote: 'the doctrine is too narrow' },
      { id: 'r2', kind: 'for', text: 'An unsourced claim.', who: '', work: '', title: '', url: '', quote: '' }],
      unconfirmed: [{ lead: 'Dr Nobody criticises it', why: 'No published work by Dr Nobody on this could be found.' }] } });
  }, rid);
  await page.waitForFunction(id => !!(window.__pc.res.length === 0 || document.querySelector('[data-pc="open"][data-id="' + id + '"]')), rid, { timeout: 15000 }).catch(() => {});
  const ep = await getDoc('podcast', rid);
  ok(!!ep, 'the episode is written as soon as the research is checked');
  const prompt = await page.evaluate(() => window.__mock.podcast || '');
  ok(/EXAM QUESTION/.test(prompt) && /VERIFIED RESEARCH/.test(prompt) && /\[r1\] against \| Professor Example/.test(prompt) && !/unsourced/.test(prompt), 'the script is written from the cards and the verified research only');
  ok(/"debate"/.test(prompt) && /"exam"/.test(prompt) && /ONLY if they are the "who"/.test(prompt), 'with a debate, an exam clinic, and strict rules on naming academics');
  ok(/The Pass/.test(prompt) && /KITCHEN ANALOGIES|kitchen/i.test(prompt) && !/FOOTBALL ANALOGIES/.test(prompt), 'in the chosen theme (The Pass), not football');
  const check = await page.evaluate(() => window.__mock.check || '');
  ok(/PODCAST FACT CHECK/.test(check) && /Professor Example/.test(check), 'then every line is fact-checked against the cards and research');
  if (ep) {
    const all = ep.segs.map(s => s.lines.map(l => l.text).join(' ')).join(' ');
    ok(!/Invented v Nobody/.test(all), 'an unsupported case is cut');
    ok(/agrees to halve the rent/.test(all) && !/landlord halves the rent/.test(all), 'an overstated line is corrected');
    ok(ep.theme === 'kitchen' && ep.question === Q && ep.refs.length === 1 && ep.refs[0].url === 'https://example.ac.uk/article' && ep.unconfirmed.length === 1 && ep.checked >= 2, 'the episode keeps its theme, question, sources and what couldn\'t be verified');
    ok(ep.segs.some(s => s.kind === 'debate') && ep.segs.some(s => s.kind === 'exam'), 'it has The Big Debate and The Exam Clinic');
    ok(/The Pass/.test(ep.segs[1].lines.map(l => l.text).join(' ')), 'the station ident uses the theme');
  }
  ok(!(await getDoc('pcres', rid)), 'the research request is cleared once the episode is made');
  await page.click('[data-pc="open"][data-id="' + rid + '"]');
  await page.waitForSelector('.pc-show');
  ok(/The Pass/.test(await page.textContent('.pc-show')) && /THE PASS/.test(await page.innerHTML('.pc-cover')), 'the player and cover show the theme\'s name');
  ok(/fact-checked/.test(await page.textContent('.pc-meta')) && /Critically evaluate/.test(await page.textContent('.pc-q')), 'and the question, marked as fact-checked');
  await page.click('[data-pc="tab"][data-t="sources"]');
  const src = await page.textContent('#pcList');
  ok(/Professor Example/.test(src) && /couldn.t be verified/i.test(src) && /Dr Nobody/.test(src), 'the Sources tab lists each source, and what was left out');
  ok(await page.$('#pcList a[href="https://example.ac.uk/article"]'), 'with a link to the source');
  const chap = await page.evaluate(() => { const el = document.querySelector('[data-pc="tab"][data-t="chapters"]'); el.click(); return document.querySelector('#pcList').textContent; });
  ok(/The Big Debate/.test(chap) && /The Exam Clinic/.test(chap), 'the running order names the new segments');

  // From the cards only ("Never" research): still fact-checked, no academics invented.
  await page.click('[data-pc="list"]');
  await page.click('[data-pc="new"]');
  await page.click('[data-pc="res"][data-r="off"]');
  ok(/Make episode/.test(await page.textContent('#pcFoot [data-pc="make"]')) && !/Research/.test(await page.textContent('#pcFoot [data-pc="make"]')), '"Never" makes it from the cards alone');
  await page.evaluate(() => { window.__mock.check = ''; });
  await page.click('#pcFoot [data-pc="make"]');
  await page.waitForSelector('#pcCtl', { timeout: 15000 });
  const p2 = await page.evaluate(() => window.__mock.podcast || '');
  ok(/Name no academic/.test(p2) && !/VERIFIED RESEARCH/.test(p2), 'without research, no academic may be named and gaps are flagged as further reading');
  ok(/PODCAST FACT CHECK/.test(await page.evaluate(() => window.__mock.check || '')), 'and the script is still fact-checked');
  await page.click('[data-pc="tab"][data-t="sources"]');
  ok(/your cards only/.test(await page.textContent('#pcList')), 'its Sources tab says it\'s from the cards only');

  // A topic episode in football is unchanged; another theme swaps the world.
  await page.click('[data-pc="list"]');
  await page.click('[data-pc="new"]');
  await page.click('[data-pc="mode"][data-m="topic"]');
  await page.click('[data-pc="theme"][data-th="football"]');
  await page.selectOption('#pcTopic', 'contract|Promissory Estoppel');
  await page.evaluate(() => { window.__mock.check = ''; });
  await page.click('#pcFoot [data-pc="make"]');
  await page.waitForSelector('#pcCtl', { timeout: 15000 });
  const p3 = await page.evaluate(() => window.__mock.podcast || '');
  ok(/Extra Time/.test(p3) && /FOOTBALL ANALOGIES/.test(p3) && /Tactics Board/.test(p3) && !/EXAM QUESTION/.test(p3), 'football topic episodes keep the original show');
  ok(!(await page.evaluate(() => window.__mock.check || '')), 'topic episodes don\'t need the extra fact-check request');
  ok(await page.evaluate(() => JSON.parse(localStorage.getItem('lawRevisionApp.v1.podcastPrefs')).theme) === 'football', 'the chosen theme is remembered');
  for (const th of ['pitwall', 'wild']) {
    await page.click('[data-pc="list"]'); await page.click('[data-pc="new"]');
    await page.click('[data-pc="theme"][data-th="' + th + '"]');
    await page.click('#pcFoot [data-pc="make"]');
    await page.waitForSelector('#pcCtl', { timeout: 15000 });
    const px = await page.evaluate(() => window.__mock.podcast || '');
    ok(!/FOOTBALL ANALOGIES/.test(px) && !/football obsessive/.test(px) && (th === 'pitwall' ? /Pit Wall/.test(px) && /Stewards/.test(px) : /Wild Law/.test(px)), th + ': the show, cast and segments change with the theme');
  }
  ok(errs.length === 0, 'no page errors ' + errs.join(' | '));
  await b.close();
})();
