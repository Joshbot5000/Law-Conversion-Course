#!/usr/bin/env node
/*
 * Interview Trainer for Mac: runs the app on this computer and connects it to
 * your Claude subscription through Claude Code (no API key).
 *
 * - Serves the app at http://127.0.0.1:47321 (always the same address, so your
 *   saved progress is found every time).
 * - Opens it in its own Chrome (or Edge) window. Those browsers can turn your
 *   speech into text and use the camera.
 * - /api/claude runs Claude Code in "print" mode for each AI step, signed in
 *   with your Claude account. Every call is locked down: no tools (only web
 *   search, for fact checks), none of your MCP servers, settings, hooks or
 *   CLAUDE.md files, an empty temporary folder, and nothing saved.
 *
 * - Keeps a backup of your progress in ~/InterviewTrainer/backup.json, so
 *   clearing the browser cannot lose it, and restores it when needed.
 * - Reads your history from Law Interview Trainer 2 (~/LawInterviewTrainer),
 *   read-only, so the app can bring it in, and plays its recordings.
 *
 * Only this computer can reach it, and only the app's own page can use the
 * Claude connection: other websites and other addresses are refused.
 * No dependencies beyond Node.js. Stop it with Ctrl+C or by closing the window.
 */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn, execFile } = require('child_process');

const PORT = Number(process.env.IT_PORT) || 47321;
const HOST = '127.0.0.1';
const ORIGINS = ['http://127.0.0.1:' + PORT, 'http://localhost:' + PORT];
const APP_DIR = path.join(__dirname, 'app');
const VERSION = '2026.12.18';
const CLAUDE_TIMEOUT_MS = 240000;
const MAX_PARALLEL = 3;
const MAX_BODY = 2 * 1024 * 1024;
const MAX_BACKUP = 16 * 1024 * 1024;
const DATA_DIR = process.env.IT_DATA_DIR || path.join(os.homedir(), 'InterviewTrainer');
const BACKUP_FILE = path.join(DATA_DIR, 'backup.json');
const LEGACY_DIR = process.env.LIT_DATA_DIR || path.join(os.homedir(), 'LawInterviewTrainer');
const LEGACY_REC = /^[A-Za-z0-9_-]{1,80}\.(webm|mp4)$/;

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json',
  '.webm': 'video/webm', '.mp4': 'video/mp4', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8'
};

/* ---------------- finding Claude Code ---------------- */
let claudePath = null;
function candidates() {
  const home = os.homedir();
  const list = [];
  if (process.env.CLAUDE_PATH) list.push(process.env.CLAUDE_PATH);
  (process.env.PATH || '').split(path.delimiter).filter(Boolean).forEach(d => list.push(path.join(d, process.platform === 'win32' ? 'claude.exe' : 'claude')));
  list.push(path.join(home, '.local', 'bin', 'claude'), path.join(home, '.claude', 'local', 'claude'), '/opt/homebrew/bin/claude', '/usr/local/bin/claude', path.join(home, '.npm-global', 'bin', 'claude'));
  return list;
}
function findClaude() {
  if (claudePath && fs.existsSync(claudePath)) return claudePath;
  claudePath = candidates().find(p => { try { fs.accessSync(p, fs.constants.X_OK); return fs.statSync(p).isFile(); } catch (e) { return false; } }) || null;
  return claudePath;
}

function run(file, args, timeout) {
  return new Promise(resolve => {
    execFile(file, args, { timeout: timeout || 20000, cwd: os.tmpdir(), maxBuffer: 4 * 1024 * 1024 }, (err, stdout, stderr) => resolve({ err, stdout: String(stdout || ''), stderr: String(stderr || '') }));
  });
}

async function claudeStatus() {
  const bin = findClaude();
  if (!bin) return { installed: false, loggedIn: false };
  const v = await run(bin, ['--version'], 20000);
  if (v.err) return { installed: false, loggedIn: false, error: 'Claude Code was found but would not start.' };
  const a = await run(bin, ['auth', 'status', '--json'], 20000);
  let auth = {};
  try { auth = JSON.parse(a.stdout); } catch (e) { /* older versions print text */ }
  const loggedIn = auth.loggedIn === true || (/logged in/i.test(a.stdout) && !/not logged in/i.test(a.stdout));
  return { installed: true, loggedIn, version: v.stdout.trim().split('\n')[0], authMethod: auth.authMethod || null, subscription: auth.subscriptionType || null, apiKeyInUse: auth.authMethod === 'api_key' };
}

/* ---------------- one locked-down Claude Code call ---------------- */
let running = 0;
const waiting = [];
function slot() { return new Promise(r => { if (running < MAX_PARALLEL) { running++; r(); } else waiting.push(r); }); }
function release() { const n = waiting.shift(); if (n) n(); else running--; }

const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'];
const MODEL_RE = /^[a-z0-9][a-z0-9.\-[\]]{1,60}$/i;

async function claudeCall(req) {
  const bin = findClaude();
  if (!bin) return { ok: false, code: 'not-installed', error: 'Claude Code is not installed on this Mac.' };
  const system = String(req.system || '');
  const prompt = String(req.prompt || '');
  if (!prompt) return { ok: false, code: 'bad-request', error: 'Empty prompt.' };
  await slot();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'interview-trainer-'));
  try {
    const sysFile = path.join(dir, 'system.txt');
    fs.writeFileSync(sysFile, system);
    const args = ['-p', '--output-format', 'json', '--no-session-persistence', '--strict-mcp-config', '--disable-slash-commands', '--setting-sources', '', '--permission-mode', 'dontAsk', '--system-prompt-file', sysFile];
    if (req.webSearch) args.push('--tools', 'WebSearch', '--allowedTools', 'WebSearch');
    else args.push('--tools', '');
    if (req.schema) args.push('--json-schema', JSON.stringify(req.schema));
    if (EFFORTS.includes(req.effort)) args.push('--effort', req.effort);
    if (req.model && req.model !== 'default' && MODEL_RE.test(req.model)) args.push('--model', req.model);
    const env = Object.assign({}, process.env);
    delete env.ANTHROPIC_API_KEY; // use the Claude account sign-in, never a stray API key
    const out = await new Promise(resolve => {
      const child = spawn(bin, args, { cwd: dir, env, stdio: ['pipe', 'pipe', 'pipe'] });
      let stdout = '', stderr = '';
      const timer = setTimeout(() => { child.kill('SIGTERM'); setTimeout(() => child.kill('SIGKILL'), 2000); resolve({ timeout: true }); }, Number(req.timeoutMs) > 0 ? Math.min(Number(req.timeoutMs), CLAUDE_TIMEOUT_MS) : CLAUDE_TIMEOUT_MS);
      child.stdout.on('data', d => { stdout += d; });
      child.stderr.on('data', d => { stderr += d; });
      child.on('error', e => { clearTimeout(timer); resolve({ spawnError: e }); });
      child.on('close', codeNum => { clearTimeout(timer); resolve({ stdout, stderr, codeNum }); });
      child.stdin.on('error', () => {});
      child.stdin.end(prompt);
    });
    if (out.timeout) return { ok: false, code: 'timeout', error: 'Claude took too long to reply.' };
    if (out.spawnError) return { ok: false, code: 'not-installed', error: 'Claude Code could not be started: ' + out.spawnError.message };
    let res = null;
    const lines = String(out.stdout).trim().split('\n');
    for (let i = lines.length - 1; i >= 0 && !res; i--) { try { res = JSON.parse(lines[i]); } catch (e) { /* keep looking */ } }
    if (!res) {
      const msg = (out.stderr || out.stdout || '').trim().slice(0, 400);
      return { ok: false, code: classify(msg), error: friendly(msg) };
    }
    if (res.is_error || res.subtype !== 'success') {
      const msg = String(res.result || res.subtype || 'Claude Code reported an error.');
      return { ok: false, code: classify(msg, res.api_error_status), error: friendly(msg) };
    }
    return { ok: true, text: typeof res.result === 'string' ? res.result : '', structured: res.structured_output === undefined ? null : res.structured_output, usage: res.usage || null, model: Object.keys(res.modelUsage || {})[0] || null, turns: res.num_turns || 1 };
  } finally {
    release();
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* ignore */ }
  }
}

function classify(msg, status) {
  const m = String(msg).toLowerCase();
  if (/not logged in|please run \/login|login required|invalid api key|authentication|oauth/.test(m) || status === 401) return 'not-logged-in';
  if (/usage limit|rate limit|limit reached|too many requests|resets at|out of extra usage/.test(m) || status === 429) return 'rate';
  if (/model .*not|invalid model|not available on your plan|does not have access/.test(m) || status === 404) return 'model';
  if (/overloaded|529|500|internal server/.test(m)) return 'busy';
  if (/enotfound|econnrefused|network|fetch failed|getaddrinfo/.test(m)) return 'offline';
  return 'claude-error';
}
function friendly(msg) {
  const code = classify(msg);
  const tail = String(msg).replace(/\s+/g, ' ').trim().slice(0, 240);
  return {
    'not-logged-in': 'Claude Code is not signed in. Open Terminal, type claude, and sign in with your Claude account.',
    rate: 'You have reached your Claude plan\'s usage limit for now. ' + tail,
    model: 'That model is not available on your Claude plan. In Settings, choose "Your plan\'s default model". (' + tail + ')',
    busy: 'Claude is busy at the moment. Try again shortly.',
    offline: 'Claude could not be reached. Check your internet connection.'
  }[code] || ('Claude Code reported a problem: ' + tail);
}

/* ---------------- HTTP ---------------- */
function send(res, status, body, type) {
  res.writeHead(status, { 'Content-Type': type || 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

function hostOk(req) { return ORIGINS.some(o => o.replace('http://', '') === req.headers.host); }

function serveStatic(req, res) {
  let p;
  try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch (e) { return send(res, 400, 'Bad request', 'text/plain'); }
  if (p.endsWith('/')) p += 'index.html';
  const file = path.normalize(path.join(APP_DIR, p));
  if (file !== APP_DIR && !file.startsWith(APP_DIR + path.sep)) return send(res, 403, 'Forbidden', 'text/plain');
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return send(res, 404, 'Not found', 'text/plain');
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' });
    fs.createReadStream(file).pipe(res);
  });
}

/* A file, with byte ranges so videos can be scrubbed. */
function serveRanged(req, res, file) {
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return send(res, 404, 'Not found', 'text/plain');
    const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
    const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    if (m && (m[1] || m[2])) {
      let start = m[1] ? parseInt(m[1], 10) : st.size - parseInt(m[2], 10);
      let end = m[1] && m[2] ? parseInt(m[2], 10) : st.size - 1;
      if (isNaN(start) || start < 0) start = 0;
      if (end >= st.size) end = st.size - 1;
      if (start > end) { res.writeHead(416, { 'Content-Range': 'bytes */' + st.size }); return res.end(); }
      res.writeHead(206, { 'Content-Type': type, 'Content-Range': 'bytes ' + start + '-' + end + '/' + st.size, 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1, 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' });
      return fs.createReadStream(file, { start, end }).pipe(res);
    }
    res.writeHead(200, { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Content-Length': st.size, 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' });
    fs.createReadStream(file).pipe(res);
  });
}

function readJsonFile(file) {
  for (const f of [file, file + '.bak']) {
    try { return { data: JSON.parse(fs.readFileSync(f, 'utf8')), mtime: fs.statSync(f).mtimeMs }; } catch (e) { /* try the next */ }
  }
  return null;
}

function writeBackup(text) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = BACKUP_FILE + '.tmp';
  fs.writeFileSync(tmp, text);
  if (fs.existsSync(BACKUP_FILE)) {
    try { fs.copyFileSync(BACKUP_FILE, BACKUP_FILE + '.bak'); } catch (e) { /* ignore */ }
    // One dated copy a day, the last 14 kept, so nothing can be lost by a bad save.
    try {
      const dir = path.join(DATA_DIR, 'daily');
      fs.mkdirSync(dir, { recursive: true });
      const day = path.join(dir, 'backup-' + new Date().toISOString().slice(0, 10) + '.json');
      if (!fs.existsSync(day)) fs.copyFileSync(BACKUP_FILE, day);
      fs.readdirSync(dir).filter(f => /^backup-\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort().slice(0, -14).forEach(f => fs.unlinkSync(path.join(dir, f)));
    } catch (e) { /* ignore */ }
  }
  fs.renameSync(tmp, BACKUP_FILE);
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > (limit || MAX_BODY)) { reject(new Error('too large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  // Refuse anything not addressed to this app (protects against DNS rebinding).
  if (!hostOk(req)) return send(res, 403, { ok: false, error: 'Wrong address.' });
  const url = req.url.split('?')[0];
  if (url === '/api/health') return send(res, 200, { app: 'interview-trainer-desktop', version: VERSION });
  if (url.startsWith('/legacy-recordings/') && (req.method === 'GET' || req.method === 'HEAD')) {
    let name = '';
    try { name = decodeURIComponent(url.slice('/legacy-recordings/'.length)); } catch (e) { /* bad name */ }
    if (!LEGACY_REC.test(name)) return send(res, 404, 'Not found', 'text/plain');
    return serveRanged(req, res, path.join(LEGACY_DIR, 'recordings', name));
  }
  if (url.startsWith('/api/')) {
    // Only the app's own page may use Claude: browsers always send Origin on these
    // requests, and the custom header forces other sites through a preflight we never allow.
    const origin = req.headers.origin;
    if (req.method === 'OPTIONS') return send(res, 403, { ok: false });
    if ((origin && !ORIGINS.includes(origin)) || req.headers['x-interview-trainer'] !== '1') return send(res, 403, { ok: false, error: 'Not allowed.' });
    if (url === '/api/claude/status' && req.method === 'GET') return send(res, 200, await claudeStatus());
    if (url === '/api/legacy' && req.method === 'GET') {
      const r = readJsonFile(path.join(LEGACY_DIR, 'progress.json'));
      return send(res, 200, r && r.data && Array.isArray(r.data.sessions) ? { found: true, store: r.data, folder: LEGACY_DIR } : { found: false });
    }
    if (url === '/api/backup' && req.method === 'GET') {
      const r = readJsonFile(BACKUP_FILE);
      return send(res, 200, r && r.data ? { found: true, data: r.data, savedAt: r.mtime, folder: DATA_DIR } : { found: false, folder: DATA_DIR });
    }
    if (url === '/api/backup' && req.method === 'PUT') {
      if (!/^application\/json/.test(req.headers['content-type'] || '')) return send(res, 415, { ok: false, error: 'JSON only.' });
      let text;
      try { text = await readBody(req, MAX_BACKUP); const d = JSON.parse(text); if (!d || !Array.isArray(d.sessions)) throw new Error('bad'); }
      catch (e) { return send(res, 400, { ok: false, error: 'Bad backup.' }); }
      try { writeBackup(text); return send(res, 200, { ok: true }); }
      catch (e) { return send(res, 500, { ok: false, error: 'Could not write the backup: ' + e.message }); }
    }
    if (url === '/api/claude' && req.method === 'POST') {
      if (!/^application\/json/.test(req.headers['content-type'] || '')) return send(res, 415, { ok: false, error: 'JSON only.' });
      let body;
      try { body = JSON.parse(await readBody(req)); } catch (e) { return send(res, 400, { ok: false, code: 'bad-request', error: 'Bad request.' }); }
      let aborted = false;
      req.on('close', () => { aborted = true; });
      const out = await claudeCall(body || {});
      if (!aborted) send(res, 200, out);
      return;
    }
    return send(res, 404, { ok: false, error: 'Unknown endpoint.' });
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed', 'text/plain');
  serveStatic(req, res);
});

/* ---------------- opening the window ---------------- */
function openWindow(url) {
  if (process.env.IT_NO_BROWSER) return;
  const p = process.platform;
  const exists = f => { try { return fs.existsSync(f); } catch (e) { return false; } };
  if (p === 'darwin') {
    const apps = [['Google Chrome', '/Applications/Google Chrome.app'], ['Microsoft Edge', '/Applications/Microsoft Edge.app'], ['Brave Browser', '/Applications/Brave Browser.app']];
    const found = apps.find(([, a]) => exists(a) || exists(path.join(os.homedir(), a)));
    if (found) { spawn('open', ['-na', found[0], '--args', '--app=' + url], { stdio: 'ignore', detached: true }).unref(); return; }
    console.log('  Chrome or Edge was not found, so the app opens in your default browser.');
    console.log('  Install Google Chrome for speech-to-text: https://www.google.com/chrome/');
    spawn('open', [url], { stdio: 'ignore', detached: true }).unref();
  } else if (p === 'win32') {
    spawn('cmd', ['/c', 'start', '', url], { stdio: 'ignore', detached: true }).unref();
  } else {
    spawn('xdg-open', [url], { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
  }
}

function alreadyRunning() {
  return new Promise(resolve => {
    const r = http.get({ host: HOST, port: PORT, path: '/api/health', headers: { host: HOST + ':' + PORT }, timeout: 2000 }, res => {
      let d = ''; res.on('data', c => { d += c; }); res.on('end', () => { try { resolve(JSON.parse(d).app === 'interview-trainer-desktop'); } catch (e) { resolve(false); } });
    });
    r.on('error', () => resolve(false));
    r.on('timeout', () => { r.destroy(); resolve(false); });
  });
}

const URL_ = 'http://' + HOST + ':' + PORT + '/';
server.on('error', async e => {
  if (e.code === 'EADDRINUSE') {
    if (await alreadyRunning()) {
      console.log('\n  The Interview Trainer is already running. Opening it.\n');
      openWindow(URL_);
      process.exit(0);
    }
    console.log('\n  Another program is using port ' + PORT + '. Close it, or set IT_PORT to a different number.\n');
    process.exit(1);
  }
  console.error(e);
  process.exit(1);
});

server.listen(PORT, HOST, async () => {
  console.log('');
  console.log('  Interview Trainer is running at ' + URL_);
  const st = await claudeStatus();
  if (!st.installed) console.log('  Claude Code was not found: open the app\'s Settings page for the two-step setup.');
  else if (!st.loggedIn) console.log('  Claude Code is installed but not signed in: in Terminal, type claude and sign in.');
  else console.log('  Connected to your Claude account through Claude Code (' + st.version + ').');
  console.log('  Your progress is also backed up in: ' + DATA_DIR);
  if (fs.existsSync(path.join(LEGACY_DIR, 'progress.json'))) console.log('  Found your Law Interview Trainer history in ' + LEGACY_DIR + ' (the app offers to bring it in).');
  console.log('  Keep this window open while you practise. Press Ctrl+C or close it to stop.');
  console.log('');
  openWindow(URL_);
});

module.exports = { server, claudeCall, classify };
