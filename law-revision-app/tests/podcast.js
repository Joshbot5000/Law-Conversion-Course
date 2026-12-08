// Ratio FM podcasts: one (mock) Claude request writes the show; the page records it with the real on-device voices,
// mixes in the theme, stings and crowd, encodes one MP3, plays it, and keeps it for instant replays.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const { N } = require('./seedinfo');
const T = __dirname, LIBS = path.join(T, '..', 'libs');
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const CSP = "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval' blob: https://cdnjs.cloudflare.com https://cdn.jsdelivr.net/npm/ https://unpkg.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' data: blob:; font-src 'self' data: blob: https://fonts.gstatic.com; media-src 'self' data: blob:; connect-src 'self' blob: https://fonts.googleapis.com https://fonts.gstatic.com; worker-src 'self' blob:";
if (!fs.existsSync(path.join(LIBS, 'phone-voice', 'manifest-v2.json'))) { console.log('skip: libs/phone-voice is missing (see scripts/fetch_libs.sh)'); process.exit(0); }
const OUT = process.env.PC_OUT;
let studioMp3 = null;   // served as the "studio" recording later in the test   // optional: where to save the recorded test episode
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ viewport: { width: 1360, height: 900 }, acceptDownloads: true });
  await ctx.route(/fonts\.g/, r => r.abort());
  await ctx.route(/cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net/, r => r.abort());
  await ctx.route(/cdn\.jsdelivr\.net\/npm\/(onnxruntime-web@1\.20\.1|phonemizer@1\.2\.1)\/dist\/(.+)$/, r => {
    const m = /npm\/(onnxruntime-web|phonemizer)@([\d.]+)\/dist\/(.+)$/.exec(r.request().url());
    r.fulfill({ path: path.join(LIBS, m[1] + '-' + m[2], 'dist', m[3]), contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' } });
  });
  await ctx.route(/cdn\.jsdelivr\.net\/npm\/lamejs@1\.2\.1\/lame\.min\.js$/, r => r.fulfill({ path: path.join(LIBS, 'lamejs-1.2.1', 'lame.min.js'), contentType: 'text/javascript' }));
  await ctx.route('https://app.test/**', r => {
    const u = new URL(r.request().url());
    if (u.pathname === '/app/index.html') return r.fulfill({ path: path.join(T, 'online_wrapped.html'), contentType: 'text/html', headers: { 'content-security-policy': CSP } });
    if (u.pathname.startsWith('/_blob/') && studioMp3) return r.fulfill({ body: studioMp3, contentType: 'audio/mpeg' });
    const m = /^\/app\/tts\/(.+)$/.exec(u.pathname);
    if (m && fs.existsSync(path.join(LIBS, 'phone-voice', m[1]))) return r.fulfill({ path: path.join(LIBS, 'phone-voice', m[1]), contentType: m[1].endsWith('.json') ? 'application/json' : 'application/wasm' });
    r.fulfill({ status: 404, body: '' });
  });
  await ctx.addInitScript({ path: path.join(T, 'sample_seed.js') });
  await ctx.addInitScript(() => { window.__noTts = true; window.__pcExpose = true; try { if (!sessionStorage.getItem('pcInit')) { localStorage.setItem('lawRevisionApp.v1.podcastPrefs', JSON.stringify({ studio: 'off' })); sessionStorage.setItem('pcInit', '1'); } } catch (e) {} });
  await ctx.addInitScript({ path: path.join(T, 'mockclaude.js') });
  const page = await ctx.newPage(); const errs = [], csp = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && /Content Security Policy/.test(m.text())) csp.push(m.text().slice(0, 200)); });
  await page.goto('https://app.test/app/index.html');
  await page.waitForFunction(n => document.querySelector('#statTotal').textContent === String(n), N, { timeout: 15000 });
  await page.evaluate(() => { window.__sampleDelay = 2; });
  await page.click('#pcBtn');
  ok(/No episodes yet/.test(await page.textContent('#pcBody')), 'the station opens with an empty episode list');
  await page.click('[data-pc="new"]');
  await page.selectOption('#pcTopic', 'contract|Promissory Estoppel');
  ok(/will cover/.test(await page.textContent('#pcPool')), 'lists the cards the show will cover');
  await page.click('[data-pc="len"][data-l="quick"]');
  await page.click('[data-pc="make"]');
  await page.waitForSelector('#pcCtl', { timeout: 20000 }).catch(async e => { console.log('BODY: ' + (await page.textContent('#pcBody')).slice(0, 400), errs); throw e; });
  const prompt = await page.evaluate(() => window.__mock.podcast || '');
  ok(/Tactics Board/.test(prompt) && /dave/.test(prompt) && /ACCURACY RULES/.test(prompt) && /CARDS \(id/.test(prompt), 'one request: the show format, the cast, the accuracy rules and the cards');
  const segs = await page.evaluate(() => window.__pc.cur.segs.map(s => s.kind));
  ok(/FOOTBALL ANALOGIES/.test(prompt) && /NEVER say they are made up/.test(prompt) && /V-A-R/.test(prompt) && !/checked by VAR/.test(prompt), 'the script rules: real football analogies, no "made up" announcements, V-A-R');
  const welcome = await page.evaluate(() => window.__pc.cur.segs[2].lines.map(l => (l.over ? 'over:' : '') + (l.tone || '') + l.who).join(','));
  ok(/over:jess/.test(welcome) && /upmarcus/.test(welcome), 'interruptions and delivery are kept from the script (' + welcome + ')');
  ok(segs[1] === 'ident', 'the theme and station ident follow the cold open (' + segs.join(', ') + ')');
  ok(segs.indexOf('notebook') !== -1 && segs.indexOf('notebook') < segs.indexOf('fulltime'), 'cards the script missed are added in "From the Notebook" before full time');
  ok(/to check/.test(await page.textContent('.pc-meta')), 'a case name not in the cards is flagged');
  const t0 = Date.now();
  await page.waitForFunction(() => /Recorded and saved|couldn|can.t/.test(document.querySelector('#pcRec').textContent), null, { timeout: 600000 });
  const recNote = await page.textContent('#pcRec');
  const pool = await page.evaluate(() => document.querySelectorAll ? (window.__pcPool || 0) : 0);
  console.log('   recorded in ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s');
  ok(/Recorded and saved/.test(recNote), 'the episode is recorded on the device ' + (/Recorded/.test(recNote) ? '' : recNote));
  ok(csp.length === 0, 'nothing blocked by the security policy ' + csp.join(' | '));
  const info = await page.evaluate(async () => {
    const r = window.__pc.rec, buf = await r.full.arrayBuffer();
    const ac = new AudioContext(), audio = await ac.decodeAudioData(buf.slice(0)), d = audio.getChannelData(0);
    const win = n => { let s = 0; for (let i = 0; i < n.length; i++) s += n[i] * n[i]; return Math.sqrt(s / n.length); };
    const sr = audio.sampleRate, at = (sec, len) => win(d.subarray(Math.floor(sec * sr), Math.floor((sec + len) * sr)));
    const st = []; let x = 0; r.durs.forEach(v => { st.push(x); x += v; });
    return { type: r.type, bytes: r.full.size, secs: audio.duration, est: r.durs.reduce((a, v) => a + v, 0), theme: at(st[1] + 1.2, 0.6), voice: at(st[0] + 0.5, 1.2), peak: d.reduce((m, v) => Math.max(m, Math.abs(v)), 0), segs: r.durs.length, b64: null };
  });
  console.log('   ' + info.type + ', ' + (info.bytes / 1024).toFixed(0) + ' KB, ' + info.secs.toFixed(1) + ' s (' + info.segs + ' segments), theme rms ' + info.theme.toFixed(3) + ', voice rms ' + info.voice.toFixed(3) + ', peak ' + info.peak.toFixed(2));
  ok(info.type === 'mp3' && info.bytes > 20000, 'one MP3 for the whole episode');
  ok(Math.abs(info.secs - info.est) < 2, 'its length matches the segments (chapters line up)');
  ok(info.theme > 0.02 && info.voice > 0.02 && info.peak <= 1, 'music and voices are audible and nothing clips');
  await page.click('[data-pc="save"]');
  const saved = await page.evaluate(async () => { const s = window.__mock.saved; return s && { filename: s.filename, size: s.data.size, b64: btoa(String.fromCharCode.apply(null, new Uint8Array(await s.data.arrayBuffer()).subarray(0, 4))) }; });
  ok(saved && /^Ratio FM – .+\.mp3$/.test(saved.filename) && saved.size === info.bytes, '"Save audio" hands over the MP3 (' + (saved && saved.filename) + ')');
  if (OUT) { const b64 = await page.evaluate(async () => { const u = new Uint8Array(await window.__mock.saved.data.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(s); }); fs.writeFileSync(OUT, Buffer.from(b64, 'base64')); console.log('   saved ' + OUT); }
  // Play, jump by segment, pause.
  await page.click('[data-pc="toggle"]');
  await page.waitForFunction(() => window.__pc.audio && window.__pc.audio.currentTime > 0.8, null, { timeout: 15000 });
  ok(await page.evaluate(() => document.querySelector('#pcOnAir').classList.contains('on')), 'ON AIR lights up while playing');
  await page.click('[data-pc="tab"][data-t="script"]');
  ok(await page.$$eval('#pcList .pc-line', l => l.length) > 15, 'the transcript lists every line');
  await page.click('[data-pc="tab"][data-t="chapters"]');
  await page.click('.pc-chap[data-i="4"]');
  await page.waitForTimeout(600);
  ok(await page.evaluate(() => window.__pc.seg === 4 && /LIVE/.test(document.querySelector('#pcSegNow').textContent)), 'jumping to the live cross shows LIVE from the ground');
  await page.keyboard.press('Escape');
  ok(await page.isVisible('#pcMini'), 'closing the window keeps the show playing, with a mini player');
  await page.click('#pcMini [data-pcm="toggle"]');
  ok(await page.evaluate(() => window.__pc.audio.paused), 'the mini player pauses it');
  // Reopen another time: the recording is reused from the device.
  await page.evaluate(() => { window.__pc.rec = null; });
  await page.click('#pcMini .pc-mini-t').catch(() => page.click('#pcBtn'));
  await page.click('[data-pc="list"]'); await page.click('[data-pc="open"]');
  await page.waitForFunction(() => /Recorded and saved/.test(document.querySelector('#pcRec').textContent), null, { timeout: 5000 }).then(() => ok(true, 'a saved episode is ready again at once'), () => ok(false, 'a saved episode is ready again at once'));
  // "Your Turn": the show stops at a check-in, you type an answer (30 s), it is marked against your cards, and the show plays on.
  ok(/YOUR TURN CHECK-INS/.test(prompt) && /"reveal"/.test(prompt) && /"hype": 1 = building/.test(prompt) && /Marcus in particular is ALWAYS lively/.test(prompt), 'the script asks for check-ins with answers, commentary that builds, and an always-lively Marcus');
  const qi = await page.evaluate(() => window.__pc.cur.segs.findIndex(s => s.kind === 'check'));
  const qs = await page.evaluate(i => ({ next: window.__pc.cur.segs[i + 1].kind, quiz: window.__pc.cur.segs[i].quiz, hype: window.__pc.cur.segs.find(s => s.kind === 'live').lines.map(l => l.hype || 0).join('') }), qi);
  ok(qi > 0 && qs.next === 'reveal' && qs.quiz && /shield/.test(qs.quiz.a) && qs.quiz.cards.length === 1 && /13/.test(qs.hype), 'a check-in keeps its question, model answer and cards, followed by The Answer; commentary keeps its build-up (' + qs.hype + ')');
  const playNearEnd = () => page.evaluate(i => { const st = []; let x = 0; window.__pc.rec.durs.forEach(v => { st.push(x); x += v; }); st.push(x); window.__pcPlayAt(st[i + 1] - 1.6); }, qi);
  await page.evaluate(() => { window.__pc.quizDone = {}; });
  await playNearEnd();
  await page.waitForSelector('#pcQuizA', { timeout: 10000 }).then(() => ok(true, 'at the end of the check-in an answer box appears'), () => ok(false, 'at the end of the check-in an answer box appears'));
  const t1 = await page.evaluate(() => window.__pc.audio.currentTime);
  await page.waitForTimeout(1500);
  ok(await page.evaluate(t => window.__pc.audio.paused && window.__pc.audio.currentTime === t && window.__pc.quiz.phase === 'ask', t1), 'the hosts go quiet while you answer (the show waits)');
  ok(/Check-in 1 of 1/.test(await page.textContent('#pcQuiz')) && /^(2[0-9]|30)s$/.test(await page.textContent('#pcQuizLeft')), 'it shows the question and a 30-second clock (' + await page.textContent('#pcQuizLeft') + ')');
  await page.fill('#pcQuizA', 'No, it is a shield not a sword');
  await page.click('[data-pc="quizSubmit"]');
  await page.waitForFunction(i => !window.__pc.audio.paused && window.__pc.seg === i + 1, qi, { timeout: 8000 }).then(() => ok(true, 'submitting plays on into The Answer'), () => ok(false, 'submitting plays on into The Answer'));
  await page.waitForFunction(() => /You knew it/.test(document.querySelector('#pcQuiz').textContent), null, { timeout: 8000 }).then(() => ok(true, 'Claude marks it and says how you did'), () => ok(false, 'Claude marks it and says how you did'));
  const mark = await page.evaluate(() => window.__mock.pcmark || '');
  ok(/Can promissory estoppel be used to start a claim/.test(mark) && /MODEL ANSWER: No\. It is a shield/.test(mark) && /CARD \[/.test(mark) && /judge ONLY against the model answer and the student's own revision cards/.test(mark), 'it is marked only against the model answer and your own cards');
  ok(/Model answer \(from your cards\)/.test(await page.textContent('#pcQuiz')) && /1 of 1 right/.test(await page.textContent('#pcQuiz')), 'the model answer and the running score are shown');
  // Skip, and the setting to listen straight through.
  await page.evaluate(() => { window.__pc.audio.pause(); window.__pc.quizDone = {}; });
  await playNearEnd();
  await page.waitForSelector('#pcQuizA', { timeout: 10000 });
  await page.click('[data-pc="quizSkip"]');
  await page.waitForFunction(() => !window.__pc.audio.paused && /No answer this time/.test(document.querySelector('#pcQuiz').textContent), null, { timeout: 8000 }).then(() => ok(true, 'Skip plays on and shows the model answer'), () => ok(false, 'Skip plays on and shows the model answer'));
  await page.evaluate(() => { window.__pc.audio.pause(); window.__pc.quizDone = {}; });
  await page.click('[data-pc="quizClose"]');
  await page.uncheck('#pcQuizOn');
  await playNearEnd();
  await page.waitForFunction(i => window.__pc.seg === i + 1 && !window.__pc.audio.paused, qi, { timeout: 8000 }).catch(() => {});
  const offState = await page.evaluate(i => [window.__pc.seg - i, !!window.__pc.quiz, window.__pc.quizOn, window.__pc.audio.paused, window.__pc.audio.currentTime.toFixed(2), window.__pc.pi, window.__pc.rec.durs.slice(0, i + 2).reduce((x, v) => x + v, 0).toFixed(2), window.__pc.playing].join(','), qi);
  ok(await page.evaluate(i => window.__pc.seg === i + 1 && !window.__pc.quiz && !document.querySelector('#pcQuizA'), qi), 'with "Quiz me as I listen" off, the show plays straight through (' + offState + ')');
  await page.evaluate(() => window.__pc.audio.pause());
  await page.check('#pcQuizOn');
  // The studio: new episodes are queued for Google's voices; when the studio has recorded one, the app plays that.
  studioMp3 = Buffer.from(await page.evaluate(async () => { const u = new Uint8Array(await window.__pc.rec.full.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(s); }), 'base64');
  ok(await page.$('#pcStudio [data-pc="studio"]'), 'the owner is offered "Record with studio voices"');
  await page.selectOption('#pcStudioModel', 'pro');
  await page.click('#pcStudio [data-pc="studio"]');
  await page.waitForFunction(() => window.__pc.cur.studio && window.__pc.cur.studio.status === 'queued');
  const queued = await page.evaluate(async () => { const db = await window.claude.use('db'); const d = await db.collection('podcast').doc(window.__pc.cur.id).get(); return d.data().studio; });
  ok(queued && queued.status === 'queued' && queued.model === 'pro', 'the episode is queued for the studio in the database (Google Pro)');
  ok(/Waiting for the studio/.test(await page.textContent('#pcStudio')), 'shows it\'s waiting for the studio');
  await page.evaluate(async () => {
    const p = window.__pc.cur, durs = window.__pc.rec.durs.slice(), db = await window.claude.use('db');
    await db.collection('podcast').doc(p.id).update({ studio: { status: 'ready', model: 'pro', url: '/_blob/0123456789abcdef0123456789abcdef', durs: durs, times: [], seconds: durs.reduce((a, v) => a + v, 0), at: new Date().toISOString() } });
  });
  await page.waitForFunction(() => window.__pc.rec && window.__pc.rec.studio && window.__pc.rec.done, null, { timeout: 15000 }).then(() => ok(true, 'when the studio is done, the app fetches its recording by itself'), () => ok(false, 'when the studio is done, the app fetches its recording by itself'));
  ok(/Studio voices/.test(await page.textContent('#pcStudio')) && /Re-record/.test(await page.textContent('#pcStudio')), 'shows "Studio voices (Google Pro)" with Re-record');
  await page.click('[data-pc="toggle"]');
  await page.waitForFunction(() => window.__pc.audio.currentTime > 0.5, null, { timeout: 15000 }).then(() => ok(true, 'the studio recording plays'), () => ok(false, 'the studio recording plays'));
  await page.click('[data-pc="toggle"]');
  // The phone-in: the owner calls the show; when the studio has answered, the call goes on air.
  await page.click('[data-pc="call"]');
  await page.fill('#pcCallQ', 'Hang on, can estoppel ever be used to start a claim?');
  await page.click('[data-pc="callSend"]');
  await page.waitForFunction(() => window.__pc.calls.some(c => c.status === 'queued'), null, { timeout: 5000 });
  const callDoc = await page.evaluate(async () => { const db = await window.claude.use('db'); const c = window.__pc.calls[0]; const d = await db.collection('podcall').doc(c.id).get(); return d.data(); });
  ok(callDoc && callDoc.status === 'queued' && /start a claim/.test(callDoc.question) && callDoc.podcastId, 'the call is put through to the studio with the question and the episode');
  ok(/On hold for the studio/.test(await page.textContent('#pcCall')) && /Josh from London/.test(await page.textContent('#pcCall')), 'shows "Josh from London" on hold');
  await page.evaluate(async (id) => { const db = await window.claude.use('db'); await db.collection('podcall').doc(id).update({ status: 'ready', url: '/_blob/fedcba9876543210fedcba9876543210', dur: 30, lines: [{ who: 'marcus', text: 'We have got Josh on the line from London.' }] }); }, callDoc.id);
  await page.waitForSelector('[data-pc="callPlay"]', { timeout: 8000 });
  await page.click('[data-pc="callPlay"]');
  await page.waitForFunction(() => window.__pc.callAudio && window.__pc.callAudio.currentTime > 0.3, null, { timeout: 10000 }).then(() => ok(true, 'the answered call plays on air'), () => ok(false, 'the answered call plays on air'));
  ok(/ON AIR/.test(await page.textContent('#pcCall')), 'shows the call ON AIR');
  // Owner asked: a call can be paused like the show itself (its own button, the main play/pause button, or the space bar).
  await page.click('[data-pc="callToggle"]');
  await page.waitForFunction(() => window.__pc.callAudio.paused && /PAUSED/.test(document.querySelector('#pcCall').textContent), null, { timeout: 5000 }).catch(() => {});
  console.log('   call paused:', await page.evaluate(() => [window.__pc.callAudio.paused, window.__pc.audio.paused, document.querySelector('#pcCall').textContent.slice(0, 120)].join(' | ')));
  ok(await page.evaluate(() => window.__pc.callAudio.paused && window.__pc.audio.paused) && /PAUSED/.test(await page.textContent('#pcCall')) && /Resume call/.test(await page.textContent('#pcCall')), 'Pause call pauses the call (and the show stays paused)');
  await page.click('[data-pc="callToggle"]');
  await page.waitForFunction(() => !window.__pc.callAudio.paused, null, { timeout: 5000 });
  await page.click('[data-pc="toggle"]');
  ok(await page.evaluate(() => window.__pc.callAudio.paused && window.__pc.audio.paused && window.__pc.callPlaying), 'the main play/pause button pauses the call while it is on air');
  await page.click('[data-pc="toggle"]');
  await page.waitForFunction(() => !window.__pc.callAudio.paused && window.__pc.audio.paused, null, { timeout: 5000 }).then(() => ok(true, 'and resumes the call, not the show'), () => ok(false, 'and resumes the call, not the show'));
  await page.click('[data-pc="callEnd"]');
  ok(await page.evaluate(() => !window.__pc.callPlaying && window.__pc.callAudio.paused) && /Play my call/.test(await page.textContent('#pcCall')), 'End call stops it (it can be played again)');
  await page.evaluate(() => { if (!window.__pc.audio.paused) window.__pc.audio.pause(); });
  // Delivery cues are performed by the studio voices but never read out or shown elsewhere.
  ok(await page.evaluate(() => !/\[laughing\]/.test(document.querySelector('#pcList') ? document.querySelector('#pcList').textContent : '')), 'cues like [laughing] are not shown in the transcript');
  // Storage meter, and deleting an episode frees its recording's space.
  await page.click('[data-pc="list"]');
  await page.waitForSelector('#pcStore.pc-store', { timeout: 5000 }).catch(() => {});
  ok(await page.evaluate(() => { const b = document.querySelector('#pcBody .pc-newtop [data-pc="new"]'); return !!b && b === document.querySelector('#pcBody [data-pc="new"]'); }), 'the New episode button is at the top of the episode list');
  ok(/33 MB of 1.00 GB used/.test(await page.textContent('#pcBody')) && /room for about \d+ more 20-minute episodes/.test(await page.textContent('#pcBody')), 'the episode list shows studio storage used and room left');
  page.once('dialog', d => d.accept());
  await page.click('[data-pc="delete"]');
  await page.click('.modal:not([hidden]) .btn-danger').catch(() => {});
  await page.waitForFunction(() => (window.__mock.assetDeletes || []).length > 0, null, { timeout: 5000 }).then(() => ok(true, 'deleting an episode deletes its studio recording too'), () => ok(false, 'deleting an episode deletes its studio recording too'));
  // This device: shows what's downloaded here, and clears it without touching the episodes.
  await page.evaluate(() => document.querySelector('#pcBtn') && 0);
  await page.waitForSelector('#pcDevice .btn', { timeout: 8000 }).catch(() => {});
  const dev = await page.textContent('#pcDevice').catch(() => '');
  console.log('   device: ' + dev.replace(/\s+/g, ' ').slice(0, 160));
  ok(/This device/.test(dev) && /free-voice engine/.test(dev), 'the list shows what this device keeps (episodes, free-voice engine)');
  const nEp = await page.evaluate(() => window.__pc && document.querySelectorAll('[data-pc="open"]').length);
  await page.click('[data-pc="clearDevice"]');
  await page.click('.modal:not([hidden]) .btn-danger');
  await page.waitForFunction(() => window.__pc.device && window.__pc.device.episodes === 0 && window.__pc.device.engine === 0, null, { timeout: 10000 }).then(() => ok(true, 'Clear removes the downloads from this device'), () => ok(false, 'Clear removes the downloads from this device'));
  ok(await page.evaluate(n => document.querySelectorAll('[data-pc="open"]').length === n, nEp), 'the episodes themselves are still there');
  ok(errs.length === 0, 'no page errors ' + errs.join(' | '));
  await b.close();
})();
