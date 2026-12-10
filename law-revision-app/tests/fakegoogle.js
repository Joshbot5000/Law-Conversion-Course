#!/usr/bin/env node
// A stand-in for curl + Google's voices, for tests/studio.js (STUDIO_CURL points here). Replies after a delay that grows with
// the text, with speech-like bursts of tone. FAKE_DIR holds a request counter and a log. Misbehaves on purpose:
//  - request 2 gets Google's "Error 502 (Server Error)" HTML page; request 4 gets no reply at all (like a dropped connection);
//  - text containing "CUTSHORT" stops mid-sound unless the request ends on a [long pause] cue (i.e. on its third take);
//  - text containing "BADREQ" gets a 400 error (a real failure).
const fs = require('fs'), path = require('path');
const args = process.argv.slice(2), body = JSON.parse(fs.readFileSync(args[args.indexOf('-d') + 1].slice(1), 'utf8'));
const dir = process.env.FAKE_DIR;
// Request number: the first free req-<n> file, claimed atomically (several requests arrive at once).
let n = 1; for (;; n++) { try { fs.closeSync(fs.openSync(path.join(dir, 'req-' + n), 'wx')); break; } catch (e) { /* taken */ } }
// Two request shapes: Vertex generateContent (the 3.8 voices: notes + "TRANSCRIPT:" in one text) and Cloud TTS (the 2.5 voices).
const vertex = !!body.contents;
const text = vertex ? body.contents[0].parts[0].text.split('TRANSCRIPT:\n').pop().replace(/^[A-Za-z]+: /gm, '')
  : body.input.text || body.input.multiSpeakerMarkup.turns.map(t => t.text).join(' ');
const words = text.replace(/\[[a-z ]+\]/g, ' ').split(/\s+/).filter(Boolean).length;
const delay = (+process.env.FAKE_MS_PER_CHAR || 2) * text.length;
fs.appendFileSync(path.join(dir, 'log'), JSON.stringify({ n, t: Date.now(), vertex, url: args.find(x => /^https:/.test(x)), chars: text.length, cue: (/\[(short|medium|long) pause\]\s*$/.exec(text) || [])[1] }) + '\n');
setTimeout(() => {
  if (n === 2) { process.stdout.write('<!DOCTYPE html>\n<html lang=en>\n<title>Error 502 (Server Error)!!1</title>'); return; }
  if (n === 4) process.exit(28);
  if (/BADREQ/.test(text)) { process.stdout.write(JSON.stringify({ error: { code: 400, message: 'Invalid request' } })); return; }
  const SR = 24000, secs = Math.max(1, words / 165 * 60), short = /CUTSHORT/.test(text) && !/\[long pause\]\s*$/.test(text);
  const len = Math.round(SR * (secs + (short ? 0 : 0.6))), pcm = Buffer.alloc(len * 2);
  for (let i = 0; i < len; i++) {
    const t = i / SR, on = t < secs && (t % 0.35) < 0.26;
    pcm.writeInt16LE(on ? Math.round(9000 * Math.sin(2 * Math.PI * 180 * t)) : 0, i * 2);
  }
  const h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVE', 8); h.write('fmt ', 12); h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(SR, 24); h.writeUInt32LE(SR * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
  const wav = Buffer.concat([h, pcm]).toString('base64');
  process.stdout.write(JSON.stringify(vertex ? { candidates: [{ content: { role: 'model', parts: [{ inlineData: { mimeType: 'audio/wav', data: wav } }] }, finishReason: 'STOP' }] } : { audioContent: wav }));
}, delay);
