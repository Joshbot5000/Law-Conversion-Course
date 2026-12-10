// The studio recorder (scripts/studio_podcast.js) against a stand-in for Google (tests/fakegoogle.js): no Google account used.
// Checks it rides out Google hiccups, starts spare takes early near the end, keeps the three-take limit, reuses finished voices
// on a rerun, and still fails cleanly on a real error.
const fs = require('fs'), path = require('path'), os = require('os');
const { execFile } = require('child_process');
const ROOT = path.join(__dirname, '..');
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'studiotest-'));
const say = n => Array.from({ length: n }, (_, i) => 'The occupier owes the visitor the common duty of care under section two, point ' + i + '.').join(' ');
const ep = big => ({
  title: 'Test episode', theme: 'football',
  segs: [
    { kind: 'cold', title: 'Cold open', lines: [{ who: 'jess', text: 'Welcome to the show!' }, { who: 'marcus', text: 'Great to be here, Jess.' }] },
    { kind: 'teach', title: 'Long one', lines: [{ who: 'jess', text: say(9) + ' ' + big }, { who: 'marcus', text: say(6) }] },
    ...Array.from({ length: 8 }, (_, i) => ({ kind: 'teach', title: 'Part ' + i, lines: [{ who: 'marcus', text: say(2 + (i % 3)) }, { who: 'jess', text: say(2) }] })),
    { kind: 'outro', title: 'Full time', lines: [{ who: 'marcus', text: 'That is full time!' }, { who: 'jess', text: 'See you next week.' }] }
  ]
});
const rec = (name, episode, env, model) => new Promise(res => {
  const dir = path.join(tmp, name); fs.mkdirSync(dir);
  fs.writeFileSync(path.join(dir, 'ep.json'), JSON.stringify(episode));
  const t = Date.now();
  execFile('node', [path.join(ROOT, 'scripts', 'studio_podcast.js'), path.join(dir, 'ep.json'), path.join(dir, 'out.mp3'), '--model', model || 'pro'],
    { env: Object.assign({}, process.env, { STUDIO_CURL: path.join(__dirname, 'fakegoogle.js'), FAKE_DIR: dir, STUDIO_CACHE: path.join(tmp, 'cache-' + name), STUDIO_WAIT_SCALE: '0.05' }, env), timeout: 300000 },
    (err, out, errOut) => {
      const log = fs.existsSync(path.join(dir, 'log')) ? fs.readFileSync(path.join(dir, 'log'), 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse) : [];
      res({ code: err ? err.code : 0, out: String(out) + String(errOut), secs: (Date.now() - t) / 1000, log, dir });
    });
});
(async () => {
  // 1. The episode records although Google sends a 502 page and drops a connection, and one long block stops mid-word twice.
  const a = await rec('a', ep('CUTSHORT'), { FAKE_MS_PER_CHAR: '3' });
  ok(a.code === 0 && fs.existsSync(path.join(a.dir, 'out.mp3.mp4')) && JSON.parse(fs.readFileSync(path.join(a.dir, 'out.mp3.json'), 'utf8')).durs.length === 11, 'the episode is recorded despite a 502 page and a dropped connection (' + a.secs.toFixed(0) + ' s)');
  ok(/2 Google hiccups \(busy\/5xx\) waited out/.test(a.out), 'both hiccups were waited out and asked again: ' + (/voices made in[^\n]*/.exec(a.out) || [''])[0]);
  const long = a.log.filter(r => r.chars > 1000);
  ok(long.length === 3 && long.map(r => r.cue).sort().join() === 'long,medium,short', 'the long block that stopped mid-word got exactly three takes, as before (' + long.map(r => r.cue).join(', ') + ')');
  const firstEnd = long[0].t + 3 * long[0].chars;
  ok(long.slice(1).some(r => r.t < firstEnd), 'a spare worker started the next take before the first had come back');
  ok(/2 retaken because they stopped mid-word/.test(a.out) && a.log.length === 10 + 2 + 2, 'no take was wasted: 10 different blocks (2 test parts are word-for-word the same, so one is reused) + the 2 retakes the long block needed + the 2 hiccups = ' + a.log.length + ' requests');
  // 2. The same episode without spare takes (the old way) is slower.
  const b = await rec('b', ep('CUTSHORT'), { FAKE_MS_PER_CHAR: '3', STUDIO_NO_BACKUP: '1' });
  const va = +(/voices made in (\d+) s/.exec(a.out) || [])[1], vb = +(/voices made in (\d+) s/.exec(b.out) || [])[1];
  ok(b.code === 0 && va < vb, 'voices done in ' + va + ' s with spare takes vs ' + vb + ' s one after another');
  // 3. Running it again reuses every finished voice: no new Google requests.
  const a2 = await rec('a2', ep('CUTSHORT'), { STUDIO_CACHE: path.join(tmp, 'cache-a') });
  ok(a2.code === 0 && a2.log.length === 0 && /11 voices reused/.test(a2.out), 'a rerun reuses the finished voices (' + a2.log.length + ' new requests; ' + (/\d+ voices reused/.exec(a2.out) || ['none'])[0] + ')');
  ok(a.log.length && a.log.every(r => !r.vertex && /texttospeech\.googleapis\.com\/v1\/text:synthesize$/.test(r.url)), 'the studio still uses the 2.5 voices until the 3.8 ones are switched on');
  // 3b. The Gemini 3.8 route (Vertex AI) records too: same retries, retakes and mixing, Vertex's reply shape.
  const v = await rec('v', ep('CUTSHORT'), { FAKE_MS_PER_CHAR: '1' }, 'pro38');
  ok(v.code === 0 && v.log.length && v.log.every(r => r.vertex && /aiplatform\.googleapis\.com\/v1\/projects\/[^/]+\/locations\/global\/publishers\/google\/models\/gemini-3\.8-flash-tts:generateContent$/.test(r.url)) && JSON.parse(fs.readFileSync(path.join(v.dir, 'out.mp3.json'), 'utf8')).durs.length === 11, 'the Gemini 3.8 route (Vertex AI) records the episode too');
  // 4. A real error (a bad request) still fails cleanly, with Google's reason.
  const c = await rec('c', ep('BADREQ'), {});
  ok(c.code === 1 && /FAILED: Google: 400 Invalid request/.test(c.out), 'a real error still stops with Google\'s reason');
  fs.rmSync(tmp, { recursive: true, force: true });
})();
