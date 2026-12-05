// The owner's Google free-trial meter in Ratio FM (made-up figures).
const { chromium } = require('playwright');
const path = require('path');
const T = __dirname;
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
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
  await page.evaluate(async () => { const db = await window.claude.use('db'); await db.collection('gcost').doc('total').set({ usd: 12.5, episodes: 20, friends: { n: 6, usd: 3.25 }, josh: { n: 14, usd: 9.25 } }); });
  await page.click('#pcBtn');
  await page.waitForSelector('#pcGcost .pc-prog', { timeout: 8000 }).then(() => ok(true, 'Ratio FM shows the Google free-trial meter'), () => ok(false, 'no meter'));
  const t = await page.textContent('#pcGcost');
  ok(/\$12\.50/.test(t) && /\$300/.test(t) && /20 recordings/.test(t) && /6 for friends/.test(t) && /\$3\.25/.test(t), 'with the amount used, the recordings and the friends\' share: ' + t.replace(/\s+/g, ' ').slice(0, 140));
  ok(await page.getAttribute('#pcGcost a', 'href') === 'https://console.cloud.google.com/billing', 'and a link to the exact figure in Google Cloud');
  await page.evaluate(async () => { const db = await window.claude.use('db'); await db.collection('gcost').doc('total').set({ usd: 13.1, episodes: 21, friends: { n: 7, usd: 3.85 } }); });
  await page.waitForFunction(() => /\$13\.10/.test(document.querySelector('#pcGcost').textContent), null, { timeout: 5000 }).then(() => ok(true, 'it updates live when a recording is added'), () => ok(false, 'meter did not update'));
  ok(errs.length === 0, 'no page errors ' + errs.join(' | '));
  await b.close();
})();
