/*
 * Checks the application feature and the Bright Apply format.
 * Run: node test/verify-application.js
 *
 * - Questions taken from an application quote what the candidate wrote, cover
 *   motivation and experiences, and never leave {slots}.
 * - A Bright Apply interview runs: practice question (no follow-ups, never
 *   marked) -> questions from the application (untimed, with follow-ups) ->
 *   a video question (1 minute to prepare, 1 minute to answer, no follow-ups).
 * - With AI, the plan comes from the application; a failed or slow plan falls
 *   back to questions taken straight from the application.
 * - The application reaches the interviewer's and the marker's instructions.
 */
'use strict';
const path = require('path');
const root = path.join(__dirname, '..');
['data/legacy.js', 'data/bank.js', 'data/firms.js', 'js/store.js', 'js/coach.js', 'js/ai.js', 'js/application.js', 'js/interview.js'].forEach(f => require(path.join(root, f)));
const IT = globalThis.IT;
IT.store.load();

let failures = 0, checks = 0;
const ok = (c, m) => { checks++; if (!c) { failures++; console.error('FAIL:', m); } };

const APP = [
  'Application to Bristows LLP: training contract 2029',
  'Why do you want to train at Bristows?',
  'I am particularly drawn to Bristows because of its focus on intellectual property and technology, which matches the interest I developed while studying chemistry.',
  'At the Bristows IP workshop I spoke to a trainee about patent litigation in the life sciences sector, and it confirmed that I want a specialist firm rather than a full-service one.',
  'Tell us about a time you showed leadership.',
  'As president of the university chemistry society I led a committee of eight students and organised a careers fair that attracted 340 students and 12 employers.',
  'I negotiated sponsorship of 1,500 pounds from two local companies, which meant the event was free for students to attend.',
  'During my summer internship at a biotech start-up I worked on a patent landscaping project when the lead researcher left halfway through.',
  'I have been following how generative AI raises questions about copyright in training data, because it affects both technology clients and the creative industries.'
].join('\n');
const bristows = IT.firmById('bristows');

function freshStore(app) {
  return { state: { settings: Object.assign({}, IT.store.state.settings, { apiKey: '' }), profile: {}, firmNotes: {}, applications: app ? { bristows: { name: 'application.pdf', kind: 'pdf', text: app, words: 120 } } : {}, sessions: [], log: [], seen: {} }, save() { return true; }, uid: p => p + '-' + Math.random().toString(36).slice(2) };
}
const ANSWER = 'I led the committee myself and as a result we increased attendance by 40%, and I learned to delegate earlier because clients and the firm benefit.';

(async () => {
  /* ---------------- topics without AI ---------------- */
  for (const seed of [1, 2, 3, 4, 5]) {
    let s = seed; const rng = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    const ts = IT.application.topics(APP, bristows, 4, rng);
    ok(ts.length === 4, 'four topics, got ' + ts.length);
    ok(ts[0].sub === 'why-firm' && /Bristows/.test(ts[0].anchor), 'first topic is why Bristows, from what they wrote: ' + ts[0].text);
    ok(ts.filter(t => t.anchor).length >= 3, 'at least three topics quote the application');
    ok(ts.some(t => /president|negotiated|internship/.test(t.anchor)), 'an experience from the application is used');
    ts.forEach(t => {
      ok(!/\{|\}|undefined|NaN/.test(t.text), 'no unfilled slot: ' + t.text);
      ok(IT.SUBS[t.sub], 'known competency ' + t.sub);
      ok(t.text.split(/\s+/).length <= 70, 'question not too long: ' + t.text);
      if (t.anchor) ok(t.text.includes(t.anchor.split(/\s+/).slice(0, 6).join(' ')), 'question quotes its anchor: ' + t.text);
    });
    ok(new Set(ts.map(t => t.text)).size === ts.length, 'no duplicate topics');
  }
  {
    // PDF text breaks lines mid-sentence; quotes must still be whole sentences.
    const pdfLike = 'Why do you want to train at Bristows?\nI am particularly drawn to Bristows because of its focus on intellectual property and technology,\nwhich matches the interest I developed while studying chemistry.\nTell us about a time you showed leadership.\nAs president of the university chemistry society I led a committee of eight students and\norganised a careers fair that attracted 340 students and 12 employers.';
    const ss = IT.application._sentences(pdfLike);
    ok(ss.some(x => /technology, which matches the interest/.test(x)), 'PDF line breaks do not split a sentence');
    ok(ss.some(x => /led a committee of eight students and organised a careers fair/.test(x)), 'second wrapped sentence joined');
    ok(!ss.some(x => /^Tell us about/.test(x)), 'application form prompts are not treated as the candidate\'s words');
    const t = IT.application.topics(pdfLike, bristows, 3);
    ok(/which matches the interest/.test(t[0].anchor), 'why-firm quote is the whole sentence: ' + t[0].anchor);
  }
  ok(IT.application.topics('Short note.', bristows, 3).length === 3, 'an application with nothing usable still gives three questions');
  ok(IT.application.clean('a\r\n\r\n\r\n\r\nb   c') === 'a\n\nb c', 'whitespace cleaned');

  /* ---------------- Bright Apply interview without AI ---------------- */
  {
    const st = freshStore(APP);
    const iv = new IT.Interview({ store: st, formatId: 'brightapply', firmId: 'bristows', ai: null, seed: 3 });
    ok(iv.application === APP, 'interview picks up the stored application for the firm');
    ok(iv.plan.length === 6 && iv.plan[0].practice && iv.plan[5].video, 'plan: practice, four from the application, video');
    ok(iv.plan.slice(1, 5).every(p => p.source === 'application'), 'middle questions come from the application');
    const asked = [];
    let q = await iv.next();
    while (q) { asked.push(q); iv.answer({ transcript: ANSWER, durationSec: 60 }); q = await iv.next(); }
    ok(asked[0].practice && asked[0].kind === 'main' && asked[1].kind === 'main' && !asked[1].practice, 'practice question gets no follow-up');
    ok(asked[0].prep === -1 && asked[0].limit === 0, 'practice is untimed');
    const app1 = asked[1];
    ok(app1.prep === -1 && app1.limit === 0, 'application questions are untimed (start when ready)');
    ok(asked.filter(a => a.kind === 'follow').length === 12, 'three follow-ups for each application question, got ' + asked.filter(a => a.kind === 'follow').length);
    const last = asked[asked.length - 1];
    ok(last.video && last.prep === 60 && last.limit === 60 && last.kind === 'main', 'video question last: 60 s to prepare, 60 s to answer');
    ok(/Bristows/.test(last.text), 'video question names the firm: ' + last.text);
    ok(asked.filter(a => a.video).length === 1, 'video question has no follow-ups');
    ok(app1.number === 1 && app1.total === 5, 'numbering skips the practice question (' + app1.number + ' of ' + app1.total + ')');
    ok(iv.notices.some(n => /Practice complete/.test(n)), 'tells the candidate when the marked interview starts');
    ok(iv.record.application && iv.record.application.name === 'application.pdf', 'session records which application it used');
    ok(!st.state.seen.practice && !st.state.seen['video-why-firm'], 'practice and video questions do not count as bank questions seen');
    const rec = await iv.mark();
    ok(rec.threads.find(t => t.practice).grade === null, 'practice round is never marked');
    ok(rec.threads.filter(t => !t.practice).every(t => t.grade), 'every other question is marked');
  }
  {
    const iv = new IT.Interview({ store: freshStore(null), formatId: 'brightapply', firmId: 'bristows', ai: null, seed: 3 });
    ok(iv.plan[0].practice && iv.plan[iv.plan.length - 1].video && iv.plan.length === 6, 'without an application: practice, bank questions, video');
    ok(iv.plan.slice(1, 5).every(p => IT.qById(p.qid) || /^firm-bristows-/.test(p.qid)), 'without an application the middle comes from the bank or the firm\'s own questions');
  }
  {
    // Another firm's application is not used.
    const iv = new IT.Interview({ store: freshStore(APP), formatId: 'brightapply', firmId: 'mishcon', ai: null, seed: 1 });
    ok(!iv.application, 'an application to Bristows is not used for Mishcon');
  }

  /* ---------------- with AI ---------------- */
  const fakeAI = (plan, move) => ({
    available: () => true, meter: { calls: 0, inTok: 0, outTok: 0, searches: 0 }, costOf: () => 0, AIError: IT.ai.AIError,
    planFromApplication: plan, nextMove: move || (async ctx => ({ move: 'follow_up', say: 'Follow-up ' + Math.random() + '?', intent: '' }))
  });
  {
    let planCtx = null, moveCtx = null;
    const ai = fakeAI(async ctx => { planCtx = ctx; return { topics: [{ sub: 'why-firm', question: 'You wrote that you are drawn to Bristows for its IP focus. What specifically?', anchor: 'drawn to Bristows' }, { sub: 'leadership', question: 'Tell me about leading the chemistry society.', anchor: 'president of the university chemistry society' }, { sub: 'not-a-sub', question: 'And the internship?', anchor: '' }], video_question: 'Finally, a video answer: why Bristows?' }; },
      async ctx => { moveCtx = ctx; return { move: 'next_question', say: '', intent: '' }; });
    const iv = new IT.Interview({ store: freshStore(APP), formatId: 'brightapply', firmId: 'bristows', ai, seed: 2 });
    const q0 = await iv.next();
    ok(planCtx && planCtx.application === APP && planCtx.count === 4, 'AI plan gets the application and the number of questions');
    ok(q0.practice, 'practice still comes first');
    ok(iv.plan.length === 5 && /drawn to Bristows for its IP focus/.test(iv.plan[1].text) && iv.plan[1].source === 'ai', 'AI plan replaces the middle questions');
    ok(iv.plan[3].sub === 'about-you', 'unknown competency from the AI falls back safely');
    ok(iv.plan[4].text === 'Finally, a video answer: why Bristows?' && iv.plan[4].video, 'AI video question used');
    iv.answer({ transcript: ANSWER, durationSec: 30 });
    const q1 = await iv.next();
    ok(q1.text === iv.plan[1].text && q1.source === 'ai', 'first marked question is the AI-planned one');
    iv.answer({ transcript: ANSWER, durationSec: 30 });
    await iv.next();
    ok(moveCtx && moveCtx.application === APP, 'the interviewer gets the application for follow-ups');
  }
  {
    const ai = fakeAI(async () => { throw Object.assign(new Error('Claude is busy'), { code: 'busy' }); });
    const iv = new IT.Interview({ store: freshStore(APP), formatId: 'brightapply', firmId: 'bristows', ai, seed: 2 });
    await iv.next();
    ok(iv.plan.slice(1, -1).every(p => p.source === 'application'), 'failed AI plan keeps questions taken from the application');
    ok(iv.notices.some(n => /Could not plan questions from your application/.test(n)), 'and says so');
  }
  {
    const ai = fakeAI((ctx, signal) => new Promise((res, rej) => { if (signal) signal.addEventListener('abort', () => rej(new Error('aborted'))); }));
    const t0 = Date.now();
    const iv = new IT.Interview({ store: freshStore(APP), formatId: 'brightapply', firmId: 'bristows', ai, seed: 2, aiPlanTimeout: 150 });
    const q = await iv.next();
    ok(Date.now() - t0 < 3000 && q.practice, 'a hung AI plan times out and the interview starts');
  }

  /* ---------------- prompts ---------------- */
  {
    let sent = [];
    globalThis.AnthropicSDK = function () { return { beta: { messages: { create: async body => { sent.push(body); const sch = body.output_config.format.schema; const text = sch.properties.topics ? '{"topics":[],"video_question":""}' : sch.properties.move ? '{"move":"follow_up","say":"Why?","intent":"x"}' : '{"overall":3,"verdict":"Progress","headline":"h","scores":[],"strengths":[],"weaknesses":[],"turn_notes":[],"fact_check":[],"model_answer":"","rewrite":"","drill":""}'; return { stop_reason: 'end_turn', usage: {}, content: [{ type: 'text', text }] }; } } } }; };
    IT.store.state.settings.apiKey = 'sk-ant-test-app';
    const ctx = { firm: bristows, format: IT.formatById('brightapply'), harshness: 'tough', application: APP };
    await IT.ai.nextMove(Object.assign({}, ctx, { threads: [{ cat: 'motivation', practice: true, turns: [{ q: 'Practice?', transcript: 'Hi.', durationSec: 3 }] }], followUpsLeft: 2, nextPlanned: null, remaining: 0 }));
    ok(/<application>[\s\S]*president of the university chemistry society[\s\S]*<\/application>/.test(sent[0].system), 'interviewer instructions include the application');
    ok(/Bright Apply/.test(sent[0].system) && /keeps probing/.test(sent[0].system), 'interviewer told to behave like Bright Apply');
    ok(/Practice question \(not marked\)/.test(sent[0].messages[0].content), 'history labels the practice question');
    await IT.ai.planFromApplication(Object.assign({}, ctx, { count: 4 }));
    ok(/exactly 4 main questions/.test(sent[1].messages[0].content) && sent[1].output_config.format.schema.properties.topics.items.properties.sub.enum.includes('why-firm'), 'plan request asks for 4 questions with known competencies');
    await IT.ai.grade(ctx, { sub: 'leadership', cat: 'competency', turns: [{ q: 'Q?', transcript: 'A', durationSec: 5, metrics: {} }] }, null);
    ok(/repeats it word for word/.test(sent[2].system) && /<application>/.test(sent[2].system), 'marker compares answers with the application');
    const noApp = { firm: bristows, format: IT.formatById('adaptive'), harshness: 'tough', application: null };
    await IT.ai.nextMove(Object.assign({}, noApp, { threads: [], followUpsLeft: 1, nextPlanned: null, remaining: 0 }));
    ok(!/<application>/.test(sent[3].system) && !/mirrors Bright Apply/.test(sent[3].system), 'no application block or Bright Apply rules when not relevant');
    IT.store.state.settings.apiKey = '';
  }

  /* ---------------- firms ---------------- */
  ['penningtons', 'bristows'].forEach(id => {
    const f = IT.firmById(id);
    ok(f && f.facts.length && f.format.some(x => /Bright Apply/.test(x)) && f.extra.length >= 3, id + ' briefing complete');
  });

  console.log((failures ? 'FAILED ' + failures : 'All passed') + ' (' + checks + ' application checks)');
  process.exit(failures ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
