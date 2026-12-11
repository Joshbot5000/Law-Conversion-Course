  /* ------------------------------------------------------------------
     U15. SORT IT — quick-fire categorising game (owner: "sometimes I find it difficult to identify what term/principle
          is applicable to a certain situation … one sentence or phrase that I need to categorise, like a sorting game …
          for all of my modules"; MAIN edition only, owner asked, not in the friends' version).
          Pick a module + topics (and, optionally, the distinction to practise, e.g. "pure v consequential economic loss").
          Claude reads ONLY those cards and writes a set: 1-3 "sorts" (a question with 2-4 categories the cards themselves
          define) and short items (a sentence or phrase) that each fall clearly into one category under the cards' rules
          ("SORTING GAME"). A SEPARATE strict pass ("SORTING GAME CHECK") re-checks every item against the cards and anything
          wrong, ambiguous or not supported is dropped before you see it. Then it's quick fire: tap the category (or 1-4),
          a clock per item, right answers move on by themselves, wrong ones show the right category and why.
          Sets are kept (`sortset/<id>` in claude.ai, or `lawRevisionApp.v1.sortsets` in this browser) so replaying one
          costs nothing. Each item updates the card's study memory (`memoryFlash`) like a quick-test card.
     ------------------------------------------------------------------ */
  var SORT_KEY = 'lawRevisionApp.v1.sortsets', SORT_MAX_CARDS = 45, SORT_PACES = { fast: 8, steady: 14, none: 0 };
  var so = { step: 'setup', module: '', topics: [], focus: '', n: 15, pace: 'steady', set: null, busy: false, error: '', run: null, timer: null };
  state.sortsets = [];
  if (window.__soExpose) window.__so = so;   // tests only

  function sortOn() { return EDITION !== 'friends'; }
  function sanitizeSortSet(d) {
    if (!d || typeof d !== 'object' || typeof d.id !== 'string' || !Array.isArray(d.sorts) || !Array.isArray(d.items)) return null;
    var sorts = d.sorts.map(function (x) {
      if (!x || typeof x !== 'object') return null;
      var cats = arr(x.cats, 4, 80);
      return cats.length >= 2 ? { title: s_(x.title, 120), question: s_(x.question, 160) || 'Which is it?', cats: cats } : null;
    }).filter(Boolean).slice(0, 3);
    if (!sorts.length) return null;
    var items = d.items.map(function (it) {
      if (!it || typeof it !== 'object') return null;
      var si = +it.sort, ci = +it.cat;
      if (!(si >= 0 && si < sorts.length) || !(ci >= 0 && ci < sorts[si].cats.length)) return null;
      var text = s_(it.text, 300); if (!text) return null;
      return { sort: si, cat: ci, text: text, why: s_(it.why, 400), cards: arr(it.cards, 6, 120) };
    }).filter(Boolean).slice(0, 40);
    if (!items.length) return null;
    var plays = (Array.isArray(d.plays) ? d.plays : []).map(function (p) { return p && typeof p === 'object' ? { at: s_(p.at, 40), n: +p.n || 0, r: +p.r || 0 } : null; }).filter(Boolean).slice(-20);
    return { id: d.id.replace(/[^A-Za-z0-9_\-]/g, '-').slice(0, 80), title: s_(d.title, 160) || sorts[0].title || 'Sorting set', module: MODULE_LABEL[modId(d.module)] ? modId(d.module) : '',
      topics: arr(d.topics, 30, 200), focus: s_(d.focus, 200), sorts: sorts, items: items, dropped: +d.dropped || 0, createdAt: s_(d.createdAt, 40), plays: plays };
  }
  function sortCloud() { return store.mode === 'cloud' && claudeCaps.db; }
  function startSortCloud(db) {
    if (!sortOn()) return;
    db.collection('sortset').onSnapshot(function (snap) {
      state.sortsets = snap.docs.map(function (d) { return sanitizeSortSet(d.data()); }).filter(Boolean).sort(function (a, b) { return a.createdAt < b.createdAt ? 1 : -1; });
      if (!$('#sortModal').hidden && so.step === 'setup') renderSort();
    }, function () { /* stays as it is */ });
  }
  function loadLocalSortSets() {
    if (sortCloud()) return;
    try { var d = JSON.parse(localStorage.getItem(SORT_KEY) || '[]'); state.sortsets = (Array.isArray(d) ? d : []).map(sanitizeSortSet).filter(Boolean); } catch (e) { state.sortsets = []; }
  }
  function saveSortSet(set) {
    var others = state.sortsets.filter(function (x) { return x.id !== set.id; });
    state.sortsets = [set].concat(others);
    if (sortCloud()) return claudeCaps.db.collection('sortset').doc(set.id).set(set).then(null, function () { toast('This set couldn\'t be saved, but you can still play it now.', { type: 'error' }); });
    try { localStorage.setItem(SORT_KEY, JSON.stringify(state.sortsets.slice(0, 40))); } catch (e) { /* full */ }
    return Promise.resolve();
  }
  function deleteSortSet(id) {
    state.sortsets = state.sortsets.filter(function (x) { return x.id !== id; });
    if (sortCloud()) return claudeCaps.db.collection('sortset').doc(id).delete();
    try { localStorage.setItem(SORT_KEY, JSON.stringify(state.sortsets)); } catch (e) { /* ignore */ }
    return Promise.resolve();
  }

  /* ---- which cards ---- */
  function sortModules() {
    var have = {}; state.entries.forEach(function (e) { if (e.topic) have[e.module] = (have[e.module] || 0) + 1; });
    return Object.keys(have).sort(function (a, b) { return MOD_ORDER[a] - MOD_ORDER[b]; });
  }
  function sortCards() {
    var keys = so.topics.length ? so.topics : quizTopicList(so.module).map(function (t) { return t.key; });
    var want = {}; keys.forEach(function (k) { want[k] = true; });
    var cards = state.entries.filter(function (e) { return e.module === so.module && want[topicKey(e)] && (e.ratio || e.facts); });
    if (so.focus.trim()) {
      // A typed distinction: the cards that mention its words first, so they survive the cap.
      var words = so.focus.toLowerCase().split(/[^a-z0-9]+/).filter(function (w) { return w.length > 3 && ['versus', 'between', 'which', 'what', 'type', 'types', 'kind', 'kinds'].indexOf(w) === -1; });
      var score = function (e) { var t = (e.name + ' ' + e.topic + ' ' + e.facts + ' ' + e.ratio + ' ' + e.strategy).toLowerCase(); return words.filter(function (w) { return t.indexOf(w) !== -1; }).length; };
      cards = cards.map(function (e) { return { e: e, s: score(e) }; }).sort(function (a, b) { return b.s - a.s; }).map(function (x) { return x.e; });
    }
    return cards.slice(0, SORT_MAX_CARDS);
  }

  /* ---- Claude: write the set, then check it ---- */
  function sortPrompt(cards) {
    return ['SORTING GAME',
      'A law student finds it hard to tell WHICH legal category, term or principle applies to a situation. Write a quick-fire sorting game from their revision cards below.',
      'Step 1. Find 1 to 3 classifications that the cards THEMSELVES set out: a question with 2 to 4 categories, where the cards state the rule that puts a situation in one category rather than another (examples of the kind of thing: "Pure or consequential economic loss?", "Which offence: assault, battery or ABH (s 47)?", "Which duty situation is this?", "Express or implied term?"). Use only categories the cards define. ' +
        (so.focus.trim() ? 'The student wants to practise: "' + so.focus.trim() + '". Use that classification if the cards support it; if they do not, use the closest classifications they do support.' : 'Pick the distinctions in these cards that students most often get wrong.'),
      'Step 2. Write ' + so.n + ' items in total across your classifications. Each item is ONE short sentence or phrase (at most 22 words): a mini-situation or a description to be sorted, like "Factory owner loses profits while the cut power cable is repaired" or "D spits at V". Rules:',
      '- Each item falls CLEARLY into exactly one category under the rules on the cards. No item that the cards leave uncertain, that depends on facts not given, or that could fairly be argued either way.',
      '- Use ONLY the law stated on the cards. Never use or name any case, statute or rule not on the cards. Do not just quote a card: make the student apply the rule. Vary them, include some near-misses that test the exact boundary, and spread the right answers across all categories.',
      '- Mostly made-up mini-facts; you may use a case\'s own facts in a few words only if that case is on the cards.',
      '- "why": at most 25 words, the rule from the cards that decides it (e.g. "Loss flowing directly from physical damage to the claimant\'s property is consequential, so recoverable."). UK spelling.',
      '- "cards": the ids of the card(s) whose rule decides it.',
      'If the cards do not set out any classification you can build a fair game on, reply {"sorts": [], "items": [], "reason": "a short explanation"}.',
      'Reply with ONLY JSON: {"title": "short name for this set", "sorts": [{"title": "short name", "question": "the question asked for each item", "cats": ["category", "..."]}], "items": [{"sort": index into sorts, "text": "...", "cat": index into that sort\'s cats, "why": "...", "cards": ["ids"]}]}',
      '', 'CARDS:', cards.map(function (e) { return '[' + e.id + ']\n' + entryNotes(e); }).join('\n\n')].join('\n');
  }
  function sortCheckPrompt(set, cards) {
    return ['SORTING GAME CHECK',
      'You are a strict law tutor checking a sorting game made from a student\'s revision cards, before the student sees it. For EACH item decide, using ONLY the law on the cards below:',
      '- Is the given category correct under the cards\' rules?',
      '- Does it fall clearly into that ONE category (not arguable either way, and not dependent on facts that aren\'t given)?',
      '- Is the "why" accurate and supported by the cards, naming nothing that isn\'t on them?',
      'Be strict: if in doubt, mark it bad. List every item that fails, with the item number and a short reason.',
      'Reply with ONLY JSON: {"bad": [{"i": item number, "reason": "..."}]}',
      '', 'CLASSIFICATIONS:', set.sorts.map(function (s, i) { return 'S' + i + ': ' + s.question + ' — ' + s.cats.map(function (c, j) { return j + ' = ' + c; }).join('; '); }).join('\n'),
      '', 'ITEMS:', set.items.map(function (it, i) { return i + '. [S' + it.sort + '] "' + it.text + '" → ' + set.sorts[it.sort].cats[it.cat] + '. Why: ' + it.why; }).join('\n'),
      '', 'CARDS:', cards.map(function (e) { return '[' + e.id + ']\n' + entryNotes(e); }).join('\n\n')].join('\n');
  }
  function sortMake() {
    if (so.busy) return;
    if (!claudeCaps.sample) { toast('Sort it is written by Claude, which works when the app is opened in claude.ai.', { type: 'error' }); return; }
    var cards = sortCards();
    if (cards.length < 2) { so.error = 'There aren\'t enough cards in that choice yet. Pick more topics or another module.'; renderSort(); return; }
    so.busy = true; so.error = ''; so.stage = 'Writing your sorting game from ' + cardsWord(cards.length) + '…'; renderSort();
    var have = {}; cards.forEach(function (e) { have[e.id] = true; });
    var set;
    claudeCaps.sample.json(sortPrompt(cards), { cache: false }).then(function (r) {
      if (r && Array.isArray(r.sorts) && !r.sorts.length) throw { mine: 'These cards don\'t set out a clear distinction to sort' + (r.reason ? ': ' + s_(r.reason, 200) : '.') + ' Try other topics, or type the distinction you want.' };
      set = sanitizeSortSet({ id: uid('so'), title: r && r.title, module: so.module, topics: so.topics.length ? so.topics : [], focus: so.focus.trim(), sorts: r && r.sorts, items: r && r.items, createdAt: nowISO() });
      if (!set) throw { mine: 'Claude\'s answer couldn\'t be used. Try again.' };
      set.items.forEach(function (it) { it.cards = it.cards.filter(function (id) { return have[id]; }); });
      so.stage = 'Checking every item against your cards…'; renderSort();
      return claudeCaps.sample.json(sortCheckPrompt(set, cards), { cache: false });
    }).then(function (chk) {
      if (!chk || !Array.isArray(chk.bad)) throw { mine: 'The accuracy check didn\'t come back, so nothing is shown. Try again.' };
      var bad = {}; chk.bad.forEach(function (b) { if (b && b.i != null) bad[+b.i] = true; });
      var before = set.items.length;
      set.items = set.items.filter(function (it, i) { return !bad[i] && it.cards.length; });
      set.dropped = before - set.items.length;
      // A classification left with nothing to sort goes too.
      var used = set.sorts.map(function (s, i) { return set.items.some(function (it) { return it.sort === i; }); });
      var map = []; var k = 0; set.sorts = set.sorts.filter(function (s, i) { map[i] = used[i] ? k++ : -1; return used[i]; });
      set.items.forEach(function (it) { it.sort = map[it.sort]; });
      if (set.items.length < 4) throw { mine: 'Too few items passed the accuracy check (' + set.items.length + '). Try again, or pick a different set of topics.' };
      saveSortSet(set);
      sortPlay(set);
    }).then(null, function (err) {
      so.error = err && err.mine ? err.mine : sampleErrorText(err);
    }).then(function () { so.busy = false; if (so.step === 'setup') renderSort(); });
  }

  /* ---- playing ---- */
  function sortShuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function sortPlay(set, only) {
    var pool = only ? only.map(function (i) { return set.items[i]; }) : set.items;
    so.set = set; so.step = 'play';
    so.run = { order: sortShuffle(pool.map(function (it) { return set.items.indexOf(it); })), idx: 0, picks: [], right: 0, streak: 0, best: 0, t0: Date.now(), shown: false, left: 0 };
    sortTick(); renderSort();
  }
  function sortItem() { var r = so.run; return r && so.set.items[r.order[r.idx]]; }
  function sortTick() {
    clearInterval(so.timer);
    var secs = SORT_PACES[so.pace]; if (!secs || !so.run) return;
    so.run.left = secs * 10;
    so.timer = setInterval(function () {
      var r = so.run;
      if (!r || so.step !== 'play' || $('#sortModal').hidden) { clearInterval(so.timer); return; }
      if (r.shown) return;
      r.left--;
      var bar = $('#soClock'); if (bar) { bar.style.width = Math.max(0, r.left / (secs * 10) * 100) + '%'; bar.classList.toggle('low', r.left <= 30); }
      if (r.left <= 0) sortAnswer(-1);
    }, 100);
  }
  function sortAnswer(ci) {
    var r = so.run, it = sortItem(); if (!r || !it || r.shown) return;
    var right = ci === it.cat;
    r.picks.push({ i: r.order[r.idx], pick: ci, right: right });
    if (right) { r.right++; r.streak++; r.best = Math.max(r.best, r.streak); } else r.streak = 0;
    it.cards.forEach(function (id) { if (byId(id)) memoryFlash(id, right ? 1 : 0); });
    r.shown = true; renderSort();
    if (right) setTimeout(function () { if (so.run === r && r.shown) sortNext(); }, 1100);
  }
  function sortNext() {
    var r = so.run; if (!r || !r.shown) return;
    r.idx++; r.shown = false;
    if (r.idx >= r.order.length) return sortFinish();
    sortTick(); renderSort();
  }
  function sortFinish() {
    var r = so.run; clearInterval(so.timer);
    so.step = 'done';
    var cards = {}; r.picks.forEach(function (p) { so.set.items[p.i].cards.forEach(function (id) { cards[id] = 1; }); });
    var topics = {}; Object.keys(cards).forEach(function (id) { var e = byId(id); if (e) topics[topicKey(e)] = 1; });
    memorySession('flash', r.picks.length, r.right, Object.keys(topics));
    so.set.plays = (so.set.plays || []).concat([{ at: nowISO(), n: r.picks.length, r: r.right }]).slice(-20);
    saveSortSet(so.set);
    renderSort();
  }

  /* ---- drawing ---- */
  function sortSetupHTML() {
    var mods = sortModules();
    if (!so.module || mods.indexOf(so.module) === -1) so.module = (state.filter !== 'all' && mods.indexOf(state.filter) !== -1) ? state.filter : mods[0] || '';
    var topics = so.module ? quizTopicList(so.module) : [];
    var h = '<p class="muted">Quick-fire rounds: a short situation appears and you sort it into the right category (for example pure or consequential economic loss, or which type of assault). Built only from your own cards, and every item is checked against them before you see it.</p>';
    if (!mods.length) return h + '<p class="warn">Add some cards with topics first.</p>';
    h += '<div class="so-grid"><div><label class="lbl" for="soModule">Module</label><select id="soModule" class="input">' + mods.map(function (m) { return '<option value="' + m + '"' + (m === so.module ? ' selected' : '') + '>' + esc(MODULE_LABEL[m]) + '</option>'; }).join('') + '</select></div>' +
      '<div><label class="lbl" for="soN">Items</label><select id="soN" class="input">' + [10, 15, 20, 25].map(function (n) { return '<option' + (n === so.n ? ' selected' : '') + '>' + n + '</option>'; }).join('') + '</select></div>' +
      '<div><label class="lbl" for="soPace">Clock</label><select id="soPace" class="input"><option value="fast"' + (so.pace === 'fast' ? ' selected' : '') + '>Fast: 8 s an item</option><option value="steady"' + (so.pace === 'steady' ? ' selected' : '') + '>Steady: 14 s an item</option><option value="none"' + (so.pace === 'none' ? ' selected' : '') + '>No clock</option></select></div></div>' +
      '<label class="lbl" for="soFocus">What do you want to sort? <span class="muted">(optional)</span></label><input id="soFocus" class="input" maxlength="200" placeholder="e.g. pure v consequential economic loss · types of assault · which duty situation" value="' + esc(so.focus) + '">' +
      '<div class="qz-topics-head"><b>Topics</b> <span class="muted">(' + (so.topics.length ? so.topics.length + ' selected' : 'none ticked = every topic') + ')</span></div><div class="so-topics">' +
      topics.map(function (t) { return '<label class="so-topic"><input type="checkbox" data-sotopic="' + esc(t.key) + '"' + (so.topics.indexOf(t.key) !== -1 ? ' checked' : '') + '> ' + esc(t.topic) + ' <span class="muted">' + t.count + '</span></label>'; }).join('') + '</div>';
    if (so.busy) h += '<p class="so-busy"><span class="spinner"></span>' + esc(so.stage || 'Working…') + '</p>';
    if (so.error) h += '<p class="step-note warn">' + esc(so.error) + '</p>';
    if (state.sortsets.length) {
      h += '<h4 class="so-h">Your sorting sets <span class="muted">(play again for free)</span></h4><div class="rn-list">' + state.sortsets.map(function (s) {
        var last = s.plays[s.plays.length - 1];
        return '<div class="rn-item"><div class="rn-item-text"><b>' + esc(s.title) + '</b><span>' + (s.module ? esc(MODULE_LABEL[s.module]) + ' · ' : '') + plural(s.items.length, 'item') + ' · ' + s.sorts.map(function (x) { return esc(x.cats.join(' / ')); }).join(' · ') + '</span>' +
          (last ? '<small>Last time ' + last.r + '/' + last.n + ' · played ' + plural(s.plays.length, 'time') + '</small>' : '<small>Not played yet</small>') + '</div>' +
          '<div class="rn-item-tools"><button type="button" class="btn btn-sm btn-primary" data-so="replay" data-id="' + esc(s.id) + '">▶ Play</button><button type="button" class="btn btn-sm btn-ghost" data-so="del" data-id="' + esc(s.id) + '" title="Delete this set">✕</button></div></div>';
      }).join('') + '</div>';
    }
    return h;
  }
  function sortPlayHTML() {
    var r = so.run, it = sortItem(), sort = so.set.sorts[it.sort], secs = SORT_PACES[so.pace];
    var last = r.shown ? r.picks[r.picks.length - 1] : null;
    var h = '<div class="review-progress"><div class="bar"><i style="width:' + Math.round(r.idx / r.order.length * 100) + '%"></i></div><span>' + (r.idx + 1) + ' of ' + r.order.length + ' · ' + r.right + ' right' + (r.streak >= 3 ? ' · 🔥 ' + r.streak + ' in a row' : '') + '</span></div>' +
      (secs ? '<div class="so-clock"><i id="soClock" style="width:' + (r.shown ? 0 : Math.max(0, r.left / (secs * 10) * 100)) + '%"></i></div>' : '') +
      '<p class="so-q">' + esc(sort.question) + '</p>' +
      '<div class="so-item' + (last ? (last.right ? ' right' : ' wrong') : '') + '">' + esc(it.text) + '</div>' +
      '<div class="so-cats so-n' + sort.cats.length + '">' + sort.cats.map(function (c, i) {
        var cls = last ? (i === it.cat ? ' right' : i === last.pick ? ' wrong' : ' dim') : '';
        return '<button type="button" class="so-cat' + cls + '" data-so="pick" data-i="' + i + '"' + (last ? ' disabled' : '') + '><kbd>' + (i + 1) + '</kbd>' + esc(c) + '</button>';
      }).join('') + '</div>';
    if (last) h += '<div class="so-why"><b>' + (last.right ? '✓ Right.' : last.pick === -1 ? '⏱ Out of time: it\'s ' + esc(sort.cats[it.cat]) + '.' : '✗ It\'s ' + esc(sort.cats[it.cat]) + '.') + '</b> ' + esc(it.why) +
      (last.right ? '' : '<div class="quiz-cards">' + it.cards.map(function (id) { var c = byId(id); return c ? '<button type="button" class="tag" data-peek="' + esc(id) + '">' + esc(c.name) + '</button>' : ''; }).join('') + '</div>') + '</div>';
    return h;
  }
  function sortDoneHTML() {
    var r = so.run, n = r.picks.length, secs = Math.round((Date.now() - r.t0) / 1000);
    var miss = r.picks.filter(function (p) { return !p.right; });
    var h = '<div class="rv-done"><h3>' + r.right + ' / ' + n + '</h3><p class="muted">' + (n ? Math.round(r.right / n * 100) : 0) + '% · best run ' + r.best + ' in a row · ' + Math.floor(secs / 60) + ':' + pad2(secs % 60) + '</p></div>';
    if (miss.length) h += '<h4 class="so-h">To go over (' + miss.length + ')</h4>' + miss.map(function (p) {
      var it = so.set.items[p.i], sort = so.set.sorts[it.sort];
      return '<div class="so-miss"><div class="so-miss-t">' + esc(it.text) + '</div><div><b>' + esc(sort.cats[it.cat]) + '</b>' + (p.pick >= 0 ? ' <span class="muted">(you said ' + esc(sort.cats[p.pick]) + ')</span>' : ' <span class="muted">(out of time)</span>') + '. ' + esc(it.why) + '</div>' +
        '<div class="quiz-cards">' + it.cards.map(function (id) { var c = byId(id); return c ? '<button type="button" class="tag" data-peek="' + esc(id) + '">' + esc(c.name) + '</button>' : ''; }).join('') + '</div></div>';
    }).join('');
    else h += '<p class="so-perfect">🎯 A clean sweep.</p>';
    if (so.set.dropped) h += '<p class="muted so-note">' + plural(so.set.dropped, 'item') + ' Claude wrote didn\'t pass the accuracy check against your cards, so ' + (so.set.dropped === 1 ? 'it was' : 'they were') + ' left out.</p>';
    return h;
  }
  function renderSort() {
    var body = $('#sortBody'), foot = $('#sortFoot'); if (!body) return;
    if (so.step === 'play' && so.run) {
      body.innerHTML = sortPlayHTML();
      var last = so.run.shown && so.run.picks[so.run.picks.length - 1];
      foot.innerHTML = '<button type="button" class="btn" data-so="quit">End round</button><span class="foot-note spacer">Keys 1-' + so.set.sorts[sortItem().sort].cats.length + ' to answer' + (last && !last.right ? ', Enter for the next one' : '') + '.</span>' +
        (last && !last.right ? '<button type="button" class="btn btn-primary" data-so="next">Next →</button>' : '');
      return;
    }
    if (so.step === 'done' && so.run) {
      body.innerHTML = sortDoneHTML();
      var missN = so.run.picks.filter(function (p) { return !p.right; }).length;
      foot.innerHTML = '<button type="button" class="btn" data-so="setup">← New round</button><span class="spacer"></span>' + (missN ? '<button type="button" class="btn" data-so="misses">Replay the ' + missN + ' I missed</button>' : '') + '<button type="button" class="btn btn-primary" data-so="again">Play this set again</button>';
      return;
    }
    body.innerHTML = sortSetupHTML();
    foot.innerHTML = '<span class="foot-note spacer">Uses Claude once to write the set and once to check it. Replaying a saved set is free.</span><button type="button" class="btn" data-close>Close</button><button type="button" class="btn btn-primary" data-so="make"' + (so.busy || !claudeCaps.sample ? ' disabled' : '') + '>✦ Make a round</button>';
  }
  function openSort() {
    if (!sortOn()) return;
    if (so.step !== 'play') { so.step = so.step === 'done' ? 'done' : 'setup'; }
    renderSort(); openModal($('#sortModal'));
    if (so.step === 'play') sortTick();
  }
  function bindSort() {
    var btn = $('#sortBtn'); if (!btn) return;
    btn.hidden = !sortOn();
    if (!sortOn()) return;
    loadLocalSortSets();
    btn.addEventListener('click', openSort);
    var m = $('#sortModal');
    m._onClose = function () { clearInterval(so.timer); };
    m.addEventListener('click', function (ev) {
      var pk = ev.target.closest('[data-peek]'); if (pk) return openPeek(pk.getAttribute('data-peek'));
      var b = ev.target.closest('[data-so]'); if (!b) return;
      var a = b.getAttribute('data-so'), id = b.getAttribute('data-id');
      if (a === 'make') sortMake();
      else if (a === 'pick') sortAnswer(+b.getAttribute('data-i'));
      else if (a === 'next') sortNext();
      else if (a === 'quit') { if (so.run && so.run.picks.length) sortFinish(); else { clearInterval(so.timer); so.step = 'setup'; renderSort(); } }
      else if (a === 'setup') { so.step = 'setup'; so.run = null; renderSort(); }
      else if (a === 'again') sortPlay(so.set);
      else if (a === 'misses') sortPlay(so.set, so.run.picks.filter(function (p) { return !p.right; }).map(function (p) { return p.i; }));
      else if (a === 'replay') { var s = state.sortsets.filter(function (x) { return x.id === id; })[0]; if (s) sortPlay(s); }
      else if (a === 'del') {
        var d = state.sortsets.filter(function (x) { return x.id === id; })[0]; if (!d) return;
        dialog({ title: 'Delete “' + d.title + '”?', message: 'This sorting set is deleted. Your cards are not affected.', buttons: [{ label: 'Cancel', value: false }, { label: 'Delete', value: true, style: 'btn-danger' }] })
          .then(function (yes) { if (yes) deleteSortSet(id).then(renderSort, renderSort); });
      }
    });
    m.addEventListener('change', function (ev) {
      var t = ev.target;
      if (t.id === 'soModule') { so.module = t.value; so.topics = []; renderSort(); }
      else if (t.id === 'soN') so.n = +t.value;
      else if (t.id === 'soPace') so.pace = t.value;
      else if (t.matches('[data-sotopic]')) {
        var k = t.getAttribute('data-sotopic');
        so.topics = so.topics.filter(function (x) { return x !== k; }); if (t.checked) so.topics.push(k);
        var h = $('#sortModal .qz-topics-head .muted'); if (h) h.textContent = '(' + (so.topics.length ? so.topics.length + ' selected' : 'none ticked = every topic') + ')';
      }
    });
    m.addEventListener('input', function (ev) { if (ev.target.id === 'soFocus') so.focus = ev.target.value.slice(0, 200); });
    document.addEventListener('keydown', function (ev) {
      if (m.hidden || so.step !== 'play' || !so.run) return;
      var tag = (ev.target.tagName || '').toLowerCase(); if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      var it = sortItem(); if (!it) return;
      if (!so.run.shown && /^[1-4]$/.test(ev.key) && +ev.key <= so.set.sorts[it.sort].cats.length) { ev.preventDefault(); sortAnswer(+ev.key - 1); }
      else if (so.run.shown && ev.key === 'Enter') { ev.preventDefault(); sortNext(); }
    });
  }
