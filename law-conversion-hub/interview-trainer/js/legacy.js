/*
 * legacy.js: brings in your history from Law Interview Trainer 2.
 *
 * That app saved everything in ~/LawInterviewTrainer/progress.json, with marks
 * out of 10 per answer and an overall score out of 100. The Mac helper reads
 * that file (read-only) and this converts each interview to this app's format:
 * questions and follow-ups, transcripts, timings, marks (10 -> 5 point scale,
 * with the original kept), the written report, and links to your recordings,
 * which stay where they are. Interviews it never marked can be marked here.
 */
(function (g) {
  'use strict';
  const IT = g.IT = g.IT || {};
  const PRESSURE = { supportive: 'standard', realistic: 'tough', brutal: 'brutal' };
  const TYPES = { adaptive: 'adaptive', oneway: 'oneway', competency: 'competency', commercial: 'commercial', motivation: 'motivation', strengths: 'strengths', scenario: 'scenario', partner: 'partner', rapid: 'quickfire' };
  const CRIT = { structure: 'Structure', evidence: 'Evidence and specificity', relevance: 'Answering the question', insight: 'Insight and judgement', delivery: 'Delivery and composure' };
  const num = v => (typeof v === 'number' && isFinite(v) ? v : null);
  const str = v => (typeof v === 'string' ? v : '');
  const list = v => (Array.isArray(v) ? v.filter(x => typeof x === 'string' && x.trim()) : []);
  const clamp5 = n => Math.max(1, Math.min(5, Math.round(n)));
  const verdict10 = v => (v >= 9 ? 'Exceptional' : v >= 8 ? 'Strong' : v >= 7 ? 'Progress' : v >= 6 ? 'Borderline' : 'Reject');
  const norm = t => String(t).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

  function gradeOf(turns) {
    const graded = turns.filter(t => t.grade && num(t.grade.overall) != null);
    if (!graded.length) return null;
    const main = (turns[0].grade && num(turns[0].grade.overall) != null) ? turns[0].grade : graded[0].grade;
    const avg10 = graded.reduce((a, t) => a + t.grade.overall, 0) / graded.length;
    const scores = Object.keys(CRIT).map(k => {
      const vs = graded.map(t => num((t.grade.scores || {})[k])).filter(v => v != null);
      if (!vs.length) return { criterion: CRIT[k], score: null, evidence: 'Not marked.' };
      const v = vs.reduce((a, b) => a + b, 0) / vs.length;
      return { criterion: CRIT[k], score: clamp5(v / 2), evidence: 'Marked ' + (Math.round(v * 10) / 10) + '/10 in Law Interview Trainer.' };
    });
    return {
      source: 'legacy', overall: clamp5(avg10 / 2), verdict: verdict10(avg10), headline: str(main.headline),
      scores, strengths: list(main.strengths), weaknesses: list(main.weaknesses).concat(list(main.missing).map(m => 'A top answer would also include: ' + m)),
      turn_notes: turns.map((t, i) => (i > 0 && t.grade && t.grade.headline ? { turn: i, note: t.grade.headline + ' (' + t.grade.overall + '/10)' } : null)).filter(Boolean),
      fact_check: [], model_answer: '', rewrite: str(main.better_answer), drill: str(main.drill), legacy10: Math.round(avg10 * 10) / 10
    };
  }

  function findQid(text, firmName) {
    const t = norm(text);
    const q = IT.QUESTIONS.find(x => norm(String(x.q).replace(/\{firm\}/g, firmName)) === t || norm(String(x.q).replace(/\{firm\}/g, 'this firm')) === t);
    return q ? q.id : null;
  }

  function convertSession(s) {
    if (!s || typeof s !== 'object') return null;
    const turns = (Array.isArray(s.turns) ? s.turns : []).filter(t => t && t.answered && typeof t.question === 'string');
    if (!turns.length) return null;
    const firmOld = s.firm && typeof s.firm === 'object' ? s.firm : {};
    const firmName = str(firmOld.name) || 'A law firm';
    let firmId = (IT.LEGACY_FIRM_MAP || {})[firmOld.id] || firmOld.id;
    if (!firmId || !IT.firmById(firmId)) firmId = IT.resolveFirm('custom', firmName).id;
    const groups = [];
    turns.forEach(t => { if (t.kind !== 'followup' || !groups.length) groups.push([]); groups[groups.length - 1].push(t); });
    const threads = groups.map((ts, gi) => {
      const sub = (IT.LEGACY_CAT_MAP || {})[ts[0].cat] || 'about-you';
      const sb = IT.SUBS[sub] || IT.SUBS['about-you'];
      return {
        qid: findQid(ts[0].question, firmName) || ('legacy-' + (str(ts[0].bankId) || gi)), sub, cat: sb.cat, label: sb.label, script: [], offlineScript: [],
        turns: ts.map(t => {
          const transcript = str(t.transcript);
          return {
            kind: t.kind === 'followup' ? 'follow' : 'main', q: t.question, intent: str(t.probing), source: t.kind === 'followup' ? (t.fallback ? 'offline' : 'ai') : 'bank',
            transcript, typed: t.input === 'typed', durationSec: num(t.durationSec) || 0, prepSec: null, firstWordSec: num(t.startDelaySec), longPauses: 0,
            limit: num(s.answerSec), clipId: null, clipType: '', legacyClip: /^[A-Za-z0-9_-]{1,80}\.(webm|mp4)$/.test(str(t.recording)) ? t.recording : null,
            metrics: IT.coach.metrics(transcript, num(t.durationSec) || 0, num(s.answerSec))
          };
        }),
        grade: gradeOf(ts)
      };
    });
    const r = s.report && typeof s.report === 'object' ? s.report : null;
    const score = num(s.score);
    const allMarked = threads.every(t => t.grade);
    let summary = null;
    if (r && score != null) {
      summary = {
        source: 'legacy', overall: clamp5(score / 20), verdict: verdict10(score / 10), readiness: str(r.one_line), summary: str(r.summary),
        strengths: list(r.strengths), priorities: (Array.isArray(r.priorities) ? r.priorities : []).filter(p => p && p.title).map(p => ({ title: str(p.title), why: str(p.why), how: str(p.how) })),
        thinking_on_feet: str(r.on_your_feet), next_session: str(r.next_focus) ? [str(r.next_focus)] : [], legacyScore: score
      };
    } else if (allMarked && score != null) {
      summary = { source: 'legacy', overall: clamp5(score / 20), verdict: verdict10(score / 10), readiness: 'Scored ' + score + '/100 in Law Interview Trainer.', summary: '', strengths: [], priorities: [], thinking_on_feet: '', next_session: [], legacyScore: score };
    }
    const started = num(s.startedAt) || Date.now();
    return {
      id: 'legacy-' + str(s.id || started), started, ended: num(s.endedAt) || started, status: summary ? 'marked' : 'answered',
      firmId, firmName, formatId: TYPES[s.type] || 'adaptive', formatName: str(s.typeName) || 'Interview', harshness: PRESSURE[s.pressure] || 'tough',
      aiInterviewer: turns.some(t => t.kind === 'followup' && !t.fallback), provider: 'subscription', model: null, threads, summary, cost: null,
      legacy: { score, stage: str(s.stage) }
    };
  }

  function convertStore(old) {
    const sessions = (old && Array.isArray(old.sessions) ? old.sessions : []).map(s => { try { return convertSession(s); } catch (e) { return null; } }).filter(Boolean);
    const p = old && old.profile && typeof old.profile === 'object' ? old.profile : {};
    return { sessions, profile: { name: str(p.name), stage: str(p.stage), education: str(p.background), experience: str(p.experiences) } };
  }

  /* Add the old interviews to this app's state. Returns how many were added. */
  function importInto(state, old) {
    const conv = convertStore(old);
    const have = new Set(state.sessions.map(s => s.id));
    const add = conv.sessions.filter(s => !have.has(s.id));
    state.sessions = state.sessions.concat(add).sort((a, b) => (b.started || 0) - (a.started || 0));
    Object.keys(conv.profile).forEach(k => { if (conv.profile[k] && !String(state.profile[k] || '').trim()) state.profile[k] = conv.profile[k]; });
    state.legacyImported = { at: Date.now(), count: add.length };
    return add.length;
  }

  const countIn = old => (old && Array.isArray(old.sessions) ? old.sessions.filter(s => s && Array.isArray(s.turns) && s.turns.some(t => t && t.answered)).length : 0);

  IT.legacy = { convertSession, convertStore, importInto, countIn };
})(typeof window !== 'undefined' ? window : globalThis);
