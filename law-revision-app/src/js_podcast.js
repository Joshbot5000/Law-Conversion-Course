  /* ------------------------------------------------------------------
     U13. RATIO FM PODCASTS — "Extra Time with Jess & Marcus": a radio
          talk show on any topic or concept, to listen to on the go.
          Two hosts (Jess, a sharp ex-barrister; Marcus, a football-mad
          ex-pundit who asks what you'd ask), live crosses to reporters
          at the ground (Dave, Stuart, Priya) who commentate the law as
          a passage of play, a tactics board, listener phone-ins, VAR
          checks, a quickfire round and the full-time report.
          Cheap by design: ONE Claude request writes the whole show from
          the owner's own cards. Everything else is free and happens in
          the page: the voices (Kokoro, on this device — js_pvoice.js),
          the theme tune, stings, crowd and mix (js_pcaudio.js), and the
          coverage check. A recorded episode is one MP3 kept in this
          browser (replays at once, works offline, can be saved).
          On a computer the Claude "studio voices" can read it live instead.
          Stored as `podcast/<id>` (the script only) or, in the browser,
          under `lawRevisionApp.v1.podcasts`.
     ------------------------------------------------------------------ */
  var PC_KEY = 'lawRevisionApp.v1.podcasts';
  var PC_MAX_CARDS = 40;
  var PC_KINDS = ['cold', 'ident', 'welcome', 'explain', 'tactics', 'live', 'case', 'phonein', 'var', 'debate', 'exam', 'quickfire', 'check', 'reveal', 'notebook', 'fulltime', 'outro'];
  var PC_TITLES = { check: 'Your Turn', reveal: 'The Answer', debate: 'The Big Debate', exam: 'The Exam Clinic', cold: 'Cold open', ident: 'Theme', welcome: 'Welcome', explain: 'The Big Idea', tactics: 'The Tactics Board', live: 'Live from the ground', case: 'The Replay', phonein: 'The Phone-in', var: 'VAR Check', quickfire: 'Quickfire Round', notebook: 'From the Notebook', fulltime: 'Full-Time Report', outro: 'Sign-off' };
  var PC_CAST = {
    jess: { name: 'Jess', role: 'Co-host', kind: 'studio', pv: 'bf_emma', cv: 'airy', speed: 1, col: '#e4572e' },
    marcus: { name: 'Marcus', role: 'Co-host', kind: 'studio', pv: 'bm_george', cv: 'rounded', speed: 1, col: '#2e86de' },
    dave: { name: 'Dave', role: 'Reporter', kind: 'ground', pv: 'bm_fable', cv: 'glassy', speed: 1.08, col: '#10ac84' },
    stuart: { name: 'Stuart', role: 'Reporter', kind: 'ground', pv: 'bm_lewis', cv: 'buttery', speed: 1.1, col: '#f39c12' },
    priya: { name: 'Priya', role: 'Reporter', kind: 'ground', pv: 'bf_isabella', cv: 'airy', speed: 1.05, col: '#9b59b6' },
    caller: { name: 'Caller', role: 'On the line', kind: 'phone', pv: 'bm_daniel', cv: 'glassy', speed: 1, col: '#7f8c8d' }
  };
  var PC_RATES = [[0.85, '0.85×'], [1, '1×'], [1.15, '1.15×'], [1.3, '1.3×'], [1.5, '1.5×']];
  var pc = { view: 'list', mode: 'topic', topic: '', concept: '', length: 'full', excluded: {}, job: null, cur: null, rec: null, audio: null, url: '', pi: -1, wait: null, playing: false, seg: 0, line: null,
    tab: 'chapters', rate: 1, studioModel: 'pro', engine: 'record', voices: {}, cv: {}, tts: null, ttsTried: false, liveTok: 0, live: false, liveSrc: [], follow: true };
  state.podcasts = [];
  pc.calls = [];   // listener calls ('Josh from London'): podcall/<id>
  pc.quizOn = true; pc.quiz = null; pc.quizDone = {}; pc.quizLog = [];   // "Your Turn" check-ins while you listen
  if (window.__pcExpose) { window.__pc = pc; window.__pcPlayAt = function (t) { pcPlayAt(t); }; }   // tests only

  /* ---- storage ---- */
  function cleanPcSeg(sg) {
    if (!sg || typeof sg !== 'object' || PC_KINDS.indexOf(sg.kind) === -1) return null;
    var lines = (Array.isArray(sg.lines) ? sg.lines : []).map(function (l) {
      if (!l || typeof l !== 'object' || !PC_CAST[l.who]) return null;
      var text = s_(String(l.text || '').replace(/\s+/g, ' '), 1400).trim();
      return text ? { who: l.who, text: text, pause: Math.max(0, Math.min(8, Math.round(num(l.pause, 0)))), roar: l.roar === true, over: l.over === true, under: l.under === true && text.length <= 40, tone: l.tone === 'up' || l.tone === 'calm' ? l.tone : '', hype: Math.max(0, Math.min(3, Math.round(num(l.hype, 0)))) } : null;
    }).filter(Boolean).slice(0, 60);
    if (!lines.length) return null;
    var c = sg.caller && typeof sg.caller === 'object' ? { name: s_(sg.caller.name, 30), from: s_(sg.caller.from, 40), gender: sg.caller.gender === 'f' ? 'f' : 'm' } : null;
    // A "Your Turn" check-in: the question you answer (typed, 30 seconds) and the model answer, from the cards.
    var qz = sg.kind === 'check' && sg.quiz && typeof sg.quiz === 'object' && s_(sg.quiz.q, 400) ? { q: s_(sg.quiz.q, 400), a: s_(sg.quiz.a || sg.quiz.answer, 900), cards: arr(sg.quiz.cards, 10, 120) } : null;
    return { kind: sg.kind, title: s_(sg.title, 90) || PC_TITLES[sg.kind], cards: arr(sg.cards, 30, 120), caller: c, ground: s_(sg.ground, 60), auto: sg.auto === true, warn: arr(sg.warn, 10, 120), quiz: qz, lines: lines };
  }
  function sanitizePodcast(p) {
    if (!p || typeof p !== 'object' || typeof p.id !== 'string' || !Array.isArray(p.segs)) return null;
    var segs = p.segs.map(cleanPcSeg).filter(Boolean).slice(0, 40);
    if (segs.length < 2) return null;
    return {
      v: 1, id: p.id.replace(/[^A-Za-z0-9_\-]/g, '-').slice(0, 80), title: s_(p.title, 120) || 'Extra Time', topic: s_(p.topic, 200), module: MODULE_LABEL[modId(p.module)] ? modId(p.module) : '',
      length: p.length === 'quick' ? 'quick' : 'full', createdAt: p.createdAt && !isNaN(new Date(p.createdAt).getTime()) ? p.createdAt : nowISO(),
      cardIds: arr(p.cardIds, 80, 120), skipped: arr(p.skipped, 40, 200),
      coverage: p.coverage && typeof p.coverage === 'object' ? { cards: num(p.coverage.cards, 0), covered: num(p.coverage.covered, 0), added: num(p.coverage.added, 0), flagged: num(p.coverage.flagged, 0), offTopic: num(p.coverage.offTopic, 0) } : { cards: 0, covered: 0, added: 0, flagged: 0, offTopic: 0 },
      segs: segs, studio: pcStudioClean(p.studio), theme: pcThemeOf(p.theme), question: s_(p.question, 8000),
      refs: (Array.isArray(p.refs) ? p.refs : []).slice(0, 40).map(function (r) { var u = r && typeof r.url === 'string' && /^https:\/\//.test(r.url) ? r.url.slice(0, 500) : ''; return u && r.text ? { kind: s_(r.kind, 20), text: s_(r.text, 600), who: s_(r.who, 120), work: s_(r.work, 240), title: s_(r.title, 240), url: u } : null; }).filter(Boolean),
      unconfirmed: (Array.isArray(p.unconfirmed) ? p.unconfirmed : []).slice(0, 10).map(function (u) { return u && u.lead ? { lead: s_(u.lead, 200), why: s_(u.why, 300) } : null; }).filter(Boolean),
      checked: num(p.checked, -1)
    };
  }
  // The studio recording (Google's dialogue voices, made outside the page by scripts/studio_podcast.js; see STUDIO in CLAUDE.md).
  function pcStudioClean(x) {
    if (!x || typeof x !== 'object' || ['queued', 'recording', 'ready', 'failed'].indexOf(x.status) === -1) return null;
    var url = typeof x.url === 'string' && /^(\/|https:\/\/)/.test(x.url) ? x.url.slice(0, 500) : '';
    return { status: x.status === 'ready' && !url ? 'failed' : x.status, model: x.model === 'flash' ? 'flash' : 'pro', url: url, at: s_(x.at, 40), error: s_(x.error, 300),
      seconds: num(x.seconds, 0), durs: (Array.isArray(x.durs) ? x.durs : []).slice(0, 60).map(function (d) { return Math.max(0, num(d, 0)); }),
      times: (Array.isArray(x.times) ? x.times : []).slice(0, 60).map(function (t) { return (Array.isArray(t) ? t : []).slice(0, 80).map(function (v) { return Math.max(0, num(v, 0)); }); }) };
  }
  // Only the owner's own app (with its claude.ai database) can send episodes to the studio: it uses the owner's Google account.
  // Friends' edition: a friend who has set up THEIR OWN studio (their own Claude Code scheduled task and Google account,
  // scripts/FRIEND_STUDIO_SETUP.md) has meta/studio {on, trigger} in their private area; their studio records their episodes.
  function pcStudioOn() { return store.mode === 'cloud' && !!claudeCaps.db && (EDITION !== 'friends' || !!(pc.own && pc.own.on) || pcSharedOn()); }
  /* Friends' edition: the OWNER'S studio, shared (owner asked). A friend's episode script is copied to studioq/<their id>/eps/<id>
     (rules: each friend writes only their own; only the owner reads them all). The owner's "Ratio FM studio (friends)" task
     (Haiku, hourly 8am-10pm, scripts/FRIENDS_SHARED_STUDIO.md) records it on the owner's Google account and writes the result
     back there; the app copies it into the friend's own episode. At most PC_WEEK_CAP a week each (the task keeps the real count). */
  var PC_WEEK_CAP = 10;
  function pcSharedOn() { return EDITION === 'friends' && store.mode === 'cloud' && !!claudeCaps.db && !!claudeCaps.db._raw && !!pc.uid && !(pc.own && pc.own.on); }
  function pcWeek() {
    var since = Date.now() - 7 * 864e5, ts = (pc.sq || []).filter(function (q) { return !q.capped && q.at && new Date(q.at).getTime() > since; }).map(function (q) { return new Date(q.at).getTime(); }).sort();
    return { used: ts.length, left: Math.max(0, PC_WEEK_CAP - ts.length), next: ts.length ? new Date(ts[0] + 7 * 864e5) : null };
  }
  function pcCapped() { return pcSharedOn() && pcWeek().left === 0; }
  function pcCapToast() {
    var w = pcWeek();
    toast('You\'ve used your ' + PC_WEEK_CAP + ' studio episodes for this week, so this one uses the free voices.' + (w.next ? ' Your next studio episode frees up on ' + w.next.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' }) + '.' : ''), { timeout: 9000 });
  }
  function pcSqRef() { return claudeCaps.db._raw.collection('studioq/' + pc.uid + '/eps'); }
  function pcSharedSend(p) {
    if (!pcSharedOn() || !p.studio) return Promise.resolve();
    var raw = claudeCaps.db._raw, at = nowISO();
    return raw.collection('studioq').doc(pc.uid).set({ at: at }).then(function () {
      return pcSqRef().doc(p.id).set({ podId: p.id, title: p.title, model: p.studio.model, at: at, status: 'queued', theme: pcThemeOf(p), segs: p.segs });
    }).then(null, function () { toast('It couldn\'t be sent to the studio. Try again later.', { type: 'error' }); });
  }
  // The studio's answer (recording / ready / failed) → the friend's own copy of the episode.
  function pcSharedSync() {
    (pc.sq || []).forEach(function (q) {
      if (q.kind === 'research' || ['recording', 'ready', 'failed'].indexOf(q.status) === -1) return;
      var p = state.podcasts.filter(function (x) { return x.id === q.podId; })[0];
      if (!p || !p.studio || p.studio.status === 'ready' && q.status !== 'ready') return;
      var st = pcStudioClean({ status: q.status, model: q.model, url: q.url, durs: q.durs, times: q.times, seconds: q.seconds, at: q.doneAt || q.at, error: q.error });
      if (!st || JSON.stringify(st) === JSON.stringify(p.studio)) return;
      savePodcast(sanitizePodcast(Object.assign({}, p, { studio: st }))).then(null, function () {});
    });
  }
  // The phone-in answers as "Josh from London": the owner's app only.
  function pcCallsOn() { return EDITION !== 'friends' && pcStudioOn(); }
  function pcOwnClean(x) {
    if (!x || typeof x !== 'object') return null;
    return { on: x.on === true, trigger: typeof x.trigger === 'string' && /^trig_[A-Za-z0-9]{6,60}$/.test(x.trigger) ? x.trigger : '',
      schedule: typeof x.schedule === 'string' ? x.schedule.slice(0, 120) : '' };
  }
  function pcStudioReady(p) { return !!(p && p.studio && p.studio.status === 'ready' && p.studio.url && p.studio.durs.length === p.segs.length); }
  // Square-bracket delivery cues ("[laughing]") are performed by the studio voices; everywhere else they're left out.
  function pcSay(t) { return pcSpell(String(t).replace(/\[[a-z ]{2,24}\]\s*/gi, '')).trim(); }
  // How abbreviations are SAID: VAR is always "V-A-R" (the letters), however the script spells it.
  function pcSpell(t) { return String(t).replace(/\bV\.?-?A\.?-?R\b\.?/g, 'V-A-R'); }
  function readLocalPodcasts() { try { var d = JSON.parse(kvGet(PC_KEY) || '[]'); return Array.isArray(d) ? d : []; } catch (e) { return []; } }
  function loadLocalPodcasts() { state.podcasts = readLocalPodcasts().map(sanitizePodcast).filter(Boolean); setTimeout(renderPodcastCount, 0); }
  /* ---- the phone-in: the owner calls the show with a question; the studio answers it on air ---- */
  var PC_CALLER = { name: 'Josh', from: 'London' };
  function cleanCall(c) {
    if (!c || typeof c !== 'object' || typeof c.id !== 'string' || typeof c.podcastId !== 'string') return null;
    var url = typeof c.url === 'string' && /^(\/|https:\/\/)/.test(c.url) ? c.url.slice(0, 500) : '';
    var st = ['queued', 'recording', 'ready', 'failed'].indexOf(c.status) !== -1 ? c.status : 'queued';
    return { id: c.id.slice(0, 80), podcastId: c.podcastId.slice(0, 80), question: s_(c.question, 600), seg: Math.max(0, Math.round(num(c.seg, 0))), at: s_(c.at, 40),
      status: st === 'ready' && !url ? 'failed' : st, url: url, dur: num(c.dur, 0), error: s_(c.error, 300),
      lines: (Array.isArray(c.lines) ? c.lines : []).slice(0, 40).map(function (l) { return l && PC_CAST[l.who] ? { who: l.who, text: s_(l.text, 1200) } : null; }).filter(Boolean) };
  }
  function pcCallsFor(p) { return pc.calls.filter(function (c) { return p && c.podcastId === p.id; }).sort(function (a, b) { return a.at < b.at ? -1 : 1; }); }
  function pcCallSend() {
    var q = ($('#pcCallQ') || {}).value || '';
    q = q.replace(/\s+/g, ' ').trim();
    if (q.length < 5) { toast('Type your question first.'); return; }
    if (!pcCallsOn() || !pc.cur) return;
    var t = pcNow(), call = { id: uid('call'), podcastId: pc.cur.id, question: q.slice(0, 600), seg: pcSegAt(t), pos: Math.round(t), at: nowISO(), status: 'queued' };
    setSync('busy');
    claudeCaps.db.collection('podcall').doc(call.id).set(call).then(function () {
      if (!anyQueued()) setSync('ok');
      pc.callOpen = false; pc.calls.push(cleanCall(call)); pcCallUI(); pcStudioPoke();
      toast('You\'re through to the studio. Jess and Marcus will take your call after the next break (usually 2-3 minutes).', { type: 'success', timeout: 7000 });
    }, function () { setSync('error', 'The call couldn\'t be put through'); toast('The call couldn\'t be put through. Try again.', { type: 'error' }); });
  }
  function pcCallHTML() {
    if (!pc.cur || !pcCallsOn()) return '';
    var calls = pcCallsFor(pc.cur);
    var h = '<div class="pc-call">';
    if (pc.callOpen) h += '<div class="pc-call-form"><label class="lbl" for="pcCallQ">📞 You\'re on the line as <b>' + PC_CALLER.name + ' from ' + PC_CALLER.from + '</b>. What\'s your question for Jess and Marcus?</label>' +
      '<textarea class="input" id="pcCallQ" rows="2" maxlength="600" placeholder="e.g. Hang on, how is that different from frustration?"></textarea>' +
      '<div class="pc-call-btns"><button type="button" class="btn btn-sm" data-pc="callCancel">Cancel</button><button type="button" class="btn btn-sm btn-primary" data-pc="callSend">Put me through</button></div></div>';
    else h += '<button type="button" class="btn btn-sm" data-pc="call">📞 Call the show</button>';
    calls.forEach(function (c) {
      var paused = pc.callPlaying === c.id && pc.callAudio && pc.callAudio.paused;
      var st = c.status === 'ready' ? (pc.callPlaying === c.id ? '<b class="pc-live">' + (paused ? '❚❚ PAUSED' : '● ON AIR') + '</b> <button type="button" class="btn btn-sm" data-pc="callToggle">' + (paused ? '▶ Resume call' : '❚❚ Pause call') + '</button><button type="button" class="btn btn-sm btn-ghost" data-pc="callEnd">End call</button>' : '<button type="button" class="btn btn-sm btn-ghost" data-pc="callPlay" data-id="' + esc(c.id) + '">▶ Play my call</button>')
        : c.status === 'failed' ? '<span class="warn">The call dropped' + (c.error ? ': ' + esc(c.error) : '') + '</span> <button type="button" class="btn btn-sm btn-ghost" data-pc="callRetry" data-id="' + esc(c.id) + '">Call again</button>'
        : '<span class="muted"><span class="spinner"></span> ' + (c.status === 'recording' ? 'The hosts are answering your call…' : 'On hold for the studio…') + '</span>';
      h += '<div class="pc-callrow"><span>📞 <b>' + PC_CALLER.name + ' from ' + PC_CALLER.from + ':</b> “' + esc(c.question) + '”</span> ' + st + '</div>';
    });
    return h + '</div>';
  }
  function pcCallUI() { var el = $('#pcCall'); if (el) { var keep = $('#pcCallQ') && $('#pcCallQ').value; el.innerHTML = pcCallHTML(); if (keep && $('#pcCallQ')) $('#pcCallQ').value = keep; } }
  // Put a ready call on air: the show pauses, the call plays, then the show carries on.
  function pcCallPlay(id) {
    var c = pc.calls.filter(function (x) { return x.id === id; })[0]; if (!c || !c.url) return;
    if (!pc.callAudio) {
      pc.callAudio = new Audio();
      pc.callAudio.addEventListener('ended', function () { var was = pc.callResume; pc.callPlaying = null; pcCallUI(); pcUI(); if (was) pcPlayAt(pcNow()); });
      pc.callAudio.addEventListener('play', function () { pcCallUI(); pcUI(); });
      pc.callAudio.addEventListener('pause', function () { pcCallUI(); pcUI(); });
    }
    pc.callResume = !!(pc.playing && pc.audio && !pc.audio.paused);
    if (pc.audio) pc.audio.pause();
    pc.callPlaying = c.id; pc.callDone = pc.callDone || {}; pc.callDone[c.id] = true; pc.callNext = null;
    pc.callAudio.src = c.url; pc.callAudio.playbackRate = pc.rate;
    var pr = pc.callAudio.play(); if (pr && pr.then) pr.then(null, function () { pc.callPlaying = null; pcCallUI(); });
    pcCallUI();
  }
  function startPodcastCloud(db) {
    pcResStart(db);
    if (EDITION === 'friends' && db._raw && window.claude && typeof window.claude.use === 'function') window.claude.use('user').then(function (u) { return u ? u.id() : null; }).then(function (id) {
      if (!id || !/^[A-Za-z0-9_\-.~:@+]{1,200}$/.test(id)) return;
      pc.uid = id;
      pcSqRef().onSnapshot(function (snap) {
        pc.sq = snap.docs.map(function (d) { var x = d.data() || {}; return { podId: s_(x.podId, 80), status: s_(x.status, 20), model: x.model, url: x.url, durs: x.durs, times: x.times, seconds: x.seconds, at: s_(x.at, 40), doneAt: s_(x.doneAt, 40), error: s_(x.error, 300), capped: x.capped === true, kind: s_(x.kind, 20), rq: x.rq && typeof x.rq === 'object' ? Object.assign({}, x.rq, { id: s_(x.podId, 80) }) : null, brief: x.brief }; });
        pcSharedSync(); pcResFromQueue(pc.sq);
        if (!$('#pcModal').hidden && pc.view === 'list') renderPodcast();
      }, function () { /* no shared studio */ });
      if (!$('#pcModal').hidden && pc.view === 'list') renderPodcast();
    }, function () { /* no id: no shared studio */ });
    if (EDITION !== 'friends') pcShareStart(db);
    if (EDITION !== 'friends') db.collection('gcost').onSnapshot(function (snap) {
      var d = snap.docs.filter(function (x) { return x.id === 'total'; })[0];
      pc.gcost = d ? d.data() : null;
      if (!$('#pcModal').hidden && pc.view === 'list') { var el = $('#pcGcost'); if (el) el.outerHTML = pcGcostHTML(); }
    }, function () { /* no meter */ });
    if (EDITION === 'friends') db.collection('meta').onSnapshot(function (snap) {
      var d = snap.docs.filter(function (x) { return x.id === 'studio'; })[0];
      var was = !!(pc.own && pc.own.on);
      pc.own = d ? pcOwnClean(d.data()) : null;
      if (was !== !!(pc.own && pc.own.on) && !$('#pcModal').hidden) { if (pc.view === 'play') pcUI(); else if (pc.view !== 'gen') renderPodcast(); }
    }, function () { /* no studio */ });
    if (EDITION !== 'friends') db.collection('podcall').onSnapshot(function (snap) {
      var before = {}; pc.calls.forEach(function (c) { before[c.id] = c.status; });
      pc.calls = snap.docs.map(function (d) { return cleanCall(d.data()); }).filter(Boolean);
      // A call for the episode that's playing has just been answered: it goes on air at the next break.
      pc.calls.forEach(function (c) { if (c.status === 'ready' && before[c.id] && before[c.id] !== 'ready' && pc.cur && c.podcastId === pc.cur.id && !(pc.callDone && pc.callDone[c.id])) { pc.callNext = c.id; pc.callAtSeg = pc.seg; toast('Jess and Marcus have your call: it\'s on air at the next break.'); } });
      if (pc.view === 'play' && !$('#pcModal').hidden) pcCallUI();
    }, function () { /* calls stay as they are */ });
    db.collection('podcast').onSnapshot(function (snap) {
      state.podcasts = snap.docs.map(function (d) { return sanitizePodcast(d.data()); }).filter(Boolean);
      renderPodcastCount();
      if (pc.sq) pcSharedSync();
      // The studio finished (or changed) the episode that's open: pick it up.
      var now = pc.cur && state.podcasts.filter(function (x) { return x.id === pc.cur.id; })[0];
      if (now && JSON.stringify(now.studio) !== JSON.stringify(pc.cur.studio)) {
        var became = pcStudioReady(now) && !pcStudioReady(pc.cur);
        pc.cur = now;
        if (became && !pc.playing) { if (pc.rec) pc.rec.cancelled = true; pc.rec = null; if (pc.url) { URL.revokeObjectURL(pc.url); pc.url = ''; } pc.pi = -1; pcRecord(now); toast('The studio version of “' + now.title + '” is ready.', { type: 'success' }); }
        else if (became) toast('The studio version is ready — it plays next time you open the episode.');
        if (pc.view === 'play' && !$('#pcModal').hidden) pcUI();
      }
      if (!$('#pcModal').hidden && pc.view === 'list') renderPodcast();
    }, function () { /* list stays as it is */ });
  }
  function savePodcast(p) {
    if (store.mode === 'cloud' && claudeCaps.db) {
      setSync('busy');
      return claudeCaps.db.collection('podcast').doc(p.id).set(p).then(function () {
        if (!state.podcasts.some(function (x) { return x.id === p.id; })) state.podcasts.push(p);
        if (!anyQueued()) setSync('ok');
      }, function (err) { setSync('error', err && err.code === 'quota_exceeded' ? 'Your claude.ai storage is full' : 'The episode couldn\'t be saved'); throw err; });
    }
    var list = readLocalPodcasts().filter(function (x) { return x && x.id !== p.id; }).concat([p]);
    try { kvSet(PC_KEY, JSON.stringify(list)); } catch (e) { return Promise.reject({ code: 'quota_exceeded' }); }
    state.podcasts = list.map(sanitizePodcast).filter(Boolean);
    return Promise.resolve();
  }
  function deletePodcast(id) {
    var p = state.podcasts.filter(function (x) { return x.id === id; })[0];
    if (p) pcIdb('del', 'ep:' + pcSig(p));
    // The studio recording lives in the app's own storage: delete it too, to free the space.
    var bid = p && p.studio && /^\/_blob\/([0-9a-f]{32})/.exec(p.studio.url || '');
    if (bid) { pcIdb('del', 'studio:' + p.studio.url); pcAssets().then(function (a) { if (a) return a.delete(bid[1]); }).then(function () { pcStorage(); }, function () {}); }
    state.podcasts = state.podcasts.filter(function (x) { return x.id !== id; });
    if (pc.uid && claudeCaps.db && claudeCaps.db._raw && (pc.sq || []).some(function (q) { return q.podId === id; })) pcSqRef().doc(id).delete().then(null, function () {});
    if (store.mode === 'cloud' && claudeCaps.db) return claudeCaps.db.collection('podcast').doc(id).delete().then(null, function () {});
    try { kvSet(PC_KEY, JSON.stringify(readLocalPodcasts().filter(function (x) { return x && x.id !== id; }))); } catch (e) { /* ignore */ }
    return Promise.resolve();
  }
  // How much of the app's storage (1 GB) the studio recordings use, for the meter in the episode list.
  function pcAssets() { return window.claude && typeof window.claude.use === 'function' && pcStudioOn() ? window.claude.use('assets').then(null, function () { return null; }) : Promise.resolve(null); }
  function pcStorage() {
    return pcAssets().then(function (a) { return a ? a.list() : null; }).then(function (r) {
      pc.storage = r && r.usage ? r.usage : null;
      var el = $('#pcStore'); if (el) el.outerHTML = pcStorageHTML();
    }, function () { pc.storage = null; });
  }
  function pcStorageHTML() {
    var u = pc.storage;
    if (!u || !u.maxBytes) return '<div id="pcStore"></div>';
    var mb = function (b) { return b >= 1e9 ? (b / 1073741824).toFixed(2) + ' GB' : Math.round(b / 1048576) + ' MB'; };
    var pct = Math.min(100, u.bytes / u.maxBytes * 100), left = Math.max(0, u.maxBytes - u.bytes);
    return '<div id="pcStore" class="pc-store' + (pct > 85 ? ' full' : '') + '"><div><b>Studio storage</b> ' + mb(u.bytes) + ' of ' + mb(u.maxBytes) + ' used · room for about <b>' + Math.floor(left / 15e6) + '</b> more 20-minute episodes (or ' + Math.floor(left / 4e6) + ' 5-minute ones)</div>' +
      '<div class="pc-prog"><i style="width:' + pct.toFixed(1) + '%"></i></div>' + (pct > 85 ? '<small>Nearly full: save episodes you want to keep (Save audio), then delete old ones here to make room.</small>' : '') + '</div>';
  }
  /* ---- what the app keeps on THIS device (podcast downloads and the free-voice engine) ----
     Your library is never counted or cleared here: it lives in claude.ai (or, in the friends' edition, its own database). */
  function pcIdbSize(name) {
    return new Promise(function (resolve) {
      try {
        var rq = indexedDB.open(name, 1), total = 0, n = 0;
        rq.onupgradeneeded = function () { rq.result.createObjectStore('a'); };
        rq.onerror = function () { resolve({ bytes: 0, n: 0 }); };
        rq.onsuccess = function () {
          try {
            var cur = rq.result.transaction('a', 'readonly').objectStore('a').openCursor();
            cur.onsuccess = function () {
              var c = cur.result;
              if (!c) { rq.result.close(); resolve({ bytes: total, n: n }); return; }
              var v = c.value; n++;
              total += v && v.blob ? v.blob.size : v && v.byteLength ? v.byteLength : v && v.size ? v.size : 0;
              c.continue();
            };
            cur.onerror = function () { resolve({ bytes: total, n: n }); };
          } catch (e) { resolve({ bytes: 0, n: 0 }); }
        };
      } catch (e) { resolve({ bytes: 0, n: 0 }); }
    });
  }
  function pcEngineSize() {
    if (!window.caches) return Promise.resolve(0);
    return caches.has('lr-phone-voice-v1').then(function (has) {
      if (!has) return 0;
      return caches.open('lr-phone-voice-v1').then(function (c) {
        return c.keys().then(function (keys) {
          return Promise.all(keys.map(function (k) { return c.match(k).then(function (res) { var len = res && +res.headers.get('content-length'); return len || (res ? res.blob().then(function (b) { return b.size; }) : 0); }); }));
        });
      }).then(function (sizes) { return sizes.reduce(function (a, v) { return a + v; }, 0); });
    }).then(null, function () { return 0; });
  }
  function pcDevice() {
    return Promise.all([pcIdbSize('lr-podcasts'), pcEngineSize(), pcIdbSize('lr-phone-voice'),
      navigator.storage && navigator.storage.estimate ? navigator.storage.estimate().then(null, function () { return null; }) : Promise.resolve(null)])
      .then(function (r) {
        pc.device = { episodes: r[0].bytes, nEp: r[0].n, engine: r[1], video: r[2].bytes, total: r[3] && r[3].usage || 0 };
        var el = $('#pcDevice'); if (el) el.outerHTML = pcDeviceHTML();
      });
  }
  function pcMB(b) { return b >= 1e9 ? (b / 1073741824).toFixed(2) + ' GB' : b >= 1048576 ? Math.round(b / 1048576) + ' MB' : b > 0 ? '<1 MB' : '0 MB'; }
  function pcDeviceHTML() {
    var d = pc.device;
    if (!d) return '<div id="pcDevice"></div>';
    var mine = d.episodes + d.engine + d.video;
    return '<div id="pcDevice" class="pc-store"><div><b>This device</b> ' + pcMB(mine) + ' of downloads: ' + pcMB(d.episodes) + ' of episodes kept for offline listening' + (d.engine ? ', ' + pcMB(d.engine) + ' free-voice engine' : '') + (d.video ? ', ' + pcMB(d.video) + ' explainer-video voices' : '') +
      (d.total ? ' <span class="muted">(' + pcMB(d.total) + ' for everything this app keeps here)</span>' : '') + '</div>' +
      (mine > 0 ? '<button type="button" class="btn btn-sm" data-pc="clearDevice">Clear downloads from this device</button> <small class="muted">Your cards, notes and episodes are not affected; episodes download again when you play them.</small>' : '') + '</div>';
  }
  function pcClearDevice() {
    dialog({ title: 'Clear downloads from this device?', message: 'This removes the episodes kept on this device for offline listening and the free-voice engine (' + pcMB((pc.device && (pc.device.episodes + pc.device.engine + pc.device.video)) || 0) + '). Your cards, notes and episodes stay safe in your account, and episodes download again when you next play them. To listen offline again, play each one once while you have signal.',
      buttons: [{ label: 'Cancel', value: false }, { label: 'Clear', value: true, style: 'btn-danger' }] }).then(function (yes) {
      if (!yes) return;
      pcStop(); if (pc.rec) pc.rec.cancelled = true; pc.rec = null; if (pc.url) { URL.revokeObjectURL(pc.url); pc.url = ''; } pc.pi = -1; if (pc.audio) pc.audio.removeAttribute('src');
      pv.mem = {};
      var del = function (n) { return new Promise(function (res) { try { var q = indexedDB.deleteDatabase(n); q.onsuccess = q.onerror = q.onblocked = function () { res(); }; } catch (e) { res(); } }); };
      Promise.all([del('lr-podcasts'), del('lr-phone-voice'), window.caches ? caches.delete('lr-phone-voice-v1').then(null, function () {}) : null]).then(function () {
        toast('Downloads cleared from this device.', { type: 'success' }); pcDevice();
      });
    });
  }
  function renderPodcastCount() { var c = $('#pcCount'); if (c) c.textContent = String(state.podcasts.length + ((pc.inbox && pc.inbox.length) || 0)); }
  function importPodcasts(list) {
    if (!Array.isArray(list)) return Promise.resolve(0);
    var have = {}; state.podcasts.forEach(function (p) { have[p.id] = true; });
    var todo = list.map(sanitizePodcast).filter(function (p) { return p && !have[p.id]; });
    return todo.reduce(function (pr, p) { return pr.then(function () { return savePodcast(p); }); }, Promise.resolve()).then(function () { return todo.length; });
  }

  /* ---- what the episode covers (same card choice as the videos) ---- */
  function pcPool(all) {
    if (pc.mode === 'question') return pcExamPool().filter(function (e) { return all || !pc.excluded[e.id]; });
    var cards = pc.mode === 'topic' ? state.entries.filter(function (e) { return topicKey(e) === pc.topic && (e.ratio || e.facts); }) : vdConceptCards(pc.concept);
    var seen = {};
    cards = cards.filter(function (e) { var k = normText(e.name); if (seen[k]) return false; seen[k] = true; return true; });
    cards.sort(function (a, b) { return (b.key ? 1 : 0) - (a.key ? 1 : 0) || (a.type === 'case' ? 1 : 0) - (b.type === 'case' ? 1 : 0); });
    return cards.filter(function (e) { return all || !pc.excluded[e.id]; }).slice(0, PC_MAX_CARDS);
  }
  function pcPoolHTML() {
    var all = pcPool(true), used = all.filter(function (e) { return !pc.excluded[e.id]; }).length;
    if (!all.length) return pc.mode === 'topic' ? 'Choose a topic to see which cards the show will use.' : (pc.concept.trim() ? 'No cards match that — try other words.' : 'Type a concept to find matching cards.');
    return '<div class="vd-pool-head">The show will cover <b>' + plural(used, 'card') + '</b>. Untick any you don\'t want:</div><div class="vd-pool-list">' +
      all.map(function (e) { return '<label class="vd-pool-card"><input type="checkbox" data-pccard="' + esc(e.id) + '"' + (pc.excluded[e.id] ? '' : ' checked') + '><span><b>' + esc(e.name) + '</b><small>' + esc(MODULE_LABEL[e.module] + ' · ' + e.topic) + '</small></span></label>'; }).join('') + '</div>';
  }
  function pcWords(n, len) { return len === 'quick' ? [Math.min(1300, Math.max(900, 450 + n * 60)), 0] : [Math.min(2700, Math.max(1700, 700 + n * 110)), 1]; }

  /* ---- the script: ONE request ---- */
  // o: {theme, question, leads, brief} — theme defaults to football; an exam question focuses the whole show on answering it.
  function podcastPrompt(pool, label, len, o) {
    o = o || {};
    var th = pcThemeOf(o.theme), T = PC_THEMES[th], q = len === 'quick', words = pcWords(Math.max(pool.length, o.brief ? Math.ceil(o.brief.points.length * 0.8) : 0), len)[0];
    var EQ = o.question, cast = pcThemeCast(th), tseg = pcThemeSegs(th) || {}, trules = pcThemeRules(th);
    var def = function (k, football) { return tseg[k] || football; };
    var lines = [
      'RADIO PODCAST SCRIPT',
      pcThemeIntro(th) + (EQ ? ' Write a complete episode that prepares the listener to answer this EXAM QUESTION: "' + EQ + '".' : ' Write a complete episode on: ' + label + '.'),
      'THE LISTENER: a law conversion (PGDL) student listening ONCE, on the move, with no screen and no notes. By the end they must clearly understand every concept and case below, and remember them. That is the whole point: entertainment that teaches.',
      EQ ? 'STAY ON THE QUESTION: everything in the show serves answering that question well: the current law, the arguments for and against it, who makes them, how the law applies to any group or context the question names, and how to structure the answer. Teach only the cards below that help answer it; put any unhelpful card ids in "offTopic" and leave them out.' + (o.leads ? ' The listener also asked for: "' + o.leads + '" — include it only as far as the cards or the verified research support it.' : '')
        : 'STAY ON TOPIC: the show is about ' + label + ' only. Teach only the cards below that are genuinely about it; put any off-topic card ids in "offTopic" and leave them out.',
      'THINK FIRST: fill in "plan" before writing: the big idea in one sentence; the elements or steps in order; the 1-3 things students most often get wrong; the ' + (th === 'football' ? 'sports' : T.name.toLowerCase()) + ' analogy and exactly which legal element each part of it stands for.' + (EQ ? ' Also plan the arguments for and against and the structure of a top answer.' : ''),
      'THE CAST (use exactly these "who" keys):'];
    var body = [
    ].concat(cast || [
      '- jess: co-host. A sharp, warm, quick-witted former barrister; the one who makes the law crystal clear. Female.',
      '- marcus: co-host. A big-hearted ex-pundit and football obsessive; asks the questions a confused listener would ask, brings the sports analogies, and now and then gets something slightly wrong so Jess can put it right (the listener learns from the correction). Male.',
      '- dave (a gruff, seen-it-all veteran), stuart (an over-excited youngster), priya (calm, razor-sharp, dry): reporters at the ground. ONLY in "live" segments, one reporter per live cross.']).concat([
      '- caller: a listener phoning in, ONLY in "phonein" segments; give them a "caller" object: first name, where they\'re calling from, gender.',
      'SEGMENTS ("kind"):',
      '- "cold": a 2-4 line cold open with a gripping hook: a dramatic everyday situation or a puzzle this law has to answer. (The theme tune follows automatically; never write it.)',
      '- "welcome": a quick hello, a moment of banter, then the running order in a breath: what the listener will know by full time.',
      '- "explain": "The Big Idea": the concept from scratch: the problem the law solves, the rule in plain English, every legal term explained the moment it appears, an everyday analogy. Jess leads; Marcus checks it back ("So hang on, what you\'re saying is…"). Use one per major idea.',
      def('tactics', '- "tactics": "The Tactics Board": a football analysis of a multi-step test: a team, a formation and a passage of play in which EVERY step stands for ONE legal element, in the right order, saying so out loud ("the centre-back stepping out to win it — that\'s your duty of care"). The goal is the legal result (say, a successful claim); defenders, offside, VAR and red cards are the defences, limits and breaks in the chain. Then translate it back into plain legal language, step by step.'),
      def('live', '- "live": "Live from the ground": a host crosses live ("Let\'s go live to Dave at Caparo Park…"); the reporter commentates a match-day scenario IN REAL TIME that applies the law step by step, with the crowd\'s reactions (see FOOTBALL ANALOGIES); ONE host (the one who crossed) talks to the reporter for the whole cross, asking one sharp question, and the other host only comes in once it is back in the studio; then back in the studio the hosts say what it showed, in law. Set "ground" to a ground named after a leading case in the cards. Put "roar": true on the 1-2 lines after which the crowd erupts.'),
      '- "case": "The Replay": an important case told as a vivid short story: who, what happened, what the court decided, WHY, and what it means in the exam. Up to 2 smaller cases may share one.',
      '- "phonein": a listener calls with a common confusion or exam worry; the hosts sort it out kindly and clearly.',
      def('var', '- "var": "V-A-R Check": 2-3 common mistakes or look-alike rules, each checked by V-A-R and the decision given. Always write V-A-R (said as the three letters), never VAR.'),
      EQ ? '- "debate": "The Big Debate": the hosts weigh up the current law: first the strongest arguments FOR it, then the strongest AGAINST, each with who makes it where the research names them ("Professor Emily Jackson argues…"), then a fair verdict on where the balance lies. Jess and Marcus may take opposite sides. Use one or two.' : '',
      EQ ? '- "exam": "The Exam Clinic": exactly how to answer this question: an introduction with a clear line of argument, the current law with its leading cases, the arguments for, the arguments against, the context the question names, and a conclusion that answers the question; which cases and which academics go where; and one trap to avoid.' : '',
      '- "quickfire": "Quickfire Round": questions to the LISTENER about a made-up scenario. On each question line set "pause": 4 (a clock ticks while they think); the next line gives the answer and why, naming the rule or case.',
      '- "check": "Your Turn": a check-in that QUIZZES THE LISTENER on what they have just learnt. 1-2 lines: a host says it is their turn and asks ONE clear question they can answer in a sentence or two from what the show has taught so far (apply the rule to a tiny made-up example, name the test, say which case decides what), then invites them to type their answer, for example "Type your answer now, you\'ve got thirty seconds. We\'ll wait." The show pauses here until they answer. Give it a "quiz" object: "q" = the question as it appears on screen (one sentence), "a" = the model answer in 1-3 sentences, using only the cards, "cards" = the ids it tests.',
      '- "reveal": "The Answer": ALWAYS straight after a "check". 2-4 lines: the hosts give the answer and why, in plain words, naming the rule or case, with the encouragement a real presenter would give ("If you said duty of care, take a bow.").',
      def('fulltime', '- "fulltime": "The Full-Time Report": the 3-6 things to remember, said simply, one exam tip, and "the final score".'),
      '- "outro": a warm sign-off and what to listen to or revise next (the theme plays under it automatically).',
      EQ ? (q ? 'RUNNING ORDER (quick refresher): cold (a dilemma that puts the question in a nutshell), welcome (read the exam question out in natural words and say what the listener will be able to argue by the end), explain (the current law, 1-2), case segments for the leading cases, debate, exam, fulltime, outro.'
        : 'RUNNING ORDER (full episode): cold (a dilemma that puts the question in a nutshell), welcome (read the exam question out in natural words and say what the listener will be able to argue by the end), explain (the current law), case segments, tactics if there is a multi-step test, a live cross that applies the law to the context the question names, debate (for and against, with who argues what), a phonein with a common confusion, var, exam, quickfire (3-4 questions), fulltime, outro. Adjust to the material, but keep the variety.')
      : q ? 'RUNNING ORDER (quick refresher): cold, welcome, explain (1-2), one live cross (or a tactics board if the topic is a multi-step test), case segments for the leading cases (minor cases a line or two), quickfire (3 questions), fulltime, outro.'
        : 'RUNNING ORDER (full episode): cold, welcome, explain, tactics, a first live cross, case segments, a phonein, var, a second live cross with a DIFFERENT reporter and a twist (a defence, a limit or a break in the chain), quickfire (4-5 questions), fulltime, outro. Adjust to the material, but keep the variety.',
      'YOUR TURN CHECK-INS: ' + (q ? '2' : '3-4') + ' "check" segments, each followed at once by its "reveal", spread through the show roughly every ' + (q ? '3' : '4') + ' minutes: each one comes straight after the segment that taught what it tests (an explain, tactics, live or case segment), never before anything has been taught, never two in a row, and not after the quickfire round. Each tests a DIFFERENT key point, so together they cover the core of the show.',
      'HOW IT MUST SOUND (two natural voices read it aloud, so write for the ear):',
      '- A real live radio show: quick back-and-forth (most lines 1-3 sentences; an explanation can run to 4-5), natural reactions ("Oh, I love that.", "Hang on, hang on.", "Exactly!", "Get in!"), contractions, names used to hand over, a running joke or two, real warmth between the hosts. Never stiff, never a lecture, never a list read out.',
      '- Make it sound like two friends genuinely chatting on air, not reading: they react to each other, finish each other\'s points, tease each other, and get properly excited. Use a little natural hesitation ("I mean,", "look,", "honestly,") but sparingly.',
      '- Interruptions: a short line that cuts in before the other person has quite finished ("Wait, wait.", "No! Really?", "Ha! Exactly.") gets "over": true. Listening noises said quietly WHILE the other host is talking ("Mm-hm.", "Yeah.", "Right.", "Ha!") are their own short line with "under": true (under 6 words; at most one in every four or five lines). Never put information in an "under" or "over" line.',
      '- Natural delivery cues: a line may START with one cue in square brackets that the voice actors perform: [laughing], [sigh], [uhm] or [short pause]. Use them like real people would: a genuine laugh at a joke or a callback, a sigh at a tough rule. Sparingly: [laughing] at most once every 8-10 lines.',
      '- ENERGY: both hosts are high-energy, enthusiastic presenters from the first line to the last. Marcus in particular is ALWAYS lively, upbeat and full of enthusiasm: curious, excitable, quick to react, never flat, tired or bored, even when he is asking a question or Jess is explaining. Give him punchy, animated lines, not limp ones. Never give Marcus "tone": "calm".',
      '- LIVE COMMENTARY BUILDS like real commentary: the reporter sets the scene, then the play builds to a big moment (a goal, a save, a red card, an overtake: whatever fits the show) with short, rising, breathless lines ("He\'s through. He\'s still going. He shoots!") and settles afterwards. Mark each line\'s intensity with "hype": 1 = building, 2 = big and loud, 3 = the climax at full volume (the crowd erupts); leave it out for calm lines. Use it only in "live" segments, on the reporter\'s lines, once or twice per cross.',
      '- Delivery: "tone": "up" for excited, punchy lines (goals, big reveals, banter); "tone": "calm" for careful explanations of a rule; leave it out otherwise.',
      '- Clarity first: one idea at a time; say the rule in plain words, then the legal words, then an example. Repeat the key test at least twice in different ways across the show ("if you\'ve just tuned in…"). The listener can\'t see anything, so spell out structure ("three things: one…, two…, three…") and never say "as you can see".',
      th === 'football' ? '- The sports analogies are vivid and fun, but each maps exactly onto the law and is explained back in plain legal terms; they are analogies, never presented as law.' : '- The ' + T.name.toLowerCase() + ' analogies are vivid and fun, but each maps exactly onto the law and is explained back in plain legal terms.'
    ]).concat(trules || [
      'FOOTBALL ANALOGIES (they must feel like real football, not law with a football sticker on it):',
      '- Use ONLY things that genuinely happen in football and on match days: tackles, fouls, handballs, offside, penalties, free kicks and corners, yellow and red cards, the referee and assistants, V-A-R reviews, injuries and the physio, substitutions, the manager on the touchline, two managers arguing in the tunnel, the dressing room, transfer deals and medicals, agents, player contracts and release clauses, loans, fines and bans, the stewards, ticketing, the turnstiles, the away end, pitch invasions, a supporter hit by a stray ball, a club bus, the kit man, sponsors, takeovers. Never anything that would not happen at a football club or match (no bulldozers, no cooking, no random accidents unrelated to football).',
      '- Pick the football situation whose STRUCTURE matches the legal facts, so the mapping makes sense on its own: a contract dispute → a transfer or contract wrangle between clubs, player and agent; negligence → a steward, a club or a player failing to take care (a collapsing barrier, a reckless tackle in training); theft or burglary → kit or trophies taken from the dressing room; self-defence → a player shoving someone in a tunnel bust-up; omissions → a physio or club doctor who stands by. Every person, act and consequence in the analogy has one clear legal counterpart, said out loud.',
      '- The crowd only reacts to football moments (a goal, a red card, a penalty given, a V-A-R decision, a dramatic save), and its reaction must fit what just happened.',
      '- Commentary scenarios are invented: NEVER say they are made up, hypothetical or imaginary. Only when the facts you describe are those of a real case in the cards, say so ("and this is exactly what happened in Donoghue versus Stevenson").'
    ]).concat([
      '- Every line is a complete sentence ending in a full stop, question mark or exclamation mark; never end a line mid-thought or trail off.',
      '- Write for speaking: "section two", "Donoghue versus Stevenson", "nineteen thirty-two". No brackets, citations, abbreviations, bullet points, stage directions, sound-effect cues or emojis. Never write laughter ("haha"); show it in words ("Ha! Brilliant.").',
      'ACCURACY RULES:',
      o.brief ? '- Every specific rule, case, statute section, fact, date, outcome or argument must come from the cards OR the VERIFIED RESEARCH below, which was checked against its sources. General explanation of why a rule exists or how ideas connect is fine; never invent a case, citation, date, section, holding, argument or quotation.'
        : '- Every specific rule, case, statute section, fact, date or outcome must come from the cards below. General explanation of why a rule exists or how ideas connect is fine; never invent a case, citation, date, section or holding.',
      o.brief ? '- Name an academic, judge or body (such as the Law Commission) ONLY if they are the "who" of a research point, and say only what that point says they argue, no stronger. Name their work only as given. Where a card and the research differ, follow the research. Never read out web addresses.'
        : EQ ? '- Name no academic and attribute no argument to anyone unless a card names them. Where the cards don\'t cover part of the question (for example academic criticism), say briefly that it is worth reading up on, without inventing it.' : '',
      th === 'football' ? '- Real football clubs and players may appear only as harmless colour in the commentary. Never present an invented scenario as a real case.' : '- Never present an invented scenario as a real case.',
      '- Cover every ' + (EQ ? 'useful' : 'on-topic') + ' card: put its id in "cards" on the segment that teaches it, and say every case\'s name aloud there.' + (o.brief ? ' Put the ids of the research points a segment uses (r1, r2…) in its "cards" too.' : ''),
      'LENGTH: about ' + words + ' words of speech in total (' + (q ? 'roughly 7-9 minutes' : 'roughly 14-18 minutes') + '); never more than ' + Math.round(words * 1.1) + '. Spend the words on the core rules and leading cases; cover less detail rather than rushing.',
      'Reply with ONLY JSON: {"plan": {"bigIdea": "", "elements": [""], "misconceptions": [""], "analogy": ""}, "title": "a catchy episode title, under 60 characters", "offTopic": ["ids"], "segments": [{"kind": "", "title": "a short, fun segment title", "cards": ["ids"], "ground": "", "caller": {"name": "", "from": "", "gender": "f|m"}, "quiz": {"q": "", "a": "", "cards": ["ids"]}, "lines": [{"who": "jess", "text": "", "tone": "", "hype": 0, "over": false, "under": false, "pause": 0, "roar": false}]}]} ("quiz" only on "check" segments)',
      '', 'CARDS (id | type | name | topic | citation | facts | rule | exam use):',
      pool.map(function (e) { return '[' + e.id + '] ' + e.type + ' | ' + e.name + ' | ' + e.topic + ' | ' + (e.citation || '') + ' | ' + vdClip(e.facts, 600) + ' | ' + vdClip(e.ratio, 700) + ' | ' + vdClip(e.strategy, 300); }).join('\n') || '(no cards)'
    ]).concat(o.brief ? ['', 'VERIFIED RESEARCH (id | kind | who | work | point):', o.brief.points.map(function (x) { return '[' + x.id + '] ' + x.kind + ' | ' + (x.who || '-') + ' | ' + (x.work || '-') + ' | ' + x.text; }).join('\n')] : []);
    var out = lines.concat(body).filter(function (x) { return x !== ''; }).join('\n');
    return th === 'football' ? out : out.replace('what the listener will know by full time', 'what the listener will know by the end');
  }
  function pcSegText(sg) { return sg.lines.map(function (l) { return l.text; }).join(' '); }
  // Every card must be taught: a case only counts if its name is said. Missing ones go into "From the Notebook", built from the card itself.
  // opts.extra: more known case names (from the checked research); opts.strict: cut any line that names a case nobody has checked.
  function pcCoverage(segs, pool, offTopic, opts) {
    opts = opts || {};
    var off = {}; (offTopic || []).forEach(function (id) { off[id] = true; });
    var asScenes = segs.map(function (sg) { return { heading: sg.title, narration: pcSegText(sg), visual: {}, cards: sg.cards }; });
    var skipped = pool.filter(function (e) { return off[e.id] && !vdCovered(e, asScenes); });
    pool = pool.filter(function (e) { return skipped.indexOf(e) === -1; });
    var missing = pool.filter(function (e) { return !vdCovered(e, asScenes); });
    if (missing.length) {
      var lines = [{ who: 'jess', text: 'Right, before we wrap up, a few more from the notebook. Quick-fire, but they matter. Marcus, read them out.' }];
      missing.forEach(function (e, i) {
        var nm = e.name.replace(/ v /g, ' versus ');
        if (e.type === 'case') {
          lines.push({ who: 'marcus', text: (i ? 'Next up, ' : 'First up, ') + nm + '.' + (e.facts ? ' What happened? ' + vdFirstSentence(e.facts, 260) : '') });
          lines.push({ who: 'jess', text: 'And the rule it gives us: ' + vdFirstSentence(e.ratio || e.facts, 300) });
        } else {
          lines.push({ who: 'marcus', text: (i ? 'Next, ' : 'First, ') + nm + '.' });
          lines.push({ who: 'jess', text: vdFirstSentence(e.ratio || e.facts, 320) + (e.strategy ? ' Why it matters: ' + vdFirstSentence(e.strategy, 200) : '') });
        }
      });
      var nb = cleanPcSeg({ kind: 'notebook', title: 'From the Notebook', auto: true, cards: missing.map(function (e) { return e.id; }), lines: lines });
      var at = segs.map(function (s) { return s.kind; }).indexOf('fulltime'); if (at === -1) at = Math.max(0, segs.length - 1);
      segs = segs.slice(0, at).concat([nb]).concat(segs.slice(at));
    }
    // Case names said that aren't in the library: flagged for checking.
    var known = {}; pool.concat(state.entries).forEach(function (e) { known[vdNameKey(e.name)] = true; });
    (opts.extra || []).forEach(function (n) { known[vdNameKey(n)] = true; });
    var kn = Object.keys(known).filter(Boolean), flagged = 0, cut = 0;
    var isKnown = function (n) { var k = vdNameKey(n); return kn.some(function (x) { return x === k || x.indexOf(k) === 0 || k.indexOf(x) === 0; }); };
    segs.forEach(function (sg) {
      if (sg.auto) return;
      var names = {}, re = /\b((?:R \([A-Z][\w'&.-]*\) )?[A-Z][\w'&.-]*(?: [A-Z][\w'&.-]*){0,4}) (?:v|versus) ([A-Z][\w'&.-]*(?: [A-Z][\w'&.-]*){0,4})/g, m, txt = pcSegText(sg);
      while ((m = re.exec(txt))) names[m[1] + ' v ' + m[2]] = true;
      sg.warn = Object.keys(names).filter(function (n) { var w = n.split(' v ')[0].split(' '), rest = n.slice(n.indexOf(' v ')); for (var i = 0; i < w.length; i++) if (isKnown(w.slice(i).join(' ') + rest)) return false; return true; }).map(function (n) { return n.replace(/^(?:In|And|Also|So|But|Then|See|Like|Under|From|After|Remember|Take|Think of|Look at) /, ''); }).slice(0, 10);
      if (opts.strict && sg.warn.length) {
        var bad = sg.warn;
        sg.lines = sg.lines.filter(function (l) { var hit = bad.some(function (n) { var a = n.split(' v ')[0], b = n.split(' v ')[1]; return l.text.indexOf(a) > -1 && l.text.indexOf(b) > -1; }); if (hit) cut++; return !hit; });
        sg.warn = [];
      }
      flagged += sg.warn.length;
    });
    if (cut) segs = segs.filter(function (sg) { return sg.lines.length; });
    return { segs: segs, cut: cut, cov: { cards: pool.length, covered: pool.length - missing.length, added: missing.length, flagged: flagged, offTopic: skipped.length }, skipped: skipped.map(function (e) { return e.name; }) };
  }
  // The station ident over the theme, after the cold open.
  function pcIdent(th) { return cleanPcSeg({ kind: 'ident', title: 'Theme', auto: true, lines: pcIdentLines(th) }); }
  function startPodcast() {
    var pool = pcPool();
    if (pc.mode === 'question') {
      if (!pcMakeOk()) { toast('Write your question and pick the cards first.'); return; }
    } else if (!pool.length) { toast(pc.mode === 'topic' ? 'Choose a topic first.' : 'No cards match that — try other words.'); return; }
    if (!claudeCaps.sample) { toast('Episodes are written by Claude, which works when the app is opened in claude.ai.', { type: 'error' }); return; }
    var th = pc.theme === 'surprise' ? PC_THEME_ORDER[Math.floor(Math.random() * PC_THEME_ORDER.length)] : pcThemeOf(pc.theme);
    if (pc.mode === 'question' && pcWillResearch()) {
      if (pcResWhere() !== 'shared' || !pcCapped()) { pcResSend(pool, th).then(null, function () { toast('It couldn\'t be sent to the research desk. Try again in a moment.', { type: 'error' }); }); return; }
      toast('You\'ve used your ' + PC_WEEK_CAP + ' studio episodes this week, so this one is written from your cards only (no research).', { timeout: 9000 });
    }
    var t = vdTopics().filter(function (x) { return x.key === pc.topic; })[0];
    var label = pc.mode === 'question' ? pc.question.trim() : pc.mode === 'topic' && t ? t.topic + ' (' + MODULE_LABEL[t.module] + ')' : pc.concept;
    pcDraft({ fg: true, pool: pool, label: label, len: pc.length, theme: th, module: t ? t.module : '', question: pc.mode === 'question' ? pc.question.trim() : '', leads: pc.mode === 'question' ? pc.leads.trim() : '' });
  }
  // Writes (and, for exam questions or research, fact-checks) an episode, then saves it. o.fg: show progress on screen.
  function pcDraft(o) {
    var pool = o.pool, label = o.label, len = o.len === 'quick' ? 'quick' : 'full', brief = o.brief || null, th = pcThemeOf(o.theme);
    var job = { ctl: new AbortController(), error: '', label: label, n: pool.length, step: '' };
    if (o.fg) { pc.job = job; pc.view = 'gen'; renderPodcast(); }
    var step = function (t) { job.step = t; if (o.fg && pc.job === job) { var el = $('#pcGenStep'); if (el) el.textContent = t; } };
    var ask = function () { return claudeCaps.sample.json(podcastPrompt(pool, label, len, { theme: th, question: o.question, leads: o.leads, brief: brief }), { signal: job.ctl.signal, cache: false, modelTier: 'default' }); };
    var parse = function (r) { var s = (Array.isArray(r && r.segments) ? r.segments : []).map(cleanPcSeg).filter(Boolean); if (s.length < 3 || pcWordCount(s) < 100) throw { code: 'invalid_json' }; return [r, s]; };
    var check = !!(o.question || brief), fixed = 0;
    step('Writing the script…');
    return ask().then(parse).then(null, function (err) {
      if (err && err.code === 'cancelled') throw err;
      if (err && err.code === 'prompt_too_large' && pool.length > 12) { pool = pool.slice(0, Math.ceil(pool.length / 2)); job.n = pool.length; return ask().then(parse); }
      if (!err || err.code === 'invalid_json') return ask().then(parse);
      throw err;
    }).then(function (rs) {
      var r = rs[0], segs = rs[1].filter(function (s) { return s.kind !== 'ident' && s.kind !== 'notebook'; });
      if (!check) return [r, segs];
      step('Fact-checking every line against your cards' + (brief ? ' and the checked research' : '') + '…');
      return pcFactCheck(segs, pool, brief, job.ctl.signal).then(function (fc) { fixed = fc.fixed; return [r, fc.segs]; });
    }).then(function (rs) {
      var r = rs[0], segs = rs[1];
      var at = segs[0] && segs[0].kind === 'cold' ? 1 : 0;
      segs = segs.slice(0, at).concat([pcIdent(th)]).concat(segs.slice(at));
      var c = pcCoverage(segs, pool, arr(r.offTopic, 60, 120), { extra: pcBriefNames(brief), strict: check });
      if (c.segs.length < 3) throw new Error('too little of the script survived the fact-check — try again');
      var id = o.id || uid('pc'), shared = pcResWhere() === 'shared';
      var studio = pcStudioOn() && pc.studioModel !== 'off' && !(shared && !o.id && pcCapped());
      var p = sanitizePodcast({ id: id, title: s_(r.title, 120) || label, topic: o.question ? 'Exam question' : label, module: o.module || (pool[0] && pool[0].module) || '', length: len, createdAt: nowISO(),
        theme: th, question: o.question || '', refs: brief ? brief.points : [], unconfirmed: brief ? brief.unconfirmed : [], checked: check ? fixed + c.cut : -1,
        cardIds: pool.map(function (e) { return e.id; }), coverage: c.cov, skipped: c.skipped, segs: c.segs,
        studio: studio ? { status: 'queued', model: pc.studioModel, at: nowISO() } : null });
      var capped = pcStudioOn() && pc.studioModel !== 'off' && !p.studio;
      return savePodcast(p).then(function () {
        if (o.fg) pc.job = null;
        if (capped) pcCapToast();
        if (p.studio) { pcStudioPoke(); pcSharedSend(p); }
        else if (o.res && o.res.shared) pcSqRef().doc(id).set({ podId: id, title: p.title, at: nowISO(), status: 'done' }).then(null, function () {});
        renderPodcastCount();
        if (o.fg) pcOpen(p); else if (!$('#pcModal').hidden && pc.view === 'list') renderPodcast();
        toast('New episode: “' + p.title + '”.' + (check ? ' Fact-checked' + (fixed + c.cut ? ': ' + (fixed + c.cut) + ' line' + (fixed + c.cut === 1 ? '' : 's') + ' corrected or cut.' : ', nothing to correct.') : ''), { type: 'success' });
        return p;
      });
    }).then(null, function (err) {
      if (err && err.code === 'cancelled') { if (!o.fg) throw err; return; }
      if (err && (err.code === 'not_granted' || err.code === 'sampling_disabled')) claudeCaps.sample = null;
      var msg = err && err.message && !err.code ? err.message : sampleErrorText(err);
      if (!o.fg) throw new Error(msg);
      job.error = msg; renderPodcast();
    });
  }
  function pcWordCount(segs) { return segs.reduce(function (n, s) { return n + pcSegText(s).split(/\s+/).length; }, 0); }
  function pcEstSeg(sg) { return sg.lines.reduce(function (n, l) { return n + l.text.split(/\s+/).length / 2.65 + 0.35 + l.pause + (l.roar ? 1.6 : 0); }, 0) + ({ ident: 9, outro: 6, live: 2, phonein: 1.5, check: 1.8 }[sg.kind] || 1.4); }

  /* ---- recording (the on-device voices + the sound desk) ---- */
  function pcVoice(who, sg) {
    if (who === 'caller' && !pc.voices.caller) return sg && sg.caller && sg.caller.gender === 'f' ? 'af_heart' : 'bm_daniel';
    var v = pc.voices[who]; return v && (PV_VOICES[v] || PV_CAST[v]) ? v : PC_CAST[who].pv;
  }
  function pcSig(p) { return p.id + '|' + Object.keys(PC_CAST).map(function (w) { return pc.voices[w] || PC_CAST[w].pv; }).join(',') + '|1'; }
  function pcChunks(t) {
    var ss = String(t).match(/[^.!?]+[.!?]+["”’')]*\s*|[^.!?]+$/g) || [t], out = [], cur = '';
    ss.forEach(function (x) { if (cur && (cur + x).length > 230) { out.push(cur.trim()); cur = ''; } cur += x; });
    if (cur.trim()) out.push(cur.trim());
    return out.length ? out : [String(t)];
  }
  function pcRecord(p, local) {
    if (!local && pcStudioReady(p)) return pcStudioLoad(p);
    var sig = pcSig(p);
    if (pc.rec && pc.rec.sig === sig) return pc.rec;
    if (pc.rec) pc.rec.cancelled = true;
    var rec = pc.rec = { sig: sig, p: p, clips: {}, parts: [], durs: p.segs.map(pcEstSeg), times: [], full: null, done: false, error: '', step: '', cancelled: false, made: 0 };
    pcIdb('get', 'ep:' + sig).then(function (hit) {
      if (rec.cancelled) return;
      if (hit && hit.blob && Array.isArray(hit.durs) && hit.durs.length === p.segs.length) { rec.full = hit.blob; rec.durs = hit.durs; rec.times = hit.times || []; rec.done = true; rec.made = p.segs.length; pcRecUpdate(); return; }
      if (!pvAvailable()) { rec.error = 'This browser can\'t record episodes (open the app in claude.ai in Safari, Chrome or the Claude app).'; pcRecUpdate(); return; }
      rec.step = pv.state === 'ready' ? '' : 'Getting the studio voices ready…'; pcRecUpdate();
      return pvStart(function (txt, pct) { rec.step = txt === 'Ready' ? '' : txt.replace('the phone voice', 'the studio voices') + (pct ? ' ' + pct + '%' : ''); pcRecUpdate(); }).then(function () {
        var pcm = [];
        return p.segs.reduce(function (chain, sg, i) {
          return chain.then(function () {
            if (rec.cancelled) throw { code: 'cancelled' };
            rec.step = 'Recording ' + (i + 1) + ' of ' + p.segs.length + ': ' + sg.title; pcRecUpdate();
            return pcRecordSeg(p, sg, i, rec, 0).then(function (mix) {
              if (rec.cancelled) throw { code: 'cancelled' };
              return pcEncode(mix.audio).then(function (enc) {
                rec.parts[i] = enc.blob; rec.durs[i] = mix.dur; rec.times[i] = mix.times; rec.made = i + 1; rec.type = enc.type;
                if (enc.type === 'wav') pcm[i] = pcInt16(mix.audio);
                pcRecUpdate();
              });
            });
          });
        }, Promise.resolve()).then(function () {
          if (rec.type === 'wav') { var n = pcm.reduce(function (a, x) { return a + x.length; }, 0), all = new Int16Array(n), at = 0; pcm.forEach(function (x) { all.set(x, at); at += x.length; }); rec.full = pcWav(all); }
          else rec.full = new Blob(rec.parts, { type: 'audio/mpeg' });
          rec.done = true; rec.step = '';
          pcIdb('put', 'ep:' + sig, { blob: rec.full, durs: rec.durs, times: rec.times, type: rec.type });
          pcRecUpdate();
        });
      });
    }).then(null, function (err) {
      if (rec.cancelled || (err && err.code === 'cancelled')) return;
      rec.error = (err && err.message) || 'The episode couldn\'t be recorded on this device.'; pcRecUpdate();
    });
    return rec;
  }
  // The studio recording: fetched once from the app's own storage, then kept in this browser for offline listening.
  function pcStudioLoad(p) {
    var st = p.studio, sig = 'studio:' + st.url;
    if (pc.rec && pc.rec.sig === sig) return pc.rec;
    if (pc.rec) pc.rec.cancelled = true;
    var rec = pc.rec = { sig: sig, p: p, studio: true, clips: {}, parts: [], durs: st.durs.slice(), times: st.times, full: null, done: false, error: '', step: 'Fetching the studio recording…', cancelled: false, made: 0, type: 'mp3' };
    pcIdb('get', sig).then(function (hit) {
      if (rec.cancelled) return null;
      if (hit && hit.blob) return hit.blob;
      return fetch(st.url).then(function (r) { if (!r.ok) throw new Error('The studio recording couldn\'t be downloaded (' + r.status + ').'); return r.blob(); })
        .then(function (b) { pcIdb('put', sig, { blob: b }); return b; });
    }).then(function (b) {
      if (rec.cancelled || !b) return;
      rec.full = b.type ? b : new Blob([b], { type: 'video/mp4' }); rec.type = /mpeg/.test(rec.full.type) ? 'mp3' : 'm4a'; rec.done = true; rec.made = p.segs.length; rec.step = ''; pcRecUpdate();
    }, function (err) { if (!rec.cancelled) { rec.error = (err && err.message) || 'The studio recording couldn\'t be loaded.'; pcRecUpdate(); } });
    return rec;
  }
  // Ask the engines for every line of segment i (they work through the queue in order).
  function pcSegClips(p, i) {
    var sg = p.segs[i];
    return Promise.all(sg.lines.map(function (l, li) {
      var voice = pcVoice(l.who, sg), speed = Math.round(PC_CAST[l.who].speed * (l.tone === 'up' ? 1.07 : l.tone === 'calm' ? 0.94 : 1) * (1 + 0.04 * (l.hype || 0)) * 100) / 100;
      return Promise.all(pcChunks(pcSay(l.text)).map(function (ch, k) { return pvSay('pc|' + p.id + '|' + i + '|' + li + '|' + k + '|' + voice + '|' + speed, ch, voice, speed, false, true); })).then(function (parts) {
        parts = parts.map(pcTrim);
        var gap = Math.round(PC_SR * 0.09), n = parts.reduce(function (a, x) { return a + x.length; }, 0) + gap * (parts.length - 1), audio = new Float32Array(n), at = 0;
        parts.forEach(function (x) { audio.set(x, at); at += x.length + gap; });
        return { li: li, who: l.who, kind: PC_CAST[l.who].kind, audio: audio, pause: l.pause, roar: l.roar, over: l.over, under: l.under, hype: l.hype || 0 };
      });
    }));
  }
  function pcRecordSeg(p, sg, i, rec, tries) {
    var get = function (k) { if (!rec.clips[k]) { rec.clips[k] = pcSegClips(p, k); rec.clips[k].then(null, function () {}); } return rec.clips[k]; };
    var cur = get(i);
    // While this segment is mixed and encoded, the engines are already working on the next two.
    [i + 1, i + 2].forEach(function (k) { if (p.segs[k]) get(k); });
    return cur.then(function (cs) { rec.clips[i] = null; return pcMixSegment(Object.assign({}, sg, { amb: pcT(p).amb, venue: pcT(p).venue }), cs, { seed: i + 1 }); }, function (err) {
      // Another window (an explainer video) may have cleared the voice queue: try again.
      if (!rec.cancelled && err && err.code === 'stopped' && tries < 2) { rec.clips = {}; return pcRecordSeg(p, sg, i, rec, tries + 1); }
      throw err;
    });
  }
  // The voice adds silence before and after each sentence; trim it, so the talk flows like live radio.
  function pcTrim(a) {
    // Find speech by its loudness over 10 ms windows (not single samples), relative to this clip's own peak, and keep a generous
    // margin after the last sound, so soft endings ("s", "t", "th") and breaths are never clipped.
    var w = Math.round(PC_SR * 0.01), n = Math.floor(a.length / w), env = new Float32Array(n), peak = 0;
    for (var i = 0; i < n; i++) { var sum = 0; for (var j = i * w; j < (i + 1) * w; j++) sum += a[j] * a[j]; env[i] = Math.sqrt(sum / w); if (env[i] > peak) peak = env[i]; }
    if (!peak || n < 20) return a;
    var th = Math.max(0.003, peak * 0.03), s0 = 0, e0 = n - 1;
    while (s0 < e0 && env[s0] < th) s0++;
    while (e0 > s0 && env[e0] < th) e0--;
    return a.subarray(Math.max(0, (s0 - 8) * w), Math.min(a.length, (e0 + 30) * w));
  }
  function pcStarts() { var s = [], at = 0; (pc.rec ? pc.rec.durs : []).forEach(function (d) { s.push(at); at += d; }); s.push(at); return s; }
  function pcRecUpdate() {
    var rec = pc.rec;
    if (!rec || rec !== pc.rec) return;
    if (pc.wait != null && pcReady(pc.wait)) { var t = pc.wait; pc.wait = null; pcPlayAt(t); }
    // Switch to the whole-episode file once it's made (keeps your place).
    if (rec.full && pc.url && pc.pi !== -2) { var at = pcNow(), was = pc.playing; pcLoad(-2); pc.audio.currentTime = at; if (was) pcAudioPlay(); }
    pcUI();
  }

  /* ---- the player (one <audio>, so it keeps playing with the screen locked) ---- */
  function pcEl() {
    if (pc.audio) return pc.audio;
    var a = pc.audio = new Audio(); a.preload = 'auto';
    a.addEventListener('ended', function () {
      if (pc.pi >= 0 && !pcQuizWaiting() && pcQuizSeg(pc.pi)) { pcQuizStop(pc.pi); return; }
      if (pc.pi >= 0) { var nx = pc.pi + 1, st = pcStarts(); if (nx < pc.cur.segs.length) { if (pc.rec.parts[nx]) pcPlayAt(st[nx]); else { pc.wait = st[nx]; pcUI(); } return; } }
      pc.playing = false; pc.ended = true; pcUI();
    });
    a.addEventListener('timeupdate', function () { pcTick(); });
    a.addEventListener('play', function () { pc.playing = true; pcUI(); });
    a.addEventListener('pause', function () { if (!a.ended && pc.wait == null && !pc.quizStopping) { pc.playing = false; pcUI(); } });
    return a;
  }
  function pcReady(t) { var r = pc.rec; if (!r) return false; if (r.full) return true; var st = pcStarts(); for (var i = 0; i < r.durs.length; i++) if (t < st[i + 1] - 0.05) return !!r.parts[i]; return false; }
  function pcLoad(i) {
    var a = pcEl(), blob = i === -2 ? pc.rec.full : pc.rec.parts[i];
    if (pc.url) URL.revokeObjectURL(pc.url);
    pc.url = URL.createObjectURL(blob); pc.pi = i; a.src = pc.url; a.playbackRate = pc.rate; a.defaultPlaybackRate = pc.rate;
  }
  function pcNow() { var a = pc.audio; if (!a || !pc.url) return pc.pos || 0; return pc.pi === -2 ? a.currentTime : pcStarts()[pc.pi] + a.currentTime; }
  function pcAudioPlay() { var a = pcEl(); a.playbackRate = pc.rate; var pr = a.play(); if (pr && pr.then) pr.then(null, function () { pc.playing = false; pcUI(); }); pcMedia(); }
  function pcPlayAt(t) {
    if (!pc.rec) return;
    pc.ended = false; pc.pos = t;
    if (pc.rec.full) { if (pc.pi !== -2) pcLoad(-2); var a = pcEl(), seek = function () { a.currentTime = t; }; if (a.readyState >= 1) seek(); else a.addEventListener('loadedmetadata', seek, { once: true }); pcAudioPlay(); return; }
    var st = pcStarts(), i = 0; while (i < pc.rec.durs.length - 1 && t >= st[i + 1]) i++;
    if (!pc.rec.parts[i]) { pc.wait = t; pc.playing = true; pcUI(); return; }
    pc.wait = null;
    if (pc.pi !== i) pcLoad(i);
    var el = pcEl(), off = Math.max(0, t - st[i]), go = function () { el.currentTime = off; };
    if (el.readyState >= 1) go(); else el.addEventListener('loadedmetadata', go, { once: true });
    pcAudioPlay();
  }
  function pcPause() { pc.wait = null; if (pc.live) { pcLivePause(); return; } if (pc.audio) pc.audio.pause(); pc.playing = false; pcUI(); }
  // A call on air pauses and resumes like the show itself (play button, space bar, lock screen).
  function pcCallToggle() { var a = pc.callAudio; if (!a || !pc.callPlaying) return false; if (a.paused) { var pr = a.play(); if (pr && pr.then) pr.then(null, function () {}); } else a.pause(); return true; }
  function pcCallEnd() { if (!pc.callPlaying) return; var was = pc.callResume; pc.callAudio.pause(); pc.callPlaying = null; pcCallUI(); pcUI(); if (was) pcPlayAt(pcNow()); }
  function pcToggle() {
    if (!pc.cur) return;
    if (pcCallToggle()) return;
    if (pc.quiz && pc.quiz.phase === 'ask') { pcQuizSubmit(); return; }
    if (pc.engine === 'claude' && pc.tts) { if (pc.live) pcLivePause(); else pcLivePlay(pc.seg || 0); return; }
    if (pc.playing) pcPause(); else pcPlayAt(pc.ended ? 0 : pcNow());
  }
  function pcStop() { if (pc.quiz && pc.quiz.phase === 'ask') pcQuizClose(); if (pc.callAudio) { pc.callAudio.pause(); pc.callPlaying = null; } pc.wait = null; pcLiveStop(); if (pc.audio) { pc.audio.pause(); } pc.playing = false; pcMini(); }
  function pcSegAt(t) { var st = pcStarts(), i = 0; while (i < st.length - 2 && t >= st[i + 1]) i++; return i; }
  function pcLineAt(si, t) { var tm = pc.rec && pc.rec.times[si], st = pcStarts()[si], li = 0; if (!tm) return null; for (var k = 0; k < tm.length; k++) if (t >= st + tm[k] - 0.1) li = k; return li; }
  function pcTick() {
    if (!pc.cur || pc.live) return;
    var t = pcNow(), si = pcSegAt(t), li = pcLineAt(si, t);
    if (pc.callNext && pc.playing && si !== pc.callAtSeg) { pcCallPlay(pc.callNext); return; }
    if (pc.playing && !pcQuizWaiting() && pcQuizSeg(si) && t >= pcStarts()[si + 1] - 0.45) { pcQuizStop(si); return; }
    var bar = $('#pcFill'), lab = $('#pcTime'), tot = pcStarts().slice(-1)[0];
    if (bar) bar.style.width = Math.min(100, t / Math.max(1, tot) * 100) + '%';
    if (lab) lab.textContent = pcFmt(t) + ' / ' + (pc.rec && pc.rec.done ? '' : '~') + pcFmt(tot);
    if (si !== pc.seg || li !== pc.line) { pc.seg = si; pc.line = li; pcNowShow(); }
    if ('mediaSession' in navigator && navigator.mediaSession.setPositionState && pc.rec && pc.rec.done) { try { navigator.mediaSession.setPositionState({ duration: tot, position: Math.min(t, tot), playbackRate: pc.rate }); } catch (e) { /* ignore */ } }
  }
  function pcFmt(s) { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); }
  function pcSkip(d) { if (pc.live) return; var tot = pcStarts().slice(-1)[0]; var t = Math.max(0, Math.min(tot - 0.5, pcNow() + d)); if (pc.playing || pc.wait != null) pcPlayAt(t); else { pc.pos = t; if (pc.rec && pc.rec.full) { if (pc.pi !== -2) pcLoad(-2); pc.audio.currentTime = t; } pcTick(); } }
  function pcGoSeg(i) {
    i = Math.max(0, Math.min(pc.cur.segs.length - 1, i));
    if (pc.engine === 'claude' && pc.tts) { pcLivePlay(i); return; }
    pcPlayAt(pcStarts()[i] + 0.01);
  }
  // Lock-screen / headphone controls and artwork.
  function pcMedia() {
    if (!('mediaSession' in navigator) || !pc.cur) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({ title: pc.cur.title, artist: pcT(pc.cur).show + ' · Ratio FM', album: pc.cur.topic, artwork: pc.art ? [{ src: pc.art, sizes: '512x512', type: 'image/png' }] : [] });
      var h = { play: function () { if (pc.callPlaying) { if (pc.callAudio.paused) pcCallToggle(); return; } pcToggle(); }, pause: function () { if (pc.callPlaying) { if (!pc.callAudio.paused) pcCallToggle(); return; } pcPause(); }, seekbackward: function () { pcSkip(-15); }, seekforward: function () { pcSkip(30); }, previoustrack: function () { pcGoSeg(pc.seg - 1); }, nexttrack: function () { pcGoSeg(pc.seg + 1); } };
      Object.keys(h).forEach(function (k) { try { navigator.mediaSession.setActionHandler(k, h[k]); } catch (e) { /* not supported */ } });
    } catch (e) { /* ignore */ }
  }
  function pcCover(p, big) {
    var mod = { contract: ['#1e3c72', '#2a5298'], tort: ['#0f5132', '#1d8a5a'], criminal: ['#5a1414', '#a83232'], els: ['#3b1f5c', '#6a3fa0'] }[p.module] || ['#14213d', '#2c3e70'];
    var words = p.title.split(' '), rows = [], cur = '';
    words.forEach(function (w) { if ((cur + ' ' + w).trim().length > 16 && cur) { rows.push(cur); cur = w; } else cur = (cur + ' ' + w).trim(); });
    if (cur) rows.push(cur); rows = rows.slice(0, 4);
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"' + (big ? '' : ' class="pc-cover-svg"') + '><defs><linearGradient id="pcg' + (big ? 'b' : '') + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + mod[0] + '"/><stop offset="1" stop-color="' + mod[1] + '"/></linearGradient></defs>' +
      '<rect width="512" height="512" rx="' + (big ? 0 : 36) + '" fill="url(#pcg' + (big ? 'b' : '') + ')"/>' +
      pcMotif(p) +
      '<g transform="translate(46 54)"><rect width="150" height="44" rx="22" fill="#ff3b3b"/><circle cx="24" cy="22" r="7" fill="#fff"/><text x="40" y="30" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="20" fill="#fff">RATIO FM</text></g>' +
      '<text x="466" y="84" text-anchor="end" font-family="Arial,sans-serif" font-weight="700" font-size="18" fill="rgba(255,255,255,.75)" letter-spacing="3">' + esc(pcT(p).show.toUpperCase()) + '</text>' +
      rows.map(function (r, i) { return '<text x="46" y="' + (190 + i * 58) + '" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="48" fill="#fff">' + esc(r) + '</text>'; }).join('') +
      '<text x="46" y="470" font-family="Arial,sans-serif" font-size="20" fill="rgba(255,255,255,.8)">with Jess &amp; Marcus</text>' +
      '<g transform="translate(400 430)" fill="#fff" opacity=".85">' + [14, 30, 22, 38, 18].map(function (h, i) { return '<rect x="' + (i * 12) + '" y="' + (-h) + '" width="7" height="' + h + '" rx="3"/>'; }).join('') + '</g></svg>';
  }
  function pcMakeArt(p) {
    pc.art = '';
    try {
      var img = new Image(), c = document.createElement('canvas'); c.width = c.height = 512;
      img.onload = function () { try { c.getContext('2d').drawImage(img, 0, 0, 512, 512); pc.art = c.toDataURL('image/png'); if (pc.playing) pcMedia(); } catch (e) { /* ignore */ } };
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(pcCover(p, true));
    } catch (e) { /* ignore */ }
  }
  // A small bar to control the show while the window is closed.
  function pcMini() {
    var bar = $('#pcMini');
    var onCall = !!(pc.callPlaying && pc.callAudio), show = pc.cur && (pc.playing || pc.live || onCall) && $('#pcModal').hidden;
    if (!show) { if (bar) bar.hidden = true; return; }
    if (!bar) { bar = document.createElement('div'); bar.id = 'pcMini'; bar.className = 'pc-mini'; document.body.appendChild(bar); bar.addEventListener('click', function (ev) { var b = ev.target.closest('[data-pcm]'); var a = b && b.getAttribute('data-pcm'); if (a === 'toggle') pcToggle(); else if (a === 'stop') pcStop(); else openPodcast(); }); }
    bar.hidden = false;
    bar.innerHTML = '<span class="pc-mini-dot"></span><span class="pc-mini-t"><b>Ratio FM</b> ' + esc(pc.cur.title) + '</span><button type="button" class="btn btn-sm" data-pcm="toggle">' + ((onCall ? !pc.callAudio.paused : pc.playing && !pc.lpaused) ? '❚❚' : '▶') + '</button><button type="button" class="btn btn-sm btn-ghost" data-pcm="stop" aria-label="Stop">✕</button>';
  }

  /* ---- live studio voices (Claude's tts, on a computer) ---- */
  function pcLoadTts() {
    if (pc.ttsTried) return Promise.resolve(pc.tts);
    pc.ttsTried = true;
    if (!window.claude || typeof window.claude.use !== 'function') return Promise.resolve(null);
    return window.claude.use('tts').then(function (t) {
      pc.tts = t || null;
      if (t) {
        t.onLine(function (e) { var m = pc.live && e.id && /^p(\d+)_(\d+)$/.exec(e.id); if (m) { pc.seg = +m[1]; pc.line = +m[2]; pcNowShow(); } });
        t.onState(function (e) {
          if (!pc.live) return;
          if (e.state === 'paused') { pc.lpaused = true; pcUI(); } else if (e.state === 'speaking' && pc.lpaused) { pc.lpaused = false; pcUI(); }
          if (e.state === 'idle' && (e.reason === 'not_granted' || e.reason === 'unavailable')) { pcLiveStop(); pc.engine = 'record'; pcUI(); toast('The studio voices aren\'t available here, so the recorded episode will play instead.'); }
        });
      }
      return pc.tts;
    }, function () { pc.tts = null; return null; });
  }
  function pcFxBuffer(sg, part) {
    // Render the music or sting for a segment once, to play live under the Claude voices.
    var amb = pc.cur ? pcT(pc.cur).amb : 'crowd', venue = pc.cur ? pcT(pc.cur).venue || '' : '', key = sg.kind + '|' + part + '|' + amb + '|' + venue; pc.fx = pc.fx || {};
    if (pc.fx[key]) return pc.fx[key];
    pcAmb = amb; pcVenue = venue || (amb === 'crowd' ? 'stadium' : amb === 'quiet' ? 'wild' : 'room');
    var len = part === 'theme' ? 11 : part === 'outro' ? 7 : part === 'crowd' ? 14 : 3, ctx = pcOffline(len);
    if (part === 'theme') pcTheme(ctx, ctx.destination, 0.05, 0, 0.6);
    else if (part === 'outro') pcTheme(ctx, ctx.destination, 0.05, 2, 0.6);
    else if (part === 'crowd') pcCrowd(ctx, ctx.destination, 0, 14, 0.35, []);
    else pcSting(ctx, ctx.destination, sg.kind === 'live' ? 'stab' : sg.kind, 0.05);
    pc.fx[key] = pcRender(ctx);
    return pc.fx[key];
  }
  function pcFxPlay(buf, loop, vol) {
    var ctx = pvCtx(), b = ctx.createBuffer(1, buf.length, PC_SR); b.getChannelData(0).set(buf);
    var s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; s.loop = !!loop; g.gain.value = vol || 1; s.connect(g); g.connect(ctx.destination); s.start();
    pc.liveSrc.push(s);
    return new Promise(function (resolve) { s.onended = function () { resolve(); }; if (!loop) setTimeout(resolve, buf.length / PC_SR * 1000 + 200); });
  }
  function pcLivePlay(from) {
    var t = pc.tts; if (!t || !pc.cur) return;
    pcLiveStop(); if (pc.audio) pc.audio.pause();
    var tok = ++pc.liveTok, p = pc.cur; pc.live = true; pc.lpaused = false; pc.playing = true;
    try { if (pvCtx().state === 'suspended') pvCtx().resume(); } catch (e) { /* ignore */ }
    var still = function () { return tok === pc.liveTok; };
    var speakRun = function (i, lines) { return t.speak(lines.map(function (x) { return { text: pcSay(x.l.text), voice: pc.cv[x.l.who] || PC_CAST[x.l.who].cv, id: 'p' + i + '_' + x.li }; }), { rate: pc.rate }); };
    var playSeg = function (i) {
      if (!still()) return;
      if (i >= p.segs.length) { pc.live = false; pc.playing = false; pc.ended = true; pcUI(); return; }
      pc.seg = i; pc.line = 0; pcNowShow(); pcUI();
      var sg = p.segs[i], runs = [[]];
      sg.lines.forEach(function (l, li) { runs[runs.length - 1].push({ l: l, li: li }); if (l.pause) runs.push([]); });
      var before = sg.kind === 'ident' ? pcFxBuffer(sg, 'theme').then(function (b) { pcFxPlay(b); return new Promise(function (r) { setTimeout(r, 1900); }); })
        : ['tactics', 'case', 'var', 'quickfire', 'fulltime', 'phonein', 'explain', 'notebook'].indexOf(sg.kind) !== -1 ? pcFxBuffer(sg, 'sting').then(function (b) { return pcFxPlay(b); }) : Promise.resolve();
      var crowd = null;
      before.then(function () {
        if (sg.kind === 'live') pcFxBuffer(sg, 'crowd').then(function (b) { if (still()) { pcFxPlay(b, true, 0.5); crowd = pc.liveSrc[pc.liveSrc.length - 1]; } });
        return runs.reduce(function (ch, run) {
          return ch.then(function () {
            if (!still() || !run.length) return;
            return speakRun(i, run).then(function () {
              var last = run[run.length - 1].l;
              if (last.pause && still()) { var c2 = pcOffline(last.pause + 0.2); for (var x = 0; x < last.pause * 2; x++) pcClock(c2, c2.destination, 0.1 + x * 0.5, 0.35, x % 2); return pcRender(c2).then(function (b) { return pcFxPlay(b); }); }
            });
          });
        }, Promise.resolve());
      }).then(function () {
        if (crowd) { try { crowd.stop(); } catch (e) { /* ignore */ } }
        if (sg.kind === 'outro' && still()) return pcFxBuffer(sg, 'outro').then(function (b) { return pcFxPlay(b); });
      }).then(function () { return still() && pcQuizSeg(i) ? pcQuizAsk(i) : null; }).then(function () { playSeg(i + 1); }, function () { if (still()) { pc.live = false; pc.playing = false; pcUI(); } });
    };
    playSeg(from || 0);
  }
  function pcLivePause() {
    if (!pc.tts) return;
    var ctx = pvCtx();
    if (pc.lpaused) { pc.tts.resume().then(null, function () {}); try { ctx.resume(); } catch (e) { /* ignore */ } pc.lpaused = false; }
    else { pc.tts.pause().then(null, function () {}); try { ctx.suspend(); } catch (e) { /* ignore */ } pc.lpaused = true; }
    pcUI();
  }
  function pcLiveStop() {
    if (!pc.live && !pc.liveSrc.length) return;
    pc.liveTok++; pc.live = false; pc.lpaused = false;
    pc.liveSrc.forEach(function (s) { try { s.onended = null; s.stop(); } catch (e) { /* ignore */ } }); pc.liveSrc = [];
    try { if (pvCtx().state === 'suspended') pvCtx().resume(); } catch (e) { /* ignore */ }
    if (pc.tts) pc.tts.stop().then(null, function () {});
  }

  /* ---- "Your Turn": quiz check-ins while you listen ----
     A "check" segment ends on a question to you. The show stops (the hosts go quiet), you get 30 seconds to type an answer
     (or press Submit sooner), then it plays on into "The Answer", where the hosts give it. Meanwhile Claude marks what you
     wrote against your own cards and the model answer (never anything else), and it counts in your study memory. */
  var PC_QUIZ_SECS = 30;
  function pcQuizWaiting() { return !!(pc.quiz && pc.quiz.phase === 'ask'); }   // a result panel left open never blocks the next check-in
  function pcQuizSeg(i) { var sg = pc.cur && pc.cur.segs[i]; return sg && sg.kind === 'check' && sg.quiz && pc.quizOn && !pc.quizDone[i] ? sg : null; }
  // The recorded episode: pause at the end of the check-in, then carry on from the start of the next segment.
  function pcQuizStop(i) {
    pc.quizStopping = true; if (pc.audio) pc.audio.pause(); pc.quizStopping = false;
    var cur = pc.cur;
    pcQuizAsk(i).then(function () { if (pc.cur === cur && !pc.playing && pc.wait == null) pcPlayAt(pcStarts()[i + 1] + 0.01); });
  }
  function pcQuizAsk(i) {
    var sg = pc.cur.segs[i], n = pc.cur.segs.filter(function (x) { return x.quiz; }), k = n.indexOf(sg);
    pcQuizClose();
    return new Promise(function (resolve) {
      var qz = pc.quiz = { i: i, q: sg.quiz.q, a: sg.quiz.a, cards: sg.quiz.cards, num: k + 1, of: n.length, left: PC_QUIZ_SECS, typed: '', phase: 'ask', go: resolve };
      qz.timer = setInterval(function () {
        if (pc.quiz !== qz) { clearInterval(qz.timer); return; }
        qz.left--; var el = $('#pcQuizLeft'); if (el) el.textContent = qz.left + 's';
        var bar = $('#pcQuizBar'); if (bar) bar.style.width = (qz.left / PC_QUIZ_SECS * 100) + '%';
        if (qz.left <= 0) pcQuizSubmit();
      }, 1000);
      // Listening with the window closed: bring the player back so you can answer.
      var m = $('#pcModal'); if (m && m.hidden) { pc.view = 'play'; openPodcast(); }
      pcQuizUI(); pcUI();
      setTimeout(function () { var ta = $('#pcQuizA'); if (ta && pc.quiz === qz) try { ta.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }, 60);
      if ('mediaSession' in navigator) try { navigator.mediaSession.metadata && (navigator.mediaSession.metadata.artist = 'Your Turn: answer on screen'); } catch (e) { /* ignore */ }
    });
  }
  function pcQuizSubmit(skip) {
    var qz = pc.quiz; if (!qz || qz.phase !== 'ask') return;
    clearInterval(qz.timer);
    var ta = $('#pcQuizA'); if (ta) qz.typed = ta.value;
    qz.typed = skip ? '' : String(qz.typed || '').trim().slice(0, 2000);
    pc.quizDone[qz.i] = true;
    qz.phase = qz.typed ? (claudeCaps.sample ? 'marking' : 'self') : 'skipped';
    var go = qz.go; qz.go = null;
    pcQuizUI();
    if (go) go();   // the hosts carry on with the answer while it's marked
    if (qz.phase === 'marking') pcQuizMark(qz);
  }
  function pcQuizCards(qz) { return (qz.cards || []).map(byId).filter(Boolean); }
  function pcQuizPrompt(qz) {
    var cards = pcQuizCards(qz);
    return [
      'PODCAST CHECK-IN MARK',
      'A law student listening to a revision podcast was asked a quick check-in question and typed an answer in 30 seconds. Mark it fairly: judge ONLY against the model answer and the student\'s own revision cards below; do not add, assume or correct law from anywhere else. It is a quick spoken-style check, so reward the right idea in their own words and don\'t penalise spelling or brevity. UK spelling.',
      '', 'QUESTION: ' + qz.q, 'MODEL ANSWER: ' + qz.a, '',
      cards.length ? cards.map(function (c) { return 'CARD [' + c.id + ']\n' + entryNotes(c); }).join('\n\n') : '(no cards)',
      '', 'STUDENT\'S ANSWER\n' + qz.typed, '',
      'Reply with ONLY JSON: {"verdict": "knew" | "partly" | "missed", "feedback": "one or two encouraging sentences: what they got right and the one thing to fix", "missed": [key points from the model answer they left out, each under 15 words, at most 3], "wrong": [anything they said that contradicts the cards, at most 2]}'
    ].join('\n');
  }
  function pcQuizMark(qz) {
    claudeCaps.sample.json(pcQuizPrompt(qz), { modelTier: 'quick', cache: false }).then(function (r) {
      var list = function (x) { return (Array.isArray(x) ? x : []).map(function (v) { return cleanString(v, 200); }).filter(Boolean).slice(0, 3); };
      qz.verdict = r && ['knew', 'partly', 'missed'].indexOf(r.verdict) !== -1 ? r.verdict : 'partly';
      qz.feedback = cleanString(r && r.feedback, 500); qz.missed = list(r && r.missed); qz.wrong = list(r && r.wrong);
      qz.phase = 'done'; pcQuizRecord(qz); pcQuizUI();
    }, function (err) {
      if (err && (err.code === 'not_granted' || err.code === 'sampling_disabled')) claudeCaps.sample = null;
      qz.phase = 'self'; qz.error = sampleErrorText(err); pcQuizUI();
    });
  }
  function pcQuizSelf(v) { var qz = pc.quiz; if (!qz || qz.phase !== 'self') return; qz.verdict = v === 'knew' || v === 'partly' ? v : 'missed'; qz.phase = 'done'; qz.self = true; pcQuizRecord(qz); pcQuizUI(); }
  // It counts like a quick-test card: knew 1, partly 0.5, missed 0 (feeds your weak spots and suggestions).
  function pcQuizRecord(qz) {
    pc.quizLog.push({ i: qz.i, verdict: qz.verdict });
    var score = qz.verdict === 'knew' ? 1 : qz.verdict === 'partly' ? 0.5 : 0;
    if (typeof memoryFlash === 'function') pcQuizCards(qz).forEach(function (c) { try { memoryFlash(c.id, score); } catch (e) { /* ignore */ } });
  }
  // Closing never restarts the show (switching episode, stopping): a check-in still waiting is simply dropped.
  function pcQuizClose() { if (pc.quiz) { clearInterval(pc.quiz.timer); pc.quiz = null; } pcQuizUI(); }
  function pcQuizUI() { var el = $('#pcQuiz'); if (el) el.innerHTML = pcQuizHTML(); }
  function pcQuizHTML() {
    var qz = pc.quiz; if (!qz) return '';
    var head = '<div class="pc-quiz-head"><b>🎯 Your Turn</b><span>Check-in ' + qz.num + ' of ' + qz.of + '</span>' + (qz.phase === 'ask' ? '<span class="pc-quiz-left" id="pcQuizLeft">' + qz.left + 's</span>' : '<button type="button" class="btn btn-sm btn-ghost" data-pc="quizClose" title="Close">✕</button>') + '</div>';
    var q = '<p class="pc-quiz-q">' + esc(qz.q) + '</p>';
    if (qz.phase === 'ask') return '<div class="pc-quiz">' + head + '<div class="pc-quiz-clock"><i id="pcQuizBar" style="width:' + (qz.left / PC_QUIZ_SECS * 100) + '%"></i></div>' + q +
      '<textarea class="input" id="pcQuizA" rows="3" maxlength="2000" placeholder="Type your answer… (Enter to submit)">' + esc(qz.typed) + '</textarea>' +
      '<div class="pc-call-btns"><span class="muted pc-quiz-note">The hosts are waiting for you.</span><button type="button" class="btn btn-sm btn-ghost" data-pc="quizSkip">Skip</button><button type="button" class="btn btn-sm btn-primary" data-pc="quizSubmit">Submit</button></div></div>';
    var mine = qz.typed ? '<div class="pc-quiz-mine"><b>You said:</b> ' + esc(qz.typed) + '</div>' : '<div class="pc-quiz-mine muted">No answer this time.</div>';
    var model = '<div class="fl-check-sec model"><b>Model answer (from your cards)</b><p>' + esc(qz.a) + '</p></div>';
    var body = '';
    if (qz.phase === 'marking') body = '<div class="fl-check"><span><span class="spinner"></span> Claude is marking your answer against your cards…</span></div>';
    else if (qz.phase === 'self') body = '<div class="fl-check">' + (qz.error ? '<span class="warn">' + esc(qz.error) + '</span>' : '') + model + '<div class="pc-call-btns"><span class="muted">How did you do?</span><button type="button" class="btn btn-sm" data-pc="quizSelf" data-v="missed">✗ Not yet</button><button type="button" class="btn btn-sm" data-pc="quizSelf" data-v="partly">~ Partly</button><button type="button" class="btn btn-sm btn-primary" data-pc="quizSelf" data-v="knew">✓ Got it</button></div></div>';
    else if (qz.phase === 'skipped') body = '<div class="fl-check">' + model + '</div>';
    else {
      var word = { knew: '✓ You knew it', partly: '~ Partly there', missed: '✗ Not yet' }[qz.verdict];
      var sec = function (cls, title, items) { return items && items.length ? '<div class="fl-check-sec ' + cls + '"><b>' + title + '</b><ul>' + items.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>' : ''; };
      body = '<div class="fl-check v-' + qz.verdict + '"><div class="fl-check-head">' + (qz.self ? 'You marked it' : 'Claude\'s check') + ': <b>' + word + '</b>' + (qz.self ? '' : ' <small>(judged only against your cards)</small>') + '</div>' + (qz.feedback ? '<p>' + esc(qz.feedback) + '</p>' : '') + sec('miss', 'Also worth saying', qz.missed) + sec('bad', 'Not what your cards say', qz.wrong) + model + '</div>';
    }
    var score = pc.quizLog.length ? '<small class="muted">So far this episode: ' + pc.quizLog.filter(function (x) { return x.verdict === 'knew'; }).length + ' of ' + pc.quizLog.length + ' right' + (pc.quizLog.some(function (x) { return x.verdict === 'partly'; }) ? ', ' + pc.quizLog.filter(function (x) { return x.verdict === 'partly'; }).length + ' partly' : '') + '.</small>' : '';
    return '<div class="pc-quiz">' + head + q + mine + body + score + '</div>';
  }

  /* ---- the window ---- */
  function openPodcast() {
    pcLoadTts(); pcStorage(); pcDevice();
    if (pc.view !== 'gen' || !pc.job) pc.view = pc.cur && pc.view === 'play' ? 'play' : 'list';
    renderPodcast(); openModal($('#pcModal')); pcMini();
  }
  function pcOpen(p) {
    if (pc.cur && pc.cur.id !== p.id) { pcStop(); if (pc.url) { URL.revokeObjectURL(pc.url); pc.url = ''; } pc.pi = -1; if (pc.audio) pc.audio.removeAttribute('src'); }
    if (!pc.cur || pc.cur.id !== p.id) { pcQuizClose(); pc.quizDone = {}; pc.quizLog = []; }
    pc.cur = p; pc.seg = 0; pc.line = null; pc.pos = 0; pc.ended = false; pc.view = 'play';
    pcMakeArt(p);
    if (pc.rec && pc.rec.p && pc.rec.p.id !== p.id) { pc.rec.cancelled = true; pc.rec = null; }
    // Waiting for the studio: don't spend the phone's battery recording it again (unless asked: "Listen now").
    if ((pc.engine !== 'claude' || !pc.tts) && !(p.studio && !pcStudioReady(p) && p.studio.status !== 'failed')) pcRecord(p);
    renderPodcast();
  }
  // Wake the studio: fires the owner's "Ratio FM studio" scheduled task (a Claude Code cloud session that runs
  // scripts/STUDIO.md) through the Claude Code Remote connector. If that isn't allowed here, the episode simply waits
  // in the queue until the studio next runs.
  var PC_STUDIO_TRIGGER = 'trig_01H31C1DMzUm2bn3UKmkB2kw';
  function pcStudioPoke(why) {
    if (!window.claude || typeof window.claude.use !== 'function') return;
    pc.pokeErr = '';
    window.claude.use('mcp').then(function (m) {
      if (!m) { pc.pokeErr = 'unavailable'; return; }
      var trig = EDITION === 'friends' ? (pc.own && pc.own.trigger) : PC_STUDIO_TRIGGER;
      if (!trig) return;
      return m.callTool('Claude Code Remote', 'fire_trigger', { trigger_id: trig, text: why || 'An episode was just queued in the app.' });
    }).then(null, function (err) { pc.pokeErr = (err && (err.code || err.message)) || 'failed'; });
  }
  // Send this episode to the studio (again).
  function pcStudioQueue(p) {
    if (!pcStudioOn()) return;
    if (pcCapped()) { pcCapToast(); return; }
    var next = Object.assign({}, p, { studio: { status: 'queued', model: pc.studioModel === 'flash' ? 'flash' : 'pro', at: nowISO() } });
    savePodcast(sanitizePodcast(next)).then(function () { pc.cur = sanitizePodcast(next); pcUI(); toast('Sent to the studio. It appears here by itself when it\'s recorded.'); pcStudioPoke(); pcSharedSend(sanitizePodcast(next)); }, function () { toast('It couldn\'t be sent to the studio.', { type: 'error' }); });
  }
  function pcStudioHTML() {
    var p = pc.cur; if (!p || p.shared || !pcStudioOn()) return '';
    var st = p.studio, M = function (m) { return m === 'flash' ? 'Flash' : 'Pro'; };
    var sel = '<label class="vd-sel">Studio voices <select id="pcStudioModel"><option value="pro"' + (pc.studioModel === 'pro' ? ' selected' : '') + '>Google Pro (best)</option><option value="flash"' + (pc.studioModel === 'flash' ? ' selected' : '') + '>Google Flash (cheaper)</option><option value="off"' + (pc.studioModel === 'off' ? ' selected' : '') + '>Off (free voices only)</option></select></label>';
    if (pcStudioReady(p)) return '<div class="pc-studio-st ok">🎙 <b>Studio voices</b> (Google ' + M(st.model) + ')' + (st.at ? ' · ' + esc(new Date(st.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })) : '') + ' <button type="button" class="btn btn-sm btn-ghost" data-pc="studio">Re-record</button>' + sel + '</div>';
    if (st && (st.status === 'queued' || st.status === 'recording')) return '<div class="pc-studio-st">🎙 ' + (st.status === 'recording' ? '<b>Recording in the studio now…</b>' : '<b>Waiting for the studio</b> (Google ' + M(st.model) + ' voices). It appears here by itself when it\'s ready.' + (pcSharedOn() ? ' The studio checks for new episodes every hour from 8am to 10pm, so it\'s usually ready within the hour.' : EDITION === 'friends' ? ' Your studio records it the next time it runs' + (pc.own && pc.own.schedule ? ' (' + esc(pc.own.schedule) + ')' : '') + ', or straight away if you press <b>Run now</b> on your “Ratio FM studio” task in Claude.' : '')) +
      (pc.rec ? '' : ' <button type="button" class="btn btn-sm" data-pc="local">Listen now with the free voices</button>') + '</div>';
    return '<div class="pc-studio-st">' + (st && st.status === 'failed' ? '<span class="warn">The studio couldn\'t record it' + (st.error ? ': ' + esc(st.error) : '') + '</span> ' : 'Want human-sounding hosts? ') +
      '<button type="button" class="btn btn-sm btn-primary" data-pc="studio">🎙 Record with studio voices</button>' + sel + '</div>';
  }
  /* ---- friends' edition: each friend's own studio ---- */
  var PC_OWN_REPO = 'https://github.com/Joshbot5000/Law-Conversion-Course';
  var PC_OWN_GUIDE = 'law-revision-app/scripts/FRIEND_STUDIO_SETUP.md';
  function pcOwnPrompt() {
    return 'Set up my own Ratio FM studio for the Law Revision friends\' app, so my podcast episodes are recorded with Google\'s dialogue voices on my own Google Cloud account. ' +
      'Clone ' + PC_OWN_REPO + ' (branch add-law-revision-app; it is public) and follow ' + PC_OWN_GUIDE + ' step by step. I am not technical: guide me one step at a time.';
  }
  function pcOwnHTML() {
    if (EDITION !== 'friends') return '';
    if (store.mode !== 'cloud') return '<p class="muted pc-own-note">Want Google\'s human-sounding voices? You can set up your own studio once the app\'s owner gives you <b>Editor</b> access.</p>';
    if (pc.own && pc.own.on) return '<div class="pc-studio-st ok pc-own">🎙 <b>Your own studio is on.</b> New episodes are recorded with Google\'s voices on your own Google and Claude accounts' + (pc.own.schedule ? ' (it runs ' + esc(pc.own.schedule) + ')' : '') + '. <button type="button" class="btn btn-sm btn-ghost" data-pc="ownOff">Switch off</button></div>';
    if (pcSharedOn()) { var w = pcWeek(); return '<div class="pc-studio-st ok pc-own">🎙 <b>Studio voices are on.</b> ' + w.used + ' of ' + PC_WEEK_CAP + ' studio episodes used this week' + (w.left ? '.' : ' — new episodes use the free voices until ' + (w.next ? w.next.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' }) : 'next week') + '.') + '</div>'; }
    if (pc.own && pc.own.trigger) return '<div class="pc-studio-st pc-own">🎙 Your own studio is switched off. <button type="button" class="btn btn-sm" data-pc="ownOn">Switch on</button></div>';
    return '<div class="pc-studio-st pc-own">Want human-sounding hosts? <button type="button" class="btn btn-sm" data-pc="ownGuide">🎙 Set up your own studio</button></div>';
  }
  // The owner's Google free trial: what the studio has spent so far (estimated by the recorder from Google's prices; the studio
  // tasks add every recording to gcost/total). Exact figures: Google Cloud billing.
  var PC_TRIAL_USD = 300, PC_GBP = 0.79;
  function pcGcostHTML() {
    var g = pc.gcost;
    if (!g || typeof g.usd !== 'number') return '<div id="pcGcost"></div>';
    var usd = Math.max(0, g.usd), pct = Math.min(100, usd / PC_TRIAL_USD * 100), fr = g.friends && typeof g.friends.n === 'number' ? g.friends : { n: 0, usd: 0 };
    var money = function (v) { return '$' + v.toFixed(2) + ' (≈£' + (v * PC_GBP).toFixed(2) + ')'; };
    return '<div id="pcGcost" class="pc-store' + (pct > 80 ? ' full' : '') + '"><div><b>Google free trial</b> about ' + money(usd) + ' of $' + PC_TRIAL_USD + ' used · ' + plural(num(g.episodes, 0), 'recording') +
      (fr.n ? ' (' + fr.n + ' for friends, ' + money(num(fr.usd, 0)) + ')' : '') + '</div><div class="pc-prog"><i style="width:' + pct.toFixed(1) + '%"></i></div>' +
      '<small>An estimate from each recording\'s length and Google\'s prices' + (g.backfill ? ', including an estimate for recordings made before tracking started' : '') + '. <a href="https://console.cloud.google.com/billing" target="_blank" rel="noopener">Exact figure in Google Cloud ↗</a></small></div>';
  }
  function pcOwnSet(on) {
    var d = Object.assign({}, pc.own || {}, { on: on, at: nowISO() });
    claudeCaps.db.collection('meta').doc('studio').set(d).then(function () {
      pc.own = pcOwnClean(d); renderPodcast();
      toast(on ? 'Your studio is on: new episodes are sent to it.' : 'Your studio is off: new episodes use the free voices.');
    }, function () { toast('That couldn\'t be saved. Try again.', { type: 'error' }); });
  }
  function pcOwnGuideHTML() {
    return '<div class="pc-guide"><h3>🎙 Your own studio</h3>' +
      '<p>The studio records your episodes with Google\'s dialogue voices: two hosts who chat, laugh and sound like real radio. It runs on <b>your own</b> accounts, so it\'s private to you and you pay for your own episodes.</p>' +
      '<p><b>What you need</b></p><ul>' +
      '<li>A paid Claude plan that includes <b>Claude Code</b> (Pro or Max). The studio is a Claude Code task that runs in the cloud.</li>' +
      '<li>A <b>Google Cloud</b> account with billing switched on. New accounts get a free trial credit; after that, roughly 25-50p per 20-minute episode.</li>' +
      '<li>A computer (not a phone) for about <b>45 minutes</b>, once.</li></ul>' +
      '<p><b>How to set it up</b></p><ol>' +
      '<li>On a computer, open <b>claude.ai/code</b> and start a new session.</li>' +
      '<li>Paste the message below and send it. Your Claude walks you through the Google screens one step at a time, sets up your studio and switches it on here.</li>' +
      '<li>When it\'s done, this page says <b>Your own studio is on</b>.</li></ol>' +
      '<textarea class="input pc-own-prompt" id="pcOwnPrompt" rows="5" readonly>' + esc(pcOwnPrompt()) + '</textarea>' +
      '<p class="muted">Your studio only records the episodes you send it. Your library, episodes and recordings stay private to you; nobody else using this app, including its owner, can see them.</p></div>';
  }
  function pcCastHTML() {
    var used = {}; pc.cur.segs.forEach(function (s) { s.lines.forEach(function (l) { used[l.who] = true; }); });
    return Object.keys(PC_CAST).filter(function (w) { return used[w]; }).map(function (w) { var c = PC_CAST[w]; return '<span class="pc-av" data-who="' + w + '"><i style="background:' + c.col + '">' + c.name[0] + '</i><b>' + c.name + '</b></span>'; }).join('');
  }
  function renderPodcast() {
    var body = $('#pcBody'), foot = $('#pcFoot');
    if (!body) return;
    if (pc.view === 'own') {
      body.innerHTML = pcOwnGuideHTML();
      foot.innerHTML = '<button type="button" class="btn" data-pc="list">Back</button><span class="spacer"></span><button type="button" class="btn btn-primary" data-pc="ownCopy">Copy the message</button>';
      return;
    }
    if (pc.view === 'gen') {
      var j = pc.job || {};
      body.innerHTML = '<div class="vd-gen">' + (j.error ? '<p class="step-note warn">' + esc(j.error) + '</p>' : '<p><span class="spinner"></span> The producers are writing the running order on <b>' + esc(j.label || '') + '</b> from ' + plural(j.n || 0, 'card') + '…</p><p class="muted" id="pcGenStep">' + esc(j.step || '') + '</p><p class="muted">Claude writes the whole show' + (pc.mode === 'question' ? ', then fact-checks every line against your cards before it\'s saved' : '') + '. The voices, music, sound and coverage check are made here, for free.</p>') + '</div>';
      foot.innerHTML = j.error ? '<button type="button" class="btn" data-pc="new">Back</button><span class="spacer"></span><button type="button" class="btn btn-primary" data-pc="make">Try again</button>' : '<button type="button" class="btn" data-pc="cancel">Cancel</button>';
      return;
    }
    if (pc.view === 'play' && pc.cur) {
      var p = pc.cur, c = p.coverage;
      body.innerHTML = '<div class="pc-studio"><div class="pc-cover">' + pcCover(p) + '</div><div class="pc-now"><div class="pc-top"><span class="pc-onair" id="pcOnAir">ON AIR</span><span class="pc-show">' + PC_THEMES[pcThemeOf(p)].icon + ' ' + esc(pcT(p).show) + ' · Ratio FM</span></div><h3>' + esc(p.title) + '</h3>' + (p.question ? '<p class="pc-q">“' + esc(p.question) + '”</p>' : '') + (p.shared ? '<p class="pc-from">📨 Sent by ' + esc(p.shared.from) + (p.shared.note ? ': “' + esc(p.shared.note) + '”' : '') + '</p>' : '') +
        '<div class="pc-meta">' + (p.module ? esc(MODULE_LABEL[p.module]) + ' · ' : '') + (p.length === 'quick' ? 'Quick refresher' : 'Full episode') + ' · <b class="vd-cov">covers ' + c.covered + (c.added ? ' + ' + c.added : '') + ' of ' + plural(c.cards, 'card') + '</b>' + (c.added ? ' (' + c.added + ' added in "From the Notebook")' : '') + (c.flagged ? ' · <b class="vd-bad">' + c.flagged + ' case name' + (c.flagged > 1 ? 's' : '') + ' to check</b>' : '') + (c.offTopic ? ' · ' + c.offTopic + ' off-topic left out' : '') + (p.checked >= 0 ? ' · <b class="vd-cov">fact-checked</b>' : '') + '</div>' +
        '<div class="pc-seg" id="pcSegNow"></div><div class="pc-cast" id="pcCast">' + pcCastHTML() + '</div></div></div>' +
        '<div class="pc-bar"><div class="pc-track" id="pcTrack"><div class="pc-fill" id="pcFill"></div><div class="pc-ticks" id="pcTicks"></div></div><span class="pc-time" id="pcTime">0:00</span></div>' +
        '<div class="pc-ctl" id="pcCtl"></div><div id="pcQuiz">' + pcQuizHTML() + '</div><div class="pc-rec" id="pcRec"></div><div id="pcStudio"></div><div id="pcShare"></div><div id="pcCall"></div>' +
        '<div class="seg pc-tabs"><button type="button" class="seg-btn' + (pc.tab === 'chapters' ? ' on' : '') + '" data-pc="tab" data-t="chapters">Running order</button><button type="button" class="seg-btn' + (pc.tab === 'script' ? ' on' : '') + '" data-pc="tab" data-t="script">Transcript</button><button type="button" class="seg-btn' + (pc.tab === 'voices' ? ' on' : '') + '" data-pc="tab" data-t="voices">Voices</button>' + (p.refs.length || p.question ? '<button type="button" class="seg-btn' + (pc.tab === 'sources' ? ' on' : '') + '" data-pc="tab" data-t="sources">Sources</button>' : '') + '</div>' +
        '<div class="pc-list" id="pcList"></div>';
      foot.innerHTML = '<button type="button" class="btn" data-pc="list">← All episodes</button><span class="spacer"></span><button type="button" class="btn" data-close>Close</button>';
      pcUI(); pcList();
      return;
    }
    if (pc.view === 'new') {
      var topics = vdTopics(), pool = pcPool(), byMod = {};
      topics.forEach(function (t) { (byMod[t.module] = byMod[t.module] || []).push(t); });
      var w = pcWords(Math.max(pool.length, 4), 'quick')[0], wf = pcWords(Math.max(pool.length, 4), 'full')[0], EQ = pc.mode === 'question';
      body.innerHTML = '<p class="muted" style="margin-top:0">Pick a topic, type a concept, or set an exam question, and Claude writes a full radio show: Jess and Marcus explain it from scratch, break it down, go live to a reporter, replay the leading cases, take a phone-in and a quickfire round' + (EQ ? ', weigh up the arguments for and against, and show you how to answer the question' : '') + '.</p>' +
        '<div class="seg" role="tablist"><button type="button" class="seg-btn' + (pc.mode === 'topic' ? ' on' : '') + '" data-pc="mode" data-m="topic">A topic</button><button type="button" class="seg-btn' + (pc.mode === 'concept' ? ' on' : '') + '" data-pc="mode" data-m="concept">A concept</button><button type="button" class="seg-btn' + (EQ ? ' on' : '') + '" data-pc="mode" data-m="question">An exam question</button></div>' +
        (EQ ? '<div class="form-field"><label class="lbl" for="pcQ">The question (or what you want the episode to focus on)</label><textarea class="input" id="pcQ" rows="5" maxlength="8000" placeholder="e.g. Critically evaluate the law of omissions in criminal law, presenting arguments for and against, with particular reference to the medical profession.">' + esc(pc.question) + '</textarea></div>' +
          '<div class="form-field"><label class="lbl" for="pcLeads">Anything to look into? <span class="muted">(optional)</span></label><textarea class="input" id="pcLeads" rows="3" maxlength="4000" placeholder="e.g. I think Emily Jackson and Penney Lewis criticise the current approach">' + esc(pc.leads) + '</textarea><small class="muted">These are treated as leads: they\'re only used if the research can confirm them from a reputable source.</small></div>' + pcResHTML()
        : pc.mode === 'topic' ? '<div class="form-field"><label class="lbl" for="pcTopic">Topic</label><select class="input" id="pcTopic"><option value="">Choose a topic…</option>' +
          Object.keys(byMod).map(function (m) { return '<optgroup label="' + esc(MODULE_LABEL[m]) + '">' + byMod[m].map(function (t) { return '<option value="' + esc(t.key) + '"' + (t.key === pc.topic ? ' selected' : '') + '>' + esc(t.topic) + ' (' + t.n + ')</option>'; }).join('') + '</optgroup>'; }).join('') + '</select></div>'
          : '<div class="form-field"><label class="lbl" for="pcConcept">Concept</label><input class="input" id="pcConcept" maxlength="120" value="' + esc(pc.concept) + '" placeholder="e.g. negligence, novus actus, promissory estoppel"></div>') +
        '<div class="form-field"><span class="lbl">Length</span><div class="seg"><button type="button" class="seg-btn' + (pc.length === 'quick' ? ' on' : '') + '" data-pc="len" data-l="quick">Quick refresher · ~' + Math.round(w / 150) + ' min</button><button type="button" class="seg-btn' + (pc.length === 'full' ? ' on' : '') + '" data-pc="len" data-l="full">Full episode · ~' + Math.round(wf / 150) + ' min</button></div></div>' +
        '<div class="form-field"><span class="lbl">Theme</span><div class="pc-themes">' + PC_THEME_ORDER.map(function (k) { var T = PC_THEMES[k]; return '<button type="button" class="pc-theme' + (pc.theme === k ? ' on' : '') + '" data-pc="theme" data-th="' + k + '"><i>' + T.icon + '</i><b>' + esc(T.show) + '</b><small>' + esc(T.blurb) + '</small></button>'; }).join('') +
          '<button type="button" class="pc-theme' + (pc.theme === 'surprise' ? ' on' : '') + '" data-pc="theme" data-th="surprise"><i>🎲</i><b>Surprise me</b><small>A different show each time.</small></button></div></div>' +
        '<div class="vd-pool" id="pcPool">' + (EQ ? pcExamPoolHTML() : pcPoolHTML()) + '</div>' +
        '<p class="muted rn-note">' + (EQ ? 'Claude first picks the cards that help with the question, then writes the show and fact-checks it. ' : 'One Claude request per episode. ') + ' The length follows how much there is to cover. The voices are recorded on this device (the first time, it downloads the studio voices once, about 110 MB — best on Wi-Fi), so episodes replay for free, even offline. Only your own cards' + (EQ ? ' and checked research' : '') + ' are used for the law.</p>' +
        (claudeCaps.sample ? '' : '<p class="step-note warn">Episodes are written by Claude, which works when the app is opened in claude.ai.</p>');
      foot.innerHTML = '<button type="button" class="btn" data-pc="list">Back</button><span class="spacer"></span><button type="button" class="btn btn-primary" data-pc="make"' + (claudeCaps.sample && pcMakeOk() ? '' : ' disabled') + '>' + (pcWillResearch() ? '🔎 Research and make episode' : '🎙 Make episode') + '</button>';
      return;
    }
    var list = state.podcasts.slice().sort(function (a, b) { return a.createdAt < b.createdAt ? 1 : -1; });
    body.innerHTML = '<div class="pc-newtop"><button type="button" class="btn btn-primary" data-pc="new">＋ New episode</button></div>' + '<div class="pc-hero">' + '<div><b>Ratio FM</b><span>Jess &amp; Marcus explain the law, in the show of your choice: match day, the pit wall, the kitchen and more.</span></div></div>' + pcInboxHTML() + pcResListHTML() + (pcStudioOn() ? pcStorageHTML() : '') + (EDITION !== 'friends' && pcStudioOn() ? pcGcostHTML() : '') + pcOwnHTML() + pcDeviceHTML() +
      (list.length ? '<div class="rn-list">' + list.map(function (p) {
        var mins = Math.max(1, Math.round(p.segs.reduce(function (n, s) { return n + pcEstSeg(s); }, 0) / 60));
        return '<div class="rn-item pc-item"><div class="pc-thumb">' + pcCover(p) + '</div><div class="rn-item-text"><b>' + esc(p.title) + '</b><span>' + PC_THEMES[pcThemeOf(p)].icon + ' ' + esc(pcT(p).show) + ' · ' + (p.module ? esc(MODULE_LABEL[p.module]) + ' · ' : '') + (p.length === 'quick' ? 'Quick refresher' : 'Full episode') + ' · about ' + mins + ' min · ' +
          new Date(p.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) + '</span><small>' + esc(p.question ? vdClip(p.question, 160) : p.topic) + '</small></div>' +
          '<div class="rn-item-tools"><button type="button" class="btn btn-sm btn-primary" data-pc="open" data-id="' + esc(p.id) + '">▶ Listen</button>' +
            (pcShareOn() ? (pc.shares[p.id] && pc.shares[p.id].status === 'sent' ? '<span class="chip pc-shared" title="Your friends have this in their Ratio FM">📤 Shared</span>' : pc.shares[p.id] && pc.shares[p.id].status === 'queued' ? '<span class="chip">📤 Sending…</span>' : '<button type="button" class="btn btn-sm" data-pc="shareFrom" data-id="' + esc(p.id) + '">📤 Share</button>') : '') +
            '<button type="button" class="btn btn-sm btn-ghost" data-pc="delete" data-id="' + esc(p.id) + '">Delete</button></div></div>';
      }).join('') + '</div>' : '<div class="empty" style="padding:24px 16px"><h3>No episodes yet</h3><p>Make your first episode: a topic explained like a sports radio show, to listen to on the train, at the gym or on a walk.</p></div>');
    foot.innerHTML = '<span class="spacer"></span><button type="button" class="btn" data-close>Close</button><button type="button" class="btn btn-primary" data-pc="new">＋ New episode</button>';
  }
  function pcUI() {
    pcMini();
    var ctl = $('#pcCtl'); if (!ctl || !pc.cur) return;
    var rec = pc.rec, live = pc.engine === 'claude' && pc.tts, playing = pc.callPlaying && pc.callAudio ? !pc.callAudio.paused : live ? pc.live && !pc.lpaused : pc.playing;
    var canRec = live || (rec && (rec.full || rec.parts[0]));
    ctl.innerHTML = '<button type="button" class="pc-b" data-pc="prev" title="Previous segment">⏮</button>' + (live ? '' : '<button type="button" class="pc-b" data-pc="back" title="Back 15 seconds">↺15</button>') +
      '<button type="button" class="pc-b pc-play" data-pc="toggle"' + (canRec || pc.wait != null ? '' : ' disabled') + ' title="Play or pause (space)">' + (pc.wait != null ? '<span class="spinner"></span>' : playing ? '❚❚' : '▶') + '</button>' +
      (live ? '' : '<button type="button" class="pc-b" data-pc="fwd" title="Forward 30 seconds">30↻</button>') + '<button type="button" class="pc-b" data-pc="next" title="Next segment">⏭</button>' +
      '<label class="vd-sel">Speed <select id="pcRate">' + PC_RATES.map(function (r) { return '<option value="' + r[0] + '"' + (r[0] === pc.rate ? ' selected' : '') + '>' + r[1] + '</option>'; }).join('') + '</select></label>' +
      (pc.tts ? '<label class="vd-sel">Voices <select id="pcEngine"><option value="record"' + (live ? '' : ' selected') + '>Recorded episode (best)</option><option value="claude"' + (live ? ' selected' : '') + '>Claude studio voices (live)</option></select></label>' : '') +
      (pc.cur.segs.some(function (x) { return x.quiz; }) ? '<label class="vd-sel" title="Stop at each Your Turn check-in so you can type your answer"><input type="checkbox" id="pcQuizOn"' + (pc.quizOn ? ' checked' : '') + '> Quiz me as I listen</label>' : '') +
      (!live && rec && rec.done ? '<button type="button" class="btn btn-sm" data-pc="save" title="Save the episode as an audio file for your phone">⬇ Save audio</button>' : '');
    var r = $('#pcRec');
    if (r) {
      if (live) r.innerHTML = '<span class="muted">Read live by Claude\'s voices. Skipping works by segment. Choose who sounds like whom under Voices.</span>';
      else if (!rec) r.innerHTML = '';
      else if (rec.error) r.innerHTML = '<span class="warn">' + esc(rec.error) + '</span>';
      else if (rec.done) r.innerHTML = '<span class="pc-ok">✓ Recorded and saved on this device — replays instantly, even offline.</span>';
      else r.innerHTML = '<span class="spinner"></span> ' + esc(rec.step || 'Recording…') + ' <span class="muted">· ' + rec.made + ' of ' + pc.cur.segs.length + ' segments ready' + (rec.made ? ' — you can start listening now' : '') + '</span><div class="pc-prog"><i style="width:' + Math.round(rec.made / pc.cur.segs.length * 100) + '%"></i></div>';
    }
    var stEl = $('#pcStudio'); if (stEl) stEl.innerHTML = pcStudioHTML();
    pcShareUI();
    if ($('#pcCall') && !$('#pcCallQ')) pcCallUI();
    if (r && !rec && pc.cur && pc.cur.studio && !pcStudioReady(pc.cur)) r.innerHTML = '';
    var air = $('#pcOnAir'); if (air) air.classList.toggle('on', !!playing);
    var ticks = $('#pcTicks');
    if (ticks && !live) { var st = pcStarts(), tot = st[st.length - 1] || 1; ticks.innerHTML = st.slice(1, -1).map(function (s) { return '<i style="left:' + (s / tot * 100) + '%"></i>'; }).join(''); }
    if (!live) pcTick(); else { var f = $('#pcFill'); if (f) f.style.width = Math.round(pc.seg / Math.max(1, pc.cur.segs.length) * 100) + '%'; var tl = $('#pcTime'); if (tl) tl.textContent = 'Segment ' + (pc.seg + 1) + ' of ' + pc.cur.segs.length; }
    pcNowShow();
  }
  function pcNowShow() {
    if (!pc.cur) return;
    var sg = pc.cur.segs[pc.seg] || pc.cur.segs[0], el = $('#pcSegNow');
    var l = pc.line != null ? sg.lines[pc.line] : null;
    if (el) el.innerHTML = (sg.kind === 'live' ? '<span class="pc-live">● LIVE</span> ' : '') + '<b>' + esc(sg.title) + '</b>' + (sg.ground && sg.title.indexOf(sg.ground) === -1 ? ' · ' + esc(sg.ground) : '') + (sg.kind === 'phonein' && sg.caller && sg.caller.name ? ' · ' + esc(sg.caller.name) + (sg.caller.from ? ' in ' + esc(sg.caller.from) : '') + ' on the line' : '');
    document.querySelectorAll('#pcCast .pc-av').forEach(function (a) { a.classList.toggle('on', !!(l && a.getAttribute('data-who') === l.who && (pc.playing || pc.live))); });
    document.querySelectorAll('#pcList [data-seg]').forEach(function (x) { x.classList.toggle('on', +x.getAttribute('data-seg') === pc.seg); });
    var cur = null;
    document.querySelectorAll('#pcList .pc-line').forEach(function (x) { var on = +x.getAttribute('data-s') === pc.seg && +x.getAttribute('data-l') === pc.line; x.classList.toggle('on', on); if (on) cur = x; });
    if (cur && pc.follow && pc.tab === 'script' && (pc.playing || pc.live)) { var box = $('#pcList'); if (box) box.scrollTop = cur.offsetTop - box.offsetTop - 60; }
  }
  function pcList() {
    var el = $('#pcList'); if (!el || !pc.cur) return;
    var p = pc.cur, st = pcStarts();
    if (pc.tab === 'sources') { el.innerHTML = pcRefsHTML(p); return; }
    if (pc.tab === 'voices') {
      var used = {}; p.segs.forEach(function (s) { s.lines.forEach(function (l) { used[l.who] = true; }); });
      var opts = function (sel) { var all = {}; Object.keys(PV_VOICES).forEach(function (k) { all[k] = PV_VOICES[k]; }); Object.keys(PV_CAST).forEach(function (k) { all[k] = PV_CAST[k]; }); return Object.keys(all).map(function (k) { return '<option value="' + k + '"' + (k === sel ? ' selected' : '') + '>' + all[k] + '</option>'; }).join(''); };
      el.innerHTML = '<p class="muted">Who sounds like whom. Changing a recorded voice re-records the episode on this device (free).</p>' + Object.keys(PC_CAST).filter(function (w) { return used[w]; }).map(function (w) {
        var c = PC_CAST[w];
        return '<div class="pc-vrow"><span class="pc-av"><i style="background:' + c.col + '">' + c.name[0] + '</i><b>' + c.name + '</b></span><small>' + c.role + '</small>' +
          '<label class="vd-sel">Recorded <select data-pcvoice="' + w + '">' + (w === 'caller' ? '<option value="">Matches the caller</option>' : '') + opts(w === 'caller' ? pc.voices.caller || '' : pcVoice(w)) + '</select></label>' +
          (pc.tts ? '<label class="vd-sel">Studio <select data-pccv="' + w + '">' + Object.keys(VD_VOICES).map(function (k) { return '<option value="' + k + '"' + (k === (pc.cv[w] || c.cv) ? ' selected' : '') + '>' + VD_VOICES[k] + '</option>'; }).join('') + '</select></label><button type="button" class="btn btn-sm btn-ghost" data-pc="hear" data-who="' + w + '">Hear</button>' : '') + '</div>';
      }).join('');
      return;
    }
    if (pc.tab === 'script') {
      el.innerHTML = '<label class="pc-follow"><input type="checkbox" id="pcFollow"' + (pc.follow ? ' checked' : '') + '> Follow along</label>' + p.segs.map(function (sg, i) {
        return '<div class="pc-sec"><h4 data-seg="' + i + '">' + esc(sg.title) + '</h4>' + sg.lines.map(function (l, li) {
          var c = PC_CAST[l.who], nm = l.who === 'caller' && sg.caller && sg.caller.name ? sg.caller.name : c.name;
          return '<p class="pc-line" data-pc="line" data-s="' + i + '" data-l="' + li + '"><b style="color:' + c.col + '">' + esc(nm) + '</b> ' + esc(pcSay(l.text)) + (l.pause ? ' <em class="muted">(' + l.pause + ' seconds to think)</em>' : '') + '</p>';
        }).join('') + (sg.warn && sg.warn.length ? '<p class="warn small">Not in your cards — check: ' + esc(sg.warn.join(', ')) + '</p>' : '') + '</div>';
      }).join('');
      pcNowShow();
      return;
    }
    el.innerHTML = p.segs.map(function (sg, i) {
      var ready = pc.rec && (pc.rec.full || pc.rec.parts[i]);
      return '<button type="button" class="pc-chap" data-pc="seg" data-i="' + i + '" data-seg="' + i + '"><span class="pc-chap-t">' + (pc.engine === 'claude' && pc.tts ? '' : pcFmt(st[i])) + '</span><span class="pc-chap-k">' + esc(pcKindTitle(sg.kind, p)) + '</span><b>' + esc(sg.title) + '</b>' + (sg.kind === 'live' && sg.ground ? '<small>' + esc(sg.ground) + '</small>' : '') + (!ready && !(pc.engine === 'claude' && pc.tts) ? '<small class="muted">recording…</small>' : '') + '</button>';
    }).join('');
    pcNowShow();
  }
  function pcPref(k, v) { try { var p = JSON.parse(localStorage.getItem('lawRevisionApp.v1.podcastPrefs') || '{}'); p[k] = v; localStorage.setItem('lawRevisionApp.v1.podcastPrefs', JSON.stringify(p)); } catch (e) { /* ignore */ } }
  function pcSave() {
    var rec = pc.rec; if (!rec || !rec.full) return;
    var name = 'Ratio FM – ' + pc.cur.title.replace(/[\\/:*?"<>|]+/g, '') + '.' + (rec.type === 'wav' ? 'wav' : rec.type === 'm4a' ? 'm4a' : 'mp3');
    if (claudeCaps.downloads) { claudeCaps.downloads.save({ filename: name, data: rec.full }).then(null, function (err) { if (err && err.code !== 'cancelled' && err.code !== 'declined') toast('The file couldn\'t be saved.', { type: 'error' }); }); return; }
    var a = document.createElement('a'); a.href = URL.createObjectURL(rec.full); a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  }
  function podcastAction(a, el) {
    if (pcShareAction(a, el)) return;
    var id = el && el.getAttribute('data-id');
    if (a === 'new') { pc.view = 'new'; renderPodcast(); }
    else if (a === 'list') { pc.view = 'list'; renderPodcast(); }
    else if (a === 'mode') { pc.mode = el.getAttribute('data-m'); renderPodcast(); }
    else if (a === 'len') { pc.length = el.getAttribute('data-l'); renderPodcast(); }
    else if (a === 'make') startPodcast();
    else if (a === 'qpick') pcExamPick();
    else if (a === 'res') { pc.research = el.getAttribute('data-r'); renderPodcast(); }
    else if (a === 'theme') { pc.theme = el.getAttribute('data-th'); pcPref('theme', pc.theme); renderPodcast(); }
    else if (a === 'resRetry' || a === 'resCards') { var rr = pc.res.filter(function (x) { return x.id === id; })[0]; if (rr) { delete pc.drafting[id]; pcResDraft(rr, a === 'resCards'); } }
    else if (a === 'resDel') { claudeCaps.db.collection('pcres').doc(id).delete().then(function () { pc.res = pc.res.filter(function (x) { return x.id !== id; }); renderPodcast(); }, function () { toast('It couldn\'t be cancelled. Try again.', { type: 'error' }); }); }
    else if (a === 'cancel') { if (pc.job) pc.job.ctl.abort(); pc.job = null; pc.view = 'new'; renderPodcast(); }
    else if (a === 'open') { var p = state.podcasts.filter(function (x) { return x.id === id; })[0]; if (p) pcOpen(p); }
    else if (a === 'toggle') pcToggle();
    else if (a === 'back') pcSkip(-15);
    else if (a === 'fwd') pcSkip(30);
    else if (a === 'prev') pcGoSeg((pc.live || pcNow() - pcStarts()[pc.seg] < 3) ? pc.seg - 1 : pc.seg);
    else if (a === 'next') pcGoSeg(pc.seg + 1);
    else if (a === 'seg') pcGoSeg(+el.getAttribute('data-i'));
    else if (a === 'line') { var s = +el.getAttribute('data-s'), l = +el.getAttribute('data-l'); if (pc.engine === 'claude' && pc.tts) pcLivePlay(s); else { var tm = pc.rec && pc.rec.times[s]; pcPlayAt(pcStarts()[s] + (tm ? tm[l] : 0)); } }
    else if (a === 'tab') { pc.tab = el.getAttribute('data-t'); document.querySelectorAll('.pc-tabs .seg-btn').forEach(function (b) { b.classList.toggle('on', b === el); }); pcList(); }
    else if (a === 'save') pcSave();
    else if (a === 'clearDevice') pcClearDevice();
    else if (a === 'call') { pc.callOpen = true; pcCallUI(); var q = $('#pcCallQ'); if (q) q.focus(); }
    else if (a === 'callCancel') { pc.callOpen = false; pcCallUI(); }
    else if (a === 'callSend') pcCallSend();
    else if (a === 'quizSubmit') pcQuizSubmit();
    else if (a === 'quizSkip') pcQuizSubmit(true);
    else if (a === 'quizClose') pcQuizClose();
    else if (a === 'quizSelf') pcQuizSelf(el.getAttribute('data-v'));
    else if (a === 'callPlay') pcCallPlay(el.getAttribute('data-id'));
    else if (a === 'callToggle') pcCallToggle();
    else if (a === 'callEnd') pcCallEnd();
    else if (a === 'callRetry') { var rc = pc.calls.filter(function (x) { return x.id === el.getAttribute('data-id'); })[0]; if (rc) { pc.callOpen = true; pcCallUI(); var qq = $('#pcCallQ'); if (qq) qq.value = rc.question; } }
    else if (a === 'studio') pcStudioQueue(pc.cur);
    else if (a === 'ownGuide') { pc.view = 'own'; renderPodcast(); }
    else if (a === 'ownCopy') {
      var ta = $('#pcOwnPrompt'), txt = pcOwnPrompt(), copied = function () { toast('Copied. Paste it into a new Claude Code session at claude.ai/code.', { type: 'success' }); };
      var fallback = function () { if (ta) { ta.focus(); ta.select(); try { if (document.execCommand('copy')) { copied(); return; } } catch (e) { /* below */ } } toast('Select the message and copy it.'); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(copied, fallback); else fallback();
    }
    else if (a === 'ownOff') pcOwnSet(false);
    else if (a === 'ownOn') pcOwnSet(true);
    else if (a === 'local') { pcRecord(pc.cur, true); pcUI(); }
    else if (a === 'hear') { var w = el.getAttribute('data-who'); if (pc.tts) pc.tts.speak('Hi, I\'m ' + PC_CAST[w].name + ', and this is Ratio FM.', { voice: pc.cv[w] || PC_CAST[w].cv, rate: pc.rate }).then(null, function () {}); }
    else if (a === 'delete') {
      var m = state.podcasts.filter(function (x) { return x.id === id; })[0]; if (!m) return;
      dialog({ title: 'Delete “' + m.title + '”?', message: 'The episode and its recording will be deleted. Your cards are not affected.', buttons: [{ label: 'Cancel', value: false }, { label: 'Delete', value: true, style: 'btn-danger' }] })
        .then(function (yes) { if (!yes) return; if (pc.cur && pc.cur.id === id) { pcStop(); pc.cur = null; } deletePodcast(id).then(function () { renderPodcast(); renderPodcastCount(); toast('Episode deleted.'); }); });
    }
  }
  function bindPodcast() {
    try {
      var pp = JSON.parse(localStorage.getItem('lawRevisionApp.v1.podcastPrefs') || '{}');
      if (PC_RATES.some(function (r) { return r[0] === pp.rate; })) pc.rate = pp.rate;
      if (pp.voices && typeof pp.voices === 'object') Object.keys(pp.voices).forEach(function (w) { if (PC_CAST[w] && (PV_VOICES[pp.voices[w]] || PV_CAST[pp.voices[w]])) pc.voices[w] = pp.voices[w]; });
      if (pp.cv && typeof pp.cv === 'object') Object.keys(pp.cv).forEach(function (w) { if (PC_CAST[w] && VD_VOICES[pp.cv[w]]) pc.cv[w] = pp.cv[w]; });
      if (pp.engine === 'claude') pc.engine = 'claude';
      if (PC_THEMES[pp.theme] || pp.theme === 'surprise') pc.theme = pp.theme;
      if (pp.length === 'quick') pc.length = 'quick';
      if (pp.quiz === false) pc.quizOn = false;
      if (pp.studio === 'flash' || pp.studio === 'off') pc.studioModel = pp.studio;
    } catch (e) { /* ignore */ }
    $('#pcBtn').addEventListener('click', function () { openPodcast(); });
    pcInboxStart();
    var m = $('#pcModal');
    m._onClose = function () { pcMini(); };
    m.addEventListener('click', function (ev) { var b = ev.target.closest('[data-pc]'); if (b) podcastAction(b.getAttribute('data-pc'), b); });
    $('#pcBody').addEventListener('click', function (ev) {
      var tr = ev.target.closest('#pcTrack'); if (!tr || pc.live || !pc.rec) return;
      var r = tr.getBoundingClientRect(), f = Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width)), t = f * pcStarts().slice(-1)[0];
      if (pcReady(t)) pcPlayAt(t); else toast('That part is still being recorded.');
    });
    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter' && !ev.shiftKey && ev.target && ev.target.id === 'pcQuizA') { ev.preventDefault(); pcQuizSubmit(); return; }
      if ((ev.key === ' ' || ev.key === 'k') && !m.hidden && topModal() === m && pc.view === 'play' && !(ev.target.closest && ev.target.closest('input, select, textarea, button, [contenteditable]'))) { ev.preventDefault(); pcToggle(); }
    });
    m.addEventListener('change', function (ev) {
      var t = ev.target;
      if (t.id === 'pcTopic') { pc.topic = t.value; pc.excluded = {}; renderPodcast(); }
      else if (t.matches('[data-pccard]')) { pc.excluded[t.getAttribute('data-pccard')] = !t.checked; var go = $('#pcFoot [data-pc="make"]'); if (go) go.disabled = !pcMakeOk(); var hd = $('#pcPool .vd-pool-head b'); if (hd) hd.textContent = plural(pcPool().length, 'card'); }
      else if (t.id === 'pcRate') { pc.rate = +t.value || 1; pcPref('rate', pc.rate); if (pc.audio) { pc.audio.playbackRate = pc.rate; pc.audio.defaultPlaybackRate = pc.rate; } if (pc.live && pc.tts && pc.tts.setRate) pc.tts.setRate(pc.rate).then(null, function () {}); }
      else if (t.id === 'pcEngine') { pcStop(); pc.engine = t.value === 'claude' ? 'claude' : 'record'; pcPref('engine', pc.engine); if (pc.engine === 'record' && pc.cur) pcRecord(pc.cur); renderPodcast(); }
      else if (t.id === 'pcFollow') pc.follow = t.checked;
      else if (t.id === 'pcQuizOn') { pc.quizOn = t.checked; pcPref('quiz', pc.quizOn); }
      else if (t.id === 'pcStudioModel') { pc.studioModel = t.value; pcPref('studio', t.value); toast(t.value === 'off' ? 'New episodes will use the free voices only.' : 'New episodes go to the studio with Google ' + (t.value === 'flash' ? 'Flash' : 'Pro') + ' voices.'); }
      else if (t.matches('[data-pcvoice]')) {
        var w = t.getAttribute('data-pcvoice'); if (t.value) pc.voices[w] = t.value; else delete pc.voices[w];
        pcPref('voices', pc.voices); var was = pcNow(); pcStop(); if (pc.url) { URL.revokeObjectURL(pc.url); pc.url = ''; } pc.pi = -1; pc.pos = was;
        if (pc.cur && pc.engine === 'record') pcRecord(pc.cur); pcUI(); pcList();
      }
      else if (t.matches('[data-pccv]')) { pc.cv[t.getAttribute('data-pccv')] = t.value; pcPref('cv', pc.cv); }
    });
    var deb = null;
    m.addEventListener('input', function (ev) {
      if (ev.target.id === 'pcQuizA') { if (pc.quiz) pc.quiz.typed = ev.target.value; return; }
      if (ev.target.id === 'pcQ' || ev.target.id === 'pcLeads') {
        if (ev.target.id === 'pcQ') pc.question = ev.target.value; else pc.leads = ev.target.value;
        clearTimeout(deb); deb = setTimeout(function () {
          pcExamPoolUI();
          var go = $('#pcFoot [data-pc="make"]'); if (go) go.textContent = pcWillResearch() ? '🔎 Research and make episode' : '🎙 Make episode';
        }, 250);
        return;
      }
      if (ev.target.id !== 'pcConcept') return;
      pc.concept = ev.target.value; pc.excluded = {};
      clearTimeout(deb); deb = setTimeout(function () { var p = $('#pcPool'), go = $('#pcFoot [data-pc="make"]'); if (p) p.innerHTML = pcPoolHTML(); if (go) go.disabled = !pcMakeOk(); }, 250);
    });
  }
