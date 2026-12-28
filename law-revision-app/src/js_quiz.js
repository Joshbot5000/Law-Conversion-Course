  /* ------------------------------------------------------------------
     T. QUIZ — single best answer questions written from your cards.
        Several topics per quiz, up to 40 questions written in batches,
        difficulty that follows how you are doing in each topic, varied
        question styles, and checks that the right answer never stands out.
     ------------------------------------------------------------------ */
  var qz = null;
  var QZ_BATCH = 5;
  // Every level is written in the law-school / SQE1 single-best-answer style (see SBA_STYLE below);
  // the levels differ in how many issues interact and how close the distractors are.
  var QZ_LEVELS = {
    1: { name: 'Foundation', brief: 'Foundation: one clear issue on the facts. The best answer states the rule and applies it; distractors are neighbouring doctrines a weaker student confuses it with (e.g. fraud for theft, consent for contributory negligence).' },
    2: { name: 'Developing', brief: 'Developing: one issue, but the student must apply the rule to the facts to reach the outcome; include the right conclusion for the wrong reason, and a true statement of law that does not answer the question.' },
    3: { name: 'Standard', brief: 'Standard (law-school / SQE1 level): the facts include a detail that decides the outcome and at least one that is irrelevant or misleading; the options are reasoned "Yes, because… / No, because…" style statements, two of which share the same conclusion and differ only in the legal reason; one distractor is true but incomplete, and the best answer is the most complete and precise.' },
    4: { name: 'Hard', brief: 'Hard: two rules, or a rule and its exception or limit, interact (or two parties with different positions); the decisive point turns on one subtle fact. Several options begin with identical wording and differ in one clause; distractors include correct law that does not apply on these facts and the right outcome for the wrong reason.' },
    5: { name: 'Expert', brief: 'Expert: multi-step reasoning (rule → exception → limit, or several items or parties each failing for a different reason); every option is partly right and only careful analysis of the decisive fact identifies the best answer. Distractors are the mistakes a strong student makes under time pressure.' }
  };
  // Question shapes seen in law-school and SQE1 papers; rotated so every batch varies.
  var QZ_TYPES = [
    'Reasoned outcome: "Which of the following statements best explains whether [party] will succeed / be liable / be able to rely on [defence]?" — options start "Yes, because…" or "No, because…" (at least two of each), each giving a different legal reason.',
    'Correct statement: "Which one of the following statements is correct in relation to [party]\'s liability / position?" — five full statements of the legal position, only one accurate on these facts.',
    'Several items: the scenario describes several items, acts or events (four or five); the question asks which ONE satisfies a legal requirement (e.g. which item has the actus reus been satisfied for) — each option names one item, and each wrong item fails for a DIFFERENT legal reason.',
    'Two parties: the scenario involves two potential claimants (or defendants) with different positions; options say who succeeds and why (e.g. "Only the first… because…", "Neither… because…", "Both… because…"), with near-identical openings differing in the reason.',
    'Concept answer: "Which [measure of damages / remedy / defence / type of term / ground] is a court most likely to award / find?" — options are short legal terms or concepts of similar length (2-6 words each).',
    'Calculation: "What damages / sum can the client recover?" — options are different figures, each with a short reason reflecting a different (mis)application of the rule. Use ONLY if the card\'s rule genuinely involves working out a sum; otherwise use the reasoned-outcome shape.',
    'Advice: "You have been asked to advise [client]. Which of the following best describes the legal position?" — options are statements of the position, including one absolute statement ("never", "always", "any") that overstates the law.',
    'Does it satisfy / breach the rule: "Does [conduct] breach / satisfy [the doctrine or rule]?" — options "Yes, because…" / "No, because…", with one correct reason; for constitutional or statutory points the scenario may describe a fictitious Act, saying it is fictitious.'
  ];
  // How law-school / SQE1 single-best-answer questions read (the owner's examples, described in our own words).
  var SBA_STYLE = [
    'STYLE — write like a law-school / SQE1 paper:',
    '- Describe people by role, not by name: "a client", "a solicitor", "a builder", "the claimant", "a student", "the deceased\'s daughter". Use professional framing in about half the questions ("A solicitor acts for…", "A solicitor has been instructed by…", "You have been asked to advise…"); otherwise a plain factual scenario.',
    '- Scenarios of 70-160 words with concrete, realistic detail (ages, sums, dates, what each person knew or intended), including the one fact that decides the answer and at least one detail that is irrelevant or a red herring.',
    '- Options are complete legal statements with a reason, not bare conclusions (except for the concept-answer shape). Two or three options share the same opening words and differ only in the legal reason, so the student must judge WHY, not just WHETHER.',
    '- Include, across the five options: the right conclusion for the wrong reason; a true statement of law that is incomplete or does not answer the question (the best answer is the most complete and precise one); a neighbouring doctrine confused with the right one (e.g. remoteness instead of duty, consent instead of contributory negligence, fraud instead of theft); and the wrong party or wrong element.',
    '- Do not let absolute words ("never", "always", "any") appear only in wrong options; if one wrong option is absolute, word the others so that wording alone gives nothing away.'
  ].join('\n');
  var QZ_SETTINGS = ['a small family business', 'an online sale', 'a construction project', 'a sports club', 'a technology start-up', 'farming', 'a charity', 'a landlord and tenant', 'an art dealer', 'a car sale between private individuals', 'a catering company', 'a music festival', 'a university student', 'a shipping or logistics firm', 'a care home', 'a wedding supplier', 'a local council', 'a bakery chain', 'a vintage clothes shop', 'a removals company'];
  var QZ_HIST_KEY = 'lawRevisionApp.quizHistory';

  function qzHistory() {
    var h = null;
    try { h = JSON.parse(window.localStorage.getItem(QZ_HIST_KEY) || 'null'); } catch (e) { h = null; }
    if (!h || typeof h !== 'object') h = {};
    if (!h.cards || typeof h.cards !== 'object') h.cards = {};
    if (!Array.isArray(h.stems)) h.stems = [];
    return h;
  }
  function saveQzHistory(h) {
    h.stems = h.stems.slice(-80);
    var ids = Object.keys(h.cards);
    if (ids.length > 1500) ids.sort(function (a, b) { return h.cards[a].last < h.cards[b].last ? -1 : 1; }).slice(0, ids.length - 1500).forEach(function (id) { delete h.cards[id]; });
    try { window.localStorage.setItem(QZ_HIST_KEY, JSON.stringify(h)); } catch (e) { /* not critical */ }
  }
  function topicKey(e) { return e.module + '|' + e.topic; }
  function topicLabel(key) { var p = key.split('|'); return (state.filter === 'all' || !qz || qz.module === 'all' ? MODULE_LABEL[p[0]] + ' › ' : '') + p.slice(1).join('|'); }
  function quizTopicList(module) {
    var counts = {};
    state.entries.forEach(function (e) {
      if ((module === 'all' || e.module === module) && e.topic && e.ratio) { var k = topicKey(e); counts[k] = (counts[k] || 0) + 1; }
    });
    return Object.keys(counts).filter(function (k) { return counts[k] >= 2; }).map(function (k) { var p = k.split('|'); return { key: k, module: p[0], topic: p.slice(1).join('|'), count: counts[k] }; })
      .sort(function (a, b) { return (MOD_ORDER[a.module] - MOD_ORDER[b.module]) || a.topic.localeCompare(b.topic); });
  }
  // A starting level for a topic from your review history, until quiz results take over.
  function topicLevel(key) {
    var s = state.prefs.qstats[key];
    if (s) return s.lv;
    var cards = state.entries.filter(function (e) { return topicKey(e) === key; });
    var seen = cards.filter(function (e) { return state.progress[e.id]; });
    if (!seen.length) return 3;
    var lapses = 0, strong = 0;
    seen.forEach(function (e) { var p = state.progress[e.id]; lapses += p.lapses; if (p.ivl >= 21) strong++; });
    var lv = 3 - Math.min(1, lapses / seen.length) + 1.5 * strong / seen.length;
    return Math.max(1, Math.min(5, lv));
  }
  function levelName(lv) { return QZ_LEVELS[Math.max(1, Math.min(5, Math.round(lv)))].name; }

  function openQuiz() {
    if (!qz || qz.finished || !qz.questions || !qz.questions.length) {
      var prev = qz || {};
      qz = { step: 'setup', module: prev.module || state.filter, topics: prev.topics || [], sources: prev.sources || [], focus: prev.focus || 'mixed', n: prev.n || 10, diff: prev.diff || 'adaptive', timed: prev.mode !== 'practice' && prev.timed === true };
    }
    renderQuiz();
    openModal($('#quizModal'));
  }
  function renderQuiz() {
    var body = $('#quizBody'), foot = $('#quizFoot');
    foot.classList.remove('qc-sticky');
    if (qz.step === 'setup') {
      var list = quizTopicList(qz.module), valid = {};
      list.forEach(function (t) { valid[t.key] = true; });
      qz.topics = qz.topics.filter(function (k) { return valid[k]; });
      var lastMod = null;
      var topicsHtml = list.map(function (t) {
        var head = qz.module === 'all' && t.module !== lastMod ? '<div class="qz-mod">' + esc(MODULE_LABEL[t.module]) + '</div>' : '';
        lastMod = t.module;
        var s = state.prefs.qstats[t.key];
        return head + '<label class="qz-topic"><input type="checkbox" data-topic="' + esc(t.key) + '"' + (qz.topics.indexOf(t.key) !== -1 ? ' checked' : '') + '>' +
          '<span>' + esc(t.topic) + '</span><small>' + t.count + ' cards' + (s ? ' · ' + s.r + '/' + s.n + ' right · ' + levelName(s.lv) : '') + '</small></label>';
      }).join('');
      var ns = [5, 10, 15, 20, 30, 40];
      body.innerHTML = '<p class="muted" style="margin-top:0">Exam-style single best answer questions that test whether you can <b>apply</b> your cards. Every question is built only from the law on your cards, and each answer links back to them.</p>' +
        '<div class="form-grid">' +
        '<div class="form-field"><label class="lbl" for="qzModule">Module</label><select id="qzModule"><option value="all">All modules</option>' + moduleOptions(qz.module) + '</select></div>' +
        '<div class="form-field"><label class="lbl" for="qzN">Questions</label><select id="qzN">' + ns.map(function (n) { return '<option' + (qz.n === n ? ' selected' : '') + '>' + n + '</option>'; }).join('') + '</select></div>' +
        '<div class="form-field"><label class="lbl" for="qzFocus">Cards to draw on</label><select id="qzFocus"><option value="mixed">A rotating mix</option><option value="weak"' + (qz.focus === 'weak' ? ' selected' : '') + '>Ones I find hard or are due</option><option value="key"' + (qz.focus === 'key' ? ' selected' : '') + '>★ Key authorities first</option></select></div>' +
        '<div class="form-field"><label class="lbl" for="qzDiff">Difficulty</label><select id="qzDiff"><option value="adaptive">Adaptive – follows how I\'m doing</option>' +
          [1, 2, 3, 4, 5].map(function (l) { return '<option value="' + l + '"' + (String(qz.diff) === String(l) ? ' selected' : '') + '>' + QZ_LEVELS[l].name + ' only</option>'; }).join('') + '</select></div>' +
        '<div class="form-field full"><label class="lbl" for="qzTimed">Mode</label><select id="qzTimed"><option value="practice">Practice — see the answer after each question</option>' +
          '<option value="timed"' + (qz.timed ? ' selected' : '') + '>Timed exam — SQE pace (1 min 42 s a question), results at the end</option></select></div>' +
        (EDITION !== 'friends' ? qcSetupHTML() : '') +
        '</div>' +
        '<div class="qz-topics-head"><span class="lbl">Topics <span class="muted">(' + (qz.topics.length ? qz.topics.length + ' selected' : 'none ticked = every topic') + ')</span></span>' +
          '<span><button type="button" class="linklike" data-qz="all-topics">Select all</button> · <button type="button" class="linklike" data-qz="no-topics">Clear</button></span></div>' +
        '<div class="qz-topics">' + (topicsHtml || '<p class="muted">Add cards with topics to choose from.</p>') + '</div>' +
        quizSourcesHTML() +
        (qz.error ? '<p class="step-note warn" style="margin-top:12px">' + esc(qz.error) + '</p>' : '') +
        (claudeCaps.sample ? '' : '<p class="step-note warn" style="margin-top:12px">Quizzes are written by Claude, which works when the app is opened in claude.ai.</p>');
      foot.innerHTML = '<button type="button" class="btn" data-qz="log" title="Every quiz you\'ve done, with its questions, your answers and the explanations">📚 Past quizzes (<span id="qlCount">' + state.quizlog.length + '</span>)</button><span class="foot-note spacer">Written five at a time, so you can start straight away.</span><button type="button" class="btn" data-close>Close</button><button type="button" class="btn btn-primary" data-qz="go"' + (claudeCaps.sample ? '' : ' disabled') + '>✦ Start quiz</button>';
    } else if (qz.step === 'play') {
      var letters = 'ABCDE';
      if (qz.idx >= qz.questions.length) {
        body.innerHTML = '<div class="review-progress"><div class="bar"><i style="width:' + Math.round(qz.idx / qz.total * 100) + '%"></i></div><span>' + qz.idx + ' of ' + qz.total + ' done · ' + qz.score + ' right</span></div>' +
          (qz.batchError
            ? '<p class="step-note warn">' + esc(qz.batchError) + '</p>'
            : '<p style="margin:24px 0"><span class="spinner"></span>Writing your next questions, pitched to how you\'re doing…</p>');
        foot.innerHTML = qz.batchError ? '<button type="button" class="btn" data-qz="finish">Finish here</button><button type="button" class="btn btn-primary" data-qz="retry">Try again</button>' : '<button type="button" class="btn" data-qz="finish">Finish here</button>';
        if (qz.timed) body.insertAdjacentHTML('afterbegin', '<p class="muted qz-paused">⏸ The clock is paused while questions are written.</p>');
        return;
      }
      if (qz.timed) { renderExamQuestion(body, foot); return; }
      var q = qz.questions[qz.idx], chosen = qz.answers[qz.idx];
      var pick = chosen == null ? qcPending() : null;   // picked, waiting for "How sure?"
      qcCssOnce();
      body.innerHTML = '<div class="review-progress"><div class="bar"><i style="width:' + Math.round(qz.idx / qz.total * 100) + '%"></i></div><span>Question ' + (qz.idx + 1) + ' of ' + qz.total + ' · ' + qz.score + ' right</span></div>' +
        '<div class="qz-meta"><span class="chip">' + esc(topicLabel(q.topic)) + '</span><span class="chip qz-lv lv' + q.level + '">' + QZ_LEVELS[q.level].name + '</span>' +
          (q.target ? '<span class="chip qz-practice' + (qcTargetBlind(q) ? ' qc-chip-blind' : '') + '">' + (qcTargetBlind(q) ? '⚠ Practice on a blind spot' : 'Practice on an earlier mistake') + '</span>' : '') +
          (q.lucky ? '<span class="chip qc-chip-lucky">Rechecking a lucky guess</span>' : '') + '</div>' +
        '<div class="quiz-stem">' + esc(q.stem) + '</div><p class="quiz-q">' + esc(q.question) + '</p>' +
        '<div class="quiz-opts">' + q.options.map(function (o, i) {
          var cls = chosen == null ? (i === pick ? ' picked' : '') : i === q.answer ? ' right' : i === chosen ? ' wrong' : '';
          return '<button type="button" class="quiz-opt' + cls + '" data-opt="' + i + '"' + (chosen == null ? (pick != null ? ' aria-pressed="' + (i === pick) + '"' : '') : ' disabled') + '><span class="letter">' + letters[i] + '</span><span>' + esc(o) + '</span></button>';
        }).join('') + '</div>' +
        (pick != null ? '<p class="qc-hint" id="qcHint">You picked <b>' + letters[pick] + '</b>. How sure are you? <span>Choose below, or tap another option to change it.</span></p>' : '') +
        (chosen != null ? qcFeedbackHTML(q, chosen) + '<div class="quiz-expl"><b>' + (chosen === q.answer ? '✓ Correct: ' + letters[q.answer] + '.' : '✗ You chose ' + letters[chosen] + '. The best answer is ' + letters[q.answer] + '.') + '</b>' + qzWhyHTML(q, chosen) +
          (q.lvChange ? '<div class="qz-lvchange">' + esc(q.lvChange) + '</div>' : '') +
          (q.mastered ? '<div class="qz-lvchange">★ Mastered: you\'ve now got this point right twice, so it\'s marked as sorted in your mistakes log.</div>' : '') +
          (chosen !== q.answer ? '<div class="qz-saved">Saved to your mistakes log — you can go over it again at the end, or any time from My progress.</div>' : '') +
          '<div class="quiz-cards">' + q.cards.map(function (id) { var c = byId(id); return c ? '<button type="button" class="tag" data-peek="' + esc(id) + '">' + esc(c.name) + '</button>' : ''; }).join('') + '</div></div>' : '');
      if (pick != null) { foot.innerHTML = qcAskHTML(); foot.classList.add('qc-sticky'); return; }   // stays in reach however long the question
      foot.innerHTML = '<button type="button" class="btn" data-qz="finish" title="Stop here and go over what you\'ve answered">End quiz</button><span class="foot-note spacer">Built only from your cards. If something looks wrong, check the card.</span>' +
        (chosen != null ? '<button type="button" class="btn btn-primary" data-qz="next">' + (qz.idx + 1 < qz.total ? 'Next question' : 'See results') + '</button>' : '');
    } else if (qz.step === 'done') {
      renderQuizDone(body, foot);
    } else if (qz.step === 'history') {
      body.innerHTML = quizlogHTML(); foot.innerHTML = quizlogFoot();
    }
  }
  /* ---- timed exam mode: SQE pace, no feedback until you submit ---- */
  var QZ_SECS = 102, qzClock = null;
  function fmtClock(s) { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + pad2(s % 60); }
  function renderExamQuestion(body, foot) {
    var letters = 'ABCDE', q = qz.questions[qz.idx], chosen = qz.answers[qz.idx];
    qcCssOnce();
    var done = qz.answers.filter(function (a) { return a != null; }).length;
    // PAUSED (owner: "pause the timer … the question and scenario all needs to be hidden until I start it again").
    if (qz.paused) {
      body.innerHTML = '<div class="review-progress"><div class="bar"><i style="width:' + Math.round(done / qz.total * 100) + '%"></i></div><span>Question ' + (qz.idx + 1) + ' of ' + qz.total + ' · ' + done + ' answered</span>' +
          '<span class="qz-clock" id="qzClock" title="Time left">⏸ ' + fmtClock(qz.timeLeft) + '</span></div>' +
        '<div class="qz-pausebox"><div class="qz-pause-icon">⏸</div><h3>Exam paused</h3><p>The clock has stopped at <b>' + fmtClock(qz.timeLeft) + '</b> left. The question is hidden until you carry on.</p>' +
        '<button type="button" class="btn btn-primary" data-qz="resume">▶ Resume exam</button></div>';
      foot.innerHTML = '<span class="foot-note spacer">Paused. Your answers so far are saved.</span><button type="button" class="btn btn-primary" data-qz="resume">▶ Resume</button>';
      return;
    }
    body.innerHTML = '<div class="review-progress"><div class="bar"><i style="width:' + Math.round(done / qz.total * 100) + '%"></i></div><span>Question ' + (qz.idx + 1) + ' of ' + qz.total + ' · ' + done + ' answered</span>' +
        '<span class="qz-clock' + (qz.timeLeft <= 60 ? ' low' : '') + '" id="qzClock" title="Time left">⏱ ' + fmtClock(qz.timeLeft) + '</span>' +
        '<button type="button" class="btn btn-sm qz-pausebtn" data-qz="pause" title="Pause the clock (the question is hidden while paused)">⏸ Pause</button></div>' +
      '<div class="qz-meta"><span class="chip">' + esc(topicLabel(q.topic)) + '</span><span class="chip qz-exam-chip">Timed exam</span></div>' +
      '<div class="quiz-stem">' + esc(q.stem) + '</div><p class="quiz-q">' + esc(q.question) + '</p>' +
      '<div class="quiz-opts">' + q.options.map(function (o, i) {
        return '<button type="button" class="quiz-opt' + (chosen === i ? ' picked' : '') + '" data-opt="' + i + '" aria-pressed="' + (chosen === i) + '"><span class="letter">' + letters[i] + '</span><span>' + esc(o) + '</span></button>';
      }).join('') + '</div>' + (chosen != null && qcOn() ? qcTagRowHTML(q) : '') +
      '<p class="muted qz-exam-note">You can change your answer until you submit. Results and explanations come at the end.</p>';
    var last = qz.idx + 1 >= qz.total;
    foot.innerHTML = '<button type="button" class="btn" data-qz="submit">Submit now</button><span class="spacer"></span>' +
      (qz.idx > 0 ? '<button type="button" class="btn" data-qz="back">← Back</button>' : '') +
      '<button type="button" class="btn btn-primary" data-qz="' + (last ? 'submit' : 'next') + '">' + (last ? 'Submit answers' : (chosen == null ? 'Skip →' : 'Next →')) + '</button>';
  }
  // The clock only runs while a written question is on screen.
  function startClock() {
    clearInterval(qzClock);
    qzClock = setInterval(function () {
      // Stop for good only once the exam is over; while the first questions are being written it just waits.
      if (!qz || !qz.timed || qz.step === 'done' || qz.step === 'setup') { clearInterval(qzClock); return; }
      if (qz.step !== 'play' || qz.paused || $('#quizModal').hidden || qz.idx >= qz.questions.length) return;
      qz.timeLeft--;
      var c = $('#qzClock');
      if (c) { c.textContent = '⏱ ' + fmtClock(qz.timeLeft); c.classList.toggle('low', qz.timeLeft <= 60); }
      if (qz.timeLeft <= 0) { toast('Time\'s up — your answers have been submitted.'); submitExam(); }
    }, 1000);
  }
  function submitExam() {
    clearInterval(qzClock); qz.paused = false;
    if (qz.ctl) qz.ctl.abort();
    qz.writing = false;
    qz.score = 0;
    qz.questions.forEach(function (q, i) {
      var a = qz.answers[i];
      if (a == null) return;
      var right = a === q.answer;
      if (right) qz.score++;
      recordAnswer(q, right);
      memoryQuizAnswer(q, a, right, qcValid(q.conf));
    });
    qz.timeUsed = qz.total * QZ_SECS - qz.timeLeft;
    qz.step = 'done'; qz.finished = true;
    quizlogSave(true);
    renderQuiz();
  }
  function renderQuizDone(body, foot) {
    qcCssOnce();
    var missed = [], byTopic = {}, wrong = [], answered = 0;
    qz.questions.forEach(function (q, i) {
      if (qz.answers[i] == null) return;
      answered++;
      var t = byTopic[q.topic] = byTopic[q.topic] || { n: 0, r: 0 };
      t.n++;
      if (qz.answers[i] === q.answer) t.r++;
      else { wrong.push(i); q.cards.forEach(function (id) { if (byId(id) && missed.indexOf(id) === -1) missed.push(id); }); }
    });
    if (!qz.logged && answered) {
      qz.logged = true;
      memorySession(qz.mode === 'practice' ? 'practice' : 'quiz', answered, qz.score, Object.keys(byTopic));
      quizlogSave(true);
    }
    qz.missed = missed;
    var filter = qz.reviewFilter || (wrong.length ? 'wrong' : 'all');
    var shown = qz.questions.map(function (q, i) { return i; }).filter(function (i) { return qz.answers[i] != null && (filter === 'all' || qz.answers[i] !== qz.questions[i].answer); });
    var letters = 'ABCDE';
    var unanswered = qz.timed ? Math.max(0, qz.total - answered) : 0;
    body.innerHTML = (qz.timed ? '<p class="qz-timeline">⏱ Timed exam · time used ' + fmtClock(qz.timeUsed || 0) + ' of ' + fmtClock(qz.total * QZ_SECS) +
        (unanswered ? ' · ' + plural(unanswered, 'question') + ' not answered' : '') + '</p>' : '') +
      '<div class="rv-done"><h3>' + qz.score + ' / ' + (qz.timed ? qz.total : answered) + '</h3><p class="muted">' +
      (answered && qz.score === answered ? 'Perfect score.' : answered && qz.score / answered >= 0.6 ? 'Good work. Go over the ones you missed below.' : 'Worth another look — go over the ones you missed below.') + '</p></div>' +
      qcCalibHTML(qz.questions.map(function (q, i) { return { q: q, chosen: qz.answers[i], n: i }; }), 'done') +
      '<div class="qz-results">' + Object.keys(byTopic).map(function (k) {
        var t = byTopic[k], st = state.prefs.qstats[k];
        return '<div class="qz-res"><span>' + esc(topicLabel(k)) + '</span><b>' + t.r + '/' + t.n + '</b><small>' + (st ? 'now ' + levelName(st.lv) : '') + '</small></div>';
      }).join('') + '</div>' +
      (wrong.length ? '<div class="qz-practise-all"><div><b>Turn your mistakes into strengths</b><span>Fresh questions on exactly the points you got wrong, from new angles. Get a point right twice and it\'s marked as mastered.</span></div>' +
        '<button type="button" class="btn btn-primary" data-qz="practise-all">✦ Practise ' + (wrong.length === 1 ? 'this mistake' : 'my ' + wrong.length + ' mistakes') + '</button></div>' : '') +
      '<div class="qr-head-row"><h4>Go over your answers</h4><div class="seg" role="group" aria-label="Show">' +
        '<button type="button" class="seg-btn' + (filter === 'wrong' ? ' on' : '') + '" data-qz="show-wrong"' + (wrong.length ? '' : ' disabled') + '>Wrong (' + wrong.length + ')</button>' +
        '<button type="button" class="seg-btn' + (filter === 'all' ? ' on' : '') + '" data-qz="show-all">All (' + answered + ')</button></div></div>' +
      '<div class="qr-list">' + (shown.length ? shown.map(function (i) { return reviewItemHTML(qz.questions[i], qz.answers[i], i, filter === 'wrong'); }).join('') : '<p class="muted">Nothing to show.</p>') + '</div>' +
      (answered ? '<p class="muted ql-saved">📚 Saved to Past quizzes, with every question, your answers and the explanations, so you can come back to it any time.</p>' : '');
    foot.innerHTML = (missed.length ? '<button type="button" class="btn" data-qz="due">Add missed cards to today\'s review</button>' : '') + '<button type="button" class="btn spacer" data-qz="log">📚 Past quizzes</button>' +
      '<button type="button" class="btn" data-qz="again">New quiz</button><button type="button" class="btn btn-primary" data-close>Done</button>';
  }
  // Feedback straight after answering: the key point, then every option A-E with why it's right or wrong.
  // (Questions written before Dec 2026 have only one explanation, written before the options were shuffled.)
  // Older questions (before the 28 Dec answer check) may name options by the number/letter they had BEFORE shuffling,
  // so "Option B" can point at the wrong one: warn rather than let a stale label mislead.
  function qzStaleNote(q) {
    if (q.checked || q.audited) return '';
    var t = [q.explanation || ''].concat(q.why || []).join(' ');
    return QZ_LETTER_RE.test(t) ? '<p class="qz-stale">⚠ This older explanation refers to options by letter or number from before they were shuffled, so those labels may point at the wrong option. Go by the ✓ Best answer mark and each option\'s own words.</p>' : '';
  }
  function qzWhyHTML(q, chosen) {
    var letters = 'ABCDE';
    if (!q.why) return ' ' + esc(q.explanation) + qzStaleNote(q);
    return '<p class="qz-key"><b>Key point:</b> ' + esc(q.explanation) + '</p>' + (q.checked === 2 ? '<p class="qz-checked">✓ Answer confirmed by an independent solve, and every line of feedback checked against your cards.</p>' : q.audited ? '<p class="qz-checked">✓ Re-checked against your textbook on 28 Dec.</p>' : qzStaleNote(q)) + '<ol class="qz-why">' + q.options.map(function (o, k) {
      var cls = k === q.answer ? 'right' : k === chosen ? 'chosen' : '';
      return '<li class="' + cls + '"><span class="letter">' + letters[k] + '</span><div><span class="qz-why-tag">' + (k === q.answer ? '✓ Best answer' : '✗ Wrong') + (k === chosen ? ' · your answer' : '') + '</span>' + esc(q.why[k]) + '</div></li>';
    }).join('') + '</ol>';
  }
  // One answered question, laid out for going over afterwards (also used by the mistakes log).
  // `num` numbers the question without offering "Practise similar" (Past quizzes); chosen null = not answered.
  function reviewItemHTML(q, chosen, i, open, num) {
    var letters = 'ABCDE', right = chosen === q.answer, n = i != null ? i : num;
    var qk = qcKind(q.conf, chosen, q.answer);
    return '<details class="qr-item ' + (right ? 'is-right' : 'is-wrong') + (qk === 'blind' ? ' qc-is-blind' : qk === 'lucky' ? ' qc-is-lucky' : '') + '"' + (n != null ? ' data-qn="' + n + '"' : '') + (open ? ' open' : '') + '>' +
      '<summary><span class="qr-mark">' + (right ? '✓' : chosen == null ? '–' : '✗') + '</span><span class="qr-sum"><b>' + (n != null ? 'Q' + (n + 1) + ' · ' : '') + esc(topicLabel(q.topic)) + '</b>' +
        '<span>' + (right ? 'You answered ' + letters[chosen] + ' — correct' : chosen == null ? 'Not answered · best answer ' + letters[q.answer] : 'You chose ' + letters[chosen] + ' · best answer ' + letters[q.answer]) + '</span></span>' + qcTagHTML(q.conf, chosen, q.answer) + '</summary>' +
      '<div class="qr-body"><div class="quiz-stem">' + esc(q.stem) + '</div><p class="quiz-q">' + esc(q.question) + '</p>' +
      '<ol class="qr-opts">' + q.options.map(function (o, k) {
        var cls = k === q.answer ? 'right' : k === chosen ? 'chosen' : '';
        return '<li class="' + cls + '"><span class="letter">' + letters[k] + '</span><span>' + esc(o) +
          (q.why && q.why[k] ? '<small class="qr-why">' + (k === q.answer ? '✓ ' : '✗ ') + esc(q.why[k]) + '</small>' : '') + '</span>' +
          (k === q.answer ? '<em>Best answer</em>' : k === chosen ? '<em>Your answer</em>' : '') + '</li>';
      }).join('') + '</ol>' +
      '<div class="quiz-expl"><b>' + (q.why ? 'Key point:' : 'Why:') + '</b> ' + esc(q.explanation) + (q.audited ? '<p class="qz-checked">✓ Re-checked against your textbook on 28 Dec' + (q.auditNote ? ': ' + esc(q.auditNote) : '.') + '</p>' : qzStaleNote(q)) + '<div class="quiz-cards">' +
        q.cards.map(function (id) { var c = byId(id); return c ? '<button type="button" class="tag" data-peek="' + esc(id) + '">' + esc(c.name) + '</button>' : ''; }).join('') + '</div></div>' +
      (!right && i != null && q.mistakeId ? '<div class="qr-actions"><button type="button" class="btn btn-sm" data-qz="practise-one" data-i="' + i + '">✦ Practise similar questions</button></div>' : '') +
      '</div></details>';
  }
  // Optional: only use cards that the chosen sources cover.
  function quizSourcesHTML() {
    var list = state.sources.filter(function (sr) { return qz.module === 'all' || !sr.module || sr.module === qz.module; });
    if (!list.length) return '';
    var valid = {}; list.forEach(function (sr) { valid[sr.id] = true; });
    qz.sources = (qz.sources || []).filter(function (id) { return valid[id]; });
    return '<details class="qz-srcbox"' + (qz.sources.length ? ' open' : '') + '><summary><span class="lbl">Limit to specific sources</span> <span class="muted" id="qzSrcCount">(' +
      (qz.sources.length ? qz.sources.length + ' selected' : 'optional — none ticked = all your cards') + ')</span></summary>' +
      '<p class="muted qz-src-note">Questions will only test cards that come from, or are discussed in, the sources you tick — and stay within what those sources say.</p>' +
      '<div class="qz-topics">' + list.map(function (sr) {
        return '<label class="qz-topic"><input type="checkbox" data-qsrc="' + esc(sr.id) + '"' + (qz.sources.indexOf(sr.id) !== -1 ? ' checked' : '') + '><span>' + esc(sr.title) + '</span><small>' +
          esc(MODULE_LABEL[sr.module] || '') + '</small></label>';
      }).join('') + '</div></details>';
  }

  /* ---- choosing what each question tests ---- */
  function quizPool() {
    var sel = {}; qz.topics.forEach(function (k) { sel[k] = true; });
    var pool = state.entries.filter(function (e) { return e.ratio && e.topic && (qz.module === 'all' || e.module === qz.module) && (!qz.topics.length || sel[topicKey(e)]); });
    if (qz.sources && qz.sources.length && qz.srcNorm) {
      var src = {}; qz.sources.forEach(function (id) { src[id] = true; });
      pool = pool.filter(function (e) { return src[e.sourceId] || sourceMentions(e); });
    }
    return pool;
  }
  function normText(t) { return ' ' + String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() + ' '; }
  // Ways a card's authority could be named in a source: the full name, and "Claimant v Defendant's first word".
  function nameKeys(e) {
    var n = e.name.replace(/\s*[\[(].*$/, ''), keys = [normText(n)];
    var m = /^(.+?) v (\S+)/.exec(n); if (m) keys.push(normText(m[1] + ' v ' + m[2]));
    var act = /^(.+? (?:Act|Regulations|Order) \d{4})/.exec(n); if (act) keys.push(normText(act[1]));
    return keys.filter(function (k) { return k.length >= 10; });
  }
  function sourceMentions(e) {
    if (e.type === 'principle') return false;
    var keys = nameKeys(e);
    return qz.sources.some(function (id) { var t = qz.srcNorm[id]; return t && keys.some(function (k) { return t.indexOf(k) !== -1; }); });
  }
  // The passage of a chosen source that a card comes from (or is discussed in), to keep questions within it.
  function sourceExtract(e) {
    if (!qz.srcText) return '';
    var ids = qz.sources.slice().sort(function (a, b) { return (b === e.sourceId) - (a === e.sourceId); });
    for (var k = 0; k < ids.length; k++) {
      var t = qz.srcText[ids[k]]; if (!t) continue;
      var low = t.toLowerCase(), at = -1;
      if (ids[k] === e.sourceId && e.sourceQuote) at = low.indexOf(e.sourceQuote.toLowerCase().slice(0, 60));
      if (at < 0) { var nm = e.name.replace(/\s*[\[(].*$/, '').toLowerCase(); at = low.indexOf(nm); if (at < 0) { var mm = /^(.+? v \S+)/.exec(nm); if (mm) at = low.indexOf(mm[1]); } }
      if (at >= 0) return t.slice(Math.max(0, at - 350), at + 650).replace(/\f/g, ' ').replace(/\s+/g, ' ').trim();
    }
    return '';
  }
  function cardPriority(e, hist) {
    var h = hist.cards[e.id], p = state.progress[e.id], now = Date.now();
    var s = Math.random() * 2;
    s -= (qz.used[e.id] || 0) * 6;
    if (h) s -= Math.max(0, 3 - (now - new Date(h.last).getTime()) / (3 * DAY)) + Math.min(3, h.n * 0.4);
    if (qz.focus === 'weak' && p) s += p.lapses * 1.5 + (p.due <= now ? 2 : 0) + (2.5 - p.ease) * 2;
    if (qz.focus === 'weak' && !p) s += 0.5;
    if (qz.focus === 'key' && e.key) s += 5;
    // what you keep getting wrong anywhere in the app (quizzes, quick tests, Define it, Spot, Brain dump) comes up more
    s += Math.min(3, cardWeakness(e)) * (qz.focus === 'weak' ? 1.2 : qz.focus === 'key' ? 0.3 : 0.7);
    if (e.key) s += 0.5;
    return s;
  }
  // The question shapes, shuffled; the shapes you get wrong most (at least 3 answered, ≥10 points below your average) go in twice,
  // so they come up more often without every question being one.
  function qzTypeBag() {
    var weak = wkWeakest('q', QZ_TYPES.map(function (t, i) { return i; }), 3).slice(0, 2);
    return shuffle(QZ_TYPES.slice().concat(weak.map(function (w) { return QZ_TYPES[+w.id]; }).filter(Boolean)));
  }
  function planBatch(size) {
    var hist = qzHistory(), pool = quizPool(), byT = {};
    pool.forEach(function (e) { (byT[topicKey(e)] = byT[topicKey(e)] || []).push(e); });
    var topics = Object.keys(byT);
    var slots = [], lastT = null, typesLeft = qzTypeBag(), settingsLeft = shuffle(QZ_SETTINGS.slice());
    var targets = qcOrderMistakes((qz.targets || []).map(mistakeById).filter(function (m) { return m && !m.resolved; }));   // blind spots first
    var luck = qcLuckySlot(byT, size);   // at most one lucky guess per batch, in its last slot (low priority)
    for (var i = 0; i < size; i++) {
      if (!typesLeft.length) typesLeft = qzTypeBag();
      if (!settingsLeft.length) settingsLeft = shuffle(QZ_SETTINGS.slice());
      if (luck && i === size - 1) { luck.type = typesLeft.pop(); luck.setting = settingsLeft.pop(); slots.push(luck); continue; }
      // Practice: aim questions at the exact points you got wrong, rotating through them.
      if (targets.length && (qz.practiceOnly || !topics.length || i % 2 === 0)) {
        var m = targets[(qz.targetTurn = qz.targetTurn == null ? 0 : qz.targetTurn + 1) % targets.length];
        var mcards = m.cards.map(byId).filter(Boolean);
        var mainT = mcards[0] || (byT[m.topic] || [])[0];
        if (mainT) {
          var sup = mcards.slice(1).concat((byT[m.topic] || state.entries.filter(function (x) { return topicKey(x) === m.topic && x.ratio; })).filter(function (c) { return mcards.indexOf(c) === -1; })).slice(0, 3);
          var lvT = Math.max(1, Math.min(5, Math.round(Math.min(m.level, topicLevel(m.topic)) + (m.tries ? 0.5 : 0))));
          slots.push({ topic: m.topic, main: mainT, support: sup.filter(function (c) { return c !== mainT; }).slice(0, 2), level: lvT, type: typesLeft.pop(), setting: settingsLeft.pop(), target: m });
          continue;
        }
      }
      if (!topics.length) break;
      // Weaker topics come up more often, but every chosen topic keeps appearing.
      var weights = topics.map(function (t) {
        var w = 6 - topicLevel(t) + 1.5 / (1 + (qz.topicCount[t] || 0));
        if (!qz.topicCount[t]) w += 4; // make sure every ticked topic comes up
        if (t === lastT && topics.length > 1) w *= 0.25;
        return Math.max(0.2, w);
      });
      var sum = weights.reduce(function (a, b) { return a + b; }, 0), r = Math.random() * sum, ti = 0;
      while (r > weights[ti] && ti < topics.length - 1) { r -= weights[ti]; ti++; }
      var t = topics[ti]; lastT = t;
      qz.topicCount[t] = (qz.topicCount[t] || 0) + 1;
      var cards = byT[t].slice().sort(function (a, b) { return cardPriority(b, hist) - cardPriority(a, hist); });
      var main = cards[0];
      qz.used[main.id] = (qz.used[main.id] || 0) + 1;
      var support = cards.slice(1).filter(function (c) { return c.id !== main.id; }).slice(0, 2);
      var lv = qz.diff === 'adaptive' ? topicLevel(t) + (Math.random() - 0.5) : +qz.diff;
      lv = Math.max(1, Math.min(5, Math.round(lv)));
      slots.push({ topic: t, main: main, support: support, level: lv, type: typesLeft.pop(), setting: settingsLeft.pop() });
    }
    return slots;
  }
  function quizPrompt(slots) {
    var hist = qzHistory();
    var cards = {}; slots.forEach(function (s) { cards[s.main.id] = s.main; s.support.forEach(function (c) { cards[c.id] = c; }); });
    var avoid = qz.questions.map(function (q) { return q.stem.split(/\s+/).slice(0, 18).join(' '); }).concat(hist.stems.slice(-15)).slice(-25);
    return [
      'Write ' + slots.length + ' single-best-answer (SBA) multiple-choice questions in the style of the SQE1 and PGDL exams, testing APPLICATION of the law on the revision cards below.',
      '',
      'Follow this plan exactly, one question per line, in this order:',
      slots.map(function (s, i) {
        return 'Q' + (i + 1) + ': mainly tests card [' + s.main.id + ']' + (s.support.length ? ' (you may also draw on ' + s.support.map(function (c) { return '[' + c.id + ']'; }).join(', ') + ', e.g. for plausible distractors)' : '') +
          '. Difficulty ' + s.level + ' – ' + QZ_LEVELS[s.level].brief + ' Question style: ' + s.type + ' Setting, if it suits the law: ' + s.setting + '.' +
          (s.target ? ' PRACTICE ON AN EARLIER MISTAKE: the student previously answered "' + s.target.question + '" on this point and chose "' + s.target.options[s.target.chosen] +
            '" instead of the best answer "' + s.target.options[s.target.answer] + '". Write a NEW question on the same rule with different facts and a different angle, so that a student who still holds that misunderstanding would pick a wrong option (include an option reflecting that misunderstanding), while one who now understands the point gets it right.' : '') +
          (s.lucky ? ' RECHECK A LUCKY GUESS: the student GUESSED on "' + s.lucky.question + '" and happened to pick the best answer "' + s.lucky.right + '". Write a NEW question on the same rule with different facts and a different angle, to check they really know it.' : '');
      }).join('\n'),
      '',
      'Rules for every question:',
      '- Use ONLY the law stated on the cards. Do not introduce other cases, statutes or rules, and never invent citations. You may name an authority only if it appears on the cards.',
      SBA_STYLE,
      '',
      '- A fresh fictional scenario for every question, then a one-sentence question in the shape given in the plan. Vary roles, settings and structure; never reuse or closely imitate these recent scenarios:',
      avoid.length ? avoid.map(function (a) { return '  · ' + a; }).join('\n') : '  · (none yet)',
      '- Exactly 5 options, and exactly one is the best answer according to the cards. The other four must be genuinely tempting: the right rule wrongly applied, the right outcome for the wrong reason, a neighbouring rule that does not apply, an exception whose conditions are not met, or a common misconception.',
      '- THE RIGHT ANSWER MUST NOT STAND OUT. All five options must be about the same length (within a few words of each other), use the same grammatical structure, give the same level of detail and the same kind of brief reason, and use similar hedging ("likely", "unless", etc.). Do not make the right answer the longest, the most qualified, the most precise, or the only one that repeats words from the scenario. No "all/none of the above", no absurd options, no options that are obviously the odd one out.',
      '- Before replying, check each question: could a student who does not know the law pick the answer from length, detail, tone or wording alone? If so, rewrite the options.',
      '- FEEDBACK, for a beginner revising for exams: plain English, short sentences, any legal term explained in a few words, UK spelling. The options are SHUFFLED before the student sees them, so NEVER refer to an option by letter (A-E) or number (0-4, "option 3", "the second option") anywhere; if you must point to another option, quote a few of its words.',
      '  · "explanation" (40-80 words): the key rule the question turns on and the one fact in the scenario that decides it, naming the card(s) relied on.',
      '  · "why": exactly 5 strings, in the SAME ORDER as "options", one for each option (at most 45 words each). For the best answer: why it is right, linking the rule to the facts. For each wrong option: exactly why it is wrong here, naming the trap (e.g. "right outcome, wrong reason", "this exception needs X, which is missing") and what a student who picked it has probably misunderstood.',
      '- cards: the ids of the cards each question relies on.',
      qz.srcText ? '- STAY WITHIN THE CHOSEN SOURCES: test only points that are on the card and supported by its SOURCE EXTRACT below (where one is given). Do not test anything those sources do not cover.' : '',
      'Reply with ONLY a JSON array: [{"stem": string, "question": string, "options": [5 strings], "answer": position of the best answer in "options" (0 = first), "explanation": string, "why": [5 strings, same order as options], "cards": [id strings]}]',
      '',
      'CARDS:',
      Object.keys(cards).map(function (id) { return '[' + id + ']\n' + entryNotes(cards[id]); }).join('\n\n'),
      qz.srcText ? '\nSOURCE EXTRACTS (from the sources the student chose):\n' + slots.map(function (sl) { var x = sourceExtract(sl.main); return x ? '[' + sl.main.id + '] "' + x + '"' : ''; }).filter(Boolean).join('\n\n') : ''
    ].join('\n');
  }
  // True if the right answer could be spotted from how the options look.
  function giveaway(q) {
    var w = q.options.map(function (o) { return o.split(/\s+/).filter(Boolean).length; });
    var c = w[q.answer], others = w.filter(function (x, i) { return i !== q.answer; });
    var mean = others.reduce(function (a, b) { return a + b; }, 0) / others.length;
    var maxO = Math.max.apply(null, others), minO = Math.min.apply(null, others);
    if (c > maxO && c >= mean * 1.25 + 2) return true;
    if (c < minO && c <= mean * 0.7 - 2) return true;
    if (Math.max.apply(null, w) > 2.2 * Math.max(3, Math.min.apply(null, w))) return true;
    var low = q.options.map(function (o) { return o.trim().toLowerCase(); });
    return low.some(function (o, i) { return low.indexOf(o) !== i; });
  }
  function repairOptions(list, signal) {
    var prompt = [
      'These single-best-answer law questions have option sets where the right answer can be spotted from its length, detail or wording rather than from legal knowledge.',
      'Rewrite ONLY the options of each question so that all five are about the same length (within a few words), share the same structure and level of detail, and give the same kind of brief reason. Keep exactly the same meaning for each option and keep the same correct answer index. Do not add new law.',
      'Reply with ONLY a JSON array in the same order: [{"options": [5 strings], "answer": index 0-4}]',
      '',
      JSON.stringify(list.map(function (q) { return { stem: q.stem, question: q.question, options: q.options, answer: q.answer }; }))
    ].join('\n');
    return claudeCaps.sample.json(prompt, { signal: signal, cache: false, modelTier: 'quick' });
  }
  function cleanQuestion(q, slot) {
    if (!q || !Array.isArray(q.options) || q.options.length !== 5) return null;
    var ans = Math.round(num(q.answer, -1));
    if (ans < 0 || ans > 4) return null;
    var out = {
      stem: cleanString(q.stem, 2000), question: cleanString(q.question, 600),
      options: q.options.map(function (o) { return cleanString(o, 400).trim(); }), answer: ans,
      explanation: cleanString(q.explanation, 1500),
      why: Array.isArray(q.why) && q.why.length === 5 ? q.why.map(function (w) { return cleanString(w, 600).trim(); }) : null,
      cards: (Array.isArray(q.cards) ? q.cards : []).map(String).filter(function (id) { return byId(id); }),
      topic: slot.topic, level: slot.level, target: slot.target ? slot.target.id : null, qt: QZ_TYPES.indexOf(slot.type)
    };
    if (slot.lucky) out.lucky = slot.lucky.id;
    if (!out.stem || !out.question || out.options.some(function (o) { return !o; })) return null;
    if (out.why && out.why.some(function (w) { return !w; })) out.why = null;
    if (!out.cards.length) out.cards = [slot.main.id];
    // The options are shuffled next, so a letter or number in the feedback would point at the wrong one: name the option instead.
    out.explanation = qzNameOptions(out.explanation, out.options);
    if (out.why) out.why = out.why.map(function (w) { return qzNameOptions(w, out.options); });
    return out;
  }
  function qzNameOptions(text, options) {
    return String(text || '').replace(/\b(?:[Oo]ptions?|[Aa]nswer|[Cc]hoice)\s*\(?([0-4A-E])\)?(?![\w'])/g, function (m, k) {
      var i = /[0-4]/.test(k) ? +k : 'ABCDE'.indexOf(k.toUpperCase());
      var o = options[i]; if (!o) return m;
      var words = o.split(/\s+/), short = words.slice(0, 7).join(' ') + (words.length > 7 ? '…' : '');
      return (/^[A-Z]/.test(m) ? 'The' : 'the') + ' option “' + short.replace(/[.,;:]$/, '') + '”';
    });
  }
  function shuffleOptions(q) {
    var order = shuffle([0, 1, 2, 3, 4]);
    q.options = order.map(function (i) { return q.options[i]; });
    if (q.why) q.why = order.map(function (i) { return q.why[i]; });   // each option keeps its own explanation
    q.answer = order.indexOf(q.answer);
    return q;
  }
  // ANSWER CHECK (owner, 28 Dec: a friend's question keyed "the £150 mitigation cost can't be recovered" while its explanation
  // said it could — "you cannot be getting anything wrong … absolutely no excuses"). Every written question now passes two
  // separate checks before it is shown:
  //  1. BLIND SOLVE: a fresh call sees the cards and the question WITHOUT the keyed answer or feedback and answers it. Kept only if
  //     it picks the keyed option, is sure, finds no other option defensible, and the point is on the cards.
  //  2. FEEDBACK CHECK: a second call sees the key, the explanation and every option's feedback, and checks each states the cards'
  //     law correctly, agrees with the key, describes its own option and contradicts nothing; it rewrites any line that fails, or
  //     drops the question if the key itself is wrong (or the card looks wrong in law).
  // A question that fails either check, or can't be checked (Claude unavailable), is never shown.
  function qzCardText(qs) {
    var ids = {}; qs.forEach(function (q) { q.cards.forEach(function (id) { ids[id] = true; }); if (q.mainId) ids[q.mainId] = true; });
    return Object.keys(ids).map(byId).filter(Boolean).map(function (e) { return '[' + e.id + ']\n' + entryNotes(e); }).join('\n\n');
  }
  function qzBlindPrompt(qs) {
    return ['SBAQ BLIND SOLVE. You are an expert examiner in the law of England and Wales checking single-best-answer questions before a law student sees them. Answer each question yourself, using ONLY the law on the revision cards below (the student is examined on that law).',
      'For each question give: "best" = the number (1-5) of the single best answer; "sure" = true only if you are confident; "also" = numbers of any OTHER option a careful examiner could also defend as correct (empty if none); "offCards" = true if answering needs law that is not on the cards; "cardsDoubt" = true if a card itself appears to state English law wrongly; "rule" = one sentence: the rule and the fact that decide it.',
      'Read every option carefully: an option that states the right outcome but includes a wrong reason or a wrong legal statement (e.g. says a recoverable cost is not recoverable) is NOT correct.',
      'Reply with ONLY a JSON array: [{"q": number, "best": 1-5, "sure": boolean, "also": [numbers], "offCards": boolean, "cardsDoubt": boolean, "rule": string}]', '',
      'QUESTIONS:', qs.map(function (q, i) { return 'Q' + (i + 1) + '. ' + q.stem + '\n' + q.question + '\n' + q.options.map(function (o, k) { return '  ' + (k + 1) + ') ' + o; }).join('\n'); }).join('\n\n'),
      '', 'CARDS:', qzCardText(qs)].join('\n');
  }
  function qzFeedbackPrompt(qs) {
    return ['SBAQ FEEDBACK CHECK. You are a strict examiner in the law of England and Wales. Each question below has a keyed best answer (already confirmed by an independent solve) and feedback a law student will read. Check EVERY line of feedback against the revision cards and the key.',
      'A line FAILS if it: states the law differently from the cards; contradicts the keyed answer or another line; describes a different option from the one it is attached to; says an option is wrong for a reason that is not true; refers to options by letter or number; or adds law (cases, statutes, rules) that is not on the cards.',
      'Also set "keyWrong": true if, on reflection, the keyed option is not the single best answer, and "cardsDoubt": true if a card appears to state English law wrongly.',
      'For each question reply with: "q"; "ok" (true if every line passes); "explanation" (the key point, 40-80 words: corrected if it failed, otherwise repeat it unchanged); "why" (exactly 5 strings in option order: each corrected if it failed, otherwise unchanged; never refer to options by letter or number — quote a few words of another option if you must); "problems" (short list of what was wrong, empty if ok); "keyWrong"; "cardsDoubt".',
      'Plain English for a beginner, UK spelling. Reply with ONLY a JSON array: [{"q": number, "ok": boolean, "explanation": string, "why": [5 strings], "problems": [strings], "keyWrong": boolean, "cardsDoubt": boolean}]', '',
      'QUESTIONS:', qs.map(function (q, i) {
        return 'Q' + (i + 1) + '. ' + q.stem + '\n' + q.question + '\n' + q.options.map(function (o, k) { return '  ' + (k + 1) + ') ' + o + (k === q.answer ? '   <-- KEYED BEST ANSWER' : ''); }).join('\n') +
          '\nEXPLANATION: ' + q.explanation + '\nFEEDBACK PER OPTION:\n' + (q.why || ['', '', '', '', '']).map(function (w, k) { return '  ' + (k + 1) + ') ' + (w || '(missing — write it)'); }).join('\n');
      }).join('\n\n'), '', 'CARDS:', qzCardText(qs)].join('\n');
  }
  var QZ_LETTER_RE = /\b(?:[Oo]ptions?|[Aa]nswers?|[Cc]hoices?)\s*\(?[0-5A-E]\)?(?![\w'’])|\(([A-E])\)(?=[\s,.;:])/;
  function qzVerify(qs, signal) {
    if (!qs.length) return Promise.resolve({ kept: [], dropped: 0 });
    var dropped = 0;
    return claudeCaps.sample.json(qzBlindPrompt(qs), { signal: signal, cache: false, modelTier: 'default' }).then(function (arr) {
      var by = {}; (Array.isArray(arr) ? arr : []).forEach(function (r) { if (r && r.q) by[+r.q] = r; });
      var pass = qs.filter(function (q, i) {
        var r = by[i + 1];
        var good = r && +r.best - 1 === q.answer && r.sure === true && !(Array.isArray(r.also) && r.also.filter(function (x) { return +x - 1 !== q.answer; }).length) && !r.offCards && !r.cardsDoubt;
        if (!good) { dropped++; qzNoteDrop(q, r ? (+r.best - 1 !== q.answer ? 'an independent solve picked a different answer' : !r.sure ? 'the independent solve wasn’t sure' : r.cardsDoubt ? 'a card may state the law wrongly' : r.offCards ? 'it needed law that isn’t on your cards' : 'more than one option could be defended') : 'it couldn’t be checked'); }
        return good;
      });
      if (!pass.length) return { kept: [], dropped: dropped };
      return claudeCaps.sample.json(qzFeedbackPrompt(pass), { signal: signal, cache: false, modelTier: 'default' }).then(function (arr2) {
        var by2 = {}; (Array.isArray(arr2) ? arr2 : []).forEach(function (r) { if (r && r.q) by2[+r.q] = r; });
        var kept = pass.filter(function (q, i) {
          var r = by2[i + 1];
          if (!r || r.keyWrong || r.cardsDoubt) { dropped++; qzNoteDrop(q, !r ? 'its feedback couldn’t be checked' : r.keyWrong ? 'the feedback check doubted the answer' : 'a card may state the law wrongly'); return false; }
          var ex = cleanString(r.explanation, 1500).trim(), why = Array.isArray(r.why) && r.why.length === 5 ? r.why.map(function (w) { return cleanString(w, 600).trim(); }) : null;
          if (!ex || !why || why.some(function (w) { return !w; })) { dropped++; qzNoteDrop(q, 'its feedback came back incomplete'); return false; }
          q.explanation = qzNameOptions(ex, q.options); q.why = why.map(function (w) { return qzNameOptions(w, q.options); });
          // last local guard: no option letters/numbers may survive (they'd point at the wrong option after shuffling)
          if (QZ_LETTER_RE.test(q.explanation) || q.why.some(function (w) { return QZ_LETTER_RE.test(w); })) { dropped++; qzNoteDrop(q, 'its feedback referred to options by letter'); return false; }
          q.checked = 2; if (r.ok === false) q.fixed = true;
          return true;
        });
        return { kept: kept, dropped: dropped };
      });
    });
  }
  function qzNoteDrop(q, why) { if (qz) { qz.checkDrops = (qz.checkDrops || []).concat([why]).slice(-30); } }
  function requestBatch() {
    if (qz.writing) return;
    var need = qz.total - qz.questions.length;
    if (need <= 0) return;
    var size = Math.min(QZ_BATCH, need), mine = qz, ctl = new AbortController();
    qz.writing = true; qz.batchError = ''; qz.ctl = ctl;
    var slots = planBatch(size);
    claudeCaps.sample.json(quizPrompt(slots), { signal: ctl.signal, cache: false }).then(function (arr) {
      var qs = (Array.isArray(arr) ? arr : []).slice(0, slots.length).map(function (q, i) { return cleanQuestion(q, slots[i]); }).filter(Boolean);
      var bad = qs.filter(giveaway);
      if (!bad.length) return qs;
      return repairOptions(bad, ctl.signal).then(function (fixed) {
        (Array.isArray(fixed) ? fixed : []).forEach(function (f, i) {
          var q = bad[i];
          if (!q || !f || !Array.isArray(f.options) || f.options.length !== 5) return;
          var a = Math.round(num(f.answer, q.answer));
          if (a !== q.answer) return;
          q.options = f.options.map(function (o) { return cleanString(o, 400).trim(); });
        });
        return qs;
      }, function () { return qs; });
    }).then(function (qs) {
      var shown = qs.filter(function (q) { return !giveaway(q); });
      return qzVerify(shown, ctl.signal).then(function (v) { v.pre = qs.length - shown.length; return v; });
    }).then(function (v) {
      if (qz !== mine) return;
      var kept = v.kept;
      qz.dropped += v.pre + v.dropped + (slots.length - v.kept.length - v.pre - v.dropped);
      kept.forEach(function (q) { qz.questions.push(shuffleOptions(q)); });
      qz.questions = qz.questions.slice(0, qz.total);
      qz.writing = false;
      // If too many have had to be thrown away, end the quiz at what's been written rather than waiting forever.
      if (qz.questions.length && qz.questions.length < qz.total && qz.dropped >= Math.ceil(qz.total / 2) + 8) {
        qz.total = qz.questions.length;
        if (qz.step === 'play' && qz.idx >= qz.total) { qz.step = 'done'; qz.finished = true; }
      }
      if (!qz.questions.length && qz.dropped >= 12) { qz.step = 'setup'; qz.error = 'The questions couldn\'t be written well enough. Try again, perhaps with more topics.'; }
      else if (qz.step === 'writing' && qz.questions.length) { qz.step = 'play'; qz.idx = 0; }
      else if (qz.step === 'writing') { renderQuiz(); requestBatch(); return; }   // every question in that batch failed a check: write more
      renderQuiz();
      maybeRequestMore();
    }, function (err) {
      if (qz !== mine) return;
      qz.writing = false;
      if (err && err.code === 'cancelled') return;
      if (err && (err.code === 'not_granted' || err.code === 'sampling_disabled')) claudeCaps.sample = null;
      if (qz.step === 'writing') { qz.step = 'setup'; qz.error = sampleErrorText(err); }
      else qz.batchError = sampleErrorText(err) + ' You can try again or finish here.';
      renderQuiz();
    });
  }
  // Keep about three questions ready ahead of you, written from your latest results.
  function maybeRequestMore() {
    if (!qz || qz.step !== 'play' || qz.writing || qz.batchError) return;
    if (qz.questions.length < qz.total && qz.questions.length - qz.idx <= 3) requestBatch();
  }
  function startQuiz() {
    qz.module = $('#qzModule').value; qz.focus = $('#qzFocus').value; qz.n = +$('#qzN').value;
    qz.diff = $('#qzDiff').value === 'adaptive' ? 'adaptive' : +$('#qzDiff').value;
    qz.mode = 'quiz'; qz.targets = null; qz.practiceOnly = false; qz.error = '';
    qz.timed = $('#qzTimed').value === 'timed';
    qz.srcText = null; qz.srcNorm = null;
    if (!qz.sources || !qz.sources.length) return beginQuiz();
    $('#quizBody').innerHTML = '<p style="margin:20px 0"><span class="spinner"></span>Reading your chosen sources…</p>';
    var mine = qz;
    Promise.all(qz.sources.map(function (id) { return loadSourceText(id).then(function (t) { return [id, t]; }, function () { return [id, '']; }); })).then(function (pairs) {
      if (qz !== mine) return;
      qz.srcText = {}; qz.srcNorm = {};
      pairs.forEach(function (p) { qz.srcText[p[0]] = p[1] || ''; qz.srcNorm[p[0]] = normText(p[1]); });
      beginQuiz();
    });
  }
  function beginQuiz() {
    var pool = quizPool();
    if (pool.length < 3 && !(qz.targets && qz.targets.length)) {
      qz.error = qz.sources && qz.sources.length ? 'Too few of your cards come from those sources (with these topics). Tick more sources or clear the topic choice.' : 'There aren\'t enough cards with rules in this selection. Tick more topics.';
      qz.step = 'setup'; renderQuiz(); return;
    }
    qz.total = qz.n; qz.questions = []; qz.answers = []; qz.idx = 0; qz.score = 0; qz.dropped = 0; qz.used = {}; qz.topicCount = {}; qz.finished = false; qz.logged = false; qz.reviewFilter = null; qz.logId = null;
    qz.step = 'writing';
    if (qz.timed) { qz.timeLeft = qz.total * QZ_SECS; startClock(); }
    $('#quizBody').innerHTML = '<p style="margin:20px 0"><span class="spinner"></span>' + (qz.mode === 'practice' ? 'Writing fresh questions on the points you got wrong…' :
      'Writing your first ' + Math.min(QZ_BATCH, qz.total) + ' questions from ' + cardsWord(pool.length) + '… the rest are written while you answer.') + '</p>';
    $('#quizFoot').innerHTML = '<button type="button" class="btn" data-qz="cancel">Cancel</button>';
    requestBatch();
  }
  // A short adaptive quiz on particular topics (used by Today's session).
  function startTopicQuiz(keys, n) {
    if (!claudeCaps.sample) return false;
    qz = { step: 'setup', module: 'all', topics: keys.slice(), sources: [], focus: 'weak', diff: 'adaptive', n: n || 5, timed: false, mode: 'quiz', targets: null };
    if ($('#quizModal').hidden) openModal($('#quizModal'));
    beginQuiz();
    return true;
  }
  // Practice aimed at particular mistakes (and, if given, a topic around them).
  function startPractice(mistakeIds, opts) {
    opts = opts || {};
    var ids = qcOrderMistakes((mistakeIds || []).map(mistakeById).filter(function (m) { return m && !m.resolved; })).map(function (m) { return m.id; });
    if (!claudeCaps.sample) { toast('Practice questions are written by Claude, which works when the app is opened in claude.ai.', { type: 'error' }); return; }
    var prev = qz || {};
    qz = { step: 'setup', module: 'all', topics: opts.topics || [], sources: [], focus: 'weak', diff: 'adaptive', mode: 'practice',
      targets: ids, practiceOnly: !(opts.topics && opts.topics.length), n: opts.n || Math.max(5, Math.min(20, ids.length * 2)) };
    qz.prevSetup = { module: prev.module, topics: prev.topics, sources: prev.sources, focus: prev.focus, n: prev.n, diff: prev.diff };
    if (!ids.length && !(opts.topics && opts.topics.length)) { toast('Nothing to practise there.'); return; }
    if ($('#quizModal').hidden) openModal($('#quizModal'));
    beginQuiz();
  }
  function recordAnswer(q, right) {
    var key = q.topic, s = state.prefs.qstats[key] || { lv: topicLevel(key), n: 0, r: 0 };
    var before = s.lv;
    if (right) s.lv += q.level >= s.lv ? 0.5 : 0.25;
    else s.lv -= q.level <= s.lv ? 0.6 : 0.3;
    s.lv = Math.round(Math.max(1, Math.min(5, s.lv)) * 100) / 100;
    s.n++; if (right) s.r++;
    s.at = nowISO();
    state.prefs.qstats[key] = s;
    persistPrefs();
    if (levelName(before) !== levelName(s.lv)) q.lvChange = (right ? '▲ ' : '▼ ') + topicLabel(key) + ': questions will now be ' + levelName(s.lv) + ' level.';
    var hist = qzHistory();
    q.cards.forEach(function (id) { var h = hist.cards[id] || { n: 0 }; h.n++; h.last = nowISO(); hist.cards[id] = h; });
    hist.stems.push(q.stem.split(/\s+/).slice(0, 18).join(' '));
    saveQzHistory(hist);
  }
  function quizAction(a, arg) {
    if (quizlogAction(a, arg)) return;
    if (qcAction(a, arg)) return;
    if (a === 'go') startQuiz();
    else if (a === 'cancel') { if (qz.ctl) qz.ctl.abort(); qz.step = 'setup'; qz.writing = false; renderQuiz(); }
    else if (a === 'all-topics') { qz.topics = quizTopicList(qz.module).map(function (t) { return t.key; }); renderQuiz(); }
    else if (a === 'no-topics') { qz.topics = []; renderQuiz(); }
    else if (qz.timed && qz.step === 'play' && (a === 'pause' || a === 'resume')) { qz.paused = a === 'pause'; renderQuiz(); }
    else if (qz.timed && qz.step === 'play' && qz.paused) { /* nothing else works while paused */ }
    else if (qz.timed && qz.step === 'play' && (a === 'next' || a === 'back' || a === 'submit' || a === 'finish')) {
      if (a === 'back') { qz.idx = Math.max(0, qz.idx - 1); renderQuiz(); }
      else if (a === 'next') { qz.idx++; renderQuiz(); maybeRequestMore(); }
      else {
        var left = qz.total - qz.answers.filter(function (x) { return x != null; }).length;
        if (left && qz.timeLeft > 0) {
          dialog({ title: 'Submit your answers?', message: plural(left, 'question') + ' not answered yet. Unanswered questions count as wrong.', buttons: [{ label: 'Keep going', value: false }, { label: 'Submit', value: true, style: 'btn-primary' }] })
            .then(function (go) { if (go) submitExam(); });
        } else submitExam();
      }
    }
    else if (a === 'next') {
      if (qz.idx + 1 < qz.total) { qz.idx++; renderQuiz(); maybeRequestMore(); }
      else { qz.step = 'done'; qz.finished = true; renderQuiz(); }
    } else if (a === 'retry') { qz.batchError = ''; renderQuiz(); requestBatch(); }
    else if (a === 'finish') { if (qz.ctl) qz.ctl.abort(); qz.writing = false; qz.step = 'done'; qz.finished = true; renderQuiz(); }
    else if (a === 'again') {
      var ps = qz.mode === 'practice' && qz.prevSetup ? qz.prevSetup : qz;
      qz = { step: 'setup', module: ps.module || state.filter, topics: ps.topics || [], sources: ps.sources || [], focus: ps.focus || 'mixed', n: ps.n || 10, diff: ps.diff || 'adaptive', timed: ps.timed === true && qz.mode !== 'practice' };
      renderQuiz();
    }
    else if (a === 'show-wrong' || a === 'show-all') { qz.reviewFilter = a === 'show-wrong' ? 'wrong' : 'all'; renderQuiz(); }
    else if (a === 'practise-all') {
      startPractice(qz.questions.filter(function (q, i) { return qz.answers[i] != null && qz.answers[i] !== q.answer && q.mistakeId; }).map(function (q) { return q.mistakeId; }));
    }
    else if (a === 'practise-one') {
      var q1 = qz.questions[+arg];
      if (q1 && q1.mistakeId) startPractice([q1.mistakeId], { n: 5 });
    }
    else if (a === 'due') {
      var now = Date.now(), n = 0;
      (qz.missed || []).forEach(function (id) { var p = state.progress[id]; if (p && p.due > now) { p.due = now; n++; } });
      commit();
      toast(n ? cardsWord(n) + ' added to today\'s review.' : 'Those cards are already due or not started yet.', { type: 'success' });
    }
  }
  function quizChange(ev) {
    var t = ev.target;
    if (t.id === 'qzModule') { qz.module = t.value; qz.topics = []; renderQuiz(); }
    else if (t.id === 'qzN') qz.n = +t.value;
    else if (t.id === 'qzFocus') qz.focus = t.value;
    else if (t.id === 'qzDiff') qz.diff = t.value === 'adaptive' ? 'adaptive' : +t.value;
    else if (t.id === 'qzTimed') qz.timed = t.value === 'timed';
    else if (t.id === 'qcAsk') { qcSetSetting(t.checked); var hh = $('#qcAskNote'); if (hh) hh.textContent = qcAskNote(t.checked); }
    else if (t.matches('[data-qsrc]')) {
      var sid = t.getAttribute('data-qsrc');
      qz.sources = (qz.sources || []).filter(function (x) { return x !== sid; });
      if (t.checked) qz.sources.push(sid);
      var c = $('#qzSrcCount'); if (c) c.textContent = '(' + (qz.sources.length ? qz.sources.length + ' selected' : 'optional — none ticked = all your cards') + ')';
    }
    else if (t.matches('[data-topic]')) {
      var k = t.getAttribute('data-topic');
      qz.topics = qz.topics.filter(function (x) { return x !== k; });
      if (t.checked) qz.topics.push(k);
      var h = $('.qz-topics-head .muted'); if (h) h.textContent = '(' + (qz.topics.length ? qz.topics.length + ' selected' : 'none ticked = every topic') + ')';
    }
  }
  function answerQuiz(i) {
    var q = qz.questions[qz.idx];
    if (q && qz.timed && qz.step === 'play') { if (qz.paused) return; qz.answers[qz.idx] = i; renderQuiz(); quizlogSave(); return; }
    if (!q || qz.answers[qz.idx] != null || qz.step !== 'play') return;
    // "How sure?" comes between picking and the feedback (one more tap; S / T / G). Off = straight to the feedback, as before.
    if (qcOn()) { qz.qcPick = { i: qz.idx, o: i }; renderQuiz(); return; }
    qcCommit(i, '');
  }
  function qcCommit(i, conf) {
    var q = qz.questions[qz.idx];
    if (!q || qz.answers[qz.idx] != null) return;
    qz.qcPick = null;
    if (conf) q.conf = conf;
    qz.answers[qz.idx] = i;
    var right = i === q.answer;
    if (right) qz.score++;
    recordAnswer(q, right);
    memoryQuizAnswer(q, i, right, conf);
    renderQuiz();
    quizlogSave();
  }

  /* ---- "HOW SURE?" — confidence ratings (main edition). After picking an option in a practice quiz you say how sure you
     were (Sure / Think so / Guessing, keys S T G); that one tap checks the answer. In a timed exam the rating is an optional
     tag that never slows you down. Sure + wrong = a BLIND SPOT (the gap most likely to cost marks: practised first, pushes its
     topic up in the suggestions); guessed + right = a LUCKY GUESS (rechecked in the next practice, never counted as a mistake).
     Stored as `conf` on quiz-log items and mistakes; lucky guesses in memory/perf `lk`. Setting: localStorage QC_KEY. ---- */
  var QC_KEY = 'lawRevisionApp.v1.qcAsk';
  var QC_NAMES = { sure: 'Sure', think: 'Think so', guess: 'Guessing' };
  var QC_KEYS = { s: 'sure', t: 'think', g: 'guess' };
  var QC_WHY = 'Being sure and wrong is the gap most likely to cost marks: these go to the top of your practice.';
  function qcSetting() { try { return window.localStorage.getItem(QC_KEY) !== '0'; } catch (e) { return true; } }
  function qcSetSetting(on) { try { window.localStorage.setItem(QC_KEY, on ? '1' : '0'); } catch (e) { /* not critical */ } }
  function qcOn() { return EDITION !== 'friends' && qcSetting(); }
  function qcValid(c) { return c === 'sure' || c === 'think' || c === 'guess' ? c : ''; }
  // What a rated answer tells you: blind (sure, wrong), lucky (guessed, right), sure-ok, think-ok, think-no, guess-no.
  function qcKind(conf, chosen, answer) {
    conf = qcValid(conf);
    if (!conf || chosen == null) return '';
    var right = chosen === answer;
    if (conf === 'sure') return right ? 'sure-ok' : 'blind';
    if (conf === 'guess') return right ? 'lucky' : 'guess-no';
    return right ? 'think-ok' : 'think-no';
  }
  function qcPending() { return qz && qz.qcPick && qz.qcPick.i === qz.idx && qz.answers[qz.idx] == null ? qz.qcPick.o : null; }
  function qcTargetBlind(q) { var m = q && q.target && mistakeById(q.target); return !!(m && m.conf === 'sure'); }
  // Blind spots first, otherwise the order given.
  function qcOrderMistakes(list) {
    return list.map(function (m, i) { return [m, i]; }).sort(function (a, b) { return ((b[0].conf === 'sure') - (a[0].conf === 'sure')) || a[1] - b[1]; }).map(function (x) { return x[0]; });
  }
  // One lucky guess to recheck in this batch (low priority: the batch's last slot, only in untimed quizzes of 5+).
  function qcLuckySlot(byT, size) {
    if (!qcOn() || qz.timed || size < 2 || (qz.total || 0) < 5) return null;
    qz.qcLucky = qz.qcLucky || {};
    var list = (state.perf.lk || []).filter(function (l) { return !qz.qcLucky[l.id] && byT[l.topic]; }).sort(function (a, b) { return a.at - b.at; });
    var l = list[0]; if (!l) return null;
    var main = l.cards.map(byId).filter(Boolean)[0] || byT[l.topic][0];
    qz.qcLucky[l.id] = true;
    return { topic: l.topic, main: main, support: byT[l.topic].filter(function (c) { return c !== main; }).slice(0, 2), level: Math.max(1, Math.min(5, l.level || 3)), lucky: l };
  }
  function qcIco(k) { return '<i class="qc-ico qc-ico-' + k + '" aria-hidden="true"></i>'; }
  // The "How sure?" row (in the window's footer, so it's always in reach on a phone).
  function qcAskHTML() {
    return '<div class="qc-ask" role="group" aria-label="How sure are you?"><div class="qc-ask-l"><span class="mx-kicker">How sure?</span><small>One tap checks your answer</small></div>' +
      '<div class="qc-ask-b">' + ['sure', 'think', 'guess'].map(function (k) {
        return '<button type="button" class="qc-b qc-b-' + k + '" data-qz="qc-rate" data-i="' + k + '">' + qcIco(k) + '<span>' + QC_NAMES[k] + '</span><kbd>' + k.charAt(0).toUpperCase() + '</kbd></button>';
      }).join('') + '</div></div>';
  }
  // Timed exam: optional tags under the options.
  function qcTagRowHTML(q) {
    return '<div class="qc-tagrow" role="group" aria-label="How sure? (optional)"><span class="qc-tagrow-l">How sure? <small>optional · S T G</small></span>' +
      ['sure', 'think', 'guess'].map(function (k) {
        var on = q.conf === k;
        return '<button type="button" class="qc-chip' + (on ? ' on' : '') + '" data-qz="qc-rate" data-i="' + k + '" aria-pressed="' + on + '">' + qcIco(k) + QC_NAMES[k] + '</button>';
      }).join('') + '</div>';
  }
  // Small tag beside a question when going over answers.
  function qcTagHTML(conf, chosen, answer) {
    var k = qcKind(conf, chosen, answer);
    if (!k) return '';
    if (k === 'blind') return '<span class="qc-tag qc-t-blind" title="Blind spot: you were sure, but it was wrong"><b>Blind spot</b><em>You were sure</em></span>';
    if (k === 'lucky') return '<span class="qc-tag qc-t-lucky" title="You guessed and got it right">Lucky guess</span>';
    return '<span class="qc-tag qc-t-' + k + '">' + qcIco(conf) + QC_NAMES[conf] + '</span>';
  }
  // Straight after answering (practice).
  function qcFeedbackHTML(q, chosen) {
    var k = qcKind(q.conf, chosen, q.answer);
    if (!k) return '';
    var t = {
      blind: '<b>You were sure, and it was wrong.</b> This is the kind of gap most likely to cost marks, so it goes to the top of your practice.',
      lucky: '<b>Right, but you were guessing.</b> It comes back in your next practice so it really sticks (it isn\'t counted as a mistake).',
      'sure-ok': '<b>And right.</b> You know this one.',
      'think-ok': '<b>And right.</b> One more go and you\'ll be sure.',
      'think-no': '<b>Not quite.</b> Read why below.',
      'guess-no': '<b>Good that you knew you didn\'t know it.</b> Read why below.'
    }[k];
    return '<div class="qc-fb qc-fb-' + k + '">' + qcTagHTML(q.conf, chosen, q.answer) + '<p>' + t + '</p></div>';
  }
  // The calibration panel (results and Past quizzes). list: [{q, chosen, n}] (n = question number for jumping, or null).
  function qcCalibHTML(list, where) {
    var rated = list.filter(function (x) { return x.chosen != null && qcValid(x.q.conf); });
    if (!rated.length) return '';
    var c = { 'sure-ok': [], blind: [], 'think-ok': [], 'think-no': [], lucky: [], 'guess-no': [] };
    rated.forEach(function (x) { c[qcKind(x.q.conf, x.chosen, x.q.answer)].push(x); });
    var sureN = c['sure-ok'].length + c.blind.length, thinkN = c['think-ok'].length + c['think-no'].length, unrated = list.filter(function (x) { return x.chosen != null; }).length - rated.length;
    var seg = function (cls, n, label) { return n ? '<i class="qc-s-' + cls + '" style="flex:' + n + '" title="' + esc(label + ': ' + n) + '"></i>' : ''; };
    var cell = function (cls, big, label, sub) { return '<div class="qc-cell qc-c-' + cls + '"><i class="qc-sw qc-s-' + cls + '" aria-hidden="true"></i><b>' + big + '</b><span>' + label + '</span>' + (sub ? '<small>' + sub + '</small>' : '') + '</div>'; };
    var li = function (x) {
      var words = String(x.q.question || x.q.stem || '').split(/\s+/), short = words.slice(0, 16).join(' ') + (words.length > 16 ? '…' : '');
      return '<li><button type="button" class="qc-li"' + (x.n != null ? ' data-qz="qc-jump" data-i="' + x.n + '"' : '') + '>' + (x.n != null ? '<b>Q' + (x.n + 1) + '</b>' : '') + '<span><em>' + esc(topicLabel(x.q.topic)) + '</em> ' + esc(short) + '</span></button></li>';
    };
    var blindIds = c.blind.map(function (x) { return x.q.mistakeId; }).filter(function (id) { var m = id && mistakeById(id); return m && !m.resolved; });
    var lists = (c.blind.length ? '<div class="qc-list qc-list-blind"><h4>⚠ Blind spots <small>sure, but wrong</small></h4><ol>' + c.blind.map(li).join('') + '</ol></div>' : '') +
      (c.lucky.length ? '<div class="qc-list qc-list-lucky"><h4>Lucky guesses <small>they come back in your next practice</small></h4><ol>' + c.lucky.map(li).join('') + '</ol></div>' : '');
    return '<section class="qc-cal" aria-label="How sure were you?"><div class="qc-cal-head"><div><span class="mx-kicker">Calibration</span><h3>How sure were you?</h3></div>' +
        (sureN ? '<div class="qc-cal-big"><b>' + Math.round(c['sure-ok'].length / sureN * 100) + '%</b><small>right when you were sure (' + c['sure-ok'].length + ' of ' + sureN + ')</small></div>' : '') + '</div>' +
      '<div class="qc-bar" aria-hidden="true">' + seg('sure-ok', c['sure-ok'].length, 'Sure and right') + seg('blind', c.blind.length, 'Sure and wrong') + seg('think', thinkN, 'Think so') + seg('lucky', c.lucky.length, 'Guessed and right') + seg('guess-no', c['guess-no'].length, 'Guessed and wrong') + '</div>' +
      '<div class="qc-cells">' + cell('sure-ok', c['sure-ok'].length, 'Sure & right', 'you know these') + cell('blind', c.blind.length, 'Sure & wrong', c.blind.length === 1 ? 'blind spot' : 'blind spots') +
        cell('think', thinkN ? c['think-ok'].length + '<small>/' + thinkN + '</small>' : '0', 'Think so', 'right') + cell('lucky', c.lucky.length, 'Guessed & right', 'lucky') + cell('guess-no', c['guess-no'].length, 'Guessed & wrong', 'you knew you didn\'t know') + '</div>' +
      '<p class="qc-why">' + (c.blind.length ? QC_WHY : 'No blind spots: when you were sure, you were right. ' + QC_WHY.replace(': these go', ', which is why they go')) + '</p>' +
      (lists ? '<div class="qc-lists' + (c.blind.length && c.lucky.length ? ' two' : '') + '">' + lists + '</div>' : '') +
      (blindIds.length ? '<div class="qc-cal-act"><button type="button" class="btn btn-primary qc-go" data-qz="qc-practise" data-i="' + esc(blindIds.join(',')) + '">✦ Practise ' + (blindIds.length === 1 ? 'this blind spot' : 'my ' + blindIds.length + ' blind spots') + ' first</button></div>' : '') +
      (unrated ? '<p class="qc-unrated">' + plural(unrated, 'answer') + ' not rated.</p>' : '') + '</section>';
  }
  function qcAskNote(on) { return on ? 'One extra tap after you pick. It finds your blind spots (sure but wrong) and lucky guesses. In timed exams it\'s an optional tag.' : 'Off: answers are checked as soon as you pick.'; }
  function qcSetupHTML() {
    qcCssOnce();
    var on = qcSetting();
    return '<div class="form-field full qc-setup"><label class="qc-switch"><input type="checkbox" id="qcAsk"' + (on ? ' checked' : '') + '><span class="qc-sw2" aria-hidden="true"></span>' +
      '<span><b>Ask “How sure?” after each answer</b><small id="qcAskNote">' + qcAskNote(on) + '</small></span></label></div>';
  }
  function qcJump(n) {
    var find = function () { return document.querySelector('#quizBody .qr-item[data-qn="' + n + '"]'); };
    var el = find();
    if (!el && qz.step === 'done') { qz.reviewFilter = 'all'; renderQuiz(); el = find(); }
    if (!el) return;
    el.open = true;
    var grp = el.parentNode && el.parentNode.closest('details'); if (grp) grp.open = true;
    var calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ block: 'start', behavior: calm ? 'auto' : 'smooth' });
    el.classList.remove('qc-flash'); void el.offsetWidth; el.classList.add('qc-flash');
  }
  // Returns true when it handled the action.
  function qcAction(a, arg) {
    if (a === 'qc-rate') {
      var conf = qcValid(arg);
      if (!qz || qz.step !== 'play' || !conf) return true;
      var q = qz.questions[qz.idx]; if (!q) return true;
      if (qz.timed) {
        if (qz.paused || qz.answers[qz.idx] == null) return true;
        if (q.conf === conf) delete q.conf; else q.conf = conf;
        renderQuiz(); quizlogSave();
      } else {
        var p = qcPending();
        if (p != null) qcCommit(p, conf);
      }
      return true;
    }
    if (a === 'qc-jump') { qcJump(+arg); return true; }
    if (a === 'qc-practise') { startPractice(String(arg || '').split(',').filter(Boolean)); return true; }
    return false;
  }
  document.addEventListener('keydown', function (ev) {
    if (!qz || qz.step !== 'play' || ev.metaKey || ev.ctrlKey || ev.altKey || ev.defaultPrevented) return;
    var top = typeof topModal === 'function' ? topModal() : null;
    if (!top || top.id !== 'quizModal') return;
    var tag = (ev.target && ev.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || (ev.target && ev.target.isContentEditable)) return;
    var c = QC_KEYS[String(ev.key || '').toLowerCase()];
    if (!c || !qcOn()) return;
    if (qz.timed ? (qz.answers[qz.idx] == null || qz.paused) : qcPending() == null) return;
    ev.preventDefault(); qcAction('qc-rate', c);
  });
  function qcCssOnce() {
    if (typeof mxBaseCss === 'function') mxBaseCss();
    mxCss('qcCss', [
      '.qc-hint{margin:12px 2px 0;font-size:13.5px;color:var(--ink-2);animation:qcIn .16s ease-out both}.qc-hint span{color:var(--muted)}',
      '.modal-foot.qc-sticky{position:sticky;bottom:0;z-index:3;border-top:2px solid var(--ink);box-shadow:0 -10px 24px -14px rgba(0,0,0,.45)}',
      '.qc-ask{display:flex;align-items:center;gap:10px 16px;width:100%;flex-wrap:wrap;animation:qcIn .16s ease-out both}',
      '.qc-ask-l{display:flex;flex-direction:column;gap:4px;margin-right:auto}.qc-ask-l .mx-kicker{color:var(--ink);font-size:12.5px}.qc-ask-l small{font-size:12px;color:var(--muted)}',
      '.qc-ask-b{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;flex:1 1 380px;max-width:500px}',
      '.qc-b{display:flex;align-items:center;justify-content:center;gap:8px;min-height:46px;padding:8px 10px;border:2px solid var(--ink);border-radius:999px;background:var(--surface);color:var(--ink);font:700 14.5px/1 var(--sans);cursor:pointer;transition:transform .08s ease,box-shadow .12s ease,background .12s}',
      '.qc-b:hover{box-shadow:3px 3px 0 var(--ink);transform:translate(-1px,-1px)}.qc-b:active{box-shadow:none;transform:none;background:var(--hover)}',
      '.qc-b:focus-visible,.qc-chip:focus-visible,.qc-li:focus-visible{outline:3px solid var(--mx-orange);outline-offset:2px}',
      '.qc-b kbd{font:600 11px/1 ui-monospace,SFMono-Regular,Menlo,monospace;padding:3px 5px;border-radius:5px;border:1px solid currentColor;opacity:.5}',
      '@media (hover:none){.qc-b kbd{display:none}}',
      /* ink density: sure = solid, think so = half, guessing = an empty ring */
      '.qc-ico{display:inline-block;width:14px;height:14px;border-radius:50%;border:2px solid var(--mx-blue);flex:none;box-sizing:border-box}',
      '.qc-ico-sure{background:var(--mx-blue)}.qc-ico-think{background:linear-gradient(90deg,var(--mx-blue) 50%,transparent 50%)}.qc-ico-guess{border-style:dashed}',
      '.qc-tagrow{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:12px 0 0}',
      '.qc-tagrow-l{font:700 11.5px/1.2 var(--sans);letter-spacing:.1em;text-transform:uppercase;color:var(--muted);margin-right:2px}.qc-tagrow-l small{text-transform:none;letter-spacing:0;font-weight:500}',
      '.qc-chip{display:inline-flex;align-items:center;gap:6px;min-height:34px;padding:6px 12px;border-radius:999px;border:1.5px solid var(--line-2);background:var(--surface);color:var(--ink-2);font:600 13px/1 var(--sans);cursor:pointer}',
      '.qc-chip:hover{border-color:var(--ink)}.qc-chip .qc-ico{width:11px;height:11px}',
      '.qc-chip.on{border-color:var(--ink);background:var(--ink);color:var(--surface)}.qc-chip.on .qc-ico{border-color:var(--surface)}.qc-chip.on .qc-ico-sure{background:var(--surface)}.qc-chip.on .qc-ico-think{background:linear-gradient(90deg,var(--surface) 50%,transparent 50%)}',
      '.qc-tag{display:inline-flex;align-items:center;gap:6px;flex:none;margin-left:auto;font:700 11px/1 var(--sans);letter-spacing:.03em;padding:5px 9px;border-radius:999px;border:1.5px solid var(--line-2);color:var(--muted);white-space:nowrap;background:var(--surface)}',
      '.qc-tag .qc-ico{width:10px;height:10px;border-width:1.5px}',
      '.qc-t-blind{background:var(--mx-orange);border-color:var(--mx-orange);color:#1d0f05;box-shadow:2px 2px 0 var(--ink)}.qc-t-blind b{text-transform:uppercase;letter-spacing:.08em;font-size:10px}.qc-t-blind em{font-style:normal;font-weight:600}',
      '.qc-t-lucky{border:1.5px dashed var(--mx-blue);color:var(--mx-blue)}',
      '.qr-item.qc-is-blind{border-color:var(--mx-orange);box-shadow:inset 4px 0 0 var(--mx-orange)}',
      '.qr-item.qc-is-lucky{box-shadow:inset 4px 0 0 color-mix(in srgb,var(--mx-blue) 45%,transparent)}',
      '.qr-item > summary .qr-sum{flex:1 1 auto}',
      '.qc-flash{animation:qcFlash 1.4s ease-out}',
      '.qc-chip-blind{background:var(--mx-orange)!important;border-color:var(--mx-orange)!important;color:#1d0f05!important}',
      '.qc-chip-lucky{border:1.5px dashed var(--mx-blue)!important;color:var(--mx-blue)!important;background:var(--surface)!important}',
      '.qc-fb{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:14px 0 0;padding:10px 12px;border-radius:12px;border:1.5px solid var(--line-2);background:var(--surface);animation:qcIn .2s ease-out both}',
      '.qc-fb p{margin:0;flex:1 1 240px;font-size:13.5px;line-height:1.45;color:var(--ink-2)}.qc-fb .qc-tag{margin-left:0}',
      '.qc-fb-blind{border:2px solid var(--mx-orange);background:color-mix(in srgb,var(--mx-orange) 11%,var(--surface));box-shadow:4px 4px 0 color-mix(in srgb,var(--mx-orange) 70%,transparent)}.qc-fb-blind p{color:var(--ink)}',
      '.qc-fb-lucky{border:2px dashed var(--mx-blue);background:color-mix(in srgb,var(--mx-blue) 7%,var(--surface))}',
      /* calibration panel */
      '.qc-cal{margin:16px 0 10px;padding:16px 18px 14px;background:var(--surface);border:2px solid var(--ink);border-radius:16px;box-shadow:5px 5px 0 color-mix(in srgb,var(--mx-blue) 30%,transparent)}',
      '.qc-cal-head{display:flex;justify-content:space-between;align-items:flex-end;gap:8px 16px;flex-wrap:wrap}',
      '.qc-cal h3{margin:5px 0 0;font:700 25px/1.05 var(--serif);letter-spacing:-.02em;color:var(--ink);text-shadow:1.5px 1px 0 color-mix(in srgb,var(--mx-orange) 55%,transparent)}',
      '.qc-cal-big{text-align:right}.qc-cal-big b{font:800 32px/1 var(--serif);color:var(--mx-blue);letter-spacing:-.02em}.qc-cal-big small{display:block;font-size:12px;color:var(--muted);margin-top:3px}',
      '.qc-bar{display:flex;gap:2px;height:16px;border-radius:99px;overflow:hidden;margin:14px 0 12px;border:2px solid var(--ink);background:var(--ink)}.qc-bar i{display:block;height:100%;min-width:6px}',
      '.qc-s-sure-ok{background:var(--mx-blue)}',
      '.qc-s-blind{background:var(--mx-orange)}',
      '.qc-s-think{background:radial-gradient(circle,var(--mx-blue) 38%,transparent 41%) 0 0/5px 5px,color-mix(in srgb,var(--mx-blue) 14%,var(--surface))}',
      '.qc-s-lucky{background:repeating-linear-gradient(135deg,color-mix(in srgb,var(--mx-blue) 35%,var(--surface)) 0 3px,var(--surface) 3px 7px)}',
      '.qc-s-guess-no{background:radial-gradient(circle,var(--mx-orange) 38%,transparent 41%) 0 0/5px 5px,var(--surface)}',
      '.qc-cells{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px}',
      '.qc-cell{position:relative;border:1.5px solid var(--line-2);border-radius:12px;padding:10px 10px 9px;display:flex;flex-direction:column;gap:3px;min-width:0;background:var(--surface)}',
      '.qc-cell b{font:800 26px/1 var(--serif);color:var(--ink)}.qc-cell b small{font-size:15px;color:var(--muted)}',
      '.qc-cell span{font:700 11.5px/1.25 var(--sans);letter-spacing:.02em;color:var(--ink-2)}.qc-cell > small{font-size:11.5px;color:var(--muted);line-height:1.25}',
      '.qc-cell .qc-sw{position:absolute;top:10px;right:10px;width:14px;height:14px;border-radius:4px;border:1.5px solid var(--ink)}',
      '.qc-c-blind{border:2px solid var(--mx-orange);background:color-mix(in srgb,var(--mx-orange) 11%,var(--surface))}.qc-c-blind b{color:color-mix(in srgb,var(--mx-orange) 70%,var(--ink))}.qc-c-blind span{text-transform:uppercase;letter-spacing:.06em}',
      '.qc-c-lucky{border:2px dashed color-mix(in srgb,var(--mx-blue) 60%,transparent)}',
      '.qc-why{margin:12px 0 0;font-size:13.5px;line-height:1.45;padding:2px 0 2px 11px;border-left:3px solid var(--mx-orange);color:var(--ink)}',
      '.qc-lists{display:grid;grid-template-columns:minmax(0,1fr);gap:12px 18px;margin-top:14px}.qc-lists.two{grid-template-columns:repeat(2,minmax(0,1fr))}',
      '.qc-list h4{margin:0 0 4px;font:700 12px/1.2 var(--sans);letter-spacing:.1em;text-transform:uppercase;color:var(--ink)}.qc-list h4 small{text-transform:none;letter-spacing:0;font-weight:500;color:var(--muted);margin-left:4px}',
      '.qc-list-blind h4{color:color-mix(in srgb,var(--mx-orange) 70%,var(--ink))}.qc-list-lucky h4{color:var(--mx-blue)}',
      '.qc-list ol{list-style:none;margin:0;padding:0}',
      '.qc-li{display:flex;gap:10px;align-items:baseline;width:100%;text-align:left;background:none;border:0;border-top:1.5px dashed var(--line-2);padding:9px 4px;cursor:pointer;color:var(--ink);font:400 13px/1.4 var(--sans);border-radius:0}',
      '.qc-li:hover{background:var(--hover)}.qc-li b{flex:none;font:800 13px/1.4 var(--serif);min-width:28px}.qc-list-blind .qc-li b{color:color-mix(in srgb,var(--mx-orange) 70%,var(--ink))}.qc-list-lucky .qc-li b{color:var(--mx-blue)}',
      '.qc-li span{min-width:0;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}.qc-li em{font-style:normal;font-weight:700;color:var(--ink-2)}',
      '.qc-cal-act{display:flex;justify-content:flex-end;margin-top:12px}',
      '.qc-unrated{margin:8px 0 0;font-size:12px;color:var(--muted)}',
      /* setup switch */
      '.qc-switch{display:flex;gap:12px;align-items:center;padding:11px 14px;border:2px solid var(--ink);border-radius:14px;cursor:pointer;background:var(--surface);position:relative}',
      '.qc-switch input{position:absolute;opacity:0;width:1px;height:1px;pointer-events:none}',
      '.qc-sw2{flex:none;width:42px;height:24px;border-radius:99px;border:2px solid var(--ink);position:relative;background:var(--surface);transition:background .15s,border-color .15s;box-sizing:border-box}',
      '.qc-sw2::after{content:"";position:absolute;top:2px;left:2px;width:16px;height:16px;border-radius:50%;background:var(--ink);transition:transform .15s}',
      '.qc-switch input:checked + .qc-sw2{background:var(--mx-blue);border-color:var(--mx-blue)}.qc-switch input:checked + .qc-sw2::after{transform:translateX(18px);background:#fff}',
      '.qc-switch input:focus-visible + .qc-sw2{outline:3px solid var(--mx-orange);outline-offset:2px}',
      '.qc-switch b{display:block;font-size:14px}.qc-switch small{display:block;color:var(--muted);font-size:12.5px;margin-top:2px;line-height:1.35}',
      '.pg-blind-n{color:color-mix(in srgb,var(--mx-orange) 70%,var(--ink));font-weight:700}',
      '.seg-btn.qc-seg-blind.on{background:var(--mx-orange);color:#1d0f05;border-color:var(--mx-orange)}',
      '@keyframes qcIn{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}',
      '@keyframes qcFlash{0%{box-shadow:0 0 0 3px var(--mx-orange)}100%{box-shadow:0 0 0 0 transparent}}',
      '@media (prefers-reduced-motion:reduce){.qc-ask,.qc-hint,.qc-fb,.qc-flash{animation:none}.qc-b,.qc-sw2,.qc-sw2::after{transition:none}}',
      '@media (max-width:640px){.qc-ask{gap:8px}.qc-ask-b{flex-basis:100%;max-width:none}.qc-b{min-height:48px;font-size:14px;padding:8px 6px;gap:6px}',
      '  .qc-cal{padding:14px 14px 12px}.qc-cal h3{font-size:22px}.qc-cal-big{text-align:left}.qc-cal-big b{font-size:28px}',
      '  .qc-cells{grid-template-columns:repeat(2,minmax(0,1fr))}.qc-c-blind{grid-column:1 / -1;order:-1}.qc-lists.two{grid-template-columns:minmax(0,1fr)}',
      '  .qc-tag em{display:none}.qc-fb p{flex-basis:100%}}'
    ].join('\n'));
  }
