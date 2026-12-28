// The library still loads when the live listener never delivers (owner, 28 Dec: stuck on "Loading your library…").
const { chromium } = require('playwright');
const path = require('path');
const { N } = require('./seedinfo');
const T = __dirname;
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
(async () => {
  const b = await chromium.launch();
  for (const [flags, label, wait] of [[{ __libStall: true }, 'live listener stalls: loaded by a direct read', 12000], [{ __libStall: true, __libGetStall: true }, 'listener and collection read stall: loaded shard by shard', 20000]]) {
    const ctx = await b.newContext();
    await ctx.addInitScript(f => Object.assign(window, f), flags);
    await ctx.addInitScript({ path: path.join(T, 'sample_seed.js') });
    await ctx.addInitScript({ path: path.join(T, 'mockclaude.js') });
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
    await page.goto('file://' + path.join(T, 'online_wrapped.html'));
    let got = false; try { await page.waitForFunction(n => document.querySelector('#statTotal').textContent === String(n), N, { timeout: wait }); got = true; } catch (e) {}
    ok(got, label);
    ok(!(await page.evaluate(() => document.body.innerText.includes('Loading your library'))), label + ': no loading message left');
    ok(!errs.length, 'no page errors ' + errs.join('; '));
    await ctx.close();
  }
  await b.close();
})();
