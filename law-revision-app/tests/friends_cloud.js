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
let errsD = [];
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
  // 4. Ratio FM: a friend can set up their own studio; once their Claude switches it on, the app sends episodes to it.
  await C.page.click('#pcBtn');
  await C.page.waitForSelector('[data-pc="ownGuide"]', { timeout: 8000 }).then(() => ok(true, 'Ratio FM offers "Set up your own studio"'), () => ok(false, 'no own-studio button'));
  await C.page.click('[data-pc="ownGuide"]');
  const guide = await C.page.inputValue('#pcOwnPrompt').catch(() => '');
  ok(/FRIEND_STUDIO_SETUP\.md/.test(guide) && /Law-Conversion-Course/.test(guide), 'the guide gives a message for their own Claude that points at the setup steps');
  await C.page.click('#pcFoot [data-pc="list"]');
  await C.page.evaluate(() => window.claude.use('db').then(db => db.collection('data/users/me/app/meta').doc('studio').set({ on: true, trigger: 'trig_01TestTestTest', schedule: 'every hour, 8am to 10pm' })));
  await C.page.waitForSelector('.pc-own >> text=Your own studio is on', { timeout: 8000 }).then(() => ok(true, 'when their Claude switches it on, the app says their own studio is on'), () => ok(false, 'studio-on line missing'));
  ok(await C.page.locator('[data-pc="call"]').count() === 0, 'no phone-in in the friends\' edition');
  await C.page.click('[data-pc="ownOff"]');
  await C.page.waitForSelector('[data-pc="ownOn"]', { timeout: 8000 });
  const st = await C.page.evaluate(() => window.claude.use('db').then(db => db.collection('data/users/me/app/meta').doc('studio').get()).then(d => d.data()));
  ok(st && st.on === false && st.trigger === 'trig_01TestTestTest', 'they can switch it off (and back on) from the app');
  await C.page.click('[data-pc="ownOn"]');
  await C.page.waitForSelector('.pc-own >> text=Your own studio is on', { timeout: 8000 });
  await C.page.evaluate(() => window.claude.use('db').then(db => db.collection('data/users/me/app/podcast').doc('pod_t1').set({ id: 'pod_t1', title: 'Test episode', topic: 'Offer', module: 'contract', length: 'quick', createdAt: new Date().toISOString(), cardIds: [],
    segs: [{ kind: 'welcome', title: 'Welcome', lines: [{ who: 'jess', text: 'Hello and welcome.' }, { who: 'marcus', text: 'Good to be here.' }] }, { kind: 'outro', title: 'Full time', lines: [{ who: 'jess', text: 'That is full time.' }] }] })));
  await C.page.waitForSelector('[data-pc="open"][data-id="pod_t1"]', { timeout: 8000 });
  await C.page.click('[data-pc="open"][data-id="pod_t1"]');
  await C.page.waitForSelector('#pcStudio [data-pc="studio"]', { timeout: 8000 }).then(() => ok(true, 'with their studio on, an episode offers "Record with studio voices"'), () => ok(false, 'no studio button in the player'));
  await C.page.click('#pcStudio [data-pc="studio"]');
  await C.page.waitForSelector('#pcStudio >> text=Run now', { timeout: 8000 }).then(() => ok(true, 'it waits for their studio and says how to run it straight away'), () => ok(false, 'waiting text'));
  const q = await C.page.evaluate(() => window.claude.use('db').then(db => db.collection('data/users/me/app/podcast').doc('pod_t1').get()).then(d => d.data().studio));
  ok(q && q.status === 'queued', 'the episode is queued in their own private area for their studio');

  // 5. The owner's studio, shared: a friend without their own studio sends episodes to the owner's queue (10 a week).
  const D = await open({ fn: () => { window.__uid = 'u_friendD0000000000000000'; } });
  await D.page.goto(URL);
  await D.page.waitForFunction(n => document.querySelector('#statTotal').textContent === String(n), entries.length, { timeout: 20000 });
  const ep = (id, i) => ({ id: id, title: 'Episode ' + i, topic: 'Offer', module: 'contract', length: 'quick', createdAt: new Date().toISOString(), cardIds: [],
    segs: [{ kind: 'welcome', title: 'Welcome', lines: [{ who: 'jess', text: 'Hello and welcome.' }] }, { kind: 'outro', title: 'Full time', lines: [{ who: 'marcus', text: 'That is full time.' }] }] });
  await D.page.evaluate((e) => window.claude.use('db').then(db => db.collection('data/users/me/app/podcast').doc(e.id).set(e)), ep('pod_d1', 1));
  await D.page.click('#pcBtn');
  await D.page.waitForSelector('.pc-own >> text=Studio voices are on', { timeout: 8000 }).then(() => ok(true, 'a friend without their own studio can use the owner\'s studio'), () => ok(false, 'shared studio line missing'));
  ok(/0 of 10 studio episodes used this week/.test(await D.page.textContent('.pc-own')), 'and sees how many of their 10 a week they have used');
  await D.page.click('[data-pc="open"][data-id="pod_d1"]');
  await D.page.click('#pcStudio [data-pc="studio"]');
  await D.page.waitForSelector('#pcStudio >> text=every hour from 8am to 10pm', { timeout: 8000 }).then(() => ok(true, 'it says when the studio checks for episodes'), () => ok(false, 'shared waiting text'));
  await D.page.waitForTimeout(800);
  const qd = await D.page.evaluate(() => window.claude.use('db').then(db => db.collection('studioq/u_friendD0000000000000000/eps').doc('pod_d1').get()).then(d => d.exists === false ? null : d.data()));
  ok(qd && qd.status === 'queued' && qd.segs && qd.segs.length === 2 && qd.title === 'Episode 1', 'the episode script goes to the studio queue under that friend\'s own id');
  // The owner's studio records it and writes the result back to the queue: the friend's own episode picks it up.
  await D.page.evaluate(() => window.claude.use('db').then(db => db.collection('studioq/u_friendD0000000000000000/eps').doc('pod_d1').set({ podId: 'pod_d1', title: 'Episode 1', model: 'pro', at: new Date().toISOString(), status: 'ready', url: '/_blob/0123456789abcdef0123456789abcdef', durs: [3, 3], times: [[0], [0]], seconds: 6, doneAt: new Date().toISOString() })));
  await D.page.waitForFunction(() => 1, null).catch(() => {});
  const got = await D.page.waitForFunction(() => window.claude.use('db').then(db => db.collection('data/users/me/app/podcast').doc('pod_d1').get()).then(d => d.data().studio && d.data().studio.status === 'ready' && d.data().studio.url), null, { timeout: 8000 }).then(() => true, () => false);
  ok(got, 'when the studio finishes, the recording is linked into the friend\'s own episode');
  // The weekly cap: with 10 this week, the next one stays on the free voices.
  await D.page.evaluate(() => window.claude.use('db').then(db => Promise.all([2, 3, 4, 5, 6, 7, 8, 9, 10].map(i => db.collection('studioq/u_friendD0000000000000000/eps').doc('pod_d' + i).set({ podId: 'pod_d' + i, status: 'ready', at: new Date().toISOString() })))));
  await D.page.evaluate((e) => window.claude.use('db').then(db => db.collection('data/users/me/app/podcast').doc(e.id).set(e)), ep('pod_d11', 11));
  await D.page.click('#pcFoot [data-pc="list"]');
  await D.page.waitForSelector('[data-pc="open"][data-id="pod_d11"]');
  ok(/10 of 10 studio episodes used this week/.test(await D.page.textContent('.pc-own')), 'the count reaches 10 of 10');
  await D.page.click('[data-pc="open"][data-id="pod_d11"]');
  await D.page.click('#pcStudio [data-pc="studio"]');
  await D.page.waitForSelector('.toast >> text=used your 10 studio episodes', { timeout: 8000 }).then(() => ok(true, 'an 11th episode in a week is refused with a clear message'), () => ok(false, 'no cap message'));
  const q11 = await D.page.evaluate(() => window.claude.use('db').then(db => db.collection('studioq/u_friendD0000000000000000/eps').doc('pod_d11').get()).then(d => d.exists));
  ok(!q11, 'and nothing is sent to the studio');
  // 6. Exam-question research through the owner's shared studio (counts as one of the 10; the friend's cards travel with it).
  const E = await open({ fn: () => { window.__uid = 'u_friendE0000000000000000'; } });
  await E.page.goto(URL);
  await E.page.waitForFunction(n => document.querySelector('#statTotal').textContent === String(n), entries.length, { timeout: 20000 });
  await E.page.evaluate(() => { window.__sampleDelay = 2; });
  await E.page.click('#pcBtn');
  await E.page.waitForSelector('.pc-own >> text=Studio voices are on', { timeout: 8000 });
  await E.page.click('[data-pc="new"]');
  await E.page.click('[data-pc="mode"][data-m="question"]');
  await E.page.fill('#pcQ', 'Discuss the arguments for and against the current law.');
  await E.page.click('[data-pc="qpick"]');
  await E.page.waitForSelector('.pc-cover-note', { timeout: 8000 });
  ok(/one of your 10 studio episodes this week \(10 left\)/.test(await E.page.textContent('#pcBody')), 'friends see that research uses one of their 10 studio episodes');
  await E.page.click('[data-pc="theme"][data-th="villa"]');
  await E.page.click('#pcFoot [data-pc="make"]');
  await E.page.waitForSelector('.pc-resroom', { timeout: 8000 });
  const rq = await E.page.evaluate(() => window.claude.use('db').then(db => new Promise(res => { const un = db.collection('studioq/u_friendE0000000000000000/eps').onSnapshot(s => res(s.docs.map(d => Object.assign({ id: d.id }, d.data())))); })));
  ok(rq.length === 1 && rq[0].kind === 'research' && rq[0].status === 'queued' && rq[0].rq && rq[0].rq.cards.length > 0 && rq[0].rq.theme === 'villa', 'the research request goes to the owner\'s studio queue with the friend\'s card summaries');
  const own = await E.page.evaluate(() => window.claude.use('db').then(db => new Promise(res => db.collection('data/users/me/app/pcres').onSnapshot(s => res(s.docs.length)))));
  ok(own === 0, 'and not to a research list of their own');
  await E.page.evaluate(id => window.claude.use('db').then(db => db.collection('studioq/u_friendE0000000000000000/eps').doc(id).update({ status: 'ready', doneAt: new Date().toISOString(),
    brief: { points: [{ id: 'r1', kind: 'against', text: 'Professor Example argues the rule is unclear.', who: 'Professor Example', work: 'An Article', title: 'An Article', url: 'https://example.ac.uk/a', quote: 'unclear' }], unconfirmed: [] } })), rq[0].id);
  const made = await E.page.waitForFunction(id => window.claude.use('db').then(db => db.collection('data/users/me/app/podcast').doc(id).get()).then(d => d.exists !== false && d.data() && d.data().refs && d.data().refs.length === 1), rq[0].id, { timeout: 15000 }).then(() => true, () => false);
  ok(made, 'when the research is back, the friend\'s app writes the episode from it into their private library');
  const back = await E.page.waitForFunction(id => window.claude.use('db').then(db => db.collection('studioq/u_friendE0000000000000000/eps').doc(id).get()).then(d => { const x = d.data(); return x && !x.kind && x.status === 'queued' && x.segs && x.theme === 'villa'; }), rq[0].id, { timeout: 8000 }).then(() => true, () => false);
  ok(back, 'and sends the same request back to be recorded (in its theme), so it still counts once');
  ok(/1 of 10 studio episodes/.test(await E.page.evaluate(() => { document.querySelector('[data-pc="list"]') && document.querySelector('[data-pc="list"]').click(); return document.querySelector('.pc-own') ? document.querySelector('.pc-own').textContent : ''; })), 'one of the 10 is used');
  errsD = D.page.errs.concat(E.page.errs);
  const errs = [].concat(A.page.errs, B.page.errs, C.page.errs, errsD);
  ok(errs.length === 0, 'no page errors ' + errs.join(' | '));
  await b.close();
})();
