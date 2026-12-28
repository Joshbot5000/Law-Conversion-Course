  /* ------------------------------------------------------------------
     U5b. PAST QUIZZES — every SBAQ quiz you do is kept, so you can go back
          and see which questions you struggled on (owner: "after I click
          off of them they disappear forever"). Each quiz is saved as you
          answer (so closing the window part-way loses nothing): the date,
          the mode, the score and EVERY question with its options, your
          answer, the best answer and the explanation.
          Stored as `quizlog/<id>` in claude.ai (the friends' edition keeps
          it in each friend's own private area), or in this browser under
          `lawRevisionApp.v1.quizlog`. In backups.
          Record: {id, at, updatedAt, mode: 'quiz'|'practice', timed, module,
            topics, total, answered, score, timeUsed, finished, partial, note,
            items: [{topic, level, stem, question, options[5], answer,
                     chosen (null = not answered), explanation, cards, mistakeId,
                     conf ('sure'|'think'|'guess', only when rated — older records have none)}]}
     ------------------------------------------------------------------ */
  var QL_KEY = 'lawRevisionApp.v1.quizlog';
  var QL_MAX = 300, QL_LOCAL_MAX = 60;
  var ql = { open: null, filter: 'wrong', timer: null, pending: {} };
  state.quizlog = [];

  function sanitizeQlItem(q) {
    if (!q || typeof q !== 'object') return null;
    var opts = Array.isArray(q.options) ? q.options.slice(0, 5).map(function (o) { return cleanString(o, 600); }) : [];
    var ans = Math.round(num(q.answer, -1)), ch = q.chosen == null ? null : Math.round(num(q.chosen, -1));
    if (opts.length < 2 || ans < 0 || ans >= opts.length || (ch !== null && (ch < 0 || ch >= opts.length))) return null;
    var out = { topic: cleanString(q.topic, 220), level: Math.max(1, Math.min(5, Math.round(num(q.level, 3)))), stem: cleanString(q.stem, 3000), question: cleanString(q.question, 800),
      options: opts, answer: ans, chosen: ch, explanation: cleanString(q.explanation, 2500),
      why: Array.isArray(q.why) && q.why.length === opts.length ? q.why.map(function (w) { return cleanString(w, 600); }) : null,
      cards: Array.isArray(q.cards) ? q.cards.filter(function (x) { return typeof x === 'string'; }).slice(0, 8) : [], mistakeId: typeof q.mistakeId === 'string' ? q.mistakeId.slice(0, 60) : '' };
    if (q.conf === 'sure' || q.conf === 'think' || q.conf === 'guess') out.conf = q.conf;
    if (q.checked === 2) out.checked = 2;
    if (q.audited === true) { out.audited = true; out.auditNote = cleanString(q.auditNote, 300); }
    if (q.keyFixed === true) out.keyFixed = true;
    return out;
  }
  function sanitizeQuizlog(r) {
    if (!r || typeof r !== 'object' || typeof r.id !== 'string') return null;
    var items = (Array.isArray(r.items) ? r.items : []).map(sanitizeQlItem).filter(Boolean).slice(0, 60);
    return {
      id: r.id.replace(/[^A-Za-z0-9_\-]/g, '-').slice(0, 60), at: Math.max(0, num(r.at, 0)), updatedAt: Math.max(0, num(r.updatedAt, 0)),
      mode: r.mode === 'practice' ? 'practice' : 'quiz', timed: r.timed === true, module: cleanString(r.module, 40),
      topics: Array.isArray(r.topics) ? r.topics.filter(function (t) { return typeof t === 'string'; }).slice(0, 40).map(function (t) { return t.slice(0, 220); }) : [],
      total: Math.max(0, Math.round(num(r.total, items.length))), answered: Math.max(0, Math.round(num(r.answered, 0))), score: Math.max(0, Math.round(num(r.score, 0))),
      timeUsed: Math.max(0, Math.round(num(r.timeUsed, 0))), finished: r.finished === true, partial: r.partial === true, note: cleanString(r.note, 600), items: items
    };
  }

  /* ---- loading and saving ---- */
  function loadLocalQuizlog() {
    var d = null; try { d = JSON.parse(kvGet(QL_KEY) || '[]'); } catch (e) { d = []; }
    state.quizlog = (Array.isArray(d) ? d : []).map(sanitizeQuizlog).filter(Boolean);
  }
  function writeLocalQuizlog() {
    state.quizlog.sort(function (a, b) { return b.at - a.at; });
    var keep = state.quizlog.slice(0, QL_LOCAL_MAX);
    try { kvSet(QL_KEY, JSON.stringify(keep)); } catch (e) { toast('Your past quizzes couldn\'t be saved in this browser. Export a backup.', { type: 'error', timeout: 8000 }); }
  }
  function startQuizlogCloud(db) {
    db.collection('quizlog').onSnapshot(function (snap) {
      var mine = {}; state.quizlog.forEach(function (r) { if (ql.pending[r.id]) mine[r.id] = r; });
      var list = snap.docs.map(function (d) { return sanitizeQuizlog(d.data()); }).filter(Boolean).map(function (r) { var m = mine[r.id]; delete mine[r.id]; return m || r; });
      Object.keys(mine).forEach(function (id) { list.push(mine[id]); });
      state.quizlog = list;
      renderQuizlogCount();
      if (qz && qz.step === 'history' && !$('#quizModal').hidden) renderQuiz();
    }, function () { /* stays as it is for this visit */ });
  }
  function persistQuizlog(r) {
    if (store.mode === 'local') { writeLocalQuizlog(); return Promise.resolve(); }
    if (store.mode !== 'cloud' || !claudeCaps.db) return Promise.resolve();
    ql.pending[r.id] = true;
    return claudeCaps.db.collection('quizlog').doc(r.id).set(JSON.parse(JSON.stringify(r))).then(function () { ql.pending[r.id] = false; }, function (err) {
      ql.pending[r.id] = false;
      setSync('error', err && err.code === 'quota_exceeded' ? 'Your claude.ai storage is full' : 'A quiz couldn\'t be saved to Past quizzes');
    });
  }
  function deleteQuizlog(id) {
    state.quizlog = state.quizlog.filter(function (r) { return r.id !== id; });
    if (store.mode === 'local') writeLocalQuizlog();
    else if (store.mode === 'cloud' && claudeCaps.db) claudeCaps.db.collection('quizlog').doc(id).delete().then(null, function () { toast('It couldn\'t be deleted. Try again.', { type: 'error' }); });
    renderQuizlogCount();
  }
  // Oldest go first once there are more than QL_MAX.
  function pruneQuizlog() {
    if (state.quizlog.length <= QL_MAX) return;
    state.quizlog.slice().sort(function (a, b) { return a.at - b.at; }).slice(0, state.quizlog.length - QL_MAX).forEach(function (r) { deleteQuizlog(r.id); });
  }
  function importQuizlog(list) {
    if (!Array.isArray(list)) return Promise.resolve(0);
    var have = {}; state.quizlog.forEach(function (r) { have[r.id] = true; });
    var todo = list.map(sanitizeQuizlog).filter(function (r) { return r && !have[r.id]; });
    todo.forEach(function (r) { state.quizlog.push(r); });
    if (store.mode === 'local') { writeLocalQuizlog(); renderQuizlogCount(); return Promise.resolve(todo.length); }
    return todo.reduce(function (p, r) { return p.then(function () { return persistQuizlog(r); }); }, Promise.resolve()).then(function () { renderQuizlogCount(); return todo.length; });
  }

  /* ---- recording the quiz in progress (called after every answer and when it ends) ---- */
  function quizlogFromQz() {
    if (!qz || !qz.questions || !qz.questions.length) return null;
    if (!qz.logId) { qz.logId = uid('qz'); qz.logAt = Date.now(); }
    var items = [], answered = 0, score = 0, topics = {};
    qz.questions.forEach(function (q, i) {
      var a = qz.answers[i];
      if (a == null && !(qz.timed && qz.finished)) return;   // a practice quiz keeps what you've answered; a submitted exam keeps every question
      var it = sanitizeQlItem({ topic: q.topic, level: q.level, stem: q.stem, question: q.question, options: q.options, answer: q.answer, chosen: a == null ? null : a, explanation: q.explanation, why: q.why, cards: q.cards, mistakeId: q.mistakeId, conf: q.conf, checked: q.checked });
      if (!it) return;
      items.push(it); topics[q.topic] = true;
      if (a != null) { answered++; if (a === q.answer) score++; }
    });
    if (!answered) return null;
    return sanitizeQuizlog({ id: qz.logId, at: qz.logAt, updatedAt: Date.now(), mode: qz.mode === 'practice' ? 'practice' : 'quiz', timed: !!qz.timed, module: qz.module || '',
      topics: Object.keys(topics), total: qz.timed ? qz.total : answered, answered: answered, score: score, timeUsed: qz.timeUsed || 0, finished: !!qz.finished, items: items });
  }
  function quizlogSave(now) {
    clearTimeout(ql.timer);
    var go = function () {
      var r = quizlogFromQz(); if (!r) return;
      state.quizlog = state.quizlog.filter(function (x) { return x.id !== r.id; }); state.quizlog.push(r);
      persistQuizlog(r); pruneQuizlog(); renderQuizlogCount();
    };
    if (now) go(); else ql.timer = setTimeout(go, 600);
  }

  /* ---- the "Past quizzes" view (inside the quiz window) ---- */
  function renderQuizlogCount() { var c = $('#qlCount'); if (c) c.textContent = String(state.quizlog.length); }
  function qlWhen(ms) { var d = new Date(ms); return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) + ' · ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); }
  function qlKind(r) { return r.mode === 'practice' ? 'Mistakes practice' : r.timed ? 'Timed exam' : 'Practice quiz'; }
  function qlTopicNames(r) { return r.topics.map(function (k) { return k.split('|').slice(1).join('|') || k; }); }
  function quizlogHTML() {
    qcCssOnce();
    if (ql.open) {
      var r = state.quizlog.filter(function (x) { return x.id === ql.open; })[0];
      if (r) return quizlogOneHTML(r);
      ql.open = null;
    }
    var list = state.quizlog.slice().sort(function (a, b) { return b.at - a.at; });
    if (!list.length) return '<div class="empty" style="padding:24px 16px"><h3>No past quizzes yet</h3><p>Every quiz you do from now on is saved here as you answer: the questions, your answers, the mark and the explanations.</p></div>';
    return '<p class="muted" style="margin-top:0">Every quiz you\'ve done, newest first. Open one to go over the questions you struggled on.</p><div class="rn-list ql-list">' + list.map(function (r) {
      var blind = r.items.filter(function (q) { return q.conf === 'sure' && q.chosen != null && q.chosen !== q.answer; }).length;
      var wrong = r.items.filter(function (q) { return q.chosen !== q.answer; }).length, pct = r.total ? Math.round(r.score / r.total * 100) : 0, names = qlTopicNames(r);
      return '<div class="rn-item ql-item"><div class="ql-score ' + (pct >= 70 ? 'good' : pct >= 50 ? 'mid' : 'low') + '"><b>' + r.score + '/' + r.total + '</b><small>' + pct + '%</small></div>' +
        '<div class="rn-item-text"><b>' + esc(qlKind(r)) + (r.module && MODULE_LABEL[r.module] ? ' · ' + esc(MODULE_LABEL[r.module]) : '') + '</b><span>' + esc(qlWhen(r.at)) + (wrong ? ' · ' + plural(wrong, 'question') + ' to go over' : ' · all right') + (blind ? ' · <b class="pg-blind-n">⚠ ' + plural(blind, 'blind spot') + '</b>' : '') + (r.finished ? '' : ' · stopped part-way') + '</span>' +
        '<small>' + esc(names.slice(0, 4).join(' · ') + (names.length > 4 ? ' and ' + (names.length - 4) + ' more' : '')) + '</small></div>' +
        '<div class="rn-item-tools"><button type="button" class="btn btn-sm btn-primary" data-qz="log-open" data-i="' + esc(r.id) + '">Review</button></div></div>';
    }).join('') + '</div>';
  }
  function quizlogOneHTML(r) {
    var byTopic = {}, wrongIdx = [];
    r.items.forEach(function (q, i) { var t = byTopic[q.topic] = byTopic[q.topic] || { n: 0, r: 0 }; t.n++; if (q.chosen === q.answer) t.r++; else wrongIdx.push(i); });
    var rightIdx = r.items.map(function (q, i) { return i; }).filter(function (i) { return r.items[i].chosen === r.items[i].answer; });
    var item = function (open) { return function (i) { return reviewItemHTML(r.items[i], r.items[i].chosen, null, open, r.items.length > 1 ? i : null); }; };
    var open = r.items.map(function (q) { return q.mistakeId; }).filter(function (id) { var m = id && mistakeById(id); return m && !m.resolved; });
    return '<div class="ql-head"><div class="rv-done"><h3>' + r.score + ' / ' + r.total + '</h3><p class="muted">' + esc(qlKind(r)) + ' · ' + esc(qlWhen(r.at)) + (r.timed && !r.partial ? ' · time used ' + fmtClock(r.timeUsed) : '') + '</p></div></div>' +
      (r.note ? '<p class="step-note">' + esc(r.note) + '</p>' : '') +
      qcCalibHTML(r.items.map(function (q, i) { return { q: q, chosen: q.chosen, n: r.items.length > 1 ? i : null }; }), 'log') +
      '<div class="qz-results">' + Object.keys(byTopic).map(function (k) { var t = byTopic[k]; return '<div class="qz-res"><span>' + esc(topicLabel(k)) + '</span><b>' + t.r + '/' + t.n + '</b><small></small></div>'; }).join('') + '</div>' +
      (r.partial && r.topics.length > Object.keys(byTopic).length ? '<p class="muted ql-topics">Topics in this quiz: ' + esc(qlTopicNames(r).join(' · ')) + '</p>' : '') +
      (open.length ? '<div class="qz-practise-all"><div><b>Turn these mistakes into strengths</b><span>Fresh questions on exactly the points you got wrong here.</span></div><button type="button" class="btn btn-primary" data-qz="log-practise" data-i="' + esc(r.id) + '">✦ Practise ' + (open.length === 1 ? 'this mistake' : 'these ' + open.length + ' mistakes') + '</button></div>' : '') +
      // Every question is kept: the ones to go over first (open), then the ones you got right (one tap to open the group).
      '<div class="qr-head-row ql-grp-wrong"><h4>✗ To go over (' + wrongIdx.length + ')</h4></div>' +
      '<div class="qr-list">' + (wrongIdx.length ? wrongIdx.map(item(true)).join('') : '<p class="muted">None — you got every question right.</p>') + '</div>' +
      '<details class="ql-grp-right"' + (ql.filter === 'all' || !wrongIdx.length ? ' open' : '') + '><summary><h4>✓ Got right (' + rightIdx.length + ')</h4><span class="muted">' + (rightIdx.length ? 'Tap to show or hide' : '') + '</span></summary>' +
        '<div class="qr-list">' + (rightIdx.length ? rightIdx.map(item(false)).join('') : '<p class="muted">' + (r.partial ? 'Not available for this quiz: it was done before Past quizzes existed, when right answers weren\'t kept.' : 'None this time.') + '</p>') + '</div></details>';
  }
  function quizlogFoot() {
    if (ql.open) return '<button type="button" class="btn" data-qz="log-back">← All past quizzes</button><button type="button" class="btn btn-ghost" data-qz="log-delete" data-i="' + esc(ql.open) + '">Delete</button><span class="spacer"></span><button type="button" class="btn" data-close>Close</button>';
    return '<button type="button" class="btn" data-qz="log-close">← New quiz</button><span class="spacer"></span><button type="button" class="btn" data-close>Close</button>';
  }
  // Returns true when it handled the action.
  function quizlogAction(a, arg) {
    if (a === 'log') { qz.backStep = qz.step === 'history' ? qz.backStep : qz.step; qz.step = 'history'; ql.open = null; renderQuiz(); }
    else if (a === 'log-close') { qz.step = qz.backStep && qz.backStep !== 'history' ? qz.backStep : 'setup'; ql.open = null; renderQuiz(); }
    else if (a === 'log-open') { ql.open = arg; ql.filter = 'wrong'; renderQuiz(); var b = $('#quizBody'); if (b) b.scrollTop = 0; }
    else if (a === 'log-back') { ql.open = null; renderQuiz(); }
    else if (a === 'log-wrong' || a === 'log-all') { ql.filter = a === 'log-wrong' ? 'wrong' : 'all'; renderQuiz(); }
    else if (a === 'log-practise') {
      var r = state.quizlog.filter(function (x) { return x.id === arg; })[0];
      if (r) startPractice(r.items.map(function (q) { return q.mistakeId; }).filter(Boolean));
    }
    else if (a === 'log-delete') {
      dialog({ title: 'Delete this quiz from Past quizzes?', message: 'Its questions and mark are removed from Past quizzes. Your mistakes log and quiz levels are not affected.', buttons: [{ label: 'Cancel', value: false }, { label: 'Delete', value: true, style: 'btn-danger' }] })
        .then(function (yes) { if (!yes) return; deleteQuizlog(arg); ql.open = null; renderQuiz(); toast('Deleted from Past quizzes.'); });
    }
    else return false;
    return true;
  }
