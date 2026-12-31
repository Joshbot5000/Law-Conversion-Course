  /* ------------------------------------------------------------------
     U18. PROBLEM BANK — IRAC problem questions with tick-off mark schemes (owner, 31 Dec: "give me an array of problem questions
          that cover all of the topics … and give me a comprehensive mark scheme with easy to read and understand bullet points so
          that I can make sure I've covered all of the relevant discussion points").
          CONTENT = law-conversion-hub/past-papers/<module>/problem-bank.md (written by Claude Code from the owner's textbook and
          cards, checked against primary sources, in its own words), built into `PP_DATA.modules[i].problems` by src/make_papers.py.
          Per question: the facts → the owner writes an answer (optional 45-minute clock) → "Show the mark scheme" reveals the answer
          plan and each mark-scheme item with an "I covered this" tick (ticks add up to a score out of 40 that can be saved), then the
          model answer beside the owner's own answer (owner, 31 Dec: "a model answer that I can look at so I can see what I missed").
          Nothing is sent to Claude or the database; answers, ticks and scores stay in this browser (`lawRevisionApp.v1.problembank`).
     ------------------------------------------------------------------ */
  var PB_KEY = 'lawRevisionApp.v1.problembank', PB_SECS = 45 * 60;
  var pb = { view: 'list', id: '', unit: '', q: '', recs: null, saveT: null, timer: null };
  if (window.__ppExpose) window.__pb = pb;   // tests only
  function pbMod() { for (var i = 0; i < PP_DATA.modules.length; i++) if (PP_DATA.modules[i].problems) return PP_DATA.modules[i]; return null; }
  function pbRecs() {
    if (!pb.recs) { try { pb.recs = JSON.parse(localStorage.getItem(PB_KEY) || '{}') || {}; } catch (e) { pb.recs = {}; } }
    return pb.recs;
  }
  function pbSaveNow() { clearTimeout(pb.saveT); try { localStorage.setItem(PB_KEY, JSON.stringify(pbRecs())); } catch (e) { /* private window: kept for this visit */ } }
  function pbSave() { clearTimeout(pb.saveT); pb.saveT = setTimeout(pbSaveNow, 600); }
  function pbKey(id) { return pbMod().key + '-' + id; }
  function pbRec(id) {
    var r = pbRecs(), k = pbKey(id);
    if (!r[k] || typeof r[k] !== 'object') r[k] = { a: '', shown: false, ticks: {}, scores: [] };
    if (!r[k].ticks || typeof r[k].ticks !== 'object') r[k].ticks = {};
    if (!Array.isArray(r[k].scores)) r[k].scores = [];
    return pbFresh(pbQ(id), r[k]);
  }
  function pbPeek(id) { var r = pbRecs()[pbKey(id)]; return r && typeof r === 'object' ? r : null; }
  function pbQ(id) { var qs = pbMod().problems.qs; for (var i = 0; i < qs.length; i++) if (qs[i].id === id) return qs[i]; return qs[0]; }
  function pbUnits(q) { return (String(q.units).match(/\d+/g) || []); }
  function pbFresh(q, rec) { if (q.sig && rec.sig !== q.sig) { if (rec.sig || Object.keys(rec.ticks).length) rec.ticks = {}; rec.sig = q.sig; } return rec; }
  function pbScore(q, rec) { var s = 0; q.scheme.forEach(function (it, i) { if (rec.ticks[i]) s += it.marks; }); return s; }
  function pbLikeClass(l) { return /high/i.test(l) ? 'eb-l3' : /medium/i.test(l) ? 'eb-l2' : 'eb-l1'; }
  function pbText(q) { return [q.id, q.title, q.units, q.topics, q.q, q.auth.join(' ')].join(' ').toLowerCase(); }
  function pbStatus(q) {
    var r = pbPeek(q.id); if (!r) return '<span class="pp-st">Not tried yet</span>';
    var best = (r.scores || []).reduce(function (m, s) { return Math.max(m, s.s); }, -1);
    if (best >= 0) return '<span class="pp-st pp-st-done">Best: <strong>' + best + '/40</strong>' + (r.scores.length > 1 ? ' · ' + r.scores.length + ' tries' : '') + '</span>';
    if (r.start) return '<span class="pp-st pp-st-live">⏱ Clock running</span>';
    if (ppWords(r.a)) return '<span class="pp-st">Answer started</span>';
    return '<span class="pp-st">Not tried yet</span>';
  }
  function pbListHTML() {
    var P = pbMod().problems, words = pb.q.toLowerCase().split(/\s+/).filter(Boolean), units = [];
    P.qs.forEach(function (q) { pbUnits(q).forEach(function (u) { if (units.indexOf(u) < 0) units.push(u); }); });
    units.sort(function (a, b) { return a - b; });
    var shown = P.qs.filter(function (q) {
      if (pb.unit && pbUnits(q).indexOf(pb.unit) < 0) return false;
      var t = pbText(q); return words.every(function (w) { return t.indexOf(w) >= 0; });
    });
    var done = P.qs.filter(function (q) { var r = pbPeek(q.id); return r && r.scores && r.scores.length; }).length;
    var h = '<div class="eb-intro">' + ppMd(P.intro, 0) + '</div><div class="eb-tools"><div class="eb-units">' +
      [''].concat(units).map(function (u) { var n = u ? P.qs.filter(function (q) { return pbUnits(q).indexOf(u) >= 0; }).length : P.qs.length; return '<button type="button" class="pp-tab' + (pb.unit === u ? ' on' : '') + '" data-pb-unit="' + u + '">' + (u ? 'Unit ' + u : 'All units') + ' <span class="eb-cnt">' + n + '</span></button>'; }).join('') +
      '</div><input type="search" id="pbSearch" class="eb-search" placeholder="Search topics, cases, facts…" value="' + esc(pb.q) + '" aria-label="Search the problem bank">' +
      '<span class="eb-progress">' + done + ' of ' + P.qs.length + ' marked</span></div>';
    if (!shown.length) return h + '<p class="eb-none">No questions match. Try fewer words.</p>';
    h += '<div class="pp-cards">';
    shown.forEach(function (q) {
      h += '<div class="pp-card pb-card"><div class="pp-card-head"><h3><span class="eb-num">' + esc(q.id) + '</span> ' + ppInline(q.title, 0) + '</h3><span class="eb-like ' + pbLikeClass(q.likely) + '">' + esc(q.likely) + '</span></div>' +
        '<dl class="pp-map"><dt>Units</dt><dd>' + esc(q.units) + '</dd><dt>Topics</dt><dd>' + ppInline(q.topics, 0) + '</dd></dl>' +
        '<div class="pp-card-foot">' + pbStatus(q) + '<span class="spacer"></span><button type="button" class="btn btn-primary" data-pb="open" data-id="' + esc(q.id) + '">Open question</button></div></div>';
    });
    return h + '</div>';
  }
  function pbClockText(rec) {
    var left = PB_SECS * 1000 - (Date.now() - rec.start);
    return left < 0 ? 'Time is up · ' + ppClock(-left) + ' over' : ppClock(left) + ' left';
  }
  function pbQHTML() {
    var q = pbQ(pb.id), rec = pbRec(q.id), score = pbScore(q, rec);
    var h = '<div class="pp-top"><button type="button" class="btn btn-sm" data-pb="list">◀ All questions</button><span class="pb-meta">Units ' + esc(q.units) + ' · ' + esc(q.time) + ' · <span class="eb-like ' + pbLikeClass(q.likely) + '">' + esc(q.likely) + '</span></span></div>' +
      '<div class="pp-doc pb-facts">' + ppMd(q.q, 0) + '</div>' +
      '<div class="pp-bar' + (rec.start ? ' pp-bar-live' : '') + '">' + (rec.start ? '<span class="pp-clock" id="pbClock">' + pbClockText(rec) + '</span>' : '<span class="pp-small">Plan in IRAC, write your answer, then open the mark scheme and tick off what you covered.</span>') +
      '<span class="pp-wc" id="pbWc">' + ppWords(rec.a).toLocaleString('en-GB') + ' words</span><span class="spacer"></span>' +
      '<button type="button" class="btn btn-sm" data-pb="clock">' + (rec.start ? '■ Stop the clock' : '⏱ Start a 45-minute clock') + '</button></div>' +
      '<label class="pp-lab" for="pbA">My answer</label><textarea id="pbA" class="pp-ta pb-ta" spellcheck="true" placeholder="Issue → Rule → Application → Conclusion, claimant by claimant…">' + esc(rec.a || '') + '</textarea>' +
      '<p class="pp-small">Saved as you type, in this browser only.</p>';
    if (!rec.shown) return h + '<div class="pb-reveal"><button type="button" class="btn btn-primary" data-pb="show">✓ Show the mark scheme</button></div>';
    h += '<div class="pb-ms"><div class="pb-score" id="pbScore"><span>You covered <strong>' + score + '</strong> / 40</span><span class="spacer"></span>' +
      '<button type="button" class="btn btn-sm btn-primary" data-pb="save">Save this score</button><button type="button" class="btn btn-sm" data-pb="reset">Clear ticks</button><button type="button" class="btn btn-sm" data-pb="hide">Hide the mark scheme</button></div>';
    if (rec.scores.length) h += '<ul class="pp-marks">' + rec.scores.slice().reverse().map(function (s) { return '<li><strong>' + s.s + '/40</strong> · ' + esc(formatDate(s.at)) + (s.words ? ' · ' + s.words.toLocaleString('en-GB') + ' words' : '') + '</li>'; }).join('') + '</ul>';
    h += '<details class="pb-sec" open><summary>🧭 Answer plan</summary><div class="pp-doc">' + ppMd(q.plan, 0) + '</div></details>' +
      '<h3 class="pb-h">✓ Mark scheme <span class="pp-small">tick each point you made properly: issue spotted, rule and authority stated, applied to the facts, concluded</span></h3><div class="pb-items">';
    q.scheme.forEach(function (it, i) {
      if (it.g && (i === 0 || q.scheme[i - 1].g !== it.g)) {
        var gm = 0; q.scheme.forEach(function (x) { if (x.g === it.g) gm += x.marks; });
        h += '<div class="pb-group">' + ppInline(it.g, 0) + '<span class="pb-gmarks">' + gm + ' marks</span></div>';
      }
      h += '<div class="pb-item' + (rec.ticks[i] ? ' pb-on' : '') + '"><label class="pb-ihead"><input type="checkbox" data-pb-tick="' + i + '"' + (rec.ticks[i] ? ' checked' : '') + '> <span class="pb-ititle">' + ppInline(it.h, 0) + '</span><span class="pb-marks">' + it.marks + ' mark' + (it.marks === 1 ? '' : 's') + '</span></label>' +
        '<div class="pp-doc pb-ibody">' + ppMd(it.md, 0) + '</div></div>';
    });
    h += '</div>';
    if (q.model) h += '<details class="pb-sec pb-model" open><summary>📝 Model answer <span class="pp-small">what a first-class answer could look like: compare it with yours to see what you missed</span></summary>' +
      '<div class="pb-compare' + (ppWords(rec.a) ? ' pb-two' : '') + '">' + (ppWords(rec.a) ? '<div class="pb-col"><h4>Your answer · ' + ppWords(rec.a).toLocaleString('en-GB') + ' words</h4><div class="pb-mine">' + esc(rec.a) + '</div></div>' : '') +
      '<div class="pb-col"><h4>Model answer · ' + ppWords(q.model.replace(/[*#_>-]/g, ' ')).toLocaleString('en-GB') + ' words</h4><div class="pp-doc">' + ppMd(q.model, 0) + '</div></div></div></details>';
    h += '<details class="pb-sec pb-wrong" open><summary>⚠ Where answers go wrong</summary><div class="pp-doc">' + ppMd(q.wrong, 0) + '</div></details>' +
      '<details class="pb-sec pb-whatif" open><summary>🔀 What if…? Other ways this could be asked</summary><div class="pp-doc">' + ppMd(q.whatif, 0) + '</div></details>' +
      '<div class="eb-auth"><strong>Key authorities</strong><div class="eb-chips">' + q.auth.map(function (a) { return '<span class="eb-chip">' + ppInline(a, 0) + '</span>'; }).join('') + '</div></div></div>';
    return h;
  }
  function renderProblems(keepScroll) {
    var body = $('#pbBody'), top = keepScroll ? body.scrollTop : 0;
    $('#pbTitleH').textContent = pb.view === 'q' ? '🧩 ' + pb.id + ' · ' + pbQ(pb.id).title.replace(/[*_]/g, '') : '🧩 Problem bank';
    body.innerHTML = pb.view === 'q' ? pbQHTML() : pbListHTML();
    body.scrollTop = top;
    pbTickStart();
  }
  function pbTickStart() {
    clearInterval(pb.timer); pb.timer = null;
    if (pb.view === 'q' && pbRec(pb.id).start) pb.timer = setInterval(function () { var c = $('#pbClock'); if (c) c.textContent = pbClockText(pbRec(pb.id)); }, 1000);
  }
  function openProblems() { renderProblems(); openModal($('#pbModal')); }
  function bindProblems() {
    var btn = $('#pbBtn'); if (!btn || typeof PP_DATA === 'undefined' || !pbMod()) return;
    btn.hidden = false;
    btn.addEventListener('click', openProblems);
    var m = $('#pbModal');
    m._onClose = function () { clearInterval(pb.timer); pb.timer = null; pbSaveNow(); };
    m.addEventListener('click', function (ev) {
      var u = ev.target.closest('[data-pb-unit]');
      if (u) { pb.unit = u.getAttribute('data-pb-unit'); renderProblems(); return; }
      var b = ev.target.closest('[data-pb]'); if (!b) return;
      var a = b.getAttribute('data-pb');
      if (a === 'list') { pbSaveNow(); pb.view = 'list'; renderProblems(); return; }
      if (a === 'open') { pb.view = 'q'; pb.id = b.getAttribute('data-id'); renderProblems(); return; }
      var q = pbQ(pb.id), rec = pbRec(q.id);
      if (a === 'clock') { rec.start = rec.start ? 0 : Date.now(); pbSaveNow(); renderProblems(true); }
      else if (a === 'show') { rec.shown = true; pbSaveNow(); renderProblems(true); }
      else if (a === 'hide') { rec.shown = false; pbSaveNow(); renderProblems(true); }
      else if (a === 'reset') { rec.ticks = {}; pbSaveNow(); renderProblems(true); }
      else if (a === 'save') {
        var s = pbScore(q, rec);
        rec.scores.push({ at: nowISO(), s: s, words: ppWords(rec.a) }); rec.scores = rec.scores.slice(-20);
        pbSaveNow(); renderProblems(true); toast('Score saved: ' + s + '/40');
      }
    });
    m.addEventListener('change', function (ev) {
      var i = ev.target.getAttribute && ev.target.getAttribute('data-pb-tick'); if (i == null) return;
      var q = pbQ(pb.id), rec = pbRec(q.id);
      if (ev.target.checked) rec.ticks[i] = 1; else delete rec.ticks[i];
      pbSaveNow();
      ev.target.closest('.pb-item').classList.toggle('pb-on', ev.target.checked);
      var sc = $('#pbScore strong'); if (sc) sc.textContent = pbScore(q, rec);
    });
    var t = null;
    m.addEventListener('input', function (ev) {
      if (ev.target.id === 'pbA') { pbRec(pb.id).a = ev.target.value; pbSave(); var w = $('#pbWc'); if (w) w.textContent = ppWords(ev.target.value).toLocaleString('en-GB') + ' words'; return; }
      if (ev.target.id !== 'pbSearch') return;
      pb.q = ev.target.value; clearTimeout(t);
      t = setTimeout(function () { var pos = ev.target.selectionStart; renderProblems(); var s = $('#pbSearch'); s.focus(); try { s.setSelectionRange(pos, pos); } catch (e) {} }, 200);
    });
  }
