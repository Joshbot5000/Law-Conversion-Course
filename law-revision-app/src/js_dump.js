  /* ------------------------------------------------------------------
     U20. BRAIN DUMP — timed free recall of a whole unit (owner, 24 Dec: "learn everything 100% effectively … never forget").
          Writing everything you remember with no prompts shows the gaps multiple choice hides. MAIN edition only.
          SETUP → DUMP (answer booklet: unit title only, NEVER the headwords; ink-ring clock that pauses when the tab is hidden;
          draft kept in localStorage as they type; "Stuck? Show 3 hints" after half the time = 3 headwords not yet mentioned,
          those principles score at most "partly") → MARKING ("BRAIN DUMP MARK", then a strict "BRAIN DUMP CHECK" on every
          got / wrong; local guards: a quote must be the owner's own words, a got without one is partly, an item not returned
          is missed, notes naming a case / section not in that item's definition or authorities are dropped, hinted ≤ partly;
          self-mark when Claude isn't here) → RESULTS (tiles light up by status, the answer with what counted highlighted,
          "Nail it down" breakdown (item.x) under a revealed definition, "Drill the N I missed" → openDefine).
          Grades through mxGrade(id, g, 'dump'): got 3, partly 2, missed 1, wrong 1.
          HISTORY = `mxdump/<id>` {id, module, unit, at, secs, limit, words, text, items {id: status}, score, self, hinted}
          (cloud) or localStorage `lawRevisionApp.v1.mxdump` (last 40). Draft: `lawRevisionApp.v1.mxdumpDraft` (one).
     ------------------------------------------------------------------ */
  var BD_KEY = 'lawRevisionApp.v1.mxdump', BD_DRAFT = 'lawRevisionApp.v1.mxdumpDraft', BD_PREF = 'lawRevisionApp.v1.mxdumpTime';
  var BD_TIMES = [{ s: 180, l: '3 min' }, { s: 300, l: '5 min' }, { s: 480, l: '8 min' }, { s: 0, l: 'No clock' }];
  var BD_GRADE = { got: 3, partly: 2, missed: 1, wrong: 1 };
  var BD_LABEL = { got: 'Got it', partly: 'Partly', missed: 'Missed', wrong: 'Wrong' };
  var BD_GRACE = 60000;                  // after time's up: a minute to finish the last line, then pens down
  var BD_NOCLOCK_HINT = 180000;          // with no clock, hints are offered after 3 minutes
  var BD_STOP = { the: 1, and: 1, for: 1, with: 1, from: 1, that: 1, this: 1, into: 1, rule: 1, test: 1, must: 1, when: 1, what: 1, does: 1, have: 1, been: 1, only: 1, over: 1, under: 1, more: 1, than: 1, some: 1, their: 1, there: 1, which: 1, will: 1 };
  var bd = { hist: null, histMode: '', cur: null, bound: false };

  function bdNow() { return Date.now(); }
  function bdWords(s) { var m = String(s || '').match(/[A-Za-z0-9\u00C0-\u024F’'\-]+/g); return m ? m.length : 0; }
  function bdTrimWords(s, n) { s = String(s || '').replace(/\s+/g, ' ').trim(); var w = s.split(' '); return w.length > n ? w.slice(0, n).join(' ') + '…' : s; }
  function bdFmt(ms) { var s = Math.max(0, Math.round(ms / 1000)); return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }
  function bdDate(t) { try { return new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }); } catch (e) { return ''; } }
  function bdList(module) { var L = MX_LISTS.filter(function (x) { return x.module === module; })[0]; return L ? mx.lists[L.id] || null : null; }
  function bdUnit(module, n) { var l = bdList(module); return l ? l.units.filter(function (u) { return u.n === n && u.items.length; })[0] || null : null; }
  function bdUnits(module) { var l = bdList(module); return l ? l.units.filter(function (u) { return u.items.length; }) : []; }

  /* ---------- text matching: case / space / curly-quote blind, mapped back to the owner's own characters ---------- */
  function bdNormMap(s) {
    s = String(s || ''); var out = '', map = [], sp = false;
    for (var i = 0; i < s.length; i++) {
      var c = s.charAt(i);
      if (/\s/.test(c)) { if (out && !sp) { out += ' '; map.push(i); } sp = true; continue; }
      sp = false; c = c.toLowerCase();
      if (c === '’' || c === '‘' || c === '`') c = "'"; else if (c === '“' || c === '”') c = '"'; else if (c === '–' || c === '—') c = '-';
      out += c; map.push(i);
    }
    return { s: out, map: map };
  }
  // Finds a quote in the owner's text. A quote with "…" in it must have every piece, in order. Returns {start, end} in the
  // original text, or null (= not their words).
  function bdFind(tm, quote) {
    var parts = String(quote || '').split(/\.\.\.|…/).map(function (p) { return bdNormMap(p).s.replace(/^[\s"'.,;:]+|[\s"']+$/g, ''); }).filter(function (p) { return p.length >= 3; });
    if (!parts.length) return null;
    var from = 0, start = -1, end = -1;
    for (var k = 0; k < parts.length; k++) {
      var i = tm.s.indexOf(parts[k], from);
      if (i < 0 && /[.,;:!?]$/.test(parts[k])) { parts[k] = parts[k].replace(/[.,;:!?]+$/, ''); i = parts[k].length >= 3 ? tm.s.indexOf(parts[k], from) : -1; }
      if (i < 0) return null;
      if (start < 0) start = i;
      end = i + parts[k].length; from = end;
    }
    return { start: tm.map[start], end: tm.map[end - 1] + 1 };
  }
  function bdLow(s) { return String(s || '').toLowerCase().replace(/[’‘]/g, "'").replace(/\bv\.\s/g, 'v ').replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim(); }
  // Drops a line that names a case ("X v Y") or a section / article number the material doesn't have (jrBriefClean's rule).
  function bdSafe(s, material) {
    s = String(s || ''); if (!s) return '';
    var raw = ' ' + bdLow(material) + ' ', bad = false, m;
    var re = /\b([A-Z][A-Za-z'’&.\-]*(?: (?:[A-Z][A-Za-z'’&.\-]*|of|and|the|de|plc|Ltd))*) v\.? ([A-Z][A-Za-z'’&.\-]*)/g;
    while ((m = re.exec(s))) {
      var left = bdLow(m[1]).split(' '), right = bdLow(m[2]).split(' ')[0], hit = false;
      for (var k = 0; k < left.length && !hit; k++) if (raw.indexOf(' ' + left.slice(k).join(' ') + ' v ' + right) >= 0) hit = true;
      if (!hit) bad = true;
    }
    var rs = /\b(?:s|ss|section|sections|art|arts|article|articles|reg|regs|para|paras|sch|schedule)\.? ?(\d+[A-Za-z]?)/gi;
    while ((m = rs.exec(s))) if (!new RegExp('(^|[^0-9])' + m[1].toLowerCase() + '([^0-9a-z]|$)').test(raw)) bad = true;
    return bad ? '' : s;
  }
  // Has the owner already written about this principle? (local, for hints only: shared headword words, stems allowed)
  function bdMentioned(it, normText) {
    var words = bdNormMap(it.head).s.split(/[^a-z0-9']+/).filter(function (w) { return w.length >= 4 && !BD_STOP[w]; });
    if (!words.length) return false;
    var hit = words.filter(function (w) { return normText.indexOf(w.slice(0, Math.max(4, Math.min(6, w.length - 1)))) >= 0; }).length;
    return hit >= Math.ceil(words.length / 2);
  }

  /* ---------- history ---------- */
  function bdHistClean(r) {
    if (!r || typeof r.id !== 'string' || typeof r.module !== 'string' || typeof r.unit !== 'number' || !(r.at > 0)) return null;
    var items = {}; if (r.items && typeof r.items === 'object') Object.keys(r.items).forEach(function (k) { if (BD_GRADE[r.items[k]]) items[k] = r.items[k]; });
    return { id: r.id, module: r.module, unit: r.unit, at: +r.at, secs: +r.secs || 0, limit: +r.limit || 0, words: +r.words || 0, text: String(r.text || '').slice(0, 20000),
      items: items, score: Math.max(0, Math.min(100, Math.round(+r.score || 0))), self: !!r.self, hinted: +r.hinted || 0 };
  }
  function bdLocalHist() { try { var a = JSON.parse(localStorage.getItem(BD_KEY) || '[]'); return (Array.isArray(a) ? a : []).map(bdHistClean).filter(Boolean); } catch (e) { return []; } }
  function bdHistLoad() {
    var mode = mxCloud() ? 'cloud' : 'local';
    if (bd.histMode === mode) return;
    bd.histMode = mode;
    if (mode === 'local') { bd.hist = bdLocalHist(); return; }
    bd.hist = bd.hist || [];
    try {
      claudeCaps.db.collection('mxdump').onSnapshot(function (snap) {
        var list = snap.docs.map(function (d) { return bdHistClean(d.data()); }).filter(Boolean);
        (bd.hist || []).forEach(function (h) { if (h._pending && !list.some(function (x) { return x.id === h.id; })) list.push(h); });
        bd.hist = list;
        var S = bd.cur; if (S && !S.ended && S.phase === 'setup') bdRenderSetup(S);
      }, function () { /* history stays as it is for this visit */ });
    } catch (e) { /* no listing here */ }
  }
  function bdHistSave(r) {
    bd.hist = (bd.hist || []).filter(function (x) { return x.id !== r.id; }).concat([r]);
    if (mxCloud()) {
      r._pending = true;
      var body = JSON.parse(JSON.stringify(r)); delete body._pending;
      return claudeCaps.db.collection('mxdump').doc(r.id).set(body).then(function () { r._pending = false; }, function () {
        r._pending = false; toast('This brain dump couldn\'t be saved to your history (your marks were still recorded).', { type: 'error', timeout: 6000 });
      });
    }
    try {
      var all = bdLocalHist().filter(function (x) { return x.id !== r.id; }).concat([r]).sort(function (a, b) { return a.at - b.at; }).slice(-40);
      localStorage.setItem(BD_KEY, JSON.stringify(all));
    } catch (e) { /* full / private */ }
    return Promise.resolve();
  }
  function bdUnitHist(module, unit) {
    return (bd.hist || []).filter(function (h) { return h.module === module && h.unit === unit; }).sort(function (a, b) { return a.at - b.at; });
  }

  /* ---------- draft (one, in this browser) ---------- */
  function bdDraftGet() {
    try { var d = JSON.parse(localStorage.getItem(BD_DRAFT) || 'null'); return d && typeof d.text === 'string' && d.module && typeof d.unit === 'number' ? d : null; } catch (e) { return null; }
  }
  function bdDraftSave(S) {
    if (!S || S.phase !== 'write') return;
    var text = bdText(S); if (!text.trim()) { bdDraftClear(); return; }
    try { localStorage.setItem(BD_DRAFT, JSON.stringify({ module: S.module, unit: S.unit, secs: S.secs, text: text, used: bdUsed(S), hints: Object.keys(S.hints), shown: S.hintList, at: bdNow() })); } catch (e) { /* full */ }
  }
  function bdDraftClear() { try { localStorage.removeItem(BD_DRAFT); } catch (e) { /* ignore */ } }

  /* ---------- open / close ---------- */
  function openDump(opts) {
    if (!mxOn()) return;
    opts = opts || {};
    if (bd.cur && !bd.cur.ended) bdEnd(bd.cur);
    bdCss();
    var S = { opts: opts, module: opts.module || '', unit: opts.unit || 0, fixed: !!(opts.module && opts.unit), secs: bdPrefTime(), phase: 'setup', ended: false,
      used: 0, runFrom: 0, paused: false, timeUp: false, upAt: 0, hints: {}, hintList: [], tick: null, saveT: null, agg: { graded: 0, right: 0, ms: 0, score: 0 },
      act: 0, actFrom: 0, attempts: 0 };
    bd.cur = S;
    S.rec = mxStage('bdStage', { title: 'Brain dump', sub: '', back: opts.from === 'run' ? 'Run-in' : '', onClose: function () { bdEnd(S); } });
    S.rec.el.classList.add('bd-stage');
    // Leaving with words on the page asks first (header button; Esc is handled in bdKey).
    S.rec.el.addEventListener('click', function (ev) {
      var b = ev.target.closest && ev.target.closest('[data-mx-close]');
      if (b && bdNeedsAsk(S)) { ev.preventDefault(); ev.stopPropagation(); bdAskLeave(S); }
    }, true);
    S.rec.body.innerHTML = '<div class="mx-wrap"><p class="bd-loading"><span class="mx-busy"></span> Loading your principles…</p></div>';
    bdHistLoad();
    mxLoad().then(function () {
      if (S.ended) return;
      bdHistLoad();
      if (!S.module || !bdUnits(S.module).length) { S.module = bdPickModule(); if (S.fixed) { S.fixed = false; S.unit = 0; } }
      if (S.fixed && !bdUnit(S.module, S.unit)) { S.fixed = false; S.unit = 0; }
      bdRenderSetup(S);
    }, function () { if (!S.ended) S.rec.body.innerHTML = '<div class="mx-wrap"><p class="bd-empty">Your principle lists couldn\'t be loaded just now. Try again in a moment.</p></div>'; });
  }
  function bindDump() {
    if (bd.bound) return; bd.bound = true;
    window.addEventListener('keydown', bdKey, true);
    document.addEventListener('visibilitychange', function () {
      var S = bd.cur; if (!S || S.ended) return;
      if (document.visibilityState === 'hidden') { bdActStop(S); if (S.phase === 'write') { bdClockStop(S); bdDraftSave(S); S.away = true; } }
      else {
        bdActStart(S);
        if (S.phase === 'write') { bdClockStart(S); if (S.away && S.secs && !S.timeUp && !S.paused) toast('The clock paused while you were away.'); S.away = false; bdTickNow(S); }
      }
    });
    window.addEventListener('pagehide', function () { var S = bd.cur; if (S && !S.ended && S.phase === 'write') bdDraftSave(S); });
  }
  function bdEnd(S) {
    if (S.ended) return;
    if (S.phase === 'write') { bdClockStop(S); bdDraftSave(S); }
    S.ended = true; bdActStop(S);
    clearInterval(S.tick); clearTimeout(S.saveT); bdViewport(S, false);
    if (bd.cur === S) bd.cur = null;
    if (document.getElementById('bdStage') && S.rec && S.rec.el.parentNode) mxStageClose('bdStage', true);
    var fn = S.opts.onDone; S.opts.onDone = null;
    if (typeof fn === 'function') {
      try { fn({ kind: 'dump', graded: S.agg.graded, right: S.agg.right, ms: S.agg.ms, module: S.module, unit: S.unit, score: S.agg.score }); } catch (e) { /* the caller's problem */ }
    }
  }
  function bdNeedsAsk(S) {
    if (S.ended) return false;
    if (S.phase === 'write') return !!bdText(S).trim();
    if (S.phase === 'self') return Object.keys(S.self && S.self.marks || {}).length > 0;
    return false;
  }
  function bdAskLeave(S) {
    var words = bdWords(bdText(S));
    var p = S.phase === 'self'
      ? dialog({ title: 'Stop marking?', message: 'Your ticks so far won\'t be saved. Your answer is kept as a draft, so you can come back and mark it.', buttons: [{ label: 'Keep marking', value: null }, { label: 'Leave', value: 'keep', style: 'btn-primary' }] })
      : dialog({ title: 'Leave this brain dump?', message: 'You\'ve written ' + words + ' word' + (words === 1 ? '' : 's') + '. Keep them as a draft on this device to finish later, or throw them away?',
        buttons: [{ label: 'Keep writing', value: null }, { label: 'Save draft and leave', value: 'keep', style: 'btn-primary' }, { label: 'Throw it away', value: 'bin', style: 'btn-danger' }] });
    p.then(function (v) {
      if (!v || S.ended) { var ta = S.rec && S.rec.el.querySelector('.bd-ta'); if (ta && S.phase === 'write') ta.focus(); return; }
      if (v === 'bin') { bdClockStop(S); S.phase = 'gone'; bdDraftClear(); }
      if (S.phase === 'self') S.phase = 'gone';
      mxStageClose('bdStage');
    });
  }
  // Active time (visible tab) from the start of writing to the results, for mxAddTime / onDone.
  function bdActStart(S) { if (!S.actFrom && S.counting && document.visibilityState !== 'hidden') S.actFrom = bdNow(); }
  function bdActStop(S) { if (S.actFrom) { S.act += bdNow() - S.actFrom; S.actFrom = 0; } }

  function bdPrefTime() { try { var raw = localStorage.getItem(BD_PREF), v = +raw; return raw !== null && BD_TIMES.some(function (t) { return t.s === v; }) ? v : 300; } catch (e) { return 300; } }
  function bdPickModule() {
    var mods = mxModules().filter(function (m) { return bdUnits(m).length; });
    var best = mods[0] || '', bestLeft = 1e9;
    mods.forEach(function (m) { var d = mxDaysLeft(m); if (d !== null && d >= 0 && d < bestLeft) { bestLeft = d; best = m; } });
    return best;
  }
  // Suggested unit: never dumped first (poster order), else the one dumped longest ago.
  function bdSuggest(module) {
    var us = bdUnits(module), never = us.filter(function (u) { return !bdUnitHist(module, u.n).length; });
    if (never.length) return never[0].n;
    var old = us.slice().sort(function (a, b) { var ha = bdUnitHist(module, a.n), hb = bdUnitHist(module, b.n); return ha[ha.length - 1].at - hb[hb.length - 1].at; });
    return old.length ? old[0].n : 0;
  }

  /* ---------- 1. SETUP ---------- */
  function bdSpark(h) {
    var last = h.slice(-5);
    if (!last.length) return '';
    var w = 6, gap = 3, H = 22, W = last.length * (w + gap) - gap;
    var bars = last.map(function (r, i) { var y = Math.max(2, Math.round(r.score / 100 * H)); return '<rect x="' + i * (w + gap) + '" y="' + (H - y) + '" width="' + w + '" height="' + y + '" rx="1.5"' + (i === last.length - 1 ? ' class="bd-sp-last"' : '') + '/>'; }).join('');
    return '<svg class="bd-spark" viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" role="img" aria-label="Last ' + last.length + ' scores: ' + last.map(function (r) { return r.score + '%'; }).join(', ') + '">' + bars + '</svg>';
  }
  function bdReadyBar(module, unit) {
    var r = mxReadiness(module, unit), n = Math.max(1, r.n), seg = function (k, cls) { return r[k] ? '<span class="' + cls + '" style="width:' + (r[k] / n * 100).toFixed(1) + '%"></span>' : ''; };
    return { r: r, html: '<div class="mx-bar bd-rbar" title="On exam day: ' + r.solid + ' solid, ' + r.shaky + ' shaky, ' + r.weak + ' weak, ' + r.fresh + ' not started">' +
      seg('solid', 'mx-b-solid') + seg('shaky', 'mx-b-shaky') + seg('weak', 'mx-b-weak') + '</div>' };
  }
  function bdUnitCard(S, u, big) {
    var h = bdUnitHist(S.module, u.n), last = h[h.length - 1], rb = bdReadyBar(S.module, u.n), sel = S.unit === u.n;
    return '<button type="button" class="bd-unit' + (sel ? ' bd-sel' : '') + (big ? ' bd-unit-big' : '') + '" data-unit="' + u.n + '" aria-pressed="' + sel + '">' +
      '<span class="bd-u-n">' + esc(String(u.n)) + '</span>' +
      '<span class="bd-u-main"><span class="bd-u-t">' + esc(u.title || ('Unit ' + u.n)) + '</span>' +
      '<span class="bd-u-meta">' + u.items.length + ' principle' + (u.items.length === 1 ? '' : 's') + ' · ' + (rb.r.seen ? rb.r.score + '% ready for exam day' : 'not started') + '</span>' + rb.html +
      '<span class="bd-u-last">' + (last ? '<span>Last dump <b>' + last.score + '%</b> · ' + esc(bdDate(last.at)) + '</span>' : '<span class="bd-u-never">Never dumped</span>') + bdSpark(h) + '</span>' +
      (S.suggest === u.n && !big ? '<span class="bd-u-tag">Suggested</span>' : '') + '</span></button>';
  }
  function bdRenderSetup(S) {
    S.phase = 'setup';
    S.rec.top.innerHTML = '';
    S.rec.el.querySelector('.mx-top h2').innerHTML = 'Brain dump';
    if (!mx.on || !S.module) {
      S.rec.body.innerHTML = '<div class="mx-wrap bd-setup"><div class="bd-hero"><div class="mx-kicker">Brain dump</div><h3 class="mx-ink bd-h">Write down everything you know.</h3>' +
        '<p class="bd-empty">Your principle lists aren\'t here yet. They load from your claude.ai library, so open the app there first.</p></div></div>';
      return;
    }
    if (!S.unit || !bdUnit(S.module, S.unit)) S.unit = bdSuggest(S.module);
    S.suggest = bdSuggest(S.module);
    var draft = bdDraftGet(), du = draft && bdUnit(draft.module, draft.unit), mods = mxModules().filter(function (m) { return bdUnits(m).length; });
    var left = mxDaysLeft(S.module);
    var h = '<div class="mx-wrap bd-setup">' +
      '<div class="bd-hero"><div class="mx-kicker">Brain dump · free recall</div><h3 class="mx-ink bd-h">Write down everything you know.</h3>' +
      '<p class="bd-why">Writing everything you remember, without prompts, shows the gaps multiple choice hides.</p></div>';
    if (draft && du) {
      h += '<div class="bd-resume mx-card"><div><div class="mx-kicker">Unfinished dump</div><b>' + esc(mxLabel(draft.module)) + ' · Unit ' + draft.unit + ' — ' + esc(du.title) + '</b>' +
        '<span class="bd-resume-m">' + bdWords(draft.text) + ' words · ' + esc(bdDate(draft.at)) + (draft.secs ? ' · ' + bdFmt(Math.max(0, draft.secs * 1000 - (draft.used || 0))) + ' left on the clock' : '') + '</span></div>' +
        '<div class="bd-resume-b"><button type="button" class="mx-btn mx-go" data-bd="resume">Carry on writing</button><button type="button" class="mx-btn mx-ghost mx-sm" data-bd="bin">Throw away</button></div></div>';
    }
    if (!S.fixed) {
      h += '<section class="bd-step"><div class="bd-step-h"><span class="bd-step-n">1</span><span class="mx-kicker">Module</span></div><div class="bd-mods">' +
        mods.map(function (m) { var d = mxDaysLeft(m); return '<button type="button" class="bd-mod' + (m === S.module ? ' bd-sel' : '') + '" data-mod="' + esc(m) + '" style="--bd-mod:' + (MX_MOD_COLOR[m] || 'var(--mx-blue)') + '"><b>' + esc(mxLabel(m)) + '</b>' +
          (d !== null && d >= 0 ? '<small>exam in ' + d + ' day' + (d === 1 ? '' : 's') + '</small>' : '<small>' + bdUnits(m).length + (bdUnits(m).length === 1 ? ' unit' : ' units') + '</small>') + '</button>'; }).join('') + '</div></section>';
      h += '<section class="bd-step"><div class="bd-step-h"><span class="bd-step-n">2</span><span class="mx-kicker">Unit</span></div><div class="bd-units">' +
        bdUnits(S.module).map(function (u) { return bdUnitCard(S, u); }).join('') + '</div></section>';
    } else {
      h += '<section class="bd-step"><div class="bd-step-h"><span class="mx-kicker">' + esc(mxLabel(S.module)) + (left !== null && left >= 0 ? ' · exam in ' + left + ' day' + (left === 1 ? '' : 's') : '') + '</span></div>' +
        '<div class="bd-units bd-units-one">' + bdUnitCard(S, bdUnit(S.module, S.unit), true) + '</div></section>';
    }
    h += '<section class="bd-step"><div class="bd-step-h">' + (S.fixed ? '' : '<span class="bd-step-n">3</span>') + '<span class="mx-kicker">Time</span></div><div class="bd-times" role="radiogroup" aria-label="Time">' +
      BD_TIMES.map(function (t) { return '<button type="button" role="radio" aria-checked="' + (S.secs === t.s) + '" class="bd-time' + (S.secs === t.s ? ' bd-sel' : '') + '" data-secs="' + t.s + '">' + esc(t.l) + '</button>'; }).join('') +
      '</div><p class="bd-tip">' + (S.secs ? 'Like the exam: when the time\'s up you get a minute to finish your last line.' : 'No clock: write until you run dry.') + '</p></section>';
    var u = bdUnit(S.module, S.unit);
    h += '<div class="bd-gobar"><button type="button" class="mx-btn mx-go bd-start" data-bd="start"' + (u ? '' : ' disabled') + '>Start writing ▸</button>' +
      '<span class="bd-gosum">' + (u ? esc(mxLabel(S.module)) + ' · Unit ' + u.n + ' · ' + u.items.length + ' principles · ' + (S.secs ? S.secs / 60 + ' minutes' : 'no clock') : '') + '</span></div></div>';
    S.rec.body.innerHTML = h;
    var B = S.rec.body;
    B.querySelectorAll('[data-mod]').forEach(function (b) { b.addEventListener('click', function () { S.module = b.getAttribute('data-mod'); S.unit = 0; bdRenderSetup(S); }); });
    B.querySelectorAll('[data-unit]').forEach(function (b) { b.addEventListener('click', function () { if (S.fixed) return; S.unit = +b.getAttribute('data-unit'); bdRenderSetup(S); }); });
    B.querySelectorAll('[data-secs]').forEach(function (b) { b.addEventListener('click', function () { S.secs = +b.getAttribute('data-secs'); try { localStorage.setItem(BD_PREF, String(S.secs)); } catch (e) { /* ignore */ } bdRenderSetup(S); }); });
    var act = function (k, fn) { var b = B.querySelector('[data-bd="' + k + '"]'); if (b) b.addEventListener('click', fn); };
    act('start', function () { bdStartWrite(S, null); });
    act('resume', function () { var d = bdDraftGet(); if (d && bdUnit(d.module, d.unit)) { S.module = d.module; S.unit = d.unit; S.secs = d.secs || 0; bdStartWrite(S, d); } });
    act('bin', function () {
      dialog({ title: 'Throw away the unfinished dump?', message: 'Its words will be gone for good.', buttons: [{ label: 'Keep it', value: null }, { label: 'Throw it away', value: 'bin', style: 'btn-danger' }] })
        .then(function (v) { if (v) { bdDraftClear(); bdRenderSetup(S); } });
    });
  }

  /* ---------- 2. DUMP ---------- */
  function bdRing(cls) {
    return '<div class="bd-ring ' + cls + '" aria-hidden="true"><svg viewBox="0 0 100 100"><circle class="bd-r-track" cx="50" cy="50" r="43"/>' +
      '<circle class="bd-r-mis" cx="50" cy="50" r="43" transform="translate(1.6 1.2) rotate(-90 50 50)"/><circle class="bd-r-ink" cx="50" cy="50" r="43" transform="rotate(-90 50 50)"/></svg>' +
      '<span class="bd-r-t">0:00</span><span class="bd-r-l"></span></div>';
  }
  function bdText(S) { var ta = S.rec && S.phase === 'write' && S.rec.el.querySelector('.bd-ta'); return ta ? ta.value : (S.text || ''); }
  function bdUsed(S) { return S.used + (S.runFrom ? bdNow() - S.runFrom : 0); }
  function bdClockStart(S) { if (S.phase === 'write' && !S.runFrom && !S.paused && !S.timeUp && document.visibilityState !== 'hidden') S.runFrom = bdNow(); }
  function bdClockStop(S) { if (S.runFrom) { S.used += bdNow() - S.runFrom; S.runFrom = 0; } }
  function bdStartWrite(S, draft) {
    var u = bdUnit(S.module, S.unit); if (!u) return;
    S.phase = 'write'; S.used = draft ? +draft.used || 0 : 0; S.runFrom = 0; S.paused = false; S.timeUp = false; S.upAt = 0; S.away = false;
    S.hints = {}; S.hintList = []; S.text = '';
    if (draft) { (draft.hints || []).forEach(function (id) { if (mx.byId[id]) S.hints[id] = true; }); S.hintList = (draft.shown || draft.hints || []).filter(function (id) { return mx.byId[id]; }); }
    S.items = u.items.slice(); S.title = u.title || ('Unit ' + u.n);
    S.counting = true; S.act = 0; S.actFrom = 0; bdActStart(S);
    S.rec.el.querySelector('.mx-top h2').innerHTML = '<span class="bd-top-t">Brain dump</span> <small>' + esc(mxLabel(S.module)) + ' · Unit ' + u.n + '</small>';
    S.rec.top.innerHTML = '<div class="bd-topclock">' + bdRing('bd-ring-sm') + '<span class="bd-topwords"><b>0</b> words</span></div>';
    S.rec.body.classList.add('bd-fill');
    S.rec.body.innerHTML = '<div class="bd-write' + (S.secs ? '' : ' bd-noclock') + '"><div class="bd-desk">' +
      '<section class="bd-sheet"><div class="bd-sheet-h"><div class="bd-sheet-k"><span class="mx-kicker">Answer booklet</span><span class="mx-kicker">' + esc(mxLabel(S.module)) + ' · Unit ' + u.n + '</span></div>' +
      '<h3 class="bd-q">' + esc(S.title) + '</h3><p class="bd-inst">Write down every principle in this unit you can remember: what it is, what it means, any case or section that goes with it. Rough notes are fine — keep going.</p>' +
      '<div class="bd-hints" aria-live="polite"></div></div>' +
      '<div class="bd-ta-wrap"><textarea class="bd-ta" aria-label="Your brain dump for ' + esc(S.title) + '" spellcheck="true" autocapitalize="sentences" placeholder="Start anywhere…"></textarea>' +
      '<div class="bd-cover" hidden><div><b>Paused</b><span>Your clock has stopped. Nothing is lost.</span><button type="button" class="mx-btn mx-go" data-bd="resumeclock">▶ Carry on</button></div></div></div>' +
      '<div class="bd-banner" hidden role="status"></div></section>' +
      '<aside class="bd-side">' + bdRing('bd-ring-lg') +
      '<button type="button" class="mx-btn mx-ghost mx-sm bd-pause" data-bd="pause"' + (S.secs ? '' : ' hidden') + '>❚❚ Pause</button>' +
      '<div class="bd-wc"><b>0</b><span>words</span></div>' +
      '<button type="button" class="mx-btn bd-hintbtn" data-bd="hint" hidden>Stuck? Show 3 hints</button>' +
      '<button type="button" class="mx-btn mx-go bd-done" data-bd="done">I\'m done ▸</button>' +
      '<p class="bd-keys"><kbd>Ctrl</kbd> + <kbd>Enter</kbd> to finish</p></aside>' +
      '<div class="bd-phonebar"><button type="button" class="mx-btn mx-sm bd-hintbtn" data-bd="hint" hidden>Stuck? 3 hints</button><span class="mx-sp"></span>' +
      '<button type="button" class="mx-btn mx-go bd-done" data-bd="done">I\'m done ▸</button></div>' +
      '</div></div>';
    var B = S.rec.body, ta = B.querySelector('.bd-ta');
    ta.value = draft ? draft.text : '';
    ta.addEventListener('input', function () {
      bdClockStart(S); bdWordCount(S);
      clearTimeout(S.saveT); S.saveT = setTimeout(function () { bdDraftSave(S); }, 400);
    });
    B.querySelectorAll('[data-bd="done"]').forEach(function (b) { b.addEventListener('click', function () { bdDone(S); }); });
    B.querySelectorAll('[data-bd="hint"]').forEach(function (b) { b.addEventListener('click', function () { bdHint(S); }); });
    B.querySelector('[data-bd="pause"]').addEventListener('click', function () { bdPause(S, !S.paused); });
    B.querySelector('[data-bd="resumeclock"]').addEventListener('click', function () { bdPause(S, false); });
    bdRenderHints(S); bdWordCount(S);
    clearInterval(S.tick); S.tick = setInterval(function () { bdTickNow(S); }, 250);
    bdClockStart(S); bdTickNow(S);
    bdViewport(S, true);
    setTimeout(function () { try { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); } catch (e) { /* ignore */ } }, 60);
  }
  function bdPause(S, on) {
    if (S.phase !== 'write' || S.timeUp || !S.secs || S.paused === on) return;
    if (on) { bdClockStop(S); S.paused = true; } else { S.paused = false; bdClockStart(S); }
    var B = S.rec.body, ta = B.querySelector('.bd-ta');
    B.querySelector('.bd-cover').hidden = !on; ta.readOnly = on; B.querySelector('.bd-write').classList.toggle('bd-paused', on);
    B.querySelector('[data-bd="pause"]').innerHTML = on ? '▶ Carry on' : '❚❚ Pause';
    if (!on) ta.focus();
    bdDraftSave(S); bdTickNow(S);
  }
  function bdWordCount(S) {
    var n = bdWords(bdText(S));
    S.rec.el.querySelectorAll('.bd-wc b, .bd-topwords b').forEach(function (b) { b.textContent = n; });
  }
  function bdTickNow(S) {
    if (S.ended || S.phase !== 'write') return;
    var used = bdUsed(S), el = S.rec.el, C = 2 * Math.PI * 43, frac, txt, lbl;
    if (S.secs) {
      var total = S.secs * 1000, left = Math.max(0, total - used);
      if (!S.timeUp && left <= 0) bdTimeUp(S);
      frac = left / total; txt = bdFmt(left); lbl = S.paused ? 'paused' : S.timeUp ? 'time' : 'left';
      el.querySelectorAll('.bd-ring').forEach(function (r) { r.classList.toggle('bd-r-low', left <= 60000); r.classList.toggle('bd-r-paused', S.paused); });
    } else { frac = 1; txt = bdFmt(used); lbl = 'no clock'; }
    el.querySelectorAll('.bd-r-ink, .bd-r-mis').forEach(function (c) { c.style.strokeDasharray = C.toFixed(2); c.style.strokeDashoffset = (C * (1 - frac)).toFixed(2); });
    el.querySelectorAll('.bd-r-t').forEach(function (t) { t.textContent = txt; });
    el.querySelectorAll('.bd-r-l').forEach(function (t) { t.textContent = lbl; });
    // hints: after half the time (3 minutes with no clock), while there are principles not yet mentioned
    var hintAt = S.secs ? S.secs * 500 : BD_NOCLOCK_HINT, can = used >= hintAt && !S.paused && bdHintPool(S).length > 0;
    el.querySelectorAll('.bd-hintbtn').forEach(function (b) { b.hidden = !can; b.textContent = S.hintList.length ? 'Stuck? 3 more hints' : (b.closest('.bd-phonebar') ? 'Stuck? 3 hints' : 'Stuck? Show 3 hints'); });
    if (S.timeUp) {
      var g = BD_GRACE - (bdNow() - S.upAt), ban = el.querySelector('.bd-banner'), ta = el.querySelector('.bd-ta');
      if (g <= 0 && !ta.readOnly) { ta.readOnly = true; ban.innerHTML = '<b>Pens down.</b> Press “I\'m done” to see what you remembered.'; ban.classList.add('bd-ban-down'); bdDraftSave(S); }
    }
  }
  function bdTimeUp(S) {
    bdClockStop(S); S.used = S.secs * 1000; S.timeUp = true; S.upAt = bdNow();
    var ban = S.rec.el.querySelector('.bd-banner');
    ban.hidden = false; ban.innerHTML = '<b>Time.</b> Finish the line you\'re on — you have a minute — then press “I\'m done”.';
    S.rec.el.querySelector('.bd-write').classList.add('bd-up');
    var p = S.rec.el.querySelector('[data-bd="pause"]'); if (p) p.hidden = true;
    bdDraftSave(S);
  }
  function bdHintPool(S) {
    var t = bdNormMap(bdText(S)).s;
    return S.items.filter(function (it) { return !S.hints[it.id] && !bdMentioned(it, t); });
  }
  function bdHint(S) {
    var pool = bdHintPool(S).slice(0, 3); if (!pool.length) return;
    pool.forEach(function (it) { S.hints[it.id] = true; S.hintList.push(it.id); });
    bdRenderHints(S); bdDraftSave(S); bdTickNow(S);
    var ta = S.rec.el.querySelector('.bd-ta'); if (ta && !ta.readOnly) ta.focus();
  }
  function bdRenderHints(S) {
    var box = S.rec.el.querySelector('.bd-hints'); if (!box) return;
    box.innerHTML = S.hintList.length ? '<span class="mx-kicker">Hints — these count as “partly” at best</span>' + S.hintList.map(function (id) { var it = mx.byId[id]; return it ? '<span class="bd-hint">' + esc(it.head) + '</span>' : ''; }).join('') : '';
  }
  // Phone: keep the booklet above the on-screen keyboard.
  function bdViewport(S, on) {
    var vv = window.visualViewport; if (!vv) return;
    if (S.vvFn) { vv.removeEventListener('resize', S.vvFn); vv.removeEventListener('scroll', S.vvFn); S.vvFn = null; if (S.rec) { S.rec.el.style.height = ''; S.rec.el.style.top = ''; } }
    if (!on) return;
    S.vvFn = function () {
      if (S.ended || S.phase !== 'write' || window.innerWidth > 760 || vv.height >= window.innerHeight - 1) { S.rec.el.style.height = ''; S.rec.el.style.top = ''; return; }
      S.rec.el.style.top = vv.offsetTop + 'px'; S.rec.el.style.height = vv.height + 'px';
    };
    vv.addEventListener('resize', S.vvFn); vv.addEventListener('scroll', S.vvFn); S.vvFn();
  }
  function bdDone(S) {
    if (S.phase !== 'write') return;
    var text = bdText(S);
    if (bdWords(text) < 1) { toast('Write what you remember first — even a few words. Esc leaves.'); var ta = S.rec.el.querySelector('.bd-ta'); if (ta) ta.focus(); return; }
    bdClockStop(S); clearInterval(S.tick); clearTimeout(S.saveT);
    bdDraftSave(S);
    S.rec.body.classList.remove('bd-fill');
    S.text = text; S.writeMs = Math.min(bdUsed(S), S.secs ? S.secs * 1000 : 9e15); S.phase = 'mark'; bdViewport(S, false);
    S.rec.top.innerHTML = '';
    bdMark(S);
  }

  /* ---------- 3. MARKING ---------- */
  function bdItemLine(it) {
    var x = it.x, el = x && x.steps && x.steps.length ? ' ELEMENTS: ' + x.steps.map(function (s, i) { return (i + 1) + ') ' + s; }).join(' ') : '';
    return '[' + it.id + '] ' + it.head + ' — ' + it.def + (it.auth ? ' (' + it.auth + ')' : '') + el;
  }
  function bdMarkPrompt(S) {
    return 'BRAIN DUMP MARK\nA law student did a timed "brain dump": they wrote, from memory and without prompts, everything they could recall about one unit of their revision list. ' +
      'Mark their text principle by principle against the list below.\n' +
      'HARD RULES:\n- Judge ONLY against the definitions given here. Never use your own knowledge of the law, and never add law, cases, statutes, section numbers or examples that are not in the list.\n' +
      '- Paraphrase counts: the student does not need the exact words, only the same meaning.\n' +
      '- "got" = the text states the substance of that definition. "partly" = part of it, or the principle merely named without its content. "missed" = not in the text. ' +
      '"wrong" = ONLY when what they wrote contradicts the definition (not when it is incomplete).\n' +
      '- Where a principle lists ELEMENTS, a "partly" note says which elements were missing.\n' +
      '- quote = the student\'s EXACT words that show it, copied character for character from their text (25 words at most). No quote for missed.\n' +
      '- note = at most 20 words, using ONLY the definition\'s own words: what was missing or wrong. Empty for got.\n' +
      '- extra = short exact quotes of things they wrote that match none of these principles (at most 6).\n' +
      '- summary = at most 30 words, encouraging and specific (what they recalled well, the biggest gap).\n' +
      'UNIT: ' + S.title + '\nPRINCIPLES:\n' + S.items.map(bdItemLine).join('\n') +
      '\n\nSTUDENT\'S TEXT:\n<<<\n' + S.text + '\n>>>\n\n' +
      'Reply with JSON only: {"items":[{"id":"…","status":"got|partly|missed|wrong","quote":"…","note":"…"}],"extra":["…"],"summary":"…"} — one entry for EVERY principle id above.';
  }
  function bdCheckPrompt(S, list) {
    return 'BRAIN DUMP CHECK\nYou are the strict second marker of a law student\'s free-recall answer. For each item below you get the principle exactly as their verified list defines it, ' +
      'the student\'s own words (quote), and the first marker\'s status. Confirm or correct the status.\n' +
      'RULES: judge ONLY against the definition given; never use outside knowledge of the law. Paraphrase counts. ' +
      '"got" only if the quote states the substance of the definition; a principle merely named without its content is "partly"; ' +
      '"wrong" only if the quote contradicts the definition (incomplete is "partly", unrelated is "missed"). ' +
      'note = at most 20 words, using ONLY the definition\'s words (what was missing or wrong); empty for got.\n\nITEMS:\n' +
      list.map(function (x) { return bdItemLine(mx.byId[x.id]) + '\nQUOTE: "' + x.quote + '"\nFIRST MARK: ' + x.status; }).join('\n\n') +
      '\n\nReply with JSON only: {"items":[{"id":"…","status":"got|partly|missed|wrong","note":"…"}]}';
  }
  function bdMaterial(it) { return [it.head, it.def, it.auth].concat(it.x ? it.x.steps : []).join(' '); }
  function bdNote(it, s) { return bdSafe(bdTrimWords(s, 20), bdMaterial(it)); }
  // Turns Claude's marks into safe marks (the local guards). Returns {marks: {id: {s, quote, at:{start,end}, note}}, extra, summary}.
  function bdGuard(S, r) {
    var tm = bdNormMap(S.text), marks = {}, seen = {}, ids = {};
    S.items.forEach(function (it) { ids[it.id] = true; });
    (r && Array.isArray(r.items) ? r.items : []).forEach(function (x) {
      if (!x || typeof x.id !== 'string' || seen[x.id] || !ids[x.id]) return;
      seen[x.id] = true;
      var it = mx.byId[x.id], s = BD_GRADE[x.status] ? x.status : 'missed', at = s === 'missed' ? null : bdFind(tm, x.quote);
      var m = { s: s, quote: at ? S.text.slice(at.start, at.end) : '', at: at, note: s === 'got' ? '' : bdNote(it, x.note) };
      if (!at && m.s === 'got') { m.s = 'partly'; m.note = ''; }
      if (!at && m.s === 'wrong') { m.s = 'missed'; m.note = ''; }
      marks[x.id] = m;
    });
    S.items.forEach(function (it) { if (!marks[it.id]) marks[it.id] = { s: 'missed', quote: '', at: null, note: '' }; });
    var extra = [];
    (r && Array.isArray(r.extra) ? r.extra : []).slice(0, 8).forEach(function (q) { var at = typeof q === 'string' ? bdFind(tm, q) : null; if (at && extra.length < 6) extra.push({ quote: S.text.slice(at.start, at.end), at: at }); });
    return { marks: marks, extra: extra, summary: bdSafe(bdTrimWords(r && r.summary, 30), S.items.map(bdMaterial).join(' ')), checked: false };
  }
  function bdApplyCheck(S, G, ck, sent) {
    var byId = {};
    (ck && Array.isArray(ck.items) ? ck.items : []).forEach(function (x) { if (x && typeof x.id === 'string' && !byId[x.id]) byId[x.id] = x; });
    sent.forEach(function (x) {
      var c = byId[x.id], m = G.marks[x.id], it = mx.byId[x.id]; if (!c || !m || !BD_GRADE[c.status]) return;
      if (c.status === m.s) { if (m.s !== 'got') m.note = bdNote(it, c.note) || m.note; return; }
      m.checkedFrom = m.s; m.s = c.status;
      if (m.s === 'missed') { m.quote = ''; m.at = null; }
      m.note = m.s === 'got' ? '' : (bdNote(it, c.note) || (m.checkedFrom === 'got' ? '' : m.note));
    });
    G.checked = true;
  }
  function bdCap(S, G) {
    Object.keys(G.marks).forEach(function (id) { var m = G.marks[id]; if (S.hints[id]) { m.hinted = true; if (m.s === 'got') { m.s = 'partly'; m.hintCap = true; } } });
    return G;
  }
  function bdMarkingView(S, step) {
    S.rec.body.innerHTML = '<div class="mx-wrap bd-marking"><div class="mx-kicker">Marking · ' + esc(mxLabel(S.module)) + ' · Unit ' + S.unit + '</div>' +
      '<h3 class="mx-ink bd-h">Checking your answer against ' + S.items.length + ' principles</h3>' +
      '<p class="bd-step-txt"><span class="mx-busy"></span> <span class="bd-mstep">' + esc(step) + '</span></p>' +
      '<div class="bd-tiles bd-ghosts">' + S.items.map(function (it, i) { return '<div class="bd-tile bd-ghost" style="--i:' + i + '"><span class="bd-num">' + (i + 1) + '</span></div>'; }).join('') + '</div>' +
      '<p class="bd-tip">Only the definitions on your verified list count — nothing else is added. A second, stricter pass double-checks anything marked right or wrong.</p></div>';
  }
  function bdMark(S) {
    bdMarkingView(S, 'Reading your answer…');
    var p;
    try { p = mxAsk(bdMarkPrompt(S)); } catch (e) { p = Promise.reject(e); }
    p.then(function (r) {
      if (S.ended) return null;
      var G = bdGuard(S, r);
      var sent = Object.keys(G.marks).filter(function (id) { var m = G.marks[id]; return (m.s === 'got' || m.s === 'wrong') && m.quote; }).map(function (id) { return { id: id, status: G.marks[id].s, quote: G.marks[id].quote }; });
      if (!sent.length) { G.checked = true; return G; }
      var st = S.rec.el.querySelector('.bd-mstep'); if (st) st.textContent = 'Double-checking ' + sent.length + ' mark' + (sent.length === 1 ? '' : 's') + '…';
      return mxAsk(bdCheckPrompt(S, sent)).then(function (ck) { bdApplyCheck(S, G, ck, sent); return G; }, function () { G.checked = false; return G; });
    }).then(function (G) {
      if (!G || S.ended) return;
      bdFinishAttempt(S, bdCap(S, G), false);
    }, function (err) {
      if (S.ended) return;
      var none = err && err.code === 'no_claude';
      S.rec.body.innerHTML = '<div class="mx-wrap bd-marking"><div class="mx-kicker">Marking</div><h3 class="mx-ink bd-h">' + (none ? 'Mark it yourself' : 'The marking didn\'t come through') + '</h3>' +
        '<p class="bd-why">' + (none ? 'Claude marks your dump when the app is open in claude.ai. Here you can mark it yourself: reveal each principle and tick how well your answer had it.' :
          'Claude couldn\'t mark it just now. Your answer is safe. Try again, or mark it yourself.') + '</p>' +
        '<div class="bd-btns">' + (none ? '' : '<button type="button" class="mx-btn mx-go" data-bd="retry">Try again</button>') +
        '<button type="button" class="mx-btn' + (none ? ' mx-go' : '') + '" data-bd="self">Mark it myself ▸</button></div></div>';
      var b = S.rec.body.querySelector('[data-bd="retry"]'); if (b) b.addEventListener('click', function () { bdMark(S); });
      S.rec.body.querySelector('[data-bd="self"]').addEventListener('click', function () { bdSelfMark(S); });
    });
  }

  /* ---------- self-mark (no Claude) ---------- */
  function bdSelfMark(S) {
    S.phase = 'self'; S.self = { open: {}, marks: {} };
    bdRenderSelf(S);
  }
  function bdRenderSelf(S) {
    var X = S.self, done = Object.keys(X.marks).length, n = S.items.length;
    var h = '<div class="mx-wrap bd-selfw"><div class="bd-self-h"><div class="mx-kicker">Mark it yourself · ' + done + ' of ' + n + ' ticked</div>' +
      '<h3 class="mx-ink bd-h">Reveal each one. Did your answer have it?</h3><p class="bd-tip">Be strict: “Got it” means you wrote what it means, not just its name. <kbd>Space</kbd> reveals the next one, <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> ticks it.</p></div>' +
      '<div class="bd-cols"><section class="bd-selflist">' +
      S.items.map(function (it, i) {
        var m = X.marks[it.id], open = X.open[it.id];
        return '<article class="bd-sc' + (open ? ' bd-sc-open' : '') + (m ? ' bd-sc-' + m : '') + '" data-id="' + esc(it.id) + '"><div class="bd-sc-top"><span class="bd-num">' + (i + 1) + '</span>' +
          (open ? '<b class="bd-sc-head">' + esc(it.head) + '</b>' : '<span class="bd-sc-cov" aria-label="Hidden">&nbsp;</span>') +
          (S.hints[it.id] ? '<span class="mx-chip">hinted</span>' : '') + (m ? '<span class="bd-st">' + BD_LABEL[m] + '</span>' : '') +
          (open ? '' : '<button type="button" class="mx-btn mx-sm" data-rev>Reveal</button>') + '</div>' +
          (open ? '<p class="bd-def">' + esc(it.def) + (it.auth ? ' <i>' + esc(it.auth) + '</i>' : '') + '</p><div class="bd-sc-b">' +
            ['got', 'partly', 'missed'].map(function (s, k) { var dis = s === 'got' && S.hints[it.id]; return '<button type="button" class="mx-btn mx-sm bd-sb-' + s + (m === s ? ' bd-on' : '') + '" data-mk="' + s + '"' + (dis ? ' disabled title="You used a hint for this one"' : '') + '><kbd>' + (k + 1) + '</kbd> ' + BD_LABEL[s] + '</button>'; }).join('') + '</div>' : '') +
          '</article>';
      }).join('') + '</section><section class="bd-answer"><div class="mx-kicker">Your answer</div><div class="bd-ans-text">' + esc(S.text) + '</div></section></div>' +
      '<div class="bd-gobar"><button type="button" class="mx-btn mx-go" data-bd="selfdone"' + (done < n ? ' disabled' : '') + '>See my results ▸</button><span class="bd-gosum">' + (done < n ? (n - done) + ' to go' : 'All ticked') + '</span></div></div>';
    var y = S.rec.body.scrollTop;
    S.rec.body.innerHTML = h; S.rec.body.scrollTop = y;
    S.rec.body.querySelectorAll('.bd-sc').forEach(function (card) {
      var id = card.getAttribute('data-id');
      var rv = card.querySelector('[data-rev]'); if (rv) rv.addEventListener('click', function () { X.open[id] = true; bdRenderSelf(S); });
      card.querySelectorAll('[data-mk]').forEach(function (b) { b.addEventListener('click', function () { bdSelfTick(S, id, b.getAttribute('data-mk')); }); });
    });
    S.rec.body.querySelector('[data-bd="selfdone"]').addEventListener('click', function () { bdSelfFinish(S); });
  }
  function bdSelfTick(S, id, s) {
    if (s === 'got' && S.hints[id]) s = 'partly';
    S.self.open[id] = true; S.self.marks[id] = s; bdRenderSelf(S);
  }
  function bdSelfNext(S) { return S.items.filter(function (it) { return !S.self.marks[it.id]; })[0] || null; }
  function bdSelfFinish(S) {
    if (S.phase !== 'self' || Object.keys(S.self.marks).length < S.items.length) return;
    var marks = {}; S.items.forEach(function (it) { marks[it.id] = { s: S.self.marks[it.id], quote: '', at: null, note: '' }; });
    bdFinishAttempt(S, bdCap(S, { marks: marks, extra: [], summary: '', checked: true }), true);
  }

  /* ---------- 4. RESULTS ---------- */
  function bdFinishAttempt(S, G, self) {
    S.counting = false; bdActStop(S);
    var n = S.items.length, c = { got: 0, partly: 0, missed: 0, wrong: 0 };
    S.items.forEach(function (it) { c[G.marks[it.id].s]++; });
    var score = n ? Math.round((c.got + c.partly * 0.5) / n * 100) : 0;
    var prev = bdUnitHist(S.module, S.unit), last = prev[prev.length - 1] || null;
    var items = {}; S.items.forEach(function (it) { items[it.id] = G.marks[it.id].s; mxGrade(it.id, BD_GRADE[G.marks[it.id].s], 'dump'); });
    var ms = Math.max(S.act, S.writeMs || 0);
    mxAddTime(ms);
    S.agg.graded += n; S.agg.right += c.got; S.agg.ms += ms; S.agg.score = score; S.attempts++;
    var rec = { id: 'd' + bdNow().toString(36) + Math.random().toString(36).slice(2, 6), module: S.module, unit: S.unit, at: bdNow(), secs: Math.round((S.writeMs || 0) / 1000), limit: S.secs,
      words: bdWords(S.text), text: S.text.slice(0, 20000), items: items, score: score, self: !!self, hinted: Object.keys(S.hints).length };
    bdHistSave(rec);
    bdDraftClear();
    S.result = { G: G, c: c, score: score, n: n, last: last, rec: rec, self: self };
    S.act = 0; S.actFrom = 0;
    bdRenderResults(S);
  }
  function bdHighlight(text, G) {
    var spans = [];
    Object.keys(G.marks).forEach(function (id) { var m = G.marks[id]; if (m.at && m.s !== 'missed') spans.push({ a: m.at.start, b: m.at.end, s: m.s, id: id }); });
    G.extra.forEach(function (x) { spans.push({ a: x.at.start, b: x.at.end, s: 'extra', id: '' }); });
    spans.sort(function (x, y) { return x.a - y.a || (y.b - y.a) - (x.b - x.a); });
    var out = '', pos = 0;
    spans.forEach(function (sp) {
      if (sp.a < pos) return;   // overlaps an earlier highlight: the first one wins
      out += esc(text.slice(pos, sp.a)) + '<mark class="bd-hl bd-hl-' + sp.s + '"' + (sp.id ? ' data-id="' + esc(sp.id) + '" title="' + esc(mx.byId[sp.id].head) + ' — ' + BD_LABEL[sp.s] + '"' : ' title="Not on this unit\'s list"') + '>' + esc(text.slice(sp.a, sp.b)) + '</mark>';
      pos = sp.b;
    });
    return out + esc(text.slice(pos));
  }
  // The verified "Nail it down" breakdown of a tricky principle (item.x), shown under a revealed definition.
  function bdAtomHTML(x) {
    if (!x) return '';
    return '<div class="bd-atom"><div class="mx-kicker">Nail it down</div>' +
      (x.plain ? '<p><b>In plain words:</b> ' + esc(x.plain) + '</p>' : '') +
      (x.steps.length ? '<ol>' + x.steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>' : '') +
      (x.muddle ? '<p class="bd-muddle"><b>Don\'t muddle:</b> ' + esc(x.muddle) + '</p>' : '') +
      (x.eg ? '<p class="bd-eg"><b>Example:</b> ' + esc(x.eg) + '</p>' : '') +
      mxBookMoreHtml(x) +
      (x.src.length ? '<p class="bd-src">' + x.src.map(function (r) { return /^https:\/\//.test(r.u) ? '<a href="' + esc(r.u) + '" target="_blank" rel="noopener noreferrer">' + esc(r.t || r.u) + '</a>' : ''; }).join(' · ') + '</p>' : '') + '</div>';
  }
  function bdRenderResults(S) {
    S.phase = 'results';
    var R = S.result, G = R.G, c = R.c, n = R.n, lastItems = R.last ? R.last.items : null;
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var drill = S.items.filter(function (it) { var s = G.marks[it.id].s; return s === 'missed' || s === 'wrong'; }).map(function (it) { return it.id; });
    var drillLabel = 'Drill the ' + drill.length + ' I missed';
    if (!drill.length) { drill = S.items.filter(function (it) { return G.marks[it.id].s === 'partly'; }).map(function (it) { return it.id; }); drillLabel = 'Drill the ' + drill.length + ' I partly got'; }
    S.drill = drill;
    var delta = R.last ? R.score - R.last.score : null, nh = Object.keys(S.hints).length, C = 2 * Math.PI * 43;
    var h = '<div class="mx-wrap bd-res">' +
      '<header class="bd-res-h"><div class="bd-res-score"><div class="mx-kicker">' + esc(mxLabel(S.module)) + ' · Unit ' + S.unit + ' · ' + esc(S.title) + '</div>' +
      '<h3 class="mx-ink bd-big"><span class="bd-xn">' + (reduce ? c.got : 0) + '</span> of ' + n + ' recalled</h3>' +
      '<p class="bd-res-sub">' + (c.partly ? '<b>' + c.partly + '</b> partly · ' : '') + (c.wrong ? '<b>' + c.wrong + '</b> wrong · ' : '') + '<b>' + c.missed + '</b> missed · ' +
      bdWords(S.text) + ' words in ' + bdFmt(S.writeMs || 0) + (nh ? ' · ' + nh + ' hinted' : '') + '</p>' +
      (G.summary ? '<p class="bd-sum">' + esc(G.summary) + '</p>' : '') +
      (delta !== null ? '<p class="bd-delta ' + (delta > 0 ? 'bd-dup' : delta < 0 ? 'bd-ddown' : '') + '">' + (delta > 0 ? '▲ ' + delta + ' points up on last time (' + R.last.score + '%)' : delta < 0 ? '▼ ' + (-delta) + ' down on last time (' + R.last.score + '%) — exactly the forgetting this catches' : 'Same as last time (' + R.last.score + '%)') + '</p>' : '') +
      (R.self ? '<p class="bd-tip">You marked this yourself.</p>' : G.checked ? '' : '<p class="bd-tip">The second check couldn\'t run, so treat “wrong” marks with care.</p>') +
      '</div><div class="bd-stamp" role="img" aria-label="' + R.score + ' percent"><svg viewBox="0 0 100 100"><circle class="bd-r-track" cx="50" cy="50" r="43"/><circle class="bd-st-mis" cx="50" cy="50" r="43" transform="translate(1.8 1.4) rotate(-90 50 50)" style="stroke-dasharray:' + C.toFixed(2) + ';stroke-dashoffset:' + (C * (1 - R.score / 100)).toFixed(2) + '"/><circle class="bd-st-ink" cx="50" cy="50" r="43" transform="rotate(-90 50 50)" style="stroke-dasharray:' + C.toFixed(2) + ';stroke-dashoffset:' + (C * (1 - R.score / 100)).toFixed(2) + '"/></svg><b>' + R.score + '<small>%</small></b></div></header>' +
      '<div class="bd-btns bd-res-btns">' + (drill.length ? '<button type="button" class="mx-btn mx-hot" data-bd="drill">' + esc(drillLabel) + ' ▸</button>' : '') +
      '<button type="button" class="mx-btn" data-bd="again">↻ Dump this unit again</button><button type="button" class="mx-btn mx-go" data-bd="fin">Done</button></div>' +
      '<div class="mx-legend bd-legend"><span><i class="bd-lg-got"></i>Got it</span><span><i class="bd-lg-partly"></i>Partly</span><span><i class="bd-lg-missed"></i>Missed</span><span><i class="bd-lg-wrong"></i>Wrong</span>' + (G.extra.length ? '<span><i class="bd-lg-extra"></i>Not on the list</span>' : '') + '</div>' +
      '<div class="bd-cols"><section class="bd-tiles" aria-label="Principles">' +
      S.items.map(function (it, i) {
        var m = G.marks[it.id], was = lastItems && lastItems[it.id];
        var gain = was && (was === 'missed' || was === 'wrong') && (m.s === 'got' || m.s === 'partly');
        return '<article class="bd-tile bd-t-' + m.s + (reduce ? ' bd-lit' : '') + '" data-id="' + esc(it.id) + '" data-status="' + m.s + '" style="--i:' + i + '">' +
          '<div class="bd-tile-top"><span class="bd-num">' + (i + 1) + '</span>' + (gain ? '<span class="bd-gain" title="Missed last time">▲ new</span>' : '') + (m.hinted ? '<span class="bd-hinted">hinted</span>' : '') +
          '<span class="bd-st">' + (m.s === 'wrong' ? '✗ ' : m.s === 'got' ? '✓ ' : '') + BD_LABEL[m.s] + '</span></div>' +
          '<h4>' + esc(it.head) + '</h4>' +
          (m.quote ? '<blockquote>“' + esc(bdTrimWords(m.quote, 25)) + '”</blockquote>' : m.s === 'missed' ? '<p class="bd-none">Not in your answer</p>' : '') +
          (m.note ? '<p class="bd-note">' + esc(m.note) + '</p>' : '') +
          '<button type="button" class="bd-rev" data-rev aria-expanded="false">' + (m.s === 'got' ? 'Definition' : 'Reveal') + '</button>' +
          '<div class="bd-def" hidden>' + esc(it.def) + (it.auth ? '<i>' + esc(it.auth) + '</i>' : '') + (m.s !== 'got' ? bdAtomHTML(it.x) : '') + '</div></article>';
      }).join('') + '</section>' +
      '<section class="bd-answer"><div class="mx-kicker">Your answer — what counted</div><div class="bd-ans-text">' + bdHighlight(S.text, G) + '</div>' +
      (G.extra.length ? '<p class="bd-tip">Dashed underlines are things you wrote that aren\'t on this unit\'s list — not marked either way.</p>' : '') + '</section></div></div>';
    S.rec.top.innerHTML = '';
    S.rec.el.querySelector('.mx-top h2').innerHTML = '<span class="bd-top-t">Brain dump</span> <small>' + esc(mxLabel(S.module)) + ' · Unit ' + S.unit + ' · results</small>';
    S.rec.body.innerHTML = h; S.rec.body.scrollTop = 0;
    var B = S.rec.body;
    B.querySelectorAll('.bd-tile').forEach(function (t) {
      var id = t.getAttribute('data-id');
      t.querySelector('[data-rev]').addEventListener('click', function (ev) {
        var d = t.querySelector('.bd-def'), b = ev.currentTarget; d.hidden = !d.hidden; b.setAttribute('aria-expanded', String(!d.hidden)); t.classList.toggle('bd-open', !d.hidden);
        b.textContent = d.hidden ? (G.marks[id].s === 'got' ? 'Definition' : 'Reveal') : 'Hide';
      });
      t.addEventListener('mouseenter', function () { B.querySelectorAll('.bd-hl[data-id="' + id + '"]').forEach(function (x) { x.classList.add('bd-hl-on'); }); });
      t.addEventListener('mouseleave', function () { B.querySelectorAll('.bd-hl-on').forEach(function (x) { x.classList.remove('bd-hl-on'); }); });
    });
    B.querySelectorAll('.bd-hl[data-id]').forEach(function (mk) {
      mk.addEventListener('click', function () {
        var t = B.querySelector('.bd-tile[data-id="' + mk.getAttribute('data-id') + '"]'); if (!t) return;
        t.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' }); t.classList.remove('bd-flash'); void t.offsetWidth; t.classList.add('bd-flash');
      });
    });
    var a = function (k, fn) { var b = B.querySelector('[data-bd="' + k + '"]'); if (b) b.addEventListener('click', fn); };
    a('drill', function () { bdDrill(S); });
    a('again', function () { bdStartWrite(S, null); });
    a('fin', function () { mxStageClose('bdStage'); });
    // light the tiles up one after another; the count climbs with the blue ones
    if (!reduce) {
      var tiles = B.querySelectorAll('.bd-tile'), x = B.querySelector('.bd-xn'), got = 0, step = Math.max(45, Math.min(110, 1400 / Math.max(1, tiles.length)));
      tiles.forEach(function (t, i) {
        setTimeout(function () {
          if (S.ended || S.phase !== 'results') return;
          t.classList.add('bd-lit');
          if (t.classList.contains('bd-t-got')) { got++; if (x) x.textContent = got; }
        }, 220 + i * step);
      });
    }
  }
  function bdDrill(S) {
    if (!S.drill || !S.drill.length) return;
    var fn = (window.__mxTest && window.__bdDefine) || openDefine;
    fn({ ids: S.drill.slice(), from: 'dump', onDone: function () { /* back on the results */ } });
  }

  /* ---------- keyboard ---------- */
  function bdKey(ev) {
    var S = bd.cur; if (!S || S.ended) return;
    var top = mxTopStage(); if (!top || top.id !== 'bdStage') return;
    if (typeof topModal === 'function' && topModal()) return;
    var tag = (ev.target.tagName || '').toLowerCase(), typing = tag === 'input' || tag === 'textarea' || tag === 'select';
    if (S.phase === 'write') {
      if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); ev.stopPropagation(); bdDone(S); return; }
      if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); if (S.paused) { bdPause(S, false); return; } if (bdNeedsAsk(S)) bdAskLeave(S); else mxStageClose('bdStage'); }
      return;
    }
    if (S.phase === 'mark' && ev.key === 'Escape') return;   // closes; the draft is still there
    if (S.phase === 'self') {
      if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); if (bdNeedsAsk(S)) bdAskLeave(S); else mxStageClose('bdStage'); return; }
      if (typing || ev.ctrlKey || ev.metaKey || ev.altKey) return;
      var cur = bdSelfNext(S);
      if (ev.key === ' ' || ev.key === 'Enter') {
        if (ev.target.closest && ev.target.closest('button') && ev.key === 'Enter') return;
        if (cur && !S.self.open[cur.id]) { ev.preventDefault(); S.self.open[cur.id] = true; bdRenderSelf(S); bdSelfScroll(S, cur.id); }
        else if (!cur && ev.key === 'Enter') { ev.preventDefault(); bdSelfFinish(S); }
        return;
      }
      if (/^[1-3]$/.test(ev.key) && cur && S.self.open[cur.id]) { ev.preventDefault(); bdSelfTick(S, cur.id, ['got', 'partly', 'missed'][+ev.key - 1]); var nx = bdSelfNext(S); if (nx) bdSelfScroll(S, nx.id); }
      return;
    }
    if (typing || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (S.phase === 'setup' && ev.key === 'Enter' && !(ev.target.closest && ev.target.closest('button'))) { var st = S.rec.body.querySelector('[data-bd="start"]'); if (st && !st.disabled) { ev.preventDefault(); st.click(); } }
  }
  function bdSelfScroll(S, id) { var el = S.rec.body.querySelector('.bd-sc[data-id="' + id + '"]'); if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' }); }

  /* ---------- look ---------- */
  function bdCss() {
    mxBaseCss();
    mxCss('bdCss', [
      '.bd-stage .mx-body{background:var(--paper)}',
      '.bd-loading,.bd-empty{color:var(--muted);font-size:15px;padding:40px 0}',
      '.bd-h{font-size:clamp(26px,3.6vw,40px);line-height:1.05;margin:6px 0 8px}',
      '.bd-why{font-family:var(--serif);font-size:18px;line-height:1.45;color:var(--ink-2);max-width:620px;margin:0}',
      '.bd-tip{font-size:13px;color:var(--muted);margin:8px 0 0;line-height:1.5}',
      '.bd-tip kbd,.bd-keys kbd,.bd-sc kbd{font:600 11px/1 var(--sans);border:1.5px solid var(--line-2);border-bottom-width:2.5px;border-radius:5px;padding:2px 5px;background:var(--surface);color:var(--ink-2)}',
      '.bd-btns{display:flex;flex-wrap:wrap;gap:10px;margin-top:18px}',
      /* setup */
      '.bd-setup{max-width:1040px}',
      '.bd-hero{position:relative;padding:18px 0 16px;border-bottom:2px solid var(--ink);margin-bottom:8px}',
      '.bd-hero::after{content:"";position:absolute;right:0;top:12px;width:min(240px,30%);height:92px;background:radial-gradient(circle,var(--mx-orange) 1.5px,transparent 2px) 0 0/8px 8px;opacity:.5;pointer-events:none;-webkit-mask:linear-gradient(90deg,transparent,#000);mask:linear-gradient(90deg,transparent,#000)}',
      '.bd-resume{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:14px 16px;margin:18px 0 4px;border-color:var(--mx-orange);box-shadow:5px 5px 0 color-mix(in srgb,var(--mx-orange) 35%,transparent)}',
      '.bd-resume b{display:block;font-family:var(--serif);font-size:18px;margin:4px 0 2px}',
      '.bd-resume-m{font-size:13px;color:var(--muted)}',
      '.bd-resume-b{display:flex;gap:6px;align-items:center;flex-wrap:wrap;justify-content:flex-end}',
      '.bd-step{margin-top:22px}',
      '.bd-step-h{display:flex;align-items:center;gap:8px;margin-bottom:10px}',
      '.bd-step-n{width:22px;height:22px;border-radius:50%;background:var(--ink);color:var(--paper);font:700 12px/22px var(--sans);text-align:center}',
      '.bd-mods,.bd-times{display:flex;flex-wrap:wrap;gap:10px}',
      '.bd-mod{--bd-mod:var(--mx-blue);border:2px solid var(--line-2);border-left:6px solid var(--bd-mod);background:var(--surface);color:var(--ink);border-radius:12px;padding:10px 16px 10px 14px;min-height:52px;cursor:pointer;display:flex;flex-direction:column;align-items:flex-start;gap:4px;font:inherit;transition:box-shadow .12s,transform .08s}',
      '.bd-mod b{font-family:var(--serif);font-size:18px}.bd-mod small{font:600 11px/1 var(--sans);color:var(--muted);letter-spacing:.04em;text-transform:uppercase}',
      '.bd-mod.bd-sel{border-color:var(--ink);border-left-color:var(--bd-mod);box-shadow:4px 4px 0 var(--bd-mod);transform:translate(-1px,-1px)}',
      '.bd-units{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:12px}',
      '.bd-units-one{grid-template-columns:minmax(0,560px)}',
      '.bd-unit{position:relative;display:flex;gap:12px;align-items:flex-start;text-align:left;border:2px solid var(--line-2);background:var(--surface);color:var(--ink);border-radius:var(--mx-r);padding:12px 14px;cursor:pointer;min-height:96px;font:inherit;transition:box-shadow .12s,transform .08s,border-color .12s}',
      '.bd-unit:hover{border-color:var(--ink)}',
      '.bd-unit.bd-sel{border-color:var(--ink);box-shadow:5px 5px 0 color-mix(in srgb,var(--mx-blue) 45%,transparent);transform:translate(-1px,-1px)}',
      '.bd-unit-big{cursor:default}',
      '.bd-u-n{font-family:var(--serif);font-weight:800;font-size:34px;line-height:.9;min-width:34px;color:var(--mx-blue);text-shadow:1.5px 1px 0 color-mix(in srgb,var(--mx-orange) 55%,transparent)}',
      '.bd-u-main{display:flex;flex-direction:column;gap:6px;min-width:0;flex:1}',
      '.bd-u-t{font-family:var(--serif);font-weight:700;font-size:17px;line-height:1.2;padding-right:78px}',
      '.bd-unit-big .bd-u-t{font-size:22px;padding-right:0}',
      '.bd-u-meta{font-size:12.5px;color:var(--muted)}',
      '.bd-rbar{height:7px}',
      '.bd-u-last{display:flex;align-items:flex-end;justify-content:space-between;gap:8px;font-size:12.5px;color:var(--ink-2);min-height:22px}',
      '.bd-u-never{color:var(--muted);font-style:italic}',
      '.bd-u-tag{position:absolute;top:10px;right:10px;font:700 10px/1 var(--sans);letter-spacing:.1em;text-transform:uppercase;color:#fff;background:var(--mx-orange);padding:5px 7px;border-radius:999px}',
      '.bd-spark{flex:none;display:block}.bd-spark rect{fill:color-mix(in srgb,var(--mx-blue) 38%,var(--surface))}.bd-spark rect.bd-sp-last{fill:var(--mx-blue)}',
      '.bd-time{font:700 15px/1 var(--sans);border:2px solid var(--line-2);background:var(--surface);color:var(--ink);border-radius:999px;padding:0 22px;min-height:46px;cursor:pointer}',
      '.bd-time.bd-sel{background:var(--ink);color:var(--paper);border-color:var(--ink)}',
      '.bd-gobar{position:sticky;bottom:0;display:flex;align-items:center;gap:14px;flex-wrap:wrap;margin-top:24px;padding:16px 0 8px;background:linear-gradient(transparent,var(--paper) 35%)}',
      '.bd-start{font-size:17px;min-height:52px;padding:0 28px}',
      '.bd-gosum{font-size:13px;color:var(--muted)}',
      /* writing: the answer booklet */
      '.bd-stage .mx-body.bd-fill{display:flex;flex-direction:column;overflow:hidden}',
      '.bd-write{flex:1;min-height:0;display:flex;flex-direction:column}',
      '.bd-desk{flex:1;min-height:0;display:grid;grid-template-columns:minmax(0,800px) 200px;justify-content:center;gap:30px;padding:22px 22px 20px}',
      '.bd-sheet{position:relative;display:flex;flex-direction:column;min-height:0;background:var(--surface);border:2px solid var(--ink);border-radius:6px;box-shadow:6px 6px 0 color-mix(in srgb,var(--mx-blue) 22%,transparent)}',
      '.bd-sheet-h{padding:18px 30px 12px 76px;border-bottom:1.5px solid var(--line-2)}',
      '.bd-sheet-k{display:flex;justify-content:space-between;gap:10px}',
      '.bd-q{font-family:var(--serif);font-weight:700;font-size:27px;letter-spacing:-.01em;line-height:1.15;margin:8px 0 6px}',
      '.bd-inst{font-size:13px;color:var(--muted);margin:0;line-height:1.5;max-width:600px}',
      '.bd-hints{display:flex;flex-wrap:wrap;gap:6px;align-items:center}',
      '.bd-hints:not(:empty){margin-top:10px}',
      '.bd-hints .mx-kicker{width:100%;color:var(--mx-orange)}',
      '.bd-hint{font:600 13px/1 var(--sans);padding:6px 10px;border-radius:999px;border:1.5px dashed var(--mx-orange);color:var(--ink);background:color-mix(in srgb,var(--mx-orange) 8%,var(--surface))}',
      '.bd-ta-wrap{position:relative;flex:1;min-height:0;display:flex}',
      '.bd-ta{--bd-lh:34px;--bd-m:58px;flex:1;min-height:240px;width:100%;resize:none;border:0;outline:0;background-color:transparent;color:var(--ink);font-family:var(--serif);font-size:19px;line-height:var(--bd-lh);',
      '  padding:6px 30px 30px calc(var(--bd-m) + 18px);box-sizing:border-box;border-radius:0 0 6px 6px;background-attachment:local;background-position:0 0,0 6px;',
      '  background-image:linear-gradient(90deg,transparent var(--bd-m),color-mix(in srgb,var(--mx-orange) 60%,transparent) var(--bd-m),color-mix(in srgb,var(--mx-orange) 60%,transparent) calc(var(--bd-m) + 1.5px),transparent calc(var(--bd-m) + 1.5px)),',
      '  repeating-linear-gradient(transparent 0,transparent calc(var(--bd-lh) - 1px),color-mix(in srgb,var(--mx-blue) 17%,transparent) calc(var(--bd-lh) - 1px),color-mix(in srgb,var(--mx-blue) 17%,transparent) var(--bd-lh))}',
      '.bd-ta::placeholder{color:var(--muted);font-style:italic}',
      '.bd-ta[readonly]{color:var(--ink-2)}',
      '.bd-cover{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:radial-gradient(circle,color-mix(in srgb,var(--mx-blue) 30%,transparent) 1.1px,transparent 1.6px) 0 0/6px 6px,color-mix(in srgb,var(--surface) 90%,transparent);border-radius:0 0 6px 6px}',
      '.bd-cover>div{display:flex;flex-direction:column;align-items:center;gap:8px;background:var(--surface);border:2px solid var(--ink);border-radius:var(--mx-r);padding:20px 26px;text-align:center;box-shadow:5px 5px 0 color-mix(in srgb,var(--mx-blue) 30%,transparent)}',
      '.bd-cover b{font-family:var(--serif);font-size:26px}.bd-cover span{font-size:13px;color:var(--muted)}',
      '.bd-paused .bd-ta{filter:blur(5px)}',
      '.bd-banner{margin:0 16px 16px 76px;padding:10px 14px;border-radius:10px;border:2px solid var(--mx-orange);background:color-mix(in srgb,var(--mx-orange) 10%,var(--surface));font-size:14px}',
      '.bd-banner b{font-family:var(--serif);font-size:16px;margin-right:4px}',
      '.bd-ban-down{background:var(--mx-orange);color:#fff}',
      '.bd-side{display:flex;flex-direction:column;align-items:center;gap:14px;padding-top:4px}',
      '.bd-ring{position:relative;display:inline-grid;place-items:center;flex:none}',
      '.bd-ring svg{display:block;width:100%;height:100%;overflow:visible}',
      '.bd-ring-lg{width:170px;height:170px}',
      '.bd-ring-sm{width:42px;height:42px}',
      '.bd-r-track{fill:none;stroke:color-mix(in srgb,var(--ink) 10%,transparent);stroke-width:7}',
      '.bd-r-ink,.bd-r-mis,.bd-st-ink,.bd-st-mis{fill:none;stroke:var(--mx-blue);stroke-width:7;stroke-linecap:round;transition:stroke-dashoffset .25s linear,stroke .3s}',
      '.bd-r-mis,.bd-st-mis{stroke:var(--mx-orange);opacity:.5}',
      '.bd-r-low .bd-r-ink{stroke:var(--mx-orange)}.bd-r-low .bd-r-mis{stroke:var(--mx-blue);opacity:.3}',
      '.bd-r-paused .bd-r-ink{stroke-dasharray:3 8!important;stroke-dashoffset:0!important}.bd-r-paused .bd-r-mis{opacity:0}',
      '.bd-noclock .bd-r-ink{stroke:color-mix(in srgb,var(--mx-blue) 30%,transparent)}.bd-noclock .bd-r-mis{opacity:0}',
      '.bd-r-t{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-family:var(--serif);font-weight:700;font-variant-numeric:tabular-nums;font-size:40px;letter-spacing:-.02em;padding-bottom:12px;text-shadow:1.5px 1px 0 color-mix(in srgb,var(--mx-orange) 45%,transparent)}',
      '.bd-r-l{position:absolute;left:0;right:0;top:63%;text-align:center;font:700 10px/1 var(--sans);letter-spacing:.14em;text-transform:uppercase;color:var(--muted)}',
      '.bd-ring-sm .bd-r-t{font:700 11px/1 var(--sans);padding:0;text-shadow:none}.bd-ring-sm .bd-r-l{display:none}.bd-ring-sm .bd-r-track,.bd-ring-sm .bd-r-ink,.bd-ring-sm .bd-r-mis{stroke-width:8}',
      '.bd-wc{display:flex;flex-direction:column;align-items:center;line-height:1}.bd-wc b{font-family:var(--serif);font-size:34px;font-variant-numeric:tabular-nums}.bd-wc span{font:700 10px/1.8 var(--sans);letter-spacing:.14em;text-transform:uppercase;color:var(--muted)}',
      '.bd-side .mx-btn{width:100%;justify-content:center}',
      '.bd-hintbtn{border-style:dashed!important;border-color:var(--mx-orange)!important}',
      '.bd-done{min-height:48px;font-size:16px}',
      '.bd-up .bd-done{animation:bdPulse 1.6s ease-in-out infinite}',
      '@keyframes bdPulse{50%{box-shadow:0 0 0 6px color-mix(in srgb,var(--mx-blue) 25%,transparent)}}',
      '.bd-keys{font-size:12px;color:var(--muted);margin:0}',
      '.bd-topclock{display:none;align-items:center;gap:8px}.bd-topwords{font-size:12px;color:var(--muted);white-space:nowrap}.bd-topwords b{color:var(--ink)}',
      '.bd-phonebar{display:none}.bd-phonebar .mx-sp{flex:1}',
      /* marking */
      '.bd-marking{max-width:900px}',
      '.bd-step-txt{font-size:15px;color:var(--ink-2);margin:4px 0 18px}',
      '.bd-ghost{min-height:110px;box-shadow:none!important;border:2px dashed var(--mx-new);transform:none!important;animation:bdGhost 1.4s ease-in-out infinite;animation-delay:calc(var(--i) * 90ms)}',
      '@keyframes bdGhost{50%{border-color:var(--mx-blue);background:color-mix(in srgb,var(--mx-blue) 7%,var(--surface))}}',
      /* results */
      '.bd-res-h{display:flex;align-items:center;justify-content:space-between;gap:20px;padding:10px 0 16px;border-bottom:2px solid var(--ink)}',
      '.bd-big{font-size:clamp(38px,6vw,68px);line-height:.95;margin:8px 0 10px}',
      '.bd-xn{color:var(--mx-blue);font-variant-numeric:tabular-nums}',
      '.bd-res-sub{margin:0;color:var(--ink-2);font-size:14px}',
      '.bd-sum{font-family:var(--serif);font-size:19px;line-height:1.4;margin:12px 0 0;max-width:680px}',
      '.bd-delta{margin:10px 0 0;font:700 13px/1.3 var(--sans);letter-spacing:.02em}.bd-dup{color:var(--mx-blue)}.bd-ddown{color:var(--mx-orange)}',
      '.bd-stamp{position:relative;flex:none;width:150px;height:150px;display:grid;place-items:center;transform:rotate(-6deg)}',
      '.bd-stamp svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}.bd-stamp .bd-r-track,.bd-stamp .bd-st-ink,.bd-stamp .bd-st-mis{stroke-width:9}.bd-stamp .bd-st-ink,.bd-stamp .bd-st-mis{stroke-linecap:butt}',
      '.bd-stamp b{font-family:var(--serif);font-size:46px;letter-spacing:-.03em;text-shadow:2px 1.5px 0 color-mix(in srgb,var(--mx-orange) 55%,transparent)}.bd-stamp small{font-size:22px}',
      '.bd-res-btns{margin:16px 0 12px}',
      '.bd-legend{margin:4px 0 14px}',
      '.bd-lg-got{background:var(--mx-solid)}.bd-lg-partly{background:radial-gradient(circle,var(--mx-shaky) 38%,transparent 41%) 0 0/4px 4px,color-mix(in srgb,var(--mx-shaky) 14%,var(--surface))}',
      '.bd-lg-missed{box-shadow:inset 0 0 0 2px var(--mx-orange)}.bd-lg-wrong{background:var(--mx-orange)}.bd-lg-extra{border-bottom:2px dashed var(--muted);border-radius:0!important;height:8px!important}',
      '.bd-cols{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(0,1fr);gap:22px;align-items:start}',
      '.bd-tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:12px;align-content:start}',
      '.bd-tile{position:relative;border-radius:12px;padding:10px 12px 12px;display:flex;flex-direction:column;gap:7px;min-height:120px;background:var(--surface);color:var(--muted);',
      '  box-shadow:inset 0 0 0 1.5px var(--mx-new);transform:scale(.97);transition:background-color .22s ease,color .22s ease,box-shadow .22s ease,transform .22s ease}',
      '.bd-tile.bd-open{grid-column:span 2}',
      '.bd-tile h4{font-family:var(--serif);font-size:16.5px;line-height:1.2;margin:0;color:inherit}',
      '.bd-tile-top{display:flex;align-items:center;gap:6px;font:700 10.5px/1 var(--sans);letter-spacing:.1em;text-transform:uppercase;min-height:18px}',
      '.bd-num{font:700 11px/1 var(--sans);opacity:.7}',
      '.bd-st{margin-left:auto;white-space:nowrap}',
      '.bd-gain,.bd-hinted{font:700 9.5px/1 var(--sans);letter-spacing:.08em;padding:3px 6px;border-radius:999px;background:var(--surface);color:var(--mx-blue);border:1.5px solid currentColor}',
      '.bd-hinted{color:var(--mx-orange)}',
      '.bd-tile blockquote{margin:0;font-family:var(--serif);font-style:italic;font-size:14px;line-height:1.4}',
      '.bd-none{margin:0;font-size:13px;font-style:italic;opacity:.8}',
      '.bd-note{margin:0;font-size:12.5px;line-height:1.4;padding-top:6px;border-top:1px solid color-mix(in srgb,currentColor 28%,transparent)}',
      '.bd-rev{align-self:flex-start;margin-top:auto;font:700 11px/1 var(--sans);letter-spacing:.08em;text-transform:uppercase;background:transparent;border:1.5px solid currentColor;color:inherit;border-radius:999px;padding:6px 11px;cursor:pointer;min-height:30px}',
      '.bd-def{font-size:13.5px;line-height:1.5;background:var(--surface);color:var(--ink);border-radius:8px;padding:9px 11px;box-shadow:inset 0 0 0 1.5px var(--line-2);font-style:normal}',
      '.bd-def i{display:block;margin-top:4px;font-size:12px;color:var(--muted)}',
      '.bd-atom{margin-top:10px;padding-top:9px;border-top:2px solid var(--ink)}',
      '.bd-atom .mx-kicker{color:var(--mx-blue)}',
      '.bd-atom p{margin:6px 0 0}.bd-atom ol{margin:6px 0 0;padding-left:20px}.bd-atom li{margin:3px 0}.bd-atom li::marker{font-weight:700;color:var(--mx-blue)}',
      '.bd-muddle{padding:6px 8px;border-radius:6px;background:color-mix(in srgb,var(--mx-orange) 10%,var(--surface))}',
      '.bd-src{font-size:12px}.bd-src a{color:var(--mx-blue)}',
      '.bd-lit.bd-t-got{background:var(--mx-solid);color:#fff;box-shadow:4px 4px 0 color-mix(in srgb,var(--mx-orange) 45%,transparent)}',
      '.bd-lit.bd-t-partly{background:radial-gradient(circle,color-mix(in srgb,var(--mx-shaky) 50%,transparent) 30%,transparent 34%) 0 0/6px 6px,color-mix(in srgb,var(--mx-shaky) 8%,var(--surface));color:var(--ink);box-shadow:inset 0 0 0 2px var(--mx-shaky)}',
      '.bd-lit.bd-t-partly h4,.bd-lit.bd-t-partly blockquote,.bd-lit.bd-t-partly .bd-note,.bd-lit.bd-t-partly .bd-tile-top>span{background:var(--surface);border-radius:4px;box-decoration-break:clone;-webkit-box-decoration-break:clone;padding:1px 3px;margin-left:-3px;align-self:flex-start}',
      '.bd-lit.bd-t-partly .bd-tile-top>.bd-st{margin-left:auto;margin-right:-3px}',
      '.bd-lit.bd-t-partly .bd-rev{background:var(--surface)}',
      '.bd-lit.bd-t-missed{background:var(--surface);color:var(--ink);box-shadow:inset 0 0 0 2.5px var(--mx-orange)}',
      '.bd-lit.bd-t-missed .bd-st{color:var(--mx-orange)}',
      '.bd-lit.bd-t-wrong{background:var(--mx-orange);color:#fff;box-shadow:4px 4px 0 color-mix(in srgb,var(--mx-blue) 40%,transparent)}',
      '.bd-lit{transform:none}',
      '.bd-flash{animation:bdFlash .7s ease}',
      '@keyframes bdFlash{30%{transform:translate(-2px,-2px);box-shadow:6px 6px 0 var(--ink)}}',
      '.bd-answer{position:sticky;top:12px;background:var(--surface);border:2px solid var(--ink);border-radius:6px;padding:14px 18px 16px;max-height:calc(100vh - 120px);overflow:auto;box-shadow:5px 5px 0 color-mix(in srgb,var(--mx-blue) 20%,transparent)}',
      '.bd-ans-text{margin-top:10px;font-family:var(--serif);font-size:16px;line-height:1.75;white-space:pre-wrap;word-break:break-word;color:var(--ink)}',
      '.bd-hl{color:inherit;border-radius:3px;padding:1px 0;cursor:pointer;transition:box-shadow .15s}',
      '.bd-hl-got{background:color-mix(in srgb,var(--mx-blue) 20%,transparent);box-shadow:inset 0 -2.5px 0 var(--mx-blue)}',
      '.bd-hl-partly{background:radial-gradient(circle,color-mix(in srgb,var(--mx-blue) 40%,transparent) 30%,transparent 34%) 0 0/5px 5px;box-shadow:inset 0 -2px 0 color-mix(in srgb,var(--mx-blue) 60%,transparent)}',
      '.bd-hl-wrong{background:color-mix(in srgb,var(--mx-orange) 25%,transparent);box-shadow:inset 0 -2.5px 0 var(--mx-orange)}',
      '.bd-hl-extra{background:none;cursor:default;text-decoration:underline dashed var(--muted);text-underline-offset:4px}',
      '.bd-hl-on{outline:2px solid var(--ink);outline-offset:1px}',
      /* self-mark */
      '.bd-selflist{display:flex;flex-direction:column;gap:10px}',
      '.bd-sc{border:2px solid var(--line-2);background:var(--surface);border-radius:12px;padding:10px 14px}',
      '.bd-sc-top{display:flex;align-items:center;gap:10px;min-height:34px}',
      '.bd-sc-cov{flex:1;height:16px;border-radius:4px;background:radial-gradient(circle,color-mix(in srgb,var(--ink) 25%,transparent) 1px,transparent 1.5px) 0 0/5px 5px}',
      '.bd-sc-head{font-family:var(--serif);font-size:17px;flex:1}',
      '.bd-sc .bd-def{margin:8px 0}',
      '.bd-sc-b{display:flex;flex-wrap:wrap;gap:8px}',
      '.bd-sc-got{border-color:var(--mx-blue)}.bd-sc-partly{border-color:var(--mx-blue);border-style:dashed}.bd-sc-missed{border-color:var(--mx-orange)}',
      '.bd-sc .bd-on{background:var(--ink);color:var(--paper)}',
      '.bd-sc .bd-st{font:700 11px/1 var(--sans);letter-spacing:.08em;text-transform:uppercase}',
      '.bd-self-h{margin-bottom:14px}',
      /* phone */
      '@media (max-width:760px){',
      '  .bd-desk{grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(0,1fr) auto;padding:0;gap:0}',
      '  .bd-side{display:none}',
      '  .bd-topclock{display:flex}',
      '  .bd-top-t{display:none}',
      '  .bd-sheet{border:0;border-radius:0;box-shadow:none}',
      '  .bd-sheet-h{padding:10px 14px 8px 40px}',
      '  .bd-sheet-k .mx-kicker:last-child{display:none}',
      '  .bd-q{font-size:21px;margin:4px 0 2px}.bd-inst{display:none}',
      '  .bd-ta{--bd-lh:30px;--bd-m:28px;font-size:17px;padding:4px 14px 20px 40px;min-height:120px;border-radius:0}',
      '  .bd-banner{margin:0 10px 8px}',
      '  .bd-phonebar{display:flex;align-items:center;gap:8px;padding:8px 10px;border-top:2px solid var(--ink);background:var(--surface)}',
      '  .bd-phonebar .bd-done{min-height:42px}',
      '  .bd-units{grid-template-columns:minmax(0,1fr)}',
      '  .bd-resume{flex-direction:column;align-items:stretch}.bd-resume-b{justify-content:flex-start}',
      '  .bd-time{padding:0 12px;flex:1 1 calc(50% - 10px)}',
      '  .bd-res-h{align-items:flex-start;gap:10px}.bd-stamp{width:92px;height:92px;margin-top:20px}.bd-stamp b{font-size:28px}.bd-stamp small{font-size:14px}',
      '  .bd-cols{grid-template-columns:minmax(0,1fr)}',
      '  .bd-tiles{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}',
      '  .bd-tile{padding:9px 10px 10px;min-height:100px}.bd-tile h4{font-size:15px}.bd-tile blockquote{font-size:13px}',
      '  .bd-answer{position:static;max-height:none}',
      '  .bd-res-btns .mx-btn{flex:1 1 auto;justify-content:center}',
      '  .bd-hero::after{width:110px;height:60px}',
      '}',
      '@media (prefers-reduced-motion: reduce){.bd-tile,.bd-r-ink,.bd-r-mis,.bd-st-ink{transition:none}.bd-ghost,.bd-up .bd-done{animation:none}.bd-tile{transform:none}}'
    ].join('\n'));
  }
  if (window.__mxTest) window.__bd = { open: openDump, cur: function () { return bd.cur; }, safe: bdSafe, find: function (t, q) { return bdFind(bdNormMap(t), q); }, hist: function () { return bd.hist; } };
