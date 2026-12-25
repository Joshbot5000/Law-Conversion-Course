  /* ------------------------------------------------------------------
     U22. THE RUN-IN — the exam-countdown command centre (owner, 24 Dec: "learn everything 100% effectively … never forget
          things ever again … smash my exams"). MAIN edition only (`mxOn`). Toolbar "Run-in" (+ days to the next exam) →
          `openRunin()` = a full-screen stage (`mxStage('riStage')`) with:
          THE COUNTDOWN — a ticket per module (days left, exam date, readiness = average chance of remembering each principle
            on exam day, coverage, today's share, new a day); no date → the app's "Exam dates & study plan" window.
          TODAY'S RUN — `riPlan(minutes)` builds an ordered route from the evidence: Define it on TODAY'S SET (`mxDayPlan`: a
            FIXED size from "minutes a day", most at risk first — owner, 24 Dec: the old Review piled up to "140 things to
            review in one day which is just stupid and impractical", so a raw due count is NEVER shown as the day's work),
            a Brain dump on the focus module's weakest unit, Spot the issues on a half-known unit, an SBAQ quiz on the weakest
            quiz topic, blind-spot mistakes (wrong while "Sure", `m.conf === 'sure'`). Final 2 days before an exam = that module
            only ("final sweep"). "Start" chains the tools (each onDone → next; quiz windows end when they close: a
            MutationObserver on the modal's `hidden`), with a slim rail (Skip / End) and a finish card.
          THE ROAD TO THE EXAMS — `riRoad`: day by day, weakest units first, modules interleaved, the day before an exam = its
            final sweep, exam days stamped, later exams (criminal) start once the earlier ones are close to done.
          THE LIVING LEXICON — every principle as a tile coloured by memory band (`mxBand`); ◆ = has a "Nail it down"
            breakdown (`item.x`). A tile opens a self-test panel: definition covered until Reveal, then grade 1-4 (`mxGrade`),
            then the breakdown (plain words, elements, don't muddle, example, sources).
          Nothing here writes law: every word comes from the verified lists (`head`, `def`, `auth`, `x`) or the owner's cards.
          Test hooks (only with `window.__mxTest`): `window.__ri`; tools can be stubbed with `window.__riTools`.
     ------------------------------------------------------------------ */
  var RI_PER = { define: 0.5, dump: 6, spot: 7, quiz: 1.7, mistakes: 1.6 };   // minutes: per principle / per step / per question
  var RI_MINS = [15, 30, 45, 60];
  var ri = { stage: null, mod: null, filter: 'all', q: '', sel: null, shown: false, saved: '', run: null, unsub: null, loadMode: null, refreshT: null, lastFocus: null };

  function riTool(name) {
    var t = window.__mxTest && window.__riTools && window.__riTools[name];
    if (typeof t === 'function') return t;
    return { define: openDefine, dump: openDump, spot: openSpot, quiz: startTopicQuiz, mistakes: startPractice }[name];
  }
  function riClaude() { return !!claudeCaps.sample && !(window.__mxTest && window.__riNoClaude); }
  function riDate(ms, long) { return new Date(ms).toLocaleDateString('en-GB', long ? { weekday: 'long', day: 'numeric', month: 'long' } : { weekday: 'short', day: 'numeric', month: 'short' }); }
  function riListOf(module) { var L = MX_LISTS.filter(function (x) { return x.module === module; })[0]; return L ? mx.lists[L.id] : null; }
  function riColor(module) { return MX_MOD_COLOR[module] || '#0b6fb8'; }
  function riMinsText(m) { return m < 1 ? '< 1 min' : '≈ ' + Math.round(m) + ' min'; }
  function riMins() { var m = +(mx.cfg && mx.cfg.min) || 30; return RI_MINS.reduce(function (a, b) { return Math.abs(b - m) < Math.abs(a - m) ? b : a; }, 30); }
  function riModsOf(ids) { var o = []; ids.forEach(function (id) { var it = mx.byId[id]; if (it && o.indexOf(it.module) < 0) o.push(it.module); }); return o; }

  /* ---------- evidence ---------- */
  // Every module worth a ticket: those with a principle list, and any other with an exam date. Upcoming first, by date.
  function riMods() {
    var seen = {}, out = [];
    mxModules().concat(Object.keys((state.prefs && state.prefs.exams) || {}).map(modId)).forEach(function (m) {
      if (seen[m] || (!MODULE_LABEL[m] && !riListOf(m))) return;
      seen[m] = true;
      var left = mxDaysLeft(m);
      out.push({ module: m, label: mxLabel(m), left: left, at: mxExamAt(m), list: !!riListOf(m), passed: left !== null && left < 0 });
    });
    var rank = function (x) { return x.passed ? 3 : x.left === null ? 2 : 1; };
    return out.sort(function (a, b) { return rank(a) - rank(b) || (a.left || 0) - (b.left || 0) || (a.module < b.module ? -1 : 1); });
  }
  function riNextExam() {
    var best = null;
    Object.keys((state.prefs && state.prefs.exams) || {}).forEach(function (m) {
      var l = mxDaysLeft(m); if (l === null || l < 0) return;
      if (!best || l < best.left) best = { module: modId(m), left: l };
    });
    return best;
  }
  function riMisMod(m) { return String(m.topic || '').split('|')[0]; }
  function riBlind(module) {
    return state.mistakes.filter(function (m) { return m && !m.resolved && m.conf === 'sure' && (!module || riMisMod(m) === module); }).sort(function (a, b) { return b.at - a.at; });
  }
  function riOpenMistakes(module) {
    return state.mistakes.filter(function (m) { return m && !m.resolved && m.conf !== 'sure' && (!module || riMisMod(m) === module); }).sort(function (a, b) { return b.at - a.at; });
  }
  // How urgent each module with a list is: soon exams and low readiness first (passed exams left out).
  function riCtx() {
    return mxModules().map(function (m) {
      var left = mxDaysLeft(m), rd = mxReadiness(m);
      var soon = left === null ? 0.18 : 1 / Math.pow(Math.max(0, left) + 1, 0.6);
      return { module: m, left: left, rd: rd, urgency: soon * ((100 - rd.score) / 100 + 0.1) };
    }).filter(function (c) { return c.left === null || c.left >= 0; }).sort(function (a, b) { return b.urgency - a.urgency; });
  }
  function riUnits(module) {
    var l = riListOf(module); if (!l) return [];
    return l.units.filter(function (u) { return u.items.length; }).map(function (u) { return { n: u.n, title: u.title, rd: mxReadiness(module, u.n) }; });
  }
  // a low-priority unit (tort Unit 1, the introduction) goes after the others
  function riLowU(module, u) { return mxLow({ module: module, unit: u.n }) ? 1 : 0; }
  function riWeakestUnit(module) {
    var us = riUnits(module).filter(function (u) { return u.rd.seen > 0; });
    us.sort(function (a, b) { return riLowU(module, a) - riLowU(module, b) || a.rd.score - b.rd.score || b.rd.weak - a.rd.weak || a.n - b.n; });
    return us[0] || null;
  }
  // A unit that is half-known: enough seen to apply, not yet solid — the best place to practise spotting issues.
  function riHalfUnit(module, not) {
    var us = riUnits(module).filter(function (u) { return u.n !== not && u.rd.seen >= Math.max(1, Math.ceil(u.rd.n / 3)) && u.rd.score >= 25 && u.rd.score < 85; });
    us.sort(function (a, b) { return Math.abs(a.rd.score - 60) - Math.abs(b.rd.score - 60) || a.n - b.n; });
    if (us[0]) return us[0];
    return riUnits(module).filter(function (u) { return u.n !== not && u.rd.seen > 0; }).sort(function (a, b) { return a.rd.score - b.rd.score; })[0] || null;
  }
  function riQuizTopic(module) {
    return suggestions(module, 3)[0] || topicInsights(module).filter(function (g) { return g.ids.length >= 3; })[0] || null;
  }
  // Honest pacing: the smallest daily time that would start every principle before its exam (null when on track).
  function riBehind(plan) {
    plan = plan || mxDayPlan();
    if (!plan.behind) return null;
    var need = 0, first = null;
    mxModules().forEach(function (m) {
      var left = mxDaysLeft(m); if (left !== null && left < 0) return;
      if (!mxHeld(m)) need += mxNewPerDay(m);
      if (left !== null && (!first || left < first.left)) first = { module: m, left: left };
    });
    var opts = [15, 30, 45, 60, 90], pick = opts.filter(function (o) { return o * 2 * 0.6 >= need; })[0] || 90;
    return { mins: pick, first: first };
  }

  /* ---------- today's run ---------- */
  function riStepDefine(ids, label, why, extra) {
    var mods = riModsOf(ids);
    return Object.assign({ kind: 'define', module: mods.length === 1 ? mods[0] : null, mods: mods, ids: ids, n: ids.length, label: label,
      detail: plural(ids.length, 'principle') + ' · ' + mods.map(mxLabel).join(' + '), why: why, mins: Math.max(2, ids.length * RI_PER.define) }, extra || {});
  }
  // The route for today, from the evidence. Returns {steps, mins, sweep (module|null), focus (module|null), minutes}.
  function riPlan(minutes) {
    minutes = +minutes > 0 ? +minutes : riMins();
    var ctx = riCtx(), steps = [], out = { steps: steps, mins: 0, sweep: null, focus: null, minutes: minutes };
    if (!ctx.length) return out;
    var claude = riClaude();
    var near = ctx.filter(function (c) { return c.left !== null && c.left <= 2; }).sort(function (a, b) { return a.left - b.left; })[0];
    var top = near || ctx[0], mod = top.module;
    out.focus = mod;
    var used = 0, add = function (s) { if (!s) return false; steps.push(s); used += s.mins; return true; };
    // the day's set takes the chosen minutes; the other tools fit in a little on top (shown honestly in the total)
    var room = function (s) { return s && used + s.mins <= minutes * 1.1 + Math.max(6, minutes * 0.25); };
    var cands = [];
    if (near) {
      out.sweep = mod;
      var cap = Math.max(10, Math.round(minutes * 0.5 / RI_PER.define));
      var weakest = mxQueue({ module: mod, weakest: true, n: Math.round(cap * 0.75) });
      var fresh = mxQueue({ module: mod, newOnly: true, n: Math.max(0, cap - weakest.length) });
      var ids = weakest.concat(fresh).slice(0, cap).map(function (i) { return i.id; });
      if (ids.length) add(riStepDefine(ids, 'Final sweep: Define it',
        'Your exam is ' + (top.left === 0 ? 'today' : top.left === 1 ? 'tomorrow' : 'in 2 days') + '. The principles you\'d most likely forget on the day come first, one last time.', { sweep: true }));
    } else {
      var plan = mxDayPlan(), set = plan.set.map(function (i) { return i.id; });
      if (set.length) add(riStepDefine(set, 'Define it: today\'s set', 'Say each definition from memory, then check. A fixed set each day: the ones you\'re closest to forgetting come first, so nothing piles up.'));
      else {
        var top2 = mxQueue({ module: mod, weakest: true, n: Math.min(15, Math.round(minutes * 0.4 / RI_PER.define)) }).map(function (i) { return i.id; });
        if (top2.length) add(riStepDefine(top2, 'Define it: top up', 'Today\'s set is done. This tops up the principles you\'d be most likely to forget on exam day.'));
      }
    }
    var blind = claude ? riBlind(near ? mod : null) : [];
    if (blind.length) cands.push({ p: 10, s: riStepBlind(blind) });
    var wu = riWeakestUnit(mod);
    if (wu) cands.push({ p: 8, s: { kind: 'dump', module: mod, unit: wu.n, label: 'Brain dump', detail: mxLabel(mod) + ' · Unit ' + wu.n + ' · ' + wu.title, mins: RI_PER.dump,
      why: 'Your weakest unit (' + wu.rd.score + '% ready). Writing it all down with no prompts shows the gaps that multiple choice hides.' } });
    var qt = claude && riQuizTopic(mod), qn = minutes >= 45 ? 8 : 5;
    if (qt) cands.push({ p: 7, s: { kind: 'quiz', module: mod, key: qt.key, n: qn, label: 'Exam-style questions', detail: qn + ' SBAQs · ' + qt.topic, mins: qn * RI_PER.quiz,
      why: 'Your weakest quiz topic' + (qt.reasons && qt.reasons.length ? ' (' + qt.reasons[0] + ')' : '') + ', in the format of the exam.' } });
    var hu = !near && riHalfUnit(mod, wu && wu.n);
    if (hu) cands.push({ p: 6, s: { kind: 'spot', module: mod, unit: hu.n, label: 'Spot the issues', detail: mxLabel(mod) + ' · Unit ' + hu.n + ' · ' + hu.title, mins: RI_PER.spot,
      why: 'Half-known (' + hu.rd.score + '% ready): the right moment to practise seeing which rule a set of facts triggers.' } });
    var om = claude && minutes >= 45 ? riOpenMistakes(mod) : [];
    if (om.length) cands.push({ p: 3, s: { kind: 'mistakes', module: mod, mids: om.slice(0, 5).map(function (m) { return m.id; }), n: Math.min(5, om.length), label: 'Fix past mistakes',
      detail: plural(Math.min(5, om.length), 'question'), mins: Math.min(5, om.length) * RI_PER.mistakes, why: 'Fresh questions on points you got wrong before. Two right and they\'re mastered.' } });
    cands.sort(function (a, b) { return b.p - a.p; }).forEach(function (c) { if (room(c.s)) add(c.s); });
    if (!steps.length && cands[0]) add(cands[0].s);
    // Teaching order: recall, free recall, application, exam questions, then fix the blind spots.
    var ORDER = { define: 1, dump: 2, spot: 3, quiz: 4, mistakes: 5, blind: 6 };
    steps.sort(function (a, b) { return ORDER[a.blind ? 'blind' : a.kind] - ORDER[b.blind ? 'blind' : b.kind]; });
    out.mins = Math.round(used);
    return out;
  }
  function riStepBlind(list) {
    var n = Math.min(5, list.length);
    return { kind: 'mistakes', blind: true, module: riMisMod(list[0]), mids: list.slice(0, n).map(function (m) { return m.id; }), n: n, label: 'Blind spots', detail: plural(n, 'question') + ' you got wrong while sure',
      mins: n * RI_PER.mistakes, why: 'Being confidently wrong is the most dangerous gap in an exam. Fresh questions on exactly those points.' };
  }

  function riSnap() {
    var rd = {}; mxModules().forEach(function (m) { rd[m] = mxReadiness(m).score; });
    return { today: mxToday().slice(), rd: rd, day: mxDayKey(), streak: mxStreak() };
  }
  function riStart(plan) {
    if (ri.run) return;
    plan = plan || riPlan();
    if (!plan.steps.length) { toast('Nothing to run yet: add your principle lists or exam dates first.'); return; }
    var fin = $('#riFinish'); if (fin) fin.parentNode.removeChild(fin);
    ri.run = { steps: plan.steps.map(function (s) { return Object.assign({}, s, { state: 'wait' }); }), i: 0, start: Date.now(), before: riSnap(), sweep: plan.sweep };
    riRefresh(true);
    riRunStep();
  }
  function riRunStep() {
    var r = ri.run; if (!r) return;
    var s = r.steps[r.i]; if (!s) return riFinish();
    s.state = 'on'; s.t0 = Date.now(); var tok = s.tok = {};
    var done = function (res) {
      if (!ri.run || ri.run !== r || r.steps[r.i] !== s || s.tok !== tok || s.state !== 'on') return;
      s.state = 'done'; s.res = res || {};
      riNext();
    };
    riRail(); riRouteMark();
    var go = true;
    try {
      if (s.kind === 'define') riTool('define')({ module: s.module || undefined, unit: s.unit, ids: s.ids.slice(), n: s.ids.length, from: 'run', sweep: !!s.sweep, onDone: done });
      else if (s.kind === 'dump') riTool('dump')({ module: s.module, unit: s.unit, from: 'run', onDone: done });
      else if (s.kind === 'spot') riTool('spot')({ module: s.module, unit: s.unit, from: 'run', onDone: done });
      else if (s.kind === 'quiz') { go = riTool('quiz')([s.key], s.n) !== false; if (go) riWatch('quizModal', s, done); }
      else if (s.kind === 'mistakes') {
        var ids = s.mids.filter(function (id) { var m = mistakeById(id); return m && !m.resolved; });
        go = ids.length > 0 && riClaude();
        if (go) { riTool('mistakes')(ids, { n: s.n }); riWatch('quizModal', s, done); }
      }
    } catch (e) { go = false; }
    if (!go) { s.state = 'skipped'; riNext(); }
  }
  // An existing app window (quiz) ends its step when it closes and stays closed (practice may reopen it straight away).
  function riWatch(id, s, done) {
    var m = document.getElementById(id); if (!m) return;
    var seenOpen = !m.hidden, t = null;
    var ob = new MutationObserver(function () {
      if (!m.hidden) { seenOpen = true; clearTimeout(t); return; }
      if (!seenOpen) return;
      clearTimeout(t);
      t = setTimeout(function () {
        if (!m.hidden || s.state !== 'on') return;
        ob.disconnect();
        var sess = state.perf.s.filter(function (x) { return x.at >= s.t0; });
        done({ kind: s.kind, graded: sess.reduce(function (a, x) { return a + (x.n || 0); }, 0), right: sess.reduce(function (a, x) { return a + (x.r || 0); }, 0), ms: Date.now() - s.t0 });
      }, 300);
    });
    ob.observe(m, { attributes: true, attributeFilter: ['hidden'] });
    s.stop = function () { ob.disconnect(); clearTimeout(t); };
  }
  function riCloseTools() {
    for (var k = 0; k < 8; k++) { var top = mxTopStage(); if (!top || top.id === 'riStage') break; mxStageClose(top.id); }
    var qm = $('#quizModal'); if (qm && !qm.hidden) closeModal(qm);
  }
  function riNext(skip) {
    var r = ri.run; if (!r) return;
    var s = r.steps[r.i];
    if (s) { if (skip && s.state === 'on') s.state = 'skipped'; if (s.stop) s.stop(); }
    if (skip) riCloseTools();
    r.i++;
    riRail(); riRouteMark();
    if (r.i >= r.steps.length) { setTimeout(function () { if (ri.run === r) riFinish(); }, 120); return; }
    setTimeout(function () { if (ri.run === r) riRunStep(); }, 260);
  }
  function riFinish(ended) {
    var r = ri.run; if (!r) return;
    r.steps.forEach(function (s) { if (s.stop) s.stop(); if (ended && (s.state === 'on' || s.state === 'wait')) s.state = 'skipped'; });
    ri.run = null; riRail();
    if (ended) riCloseTools();
    var a = riSnap(), b = r.before, same = a.day === b.day;
    var graded = Math.max(0, a.today[0] - (same ? b.today[0] : 0)), right = Math.max(0, a.today[1] - (same ? b.today[1] : 0));
    var qs = r.steps.filter(function (s) { return (s.kind === 'quiz' || s.kind === 'mistakes') && s.res; });
    var qn = qs.reduce(function (x, s) { return x + (s.res.graded || 0); }, 0), qr = qs.reduce(function (x, s) { return x + (s.res.right || 0); }, 0);
    var mods = []; r.steps.forEach(function (s) { (s.mods || [s.module]).forEach(function (m) { if (m && mods.indexOf(m) < 0) mods.push(m); }); });
    var mins = Math.max(1, Math.round((Date.now() - r.start) / 60000));
    var done = r.steps.filter(function (s) { return s.state === 'done'; }).length;
    if (!ri.stage || !document.getElementById('riStage')) { toast('Run finished: ' + plural(graded, 'principle') + ' tested.'); return; }
    var rows = mods.map(function (m) {
      var x = b.rd[m] || 0, y = a.rd[m] || 0, d = y - x;
      return '<li><span class="ri-fin-mod" style="--mod:' + riColor(m) + '">' + esc(mxLabel(m)) + '</span><b>' + x + '%</b><span aria-hidden="true">→</span><b class="ri-fin-after">' + y + '%</b>' +
        '<span class="ri-fin-delta' + (d > 0 ? ' up' : '') + '">' + (d > 0 ? '+' + d : d === 0 ? '±0' : d) + '</span></li>';
    }).join('');
    var box = document.createElement('div');
    box.className = 'ri-finish-wrap'; box.id = 'riFinish';
    box.innerHTML = '<div class="ri-finish mx-card" role="dialog" aria-modal="true" aria-labelledby="riFinT">' +
      '<div class="ri-stamp" aria-hidden="true">' + (ended ? 'ENDED' : 'DONE') + '</div>' +
      '<p class="mx-kicker">' + (ended ? 'Run ended early' : 'Today\'s run') + ' · ' + plural(mins, 'minute') + '</p>' +
      '<h3 class="mx-ink" id="riFinT">' + (graded ? plural(graded, 'principle') + ' tested' : ended ? 'Run ended' : done ? 'Run complete' : 'Nothing recorded this time') + '</h3>' +
      '<div class="ri-fin-stats">' +
        '<div><b data-ri-fin="right">' + right + '</b><span>known</span></div>' +
        (qn ? '<div><b>' + qr + '/' + qn + '</b><span>exam questions right</span></div>' : '') +
        '<div><b>' + done + '/' + r.steps.length + '</b><span>steps done</span></div>' +
        '<div><b>' + a.streak + '</b><span>day streak</span></div></div>' +
      (rows ? '<p class="mx-kicker">Ready for exam day</p><ul class="ri-fin-rd">' + rows + '</ul>' : '') +
      '<p class="ri-fin-note">Each one you answered now comes back just before you\'d forget it, and never after the exam.</p>' +
      '<div class="ri-fin-btns"><button type="button" class="mx-btn mx-go" data-ri="fin-close">Back to the Run-in</button></div></div>';
    ri.stage.el.appendChild(box);
    riRefresh(true);
    var bt = box.querySelector('[data-ri="fin-close"]'); if (bt) bt.focus();
  }
  function riRail() {
    var bar = $('#riRail'), r = ri.run;
    document.body.classList.toggle('ri-running', !!r);
    if (!r) { if (bar) bar.parentNode.removeChild(bar); return; }
    if (!bar) {
      bar = document.createElement('div'); bar.id = 'riRail'; bar.className = 'ri-rail'; bar.setAttribute('role', 'region'); bar.setAttribute('aria-label', 'Today\'s run');
      bar.addEventListener('click', function (ev) {
        var b = ev.target.closest('[data-ri-rail]'); if (!b || !ri.run) return;
        if (b.getAttribute('data-ri-rail') === 'skip') riNext(true); else riFinish(true);
      });
      document.body.appendChild(bar);
    }
    var s = r.steps[Math.min(r.i, r.steps.length - 1)];
    bar.innerHTML = '<div class="ri-rail-stops" aria-hidden="true">' + r.steps.map(function (x, i) {
        return '<span class="ri-rail-stop ' + (x.state === 'done' ? 'done' : x.state === 'skipped' ? 'skipped' : i === r.i ? 'now' : '') + '"></span>';
      }).join('') + '</div>' +
      '<div class="ri-rail-text"><b>Today\'s run · ' + Math.min(r.i + 1, r.steps.length) + ' of ' + r.steps.length + '</b><span>' + esc(s.label + ' — ' + s.detail) + '</span></div>' +
      '<button type="button" class="mx-btn mx-sm" data-ri-rail="skip">Skip</button><button type="button" class="mx-btn mx-sm mx-ghost" data-ri-rail="end">End</button>';
  }
  function riRouteMark() { if (ri.stage) { var el = document.getElementById('riRunBox'); if (el) el.innerHTML = riRunHTML(); } }

  /* ---------- the road to the exams ---------- */
  // A deterministic day-by-day plan from today to the last exam. Returns {days: [{d, at, key, today, exams, sweep, study, back}], last}.
  function riRoad() {
    var exams = riMods().filter(function (x) { return x.left !== null && x.left >= 0; });
    if (!exams.length) return null;
    var last = Math.min(120, Math.max.apply(null, exams.map(function (x) { return x.left; })));
    var sod = startOfDay(), listed = exams.filter(function (x) { return x.list; });
    var leftOf = {}; exams.forEach(function (x) { leftOf[x.module] = x.left; });
    var days = [];
    for (var d = 0; d <= last; d++) {
      var dt = new Date(sod); dt.setDate(dt.getDate() + d); var at = dt.getTime();
      var ex = exams.filter(function (x) { return x.left === d; }).map(function (x) { return x.module; });
      var sweep = listed.filter(function (x) { return x.left === d + 1; }).map(function (x) { return x.module; });
      var after = listed.filter(function (x) { return x.left > d; }).map(function (x) { return x.left; });
      var next = after.length ? Math.min.apply(null, after) : null;
      var study = sweep.length || next === null ? [] : listed.filter(function (x) { return x.left > d && x.left <= next + 4; }).map(function (x) { return x.module; });
      days.push({ d: d, at: at, key: mxDayKey(at), today: d === 0, exams: ex, sweep: sweep, study: study.map(function (m) { return { module: m, units: [] }; }), back: 0 });
    }
    // weakest units first, spread over each module's study days (cycling round again when there are more days than units)
    listed.forEach(function (x) {
      var us = riUnits(x.module).sort(function (a, b) { return riLowU(x.module, a) - riLowU(x.module, b) || a.rd.score - b.rd.score || a.n - b.n; });
      var mine = []; days.forEach(function (day) { day.study.forEach(function (s) { if (s.module === x.module) mine.push(s); }); });
      if (!us.length || !mine.length) return;
      var k = Math.max(1, Math.min(3, Math.ceil(us.length / mine.length))), p = 0;
      mine.forEach(function (s) { for (var j = 0; j < k; j++) { var u = us[p % us.length]; if (s.units.indexOf(u) < 0) s.units.push(u); p++; } });
    });
    // interleave: on two-module days the first slot alternates
    days.forEach(function (day, i) { if (day.study.length > 1 && i % 2) day.study.reverse(); });
    mx.items.forEach(function (it) {
      var m = mxMemOf(it); if (!m) return;
      var di = Math.max(0, Math.floor((m[3] - sod) / DAY));
      if (di > 0 && di <= last && (leftOf[it.module] === undefined || di <= leftOf[it.module])) days[di].back++;
    });
    return { days: days, last: last };
  }

  /* ---------- look ---------- */
  function riCssAll() {
    mxBaseCss();
    mxCss('riCss', [
      '#riStage .mx-wrap{max-width:1240px}',
      '.ri-hero{display:flex;gap:18px;align-items:flex-end;justify-content:space-between;flex-wrap:wrap;margin:6px 0 20px}',
      '.ri-hero h1{font-size:clamp(32px,4.6vw,54px);line-height:1;margin:6px 0 8px}',
      '.ri-hero h1 em{font-style:normal;color:var(--mx-orange);text-shadow:1.5px 1px 0 color-mix(in srgb,var(--mx-blue) 45%,transparent)}',
      '.ri-hero p{margin:0;color:var(--ink-2);max-width:58ch;font-size:14.5px;line-height:1.5}',
      '.ri-stats{display:flex;gap:10px;flex-wrap:wrap;align-items:stretch}',
      '.ri-stat{display:flex;align-items:center;gap:10px;padding:10px 14px;border:2px solid var(--ink);border-radius:12px;background:var(--surface);min-height:60px}',
      '.ri-stat b{font:700 22px/1 var(--serif);font-variant-numeric:tabular-nums;display:block}',
      '.ri-stat span{font-size:11.5px;color:var(--muted);font-weight:600;letter-spacing:.04em;text-transform:uppercase}',
      '.ri-ring{width:44px;height:44px;flex:none}',
      '.ri-ring circle{fill:none;stroke-width:6}.ri-ring .bg{stroke:var(--track)}.ri-ring .fg{stroke:var(--mx-blue);stroke-linecap:round;transition:stroke-dashoffset .25s ease}',
      '.ri-stat.ri-blind{border-color:var(--mx-orange)}.ri-stat.ri-blind b{color:var(--mx-orange)}',
      '.ri-sec{margin:34px 0 0}',
      '.ri-wks{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px}',
      '.ri-wk{border:2px solid var(--ink);border-radius:12px;padding:12px 14px;background:var(--surface)}',
      '.ri-wk>b{display:block;font:700 13px/1.2 var(--sans);letter-spacing:.04em;text-transform:uppercase;color:var(--mx-orange);margin-bottom:6px}',
      '.ri-wk ul{list-style:none;margin:0;padding:0}.ri-wk li{padding:5px 0;border-bottom:1px dashed var(--line,#ccc);font-size:14.5px}.ri-wk li span{color:var(--muted);font-size:12.5px}',
      '.ri-wk small{display:block;margin-top:8px;color:var(--muted);font-size:12px}.ri-wk-none{color:var(--muted);font-size:13.5px;margin:10px 0 0}',
      '.ri-wk-p{font:600 14.5px/1.3 var(--sans);background:none;border:0;padding:0;color:var(--mx-blue);cursor:pointer;text-align:left;text-decoration:underline;text-underline-offset:2px}',
      '.ri-sec>header{display:flex;align-items:baseline;gap:12px;flex-wrap:wrap;margin-bottom:14px;border-bottom:2px solid var(--ink);padding-bottom:8px}',
      '.ri-sec>header h2{font-size:25px;margin:0}',
      '.ri-sec>header p{margin:0;color:var(--muted);font-size:13px;flex:1 1 260px}',
      /* tickets */
      '.ri-tickets{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:18px}',
      '.ri-ticket{display:grid;grid-template-columns:112px minmax(0,1fr);position:relative}',
      '.ri-ticket::before{content:"";position:absolute;left:-2px;right:-2px;top:-2px;height:8px;background:var(--mod);border-radius:var(--mx-r) var(--mx-r) 0 0}',
      '.ri-stub{padding:22px 8px 14px;text-align:center;border-right:2px dashed var(--line-2);position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px}',
      '.ri-days{font:800 62px/0.88 var(--serif);letter-spacing:-.04em;color:var(--mod);text-shadow:2.5px 1.5px 0 color-mix(in srgb,var(--mx-orange) 60%,transparent);font-variant-numeric:tabular-nums}',
      '.ri-days.sm{font-size:36px}',
      '.ri-stub small{font:700 10.5px/1.2 var(--sans);letter-spacing:.1em;text-transform:uppercase;color:var(--muted)}',
      '.ri-tk-main{padding:20px 16px 14px;min-width:0}',
      '.ri-tk-main h3{margin:0;font:700 22px/1.1 var(--serif);display:flex;justify-content:space-between;gap:8px;align-items:baseline;flex-wrap:wrap}',
      '.ri-tk-main h3 span{font:600 12.5px/1 var(--sans);color:var(--muted);white-space:nowrap}',
      '.ri-pct{display:flex;align-items:baseline;gap:10px;margin:12px 0 8px}',
      '.ri-pct b{font:800 36px/1 var(--serif);font-variant-numeric:tabular-nums;color:var(--ink)}',
      '.ri-pct span{font-size:12.5px;color:var(--ink-2);line-height:1.35}',
      '.ri-bands{height:12px;border-radius:99px;overflow:hidden;display:flex;border:1.5px solid var(--ink);background:var(--surface)}',
      '.ri-bands span{height:100%}',
      '.ri-figs{display:flex;gap:16px;margin:12px 0 10px;flex-wrap:wrap}',
      '.ri-figs b{font:700 17px/1.1 var(--serif);font-variant-numeric:tabular-nums}',
      '.ri-figs span{font-size:12px;color:var(--muted);font-weight:600;margin-left:4px}',
      '.ri-soft{font-size:12px;color:var(--muted);margin:0 0 10px}',
      '.ri-tk-act{display:flex;gap:6px;flex-wrap:wrap}',
      '.ri-ticket.passed{opacity:.7}',
      '.ri-sat{font:800 22px/1 var(--serif);letter-spacing:.06em;color:var(--mx-orange);border:2.5px solid var(--mx-orange);border-radius:8px;padding:5px 8px;transform:rotate(-8deg);display:inline-block}',
      '.ri-nolist{font-size:12.5px;color:var(--muted);margin:10px 0}',
      /* run */
      '.ri-run{display:grid;grid-template-columns:minmax(0,1fr) 300px;overflow:hidden}',
      '.ri-route{padding:20px 22px 18px;min-width:0}',
      '.ri-route ol{list-style:none;margin:14px 0 0;padding:0;position:relative}',
      '.ri-route ol::before{content:"";position:absolute;left:17px;top:20px;bottom:20px;border-left:3px dotted var(--mx-orange)}',
      '.ri-route li{display:grid;grid-template-columns:36px minmax(0,1fr) auto;gap:12px;align-items:start;padding:8px 0;position:relative}',
      '.ri-n{width:36px;height:36px;border-radius:50%;background:var(--mx-blue);color:#fff;display:grid;place-items:center;font:800 16px/1 var(--serif);border:2px solid var(--ink);z-index:1}',
      '.ri-route li.blind .ri-n{background:var(--mx-orange)}',
      '.ri-route li.done .ri-n{background:var(--surface);color:var(--mx-blue)}',
      '.ri-route li.skipped .ri-n{background:var(--surface);color:var(--muted);border-style:dashed}',
      '.ri-route li.skipped b{text-decoration:line-through;color:var(--muted)}',
      '.ri-route li.now .ri-n{box-shadow:0 0 0 4px color-mix(in srgb,var(--mx-orange) 50%,transparent)}',
      '.ri-route b{display:block;font-size:15.5px}',
      '.ri-det{display:block;font-size:13px;color:var(--ink-2);margin-top:2px;overflow-wrap:anywhere}',
      '.ri-why{display:block;font-size:12.5px;color:var(--muted);margin-top:3px;line-height:1.4}',
      '.ri-min{font:700 13px/1 var(--sans);color:var(--ink-2);white-space:nowrap;padding-top:9px;font-variant-numeric:tabular-nums}',
      '.ri-go{background:var(--mx-blue);color:#fff;padding:22px 20px;display:flex;flex-direction:column;gap:14px;justify-content:space-between;',
      '  background-image:radial-gradient(circle,rgba(255,255,255,.12) 30%,transparent 33%);background-size:7px 7px}',
      '.ri-go .mx-kicker{color:rgba(255,255,255,.85)}',
      '.ri-go h3{font:800 32px/1 var(--serif);margin:0;color:#fff;text-shadow:2px 1.5px 0 var(--mx-orange)}',
      '.ri-go p{margin:0;font-size:13px;line-height:1.45;color:rgba(255,255,255,.92)}',
      '.ri-go .ri-behind{background:rgba(0,0,0,.18);border-radius:10px;padding:9px 11px}',
      '.ri-mins{display:flex;gap:5px}',
      '.ri-mins button{flex:1;font:700 13.5px/1 var(--sans);padding:10px 0;border-radius:999px;border:2px solid #fff;background:transparent;color:#fff;cursor:pointer;min-height:40px}',
      '.ri-mins button[aria-pressed="true"]{background:#fff;color:var(--mx-blue)}',
      '.ri-mins button[disabled]{opacity:.6;cursor:default}',
      '.ri-start{font:800 19px/1 var(--serif);background:var(--mx-orange);color:#fff;border:2px solid #fff;border-radius:999px;padding:16px 18px;cursor:pointer;',
      '  box-shadow:4px 4px 0 rgba(0,0,0,.28);min-height:56px;transition:transform .08s ease,box-shadow .12s ease}',
      '.ri-start:hover{transform:translate(-1px,-1px);box-shadow:5px 5px 0 rgba(0,0,0,.3)}',
      '.ri-start:active{transform:none;box-shadow:none}.ri-start[disabled]{opacity:.65;cursor:default;transform:none}',
      '.ri-sweep{display:inline-block;background:var(--mx-orange);color:#fff;font:800 11px/1 var(--sans);letter-spacing:.12em;padding:5px 8px;border-radius:6px;margin-left:8px;vertical-align:1px}',
      '.ri-empty{padding:16px;color:var(--ink-2);font-size:14px;line-height:1.5}',
      /* road */
      '.ri-road{display:flex;gap:10px;overflow-x:auto;padding:4px 6px 14px 4px;scroll-snap-type:x proximity;-webkit-overflow-scrolling:touch}',
      '.ri-day{flex:none;width:150px;min-width:0;overflow:hidden;scroll-snap-align:start;border:2px solid var(--ink);border-radius:12px;background:var(--surface);padding:10px;display:flex;flex-direction:column;gap:7px;min-height:150px}',
      '.ri-day header{display:flex;justify-content:space-between;align-items:baseline;gap:4px}',
      '.ri-day header b{font:800 24px/1 var(--serif);font-variant-numeric:tabular-nums}',
      '.ri-day header span{font:700 11px/1 var(--sans);color:var(--muted);text-transform:uppercase;letter-spacing:.07em}',
      '.ri-day.ri-now{border-color:var(--mx-blue);box-shadow:4px 4px 0 var(--mx-orange)}',
      '.ri-day.ri-now header span{color:var(--mx-blue)}',
      '.ri-day.exam{background:color-mix(in srgb,var(--mx-orange) 11%,var(--surface));border-color:var(--mx-orange)}',
      '.ri-exam{font:800 17px/1.05 var(--serif);color:var(--mx-orange)}',
      '.ri-exam i{font-style:normal;display:inline-block;border:2px solid var(--mx-orange);border-radius:6px;padding:2px 5px;transform:rotate(-4deg);margin-bottom:4px;font-size:11px;letter-spacing:.14em}',
      '.ri-dsweep{font:600 12.5px/1.3 var(--sans);border-left:4px solid var(--mod);padding-left:6px}',
      '.ri-dsweep i{font-style:normal;display:block;font:800 10.5px/1 var(--sans);letter-spacing:.12em;color:var(--mx-orange);margin-bottom:3px}',
      '.ri-dmod{font-size:12px;line-height:1.3;border-left:4px solid var(--mod);padding-left:6px;min-width:0}',
      '.ri-dmod b{display:block;font-size:12px;margin-bottom:1px}',
      '.ri-dmod button{display:block;width:100%;text-align:left;border:0;background:none;padding:2px 0;color:var(--ink-2);font:inherit;cursor:pointer;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}',
      '.ri-dmod button:hover{color:var(--mx-blue);text-decoration:underline}',
      '.ri-back{margin-top:auto;font-size:11px;color:var(--muted);font-weight:600}',
      /* lexicon */
      '.ri-lexbar{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:12px}',
      '.ri-tabs{display:flex;gap:6px;flex-wrap:wrap}',
      '.ri-tab{font:700 14px/1 var(--sans);padding:10px 15px;border-radius:999px;border:2px solid var(--ink);background:var(--surface);color:var(--ink);cursor:pointer;min-height:42px}',
      '.ri-tab[aria-selected="true"]{background:var(--mod);border-color:var(--mod);color:#fff;box-shadow:3px 3px 0 var(--mx-orange)}',
      '.ri-filters{display:flex;gap:4px;flex-wrap:wrap}',
      '.ri-filters button{font:600 13px/1 var(--sans);padding:8px 11px;border-radius:999px;border:1.5px solid var(--line-2);background:var(--surface);color:var(--ink-2);cursor:pointer;min-height:38px}',
      '.ri-filters button[aria-pressed="true"]{border-color:var(--ink);color:var(--ink);background:var(--hover)}',
      '.ri-search{flex:1 1 200px;min-width:0;max-width:320px;height:42px;border:2px solid var(--ink);border-radius:999px;padding:0 15px;font:500 14px var(--sans);background:var(--surface);color:var(--ink)}',
      '.ri-lexhead{display:flex;gap:14px;align-items:center;flex-wrap:wrap;margin-bottom:14px}',
      '.ri-lexcount{font:700 13px/1.2 var(--sans);color:var(--ink-2)}',
      '.ri-unit{margin:0 0 20px}',
      '.ri-unit>header{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;margin-bottom:8px}',
      '.ri-unit>header b{font:800 15px/1.2 var(--serif);color:var(--mod)}',
      '.ri-ut{font:700 15px/1.2 var(--serif)}',
      '.ri-unit>header small{font-size:12px;color:var(--muted);font-weight:600}',
      '.ri-tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:6px}',
      '.ri-tile{font:600 13px/1.22 var(--sans);text-align:left;border:0;border-radius:9px;padding:9px 10px;min-height:54px;cursor:pointer;display:flex;align-items:flex-start;gap:4px;',
      '  overflow:hidden;word-break:break-word;transition:transform .08s ease;position:relative}',
      '.ri-tile span{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}',
      '.ri-tile.mx-b-shaky span{background:color-mix(in srgb,var(--surface) 80%,transparent);border-radius:3px;box-decoration-break:clone;-webkit-box-decoration-break:clone;padding:0 2px}',
      '.ri-tile.mx-b-new{color:var(--ink-2)}',
      '.ri-tile i{font-style:normal;font-size:10px;position:absolute;right:6px;bottom:5px;opacity:.85}',
      '.ri-tile:hover{transform:translate(-1px,-1px);box-shadow:2px 2px 0 var(--ink)}',
      '.ri-tile:focus-visible{outline:3px solid var(--mx-orange);outline-offset:2px}',
      '.ri-tile.sel{outline:3px solid var(--ink);outline-offset:2px}',
      '.ri-tile.ri-flip{animation:riFlip .25s ease}',
      '@keyframes riFlip{0%{transform:scale(1)}45%{transform:scale(1.07);filter:brightness(1.2)}100%{transform:scale(1)}}',
      '.ri-wall[data-f="weak"] .ri-tile:not([data-band="weak"]),.ri-wall[data-f="shaky"] .ri-tile:not([data-band="shaky"]),.ri-wall[data-f="new"] .ri-tile:not([data-band="new"]),.ri-wall[data-f="solid"] .ri-tile:not([data-band="solid"]){display:none}',
      '.ri-unit.empty{display:none}',
      '.ri-none{color:var(--muted);font-size:14px;padding:12px 0}',
      /* detail panel */
      '.ri-panel{position:fixed;top:68px;right:16px;bottom:16px;width:min(430px,calc(100vw - 32px));z-index:5;display:flex;flex-direction:column;animation:riPanel .2s ease both}',
      'body.ri-running .ri-panel{bottom:72px}',
      '@keyframes riPanel{from{opacity:0;transform:translateX(16px)}to{opacity:1;transform:none}}',
      '.ri-panel-in{overflow:auto;padding:18px 18px 16px;flex:1;-webkit-overflow-scrolling:touch}',
      '.ri-panel h3{font-size:28px;line-height:1.08;margin:6px 0 10px;overflow-wrap:anywhere}',
      '.ri-pclose{position:absolute;top:8px;right:8px}',
      '.ri-pband{display:flex;gap:10px;align-items:flex-start;margin:6px 0 14px}',
      '.ri-pband i{flex:none;width:28px;height:28px;border-radius:8px;border:1.5px solid var(--ink)}',
      '.ri-pband b{display:block;font-size:14.5px}',
      '.ri-pband span{font-size:12.5px;color:var(--muted)}',
      '.ri-def{border:2px solid var(--ink);border-radius:12px;padding:14px;min-height:96px;background:var(--surface)}',
      '.ri-cover{display:flex;flex-direction:column;gap:12px;align-items:flex-start;color:var(--ink-2);font-size:13.5px;line-height:1.45}',
      '.ri-deftext{margin:0;font-size:16.5px;line-height:1.5;font-family:var(--serif)}',
      '.ri-grade{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;margin-top:12px}',
      '.ri-grade button{font:700 13px/1.15 var(--sans);border:2px solid var(--ink);border-radius:10px;padding:9px 4px;background:var(--surface);color:var(--ink);cursor:pointer;min-height:46px}',
      '.ri-grade button small{display:block;font-weight:600;color:var(--muted);font-size:10.5px;margin-top:3px}',
      '.ri-grade button[data-g="1"]{border-color:var(--mx-orange)}',
      '.ri-grade button[data-g="3"],.ri-grade button[data-g="4"]{border-color:var(--mx-blue)}',
      '.ri-saved{margin:12px 0 0;font-size:13px;color:var(--mx-blue);font-weight:700}',
      '.ri-auth{display:flex;flex-wrap:wrap;gap:6px;margin:12px 0 0}',
      '.ri-nail{margin-top:14px;border:2px solid var(--mx-blue);border-radius:12px;padding:12px 14px;background:color-mix(in srgb,var(--mx-blue) 6%,var(--surface))}',
      '.ri-nail h4{margin:0 0 6px;font:800 11px/1.2 var(--sans);letter-spacing:.12em;text-transform:uppercase;color:var(--mx-blue)}',
      '.ri-nail h4+p{margin:0 0 10px;font:600 15px/1.45 var(--serif)}',
      '.ri-nail ol{margin:0 0 10px;padding-left:22px;font-size:14px;line-height:1.45}',
      '.ri-nail ol li{margin:3px 0}',
      '.ri-nail .ri-muddle{border-left:4px solid var(--mx-orange);padding:4px 0 4px 9px;margin:0 0 10px;font-size:13.5px;line-height:1.45}',
      '.ri-nail .ri-eg{font-size:13.5px;line-height:1.45;margin:0 0 10px;color:var(--ink-2)}',
      '.ri-nail .ri-src{font-size:12px;display:flex;flex-direction:column;gap:3px}',
      '.ri-nail .ri-src a{color:var(--mx-blue);overflow-wrap:anywhere}',
      '.ri-nailx{margin-top:14px}',
      '.ri-plab{margin:18px 0 6px}',
      '.ri-pact{display:flex;flex-direction:column;gap:6px}',
      '.ri-pact .mx-btn{justify-content:flex-start}',
      '.ri-cards{display:flex;flex-direction:column;gap:4px}',
      '.ri-cards button{text-align:left;border:1.5px solid var(--line-2);background:var(--surface);border-radius:9px;padding:9px 10px;font:600 13px/1.25 var(--sans);color:var(--ink);cursor:pointer;min-height:40px}',
      '.ri-cards button:hover{border-color:var(--ink)}',
      '.ri-pnav{display:flex;justify-content:space-between;gap:8px;padding:10px 14px;border-top:2px solid var(--ink)}',
      /* home strip */
      '.today>.ri-home{grid-column:1/-1;display:flex;align-items:center;gap:12px;flex-wrap:wrap;border:2px solid var(--ink)!important;border-radius:14px;',
      '  background:var(--surface)!important;box-shadow:4px 4px 0 color-mix(in srgb,var(--mx-blue) 30%,transparent);padding:12px 14px}',
      '.ri-home-k{font:800 19px/1 var(--serif);color:var(--mx-blue);text-shadow:1.5px 1px 0 color-mix(in srgb,var(--mx-orange) 55%,transparent)}',
      '.ri-home-chips{display:flex;gap:8px;flex-wrap:wrap;flex:1 1 300px}',
      '.ri-chip{display:inline-flex;align-items:center;gap:6px;border:2px solid var(--mod);border-radius:999px;padding:4px 11px 4px 4px;font:600 12.5px/1 var(--sans);color:var(--ink);background:var(--surface)}',
      '.ri-chip b{font:800 15px/1 var(--serif);background:var(--mod);color:#fff;border-radius:999px;padding:4px 8px;font-variant-numeric:tabular-nums}',
      '.ri-chip.done{opacity:.6}',
      '.ri-home .ri-start{font-size:15px;padding:11px 16px;min-height:44px;border-color:var(--ink);box-shadow:3px 3px 0 var(--ink)}',
      /* rail + finish */
      'body.ri-running .mx-stage,body.ri-running .modal{bottom:58px}',
      '.ri-rail{position:fixed;left:0;right:0;bottom:0;z-index:3050;display:flex;align-items:center;gap:10px;padding:8px 14px calc(8px + env(safe-area-inset-bottom,0px));',
      '  background:var(--ink);color:var(--paper);min-height:58px;font-family:var(--sans)}',
      '.ri-rail .mx-btn{border-color:var(--paper);background:transparent;color:var(--paper)}',
      '.ri-rail .mx-btn:hover{box-shadow:2px 2px 0 var(--mx-orange)}',
      '.ri-rail-stops{display:flex;gap:4px;flex:none}',
      '.ri-rail-stop{width:22px;height:8px;border-radius:99px;background:color-mix(in srgb,var(--paper) 30%,transparent)}',
      '.ri-rail-stop.done{background:var(--mx-blue)}.ri-rail-stop.now{background:var(--mx-orange)}.ri-rail-stop.skipped{background:transparent;box-shadow:inset 0 0 0 1.5px color-mix(in srgb,var(--paper) 45%,transparent)}',
      '.ri-rail-text{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}',
      '.ri-rail-text b{font-size:11.5px;letter-spacing:.06em;text-transform:uppercase;opacity:.8}',
      '.ri-rail-text span{font-size:14px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.ri-finish-wrap{position:absolute;inset:0;z-index:8;background:color-mix(in srgb,var(--paper) 72%,transparent);display:grid;place-items:center;padding:16px;animation:mxIn .2s ease both}',
      '.ri-finish{max-width:520px;width:100%;padding:26px 24px 22px;position:relative;max-height:calc(100% - 20px);overflow:auto}',
      '.ri-finish h3{font-size:34px;margin:6px 0 14px;line-height:1.05;padding-right:70px}',
      '.ri-stamp{position:absolute;top:18px;right:16px;font:800 14px/1 var(--serif);letter-spacing:.12em;color:var(--mx-orange);border:3px solid var(--mx-orange);border-radius:8px;padding:6px 8px;transform:rotate(9deg)}',
      '.ri-fin-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(100px,1fr));gap:8px;margin-bottom:16px}',
      '.ri-fin-stats div{border:2px solid var(--ink);border-radius:10px;padding:10px}',
      '.ri-fin-stats b{display:block;font:800 26px/1 var(--serif);font-variant-numeric:tabular-nums}',
      '.ri-fin-stats span{font-size:11.5px;color:var(--muted);font-weight:600}',
      '.ri-fin-rd{list-style:none;margin:8px 0 14px;padding:0;display:flex;flex-direction:column;gap:6px}',
      '.ri-fin-rd li{display:flex;align-items:baseline;gap:8px;font-size:15px}',
      '.ri-fin-mod{font-weight:700;border-left:5px solid var(--mod);padding-left:7px;min-width:90px}',
      '.ri-fin-after{font:800 20px/1 var(--serif);color:var(--mx-blue)}',
      '.ri-fin-delta{font:700 12px/1 var(--sans);color:var(--muted)}.ri-fin-delta.up{color:var(--mx-blue)}',
      '.ri-fin-note{font-size:13px;color:var(--ink-2);line-height:1.45}',
      '.ri-fin-btns{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}',
      '@media (max-width:900px){.ri-run{grid-template-columns:1fr}.ri-go{order:-1}}',
      '@media (max-width:640px){',
      '  .ri-hero{margin-bottom:12px}.ri-stats{width:100%}.ri-stat{flex:1 1 calc(50% - 10px);padding:8px 10px;min-height:54px}.ri-stat b{font-size:19px}',
      '  .ri-tickets{grid-template-columns:1fr;gap:14px}.ri-ticket{grid-template-columns:92px minmax(0,1fr)}.ri-days{font-size:52px}.ri-tk-main{padding:18px 12px 12px}',
      '  .ri-route{padding:16px 14px}.ri-route li{grid-template-columns:32px minmax(0,1fr);gap:10px}.ri-n{width:32px;height:32px;font-size:14px}.ri-route ol::before{left:15px}',
      '  .ri-min{grid-column:2;padding-top:0}',
      '  .ri-tiles{grid-template-columns:repeat(2,minmax(0,1fr))}.ri-tile{font-size:12.5px;min-height:50px}',
      '  .ri-search{max-width:none;flex-basis:100%}',
      '  .ri-panel{top:auto;left:0;right:0;bottom:0;width:auto;max-height:84vh;border-radius:16px 16px 0 0;animation-name:riSheet}',
      '  body.ri-running .ri-panel{bottom:58px}',
      '  .ri-rail{gap:8px;padding-left:10px;padding-right:10px}.ri-rail-stops{display:none}',
      '  .ri-day{width:138px}',
      '  .ri-sec>header h2{font-size:22px}',
      '  .ri-hide-sm{display:none}',
      '}',
      '@keyframes riSheet{from{opacity:0;transform:translateY(20px)}to{opacity:1;transform:none}}',
      '@media (prefers-reduced-motion: reduce){.ri-panel,.ri-finish-wrap,.ri-tile.ri-flip{animation:none}.ri-tile,.ri-start,.ri-ring .fg{transition:none}}'
    ].join('\n'));
  }

  /* ---------- rendering ---------- */
  function riBandsBar(rd) {
    if (!rd.n) return '<div class="ri-bands"></div>';
    var seg = function (k, cls) { return rd[k] ? '<span class="mx-b-' + cls + '" style="width:' + (rd[k] / rd.n * 100).toFixed(2) + '%"></span>' : ''; };
    return '<div class="ri-bands" role="img" aria-label="' + rd.solid + ' solid, ' + rd.shaky + ' shaky, ' + rd.weak + ' weak, ' + rd.fresh + ' not started">' +
      seg('solid', 'solid') + seg('shaky', 'shaky') + seg('weak', 'weak') + seg('fresh', 'new') + '</div>';
  }
  function riTicketHTML(x, plan) {
    var rd = x.list ? mxReadiness(x.module) : null, stub, main;
    if (x.passed) stub = '<span class="ri-sat">SAT</span><small style="margin-top:8px">' + esc(riDate(x.at)) + '</small>';
    else if (x.left === null) stub = '<b class="ri-days sm" aria-hidden="true">?</b><small>no date yet</small>';
    else stub = '<b class="ri-days">' + x.left + '</b><small>' + (x.left === 0 ? 'exam today' : x.left === 1 ? 'day to go' : 'days to go') + '</small>';
    main = '<h3>' + esc(x.label) + (x.at ? '<span>' + esc(riDate(x.at)) + '</span>' : '') + '</h3>';
    if (rd) {
      var inSet = plan ? plan.set.filter(function (it) { return it.module === x.module; }).length : 0;
      main += '<div class="ri-pct"><b data-ri-score>' + rd.score + '%</b><span>' + (x.passed ? 'how ready you were on the day.' :
          'ready: on exam day you\'d likely remember about ' + rd.score + '% of its ' + rd.n + ' principles' + (mxItems(x.module).some(mxLow) ? ' (not counting Unit 1, the introduction, which comes last)' : '') + '.') + '</span></div>' + riBandsBar(rd);
      if (x.passed) main += '<p class="ri-nolist">Done. Well done for getting through it.</p>';
      else main += '<div class="ri-figs"><div><b>' + rd.seen + '</b><span>of ' + rd.n + ' started</span></div><div><b>' + inSet + '</b><span>in today\'s set</span></div></div>' +
        '<div class="ri-tk-act">' + (x.left === null ? '<button type="button" class="mx-btn mx-sm mx-hot" data-ri="plan">📅 Set the exam date</button>' : '') +
        '<button type="button" class="mx-btn mx-sm" data-ri="lex" data-mod="' + x.module + '">See its Lexicon</button></div>';
    } else {
      main += '<p class="ri-nolist">' + (x.passed ? 'Done.' : 'No principle list for this module, so only the countdown shows here.') + '</p>' +
        (x.left === null ? '<button type="button" class="mx-btn mx-sm mx-hot" data-ri="plan">📅 Set the exam date</button>' : '');
    }
    return '<article class="ri-ticket mx-card' + (x.passed ? ' passed' : '') + '" style="--mod:' + riColor(x.module) + '" data-ri-ticket="' + x.module + '" aria-label="' + esc(x.label) + '">' +
      '<div class="ri-stub">' + stub + '</div><div class="ri-tk-main">' + main + '</div></article>';
  }
  function riStatsHTML(plan) {
    plan = plan || mxDayPlan();
    var frac = plan.size ? Math.min(1, plan.done / plan.size) : 1, C = 2 * Math.PI * 19, blind = riBlind();
    return '<div class="ri-stats">' +
      '<div class="ri-stat" title="Days in a row with at least one principle tested"><span style="font-size:24px" aria-hidden="true">🔥</span><div><b data-ri-streak>' + mxStreak() + '</b><span>day streak</span></div></div>' +
      '<div class="ri-stat" title="Today\'s set: a fixed number each day, so it never piles up"><svg class="ri-ring" viewBox="0 0 44 44" aria-hidden="true"><circle class="bg" cx="22" cy="22" r="19"/>' +
        '<circle class="fg" cx="22" cy="22" r="19" stroke-dasharray="' + C.toFixed(1) + '" stroke-dashoffset="' + (C * (1 - frac)).toFixed(1) + '" transform="rotate(-90 22 22)"/></svg>' +
        '<div><b data-ri-today>' + plan.done + '<small style="font-size:13px;color:var(--muted)">/' + plan.size + '</small></b><span>' + (plan.left ? 'today · ≈ ' + plan.minutes + ' min left' : 'today · done') + '</span></div></div>' +
      (blind.length ? '<div class="ri-stat ri-blind" title="Questions you got wrong while you were sure"><div><b data-ri-blind>' + blind.length + '</b><span>blind spots</span></div>' +
        '<button type="button" class="mx-btn mx-sm mx-hot" data-ri="blind"' + (riClaude() ? '' : ' disabled') + '>Practise</button></div>' : '') +
      '</div>';
  }
  function riRunHTML() {
    var p = riPlan(), r = ri.run, steps = r ? r.steps : p.steps, mins = riMins(), dp = mxDayPlan(), bh = riBehind(dp);
    var list = steps.length ? '<ol>' + steps.map(function (s, i) {
        var st = r ? (s.state === 'done' ? ' done' : s.state === 'skipped' ? ' skipped' : i === r.i ? ' now' : '') : '';
        return '<li class="ri-step' + (s.blind ? ' blind' : '') + st + '" data-kind="' + s.kind + '"><span class="ri-n">' + (s.state === 'done' ? '✓' : i + 1) + '</span>' +
          '<div><b>' + esc(s.label) + '</b><span class="ri-det">' + esc(s.detail) + '</span><span class="ri-why">' + esc(s.why) + '</span></div>' +
          '<span class="ri-min">' + riMinsText(s.mins) + '</span></li>';
      }).join('') + '</ol>'
      : '<p class="ri-empty">' + (mx.on ? 'Nothing to plan right now: every principle is resting until it\'s due. Pick a unit from the Lexicon below if you want more.' :
        'Your principle lists aren\'t here yet. They load from your claude.ai library: open the app there and the Run-in fills itself in.') + '</p>';
    var behind = bh && !r ? '<p class="ri-behind" data-ri-behind>To start every principle before ' + (bh.first ? esc(mxLabel(bh.first.module)) + ' on ' + esc(riDate(mxExamAt(bh.first.module))) : 'your exams') +
      ', ' + bh.mins + ' minutes a day would do it' + (bh.mins > mins ? '.' : ': you\'re set up for that.') + '</p>' : '';
    var waiting = dp.waiting && !r ? '<p style="opacity:.85">' + dp.waiting + ' more lined up for the coming days, most at risk first.</p>' : '';
    return '<div class="ri-run mx-card"><div class="ri-route"><p class="mx-kicker">The route' + (p.focus ? ' · focus: ' + esc(mxLabel(p.focus)) : '') + (p.sweep ? '<span class="ri-sweep">FINAL SWEEP</span>' : '') + '</p>' +
      '<h3 class="mx-ink" style="font-size:23px;margin:4px 0 0">' + (r ? 'Step ' + Math.min(r.i + 1, r.steps.length) + ' of ' + r.steps.length : p.sweep ? 'Everything on ' + esc(mxLabel(p.sweep)) + ', one last time' : 'Built from what you know and what you don\'t') + '</h3>' +
      list + '</div>' +
      '<div class="ri-go"><div><p class="mx-kicker">Today\'s run</p><h3>' + (p.mins ? '≈ ' + p.mins + ' min' : 'All clear') + '</h3></div>' +
      '<div><p class="mx-kicker" style="margin-bottom:6px">Minutes a day for your set</p><div class="ri-mins" role="group" aria-label="Minutes a day for your set">' + RI_MINS.map(function (m) {
        return '<button type="button" data-ri-mins="' + m + '" aria-pressed="' + (m === mins) + '"' + (r ? ' disabled' : '') + '>' + m + '</button>'; }).join('') + '</div></div>' +
      behind + waiting +
      '<p>Each step opens by itself when the last one ends.</p>' +
      '<button type="button" class="ri-start" data-ri="start"' + (steps.length && !r ? '' : ' disabled') + '>' + (r ? 'Run in progress…' : '▶ Start today\'s run') + '</button></div></div>';
  }
  function riRoadHTML() {
    var road = riRoad();
    if (!road) return '<p class="ri-empty">Add your exam dates and the road to each exam is laid out here, day by day. <button type="button" class="mx-btn mx-sm mx-hot" data-ri="plan">📅 Exam dates</button></p>';
    var unitBtn = function (m, u) { return '<button type="button" data-ri-unit="' + u.n + '" data-mod="' + m + '" title="Unit ' + u.n + ': ' + esc(u.title) + ' (' + u.rd.score + '% ready)">U' + u.n + ' · ' + esc(u.title) + '</button>'; };
    return '<div class="ri-road" id="riRoad">' + road.days.map(function (day) {
      var dt = new Date(day.at), body = '';
      day.exams.forEach(function (m) { body += '<div class="ri-exam"><i>EXAM</i><br>' + esc(mxLabel(m)) + '</div>'; });
      day.sweep.forEach(function (m) { body += '<div class="ri-dsweep" style="--mod:' + riColor(m) + '"><i>FINAL SWEEP</i>' + esc(mxLabel(m)) + ': everything, weakest first</div>'; });
      day.study.forEach(function (s) {
        body += '<div class="ri-dmod" style="--mod:' + riColor(s.module) + '"><b>' + (day.exams.length ? 'Then: ' : '') + esc(mxLabel(s.module)) + '</b>' + s.units.map(function (u) { return unitBtn(s.module, u); }).join('') + '</div>';
      });
      if (!body) body = '<div class="ri-dmod" style="--mod:var(--line-2)">Light reviews</div>';
      return '<div class="ri-day' + (day.today ? ' ri-now' : '') + (day.exams.length ? ' exam' : '') + '" data-ri-day="' + day.key + '"' + (day.today ? ' aria-current="date"' : '') + '>' +
        '<header><b>' + dt.getDate() + '</b><span>' + (day.today ? 'Today' : day.d === 1 ? 'Tmrw' : dt.toLocaleDateString('en-GB', { weekday: 'short' })) + ' · ' + dt.toLocaleDateString('en-GB', { month: 'short' }) + '</span></header>' +
        body + (day.back ? '<span class="ri-back">' + day.back + ' coming back</span>' : '') + '</div>';
    }).join('') + '</div>';
  }
  var RI_BAND = {
    solid: { short: 'solid', title: 'Solid', say: 'You\'d likely remember this on exam day.' },
    shaky: { short: 'shaky', title: 'Shaky', say: 'Probably there on exam day, but not safe yet.' },
    weak: { short: 'weak', title: 'Weak', say: 'You\'d probably forget this by exam day.' },
    'new': { short: 'not started', title: 'Not started', say: 'You haven\'t tested yourself on this yet.' }
  };
  function riLexHTML() {
    var mods = mxModules();
    if (!mods.length) return '<p class="ri-empty">The Lexicon appears here once your principle lists have loaded.</p>';
    if (mods.indexOf(ri.mod) < 0) ri.mod = (riCtx()[0] || {}).module || mods[0];
    return '<div class="ri-lexbar"><div class="ri-tabs" role="tablist" aria-label="Module">' + mods.map(function (m) {
        return '<button type="button" role="tab" class="ri-tab" style="--mod:' + riColor(m) + '" data-ri-tab="' + m + '" aria-selected="' + (m === ri.mod) + '">' + esc(mxLabel(m)) + '</button>'; }).join('') + '</div>' +
      '<div class="ri-filters" role="group" aria-label="Show">' + [['all', 'All'], ['weak', 'Weak'], ['shaky', 'Shaky'], ['new', 'Not started'], ['solid', 'Solid']].map(function (f) {
        return '<button type="button" data-ri-f="' + f[0] + '" aria-pressed="' + (ri.filter === f[0]) + '">' + f[1] + '</button>'; }).join('') + '</div>' +
      '<input type="search" class="ri-search" id="riSearch" placeholder="Find a principle…" aria-label="Find a principle" value="' + esc(ri.q) + '"></div>' +
      '<div class="ri-lexhead"><div class="mx-legend"><span><i class="mx-b-solid"></i>Solid</span><span><i class="mx-b-shaky"></i>Shaky</span><span><i class="mx-b-weak"></i>Weak</span><span><i class="mx-b-new"></i>Not started</span><span>◆ Nailed-down breakdown</span></div>' +
      '<span class="ri-lexcount" id="riLexCount"></span></div>' +
      '<div class="ri-wall" id="riWall" data-f="' + ri.filter + '"></div>';
  }
  function riTileHTML(it) {
    var b = mxBand(it);
    return '<button type="button" class="ri-tile mx-b-' + b + '" data-band="' + b + '" data-id="' + esc(it.id) + '" data-s="' + esc((it.head + ' ' + it.auth).toLowerCase()) + '" aria-label="' + esc(it.head + ' — ' + RI_BAND[b].short) + '">' +
      '<span>' + esc(it.head) + '</span>' + (it.x ? '<i aria-hidden="true">◆</i>' : '') + '</button>';
  }
  function riUnitSmall(rd) { return rd.score + '% ready · ' + rd.solid + ' solid · ' + rd.shaky + ' shaky · ' + rd.weak + ' weak · ' + rd.fresh + ' not started'; }
  function riWallRender() {
    var wall = $('#riWall'); if (!wall) return;
    var l = riListOf(ri.mod); if (!l) { wall.innerHTML = ''; return; }
    wall.style.setProperty('--mod', riColor(ri.mod));
    wall.innerHTML = l.units.map(function (u) {
      if (!u.items.length) return '';
      return '<section class="ri-unit" data-unit="' + u.n + '" id="riU-' + ri.mod + '-' + u.n + '"><header><b>Unit ' + u.n + '</b><span class="ri-ut">' + esc(u.title) + '</span>' +
        '<small>' + riUnitSmall(mxReadiness(ri.mod, u.n)) + '</small></header><div class="ri-tiles">' + u.items.map(riTileHTML).join('') + '</div></section>';
    }).join('');
    riWallFilter();
  }
  function riWallFilter() {
    var wall = $('#riWall'); if (!wall) return;
    wall.setAttribute('data-f', ri.filter);
    var q = ri.q.trim().toLowerCase(), shown = 0, total = 0;
    wall.querySelectorAll('.ri-unit').forEach(function (sec) {
      var vis = 0;
      sec.querySelectorAll('.ri-tile').forEach(function (t) {
        total++;
        var hit = !q || t.getAttribute('data-s').indexOf(q) >= 0;
        t.hidden = !hit;
        if (hit && (ri.filter === 'all' || t.getAttribute('data-band') === ri.filter)) vis++;
      });
      sec.classList.toggle('empty', !vis); shown += vis;
    });
    var none = wall.querySelector('.ri-none');
    if (!shown && !none) { none = document.createElement('p'); none.className = 'ri-none'; wall.appendChild(none); }
    if (none) { none.hidden = !!shown; none.textContent = q ? 'No principle matches “' + ri.q.trim() + '”.' : 'None in this group right now.'; }
    var c = $('#riLexCount'); if (c) c.textContent = shown === total ? total + ' principles' : shown + ' of ' + total + ' principles';
  }

  /* ---------- detail panel: a self-test first ---------- */
  function riWhen(m) {
    if (!m) return 'Never tested yet.';
    var d = m[3] - Date.now();
    if (d <= 0) return 'Ready to be tested again.';
    var days = Math.round(d / DAY);
    return days < 1 ? 'Comes back later today.' : 'Comes back in ' + plural(days, 'day') + ' (' + riDate(m[3]) + ').';
  }
  // Fallback renderer; the core's mxAtomHtml (textbook first, then beyond it, then links) is used when present.
  function riNailHTML(x) {
    if (!x) return '';
    var safe = (x.src || []).filter(function (r) { return /^https:\/\//.test(r.u || ''); });
    return '<div class="ri-nail" data-ri-nail>' +
      (x.plain ? '<h4>In plain words</h4><p>' + esc(x.plain) + '</p>' : '') +
      (x.steps && x.steps.length ? '<h4>Step by step</h4><ol>' + x.steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>' : '') +
      (x.muddle ? '<h4>Don\'t muddle</h4><p class="ri-muddle">' + esc(x.muddle) + '</p>' : '') +
      (x.eg ? '<h4>Example</h4><p class="ri-eg">' + esc(x.eg) + '</p>' : '') +
      (safe.length ? '<h4>Checked against</h4><div class="ri-src">' + safe.map(function (r) { return '<a href="' + esc(r.u) + '" target="_blank" rel="noopener noreferrer">' + esc(r.t || r.u) + '</a>'; }).join('') + '</div>' : '') +
      '</div>';
  }
  function riPanelHTML(it) {
    var m = mxMemOf(it), b = mxBand(it), B = RI_BAND[b];
    var auth = String(it.auth || '').split(/;\s*/).filter(Boolean), cards = mxCards(it), ex = mxExamAt(it.module);
    var pct = m ? 'Chance you\'d remember it now: ' + Math.round(mxRecall(m) * 100) + '%' + (ex ? ' · on exam day: ' + Math.round(mxRecall(m, ex) * 100) + '%' : '') : '';
    return '<div class="ri-panel-in"><button type="button" class="mx-btn mx-ghost mx-sm ri-pclose" data-ri="pclose" aria-label="Close">✕</button>' +
      '<p class="mx-kicker" style="padding-right:40px">' + esc(mxLabel(it.module)) + ' · Unit ' + it.unit + ' · ' + esc(it.unitTitle) + '</p>' +
      '<h3 class="mx-ink" id="riPanelT">' + esc(it.head) + '</h3>' +
      '<div class="ri-pband"><i class="mx-b-' + b + '"></i><div><b data-ri-pband="' + b + '">' + esc(B.title) + ': ' + esc(B.say) + '</b><span>' + esc(riWhen(m)) + (pct ? '<br>' + esc(pct) : '') + '</span></div></div>' +
      '<div class="ri-def" id="riDef">' + (ri.shown
        ? '<p class="ri-deftext" id="riDefText">' + esc(it.def) + '</p>' +
          (auth.length ? '<div class="ri-auth">' + auth.map(function (a) { return '<span class="mx-chip">' + esc(a) + '</span>'; }).join('') + '</div>' : '') +
          (ri.saved ? '<p class="ri-saved" role="status">' + esc(ri.saved) + '</p>' :
          '<div class="ri-grade" role="group" aria-label="How well did you know it?">' + [[1, 'Didn\'t know', 'see it again soon'], [2, 'Hard', 'shorter gap'], [3, 'Got it', 'normal gap'], [4, 'Easy', 'longer gap']].map(function (g) {
            return '<button type="button" data-g="' + g[0] + '">' + g[1] + '<small>' + g[0] + ' · ' + g[2] + '</small></button>'; }).join('') + '</div>')
        : '<div class="ri-cover"><span>Say what it means out loud first, then check. Trying to recall it is what makes it stick.</span>' +
          '<button type="button" class="mx-btn mx-go" data-ri="reveal" id="riReveal">Reveal the definition</button></div>') + '</div>' +
      (ri.shown ? (it.x && typeof mxAtomHtml === 'function' ? '<div class="ri-nailx" data-ri-nail>' + mxAtomHtml(it.x) + '</div>' : riNailHTML(it.x)) : (it.x ? '<p class="ri-soft" style="margin-top:8px">◆ A step-by-step breakdown shows after you reveal.</p>' : '')) +
      '<p class="mx-kicker ri-plab">Work on Unit ' + it.unit + '</p><div class="ri-pact">' +
        '<button type="button" class="mx-btn mx-sm" data-ri="t-define">✍ Drill this unit</button>' +
        '<button type="button" class="mx-btn mx-sm" data-ri="t-dump">🧠 Brain dump this unit</button>' +
        '<button type="button" class="mx-btn mx-sm" data-ri="t-spot">🔎 Spot the issues in this unit</button></div>' +
      (cards.length ? '<p class="mx-kicker ri-plab">Your cards on this</p><div class="ri-cards">' + cards.map(function (e) { return '<button type="button" data-ri-card="' + esc(e.id) + '">' + esc(e.name) + '</button>'; }).join('') + '</div>' : '') +
      '</div><div class="ri-pnav"><button type="button" class="mx-btn mx-sm mx-ghost" data-ri="pprev">◀ Previous</button><button type="button" class="mx-btn mx-sm" data-ri="pnext">Next ▶</button></div>';
  }
  function riPanelOpen(id, keepFocus) {
    var it = mx.byId[id]; if (!it || !ri.stage) return;
    if (ri.sel !== id) { ri.shown = false; ri.saved = ''; }
    ri.sel = id;
    var p = $('#riPanel');
    if (!p) {
      ri.lastFocus = document.activeElement;
      p = document.createElement('aside'); p.id = 'riPanel'; p.className = 'ri-panel mx-card';
      p.setAttribute('role', 'dialog'); p.setAttribute('aria-labelledby', 'riPanelT');
      ri.stage.el.appendChild(p);
    }
    p.innerHTML = riPanelHTML(it);
    document.querySelectorAll('#riWall .ri-tile.sel').forEach(function (t) { t.classList.remove('sel'); });
    var tile = document.querySelector('#riWall .ri-tile[data-id="' + id + '"]'); if (tile) tile.classList.add('sel');
    if (!keepFocus) { var f = p.querySelector('#riReveal') || p.querySelector('.ri-grade button') || p.querySelector('[data-ri="pnext"]'); if (f) f.focus(); }
  }
  function riPanelClose() {
    var p = $('#riPanel'); if (p) p.parentNode.removeChild(p);
    var id = ri.sel; ri.sel = null; ri.shown = false; ri.saved = '';
    document.querySelectorAll('#riWall .ri-tile.sel').forEach(function (t) { t.classList.remove('sel'); });
    var tile = id && document.querySelector('#riWall .ri-tile[data-id="' + id + '"]');
    if (tile) tile.focus(); else if (ri.lastFocus && document.contains(ri.lastFocus)) ri.lastFocus.focus();
  }
  function riPanelStep(dir) {
    var tiles = Array.prototype.filter.call(document.querySelectorAll('#riWall .ri-tile'), function (t) { return t.offsetParent !== null; });
    if (!tiles.length) return;
    var i = -1; tiles.forEach(function (t, k) { if (t.getAttribute('data-id') === ri.sel) i = k; });
    var n = tiles[(i + dir + tiles.length) % tiles.length];
    riPanelOpen(n.getAttribute('data-id')); n.scrollIntoView({ block: 'nearest' });
  }
  function riReveal() { if (!ri.sel) return; ri.shown = true; riPanelOpen(ri.sel, true); var gb = $('#riPanel .ri-grade button[data-g="3"]'); if (gb) gb.focus(); }
  function riPanelGrade(g) {
    var it = mx.byId[ri.sel]; if (!it || !ri.shown || ri.saved) return;
    var m = mxGrade(it.id, g, 'run');
    ri.saved = 'Saved. ' + riWhen(m);
    riPanelOpen(it.id, true);
    var nx = $('#riPanel [data-ri="pnext"]'); if (nx) nx.focus();
  }

  /* ---------- the stage ---------- */
  function riHeroHTML(plan) {
    var nx = riMods().filter(function (x) { return x.left !== null && x.left >= 0; })[0];
    var h = nx ? (nx.left === 0 ? '<em>' + esc(nx.label) + '</em> is today.' : nx.left === 1 ? '<em>' + esc(nx.label) + '</em> is tomorrow.' : '<em>' + nx.left + ' days</em> to ' + esc(nx.label) + '.') : 'The run-in to your exams.';
    return '<div><p class="mx-kicker">The countdown</p><h1 class="mx-ink">' + h + '</h1>' +
      '<p>Each principle comes back just before you\'d forget it, and never after its exam. Do today\'s run and these numbers go up.</p></div>' +
      '<div id="riStats">' + riStatsHTML(plan) + '</div>';
  }
  function riRefresh(now) {
    clearTimeout(ri.refreshT);
    if (!now) { ri.refreshT = setTimeout(function () { riRefresh(true); }, 350); return; }
    if (!ri.stage || !document.getElementById('riStage')) return;
    var plan = mxDayPlan();
    var set = function (id, html) { var el = document.getElementById(id); if (el) el.innerHTML = html; };
    set('riHero', riHeroHTML(plan));
    set('riTickets', riMods().map(function (x) { return riTicketHTML(x, plan); }).join(''));
    set('riRunBox', riRunHTML());
    var road = document.getElementById('riRoad'), sx = road ? road.scrollLeft : 0;
    set('riRoadBox', riRoadHTML());
    road = document.getElementById('riRoad'); if (road) road.scrollLeft = sx;
    set('riWkBox', riWeakHTML());
  }
  // LEVELLING THE FIELD (owner, 25 Dec): the weak kinds of question (wkWeakest over memory/perf.wk), weak topics (suggestions:
  // quizzes, quick tests, review, mistakes) and principles that slipped (last grade ≤ 2, or brought back by a wrong quiz answer).
  if (window.__mxTest) window.__wk = { add: function (k, r) { wkAdd(k, r); }, weakest: function (p, ids, m) { return wkWeakest(p, ids, m); }, bag: function () { return qzTypeBag(); },
    types: function () { return QZ_TYPES; }, quizAnswer: function (q, c, r, conf) { memoryQuizAnswer(q, c, r, conf); }, perf: function () { return state.perf; },
    kind: function (it, k) { return dfKind(it, k, 'mixed'); }, html: function () { return riWeakHTML(); }, prio: function (e) { return cardPriority(e, qzHistory()); }, setQz: function (o) { qz = o; } };
  var RI_DF_KIND = { define: 'Define it', elements: 'The elements', name: 'Name it', who: 'Who said it?' };
  function riShapeName(i) { var t = QZ_TYPES[+i] || ''; return t.split(':')[0]; }
  function riWeakHTML() {
    var rows = [], pct = function (x) { return Math.round(100 * x.r / Math.max(1, x.n)) + '% of ' + x.n; };
    var shapes = typeof wkWeakest === 'function' ? wkWeakest('q', QZ_TYPES.map(function (t, i) { return i; }), 3).slice(0, 3) : [];
    var kinds = typeof wkWeakest === 'function' ? wkWeakest('d', ['define', 'elements', 'name', 'who'], 4).slice(0, 2) : [];
    var tops = typeof suggestions === 'function' ? suggestions('all', 4) : [];
    var slips = mx.items.filter(function (it) { var m = mxMemOf(it); return (m && m[6] && m[6] <= 2 && m[3] > Date.now()) || mxNudged(it); }).slice(0, 8);
    if (shapes.length) rows.push('<div class="ri-wk"><b>Quiz questions shaped like</b><ul>' + shapes.map(function (x) { return '<li>' + esc(riShapeName(x.id)) + ' <span>' + pct(x) + ' right</span></li>'; }).join('') + '</ul><small>These shapes now come up about twice as often in your quizzes.</small></div>');
    if (kinds.length) rows.push('<div class="ri-wk"><b>Define it cards</b><ul>' + kinds.map(function (x) { return '<li>' + esc(RI_DF_KIND[x.id] || x.id) + ' <span>' + pct(x) + ' good</span></li>'; }).join('') + '</ul><small>Mixed drills give you more of this kind.</small></div>');
    if (tops.length) rows.push('<div class="ri-wk"><b>Topics</b><ul>' + tops.map(function (g) { return '<li>' + esc(g.topic) + ' <span>' + esc(g.reasons[0] || '') + '</span></li>'; }).join('') + '</ul><small>Quizzes on these lean towards the cards you miss.</small></div>');
    if (slips.length) rows.push('<div class="ri-wk"><b>Principles that slipped</b><ul>' + slips.map(function (it) { return '<li><button type="button" class="ri-wk-p" data-id="' + esc(it.id) + '">' + esc(it.head) + '</button> <span>' + esc(mxLabel(it.module)) + ' ' + esc(it.unit) + '</span></li>'; }).join('') + '</ul><small>Back in your daily set sooner. A wrong quiz answer brings its principles back too.</small></div>');
    if (!rows.length) return '<p class="ri-wk-none">Nothing stands out yet. As you answer quizzes and drills, the kinds of question you miss show up here, and the app starts giving you more of them.</p>';
    return '<div class="ri-wks">' + rows.join('') + '</div><p class="ri-wk-none">Your daily set stays the same size: these just come first.</p>';
  }
  function riRender() {
    var st = ri.stage; if (!st) return;
    var plan = mxDayPlan();
    st.body.innerHTML = '<div class="mx-wrap">' +
      '<div class="ri-hero" id="riHero">' + riHeroHTML(plan) + '</div>' +
      '<div class="ri-tickets" id="riTickets">' + riMods().map(function (x) { return riTicketHTML(x, plan); }).join('') + '</div>' +
      '<section class="ri-sec" aria-labelledby="riRunH"><header><h2 class="mx-ink" id="riRunH">Today\'s run</h2><p>One button: the most useful things to do today, in the best order.</p></header><div id="riRunBox">' + riRunHTML() + '</div></section>' +
      '<section class="ri-sec" aria-labelledby="riRoadH"><header><h2 class="mx-ink" id="riRoadH">The road to the exams</h2><p>Weakest units first, modules mixed, a final sweep the day before each exam. It re-plans itself as you learn.</p></header><div id="riRoadBox">' + riRoadHTML() + '</div></section>' +
      '<section class="ri-sec" aria-labelledby="riWkH"><header><h2 class="mx-ink" id="riWkH">Levelling the field</h2><p>What you keep getting wrong, across every test in the app — and how the app is quietly giving you more of it.</p></header><div id="riWkBox">' + riWeakHTML() + '</div></section>' +
      '<section class="ri-sec" id="riLexSec" aria-labelledby="riLexH"><header><h2 class="mx-ink" id="riLexH">The Living Lexicon</h2><p>Every principle, coloured by how likely you are to remember it on exam day. Tap one to test yourself.</p></header>' + riLexHTML() + '</section>' +
      '</div>';
    riWallRender();
  }
  function openRunin(opts) {
    opts = opts || {};
    if (!mxOn()) { toast('The Run-in is only in the main app.'); return; }
    riCssAll();
    var st = mxStage('riStage', { title: 'The Run-in', sub: 'Exam countdown', onClose: riStageClosed });
    ri.stage = st; ri.sel = null; ri.shown = false;
    st.top.innerHTML = '<button type="button" class="mx-btn mx-sm" data-ri="plan" title="Exam dates and study plan">📅 <span class="ri-hide-sm">Exam dates</span></button>';
    st.body.innerHTML = '<div class="mx-wrap"><p style="padding:30px 0"><span class="mx-busy"></span> Loading your principles…</p></div>';
    st.el.addEventListener('click', riClick);
    st.el.addEventListener('input', function (ev) { if (ev.target.id === 'riSearch') { ri.q = ev.target.value; riWallFilter(); } });
    mxLoad().then(function () {
      if (ri.stage !== st || !document.getElementById('riStage')) return;
      riRender();
      if (opts.mod && mxModules().indexOf(opts.mod) >= 0) riSetMod(opts.mod);
      if (opts.start) riStart();
    }, function () { st.body.innerHTML = '<div class="mx-wrap"><p class="ri-empty">Your principles couldn\'t be loaded just now. Close this and try again in a moment.</p></div>'; });
  }
  function riSetMod(m) {
    if (ri.sel) riPanelClose();
    ri.mod = m;
    document.querySelectorAll('#riStage .ri-tab').forEach(function (t) { t.setAttribute('aria-selected', String(t.getAttribute('data-ri-tab') === m)); });
    riWallRender();
  }
  function riStageClosed() {
    if (ri.run) { var r = ri.run; ri.run = null; r.steps.forEach(function (s) { if (s.stop) s.stop(); }); riRail(); toast('Today\'s run ended.'); }
    ri.stage = null; ri.sel = null;
    renderToday();
  }
  function riToolOpen(kind, it) {
    var f = riTool(kind); if (!f || !it) return;
    f({ module: it.module, unit: it.unit, from: 'run', onDone: function () { riRefresh(); } });
  }
  function riClick(ev) {
    var t = ev.target;
    var tile = t.closest('.ri-tile,.ri-wk-p'); if (tile) { riPanelOpen(tile.getAttribute('data-id')); return; }
    var g = t.closest('.ri-grade [data-g]'); if (g) { riPanelGrade(+g.getAttribute('data-g')); return; }
    var mins = t.closest('[data-ri-mins]'); if (mins) { if (!ri.run) { mxSetMinutes(+mins.getAttribute('data-ri-mins')); riRefresh(true); var nb = document.querySelector('[data-ri-mins="' + riMins() + '"]'); if (nb) nb.focus(); } return; }
    var tab = t.closest('[data-ri-tab]'); if (tab) { riSetMod(tab.getAttribute('data-ri-tab')); return; }
    var f = t.closest('[data-ri-f]'); if (f) { ri.filter = f.getAttribute('data-ri-f'); document.querySelectorAll('#riStage [data-ri-f]').forEach(function (b) { b.setAttribute('aria-pressed', String(b === f)); }); riWallFilter(); return; }
    var un = t.closest('[data-ri-unit]'); if (un) { riGoUnit(un.getAttribute('data-mod'), +un.getAttribute('data-ri-unit')); return; }
    var cd = t.closest('[data-ri-card]'); if (cd) { openPeek(cd.getAttribute('data-ri-card')); return; }
    var b = t.closest('[data-ri]'); if (!b) return;
    var a = b.getAttribute('data-ri'), it = mx.byId[ri.sel];
    if (a === 'start') riStart();
    else if (a === 'plan') { openPlan(); riWatchPlan(); }
    else if (a === 'lex') riGoUnit(b.getAttribute('data-mod'), 0);
    else if (a === 'blind') { var ids = riBlind().slice(0, 10).map(function (m) { return m.id; }); if (ids.length) startPractice(ids, { n: Math.min(10, ids.length) }); }
    else if (a === 'reveal') riReveal();
    else if (a === 'pclose') riPanelClose();
    else if (a === 'pnext') riPanelStep(1);
    else if (a === 'pprev') riPanelStep(-1);
    else if (a === 't-define') riToolOpen('define', it);
    else if (a === 't-dump') riToolOpen('dump', it);
    else if (a === 't-spot') riToolOpen('spot', it);
    else if (a === 'fin-close') { var fw = $('#riFinish'); if (fw) fw.parentNode.removeChild(fw); var sb = document.querySelector('#riStage [data-ri="start"]'); if (sb && !sb.disabled) sb.focus(); }
  }
  function riGoUnit(m, n) {
    if (m && m !== ri.mod && mxModules().indexOf(m) >= 0) riSetMod(m);
    if (ri.filter !== 'all' || ri.q) {
      ri.filter = 'all'; ri.q = ''; var s = $('#riSearch'); if (s) s.value = '';
      document.querySelectorAll('#riStage [data-ri-f]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-ri-f') === 'all')); });
      riWallFilter();
    }
    var el = n ? document.getElementById('riU-' + ri.mod + '-' + n) : document.getElementById('riLexSec');
    var calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (el) el.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
  }
  function riWatchPlan() {
    var m = $('#planModal'); if (!m) return;
    var ob = new MutationObserver(function () { if (m.hidden) { ob.disconnect(); riRefresh(true); riBadge(); } });
    ob.observe(m, { attributes: true, attributeFilter: ['hidden'] });
  }
  // Keys in the panel: Space/Enter reveals, 1-4 grade, ←/→ move through the tiles; Esc closes the panel / finish card first.
  function riKey(ev) {
    if (!ri.stage || !mxStages.length || mxTopStage().id !== 'riStage' || (typeof topModal === 'function' && topModal())) return;
    var p = $('#riPanel'), fin = $('#riFinish');
    if (ev.key === 'Escape') {
      if (fin) { ev.preventDefault(); fin.parentNode.removeChild(fin); return; }
      if (p) { ev.preventDefault(); riPanelClose(); }
      return;
    }
    var typing = ev.target && /^(INPUT|TEXTAREA|SELECT)$/.test(ev.target.tagName);
    if (!p || typing || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    var onBtn = ev.target.closest && ev.target.closest('button') && ev.target.id !== 'riReveal';
    if ((ev.key === ' ' || ev.key === 'Enter') && !ri.shown && !onBtn) { ev.preventDefault(); riReveal(); return; }
    if (/^[1-4]$/.test(ev.key) && ri.shown && !ri.saved) { ev.preventDefault(); riPanelGrade(+ev.key); return; }
    if (ev.key === 'ArrowRight') { ev.preventDefault(); riPanelStep(1); }
    else if (ev.key === 'ArrowLeft') { ev.preventDefault(); riPanelStep(-1); }
  }
  // A grade landed (from any tool): the tile changes ink at once; the numbers catch up a moment later.
  function riOnMx(why, data) {
    if (why === 'load') { riBadge(); if (ri.stage) riRefresh(); else riTodaySoon(); return; }
    if (why === 'cfg') { if (ri.stage) riRefresh(); riTodaySoon(); return; }
    if (why !== 'grade' || !data) return;
    var it = mx.byId[data.id];
    var tile = it && document.querySelector('#riWall .ri-tile[data-id="' + data.id + '"]');
    if (tile) {
      var b = mxBand(it);
      if (tile.getAttribute('data-band') !== b) {
        tile.className = tile.className.replace(/mx-b-\w+/, 'mx-b-' + b);
        tile.setAttribute('data-band', b); tile.setAttribute('aria-label', it.head + ' — ' + RI_BAND[b].short);
      }
      tile.classList.remove('ri-flip'); void tile.offsetWidth; tile.classList.add('ri-flip');
    }
    if (ri.stage) {
      riRefresh();
      clearTimeout(ri.unitT);
      ri.unitT = setTimeout(function () {
        document.querySelectorAll('#riWall .ri-unit').forEach(function (sec) { var sm = sec.querySelector('header small'); if (sm) sm.textContent = riUnitSmall(mxReadiness(ri.mod, +sec.getAttribute('data-unit'))); });
        riWallFilter();
      }, 400);
    } else riTodaySoon();
  }
  function riTodaySoon() { clearTimeout(ri.todayT); ri.todayT = setTimeout(function () { if (!ri.stage) renderToday(); }, 400); }

  /* ---------- toolbar badge + the home strip ---------- */
  function riBadge() {
    var btn = $('#riBtn'); if (!btn) return;
    btn.hidden = !mxOn();
    var d = $('#riBtnDays'), nx = riNextExam();
    if (!d) return;
    d.hidden = !nx;
    if (nx) {
      d.textContent = nx.left === 0 ? 'today' : nx.left + 'd';
      btn.setAttribute('aria-label', 'The Run-in: ' + mxLabel(nx.module) + ' exam ' + (nx.left === 0 ? 'today' : 'in ' + plural(nx.left, 'day')));
    }
  }
  // The compact strip at the top of the home "Today" panel (called from renderToday). '' when the suite is off or not loaded.
  function riTodayHTML() {
    if (!mxOn()) return '';
    riBadge();
    var mode = store.mode + (claudeCaps.db ? '+db' : '');
    if (!mx.loading && ri.loadMode !== mode && store.mode !== 'pending') { ri.loadMode = mode; setTimeout(function () { mxLoad(); }, 0); }
    if (!mx.on) return '';
    riCssAll();
    var plan = mxDayPlan();
    var chips = riMods().filter(function (x) { return x.list || x.left !== null; }).map(function (x) {
      var rd = x.list ? mxReadiness(x.module) : null;
      var when = x.passed ? 'done' : x.left === null ? 'no date' : x.left === 0 ? 'exam today' : x.left === 1 ? 'day to go' : 'days to go';
      return '<span class="ri-chip' + (x.passed ? ' done' : '') + '" style="--mod:' + riColor(x.module) + '"><b>' + (x.passed ? '✓' : x.left === null ? '?' : x.left) + '</b>' +
        '<span><strong>' + esc(x.label) + '</strong> ' + when + (rd && !x.passed ? ' · ' + rd.score + '% ready' : '') + '</span></span>';
    }).join('');
    return '<section class="ri-home" aria-label="The Run-in"><span class="ri-home-k">The Run-in</span><div class="ri-home-chips">' + chips + '</div>' +
      '<button type="button" class="ri-start" data-ri-home="run">▶ Start today\'s run' + (plan.left ? ' · ≈ ' + Math.max(1, riPlan().mins) + ' min' : '') + '</button>' +
      '<button type="button" class="mx-btn mx-sm mx-ghost" data-ri-home="open">Open</button></section>';
  }
  function bindRunin() {
    riBadge();
    var btn = $('#riBtn');
    if (btn) btn.addEventListener('click', function () { openRunin(); });
    if (!mxOn()) return;
    $('#today').addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-ri-home]'); if (!b) return;
      openRunin({ start: b.getAttribute('data-ri-home') === 'run' });
    });
    window.addEventListener('keydown', riKey, true);
    if (!ri.unsub) ri.unsub = mxSubscribe(riOnMx);
    if (window.__mxTest) window.__ri = { ri: ri, plan: riPlan, road: riRoad, ctx: riCtx, mods: riMods, start: riStart, next: riNext, finish: riFinish, refresh: riRefresh, badge: riBadge, behind: riBehind, open: openRunin };
  }
