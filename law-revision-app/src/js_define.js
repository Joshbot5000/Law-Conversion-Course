  /* ------------------------------------------------------------------
     U19. DEFINE IT — the principle-by-principle recall drill on the mastery core (owner, 24 Dec: "learn everything 100%
          effectively … never forget things ever again"). MAIN edition only (`mxOn`). Prefix `df`.
          Every card asks FIRST, then shows the verified wording (retrieval practice); each grade goes to `mxGrade(id, g,
          'drill')` and the core decides when it comes back (spacing, never after the exam). The setup's main option is
          TODAY'S SET (`mxDayPlan`: a fixed size for the day, most at risk first — never a raw due count; owner: the old
          Review piled up to "140 things to review in one day"). Modes:
          · Define it — the headword; say or type the definition → reveal the verified definition + authorities → grade.
            Typed + Claude: "DEFINE IT MARK" (only the headword, definition, elements, authorities and the answer are sent)
            → {verdict, got, missing, wrong, tip} → `dfMarkClean` drops any line naming an "X v Y" case or a section that is
            not in that material → suggested grade (knew Good, partly Hard, missed Again); the owner can always pick another.
          · Elements — items with a verified breakdown (`item.x.steps`): recall the elements in order → numbered checklist.
          · Name it — the definition with the headword's own words masked; type the headword (local fuzzy check).
          · Who said it? — items with authorities only; name a case or statute (local fuzzy check, surname level).
          · Mixed — mostly Define it / Elements, with a Name it / Who said it every fourth card (default for runs).
          On reveal, an item with `x` also shows "Nail it down" (plain words, elements, don't muddle, example, sources).
          An "Again" comes back later in the same session (after 3-5 other cards). Session report: graded, right, time,
          band moves (`mxBand` before vs after), the session's principles in their new band, next due, streak.
          opts {module, unit, ids, n, mode, from:'run', onDone} → onDone({kind:'define', graded, right, ms, ids, missed}) once.
     ------------------------------------------------------------------ */
  var DF_MODES = [
    { id: 'define', label: 'Define it', icon: 'Aa', sub: 'See the word. Say the definition.' },
    { id: 'elements', label: 'Elements', icon: '1·2·3', sub: 'List the elements, in order, for the tricky ones.' },
    { id: 'name', label: 'Name it', icon: '?', sub: 'See the definition. Name the principle.' },
    { id: 'who', label: 'Who said it?', icon: '§', sub: 'Name the case or statute behind it.' },
    { id: 'mixed', label: 'Mixed', icon: '✦', sub: 'All of these, shuffled the way the exam will.' }
  ];
  var DF_GRADES = [{ g: 1, label: 'Again' }, { g: 2, label: 'Hard' }, { g: 3, label: 'Good' }, { g: 4, label: 'Easy' }];
  var DF_BAND = { 'new': 'New', weak: 'Weak', shaky: 'Shaky', solid: 'Solid' };
  var DF_BAND_SAY = { 'new': 'Not seen yet', weak: 'Weak on exam day', shaky: 'Shaky on exam day', solid: 'Solid for exam day' };
  var DF_RANK = { 'new': 0, weak: 1, shaky: 2, solid: 3 };
  var DF_VERDICT = { knew: 3, partly: 2, missed: 1 };
  var DF_CARD_MS = 3 * 60 * 1000;      // most time one card can add to the day's total (walked away = not counted)
  var DF_STOP = { the: 1, a: 1, an: 1, of: 1, to: 1, 'in': 1, on: 1, and: 1, or: 1, 'for': 1, by: 1, is: 1, be: 1, as: 1, at: 1, 'with': 1, from: 1, its: 1, it: 1, that: 1, no: 1, not: 1, into: 1 };
  var DF_ASTOP = { v: 1, r: 1, re: 1, ltd: 1, plc: 1, co: 1, and: 1, the: 1, of: 1, ex: 1, parte: 1, llp: 1, inc: 1, uk: 1, s: 1, ss: 1, section: 1, sch: 1, para: 1, art: 1, act: 1, reg: 1, regs: 1, on: 1, 'in': 1, 'for': 1, a: 1, an: 1, ors: 1, others: 1, anor: 1, another: 1, council: 1, borough: 1, city: 1, district: 1, county: 1, london: 1 };
  var df = null;

  /* ---------- small helpers ---------- */
  function dfWords(s) { return String(s || '').toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean); }
  function dfKeyWords(s) { return dfWords(s).filter(function (w) { return w.length >= 2 && !DF_STOP[w]; }); }
  function dfStem(w) { return w.length > 4 ? w.replace(/(ing|ed|es|s)$/, '') : w; }
  // Edit distance where swapping two neighbouring letters is one typo ("purpel" for "purple").
  function dfLev(a, b) {
    var m = [], i, j;
    for (i = 0; i <= a.length; i++) m[i] = [i];
    for (j = 0; j <= b.length; j++) m[0][j] = j;
    for (i = 1; i <= a.length; i++) for (j = 1; j <= b.length; j++) {
      m[i][j] = Math.min(m[i - 1][j] + 1, m[i][j - 1] + 1, m[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) m[i][j] = Math.min(m[i][j], m[i - 2][j - 2] + 1);
    }
    return m[a.length][b.length];
  }
  function dfWordOk(g, a) {
    if (g === a) return true;
    var sg = dfStem(g), sa = dfStem(a);
    if (sa.length >= 3 && sg === sa) return true;
    return a.length >= 6 && dfLev(g, a) <= (a.length >= 10 ? 2 : 1);
  }
  function dfAuths(it) { return String(it && it.auth || '').split(/;\s*/).map(function (s) { return s.trim(); }).filter(Boolean); }
  function dfSteps(it) { return it && it.x && it.x.steps && it.x.steps.length >= 2 ? it.x.steps : null; }
  function dfIsCase(a) { return / v\.? /.test(a) || /^Re /.test(a) || /^R \(/.test(a); }
  function dfCanName(it) { return dfKeyWords(it.head).length > 0 && it.def && it.def.length > 8; }
  function dfClip(s, n) { s = String(s || '').replace(/\s+/g, ' ').trim(); var w = s.split(' '); return w.length > n ? w.slice(0, n).join(' ') + '…' : s; }
  function dfMs(ms) { var s = Math.round((ms || 0) / 1000); return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }
  function dfFine() { return !window.matchMedia || window.matchMedia('(pointer: fine)').matches; }
  function dfReduced() { return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; }
  function dfClaude() { return !!(claudeCaps.sample && claudeCaps.sample.json); }
  function dfAcc(module) { return MX_MOD_COLOR[module] || 'var(--mx-blue)'; }
  function dfModeOf(id) { return DF_MODES.filter(function (m) { return m.id === id; })[0] || DF_MODES[0]; }

  // When a grade would bring the principle back, in plain words.
  function dfWhen(due, now, module) {
    var ms = due - now;
    if (ms < 50 * 60 * 1000) return 'in ' + Math.max(1, Math.round(ms / 60000)) + ' min';
    var d0 = new Date(now); d0.setHours(0, 0, 0, 0);
    var d1 = new Date(due); d1.setHours(0, 0, 0, 0);
    var days = Math.round((d1.getTime() - d0.getTime()) / DAY), ex = mxExamAt(module);
    if (ex && days >= 1) { var e = new Date(ex); e.setHours(0, 0, 0, 0); if (Math.round((e.getTime() - d1.getTime()) / DAY) === 1) return 'the day before your exam'; }
    if (days <= 0) return 'in ' + Math.max(1, Math.round(ms / 3600000)) + ' h';
    if (days === 1) return 'tomorrow';
    if (days < 30) return 'in ' + days + ' days';
    if (days < 63) return 'in ' + Math.round(days / 7) + ' weeks';
    return 'in ' + Math.round(days / 30.4) + ' months';
  }
  function dfPreview(it, g) { var now = Date.now(); return dfWhen(mxSchedule(mxMemOf(it), g, now, it.module)[3], now, it.module); }

  /* ---------- local checkers (no Claude) ---------- */
  // Name it: right if the whole headword matches (small typos allowed) or every key word is there.
  function dfNameCheck(given, head) {
    var gw = dfWords(given), keys = dfKeyWords(head);
    if (!gw.length) return { v: 'missed', hit: 0, of: keys.length };
    var whole = gw.join(' '), target = dfWords(head).join(' ');
    if (whole === target || (target.length >= 6 && dfLev(whole, target) <= Math.max(1, Math.floor(target.length / 8)))) return { v: 'knew', hit: keys.length, of: keys.length };
    var hit = keys.filter(function (k) { return gw.some(function (g) { return dfWordOk(g, k); }); }).length;
    return { v: keys.length && hit === keys.length ? 'knew' : hit > 0 && hit * 2 >= keys.length ? 'partly' : 'missed', hit: hit, of: keys.length };
  }
  function dfAuthKeys(a) { return dfWords(mxNorm(a)).filter(function (w) { return w.length >= 3 && !DF_ASTOP[w] && !/^\d+$/.test(w); }); }
  // Which authorities (across every list) use a word — a surname that names only one of them counts as right.
  function dfAuthIndex() {
    if (df && df.aidx && df.aidx.n === mx.items.length) return df.aidx.m;
    var m = {};
    mx.items.forEach(function (it) {
      dfAuths(it).forEach(function (a) { var k = mxNorm(a); dfAuthKeys(a).forEach(function (w) { (m[w] = m[w] || {})[k] = 1; }); });
    });
    if (df) df.aidx = { n: mx.items.length, m: m };
    return m;
  }
  // Who said it: right if every key word of one authority is there, or a word that only that authority has; partly if a
  // shared word (e.g. a surname in two cases).
  function dfWhoCheck(given, it) {
    var gw = dfWords(mxNorm(given)).filter(function (w) { return w.length >= 2; }), best = { v: 'missed', which: '' };
    if (!gw.length) return best;
    var idx = dfAuthIndex();
    dfAuths(it).forEach(function (a) {
      var keys = dfAuthKeys(a); if (!keys.length) return;
      var hits = keys.filter(function (k) { return gw.some(function (g) { return dfWordOk(g, k); }); });
      var v = 'missed';
      if (hits.length === keys.length) v = 'knew';
      else if (hits.length) v = hits.some(function (k) { return Object.keys(idx[k] || {}).length === 1; }) ? 'knew' : 'partly';
      if (DF_VERDICT[v] > DF_VERDICT[best.v]) best = { v: v, which: a };
    });
    return best;
  }
  function dfIsHeadWord(p, keys) {
    var w = p.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]/g, '');
    return w && keys.some(function (k) { return dfWordOk(w, k) || (k.length >= 5 && w.indexOf(dfStem(k)) === 0); }) ? w : '';
  }
  // The definition with the headword's own words masked (Name it) or marked (after the answer).
  function dfMaskedHTML(it, show) {
    var keys = dfKeyWords(it.head);
    return String(it.def).split(/(\s+)/).map(function (p) {
      var w = dfIsHeadWord(p, keys); if (!w) return esc(p);
      if (show) return '<mark class="df-hl-got">' + esc(p) + '</mark>';
      var lead = p.match(/^[^A-Za-z0-9]*/)[0], trail = p.match(/[^A-Za-z0-9]*$/)[0];
      return esc(lead) + '<span class="df-mask" style="width:' + Math.max(3, Math.min(12, w.length)) + 'ch" aria-label="hidden word"></span>' + esc(trail);
    }).join('');
  }
  function dfHintHTML(head) {
    return String(head).split(/(\s+)/).map(function (p) {
      if (/^\s+$/.test(p)) return ' ';
      var w = p.replace(/[^A-Za-z0-9]/g, ''); if (!w) return esc(p);
      return '<b>' + esc(w.charAt(0)) + '</b><span class="df-dots">' + new Array(Math.min(w.length, 12)).join('·') + '</span>';
    }).join('');
  }

  /* ---------- Claude marking (grounded only in the item) ---------- */
  function dfMaterial(it) { return [it.head, it.def, it.auth].concat(dfSteps(it) || []).join(' '); }
  function dfSafe(s, it, extra) {
    s = String(s || '').replace(/\s+/g, ' ').trim(); if (!s) return '';
    var raw = ' ' + mxNorm(dfMaterial(it)) + ' ' + (extra || '') + ' ', m;
    var re = /\b((?:[A-Z][A-Za-z'’&.\-]*\s)*?[A-Z][A-Za-z'’&.\-]*) v\.? ([A-Z][A-Za-z'’&.\-]*)/g;
    while ((m = re.exec(s))) {
      var left = mxNorm(m[1]).split(' '), right = mxNorm(m[2]).split(' ')[0], found = false;
      for (var i = 0; i < left.length && !found; i++) if (raw.indexOf(' ' + left.slice(i).join(' ') + ' v ' + right) !== -1) found = true;
      if (!found) return '';
    }
    var rs = /\b(?:s|ss|section|sections|art|article|reg|para)\.? ?(\d+[A-Za-z]?)/gi;
    while ((m = rs.exec(s))) if (raw.indexOf(' ' + m[1].toLowerCase()) === -1) return '';
    return s;
  }
  function dfMarkPrompt(it, answer, kind) {
    var steps = dfSteps(it), el = kind === 'elements' && steps;
    return ['DEFINE IT MARK',
      'You are marking a law student\'s answer, written from memory, for ONE principle. ' + (el ? 'They were asked to list its ELEMENTS in order. ' : '') +
        'Compare it with the verified ' + (el ? 'elements and definition' : 'definition') + ' below and with nothing else.',
      '',
      '<headword>' + it.head + '</headword>',
      '<definition>' + it.def + '</definition>',
      steps ? '<elements>\n' + steps.map(function (s, i) { return (i + 1) + '. ' + s; }).join('\n') + '\n</elements>' : '',
      '<authorities>' + (it.auth || '(none)') + '</authorities>',
      '<answer>' + String(answer).replace(/<\/?[a-z]+>/gi, ' ').slice(0, 1500) + '</answer>',
      '',
      'Reply with JSON only, in this shape:',
      '{"verdict": "knew" | "partly" | "missed", "got": ["short phrase"], "missing": ["short phrase"], "wrong": [{"said": "…", "right": "…"}], "tip": "…"}',
      '- verdict: knew = every essential ' + (el ? 'element' : 'element of the definition') + ' is there (in any words); partly = some are there; missed = none of them, or the answer is mainly wrong.',
      '- got: the parts the answer covered (at most 6, a few words each).',
      '- missing: the parts it left out, QUOTED word for word from the ' + (el ? 'elements' : 'definition') + ' (at most 6, short).',
      '- wrong: anything the answer says that contradicts the ' + (el ? 'elements or definition' : 'definition') + ' — what they said, and the correct version in the material\'s own words (at most 3). [] if nothing is wrong.',
      '- tip: one short way to remember what was missed (20 words or fewer), using only what the material says.',
      '',
      'HARD RULES:',
      '- Judge ONLY against the definition' + (steps ? ', elements' : '') + ' and authorities given here. Never add law, cases, sections, examples or facts that are not in them, even if you know them.',
      '- Quote missing parts using the material\'s own words.',
      '- Be fair to paraphrase: the same meaning in different words counts as got. Never mark down spelling, grammar' + (el ? '' : ' or order') + '.',
      '- If the answer mentions an authority that is not listed, say nothing about it unless it contradicts the definition.',
      '- Plain British English, no jargon.'].filter(function (l, i, a) { return l !== '' || a[i - 1] !== ''; }).join('\n');
  }
  function dfMarkClean(o, it, answer) {
    if (!o || typeof o !== 'object' || !DF_VERDICT[o.verdict]) return null;
    var dropped = 0, ans = mxNorm(answer);
    var safe = function (s, n, extra) { if (typeof s !== 'string') return ''; var c = dfSafe(dfClip(s, n), it, extra); if (s.trim() && !c) dropped++; return c; };
    var list = function (a, n) { return (Array.isArray(a) ? a : []).slice(0, n).map(function (x) { return typeof x === 'string' ? safe(x.replace(/^["“'‘]+|["”'’]+$/g, ''), 18) : ''; }).filter(Boolean); };
    var wrong = (Array.isArray(o.wrong) ? o.wrong : []).slice(0, 3).map(function (w) {
      if (!w || typeof w !== 'object') return null;
      var said = safe(w.said, 18, ans), right = safe(w.right, 24);
      return said && right ? { said: said, right: right } : null;
    }).filter(Boolean);
    return { verdict: o.verdict, got: list(o.got, 6), missing: list(o.missing, 6), wrong: wrong, tip: safe(o.tip, 20), dropped: dropped };
  }
  // A text with what was got (blue) and missed (orange) highlighted, where the phrases appear word for word.
  function dfHlHTML(text, mark) {
    text = String(text || '');
    if (!mark) return esc(text);
    var low = text.toLowerCase(), marks = [];
    var add = function (arr, cls) {
      arr.forEach(function (p) {
        var q = p.replace(/…$/, '').toLowerCase().trim(); if (q.length < 3) return;
        var at = low.indexOf(q); if (at < 0) return;
        if (marks.some(function (r) { return at < r[1] && at + q.length > r[0]; })) return;
        marks.push([at, at + q.length, cls]);
      });
    };
    add(mark.missing, 'miss'); add(mark.got, 'got');
    marks.sort(function (a, b) { return a[0] - b[0]; });
    var out = '', pos = 0;
    marks.forEach(function (r) { out += esc(text.slice(pos, r[0])) + '<mark class="df-hl-' + r[2] + '">' + esc(text.slice(r[0], r[1])) + '</mark>'; pos = r[1]; });
    return out + esc(text.slice(pos));
  }

  /* ---------- look ---------- */
  function dfCss() {
    mxBaseCss();
    mxCss('dfCss', [
      '#dfStage .mx-top h2 small{max-width:46vw}',
      '.df-count{font:700 13px/1 var(--sans);color:var(--muted);letter-spacing:.04em;white-space:nowrap}',
      '.df-wrap{max-width:780px;margin:0 auto;padding:16px 18px 40px}',
      '.df-wide{max-width:1060px}',
      /* progress */
      '.df-prog{display:flex;gap:3px;height:8px;margin:2px 0 16px}',
      '.df-prog i{flex:1 1 0;min-width:2px;border-radius:2px;background:var(--track)}',
      '.df-prog i.cur{background:var(--ink)}',
      '.df-prog i.g4{background:color-mix(in srgb,var(--mx-blue) 72%,#000)}',
      /* the index card */
      '.df-card{position:relative;padding:22px 30px 26px 34px;overflow:hidden;--df-acc:var(--mx-blue);outline:0}',
      '.df-card::before{content:"";position:absolute;left:0;top:0;bottom:0;width:8px;background:var(--df-acc)}',
      '.df-card::after{content:"";position:absolute;right:-56px;top:-56px;width:190px;height:190px;border-radius:50%;pointer-events:none;',
      '  background:radial-gradient(circle,var(--mx-orange) 32%,transparent 36%) 0 0/8px 8px;opacity:.16}',
      '.df-ctop{display:flex;align-items:center;gap:10px;flex-wrap:wrap;position:relative;z-index:1}',
      '.df-ctop .mx-kicker{color:var(--ink-2);display:flex;align-items:center;gap:7px;min-width:0;flex:1 1 220px}',
      '.df-ctop .mx-kicker i{width:9px;height:9px;border-radius:50%;background:var(--df-acc);flex:none}',
      '.df-cband{display:inline-flex;align-items:center;gap:6px;font:700 11px/1 var(--sans);color:var(--muted);letter-spacing:.06em;text-transform:uppercase}',
      '.df-sw{display:inline-block;width:16px;height:16px;border-radius:4px;flex:none}',
      '.df-no{font:700 11px/1 ui-monospace,Menlo,Consolas,monospace;color:var(--muted);letter-spacing:.08em}',
      '.df-stamp{display:inline-block;margin:18px 0 4px;font:800 11px/1 var(--sans);letter-spacing:.18em;text-transform:uppercase;color:var(--mx-orange);',
      '  border:2px solid var(--mx-orange);border-radius:5px;padding:5px 8px 4px;transform:rotate(-2deg);position:relative;z-index:1}',
      '.df-head{font-size:clamp(32px,5.2vw,54px);line-height:1.04;margin:8px 0 16px;overflow-wrap:anywhere;position:relative;z-index:1;',
      '  text-shadow:2.5px 2px 0 color-mix(in srgb,var(--mx-orange) 62%,transparent)}',
      '.df-head.df-q{color:var(--muted);font-style:italic;font-size:clamp(26px,4vw,38px)}',
      '.df-rule{border-top:3px solid var(--ink);margin:0 -30px 0 -26px}',
      '.df-lined{background:repeating-linear-gradient(to bottom,transparent 0 31px,color-mix(in srgb,var(--mx-blue) 22%,transparent) 31px 32px);background-position:0 6px;line-height:32px}',
      '.df-lab{font:800 10.5px/1 var(--sans);letter-spacing:.16em;text-transform:uppercase;color:var(--mx-blue);margin:18px 0 2px;display:flex;align-items:center;gap:8px;flex-wrap:wrap}',
      '.df-lab span{color:var(--muted);font-weight:600;letter-spacing:.02em;text-transform:none;font-size:12px}',
      '.df-def{font-family:var(--serif);font-size:20px;color:var(--ink);padding-top:6px;margin:0;overflow-wrap:anywhere}',
      '.df-def.df-small{font-size:17px}',
      '.df-ta{display:block;width:100%;box-sizing:border-box;min-height:134px;border:0;outline:0;resize:vertical;padding:6px 0 0;margin:0;color:var(--ink);',
      '  font:19px/32px var(--serif);background-color:transparent;border-radius:0}',
      '.df-ta::placeholder{color:var(--faint);font-style:italic}',
      '.df-ta:focus{background-image:repeating-linear-gradient(to bottom,transparent 0 31px,color-mix(in srgb,var(--mx-blue) 55%,transparent) 31px 32px)}',
      '.df-in{display:block;width:100%;box-sizing:border-box;border:0;border-bottom:3px solid var(--ink);background:transparent;color:var(--ink);outline:0;',
      '  font:700 26px/1.3 var(--serif);padding:8px 0 6px;margin-top:6px;border-radius:0}',
      '.df-in:focus{border-bottom-color:var(--mx-blue)}',
      '#dfStage .df-in:focus,#dfStage .df-in:focus-visible,#dfStage .df-ta:focus,#dfStage .df-ta:focus-visible,#dfStage .df-card:focus{outline:none;box-shadow:none}',
      '.df-in::placeholder{color:var(--faint);font-weight:400;font-style:italic}',
      '.df-mask{display:inline-block;height:.9em;vertical-align:-.08em;border-radius:3px;margin:0 1px;',
      '  background:radial-gradient(circle,var(--mx-blue) 38%,transparent 42%) 0 0/5px 5px,color-mix(in srgb,var(--mx-blue) 16%,var(--surface))}',
      '.df-hint{font:600 15px/1.4 var(--sans);color:var(--ink-2);margin-top:10px;letter-spacing:.06em}',
      '.df-hint b{color:var(--mx-orange);font-size:18px}.df-dots{color:var(--muted)}',
      '.df-auths{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px;line-height:1.3}',
      '.df-auth{font:16px/1.25 var(--serif);border:1.5px solid var(--ink);border-radius:6px;padding:5px 10px;background:var(--surface);color:var(--ink);overflow-wrap:anywhere}',
      '.df-auth.case{font-style:italic}',
      '.df-auth.hit{background:var(--mx-blue);border-color:var(--mx-blue);color:#fff}',
      '.df-none{font:italic 15px/1.4 var(--serif);color:var(--muted)}',
      '.df-you{margin-top:16px;padding:10px 14px;border:1.5px dashed var(--line-2);border-radius:10px;font:italic 17px/1.5 var(--serif);color:var(--ink-2);white-space:pre-wrap;overflow-wrap:anywhere}',
      '.df-you b{font:800 10.5px/1 var(--sans);font-style:normal;letter-spacing:.16em;text-transform:uppercase;color:var(--muted);display:block;margin-bottom:6px}',
      'mark.df-hl-got{background:linear-gradient(transparent 55%,color-mix(in srgb,var(--mx-blue) 30%,transparent) 55%);color:inherit;padding:0 1px}',
      'mark.df-hl-miss{background:linear-gradient(transparent 50%,color-mix(in srgb,var(--mx-orange) 45%,transparent) 50%);color:inherit;padding:0 1px}',
      /* numbered elements */
      '.df-steps{list-style:none;margin:8px 0 0;padding:0;counter-reset:dfs;display:flex;flex-direction:column;gap:8px}',
      '.df-steps li{counter-increment:dfs;position:relative;padding:4px 0 4px 46px;min-height:32px;font:18px/1.45 var(--serif);color:var(--ink);overflow-wrap:anywhere}',
      '.df-steps li::before{content:counter(dfs);position:absolute;left:0;top:0;width:32px;height:32px;border-radius:50%;border:2.5px solid var(--ink);display:grid;place-items:center;',
      '  font:800 15px/1 var(--sans);color:var(--ink);background:var(--surface);box-shadow:2px 2px 0 color-mix(in srgb,var(--mx-orange) 60%,transparent)}',
      '.df-steps.df-rev li{animation:dfRev .22s cubic-bezier(.2,.7,.2,1) both}',
      '.df-steps.df-rev li:nth-child(2){animation-delay:.03s}.df-steps.df-rev li:nth-child(3){animation-delay:.06s}.df-steps.df-rev li:nth-child(n+4){animation-delay:.09s}',
      /* nail it down */
      '.df-nail{margin-top:20px;border:2px solid var(--ink);border-radius:12px;padding:14px 18px 16px;position:relative;',
      '  background:radial-gradient(circle,color-mix(in srgb,var(--mx-blue) 18%,transparent) 30%,transparent 34%) 0 0/6px 6px,var(--surface)}',
      '.df-nail-h{display:inline-block;font:800 12px/1 var(--sans);letter-spacing:.16em;text-transform:uppercase;background:var(--ink);color:var(--surface);padding:6px 10px;border-radius:5px;margin:-28px 0 4px;transform:rotate(-1deg)}',
      '.df-nail .df-lab{margin-top:12px}',
      '.df-plain{font:700 20px/1.4 var(--serif);margin:4px 0 0;color:var(--ink);overflow-wrap:anywhere}',
      '.df-muddle{margin-top:14px;padding:10px 12px;border-left:5px solid var(--mx-orange);background:color-mix(in srgb,var(--mx-orange) 9%,var(--surface));border-radius:0 8px 8px 0;font:15px/1.5 var(--sans);color:var(--ink);overflow-wrap:anywhere}',
      '.df-muddle b{font:800 10.5px/1 var(--sans);letter-spacing:.14em;text-transform:uppercase;color:var(--mx-orange);display:block;margin-bottom:5px}',
      '.df-eg{font:italic 16px/1.5 var(--serif);margin:4px 0 0;color:var(--ink-2);overflow-wrap:anywhere}',
      '.df-src{margin-top:12px;font:12.5px/1.5 var(--sans);color:var(--muted);overflow-wrap:anywhere}',
      '.df-src a{color:var(--mx-blue);font-weight:600}',
      '.df-rev{animation:dfRev .22s cubic-bezier(.2,.7,.2,1) both}',
      '@keyframes dfRev{from{opacity:0;transform:translateY(6px);clip-path:inset(0 0 55% 0)}to{opacity:1;transform:none;clip-path:inset(0 0 0 0)}}',
      '.df-pop{animation:dfPop .2s ease-out both}',
      '@keyframes dfPop{from{opacity:0;transform:scale(.97)}to{opacity:1;transform:none}}',
      '@media (prefers-reduced-motion: reduce){.df-rev,.df-pop,.df-steps.df-rev li{animation:none}}',
      /* verdicts and marking */
      '.df-verd{display:flex;align-items:center;gap:12px;margin-top:16px;flex-wrap:wrap}',
      '.df-vst{font:800 13px/1 var(--sans);letter-spacing:.16em;text-transform:uppercase;padding:7px 10px 6px;border-radius:5px;border:2.5px solid;transform:rotate(-1.5deg)}',
      '.df-vst.knew{color:var(--mx-blue);border-color:var(--mx-blue)}.df-vst.partly{color:var(--ink-2);border-color:var(--ink-2)}.df-vst.missed{color:var(--mx-orange);border-color:var(--mx-orange)}',
      '.df-vtx{font:15px/1.4 var(--sans);color:var(--ink-2);flex:1;min-width:180px}',
      '.df-mark{margin-top:16px;border-top:2px solid var(--ink);padding-top:14px}',
      '.df-mrow{display:grid;grid-template-columns:110px 1fr;gap:6px 12px;margin-top:10px;font:15px/1.45 var(--sans);color:var(--ink)}',
      '.df-mrow>b{font:800 10.5px/1.9 var(--sans);letter-spacing:.14em;text-transform:uppercase;color:var(--muted)}',
      '.df-mrow ul{margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:4px}',
      '.df-mrow li{padding-left:20px;position:relative;overflow-wrap:anywhere}',
      '.df-mrow li::before{position:absolute;left:0;top:0;font-weight:800}',
      '.df-got li::before{content:"✓";color:var(--mx-blue)}.df-miss li::before{content:"○";color:var(--mx-orange)}.df-wrong li::before{content:"✗";color:var(--mx-orange)}',
      '.df-wrong s{color:var(--muted)}',
      '.df-tip{margin-top:12px;font:italic 17px/1.45 var(--serif);color:var(--ink);padding:10px 14px;border-left:4px solid var(--mx-orange);background:color-mix(in srgb,var(--mx-orange) 7%,transparent);border-radius:0 8px 8px 0}',
      '.df-notice{font:600 14px/1.45 var(--sans);color:var(--ink-2);margin:-4px 0 14px;padding:9px 12px;border:1.5px dashed var(--mx-orange);border-radius:10px}',
      '.df-note{font:14px/1.45 var(--sans);color:var(--muted);margin-top:12px}',
      '.df-markrow{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:14px}',
      '.df-markrow .df-note{margin:0}',
      /* footer dock: reveal / grade bar, within thumb reach */
      '.df-foot{flex:none;border-top:2px solid var(--ink);background:var(--surface);padding:12px 14px 12px}',
      '.df-fin{max-width:780px;margin:0 auto;display:flex;gap:10px;align-items:center}',
      '.df-fin .df-say{flex:1;font:13px/1.35 var(--sans);color:var(--muted);min-width:0}',
      '.df-fin kbd,.df-g kbd{font:700 10px/1 ui-monospace,Menlo,monospace;border:1px solid currentColor;border-radius:4px;padding:2px 4px;opacity:.7}',
      '.df-big{min-height:50px;font-size:16px;padding:12px 22px}',
      '.df-grades{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;width:100%}',
      '.df-g{position:relative;border:2px solid var(--ink);border-radius:12px;background:var(--surface);color:var(--ink);padding:9px 4px 9px;cursor:pointer;',
      '  display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;min-height:60px;font-family:var(--sans);transition:transform .08s ease,box-shadow .12s ease}',
      '.df-g:hover{box-shadow:3px 3px 0 var(--ink);transform:translate(-1px,-1px)}',
      '.df-g:active{box-shadow:none;transform:none}',
      '.df-g b{font-size:16px;line-height:1}.df-g small{font-size:12px;font-weight:600;line-height:1.15;color:var(--muted);text-align:center}',
      '.df-g kbd{position:absolute;left:7px;top:6px}',
      '.df-g.g1{border-color:var(--mx-orange)}.df-g.g1 b{color:var(--mx-orange)}',
      '.df-g.g2{background:radial-gradient(circle,color-mix(in srgb,var(--mx-blue) 22%,transparent) 30%,transparent 34%) 0 0/5px 5px,var(--surface)}.df-g.g2 small{color:var(--ink-2)}',
      '.df-g.g3{background:var(--mx-blue);border-color:var(--mx-blue);color:#fff}.df-g.g3 small{color:rgba(255,255,255,.85)}',
      '.df-g.g4{background:color-mix(in srgb,var(--mx-blue) 72%,#000);border-color:color-mix(in srgb,var(--mx-blue) 72%,#000);color:#fff}.df-g.g4 small{color:rgba(255,255,255,.85)}',
      '.df-g.sug{box-shadow:0 0 0 3px var(--surface),0 0 0 5.5px var(--mx-orange)}',
      '.df-g.sug::after{content:"Suggested";position:absolute;top:-10px;left:50%;transform:translateX(-50%);background:var(--mx-orange);color:#fff;font:800 9.5px/1 var(--sans);letter-spacing:.1em;text-transform:uppercase;padding:3px 6px;border-radius:99px;white-space:nowrap}',
      /* setup */
      '.df-hero{display:grid;grid-template-columns:1.3fr 1fr;gap:24px;align-items:stretch;margin:6px 0 26px}',
      '.df-hero h1{font-size:clamp(40px,6vw,68px);line-height:.98;margin:8px 0 12px}',
      '.df-hero p{font:16px/1.5 var(--sans);color:var(--ink-2);margin:0 0 8px;max-width:52ch}',
      '.df-why{font:14px/1.5 var(--sans);color:var(--muted);border-left:3px solid var(--mx-orange);padding-left:12px;margin-top:14px;max-width:56ch}',
      '.df-today{padding:20px 22px 20px 28px;display:flex;flex-direction:column;gap:8px;position:relative;overflow:hidden}',
      '.df-today::before{content:"";position:absolute;left:0;top:0;bottom:0;width:8px;background:var(--mx-orange)}',
      '.df-today .df-num{font:800 60px/1 var(--serif);color:var(--ink);text-shadow:2.5px 2px 0 color-mix(in srgb,var(--mx-orange) 62%,transparent);display:flex;align-items:baseline;gap:10px}',
      '.df-today .df-num small{font:700 15px/1.2 var(--sans);color:var(--ink-2);text-shadow:none}',
      '.df-today .df-sub{font:14px/1.45 var(--sans);color:var(--ink-2)}',
      '.df-today .mx-bar{height:10px}',
      '.df-today .mx-btn{align-self:flex-start;margin-top:auto}',
      '.df-sec{margin:24px 0 10px;display:flex;align-items:baseline;gap:10px;flex-wrap:wrap}',
      '.df-sec h3{font:800 12px/1 var(--sans);letter-spacing:.16em;text-transform:uppercase;color:var(--ink);margin:0}',
      '.df-sec span{font:13px/1.3 var(--sans);color:var(--muted)}',
      '.df-mods{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px}',
      '.df-mod{text-align:left;cursor:pointer;padding:16px 18px 16px 24px;position:relative;overflow:hidden;font-family:var(--sans);color:var(--ink);display:flex;flex-direction:column;gap:8px;',
      '  box-shadow:4px 4px 0 color-mix(in srgb,var(--df-acc) 28%,transparent);transition:transform .1s ease,box-shadow .12s ease}',
      '.df-mod::before{content:"";position:absolute;left:0;top:0;bottom:0;width:7px;background:var(--df-acc)}',
      '.df-mod:hover{transform:translate(-1px,-1px);box-shadow:6px 6px 0 color-mix(in srgb,var(--df-acc) 40%,transparent)}',
      '.df-mod.on{border-color:var(--df-acc);box-shadow:6px 6px 0 var(--df-acc)}',
      '.df-mod .df-mname{font:700 24px/1.1 var(--serif);display:flex;justify-content:space-between;align-items:baseline;gap:8px}',
      '.df-mod .df-pct{font:800 30px/1 var(--serif);color:var(--df-acc)}',
      '.df-mod .df-pct small{font:700 12px/1 var(--sans);color:var(--muted);margin-left:2px}',
      '.df-mod .df-mline{font:13px/1.35 var(--sans);color:var(--ink-2)}',
      '.df-units{display:flex;flex-direction:column;gap:6px}',
      '.df-unit{display:grid;grid-template-columns:64px 1fr 120px 34px;align-items:center;gap:12px;text-align:left;cursor:pointer;font-family:var(--sans);color:var(--ink);',
      '  background:var(--surface);border:1.5px solid var(--line-2);border-radius:10px;padding:10px 14px;min-height:44px}',
      '.df-unit:hover{border-color:var(--ink)}',
      '.df-unit.on{border:2px solid var(--ink);box-shadow:3px 3px 0 color-mix(in srgb,var(--mx-blue) 35%,transparent)}',
      '.df-unit .mx-kicker{white-space:nowrap}',
      '.df-unit .df-ut{font:600 15px/1.3 var(--sans);min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.df-unit .df-un{font:700 13px/1 var(--sans);color:var(--muted);text-align:right}',
      '.df-modes{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:10px}',
      '.df-mode{text-align:left;cursor:pointer;border:2px solid var(--line-2);border-radius:12px;background:var(--surface);color:var(--ink);padding:12px 14px;font-family:var(--sans);display:flex;flex-direction:column;gap:5px;min-height:44px}',
      '.df-mode:hover{border-color:var(--ink)}',
      '.df-mode.on{border-color:var(--ink);box-shadow:4px 4px 0 color-mix(in srgb,var(--mx-orange) 45%,transparent)}',
      '.df-mode i{font:800 17px/1 var(--serif);font-style:normal;color:var(--mx-orange)}',
      '.df-mode b{font-size:15px}.df-mode small{font-size:12.5px;line-height:1.35;color:var(--muted)}',
      '.df-sizes{display:flex;gap:8px;flex-wrap:wrap}',
      '.df-size{min-width:64px;justify-content:center}',
      '.df-size.on{background:var(--ink);color:var(--surface)}',
      '.df-empty{padding:28px;text-align:center;font:16px/1.5 var(--sans);color:var(--ink-2)}',
      /* report */
      '.df-rep h1{font-size:clamp(38px,6vw,64px);line-height:1;margin:6px 0 8px}',
      '.df-rep .df-lede{font:17px/1.5 var(--sans);color:var(--ink-2);margin:0 0 18px;max-width:62ch}',
      '.df-stats{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:10px;margin:8px 0 22px}',
      '.df-stat{padding:14px 14px 12px;border:2px solid var(--ink);border-radius:12px;background:var(--surface)}',
      '.df-stat b{display:block;font:800 30px/1 var(--serif);color:var(--ink)}',
      '.df-stat span{display:block;margin-top:6px;font:700 10.5px/1.2 var(--sans);letter-spacing:.12em;text-transform:uppercase;color:var(--muted)}',
      '.df-stat.hot b{color:var(--mx-orange)}.df-stat.blue b{color:var(--mx-blue)}',
      '.df-strip{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0 10px}',
      '.df-tile{display:inline-flex;align-items:center;gap:7px;font:600 13px/1.2 var(--sans);color:var(--ink);background:var(--surface);border:1.5px solid var(--line-2);border-radius:8px;padding:5px 9px 5px 5px;max-width:100%;box-sizing:border-box}',
      '.df-tile .df-sw{width:18px;height:18px}',
      '.df-tile span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.df-tile.up{border-color:var(--ink)}.df-tile.up::after{content:"▲";font-size:9px;color:var(--mx-blue)}',
      '.df-next{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0 4px}',
      '.df-acts{display:flex;flex-wrap:wrap;gap:10px;margin-top:26px}',
      '@media (max-width:900px){.df-modes{grid-template-columns:repeat(3,minmax(0,1fr))}}',
      '@media (max-width:760px){.df-hero{grid-template-columns:1fr;gap:16px}.df-today{order:-1}.df-hero h1{margin-top:4px}.df-modes{grid-template-columns:repeat(2,minmax(0,1fr))}.df-stats{grid-template-columns:repeat(6,minmax(0,1fr))}.df-stat{grid-column:span 2}.df-stat:nth-child(n+4){grid-column:span 3}',
      '  .df-unit{grid-template-columns:52px 1fr 56px 24px;gap:8px;padding:9px 11px}}',
      '@media (max-width:640px){.df-wrap{padding:10px 10px 28px}.df-card{padding:16px 16px 20px 22px}.df-rule{margin:0 -16px 0 -14px}',
      '  .df-def{font-size:18px}.df-ta{font-size:17px}.df-in{font-size:22px}.df-mrow{grid-template-columns:1fr;gap:2px}.df-nail{padding:12px 13px 14px}',
      '  .df-foot{padding:10px 8px 10px}.df-grades{gap:6px}.df-g{min-height:58px;padding:8px 2px}.df-g b{font-size:15px}.df-g small{font-size:11px}.df-g kbd{display:none}',
      '  .df-fin .df-say{display:none}.df-fin .mx-btn{flex:1;justify-content:center}.df-fin kbd{display:none}.df-acts .mx-btn{flex:1 1 100%;justify-content:center}',
      '  .df-stat{padding:10px}.df-stat b{font-size:24px}.df-today .df-num{font-size:50px}.df-hero h1{font-size:44px}}'
    ].join('\n'));
  }

  /* ---------- open / close ---------- */
  function openDefine(opts) {
    if (!mxOn()) return;
    opts = opts || {};
    if (df && document.getElementById('dfStage')) mxStageClose('dfStage');
    dfCss();
    df = { opts: opts, view: 'load', done: false, tot: { graded: 0, right: 0, ms: 0, ids: [], missed: [] }, s: null,
      cfg: { module: opts.module || null, unit: opts.unit || 0, mode: opts.mode || (opts.from === 'run' ? 'mixed' : 'define'), n: opts.n || 20 } };
    var me = df;
    df.st = mxStage('dfStage', { title: 'Define it', sub: 'Principle by principle', back: opts.from === 'run' ? 'Run-in' : '', onClose: function () { dfFinish(me); } });
    df.foot = document.createElement('div'); df.foot.className = 'df-foot'; df.foot.hidden = true;
    df.st.el.appendChild(df.foot);
    df.st.el.addEventListener('click', dfClick);
    // the grade buttons also act on the press itself: some phone views lose the click after the answer slides in
    df.st.el.addEventListener('pointerup', function (ev) {
      if (ev.button > 0) return;
      var gb = ev.target.closest && ev.target.closest('[data-df="grade"]'); if (!gb || gb.disabled || df !== me) return;
      var r = gb.getBoundingClientRect(); if (ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom) return;
      ev.preventDefault(); me.eat = { t: Date.now(), x: ev.clientX, y: ev.clientY }; dfGradeIt(+gb.getAttribute('data-v'));
    });
    df.st.el.addEventListener('input', function (ev) { if (ev.target.id === 'dfTyped' && me.s && me.s.cur) me.s.cur.typed = ev.target.value; });
    df.st.el.addEventListener('focusin', function (ev) { if (ev.target.matches('textarea,input')) dfIntoView(ev.target, 320); });
    df.st.body.innerHTML = '<div class="df-wrap"><div class="df-empty"><span class="mx-busy"></span> Loading your principles…</div></div>';
    mxLoad().then(function () {
      if (df !== me || !document.getElementById('dfStage')) return;
      if (!mx.items.length) { df.view = 'empty'; dfRender(); return; }
      if (opts.ids && opts.ids.length) dfStart({ ids: opts.ids });
      else if (opts.module || opts.unit) dfStart({});
      else { df.hadSetup = true; df.view = 'setup'; dfRender(); }
    }, function () { if (df === me) { df.view = 'empty'; dfRender(); } });
  }
  // Phone: keep the box being typed in above the keyboard.
  function dfIntoView(el, wait) {
    setTimeout(function () { if (document.activeElement === el && el.scrollIntoView) el.scrollIntoView({ block: 'center', behavior: dfReduced() ? 'auto' : 'smooth' }); }, wait || 0);
  }
  // Called once when the stage closes (Done, ✕, Esc, ◀ Run-in): counts unreported time and tells the caller.
  function dfFinish(me) {
    if (!me || me.done) return;
    me.done = true;
    if (me.s && !me.s.reported) dfTally(me, me.s);
    if (df === me) df = null;
    var t = me.tot;
    if (typeof me.opts.onDone === 'function') {
      try { me.opts.onDone({ kind: 'define', graded: t.graded, right: t.right, ms: t.ms, ids: t.ids.slice(), missed: t.missed.slice() }); } catch (e) { /* the caller's problem */ }
    }
  }
  function dfTally(me, s) {
    if (s.reported) return; s.reported = true;
    if (s.ms > 0) mxAddTime(s.ms);
    var t = me.tot; t.graded += s.graded; t.right += s.right; t.ms += s.ms;
    s.order.forEach(function (id) {
      if (t.ids.indexOf(id) < 0) t.ids.push(id);
      var mi = t.missed.indexOf(id), bad = (s.last[id] || 3) <= 2;
      if (bad && mi < 0) t.missed.push(id); else if (!bad && mi >= 0) t.missed.splice(mi, 1);
    });
  }

  /* ---------- sessions ---------- */
  function dfKind(it, k, mode) {
    var hasA = dfAuths(it).length > 0, st = !!dfSteps(it);
    if (mode === 'name') return dfCanName(it) ? 'name' : 'define';
    if (mode === 'who') return hasA ? 'who' : 'define';
    if (mode === 'elements') return st ? 'elements' : 'define';
    if (mode === 'mixed') {
      // the kind of card you slip on most comes up a little more (every third card, where this principle allows it)
      var wk = k % 3 === 2 && typeof wkWeakest === 'function' ? wkWeakest('d', ['define', 'elements', 'name', 'who'], 4)[0] : null;
      if (wk && (wk.id === 'define' || (wk.id === 'elements' && st) || (wk.id === 'who' && hasA) || (wk.id === 'name' && dfCanName(it)))) return wk.id;
      if (k % 4 === 3) {
        var t = Math.floor(k / 4) % 2 ? 'who' : 'name';
        if (t === 'who' && !hasA) t = 'name';
        if (t === 'name' && !dfCanName(it)) t = hasA ? 'who' : 'define';
        if (t !== 'define') return t;
      }
      return st && k % 2 === 1 ? 'elements' : 'define';
    }
    return 'define';
  }
  function dfFits(mode) { return mode === 'who' ? function (it) { return dfAuths(it).length > 0; } : mode === 'elements' ? function (it) { return !!dfSteps(it); } : null; }
  function dfBuild(cfg) {
    var c = df.cfg, n = c.n, q, note = '', fit = dfFits(c.mode);
    if (cfg.ids) q = cfg.ids.map(function (id) { return mx.byId[id]; }).filter(Boolean);
    else if (cfg.today) q = mxQueue({ today: true, module: c.module || 'all', n: 400 });
    else {
      var base = { module: c.module || 'all', unit: c.unit || 0, n: fit ? 400 : n };
      var pick = function (extra) { var l = mxQueue(Object.assign({}, base, extra)); return fit ? l.filter(fit) : l; };
      q = pick({});
      if (!q.length) { q = pick({ newOnly: true }); if (q.length) note = 'Nothing is due here, so here are principles you haven’t met yet.'; }
      if (!q.length) { q = pick({ weakest: true }); if (q.length) note = 'Nothing is due and you’ve met them all — here are the ones you’re most likely to forget.'; }
      if (!q.length && fit) { q = mxItems(base.module, base.unit).filter(fit); if (q.length) note = 'Here are all of them that fit this mode.'; }
      q = q.slice(0, n);
    }
    return { q: q, note: note };
  }
  function dfStart(cfg) {
    var b = dfBuild(cfg), c = df.cfg;
    if (!b.q.length) {
      toast(cfg.today ? 'Today’s set is done — nothing else is due today.' : c.mode === 'who' ? 'None of these principles has a case or statute to name.' : c.mode === 'elements' ? 'None of these has an elements breakdown yet.' : 'Nothing to practise here yet.');
      df.view = df.hadSetup ? 'setup' : 'empty'; dfRender();
      return;
    }
    // Today's set and "the ones I missed" are not filtered by mode, so a narrow mode becomes mixed for them.
    var mode = (cfg.today || cfg.ids) && (c.mode === 'who' || c.mode === 'elements') ? 'mixed' : c.mode;
    var s = { cfg: cfg, mode: mode, todo: [], steps: [], before: {}, order: [], last: {}, again: {}, againN: 0, graded: 0, right: 0, ms: 0, reported: false, cur: null, note: b.note };
    b.q.forEach(function (it, k) { s.todo.push({ id: it.id, kind: dfKind(it, k, mode) }); s.before[it.id] = mxBand(it); });
    df.s = s; df.view = 'card';
    dfNext();
  }
  function dfNext() {
    var s = df.s, st = s.todo.shift();
    if (!st) { dfReport(); return; }
    s.cur = { id: st.id, kind: st.kind, again: !!st.again, phase: 'ask', typed: '', given: '', at: Date.now(), mark: null, busy: false, suggest: 0, verdict: '', hint: false, token: Math.random() };
    dfRender('new');
    var b = df.st.body; b.scrollTop = 0;
    if ((st.kind === 'name' || st.kind === 'who') && dfFine()) { var inp = document.getElementById('dfGiven'); if (inp) inp.focus(); }
    else { var card = b.querySelector('.df-card'); if (card) card.focus({ preventScroll: true }); }
  }
  function dfReveal() {
    var c = df.s && df.s.cur; if (!c || c.phase !== 'ask') return;
    var it = mx.byId[c.id];
    if (c.kind === 'define' || c.kind === 'elements') { var ta = document.getElementById('dfTyped'); c.typed = (ta ? ta.value : c.typed).trim(); }
    else {
      var inp = document.getElementById('dfGiven'); c.given = inp ? inp.value.trim() : '';
      var r = c.kind === 'name' ? dfNameCheck(c.given, it.head) : dfWhoCheck(c.given, it);
      c.verdict = r.v; c.which = r.which || '';
      if (c.hint && c.verdict === 'knew') c.verdict = 'partly';
      c.suggest = DF_VERDICT[c.verdict];
    }
    c.phase = 'shown';
    dfRender('reveal');
    if (document.activeElement && document.activeElement.blur && df.st.el.contains(document.activeElement)) document.activeElement.blur();
    var card = df.st.body.querySelector('.df-card'); if (card) card.focus({ preventScroll: true });
  }
  function dfMark() {
    var c = df.s && df.s.cur; if (!c || c.phase !== 'shown' || (c.kind !== 'define' && c.kind !== 'elements') || !c.typed || c.busy || c.mark) return;
    if (!dfClaude()) { c.noClaude = true; dfRender(); return; }
    var it = mx.byId[c.id], tok = c.token, me = df;
    c.busy = true; c.markErr = ''; dfRender();
    mxAsk(dfMarkPrompt(it, c.typed, c.kind), { modelTier: 'quick' }).then(function (o) {
      if (df !== me || !df.s || df.s.cur !== c || c.token !== tok) return;
      c.busy = false;
      var m = dfMarkClean(o, it, c.typed);
      if (!m) c.markErr = 'Claude’s marking didn’t come back in a form I can trust — compare it yourself and pick a grade.';
      else { c.mark = m; c.verdict = m.verdict; c.suggest = DF_VERDICT[m.verdict]; }
      dfRender();
    }, function (err) {
      if (df !== me || !df.s || df.s.cur !== c) return;
      c.busy = false;
      if (err && (err.code === 'not_granted' || err.code === 'sampling_disabled')) claudeCaps.sample = null;
      if ((err && err.code === 'no_claude') || !dfClaude()) c.noClaude = true;
      else c.markErr = 'Couldn’t reach Claude just now — compare it yourself and pick a grade.';
      dfRender();
    });
  }
  // GRADING NEVER STICKS (owner, 24 Dec: "the clicker of again, hard, good … doesn't work"): the buttons answer the press itself
  // (pointerup) as well as the click, a grade is taken once per card, and if saving throws the drill still moves on and says why.
  function dfGradeIt(g) {
    var s = df && df.s, c = s && s.cur; if (!c || c.phase !== 'shown' || !(g >= 1 && g <= 4)) return;
    if (!mx.byId[c.id]) { dfSkipBroken(c, 'This principle is no longer in your list'); return; }
    try { if (typeof wkAdd === 'function') wkAdd('d:' + c.kind, g >= 3); } catch (e) { /* tracking never blocks a grade */ }
    try { mxGrade(c.id, g, 'drill'); } catch (e) { c.phase = 'graded'; dfNext(); dfShowErr('Your grade couldn’t be saved (' + ((e && e.message) || e) + ').'); return; }
    s.ms += Math.min(DF_CARD_MS, Math.max(0, Date.now() - c.at));
    s.graded++; if (g >= 3) s.right++;
    s.last[c.id] = g; if (s.order.indexOf(c.id) < 0) s.order.push(c.id);
    s.steps.push({ id: c.id, g: g, kind: c.kind });
    if (g === 1 && (s.again[c.id] || 0) < 3) {
      s.again[c.id] = (s.again[c.id] || 0) + 1;
      var gap = 3 + (s.againN++ % 3);      // back after 3-5 other cards
      s.todo.splice(Math.min(s.todo.length, gap), 0, { id: c.id, kind: c.kind, again: true });
    }
    c.phase = 'graded';
    try { dfNext(); } catch (e) { dfShowErr('The next card didn’t open (' + ((e && e.message) || e) + ').'); }
  }
  function dfSkipBroken(c, why) { c.phase = 'graded'; dfNext(); dfShowErr(why + ' — skipped.'); }
  function dfShowErr(msg) {
    if (typeof toast === 'function') toast(msg + ' Tell Claude Code if this keeps happening.');
    if (df && df.foot) { var n = document.createElement('p'); n.className = 'df-note df-err'; n.setAttribute('role', 'alert'); n.textContent = msg; df.foot.insertBefore(n, df.foot.firstChild); }
  }
  function dfReport() {
    var s = df.s; if (!s) return;
    dfTally(df, s);
    df.view = 'report'; dfRender();
    df.st.body.scrollTop = 0;
  }

  /* ---------- rendering ---------- */
  // how: 'new' (a new card: one calm pop), 'reveal' (the answer slides in), else a quiet redraw.
  function dfRender(how) {
    if (!df || !df.st) return;
    var v = df.view;
    df.st.top.innerHTML = '';
    df.foot.hidden = true; df.foot.innerHTML = '';
    if (v === 'empty') { df.st.body.innerHTML = '<div class="df-wrap"><div class="mx-card df-empty"><h3 class="mx-ink" style="font-size:28px;margin:0 0 8px">Nothing here yet</h3>Your verified principle lists haven’t loaded here. Open the app in claude.ai (where your lists are saved) and try again.</div></div>'; return; }
    if (v === 'setup') dfSetup();
    else if (v === 'report') dfReportView();
    else if (v === 'card') dfCardView(how === 'reveal', how === 'new');
  }
  function dfBandBar(r) {
    if (!r.n) return '<div class="mx-bar"></div>';
    var seg = function (k, cls) { return r[k] ? '<span class="mx-b-' + cls + '" style="width:' + (100 * r[k] / r.n).toFixed(2) + '%"></span>' : ''; };
    return '<div class="mx-bar" role="img" aria-label="' + r.solid + ' solid, ' + r.shaky + ' shaky, ' + r.weak + ' weak, ' + r.fresh + ' new">' + seg('solid', 'solid') + seg('shaky', 'shaky') + seg('weak', 'weak') + seg('fresh', 'new') + '</div>';
  }
  function dfSetup() {
    var c = df.cfg, mods = mxModules(), plan = mxDayPlan(), streak = mxStreak();
    var inSet = function (m) { return plan.set.filter(function (it) { return it.module === m; }).length; };
    var pct = plan.size ? Math.round(100 * plan.done / plan.size) : 0;
    var h = '<div class="df-wrap df-wide">';
    h += '<div class="df-hero"><div><div class="mx-kicker">Principle by principle · the Lexicon, drilled</div><h1 class="mx-ink">Define it</h1>' +
      '<p>See the word, say what it means — out loud or typed — then check it against the verified definition and say how well you knew it.</p>' +
      '<div class="df-why"><b>Why this works:</b> pulling an answer out of your head before you see it fixes it far better than re-reading, and each principle comes back just before you’d forget it — never after your exam.</div></div>' +
      '<div class="mx-card df-today" data-df-today><div class="mx-kicker">Today’s set · all modules</div>';
    if (plan.left) {
      h += '<div class="df-num">' + plan.left + '<small>left · ≈ ' + Math.max(1, plan.minutes) + ' min</small></div>' +
        '<div class="mx-bar" role="img" aria-label="' + plan.done + ' of ' + plan.size + ' done"><span class="mx-b-solid" style="width:' + pct + '%"></span></div>' +
        '<div class="df-sub">' + plan.done + ' of ' + plan.size + ' done today. A fixed set, most at risk first — it never piles up; whatever doesn’t fit waits its turn.</div>';
    } else {
      h += '<div class="df-num">✓<small>' + (plan.size ? 'done for today' : 'nothing due today') + '</small></div>' +
        '<div class="df-sub">' + (plan.size ? 'You’ve finished today’s ' + plan.size + '. Anything extra below is a bonus.' : 'Nothing is fading. Pick a module below to get ahead.') + '</div>';
    }
    h += (plan.behind ? '<div class="df-sub" style="color:var(--mx-orange)">To meet every principle before your exams you need a bit more time a day than you’ve set.</div>' : '') +
      '<div class="df-sub" style="color:var(--muted)">' + (streak ? streak + '-day streak' : 'Start a streak today') + '</div>' +
      '<button type="button" class="mx-btn mx-hot df-big" data-df="today"' + (plan.left ? '' : ' disabled') + '>Start today’s set ▸</button></div></div>';
    h += '<div class="df-sec"><h3>Or drill · 1 · Module</h3><span>Tap one, or leave it for a bit of everything</span></div><div class="df-mods">';
    mods.forEach(function (m) {
      var r = mxReadiness(m), left = mxDaysLeft(m), t = inSet(m);
      h += '<button type="button" class="mx-card df-mod' + (c.module === m ? ' on' : '') + '" data-df="mod" data-v="' + esc(m) + '" style="--df-acc:' + dfAcc(m) + '" aria-pressed="' + (c.module === m) + '">' +
        '<div class="df-mname">' + esc(mxLabel(m)) + '<span class="df-pct">' + r.score + '<small>%</small></span></div>' +
        '<div class="df-mline">' + r.n + ' principles · ' + r.fresh + ' not seen yet' + (t ? ' · ' + t + ' in today’s set' : '') + '</div>' + dfBandBar(r) +
        '<div class="df-mline" style="color:var(--muted)">' + (left === null ? 'Likely to remember on exam day' : left >= 0 ? 'Exam in ' + left + ' day' + (left === 1 ? '' : 's') + ' · likely to remember on the day' : 'Exam passed') + '</div></button>';
    });
    h += '</div>';
    var step = 2;
    if (c.module) {
      var L = MX_LISTS.filter(function (x) { return x.module === c.module; })[0], list = L && mx.lists[L.id], ra = mxReadiness(c.module);
      h += '<div class="df-sec"><h3>' + (step++) + ' · Unit</h3><span>' + esc(mxLabel(c.module)) + ' — or all of it</span></div><div class="df-units">';
      h += '<button type="button" class="df-unit' + (!c.unit ? ' on' : '') + '" data-df="unit" data-v="0"><span class="mx-kicker">All</span><span class="df-ut">Every unit, due first</span>' + dfBandBar(ra) + '<span class="df-un">' + ra.n + '</span></button>';
      (list ? list.units : []).forEach(function (u) {
        var r = mxReadiness(c.module, u.n);
        h += '<button type="button" class="df-unit' + (c.unit === u.n ? ' on' : '') + '" data-df="unit" data-v="' + esc(u.n) + '"><span class="mx-kicker">Unit ' + esc(u.n) + '</span><span class="df-ut">' + esc(u.title) + '</span>' + dfBandBar(r) + '<span class="df-un">' + r.n + '</span></button>';
      });
      h += '</div>';
    }
    h += '<div class="df-sec"><h3>' + (step++) + ' · How</h3></div><div class="df-modes">';
    DF_MODES.forEach(function (m) {
      h += '<button type="button" class="df-mode' + (c.mode === m.id ? ' on' : '') + '" data-df="mode" data-v="' + m.id + '" aria-pressed="' + (c.mode === m.id) + '"><i>' + esc(m.icon) + '</i><b>' + esc(m.label) + '</b><small>' + esc(m.sub) + '</small></button>';
    });
    h += '</div><div class="df-sec"><h3>' + step + ' · How many</h3><span>Due ones come first, then new ones in poster order</span></div><div class="df-sizes">';
    [10, 20, 40].forEach(function (n) { h += '<button type="button" class="mx-btn df-size' + (c.n === n ? ' on' : '') + '" data-df="size" data-v="' + n + '" aria-pressed="' + (c.n === n) + '">' + n + '</button>'; });
    h += '</div><div class="mx-legend" style="margin-top:26px"><span><i class="mx-b-solid"></i>Solid for exam day</span><span><i class="mx-b-shaky"></i>Shaky</span><span><i class="mx-b-weak"></i>Weak</span><span><i class="mx-b-new"></i>Not seen yet</span></div></div>';
    df.st.body.innerHTML = h;
    var what = c.module ? mxLabel(c.module) + (c.unit ? ' · Unit ' + c.unit : '') : 'Everything';
    df.foot.hidden = false;
    df.foot.innerHTML = '<div class="df-fin"><div class="df-say">Drill: ' + esc(what) + ' · ' + esc(dfModeOf(c.mode).label) + ' · up to ' + c.n + '</div>' +
      '<button type="button" class="mx-btn mx-go df-big" data-df="start">Start drill ▸ <kbd>Enter</kbd></button></div>';
  }
  function dfProgHTML() {
    var s = df.s, h = '<div class="df-prog" aria-hidden="true">';
    s.steps.forEach(function (x) { h += '<i class="' + (x.g === 1 ? 'mx-b-weak' : x.g === 2 ? 'mx-b-shaky' : x.g === 3 ? 'mx-b-solid' : 'g4') + '"></i>'; });
    h += '<i class="cur"></i>';
    s.todo.forEach(function () { h += '<i></i>'; });
    return h + '</div>';
  }
  function dfStepsHTML(steps, mark, anim) {
    return '<ol class="df-steps' + (anim ? ' df-rev' : '') + '">' + steps.map(function (t) { return '<li>' + dfHlHTML(t, mark) + '</li>'; }).join('') + '</ol>';
  }
  function dfNailHTML(it, skipSteps) {
    var x = it.x; if (!x) return '';
    var h = '<section class="df-nail" aria-label="Nail it down"><div class="df-nail-h">Nail it down</div>';
    if (x.plain) h += '<div class="df-lab">In plain words</div><p class="df-plain">' + esc(x.plain) + '</p>';
    if (x.steps.length && !skipSteps) h += '<div class="df-lab">The elements <span>— all of them, in order</span></div>' + dfStepsHTML(x.steps, null, false);
    if (x.muddle) h += '<div class="df-muddle"><b>Don’t muddle</b>' + esc(x.muddle) + '</div>';
    if (x.eg) h += '<div class="df-lab">Example</div><p class="df-eg">' + esc(x.eg) + '</p>';
    h += mxBookMoreHtml(x);
    if (x.src.length) h += '<div class="df-src">Checked against: ' + x.src.map(function (r) { return '<a href="' + esc(r.u) + '" target="_blank" rel="noopener noreferrer">' + esc(r.t || r.u) + '</a>'; }).join(' · ') + '</div>';
    return h + '</section>';
  }
  function dfCardView(revealing, fresh) {
    var s = df.s, c = s.cur, it = mx.byId[c.id], band = mxBand(it), shown = c.phase !== 'ask';
    var total = s.steps.length + 1 + s.todo.length, no = s.steps.length + 1, steps = dfSteps(it);
    df.st.top.innerHTML = '<span class="df-count">' + no + ' / ' + total + '</span>';
    var stamp = c.kind === 'define' ? 'Define it' : c.kind === 'elements' ? 'The elements' : c.kind === 'name' ? 'Name it' : 'Who said it?';
    var h = '<div class="df-wrap">' + dfProgHTML() + (s.note && !s.steps.length ? '<p class="df-notice">' + esc(s.note) + '</p>' : '') +
      '<article class="mx-card df-card' + (fresh ? ' df-pop' : '') + '" tabindex="-1" style="--df-acc:' + dfAcc(it.module) + '">' +
      '<div class="df-ctop"><span class="mx-kicker"><i></i>' + esc(mxLabel(it.module)) + ' · Unit ' + esc(it.unit) + (it.unitTitle ? ' · ' + esc(it.unitTitle) : '') + '</span>' +
      '<span class="df-cband" title="' + esc(DF_BAND_SAY[band]) + '"><i class="df-sw mx-b-' + band + '"></i>' + esc(DF_BAND[band]) + '</span>' +
      '<span class="df-no">Nº ' + ('0' + (it.order + 1)).slice(-2) + '</span></div>' +
      '<div class="df-stamp">' + esc(stamp) + (c.again ? ' · again' : '') + '</div>';
    if (c.kind === 'name' && !shown) h += '<h3 class="df-head df-q">Which principle is this?</h3>';
    else h += '<h3 class="df-head mx-ink' + (c.kind === 'name' && revealing ? ' df-rev' : '') + '">' + esc(it.head) + '</h3>';
    h += '<div class="df-rule"></div>';
    if (c.kind === 'define' || c.kind === 'elements') {
      var el = c.kind === 'elements';
      if (!shown) {
        h += '<label class="df-lab" for="dfTyped">' + (el ? 'The ' + steps.length + ' elements, in order' : 'Your definition') + ' <span>optional to type — or just say it out loud</span></label>' +
          '<textarea id="dfTyped" class="df-ta df-lined" rows="4" placeholder="' + (el ? '1. …&#10;2. …&#10;3. …' : 'What does it mean? Type it, or say it and tap Reveal…') + '" spellcheck="true">' + esc(c.typed) + '</textarea>';
      } else {
        h += '<div' + (revealing ? ' class="df-rev"' : '') + '>';
        if (el) h += '<div class="df-lab">The elements <span>— all of them, in order</span></div>' + dfStepsHTML(steps, c.mark, revealing) + '<div class="df-lab">The definition</div><p class="df-def df-small df-lined">' + dfHlHTML(it.def, c.mark) + '</p>';
        else h += '<div class="df-lab">The definition</div><p class="df-def df-lined">' + dfHlHTML(it.def, c.mark) + '</p>';
        h += dfAuthHTML(it, '') + '</div>';
        if (c.typed) h += '<div class="df-you"><b>You wrote</b>' + esc(c.typed) + '</div>';
        h += dfMarkHTML(c) + dfNailHTML(it, el);
      }
    } else {
      if (c.kind === 'name') {
        h += '<div class="df-lab">The definition</div><p class="df-def df-lined">' + dfMaskedHTML(it, shown) + '</p>';
        if (!shown) {
          h += '<label class="df-lab" for="dfGiven">Its name</label><input id="dfGiven" class="df-in" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="The principle is called…" value="' + esc(c.given) + '">' +
            (c.hint ? '<div class="df-hint" aria-label="First letters">' + dfHintHTML(it.head) + '</div>' : '<button type="button" class="mx-btn mx-ghost mx-sm" style="margin-top:8px" data-df="hint">Show first letters</button>');
        }
      } else {
        h += '<div class="df-lab">The definition</div><p class="df-def df-lined">' + esc(it.def) + '</p>';
        if (!shown) h += '<label class="df-lab" for="dfGiven">Authority <span>a case or statute that says this</span></label><input id="dfGiven" class="df-in" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Name the case or statute…" value="' + esc(c.given) + '">';
        else h += '<div' + (revealing ? ' class="df-rev"' : '') + '>' + dfAuthHTML(it, c.which) + '</div>';
      }
      if (shown) h += dfVerdictHTML(c) + dfNailHTML(it, false);
    }
    h += '</article></div>';
    df.st.body.innerHTML = h;
    df.foot.hidden = false;
    if (!shown) {
      df.foot.innerHTML = c.kind === 'define' || c.kind === 'elements'
        ? '<div class="df-fin"><div class="df-say">Say it in your head or out loud first — the effort is what makes it stick.</div><button type="button" class="mx-btn mx-go df-big" data-df="reveal">Reveal ▸ <kbd>Space</kbd></button></div>'
        : '<div class="df-fin"><div class="df-say">Small typos are fine.</div><button type="button" class="mx-btn df-big" data-df="giveup">Show me</button><button type="button" class="mx-btn mx-go df-big" data-df="reveal">Check ▸ <kbd>Enter</kbd></button></div>';
    } else df.foot.innerHTML = dfGradeBar(it, c.suggest);
  }
  function dfAuthHTML(it, hit) {
    var a = dfAuths(it);
    return '<div class="df-lab">Authority</div>' + (a.length
      ? '<div class="df-auths">' + a.map(function (x) { return '<span class="df-auth' + (dfIsCase(x) ? ' case' : '') + (hit && x === hit ? ' hit' : '') + '">' + esc(x) + '</span>'; }).join('') + '</div>'
      : '<div class="df-none">No case or statute is listed for this one.</div>');
  }
  function dfVerdictHTML(c) {
    var it = mx.byId[c.id], v = c.verdict || 'missed';
    var say = c.kind === 'name'
      ? (v === 'knew' ? 'Right — that’s the one.' : v === 'partly' ? (c.hint ? 'You got there with the first letters.' : 'Nearly — part of the name is right.') : c.given ? 'Not this time.' : 'Now you’ve seen it — it’ll be back soon.')
      : (v === 'knew' ? 'Right — that’s the authority.' : v === 'partly' ? 'Close — that name is in more than one authority, so give the full name.' : c.given ? 'Not this one.' : 'Now you’ve seen it — it’ll be back soon.');
    var lab = v === 'knew' ? 'Right' : v === 'partly' ? 'Nearly' : 'Missed';
    return '<div class="df-verd df-rev"><span class="df-vst ' + v + '">' + lab + '</span><span class="df-vtx">' + esc(say) +
      (c.given && v !== 'knew' ? ' You wrote <i>“' + esc(dfClip(c.given, 14)) + '”</i>.' : '') +
      (c.kind === 'name' && v !== 'knew' ? ' It’s <b>' + esc(it.head) + '</b>.' : '') + '</span></div>';
  }
  function dfMarkHTML(c) {
    if (!c.typed) return '<p class="df-note">Compare it with what you said, then be honest with the grade — it decides when this comes back.</p>';
    if (c.busy) return '<div class="df-note"><span class="mx-busy"></span> Claude is marking your answer against this card only…</div>';
    if (c.noClaude || !dfClaude()) return '<p class="df-note" data-df-noclaude>Claude can’t mark answers here (it only works when the app is open in claude.ai), so compare what you wrote with the card and grade it yourself.</p>';
    if (c.markErr) return '<p class="df-note">' + esc(c.markErr) + '</p>';
    if (!c.mark) return '<div class="df-markrow"><button type="button" class="mx-btn" data-df="mark">✓ Mark my answer <kbd>M</kbd></button><span class="df-note">Checked against this card only — or just grade it yourself.</span></div>';
    var m = c.mark, lab = m.verdict === 'knew' ? 'Knew it' : m.verdict === 'partly' ? 'Partly' : 'Missed';
    var li = function (a) { return '<ul>' + a.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>'; };
    var h = '<div class="df-mark df-rev"><div class="df-verd" style="margin-top:0"><span class="df-vst ' + m.verdict + '">' + lab + '</span><span class="df-vtx">Marked against this card only.' + (m.missing.length ? ' The <mark class="df-hl-miss">orange</mark> parts above are what you left out.' : '') + '</span></div>';
    if (m.got.length) h += '<div class="df-mrow df-got"><b>You got</b>' + li(m.got) + '</div>';
    if (m.missing.length) h += '<div class="df-mrow df-miss"><b>Missing</b>' + li(m.missing) + '</div>';
    if (m.wrong.length) h += '<div class="df-mrow df-wrong"><b>Not quite</b><ul>' + m.wrong.map(function (w) { return '<li><s>' + esc(w.said) + '</s> → ' + esc(w.right) + '</li>'; }).join('') + '</ul></div>';
    if (m.tip) h += '<div class="df-tip">' + esc(m.tip) + '</div>';
    if (m.dropped) h += '<p class="df-note" data-df-dropped="' + m.dropped + '">' + m.dropped + ' line' + (m.dropped === 1 ? ' was' : 's were') + ' left out because ' + (m.dropped === 1 ? 'it' : 'they') + ' named law that isn’t on this card.</p>';
    return h + '</div>';
  }
  function dfGradeBar(it, sug) {
    return '<div class="df-fin"><div class="df-grades" role="group" aria-label="How well did you know it?">' + DF_GRADES.map(function (x) {
      return '<button type="button" class="df-g g' + x.g + (sug === x.g ? ' sug' : '') + '" data-df="grade" data-v="' + x.g + '"><kbd>' + x.g + '</kbd><b>' + x.label + '</b><small>' + esc(dfPreview(it, x.g)) + '</small></button>';
    }).join('') + '</div></div>';
  }
  function dfReportView() {
    var s = df.s, ids = s.order, moved = 0, groups = { soon: 0, today: 0, tomorrow: 0, week: 0, later: 0 }, now = Date.now();
    var eod = new Date(); eod.setHours(24, 0, 0, 0); var endToday = eod.getTime();
    var tiles = ids.map(function (id) {
      var it = mx.byId[id], b = mxBand(it), up = DF_RANK[b] > DF_RANK[s.before[id] || 'new'];
      if (up) moved++;
      var m = mxMemOf(it), due = m ? m[3] : now;
      if (due - now < 3600000) groups.soon++; else if (due < endToday) groups.today++; else if (due < endToday + DAY) groups.tomorrow++; else if (due < endToday + 7 * DAY) groups.week++; else groups.later++;
      return '<span class="df-tile' + (up ? ' up' : '') + '" data-band="' + b + '" title="' + esc(it.head + ' — ' + DF_BAND_SAY[b] + (up ? ' (moved up)' : '')) + '"><i class="df-sw mx-b-' + b + '"></i><span>' + esc(it.head) + '</span></span>';
    });
    var missed = ids.filter(function (id) { return (s.last[id] || 3) <= 2; });
    var pct = s.graded ? Math.round(100 * s.right / s.graded) : 0, streak = mxStreak(), plan = mxDayPlan();
    var head = !s.graded ? 'Nothing graded' : pct >= 85 ? 'Sharp.' : pct >= 60 ? 'Good work.' : 'That’s how it sticks.';
    var lede = !s.graded ? 'You closed the session before grading a card.' :
      s.right + ' of ' + s.graded + ' answers right' + (moved ? ', and ' + moved + ' principle' + (moved === 1 ? '' : 's') + ' moved up a band for exam day.' : '.') +
      (missed.length ? ' The ones you missed come back first — getting them wrong and then seeing the answer is part of learning them.' : '');
    var nd = [];
    if (groups.soon) nd.push(groups.soon + ' within the hour');
    if (groups.today) nd.push(groups.today + ' later today');
    if (groups.tomorrow) nd.push(groups.tomorrow + ' tomorrow');
    if (groups.week) nd.push(groups.week + ' this week');
    if (groups.later) nd.push(groups.later + ' after that');
    var h = '<div class="df-wrap df-rep"><div class="mx-kicker">Session report · ' + esc(dfModeOf(s.mode).label) + '</div>' +
      '<h1 class="mx-ink">' + esc(head) + '</h1><p class="df-lede">' + esc(lede) + '</p>' +
      '<div class="df-stats">' +
      '<div class="df-stat"><b data-df-stat="graded">' + s.graded + '</b><span>Graded</span></div>' +
      '<div class="df-stat blue"><b data-df-stat="right">' + s.right + '</b><span>Right</span></div>' +
      '<div class="df-stat"><b data-df-stat="time">' + dfMs(s.ms) + '</b><span>Time</span></div>' +
      '<div class="df-stat hot"><b data-df-stat="moved">' + moved + '</b><span>Moved up a band</span></div>' +
      '<div class="df-stat"><b data-df-stat="streak">' + streak + '</b><span>Day streak</span></div></div>' +
      '<div class="df-sec"><h3>This session’s principles</h3><span>in their band for exam day now</span></div><div class="df-strip">' + tiles.join('') + '</div>' +
      '<div class="mx-legend"><span><i class="mx-b-solid"></i>Solid</span><span><i class="mx-b-shaky"></i>Shaky</span><span><i class="mx-b-weak"></i>Weak</span><span><i class="mx-b-new"></i>New</span><span>▲ moved up</span></div>' +
      '<div class="df-sec"><h3>Next due</h3><span>the schedule never puts one after your exam</span></div><div class="df-next" data-df-next>' +
      (nd.length ? nd.map(function (x) { return '<span class="mx-chip">' + esc(x) + '</span>'; }).join('') : '<span class="mx-chip">—</span>') +
      '<span class="mx-chip" style="border-color:var(--mx-orange)">Today’s set: ' + (plan.left ? plan.left + ' left · ≈ ' + Math.max(1, plan.minutes) + ' min' : 'done ✓') + '</span></div>' +
      '<div class="df-acts">' +
      (missed.length ? '<button type="button" class="mx-btn mx-hot df-big" data-df="missed">↻ Again with the ' + missed.length + ' I missed</button>' : '') +
      '<button type="button" class="mx-btn mx-go df-big" data-df="more">Keep going ▸</button>' +
      '<button type="button" class="mx-btn df-big" data-df="done">Done</button></div></div>';
    df.st.body.innerHTML = h;
  }

  /* ---------- input ---------- */
  function dfClick(ev) {
    var e0 = df && df.eat; if (e0) { df.eat = null; if (Date.now() - e0.t < 400 && Math.abs(ev.clientX - e0.x) < 12 && Math.abs(ev.clientY - e0.y) < 12) return; }   // the click that follows a press already graded
    var b = ev.target.closest('[data-df]'); if (!b || !df || b.disabled) return;
    var a = b.getAttribute('data-df'), v = b.getAttribute('data-v'), c = df.cfg;
    if (a === 'mod') { c.module = c.module === v ? null : v; c.unit = 0; dfRender(); }
    else if (a === 'unit') { c.unit = +v || 0; dfRender(); }
    else if (a === 'mode') { c.mode = v; dfRender(); }
    else if (a === 'size') { c.n = +v; dfRender(); }
    else if (a === 'start') dfStart({});
    else if (a === 'today') dfStart({ today: true });
    else if (a === 'reveal') dfReveal();
    else if (a === 'giveup') { var inp = document.getElementById('dfGiven'); if (inp) inp.value = ''; dfReveal(); }
    else if (a === 'hint') { if (df.s && df.s.cur) { var gi = document.getElementById('dfGiven'); df.s.cur.given = gi ? gi.value : ''; df.s.cur.hint = true; dfRender(); var g2 = document.getElementById('dfGiven'); if (g2) g2.focus(); } }
    else if (a === 'mark') dfMark();
    else if (a === 'grade') dfGradeIt(+v);
    else if (a === 'missed') dfStart({ ids: df.s.order.filter(function (id) { return (df.s.last[id] || 3) <= 2; }) });
    else if (a === 'more') dfStart(df.s && df.s.cfg && df.s.cfg.today ? { today: true } : {});
    else if (a === 'done') df.st.close();
  }
  function dfKey(ev) {
    if (!df || !df.st || mxTopStage() !== df.st || (typeof topModal === 'function' && topModal())) return;
    var t = ev.target, inTa = t && t.id === 'dfTyped', inIn = t && t.id === 'dfGiven', k = ev.key;
    var c = df.s && df.s.cur, v = df.view, onBtn = t && t.closest && t.closest('button,a');
    if (k === 'Escape') {
      if (inTa || inIn) { t.blur(); ev.preventDefault(); ev.stopPropagation(); return; }
      if (v === 'card' && df.hadSetup) {
        ev.preventDefault(); ev.stopPropagation();
        if (df.s && df.s.graded) dfReport(); else { df.s = null; df.view = 'setup'; dfRender(); }
      }
      return;          // otherwise the stage closes (core)
    }
    if (ev.altKey || ((ev.ctrlKey || ev.metaKey) && k !== 'Enter')) return;
    if (inTa) { if (k === 'Enter' && !ev.shiftKey) { ev.preventDefault(); dfReveal(); } return; }
    if (inIn) { if (k === 'Enter') { ev.preventDefault(); dfReveal(); } return; }
    if (t && t.matches && t.matches('textarea,input,select')) return;
    if (v === 'setup') { if (k === 'Enter' && !onBtn) { ev.preventDefault(); dfStart({}); } return; }
    if (v !== 'card' || !c) return;
    if (c.phase === 'ask') {
      if ((k === ' ' || k === 'Enter') && !onBtn) {
        ev.preventDefault();
        if (c.kind === 'define' || c.kind === 'elements') dfReveal(); else { var inp = document.getElementById('dfGiven'); if (inp) inp.focus(); }
      }
      return;
    }
    if (c.phase !== 'shown') return;
    if (/^[1-4]$/.test(k)) { ev.preventDefault(); dfGradeIt(+k); }
    else if (k === 'm' || k === 'M') { ev.preventDefault(); dfMark(); }
    else if ((k === 'Enter' || k === ' ') && c.suggest && !onBtn) { ev.preventDefault(); dfGradeIt(c.suggest); }
  }
  function bindDefine() {
    if (!mxOn()) return;
    window.addEventListener('keydown', dfKey, true);
    if (window.visualViewport) window.visualViewport.addEventListener('resize', function () {
      var a = document.activeElement; if (df && a && (a.id === 'dfTyped' || a.id === 'dfGiven')) dfIntoView(a, 60);
    });
    if (window.__mxTest) window.__openDefine = openDefine;
    if (window.__mxTest) window.__df = { state: function () { return df; }, noClaude: function () { claudeCaps.sample = null; },
      nameCheck: dfNameCheck, whoCheck: function (g, id) { return dfWhoCheck(g, mx.byId[id]); }, when: dfWhen,
      safe: function (s, id) { return dfSafe(s, mx.byId[id]); }, clean: function (o, id, a) { return dfMarkClean(o, mx.byId[id], a); } };
  }
