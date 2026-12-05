  /* ------------------------------------------------------------------
     U5. FRIENDS' EDITION — the same app published separately for friends.
         Each person's library lives in their own browser (IndexedDB, which
         holds far more than localStorage) and starts as a copy of a starter
         library built into the page. Claude features still work: they run
         on each viewer's own claude.ai account.
         In the main edition EDITION is 'main' and this layer just passes
         through to localStorage.
     ------------------------------------------------------------------ */
  var KV_DB = 'lawRevisionApp', KV_STORE = 'kv';
  var kvMem = null, kvDB = null, kvFailed = false;

  function kvGet(k) {
    if (!kvMem) return window.localStorage.getItem(k);
    return Object.prototype.hasOwnProperty.call(kvMem, k) ? kvMem[k] : null;
  }
  function kvSet(k, v) {
    if (!kvMem) { window.localStorage.setItem(k, v); return; }
    kvMem[k] = v;
    try {
      var tx = kvDB.transaction(KV_STORE, 'readwrite');
      tx.objectStore(KV_STORE).put(v, k);
      tx.onerror = tx.onabort = function () { kvWriteFailed(tx.error); };
    } catch (e) { kvWriteFailed(e); }
  }
  function kvWriteFailed(err) {
    var full = err && err.name === 'QuotaExceededError';
    setSync('error', full ? 'Browser storage is full' : 'Could not save in this browser');
    if (kvFailed) return;
    kvFailed = true;
    toast((full ? 'This browser has run out of space, so changes are not being saved.' : 'Changes could not be saved in this browser.') +
      ' Export a backup now to keep your work safe.', { type: 'error', timeout: 10000 });
  }
  // Load everything kept in IndexedDB into memory. If IndexedDB can't be used (e.g. some private windows),
  // fall back to localStorage, which still works for a smaller library.
  function kvOpen() {
    return new Promise(function (resolve) {
      var req;
      try { req = window.indexedDB.open(KV_DB, 1); } catch (e) { resolve(false); return; }
      req.onupgradeneeded = function () { req.result.createObjectStore(KV_STORE); };
      req.onerror = req.onblocked = function () { resolve(false); };
      req.onsuccess = function () {
        var db = req.result, mem = {};
        try {
          var cur = db.transaction(KV_STORE, 'readonly').objectStore(KV_STORE).openCursor();
          cur.onsuccess = function () {
            var c = cur.result;
            if (c) { mem[c.key] = c.value; c.continue(); return; }
            kvDB = db; kvMem = mem; resolve(true);
          };
          cur.onerror = function () { resolve(false); };
        } catch (e) { resolve(false); }
      };
    });
  }
  // A brand-new friend: give them their own copy of the starter library. It is published next to the page as text parts
  // (starter/part-*.txt) and downloaded once; older builds had it inside the page.
  function seedFromStarter() {
    if (!STARTER.parts) { applyStarter(STARTER); return; }
    state.entries = [];
    setTimeout(function () { toast('Setting up your library…', { timeout: 4000 }); }, 300);
    Promise.all(STARTER.parts.map(function (p) { return fetch(p).then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); }); }))
      .then(function (texts) { return JSON.parse(texts.join('')); })
      .then(function (data) {
        applyStarter(data);
        state.sources = readLocalSources().meta.map(sanitizeSourceMeta).filter(Boolean);
        renderAll();
      }, function () { toast('Your starter library couldn\'t be downloaded. Check your connection and reopen the app.', { type: 'error', timeout: 12000 }); });
  }
  function applyStarter(STARTER) {
    state.entries = (STARTER.entries || []).map(function (e) {
      var copy = JSON.parse(JSON.stringify(e));
      copy.verified = copy.verified === true;
      return sanitizeEntry(copy);
    }).filter(Boolean);
    var src = STARTER.sources || { meta: [], text: {} };
    try { writeLocalSources({ meta: src.meta || [], text: src.text || {} }); } catch (e) { /* reported by kvSet */ }
    persistLocal();
    setTimeout(function () {
      toast('Welcome! Your library starts with ' + cardsWord(state.entries.length) + ' and ' + (src.meta || []).length +
        ' sources. It\'s yours to change, and it\'s saved in this browser.', { type: 'success', timeout: 9000 });
    }, 400);
  }

  /* ---- private synced storage for each friend ----
     data/users/me/... is each signed-in viewer's own area of this artifact's database: private to them (even from the owner),
     the same on all their devices. Writing there needs the Editor level for people outside the owner's account; a friend who
     can't write (Viewer/Commenter) keeps the browser library. Paths: data/users/me/app/<collection>/<doc>. */
  var FRIENDS_PREFIX = 'data/users/me/app/';
  function friendsDb(db) {
    return { collection: function (name) { return db.collection(FRIENDS_PREFIX + name); }, _raw: db };
  }
  function friendsStorage() {
    if (!window.claude || typeof window.claude.use !== 'function') { startLocal(''); return; }
    var done = false, local = function () { if (!done) { done = true; startLocal(''); } };
    setTimeout(local, 10000);   // no answer: carry on in the browser
    window.claude.use('db').then(function (db) {
      if (!db || done) { local(); return; }
      var pdb = friendsDb(db);
      // Can this friend save here? (A write the rules refuse rejects at once.)
      pdb.collection('meta').doc('device').set({ seen: nowISO() }).then(function () {
        if (done) return; done = true; startCloud(pdb);
      }, local);
    }, local);
  }
  // First load in the friend's private area: if it's empty, move in what this browser has (everything a backup holds),
  // or, for a brand-new friend, the starter library. Their browser copy is left as it was.
  function friendsFill() {
    if (state.entries.length) return;
    var lib = null; try { lib = JSON.parse(kvGet(STORAGE_KEY) || 'null'); } catch (e) { lib = null; }
    var moving = !!(lib && Array.isArray(lib.entries) && lib.entries.length);
    var get = moving ? Promise.resolve(friendsLocalBackup(lib)) : friendsStarterData();
    toast(moving ? 'Moving your library into your private claude.ai storage…' : 'Setting up your library…', { timeout: 6000 });
    get.then(function (data) {
      if (moving && lib.prefs && typeof lib.prefs === 'object') { state.prefs = sanitizePrefs(lib.prefs); persistPrefs(); }
      return applyBackup(data, 'merge', { quiet: true }).then(function (r) {
        try { kvSet('lawRevisionApp.v1.movedToAccount', nowISO()); } catch (e) { /* ignore */ }
        toast(moving ? 'Your library (' + cardsWord(r.cards) + ') is now saved privately in your claude.ai account, so it follows you to every device.'
          : 'Welcome! Your library starts with ' + cardsWord(r.cards) + ' and ' + plural(r.sources, 'source') + '. It\'s yours to change, and it\'s saved privately in your claude.ai account.', { type: 'success', timeout: 10000 });
      });
    }).then(null, function () { toast('Your library couldn\'t be set up. Check your connection and reopen the app.', { type: 'error', timeout: 12000 }); });
  }
  // Everything this browser holds, in the backup format.
  function friendsLocalBackup(lib) {
    var src = readLocalSources(), rn = readLocalRn(), mem = null, notes = [];
    try { mem = JSON.parse(kvGet(MEMORY_KEY) || 'null'); } catch (e) { mem = null; }
    try { notes = JSON.parse(kvGet(NOTES_KEY) || '[]'); } catch (e) { notes = []; }
    return {
      entries: lib.entries, progress: lib.progress || {}, stats: lib.stats || null,
      sources: src.meta.map(function (m) { return Object.assign({}, m, { text: src.text[m.id] || '' }); }),
      notes: Array.isArray(notes) ? notes : [], perf: mem && mem.perf, mistakes: mem && mem.mistakes,
      rdocs: rn.meta.map(function (m) { try { return JSON.parse(rn.body[m.id] || 'null'); } catch (e) { return null; } }).filter(Boolean),
      videos: readLocalVideos(), podcasts: readLocalPodcasts()
    };
  }
  function friendsStarterData() {
    var asBackup = function (d) { var src = d.sources || { meta: [], text: {} }; return { entries: d.entries || [], sources: (src.meta || []).map(function (m) { return Object.assign({}, m, { text: (src.text || {})[m.id] || '' }); }) }; };
    if (!STARTER) return Promise.resolve({ entries: [] });
    if (!STARTER.parts) return Promise.resolve(asBackup(STARTER));
    return Promise.all(STARTER.parts.map(function (p) { return fetch(p).then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); }); }))
      .then(function (texts) { return asBackup(JSON.parse(texts.join(''))); });
  }

