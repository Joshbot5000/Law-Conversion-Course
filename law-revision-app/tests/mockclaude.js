// Injected before the page loads: a stand-in for claude.ai's runtime (db, sample, downloads).
(function () {
  var KEY = '__mockdb';
  var store = {};
  // The stand-in database survives reloads through window.name (set synchronously, so it is never stale),
  // with sessionStorage as a fallback. Chromium can lose the last sessionStorage writes on a reload under load.
  var NAME = KEY + ':';
  try { store = JSON.parse(window.name.indexOf(NAME) === 0 ? window.name.slice(NAME.length) : (sessionStorage.getItem(KEY) || '{}')); } catch (e) { store = {}; }
  if (window.__SEED && !Object.keys(store).length) store = window.__SEED;
  var save = function () { try { var s = JSON.stringify(store); window.name = NAME + s; sessionStorage.setItem(KEY, s); } catch (e) { console.log('mockdb persist failed', e); } };
  save();
  window.__mock = { writes: [], calls: [], saved: null, store: store };
  var listeners = [];
  function depth(p) { return p.split('/').length; }
  function collDocs(c) {
    return Object.keys(store).filter(function (p) { return p.indexOf(c + '/') === 0 && depth(p) === depth(c) + 1; }).sort().map(function (p) {
      var d = JSON.parse(JSON.stringify(store[p]));
      return { id: p.split('/').pop(), exists: true, data: function () { return d; }, metadata: { fromCache: false, hasPendingWrites: false } };
    });
  }
  function notify(c) {
    listeners.filter(function (l) { return l.c === c; }).forEach(function (l) {
      setTimeout(function () { var docs = collDocs(c); l.cb({ docs: docs, size: docs.length, empty: !docs.length, metadata: { fromCache: false, hasPendingWrites: false }, docChanges: function () { return []; } }); }, 5);
    });
  }
  function merge(a, b) {
    Object.keys(b).forEach(function (k) {
      if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] && typeof a[k] === 'object' && !Array.isArray(a[k])) merge(a[k], b[k]);
      else a[k] = b[k];
    });
    return a;
  }
  var delay = function () { return new Promise(function (r) { setTimeout(r, 15); }); };
  function docRef(p) {
    var c = p.split('/').slice(0, -1).join('/');
    return {
      id: p.split('/').pop(), path: p,
      get: function () { var has = p in store; var d = has ? JSON.parse(JSON.stringify(store[p])) : undefined; return delay().then(function () { return { id: p.split('/').pop(), exists: has, data: function () { return d; } }; }); },
      set: function (d) { if (window.__failSets > 0 && p.indexOf('bpboard/') === 0) { window.__failSets--; return delay().then(function () { throw { code: 'unavailable', message: 'made-up failure' }; }); } var s = JSON.stringify(d); window.__mock.writes.push(['set', p, s.length]); if (s.length > 262144) return Promise.reject({ code: 'invalid_argument', message: 'too big' }); store[p] = JSON.parse(s); save(); notify(c); return delay(); },
      update: function (d) { window.__mock.writes.push(['update', p, JSON.stringify(d).length]); if (!(p in store)) return Promise.reject({ code: 'invalid_argument', message: 'missing' }); merge(store[p], JSON.parse(JSON.stringify(d))); save(); notify(c); return delay(); },
      delete: function () { window.__mock.writes.push(['delete', p]); delete store[p]; save(); notify(c); return delay(); }
    };
  }
  var db = {
    doc: docRef,
    collection: function (c) {
      return {
        path: c,
        doc: function (id) { return docRef(c + '/' + id); },
        get: function () { if (c === 'lib' && window.__libGetStall) return new Promise(function () {}); var docs = collDocs(c); return Promise.resolve({ docs: docs, size: docs.length, empty: !docs.length, metadata: { fromCache: false, hasPendingWrites: false }, docChanges: function () { return []; } }); },
        onSnapshot: function (cb, err) { if (c === 'lib' && window.__libStall) return function () {}; listeners.push({ c: c, cb: cb }); setTimeout(function () { var docs = collDocs(c); cb({ docs: docs, size: docs.length, empty: !docs.length, metadata: { fromCache: false, hasPendingWrites: false }, docChanges: function () { return []; } }); }, 20); return function () {}; }
      };
    }
  };

  function answerFor(input) {
    var text = typeof input === 'string' ? input : input.map(function (t) { return t.content; }).join('\n\n');
    // Per-test answers: a test may set window.__mockHooks = [fn(text) → string | object | undefined] (tried in order).
    var hooks = window.__mockHooks || [];
    for (var hk = 0; hk < hooks.length; hk++) { var hr = hooks[hk](text); if (hr !== undefined) return typeof hr === 'string' ? hr : JSON.stringify(hr); }
    if (text.indexOf('<material>') !== -1) {
      var mat = text.split('<material>\n')[1].split('</material>')[0];
      var out = [], page = null, m;
      var sentences = mat.split(/(?<=[.])\s+/);
      var seen = {};
      sentences.forEach(function (s) {
        var pm = /\[\[p\.(\d+)\]\]/g, mm; while ((mm = pm.exec(s))) page = +mm[1];
        if (out.length >= 3) return;
        var cm = /([A-Z][A-Za-z']+(?: [A-Z][A-Za-z']+)*) v ([A-Z][A-Za-z']+(?: [A-Z][A-Za-z']+)*)/.exec(s);
        if (cm && !seen[cm[0]] && s.indexOf('[[') === -1 && s.length < 300) {
          seen[cm[0]] = 1;
          out.push({ type: 'case', name: cm[0], citation: '', topic: 'Frustration', facts: 'Facts per the text.', ratio: 'Rule per the text: ' + s.slice(0, 120), strategy: 'Use for frustration.', tags: ['frustration', 'test'], page: page, quote: s.replace(/\s+/g, ' ').trim() });
        }
      });
      out.push({ type: 'principle', name: 'Invented rule for testing', citation: 'Key authorities: Nobody v Nothing', topic: 'Testing', facts: '', ratio: 'A rule the text never states.', strategy: '', tags: ['test'], page: 1, quote: 'This sentence is not in the source at all.' });
      return JSON.stringify(out);
    }
    if (text.indexOf('EXPLAINER VIDEO SCRIPT') !== -1) {
      var cards = [], cre = /^\[([^\]]+)\] (\w+) \| ([^|]+) \|/gm, cx;
      while ((cx = cre.exec(text))) cards.push({ id: cx[1], type: cx[2], name: cx[3].trim() });
      var cs = cards.filter(function (c) { return c.type === 'case'; }), keep = window.__vdAll ? cards : cards.slice(0, -1);   // leave the last card out, to test the coverage check
      var sc = [
        { kind: 'title', heading: 'Promises you can rely on', narration: 'Hi! Let us make this topic simple. Grab a cup of tea.', cards: [], visual: { kind: 'title', title: 'Promises you can rely on', subtitle: 'A quick refresher', icons: ['handshake', 'scales', 'house'] } },
        { kind: 'hypo', heading: 'Meet Sam and Priya', narration: 'Imagine Sam rents a flat from Priya. Priya promises to halve the rent. Can she change her mind later?', cards: [], visual: { kind: 'hypo', characters: [{ name: 'Sam', icon: 'person', mood: 'worried' }, { name: 'Priya', icon: 'worker', mood: 'happy' }], props: ['house', 'money'], bubble: 'I will halve your rent!', label: 'Imagine...' } },
        { kind: 'steps', heading: 'The test', narration: 'There are four things to check, one after another.', cards: keep.filter(function (c) { return c.type !== 'case'; }).map(function (c) { return c.id; }), visual: { kind: 'steps', steps: [{ label: 'A clear promise', icon: 'letter' }, { label: 'Reliance', icon: 'person' }, { label: 'Inequitable to go back', icon: 'scales' }, { label: 'Shield not sword', icon: 'lock' }] } },
        { kind: 'case', heading: 'The famous case', narration: 'In ' + (cs[0] ? cs[0].name : 'a case') + ', the landlord promised lower rent during the war. The court said that promise counted. Also, Invented v Nobody said something else.', cards: cs[0] ? [cs[0].id] : [], visual: { kind: 'case', name: cs[0] ? cs[0].name : 'Case', year: '1947', panels: [{ icon: 'house', label: 'Rent halved in the war', character: { icon: 'person', mood: 'worried' }, says: 'Half rent please!' }, { icon: 'gavel', label: 'Promise binding' }, { icon: 'scales', label: 'Promises can be enforced' }] } },
        { kind: 'roundup', heading: 'More cases', narration: 'Two more quick ones.', cards: keep.filter(function (c) { return c.type === 'case'; }).slice(1).map(function (c) { return c.id; }), visual: { kind: 'roundup', cases: keep.filter(function (c) { return c.type === 'case'; }).slice(1, 3).map(function (c) { return { name: c.name, label: 'A short rule', icon: 'gavel' }; }) } },
        { kind: 'compare', heading: 'Shield or sword?', narration: 'Here is the difference between the two ideas.', cards: [], visual: { kind: 'compare', left: { title: 'Shield', icon: 'lock', points: ['Defence only'] }, right: { title: 'Sword', icon: 'cross', points: ['No new claim'] } } },
        { kind: 'principle', heading: 'The big rule', narration: 'So the big rule is simple.', cards: [], visual: { kind: 'principle', icon: 'scales', rule: 'A clear promise relied on can bind', points: ['Clear', 'Relied on', 'Fair'] } },
        { kind: 'quiz', heading: 'Quick check', narration: 'Quick check. Can a promise ever be used to start a claim? Pause and have a think. The answer is no. It is a shield, not a sword.', cards: [], visual: { kind: 'quiz', question: 'Priya now sues Sam for a brand-new payment, relying only on her promise. Will estoppel help her?', options: ['Yes, any promise can be enforced', 'No: estoppel is a shield, not a sword', 'Only if Sam signed a deed'], answer: 1, explain: 'Estoppel can only defend against a claim; it cannot start one, as Combe v Combe shows.' } },
        { kind: 'apply', heading: 'Back to Sam', narration: 'So can Priya go back? Not for the past rent.', cards: [], visual: { kind: 'apply', characters: [{ name: 'Sam', icon: 'person' }], verdict: 'Sam is protected', good: true } },
        { kind: 'recap', heading: 'Recap', narration: 'Let us recap the key points.', cards: [], visual: { kind: 'recap', points: ['Clear promise', 'Reliance', 'Fairness', 'Shield not sword'] } }
      ];
      if (window.__vdKinds) sc.splice(2, 0,
        { kind: 'diagram', heading: 'How it fits together', narration: 'Here is how the pieces connect. A statement leads to reliance. Reliance leads to a remedy.', cards: [], visual: { kind: 'diagram', layout: 'flow', nodes: [{ label: 'Statement', icon: 'megaphone' }, { label: 'Reliance', icon: 'person' }, { label: 'Contract', icon: 'contract' }, { label: 'Remedy', icon: 'scales' }], links: [{ from: 0, to: 1, label: 'induces' }, { from: 1, to: 2, label: 'enters' }, { from: 2, to: 3, label: 'leads to' }] } },
        { kind: 'diagram', heading: 'The hub', narration: 'Everything comes back to the promise. Each part hangs off it.', cards: [], visual: { kind: 'diagram', layout: 'hub', nodes: [{ label: 'Promise', icon: 'handshake' }, { label: 'Clear', icon: 'eye' }, { label: 'Relied on', icon: 'person' }, { label: 'Fair', icon: 'scales' }, { label: 'Shield', icon: 'lock' }] } },
        { kind: 'scales', heading: 'Weighing it up', narration: 'On one side we have the promise. On the other, the strict rights. The promise wins here.', cards: [], visual: { kind: 'scales', left: { title: 'The promise', points: ['Clear words', 'Relied on'] }, right: { title: 'Strict rights', points: ['Full rent'] }, tips: 'left', caption: 'Equity leans towards fairness' } },
        { kind: 'timeline', heading: 'How it grew', narration: 'First came Hughes. Then High Trees. Then Combe limited it.', cards: [], visual: { kind: 'timeline', events: [{ when: '1877', label: 'Hughes', icon: 'house' }, { when: '1947', label: 'High Trees', icon: 'contract' }, { when: '1951', label: 'Combe', icon: 'lock' }] } },
        { kind: 'venn', heading: 'Look-alikes', narration: 'Estoppel and consideration look alike. Here is what differs, and what they share.', cards: [], visual: { kind: 'venn', left: { title: 'Estoppel', points: ['Shield only', 'No price paid'] }, right: { title: 'Consideration', points: ['Price paid', 'Can sue'] }, both: ['Promises'] } });
      if (window.__vdLong) sc.forEach(function (s) { if (s.kind !== 'quiz') s.narration += ' ' + Array(70).join('This is extra detail that runs on. '); });
      return JSON.stringify({ title: 'Mock explainer', scenes: sc });
    }
    if (text.indexOf('POSTER NOTE FACT CHECK') !== -1) {
      var rev = text.indexOf('POSTER NOTE FACT CHECK REVIEW') !== -1;
      window.__mock.bpchecks = (window.__mock.bpchecks || []).concat([text]);
      if (window.__bpCheckFail) return 'not json';
      var note = (text.split('THE NOTE:\n')[1] || '').split('\n\nTHE POSTER')[0];
      if (/1066/.test(note)) return JSON.stringify({ verdict: 'wrong', summary: 'The year is wrong' + (rev ? ' (reviewed).' : '.'), problems: [{ claim: '1066', issue: 'Made-up wrong year.', right: 'Made-up right year 2001.' }], fix: 'Made-up corrected note: it was 2001.', basis: ['poster', 'general'], refs: ['Madeup v Example 1'], cards: ['not-a-card'], agree: !rev });
      return JSON.stringify({ verdict: 'correct', summary: 'This matches your poster.', problems: [], fix: '', basis: ['poster'], refs: [], cards: [], agree: true });
    }
    if (text.indexOf('POSTER EXPLAIN') !== -1) { window.__mock.bpexplain = text; return JSON.stringify({ text: 'Plain-English mock explanation of the tapped point. Exam tip: use it in order.', cards: [] }); }
    if (text.indexOf('JURIS BRIEFING CHECK') !== -1) {
      window.__mock.jrcheck = text; window.__mock.jrchecks = (window.__mock.jrchecks || 0) + 1;
      if (window.__jrCheckFail) return 'not json at all';
      var cid = (text.match(/^CARD \[([^\]]+)\]/m) || [])[1];
      return JSON.stringify({ fixes: [{ id: cid, line: 'p2', fix: 'Checked and corrected second point.', why: 'Too wide.' }], missing: [{ id: cid, k: 'Also', t: 'A point the first draft left out.' }] });
    }
    if (text.indexOf('JURIS BRIEFING') !== -1) {
      window.__mock.jrbrief = text; window.__mock.jrbriefs = (window.__mock.jrbriefs || 0) + 1;
      var ids = []; text.split('\nCARDS:\n')[1].replace(/^\[([^\]\n]+)\]$/gm, function (m0, id) { ids.push(id); });
      return JSON.stringify({ briefs: ids.map(function (id) { return { id: id, gist: 'Mock gist for ' + id + '.', points: [{ k: 'Rule', t: 'Mock rule point.' }, { k: 'Test', t: 'Mock test point.' }].concat(window.__jrBadCase ? [{ k: 'Case', t: 'Applied in Madeup v Nobody.' }] : []), facts: '', exam: '' }; }) });
    }
    if (text.indexOf('SORTING GAME CHECK') !== -1) { window.__mock.sortcheck = text; if (window.__sortBadMany) { var nb = (text.match(/^\d+\. \[S/gm) || []).length, bb = []; for (var q = 1; q < nb; q += 2) bb.push({ i: q, reason: 'Arguable.' }); return JSON.stringify({ bad: bb }); } return JSON.stringify({ bad: [{ i: 1, reason: 'Arguable either way on these facts.' }] }); }
    if (text.indexOf('SORTING GAME') !== -1) {
      window.__mock.sortgame = text;
      var sids = [], sre = /^\[([^\]]+)\](?: \(topic: [^)\n]*\))?(?: ★)?$/gm, sx; window.__mock.sortgames = (window.__mock.sortgames || []).concat([text]); while ((sx = sre.exec(text))) sids.push(sx[1]);
      var n = +(/Write (\d+) items/.exec(text) || [0, 10])[1], sitems = [];
      for (var k = 0; k < n; k++) sitems.push({ sort: k % 2 ? 1 : 0, text: 'Made-up situation number ' + (k + 1) + ' to sort' + (window.__mock.sortgames.length > 1 ? ' (batch ' + window.__mock.sortgames.length + ')' : '') + '.', cat: k % 3 === 2 ? 1 : 0, why: 'Rule ' + (k + 1) + ' from the card decides it.', cards: [sids[k % sids.length], 'not-a-card'] });
      var ssorts = [{ title: 'Kind of nuisance', question: 'Private or public nuisance?', cats: ['Private nuisance', 'Public nuisance'] }, { title: 'Interference', question: 'Which interference?', cats: ['Encroachment', 'Physical damage', 'Loss of enjoyment'] }];
      if (window.__sortCaseSort) { ssorts.push({ title: 'Which case?', question: 'Which case is this like?', cats: ['Carlill v Carbolic Smoke Ball Co', 'Fisher v Bell'] }); for (var q2 = 0; q2 < 3; q2++) sitems.push({ sort: 2, text: 'Case-matching item ' + (q2 + 1) + '.', cat: q2 % 2, why: 'Like the case.', cards: [sids[0]] }); }
      if (window.__sortDistinct) {   // like the real thing: each batch brings its own classifications (and some repeat earlier ones' categories)
        var bn = window.__mock.sortgames.length;
        ssorts = [{ title: 'Kind of nuisance', question: 'Private or public?', cats: ['Public nuisance', 'Private nuisance'] },
          { title: 'Batch ' + bn + ' test A', question: 'Which?', cats: ['Option A' + bn, 'Option B' + bn] }, { title: 'Batch ' + bn + ' test B', question: 'Which?', cats: ['Choice X' + bn, 'Choice Y' + bn, 'Choice Z' + bn] }];
        sitems.forEach(function (it, k) { it.sort = k % 3; it.cat = k % 2; });
      }
      return JSON.stringify({ title: 'Nuisance: which kind?', sorts: ssorts, items: sitems });
    }
    if (text.indexOf('POSTER CARD PICK') !== -1) {
      window.__mock.pspick = text;
      var plib = [], pre = /^\[([^\]]+)\] [^|]*\| ([^|]+) \| (\w+) \| (.+)$/gm, px;
      while ((px = pre.exec(text))) plib.push({ id: px[1], topic: px[2].trim() });
      return JSON.stringify({ ids: plib.filter(function (c) { return /Nuisance/i.test(c.topic); }).map(function (c) { return c.id; }).concat(['not-a-card']) });
    }
    if (text.indexOf('PODCAST CARD PICK') !== -1) {
      window.__mock.pick = text;
      var lib = [], lre = /^\[([^\]]+)\] [^|]*\| ([^|]+) \| (\w+) \| (.+)$/gm, lx;
      while ((lx = lre.exec(text))) lib.push({ id: lx[1], topic: lx[2].trim() });
      var picked = lib.filter(function (c) { return /Estoppel/i.test(c.topic); }); if (!picked.length) picked = lib;
      return JSON.stringify({ ids: picked.slice(0, 4).map(function (c) { return c.id; }).concat(['not-a-card']), cover: 'partial', needs: ['academic criticism', 'how it applies to landlords'] });
    }
    if (text.indexOf('PODCAST FACT CHECK') !== -1) {
      window.__mock.check = text;
      var fx = [], fre = /^s(\d+)\.l(\d+) \[(\w+)\] (.*)$/gm, fm;
      while ((fm = fre.exec(text))) {
        if (/Invented v Nobody/.test(fm[4])) fx.push({ s: +fm[1], l: +fm[2], why: 'not in the sources', text: '' });
        if (/landlord halves the rent/.test(fm[4])) fx.push({ s: +fm[1], l: +fm[2], why: 'overstated', text: 'Your landlord agrees to halve the rent.' });
      }
      return JSON.stringify({ fixes: fx });
    }
    if (text.indexOf('RADIO PODCAST SCRIPT') !== -1) {
      window.__mock.podcast = text;
      var research = text.indexOf('VERIFIED RESEARCH') !== -1;
      var pcards = [], pre = /^\[([^\]]+)\] (\w+) \| ([^|]+) \|/gm, px;
      while ((px = pre.exec(text))) pcards.push({ id: px[1], type: px[2], name: px[3].trim() });
      var pcs = pcards.filter(function (c) { return c.type === 'case'; }), L = function (who, t, x) { return Object.assign({ who: who, text: t }, x || {}); };
      return JSON.stringify({ title: 'The Promise You Can\'t Break', offTopic: [], segments: [
        { kind: 'cold', title: 'Cold open', cards: [], lines: [L('jess', 'Your landlord halves the rent. Then wants it all back.'), L('marcus', 'Can they do that? Stay tuned.')] },
        { kind: 'welcome', title: 'Welcome', cards: [], lines: [L('marcus', '[laughing] Good evening and welcome to Extra Time!', { tone: 'up' }), L('jess', 'Ha! Evening!', { over: true }), L('jess', 'Tonight, promises you can rely on.')] },
        { kind: 'explain', title: 'The big idea', cards: pcards.filter(function (c) { return c.type !== 'case'; }).map(function (c) { return c.id; }), lines: [L('jess', 'A clear promise, relied on, can stop someone going back on it, even without anything given in return.', { tone: 'calm' }), L('marcus', 'Mm-hm.', { under: true }), L('marcus', 'So hang on, it is a shield?'), L('jess', 'Exactly. A shield, not a sword.')] },
        { kind: 'live', title: 'Live from High Trees Park', ground: 'High Trees Park', cards: [], lines: [L('marcus', 'Let us go live to Dave at High Trees Park.'), L('dave', 'Thanks Marcus! The landlord plays it short, the tenant relies on it.', { hype: 1 }), L('dave', 'And in it goes!', { roar: true, hype: 3 }), L('marcus', 'Dave, was that fair?'), L('dave', 'Totally fair. Back to you.'), L('jess', 'So that was reliance, in law.')] },
        { kind: 'check', title: 'Your Turn', cards: [], quiz: { q: 'Can promissory estoppel be used to start a claim?', a: 'No. It is a shield, not a sword: it stops a promisor going back on a promise but cannot found a claim.', cards: pcards.slice(0, 1).map(function (c) { return c.id; }) }, lines: [L('jess', 'Your turn! Can promissory estoppel be used to start a claim?'), L('marcus', 'Type your answer now. We will wait!')] },
        { kind: 'reveal', title: 'The Answer', cards: [], lines: [L('jess', 'No! It is a shield, not a sword.'), L('marcus', 'If you said that, take a bow!')] },
        { kind: 'case', title: 'The Replay', cards: pcs[0] ? [pcs[0].id] : [], lines: [L('jess', 'In ' + (pcs[0] ? pcs[0].name : 'a case') + ', the rent was halved in the war. Also Invented v Nobody.')] },
        { kind: 'phonein', title: 'The phone-in', caller: { name: 'Sam', from: 'Leeds', gender: 'f' }, cards: [], lines: [L('marcus', 'Sam is on the line.'), L('caller', 'Can I sue on a promise?'), L('jess', 'No, Sam. Shield, not sword.')] },
        { kind: 'quickfire', title: 'Quickfire', cards: [], lines: [L('jess', 'Can estoppel start a claim?', { pause: 2 }), L('marcus', 'No. It is a shield.')] },
      ].concat(research ? [{ kind: 'debate', title: 'The Big Debate', cards: ['r1'], lines: [L('jess', 'Professor Example argues the doctrine is too narrow.'), L('marcus', 'And the other side says certainty matters more.')] }, { kind: 'exam', title: 'The Exam Clinic', cards: [], lines: [L('jess', 'Start with the rule, then the arguments for and against.')] }] : []).concat([
        { kind: 'fulltime', title: 'Full time', cards: [], lines: [L('jess', 'Remember: clear promise, reliance, fairness.')] },
        { kind: 'outro', title: 'Sign-off', cards: [], lines: [L('marcus', 'That is all from us. See you next time!')] }
      ]) });
    }
    if (text.indexOf('PODCAST CHECK-IN MARK') !== -1) { window.__mock.pcmark = text; return JSON.stringify({ verdict: /shield/i.test(text.split('STUDENT\'S ANSWER')[1] || '') ? 'knew' : 'missed', feedback: 'Spot on: a shield, not a sword.', missed: [], wrong: [] }); }
    if (text.indexOf('VIDEO TUTOR QUESTION') !== -1) { window.__mock.chat = text; return 'Think of estoppel as a shield, not a sword. In Combe v Combe the court said it can stop someone going back on a promise, but you cannot sue on it.'; }
    if (text.indexOf('EXPLAINER VIDEO SHORTEN') !== -1) {
      window.__mock.shortened = (window.__mock.shortened || 0) + 1;
      var all = JSON.parse(text.slice(text.indexOf('\n[') + 1));
      all.forEach(function (s) { if (s.kind !== 'quiz') s.narration = s.narration.replace(/( This is extra detail that runs on\.)+/g, ''); });
      return JSON.stringify({ scenes: all });
    }
    if (text.indexOf('REVISION POSTERS — ') !== -1) {
      var M = window.__mock; M.ps = (M.ps || 0) + 1;
      var itemsIn = function (t) { var out = [], re = /^(i\d+) \[(\w+)\|(\w+)\] (.+?) — (.*)$/gm, x; while ((x = re.exec(t))) out.push({ id: x[1], type: x[2], pri: x[3], name: x[4], point: x[5].replace(/ \(.*$/, '').replace(/ \{.*$/, '') }); return out; };
      var between = function (a, b) { var i = text.indexOf(a); if (i === -1) return ''; var j = b ? text.indexOf(b, i + a.length) : -1; return text.slice(i + a.length, j === -1 ? undefined : j); };
      if (text.indexOf('REVISION POSTERS — MEMORY TRICKS') !== -1) {
        M.tricks = (M.tricks || 0) + 1;
        if (window.__psNoTricks) return JSON.stringify({ recall: '', memory: [] });
        if (/FAILED THE CHECK/.test(text)) return JSON.stringify({ recall: 'FLED: Frequent, Local, Excessive and Drawn-out = a nuisance.', memory: [
          { kind: 'acronym', word: 'FLED', for: 'what makes an interference unreasonable', letters: [{ l: 'F', stands: 'Frequent', means: 'Frequency' }, { l: 'L', stands: 'Locality', means: 'Locality' }, { l: 'E', stands: 'Excess', means: 'Excess' }, { l: 'D', stands: 'Drawn-out', means: 'Duration' }] }] });
        return JSON.stringify({ recall: 'A pun that bends the law.', memory: [
          { kind: 'acronym', word: 'XQZ', for: 'letters that do not spell it', letters: [{ l: 'X', stands: 'Malice' }, { l: 'Q', stands: 'Sensitivity' }, { l: 'Z', stands: 'Utility' }] },
          { kind: 'acronym', word: 'BRAD', for: 'a name, not a word', letters: [{ l: 'B', stands: 'Breach' }, { l: 'R', stands: 'Risk' }, { l: 'A', stands: 'Act' }, { l: 'D', stands: 'Damage' }] }] });
      }
      if (text.indexOf('REVISION POSTERS — MEMORY CHECK') !== -1) {
        var mem = []; var mre = /^- ([A-Z]+) = /gm, mx; var part = between('MEMORY TRICKS TO CHECK:\n', '\n\nSHEET:');
        while ((mx = mre.exec(part))) mem.push({ word: mx[1], ok: mx[1] !== 'BRAD', issue: mx[1] === 'BRAD' ? 'BRAD is a name, not a dictionary word.' : '' });
        var nut = (/^NUTSHELL: (.*)$/m.exec(text) || [])[1] || '';
        return JSON.stringify({ recall: { ok: !/pun/.test(nut), issue: /pun/.test(nut) ? 'It bends the law for a pun.' : '' }, memory: mem });
      }
      if (text.indexOf('REVISION POSTERS — INVENTORY') !== -1) {
        var refs = []; var rr = /=== \[(S\d+:\d+|C\d+)\] ===/g, mm; while ((mm = rr.exec(text))) refs.push(mm[1]);
        var found = {}; var cr = /([A-Z][A-Za-z&'.]+(?: [A-Z][A-Za-z&'.]+)*) v ([A-Z][A-Za-z&'.]+(?: [A-Z][A-Za-z&'.]+)*)/g, cm;
        while ((cm = cr.exec(text))) found[cm[0]] = true;
        var items = [
          { type: 'test', name: 'But-for test', point: 'Would the harm have happened but for the breach?', topic: 'Causation', page: refs[0], pri: 'must' },
          { type: 'principle', name: 'Neighbour principle', point: 'Take care to avoid harming those closely affected.', topic: 'Duty', page: refs[0], pri: 'must' },
          { type: 'statute', name: 'Compensation Act 2006 s1', point: 'Courts may consider deterring desirable activities.', topic: 'Breach', page: refs[0], pri: 'should' },
          { type: 'exception', name: 'Omissions exception', point: 'A duty arises where D assumed responsibility.', topic: 'Duty', page: refs[0], pri: 'should' },
          { type: 'definition', name: 'Novus actus interveniens', point: 'A new act that breaks the chain of causation.', topic: 'Causation', page: refs[1] || refs[0], pri: 'detail' }
        ].concat(Object.keys(found).slice(0, 6).map(function (n, i) { return { type: 'case', name: n, cite: '', point: 'Decided a point about ' + n + '.', topic: i % 2 ? 'Causation' : 'Duty', page: refs[0], pri: i < 2 ? 'must' : 'should' }; }))
          .concat([{ type: 'case', name: 'Nobody v Nothing', point: 'An invented case.', topic: 'Duty', page: refs[0], pri: 'detail' }])
          .concat(window.__rnOutcomes ? [{ type: 'outcome', name: 'Explain causation', point: '', topic: '', page: refs[0], pri: 'must' }] : []);
        return JSON.stringify({ title: 'Mock poster title', items: items });
      }
      if (text.indexOf('REVISION POSTERS — PLAN') !== -1) {
        var all = itemsIn(text), ids = all.map(function (x) { return x.id; });
        if (window.__psForget) ids = ids.slice(0, -1);
        var h = Math.ceil(ids.length / 2);
        return JSON.stringify({ title: 'Mock poster title', pages: [{ style: 'tiles', title: 'The overview', ids: ids.slice(0, h) }, { style: window.__psStyle2 || 'cases', title: 'The cases', ids: ids.slice(h) }] });
      }
      if (text.indexOf('REVISION POSTERS — PAGE') !== -1) {
        var mine = itemsIn(between('POINTS FOR THIS PAGE:', '\n\nSOURCE PAGES:'));
        var style = (/Layout "(\w+)"/.exec(text) || [])[1];
        var keep = window.__psNoOmit ? mine : mine.slice(0, -1);   // leave the last point out, to test the check
        if (window.__psLong) keep = keep.concat(keep, keep, keep, keep, keep).map(function (it) { return Object.assign({}, it, { point: it.point + ' ' + Array(4).join('With a longer explanation of why it matters in an exam answer. ') }); });
        var pt = function (it) { return it.type === 'case' ? { case: it.name, cite: '[1932] AC 562', hook: 'a snail in a bottle of ginger beer', text: it.point, ids: [it.id] } : { lead: it.name, text: it.point, ids: [it.id] }; };
        var c = { title: (/PAGE \d+ of \d+: (.*)/.exec(text) || [])[1], subtitle: 'Use this page to revise.', recall: 'A claimant must show the defendant\'s breach caused the harm, in fact (but for) and in law (no break in the chain).', plan: ['Duty', 'Breach', 'Factual causation', 'Legal causation', 'Remoteness'], hub: null, blocks: [], timeline: [], rows: [], strip: [], traps: ['Do not confuse the stages.'], tips: ['Name the case, then apply it.'], also: [] };
        if (style === 'cases') {
          keep.filter(function (it) { return it.type === 'case'; }).forEach(function (it, i) { c.rows.push({ group: 'Causation', name: it.name, cite: '', hook: 'the night-watchman and the arsenic', facts: 'What happened in one line.', held: 'What was held.', use: 'When to use it.', tag: i === 0 ? 'CORE' : '', ids: [it.id] }); c.timeline.push({ year: String(1930 + i * 10), name: it.name.split(' v ')[0], tag: 'a point' }); });
          var rest = keep.filter(function (it) { return it.type !== 'case'; });
          if (rest.length) c.blocks.push({ label: 'RULES', kind: 'step', heading: 'Other rules', points: rest.map(pt), ids: [] });
        } else if (style === 'mindmap') {
          c.hub = { heading: 'Breach', text: 'Reasonable person', points: [] };
          keep.forEach(function (it, i) { c.blocks.push({ label: 'Factor ' + (i + 1), kind: 'step', heading: it.name, points: [pt(it)], ids: [] }); });
        } else if (style === 'flow') {
          keep.forEach(function (it, i) { c.blocks.push({ label: 'Step ' + (i + 1), kind: i === keep.length - 1 ? 'branch' : 'step', heading: it.name, points: [pt(it)], ids: [] }); });
        } else {
          for (var k = 0; k < keep.length; k += 2) c.blocks.push({ label: 'Element ' + (k / 2 + 1), kind: 'step', heading: 'Part ' + (k / 2 + 1), test: 'The test for this part.', points: keep.slice(k, k + 2).map(pt), trap: 'A trap.', ids: [] });
          c.strip.push({ heading: 'Answer structure', text: 'Duty, breach, causation, remoteness.', ids: [] });
        }
        return JSON.stringify(c);
      }
      if (text.indexOf('REVISION POSTERS — CHECK') !== -1) {
        var pts = itemsIn(between('POINTS:', '\n\nPOSTER')), poster = between('POSTER (ids in square brackets show which point each part covers):', '\n\nSOURCE PAGES:');
        var miss = pts.filter(function (it) { return !new RegExp('[\\[,]' + it.id + '[\\],]').test(poster); }).map(function (it) { return it.id; });
        var wrong = [];
        if (window.__psWrong && pts.length && !/Problem:/.test(text)) { M.wrongId = M.wrongId || pts[0].id; if (pts.some(function (p) { return p.id === M.wrongId; })) wrong.push({ id: M.wrongId, issue: 'The poster gives the wrong outcome; the source says the claim failed.' }); }
        var mem = []; var mre = /^- ([A-Z]+) = /gm, mx; while ((mx = mre.exec(between('MEMORY:\n', '\n\nSOURCE PAGES:')))) mem.push({ word: mx[1], ok: mx[1] !== 'BRAD', issue: mx[1] === 'BRAD' ? 'BRAD is a name, not a dictionary word.' : '' });
        M.memChecked = (M.memChecked || []).concat(mem);
        return JSON.stringify({ missing: miss, wrong: wrong, memory: mem });
      }
      if (text.indexOf('REVISION POSTERS — FIX') !== -1) {
        M.fixes = (M.fixes || 0) + 1;
        var page = JSON.parse(between('PAGE:\n', '\n\nSOURCE PAGES:'));
        if (window.__psBadFix) return JSON.stringify(page);
        var add = itemsIn(between('MISSING:\n', 'Reply with ONLY JSON'));
        var target = page.blocks && page.blocks.length ? page.blocks[0] : null;
        add.forEach(function (it) {
          var p = it.type === 'case' ? { case: it.name, cite: '', text: it.point, ids: [it.id] } : { lead: it.name, text: it.point, ids: [it.id] };
          if (target) target.points.push(p); else page.rows.push({ group: 'More', name: it.name, cite: '', facts: '-', held: it.point, use: '-', tag: '', ids: [it.id] });
        });
        return JSON.stringify(page);
      }
      if (text.indexOf('REVISION POSTERS — OUTCOMES') !== -1) return JSON.stringify({ outcomes: [{ n: 1, covered: true, where: 'Page 1 · Part 1', note: '' }] });
    }
    if (text.indexOf('quick test answer') !== -1) {
      var pair = text.indexOf('DISTINGUISH') !== -1;
      var r = { verdict: 'partly', right: ['You identified the main rule.'], missed: ['You left out the material facts.'], wrong: [] };
      if (pair) r.model = 'Model answer: the first case turns on its own facts, while the second applies a different rule from the cards.';
      return JSON.stringify(r);
    }
    if (text.indexOf('Rewrite ONLY the options') !== -1) {
      window.__mock.repairs = (window.__mock.repairs || 0) + 1;
      var list = JSON.parse(text.slice(text.indexOf('\n[') + 1));
      return JSON.stringify(list.map(function (q) {
        if (window.__badRepair) return { options: q.options, answer: q.answer };
        var opts = q.options.map(function (o, i) { return i === q.answer ? 'Right answer here' : 'Wrong answer ' + ['one', 'two', 'three', 'four', 'five'][i]; });
        return { options: opts, answer: q.answer };
      }));
    }
    if (text.indexOf('SBAQ BLIND SOLVE') !== -1) {   // the independent solve: picks the option that says "Right answer"
      window.__mock.blind = (window.__mock.blind || 0) + 1; window.__mock.blindText = text;
      var qb = text.split('\nCARDS:')[0].split(/\nQ\d+\. /).slice(1).map(function (blk, i) {
        var opts = (blk.match(/^  (\d)\) .*$/gm) || []).map(function (l) { return l.replace(/^  \d\) /, ''); });
        var best = opts.findIndex(function (o) { return /^Right answer/.test(o); }) + 1;
        if (window.__blindDisagree && /Scenario (\d+)/.test(blk) && +/Scenario (\d+)/.exec(blk)[1] % 2 === 0) best = best === 1 ? 2 : 1;
        return { q: i + 1, best: best, sure: true, also: [], offCards: false, cardsDoubt: false, rule: 'The card rule decides it.' };
      });
      return JSON.stringify(qb);
    }
    if (text.indexOf('SBAQ FEEDBACK CHECK') !== -1) {   // echoes the feedback, or fixes the lines when asked to
      window.__mock.fcheck = (window.__mock.fcheck || 0) + 1; window.__mock.fcheckText = text;
      var qf = text.split('\nCARDS:')[0].split(/\nQ\d+\. /).slice(1).map(function (blk, i) {
        var ex = (/\nEXPLANATION: (.*)/.exec(blk) || [0, ''])[1];
        var fb = blk.split('FEEDBACK PER OPTION:')[1] || '';
        var why = (fb.match(/^  \d\) .*$/gm) || []).slice(0, 5).map(function (l) { return l.replace(/^  \d\) /, ''); });
        if (window.__feedbackFix) return { q: i + 1, ok: false, explanation: 'Corrected key point: the rule on the card decides it.', why: why.map(function (w, k) { return 'Checked line ' + (k + 1) + ': ' + w; }), problems: ['explanation contradicted the key'], keyWrong: false, cardsDoubt: false };
        if (window.__feedbackLetters) return { q: i + 1, ok: false, explanation: 'B is right (B) because of the card.', why: why, problems: [], keyWrong: false, cardsDoubt: false };
        return { q: i + 1, ok: true, explanation: ex, why: why, problems: [], keyWrong: !!window.__feedbackKeyWrong, cardsDoubt: false };
      });
      return JSON.stringify(qf);
    }
    if (text.indexOf('single-best-answer') !== -1) {
      var ids = []; var re = /^\[([^\]\n]+)\]$/gm, x; while ((x = re.exec(text))) ids.push(x[1]);
      var n = /Write (\d+) single/.exec(text); n = n ? +n[1] : 5;
      window.__mock.qn = (window.__mock.qn || 0);
      var qs = [];
      for (var i = 0; i < n; i++) {
        var k = ++window.__mock.qn;
        var opts = ['Right answer here', 'Wrong answer one', 'Wrong answer two', 'Wrong answer three', 'Wrong answer four'];
        // Every third question (when asked) gives itself away by length, to test the checks.
        if (window.__giveaways && k % 3 === 0) opts[0] = 'Right answer here because the rule on the card applies to these exact facts in full detail';
        qs.push({ stem: 'Scenario ' + k + ': Ann and Bob make a deal.', question: 'What is the best advice?', options: opts, answer: 0, explanation: 'Option 1 is a trap. Because of the card.', why: ['Right because the card rule fits.', 'Wrong one because it misreads the rule.', 'Wrong two because the exception is missing.', 'Wrong three because answer B is not it.', 'Wrong four because of the wrong reason.'], cards: [ids[i % ids.length]] });
      }
      return JSON.stringify(qs);
    }
    if (text.indexOf('exam problem question') !== -1) return JSON.stringify({ title: 'The Test Problem', topic: 'Testing', text: 'Ann agrees to sell Bob a boat. Advise Bob.', issues: ['Issue one [card A]', 'Issue two [card B]'] });
    if (text.indexOf('checking a law student') !== -1) return '- You got the rule right.\n- You missed the facts.\nSuggested rating: Good';
    if (text.indexOf('strict UK law examiner') !== -1) return '**Mark: 62/100 (2:1).**\n- Good issue spotting.\n- Cite more authority.';
    return 'Here is a simple explanation from your notes [C1]. The source says the same thing [S1].\n- A bullet with **bold** [C2, S2].';
  }
  function sample(input, opts) {
    opts = opts || {};
    window.__mock.calls.push({ input: input, opts: { modelTier: opts.modelTier, cache: opts.cache } });
    var txt = typeof input === 'string' ? input : JSON.stringify(input);
    if (window.__promptMax && txt.length > window.__promptMax) { window.__mock.tooLarge = (window.__mock.tooLarge || 0) + 1; return Promise.reject({ code: 'prompt_too_large' }); }
    var full = answerFor(input);
    // __sortStagger: later sorting batches take longer to come back (as real replies do), to test starting on the first one.
    var lag = window.__sortStagger && txt.indexOf('SORTING GAME') !== -1 && txt.indexOf('SORTING GAME CHECK') === -1 ? (((window.__mock.sgN = (window.__mock.sgN || 0) + 1) - 1) % 6) * window.__sortStagger : 0;
    return new Promise(function (res, rej) {
      var i = 0;
      setTimeout(function () {
      var t = setInterval(function () {
        if (opts.signal && opts.signal.aborted) { clearInterval(t); rej({ code: 'cancelled', text: full.slice(0, i) || undefined }); return; }
        i = Math.min(full.length, i + 60);
        if (opts.onText) opts.onText({ text: full.slice(0, i), delta: '' });
        if (i >= full.length) { clearInterval(t); res({ text: full, truncated: false, modelTierApplied: opts.modelTier || 'default' }); }
      }, window.__sampleDelay || 25);
      }, lag);
    });
  }
  sample.json = function (input, opts) { return sample(input, Object.assign({}, opts, { onText: null })).then(function (r) { return JSON.parse(r.text); }); };
  var assets = { list: function () { return Promise.resolve({ assets: [], usage: { files: 4, bytes: 33 * 1048576, maxFiles: 5000, maxBytes: 1073741824 } }); }, delete: function (id) { (window.__mock.assetDeletes = window.__mock.assetDeletes || []).push(id); return Promise.resolve({}); } };
  var downloads = { save: function (r) { window.__mock.saved = { filename: r.filename, size: r.data.length, data: r.data }; return Promise.resolve({}); } };
  // A stand-in for the platform voice: each line "plays" for __ttsLineMs, firing onLine / onState like the real one.
  var tl = { state: [], line: [] }, cur = null;
  var ttsState = function (st, reason) { tl.state.forEach(function (f) { f({ state: st, reason: reason }); }); };
  var tts = {
    speak: function (lines, opts, adding) {
      lines = typeof lines === 'string' ? [{ text: lines }] : lines;
      var size = lines.reduce(function (n, l) { return n + l.text.length; }, 0);
      if (window.__ttsMaxChars && size > window.__ttsMaxChars) { window.__mock.ttsRefused = (window.__mock.ttsRefused || 0) + 1; return Promise.reject({ code: 'invalid_argument', message: 'too long for the allowance' }); }
      if (adding && cur) { window.__mock.tts.push({ lines: lines.map(function (l) { return { id: l.id, voice: l.voice, len: l.text.length }; }), opts: opts, added: true }); return cur.append(lines); }
      if (cur) { cur.end('replaced'); }
      window.__mock.tts = (window.__mock.tts || []).concat([{ lines: lines.map(function (l) { return { id: l.id, voice: l.voice, len: l.text.length }; }), opts: opts }]);
      if (lines.some(function (l) { return !l.text || l.text.length > 2000; })) return Promise.reject({ code: 'invalid_argument', message: 'bad line' });
      return new Promise(function (res, rej) {
        var i = 0, t = null, me = { paused: false };
        var waiters = [{ upto: lines.length, res: res }];
        me.append = function (more) { return new Promise(function (r2, j2) { lines = lines.concat(more); waiters.push({ upto: lines.length, res: r2, rej: j2 }); if (me.idleWait) { me.idleWait = false; me.go(); } }); };
        me.end = function (reason) { clearTimeout(t); cur = null; ttsState('idle', reason); rej({ code: 'stopped', reason: reason }); };
        me.go = function () { if (me.paused) return; waiters = waiters.filter(function (w) { if (i >= w.upto) { w.res({ playedMs: 1000 }); return false; } return true; }); if (i >= lines.length) { cur = null; ttsState('idle', 'completed'); return; } var l = lines[i]; tl.line.forEach(function (f) { f({ line: i, id: l.id }); }); i++; t = setTimeout(me.go, window.__ttsLineMs || 250); };
        me.pause = function () { me.paused = true; clearTimeout(t); ttsState('paused'); };
        me.resume = function () { me.paused = false; ttsState('speaking'); me.go(); };
        cur = me; ttsState('starting'); setTimeout(function () { ttsState('speaking'); me.go(); }, 10);
      });
    },
    add: function (l, o) { return tts.speak(l, o, true); },
    stop: function () { window.__mock.ttsStops = (window.__mock.ttsStops || 0) + 1; if (cur) cur.end('stopped'); return Promise.resolve(); },
    pause: function () { if (cur) cur.pause(); return Promise.resolve(); },
    resume: function () { if (cur) cur.resume(); return Promise.resolve(); },
    setRate: function (r) { window.__mock.rate = r; return Promise.resolve(); },
    active: function () { return !!cur; },
    voices: function () { return Promise.resolve(['buttery', 'airy', 'glassy', 'rounded']); },
    onState: function (f) { tl.state.push(f); return function () {}; },
    onLine: function (f) { tl.line.push(f); return function () {}; },
    onPosition: function () { return function () {}; }
  };
  window.claude = { use: function (n) { return Promise.resolve(n === 'db' ? (window.__noDb ? null : db) : n === 'sample' ? sample : n === 'downloads' ? downloads : n === 'assets' ? assets : n === 'tts' ? (window.__noTts ? null : tts) : n === 'user' ? (window.__uid ? { id: function () { return Promise.resolve(window.__uid); } } : null) : null); } };
})();
