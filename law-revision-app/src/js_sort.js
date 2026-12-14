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
          costs nothing; "✦ Next round" writes a fresh one (prefetched halfway through a round). Each item updates the card's study memory (`memoryFlash`) like a quick-test card.
     ------------------------------------------------------------------ */
  var SORT_KEY = 'lawRevisionApp.v1.sortsets', SORT_MAX_CARDS = 40, SORT_PACES = { fast: 8, steady: 14, none: 0 };
  var so = { step: 'setup', module: '', topics: [], focus: '', n: 15, pace: 'steady', style: '', set: null, next: null, nextJob: null, waitNext: false, busy: false, error: '', run: null, timer: null };
  state.sortsets = [];
  if (window.__soExpose) window.__so = so;   // tests only

  function sortOn() { return EDITION !== 'friends'; }
  function sanitizeSortSet(d) {
    if (!d || typeof d !== 'object' || typeof d.id !== 'string' || !Array.isArray(d.sorts) || !Array.isArray(d.items)) return null;
    var sorts = d.sorts.map(function (x) {
      if (!x || typeof x !== 'object') return null;
      var cats = arr(x.cats, 5, 80);
      return cats.length >= 2 ? { title: s_(x.title, 120), question: s_(x.question, 160) || 'Which is it?', cats: cats } : null;
    }).filter(Boolean).slice(0, 12);
    if (!sorts.length) return null;
    var items = d.items.map(function (it) {
      if (!it || typeof it !== 'object') return null;
      var si = +it.sort, ci = +it.cat;
      if (!(si >= 0 && si < sorts.length) || !(ci >= 0 && ci < sorts[si].cats.length)) return null;
      var text = s_(it.text, 300); if (!text) return null;
      return { sort: si, cat: ci, text: text, why: s_(it.why, 400), cards: arr(it.cards, 6, 120) };
    }).filter(Boolean).slice(0, 60);
    if (!items.length) return null;
    var plays = (Array.isArray(d.plays) ? d.plays : []).map(function (p) { return p && typeof p === 'object' ? { at: s_(p.at, 40), n: +p.n || 0, r: +p.r || 0 } : null; }).filter(Boolean).slice(-20);
    return { id: d.id.replace(/[^A-Za-z0-9_\-]/g, '-').slice(0, 80), title: s_(d.title, 160) || sorts[0].title || 'Sorting set', module: MODULE_LABEL[modId(d.module)] ? modId(d.module) : '',
      topics: arr(d.topics, 80, 200), focus: s_(d.focus, 200), style: SO_STYLES[d.style] ? d.style : '', n: +d.n || 0, sorts: sorts, items: items, dropped: +d.dropped || 0, reasons: arr(d.reasons, 40, 300), createdAt: s_(d.createdAt, 40), plays: plays };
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

  /* ---- which cards ----
     Owner (11 Dec): rounds ignored the topics ticked and always said "from 45 cards" (the first 45 cards in library order,
     and a typed focus padded with unrelated cards). Now: ONLY cards from the chosen topics, spread evenly across them,
     a fresh random mix each round (cards used least in earlier rounds first), and umbrella topics (e.g. "Theft" = every
     "Theft – …" topic) as well as the precise ones. */
  function soGroupName(topic) { return String(topic || '').replace(/[‘’]/g, '\'').split(/\s+[–—-]\s+|\s+\/\s+|\s*:\s+/)[0].trim(); }
  function sortTopicGroups(module) {
    var counts = {};
    state.entries.forEach(function (e) { if (e.module === module && e.topic && (e.ratio || e.facts)) { var k = topicKey(e); counts[k] = (counts[k] || 0) + 1; } });
    var groups = {}, order = [];
    Object.keys(counts).sort(function (a, b) { return a.localeCompare(b); }).forEach(function (k) {
      var topic = k.split('|').slice(1).join('|'), g = soGroupName(topic), gk = g.toLowerCase();
      if (!groups[gk]) { groups[gk] = { name: g, topics: [], count: 0 }; order.push(gk); }
      groups[gk].topics.push({ key: k, topic: topic, count: counts[k] }); groups[gk].count += counts[k];
    });
    return order.sort().map(function (gk) { return groups[gk]; });
  }
  function sortModules() {
    var have = {}; state.entries.forEach(function (e) { if (e.topic) have[e.module] = (have[e.module] || 0) + 1; });
    return Object.keys(have).sort(function (a, b) { return MOD_ORDER[a] - MOD_ORDER[b]; });
  }
  // Words from "what do you want to sort?" ("s20", "s.47" → "s 20", "s 47").
  function soFocusWords(text) {
    var t = String(text || '').toLowerCase().replace(/\bs(?:ection)?\.?\s*(\d+)/g, 's $1');
    var out = [], re = /s \d+[a-z]?|[a-z0-9]+/g, m;
    while ((m = re.exec(t))) if (/^s \d/.test(m[0]) || (m[0].length > 3 && SO_STOP.indexOf(m[0]) === -1)) out.push(m[0]);
    return out;
  }
  var SO_STOP = ['versus', 'between', 'which', 'what', 'type', 'types', 'kind', 'kinds', 'whether', 'from', 'with', 'that', 'this', 'them', 'want', 'test', 'tested', 'questions', 'question', 'sort', 'sorting', 'game', 'about', 'specifically', 'only', 'whole', 'general', 'difference', 'offence', 'offences', 'case', 'cases', 'rule', 'rules', 'when', 'does', 'count', 'counts'];
  function soCardText(e) { return (e.name + ' ' + e.topic + ' ' + (e.facts || '') + ' ' + (e.ratio || '') + ' ' + (e.strategy || '') + ' ' + (e.citation || '')).toLowerCase().replace(/\bs(?:ection)?\.?\s*(\d+)/g, 's $1'); }
  // How often each card has been used in earlier rounds, so new rounds lean on the ones used least.
  function soUsage() {
    var u = {}; state.sortsets.forEach(function (s) { s.items.forEach(function (it) { it.cards.forEach(function (id) { u[id] = (u[id] || 0) + 1; }); }); });
    return u;
  }
  function sortCards(cfg) {
    var all = state.entries.filter(function (e) { return e.module === cfg.module && e.topic && (e.ratio || e.facts); });
    var pool = all;
    if (cfg.topics.length) { var want = {}; cfg.topics.forEach(function (k) { want[k] = true; }); pool = all.filter(function (e) { return want[topicKey(e)]; }); }
    var words = soFocusWords(cfg.focus), score = function (e) { var t = soCardText(e); return words.filter(function (w) { return t.indexOf(w) !== -1; }).length; };
    if (words.length) {
      // Nothing ticked + a typed focus: the topics it names (e.g. "s 20", "dishonesty", "attempts"), else the cards that
      // match it in the topics that match it most — never unrelated padding.
      if (!cfg.topics.length) {
        var low = function (t) { return t.toLowerCase().replace(/[‘’]/g, '\'').replace(/\bs(?:ection)?\.?\s*(\d+)/g, 's $1'); };
        // Topics whose names match the most words you typed ("dishonesty in theft" → Theft – Dishonesty, not all theft).
        var tw = {}, top = 0;
        pool.forEach(function (e) { var k = topicKey(e); if (tw[k] == null) { var t = low(e.topic); tw[k] = words.filter(function (w) { return t.indexOf(w) !== -1; }).length; top = Math.max(top, tw[k]); } });
        var named = top ? pool.filter(function (e) { return tw[topicKey(e)] === top; }) : [];
        if (named.length >= 2) {
          pool = named;
        } else {
          var hit = pool.filter(function (e) { return score(e) > 0; });
          if (hit.length >= 2) {
            var tk = {}; hit.forEach(function (e) { tk[topicKey(e)] = (tk[topicKey(e)] || 0) + score(e); });
            var best = Math.max.apply(null, Object.keys(tk).map(function (k) { return tk[k]; }));
            pool = hit.filter(function (e) { return tk[topicKey(e)] >= best / 2; });
          }
        }
      }
    }
    // EVERY card in the chosen topics (owner, 12 Dec: Product Liability has 60-odd cards and only 40 were used), the ones
    // tested least so far first; sortWrite splits them between several writing calls.
    var used = soUsage();
    return pool.map(function (e) { return { e: e, w: (words.length ? score(e) * 3 : 0) - (used[e.id] || 0) * 2 + Math.random() }; })
      .sort(function (a, b) { return b.w - a.w; }).map(function (x) { return x.e; });
  }
  // Cards the owner has actually played an item on (rounds played at least once).
  function soTested() {
    var t = {}; state.sortsets.forEach(function (s) { if (s.plays && s.plays.length) s.items.forEach(function (it) { it.cards.forEach(function (id) { t[id] = true; }); }); });
    return t;
  }
  function soCoverage(cfg) {
    var cards = sortCards(cfg), t = soTested();
    return { total: cards.length, tested: cards.filter(function (e) { return t[e.id]; }).length };
  }

  /* ---- Claude: write the set, then check it ---- */
  var SO_STYLES = {
    which: { label: 'Which one is it?', eg: 'e.g. assault, battery, s 47, s 20 or s 18', text: 'WHICH ONE IS IT: the categories are the rival offences, torts, rules, terms or doctrines in these topics that students mix up (e.g. "Simple assault, battery, s 47, s 20 or s 18?", "Offer or invitation to treat?", "Private nuisance, public nuisance or Rylands v Fletcher?", "Condition, warranty or innominate term?"). Each item is a situation that is clearly one of them.' },
    yesno: { label: 'Does it count?', eg: 'e.g. is this an attempt? is a duty owed?', text: 'DOES IT COUNT: one legal test from the cards with two categories naming both answers (e.g. "Attempt" / "Merely preparatory", "Appropriation" / "No appropriation", "Duty of care owed" / "No duty", "Course of employment" / "Frolic of his own", "Defective product" / "Not defective", "Binding precedent" / "Persuasive only"). Each item is a situation the test clearly answers one way.' },
    missing: { label: 'What\'s missing?', eg: 'which element fails', text: 'WHAT\'S MISSING: the categories are the elements of ONE offence, tort or doctrine on the cards (at most 5, e.g. theft: "Property", "Belonging to another", "Dishonesty", "Intention to permanently deprive"; negligence: "Duty", "Breach", "Causation", "Remoteness"). Each item is a situation in which exactly ONE element is clearly NOT met and all the others are; the question asks which element fails.' },
    outcome: { label: 'Liable or not?', eg: 'who wins', text: 'OUTCOME: two or three outcomes (e.g. "Guilty of theft" / "Not guilty", "Employer vicariously liable" / "Not liable", "Binding contract" / "No contract", "Claim succeeds" / "Claim fails"). Each item turns on ONE rule on the cards, and the outcomes are spread both ways.' },
    defence: { label: 'Which defence or remedy?', eg: 'e.g. consent, self-defence; damages, injunction', text: 'DEFENCE OR REMEDY: the categories are defences, partial defences, exceptions or remedies that are on the cards (e.g. "Consent", "Self-defence", "No defence"; "Damages", "Specific performance", "Injunction", "Rescission"; "Volenti", "Contributory negligence", "Illegality"). Each item clearly calls for one of them.' },
    caselike: { label: 'Which case is it like?', eg: 'match a new story to the case', text: 'WHICH CASE IS IT LIKE: the categories are 2 to 4 cases that are on the cards; each item is a NEW made-up situation decided by the principle of exactly one of them (never just retell a case\'s own facts).' }
  };
  var SO_STYLE_KEYS = ['which', 'yesno', 'missing', 'outcome', 'defence', 'caselike'];
  var SO_SCENES = ['a supermarket', 'a nightclub', 'a football match', 'a building site', 'a hospital ward', 'a farm', 'a school trip', 'an online marketplace', 'an airport', 'a wedding', 'an office party', 'a car park', 'a gym', 'a music festival', 'a train', 'student halls', 'a restaurant kitchen', 'a bank', 'a zoo', 'a car dealership', 'a sports club', 'a family home', 'a pub', 'a delivery van', 'a theme park', 'a recording studio', 'a fishing boat', 'a garden centre', 'a hair salon', 'a ski trip', 'a village fête', 'a tech start-up', 'a cinema', 'a taxi', 'a flat share', 'a charity shop', 'a boxing gym', 'a beach', 'a factory', 'a council office'];
  // Owner (14 Dec): "which case is it?" rounds are not needed for Contract or the English Legal System (they don't memorise
  // which case goes with which issue there), and should be much rarer for Criminal and Tort. Other modules: as before.
  var SO_CASES = { contract: 'never', els: 'never', criminal: 'rare', tort: 'rare' }, SO_CASE_RARE = 0.12;
  function soCasePolicy(module) { return SO_CASES[module] || 'ok'; }
  function soStyleKeys(module) { return soCasePolicy(module) === 'never' ? SO_STYLE_KEYS.filter(function (k) { return k !== 'caselike'; }) : SO_STYLE_KEYS; }
  function soPickStyles(style, module) {
    var pol = soCasePolicy(module);
    if (style && SO_STYLES[style] && !(style === 'caselike' && pol === 'never')) return [style];
    var pool = SO_STYLE_KEYS.filter(function (k) { return k !== 'caselike'; });
    var out = sortShuffle(pool).slice(0, 2 + (Math.random() < 0.5 ? 1 : 0));
    var rnd = window.__soCaseRnd != null ? window.__soCaseRnd : Math.random();   // tests can fix it
    if (pol === 'ok' ? rnd < 0.5 : pol === 'rare' && rnd < SO_CASE_RARE) out[out.length - 1] = 'caselike';
    return out;
  }
  // A classification whose categories are case names ("Donoghue v Stevenson", "R v Woollin", "Re Polemis") or that asks which case applies.
  var SO_CASE_RE = /(\s|^)v\.?\s|^Re\s|^R\s*\(/;
  function soIsCaseSort(x) {
    if (!x || typeof x !== 'object') return false;
    var cats = Array.isArray(x.cats) ? x.cats : [];
    return cats.filter(function (c) { return SO_CASE_RE.test(String(c || '').trim()); }).length >= 2 || /which case|what case|which authority/i.test(String(x.question || '') + ' ' + String(x.title || ''));
  }
  // Removes "which case" classifications (and their items) from Claude's answer when this round mustn't have them.
  function soDropCaseSorts(r) {
    if (!r || !Array.isArray(r.sorts) || !Array.isArray(r.items)) return 0;
    var map = {}, keep = [];
    r.sorts.forEach(function (x, i) { if (!soIsCaseSort(x)) { map[i] = keep.length; keep.push(x); } });
    if (keep.length === r.sorts.length) return 0;
    var before = r.items.length;
    r.items = r.items.filter(function (it) { return it && map[+it.sort] != null; }).map(function (it) { return Object.assign({}, it, { sort: map[+it.sort] }); });
    r.sorts = keep;
    return before - r.items.length;
  }
  // Items written in earlier rounds on these topics, so a new round doesn't repeat them.
  function soEarlierItems(cfg, cards) {
    var mine = {}; cards.forEach(function (e) { mine[e.id] = true; });
    var out = [];
    state.sortsets.forEach(function (s) { if (s.module !== cfg.module) return; s.items.forEach(function (it) { if (it.cards.some(function (id) { return mine[id]; })) out.push(it.text); }); });
    return out.slice(0, 60);
  }
  function soTopicNames(cards) { var t = {}; cards.forEach(function (e) { t[e.topic] = (t[e.topic] || 0) + 1; }); return Object.keys(t); }
  function sortPrompt(cfg, cards, count, avoid, styles) {
    styles = styles || soPickStyles(cfg.style, cfg.module);
    var topics = soTopicNames(cards), earlier = soEarlierItems(cfg, cards).concat(avoid || []), tested = soTested();
    var scenes = sortShuffle(SO_SCENES).slice(0, 8);
    return ['SORTING GAME',
      'A law student finds it hard to tell WHICH legal category, offence, rule or principle applies to a situation. Write one quick-fire round of a sorting game from their revision cards below.',
      'TOPICS CHOSEN (' + MODULE_LABEL[cfg.module] + '): ' + topics.join('; ') + '.',
      'Every classification and every item must test the law of THESE topics only, using these cards. Never write about any other topic or area of law, even one you know well. Spread the items across as many of these topics as you can.',
      cfg.focus ? 'The student specifically wants to practise: "' + cfg.focus + '". Build the round around exactly that.' : '',
      'Step 1. Write 1 to 3 classifications: a question with 2 to 5 categories. Make them of these kinds this round:',
      styles.map(function (k) { return '  · ' + SO_STYLES[k].text; }).join('\n'),
      '  The categories must be defined by the rules on the cards (the cards decide which category a situation falls in).',
      styles.indexOf('caselike') === -1 ? '  NO CASE-MATCHING this round: never make case names the categories and never ask which case a situation is like or which case is relevant to an issue. Test the rules themselves, not which case goes with which issue.' : '',
      'Step 2. Write ' + count + ' items in total across your classifications. Each item is ONE short sentence (at most 25 words): a fresh, concrete mini-situation with people described by role (D, V, C, the shopkeeper…), like "D spits at V in the street" or "Factory owner loses profits while the cut power cable is repaired". Rules:',
      '- Each item falls CLEARLY into exactly one category under the rules on the cards. No item that the cards leave uncertain, that depends on facts not given, or that could fairly be argued either way.',
      '- Use ONLY the law stated on the cards. Never use or name any case, statute or rule not on the cards. Make the student apply the rule, never just recall it. Include near-misses that test the exact boundary, and spread the right answers across all categories.',
      '- Be inventive and varied: different people, settings and ways of meeting (or just missing) each rule. Settings to draw on this round: ' + scenes.join(', ') + '.',
      earlier.length ? '- The student has already had the items below. Do NOT repeat them or write close copies; find new situations:\n' + earlier.map(function (t) { return '    × ' + t; }).join('\n') : '',
      '- "why": at most 30 words, in plain English for a beginner: the rule from the cards that decides it and the fact that triggers it (e.g. "Loss flowing directly from physical damage to the claimant\'s property is consequential, so recoverable."). UK spelling.',
      '- "cards": the ids of the card(s) whose rule decides it, copied exactly.',
      '- COVER THE CARDS: base the items on as many DIFFERENT cards as you can (ideally a different card for each item), starting with the cards marked ★ (not tested yet).',
      'If the cards do not support a fair game of that kind, use another kind from the list above; only if none works reply {"sorts": [], "items": [], "reason": "a short explanation"}.',
      'Reply with ONLY JSON: {"title": "short name for this round", "sorts": [{"title": "short name", "question": "the question asked for each item", "cats": ["category", "..."]}], "items": [{"sort": index into sorts, "text": "...", "cat": index into that sort\'s cats, "why": "...", "cards": ["ids"]}]}',
      '', 'CARDS:', cards.map(function (e) { return '[' + e.id + '] (topic: ' + e.topic + ')' + (tested[e.id] ? '' : ' ★') + '\n' + entryNotes(e); }).join('\n\n')].filter(function (x) { return x !== ''; }).join('\n');
  }
  function sortCheckPrompt(set, cards) {
    return ['SORTING GAME CHECK',
      'You are a strict law tutor checking a sorting game made from a student\'s revision cards, before the student sees it. The student chose these topics: ' + soTopicNames(cards).join('; ') + '. For EACH item decide, using ONLY the law on the cards below:',
      '- Is it about the chosen topics (not some other area of law)?',
      '- Is the given category correct under the cards\' rules?',
      '- Does it fall clearly into that ONE category (not arguable either way, and not dependent on facts that aren\'t given)?',
      '- Is the "why" accurate and supported by the cards, naming nothing that isn\'t on them?',
      'List an item as bad if the category is wrong, it is genuinely arguable, it is off the chosen topics, or it relies on law that is not on the cards. Do NOT fail an item for style or because it could be worded better.',
      'If the item and its category are right and only the "why" is inaccurate or unclear, do not fail it: give a corrected "why" (at most 30 words, plain English, only law on the cards) in "fix" instead.',
      'Reply with ONLY JSON: {"bad": [{"i": item number, "reason": "..."}], "fix": [{"i": item number, "why": "corrected why"}]}',
      '', 'CLASSIFICATIONS:', set.sorts.map(function (s, i) { return 'S' + i + ': ' + s.question + ' — ' + s.cats.map(function (c, j) { return j + ' = ' + c; }).join('; '); }).join('\n'),
      '', 'ITEMS:', set.items.map(function (it, i) { return i + '. [S' + it.sort + '] "' + it.text + '" → ' + set.sorts[it.sort].cats[it.cat] + '. Why: ' + it.why; }).join('\n'),
      '', 'CARDS:', cards.map(function (e) { return '[' + e.id + '] (topic: ' + e.topic + ')\n' + entryNotes(e); }).join('\n\n')].join('\n');
  }
  function soCfg() { return { module: so.module, topics: so.topics.slice(), focus: so.focus.trim(), n: so.n, style: so.style === 'caselike' && soCasePolicy(so.module) === 'never' ? '' : so.style }; }
  function soCfgKey(c) { return [c.module, c.topics.slice().sort().join(','), c.focus, c.n, c.style].join('§'); }
  // One writing call + its check over some cards. Resolves {sorts, items, dropped, reasons} (items already checked).
  var SO_PART = 30;
  function soPart() { return window.__soPart || SO_PART; }   // tests can make parts smaller
  function soWritePart(cfg, cards, count, avoid) {
    var have = {}, low = {}; cards.forEach(function (e) { have[e.id] = true; low[e.id.toLowerCase()] = e.id; });
    var idOf = function (x) { x = String(x || '').replace(/^\[|\]$/g, '').trim(); return have[x] ? x : low[x.toLowerCase()] || null; };
    var part, styles = soPickStyles(cfg.style, cfg.module), caseCut = 0;
    return claudeCaps.sample.json(sortPrompt(cfg, cards, count, avoid, styles), { cache: false }).then(function (r) {
      if (styles.indexOf('caselike') === -1) caseCut = soDropCaseSorts(r);
      if (r && Array.isArray(r.sorts) && !r.sorts.length && caseCut) throw { mine: 'Claude only wrote "which case" questions, which this round leaves out. Try again.' };
      if (r && Array.isArray(r.sorts) && !r.sorts.length) throw { mine: 'These cards don\'t set out a clear distinction to sort' + (r.reason ? ': ' + s_(r.reason, 200) : '.') + ' Try other topics, or type the distinction you want.' };
      part = sanitizeSortSet({ id: 'part', title: r && r.title, sorts: r && r.sorts, items: r && r.items });
      if (!part) throw { mine: 'Claude\'s answer couldn\'t be used. Try again.' };
      // Only cards that were sent (so only the chosen topics) can back an item.
      part.items.forEach(function (it) { it.cards = it.cards.map(idOf).filter(Boolean).filter(function (id, i, a) { return a.indexOf(id) === i; }); });
      return claudeCaps.sample.json(sortCheckPrompt(part, cards), { cache: false });
    }).then(function (chk) {
      if (!chk || !Array.isArray(chk.bad)) throw { mine: 'The accuracy check didn\'t come back, so nothing is shown. Try again.' };
      var bad = {}, reasons = [];
      chk.bad.forEach(function (b) { if (b && b.i != null && part.items[+b.i]) { bad[+b.i] = true; reasons.push('“' + part.items[+b.i].text + '”: ' + s_(b.reason, 200)); } });
      (Array.isArray(chk.fix) ? chk.fix : []).forEach(function (f) { var it = f && part.items[+f.i]; if (it && !bad[+f.i] && s_(f.why, 400)) it.why = s_(f.why, 400); });
      var before = part.items.length;
      part.items.forEach(function (it, i) { if (!bad[i] && !it.cards.length) reasons.push('“' + it.text + '”: not linked to one of your cards'); });
      part.items = part.items.filter(function (it, i) { return !bad[i] && it.cards.length; });
      return { title: part.title, sorts: part.sorts, items: part.items, dropped: before - part.items.length, reasons: reasons };
    });
  }
  // Writes and checks one round. Resolves with the set (not saved yet), or rejects {mine: message}.
  // Owner (12 Dec): up to 40 items, and use EVERY card of the topic. The cards (least tested first) are split into parts of
  // ≤30 — as many parts as the items allow (≥4 items each) — written at the same time; anything the check drops is topped up.
  function sortWrite(cfg, onStage) {
    var all = sortCards(cfg);
    if (all.length < 2) return Promise.reject({ mine: 'There aren\'t enough cards in that choice yet. Pick more topics or another module.' });
    var nParts = Math.max(1, Math.min(Math.ceil(all.length / soPart()), Math.floor(cfg.n / 4)));
    var use = all.slice(0, nParts * soPart());
    var tIdx = {}; use.forEach(function (e, i) { if (tIdx[e.topic] == null) tIdx[e.topic] = i; });
    use = use.slice().sort(function (a, b) { return tIdx[a.topic] - tIdx[b.topic]; });   // keep each topic together
    var parts = [], per = Math.ceil(use.length / nParts);
    for (var i = 0; i < use.length; i += per) parts.push(use.slice(i, i + per));
    var shares = parts.map(function (p) { return Math.max(3, Math.round(cfg.n * p.length / use.length)); });
    var topicsN = soTopicNames(use).length, done = 0;
    var msg = function () { return 'Writing a fresh round of ' + cfg.n + ' on ' + plural(topicsN, 'topic') + ' from ' + cardsWord(use.length) + (all.length > use.length ? ' (of ' + all.length + ')' : '') + (parts.length > 1 ? ' · part ' + Math.min(done + 1, parts.length) + ' of ' + parts.length : '') + '…'; };
    onStage(msg());
    var set = { id: uid('so'), title: '', module: cfg.module, topics: cfg.topics, focus: cfg.focus, style: cfg.style, n: cfg.n, sorts: [], items: [], dropped: 0, reasons: [], createdAt: nowISO() };
    var add = function (r, keep) {
      if (!set.title) set.title = r.title;
      var used = r.sorts.map(function (s, k) { return r.items.some(function (it) { return it.sort === k; }); });
      var map = []; r.sorts.forEach(function (s, k) { if (used[k] && set.sorts.length < 12) { map[k] = set.sorts.length; set.sorts.push(s); } });
      var kept = r.items.filter(function (it) { return map[it.sort] != null; }).slice(0, keep);
      kept.forEach(function (it) { it.sort = map[it.sort]; set.items.push(it); });
      set.dropped += r.dropped; set.reasons = set.reasons.concat(r.reasons).slice(0, 40);
    };
    var firstErr = null;
    var one = function (k) {
      return soWritePart(cfg, parts[k], Math.min(30, Math.ceil(shares[k] * 1.3) + 1), []).then(function (r) { done++; onStage(msg()); return r; }, function (err) { done++; firstErr = firstErr || err; return null; });
    };
    // Up to 3 parts at a time.
    var results = [], next = 0;
    var lane = function () { if (next >= parts.length) return Promise.resolve(); var k = next++; return one(k).then(function (r) { results[k] = r; return lane(); }); };
    var lanes = []; for (var l = 0; l < Math.min(3, parts.length); l++) lanes.push(lane());
    return Promise.all(lanes).then(function () {
      results.forEach(function (r, k) { if (r) add(r, shares[k]); });
      // Top up what the check dropped (up to 4 more calls), from the cards with no item yet.
      var topUp = function (tries) {
        var short = cfg.n - set.items.length;
        if (short <= 0 || tries >= 4) return Promise.resolve();
        var covered = {}; set.items.forEach(function (it) { it.cards.forEach(function (id) { covered[id] = true; }); });
        var pool = use.filter(function (e) { return !covered[e.id]; }).concat(use.filter(function (e) { return covered[e.id]; })).slice(0, soPart());
        onStage('Topping up: writing ' + plural(short, 'more item') + '…');
        return soWritePart(cfg, pool, Math.min(30, Math.ceil(short * 1.6) + 1), set.items.map(function (it) { return it.text; })).then(function (r) { add(r, short); return r.items.length ? topUp(tries + 1) : null; }, function (err) { firstErr = firstErr || err; });
      };
      return topUp(0);
    }).then(function () {
      if (set.items.length < Math.min(4, cfg.n)) throw (firstErr && firstErr.mine ? firstErr : { mine: firstErr ? sampleErrorText(firstErr) : 'Too few items passed the accuracy check (' + set.items.length + '). Try again, or pick a different set of topics.' });
      set.items = set.items.slice(0, cfg.n);
      set.title = set.title || 'Sorting round';
      return sanitizeSortSet(set);
    });
  }
  function sortMake(cfg) {
    if (so.busy) return;
    if (!claudeCaps.sample) { toast('Sort it is written by Claude, which works when the app is opened in claude.ai.', { type: 'error' }); return; }
    cfg = cfg || soCfg();
    // A round already written in the background for these same choices starts straight away.
    if (so.next && so.next.key === soCfgKey(cfg)) { var ready = so.next.set; so.next = null; saveSortSet(ready); return sortPlay(ready); }
    if (so.nextJob && so.nextJob.key === soCfgKey(cfg)) { so.waitNext = true; so.busy = true; so.error = ''; so.stage = 'Your next round is nearly ready…'; so.step = 'setup'; so.run = null; renderSort(); return; }
    so.busy = true; so.error = ''; so.step = 'setup'; so.run = null; renderSort();
    sortWrite(cfg, function (t) { so.stage = t; if (so.step === 'setup') renderSort(); }).then(function (set) {
      saveSortSet(set); sortPlay(set);
    }, function (err) {
      so.error = err && err.mine ? err.mine : sampleErrorText(err);
    }).then(function () { so.busy = false; if (so.step === 'setup') renderSort(); });
  }
  // Halfway through a round, quietly write the next one (same choices) so "Next round" starts at once.
  function sortPrefetch() {
    var s = so.set; if (!s || !s.cfg || so.next || so.nextJob || !claudeCaps.sample) return;
    var cfg = s.cfg, key = soCfgKey(cfg), job = { key: key };
    so.nextJob = job;
    sortWrite(cfg, function () {}).then(function (set) {
      if (so.nextJob !== job) return;
      so.nextJob = null; so.next = { key: key, set: set };
      if (so.waitNext) { so.waitNext = false; so.busy = false; so.next = null; saveSortSet(set); sortPlay(set); }
      else if (so.step === 'done') renderSort();
    }, function (err) {
      if (so.nextJob !== job) return;
      so.nextJob = null;
      if (so.waitNext) { so.waitNext = false; so.busy = false; so.error = err && err.mine ? err.mine : sampleErrorText(err); if (so.step === 'setup') renderSort(); }
    });
  }
  function soSetCfg(s) { return { module: s.module, topics: s.topics.slice(), focus: s.focus || '', n: s.n || so.n, style: s.style || '' }; }
  /* ---- playing ---- */
  function sortShuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function sortPlay(set, only) {
    var pool = only ? only.map(function (i) { return set.items[i]; }) : set.items;
    so.set = set; so.step = 'play'; set.cfg = soSetCfg(set);
    so.run = { only: !!only, order: sortShuffle(pool.map(function (it) { return set.items.indexOf(it); })), idx: 0, picks: [], right: 0, streak: 0, best: 0, t0: Date.now(), shown: false, left: 0 };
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
    if (!r.only && r.picks.length === Math.ceil(r.order.length / 2)) sortPrefetch();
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
  function soSelInfo() {
    var groups = so.module ? sortTopicGroups(so.module) : [], sel = {}, n = 0, cards = 0;
    so.topics.forEach(function (k) { sel[k] = true; });
    groups.forEach(function (g) { g.topics.forEach(function (t) { if (sel[t.key]) { n++; cards += t.count; } }); });
    var cv = so.module ? soCoverage(soCfg()) : null;
    return (so.topics.length ? n + ' selected · ' + cardsWord(cards) : 'none ticked = the whole module') + (cv && cv.total ? ' · tested on ' + cv.tested + ' of ' + cv.total + ' so far' : '');
  }
  function sortSetupHTML() {
    var mods = sortModules();
    if (!so.module || mods.indexOf(so.module) === -1) so.module = (state.filter !== 'all' && mods.indexOf(state.filter) !== -1) ? state.filter : mods[0] || '';
    var groups = so.module ? sortTopicGroups(so.module) : [], sel = {};
    so.topics.forEach(function (k) { sel[k] = true; });
    var h = '<p class="muted">Quick-fire rounds: a short situation appears and you sort it, e.g. is it s 47, s 20 or s 18? is it an attempt or merely preparatory? is the employer liable? Every round is new, built only from your own cards on the topics you pick, and every item is checked against them before you see it.</p>';
    if (!mods.length) return h + '<p class="warn">Add some cards with topics first.</p>';
    h += '<div class="so-grid"><div><label class="lbl" for="soModule">Module</label><select id="soModule" class="input">' + mods.map(function (m) { return '<option value="' + m + '"' + (m === so.module ? ' selected' : '') + '>' + esc(MODULE_LABEL[m]) + '</option>'; }).join('') + '</select></div>' +
      '<div><label class="lbl" for="soStyle">Kind of round</label><select id="soStyle" class="input"><option value=""' + (!so.style ? ' selected' : '') + '>🎲 Mix it up</option>' + soStyleKeys(so.module).map(function (k) { return '<option value="' + k + '"' + (so.style === k ? ' selected' : '') + '>' + esc(SO_STYLES[k].label + ' (' + SO_STYLES[k].eg + ')') + '</option>'; }).join('') + '</select></div>' +
      '<div><label class="lbl" for="soN">Items</label><select id="soN" class="input">' + [10, 15, 20, 25, 30, 35, 40].map(function (n) { return '<option' + (n === so.n ? ' selected' : '') + '>' + n + '</option>'; }).join('') + '</select></div>' +
      '<div><label class="lbl" for="soPace">Clock</label><select id="soPace" class="input"><option value="fast"' + (so.pace === 'fast' ? ' selected' : '') + '>Fast: 8 s an item</option><option value="steady"' + (so.pace === 'steady' ? ' selected' : '') + '>Steady: 14 s an item</option><option value="none"' + (so.pace === 'none' ? ' selected' : '') + '>No clock</option></select></div></div>' +
      '<label class="lbl" for="soFocus">Anything specific? <span class="muted">(optional)</span></label><input id="soFocus" class="input" maxlength="200" placeholder="e.g. s 20 v s 18 · when is it an attempt · pure v consequential economic loss" value="' + esc(so.focus) + '">' +
      '<div class="qz-topics-head"><b>Topics</b> <span class="muted so-selinfo">(' + esc(soSelInfo()) + ')</span>' + (so.topics.length ? ' <button type="button" class="btn btn-sm btn-ghost" data-so="clear">Clear</button>' : '') + '</div>' +
      '<p class="muted so-hint">Tick a whole area (e.g. Theft) or open it to pick just one part (e.g. Dishonesty).</p><div class="so-groups">' +
      groups.map(function (g) {
        if (g.topics.length === 1) { var t = g.topics[0]; return '<label class="so-topic"><input type="checkbox" data-sotopic="' + esc(t.key) + '"' + (sel[t.key] ? ' checked' : '') + '> <b>' + esc(t.topic) + '</b> <span class="muted">' + t.count + '</span></label>'; }
        var on = g.topics.filter(function (t) { return sel[t.key]; }).length;
        return '<div class="so-group"><label class="so-topic"><input type="checkbox" data-sogroup="' + esc(g.name) + '"' + (on === g.topics.length ? ' checked' : '') + (on && on < g.topics.length ? ' data-partial="1"' : '') + '> <b>' + esc(g.name) + '</b> <span class="muted">all ' + g.topics.length + ' parts · ' + g.count + '</span></label>' +
          '<details' + (on && on < g.topics.length ? ' open' : '') + '><summary>Pick parts</summary><div class="so-sub">' +
          g.topics.map(function (t) { return '<label class="so-topic"><input type="checkbox" data-sotopic="' + esc(t.key) + '"' + (sel[t.key] ? ' checked' : '') + '> ' + esc(t.topic.replace(/^[^–—\/:-]+\s+[–—-]\s+/, '')) + ' <span class="muted">' + t.count + '</span></label>'; }).join('') + '</div></details></div>';
      }).join('') + '</div>';
    if (so.busy) h += '<p class="so-busy"><span class="spinner"></span>' + esc(so.stage || 'Working…') + '</p>';
    if (so.error) h += '<p class="step-note warn">' + esc(so.error) + '</p>';
    if (state.sortsets.length) {
      h += '<details class="so-saved"><summary class="so-h">Your earlier rounds (' + state.sortsets.length + ') <span class="muted">· play again for free</span></summary><div class="rn-list">' + state.sortsets.map(function (s) {
        var last = s.plays[s.plays.length - 1];
        return '<div class="rn-item"><div class="rn-item-text"><b>' + esc(s.title) + '</b><span>' + (s.module ? esc(MODULE_LABEL[s.module]) + ' · ' : '') + plural(s.items.length, 'item') + ' · ' + s.sorts.map(function (x) { return esc(x.cats.join(' / ')); }).join(' · ') + '</span>' +
          (last ? '<small>Last time ' + last.r + '/' + last.n + ' · played ' + plural(s.plays.length, 'time') + '</small>' : '<small>Not played yet</small>') + '</div>' +
          '<div class="rn-item-tools"><button type="button" class="btn btn-sm btn-primary" data-so="replay" data-id="' + esc(s.id) + '">▶ Play</button><button type="button" class="btn btn-sm btn-ghost" data-so="del" data-id="' + esc(s.id) + '" title="Delete this round">✕</button></div></div>';
      }).join('') + '</div></details>';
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
      ('<div class="quiz-cards">' + it.cards.map(function (id) { var c = byId(id); return c ? '<button type="button" class="tag" data-peek="' + esc(id) + '">' + esc(c.name) + '</button>' : ''; }).join('') + '</div>') + '</div>';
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
    if (so.set.cfg) { var cv = soCoverage(so.set.cfg); if (cv.total) h += '<p class="so-cover"><b>Cards covered in these topics:</b> ' + cv.tested + ' of ' + cv.total + (cv.tested >= cv.total ? ' — every one ✓' : ' · keep going: new rounds start with the ones you haven\'t had') + '</p><div class="so-clock"><i style="width:' + Math.round(cv.tested / cv.total * 100) + '%"></i></div>'; }
    if (so.set.dropped) h += '<details class="muted so-note"><summary>' + plural(so.set.dropped, 'item') + ' Claude wrote didn\'t pass the accuracy check against your cards, so ' + (so.set.dropped === 1 ? 'it was' : 'they were') + ' left out' + (so.set.items.length < (so.set.n || 0) ? ' (this round has ' + so.set.items.length + ' of the ' + so.set.n + ' you asked for)' : '') + '.</summary>' + (so.set.reasons || []).map(function (x) { return '<div>· ' + esc(x) + '</div>'; }).join('') + '</details>';
    return h;
  }
  function renderSort() {
    var body = $('#sortBody'), foot = $('#sortFoot'); if (!body) return;
    if (so.step === 'play' && so.run) {
      body.innerHTML = sortPlayHTML();
      var last = so.run.shown && so.run.picks[so.run.picks.length - 1];
      foot.innerHTML = '<button type="button" class="btn" data-so="quit">End round</button><span class="foot-note spacer">' + (last ? 'Enter for the next one.' : 'Keys 1-' + so.set.sorts[sortItem().sort].cats.length + ' to answer.') + '</span>' +
        (last ? '<button type="button" class="btn btn-primary" data-so="next">' + (so.run.idx + 1 >= so.run.order.length ? 'See results →' : 'Next →') + '</button>' : '');
      return;
    }
    if (so.step === 'done' && so.run) {
      body.innerHTML = sortDoneHTML();
      var missN = so.run.picks.filter(function (p) { return !p.right; }).length;
      foot.innerHTML = '<button type="button" class="btn" data-so="setup">← Change topics</button><span class="spacer"></span>' + (missN ? '<button type="button" class="btn" data-so="misses">Replay the ' + missN + ' I missed</button>' : '') + '<button type="button" class="btn" data-so="again">Same round again</button>' +
        '<button type="button" class="btn btn-primary" data-so="more">✦ Next round' + (so.next && so.set.cfg && so.next.key === soCfgKey(so.set.cfg) ? ' (ready)' : '') + '</button>';
      return;
    }
    body.innerHTML = sortSetupHTML();
    body.querySelectorAll('[data-partial]').forEach(function (x) { x.indeterminate = true; });
    foot.innerHTML = '<span class="foot-note spacer">Each new round uses Claude twice (write, then check). Replaying an earlier round is free.</span><button type="button" class="btn" data-close>Close</button><button type="button" class="btn btn-primary" data-so="make"' + (so.busy || !claudeCaps.sample ? ' disabled' : '') + '>✦ Make a round</button>';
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
      else if (a === 'more') { var c = so.set && so.set.cfg; if (c) { so.module = c.module; so.topics = c.topics.slice(); so.focus = c.focus; so.n = c.n; so.style = c.style; } sortMake(c); }
      else if (a === 'clear') { so.topics = []; renderSort(); }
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
      else if (t.id === 'soStyle') so.style = SO_STYLES[t.value] ? t.value : '';
      else if (t.matches('[data-sogroup]')) {
        var g = sortTopicGroups(so.module).filter(function (x) { return x.name === t.getAttribute('data-sogroup'); })[0]; if (!g) return;
        var keys = g.topics.map(function (x) { return x.key; });
        so.topics = so.topics.filter(function (x) { return keys.indexOf(x) === -1; }); if (t.checked) so.topics = so.topics.concat(keys);
        renderSort();
      }
      else if (t.id === 'soN') so.n = +t.value;
      else if (t.id === 'soPace') so.pace = t.value;
      else if (t.matches('[data-sotopic]')) {
        var k = t.getAttribute('data-sotopic');
        so.topics = so.topics.filter(function (x) { return x !== k; }); if (t.checked) so.topics.push(k);
        renderSort();
      }
    });
    m.addEventListener('input', function (ev) { if (ev.target.id === 'soFocus') so.focus = ev.target.value.slice(0, 200); });
    document.addEventListener('keydown', function (ev) {
      if (m.hidden || so.step !== 'play' || !so.run) return;
      var tag = (ev.target.tagName || '').toLowerCase(); if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      var it = sortItem(); if (!it) return;
      if (!so.run.shown && /^[1-5]$/.test(ev.key) && +ev.key <= so.set.sorts[it.sort].cats.length) { ev.preventDefault(); sortAnswer(+ev.key - 1); }
      else if (so.run.shown && ev.key === 'Enter') { ev.preventDefault(); sortNext(); }
    });
  }
