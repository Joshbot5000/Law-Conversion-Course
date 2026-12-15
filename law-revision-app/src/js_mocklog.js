  /* ------------------------------------------------------------------
     U5c. PAST MOCK EXAMS — every problem-question attempt and the feedback
          on it is kept (owner, 15 Dec: "make sure any mock exams I do and
          the feedback I get from them is stored … so I can look back at them
          in the future and make sure they don't get lost or disappear", like
          Past quizzes). An attempt is saved as soon as you start writing
          (debounced), again when you ask for marking, and the feedback is
          added when it arrives (a stopped or failed marking keeps what came
          back, marked "partial"). Marking again adds another feedback entry;
          nothing is overwritten. Starting a new question never loses the old
          answer. The draft that was waiting in this browser before this
          existed is rescued on the first load (`mocklogRescue`).
          Stored as `mocklog/<id>` in claude.ai (friends: their own private
          area), or in this browser under `lawRevisionApp.v1.mocklog`. In backups.
          Record: {id, at, updatedAt, module, topic, title, text (the question),
            issues[], keywords[], cardIds[], scenarioId, answer, words, note,
            marks: [{at, text, mark (0-100 or null), status 'done'|'partial'|'pasted'}]}
     ------------------------------------------------------------------ */
  var ML_KEY = 'lawRevisionApp.v1.mocklog', ML_LOCAL_MAX = 60;
  var ml = { open: null, timer: null, pending: {}, ready: false, busy: false, paste: false, ctl: null };
  state.mocklog = [];

  function mlMarkOf(text) { // "62/100", "62 out of 100", "Mark: 62" near "100"
    var m = /\b(\d{1,3})\s*(?:\/|out of)\s*100\b/i.exec(String(text || ''));
    var n = m ? +m[1] : NaN; return n >= 0 && n <= 100 ? n : null;
  }
  function sanitizeMlMark(x) {
    if (!x || typeof x !== 'object') return null;
    var text = cleanString(x.text, 40000); if (!text) return null;
    var mk = x.mark == null ? null : Math.round(num(x.mark, -1));
    return { at: Math.max(0, num(x.at, 0)), text: text, mark: mk >= 0 && mk <= 100 ? mk : null, status: ['done', 'partial', 'pasted'].indexOf(x.status) !== -1 ? x.status : 'done' };
  }
  function sanitizeMocklog(r) {
    if (!r || typeof r !== 'object' || typeof r.id !== 'string') return null;
    var strs = function (a, n, len) { return Array.isArray(a) ? a.filter(function (t) { return typeof t === 'string'; }).slice(0, n).map(function (t) { return t.slice(0, len); }) : []; };
    var answer = cleanString(r.answer, 60000);
    return {
      id: r.id.replace(/[^A-Za-z0-9_\-]/g, '-').slice(0, 60), at: Math.max(0, num(r.at, 0)), updatedAt: Math.max(0, num(r.updatedAt, 0)),
      module: cleanString(r.module, 40), topic: cleanString(r.topic, 200), title: cleanString(r.title, 200) || 'Problem question', text: cleanString(r.text, 8000),
      issues: strs(r.issues, 30, 400), keywords: strs(r.keywords, 60, 80), cardIds: strs(r.cardIds, 40, 120), scenarioId: cleanString(r.scenarioId, 80),
      answer: answer, words: (answer.trim().match(/\S+/g) || []).length, note: cleanString(r.note, 600), match: cleanString(r.match, 200),
      marks: (Array.isArray(r.marks) ? r.marks : []).map(sanitizeMlMark).filter(Boolean).slice(-10)
    };
  }

  /* ---- loading and saving ---- */
  function loadLocalMocklog() {
    var d = null; try { d = JSON.parse(kvGet(ML_KEY) || '[]'); } catch (e) { d = []; }
    state.mocklog = (Array.isArray(d) ? d : []).map(sanitizeMocklog).filter(Boolean);
    ml.ready = true; mocklogRescue(); renderMocklogCount();
  }
  function writeLocalMocklog() {
    state.mocklog.sort(function (a, b) { return b.at - a.at; });
    try { kvSet(ML_KEY, JSON.stringify(state.mocklog.slice(0, ML_LOCAL_MAX))); } catch (e) { toast('Your mock exams couldn\'t be saved in this browser. Export a backup.', { type: 'error', timeout: 8000 }); }
  }
  function startMocklogCloud(db) {
    db.collection('mocklog').onSnapshot(function (snap) {
      var mine = {}; state.mocklog.forEach(function (r) { if (ml.pending[r.id]) mine[r.id] = r; });
      var list = snap.docs.map(function (d) { return sanitizeMocklog(d.data()); }).filter(Boolean).map(function (r) { var m = mine[r.id]; delete mine[r.id]; return m || r; });
      Object.keys(mine).forEach(function (id) { list.push(mine[id]); });
      state.mocklog = list;
      if (!ml.ready) { ml.ready = true; mocklogRescue(); }
      renderMocklogCount();
      if (!$('#mockModal').hidden) mockShowSaved();
      if (!$('#mocklogModal').hidden && !ml.paste && !ml.busy) renderMocklog();
    }, function () { /* stays as it is for this visit */ });
  }
  function persistMocklog(r) {
    if (store.mode === 'local') { writeLocalMocklog(); return Promise.resolve(); }
    if (store.mode !== 'cloud' || !claudeCaps.db) return Promise.resolve();
    ml.pending[r.id] = true;
    return claudeCaps.db.collection('mocklog').doc(r.id).set(JSON.parse(JSON.stringify(r))).then(function () { ml.pending[r.id] = false; }, function (err) {
      ml.pending[r.id] = false;
      setSync('error', err && err.code === 'quota_exceeded' ? 'Your claude.ai storage is full' : 'A mock exam couldn\'t be saved to Past mock exams');
    });
  }
  function mocklogPut(r) {
    r = sanitizeMocklog(r); if (!r) return Promise.resolve();
    state.mocklog = state.mocklog.filter(function (x) { return x.id !== r.id; }); state.mocklog.push(r);
    renderMocklogCount();
    return persistMocklog(r);
  }
  function deleteMocklog(id) {
    state.mocklog = state.mocklog.filter(function (r) { return r.id !== id; });
    if (state.settings.mock.logId === id) { state.settings.mock.logId = null; saveUI(); }
    if (store.mode === 'local') writeLocalMocklog();
    else if (store.mode === 'cloud' && claudeCaps.db) claudeCaps.db.collection('mocklog').doc(id).delete().then(null, function () { toast('It couldn\'t be deleted. Try again.', { type: 'error' }); });
    renderMocklogCount();
  }
  function importMocklog(list) {
    if (!Array.isArray(list)) return Promise.resolve(0);
    var have = {}; state.mocklog.forEach(function (r) { have[r.id] = true; });
    var todo = list.map(sanitizeMocklog).filter(function (r) { return r && !have[r.id]; });
    todo.forEach(function (r) { state.mocklog.push(r); });
    if (store.mode === 'local') { writeLocalMocklog(); renderMocklogCount(); return Promise.resolve(todo.length); }
    return todo.reduce(function (p, r) { return p.then(function () { return persistMocklog(r); }); }, Promise.resolve()).then(function () { renderMocklogCount(); return todo.length; });
  }
  function mocklogById(id) { return state.mocklog.filter(function (r) { return r.id === id; })[0] || null; }

  /* ---- recording the attempt in the mock exam window ---- */
  // The current attempt as a record (keeps the feedback it already has). null if there's nothing written.
  function mocklogCurrent(answer) {
    var s = scenarioById(state.settings.mock.scenarioId); answer = answer == null ? state.settings.mock.answer || '' : answer;
    if (!s || !String(answer).trim()) return null;
    var id = state.settings.mock.logId;
    if (!id || !mocklogById(id) && ml.made !== id) { id = state.settings.mock.logId = uid('mx'); ml.made = id; ml.madeAt = Date.now(); saveUI(); }
    var old = mocklogById(id);
    return { id: id, at: old ? old.at : ml.madeAt || Date.now(), updatedAt: Date.now(), module: s.module, topic: s.topic, title: s.title, text: s.text, issues: s.issues,
      keywords: s.keywords || [], cardIds: s.cardIds || [], scenarioId: s.id, answer: answer, note: old ? old.note : '', marks: old ? old.marks : [] };
  }
  // Called as you type (debounced) and before anything that could replace the answer.
  function mocklogDraft(now) {
    clearTimeout(ml.timer);
    var go = function () { if (!ml.ready) { ml.timer = setTimeout(go, 1500); return Promise.resolve(); } var r = mocklogCurrent(); if (!r) return Promise.resolve(); var old = mocklogById(r.id); if (old && old.answer === r.answer) return Promise.resolve(); return mocklogPut(r); };
    if (now) return go();
    ml.timer = setTimeout(go, 1500); return Promise.resolve();
  }
  // Marking: the attempt is saved first, then the feedback is added when it arrives.
  function mocklogMarked(id, text, status) {
    var r = mocklogById(id); if (!r || !String(text || '').trim()) return Promise.resolve();
    r = JSON.parse(JSON.stringify(r));
    r.marks.push({ at: Date.now(), text: text, mark: mlMarkOf(text), status: status || 'done' }); r.updatedAt = Date.now();
    return mocklogPut(r);
  }
  // Before this feature, the draft lived only in this browser and the feedback was never kept. Save that draft once.
  function mocklogRescue() {
    var m = state.settings.mock || {}; if (!ml.ready || m.logId || !String(m.answer || '').trim() || !scenarioById(m.scenarioId)) return;
    // Feedback saved before its answer (e.g. pasted in for you) waits with `match` words: join it to this question.
    var s = scenarioById(m.scenarioId), hay = (s.title + ' ' + s.text).toLowerCase();
    var wait = state.mocklog.filter(function (x) { return x.match && !x.answer && x.match.toLowerCase().split(/\s+/).filter(Boolean).every(function (w) { return hay.indexOf(w) !== -1; }); })[0];
    if (wait) { m.logId = wait.id; saveUI(); }
    var r = mocklogCurrent(); if (!r) return;
    if (wait) { r.at = wait.at; r.match = ''; r.note = ''; r.marks = wait.marks; }
    else r.note = 'Saved from your last session in this browser. Feedback from before Past mock exams existed wasn\'t stored: press "Mark it now" or "Add feedback I copied".';
    mocklogPut(r);
  }
  function renderMocklogCount() { var c = $('#mlCount'); if (c) c.textContent = String(state.mocklog.length); }

  /* ---- the Past mock exams window ---- */
  function openMocklog(id) { ml.open = id || null; ml.paste = false; renderMocklog(); openModal($('#mocklogModal')); }
  function mlDate(t) { return t ? new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''; }
  function mlBest(r) { var ms = r.marks.filter(function (m) { return m.mark != null; }); return ms.length ? ms[ms.length - 1].mark : null; }
  function mlBand(n) { return n == null ? '' : n >= 70 ? 'First' : n >= 60 ? '2:1' : n >= 50 ? '2:2' : n >= 40 ? 'Third' : 'Fail'; }
  function renderMocklog() {
    var body = $('#mlBody'), foot = $('#mlFoot'); if (!body) return;
    var r = ml.open && mocklogById(ml.open);
    if (!r) {
      ml.open = null;
      var list = state.mocklog.slice().sort(function (a, b) { return b.at - a.at; });
      body.innerHTML = !list.length ? '<p class="muted">No mock exams yet. Every problem question you write an answer to is kept here, with the feedback on it.</p>' :
        '<div class="ml-list">' + list.map(function (x) {
          var mk = mlBest(x);
          return '<button type="button" class="ml-row" data-ml="open" data-id="' + esc(x.id) + '"><span class="ml-main"><b>' + esc(x.title) + '</b><small>' + esc(MODULE_LABEL[x.module] || x.module) + (x.topic ? ' · ' + esc(x.topic) : '') + ' · ' + mlDate(x.at) + ' · ' + plural(x.words, 'word') + '</small></span>' +
            '<span class="ml-mark' + (mk == null ? ' none' : '') + '">' + (mk == null ? (x.marks.length ? 'marked' : 'not marked') : mk + '<small>/100</small>') + '</span></button>';
        }).join('') + '</div>';
      foot.innerHTML = '<span class="foot-note spacer">Saved to your library as you write, with every piece of feedback.</span><button type="button" class="btn" data-close>Close</button>';
      return;
    }
    var mk = mlBest(r);
    var h = '<button type="button" class="btn btn-sm" data-ml="list">‹ All mock exams</button>' +
      '<div class="ml-head"><h3>' + esc(r.title) + '</h3><div class="ml-sub"><span class="chip">' + esc(MODULE_LABEL[r.module] || r.module) + '</span>' + (r.topic ? '<span class="chip">' + esc(r.topic) + '</span>' : '') + '<span class="muted">' + mlDate(r.at) + ' · ' + plural(r.words, 'word') + '</span>' +
      (mk != null ? '<span class="ml-mark">' + mk + '<small>/100 · ' + mlBand(mk) + '</small></span>' : '') + '</div></div>' +
      (r.note && (!r.marks.length || !r.answer) ? '<p class="ml-note">' + esc(r.note) + '</p>' : '') +
      (r.text ? '<details class="disclosure"><summary>The question</summary><div class="disc-body scenario">' + esc(r.text) + '</div></details>' : '') +
      (r.issues.length ? '<details class="disclosure"><summary>Issues it was written to test</summary><div class="disc-body"><ul>' + r.issues.map(function (i) { return '<li>' + esc(i) + '</li>'; }).join('') + '</ul></div></details>' : '') +
      (r.answer ? '<details class="disclosure"' + (r.marks.length ? '' : ' open') + '><summary>Your answer</summary><div class="disc-body ml-answer">' + esc(r.answer) + '</div></details>' : '') +
      '<h4 class="ml-h">Feedback' + (r.marks.length > 1 ? ' (' + r.marks.length + ' markings, newest first)' : '') + '</h4>';
    if (ml.busy) h += '<div class="grade-note"><div class="ask-text thinking" id="mlLive">Marking your answer… this can take up to a minute.</div></div>';
    if (ml.paste) h += '<div class="ml-paste"><label for="mlPasteBox"><b>Paste the feedback you copied</b></label><textarea id="mlPasteBox" rows="10" placeholder="Paste the whole feedback here"></textarea></div>';
    h += r.marks.length ? r.marks.slice().reverse().map(function (m) {
      return '<div class="grade-note ml-fb"><div class="ml-fbh"><b>' + mlDate(m.at) + '</b>' + (m.mark != null ? ' · ' + m.mark + '/100' : '') + (m.status === 'partial' ? ' · <span class="ml-warn">stopped part-way</span>' : m.status === 'pasted' ? ' · pasted in' : '') + '</div><div class="ask-text">' + formatAnswer(m.text) + '</div></div>';
    }).join('') : (ml.busy ? '' : '<p class="muted">No feedback saved for this one yet.</p>');
    body.innerHTML = h;
    foot.innerHTML = '<button type="button" class="btn btn-danger" data-ml="del" data-id="' + esc(r.id) + '">Delete</button><span class="spacer"></span>' +
      (ml.paste ? '<button type="button" class="btn" data-ml="pastecancel">Cancel</button><button type="button" class="btn btn-primary" data-ml="pastesave">Save feedback</button>' :
        '<button type="button" class="btn" data-ml="paste">📋 Add feedback I copied</button>' + (r.answer ? '<button type="button" class="btn" data-ml="resume" title="Open this question and answer in the mock exam window">✎ Carry on with it</button>' : '') +
        (claudeCaps.sample && r.answer ? '<button type="button" class="btn btn-primary" data-ml="mark"' + (ml.busy ? ' disabled' : '') + '>✓ Mark it ' + (r.marks.length ? 'again' : 'now') + '</button>' : ''));
  }
  function mlScenario(r) { return { id: r.scenarioId || 'saved', module: r.module, topic: r.topic, title: r.title, text: r.text, issues: r.issues, keywords: r.keywords, cardIds: r.cardIds }; }
  function mocklogMark(r) {
    if (ml.busy || !claudeCaps.sample || !r.answer.trim()) return;
    ml.busy = true; renderMocklog();
    var ctl = ml.ctl = new AbortController(), got = '';
    claudeCaps.sample(buildGradingPrompt(mlScenario(r), r.answer), { cache: false, signal: ctl.signal, modelTier: 'complex', onText: function (u) { got = u.text; var el = $('#mlLive'); if (el) { el.classList.remove('thinking'); el.innerHTML = formatAnswer(u.text); } } })
      .then(function (res) { return mocklogMarked(r.id, res.text, 'done'); }, function (err) {
        if (err && err.text) return mocklogMarked(r.id, err.text, 'partial');
        toast(sampleErrorText(err), { type: 'error' }); if (got) return mocklogMarked(r.id, got, 'partial');
      }).then(function () { ml.busy = false; ml.ctl = null; if (!$('#mocklogModal').hidden) renderMocklog(); });
  }
  function mocklogAction(a, id) {
    var r = mocklogById(id || ml.open);
    if (a === 'open') { ml.open = id; ml.paste = false; renderMocklog(); $('#mlBody').scrollTop = 0; return; }
    if (a === 'list') { ml.open = null; ml.paste = false; renderMocklog(); return; }
    if (!r) return;
    if (a === 'mark') return mocklogMark(r);
    if (a === 'paste') { ml.paste = true; renderMocklog(); var b = $('#mlPasteBox'); if (b) b.focus(); return; }
    if (a === 'pastecancel') { ml.paste = false; renderMocklog(); return; }
    if (a === 'pastesave') { var t = ($('#mlPasteBox').value || '').trim(); if (!t) { toast('Paste the feedback first.', { type: 'error' }); return; } ml.paste = false; mocklogMarked(r.id, t, 'pasted').then(renderMocklog); return; }
    if (a === 'resume') {
      mocklogDraft(true).then(function () {
        var s = mlScenario(r); if (!scenarioById(s.id)) { s.id = 'custom-' + r.id; state.settings.mock.custom = s; }
        state.settings.mock.scenarioId = s.id; state.settings.mock.answer = r.answer; state.settings.mock.logId = r.id; saveUI();
        closeModal($('#mocklogModal')); openMock();
      });
      return;
    }
    if (a === 'del') {
      dialog({ title: 'Delete this mock exam?', message: 'Its answer and all its feedback will be gone for good.', buttons: [{ label: 'Keep it', value: false }, { label: 'Delete', value: true, style: 'btn-danger' }] }).then(function (ok) {
        if (!ok) return; deleteMocklog(r.id); ml.open = null; renderMocklog();
      });
    }
  }
