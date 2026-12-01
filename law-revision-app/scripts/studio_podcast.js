// Ratio FM studio: records a podcast episode with Google's Gemini dialogue voices (Cloud Text-to-Speech) and mixes it
// with the app's own sound desk (src/js_pcaudio.js, run in headless Chromium) into one MP3.
//
//   node scripts/studio_podcast.js <episode.json> <out.mp3> [--model pro|flash]
//
// episode.json is a podcast document as the app stores it ({title, segs: [{kind, title, lines: [{who, text, pause, roar}]}]}).
// Writes <out.mp3>, <out.mp3>.mp4 (the same audio as AAC in an MP4: the artifact's asset store takes video/mp4 but not MP3)
// and <out.mp3>.json ({durs, times, model, seconds, chars}) for the app's chapters and transcript.
// Google is reached with curl through this environment's proxy, which adds the login (a service account set up as a
// network secret for texttospeech.googleapis.com). Nothing here holds a key.
const fs = require('fs'), path = require('path'), os = require('os');
const { execFile } = require('child_process');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const SR = 24000;
const MODELS = { pro: 'gemini-2.5-pro-tts', flash: 'gemini-2.5-flash-tts' };
// The cast's studio voices (Gemini prebuilt voices) and how each one should sound.
const CAST = {
  jess: { name: 'Jess', voice: 'Kore', kind: 'studio' },
  marcus: { name: 'Marcus', voice: 'Puck', kind: 'studio' },
  dave: { name: 'Dave', voice: 'Algenib', kind: 'ground' },
  stuart: { name: 'Stuart', voice: 'Fenrir', kind: 'ground' },
  priya: { name: 'Priya', voice: 'Erinome', kind: 'ground' },
  caller: { name: 'Caller', voice: 'Achird', voiceF: 'Callirrhoe', kind: 'phone' }
};
const BASE = 'A British sports-radio talk show called Extra Time on Ratio FM. Everyone speaks with natural British accents. ' +
  'It must sound completely real and unscripted: relaxed, warm, quick back-and-forth, genuine reactions and laughter, natural breaths and pace. ';
const STYLE = {
  studio: 'Jess and Marcus are old friends and co-hosts having a great time in the studio: playful banter, real laughs, and clear, confident explanations.',
  ground: 'A football reporter live at a packed, noisy stadium, delivering breathless, excited match commentary into a microphone, voice rising at the big moments.',
  phone: 'A listener calling into the radio phone-in: friendly, a little nervous, talking down the phone line.'
};
const KIND_MOOD = { cold: 'Dramatic and intriguing, drawing the listener in. ', explain: 'Clear and unhurried when explaining, still warm and lively. ', case: 'Telling a story vividly, like recounting a famous match. ',
call: 'Taking a listener\'s call live: warm, attentive, then explaining clearly and patiently. ',   quickfire: 'Upbeat game-show energy. ', fulltime: 'Warm and upbeat, wrapping up. ', outro: 'Warm, cheerful sign-off. ', tactics: 'Animated, like pundits breaking down a goal on the tactics board. ' };

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > -1 ? process.argv[i + 1] : d; };

function curlJSON(url, body) {
  const f = path.join(os.tmpdir(), 'studio-' + process.pid + '-' + Math.random().toString(36).slice(2) + '.json');
  fs.writeFileSync(f, JSON.stringify(body));
  return new Promise((resolve, reject) => {
    execFile('curl', ['-s', '-m', '300', url, '-H', 'Content-Type: application/json', '-d', '@' + f], { maxBuffer: 256 * 1024 * 1024 }, (err, out) => {
      fs.unlinkSync(f);
      if (err) return reject(err);
      try { resolve(JSON.parse(out)); } catch (e) { reject(new Error('Bad reply from Google: ' + String(out).slice(0, 200))); }
    });
  });
}
// One request to Google: one or two speakers talking together. Returns 16-bit PCM at 24 kHz.
async function speak(block, model, tries = 0) {
  const sp = [...new Set(block.lines.map(l => l.who))];
  const voiceOf = w => w === 'caller' && block.callerF ? CAST.caller.voiceF : CAST[w].voice;
  const alias = w => (w === 'caller' ? (block.callerName || 'Caller') : CAST[w].name).replace(/[^A-Za-z]/g, '') || 'Caller';
  const prompt = BASE + STYLE[block.kind] + (KIND_MOOD[block.segKind] || '');
  const voice = { languageCode: 'en-GB', modelName: MODELS[model] };
  const input = { prompt };
  if (sp.length === 2) {
    voice.multiSpeakerVoiceConfig = { speakerVoiceConfigs: sp.map(w => ({ speakerAlias: alias(w), speakerId: voiceOf(w) })) };
    input.multiSpeakerMarkup = { turns: block.lines.map(l => ({ speaker: alias(l.who), text: l.text })) };
  } else {
    voice.name = voiceOf(sp[0]);
    input.text = block.lines.map(l => l.text).join(' ');
  }
  const r = await curlJSON('https://texttospeech.googleapis.com/v1/text:synthesize', { input, voice, audioConfig: { audioEncoding: 'LINEAR16', sampleRateHertz: SR } });
  if (r.error) {
    if ((r.error.code === 429 || r.error.code >= 500) && tries < 5) { await new Promise(res => setTimeout(res, 4000 * (tries + 1))); return speak(block, model, tries + 1); }
    throw new Error('Google: ' + r.error.code + ' ' + r.error.message);
  }
  const buf = Buffer.from(r.audioContent, 'base64');
  let at = 12; // skip the WAV header to the "data" chunk
  while (at < buf.length - 8 && buf.toString('ascii', at, at + 4) !== 'data') at += 8 + buf.readUInt32LE(at + 4);
  const pcm = new Int16Array(buf.buffer.slice(buf.byteOffset + at + 8, buf.byteOffset + buf.length - ((buf.length - at - 8) % 2)));
  return trim(pcm);
}
function trim(a) {
  const th = 400; let s = 0, e = a.length - 1;
  while (s < e && Math.abs(a[s]) < th) s++;
  while (e > s && Math.abs(a[e]) < th) e--;
  if (e - s < SR * 0.1) return a;
  return a.slice(Math.max(0, s - SR * 0.03), Math.min(a.length, e + SR * 0.08));
}
// A segment's lines → blocks: one request per run of lines with at most two speakers from the same place (studio / ground /
// phone), broken after a quiz pause or a crowd roar (the mixer adds those), and kept to a sensible size.
function blocks(sg) {
  const out = []; let cur = null;
  const clean = t => String(t).replace(/\s+/g, ' ').trim();
  sg.lines.forEach((l, li) => {
    const kind = CAST[l.who].kind, sp = cur ? new Set(cur.lines.map(x => x.who).concat([l.who])) : null;
    const chars = cur ? cur.lines.reduce((n, x) => n + x.text.length, 0) : 0;
    if (!cur || cur.kind !== kind || sp.size > 2 || chars + l.text.length > 2400 || cur.cut) {
      cur = { kind, segKind: sg.kind, lines: [], li: [], callerF: sg.caller && sg.caller.gender === 'f', callerName: sg.caller && sg.caller.name };
      out.push(cur);
    }
    cur.lines.push({ who: l.who, text: clean(l.text) }); cur.li.push(li);
    if (l.pause || l.roar) { cur.cut = true; cur.pause = l.pause || 0; cur.roar = !!l.roar; }
  });
  return out;
}

(async () => {
  const [inFile, outFile] = process.argv.slice(2);
  const model = arg('--model', 'pro') === 'flash' ? 'flash' : 'pro';
  if (!inFile || !outFile) { console.error('usage: node scripts/studio_podcast.js episode.json out.mp3 [--model pro|flash]'); process.exit(2); }
  const ep = JSON.parse(fs.readFileSync(inFile, 'utf8'));
  const t0 = Date.now();
  const segs = ep.segs.map(sg => ({ sg, blocks: blocks(sg) }));
  const all = []; segs.forEach(s => s.blocks.forEach(b => all.push(b)));
  const chars = all.reduce((n, b) => n + b.lines.reduce((m, l) => m + l.text.length, 0), 0);
  console.log('episode: ' + ep.title + ' | ' + ep.segs.length + ' segments, ' + all.length + ' voice requests, ' + chars + ' characters, model ' + MODELS[model]);
  // Ask Google for several blocks at once.
  let next = 0, done = 0;
  const worker = async () => { while (next < all.length) { const b = all[next++]; b.pcm = await speak(b, model); done++; process.stdout.write('\r  voices ' + done + '/' + all.length); } };
  await Promise.all([0, 1, 2, 3].map(worker));
  console.log('\n  voices made in ' + ((Date.now() - t0) / 1000).toFixed(0) + ' s');
  // Mix with the app's sound desk in a headless browser.
  const desk = fs.readFileSync(path.join(ROOT, 'src', 'js_pcaudio.js'), 'utf8'), lame = fs.readFileSync(path.join(ROOT, 'libs', 'lamejs-1.2.1', 'lame.min.js'), 'utf8');
  const b = await chromium.launch(); const page = await b.newPage();
  await page.setContent('<html><body><script>' + lame + '</script><script>(function(){"use strict";\n' + desk + '\nwindow.__desk = { pcMixSegment: pcMixSegment, pcEncode: pcEncode };})();</script></body></html>');
  const parts = [], durs = [], times = [];
  for (let i = 0; i < segs.length; i++) {
    const { sg, blocks: bl } = segs[i];
    const clips = bl.map(x => ({ who: x.lines[0].who, kind: x.kind, pause: x.pause || 0, roar: !!x.roar, b64: Buffer.from(x.pcm.buffer, x.pcm.byteOffset, x.pcm.byteLength).toString('base64'), lens: x.lines.map(l => l.text.length), li: x.li }));
    const r = await page.evaluate(async ({ sg, clips }) => {
      const cs = clips.map(c => { const bin = atob(c.b64), u = new Uint8Array(bin.length); for (let k = 0; k < bin.length; k++) u[k] = bin.charCodeAt(k); const i16 = new Int16Array(u.buffer), f = new Float32Array(i16.length); for (let k = 0; k < f.length; k++) f[k] = i16[k] / 32768; return { who: c.who, kind: c.kind, pause: c.pause, roar: c.roar, audio: f }; });
      const mix = await window.__desk.pcMixSegment(sg, cs, { seed: 1 });
      const enc = await window.__desk.pcEncode(mix.audio, 96);
      const buf = new Uint8Array(await enc.blob.arrayBuffer()); let s = ''; for (let k = 0; k < buf.length; k += 8192) s += String.fromCharCode.apply(null, buf.subarray(k, k + 8192));
      return { b64: btoa(s), dur: mix.dur, starts: mix.times, lens: cs.map(c => c.audio.length / 24000) };
    }, { sg: { kind: sg.kind, lines: sg.lines }, clips });
    parts.push(Buffer.from(r.b64, 'base64')); durs.push(r.dur);
    // Each line's start: spread through its block by length.
    const lt = new Array(sg.lines.length).fill(0);
    clips.forEach((c, k) => { const tot = c.lens.reduce((a, v) => a + v, 0) || 1; let acc = 0; c.li.forEach((li, j) => { lt[li] = Math.round((r.starts[k] + r.lens[k] * acc / tot) * 100) / 100; acc += c.lens[j]; }); });
    times.push(lt);
    process.stdout.write('\r  mixed ' + (i + 1) + '/' + segs.length);
  }
  await b.close();
  fs.writeFileSync(outFile, Buffer.concat(parts));
  await new Promise((res, rej) => execFile('ffmpeg', ['-loglevel', 'error', '-y', '-i', outFile, '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart', outFile + '.mp4'], e => e ? rej(new Error('ffmpeg: ' + e.message)) : res()));
  const seconds = durs.reduce((a, v) => a + v, 0);
  fs.writeFileSync(outFile + '.json', JSON.stringify({ model, durs, times, seconds, chars, bytes: fs.statSync(outFile + '.mp4').size, file: path.basename(outFile) + '.mp4' }));
  console.log('\n  done: ' + outFile + ' — ' + (seconds / 60).toFixed(1) + ' min, ' + (fs.statSync(outFile).size / 1048576).toFixed(1) + ' MB, in ' + ((Date.now() - t0) / 1000).toFixed(0) + ' s');
})().catch(e => { console.error('\nFAILED: ' + (e && e.message || e)); process.exit(1); });
