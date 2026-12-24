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
  var mx = { on: false, lists: {}, items: [], byId: {}, mem: {}, days: {}, loaded: false, loading: null, subs: [], pend: {}, dayPend: false, timer: null, failed: 0 };

  function mxOn() { return EDITION !== 'friends'; }
  function mxCloud() { return store.mode === 'cloud' && !!claudeCaps.db; }
  function mxCss(id, css) {
    if (document.getElementById(id)) return;
    var s = document.createElement('style'); s.id = id; s.textContent = css; document.head.appendChild(s);
  }
  function mxDayKey(t) { var d = new Date(t || Date.now()); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function mxLocal() { try { return JSON.parse(localStorage.getItem(MX_KEY) || 'null') || {}; } catch (e) { return {}; } }
  function mxSaveLocal() {
    try { localStorage.setItem(MX_KEY, JSON.stringify({ mem: mx.mem, days: mx.days, lists: mx.lists })); } catch (e) { /* full / private */ }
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
  function mxCleanList(raw, L) {
    if (!raw || !Array.isArray(raw.units)) return null;
    var units = raw.units.slice(0, 40).map(function (u, ui) {
      if (!u || !Array.isArray(u.p)) return null;
      var items = u.p.filter(function (p) { return p && typeof p.id === 'string' && /^[a-z0-9]{2,24}$/i.test(p.id) && typeof p.t === 'string'; }).map(function (p, i) {
        var s = mxSplit(p);
        return { id: p.id, list: L.id, module: L.module, unit: typeof u.n === 'number' ? u.n : ui + 1, unitTitle: String(u.title || '').slice(0, 160),
          order: i, head: s.h.slice(0, 120), def: s.d.slice(0, 700), auth: s.a.slice(0, 300), text: p.t.slice(0, 900),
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
    if (!mx.loaded) { mx.mem = local.mem && typeof local.mem === 'object' ? local.mem : {}; mx.days = local.days && typeof local.days === 'object' ? local.days : {}; }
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
      var d = s && s.exists ? s.data() : null; mx.days = d && d.d && typeof d.d === 'object' ? d.d : {};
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
      jobs.push(dref.update({ d: dd }).then(null, function () { return dref.set({ d: mx.days }); }).then(null, function () { mx.dayPend = true; throw 0; }));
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
  function mxReadiness(module, unit) {
    var list = mxItems(module, unit), out = { n: list.length, seen: 0, solid: 0, shaky: 0, weak: 0, fresh: 0, now: 0, exam: 0, score: 0 };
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
    var left = mxDaysLeft(module), fresh = mxItems(module).filter(function (it) { return !mxMemOf(it); }).length;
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
  if (window.__mxTest) window.__mx = { mx: mx, load: mxLoad, grade: mxGrade, schedule: mxSchedule, recall: mxRecall, readiness: mxReadiness, queue: mxQueue, band: mxBand,
    state: function () { return state; }, streak: mxStreak, today: mxToday, flush: mxFlush, cards: mxCards, newPerDay: mxNewPerDay, daysLeft: mxDaysLeft, exam: mxExamAt, items: mxItems, dueCount: mxDueCount, addTime: mxAddTime };
