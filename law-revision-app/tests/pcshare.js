// Sharing a Ratio FM episode with friends: the owner's Share button queues it for the studio (podshare/<id>) and wakes the
// studio; once the studio has copied it into the friends' edition (sharedpods/<id> there), friends get a pop-up, see it under
// "From Josh" and it plays straight away. (The studio's own part follows scripts/STUDIO.md "Shares" and isn't run here.)
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs'), vm = require('vm'), cp = require('child_process'), os = require('os');
const T = __dirname;
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pcshare-'));
// A short real MP3 to stand in for the studio recording.
cp.execFileSync('ffmpeg', ['-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=frequency=220:duration=8', '-c:a', 'libmp3lame', '-b:a', '64k', path.join(tmp, 's.mp3')]);
const mp3 = fs.readFileSync(path.join(tmp, 's.mp3'));
const L = (who, text) => ({ who, text });
const ep = (id, studio) => ({ v: 1, id, title: 'Occupiers\' Liability: Full Match Report', topic: 'tort|Occupiers\' Liability', module: 'tort', length: 'full', createdAt: '2026-12-09T10:00:00.000Z', theme: 'football', cardIds: ['c1'], skipped: [],
  coverage: { cards: 4, covered: 4, added: 0, flagged: 0, offTopic: 0 },
  segs: [{ kind: 'cold', title: 'Cold open', lines: [L('jess', 'Welcome to the show!'), L('marcus', 'Great to be here.')] }, { kind: 'explain', title: 'The Big Idea', lines: [L('jess', 'An occupier owes visitors the common duty of care.'), L('marcus', 'Section two of the 1957 Act.')] }],
  studio: studio ? { status: 'ready', model: 'pro', url: '/_blob/0123456789abcdef0123456789abcdef', durs: [4, 4], times: [[0, 2], [0, 2]], seconds: 8, at: '2026-12-09T10:05:00.000Z' } : null });
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const mcpMock = () => { window.__fires = []; const go = () => { if (!window.claude) return setTimeout(go, 1); const use = window.claude.use; window.claude.use = n => n === 'mcp' ? Promise.resolve({ callTool: (s, t, a) => { window.__fires.push([s, t, a]); return Promise.resolve({}); } }) : use(n); }; go(); };

  // 1. The owner shares an episode.
  const ctx = await b.newContext({ viewport: { width: 1360, height: 900 } });
  await ctx.addInitScript({ path: path.join(T, 'sample_seed.js') });
  await ctx.addInitScript({ path: path.join(T, 'mockclaude.js') });
  await ctx.addInitScript(([a, c]) => { window.__noTts = true; window.__pcExpose = true; const go = () => { if (window.__mock && window.__mock.store) { if (!sessionStorage.getItem('seeded')) { window.__mock.store['podcast/' + a.id] = a; window.__mock.store['podcast/' + c.id] = c; sessionStorage.setItem('seeded', '1'); } } else setTimeout(go, 1); }; go(); }, [ep('pcA', true), Object.assign(ep('pcB', false), { title: 'Not recorded yet' })]);
  await ctx.addInitScript(mcpMock);
  // The studio recording (fetched from /_blob/), the phone's share sheet and the downloads capability, stood in for.
  await ctx.addInitScript(b64 => {
    const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0)), f0 = window.fetch;
    window.fetch = (u, o) => /^\/_blob\//.test(String(u)) ? Promise.resolve(new Response(new Blob([bytes], { type: 'video/mp4' }))) : f0(u, o);
    window.__saves = [];
    navigator.canShare = d => !window.__noShare && !!(d && d.files);
    navigator.share = d => { window.__shared = d; return Promise.resolve(); };
    const go = () => { if (!window.claude) return setTimeout(go, 1); const use = window.claude.use; window.claude.use = n => n === 'downloads' ? Promise.resolve({ save: x => { window.__saves.push(x); return Promise.resolve(); } }) : use(n); }; go();
  }, mp3.toString('base64'));
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto('file://' + path.join(T, 'online_wrapped.html'));
  await page.waitForFunction(() => /\d/.test(document.querySelector('#statTotal').textContent) && document.querySelector('#pcCount').textContent === '2', null, { timeout: 15000 });
  await page.click('#pcBtn');
  ok(await page.locator('.pc-item [data-pc="shareFrom"]').count() === 2, 'each episode in the list has a 📤 Share button');
  await page.click('.pc-item:has-text("Full Match Report") [data-pc="shareFrom"]');
  await page.waitForSelector('[data-pc="shareOne"]');
  ok(await page.$('[data-pc="shareAll"]') && /Send to one person/.test(await page.textContent('#pcShare')) && /everyone/.test(await page.textContent('#pcShare')), 'Share asks how: "Send to one person" or "Add for all my friends" (which says it is for everyone)');
  // 1a. To one person: the recording itself goes to the phone's share sheet (WhatsApp etc.); nothing is written anywhere.
  await page.click('[data-pc="shareOne"]');
  await page.waitForSelector('[data-pc="shareOneGo"]:not([disabled])', { timeout: 8000 });
  await page.fill('#pcShareNote', 'Thought you would like this!');
  await page.click('[data-pc="shareOneGo"]');
  await page.waitForFunction(() => window.__shared, null, { timeout: 5000 }).catch(() => {});
  const one = await page.evaluate(() => window.__shared && { n: window.__shared.files.length, name: window.__shared.files[0].name, type: window.__shared.files[0].type, size: window.__shared.files[0].size, text: window.__shared.text });
  ok(one && one.n === 1 && /^Ratio FM – Occupiers' Liability Full Match Report\.m4a$/.test(one.name) && one.type === 'audio/mp4' && one.size > 1000, 'it hands the phone the recording itself as an audio file (' + (one ? one.name + ', ' + one.size + ' bytes' : 'nothing') + ')');
  ok(one && /^Thought you would like this!/.test(one.text) && /Tap the file to listen/.test(one.text), 'with your message and how to listen');
  ok(!(await page.evaluate(() => Object.keys(window.__mock.store).some(k => /^podshare\//.test(k)))), 'sending to one person adds nothing to the friends\' version');
  // 1b. Where the page can't open the share sheet, the file is saved and the steps for WhatsApp are shown.
  await page.evaluate(() => { window.__noShare = true; });
  await page.click('[data-pc="shareOneGo"]');
  await page.waitForFunction(() => /Document/.test(document.querySelector('#pcShare').textContent), null, { timeout: 5000 }).catch(() => {});
  const saved = await page.evaluate(() => window.__saves && window.__saves[0] && { name: window.__saves[0].filename, size: window.__saves[0].data.size });
  ok(saved && /\.m4a$/.test(saved.name) && saved.size > 1000 && /WhatsApp/.test(await page.textContent('#pcShare')) && /wa\.me/.test(await page.getAttribute('#pcShare a[href*="wa.me"]', 'href')), 'without a share sheet it saves the file and shows how to send it in WhatsApp');
  // 1c. To everyone (the friends' version).
  await page.click('[data-pc="shareBack"]'); await page.click('[data-pc="shareAll"]');
  await page.waitForSelector('#pcShareNote');
  ok(/plays straight away/.test(await page.textContent('#pcShare')), '"Add for all my friends" explains it and has a message box');
  await page.fill('#pcShareNote', 'This one really helped me!');
  await page.click('[data-pc="shareSend"]');
  await page.waitForFunction(() => window.__mock.store['podshare/pcA'], null, { timeout: 5000 });
  const sh = await page.evaluate(() => window.__mock.store['podshare/pcA']);
  ok(sh.status === 'queued' && sh.note === 'This one really helped me!' && sh.podId === 'pcA', 'it is queued for the studio with your message');
  await page.waitForFunction(() => window.__fires.length > 0, null, { timeout: 3000 }).catch(() => {});
  ok(await page.evaluate(() => window.__fires.some(f => f[0] === 'Claude Code Remote' && f[1] === 'fire_trigger' && /shared with friends/.test(f[2].text))), 'the studio is woken straight away');
  ok(/Sending to your friends/.test(await page.textContent('#pcShare')), 'it shows "Sending to your friends…"');
  // The studio has copied it across.
  await page.evaluate(async () => { const db = await window.claude.use('db'); await db.collection('podshare').doc('pcA').update({ status: 'sent', sentAt: new Date().toISOString() }); });
  await page.waitForFunction(() => /Shared with your friends/.test(document.querySelector('#pcShare').textContent), null, { timeout: 5000 }).then(() => ok(true, 'when the studio is done it says "Shared with your friends"'), () => ok(false, 'when the studio is done it says "Shared with your friends"'));
  ok(/is now with your friends/.test(await page.textContent('#toastStack')), 'and a pop-up confirms it');
  ok(await page.$('[data-pc="shareCopy"]') && /claude\.ai\/artifact\/MQEG6zDGu7GzNpf1HoJUCd/.test(await page.inputValue('#pcShareMsg')), 'there is a ready-made message with the link to send them');
  await page.click('[data-pc="list"]');
  ok(/📤 Shared/.test(await page.textContent('.pc-item:has-text("Full Match Report")')), 'the episode list marks it as shared');
  // An episode without a studio recording goes to the studio first.
  await page.click('.pc-item:has-text("Not recorded yet") [data-pc="shareFrom"]');
  await page.click('[data-pc="shareOne"]');
  await page.waitForSelector('[data-pc="shareRecord"]');
  ok(/needs a recording first/.test(await page.textContent('#pcShare')), 'sending an unrecorded episode to one person asks to record it first');
  await page.click('[data-pc="shareBack"]'); await page.click('[data-pc="shareAll"]');
  await page.waitForSelector('#pcShareNote');
  ok(/goes to the studio first/.test(await page.textContent('#pcShare')), 'an episode without studio voices says it is recorded first');
  await page.click('[data-pc="shareSend"]');
  await page.waitForFunction(() => window.__mock.store['podshare/pcB'] && window.__mock.store['podcast/pcB'].studio && window.__mock.store['podcast/pcB'].studio.status === 'queued', null, { timeout: 5000 }).then(() => ok(true, '…and both the recording and the share are queued'), () => ok(false, '…and both the recording and the share are queued'));
  // Stop sharing.
  await page.click('[data-pc="list"]'); await page.click('.pc-item:has-text("Full Match Report") [data-pc="open"]');
  await page.click('[data-pc="shareStop"]'); await page.click('#dialogButtons .btn-danger');
  await page.waitForFunction(() => window.__mock.store['podshare/pcA'].status === 'unshare', null, { timeout: 5000 }).then(() => ok(true, 'Stop sharing asks the studio to take it back'), () => ok(false, 'Stop sharing asks the studio to take it back'));
  ok(errs.length === 0, 'no page errors (owner) ' + errs.join(' | '));
  await ctx.close();

  // 2. A friend opens their version of the app.
  const sb = { window: {} }; vm.runInNewContext(fs.readFileSync(path.join(T, 'sample_seed.js'), 'utf8'), sb);
  const seed = sb.window.__SEED, entries = [], meta = [], text = {};
  Object.keys(seed).forEach(k => { if (k.startsWith('lib/')) entries.push(...Object.values(seed[k].e)); if (k.startsWith('src/')) meta.push(seed[k]); if (k.startsWith('srctext/')) text[seed[k].sid] = (text[seed[k].sid] || '') + seed[k].text; });
  fs.writeFileSync(path.join(tmp, 'starter.json'), JSON.stringify({ entries, sources: { meta, text } }));
  cp.execFileSync('python3', [path.join(T, '..', 'src', 'build.py'), '--friends', path.join(tmp, 'starter.json'), path.join(tmp, 'friends.html')]);
  fs.writeFileSync(path.join(tmp, 'page.html'), '<!doctype html><html><head><meta charset=utf8><style>body{margin:0;font:14px system-ui}[hidden]{display:none!important}</style></head><body>' + fs.readFileSync(path.join(tmp, 'friends.html'), 'utf8') + '</body></html>');
  const fctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  await fctx.route('https://app.test/**', r => {
    const u = new URL(r.request().url());
    if (u.pathname === '/f/index.html') return r.fulfill({ path: path.join(tmp, 'page.html'), contentType: 'text/html' });
    if (u.pathname.startsWith('/_blob/')) { fctx.blobs = (fctx.blobs || 0) + 1; return r.fulfill({ body: mp3, contentType: 'video/mp4' }); }
    const m = /^\/f\/starter\/(part-[\w-]+\.txt)$/.exec(u.pathname);
    if (m) return r.fulfill({ path: path.join(tmp, 'starter', m[1]), contentType: 'text/plain; charset=utf-8' });
    r.fulfill({ status: 404, body: '' });
  });
  const shared = Object.assign(ep('pcA', true), { cardIds: [], studio: Object.assign(ep('pcA', true).studio, { url: '/_blob/fedcba9876543210fedcba9876543210' }), from: 'Josh', note: 'This one really helped me!', sharedAt: new Date().toISOString() });
  await fctx.addInitScript({ path: path.join(T, 'mockclaude.js') });
  await fctx.addInitScript(s => { window.__pcExpose = true; window.__noTts = true; const go = () => { if (window.__mock && window.__mock.store) window.__mock.store['sharedpods/' + s.id] = s; else setTimeout(go, 1); }; go(); }, shared);
  const fp = await fctx.newPage(); const ferrs = []; fp.on('pageerror', e => ferrs.push(e.message));
  await fp.goto('https://app.test/f/index.html');
  await fp.waitForFunction(() => /sent you a podcast/.test(document.querySelector('#toastStack').textContent), null, { timeout: 20000 }).then(() => ok(true, 'the friend gets a pop-up: "Josh sent you a podcast"'), () => ok(false, 'the friend gets a pop-up: "Josh sent you a podcast"'));
  ok(/Full Match Report/.test(await fp.textContent('#toastStack')) && /Listen now/.test(await fp.textContent('#toastStack')), 'with the title and a "▶ Listen now" button');
  await fp.click('#toastStack button:has-text("Listen now")');
  await fp.waitForFunction(() => window.__pc.audio && !window.__pc.audio.paused && window.__pc.audio.currentTime > 0.3, null, { timeout: 15000 }).then(() => ok(true, 'one tap and it plays straight away, with the studio recording'), () => ok(false, 'one tap and it plays straight away, with the studio recording'));
  ok(/Sent by Josh: “This one really helped me!”/.test(await fp.textContent('#pcBody')), 'the player shows who sent it and their message');
  ok(!(await fp.$('#pcStudio [data-pc="studio"]')) && !(await fp.$('[data-pc="share"]')), 'no studio or share buttons on a shared episode');
  await fp.click('[data-pc="list"]');
  ok(/From Josh/.test(await fp.textContent('.pc-inbox')) && /This one really helped me!/.test(await fp.textContent('.pc-inbox')) && !(await fp.$('.pc-inbox .pc-new')), 'Ratio FM lists it under "From Josh" (no longer marked New once played)');
  ok(await fp.evaluate(() => document.body.scrollWidth <= window.innerWidth + 1), 'fits a phone screen');
  await fp.reload();
  await fp.waitForTimeout(4000);
  ok(!/sent you a podcast/.test(await fp.textContent('#toastStack')), 'the pop-up only comes once');
  ok(ferrs.length === 0, 'no page errors (friend) ' + ferrs.join(' | '));
  await b.close();
  fs.rmSync(tmp, { recursive: true, force: true });
})();
