  /* ------------------------------------------------------------------
     U18. MASTERY CORE — one memory for every verified principle (owner, 24 Dec: "support my retention of information so
          that I never forget things ever again … make sure I've covered absolutely every principle"). MAIN edition only.
          PRINCIPLES = the verified lists Claude Code wrote into the owner's db: `bpcheck/lexicon-contract`,
          `bpcheck/lexicon-tort` (the Lexicon posters, 1:1) and `bpcheck/cs-criminal` (the criminal cheat-sheet checklist).
          Each principle item carries `h` (headword), `d` (definition, verified) and `a` (authorities) next to the old `t`.
          CONTENT is the owner's: never in this repo (tests use made-up lists).
          MEMORY = `mxmem/<list id>` {t: {itemId: [S, D, last, due, reps, lapses, lastGrade]}, at} — S = stability in days
          (FSRS-style: recall R = (1 + t / 9S)^-1, so an interval of S days ≈ 90% recall), D = difficulty 1-10.
          Every tool (Define it, Brain dump, Spot the issues, quizzes) grades principles through `mxGrade` only.
          EXAM-AWARE: a next review never lands after the day before that module's exam (`state.prefs.exams`), and in the
          last 3 days the queue puts the principles you'd most likely forget on the day first.
          DAYS = `mxmem/_days` {d: {"2026-12-24": [graded, right, ms]}} for the streak and the daily target.
          No db (offline copy, friends) → localStorage `lawRevisionApp.v1.mastery` (lists cached there too when seen).
     ------------------------------------------------------------------ */
  var MX_LISTS = [
    { id: 'lexicon-contract', module: 'contract', label: 'Contract', poster: 'lexicon-contract' },
    { id: 'lexicon-tort', module: 'tort', label: 'Tort', poster: 'lexicon-tort' },
    { id: 'cs-criminal', module: 'criminal', label: 'Criminal', poster: 'cs-criminal' }
  ];
  var MX_KEY = 'lawRevisionApp.v1.mastery';
  var MX_FIRST = [0.25, 1, 2.5, 6];            // stability (days) after a first answer: again / hard / good / easy
  var MX_D0 = [7.5, 6.2, 5, 3.5];               // first difficulty
  var MX_HARD = [0, 0.55, 1, 1.45];             // how much a pass grows stability
  var MX_RETRY_MS = 4 * 60 * 1000;              // "again" comes back in a few minutes
  var MX_SOLID = 0.9, MX_SHAKY = 0.7;           // exam-day recall bands
  var mx = { cfg: {}, cfgPend: false, on: false, lists: {}, items: [], byId: {}, mem: {}, days: {}, loaded: false, loading: null, subs: [], pend: {}, dayPend: false, timer: null, failed: 0 };

  function mxOn() { return EDITION !== 'friends'; }
  function mxCloud() { return store.mode === 'cloud' && !!claudeCaps.db; }
  function mxCss(id, css) {
    if (document.getElementById(id)) return;
    var s = document.createElement('style'); s.id = id; s.textContent = css; document.head.appendChild(s);
  }
  function mxDayKey(t) { var d = new Date(t || Date.now()); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function mxLocal() { try { return JSON.parse(localStorage.getItem(MX_KEY) || 'null') || {}; } catch (e) { return {}; } }
  function mxSaveLocal() {
    try { localStorage.setItem(MX_KEY, JSON.stringify({ mem: mx.mem, days: mx.days, lists: mx.lists, cfg: mx.cfg || {} })); } catch (e) { /* full / private */ }
  }

  /* ---------- principles ---------- */
  // Older list items only have t ("Headword: definition (authorities)"); new ones carry h / d / a.
  function mxSplit(p) {
    var t = String(p.t || ''), h = typeof p.h === 'string' ? p.h : '', d = typeof p.d === 'string' ? p.d : '', a = typeof p.a === 'string' ? p.a : '';
    if (!h || !d) {
      var m = /^(.{2,70}?)(?::\s| = )(.+)$/.exec(t);
      if (m) { h = h || m[1].trim(); d = d || m[2].trim(); } else { h = h || t.split(/[,;–(]/)[0].slice(0, 60).trim(); d = d || t; }
    }
    return { h: h, d: d, a: a };
  }
  // "Nail it down": the clearest, most atomic form of a tricky principle, written and verified online by Claude Code
  // {plain (one line), steps [elements in order], muddle (the usual confusion), eg (a made-up example), src [{t, u}]}.
  function mxAtom(x) {
    if (!x || typeof x !== 'object') return null;
    var str = function (v, n) { return typeof v === 'string' ? v.slice(0, n) : ''; };
    var steps = (Array.isArray(x.steps) ? x.steps : []).map(function (t) { return str(t, 260); }).filter(Boolean).slice(0, 10);
    var src = (Array.isArray(x.src) ? x.src : []).filter(function (r) { return r && /^https:\/\//.test(r.u || ''); }).map(function (r) { return { t: str(r.t, 160), u: str(r.u, 400) }; }).slice(0, 6);
    // Owner, 24 Dec: "the sources and textbook chapters i have uploaded … are what you are basing your knowledge on … other
    // verified sources … to expand on those". So `book` = where the owner's textbook says it [{t: "Textbook §4.3", q: short quote}]
    // and `more` = verified points BEYOND the textbook, shown separately and labelled as such.
    var book = (Array.isArray(x.book) ? x.book : []).filter(function (r) { return r && typeof r.t === 'string' && r.t; }).map(function (r) { return { t: str(r.t, 160), q: str(r.q, 400) }; }).slice(0, 4);
    var more = (Array.isArray(x.more) ? x.more : []).map(function (t) { return str(t, 300); }).filter(Boolean).slice(0, 5);
    var o = { plain: str(x.plain, 300), steps: steps, muddle: str(x.muddle, 400), eg: str(x.eg, 500), src: src, book: book, more: more };
    return o.plain || o.steps.length ? o : null;
  }
  // The textbook refs + the beyond-the-textbook points, for tools that draw the rest of the block themselves.
  function mxBookMoreHtml(x) {
    var h = '';
    if (x && x.book && x.book.length) h += '<div class="mx-atom-book"><b>Your textbook</b>' + x.book.map(function (r) { return '<div><span>' + esc(r.t) + '</span>' + (r.q ? ' \u2014 <q>' + esc(r.q) + '</q>' : '') + '</div>'; }).join('') + '</div>';
    if (x && x.more && x.more.length) h += '<div class="mx-atom-more"><b>Beyond your textbook</b> <small>(checked against the sources below)</small><ul>' + x.more.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul></div>';
    return h;
  }
  // One shared "Nail it down" block for every tool: textbook first, then what goes beyond it.
  function mxAtomHtml(x, opts) {
    if (!x) return '';
    opts = opts || {};
    var h = '<div class="mx-atom">' + (opts.noTitle ? '' : '<div class="mx-kicker">Nail it down</div>');
    if (x.plain) h += '<p class="mx-atom-plain"><b>In plain words.</b> ' + esc(x.plain) + '</p>';
    if (x.steps && x.steps.length) h += '<ol class="mx-atom-steps">' + x.steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>';
    if (x.muddle) h += '<p class="mx-atom-muddle"><b>Don\u2019t muddle.</b> ' + esc(x.muddle) + '</p>';
    if (x.eg) h += '<p class="mx-atom-eg"><b>Example.</b> ' + esc(x.eg) + '</p>';
    h += mxBookMoreHtml(x);
    if (x.src && x.src.length) h += '<div class="mx-atom-src">' + x.src.map(function (r) { return '<a href="' + esc(r.u) + '" target="_blank" rel="noopener noreferrer">' + esc(r.t || r.u) + '</a>'; }).join(' \u00b7 ') + '</div>';
    return h + '</div>';
  }
  function mxCleanList(raw, L) {
    if (!raw || !Array.isArray(raw.units)) return null;
    var units = raw.units.slice(0, 40).map(function (u, ui) {
      if (!u || !Array.isArray(u.p)) return null;
      var items = u.p.filter(function (p) { return p && typeof p.id === 'string' && /^[a-z0-9]{2,24}$/i.test(p.id) && typeof p.t === 'string'; }).map(function (p, i) {
        var s = mxSplit(p);
        return { id: p.id, list: L.id, module: L.module, unit: typeof u.n === 'number' ? u.n : ui + 1, unitTitle: String(u.title || '').slice(0, 160),
          order: i, head: s.h.slice(0, 120), def: s.d.slice(0, 700), auth: s.a.slice(0, 300), text: p.t.slice(0, 900),
          x: mxAtom(p.x),
          cases: (Array.isArray(u.c) ? u.c : []).map(function (c) { return c && c.name ? String(c.name).slice(0, 160) : ''; }).filter(Boolean) };
      });
      return { n: typeof u.n === 'number' ? u.n : ui + 1, title: String(u.title || '').slice(0, 160), items: items };
    }).filter(Boolean);
    return units.length ? { id: L.id, module: L.module, label: L.label, poster: L.poster, title: String(raw.title || L.label), units: units } : null;
  }
  function mxIndex() {
    mx.items = []; mx.byId = {};
    MX_LISTS.forEach(function (L) {
      var l = mx.lists[L.id]; if (!l) return;
      l.units.forEach(function (u) { u.items.forEach(function (it) { mx.items.push(it); mx.byId[it.id] = it; }); });
    });
  }
  function mxMemFrom(raw) {
    var out = {}, t = raw && raw.t && typeof raw.t === 'object' ? raw.t : {};
    Object.keys(t).forEach(function (k) {
      var a = t[k]; if (!Array.isArray(a) || !/^[a-z0-9]{2,24}$/i.test(k)) return;
      var n = function (i, lo, hi, def) { var v = +a[i]; return isFinite(v) ? Math.min(hi, Math.max(lo, v)) : def; };
      out[k] = [n(0, 0.05, 3650, 0.25), n(1, 1, 10, 5), n(2, 0, 9e15, 0), n(3, 0, 9e15, 0), Math.round(n(4, 0, 1e5, 0)), Math.round(n(5, 0, 1e5, 0)), Math.round(n(6, 0, 4, 0))];
    });
    return out;
  }
  // Loads the lists and the memory once (later calls get the same promise). Resolves with the items.
  function mxLoad(force) {
    if (!mxOn()) return Promise.resolve([]);
    if (mx.loading && !force) return mx.loading;
    var local = mxLocal();
    if (!mx.loaded) { mx.mem = local.mem && typeof local.mem === 'object' ? local.mem : {}; mx.days = local.days && typeof local.days === 'object' ? local.days : {}; mx.cfg = local.cfg && typeof local.cfg === 'object' ? local.cfg : {}; }
    if (!mxCloud()) {
      MX_LISTS.forEach(function (L) { var c = local.lists && mxCleanList(local.lists[L.id], L); if (c) mx.lists[L.id] = c; });
      Object.keys(mx.mem).forEach(function (k) { mx.mem[k] = mxMemFrom({ t: mx.mem[k] }); });
      mxIndex(); mx.loaded = true; mx.on = mx.items.length > 0;
      mxEmit('load'); return Promise.resolve(mx.items);   // not kept: the cloud may start later and must still load
    }
    var db = claudeCaps.db;
    mx.loading = Promise.all(MX_LISTS.map(function (L) {
      return Promise.all([
        db.collection('bpcheck').doc(L.id).get().then(function (s) { return s && s.exists ? s.data() : null; }, function () { return null; }),
        db.collection('mxmem').doc(L.id).get().then(function (s) { return s && s.exists ? s.data() : null; }, function () { return null; })
      ]).then(function (r) {
        var c = mxCleanList(r[0], L); if (c) mx.lists[L.id] = c;
        mx.mem[L.id] = mxMemFrom(r[1]);
      });
    }).concat([db.collection('mxmem').doc('_days').get().then(function (s) {
      var d = s && s.exists ? s.data() : null; mx.days = d && d.d && typeof d.d === 'object' ? d.d : {}; mx.cfg = d && d.cfg && typeof d.cfg === 'object' ? { min: +d.cfg.min || 30, nudge: mxCleanNudge(d.cfg.nudge) } : (mx.cfg || {});
    }, function () { /* no streak yet */ })])).then(function () {
      mxIndex(); mx.loaded = true; mx.on = mx.items.length > 0; mxEmit('load'); return mx.items;
    });
    return mx.loading;
  }
  function mxSubscribe(fn) { mx.subs.push(fn); return function () { mx.subs = mx.subs.filter(function (f) { return f !== fn; }); }; }
  function mxEmit(why, data) { mx.subs.slice().forEach(function (f) { try { f(why, data); } catch (e) { /* a broken view never stops the others */ } }); }

  /* ---------- the memory model ---------- */
  function mxMemOf(it) { var l = mx.mem[it.list] || (mx.mem[it.list] = {}); return l[it.id] || null; }
  function mxRecall(m, at) {
    if (!m) return 0;
    var t = Math.max(0, ((at || Date.now()) - m[2]) / DAY);
    return Math.pow(1 + t / (9 * m[0]), -1);
  }
  function mxExamAt(module) {
    var d = state.prefs && state.prefs.exams && state.prefs.exams[module];
    if (!d || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return null;
    return new Date(d + 'T09:30:00').getTime();
  }
  function mxDaysLeft(module, now) {
    var t = mxExamAt(module); if (t === null) return null;
    var a = new Date(now || Date.now()); a.setHours(0, 0, 0, 0);
    return Math.round((new Date(t).setHours(0, 0, 0, 0) - a.getTime()) / DAY);
  }
  // Grade 1 again, 2 hard, 3 good, 4 easy. Returns the new memory.
  function mxSchedule(m, g, now, module) {
    g = Math.max(1, Math.min(4, Math.round(g))); now = now || Date.now();
    var S, D, reps, lapses;
    if (!m) { S = MX_FIRST[g - 1]; D = MX_D0[g - 1]; reps = 1; lapses = g === 1 ? 1 : 0; }
    else {
      var R = mxRecall(m, now); S = m[0]; D = m[1]; reps = m[4] + 1; lapses = m[5];
      if (g === 1) { lapses++; S = Math.max(0.1, Math.min(S * 0.45, 0.6 * Math.pow(S, 0.6) * Math.exp(0.6 * (1 - R)))); D = Math.min(10, D + 1.2); }
      else {
        D = Math.min(10, Math.max(1, D + [0, 0.5, -0.1, -0.7][g - 1]));
        var grow = Math.exp(1.25) * ((11 - D) / 10) * Math.pow(S, -0.18) * (Math.exp(2.2 * (1 - R)) - 1) * MX_HARD[g - 1];
        S = Math.min(3650, S * (1 + Math.max(g === 2 ? 0.05 : 0.15, grow)));
      }
    }
    var ivl = g === 1 ? MX_RETRY_MS : S * DAY;
    var due = now + ivl;
    var ex = module ? mxExamAt(module) : null;
    if (ex && ex > now) {
      var cap = new Date(ex - DAY); cap.setHours(8, 0, 0, 0);   // the morning before the exam at the latest
      if (g > 1 && due > cap.getTime()) due = Math.max(now + 3 * 3600 * 1000, Math.min(due, cap.getTime()));
    }
    return [S, D, now, due, reps, lapses, g];
  }
  // The one way any tool records how well a principle was known. src: 'drill' | 'dump' | 'spot' | 'quiz' | 'run'.
  function mxGrade(id, g, src) {
    var it = mx.byId[id]; if (!it) return null;
    var l = mx.mem[it.list] || (mx.mem[it.list] = {});
    var m = mxSchedule(l[id], g, Date.now(), it.module);
    try {
      if (typeof wkAdd === 'function') wkAdd('t:' + String(src || 'other').replace(/[^a-z]/g, '').slice(0, 12), g >= 3);
      if (g <= 2 && typeof cardSlip === 'function') mxCards(it).forEach(function (e) { cardSlip(e.id); });   // quizzes test it more
    } catch (e) { /* tracking never blocks a grade */ }
    l[id] = m;
    var k = mxDayKey(), d = mx.days[k] || (mx.days[k] = [0, 0, 0]);
    d[0]++; if (g >= 3) d[1]++;
    mx.pend[it.list] = mx.pend[it.list] || {}; mx.pend[it.list][id] = m; mx.dayPend = true;
    mxQueueSave();
    mxEmit('grade', { id: id, g: g, src: src || '' });
    return m;
  }
  // Time spent (ms) on mastery work today, for the daily target.
  function mxAddTime(ms) {
    if (!(ms > 0)) return;
    var k = mxDayKey(), d = mx.days[k] || (mx.days[k] = [0, 0, 0]);
    d[2] += Math.min(ms, 30 * 60 * 1000); mx.dayPend = true; mxQueueSave();
  }
  function mxQueueSave() { clearTimeout(mx.timer); mx.timer = setTimeout(mxFlush, 900); }
  function mxFlush() {
    clearTimeout(mx.timer); mx.timer = null;
    if (!mxCloud()) { mx.pend = {}; mx.dayPend = false; mxSaveLocal(); return Promise.resolve(true); }
    var db = claudeCaps.db, jobs = [];
    Object.keys(mx.pend).forEach(function (lid) {
      var t = mx.pend[lid]; delete mx.pend[lid];
      var ref = db.collection('mxmem').doc(lid), body = { t: t, at: Date.now() };
      jobs.push(ref.update(body).then(null, function () {
        // first save for this list: create it with everything we hold (never drops other items)
        return ref.set({ t: mx.mem[lid] || t, at: Date.now() });
      }).then(null, function () { mx.pend[lid] = Object.assign(t, mx.pend[lid] || {}); throw 0; }));
    });
    if (mx.dayPend) {
      mx.dayPend = false;
      var k = mxDayKey(), dref = db.collection('mxmem').doc('_days'), dd = {}; dd[k] = mx.days[k];
      var up = { d: dd }; if (mx.cfgPend) { up.cfg = mx.cfg; mx.cfgPend = false; }
      jobs.push(dref.update(up).then(null, function () { return dref.set({ d: mx.days, cfg: mx.cfg || {} }); }).then(null, function () { mx.dayPend = true; throw 0; }));
    }
    mxSaveLocal();
    return Promise.all(jobs).then(function () { mx.failed = 0; return true; }, function () {
      mx.failed++; setTimeout(mxQueueSave, Math.min(30000, 2000 * mx.failed)); return false;
    });
  }

  /* ---------- views onto the memory ---------- */
  function mxItems(module, unit) {
    return mx.items.filter(function (it) { return (!module || module === 'all' || it.module === module) && (!unit || it.unit === unit); });
  }
  // Band of a principle judged at a moment (default: the morning of its exam, else now): new | weak | shaky | solid.
  function mxBand(it, at) {
    var m = mxMemOf(it); if (!m) return 'new';
    var r = mxRecall(m, at || mxExamAt(it.module) || Date.now());
    return r >= MX_SOLID ? 'solid' : r >= MX_SHAKY ? 'shaky' : 'weak';
  }
  // LOW-PRIORITY UNITS (owner, 24 Dec: tort Unit 1 "is more of a general broad introduction … not necessarily as important … as the
  // other units (starting with unit 2 for negligence)"): new principles from these come only after every other unit of the module has
  // been started, they don't set the pace, and they don't count in a module's readiness (a unit's own readiness still shows).
  var MX_LOW = { tort: { 1: true } };
  function mxLow(it) { return !!(it && MX_LOW[it.module] && MX_LOW[it.module][it.unit]); }
  // MODULE FOCUS (owner, 24 Dec: "is it sensible to be testing me on tort and contract at the same time"): modules whose exams are
  // close together (tort 5 Jan, contract 6 Jan) are learnt side by side, since a module finished first would be half-forgotten by its
  // exam; a module whose exam is more than MX_GAP days after another one still to come (criminal, 12 Jan) gets no NEW principles until
  // that exam has passed (anything already started keeps its reviews). Without exam dates nothing is held back.
  var MX_GAP = 3;
  function mxHeld(module, now) {
    var ex = mxExamAt(module); if (!ex) return false; now = now || Date.now();
    return mxModules().some(function (m) { var e = mxExamAt(m); return m !== module && e && e > now - DAY / 2 && e < ex - MX_GAP * DAY; });
  }
  function mxReadiness(module, unit) {
    var list = mxItems(module, unit).filter(function (it) { return unit || !mxLow(it); }), out = { n: list.length, seen: 0, solid: 0, shaky: 0, weak: 0, fresh: 0, now: 0, exam: 0, score: 0 };
    list.forEach(function (it) {
      var m = mxMemOf(it), b = mxBand(it);
      if (m) out.seen++;
      out[b === 'new' ? 'fresh' : b]++;
      out.now += mxRecall(m, Date.now()); out.exam += mxRecall(m, mxExamAt(it.module) || Date.now());
    });
    if (list.length) { out.now = out.now / list.length; out.exam = out.exam / list.length; out.score = Math.round(out.exam * 100); }
    return out;
  }
  // How many new principles a day to meet everything at least twice before the exam (spread over the days left, minus 1).
  function mxNewPerDay(module) {
    var all = mxItems(module).filter(function (it) { return !mxMemOf(it); }), core = all.filter(function (it) { return !mxLow(it); });
    var left = mxDaysLeft(module), fresh = (core.length ? core : all).length;
    if (!fresh) return 0;
    if (left === null || left < 0) return Math.min(fresh, 20);
    return Math.min(fresh, Math.max(8, Math.ceil(fresh / Math.max(1, left - 1))));
  }
  function mxNewToday(module) {
    var sod = new Date(); sod.setHours(0, 0, 0, 0); var s = sod.getTime(), n = 0;
    mxItems(module).forEach(function (it) { var m = mxMemOf(it); if (m && m[4] && m[2] >= s && m[4] === 1) n++; });
    return n;
  }
  // The study queue: due first (most at risk on exam day first), then new principles in poster order.
  // opts: {module, unit, n, newOnly, dueOnly, weakest}
  function mxQueue(opts) {
    opts = opts || {}; var now = Date.now(), n = opts.n || 20;
    if (opts.today) return mxDayPlan(now).set.filter(function (it) { return !opts.module || opts.module === 'all' || it.module === opts.module; }).slice(0, n);
    var list = mxItems(opts.module, opts.unit), due = [], fresh = [];
    list.forEach(function (it) { var m = mxMemOf(it); if (!m) fresh.push(it); else if (m[3] <= now) due.push(it); });
    var risk = function (it) { return mxRecall(mxMemOf(it), mxExamAt(it.module) || now); };
    if (opts.weakest) {
      var seen = list.filter(function (it) { return mxMemOf(it); }).sort(function (a, b) { return risk(a) - risk(b); });
      return seen.slice(0, n);
    }
    due.sort(function (a, b) { return risk(a) - risk(b); });
    fresh.sort(function (a, b) { return (a.module < b.module ? -1 : a.module > b.module ? 1 : 0) || a.unit - b.unit || a.order - b.order; });
    if (opts.newOnly) return fresh.slice(0, n);
    if (opts.dueOnly) return due.slice(0, n);
    var room = Math.max(0, n - due.length), allow = opts.unit ? fresh.length : Math.max(0, (opts.module && opts.module !== 'all' ? mxNewPerDay(opts.module) - mxNewToday(opts.module) : 12));
    return due.slice(0, n).concat(fresh.slice(0, Math.min(room, allow)));
  }
  /* ---------- the day's set: a FIXED size, never a pile-up (owner, 24 Dec: the old Review "kept building up … 140 things to
     review in one day which is just stupid and impractical"). The owner picks minutes a day (`mx.cfg.min`, default 30;
     ~30 s a principle). Today's set = the reviews most at risk on exam day + the new principles needed to cover every
     module before its exam, cut to the budget. Anything that doesn't fit simply waits (it is not shown as a backlog) and
     the most at-risk always comes first, so a missed day never doubles the next one. The set's size is fixed the first time
     it is worked out each day (`mx.days[day][3]`). `behind` says honestly when the budget can't cover everything in time. */
  var MX_SECS = 30;
  function mxBudget() { var m = mx.cfg && +mx.cfg.min; return Math.max(5, Math.round((m >= 1 && m <= 180 ? m : 30) * 60 / MX_SECS)); }
  function mxSetMinutes(min) {
    mx.cfg = mx.cfg || {}; mx.cfg.min = Math.max(10, Math.min(180, Math.round(+min || 30)));
    var k = mxDayKey(), d = mx.days[k]; if (d) d[3] = 0;            // re-size today's set
    mx.cfgPend = true; mx.dayPend = true; mxQueueSave(); mxEmit('cfg');
  }
  function mxUrgency(it, now) {
    var ex = mxExamAt(it.module), left = ex && ex > now ? (ex - now) / DAY : 60;
    return mxRecall(mxMemOf(it), ex && ex > now ? ex : now) - 1 / (1 + left) - (mxNudged(it, now) ? 0.3 : 0);   // lower = more urgent
  }
  // SLIPS ELSEWHERE (owner, 25 Dec: "subtly give me more of the … questions I'm getting wrong"): a wrong SBAQ answer on a card
  // brings the principles behind that card (matched by their authorities, `mxCards`) into the next daily set, even if not yet due,
  // or, if not met yet, to the front of the new ones. cfg.nudge {id: ms}; a nudge counts until the principle is next graded (≤14 days).
  var MX_NUDGE_DAYS = 14;
  function mxCleanNudge(n) {
    var out = {}, now = Date.now(); if (!n || typeof n !== 'object') return out;
    Object.keys(n).forEach(function (k) { var t = +n[k]; if (/^[a-z0-9]{2,24}$/i.test(k) && t > now - MX_NUDGE_DAYS * DAY) out[k] = t; });
    return out;
  }
  function mxNudged(it, now) {
    var t = mx.cfg && mx.cfg.nudge && mx.cfg.nudge[it.id]; now = now || Date.now();
    if (!t || now - t > MX_NUDGE_DAYS * DAY) return false;
    var m = mxMemOf(it); return !m || t > m[2];
  }
  var mxCardIx = null;
  function mxCardIndex() {
    var key = mx.items.length + ':' + state.entries.length;
    if (mxCardIx && mxCardIx.key === key) return mxCardIx.map;
    var map = {}; mx.items.forEach(function (it) { mxCards(it).forEach(function (e) { (map[e.id] = map[e.id] || []).push(it.id); }); });
    mxCardIx = { key: key, map: map }; return map;
  }
  function mxSlipCards(ids) {
    if (!mxOn() || !mx.items.length || !ids || !ids.length) return;
    var map = mxCardIndex(), now = Date.now(), n = 0;
    mx.cfg = mx.cfg || {}; var nu = mx.cfg.nudge = mx.cfg.nudge || {};
    ids.forEach(function (cid) { (map[cid] || []).forEach(function (pid) { nu[pid] = now; n++; }); });
    if (n) { mx.cfgPend = true; mx.dayPend = true; mxQueueSave(); mxEmit('nudge'); }
  }
  function mxDayPlan(now) {
    now = now || Date.now();
    var eod = new Date(now); eod.setHours(23, 59, 59, 999);
    var mods = mxModules().filter(function (m) { var ex = mxExamAt(m); return !ex || ex > now - DAY / 2; });
    var due = [], fresh = [], need = 0;
    mods.forEach(function (m) {
      mxItems(m).forEach(function (it) { var mm = mxMemOf(it); if (mm && (mm[3] <= eod.getTime() || mxNudged(it, now))) due.push(it); });
      if (mxHeld(m, now)) return;
      var n = Math.max(0, mxNewPerDay(m) - mxNewToday(m)); need += n;
      fresh = fresh.concat(mxItems(m).filter(function (it) { return !mxMemOf(it); }).sort(function (a, b) { return mxNudged(b, now) - mxNudged(a, now) || mxLow(a) - mxLow(b) || a.unit - b.unit || a.order - b.order; }).slice(0, n));
    });
    due.sort(function (a, b) { return mxUrgency(a, now) - mxUrgency(b, now); });
    // the day's new ones alternate between the modules being learnt (a little of each, rather than all tort then all contract)
    var byMod = {}; fresh.forEach(function (it) { (byMod[it.module] = byMod[it.module] || []).push(it); });
    var order = Object.keys(byMod).sort(function (a, b) { return (mxExamAt(a) || 9e15) - (mxExamAt(b) || 9e15); }), mixed = [];
    for (var r = 0; mixed.length < fresh.length; r++) order.forEach(function (m) { if (byMod[m][r]) mixed.push(byMod[m][r]); });
    fresh = mixed;
    var B = mxBudget(), k = mxDayKey(now), d = mx.days[k] || [0, 0, 0, 0], done = d[0];
    var size = d[3] > 0 ? d[3] : Math.min(B, done + due.length + fresh.length);
    if (!(d[3] > 0) && size > 0) { d[3] = size; mx.days[k] = d; mx.dayPend = true; mxQueueSave(); }
    var room = Math.max(0, size - done);
    var newRoom = Math.min(fresh.length, Math.max(Math.ceil(room * 0.4), room - due.length));
    var revRoom = Math.max(0, room - newRoom);
    var set = due.slice(0, revRoom).concat(fresh.slice(0, newRoom));
    if (set.length < room) set = set.concat(due.slice(revRoom, revRoom + room - set.length));
    var totalNew = 0; mods.forEach(function (m) { totalNew += mxItems(m).filter(function (it) { return !mxMemOf(it) && !mxLow(it); }).length; });
    return { set: set, size: size, done: Math.min(done, size), left: set.length, budget: B, minutes: Math.round(set.length * MX_SECS / 60),
      waiting: Math.max(0, due.length - set.filter(function (it) { return mxMemOf(it); }).length), behind: need > B * 0.6, totalNew: totalNew };
  }
  function mxDueCount(module) { var now = Date.now(); return mxItems(module).filter(function (it) { var m = mxMemOf(it); return m && m[3] <= now; }).length; }
  function mxStreak() {
    var n = 0, d = new Date(); d.setHours(12, 0, 0, 0);
    if (!(mx.days[mxDayKey(d)] || [0])[0]) d.setDate(d.getDate() - 1);     // today not started yet: the streak still counts
    while ((mx.days[mxDayKey(d)] || [0])[0] > 0) { n++; d.setDate(d.getDate() - 1); }
    return n;
  }
  function mxToday() { return mx.days[mxDayKey()] || [0, 0, 0]; }
  // Cards in the owner's library that an item's authorities name (to open them from a principle).
  function mxNorm(s) { return String(s || '').toLowerCase().replace(/[’']/g, "'").replace(/\[[^\]]*\]|\([^)]*\)/g, ' ').replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim(); }
  function mxCards(it) {
    var names = String(it.auth || '').split(/;\s*/).map(mxNorm).filter(function (x) { return x.length > 2; });
    if (!names.length) return [];
    return state.entries.filter(function (e) {
      if (modId(e.module) !== it.module) return false;
      var n = mxNorm(e.name); if (!n) return false;
      return names.some(function (a) { return n === a || n.indexOf(a) === 0 || (a.length > 5 && n.indexOf(a) >= 0) || (n.length > 5 && a.indexOf(n) === 0); });
    }).slice(0, 6);
  }
  function mxLabel(module) { var L = MX_LISTS.filter(function (x) { return x.module === module; })[0]; return L ? L.label : (MODULE_LABEL[module] || module); }
  function mxModules() { return MX_LISTS.filter(function (L) { return mx.lists[L.id]; }).map(function (L) { return L.module; }); }
  window.addEventListener('pagehide', function () { if (mx.timer) mxFlush(); });
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden' && mx.timer) mxFlush(); });

  /* ---------- shared look for the Run-in suite (Run-in, Define it, Brain dump, Spot the issues) ----------
     Two-ink "riso" language of the owner's printed sheets: blue ink + orange ink on the page's own paper (works in dark mode
     through the app's --paper / --surface / --ink). Memory bands are ink density: solid = full blue, shaky = blue halftone,
     weak = orange, new = a pencil outline. Module accents come from the Lexicon posters. */
  var MX_MOD_COLOR = { contract: '#2948b8', tort: '#1d7a4c', criminal: '#b0284f' };
  function mxBaseCss() {
    mxCss('mxBaseCss', [
      ':root{--mx-blue:#0b6fb8;--mx-orange:#ff6b1a;--mx-solid:#0b6fb8;--mx-shaky:#0b6fb8;--mx-weak:#ff6b1a;--mx-new:#b9b4a8;--mx-r:14px}',
      ':root[data-theme="dark"]{--mx-blue:#4aa3ff;--mx-solid:#4aa3ff;--mx-shaky:#4aa3ff;--mx-new:#545866}',
      '@media (prefers-color-scheme: dark){:root:not([data-theme="light"]){--mx-blue:#4aa3ff;--mx-solid:#4aa3ff;--mx-shaky:#4aa3ff;--mx-new:#545866}}',
      'body.mx-open{overflow:hidden}',
      'body.mx-open .toast-stack{z-index:3100}',
      'body.mx-open .modal{z-index:2600}body.mx-open .modal.stacked{z-index:2610}body.mx-open .modal.top{z-index:2620}body.mx-open .modal.front{z-index:2630}',
      '.mx-stage{position:fixed;inset:0;z-index:1500;background:var(--paper);color:var(--ink);display:flex;flex-direction:column;font-family:var(--sans);',
      '  animation:mxIn .22s ease both;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}',
      '.mx-stage.mx-over{z-index:1510}',
      '@keyframes mxIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}',
      '@media (prefers-reduced-motion: reduce){.mx-stage{animation:none}}',
      '.mx-top{display:flex;align-items:center;gap:10px;padding:10px 16px;border-bottom:2px solid var(--ink);background:var(--surface);flex:none;min-height:56px}',
      '.mx-top h2{font-family:var(--serif);font-size:20px;letter-spacing:-.01em;margin:0;display:flex;align-items:baseline;gap:8px;min-width:0}',
      '.mx-top h2 small{font-family:var(--sans);font-size:12px;font-weight:600;color:var(--muted);letter-spacing:.06em;text-transform:uppercase;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.mx-top .mx-sp{flex:1}',
      '.mx-body{flex:1;overflow:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain}',
      '.mx-wrap{max-width:1180px;margin:0 auto;padding:18px 18px 60px}',
      '.mx-btn{font:600 14px/1 var(--sans);border:2px solid var(--ink);background:var(--surface);color:var(--ink);border-radius:999px;padding:9px 16px;cursor:pointer;',
      '  display:inline-flex;align-items:center;gap:6px;min-height:40px;transition:transform .08s ease,box-shadow .12s ease}',
      '.mx-btn:hover{box-shadow:3px 3px 0 var(--ink);transform:translate(-1px,-1px)}',
      '.mx-btn:active{box-shadow:none;transform:none}',
      '.mx-btn[disabled]{opacity:.45;cursor:default;box-shadow:none;transform:none}',
      '.mx-btn.mx-go{background:var(--mx-blue);border-color:var(--mx-blue);color:#fff}',
      '.mx-btn.mx-hot{background:var(--mx-orange);border-color:var(--mx-orange);color:#fff}',
      '.mx-btn.mx-ghost{border-color:transparent;background:transparent}',
      '.mx-btn.mx-ghost:hover{box-shadow:none;background:var(--hover)}',
      '.mx-btn.mx-sm{min-height:32px;padding:6px 12px;font-size:13px}',
      '.mx-chip{display:inline-flex;align-items:center;gap:5px;font:600 12px/1 var(--sans);padding:5px 9px;border-radius:999px;border:1.5px solid var(--line-2);color:var(--ink-2);background:var(--surface)}',
      '.mx-kicker{font:700 11px/1.2 var(--sans);letter-spacing:.12em;text-transform:uppercase;color:var(--muted)}',
      '.mx-ink{font-family:var(--serif);font-weight:700;letter-spacing:-.02em;color:var(--ink);text-shadow:1.5px 1px 0 color-mix(in srgb,var(--mx-orange) 55%,transparent)}',
      '.mx-card{background:var(--surface);border:2px solid var(--ink);border-radius:var(--mx-r);box-shadow:5px 5px 0 color-mix(in srgb,var(--mx-blue) 30%,transparent)}',
      /* band swatches: use class mx-b-<band> on any element with a background */
      '.mx-b-solid{background:var(--mx-solid);color:#fff}',
      '.mx-b-shaky{background:radial-gradient(circle,var(--mx-shaky) 38%,transparent 41%) 0 0/5px 5px,color-mix(in srgb,var(--mx-shaky) 14%,var(--surface));color:var(--ink)}',
      '.mx-b-weak{background:color-mix(in srgb,var(--mx-weak) 88%,#000 0%);color:#fff}',
      '.mx-b-new{background:var(--surface);color:var(--muted);box-shadow:inset 0 0 0 1.5px var(--mx-new)}',
      '.mx-atom{border:2px solid var(--mx-ink,#1c1b22);border-radius:12px;padding:14px 16px;margin:12px 0;background:var(--panel,#fff);font:15px/1.5 var(--sans)}',
      '.mx-atom p{margin:6px 0}.mx-atom b{font-weight:700}',
      '.mx-atom-steps{margin:8px 0;padding-left:1.6em}.mx-atom-steps li{margin:4px 0;padding-left:2px}.mx-atom-steps li::marker{font-weight:800;color:var(--mx-blue)}',
      '.mx-atom-muddle{border-left:4px solid var(--mx-orange);padding:6px 10px;background:color-mix(in srgb,var(--mx-orange) 9%,transparent);border-radius:0 8px 8px 0}',
      '.mx-atom-book{margin-top:10px;padding:8px 10px;border:1.5px solid var(--mx-blue);border-radius:8px;font-size:13.5px}.mx-atom-book>b{display:block;color:var(--mx-blue);font-size:11px;letter-spacing:.08em;text-transform:uppercase;margin-bottom:3px}.mx-atom-book span{font-weight:700}.mx-atom-book q{font-family:var(--serif);font-style:italic}',
      '.mx-atom-more{margin-top:10px;padding:8px 10px;border:1.5px dashed var(--mx-orange);border-radius:8px;font-size:13.5px}.mx-atom-more>b{color:#c2410c;font-size:11px;letter-spacing:.08em;text-transform:uppercase}.mx-atom-more small{color:var(--ink-2)}.mx-atom-more ul{margin:4px 0 0;padding-left:1.2em}',
      '.mx-atom-src{margin-top:8px;font-size:12.5px}.mx-atom-src a{color:var(--mx-blue)}',
      '.mx-legend{display:flex;flex-wrap:wrap;gap:12px;font:600 12px/1 var(--sans);color:var(--ink-2)}',
      '.mx-legend i{display:inline-block;width:14px;height:14px;border-radius:4px;vertical-align:-3px;margin-right:5px}',
      '.mx-bar{height:8px;border-radius:99px;background:var(--track);overflow:hidden;display:flex}',
      '.mx-bar>span{display:block;height:100%}',
      '.mx-busy{display:inline-block;width:16px;height:16px;border:2.5px solid currentColor;border-right-color:transparent;border-radius:50%;animation:mxSpin .8s linear infinite;vertical-align:-3px}',
      '@keyframes mxSpin{to{transform:rotate(360deg)}}',
      '@media (max-width:640px){.mx-top{padding:8px 10px;gap:6px}.mx-top h2{font-size:17px}.mx-wrap{padding:12px 12px 50px}.mx-btn{padding:8px 13px}}'
    ].join('\n'));
  }
  // A full-screen stage with the suite's header. opts: {title, sub, back: 'label' (shows "◀ label"), onClose, over (stacks above
  // another stage)}. Returns {el, body, top, close}. Esc closes the top-most stage (unless an app window is open over it).
  var mxStages = [];
  function mxStage(id, opts) {
    mxBaseCss(); opts = opts || {};
    var old = document.getElementById(id); if (old) mxStageClose(id, true);
    var el = document.createElement('div');
    el.className = 'mx-stage' + (opts.over || mxStages.length ? ' mx-over' : ''); el.id = id;
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', opts.title || '');
    el.innerHTML = '<header class="mx-top"><button type="button" class="mx-btn mx-ghost mx-sm" data-mx-close>' + (opts.back ? '◀ ' + esc(opts.back) : '✕ Close') + '</button>' +
      '<h2>' + esc(opts.title || '') + (opts.sub ? ' <small>' + esc(opts.sub) + '</small>' : '') + '</h2><span class="mx-sp"></span><div class="mx-tools"></div></header>' +
      '<div class="mx-body"></div>';
    document.body.appendChild(el);
    var rec = { id: id, el: el, body: el.querySelector('.mx-body'), top: el.querySelector('.mx-tools'), onClose: opts.onClose, close: function () { mxStageClose(id); } };
    mxStages.push(rec);
    document.body.classList.add('mx-open');
    el.querySelector('[data-mx-close]').addEventListener('click', function () { mxStageClose(id); });
    return rec;
  }
  function mxStageClose(id, quiet) {
    var i = -1; mxStages.forEach(function (s, k) { if (s.id === id) i = k; });
    if (i < 0) return;
    var rec = mxStages.splice(i, 1)[0];
    if (rec.el.parentNode) rec.el.parentNode.removeChild(rec.el);
    if (!mxStages.length) document.body.classList.remove('mx-open');
    if (!quiet && rec.onClose) { try { rec.onClose(); } catch (e) { /* ignore */ } }
    if (mx.timer) mxFlush();
  }
  function mxTopStage() { return mxStages[mxStages.length - 1] || null; }
  document.addEventListener('keydown', function (ev) {
    if (ev.key !== 'Escape' || !mxStages.length) return;
    if (typeof topModal === 'function' && topModal()) return;          // an app window over the stage closes first
    if (ev.defaultPrevented) return;
    ev.preventDefault(); mxStageClose(mxTopStage().id);
  });
  // Ask Claude for JSON (null when Claude isn't available here). Tools must never show law that didn't come from the lists/cards.
  function mxAsk(prompt, opts) {
    if (!claudeCaps.sample || !claudeCaps.sample.json) return Promise.reject({ code: 'no_claude', message: 'Claude is only available when the app is opened in claude.ai.' });
    return claudeCaps.sample.json(prompt, Object.assign({ cache: false }, opts || {}));
  }
  if (window.__mxTest) window.__mx = { mx: mx, load: mxLoad, grade: mxGrade, schedule: mxSchedule, recall: mxRecall, readiness: mxReadiness, queue: mxQueue, band: mxBand,
    state: function () { return state; }, streak: mxStreak, today: mxToday, flush: mxFlush, cards: mxCards, newPerDay: mxNewPerDay, daysLeft: mxDaysLeft, exam: mxExamAt, items: mxItems, dueCount: mxDueCount, addTime: mxAddTime, dayPlan: mxDayPlan, low: mxLow, held: mxHeld, slip: mxSlipCards, nudged: mxNudged, cardIndex: mxCardIndex, setMinutes: mxSetMinutes, budget: mxBudget, atomHtml: mxAtomHtml, atom: mxAtom, stage: mxStage, closeStage: mxStageClose, stages: function () { return mxStages.map(function (x) { return x.id; }); } };
