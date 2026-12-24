  /* ------------------------------------------------------------------
     U21. SPOT THE ISSUES (prefix sx; MAIN edition only) — the Part A skill: read a fresh problem question like an
          examiner, mark every fact that raises an issue and name the principle, then see the examiner's list.
          WRITE: "SPOT THE ISSUES SCENARIO" (default tier) from the chosen units' VERIFIED principles only
          (`[id] headword — definition (authorities)` + the names of the owner's cards those authorities point to,
          `mxCards`, + the "Nail it down" elements `item.x.steps` when present, so a scenario can test one element) →
          local guard (`sxGuard`: every trigger must be an exact quote from the paragraphs (quotes/whitespace trimmed,
          else dropped; an issue with no trigger is dropped), item ids must exist in the chosen units, any "X v Y" or
          section number not in the material drops that field (or the issue, if in its label), facts naming a case are
          refused) → "SPOT THE ISSUES CHECK" (a separate strict pass: bad issues dropped, wording fixed) → guard again.
          Fewer than 2 good issues → written once more, then a kind explanation.
          PLAY: a printed exam paper; mark facts by selecting text (mouse) or tapping a clause (split at , ; : . ! ?,
          original text kept exactly); a picker names the issue (the units' headwords or "Something else").
          REVEAL: FOUND (a mark overlaps a trigger AND names one of its principles), HALF (right facts + wrong principle,
          or right principle on other facts), MISSED; false alarms; red herrings explained; every trigger highlighted in
          its issue's colour; a card per issue (verbatim definitions, elements ✓/✗ on these facts, Apply, Conclude) and
          an IRAC answer plan to copy. Grades: found 3 / half 2 / missed 1 → `mxGrade(id, g, 'spot')` (each principle
          once per play, best result).
          STORE: `mxspot/<id>` {id, module, units, size, title, advise, paras, issues, herrings, createdAt, plays (last 20)}
          or localStorage `lawRevisionApp.v1.mxspot` (last 30). Replays are free (no Claude).
     ------------------------------------------------------------------ */
  var SX_KEY = 'lawRevisionApp.v1.mxspot', SX_LOCAL_MAX = 30, SX_STAGE = 'sxStage';
  var SX_SIZES = {
    quick: { label: 'Quick', sub: '2-3 issues · about 150 words', mins: '≈ 5 min', issues: '2 to 3', words: 'about 150', paras: '2 to 3', herrings: '0 or 1' },
    exam: { label: 'Exam-style', sub: '4-6 issues · about 350 words', mins: '≈ 12 min', issues: '4 to 6', words: 'about 350', paras: '3 to 5', herrings: '1 or 2' }
  };
  var SX_INK = ['#0b6fb8', '#1d7a4c', '#b0284f', '#6b4fbb', '#0f8a8a', '#a86a00', '#3d5a80', '#2948b8'];   // orange is kept for YOUR marks
  var SX_TIPS = [
    'Every fact in a problem question is there for a reason. Ask what each one is doing.',
    'Dates, words spoken, money changing hands and changes of mind are classic triggers.',
    'Name the principle before you explain it: examiners reward the label.',
    'IRAC: Issue, Rule, Apply, Conclude. One short paragraph per issue.',
    'Red herrings feel important but change nothing. Spotting them saves you time in the exam.',
    'Retrieval beats re-reading: finding the issue yourself makes it stick far better than being told.'
  ];
  var sx = { st: null, opts: {}, step: 'setup', module: '', units: [], size: 'quick', list: [], sub: false, scen: null, marks: [], pick: -1, fresh: -1,
    t0: 0, selAt: 0, job: 0, phase: '', err: '', timer: null, tally: null, res: null, revealed: false, done: false };

  function sxOn() { return mxOn(); }
  function sxWords(s, n) { s = String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); var w = s.split(' '); return w.length > n ? w.slice(0, n).join(' ').replace(/[,;:]$/, '') + '…' : s; }
  function sxStr(s, n) { return String(s == null ? '' : s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').slice(0, n || 2000); }
  function sxIds(v) { return (Array.isArray(v) ? v : []).map(function (x) { return String(x || '').replace(/^\[|\]$/g, '').trim(); }).filter(function (x) { return /^[a-z0-9]{2,24}$/i.test(x); }); }
  function sxSteps(it) { return it && it.x && Array.isArray(it.x.steps) ? it.x.steps : []; }
  // Element checks: [{id, k (1-based step), met yes|no|unclear}] for steps that exist on the issue's own items.
  function sxEls(v, items) {
    return (Array.isArray(v) ? v : []).map(function (e) {
      if (!e || typeof e !== 'object') return null;
      var id = String(e.id || e.item || '').replace(/^\[|\]$/g, '').trim(), k = Math.round(+e.k || +e.step || 0), met = String(e.met || '').toLowerCase();
      if (items.indexOf(id) < 0 || !(k >= 1 && k <= sxSteps(mx.byId[id]).length)) return null;
      return { id: id, k: k, met: met === 'yes' || met === 'true' ? 'yes' : met === 'no' || met === 'false' ? 'no' : 'unclear' };
    }).filter(Boolean).filter(function (e, i, a) { return !a.slice(0, i).some(function (f) { return f.id === e.id && f.k === e.k; }); }).slice(0, 20);
  }

  /* ---------- saved scenarios ---------- */
  function sxClean(d) {
    if (!d || typeof d !== 'object' || typeof d.id !== 'string' || !Array.isArray(d.paras) || !Array.isArray(d.issues)) return null;
    var paras = d.paras.map(function (p) { return sxStr(p, 2400).replace(/\s+/g, ' ').trim(); }).filter(Boolean).slice(0, 6);
    if (!paras.length) return null;
    var inPaper = function (q) { return paras.some(function (p) { return q && p.indexOf(q) >= 0; }); };
    var issues = d.issues.map(function (x) {
      if (!x || typeof x !== 'object') return null;
      var tr = (Array.isArray(x.triggers) ? x.triggers : []).map(function (t) { return sxStr(t, 400); }).filter(inPaper).slice(0, 4);
      var items = sxIds(x.items).slice(0, 4);
      if (!tr.length || !items.length) return null;
      return { n: 0, label: sxStr(x.label, 120), items: items, triggers: tr, rule: sxStr(x.rule, 500), apply: sxStr(x.apply, 700), conclude: sxStr(x.conclude, 300), els: sxEls(x.els, items) };
    }).filter(Boolean).slice(0, 8);
    if (!issues.length) return null;
    issues.forEach(function (x, i) { x.n = i + 1; });
    var herrings = (Array.isArray(d.herrings) ? d.herrings : []).map(function (h) { return h && inPaper(sxStr(h.quote, 400)) ? { quote: sxStr(h.quote, 400), why: sxStr(h.why, 300) } : null; }).filter(Boolean).slice(0, 3);
    var plays = (Array.isArray(d.plays) ? d.plays : []).map(function (p) { return p && typeof p === 'object' ? { at: sxStr(p.at, 40), found: +p.found || 0, total: +p.total || 0, marks: +p.marks || 0 } : null; }).filter(Boolean).slice(-20);
    return { id: d.id.replace(/[^A-Za-z0-9_\-]/g, '-').slice(0, 80), module: sxStr(d.module, 20), units: (Array.isArray(d.units) ? d.units : []).map(Number).filter(isFinite).slice(0, 3),
      size: SX_SIZES[d.size] ? d.size : 'quick', title: sxStr(d.title, 160) || 'Problem question', advise: sxStr(d.advise, 160) || 'Advise the parties.', paras: paras, issues: issues, herrings: herrings,
      createdAt: sxStr(d.createdAt, 40), plays: plays };
  }
  function sxSort() { sx.list.sort(function (a, b) { return a.createdAt < b.createdAt ? 1 : -1; }); }
  function sxLoadList() {
    if (mxCloud()) {
      if (sx.sub) return;
      sx.sub = true;
      try {
        claudeCaps.db.collection('mxspot').onSnapshot(function (snap) {
          var got = snap.docs.map(function (d) { return sxClean(d.data()); }).filter(Boolean), ids = {};
          got.forEach(function (x) { ids[x.id] = true; });
          sx.list = got.concat(sx.list.filter(function (x) { return !ids[x.id] && x.pending; })); sxSort();
          if (sx.st && sx.step === 'setup') sxRender(true);
        }, function () { /* keeps what it has */ });
      } catch (e) { sx.sub = false; }
      return;
    }
    try { var d = JSON.parse(localStorage.getItem(SX_KEY) || '[]'); sx.list = (Array.isArray(d) ? d : []).map(sxClean).filter(Boolean); sxSort(); } catch (e) { sx.list = []; }
  }
  function sxDoc(sc) {
    return { id: sc.id, module: sc.module, units: sc.units, size: sc.size, title: sc.title, advise: sc.advise, paras: sc.paras,
      issues: sc.issues.map(function (x) { return { n: x.n, label: x.label, items: x.items, triggers: x.triggers, rule: x.rule, apply: x.apply, conclude: x.conclude, els: x.els || [] }; }),
      herrings: sc.herrings, createdAt: sc.createdAt, plays: (sc.plays || []).slice(-20) };
  }
  function sxSave(sc) {
    var doc = sxDoc(sc);
    sx.list = [doc].concat(sx.list.filter(function (x) { return x.id !== doc.id; }));
    if (mxCloud()) return claudeCaps.db.collection('mxspot').doc(doc.id).set(doc).then(null, function () { toast('This scenario couldn\'t be saved, but you can still play it now.', { type: 'error' }); });
    try { localStorage.setItem(SX_KEY, JSON.stringify(sx.list.slice(0, SX_LOCAL_MAX))); } catch (e) { /* full */ }
    return Promise.resolve();
  }

  /* ---------- material, prompts and guards ---------- */
  function sxUnitsOf(module) { var L = MX_LISTS.filter(function (x) { return x.module === module; })[0]; return L && mx.lists[L.id] ? mx.lists[L.id].units : []; }
  function sxUnitItems(module, units) { return mxItems(module).filter(function (it) { return units.indexOf(it.unit) >= 0; }); }
  function sxMaterial(items) {
    var lines = [], allow = [];
    items.forEach(function (it) {
      var cards = mxCards(it).map(function (e) { return e.name; }), steps = sxSteps(it);
      lines.push('[' + it.id + '] ' + it.head + ' — ' + it.def + (it.auth ? ' (' + it.auth + ')' : '') + (cards.length ? ' · your cards: ' + cards.join('; ') : '') +
        (steps.length ? '\n    elements (all must be met, in order): ' + steps.map(function (s, i) { return '(' + (i + 1) + ') ' + s; }).join(' ') : ''));
      allow.push(it.head, it.def, it.auth, cards.join(' '), steps.join(' '));
    });
    return { text: lines.join('\n'), allow: ' ' + mxNorm(allow.join(' ')) + ' ', ids: items.map(function (it) { return it.id; }), steps: items.some(function (it) { return sxSteps(it).length; }) };
  }
  // '' if the text names a case ("X v Y") or a section/article number that the material doesn't have.
  function sxSafe(s, mat) {
    s = String(s || ''); if (!s) return '';
    var m, re = /\b([A-Z][A-Za-z'’&.\-]+(?: [A-Z][A-Za-z'’&.\-]+)*) v\.? [A-Z]/g;
    while ((m = re.exec(s))) { var nm = mxNorm(m[1]), last = nm.split(' ').pop(); if (mat.allow.indexOf(' ' + nm + ' ') === -1 && !(last.length > 2 && mat.allow.indexOf(' ' + last + ' v ') >= 0)) return ''; }
    var rs = /(?:^|[^A-Za-z'’])(?:s|ss|section|sections|art|article|reg|para|paragraph)\.? ?(\d+[A-Za-z]?)\b/gi;
    while ((m = rs.exec(s))) if (!new RegExp('(^|[^0-9])' + m[1].toLowerCase() + '([^0-9]|$)').test(mat.allow)) return '';
    return s;
  }
  function sxNamesCase(s) { return /\b[A-Z][A-Za-z'’&.\-]+ v\.? [A-Z][a-z]/.test(String(s || '')); }
  // Find a quote in the paragraphs: exact, else with surrounding quote marks, dots and spaces trimmed. Returns the exact text found or ''.
  function sxFind(paras, q) {
    q = String(q || '').replace(/\s+/g, ' ');
    var tries = [q, q.trim(), q.replace(/^[\s"'“”‘’«»…\.]+|[\s"'“”‘’«»…]+$/g, ''), q.replace(/^[\s"'“”‘’«»…\.]+|[\s"'“”‘’«»…\.,;:!?]+$/g, '')];
    for (var i = 0; i < tries.length; i++) {
      var t = tries[i]; if (t.length < 3) continue;
      for (var p = 0; p < paras.length; p++) if (paras[p].indexOf(t) >= 0) return t;
    }
    return '';
  }
  function sxPrompt(cfg, items, mat, earlier) {
    var Z = SX_SIZES[cfg.size], units = sxUnitsOf(cfg.module).filter(function (u) { return cfg.units.indexOf(u.n) >= 0; });
    var risk = function (it) { return mxRecall(mxMemOf(it), mxExamAt(it.module) || Date.now()); };
    var weak = items.filter(function (it) { return mxBand(it) !== 'solid'; }).sort(function (a, b) { return risk(a) - risk(b); }).slice(0, 12);
    return ['SPOT THE ISSUES SCENARIO',
      'You write exam problem questions for a law conversion (PGDL) student revising ' + mxLabel(cfg.module) + ' for the problem-question part of the exam. Write ONE fresh fact pattern that tests issue spotting, then the examiner\'s list of the issues it raises.',
      'UNITS: ' + units.map(function (u) { return 'Unit ' + u.n + ' · ' + u.title; }).join('; ') + '.',
      'SIZE: ' + Z.paras + ' paragraphs, ' + Z.words + ' words of facts in all, ' + Z.issues + ' issues, ' + Z.herrings + ' red herring(s).',
      weak.length ? 'TARGET: where a fair, natural fact pattern allows, build at least half of the issues on these principles (the student is least likely to remember them on exam day): ' + weak.map(function (it) { return '[' + it.id + ']'; }).join(' ') + '.' : '',
      earlier.length ? 'EARLIER SCENARIOS on this module (do not reuse their facts, names or settings): ' + earlier.join('; ') + '.' : '',
      'THE FACTS ("paras"):',
      '- A realistic exam-style fact pattern in ' + Z.paras + ' paragraphs: named parties (fresh, varied names), dates, places, what people said (short quoted conversations), documents, sums of money, changes of mind.',
      '- Every issue must be raised by specific facts the student can point to. Include near misses and facts that make the student apply the rule, not just recall it.',
      mat.steps ? '- Where a principle lists elements, test them one by one: let the facts clearly meet some and leave one missing or doubtful, so the student must check each element.' : '',
      '- It must NOT be a real case or retell the facts of any case. Never name a case, statute or section number in the facts.',
      '- "advise": the instruction at the end, e.g. "Advise Wanda." (at most 12 words).',
      'THE ISSUES ("issues", in the order they arise in the facts), each:',
      '- "n": its number; "label": at most 8 words, plain English (e.g. "Was the advert an offer?").',
      '- "items": the id(s) of the principle(s) in the MATERIAL it turns on, copied exactly (at least one).',
      '- "triggers": 1 to 3 EXACT quotes copied character for character from "paras" (3 to 20 words each): the facts that raise it.',
      '- "rule": at most 40 words, stated ONLY from the definitions of its items. "apply": at most 60 words, linking the trigger facts to the rule. "conclude": at most 25 words ("likely" / "arguably" where the material leaves it open).',
      mat.steps ? '- "els": ONLY for items that list elements: for each element, is it met on these facts? [{"id": "item id", "k": element number, "met": "yes" | "no" | "unclear"}]. Otherwise [].' : '',
      'RED HERRINGS ("herrings"): ' + Z.herrings + ' fact(s) that look as if they raise an issue but do not under the material: "quote" (EXACT words from "paras") and "why" (at most 25 words, "This looks like …, but …").',
      'HARD RULES: use ONLY the law in the MATERIAL below; never add general knowledge, other rules, cases or statutes. No case, statute or section number that is not in the material. The facts must not be a real case. Every trigger and herring quote is copied character for character from a paragraph. Each issue cites at least one item id. British English.',
      'Reply with ONLY JSON: {"title": "short title", "paras": ["…"], "advise": "Advise …", "issues": [{"n": 1, "label": "…", "items": ["id"], "triggers": ["exact quote"], "rule": "…", "apply": "…", "conclude": "…"' + (mat.steps ? ', "els": []' : '') + '}], "herrings": [{"quote": "exact quote", "why": "…"}]}',
      '', 'MATERIAL (verified principles: [id] headword — definition (authorities) · the student\'s own cards on those authorities):', mat.text].filter(function (x) { return x !== ''; }).join('\n');
  }
  function sxCheckPrompt(mat, sc) {
    return ['SPOT THE ISSUES CHECK',
      'You are a strict law examiner checking an issue-spotting exercise written for a student, before the student sees it. Use ONLY the MATERIAL below (verified principles). For EACH issue decide:',
      '- Does its rule state the definitions of its principles correctly (nothing added, widened or narrowed)?',
      '- Do the trigger facts really raise this issue under the material, and does the application follow from them?',
      '- Does the conclusion follow (hedged where the material leaves it open)?',
      mat.steps ? '- Is each element marked met / not met / unclear correctly on these facts?' : '',
      '- Does it rely on any law, case or section that is NOT in the material?',
      'Put an issue in "bad" if its rule misstates a definition, its application doesn\'t follow, an element is marked wrongly, the facts don\'t really raise it, or it relies on law outside the material. Do NOT fail an issue for style.',
      'If the issue is real and only the wording of its rule, apply or conclude is wrong, do not fail it: give corrected text in "fix" (same limits: rule ≤40 words, apply ≤60, conclude ≤25; only the material).',
      'Also list in "badHerrings" the number of any red herring that DOES in fact raise an issue under the material.',
      'Reply with ONLY JSON: {"bad": [{"n": issue number, "reason": "…"}], "fix": [{"n": issue number, "rule": "…", "apply": "…", "conclude": "…"}], "badHerrings": [herring number]}',
      '', 'MATERIAL:', mat.text,
      '', 'SCENARIO: ' + sc.title, sc.paras.map(function (p, i) { return '¶' + (i + 1) + ' ' + p; }).join('\n'), sc.advise,
      '', 'ISSUES:', sc.issues.map(function (x) {
        return 'ISSUE ' + x.n + ': ' + x.label + '\n  principles: ' + x.items.map(function (id) { return '[' + id + '] ' + (mx.byId[id] ? mx.byId[id].head : ''); }).join('; ') +
          '\n  triggers: ' + x.triggers.map(function (t) { return '"' + t + '"'; }).join(' | ') + '\n  rule: ' + x.rule + '\n  apply: ' + x.apply + '\n  conclude: ' + x.conclude +
          (x.els.length ? '\n  elements: ' + x.els.map(function (e) { return '[' + e.id + '] (' + e.k + ') ' + e.met; }).join('; ') : '');
      }).join('\n'),
      '', 'RED HERRINGS:', sc.herrings.length ? sc.herrings.map(function (h, i) { return 'H' + (i + 1) + ': "' + h.quote + '" — ' + h.why; }).join('\n') : '(none)'].filter(function (x) { return x !== ''; }).join('\n');
  }
  // Local guard on Claude's scenario. Returns a scenario or {fail: reason}.
  function sxGuard(raw, cfg, mat) {
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.paras) || !Array.isArray(raw.issues)) return { fail: 'the reply couldn\'t be read' };
    var paras = raw.paras.map(function (p) { return sxStr(p, 2400).replace(/\s+/g, ' ').trim(); }).filter(Boolean).slice(0, 6);
    if (paras.length < 1) return { fail: 'no facts came back' };
    if (paras.some(sxNamesCase)) return { fail: 'the facts named a case' };
    var ok = {}; mat.ids.forEach(function (id) { ok[id.toLowerCase()] = id; });
    var cut = [];
    var issues = raw.issues.map(function (x) {
      if (!x || typeof x !== 'object') return null;
      var label = sxWords(sxStr(x.label, 200), 8);
      if (!label || !sxSafe(label, mat)) { cut.push('an issue named law that is not in your lists'); return null; }
      var items = sxIds(x.items).map(function (id) { return ok[id.toLowerCase()] || null; }).filter(Boolean).filter(function (id, i, a) { return a.indexOf(id) === i; }).slice(0, 4);
      if (!items.length) { cut.push('“' + label + '” wasn\'t linked to one of your principles'); return null; }
      var tr = (Array.isArray(x.triggers) ? x.triggers : []).map(function (t) { return sxFind(paras, sxStr(t, 400)); }).filter(Boolean)
        .filter(function (t, i, a) { return a.indexOf(t) === i; }).slice(0, 4);
      if (!tr.length) { cut.push('“' + label + '” didn\'t quote the facts exactly'); return null; }
      return { n: 0, label: label, items: items, triggers: tr, rule: sxSafe(sxWords(x.rule, 40), mat), apply: sxSafe(sxWords(x.apply, 60), mat), conclude: sxSafe(sxWords(x.conclude, 25), mat), els: sxEls(x.els, items) };
    }).filter(Boolean);
    var herrings = (Array.isArray(raw.herrings) ? raw.herrings : []).map(function (h) {
      var q = h && sxFind(paras, sxStr(h.quote, 400)), why = h && sxSafe(sxWords(h.why, 25), mat);
      return q && why ? { quote: q, why: why } : null;
    }).filter(Boolean).filter(function (h) { return !issues.some(function (x) { return x.triggers.some(function (t) { return t.indexOf(h.quote) >= 0 || h.quote.indexOf(t) >= 0; }); }); }).slice(0, 2);
    var sc = { id: uid('sx'), module: cfg.module, units: cfg.units.slice(), size: cfg.size, title: sxWords(sxSafe(sxStr(raw.title, 200), mat), 12) || 'Problem question',
      advise: sxWords(sxSafe(sxStr(raw.advise, 200), mat), 12) || 'Advise the parties.', paras: paras, issues: issues, herrings: herrings, createdAt: new Date().toISOString(), plays: [], cut: cut };
    sxOrder(sc);
    return sc;
  }
  // Issues in the order their first trigger appears, numbered 1..n.
  function sxOrder(sc) {
    var pos = function (x) { var best = 1e9; x.triggers.forEach(function (t) { sc.paras.forEach(function (p, i) { var k = p.indexOf(t); if (k >= 0) best = Math.min(best, i * 1e5 + k); }); }); return best; };
    sc.issues.sort(function (a, b) { return pos(a) - pos(b); });
    sc.issues.forEach(function (x, i) { x.n = i + 1; });
  }
  function sxApplyCheck(sc, chk, mat) {
    if (!chk || typeof chk !== 'object' || !Array.isArray(chk.bad)) return { fail: 'the accuracy check didn\'t come back' };
    var bad = {};
    chk.bad.forEach(function (b) { var n = b && +b.n; if (n) { bad[n] = true; var x = sc.issues[n - 1]; if (x) sc.cut.push('“' + x.label + '”: ' + sxWords(sxStr(b.reason, 300), 30)); } });
    (Array.isArray(chk.fix) ? chk.fix : []).forEach(function (f) {
      var x = f && sc.issues[(+f.n) - 1]; if (!x || bad[x.n]) return;
      if (f.rule) { var r = sxSafe(sxWords(f.rule, 40), mat); if (r) x.rule = r; }
      if (f.apply) { var a = sxSafe(sxWords(f.apply, 60), mat); if (a) x.apply = a; }
      if (f.conclude) { var c = sxSafe(sxWords(f.conclude, 25), mat); if (c) x.conclude = c; }
    });
    var bh = {}; (Array.isArray(chk.badHerrings) ? chk.badHerrings : []).forEach(function (n) { bh[+n] = true; });
    sc.herrings = sc.herrings.filter(function (h, i) { return !bh[i + 1]; });
    sc.issues = sc.issues.filter(function (x) { return !bad[x.n]; });
    sxOrder(sc);
    if (sc.issues.length < 2) return { fail: 'only ' + sc.issues.length + ' issue' + (sc.issues.length === 1 ? '' : 's') + ' passed the accuracy check' };
    return sc;
  }
  // Write + check, once more if it falls short. Resolves with a checked scenario or rejects {mine} / {code: 'no_claude'} / {cancel}.
  function sxWrite(cfg, job) {
    var items = sxUnitItems(cfg.module, cfg.units), mat = sxMaterial(items), tries = 0, why = [];
    var earlier = sx.list.filter(function (x) { return x.module === cfg.module; }).slice(0, 12).map(function (x) { return x.title; });
    var live = function () { if (job !== sx.job) throw { cancel: true }; };
    var once = function () {
      tries++; sxPhase(tries > 1 ? 'again' : 'write');
      return mxAsk(sxPrompt(cfg, items, mat, earlier)).then(function (raw) {
        live();
        var g = sxGuard(raw, cfg, mat);
        if (g.fail) { why.push(g.fail); return null; }
        if (g.issues.length < 2) { why.push('only ' + g.issues.length + ' issue' + (g.issues.length === 1 ? '' : 's') + ' quoted the facts exactly'); return null; }
        sxPhase('check');
        return mxAsk(sxCheckPrompt(mat, g)).then(function (chk) {
          live();
          var out = sxApplyCheck(g, chk, mat);
          if (out.fail) { why.push(out.fail); return null; }
          return out;
        }, function (e) { live(); if (e && e.code === 'no_claude') throw e; why.push('the accuracy check didn\'t come back'); return null; });
      }, function (e) { live(); if (e && (e.code === 'no_claude' || e.cancel)) throw e; why.push('the reply couldn\'t be read'); return null; }).then(function (sc) {
        live();
        if (sc) return sc;
        if (tries < 2) return once();
        throw { mine: 'Claude couldn\'t write a scenario that passed every accuracy check this time (' + why.join('; ') + '). Nothing unchecked is ever shown to you. Try again, or pick more units so there is more law to build on.' };
      });
    };
    return once();
  }

  /* ---------- the stage ---------- */
  function openSpot(opts) {
    if (!sxOn()) return;
    opts = opts || {};
    sxCssOnce();
    sx.opts = opts; sx.tally = { graded: 0, right: 0, ms: 0, found: 0, total: 0, plays: 0 }; sx.done = false;
    sx.step = 'setup'; sx.err = ''; sx.scen = null; sx.marks = []; sx.pick = -1;
    sx.st = mxStage(SX_STAGE, { title: 'Spot the issues', sub: 'Part A trainer', back: opts.from === 'run' ? 'Run-in' : '', onClose: sxClosed });
    sx.st.body.innerHTML = '<div class="mx-wrap"><div class="sx-busyline"><span class="mx-busy"></span> Loading your principles…</div></div>';
    sx.st.el.addEventListener('click', sxClick);
    sx.st.el.addEventListener('input', sxInput);
    sx.st.el.addEventListener('mouseup', sxMouseUp);
    sxLoadList();
    mxLoad().then(function () {
      if (!sx.st) return;
      var mods = mxModules();
      sx.module = opts.module && mods.indexOf(opts.module) >= 0 ? opts.module : (mods.indexOf(sx.module) >= 0 ? sx.module : mods[0] || '');
      if (opts.unit) sx.units = [];
      sxDefaultUnits(opts.unit);
      sxRender();
    }, function () { if (sx.st) { sx.err = 'Your principle lists couldn\'t be loaded. Close this and try again.'; sxRender(); } });
  }
  function sxDefaultUnits(unit) {
    var us = sxUnitsOf(sx.module).filter(function (u) { return u.items.length; });
    if (unit && us.some(function (u) { return u.n === unit; })) { sx.units = [unit]; return; }
    if (sx.units.length && sx.units.every(function (n) { return us.some(function (u) { return u.n === n; }); })) return;
    var best = null, bs = 1e9;
    us.forEach(function (u) { var s = mxReadiness(sx.module, u.n).score + (u.items.length < 3 ? 50 : 0); if (s < bs) { bs = s; best = u; } });
    sx.units = best ? [best.n] : [];
  }
  function sxClosed() {
    clearInterval(sx.timer); sx.timer = null; sx.job++;
    sx.st = null; sx.pick = -1;
    if (sx.done) return;
    sx.done = true;
    var t = sx.tally || { graded: 0, right: 0, ms: 0, found: 0, total: 0 };
    var cb = sx.opts && sx.opts.onDone;
    if (typeof cb === 'function') { try { cb({ kind: 'spot', graded: t.graded, right: t.right, ms: t.ms, module: sx.module, units: sx.units.slice(), found: t.found, total: t.total }); } catch (e) { /* the caller's problem */ } }
  }
  function sxRender(keepScroll) {
    if (!sx.st) return;
    clearInterval(sx.timer); sx.timer = null;
    var b = sx.st.body, y = b.scrollTop;
    if (sx.step === 'setup') b.innerHTML = sxSetupHTML();
    else if (sx.step === 'write') { b.innerHTML = sxWritingHTML(); sxTick(); }
    else if (sx.step === 'play') { b.innerHTML = sxPlayHTML(); sxPaint(); }
    else if (sx.step === 'reveal') b.innerHTML = sxRevealHTML();
    b.scrollTop = keepScroll ? y : 0;
  }

  /* ---------- setup ---------- */
  function sxBandBar(r) {
    var w = function (k) { return r.n ? (100 * r[k] / r.n).toFixed(1) : 0; };
    return '<div class="mx-bar sx-ubar" aria-hidden="true"><span class="mx-b-solid" style="width:' + w('solid') + '%"></span><span class="mx-b-shaky" style="width:' + w('shaky') + '%"></span><span class="mx-b-weak" style="width:' + w('weak') + '%"></span></div>';
  }
  function sxSetupHTML() {
    if (sx.err && !mx.on) return '<div class="mx-wrap"><div class="sx-note">' + esc(sx.err) + '</div></div>';
    if (!mx.on) return '<div class="mx-wrap"><div class="sx-note"><b>No principle lists yet.</b> Spot the issues builds problem questions from your verified principle lists, and none have loaded here.</div></div>';
    var mods = mxModules(), units = sxUnitsOf(sx.module).filter(function (u) { return u.items.length; });
    var head = '<section class="sx-hero"><div class="mx-kicker">Part A · problem questions</div><h1 class="mx-ink sx-h1">Spot the issues</h1>' +
      '<p class="sx-lede">Read a fresh problem question like an examiner. Mark every fact that raises an issue and name the principle it turns on, then see the examiner\'s list, an answer plan and what you missed. Finding issues yourself is what makes them stick.</p></section>';
    var tabs = '<div class="sx-tabs" role="tablist">' + mods.map(function (m) {
      var dl = mxDaysLeft(m);
      return '<button type="button" role="tab" class="sx-tab" data-sx="mod" data-v="' + esc(m) + '" aria-selected="' + (m === sx.module) + '" style="--mc:' + (MX_MOD_COLOR[m] || 'var(--ink)') + '">' + esc(mxLabel(m)) +
        (dl !== null && dl >= 0 ? ' <small>' + (dl === 0 ? 'exam today' : 'exam in ' + dl + ' d') + '</small>' : '') + '</button>';
    }).join('') + '</div>';
    var ugrid = '<div class="sx-units">' + units.map(function (u) {
      var r = mxReadiness(sx.module, u.n), on = sx.units.indexOf(u.n) >= 0;
      return '<button type="button" class="sx-unit" data-sx="unit" data-v="' + u.n + '" aria-pressed="' + on + '"><span class="sx-tick" aria-hidden="true">' + (on ? '✓' : '') + '</span>' +
        '<span class="mx-kicker">Unit ' + u.n + ' · ' + u.items.length + ' principles</span><span class="sx-ut">' + esc(u.title || 'Unit ' + u.n) + '</span>' +
        sxBandBar(r) + '<span class="sx-ur">' + (r.seen ? r.score + '% likely to stick on exam day' : 'Not practised yet') + '</span></button>';
    }).join('') + '</div>';
    var sizes = '<div class="sx-sizes">' + Object.keys(SX_SIZES).map(function (k) {
      var Z = SX_SIZES[k];
      return '<button type="button" class="sx-size" data-sx="size" data-v="' + k + '" aria-pressed="' + (sx.size === k) + '"><b>' + Z.label + '</b><span>' + Z.sub + '</span><small>' + Z.mins + '</small></button>';
    }).join('') + '</div>';
    var setup = '<div class="mx-card sx-sec"><div class="sx-step"><span>1</span> Module</div>' + tabs +
      '<div class="sx-step"><span>2</span> Units <small>pick 1 to 3 · mixing units is harder, and better practice</small></div>' + ugrid +
      '<div class="sx-step"><span>3</span> Size</div>' + sizes +
      (sx.err ? '<div class="sx-note sx-err" role="alert">' + esc(sx.err) + '</div>' : '') +
      '<div class="sx-go"><button type="button" class="mx-btn mx-hot sx-big" data-sx="write"' + (sx.units.length ? '' : ' disabled') + '>✎ Write my scenario</button>' +
      '<span class="sx-fine">Written from your verified principles only. A second, strict pass checks every issue before you see it.</span></div></div>';
    var mine = sx.list.filter(function (x) { return x.module === sx.module; });
    var saved = '<div class="mx-card sx-sec sx-saved"><div class="sx-step sx-step-plain">Your scenarios <small>replay free, no waiting</small></div>' +
      (mine.length ? '<ul class="sx-list">' + mine.slice(0, 30).map(function (x) {
        var best = x.plays.reduce(function (b, p) { return p.total && p.found / p.total > b.r ? { r: p.found / p.total, t: p.found + ' of ' + p.total } : b; }, { r: -1, t: '' });
        return '<li><div class="sx-li-main"><b>' + esc(x.title) + '</b><span>' + esc('Unit ' + x.units.join(', ')) + ' · ' + x.issues.length + ' issues · ' + esc(SX_SIZES[x.size].label) +
          (x.plays.length ? ' · best ' + esc(best.t) + ' · played ' + x.plays.length + '×' : ' · not played yet') + '</span></div>' +
          '<button type="button" class="mx-btn mx-sm" data-sx="replay" data-v="' + esc(x.id) + '">▶ Play</button></li>';
      }).join('') + '</ul>' : '<p class="sx-empty">Scenarios you write are kept here. Try the same paper again in a few days: if you spot everything, it has stuck.</p>') + '</div>';
    var how = '<div class="sx-how"><div class="mx-kicker">How it works</div><ol><li><b>Read</b> the facts like an examiner.</li><li><b>Mark</b> a fact: select words, or tap a phrase.</li><li><b>Name</b> the principle it raises.</li><li><b>Reveal</b> the examiner\'s issues, an answer plan and your score. Each principle you met comes back at the right time.</li></ol></div>';
    return '<div class="mx-wrap sx-setup">' + head + '<div class="sx-grid"><div>' + setup + '</div><div>' + saved + how + '</div></div></div>';
  }

  /* ---------- writing ---------- */
  function sxWritingHTML() {
    var lines = '', W = [96, 88, 92, 60, 94, 85, 90, 70, 40];
    for (var i = 0; i < W.length; i++) lines += '<i style="--d:' + (i * 0.18).toFixed(2) + 's;--w:' + W[i] + '%"></i>';
    return '<div class="mx-wrap sx-writing"><div class="sx-wpaper" aria-hidden="true"><div class="sx-band"></div><div class="sx-wlines">' + lines + '</div><div class="sx-pen"></div></div>' +
      '<div class="sx-wtext"><div class="mx-kicker">' + esc(mxLabel(sx.module)) + ' · Unit ' + esc(sx.units.join(', ')) + ' · ' + esc(SX_SIZES[sx.size].label) + '</div>' +
      '<h2 class="mx-ink sx-h2">Drafting your scenario…</h2><p class="sx-fine">Usually 20 to 40 seconds. <span id="sxElapsed"></span></p>' +
      '<ol class="sx-phases" id="sxPhase">' + sxPhaseHTML() + '</ol>' +
      '<div class="sx-tip" id="sxTip"><b>While you wait</b><span>' + esc(SX_TIPS[Math.floor(Math.random() * SX_TIPS.length)]) + '</span></div>' +
      '<button type="button" class="mx-btn mx-ghost" data-sx="cancel">Cancel</button></div></div>';
  }
  function sxPhaseHTML() {
    var order = ['write', 'check', 'done'], at = sx.phase === 'again' ? 0 : Math.max(0, order.indexOf(sx.phase));
    var L = [sx.phase === 'again' ? 'Writing it again: the first draft didn\'t pass every check' : 'Writing the facts and the examiner\'s list of issues', 'A strict second pass checks every issue against your verified principles', 'Cutting anything that isn\'t in your lists'];
    return L.map(function (t, i) { var c = i < at ? 'done' : i === at ? 'now' : ''; return '<li class="' + c + '"><span class="sx-pdot">' + (c === 'done' ? '✓' : c === 'now' ? '<span class="mx-busy"></span>' : '') + '</span>' + esc(t) + '</li>'; }).join('');
  }
  function sxPhase(p) { sx.phase = p; var el = document.getElementById('sxPhase'); if (el) el.innerHTML = sxPhaseHTML(); }
  function sxTick() {
    var t0 = Date.now(), k = 0;
    clearInterval(sx.timer);
    sx.timer = setInterval(function () {
      var el = document.getElementById('sxElapsed'); if (!el) { clearInterval(sx.timer); return; }
      var s = Math.round((Date.now() - t0) / 1000); el.textContent = s + ' s so far.';
      if (s && s % 7 === 0) { var tip = document.querySelector('#sxTip span'); if (tip) tip.textContent = SX_TIPS[(++k) % SX_TIPS.length]; }
    }, 1000);
  }
  function sxStartWrite() {
    var cfg = { module: sx.module, units: sx.units.slice().sort(function (a, b) { return a - b; }), size: sx.size };
    var job = ++sx.job; sx.err = ''; sx.phase = 'write'; sx.step = 'write'; sxRender();
    sxWrite(cfg, job).then(function (sc) {
      if (job !== sx.job || !sx.st) return;
      sxPhase('done');
      delete sc.cut;
      sxSave(sc);
      sxPlay(sc);
    }, function (e) {
      if (job !== sx.job || !sx.st || (e && e.cancel)) return;
      sx.step = 'setup';
      sx.err = e && e.code === 'no_claude' ? 'Writing a new scenario needs Claude, which is only available when the app is open in claude.ai. You can still replay any of your saved scenarios.' : (e && e.mine) || 'Something went wrong while writing the scenario. Try again.';
      sxRender();
    });
  }

  /* ---------- play: the exam paper ---------- */
  function sxPlay(sc) {
    sx.scen = sc; sx.marks = []; sx.pick = -1; sx.fresh = -1; sx.revealed = false; sx.res = null;
    sx.module = sc.module || sx.module; sx.units = sc.units.slice();
    sx.t0 = Date.now(); sx.step = 'play'; sxRender();
  }
  // Clause boundaries [[s, e], …] at , ; : . ! ? followed by a space (or the end); the text itself is never changed.
  function sxClauses(t) {
    var out = [], s = 0, i = 0, n = t.length;
    while (i < n) {
      if (/[,;:.!?]/.test(t[i]) && (i + 1 >= n || /[\s"'”’)\]]/.test(t[i + 1]))) {
        var j = i + 1;
        while (j < n && /["'”’)\]]/.test(t[j])) j++;
        while (j < n && /\s/.test(t[j])) j++;
        if (j - s >= 8 || j >= n) { out.push([s, j]); s = j; }
        i = j; continue;
      }
      i++;
    }
    if (s < n) out.push([s, n]);
    return out;
  }
  function sxPaperHead(sc, done) {
    var units = sxUnitsOf(sc.module).filter(function (u) { return sc.units.indexOf(u.n) >= 0; });
    return '<div class="sx-band"></div><header class="sx-ph"><div><div class="sx-inst">' + esc(mxLabel(sc.module)) + ' · Part A · Problem question</div><div class="sx-units-l">' + esc(units.map(function (u) { return 'Unit ' + u.n + ' ' + u.title; }).join(' · ')) + '</div></div>' +
      '<div class="sx-ph-r">' + (done ? 'Examiner\'s copy' : 'Candidate\'s copy') + '<br><b>' + sc.issues.length + ' issues' + (done ? '' : ' hidden') + '</b></div></header>' +
      '<div class="sx-qt"><div class="sx-qn">Question 1</div><h2 class="sx-title">' + esc(sc.title) + '</h2><p class="sx-rubric">Read the facts below. ' + esc(sc.advise) + '</p></div>';
  }
  function sxPlayHTML() {
    var sc = sx.scen;
    return '<div class="mx-wrap sx-play"><div class="sx-col"><article class="sx-paper" id="sxPaper">' + sxPaperHead(sc, false) +
      '<div class="sx-ps" id="sxPs"></div><p class="sx-adv">' + esc(sc.advise) + '</p><div class="sx-end">End of question</div></article></div>' +
      '<aside class="sx-rail" id="sxRail"></aside></div>';
  }
  function sxSegs(text, cuts) {
    var b = [0, text.length]; cuts.forEach(function (c) { if (c > 0 && c < text.length) b.push(c); });
    b = b.sort(function (x, y) { return x - y; }).filter(function (x, i, a) { return i === 0 || x !== a[i - 1]; });
    var out = []; for (var i = 0; i < b.length - 1; i++) out.push([b[i], b[i + 1]]);
    return out;
  }
  function sxPaint() {
    var sc = sx.scen, ps = document.getElementById('sxPs'); if (!ps) return;
    ps.innerHTML = sc.paras.map(function (t, p) {
      var marks = sx.marks.map(function (m, i) { return { m: m, i: i }; }).filter(function (x) { return x.m.p === p; });
      var html = sxClauses(t).map(function (c, ci) {
        var cuts = [c[0], c[1]]; marks.forEach(function (x) { cuts.push(x.m.s, x.m.e); });
        var inner = sxSegs(t, cuts).filter(function (g) { return g[0] >= c[0] && g[1] <= c[1]; }).map(function (g) {
          var hit = marks.filter(function (x) { return x.m.s <= g[0] && x.m.e >= g[1]; })[0];
          var cls = 'sx-seg' + (hit ? ' sx-m' + (hit.i === sx.pick ? ' sx-act' : '') + (hit.i === sx.fresh ? ' sx-new' : '') : '');
          var nn = hit ? hit.m.ids.length + hit.m.other.length : 0;
          var tag = hit && hit.m.e === g[1] ? '<sup class="sx-tag' + (nn ? ' ok' : '') + '" data-mark="' + hit.i + '" title="' + (nn ? nn + ' issue' + (nn === 1 ? '' : 's') + ' named' : 'No issue named yet') + '">' + (nn || '?') + '</sup>' : '';
          return '<span class="' + cls + '" data-o="' + g[0] + '"' + (hit ? ' data-mark="' + hit.i + '"' : '') + '>' + esc(t.slice(g[0], g[1])) + '</span>' + tag;
        }).join('');
        return '<span class="sx-cl" data-p="' + p + '" data-c="' + ci + '">' + inner + '</span>';
      }).join('');
      return '<p class="sx-para"><span class="sx-pn">' + (p + 1) + '.</span><span class="sx-txt" data-p="' + p + '">' + html + '</span></p>';
    }).join('');
    sx.fresh = -1;
    sxPaintRail();
  }
  function sxQuote(m) { return sx.scen.paras[m.p].slice(m.s, m.e); }
  function sxPaintRail() {
    var rail = document.getElementById('sxRail'); if (!rail) return;
    var n = sx.marks.length;
    var top = '<div class="sx-railtop"><div class="sx-count"><b id="sxCount">' + n + '</b> <span>fact' + (n === 1 ? '' : 's') + ' marked</span></div>' +
      '<button type="button" class="mx-btn mx-go" data-sx="reveal">I\'ve found them all</button></div>';
    var pick = sx.pick >= 0 && sx.marks[sx.pick] ? sxPickHTML(sx.marks[sx.pick]) : '';
    var list = n ? '<ol class="sx-marks">' + sx.marks.map(function (m, i) {
      var names = m.ids.map(function (id) { return mx.byId[id] ? mx.byId[id].head : id; }).concat(m.other);
      return '<li><button type="button" data-sx="openmark" data-v="' + i + '"' + (i === sx.pick ? ' aria-current="true"' : '') + '><q>' + esc(sxWords(sxQuote(m), 12)) + '</q>' +
        '<span>' + (names.length ? names.map(function (x) { return '<em>' + esc(x) + '</em>'; }).join('') : '<em class="sx-none">no issue named yet</em>') + '</span></button></li>';
    }).join('') + '</ol>' : '';
    var help = '<div class="sx-help"><div class="mx-kicker">How to mark</div><p><span class="sx-hl">Select words</span> with the mouse, or <b>click / tap a phrase</b>. Then say which issue it raises. A fact can raise more than one issue.</p></div>';
    rail.innerHTML = top + (pick ? '<div class="sx-scrim" data-sx="scrim"></div>' + pick : help) + list;
    rail.classList.toggle('sx-picking', !!pick);
    if (pick && window.matchMedia('(hover: hover) and (pointer: fine)').matches) { var f = rail.querySelector('.sx-find'); if (f) try { f.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
  }
  function sxPickHTML(m) {
    var items = sxUnitItems(sx.scen.module, sx.scen.units), units = sxUnitsOf(sx.scen.module).filter(function (u) { return sx.scen.units.indexOf(u.n) >= 0; });
    var chips = units.map(function (u) {
      var its = items.filter(function (it) { return it.unit === u.n; });
      return '<div class="sx-ug" data-unit="' + u.n + '"><div class="sx-ugt">Unit ' + u.n + ' · ' + esc(u.title) + '</div>' + its.map(function (it) {
        var on = m.ids.indexOf(it.id) >= 0;
        return '<button type="button" class="sx-pc" data-sx="pc" data-v="' + esc(it.id) + '" aria-pressed="' + on + '" data-q="' + esc(mxNorm(it.head + ' ' + it.def)) + '">' + (on ? '✓ ' : '') + esc(it.head) + '</button>';
      }).join('') + '</div>';
    }).join('');
    return '<div class="sx-pick" role="dialog" aria-label="What issue does this raise?"><div class="sx-grab" aria-hidden="true"></div>' +
      '<q class="sx-pq">' + esc(sxWords(sxQuote(m), 30)) + '</q><div class="sx-pt">What issue does this raise?</div>' +
      '<input type="search" class="sx-find" placeholder="Search your principles…" aria-label="Search your principles" autocomplete="off">' +
      '<div class="sx-chips">' + chips + '</div>' +
      (m.other.length ? '<div class="sx-others">' + m.other.map(function (o, i) { return '<button type="button" class="sx-pc sx-oth" data-sx="unother" data-v="' + i + '" aria-pressed="true">✓ ' + esc(o) + ' <span aria-hidden="true">×</span></button>'; }).join('') + '</div>' : '') +
      '<div class="sx-other"><input type="text" class="sx-otherin" placeholder="Something else (type it)" aria-label="Something else (type it)" maxlength="80"><button type="button" class="mx-btn mx-sm" data-sx="addother">Add</button></div>' +
      '<div class="sx-pact"><button type="button" class="mx-btn mx-ghost mx-sm" data-sx="unmark">✕ Remove mark</button><span class="mx-sp"></span><button type="button" class="mx-btn mx-go" data-sx="closepick">Done <kbd>↵</kbd></button></div></div>';
  }
  var SX_WORD = /[A-Za-z0-9'’£$%\-]/;
  function sxMarkAt(p, s, e) {
    var t = sx.scen.paras[p];
    while (s < e && /\s/.test(t[s])) s++;
    while (e > s && /\s/.test(t[e - 1])) e--;
    while (s > 0 && SX_WORD.test(t[s - 1]) && SX_WORD.test(t[s])) s--;     // whole words only
    while (e < t.length && SX_WORD.test(t[e]) && SX_WORD.test(t[e - 1])) e++;
    if (e - s < 2) return -1;
    var m = { p: p, s: s, e: e, ids: [], other: [] };
    sx.marks = sx.marks.filter(function (x) {
      if (x.p !== p || x.e <= m.s || x.s >= m.e) return true;
      m.s = Math.min(m.s, x.s); m.e = Math.max(m.e, x.e);
      x.ids.forEach(function (id) { if (m.ids.indexOf(id) < 0) m.ids.push(id); });
      x.other.forEach(function (o) { if (m.other.indexOf(o) < 0) m.other.push(o); });
      return false;
    });
    sx.marks.push(m);
    sx.marks.sort(function (a, b) { return a.p - b.p || a.s - b.s; });
    return sx.marks.indexOf(m);
  }
  function sxOpenPick(i) { if (!sx.marks[i]) return; sx.pick = i; sx.fresh = -1; sxPaint(); }
  function sxClosePick() {
    if (sx.pick < 0) return;
    var inp = sx.st && sx.st.el.querySelector('.sx-otherin'); if (inp && inp.value.trim()) sxAddOther(inp.value);
    sx.pick = -1; sxPaint();
  }
  function sxAddOther(v) {
    var m = sx.marks[sx.pick]; v = String(v || '').replace(/\s+/g, ' ').trim().slice(0, 80);
    if (!m || !v || m.other.indexOf(v) >= 0) return;
    m.other.push(v);
  }
  // Offset in its paragraph of a DOM point (node, offset) inside the paper.
  function sxPt(node, off) {
    var el = node.nodeType === 3 ? node.parentNode : node;
    var seg = el.closest && el.closest('.sx-seg'), txt = el.closest && el.closest('.sx-txt');
    if (!txt) return null;
    var p = +txt.getAttribute('data-p');
    if (seg) return { p: p, o: +seg.getAttribute('data-o') + (node.nodeType === 3 ? off : (off > 0 ? seg.textContent.length : 0)) };
    var c = node.childNodes && node.childNodes[off], first = c && (c.classList && c.classList.contains('sx-seg') ? c : c.querySelector && c.querySelector('.sx-seg'));
    if (first) return { p: p, o: +first.getAttribute('data-o') };
    return { p: p, o: sx.scen.paras[p].length };
  }
  function sxMouseUp(ev) {
    if (sx.step !== 'play' || !ev.target.closest || !ev.target.closest('#sxPs')) return;
    var sel = window.getSelection(); if (!sel || sel.isCollapsed || !sel.rangeCount) return;
    var r = sel.getRangeAt(0), a = sxPt(r.startContainer, r.startOffset), b = sxPt(r.endContainer, r.endOffset);
    if (!a || !b) return;
    var e = b.p === a.p ? b.o : sx.scen.paras[a.p].length;
    sel.removeAllRanges();
    var i = sxMarkAt(a.p, Math.min(a.o, e), Math.max(a.o, e));
    sx.selAt = Date.now();
    if (i >= 0) { sx.fresh = i; sx.pick = i; sxPaint(); }
  }
  function sxTapClause(cl) {
    var p = +cl.getAttribute('data-p'), c = sxClauses(sx.scen.paras[p])[+cl.getAttribute('data-c')]; if (!c) return;
    var hit = -1; sx.marks.forEach(function (m, i) { if (hit < 0 && m.p === p && m.s < c[1] && m.e > c[0]) hit = i; });
    if (hit >= 0) { sxOpenPick(hit); return; }
    var i = sxMarkAt(p, c[0], c[1]);
    if (i >= 0) { sx.fresh = i; sx.pick = i; sxPaint(); }
  }

  /* ---------- reveal ---------- */
  function sxTrigPos(sc) {
    return sc.issues.map(function (x) {
      var out = []; x.triggers.forEach(function (t) { sc.paras.forEach(function (p, i) { var k = p.indexOf(t); if (k >= 0 && !out.some(function (o) { return o.p === i && o.s === k; })) out.push({ p: i, s: k, e: k + t.length }); }); });
      return out;
    });
  }
  function sxOver(a, b) { return a.p === b.p && a.s < b.e && b.s < a.e; }
  // Does a typed "something else" name this principle? (its headword in the text, or most of its words)
  function sxTypedHits(typed, it) {
    var t = mxNorm(typed), h = mxNorm(it.head); if (!t || !h) return false;
    if (t.indexOf(h) >= 0 || (t.length >= 4 && h.indexOf(t) >= 0)) return true;
    var tw = t.split(' ').filter(function (w) { return w.length > 3; }), hw = h.split(' ').filter(function (w) { return w.length > 3; });
    if (!hw.length || !tw.length) return false;
    return hw.filter(function (w) { return tw.some(function (x) { return x.slice(0, 5) === w.slice(0, 5); }); }).length / hw.length >= 0.6;
  }
  function sxNames(m, x) { return x.items.some(function (id) { return m.ids.indexOf(id) >= 0 || (mx.byId[id] && m.other.some(function (o) { return sxTypedHits(o, mx.byId[id]); })); }); }
  function sxScore(sc, marks) {
    var pos = sxTrigPos(sc), hpos = sc.herrings.map(function (h) { var o = null; sc.paras.forEach(function (p, i) { var k = p.indexOf(h.quote); if (o === null && k >= 0) o = { p: i, s: k, e: k + h.quote.length }; }); return o; });
    var res = sc.issues.map(function (x, i) {
      var onFacts = marks.filter(function (m) { return pos[i].some(function (t) { return sxOver(m, t); }); });
      var named = marks.filter(function (m) { return sxNames(m, x); });
      var v = onFacts.some(function (m) { return sxNames(m, x); }) ? 'found' : (onFacts.length || named.length) ? 'half' : 'missed', why;
      if (v === 'found') why = 'You marked the facts and named it.';
      else if (onFacts.length) {
        var said = []; onFacts.forEach(function (m) { m.ids.forEach(function (id) { said.push(mx.byId[id] ? mx.byId[id].head : id); }); said = said.concat(m.other); });
        why = said.length ? 'Right facts, but you called it “' + said.slice(0, 2).join('”, “') + '”.' : 'Right facts, but you didn\'t name the principle.';
      } else if (named.length) why = 'Right principle, but on other facts. The facts that raise it are highlighted.';
      else why = 'Not marked. Look at the highlighted facts.';
      return { v: v, why: why };
    });
    var alarms = [], herrHit = {};
    marks.forEach(function (m, mi) {
      if (pos.some(function (ts) { return ts.some(function (t) { return sxOver(m, t); }); })) return;
      var h = -1; hpos.forEach(function (o, hi) { if (o && sxOver(m, o)) h = hi; });
      if (h >= 0) herrHit[h] = true; else alarms.push(mi);
    });
    return { res: res, alarms: alarms, herrHit: herrHit, pos: pos, hpos: hpos, found: res.filter(function (r) { return r.v === 'found'; }).length };
  }
  function sxReveal() {
    if (sx.step !== 'play' || sx.revealed) return;
    sx.revealed = true; sx.pick = -1;
    var sc = sx.scen, S = sxScore(sc, sx.marks), ms = Date.now() - sx.t0;
    // grade each principle once per play: its best result across the issues it appears in
    var g = {}; sc.issues.forEach(function (x, i) { var v = S.res[i].v === 'found' ? 3 : S.res[i].v === 'half' ? 2 : 1; x.items.forEach(function (id) { if (mx.byId[id]) g[id] = Math.max(g[id] || 0, v); }); });
    var ids = Object.keys(g), right = 0;
    ids.forEach(function (id) { mxGrade(id, g[id], 'spot'); if (g[id] >= 3) right++; });
    mxAddTime(ms);
    var t = sx.tally; t.graded += ids.length; t.right += right; t.ms += ms; t.found += S.found; t.total += sc.issues.length; t.plays++;
    sc.plays = (sc.plays || []).concat([{ at: new Date().toISOString(), found: S.found, total: sc.issues.length, marks: sx.marks.length }]).slice(-20);
    sxSave(sc);
    sx.res = S; sx.step = 'reveal'; sxRender();
  }
  function sxWhen(it) {
    var m = mxMemOf(it); if (!m) return '';
    var d = m[3] - Date.now();
    if (d < 3600000) return 'back in a few minutes';
    if (d < 86400000) return 'back later today';
    var n = Math.round(d / 86400000); return 'back in ' + n + ' day' + (n === 1 ? '' : 's');
  }
  function sxRevealPaper(sc, S) {
    return sc.paras.map(function (t, p) {
      var cuts = [], tr = [];
      S.pos.forEach(function (ts, i) { ts.forEach(function (o) { if (o.p === p) { cuts.push(o.s, o.e); tr.push({ i: i, s: o.s, e: o.e }); } }); });
      var you = sx.marks.filter(function (m) { return m.p === p; }); you.forEach(function (m) { cuts.push(m.s, m.e); });
      var hr = []; S.hpos.forEach(function (o, hi) { if (o && o.p === p) { cuts.push(o.s, o.e); hr.push({ h: hi, s: o.s, e: o.e }); } });
      var html = sxSegs(t, cuts).map(function (g) {
        var on = tr.filter(function (x) { return x.s <= g[0] && x.e >= g[1]; }), mine = you.some(function (m) { return m.s <= g[0] && m.e >= g[1]; }), h = hr.filter(function (x) { return x.s <= g[0] && x.e >= g[1]; })[0];
        var cls = [], st = '';
        if (on.length) { cls.push('sx-tr'); st = ' style="--c:' + SX_INK[on[0].i % SX_INK.length] + ';animation-delay:' + (on[0].i * 90) + 'ms" data-issue="' + (on[0].i + 1) + '"'; }
        if (mine) cls.push('sx-you');
        if (h && !on.length) cls.push('sx-hr');
        var ends = tr.filter(function (x) { return x.e === g[1]; }).map(function (x) { return x.i; }).filter(function (x, i, a) { return a.indexOf(x) === i; });
        var sup = ends.map(function (i) { return '<sup class="sx-n" style="--c:' + SX_INK[i % SX_INK.length] + '">' + (i + 1) + '</sup>'; }).join('') + (h && h.e === g[1] ? '<sup class="sx-n sx-nh">RH</sup>' : '');
        return (cls.length ? '<span class="' + cls.join(' ') + '"' + st + '>' + esc(t.slice(g[0], g[1])) + '</span>' : esc(t.slice(g[0], g[1]))) + sup;
      }).join('');
      return '<p class="sx-para"><span class="sx-pn">' + (p + 1) + '.</span><span class="sx-txt">' + html + '</span></p>';
    }).join('');
  }
  function sxRuleOf(x) { var its = x.items.map(function (id) { return mx.byId[id]; }).filter(Boolean); return x.rule || its.map(function (it) { return it.head + ': ' + it.def; }).join(' '); }
  function sxAuthOf(x) { return x.items.map(function (id) { return mx.byId[id] && mx.byId[id].auth; }).filter(Boolean).join('; '); }
  function sxPlanText(sc) {
    var L = ['ANSWER PLAN — ' + sc.title, sc.advise, ''];
    sc.issues.forEach(function (x) {
      var auth = sxAuthOf(x);
      L.push(x.n + '. ' + x.label);
      L.push('   I: ' + x.label + ' (raised by: ' + x.triggers.map(function (t) { return '“' + t + '”'; }).join('; ') + ')');
      L.push('   R: ' + sxRuleOf(x) + (auth ? ' [' + auth + ']' : ''));
      x.els.forEach(function (e) { var s = sxSteps(mx.byId[e.id])[e.k - 1]; if (s) L.push('      ' + (e.met === 'yes' ? '✓' : e.met === 'no' ? '✗' : '?') + ' ' + s); });
      if (x.apply) L.push('   A: ' + x.apply);
      if (x.conclude) L.push('   C: ' + x.conclude);
      L.push('');
    });
    L.push('Then: a short overall conclusion advising the client on each issue.');
    return L.join('\n');
  }
  function sxPrincHTML(x, it) {
    var steps = sxSteps(it), X = it.x, cards = mxCards(it);
    var mark = function (k) { var e = x.els.filter(function (f) { return f.id === it.id && f.k === k; })[0]; return e ? e.met : ''; };
    var anyMark = steps.some(function (s, i) { return mark(i + 1); });
    return '<div class="sx-princ"><div class="sx-ph2">' + esc(it.head) + ' <span class="sx-when">' + esc(sxWhen(it)) + '</span></div><p class="sx-def">' + esc(it.def) + '</p>' +
      (it.auth ? '<div class="sx-auth">' + esc(it.auth) + '</div>' : '') +
      (steps.length ? '<div class="sx-elh">' + (anyMark ? 'Element by element, on these facts' : 'The elements') + '</div><ol class="sx-els">' + steps.map(function (s, i) {
        var mk = mark(i + 1);
        return '<li class="sx-el' + (mk ? ' sx-el-' + mk : '') + '"><span class="sx-elm" aria-label="' + (mk === 'yes' ? 'met' : mk === 'no' ? 'not met' : mk ? 'unclear' : '') + '">' + (mk === 'yes' ? '✓' : mk === 'no' ? '✗' : mk ? '?' : (i + 1)) + '</span><span>' + esc(s) + '</span></li>';
      }).join('') + '</ol>' : '') +
      (X && X.muddle ? '<div class="sx-muddle"><b>Common muddle</b> ' + esc(X.muddle) + '</div>' : '') +
      (X && typeof mxBookMoreHtml === 'function' ? mxBookMoreHtml(X) : '') +   // the textbook reference + verified extras (core helper)
      (X && X.src && X.src.length ? '<div class="sx-src">Checked against: ' + X.src.map(function (r) { return '<a href="' + esc(r.u) + '" target="_blank" rel="noopener noreferrer">' + esc(r.t || r.u) + '</a>'; }).join(' · ') + '</div>' : '') +
      (cards.length ? '<div class="sx-cards">Your cards: ' + cards.map(function (e) { return '<button type="button" class="sx-card-l" data-sx="peek" data-v="' + esc(e.id) + '">' + esc(e.name) + '</button>'; }).join('') + '</div>' : '') + '</div>';
  }
  function sxRevealHTML() {
    var sc = sx.scen, S = sx.res, n = sc.issues.length;
    var cnt = { found: 0, half: 0, missed: 0 }; S.res.forEach(function (r) { cnt[r.v]++; });
    var msg = S.found === n ? 'Every issue spotted. That is exactly what the examiner is looking for.' : S.found + cnt.half >= Math.ceil(n / 2) ? 'Good eye. Read the cards for the ones you half-saw or missed: those principles come back first.' : 'This is how issue spotting is learnt. The principles you missed now come back sooner, so they stick.';
    var score = '<section class="sx-score"><div class="mx-kicker">' + esc(mxLabel(sc.module)) + ' · ' + esc(sc.title) + '</div>' +
      '<h2 class="mx-ink sx-big-score"><span id="sxScoreN">' + S.found + '</span> of ' + n + ' issues found</h2><p class="sx-lede">' + esc(msg) + '</p>' +
      '<div class="sx-tally"><span class="sx-v sx-v-found"><i class="sx-d"></i>Found ' + cnt.found + '</span><span class="sx-v sx-v-half"><i class="sx-d"></i>Half ' + cnt.half + '</span><span class="sx-v sx-v-missed"><i class="sx-d"></i>Missed ' + cnt.missed + '</span>' +
      '<span class="sx-v sx-v-alarm">False alarms ' + S.alarms.length + '</span></div>' +
      '<div class="sx-actions"><button type="button" class="mx-btn mx-go" data-sx="again">↻ Try this paper again</button><button type="button" class="mx-btn" data-sx="new">✎ New scenario</button><button type="button" class="mx-btn mx-ghost" data-sx="finish">' + (sx.opts.from === 'run' ? '◀ Back to the Run-in' : 'Done') + '</button></div></section>';
    var paper = '<article class="sx-paper sx-revealed">' + sxPaperHead(sc, true) + '<div class="sx-ps">' + sxRevealPaper(sc, S) + '</div><p class="sx-adv">' + esc(sc.advise) + '</p>' +
      '<div class="sx-key"><span><span class="sx-tr sx-kx" style="--c:var(--mx-blue)">Trigger facts</span><sup class="sx-n" style="--c:var(--mx-blue)">1</sup> numbered by issue</span><span><span class="sx-you">Your marks</span></span>' + (sc.herrings.length ? '<span><span class="sx-hr">Red herring</span><sup class="sx-n sx-nh">RH</sup></span>' : '') + '</div></article>';
    var cards = sc.issues.map(function (x, i) {
      var r = S.res[i];
      return '<li class="sx-icard" style="--c:' + SX_INK[i % SX_INK.length] + ';animation-delay:' + (180 + i * 110) + 'ms"><div class="sx-ihead"><span class="sx-inum">' + x.n + '</span><h3>' + esc(x.label) + '</h3>' +
        '<span class="sx-v sx-v-' + r.v + '"><i class="sx-d"></i>' + (r.v === 'found' ? 'Found' : r.v === 'half' ? 'Half' : 'Missed') + '</span></div>' +
        '<p class="sx-vwhy">' + esc(r.why) + '</p>' +
        '<div class="sx-trig">' + x.triggers.map(function (t) { return '<q>' + esc(t) + '</q>'; }).join('') + '</div>' +
        '<div class="sx-lbl">The principle' + (x.items.length > 1 ? 's' : '') + ' <small>verified wording</small></div>' + x.items.map(function (id) { return mx.byId[id] ? sxPrincHTML(x, mx.byId[id]) : ''; }).join('') +
        (x.apply ? '<div class="sx-lbl">Apply</div><p class="sx-ap">' + esc(x.apply) + '</p>' : '') +
        (x.conclude ? '<div class="sx-lbl">Conclude</div><p class="sx-ap sx-co">' + esc(x.conclude) + '</p>' : '') + '</li>';
    }).join('');
    var extra = '';
    if (sc.herrings.length) extra += '<section class="sx-side mx-card sx-herrings"><div class="sx-lbl">Red herrings</div><ul class="sx-hlist">' + sc.herrings.map(function (h, i) {
      return '<li><q>' + esc(h.quote) + '</q><p>' + esc(h.why) + '</p>' + (S.herrHit[i] ? '<span class="sx-gentle">You marked this one. Checking it was sensible; it just doesn\'t lead anywhere.</span>' : '<span class="sx-gentle sx-ok">You rightly left it alone.</span>') + '</li>';
    }).join('') + '</ul></section>';
    if (S.alarms.length) extra += '<section class="sx-side mx-card sx-alarms"><div class="sx-lbl">Marks that weren\'t issues</div><ul class="sx-hlist">' + S.alarms.map(function (mi) {
      var m = sx.marks[mi], names = m.ids.map(function (id) { return mx.byId[id] ? mx.byId[id].head : id; }).concat(m.other);
      return '<li><q>' + esc(sxWords(sxQuote(m), 20)) + '</q><p>' + (names.length ? 'You read this as <b>' + esc(names.join(', ')) + '</b>. ' : '') + 'The examiner didn\'t treat it as an issue. It costs no marks, only a little time.</p></li>';
    }).join('') + '</ul></section>';
    var plan = '<section class="sx-plan mx-card" id="sxPlan"><div class="sx-planhead"><div><div class="mx-kicker">Answer plan · IRAC</div><h3 class="mx-ink">What you could write from</h3></div><button type="button" class="mx-btn mx-sm" data-sx="copy">⧉ Copy plan</button></div>' +
      '<ol class="sx-irac">' + sc.issues.map(function (x, i) {
        var auth = sxAuthOf(x);
        return '<li style="--c:' + SX_INK[i % SX_INK.length] + '"><b class="sx-plt">' + x.n + '. ' + esc(x.label) + '</b>' +
          '<div><i>I</i><span>Raised by ' + x.triggers.map(function (t) { return '“' + esc(sxWords(t, 10)) + '”'; }).join('; ') + '</span></div>' +
          '<div><i>R</i><span>' + esc(sxRuleOf(x)) + (auth ? ' <small>' + esc(auth) + '</small>' : '') + '</span></div>' +
          (x.apply ? '<div><i>A</i><span>' + esc(x.apply) + '</span></div>' : '') + (x.conclude ? '<div><i>C</i><span>' + esc(x.conclude) + '</span></div>' : '') + '</li>';
      }).join('') + '</ol></section>';
    return '<div class="mx-wrap sx-reveal">' + score + '<div class="sx-rgrid"><div class="sx-col">' + paper + plan + '</div><div><ol class="sx-icards">' + cards + '</ol>' + extra + '</div></div></div>';
  }

  /* ---------- events ---------- */
  function sxClick(ev) {
    var t = ev.target, a = t.closest && t.closest('[data-sx]');
    if (!a) {
      if (sx.step === 'play') {
        var tag = t.closest && t.closest('.sx-tag'); if (tag) { sxOpenPick(+tag.getAttribute('data-mark')); return; }
        var cl = t.closest && t.closest('#sxPs .sx-cl');
        if (cl && Date.now() - sx.selAt > 350) { var sel = window.getSelection(); if (!sel || sel.isCollapsed) sxTapClause(cl); }
      }
      return;
    }
    var k = a.getAttribute('data-sx'), v = a.getAttribute('data-v');
    if (k === 'mod') { if (v !== sx.module) { sx.module = v; sx.units = []; sxDefaultUnits(); sx.err = ''; sxRender(true); } }
    else if (k === 'unit') {
      var n = +v, i = sx.units.indexOf(n);
      if (i >= 0) sx.units.splice(i, 1);
      else if (sx.units.length >= 3) { toast('Pick up to 3 units at a time.'); return; }
      else sx.units.push(n);
      sxRender(true);
    }
    else if (k === 'size') { sx.size = v; sxRender(true); }
    else if (k === 'write') { if (sx.units.length) sxStartWrite(); }
    else if (k === 'cancel') { sx.job++; sx.step = 'setup'; sxRender(); }
    else if (k === 'replay') { var sc = sx.list.filter(function (x) { return x.id === v; })[0]; if (sc) sxPlay(sxClean(JSON.parse(JSON.stringify(sc)))); }
    else if (k === 'pc') {
      var m = sx.marks[sx.pick]; if (!m) return;
      var j = m.ids.indexOf(v); if (j >= 0) m.ids.splice(j, 1); else m.ids.push(v);
      a.setAttribute('aria-pressed', j < 0); a.textContent = (j < 0 ? '✓ ' : '') + (mx.byId[v] ? mx.byId[v].head : v);
      sxRepaintKeepPick();
    }
    else if (k === 'addother') { var inp = sx.st.el.querySelector('.sx-otherin'); if (inp && inp.value.trim()) { sxAddOther(inp.value); sxPaint(); } }
    else if (k === 'unother') { var mm = sx.marks[sx.pick]; if (mm) { mm.other.splice(+v, 1); sxPaint(); } }
    else if (k === 'unmark') { if (sx.pick >= 0) { sx.marks.splice(sx.pick, 1); sx.pick = -1; sxPaint(); } }
    else if (k === 'closepick' || k === 'scrim') sxClosePick();
    else if (k === 'openmark') sxOpenPick(+v);
    else if (k === 'reveal') {
      if (sx.pick >= 0) sxClosePick();
      if (!sx.marks.length) { dialog({ title: 'Reveal with nothing marked?', message: 'You haven\'t marked any facts yet. Reveal the examiner\'s issues anyway?', buttons: [{ label: 'Keep looking', value: false }, { label: 'Reveal', value: true, style: 'btn-primary' }] }).then(function (go) { if (go) sxReveal(); }); return; }
      sxReveal();
    }
    else if (k === 'again') sxPlay(sx.scen);
    else if (k === 'new') { sx.step = 'setup'; sx.err = ''; sxRender(); }
    else if (k === 'finish') mxStageClose(SX_STAGE);
    else if (k === 'copy') copyOrShow(sxPlanText(sx.scen), 'Answer plan copied.');
    else if (k === 'peek') { if (typeof openPeek === 'function') openPeek(v); }
  }
  // Repaint the paper and the marks list while the picker (and its search box) stays exactly as it is.
  function sxRepaintKeepPick() {
    var rail = document.getElementById('sxRail'), pk = rail && rail.querySelector('.sx-pick'), sc = rail && rail.scrollTop, cs = pk && pk.querySelector('.sx-chips').scrollTop, ps = pk && pk.scrollTop;
    if (pk) pk.parentNode.removeChild(pk);
    sxPaint();
    var np = rail && rail.querySelector('.sx-pick');
    if (pk && np) { np.parentNode.replaceChild(pk, np); rail.scrollTop = sc; pk.scrollTop = ps; pk.querySelector('.sx-chips').scrollTop = cs; }
  }
  function sxInput(ev) {
    var t = ev.target;
    if (t.classList && t.classList.contains('sx-find')) {
      var q = mxNorm(t.value), words = q ? q.split(' ') : [];
      var box = t.parentNode.querySelector('.sx-chips');
      Array.prototype.forEach.call(box.querySelectorAll('.sx-pc'), function (b) { var s = b.getAttribute('data-q') || ''; b.hidden = words.length ? !words.every(function (w) { return s.indexOf(w) >= 0; }) : false; });
      Array.prototype.forEach.call(box.querySelectorAll('.sx-ug'), function (g) { g.hidden = !g.querySelector('.sx-pc:not([hidden])'); });
    }
  }
  function sxKey(ev) {
    var top = mxTopStage(); if (!sx.st || !top || top.id !== SX_STAGE) return;
    if (typeof topModal === 'function' && topModal()) return;
    var stop = function () { ev.preventDefault(); ev.stopPropagation(); };
    if (ev.key === 'Escape') {
      if (sx.step === 'play' && sx.pick >= 0) { stop(); sx.pick = -1; sxPaint(); return; }
      if (sx.step === 'write') { stop(); sx.job++; sx.step = 'setup'; sxRender(); return; }
      if (sx.step === 'reveal') { stop(); sx.step = 'setup'; sxRender(); return; }
      if (sx.step === 'play') {
        stop();
        if (!sx.marks.length) { sx.step = 'setup'; sxRender(); return; }
        dialog({ title: 'Leave this paper?', message: 'Your marks on this paper will be lost. The scenario itself is saved, so you can play it again.', buttons: [{ label: 'Stay', value: false }, { label: 'Leave', value: true, style: 'btn-danger' }] })
          .then(function (go) { if (go && sx.st) { sx.step = 'setup'; sxRender(); } });
      }
      return;
    }
    if (ev.key === 'Enter' && sx.step === 'play' && sx.pick >= 0) {
      var t = ev.target;
      if (t && t.classList && t.classList.contains('sx-otherin') && t.value.trim()) { stop(); sxAddOther(t.value); t.value = ''; sxPaint(); return; }
      if (t && t.tagName === 'BUTTON' && t.closest('.sx-pick') && t.getAttribute('data-sx') !== 'closepick') return;   // Enter presses that button
      stop(); sxClosePick();
    }
  }
  function bindSpot() {
    if (!sxOn()) return;
    document.addEventListener('keydown', sxKey, true);
    if (window.__mxTest) window.__sx = { open: openSpot, sx: sx, clauses: sxClauses, score: sxScore, plan: sxPlanText };
  }

  /* ---------- look ---------- */
  function sxCssOnce() {
    mxBaseCss();
    mxCss('sxCss', [
      '.sx-busyline{padding:40px 0;color:var(--muted);font-weight:600}',
      '.sx-note{border:2px solid var(--ink);border-radius:12px;padding:14px 16px;background:var(--surface);line-height:1.5;margin:14px 0}',
      '.sx-note.sx-err{border-color:var(--mx-orange);background:color-mix(in srgb,var(--mx-orange) 8%,var(--surface))}',
      '.sx-hero{padding:8px 0 2px}.sx-h1{font-size:48px;line-height:1;margin:8px 0 10px}',
      '.sx-lede{color:var(--ink-2);max-width:66ch;font-size:15.5px;line-height:1.55;margin:0}',
      '.sx-grid{display:grid;grid-template-columns:minmax(0,1.45fr) minmax(0,1fr);gap:22px;margin-top:20px;align-items:start}',
      '.sx-sec{padding:18px 20px 20px;margin-bottom:18px}',
      '.sx-step{display:flex;align-items:center;gap:9px;font:800 13px/1.2 var(--sans);letter-spacing:.08em;text-transform:uppercase;margin:20px 0 10px;flex-wrap:wrap}',
      '.sx-step:first-child{margin-top:0}.sx-step small{font-weight:600;letter-spacing:0;text-transform:none;color:var(--muted);font-size:12.5px}',
      '.sx-step>span{display:inline-grid;place-items:center;width:24px;height:24px;border-radius:50%;background:var(--ink);color:var(--paper);font-size:12px;letter-spacing:0}',
      '.sx-tabs{display:flex;gap:8px;flex-wrap:wrap}',
      '.sx-tab{font:700 14px/1 var(--sans);padding:10px 16px;min-height:42px;border-radius:999px;border:2px solid var(--line-2);background:var(--surface);color:var(--ink);cursor:pointer}',
      '.sx-tab small{font-weight:600;color:var(--muted);margin-left:4px}',
      '.sx-tab[aria-selected="true"]{border-color:var(--mc);background:var(--mc);color:#fff;box-shadow:3px 3px 0 color-mix(in srgb,var(--mx-orange) 60%,transparent)}.sx-tab[aria-selected="true"] small{color:rgba(255,255,255,.85)}',
      '.sx-units{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:10px}',
      '.sx-unit{position:relative;text-align:left;display:flex;flex-direction:column;gap:6px;border:2px solid var(--line-2);border-radius:12px;padding:12px 40px 12px 13px;background:var(--surface);color:var(--ink);cursor:pointer;min-height:96px;font:inherit;transition:border-color .12s,box-shadow .12s,transform .08s}',
      '.sx-unit:hover{border-color:var(--ink)}',
      '.sx-unit[aria-pressed="true"]{border-color:var(--mx-blue);box-shadow:4px 4px 0 color-mix(in srgb,var(--mx-blue) 35%,transparent);transform:translate(-1px,-1px)}',
      '.sx-tick{position:absolute;top:10px;right:10px;width:22px;height:22px;border-radius:50%;border:2px solid var(--line-2);display:grid;place-items:center;font:800 12px var(--sans);color:#fff}',
      '.sx-unit[aria-pressed="true"] .sx-tick{background:var(--mx-blue);border-color:var(--mx-blue)}',
      '.sx-ut{font-family:var(--serif);font-weight:700;font-size:16.5px;line-height:1.2}',
      '.sx-ubar{height:6px;margin-top:auto}.sx-ur{font:600 11.5px/1.2 var(--sans);color:var(--muted)}',
      '.sx-sizes{display:grid;grid-template-columns:1fr 1fr;gap:10px}',
      '.sx-size{text-align:left;display:flex;flex-direction:column;gap:3px;border:2px solid var(--line-2);border-radius:12px;padding:12px 14px;background:var(--surface);color:var(--ink);cursor:pointer;font:inherit;min-height:72px}',
      '.sx-size b{font-family:var(--serif);font-size:18px}.sx-size span{font-size:13px;color:var(--ink-2)}.sx-size small{font:700 11px var(--sans);color:var(--muted);letter-spacing:.06em;text-transform:uppercase}',
      '.sx-size[aria-pressed="true"]{border-color:var(--mx-orange);box-shadow:4px 4px 0 color-mix(in srgb,var(--mx-orange) 40%,transparent)}',
      '.sx-go{display:flex;align-items:center;gap:14px;margin-top:22px;flex-wrap:wrap}.sx-big{font-size:16px;min-height:50px;padding:12px 22px}',
      '.sx-fine{font-size:12.5px;color:var(--muted);line-height:1.45;max-width:46ch}',
      '.sx-step-plain{margin-top:0}',
      '.sx-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column}',
      '.sx-list li{display:flex;align-items:center;gap:10px;padding:10px 0;border-top:1.5px dashed var(--line-2)}.sx-list li:first-child{border-top:0}',
      '.sx-li-main{flex:1;min-width:0;display:flex;flex-direction:column;gap:3px}.sx-li-main b{font-family:var(--serif);font-size:15.5px}.sx-li-main span{font-size:12px;color:var(--muted)}',
      '.sx-empty{color:var(--muted);font-size:13.5px;line-height:1.5;margin:0}',
      '.sx-how{padding:4px 4px}.sx-how ol{margin:8px 0 0;padding-left:20px;line-height:1.6;font-size:13.5px;color:var(--ink-2)}',
      /* writing */
      '.sx-writing{display:grid;grid-template-columns:minmax(0,360px) minmax(0,1fr);gap:48px;align-items:center;min-height:68vh}',
      '.sx-wpaper{position:relative;aspect-ratio:1/1.3;background:var(--surface);border:1px solid var(--line-2);box-shadow:8px 8px 0 color-mix(in srgb,var(--mx-blue) 22%,transparent);overflow:hidden;transform:rotate(-1.2deg)}',
      '.sx-wlines{padding:34px 30px;display:flex;flex-direction:column;gap:15px}',
      '.sx-wlines i{display:block;height:9px;border-radius:5px;width:0;background:color-mix(in srgb,var(--ink) 16%,transparent);animation:sxLine 2.4s ease-in-out var(--d) infinite}',
      '.sx-wlines i:nth-child(3){background:color-mix(in srgb,var(--mx-orange) 45%,transparent)}.sx-wlines i:nth-child(7){background:color-mix(in srgb,var(--mx-blue) 40%,transparent)}',
      '@keyframes sxLine{0%{width:0}45%,85%{width:var(--w)}100%{width:var(--w);opacity:.35}}',
      '.sx-pen{position:absolute;right:26px;bottom:30px;width:12px;height:60px;border-radius:3px 3px 6px 6px;background:var(--mx-orange);transform:rotate(28deg);box-shadow:2px 2px 0 var(--ink);animation:sxPen 1.2s ease-in-out infinite alternate}',
      '@keyframes sxPen{to{transform:rotate(22deg) translate(-8px,-4px)}}',
      '.sx-h2{font-size:36px;margin:8px 0 4px}',
      '.sx-phases{list-style:none;padding:0;margin:18px 0;display:flex;flex-direction:column;gap:10px}',
      '.sx-phases li{display:flex;gap:10px;align-items:center;color:var(--muted);font-weight:600;font-size:14.5px}.sx-phases li.now{color:var(--ink)}.sx-phases li.done{color:var(--ink-2)}',
      '.sx-pdot{width:24px;height:24px;border-radius:50%;border:2px solid var(--line-2);display:grid;place-items:center;flex:none;font-size:12px;color:#fff}',
      '.sx-phases li.done .sx-pdot{background:var(--mx-blue);border-color:var(--mx-blue)}.sx-phases li.now .sx-pdot{border-color:transparent;color:var(--mx-orange)}',
      '.sx-tip{border-left:4px solid var(--mx-orange);padding:8px 12px;margin:0 0 18px;display:flex;flex-direction:column;gap:3px;font-size:14px;line-height:1.45;max-width:52ch}.sx-tip b{font:800 11px var(--sans);letter-spacing:.1em;text-transform:uppercase;color:var(--muted)}',
      /* the paper */
      '.sx-play{display:grid;grid-template-columns:minmax(0,1fr) 330px;gap:28px;align-items:start}',
      '.sx-paper{background:var(--surface);color:var(--ink);border:1px solid var(--line-2);box-shadow:0 1px 0 var(--line-2),0 24px 50px -30px rgba(0,0,0,.45);padding:0 0 34px;font-family:var(--serif);max-width:800px;margin:0 auto;position:relative}',
      '.sx-band{height:12px;background:var(--mx-blue);box-shadow:0 4px 0 color-mix(in srgb,var(--mx-orange) 85%,transparent)}',
      '.sx-ph{display:flex;justify-content:space-between;align-items:flex-end;gap:18px;padding:22px 60px 12px;border-bottom:3px double var(--ink);font-family:var(--sans)}',
      '.sx-inst{font:800 12px/1.2 var(--sans);letter-spacing:.16em;text-transform:uppercase}.sx-units-l{font-size:12.5px;color:var(--muted);margin-top:4px;line-height:1.35}',
      '.sx-ph-r{text-align:right;font-size:11px;letter-spacing:.1em;text-transform:uppercase;color:var(--muted);line-height:1.5;flex:none}.sx-ph-r b{color:var(--mx-orange)}',
      '.sx-qt{padding:24px 60px 8px}.sx-qn{font:800 12px var(--sans);letter-spacing:.14em;text-transform:uppercase;color:var(--mx-blue)}',
      '.sx-title{font-size:25px;line-height:1.2;margin:6px 0 8px;font-weight:700}.sx-rubric{margin:0;font-style:italic;color:var(--ink-2);font-size:15px}',
      '.sx-ps{padding:10px 60px 0}',
      '.sx-para{display:grid;grid-template-columns:30px minmax(0,1fr);margin:0 0 14px;font-size:17.5px;line-height:1.9;text-align:left}',
      '.sx-pn{font:700 13px/1 var(--sans);color:var(--muted);padding-top:9px}',
      '.sx-adv{margin:18px 60px 0 90px;font-weight:700;font-style:italic;font-size:18px}',
      '.sx-end{text-align:center;font:700 10.5px var(--sans);letter-spacing:.32em;text-transform:uppercase;color:var(--muted);margin-top:26px}',
      '.sx-end::before,.sx-end::after{content:"";display:inline-block;width:40px;height:1px;background:var(--line-2);vertical-align:middle;margin:0 12px}',
      '#sxPs .sx-cl{cursor:pointer;border-radius:3px;transition:background-color .12s}',
      '@media (hover:hover){#sxPs .sx-cl:hover{background-color:color-mix(in srgb,var(--mx-orange) 9%,transparent)}}',
      '@media (pointer:coarse){#sxPs{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}}',
      '#sxPs ::selection{background:color-mix(in srgb,var(--mx-orange) 35%,transparent)}',
      '.sx-m{background-image:linear-gradient(100deg,color-mix(in srgb,var(--mx-orange) 18%,transparent) 0,color-mix(in srgb,var(--mx-orange) 46%,transparent) 6%,color-mix(in srgb,var(--mx-orange) 40%,transparent) 94%,color-mix(in srgb,var(--mx-orange) 14%,transparent) 100%);',
      '  background-repeat:no-repeat;background-size:100% 78%;background-position:0 60%;-webkit-box-decoration-break:clone;box-decoration-break:clone;border-radius:.25em .45em .3em .5em}',
      '.sx-m.sx-act{background-image:linear-gradient(100deg,color-mix(in srgb,var(--mx-orange) 40%,transparent),color-mix(in srgb,var(--mx-orange) 62%,transparent));box-shadow:inset 0 -2px 0 var(--mx-orange)}',
      '.sx-m.sx-new{animation:sxSwipe .22s ease-out both}@keyframes sxSwipe{from{background-size:0 78%}to{background-size:100% 78%}}',
      '.sx-tag{display:inline-grid;place-items:center;min-width:17px;height:17px;padding:0 4px;margin:0 2px 0 1px;border-radius:9px;background:var(--surface);border:1.5px solid var(--mx-orange);color:var(--mx-orange);font:800 10px/1 var(--sans);cursor:pointer;vertical-align:super}',
      '.sx-tag.ok{background:var(--mx-orange);color:#fff}',
      /* rail + picker */
      '.sx-rail{position:sticky;top:12px;display:flex;flex-direction:column;gap:14px;max-height:calc(100vh - 100px);overflow:auto;padding:2px 8px 10px 2px}',
      '.sx-railtop{display:flex;flex-direction:column;gap:10px;border:2px solid var(--ink);border-radius:var(--mx-r);padding:14px;background:var(--surface)}',
      '.sx-count{font-family:var(--serif);font-size:16px}.sx-count b{font-size:34px;color:var(--mx-orange);line-height:1}',
      '.sx-railtop .mx-btn{justify-content:center;min-height:46px}',
      '.sx-help{font-size:13.5px;line-height:1.5;color:var(--ink-2);padding:2px 4px}.sx-help p{margin:6px 0 0}',
      '.sx-hl{background:color-mix(in srgb,var(--mx-orange) 40%,transparent);padding:0 3px;border-radius:3px}',
      '.sx-pick{border:2px solid var(--ink);border-radius:var(--mx-r);background:var(--surface);padding:14px;display:flex;flex-direction:column;gap:10px;box-shadow:5px 5px 0 color-mix(in srgb,var(--mx-orange) 35%,transparent);animation:sxPop .16s ease-out both}',
      '@keyframes sxPop{from{opacity:0;transform:translateY(6px)}}',
      '.sx-grab{display:none}',
      '.sx-pq{font-family:var(--serif);font-style:italic;font-size:15px;line-height:1.45;border-left:4px solid var(--mx-orange);padding:2px 0 2px 10px}',
      '.sx-pt{font:800 15px/1.2 var(--sans)}',
      '.sx-find,.sx-otherin{font:15px var(--sans);padding:10px 12px;border:2px solid var(--line-2);border-radius:10px;background:var(--paper);color:var(--ink);min-height:42px;width:100%;box-sizing:border-box}',
      '.sx-find:focus,.sx-otherin:focus{outline:none;border-color:var(--mx-blue)}',
      '.sx-chips{display:flex;flex-direction:column;gap:10px;max-height:300px;overflow:auto;padding-right:2px}',
      '.sx-ugt{font:700 11px var(--sans);letter-spacing:.08em;text-transform:uppercase;color:var(--muted);margin-bottom:2px}',
      '.sx-ug{display:flex;flex-wrap:wrap;gap:6px}.sx-ug .sx-ugt{flex-basis:100%}.sx-ug[hidden],.sx-pc[hidden]{display:none}',
      '.sx-pc{font:600 13.5px/1.2 var(--sans);text-align:left;padding:8px 12px;min-height:38px;border-radius:999px;border:1.5px solid var(--line-2);background:var(--surface);color:var(--ink);cursor:pointer}',
      '.sx-pc:hover{border-color:var(--ink)}.sx-pc[aria-pressed="true"]{background:var(--mx-blue);border-color:var(--mx-blue);color:#fff}',
      '.sx-pc.sx-oth[aria-pressed="true"]{background:var(--mx-orange);border-color:var(--mx-orange)}',
      '.sx-others{display:flex;flex-wrap:wrap;gap:6px}',
      '.sx-other{display:flex;gap:8px}.sx-other .mx-btn{flex:none}',
      '.sx-pact{display:flex;align-items:center;gap:8px}.sx-pact .mx-sp{flex:1}',
      '.sx-pact kbd{font:700 11px var(--sans);opacity:.8;border:1px solid rgba(255,255,255,.6);border-radius:4px;padding:1px 4px}',
      '.sx-scrim{display:none}@media (pointer:coarse){.sx-pact kbd{display:none}}',
      '.sx-marks{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px}',
      '.sx-marks button{width:100%;text-align:left;display:flex;flex-direction:column;gap:5px;background:var(--surface);border:1.5px solid var(--line-2);border-radius:10px;padding:9px 11px;cursor:pointer;color:var(--ink);font:inherit}',
      '.sx-marks button[aria-current="true"]{border-color:var(--mx-orange)}',
      '.sx-marks q{font-family:var(--serif);font-size:14px;line-height:1.35}',
      '.sx-marks span{display:flex;flex-wrap:wrap;gap:4px}.sx-marks em{font:700 11px/1.2 var(--sans);font-style:normal;background:color-mix(in srgb,var(--mx-blue) 12%,transparent);color:var(--mx-blue);padding:3px 7px;border-radius:99px}',
      '.sx-marks em.sx-none{background:transparent;color:var(--muted);padding-left:0}',
      /* reveal */
      '.sx-score{padding:6px 0 18px}.sx-big-score{font-size:52px;line-height:1;margin:8px 0 10px}.sx-big-score span{color:var(--mx-orange)}',
      '.sx-tally{display:flex;flex-wrap:wrap;gap:8px;margin:14px 0}',
      '.sx-v{display:inline-flex;align-items:center;gap:5px;font:800 12px/1 var(--sans);padding:6px 10px;border-radius:999px;letter-spacing:.02em;white-space:nowrap}',
      '.sx-v-found{background:var(--mx-blue);color:#fff}',
      '.sx-v-half{background:color-mix(in srgb,var(--mx-blue) 13%,var(--surface));color:var(--mx-blue);box-shadow:inset 0 0 0 1.5px var(--mx-blue);border:0;outline:1.5px dotted var(--mx-blue);outline-offset:2px}',
      '.sx-v-missed{background:var(--surface);color:var(--mx-orange);box-shadow:inset 0 0 0 2px var(--mx-orange)}',
      '.sx-v-alarm{background:var(--surface);color:var(--muted);box-shadow:inset 0 0 0 1.5px var(--line-2)}',
      '.sx-actions{display:flex;gap:10px;flex-wrap:wrap}',
      '.sx-rgrid{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:26px;align-items:start}',
      '.sx-tr{background-color:color-mix(in srgb,var(--c) 22%,transparent);box-shadow:inset 0 -2.5px 0 var(--c);-webkit-box-decoration-break:clone;box-decoration-break:clone;border-radius:2px;animation:sxBloom .25s ease-out both}',
      '@keyframes sxBloom{from{background-color:transparent;box-shadow:inset 0 0 0 var(--c)}}',
      '.sx-you{text-decoration:underline wavy var(--mx-orange) 1.5px;text-underline-offset:5px}',
      '.sx-hr{text-decoration:underline dashed var(--muted) 1.5px;text-underline-offset:5px}',
      '.sx-n{display:inline-grid;place-items:center;min-width:18px;height:18px;padding:0 3px;border-radius:9px;background:var(--c);color:#fff;font:800 10.5px/1 var(--sans);margin:0 2px;vertical-align:super;font-style:normal}',
      '.sx-n.sx-nh{background:var(--muted)}',
      '.sx-key{display:flex;flex-wrap:wrap;gap:14px;padding:16px 60px 0;font:600 12px var(--sans);color:var(--muted)}',
      '.sx-key>span{white-space:nowrap}.sx-key .sx-kx{animation:none;padding:0 2px}',
      '.sx-d{display:inline-block;width:9px;height:9px;border-radius:50%;border:1.5px solid currentColor;box-sizing:border-box;margin-right:1px}',
      '.sx-v-found .sx-d{background:currentColor}.sx-v-half .sx-d{background:linear-gradient(90deg,currentColor 50%,transparent 50%)}',
      '.sx-icards{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:14px}',
      '.sx-icard{background:var(--surface);border:2px solid var(--ink);border-left:8px solid var(--c);border-radius:var(--mx-r);padding:14px 16px;box-shadow:5px 5px 0 color-mix(in srgb,var(--c) 30%,transparent);animation:sxSlide .22s ease-out both}',
      '@keyframes sxSlide{from{opacity:0;transform:translateY(12px)}}',
      '.sx-ihead{display:flex;align-items:center;gap:10px}.sx-ihead h3{flex:1;margin:0;font-size:18px;line-height:1.25}',
      '.sx-inum{display:grid;place-items:center;width:30px;height:30px;border-radius:50%;background:var(--c);color:#fff;font:800 14px var(--sans);flex:none}',
      '.sx-vwhy{margin:8px 0 0;font-size:13.5px;color:var(--ink-2)}',
      '.sx-trig{display:flex;flex-direction:column;gap:5px;margin:10px 0 2px}.sx-trig q{font-family:var(--serif);font-style:italic;font-size:14.5px;line-height:1.4;border-left:3px solid var(--c);padding-left:9px}',
      '.sx-lbl{font:800 11px/1.2 var(--sans);letter-spacing:.12em;text-transform:uppercase;color:var(--muted);margin:12px 0 5px}.sx-lbl small{letter-spacing:0;text-transform:none;font-weight:600;color:var(--mx-blue);margin-left:4px}',
      '.sx-princ{border:1.5px solid var(--line-2);border-radius:10px;padding:9px 11px;margin-bottom:6px;background:color-mix(in srgb,var(--c) 5%,var(--surface))}',
      '.sx-ph2{font-family:var(--serif);font-weight:700;font-size:15.5px;display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap}',
      '.sx-when{font:700 11px var(--sans);color:var(--muted);white-space:nowrap}',
      '.sx-def{margin:4px 0 0;font-size:14.5px;line-height:1.5}.sx-auth{font-size:12.5px;color:var(--muted);margin-top:4px;font-style:italic}',
      '.sx-elh{font:800 10.5px var(--sans);letter-spacing:.1em;text-transform:uppercase;color:var(--muted);margin:9px 0 5px}',
      '.sx-els{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:5px}',
      '.sx-el{display:grid;grid-template-columns:22px minmax(0,1fr);gap:7px;font-size:13.5px;line-height:1.45}',
      '.sx-elm{display:grid;place-items:center;width:20px;height:20px;border-radius:50%;font:800 11px var(--sans);box-shadow:inset 0 0 0 1.5px var(--line-2);color:var(--muted)}',
      '.sx-el-yes .sx-elm{background:var(--mx-blue);color:#fff;box-shadow:none}.sx-el-no .sx-elm{background:var(--mx-orange);color:#fff;box-shadow:none}.sx-el-no>span:last-child{font-weight:700}',
      '.sx-el-unclear .sx-elm{box-shadow:inset 0 0 0 2px var(--mx-orange);color:var(--mx-orange)}',
      '.sx-muddle{margin-top:8px;font-size:13px;line-height:1.45;padding:7px 9px;border-radius:8px;background:color-mix(in srgb,var(--mx-orange) 9%,transparent)}.sx-muddle b{font:800 10.5px var(--sans);letter-spacing:.08em;text-transform:uppercase;color:var(--mx-orange);margin-right:4px}',
      '.sx-src{font-size:12px;color:var(--muted);margin-top:6px}.sx-src a{color:var(--mx-blue)}',
      '.sx-cards{font-size:12px;color:var(--muted);margin-top:6px;display:flex;flex-wrap:wrap;gap:5px;align-items:center}',
      '.sx-card-l{font:600 12px var(--sans);border:1.5px solid var(--line-2);background:var(--surface);color:var(--ink);border-radius:99px;padding:4px 9px;cursor:pointer}',
      '.sx-ap{margin:0;font-size:14.5px;line-height:1.55}.sx-co{font-weight:600}',
      '.sx-side{padding:14px 16px;margin-top:16px}',
      '.sx-hlist{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:12px}',
      '.sx-hlist q{font-family:var(--serif);font-style:italic;font-size:14.5px}.sx-hlist p{margin:4px 0 0;font-size:14px;line-height:1.5}',
      '.sx-gentle{display:block;font-size:12.5px;color:var(--mx-orange);margin-top:4px;font-weight:600}.sx-gentle.sx-ok{color:var(--mx-blue)}',
      '.sx-plan{padding:16px 18px;margin-top:22px}.sx-planhead{display:flex;justify-content:space-between;align-items:flex-start;gap:10px}.sx-planhead h3{margin:4px 0 0;font-size:22px}',
      '.sx-irac{list-style:none;margin:14px 0 0;padding:0;display:flex;flex-direction:column;gap:14px}',
      '.sx-irac li{border-left:4px solid var(--c);padding-left:12px;display:flex;flex-direction:column;gap:4px}',
      '.sx-plt{font-family:var(--serif);font-size:16px}',
      '.sx-irac div{display:grid;grid-template-columns:22px minmax(0,1fr);gap:6px;font-size:14px;line-height:1.5}',
      '.sx-irac i{font:800 12px/1.6 var(--sans);font-style:normal;color:var(--c)}.sx-irac small{color:var(--muted);font-style:italic}',
      '@media (prefers-reduced-motion: reduce){.sx-m.sx-new,.sx-tr,.sx-icard,.sx-pick,.sx-wlines i,.sx-pen{animation:none!important}.sx-wlines i{width:var(--w)}}',
      /* tablets and phones */
      '@media (max-width:980px){.sx-grid,.sx-rgrid{grid-template-columns:minmax(0,1fr)}.sx-writing{grid-template-columns:minmax(0,1fr);gap:24px;min-height:0}.sx-wpaper{width:220px;margin:10px auto 0}}',
      '@media (max-width:899px){',
      '  .sx-play{grid-template-columns:minmax(0,1fr);gap:0;padding-bottom:110px}',
      '  .sx-rail{position:static;max-height:none;overflow:visible;padding:16px 0 0}',
      '  .sx-railtop{position:fixed;left:10px;right:10px;bottom:calc(10px + env(safe-area-inset-bottom,0px));z-index:5;flex-direction:row;align-items:center;justify-content:space-between;padding:8px 8px 8px 14px;box-shadow:0 8px 24px -8px rgba(0,0,0,.35)}',
      '  .sx-count b{font-size:26px}.sx-railtop .mx-btn{min-height:46px}',
      '  .sx-scrim{display:block;position:fixed;inset:0;background:rgba(10,12,16,.38);z-index:6}',
      '  .sx-pick{position:fixed;left:0;right:0;bottom:0;z-index:7;max-height:78vh;overflow:auto;border-radius:18px 18px 0 0;border-width:2px 0 0;padding:10px 16px 0;box-shadow:0 -10px 30px -10px rgba(0,0,0,.4);animation:sxSheet .2s ease-out both}',
      '  @keyframes sxSheet{from{transform:translateY(40px);opacity:.4}}',
      '  .sx-grab{display:block;width:44px;height:5px;border-radius:3px;background:var(--line-2);margin:0 auto 2px}',
      '  .sx-chips{max-height:none;overflow:visible}.sx-pc{min-height:44px;font-size:14.5px;padding:10px 14px}',
      '  .sx-pact{position:sticky;bottom:0;background:var(--surface);padding:10px 0 calc(12px + env(safe-area-inset-bottom,0px));border-top:1.5px solid var(--line-2)}.sx-pact .mx-btn{min-height:46px}',
      '}',
      '@media (max-width:640px){',
      '  .sx-h1{font-size:38px}.sx-big-score{font-size:38px}.sx-sizes{grid-template-columns:1fr}.sx-units{grid-template-columns:minmax(0,1fr)}',
      '  .sx-paper{border-left:0;border-right:0;margin:0 -12px}',
      '  .sx-ph{padding:16px 18px 10px}.sx-qt{padding:18px 18px 6px}.sx-ps{padding:8px 18px 0}.sx-title{font-size:21px}',
      '  .sx-para{grid-template-columns:20px minmax(0,1fr);font-size:16.5px;line-height:1.95}.sx-pn{padding-top:8px;font-size:12px}',
      '  .sx-adv{margin:14px 18px 0 38px;font-size:16.5px}.sx-key{padding:14px 18px 0}',
      '  .sx-ph-r{display:none}.sx-sec{padding:14px 14px 16px}.sx-go .mx-btn{width:100%;justify-content:center}',
      '  .sx-icard{padding:12px 13px}.sx-plan{padding:14px}.sx-actions .mx-btn{flex:1 1 auto;justify-content:center}',
      '}'
    ].join('\n'));
  }
