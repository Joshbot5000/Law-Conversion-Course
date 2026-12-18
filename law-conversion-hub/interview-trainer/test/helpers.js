/* Shared helpers for the browser tests: a simulated speech recogniser, a simulated Claude API and interview controls. */
'use strict';
const BASE = process.env.IT_BASE || 'http://127.0.0.1:8765/interview-trainer/';

const FAKE_SR = () => {
  window.__sr = { queue: [], mode: 'ok', instances: 0 };
  class FakeSR {
    constructor() { window.__sr.instances++; this._t = []; this._r = []; }
    start() {
      const m = window.__sr.mode;
      if (m !== 'ok') { setTimeout(() => { if (this.onerror) this.onerror({ error: m }); if (this.onend) this.onend(); }, 50); return; }
      this._on = true;
      const tick = () => {
        if (!this._on) return;
        const s = window.__sr.queue.shift();
        if (s) {
          this._r.push({ isFinal: false, 0: { transcript: s }, length: 1 });
          const i = this._r.length - 1;
          this._emit(i);
          setTimeout(() => { if (!this._on) return; this._r[i] = { isFinal: true, 0: { transcript: s }, length: 1 }; this._emit(i); }, 60);
        }
        this._t.push(setTimeout(tick, 150));
      };
      tick();
      this._t.push(setTimeout(() => this._end(), 1500)); // Chrome ends sessions by itself
    }
    _emit(i) { if (this.onresult) this.onresult({ resultIndex: i, results: this._r.slice() }); }
    _end() { if (!this._on) return; this._on = false; this._t.forEach(clearTimeout); setTimeout(() => { if (this.onend) this.onend(); }, 10); }
    stop() { this._end(); }
    abort() { this._end(); }
  }
  window.SpeechRecognition = FakeSR;
  window.webkitSpeechRecognition = FakeSR;
};

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,OPTIONS' };
function mockApi(page, state) {
  return page.route('https://api.anthropic.com/**', async route => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    const json = (status, obj) => route.fulfill({ status, headers: Object.assign({ 'content-type': 'application/json' }, CORS), body: JSON.stringify(obj) });
    if (state.mode === '401') return json(401, { type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } });
    if (req.url().includes('/v1/models/')) return json(200, { id: 'claude-opus-5-5', type: 'model', display_name: 'Claude Opus 5.5', created_at: '2026-01-01T00:00:00Z' });
    const body = JSON.parse(req.postData() || '{}');
    state.calls.push(body);
    const schema = body.output_config && body.output_config.format && body.output_config.format.schema;
    let text;
    if (schema && schema.properties.topics) { state.plans = (state.plans || 0) + 1; state.planBodies = (state.planBodies || []).concat([body]); text = JSON.stringify({ topics: [{ sub: 'leadership', question: 'AI plan: you wrote that you were president of the chemistry society. What did you personally change?', anchor: 'president of the university chemistry society' }, { sub: 'why-firm', question: 'AI plan: you said the Bristows IP workshop confirmed your choice. What exactly did you learn there?', anchor: 'Bristows IP workshop' }], video_question: 'AI plan video: in one minute, why Bristows?' }); }
    else if (body.tools) { state.facts++; text = 'The Bank of England cut rates :: verified :: Confirmed by BBC News, 6 November 2026.'; }
    else if (schema && schema.properties.move) { state.moves++; text = JSON.stringify({ move: 'follow_up', say: 'AI follow-up ' + state.moves + ': what exactly did you do yourself?', intent: 'Tests ownership' }); }
    else if (schema && schema.properties.scores) {
      state.grades++;
      text = JSON.stringify({ overall: 3, verdict: 'Borderline', headline: 'A real example, but the result is vague.', scores: [{ criterion: 'Relevance', score: 4, evidence: 'Answers the question.' }, { criterion: 'Structure', score: 3, evidence: 'Some structure.' }], strengths: ['Specific situation'], weaknesses: ['No measurable result'], turn_notes: [{ turn: 0, note: 'Started well.' }], fact_check: [{ claim: 'Bank of England cut rates', status: 'verified', note: 'Correct.' }], model_answer: 'Situation, task, action, result.', rewrite: 'When I was treasurer, I [add the number]...', drill: 'Retell it in 90 seconds with a number.' });
    }
    else if (schema && schema.properties.priorities) { state.sums++; text = JSON.stringify({ overall: 3, verdict: 'Borderline', readiness: 'Not yet at the bar for Mishcon.', summary: 'Solid examples, thin commercial chain.', strengths: ['Composure'], priorities: [{ title: 'Walk the commercial chain', why: 'You stopped at the headline.', how: 'Story, client, practice areas, BD.' }], thinking_on_feet: 'You paused well.', next_session: ['Commercial awareness grill'] }); }
    else text = '{}';
    return json(200, { id: 'msg_' + state.calls.length, type: 'message', role: 'assistant', model: body.model, content: [{ type: 'text', text }], stop_reason: 'end_turn', stop_sequence: null, usage: { input_tokens: 1200, output_tokens: 300 } });
  });
}

async function newPage(browser, opts) {
  const ctx = await browser.newContext(Object.assign({ viewport: { width: 1366, height: 900 } }, opts || {}));
  await ctx.addInitScript(FAKE_SR);
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', e => page.errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/fonts\.g|ERR_NAME|ERR_TUNNEL|Failed to load resource|401/.test(m.text())) page.errors.push(m.text()); });
  page.on('dialog', d => d.accept());
  return { ctx, page };
}

async function setPractise(page, o) {
  await page.goto(BASE + '#/');
  await page.waitForSelector('#go');
  if (o.firm) await page.selectOption('#firm', o.firm);
  if (o.format) await page.click('.fmt[data-fmt="' + o.format + '"]');
  for (const k of ['length', 'depth', 'prep', 'answer', 'focus']) if (o[k] != null) await page.selectOption('#' + k, String(o[k]));
  const setCheck = async (id, v) => { if (v != null && (await page.isChecked('#' + id)) !== v) await page.click('#' + id); };
  await setCheck('tVoice', o.voice != null ? o.voice : false);
  await setCheck('tCam', o.camera);
  await setCheck('tRec', o.record);
  await setCheck('tType', o.type);
  await setCheck('tEach', o.each);
  await setCheck('tBreathe', false);
}

async function begin(page) {
  await page.click('#go');
  await page.waitForSelector('#begin');
  await page.waitForFunction(() => { const c = document.querySelector('#ckCam'); return c && c.textContent !== '…'; }, null, { timeout: 10000 });
  await page.click('#begin');
}

/* Answer the current question. Returns the question text. */
async function answer(page, sentences, opts) {
  await page.waitForSelector('#qtext', { timeout: 20000 });
  await page.waitForFunction(() => document.querySelector('#startNow') || document.querySelector('#done'), null, { timeout: 15000 });
  const q = await page.textContent('#qtext');
  if (await page.$('#startNow')) await page.click('#startNow');
  await page.waitForSelector('#done');
  if (opts && opts.type) {
    await page.fill('#typed', sentences.join(' '));
  } else if (sentences.length) {
    await page.evaluate(s => { window.__sr.queue.push(...s); }, sentences);
    const last = sentences[sentences.length - 1];
    await page.waitForFunction(t => { const l = document.querySelector('#live'); return l && l.textContent.includes(t); }, last, { timeout: 15000 });
    await page.waitForTimeout(150);
  }
  await page.click('#done');
  return q;
}

async function waitEnd(page) {
  await page.waitForSelector('#toReport, a.btn[href="#/"]', { timeout: 30000 });
}


module.exports = { BASE, FAKE_SR, CORS, mockApi, newPage, setPractise, begin, answer, waitEnd };
