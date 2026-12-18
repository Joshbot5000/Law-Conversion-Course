/*
 * Tests the Mac download end to end, using the built zip.
 * Run: node test/desktop.js   (needs Python 3 and Playwright)
 *
 * - Builds Interview-Trainer-Mac.zip, unzips it, checks the launcher stays executable.
 * - Runs the packaged server.js with a stand-in Claude Code (test/fake-claude.js):
 *   serving, security (wrong address, other websites, missing header, path
 *   escapes), status, locked-down calls, error handling, a second launch.
 * - Runs a whole Bright Apply interview in Chromium through the subscription
 *   bridge with no API key, and checks the "not installed" setup screen.
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { spawn, execFileSync } = require('child_process');
const { chromium } = require('playwright');
const H = require('./helpers');

const ROOT = path.join(__dirname, '..');
let failures = 0, checks = 0;
const ok = (c, m) => { checks++; if (!c) { failures++; console.error('FAIL:', m); } else if (process.env.VERBOSE) console.log('ok:', m); };

const WORK = fs.mkdtempSync(path.join(process.env.IT_TMP || os.tmpdir(), 'it-desktop-'));
const procs = [];

function build() {
  execFileSync('python3', [path.join(ROOT, 'desktop', 'build.py'), path.join(WORK, 'dist')], { stdio: 'pipe' });
  const zip = path.join(WORK, 'dist', 'Interview-Trainer-Mac.zip');
  const out = path.join(WORK, 'unzipped');
  execFileSync('python3', ['-c', 'import sys,zipfile,os\nz=zipfile.ZipFile(sys.argv[1])\nfor i in z.infolist():\n  p=z.extract(i,sys.argv[2])\n  m=(i.external_attr>>16)&0o777\n  os.chmod(p,m) if m else None', zip, out]);
  return { zip, dir: path.join(out, 'Interview Trainer') };
}

function start(dir, port, env) {
  const p = spawn(process.execPath, ['server.js'], { cwd: dir, env: Object.assign({ IT_PORT: String(port), IT_NO_BROWSER: '1' }, env), stdio: ['ignore', 'pipe', 'pipe'] });
  let outText = '';
  p.stdout.on('data', d => { outText += d; });
  p.stderr.on('data', d => { outText += d; });
  procs.push(p);
  return new Promise((resolve, reject) => {
    const t0 = Date.now();
    const poll = () => {
      if (/running at/.test(outText) && /Keep this window open/.test(outText)) return resolve({ proc: p, out: () => outText });
      if (p.exitCode !== null) return reject(new Error('server exited: ' + outText));
      if (Date.now() - t0 > 20000) return reject(new Error('server did not start: ' + outText));
      setTimeout(poll, 100);
    };
    poll();
  });
}

function req(port, opts, body) {
  return new Promise(resolve => {
    const r = http.request(Object.assign({ host: '127.0.0.1', port, method: 'GET', headers: {} }, opts), res => {
      let d = ''; res.on('data', c => { d += c; });
      res.on('end', () => { let j = null; try { j = JSON.parse(d); } catch (e) { /* not json */ } resolve({ status: res.statusCode, type: res.headers['content-type'], text: d, json: j }); });
    });
    r.on('error', e => resolve({ status: 0, error: e.message }));
    if (body) r.write(body);
    r.end();
  });
}
const H_OK = port => ({ host: '127.0.0.1:' + port, 'x-interview-trainer': '1', origin: 'http://127.0.0.1:' + port });
const callClaude = (port, payload, extra) => req(port, { method: 'POST', path: '/api/claude', headers: Object.assign({ 'content-type': 'application/json' }, H_OK(port), extra || {}) }, JSON.stringify(payload));

(async () => {
  const { zip, dir } = build();
  ok(fs.statSync(zip).size > 500000, 'zip built (' + (fs.statSync(zip).size / 1048576).toFixed(1) + ' MB)');
  ok((fs.statSync(path.join(dir, 'Start_Interview_Trainer_Mac.command')).mode & 0o111) !== 0, 'launcher is executable after unzipping');
  ['server.js', 'README.txt', 'app/index.html', 'app/js/application.js', 'app/vendor/pdf-6.5.438.worker.min.js', 'app/sw.js'].forEach(f => ok(fs.existsSync(path.join(dir, f)), 'package contains ' + f));
  ok(!fs.existsSync(path.join(dir, 'app', 'test')) && !fs.existsSync(path.join(dir, 'app', 'desktop')), 'tests and build files are not in the package');

  // A bin folder holding the stand-in "claude".
  const bin = path.join(WORK, 'bin');
  fs.mkdirSync(bin);
  fs.copyFileSync(path.join(__dirname, 'fake-claude.js'), path.join(bin, 'claude'));
  fs.chmodSync(path.join(bin, 'claude'), 0o755);
  const logFile = path.join(WORK, 'calls.log');
  const nodeDir = path.dirname(process.execPath);
  const home = path.join(WORK, 'home'); fs.mkdirSync(home);
  const legacyDir = path.join(WORK, 'LawInterviewTrainer');
  const dataDir = path.join(WORK, 'InterviewTrainer');
  require('./legacy-fixture').write(legacyDir);
  const baseEnv = { PATH: bin + ':' + nodeDir + ':/usr/bin:/bin', HOME: home, FAKE_CLAUDE_LOG: logFile, ANTHROPIC_API_KEY: 'sk-ant-should-not-leak', LIT_DATA_DIR: legacyDir, IT_DATA_DIR: dataDir };
  const calls = () => fs.existsSync(logFile) ? fs.readFileSync(logFile, 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l)) : [];

  /* ---- server basics and security ---- */
  const P = 47400;
  const s1 = await start(dir, P, Object.assign({}, baseEnv, { FAKE_CLAUDE_MODE: 'ok' }));
  ok(/Connected to your Claude account through Claude Code \(9\.9\.9/.test(s1.out()), 'start-up message confirms the Claude connection');
  let r = await req(P, { path: '/', headers: { host: '127.0.0.1:' + P } });
  ok(r.status === 200 && /<title>Interview Trainer<\/title>/.test(r.text), 'serves the app');
  r = await req(P, { path: '/vendor/pdf-6.5.438.min.js', headers: { host: '127.0.0.1:' + P } });
  ok(r.status === 200 && /javascript/.test(r.type), 'serves scripts as JavaScript (' + r.type + ')');
  r = await req(P, { path: '/manifest.webmanifest', headers: { host: 'localhost:' + P } });
  ok(r.status === 200 && /manifest/.test(r.type), 'serves the manifest, also on localhost');
  r = await req(P, { path: '/../server.js', headers: { host: '127.0.0.1:' + P } });
  ok(r.status === 403 || r.status === 404, 'cannot escape the app folder (' + r.status + ')');
  r = await req(P, { path: '/%2e%2e/server.js', headers: { host: '127.0.0.1:' + P } });
  ok(r.status === 403 || r.status === 404, 'cannot escape with an encoded path (' + r.status + ')');
  r = await req(P, { path: '/', headers: { host: 'evil.example:' + P } });
  ok(r.status === 403, 'refuses other host names (DNS rebinding)');
  r = await req(P, { path: '/api/claude/status', headers: { host: '127.0.0.1:' + P } });
  ok(r.status === 403, 'Claude status needs the app\'s own header');
  r = await callClaude(P, { prompt: 'x' }, { origin: 'https://evil.example' });
  ok(r.status === 403, 'other websites cannot use your Claude account');
  r = await req(P, { method: 'OPTIONS', path: '/api/claude', headers: { host: '127.0.0.1:' + P, origin: 'https://evil.example' } });
  ok(r.status === 403, 'cross-site preflight refused');
  r = await req(P, { method: 'POST', path: '/api/claude', headers: Object.assign({ 'content-type': 'text/plain' }, H_OK(P)) }, '{"prompt":"x"}');
  ok(r.status === 415, 'only JSON accepted');
  r = await req(P, { path: '/api/claude/status', headers: H_OK(P) });
  ok(r.json && r.json.installed && r.json.loggedIn && r.json.version === '9.9.9 (Claude Code)', 'status: installed and signed in');

  /* ---- calls ---- */
  const schema = { type: 'object', properties: { move: { type: 'string' }, say: { type: 'string' } }, required: ['move', 'say'] };
  r = await callClaude(P, { system: 'SYSTEM PROMPT TEXT', prompt: 'The candidate said hello.', schema, effort: 'low', model: 'default' });
  ok(r.json && r.json.ok && r.json.structured && r.json.structured.move === 'follow_up', 'structured call works');
  let c = calls().pop();
  ok(c.system === 'SYSTEM PROMPT TEXT' && c.stdin === 'The candidate said hello.', 'system prompt via file, answer via stdin');
  ok(c.args.includes('--strict-mcp-config') && c.args.includes('--no-session-persistence') && c.args.includes('--disable-slash-commands'), 'no MCP servers, no saved session, no commands');
  const ti = c.args.indexOf('--tools');
  ok(ti >= 0 && c.args[ti + 1] === '', 'no tools at all for interview calls');
  ok(c.args[c.args.indexOf('--setting-sources') + 1] === '' && c.args[c.args.indexOf('--permission-mode') + 1] === 'dontAsk', 'none of your settings, never prompts');
  ok(!c.args.includes('--model'), 'plan default model: no --model flag');
  ok(c.args[c.args.indexOf('--effort') + 1] === 'low', 'effort passed');
  ok(!c.apiKeyInEnv, 'a stray ANTHROPIC_API_KEY is removed so your subscription is used');
  ok(c.cwdFiles.length === 1 && c.cwdFiles[0] === 'system.txt' && c.cwd.indexOf(dir) !== 0, 'runs in an empty temporary folder');
  ok(!fs.existsSync(c.cwd), 'temporary folder removed afterwards');
  r = await callClaude(P, { system: 's', prompt: 'Check this claim.', webSearch: true, model: 'opus' });
  c = calls().pop();
  ok(r.json.ok && /verified/.test(r.json.text), 'plain-text fact check works');
  ok(c.args[c.args.indexOf('--tools') + 1] === 'WebSearch' && c.args[c.args.indexOf('--allowedTools') + 1] === 'WebSearch', 'fact checks get web search only');
  ok(c.args[c.args.indexOf('--model') + 1] === 'opus', 'chosen model passed');
  r = await callClaude(P, { system: 's', prompt: 'x', model: 'opus; rm -rf /', effort: 'extreme' });
  c = calls().pop();
  ok(!c.args.includes('--model') && !c.args.includes('--effort'), 'unsafe model or effort values ignored');
  r = await callClaude(P, { system: 's', prompt: '' });
  ok(r.json && !r.json.ok && r.json.code === 'bad-request', 'empty prompt refused');
  // Second launch while running: opens the existing one and exits.
  const second = spawn(process.execPath, ['server.js'], { cwd: dir, env: Object.assign({ IT_PORT: String(P), IT_NO_BROWSER: '1' }, baseEnv), stdio: ['ignore', 'pipe', 'pipe'] });
  let secOut = ''; second.stdout.on('data', d => { secOut += d; });
  const code = await new Promise(res => second.on('close', res));
  ok(code === 0 && /already running/.test(secOut), 'second launch opens the running app instead of failing');

  /* ---- old history and backups over HTTP ---- */
  r = await req(P, { path: '/api/legacy', headers: H_OK(P) });
  ok(r.json && r.json.found && r.json.store.sessions.length === 3, 'old progress file found');
  r = await req(P, { path: '/api/legacy', headers: { host: '127.0.0.1:' + P } });
  ok(r.status === 403, 'old progress needs the app\'s own header');
  r = await req(P, { path: '/legacy-recordings/k1abc_0.webm', headers: { host: '127.0.0.1:' + P, range: 'bytes=100-199' } });
  ok(r.status === 206 && /video\/webm/.test(r.type), 'old recordings stream with byte ranges');
  r = await req(P, { path: '/legacy-recordings/..%2Fprogress.json', headers: { host: '127.0.0.1:' + P } });
  ok(r.status === 404, 'only recording files can be read from the old folder');
  r = await req(P, { method: 'PUT', path: '/api/backup', headers: Object.assign({ 'content-type': 'application/json' }, H_OK(P)) }, '{"nope":1}');
  ok(r.status === 400, 'malformed backups refused');
  r = await req(P, { method: 'PUT', path: '/api/backup', headers: Object.assign({ 'content-type': 'application/json' }, H_OK(P), { origin: 'https://evil.example' }) }, '{"sessions":[]}');
  ok(r.status === 403, 'other websites cannot overwrite the backup');

  /* ---- error modes ---- */
  const P2 = 47401;
  await start(dir, P2, Object.assign({}, baseEnv, { FAKE_CLAUDE_MODE: 'limit' }));
  r = await callClaude(P2, { system: 's', prompt: 'x' });
  ok(r.json && r.json.code === 'rate' && /usage limit/.test(r.json.error), 'usage limit explained: ' + (r.json && r.json.error));
  const P3 = 47402;
  await start(dir, P3, Object.assign({}, baseEnv, { FAKE_CLAUDE_MODE: 'logged-out' }));
  r = await req(P3, { path: '/api/claude/status', headers: H_OK(P3) });
  ok(r.json.installed && !r.json.loggedIn, 'status: installed but signed out');
  r = await callClaude(P3, { system: 's', prompt: 'x' });
  ok(r.json.code === 'not-logged-in' && /type claude/.test(r.json.error), 'signed-out call explained');
  const P4 = 47403;
  await start(dir, P4, Object.assign({}, baseEnv, { FAKE_CLAUDE_MODE: 'slow' }));
  const t0 = Date.now();
  r = await callClaude(P4, { system: 's', prompt: 'x', timeoutMs: 1500 });
  ok(r.json.code === 'timeout' && Date.now() - t0 < 6000, 'slow replies time out');
  const P5 = 47404;
  await start(dir, P5, Object.assign({}, baseEnv, { FAKE_CLAUDE_MODE: 'broken' }));
  r = await callClaude(P5, { system: 's', prompt: 'x' });
  ok(r.json && !r.json.ok && r.json.error, 'a crash is reported, not hung: ' + r.json.error);
  const P6 = 47405;
  await start(dir, P6, { PATH: nodeDir.replace(/.*/, '/usr/bin') + ':/bin', HOME: home });
  r = await req(P6, { path: '/api/claude/status', headers: H_OK(P6) });
  ok(r.json && r.json.installed === false, 'status: Claude Code not installed');

  /* ---- the app in a browser, through the bridge ---- */
  const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  {
    const { ctx, page } = await H.newPage(browser);
    const BASE = 'http://127.0.0.1:' + P + '/';
    await page.goto(BASE + '#/');
    await page.waitForFunction(() => /your Claude plan/.test(document.querySelector('#aiPill').textContent), null, { timeout: 15000 });
    ok(true, 'app shows the AI is on through your Claude plan, with no API key');
    ok(await page.evaluate(() => !window.IT.store.state.settings.apiKey), 'no API key stored');
    await page.goto(BASE + '#/settings');
    await page.waitForSelector('#recheck');
    ok(/Connected to your Claude account through Claude Code/.test(await page.textContent('main')), 'Settings shows the connection');
    await page.goto(BASE + '#/firm/bristows');
    await page.waitForSelector('#appFile', { state: 'attached' });
    await page.setInputFiles('#appFile', path.join(__dirname, 'fixtures', 'application.pdf'));
    await page.waitForSelector('#appDel', { timeout: 20000 });
    ok(/president of the university chemistry society/.test(await page.inputValue('#appText')), 'PDF upload works in the Mac app');
    // Run the interview from this origin.
    await page.goto(BASE + '#/');
    await page.waitForSelector('#go');
    await page.selectOption('#firm', 'bristows');
    await page.click('.fmt[data-fmt="brightapply"]');
    await page.selectOption('#depth', '1');
    for (const [id, want] of [['tVoice', false], ['tType', true], ['tBreathe', false]]) if ((await page.isChecked('#' + id)) !== want) await page.click('#' + id);
    await H.begin(page);
    const before = calls().length;
    const asked = [];
    for (let i = 0; i < 10; i++) {
      if (await page.$('#toReport')) break;
      asked.push(await H.answer(page, ['I set up weekly calls and personally wrote the report; as a result we finished two days early.'], { type: true }));
      await page.waitForFunction(() => document.querySelector('#toReport') || document.querySelector('#qtext'), null, { timeout: 30000 });
      await page.waitForTimeout(200);
    }
    await H.waitEnd(page);
    ok(asked.some(q => /^Bridge plan: you wrote that you were president/.test(q)), 'questions planned through Claude Code from the application');
    ok(asked.some(q => /^Bridge follow-up/.test(q)), 'follow-ups through Claude Code');
    ok(/^Bridge plan video/.test(asked[asked.length - 1]), 'video question last');
    const planCall = calls().slice(before).find(x => /Plan exactly/.test(x.stdin));
    ok(planCall && /president of the university chemistry society/.test(planCall.system), 'the application reaches Claude Code');
    await page.click('#toReport');
    await page.waitForSelector('.verdict', { timeout: 30000 });
    const rep = await page.textContent('main');
    ok(/Bridge debrief: not yet at the bar/.test(rep) && /used your Claude subscription/.test(rep) && !/AI cost about/.test(rep), 'marked through your subscription, no cost shown');
    ok(page.errors.length === 0, 'no page errors: ' + page.errors.join(' | '));
    await ctx.close();
  }
  {
    // Bring in the old history, then lose the browser's data and restore from the Mac backup.
    const { ctx, page } = await H.newPage(browser);
    const BASE = 'http://127.0.0.1:' + P + '/';
    await page.goto(BASE + '#/progress');
    await page.waitForSelector('#legacyImport', { timeout: 20000 });
    ok(/Found 2 interviews from your previous Law Interview Trainer/.test(await page.textContent('main')), 'offers the old history');
    const before = (await page.$$('table.hist tbody tr')).length;
    await page.click('#legacyImport');
    await page.waitForFunction(n => document.querySelectorAll('table.hist tbody tr').length === n + 2, before, { timeout: 10000 });
    ok(!(await page.$('#legacyImport')), 'offer disappears once imported');
    await page.goto(BASE + '#/report/legacy-k1abc');
    await page.waitForSelector('.verdict');
    const rep = await page.textContent('main');
    ok(/marked in Law Interview Trainer \(54\/100 there\)/.test(rep) && /backdate a file note/.test(rep) && /Would be rejected: sound instincts/.test(rep), 'old report shows marks, transcript and verdict');
    ok(await page.$('video[src="/legacy-recordings/k1abc_0.webm"]'), 'old recording linked');
    await page.goto(BASE + '#/report/legacy-k2def');
    await page.waitForSelector('#markNow');
    await page.click('#markNow');
    await page.waitForSelector('.verdict', { timeout: 30000 });
    ok(/Bridge debrief/.test(await page.textContent('main')), 'unmarked old interview marked through your Claude subscription');
    await page.waitForTimeout(2500); // the backup is written 1.5 s after the last save
    const bk = JSON.parse(fs.readFileSync(path.join(dataDir, 'backup.json'), 'utf8'));
    ok(bk.sessions.some(x => x.id === 'legacy-k1abc') && bk.settings.apiKey === '', 'progress backed up to the Mac folder, without any key');
    ok(fs.existsSync(path.join(dataDir, 'daily')), 'dated daily copies kept');
    const total = bk.sessions.length;
    await page.evaluate(() => localStorage.clear());
    await page.goto(BASE + '#/progress');
    await page.reload();
    await page.waitForFunction(n => document.querySelectorAll('table.hist tbody tr').length === n, total, { timeout: 20000 });
    ok(true, 'after the browser data is cleared, all ' + total + ' interviews come back from the Mac backup');
    ok(!(await page.$('#legacyImport')), 'and the old history is not offered twice');
    ok(page.errors.length === 0, 'no page errors (history): ' + page.errors.join(' | '));
    await ctx.close();
  }
  {
    const { ctx, page } = await H.newPage(browser);
    await page.goto('http://127.0.0.1:' + P6 + '/#/settings');
    await page.waitForFunction(() => /curl -fsSL https:\/\/claude\.ai\/install\.sh/.test(document.body.textContent), null, { timeout: 15000 });
    ok(true, 'Settings shows the two install steps when Claude Code is missing');
    await page.goto('http://127.0.0.1:' + P6 + '/#/');
    await page.waitForFunction(() => /two quick steps in Settings/.test(document.body.textContent), null, { timeout: 15000 });
    ok(true, 'Practise page points to the setup steps');
    ok(page.errors.length === 0, 'no page errors (not installed): ' + page.errors.join(' | '));
    await ctx.close();
  }
  await browser.close();

  procs.forEach(p => { try { p.kill(); } catch (e) { /* ignore */ } });
  console.log((failures ? 'FAILED ' + failures : 'All passed') + ' (' + checks + ' desktop checks)');
  process.exit(failures ? 1 : 0);
})().catch(e => { console.error(e); procs.forEach(p => { try { p.kill(); } catch (x) { /* ignore */ } }); process.exit(1); });
