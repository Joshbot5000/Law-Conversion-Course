// Friends' edition with private synced storage: a friend who may save into the app's claude.ai storage (Editor) gets their own
// area (data/users/me/app/...), their browser library is moved in once, it follows them to another device, and a brand-new
// friend gets the starter library there. (A view-only friend keeps the browser library: tests/friends.js.)
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs'), vm = require('vm'), cp = require('child_process'), os = require('os');
const T = __dirname;
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const sb = { window: {} }; vm.runInNewContext(fs.readFileSync(path.join(T, 'sample_seed.js'), 'utf8'), sb);
const seed = sb.window.__SEED, entries = [], meta = [], text = {};
Object.keys(seed).forEach(k => {
  if (k.startsWith('lib/')) entries.push(...Object.values(seed[k].e));
  if (k.startsWith('src/')) meta.push(seed[k]);
  if (k.startsWith('srctext/')) text[seed[k].sid] = (text[seed[k].sid] || '') + seed[k].text;
});
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'friendsc-'));
const starterPath = path.join(tmp, 'starter.json'), built = path.join(tmp, 'friends.html'), page1 = path.join(tmp, 'page.html');
fs.writeFileSync(starterPath, JSON.stringify({ entries, sources: { meta, text } }));
cp.execFileSync('python3', [path.join(T, '..', 'src', 'build.py'), '--friends', starterPath, built]);
fs.writeFileSync(page1, '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1"><style>body{margin:0;font:14px system-ui}[hidden]{display:none!important}</style></head><body>' + fs.readFileSync(built, 'utf8') + '</body></html>');
const URL = 'https://app.test/f/index.html';
(async () => {
  const b = await chromium.launch();
  const open = async (init) => {
    const ctx = await b.newContext({ viewport: { width: 1360, height: 900 } });
    await ctx.route('https://app.test/**', r => {
      const u = new globalThis.URL(r.request().url());
      if (u.pathname === '/f/index.html') return r.fulfill({ path: page1, contentType: 'text/html' });
      const m = /^\/f\/starter\/(part-[\w-]+\.txt)$/.exec(u.pathname);
      if (m) return r.fulfill({ path: path.join(tmp, 'starter', m[1]), contentType: 'text/plain; charset=utf-8' });
      r.fulfill({ status: 404, body: '' });
    });
    if (init) await ctx.addInitScript(init.fn, init.arg);
    await ctx.addInitScript({ path: path.join(T, 'mockclaude.js') });
    const page = await ctx.newPage(); page.errs = []; page.on('pageerror', e => page.errs.push(e.message));
    return { ctx, page };
  };
  const cards = (p) => p.evaluate(() => document.querySelector('#statTotal').textContent);

  // 1. A friend who has been using the browser version (view access) builds up their own library...
  const A = await open({ fn: () => { if (!sessionStorage.getItem('asEditor')) window.__noDb = true; } });
  await A.page.goto(URL);
  await A.page.waitForFunction(n => document.querySelector('#statTotal').textContent === String(n), entries.length, { timeout: 15000 });
  await A.page.evaluate(() => { const db = window.indexedDB; return 0; });
  await A.page.click('#addBtn').catch(() => {});
  const added = await A.page.evaluate(async () => {
    // add a card of their own through the app's own form handler
    document.querySelector('#fName').value = 'Friend v Own Card'; document.querySelector('#fFacts') && (document.querySelector('#fFacts').value = 'Their own facts.');
    return true;
  }).catch(() => false);
  if (added) { await A.page.click('#entryForm [type="submit"]').catch(() => {}); }
  await A.page.waitForTimeout(600);
  const before = Number(await cards(A.page));
  ok(before >= entries.length, 'a view-only friend has a browser library (' + before + ' cards)');
  // ...then the owner makes them an Editor: on the next visit everything moves into their private area.
  await A.page.evaluate(() => sessionStorage.setItem('asEditor', '1'));
  await A.page.reload();
  await A.page.waitForFunction(() => /privately/.test(document.querySelector('#syncText').textContent), null, { timeout: 15000 });
  await A.page.waitForFunction(n => document.querySelector('#statTotal').textContent === String(n), before, { timeout: 20000 });
  ok(true, 'as an Editor their library loads from private claude.ai storage, all ' + before + ' cards moved in');
  await A.page.waitForFunction(() => /Saved privately to your claude\.ai account/.test(document.querySelector('#syncText').textContent), null, { timeout: 15000 }).then(() => ok(true, 'the status line says it\'s saved privately to their account'), async () => ok(false, 'status line: ' + await A.page.textContent('#syncText')));
  await A.page.waitForTimeout(2500);
  const keys = await A.page.evaluate(() => Object.keys(window.__mock.store));
  ok(keys.length > 0 && keys.every(k => k.startsWith('data/users/me/app/')), 'everything is stored in that friend\'s private area only (' + keys.length + ' documents)');
  ok(keys.some(k => k.startsWith('data/users/me/app/srctext/')) && keys.some(k => k.startsWith('data/users/me/app/lib/')), 'cards and source texts both moved in');
  const dump = await A.page.evaluate(() => window.name);

  // 2. The same friend on another device: no browser library there, but the account has it.
  const B = await open({ fn: (s) => { window.name = s; }, arg: dump });
  await B.page.goto(URL);
  await B.page.waitForFunction(n => document.querySelector('#statTotal').textContent === String(n), before, { timeout: 20000 });
  ok(true, 'on a second device the same ' + before + ' cards are there');
  ok(await B.page.locator('.toast >> text=Welcome!').count() === 0, 'and the starter is not loaded on top of it');

  // 3. A brand-new friend invited as Editor: the starter library goes straight into their private area.
  const C = await open();
  await C.page.goto(URL);
  await C.page.waitForFunction(n => document.querySelector('#statTotal').textContent === String(n), entries.length, { timeout: 20000 });
  await C.page.waitForTimeout(2500);
  const ck = await C.page.evaluate(() => Object.keys(window.__mock.store));
  ok(ck.some(k => k.startsWith('data/users/me/app/lib/')) && ck.every(k => k.startsWith('data/users/me/app/')), 'a new friend\'s starter library is saved in their private area');
  ok(await C.page.textContent('#sourceCount') === String(meta.length), 'with all ' + meta.length + ' sources');
  const errs = [].concat(A.page.errs, B.page.errs, C.page.errs);
  ok(errs.length === 0, 'no page errors ' + errs.join(' | '));
  await b.close();
})();
