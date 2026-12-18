/*
 * Checks the import of history from Law Interview Trainer 2.
 * Run: node test/verify-legacy.js
 */
'use strict';
const path = require('path');
const root = path.join(__dirname, '..');
['data/legacy.js', 'data/bank.js', 'data/firms.js', 'js/store.js', 'js/coach.js', 'js/ai.js', 'js/application.js', 'js/interview.js', 'js/legacy.js'].forEach(f => require(path.join(root, f)));
const IT = globalThis.IT;
const { STORE } = require('./legacy-fixture');

let failures = 0, checks = 0;
const ok = (c, m) => { checks++; if (!c) { failures++; console.error('FAIL:', m); } };

(async () => {
  ok(IT.legacy.countIn(STORE) === 2, 'counts interviews with at least one answer');
  const conv = IT.legacy.convertStore(JSON.parse(JSON.stringify(STORE)));
  ok(conv.sessions.length === 2, 'the abandoned interview with no answers is skipped');
  const [a, b] = conv.sessions;

  ok(a.id === 'legacy-k1abc' && a.firmId === 'mishcon' && a.firmName === 'Mishcon de Reya', 'firm mapped');
  ok(a.formatId === 'adaptive' && a.harshness === 'tough' && a.status === 'marked', 'format, pressure and status mapped');
  ok(a.threads.length === 2 && a.threads[0].turns.length === 2 && a.threads[0].turns[1].kind === 'follow', 'follow-up kept with its question');
  ok(a.threads[0].sub === 'integrity' && a.threads[1].sub === 'news', 'categories mapped');
  const t0 = a.threads[0].turns[0];
  ok(/backdate a file note/.test(t0.transcript) && t0.durationSec === 64.2 && t0.firstWordSec === 2.1 && t0.legacyClip === 'k1abc_0.webm', 'transcript, timings and recording kept');
  ok(a.threads[1].turns[0].typed === true, 'typed answers stay typed');
  const g = a.threads[0].grade;
  ok(g.source === 'legacy' && g.legacy10 === 5.5 && g.overall === 3 && g.verdict === 'Reject', 'marks out of 10 converted (5.5/10 -> 3/5): ' + JSON.stringify([g.legacy10, g.overall, g.verdict]));
  ok(g.scores.length === 5 && g.scores.every(s => s.score >= 1 && s.score <= 5) && /\/10 in Law Interview Trainer/.test(g.scores[0].evidence), 'five criteria converted, originals noted');
  ok(g.turn_notes.length === 1 && /Vague about the consequence/.test(g.turn_notes[0].note), 'follow-up mark kept as a note');
  ok(g.rewrite && g.drill && g.weaknesses.some(w => /A top answer would also include/.test(w)), 'better answer, drill and missing points kept');
  ok(a.summary.legacyScore === 54 && a.summary.overall === 3 && a.summary.verdict === 'Reject' && /Would be rejected/.test(a.summary.readiness), 'report kept with its score');
  ok(a.summary.priorities.length === 1 && /Commercial awareness/.test(a.summary.next_session[0]) && /held up/.test(a.summary.thinking_on_feet), 'priorities and advice kept');

  ok(b.firmId === 'clyde' && b.formatId === 'quickfire' && b.harshness === 'brutal', 'second interview mapped (Clyde & Co, rapid-fire, brutal)');
  ok(b.status === 'answered' && !b.summary && b.threads.length === 1 && b.threads[0].grade === null, 'unmarked interview can be marked here');

  // Import into a fresh state.
  const state = { sessions: [{ id: 's-new', started: Date.UTC(2026, 11, 1), threads: [] }], profile: { name: 'Already set', stage: '', education: '', experience: '' } };
  ok(IT.legacy.importInto(state, JSON.parse(JSON.stringify(STORE))) === 2, 'two interviews imported');
  ok(state.sessions.length === 3 && state.sessions[0].id === 's-new', 'merged and sorted newest first');
  ok(state.profile.name === 'Already set' && /chemistry degree/.test(state.profile.education) && /Paralegal/.test(state.profile.experience), 'profile only fills empty fields');
  ok(state.legacyImported && state.legacyImported.count === 2, 'import recorded');
  ok(IT.legacy.importInto(state, JSON.parse(JSON.stringify(STORE))) === 0 && state.sessions.length === 3, 'importing twice adds nothing');

  // An imported, unmarked interview can be marked by this app (offline here).
  const store = { state: { settings: { apiKey: '' }, profile: {}, firmNotes: {}, applications: {}, sessions: state.sessions, log: [], seen: {} }, save() { return true; }, uid: p => p };
  const rec = state.sessions.find(s => s.id === 'legacy-k2def');
  await IT.markSession(rec, { firm: IT.firmById('clyde'), format: IT.formatById('quickfire'), harshness: 'brutal' }, store, null);
  ok(rec.status === 'marked' && rec.threads[0].grade && rec.summary, 'imported interview marked');

  // Rubbish in the old file never breaks the import.
  const bad = { sessions: [null, 7, { turns: 'x' }, { turns: [{ answered: true }] }, { id: 'z', firm: null, turns: [{ kind: 'main', answered: true, question: 'Q?', transcript: 5, grade: { overall: 'x' } }] }], profile: 'nope' };
  const c2 = IT.legacy.convertStore(bad);
  ok(c2.sessions.length === 1 && c2.sessions[0].threads[0].turns[0].transcript === '' && c2.sessions[0].threads[0].grade === null, 'malformed entries skipped or cleaned');

  console.log((failures ? 'FAILED ' + failures : 'All passed') + ' (' + checks + ' import checks)');
  process.exit(failures ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
