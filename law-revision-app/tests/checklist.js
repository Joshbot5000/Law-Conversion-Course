// Revision checklists: shown in the owner's app from their database (made-up data here), tick to save, filter, hide ticked.
const { chromium } = require('playwright');
const path = require('path');
const T = __dirname;
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const DOC = { id: 'cl-test', title: 'Made-up Oral Checklist', source: 'https://example.com/doc', module: 'criminal', createdAt: '2026-01-01T00:00:00Z', ticks: {}, blocks: [
  { t: 'h', x: 'How it works' }, { t: 'p', x: 'Priority labels: [Almost certain], [Likely], [Curveball].' },
  { t: 'c', id: 'i1', x: 'Answer in role.', sub: [] },
  { t: 'h', x: 'Facts' }, { t: 'tbl', head: ['Fact', 'Tests'], rows: [{ id: 'r1', a: 'A made-up fact', b: 'A made-up rule' }, { id: 'r2', a: 'Another fact', b: 'Another rule' }] },
  { t: 'h', x: 'Part A' }, { t: 'q', x: '[Almost certain] "First question?"' },
  { t: 'c', id: 'i2', x: 'Point one.', sub: ['Sub point a', 'Sub point b'] }, { t: 'c', id: 'i3', x: '[Curveball] A curveball point.', sub: [] },
  { t: 'q', x: '[Likely] "Second question?"' }, { t: 'c', id: 'i4', x: 'Point four.', sub: [] }] };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1360, height: 900 } });
  await ctx.route(/cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net|fonts\.g/, r => r.abort());
  await ctx.addInitScript({ path: path.join(T, 'sample_seed.js') });
  await ctx.addInitScript({ path: path.join(T, 'mockclaude.js') });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.goto('file://' + path.join(T, 'online_wrapped.html'));
  await page.evaluate(() => { sessionStorage.removeItem('__mockdb'); });
  await page.reload();
  await page.waitForFunction(() => document.querySelector('#statTotal').textContent !== '0');
  ok(await page.isVisible('#clBtn'), 'the owner\'s app has a "Revision checklists" button');
  await page.evaluate(async (d) => { const db = await window.claude.use('db'); await db.collection('checklist').doc(d.id).set(d); }, DOC);
  await page.waitForFunction(() => document.querySelector('#clCount').textContent === '1', null, { timeout: 5000 });
  await page.click('#clBtn');
  ok(/Made-up Oral Checklist/.test(await page.textContent('#clBody')) && /0 of 6 ticked/.test(await page.textContent('#clBody')), 'lists the checklist with 0 of 6 ticked');
  await page.click('[data-cl="open"]');
  ok(/0 of 6 ticked/.test(await page.textContent('#clProgText')), 'opens with progress 0 of 6');
  ok(await page.$$eval('.cl-pri', l => l.length) >= 4, 'priority labels shown as coloured tags');
  ok(await page.$('.cl-tbl input[data-clid="r1"]') && /Sub point b/.test(await page.textContent('#clBody')), 'shows the table with tick boxes and sub-points');
  await page.check('input[data-clid="i2"]'); await page.check('input[data-clid="r1"]');
  ok(/2 of 6 ticked/.test(await page.textContent('#clProgText')), 'ticking updates progress');
  await page.waitForTimeout(1200);
  const saved = await page.evaluate(async () => { const db = await window.claude.use('db'); return (await db.collection('checklist').doc('cl-test').get()).data().ticks; });
  ok(saved.i2 === true && saved.r1 === true, 'ticks are saved to the database');
  await page.uncheck('input[data-clid="i2"]'); await page.waitForTimeout(1200);
  const saved2 = await page.evaluate(async () => { const db = await window.claude.use('db'); return (await db.collection('checklist').doc('cl-test').get()).data().ticks; });
  ok(saved2.i2 === false && saved2.r1 === true, 'unticking is saved too');
  await page.click('[data-cl="filter"][data-f="curve"]');
  const curve = await page.$$eval('.cl-item', l => l.map(x => x.textContent));
  ok(curve.length === 1 && /curveball point/.test(curve[0]), 'the Curveball filter shows only curveball items');
  await page.click('[data-cl="filter"][data-f="likely"]');
  ok(await page.$$eval('.cl-item', l => l.length === 1 && /Point four/.test(l[0].textContent)), 'items under a [Likely] question count as Likely');
  await page.click('[data-cl="filter"][data-f="all"]');
  await page.check('#clHideDone');
  ok(!(await page.$('input[data-clid="r1"]')), '"Hide ticked" hides what you\'ve done');
  await page.uncheck('#clHideDone');
  // Reload: ticks come back.
  await page.reload(); await page.waitForFunction(() => document.querySelector('#clCount').textContent === '1', null, { timeout: 8000 });
  await page.click('#clBtn'); await page.click('[data-cl="open"]');
  ok(/1 of 6 ticked/.test(await page.textContent('#clProgText')) && await page.isChecked('input[data-clid="r1"]'), 'ticks are remembered after reopening the app');
  ok(errs.length === 0, 'no page errors ' + errs.join(' | '));
  await b.close();
})();
