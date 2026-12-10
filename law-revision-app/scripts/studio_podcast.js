// Ratio FM studio: records a podcast episode with Google's Gemini dialogue voices (Cloud Text-to-Speech) and mixes it
// with the app's own sound desk (src/js_pcaudio.js, run in headless Chromium) into one MP3.
//
//   node scripts/studio_podcast.js <episode.json> <out.mp3> [--model pro|flash|pro38|flash38]   (pro38/flash38 = Google's Gemini 3.8 voices: see ENGINES)
//
// episode.json is a podcast document as the app stores it ({title, segs: [{kind, title, lines: [{who, text, pause, roar}]}]}).
// Writes <out.mp3>, <out.mp3>.mp4 (the same audio as AAC in an MP4: the artifact's asset store takes video/mp4 but not MP3)
// and <out.mp3>.json ({durs, times, model, seconds, chars}) for the app's chapters and transcript.
// Google is reached with curl through this environment's proxy, which adds the login (a service account set up as a
// network secret for texttospeech.googleapis.com, and for aiplatform.googleapis.com for the 3.8 voices). Nothing here holds a key.
const fs = require('fs'), path = require('path'), os = require('os');
const { execFile } = require('child_process');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const SR = 24000;
// GOOGLE IS RETIRING THESE VOICES: gemini-2.5-pro-tts / gemini-2.5-flash-tts stop on 15 June 2027 (and from 28 Jan 2027 are
// blocked for projects unused for 90 days, so keep the studio in use). Their replacements, the Gemini 3.8 voices (pro38 =
// gemini-3.8-flash-tts, flash38 = gemini-3.8-flash-lite-tts), are only served by Vertex AI (aiplatform.googleapis.com,
// generateContent; the environment's JWT secret covers that host since 10 Dec 2026). NOT SWITCHED YET (10 Dec 2026):
//  1. Google refuses them (403 "Access requires an eligible paid billing account") while the project is on the free trial;
//     the owner has to upgrade the billing account first.
//  2. In the one test that got through, gemini-3.8-flash-tts READ THE DIRECTOR'S NOTES ALOUD with the request below
//     (4 min of audio for a 1-min script): the prompt layout in request() must be fixed and checked (seconds of audio vs
//     words) before 'pro'/'flash' are pointed at the 3.8 voices.
const PROJECT = process.env.STUDIO_PROJECT || 'gen-lang-client-0689305156';
const ENGINES = {
  pro: { id: 'gemini-2.5-pro-tts', api: 'tts' },
  flash: { id: 'gemini-2.5-flash-tts', api: 'tts' },
  pro38: { id: 'gemini-3.8-flash-tts', api: 'vertex' },
  flash38: { id: 'gemini-3.8-flash-lite-tts', api: 'vertex' }
};
const MODELS = Object.fromEntries(Object.entries(ENGINES).map(([k, e]) => [k, e.id]));
// The cast's studio voices (Gemini prebuilt voices) and how each one should sound.
const CAST = {
  jess: { name: 'Jess', voice: 'Kore', kind: 'studio' },
  marcus: { name: 'Marcus', voice: 'Puck', kind: 'studio' },
  dave: { name: 'Dave', voice: 'Algenib', kind: 'ground' },
  stuart: { name: 'Stuart', voice: 'Fenrir', kind: 'ground' },
  priya: { name: 'Priya', voice: 'Erinome', kind: 'ground' },
  caller: { name: 'Caller', voice: 'Achird', voiceF: 'Callirrhoe', kind: 'phone' }
};
let BASE = 'A British sports-radio talk show called Extra Time on Ratio FM. Everyone speaks with natural British accents. ' +
  'It must sound completely real and unscripted: relaxed, warm, quick back-and-forth, genuine reactions and laughter, natural breaths and pace. ';
const STYLE = {
  studio: 'Jess and Marcus are old friends and co-hosts having a great time in the studio: playful banter, real laughs, and clear, confident explanations. Both are high-energy, enthusiastic presenters, bright and animated on every single line, never flat, tired or bored.',
  ground: 'A football reporter live at a packed, noisy stadium, delivering breathless, excited match commentary into a microphone, voice rising at the big moments.',
  phone: 'A listener calling into the radio phone-in: friendly, a little nervous, talking down the phone line.'
};
// Who each voice is: sent with every request so accents stay put (Google's voices aren't tied to an accent on their own).
const WHO = {
  jess: 'Jess is a woman from London in her thirties with a warm, natural British (south-east English) accent.',
  marcus: 'Marcus is a man from London in his forties with a natural British (London) accent, ALWAYS British, never American, from his first word to his last. He is a bundle of energy: enthusiastic, upbeat and excitable on EVERY line, with a big, smiling, animated voice that never drops into a flat, bored or tired tone, even when he asks a question.',
  dave: 'Dave is a gruff northern English football reporter in his fifties.',
  stuart: 'Stuart is a young, excitable English football reporter from the Midlands.',
  priya: 'Priya is a calm, sharp British football reporter from London.',
  caller: 'The caller is a British listener.'
};
const PACE = 'Everyone speaks at a natural, steady radio pace, like real presenters on BBC Radio 5 Live or talkSPORT: about 165 words a minute, the same pace all the way through, neither rushed nor slow. ';
const KIND_MOOD = { cold: 'Intriguing and punchy, drawing the listener in, at exactly the same normal radio pace as the rest of the show: no slow, drawn-out delivery and no long dramatic pauses. ', explain: 'Clear and confident when explaining, still lively and at normal radio pace. ', case: 'Telling a story vividly, like recounting a famous match, at normal radio pace. ',
call: 'Taking a listener\'s call live: warm and attentive, then explaining clearly at normal radio pace. ',   quickfire: 'Upbeat game-show energy. ', fulltime: 'Warm and upbeat, wrapping up. ', outro: 'Warm, cheerful sign-off. ', tactics: 'Animated, like pundits breaking down a goal on the tactics board. ',
  check: 'Bright and encouraging, handing over to the listener, at exactly the same brisk, normal radio pace as the rest of the show: no slow, drawn-out delivery and no dramatic pauses. ', reveal: 'Warm and lively, giving the answer with a smile, at normal radio pace. ',
  debate: 'A lively, good-natured debate: each host argues their side with conviction, then they weigh it up fairly. ', exam: 'Focused and encouraging, like a great tutor walking through how to answer, at normal radio pace. ' };
// The show's theme (the app's js_pcthemes.js): football keeps the original words; other themes change the show's name and the reporters' setting.
function applyTheme(key) {
  let T = null;
  try { T = new Function(fs.readFileSync(path.join(ROOT, 'src', 'js_pcthemes.js'), 'utf8') + '\nreturn PC_THEMES;')()[key]; } catch (e) { T = null; }
  if (!T || key === 'football') return 'football';
  BASE = BASE.replace('A British sports-radio talk show called Extra Time on Ratio FM.', 'A British radio talk show called ' + T.show + ' on Ratio FM, which explains law through the world of ' + T.name.toLowerCase() + '.');
  STYLE.ground = T.amb === 'quiet' ? 'A reporter on a live line from ' + T.place + ', hushed but thrilled, like a wildlife documentary presenter, voice rising at the big moments.'
    : 'A reporter on a live line from ' + T.place + ', with ' + T.crowd + ' in the background, delivering lively, excited live commentary into a microphone, voice rising at the big moments.';
  ['dave', 'stuart', 'priya'].forEach(w => { WHO[w] = WHO[w].replace(' football reporter', ' reporter'); });
  return key;
}

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > -1 ? process.argv[i + 1] : d; };

// Never rejects: a reply that isn't Google's JSON (a "502 Server Error" page from Google's front door, a dropped connection,
// a timeout) comes back as {error: {code, message}} so take() can wait and ask again. (Owner: one 502 used to throw away a
// whole recording, twice in a row, which is most of why an episode took 15 minutes.)
function curlJSON(url, body) {
  const f = path.join(os.tmpdir(), 'studio-' + process.pid + '-' + Math.random().toString(36).slice(2) + '.json');
  fs.writeFileSync(f, JSON.stringify(body));
  return new Promise((resolve) => {
    execFile(process.env.STUDIO_CURL || 'curl', ['-s', '-m', '300', url, '-H', 'Content-Type: application/json', '-d', '@' + f], { maxBuffer: 256 * 1024 * 1024 }, (err, out) => {
      try { fs.unlinkSync(f); } catch (x) { /* ignore */ }
      if (err) return resolve({ error: { code: 599, message: 'no reply (' + String(err.message || err).split('\n')[0].slice(0, 120) + ')' } });
      try { resolve(JSON.parse(out)); } catch (e) { const m = /Error (\d{3})/.exec(String(out)); resolve({ error: { code: m ? +m[1] : 598, message: 'not JSON: ' + String(out).replace(/\s+/g, ' ').slice(0, 120) } }); }
    });
  });
}
const sleep = ms => new Promise(res => setTimeout(res, ms));
const STATS = { hiccups: 0, backups: 0, cached: 0 };
// One request to Google: one or two speakers talking together. Returns 16-bit PCM at 24 kHz.
// Google sometimes stops a fraction of a second early and swallows the last syllable: every request ends on a pause cue, and a
// recording that still ends mid-sound is asked for again (up to twice).
// Words actually spoken (delivery cues in brackets don't count).
function pcSayWords(t) { return String(t).replace(/\[[a-z ]{2,24}\]/gi, ' ').split(/\s+/).filter(Boolean).length; }
const ENDCUE = [' [short pause]', ' [medium pause]', ' [long pause]'];
// A commentary line's intensity (hype 1-3 from the script) as a delivery cue Google performs: building, then the climax.
const hyped = l => (l.hype >= 3 ? '[shouting] ' : l.hype ? '[excited] ' : '') + l.text;
// What Google charges (Gemini-TTS, US dollars per million tokens; audio = 25 tokens a second; text ≈ 4 characters a token).
// Every answered request counts, retakes included. Check https://cloud.google.com/text-to-speech/pricing. The 3.8 voices
// (preview) cost about half until 31 Dec 2026 and double from 1 Jan 2027.
const PRICE = { pro: { in: 1.0, out: 20.0 }, flash: { in: 0.5, out: 10.0 } };
Object.assign(PRICE, Date.now() < Date.UTC(2027, 0, 1) ? { pro38: { in: 0.5, out: 9.0 }, flash38: { in: 0.5, out: 6.0 } } : { pro38: { in: 1.0, out: 18.0 }, flash38: { in: 1.0, out: 12.0 } });
const BILL = { inChars: 0, audioSecs: 0, requests: 0 };
function request(block, model, again) {
  const sp = [...new Set(block.lines.map(l => l.who))];
  const voiceOf = w => w === 'caller' && block.callerF ? CAST.caller.voiceF : CAST[w].voice;
  const alias = w => (w === 'caller' ? (block.callerName || 'Caller') : CAST[w].name).replace(/[^A-Za-z]/g, '') || 'Caller';
  const BUILD = block.lines.some(l => l.hype) ? ' Like real live commentators, the reporter\'s energy follows the action: calm when setting the scene, then, as the big moment builds, faster, louder and more breathless line by line, rising to a full-throated, near-shouting climax on the biggest moment, then settling back down. Lines marked [excited] are building; lines marked [shouting] are the climax.' : '';
  const prompt = BASE + PACE + BUILD + block.kinds.map(k => STYLE[k]).join(' ') + (block.kind === 'mixed' ? ' The host is in the studio; the other speaker is on a live line from elsewhere, and each keeps exactly the same voice, accent and energy on every turn.' : '') + ' ' + (KIND_MOOD[block.segKind] || '') + sp.map(w => WHO[w]).join(' ');
  if (ENGINES[model].api === 'vertex') {
    // Vertex generateContent: the director's notes and the script go in ONE text; the voices in speechConfig.
    const say = (l, i) => hyped(l) + (i === block.lines.length - 1 ? ENDCUE[again] : '');
    const script = sp.length === 2 ? block.lines.map((l, i) => alias(l.who) + ': ' + say(l, i)).join('\n') : block.lines.map(say).join(' ');
    const text = 'DIRECTOR\'S NOTES (how to perform it; never read these notes aloud): ' + prompt +
      '\n\nRead aloud ONLY the transcript below, word for word' + (sp.length === 2 ? ', each line in the named speaker\'s voice (do not say the speaker names)' : '') +
      '. Words in square brackets are delivery cues to perform, not words to say.\n\nTRANSCRIPT:\n' + script;
    const speechConfig = { languageCode: 'en-GB' };
    if (sp.length === 2) speechConfig.multiSpeakerVoiceConfig = { speakerVoiceConfigs: sp.map(w => ({ speaker: alias(w), voiceConfig: { prebuiltVoiceConfig: { voiceName: voiceOf(w) } } })) };
    else speechConfig.voiceConfig = { prebuiltVoiceConfig: { voiceName: voiceOf(sp[0]) } };
    return { contents: [{ role: 'user', parts: [{ text }] }], generationConfig: { responseModalities: ['AUDIO'], speechConfig } };
  }
  const voice = { languageCode: 'en-GB', modelName: MODELS[model] };
  const input = { prompt };
  if (sp.length === 2) {
    voice.multiSpeakerVoiceConfig = { speakerVoiceConfigs: sp.map(w => ({ speakerAlias: alias(w), speakerId: voiceOf(w) })) };
    input.multiSpeakerMarkup = { turns: block.lines.map((l, i) => ({ speaker: alias(l.who), text: hyped(l) + (i === block.lines.length - 1 ? ENDCUE[again] : '') })) };
  } else {
    voice.name = voiceOf(sp[0]);
    input.text = block.lines.map(hyped).join(' ') + ENDCUE[again];
  }
  return { input, voice, audioConfig: { audioEncoding: 'LINEAR16', sampleRateHertz: SR } };
}
// One take of a block. Temporary trouble (busy 429, any 5xx, no reply, a reply without audio) waits 3, 6, 12, 20, 20, 20, 20 s
// (plus a little jitter) and asks again; anything else (a bad request) is a real failure. Returns {pcm, short}.
function endpoint(model) {
  const e = ENGINES[model];
  return e.api === 'vertex' ? (process.env.STUDIO_VERTEX || 'https://aiplatform.googleapis.com') + '/v1/projects/' + PROJECT + '/locations/global/publishers/google/models/' + e.id + ':generateContent'
    : 'https://texttospeech.googleapis.com/v1/text:synthesize';
}
// The audio in either reply shape (Cloud TTS: audioContent; Vertex: the first inlineData part). Both are 24 kHz 16-bit mono WAV.
function audioOf(r) {
  if (r.audioContent) return r.audioContent;
  const parts = r.candidates && r.candidates[0] && r.candidates[0].content && r.candidates[0].content.parts || [];
  const p = parts.find(x => x.inlineData && x.inlineData.data);
  return p ? p.inlineData.data : '';
}
async function take(block, model, again) {
  const body = request(block, model, again);
  if (process.env.STUDIO_DUMP) fs.writeFileSync(path.join(process.env.STUDIO_DUMP, block.lines.length + '-' + again + '-' + Math.random().toString(36).slice(2, 6) + '.json'), JSON.stringify(body));
  let r;
  for (let tries = 0; ; tries++) {
    r = await curlJSON(endpoint(model), body);
    if (!r.error && audioOf(r)) break;
    const code = r.error ? r.error.code : 597, msg = r.error ? r.error.message : 'no audio in the reply';
    if (!(code === 429 || code >= 500) || tries >= 7) throw new Error('Google: ' + code + ' ' + msg);
    STATS.hiccups++;
    await sleep(Math.min(20000, 3000 * Math.pow(2, tries)) * (+process.env.STUDIO_WAIT_SCALE || 1) + Math.random() * 1000);
  }
  const input = body.input || body.contents;
  const buf = Buffer.from(audioOf(r), 'base64');
  BILL.requests++; BILL.inChars += JSON.stringify(input).length;
  let at = 12; // skip the WAV header to the "data" chunk
  while (at < buf.length - 8 && buf.toString('ascii', at, at + 4) !== 'data') at += 8 + buf.readUInt32LE(at + 4);
  const pcm = new Int16Array(buf.buffer.slice(buf.byteOffset + at + 8, buf.byteOffset + buf.length - ((buf.length - at - 8) % 2)));
  BILL.audioSecs += pcm.length / SR;
  return { pcm, short: cutShort(pcm) };
}
// Cut the silence Google leaves before and after the speech, judged by loudness over 10 ms windows relative to the clip's own
// peak, keeping a generous margin after the last sound: soft word endings ("s", "t", "th") must never be clipped.
function trim(a) {
  const w = Math.round(SR * 0.01), n = Math.floor(a.length / w), env = new Float32Array(n); let peak = 0;
  for (let i = 0; i < n; i++) { let sum = 0; for (let j = i * w; j < (i + 1) * w; j++) sum += a[j] * a[j]; env[i] = Math.sqrt(sum / w); if (env[i] > peak) peak = env[i]; }
  if (!peak || n < 20) return a;
  const th = Math.max(100, peak * 0.03); let s = 0, e = n - 1;
  while (s < e && env[s] < th) s++;
  while (e > s && env[e] < th) e--;
  const cut = Math.min(a.length, (e + 30) * w);
  if (process.env.STUDIO_DEBUG) { let m = 0; for (let k = cut; k < a.length; k++) m = Math.max(m, Math.abs(a[k])); console.log('\n  trim: kept ' + (cut / SR).toFixed(2) + 's of ' + (a.length / SR).toFixed(2) + 's; loudest sample cut from the end ' + (20 * Math.log10(Math.max(1, m) / 32768)).toFixed(0) + ' dBFS (speech peak ' + (20 * Math.log10(peak / 32768)).toFixed(0) + ' dB rms; last 60 ms ' + (20 * Math.log10(Math.max(1, env.slice(-6).reduce((x, v) => Math.max(x, v), 0)) / 32768)).toFixed(0) + ' dB)'); }
  return a.slice(Math.max(0, (s - 8) * w), cut);
}
// Does the recording stop while still speaking? (its last 60 ms within 26 dB of the speech level)
function cutShort(a) {
  const w = Math.round(SR * 0.01), n = Math.floor(a.length / w); if (n < 30) return false;
  let peak = 0, tail = 0;
  for (let i = 0; i < n; i++) { let sum = 0; for (let j = i * w; j < (i + 1) * w; j++) sum += a[j] * a[j]; const v = Math.sqrt(sum / w); if (v > peak) peak = v; if (i >= n - 6 && v > tail) tail = v; }
  return tail > peak * 0.05;
}
// A 25 ms fade at the very end, so even a hard stop never clicks.
function fadeOut(a) { const f = Math.min(a.length, Math.round(SR * 0.025)); const o = a.slice(); for (let k = 0; k < f; k++) o[o.length - 1 - k] = Math.round(o[o.length - 1 - k] * k / f); return o; }
// Speaking pace: words per minute of speech in a recording (pauses over 0.35 s don't count as speaking time).
function wpm(a, words) {
  const w = Math.round(SR * 0.01), n = Math.floor(a.length / w); let peak = 0; const env = new Float32Array(n);
  for (let i = 0; i < n; i++) { let sum = 0; for (let j = i * w; j < (i + 1) * w; j++) sum += a[j] * a[j]; env[i] = Math.sqrt(sum / w); if (env[i] > peak) peak = env[i]; }
  let speak = 0, quiet = 0;
  for (let i = 0; i < n; i++) { if (env[i] < peak * 0.03) { quiet++; continue; } speak += 1 + (quiet <= 35 ? quiet : 0); quiet = 0; }
  return speak ? words / (speak / 100 / 60) : 0;
}
// Too slow for radio? Speed it up just enough (up to 18%), keeping the pitch.
// Every recording is brought into the same band (155-178 words a minute), slowing fast ones as well as speeding slow ones.
// Long silences inside a recording (dramatic pauses) are shortened before the pace is measured: wpm() ignores pauses
// over 0.35 s, so a slow, pause-heavy read (the cold open) used to pass as normal pace. Any quiet run over 0.6 s keeps
// 0.2 s of its start and end (0.4 s in all); the edges of the clip are left to trim().
function squeeze(a) {
  const w = Math.round(SR * 0.01), n = Math.floor(a.length / w), env = new Float32Array(n); let peak = 0;
  for (let i = 0; i < n; i++) { let sum = 0; for (let j = i * w; j < (i + 1) * w; j++) sum += a[j] * a[j]; env[i] = Math.sqrt(sum / w); if (env[i] > peak) peak = env[i]; }
  const keep = []; let start = 0, run = 0, first = -1;
  for (let i = 0; i < n; i++) {
    if (env[i] < peak * 0.03) { run++; continue; }
    if (first < 0) first = i;
    else if (run > 60) { keep.push([start, (i - run + 20) * w]); start = (i - 20) * w; }
    run = 0;
  }
  if (!keep.length) return a;
  keep.push([start, a.length]);
  const out = new Int16Array(keep.reduce((t, k) => t + k[1] - k[0], 0)); let o = 0;
  keep.forEach(k => { out.set(a.subarray(k[0], k[1]), o); o += k[1] - k[0]; });
  return out;
}
const TARGET_WPM = 165, LOW_WPM = 155, HIGH_WPM = 178;
function pace(pcm, words) {
  pcm = squeeze(pcm);
  const now = wpm(pcm, words);
  if (!now || (now >= LOW_WPM && now <= HIGH_WPM) || words < 8) return Promise.resolve({ pcm, now, factor: 1 });
  const factor = Math.max(0.8, Math.min(1.3, TARGET_WPM / now)), id = path.join(os.tmpdir(), 'pace-' + process.pid + '-' + Math.random().toString(36).slice(2));
  fs.writeFileSync(id + '.raw', Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength));
  return new Promise((resolve) => execFile('ffmpeg', ['-loglevel', 'error', '-y', '-f', 's16le', '-ar', String(SR), '-ac', '1', '-i', id + '.raw', '-filter:a', 'atempo=' + factor.toFixed(3), '-f', 's16le', id + '.out'], (e) => {
    try { if (e) throw e; const b = fs.readFileSync(id + '.out'); resolve({ pcm: new Int16Array(b.buffer, b.byteOffset, b.length >> 1).slice(), now, factor }); }
    catch (err) { resolve({ pcm, now, factor: 1 }); }
    finally { [id + '.raw', id + '.out'].forEach(f => { try { fs.unlinkSync(f); } catch (x) { /* ignore */ } }); }
  }));
}
// A segment's lines → blocks: one request per run of lines with at most two speakers from the same place (studio / ground /
// phone), broken after a quiz pause or a crowd roar (the mixer adds those), and kept to a sensible size.
function blocks(sg) {
  const out = []; let cur = null;
  // Spoken forms: V-A-R as letters; every line ends as a finished sentence (an unfinished one makes the voice trail off).
  const clean = t => { let x = String(t).replace(/\s+/g, ' ').trim().replace(/\bV\.?-?A\.?-?R\b\.?/g, 'V-A-R'); if (!/[.!?…"'”’)]$/.test(x)) x += '.'; return x; };
  // A live cross (host + reporter) or a phone-in (host + caller) is recorded in ONE request, so each voice stays the same all the
  // way through; it is split afterwards at the hand-overs, so the reporter still gets the stadium sound. A new request only starts
  // when a third speaker joins or the block gets long.
  sg.lines.forEach((l, li) => {
    const sp = cur ? new Set(cur.lines.map(x => x.who).concat([l.who])) : null;
    const chars = cur ? cur.lines.reduce((n, x) => n + x.text.length, 0) : 0;
    if (!cur || sp.size > 2 || chars + l.text.length > 1500) {
      cur = { segKind: sg.kind, lines: [], li: [], callerF: sg.caller && sg.caller.gender === 'f', callerName: sg.caller && sg.caller.name };
      out.push(cur);
    }
    cur.lines.push({ who: l.who, text: clean(l.text), pause: l.pause || 0, roar: !!l.roar, hype: Math.max(0, Math.min(3, +l.hype || 0)) }); cur.li.push(li);
  });
  out.forEach(b => { const ks = [...new Set(b.lines.map(l => CAST[l.who].kind))]; b.kind = ks.length === 1 ? ks[0] : 'mixed'; b.kinds = ks; });
  return out;
}
// Split a recording into pieces after the given lines (hand-overs, quiz pauses, crowd roars): each cut goes in the silence nearest
// to where that line should end (judged by its share of the words). Returns [{pcm, from, to}] (line index ranges).
function splitAt(pcm, lines, cuts) {
  if (!cuts.length) return [{ pcm, from: 0, to: lines.length - 1 }];
  const w = Math.round(SR * 0.01), n = Math.floor(pcm.length / w), env = new Float32Array(n); let peak = 0;
  for (let i = 0; i < n; i++) { let sum = 0; for (let j = i * w; j < (i + 1) * w; j++) sum += pcm[j] * pcm[j]; env[i] = Math.sqrt(sum / w); if (env[i] > peak) peak = env[i]; }
  const gaps = []; let run = 0;
  for (let i = 0; i <= n; i++) { if (i < n && env[i] < peak * 0.03) { run++; continue; } if (run >= 12) gaps.push({ mid: i - run / 2, len: run }); run = 0; }
  const words = lines.map(l => pcSayWords(l.text)), tot = words.reduce((a, v) => a + v, 0) || 1;
  const at = [], used = new Set(); let last = 0;
  cuts.forEach(ci => {
    const want = n * words.slice(0, ci + 1).reduce((a, v) => a + v, 0) / tot;
    let best = null;
    gaps.forEach((g, gi) => { if (used.has(gi) || g.mid <= last) return; const score = Math.abs(g.mid - want) - Math.min(g.len, 40) * 0.5; if (!best || score < best.score) best = { gi, score, mid: g.mid }; });
    if (!best) return;
    used.add(best.gi); last = best.mid; at.push({ ci, cut: Math.round(best.mid) * w });
  });
  const out = []; let from = 0, start = 0;
  at.forEach(c => { out.push({ pcm: pcm.slice(start, c.cut), from, to: c.ci }); from = c.ci + 1; start = c.cut; });
  out.push({ pcm: pcm.slice(start), from, to: lines.length - 1 });
  return out.map(p => ({ ...p, pcm: fadeOut(trim(p.pcm)) }));
}
(async () => {
  const [inFile, outFile] = process.argv.slice(2);
  const model = ENGINES[arg('--model', 'pro')] ? arg('--model', 'pro') : 'pro';
  if (!inFile || !outFile) { console.error('usage: node scripts/studio_podcast.js episode.json out.mp3 [--model pro|flash]'); process.exit(2); }
  let ep = JSON.parse(fs.readFileSync(inFile, 'utf8'));
  if (!ep.segs && ep.data && ep.data.segs) ep = ep.data;   // a database read saved with its envelope
  const t0 = Date.now();
  const THEMES = new Function(fs.readFileSync(path.join(ROOT, 'src', 'js_pcthemes.js'), 'utf8') + '\nreturn PC_THEMES;')();
  const theme = applyTheme(ep.theme || 'football'), amb = theme === 'football' ? 'crowd' : THEMES[theme].amb, venue = (THEMES[theme] || THEMES.football).venue;
  const segs = ep.segs.map(sg => ({ sg, blocks: blocks(sg) }));
  const all = []; segs.forEach(s => s.blocks.forEach(b => all.push(b)));
  const chars = all.reduce((n, b) => n + b.lines.reduce((m, l) => m + l.text.length, 0), 0);
  console.log('episode: ' + ep.title + ' | ' + ep.segs.length + ' segments, ' + all.length + ' voice requests, ' + chars + ' characters, model ' + MODELS[model]);
  // SPEED (owner: 15-20 min was too long): Google is asked for STUDIO_WORKERS blocks at once (default 8; 429s back off and retry),
  // in running order, and each segment is mixed as soon as its own voices are in, on one of two headless pages, while Google is
  // still making the later ones. Nothing about the sound changes: the same requests, retakes, pace and mix as before.
  const desk = fs.readFileSync(path.join(ROOT, 'src', 'js_pcaudio.js'), 'utf8'), lame = fs.readFileSync(path.join(ROOT, 'libs', 'lamejs-1.2.1', 'lame.min.js'), 'utf8');
  const browserP = chromium.launch();
  all.forEach(bk => { bk.ready = new Promise(res => { bk.resolve = res; }); });
  let next = 0, done = 0, tVoices = 0, failed = null;
  // Longest requests first: they decide when the last voice arrives (mixing still goes in running order).
  const order = all.slice().sort((x, y) => y.lines.reduce((n, l) => n + l.text.length, 0) - x.lines.reduce((n, l) => n + l.text.length, 0));
  // Each block gets at most MAX_TAKES takes from Google, as before (the first, plus up to two retakes when one stops mid-word).
  // What's new is WHEN the extra takes happen. Before, a retake only started after the last take had come back cut short, so the
  // longest blocks (60-90 s each with the pro voices) could keep the whole episode waiting for three takes in a row. Now, once
  // every block has been started, idle workers start the next take of the blocks still waiting (longest first), and the first
  // good take wins. The sound is exactly the same (same requests, same "stopped mid-word" check, same limit of three takes),
  // and Google only charges for the occasional spare take near the end.
  // Finished voices are also kept on disk (STUDIO_CACHE, default /tmp/studio-cache), so running the same command again after a
  // failure only asks Google for what's missing.
  const MAX_TAKES = 3, SPARE_MIN = +process.env.STUDIO_SPARE_MIN || 700, CACHE = process.env.STUDIO_CACHE || path.join(os.tmpdir(), 'studio-cache');
  try { fs.mkdirSync(CACHE, { recursive: true }); } catch (e) { /* no cache, then */ }
  const crypto = require('crypto');
  const keyOf = bk => crypto.createHash('sha1').update('v1|' + MODELS[model] + '|' + theme + '|' + JSON.stringify(request(bk, model, 0))).digest('hex');
  all.forEach(bk => { bk.takes = 0; bk.live = 0; bk.got = false; bk.shortTake = null; bk.size = bk.lines.reduce((n, l) => n + l.text.length, 0); });
  let waiters = [];
  const changed = () => { const w = waiters; waiters = []; w.forEach(f => f()); };
  const accept = async (bk, t) => {
    bk.got = true; bk.short = t.short; bk.retakes = bk.shorts || 0;
    if (t.fresh) { try { fs.writeFileSync(path.join(CACHE, keyOf(bk) + (t.short ? '.short' : '') + '.pcm'), Buffer.from(t.pcm.buffer, t.pcm.byteOffset, t.pcm.byteLength)); } catch (e) { /* ignore */ } }
    const words = bk.lines.reduce((n, l) => n + pcSayWords(l.text), 0), pz = await pace(fadeOut(trim(t.pcm)), words);
    bk.pcm = pz.pcm; bk.wpm = Math.round(pz.now); bk.sped = pz.factor;
    done++; bk.resolve(); changed(); process.stdout.write('\r  voices ' + done + '/' + all.length);
  };
  const fromCache = bk => {
    const k = keyOf(bk);
    for (const ext of ['.pcm', '.short.pcm']) { const f = path.join(CACHE, k + ext); if (fs.existsSync(f)) { const b = fs.readFileSync(f); return { pcm: new Int16Array(b.buffer, b.byteOffset, b.length >> 1).slice(), short: ext !== '.pcm' }; } }
    return null;
  };
  // One take of a block by this worker; a take that stopped mid-word goes straight on to the next take unless another is under way.
  const run = async bk => {
    while (!bk.got && !failed && bk.takes < MAX_TAKES) {
      const again = Math.min(bk.takes, 2); bk.takes++; bk.live++;
      let t = null, err = null;
      try { t = await take(bk, model, again); t.fresh = true; } catch (e) { err = e; }
      bk.live--;
      if (bk.got) { changed(); return; }   // another take of this block won while this one was being made
      if (err) { if (bk.live) { changed(); return; } if (bk.shortTake) { await accept(bk, bk.shortTake); return; } failed = failed || err; bk.resolve(); changed(); return; }
      if (!t.short) { await accept(bk, t); return; }
      bk.shorts = (bk.shorts || 0) + 1; bk.shortTake = t;
      if (bk.takes >= MAX_TAKES) { if (!bk.live) await accept(bk, t); else changed(); return; }
      if (bk.live) { changed(); return; }   // a take is already under way: let that one decide
    }
    changed();
  };
  const pick = () => {
    while (next < order.length) { const bk = order[next++]; if (bk.got) continue; const c = fromCache(bk); if (c) { STATS.cached++; bk.takes = 1; accept(bk, c); continue; } return { bk }; }
    // Spare worker: the biggest LONG block that's still waiting, with only one take under way and takes left. Short blocks come
    // back quickly anyway, so a spare take on them would only cost money.
    const spare = all.filter(bk => !bk.got && bk.live === 1 && bk.takes < MAX_TAKES && bk.size >= SPARE_MIN).sort((x, y) => y.size - x.size)[0];
    if (spare && !process.env.STUDIO_NO_BACKUP) { STATS.backups++; return { bk: spare }; }
    return null;
  };
  const worker = async () => {
    for (;;) {
      if (failed || done >= all.length) return;
      const job = pick();
      if (job) { await run(job.bk); continue; }
      await new Promise(res => waiters.push(res));
    }
  };
  const nW = Math.max(1, Math.min(12, +process.env.STUDIO_WORKERS || 8));
  const voicesP = Promise.all(Array.from({ length: nW }, worker)).then(() => { tVoices = Date.now() - t0; all.forEach(bk => bk.resolve()); changed(); });
  const b = await browserP;
  const pages = await Promise.all([0, 1].map(async () => { const pg = await b.newPage(); await pg.setContent('<html><body><script>' + lame + '</script><script>(function(){"use strict";\n' + desk + '\nwindow.__desk = { pcMixSegment: pcMixSegment, pcEncode: pcEncode };})();</script></body></html>'); return pg; }));
  const parts = new Array(segs.length), durs = new Array(segs.length), times = new Array(segs.length);
  let nextSeg = 0, mixed = 0;
  const mixOne = async (page, i) => {
    const { sg, blocks: bl } = segs[i];
    await Promise.all(bl.map(x => x.ready));
    if (failed) throw failed;
    const clips = [];
    bl.forEach(x => {
      const cuts = []; x.lines.forEach((l, k) => { if (k < x.lines.length - 1 && (l.pause || l.roar || CAST[l.who].kind !== CAST[x.lines[k + 1].who].kind)) cuts.push(k); });
      const pieces = splitAt(x.pcm, x.lines, cuts);
      if (process.env.STUDIO_DEBUG && cuts.length) console.log('\n  ' + sg.kind + ': one recording for ' + [...new Set(x.lines.map(l => l.who))].join(' + ') + ', split into ' + pieces.length + ' pieces (' + pieces.map(p => (p.pcm.length / SR).toFixed(1) + 's ' + x.lines[p.from].who).join(', ') + ')');
      pieces.forEach(pc => {
        const ls = x.lines.slice(pc.from, pc.to + 1), lst = ls[ls.length - 1];
        // Where each building line sits in this piece (by its share of the words), so the crowd swells under it.
        const tot = ls.reduce((n, l) => n + pcSayWords(l.text), 0) || 1; let acc = 0; const hypes = [];
        ls.forEach(l => { const w = pcSayWords(l.text); if (l.hype) hypes.push([acc / tot, (acc + w) / tot, l.hype]); acc += w; });
        clips.push({ who: ls[0].who, kind: CAST[ls[0].who].kind, pause: lst.pause || 0, roar: !!lst.roar, hypes, b64: Buffer.from(pc.pcm.buffer, pc.pcm.byteOffset, pc.pcm.byteLength).toString('base64'), lens: ls.map(l => l.text.length), li: x.li.slice(pc.from, pc.to + 1) });
      });
    });
    const r = await page.evaluate(async ({ sg, clips }) => {
      const cs = clips.map(c => { const bin = atob(c.b64), u = new Uint8Array(bin.length); for (let k = 0; k < bin.length; k++) u[k] = bin.charCodeAt(k); const i16 = new Int16Array(u.buffer), f = new Float32Array(i16.length); for (let k = 0; k < f.length; k++) f[k] = i16[k] / 32768; return { who: c.who, kind: c.kind, pause: c.pause, roar: c.roar, hypes: c.hypes, audio: f }; });
      const mix = await window.__desk.pcMixSegment(sg, cs, { seed: 1 });
      const enc = await window.__desk.pcEncode(mix.audio, 96);
      const buf = new Uint8Array(await enc.blob.arrayBuffer()); let s = ''; for (let k = 0; k < buf.length; k += 8192) s += String.fromCharCode.apply(null, buf.subarray(k, k + 8192));
      return { b64: btoa(s), dur: mix.dur, starts: mix.times, lens: cs.map(c => c.audio.length / 24000) };
    }, { sg: { kind: sg.kind, lines: sg.lines, amb, venue }, clips });
    parts[i] = Buffer.from(r.b64, 'base64'); durs[i] = r.dur;
    // Each line's start: spread through its block by length.
    const lt = new Array(sg.lines.length).fill(0);
    clips.forEach((c, k) => { const tot = c.lens.reduce((a, v) => a + v, 0) || 1; let acc = 0; c.li.forEach((li, j) => { lt[li] = Math.round((r.starts[k] + r.lens[k] * acc / tot) * 100) / 100; acc += c.lens[j]; }); });
    times[i] = lt;
    mixed++;
  };
  const mixer = async page => { while (nextSeg < segs.length) { const i = nextSeg++; await mixOne(page, i); } };
  try { await Promise.all([voicesP, ...pages.map(mixer)]); } finally { await b.close(); }
  if (failed) throw failed;
  const retakes = all.reduce((n, bk) => n + (bk.retakes || 0), 0), stillShort = all.filter(bk => bk.short).length;
  const sped = all.filter(bk => bk.sped !== 1);
  console.log('\n  pace (words a minute): ' + all.map(bk => bk.wpm + (bk.sped !== 1 ? '→' + Math.round(bk.wpm * bk.sped) : '')).join(', ') + (sped.length ? ' (' + sped.length + ' evened out)' : ''));
  console.log('  voices made in ' + (tVoices / 1000).toFixed(0) + ' s with ' + nW + ' at once' + (retakes ? ' (' + retakes + ' retaken because they stopped mid-word)' : '') + (STATS.backups ? '; ' + STATS.backups + ' spare takes of long blocks started early' : '') + (stillShort ? '; ' + stillShort + ' still end abruptly' : '') + (STATS.hiccups ? '; ' + STATS.hiccups + ' Google hiccups (busy/5xx) waited out' : '') + (STATS.cached ? '; ' + STATS.cached + ' voices reused (already recorded)' : '') + '; all ' + mixed + ' segments mixed by ' + ((Date.now() - t0) / 1000).toFixed(0) + ' s');
  fs.writeFileSync(outFile, Buffer.concat(parts));
  await new Promise((res, rej) => execFile('ffmpeg', ['-loglevel', 'error', '-y', '-i', outFile, '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart', outFile + '.mp4'], e => e ? rej(new Error('ffmpeg: ' + e.message)) : res()));
  const seconds = durs.reduce((a, v) => a + v, 0);
  const pr = PRICE[model], costUsd = Math.round(((BILL.inChars / 4) * pr.in + BILL.audioSecs * 25 * pr.out) / 1e6 * 10000) / 10000;
  console.log('\n  Google cost (estimate): $' + costUsd.toFixed(3) + ' — ' + BILL.requests + ' requests, ' + Math.round(BILL.audioSecs) + ' s of audio');
  fs.writeFileSync(outFile + '.json', JSON.stringify({ model, durs, times, seconds, chars, costUsd, audioSecs: Math.round(BILL.audioSecs), requests: BILL.requests, bytes: fs.statSync(outFile + '.mp4').size, file: path.basename(outFile) + '.mp4' }));
  console.log('\n  done: ' + outFile + ' — ' + (seconds / 60).toFixed(1) + ' min, ' + (fs.statSync(outFile).size / 1048576).toFixed(1) + ' MB, in ' + ((Date.now() - t0) / 1000).toFixed(0) + ' s');
})().catch(e => { console.error('\nFAILED: ' + (e && e.message || e)); process.exit(1); });
