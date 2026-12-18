#!/usr/bin/env node
/*
 * A stand-in for the Claude Code CLI, used by test/desktop.js.
 * Behaviour is set by FAKE_CLAUDE_MODE: ok | logged-out | limit | slow | broken.
 * Every call is appended to FAKE_CLAUDE_LOG as JSON (arguments, cwd, stdin,
 * the system prompt file's text, and whether an API key leaked into the env).
 */
'use strict';
const fs = require('fs');
const args = process.argv.slice(2);
const mode = process.env.FAKE_CLAUDE_MODE || 'ok';
const log = obj => { if (process.env.FAKE_CLAUDE_LOG) fs.appendFileSync(process.env.FAKE_CLAUDE_LOG, JSON.stringify(obj) + '\n'); };

if (args[0] === '--version') { console.log('9.9.9 (Claude Code)'); process.exit(0); }
if (args[0] === 'auth' && args[1] === 'status') {
  console.log(JSON.stringify({ loggedIn: mode !== 'logged-out', authMethod: mode === 'logged-out' ? 'none' : 'claude.ai', subscriptionType: 'max' }));
  process.exit(mode === 'logged-out' ? 1 : 0);
}
const val = f => { const i = args.indexOf(f); return i >= 0 ? args[i + 1] : undefined; };
let stdin = '';
process.stdin.on('data', d => { stdin += d; });
process.stdin.on('end', () => {
  const sysFile = val('--system-prompt-file');
  const system = sysFile ? fs.readFileSync(sysFile, 'utf8') : '';
  const schema = val('--json-schema') ? JSON.parse(val('--json-schema')) : null;
  log({ args, cwd: process.cwd(), cwdFiles: fs.readdirSync(process.cwd()), stdin, system, apiKeyInEnv: 'ANTHROPIC_API_KEY' in process.env });
  const done = res => { console.log(JSON.stringify(Object.assign({ type: 'result', num_turns: 1, usage: { input_tokens: 100, output_tokens: 50 }, modelUsage: { 'claude-test': {} } }, res))); process.exit(0); };
  if (mode === 'logged-out') return done({ subtype: 'success', is_error: true, result: 'Not logged in · Please run /login' });
  if (mode === 'limit') return done({ subtype: 'success', is_error: true, result: 'Claude usage limit reached. Your limit will reset at 5pm.' });
  if (mode === 'broken') { console.error('Segmentation fault'); process.exit(139); }
  const reply = () => {
    if (!schema) return done({ subtype: 'success', is_error: false, result: 'Bank of England cut rates :: verified :: Confirmed by BBC News.' });
    const p = schema.properties || {};
    let out;
    if (p.topics) out = { topics: [{ sub: 'leadership', question: 'Bridge plan: you wrote that you were president of the chemistry society. What did you personally change?', anchor: 'president of the university chemistry society' }, { sub: 'why-firm', question: 'Bridge plan: what did the Bristows IP workshop teach you?', anchor: 'Bristows IP workshop' }], video_question: 'Bridge plan video: in one minute, why Bristows?' };
    else if (p.move) out = { move: 'follow_up', say: 'Bridge follow-up ' + Date.now() + ': what exactly did you do?', intent: 'Tests ownership' };
    else if (p.scores) out = { overall: 3, verdict: 'Borderline', headline: 'Bridge mark: a real example, thin result.', scores: [{ criterion: 'Relevance', score: 4, evidence: 'On point.' }], strengths: ['Specific'], weaknesses: ['No number'], turn_notes: [], fact_check: [], model_answer: 'STAR', rewrite: 'I [number]...', drill: 'Retell it.' };
    else if (p.priorities) out = { overall: 3, verdict: 'Borderline', readiness: 'Bridge debrief: not yet at the bar.', summary: 'Solid but thin.', strengths: ['Calm'], priorities: [{ title: 'Add numbers', why: 'Vague', how: 'Prepare figures' }], thinking_on_feet: 'Good pauses.', next_session: ['Quick-fire'] };
    else out = {};
    done({ subtype: 'success', is_error: false, result: JSON.stringify(out), structured_output: out });
  };
  if (mode === 'slow') setTimeout(reply, 60000); else reply();
});
