  /* ------------------------------------------------------------------
     U11. REVISION POSTERS — up to 6 landscape A4 desk-reference sheets (open-book exam) that cover a
          reading, laid out as infographics (tile grid, flow map, mind map,
          timeline + case table; Claude picks the best mix), with a
          coverage check so nothing important is left out:
            1. INVENTORY  every point in the sources, page by page, each
                          with a priority (must / should / detail)
            2. PLAN       which page and layout each point goes on
            3. PAGE       each page written from its own points + pages
            4. CHECK      a separate pass compares each page with its
                          points and the source; FIX repairs it, CHECK
                          runs again; anything still missing is put back
                          in the page's "Also know" strip, word for word
                          from the inventory
            5. OUTCOMES   learning outcomes (if the reading lists them)
          Replaces the long "Standard" notes; older notes still open.
          Stored with the same rdoc / rdocpart storage (kind 'poster').
     ------------------------------------------------------------------ */
  var PS_STYLES = { tiles: 'Tile grid', flow: 'Flow map', mindmap: 'Mind map', cases: 'Timeline + case table' };
  var PS_TYPES = ['principle', 'test', 'case', 'statute', 'exception', 'definition', 'outcome'];
  var PS_PAL = ['#2f4b8f', '#6b3fa0', '#0f7a7a', '#c0582a', '#2b8a4e', '#8a5a00'];
  var PS_C = { ink: '#1d2433', muted: '#6a7286', line: '#d8dce5', soft: '#f3f4f8', red: '#c8372d', redBg: '#fdecea', green: '#2b8a4e', greenBg: '#e7f4ec', amber: '#b06a00', amberBg: '#fff4dc' };
  var PS_SRC_MAX = 40000;        // source characters sent with each page call
  var psBlobs = {};              // id → PDF blob (made on demand)

  var PS_RULES = [
    'You are making printable revision posters for a law conversion (PGDL) student: reference sheets that sit on their desk in an open-book exam. A glance must jog their memory and find the rule, the test or the case they need. The sheets must cover EVERYTHING important in the reading, so the student can trust them instead of re-reading the chapter.',
    'RULES:',
    '- Use ONLY the source pages given. Never invent a case, citation, year, court or section number. Copy names and citations as the source gives them; leave a citation empty if the source gives none.',
    '- Only if something essential is missing from the source may you add it, if you are certain, with "added": true. If unsure of a detail, set "unverified": true rather than guess.',
    '- UK spelling. Short, plain, exam-focused phrases, not prose: keyword first, no filler ("Duty owed to neighbours: those closely and directly affected", not "It was held that a duty of care is owed..."). No markdown, no emojis.',
    '- Summarise with judgment: say what each rule MEANS and why it matters in an answer, not just its name. Group related points so the structure of the topic is obvious at a glance.'
  ].join('\n');

  // MEMORY AIDS (owner asked): acronyms that are REAL words (e.g. FLED), checked locally (the letters spell the word) and by the
  // separate CHECK pass (a real dictionary word; every letter stands for an item the sources actually state). A failed one is dropped.
  var PS_MEMORY = [
    'The student remembers best with ACRONYMS that are real words (like FLED), so they can write them down at the start of an exam and unpack them.',
    '1. "recall" (printed as IN A NUTSHELL at the top of the sheet): ONE catchy line, at most 30 words, that makes the core rule of the sheet stick: a slogan, a rhyme, alliteration, a vivid picture, or a sentence built on the acronym (e.g. "FLED: Frequent, Local, Excessive and Drawn-out = a nuisance."). It must be legally accurate and agree with the sheet; never trade accuracy for a pun.',
    '2. "memory": AT LEAST ONE and at most 3 acronyms, for the lists on this sheet a student must recall in an exam (the elements of a test, the factors a court weighs, requirements, categories, exceptions, defences, remedies, the steps of an answer). Pick the lists that matter most.',
    '- "word" MUST be a real, everyday English word you would find in any standard dictionary (like FLED, CRASH, PACT, SLAPS, BRIDGE). Never an abbreviation, a name or a made-up letter string.',
    '- "letters": one entry per letter of the word, in order. "stands" is the word or short phrase the student memorises, and it must start with that letter. "means" is the item exactly as the sheet states it.',
    '- To make a real word you MAY use an accurate synonym or a short plain paraphrase with EXACTLY the same legal meaning (e.g. "Duration" as "Drawn-out" or "Length"), and you may reorder items whose order has no legal significance. Keep the order of steps that must be applied in order.',
    '- NEVER change a principle: never add, drop, merge or split an item, never use a word that shifts the legal meaning, and never stretch a word to fit. Every item of that list on the sheet must be in the acronym, and nothing that is not on the sheet.',
    '- Try hard: think of several candidate words for each list before giving up. Only if no honest real word works for a list, use kind "phrase" for it (a short memorable sentence whose words start with the items\' first letters, in "text", still with "letters").',
    '- If the student\'s own cards already give an acronym or mnemonic for a list, use theirs exactly as written.'
  ].join('\n');
  function psFocus(f) { return f ? 'FOCUS: these posters are ONLY about: "' + f + '". Leave out anything in the material below that is not about it.' : ''; }
  function psLine(it) { return it.id + ' [' + it.type + '|' + it.pri + '] ' + it.name + (it.cite ? ' ' + it.cite : '') + ' — ' + it.point + (it.topic ? ' (' + it.topic + ')' : '') + (it.page ? ' {' + it.page + '}' : ''); }

  function inventoryPrompt(chunk, srcTitles, part, of, focus) {
    return [
      'REVISION POSTERS — INVENTORY' + (of > 1 ? ' (part ' + part + ' of ' + of + ' of the reading)' : ''),
      PS_RULES, psFocus(focus), '',
      focus ? 'Pages marked [C1], [C2]… are the student\'s own revision cards (one card each); pages marked [S1:4] are pages of their reading that mention the topic. List every point about the focus from both; ignore everything else on those pages.' : '',
      'List EVERY point a student must know from these pages: every principle or rule, every legal test (one item per test, naming its elements), every case named anywhere (even in passing or in footnotes), every statute section, every exception or qualification, every key definition, and every learning outcome (only if the pages list learning outcomes; copy them word for word). Miss nothing: this list is used afterwards to prove the posters are complete.',
      'Priority: "must" = core rules, tests and leading cases that almost any exam answer on this topic needs; "should" = important supporting cases, exceptions and qualifications; "detail" = passing mentions, illustrations and minor points.',
      'Reply with ONLY JSON: {"title": "short title for the posters", "items": [{"type": "principle|test|case|statute|exception|definition|outcome", "name": "short label (a case name exactly as the source gives it)", "cite": "citation if the source gives one", "point": "the point in one short sentence (for a case: what it decided and why it matters)", "topic": "sub-topic", "page": "page ref like S1:4", "pri": "must|should|detail"}]}',
      'Use the page refs exactly as written in the markers at the start of each page.',
      '', 'SOURCES: ' + srcTitles, '', pagesText(chunk)
    ].join('\n');
  }
  function posterPlanPrompt(items, title, focus) {
    return [
      'REVISION POSTERS — PLAN',
      PS_RULES, psFocus(focus), '',
      'Below is the complete list of points from the reading: id [type|priority] label — point (sub-topic) {page}.',
      'Plan 1 to 6 landscape sheets that between them cover every point. Roughly one sheet per 15-22 points; never more than 6. A sheet must be easy to read when printed, so never crowd one: use another sheet instead. Choose the best layout for each page and mix layouts across the set:',
      '- "tiles": an overview grid of 2-5 coloured columns, one per element or sub-topic, each with its test, key cases and an exam trap. Best for the first page.',
      '- "flow": boxes and arrows in the order a legal test is applied, with exceptions branching off. Best for step-by-step tests.',
      '- "mindmap": one central idea with 4-8 branches, one per factor or category. Best for factors a court weighs.',
      '- "cases": a timeline plus a table with every case on one row (facts, held, use it when). Best for case-heavy sub-topics.',
      'Every id except learning outcomes must be assigned to exactly one page. Keep each sub-topic together.',
      'Reply with ONLY JSON: {"title": "' + (title ? title.replace(/"/g, "'") : 'short title') + '", "pages": [{"style": "tiles|flow|mindmap|cases", "title": "page title", "focus": "what this page covers", "ids": ["i1", "i2"]}]}',
      '', 'POINTS:', items.map(psLine).join('\n')
    ].join('\n');
  }
  var PS_PAGE_SHAPE = '{"title": "", "subtitle": "one line on how to use this page", "recall": "IN A NUTSHELL: the whole page in one or two sentences, the line that jogs the memory", "plan": ["answer plan: 3-6 short steps for applying this page in a problem or essay answer"],' +
    ' "hub": {"heading": "", "text": "", "points": []},' +
    ' "blocks": [{"label": "short tag, e.g. STEP 1, ELEMENT 2, YES, NO, EXCEPTION", "kind": "step|yes|no|branch", "heading": "", "test": "the test in one line (optional)", "points": [POINT], "trap": "optional exam trap", "ids": ["i3"]}],' +
    ' "timeline": [{"year": "", "name": "short case name", "tag": "2-4 word point"}],' +
    ' "rows": [{"group": "sub-topic", "name": "case name", "cite": "", "hook": "the memorable fact in at most 8 words", "facts": "one line", "held": "one line", "use": "use it when ...", "tag": "optional 1-2 word tag, e.g. CORE, NARROW", "ids": ["i7"], "added": false, "unverified": false}],' +
    ' "strip": [{"heading": "e.g. Statutes, Answer structure, Defences", "text": "", "ids": []}],' +
    ' "traps": ["exam trap"], "tips": ["exam tip"],' +
    ' "also": [{"name": "", "point": "one line", "ids": ["i9"]}]}' +
    '\nPOINT = {"lead": "bold lead-in (optional)", "case": "case name (optional)", "cite": "citation (optional)", "hook": "for a case: the memorable fact in at most 8 words, e.g. snail in a bottle of ginger beer", "text": "the rule or principle, at most about 25 words", "ids": ["i2"], "added": false, "unverified": false}';
  var PS_STYLE_HELP = {
    tiles: 'Layout "tiles": "blocks" are 2-5 columns side by side (one per element or sub-topic), each with "test", 2-6 points and a "trap" where useful. "strip": up to 3 small boxes along the bottom (e.g. statutes, answer structure, defences). Leave "hub", "timeline" and "rows" empty.',
    flow: 'Layout "flow": "blocks" are boxes joined by arrows in the order the test is applied (kind "step", or "yes" / "no" for outcome boxes), then exceptions or special rules with kind "branch". 4-10 short blocks. Leave "hub", "timeline" and "rows" empty.',
    mindmap: 'Layout "mindmap": "hub" is the central idea (its test and leading authority); "blocks" are 4-8 branches around it, one per factor or category. Leave "timeline" and "rows" empty.',
    cases: 'Layout "cases": "timeline" has up to 10 key cases in date order (only years the source gives); "rows" has one row per case, grouped by sub-topic ("group"). "blocks" may hold 0-3 short boxes for rules that are not cases. Leave "hub" empty.'
  };
  function posterPagePrompt(pg, n, of, items, others, pages, focus) {
    return [
      'REVISION POSTERS — PAGE ' + n + ' of ' + of + ': ' + pg.title,
      PS_RULES, psFocus(focus), '',
      'Write this poster page. ' + PS_STYLE_HELP[pg.style],
      'It is printed on landscape A4 at a comfortable reading size, so aim for about 300-420 words in total. Weigh and prioritise: "must" points get full treatment (rule + authority + why it matters); "should" points get a short line; "detail" points go in "also" as one-liners. Never drop a point to save space: shorten it instead (if it still runs over, the sheet continues on a second page rather than being squeezed).',
      'For every case give a "hook" (the memorable fact, what the student would picture) and, in "text", the principle it stands for. For a statute, put the section in "cite" and what it says in plain words. Fill "recall" (the page in a nutshell) and "plan" (how to use it in an answer).',
      'Every id listed below must appear in the "ids" of at least one block, point, row or "also" entry, and every case must be named. Add 1-2 exam traps and 1-2 exam tips.',
      'Reply with ONLY JSON in this shape (omit nothing, use empty values where a part is not used):', PS_PAGE_SHAPE,
      '', 'POINTS FOR THIS PAGE:', items.map(psLine).join('\n'),
      others.length ? '\nOTHER PAGES COVER (do not repeat them): ' + others.join('; ') : '',
      '', 'SOURCE PAGES:', pagesText(pages)
    ].join('\n');
  }
  function posterCheckPrompt(items, pageText, pages) {
    return [
      'REVISION POSTERS — CHECK',
      'You are checking one revision poster page against the list of points it must cover and against the source pages. Be strict: the student will rely on this poster instead of the reading.',
      'For each point: report it as "missing" if the poster does not state it, or compresses it so much that the rule or the case\'s significance is lost. Report it as "wrong" if the poster misstates the law compared with the source (wrong case for a rule, wrong outcome, wrong section, wrong element of a test).',
      'Reply with ONLY JSON: {"missing": ["i4"], "wrong": [{"id": "i6", "issue": "what is wrong and what the source says"}]}',
      '', 'POINTS:', items.map(psLine).join('\n'),
      '', 'POSTER (ids in square brackets show which point each part covers):', pageText,
      '', 'SOURCE PAGES:', pagesText(pages)
    ].join('\n');
  }
  function posterFixPrompt(pg, missing, wrong, pages, badMem) {
    return [
      'REVISION POSTERS — FIX',
      PS_RULES, '',
      'Fix this poster page. Add every missing point and correct every wrong one, keeping the same layout and a comfortable length (shorten lower-priority wording to make room; never drop a point). Put each point\'s id in the "ids" of the part that covers it.',
      missing.length ? 'MISSING:\n' + missing.map(psLine).join('\n') : '',
      wrong.length ? 'WRONG:\n' + wrong.map(function (w) { return psLine(w.item) + '\n   Problem: ' + w.issue; }).join('\n') : '',
      badMem && badMem.length ? 'MEMORY AIDS THAT FAILED THE CHECK (replace each with an honest one, or remove it):\n' + badMem.map(function (m) { return m.word + ': ' + m.issue; }).join('\n') + '\n' + PS_MEMORY : '',
      'Reply with ONLY JSON: the whole page in the same shape as below.',
      '', 'PAGE:', JSON.stringify(pg.content),
      '', 'SOURCE PAGES:', pagesText(pages)
    ].join('\n');
  }
  function posterOutcomesPrompt(outcomes, text) {
    return [
      'REVISION POSTERS — OUTCOMES',
      'For each learning outcome, decide whether these posters give a student what they need to achieve it, and say where (page number and box). If something is missing, say exactly what.',
      'Reply with ONLY JSON: {"outcomes": [{"n": 1, "covered": true, "where": "Page 1 · box name", "note": "what is missing, if anything"}]}',
      '', 'OUTCOMES:', outcomes.map(function (o, i) { return (i + 1) + '. ' + o.name; }).join('\n'),
      '', 'POSTERS:', text
    ].join('\n');
  }

  /* ---- cleaning ---- */
  function psIds(v) { return (Array.isArray(v) ? v : []).map(function (x) { return s_(x, 20).replace(/[^\w]/g, ''); }).filter(Boolean).slice(0, 60); }
  function psPoint(p) {
    if (typeof p === 'string') p = { text: p };
    if (!p || typeof p !== 'object') return null;
    var o = { lead: s_(p.lead, 120), case: s_(p.case, 200), cite: s_(p.cite, 120), hook: s_(p.hook, 140), text: s_(p.text, 500), ids: psIds(p.ids), added: p.added === true, unverified: p.unverified === true, notFound: p.notFound === true };
    return o.lead || o.case || o.text ? o : null;
  }
  function psBlock(b) {
    if (!b || typeof b !== 'object') return null;
    var o = { label: s_(b.label, 40), kind: ['step', 'yes', 'no', 'branch'].indexOf(b.kind) !== -1 ? b.kind : 'step', heading: s_(b.heading, 160), test: s_(b.test, 400), text: s_(b.text, 500),
      points: (Array.isArray(b.points) ? b.points : []).map(psPoint).filter(Boolean).slice(0, 12), trap: s_(b.trap, 300), ids: psIds(b.ids) };
    return o.heading || o.points.length || o.test || o.text ? o : null;
  }
  // A memory aid survives only if its letters really spell it: an acronym's word is one word of 3-12 letters, one entry per
  // letter in order, and each item ("stands", ignoring a leading the/a/an) starts with its letter. A phrase needs its text.
  function psFirst(t) { var w = String(t || '').trim().replace(/^(the|a|an)\s+/i, '').match(/[A-Za-z]/); return w ? w[0].toUpperCase() : ''; }
  function psMem(m) {
    if (!m || typeof m !== 'object') return null;
    var letters = (Array.isArray(m.letters) ? m.letters : []).map(function (x) { return x && s_(x.stands) ? { l: s_(x.l, 2).toUpperCase(), stands: s_(x.stands, 120), means: s_(x.means, 160) } : null; }).filter(Boolean).slice(0, 12);
    var o = { kind: m.kind === 'phrase' ? 'phrase' : 'acronym', word: s_(m.word, 20).replace(/[^A-Za-z]/g, '').toUpperCase(), for: s_(m['for'], 160), letters: letters, text: s_(m.text, 300), ids: psIds(m.ids) };
    var fits = letters.length >= 3 && letters.every(function (x) { return x.l.length === 1 && psFirst(x.stands) === x.l; });
    if (o.kind === 'acronym') {
      if (!/^[A-Z]{3,12}$/.test(o.word) || letters.length !== o.word.length || !fits || letters.map(function (x) { return x.l; }).join('') !== o.word) return null;
      o.text = '';
    } else {
      if (!o.text || (letters.length && !fits)) return null;
      o.word = '';
    }
    return o;
  }
  function psContent(c, style) {
    c = c && typeof c === 'object' ? c : {};
    var hub = c.hub && typeof c.hub === 'object' ? { heading: s_(c.hub.heading, 120), text: s_(c.hub.text, 400), points: (Array.isArray(c.hub.points) ? c.hub.points : []).map(psPoint).filter(Boolean).slice(0, 4), ids: psIds(c.hub.ids) } : null;
    return {
      title: s_(c.title, 120), subtitle: s_(c.subtitle, 200), recall: s_(c.recall, 400), plan: arr(c.plan, 7, 160),
      hub: style === 'mindmap' && hub && (hub.heading || hub.text) ? hub : null,
      blocks: (Array.isArray(c.blocks) ? c.blocks : []).map(psBlock).filter(Boolean).slice(0, 12),
      timeline: style === 'cases' ? (Array.isArray(c.timeline) ? c.timeline : []).map(function (t) { return t && s_(t.name) ? { year: s_(t.year, 12), name: s_(t.name, 60), tag: s_(t.tag, 50) } : null; }).filter(Boolean).slice(0, 10) : [],
      rows: (Array.isArray(c.rows) ? c.rows : []).map(function (r) { return r && s_(r.name) ? { group: s_(r.group, 40), name: s_(r.name, 200), cite: s_(r.cite, 120), hook: s_(r.hook, 140), facts: s_(r.facts, 300), held: s_(r.held, 300), use: s_(r.use, 300), tag: s_(r.tag, 20), ids: psIds(r.ids), added: r.added === true, unverified: r.unverified === true, notFound: r.notFound === true } : null; }).filter(Boolean).slice(0, 24),
      strip: (Array.isArray(c.strip) ? c.strip : []).map(function (x) { return x && (s_(x.heading) || s_(x.text)) ? { heading: s_(x.heading, 60), text: s_(x.text, 500), ids: psIds(x.ids) } : null; }).filter(Boolean).slice(0, 3),
      traps: arr(c.traps, 3, 300), tips: arr(c.tips, 3, 300), tricks: c.tricks === true,
      also: (Array.isArray(c.also) ? c.also : []).map(function (a) { return a && s_(a.name) ? { name: s_(a.name, 160), point: s_(a.point, 300), ids: psIds(a.ids), restored: a.restored === true } : null; }).filter(Boolean).slice(0, 40),
      memory: (Array.isArray(c.memory) ? c.memory : []).map(psMem).filter(Boolean).slice(0, 3)
    };
  }
  function cleanPoster(d) {
    var items = (Array.isArray(d.items) ? d.items : []).map(function (it) {
      if (!it || !s_(it.name) || !s_(it.id)) return null;
      return { id: s_(it.id, 20), type: PS_TYPES.indexOf(it.type) !== -1 ? it.type : 'principle', name: s_(it.name, 300), cite: s_(it.cite, 160), point: s_(it.point, 500), topic: s_(it.topic, 120), page: s_(it.page, 20),
        pri: ['must', 'should', 'detail'].indexOf(it.pri) !== -1 ? it.pri : 'should', status: ['full', 'short', 'restored', 'flag', 'outcome'].indexOf(it.status) !== -1 ? it.status : 'full', where: s_(it.where, 160), issue: s_(it.issue, 400), notFound: it.notFound === true };
    }).filter(Boolean);
    return {
      v: 2, kind: 'poster', id: s_(d.id, 80) || uid('ps'), title: s_(d.title, 200) || 'Revision posters', module: MODULE_LABEL[modId(d.module)] ? modId(d.module) : '', createdAt: d.createdAt || nowISO(),
      sources: Array.isArray(d.sources) ? d.sources.slice(0, 20).map(function (x) { return { id: s_(x && x.id, 120), title: s_(x && x.title, 200) }; }) : [],
      pages: (Array.isArray(d.pages) ? d.pages : []).slice(0, 6).map(function (p) { var st = PS_STYLES[p && p.style] ? p.style : 'tiles'; return { style: st, title: s_(p && p.title, 120), content: psContent(p && p.content, st) }; }),
      items: items,
      outcomes: (Array.isArray(d.outcomes) ? d.outcomes : []).map(function (o) { return o && s_(o.outcome) ? { outcome: s_(o.outcome, 600), covered: o.covered !== false, where: s_(o.where, 200), note: s_(o.note, 600) } : null; }).filter(Boolean),
      checks: Math.max(0, Math.round(num(d.checks, 0))), focus: s_(d.focus, 300)
    };
  }

  /* ---- where each point ended up ---- */
  // Every place on a page that can carry ids, with a readable location and its text.
  function psParts(c, n) {
    var out = [], pre = 'Page ' + n + ' · ';
    var ptxt = function (p) { return [p.lead, p.case, p.cite, p.hook, p.text].filter(Boolean).join(' '); };
    if (c.hub) out.push({ ids: c.hub.ids.concat.apply(c.hub.ids, c.hub.points.map(function (p) { return p.ids; })), where: pre + 'centre', full: true, text: [c.hub.heading, c.hub.text].concat(c.hub.points.map(ptxt)).join(' ') });
    c.blocks.forEach(function (b) {
      var name = pre + (b.heading || b.label || 'box');
      out.push({ ids: b.ids, where: name, full: true, text: [b.label, b.heading, b.test, b.text, b.trap].concat(b.points.map(ptxt)).join(' ') });
      b.points.forEach(function (p) { out.push({ ids: p.ids, where: name, full: true, text: ptxt(p) }); });
    });
    c.rows.forEach(function (r) { out.push({ ids: r.ids, where: pre + 'case table', full: true, text: [r.name, r.cite, r.hook, r.facts, r.held, r.use].join(' ') }); });
    c.strip.forEach(function (s) { out.push({ ids: s.ids, where: pre + (s.heading || 'bottom strip'), full: true, text: s.heading + ' ' + s.text }); });
    c.also.forEach(function (a) { out.push({ ids: a.ids, where: pre + 'Also know', full: false, restored: a.restored, text: a.name + ' ' + a.point }); });
    return out;
  }
  function psMeans(x) { return x.means && normText(x.means) !== normText(x.stands) ? x.means : ''; }
  function psMemKey(t) { return String(t || '').replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 80); }
  function psMemLine(m) { return '- ' + (m.kind === 'acronym' ? m.word + ' = ' : '"' + m.text + '"' + (m.letters.length ? ' = ' : '')) + m.letters.map(function (x) { return x.l + ': ' + x.stands + (psMeans(x) ? ' (= ' + x.means + ')' : ''); }).join(', ') + (m.for ? ' (for: ' + m.for + ')' : ''); }
  function psPageText(c) {
    var L = [c.title, c.subtitle, c.recall ? 'IN A NUTSHELL: ' + c.recall : '', c.plan.length ? 'ANSWER PLAN: ' + c.plan.join(' > ') : ''];
    var pt = function (p) { return '- ' + [p.lead, p.case, p.cite, p.hook ? '(' + p.hook + ')' : '', p.text].filter(Boolean).join(' ') + (p.ids.length ? ' [' + p.ids.join(',') + ']' : ''); };
    if (c.hub) L.push('CENTRE: ' + c.hub.heading + ' — ' + c.hub.text, c.hub.points.map(pt).join('\n'));
    c.blocks.forEach(function (b) { L.push('BOX ' + [b.label, b.heading].filter(Boolean).join(': ') + (b.ids.length ? ' [' + b.ids.join(',') + ']' : '') + (b.test ? '\n  Test: ' + b.test : '') + (b.text ? '\n  ' + b.text : '') + (b.points.length ? '\n' + b.points.map(pt).join('\n') : '') + (b.trap ? '\n  Trap: ' + b.trap : '')); });
    if (c.rows.length) L.push('CASE TABLE:\n' + c.rows.map(function (r) { return '- ' + r.name + ' ' + r.cite + ' | ' + (r.hook ? r.hook + ' | ' : '') + r.facts + ' | ' + r.held + ' | ' + r.use + (r.ids.length ? ' [' + r.ids.join(',') + ']' : ''); }).join('\n'));
    c.strip.forEach(function (s) { L.push(s.heading + ': ' + s.text + (s.ids.length ? ' [' + s.ids.join(',') + ']' : '')); });
    if (c.traps.length) L.push('Traps: ' + c.traps.join(' | '));
    if (c.tips.length) L.push('Tips: ' + c.tips.join(' | '));
    if (c.memory.length) L.push('MEMORY:\n' + c.memory.map(psMemLine).join('\n'));
    if (c.also.length) L.push('ALSO KNOW:\n' + c.also.map(function (a) { return '- ' + a.name + ': ' + a.point + (a.ids.length ? ' [' + a.ids.join(',') + ']' : ''); }).join('\n'));
    return L.filter(Boolean).join('\n');
  }
  // Is this point really on the page? Its id must be there, and for a case or statute its name must be too.
  function psFind(it, parts) {
    var key = it.type === 'case' || it.type === 'statute';
    var hits = parts.filter(function (p) { return p.ids.indexOf(it.id) !== -1 && (!key || rnInSources(it.name, ' ' + normText(p.text) + ' ')); });
    if (!hits.length && key) hits = parts.filter(function (p) { return rnInSources(it.name, ' ' + normText(p.text) + ' ') && normText(it.name).length >= 6; });
    if (!hits.length) return null;
    var full = hits.filter(function (h) { return h.full; })[0];
    return full ? { where: full.where, status: 'full' } : { where: hits[0].where, status: hits[0].restored ? 'restored' : 'short' };
  }

  /* ---- posters on a topic or on anything typed in (owner asked: "realistically I will only want specific concepts and
         topics rather than an entire chapter"). The material is the owner's own cards (each one a page [C1], [C2]…) plus,
         if ticked, the pages of their sources in the same modules that mention it most ([S1:4]…). Everything else (the
         inventory, plan, pages, checks and coverage report) works exactly as for a chapter, with a FOCUS line in every
         prompt so nothing off-topic creeps in. A typed request has its cards chosen by Claude (quick tier) from a ranked
         index of the library, like an exam-question podcast; the list is shown with tick boxes before anything is made. ---- */
  var RN_MAX_CARDS = 60, RN_TOPIC_SRC_MAX = 40000;
  function rnLabel() {
    if (rn.mode === 'topic') { var t = vdTopics().filter(function (x) { return x.key === rn.topic; })[0]; return t ? t.topic + ' (' + MODULE_LABEL[t.module] + ')' : ''; }
    return rn.concept.trim();
  }
  function rnPicked() { return !!(rn.pick && rn.pick.q === rn.concept.trim()); }
  function rnPool(all) {
    var cards = [];
    if (rn.mode === 'topic') cards = state.entries.filter(function (e) { return topicKey(e) === rn.topic && (e.ratio || e.facts); });
    else if (rn.mode === 'concept' && rnPicked()) { var by = {}; state.entries.forEach(function (e) { by[e.id] = e; }); cards = rn.pick.ids.map(function (id) { return by[id]; }).filter(Boolean); }
    var seen = {};
    cards = cards.filter(function (e) { var k = normText(e.name); if (seen[k]) return false; seen[k] = true; return true; });
    return cards.filter(function (e) { return all || !rn.excluded[e.id]; }).slice(0, RN_MAX_CARDS);
  }
  function rnPickPrompt(budget) {
    return ['POSTER CARD PICK',
      'A law student wants printable revision posters (desk reference sheets for an exam) on exactly this:', '"' + rn.concept.trim() + '"',
      'From their library below, choose every card the posters need to cover that properly (at most ' + RN_MAX_CARDS + ', most important first): the rules, tests, leading cases and statutes on it, and the exceptions. Leave out cards that are only loosely related.',
      'Reply with ONLY JSON: {"ids": ["card ids"]}',
      '', 'LIBRARY (id | module | topic | type | name; the cards most likely to be relevant):', pcExamIndex(budget, rn.concept)].join('\n');
  }
  function rnPickCards() {
    var asked = rn.concept.trim();
    if (!asked || rn.pbusy) return Promise.resolve();
    rn.pbusy = true; rn.excluded = {}; if (rn.view === 'new') renderRn();
    var tryAt = function (budget) { return claudeCaps.sample.json(rnPickPrompt(budget), { cache: false, modelTier: 'quick' }).then(null, function (err) { if (err && err.code === 'prompt_too_large' && budget > 3000) return tryAt(Math.floor(budget / 3)); throw err; }); };
    return tryAt(45000).then(function (r) {
      var have = {}; state.entries.forEach(function (e) { have[e.id] = true; });
      rn.pick = { q: asked, ids: arr(r && r.ids, RN_MAX_CARDS, 120).filter(function (id) { return have[id]; }) };
      if (!rn.pick.ids.length) toast('None of your cards seem to cover that — try other words.', { timeout: 7000 });
    }, function (err) { toast(sampleErrorText(err), { type: 'error' }); }).then(function () { rn.pbusy = false; if (rn.view === 'new') renderRn(); });
  }
  function rnCardText(e) {
    return [e.name + (e.citation ? ' ' + e.citation : '') + ' (' + e.type + (e.key ? ', key' : '') + ')', 'Topic: ' + e.topic + ' · ' + (MODULE_LABEL[e.module] || ''),
      e.ratio ? 'Rule / principle: ' + e.ratio : '', e.facts ? 'Facts: ' + e.facts : '', e.strategy ? 'Exam use: ' + e.strategy : ''].filter(Boolean).join('\n');
  }
  // The cards as pages, then (optionally) the source pages in those modules that mention the topic most.
  function rnCardMaterial(cards, focus, useSrc) {
    var cardSrc = { id: 'cards', title: 'Your cards: ' + focus, module: cards[0] ? cards[0].module : '' };
    var cardPages = cards.map(function (e, i) { return { ref: 'C' + (i + 1), src: -1, text: rnCardText(e) }; });
    var mods = {}; cards.forEach(function (e) { mods[e.module] = true; });
    var list = useSrc ? state.sources.filter(function (x) { return mods[modId(x.module)]; }).slice(0, 12) : [];
    return Promise.all(list.map(function (m) { return loadSourceText(m.id).then(function (t) { return { id: m.id, title: m.title, module: m.module, text: t || '' }; }, function () { return null; }); })).then(function (got) {
      var srcs = got.filter(function (x) { return x && x.text.trim(); }), all = rnPages(srcs);
      var keys = {}; pcExamWords(focus + ' ' + cards.map(function (e) { return e.topic; }).join(' ')).forEach(function (w) { keys[w] = 1; });
      var kl = Object.keys(keys), need = kl.length >= 3 ? 2 : 1;
      var scored = all.map(function (p, i) { var t = {}; pcExamWords(p.text).forEach(function (w) { t[w] = 1; }); return { i: i, n: kl.filter(function (k) { return t[k]; }).length }; })
        .filter(function (x) { return x.n >= need; }).sort(function (a, b) { return b.n - a.n; });
      var keep = [], size = 0;
      scored.forEach(function (x) { if (size + all[x.i].text.length <= RN_TOPIC_SRC_MAX) { keep.push(x.i); size += all[x.i].text.length; } });
      keep.sort(function (a, b) { return a - b; });
      var used = {}, pages = keep.map(function (i) { used[all[i].src] = true; return all[i]; });
      var shown = srcs.filter(function (x, i) { return used[i]; });
      return { srcs: [cardSrc].concat(shown), pages: cardPages.concat(pages),
        titles: 'C1-C' + cards.length + ' = the student\'s own revision cards on ' + focus + (srcs.length ? '; ' + srcs.map(function (x, i) { return 'S' + (i + 1) + ' = ' + x.title; }).join('; ') : '') };
    });
  }

  /* ---- memory tricks (owner: "I really work well with acronyms"; IN A NUTSHELL should be a catchy memory trick) ----
     Its own step for each finished sheet (after the law on it has been checked): Claude writes a catchy nutshell and 1-3
     acronyms that are real words (accurate synonyms allowed, the principle never changed), then a separate strict check
     confirms each one; anything that fails goes back once with the reasons. Only what passes is printed. Also used by
     "Add memory tricks" for posters made before this existed. */
  function posterMemoryPrompt(text, n, title, feedback, kept) {
    return ['REVISION POSTERS — MEMORY TRICKS for sheet ' + n + ': ' + title,
      'You write the memory tricks for one finished revision sheet (below) for a law conversion (PGDL) student. Use ONLY what the sheet says.',
      PS_MEMORY,
      kept.length ? 'THESE ALREADY PASSED THE CHECK (keep them; do not repeat them): ' + kept.map(function (m) { return m.word || m.text; }).join(', ') : '',
      feedback ? 'YOUR LAST ATTEMPT FAILED THE CHECK. Fix these (a different word or a more accurate synonym), and give at least one acronym that passes:\n' + feedback : '',
      'Reply with ONLY JSON: {"recall": "the catchy nutshell line", "memory": [{"kind": "acronym", "word": "FLED", "for": "what it helps you remember, a few words", "letters": [{"l": "F", "stands": "Frequent", "means": "Frequency of the interference"}]}]}',
      '', 'SHEET:', text].filter(Boolean).join('\n');
  }
  function posterMemCheckPrompt(text, recall, cand) {
    return ['REVISION POSTERS — MEMORY CHECK',
      'You are a strict checker. A law student will rely on these memory tricks in an exam, so a wrong one is worse than none.',
      'For each acronym or phrase: (a) for an acronym, is the word a real everyday English word found in a standard dictionary (not an abbreviation, a name or a made-up string)? (b) does every letter\'s word start with that letter and mean the same IN LAW as the item it stands for, and is that item really on the sheet? A synonym or plain paraphrase is fine only if the legal meaning is unchanged. (c) is every item of that list on the sheet included, and nothing invented? (d) where the law applies the items in a set order, is that order kept?',
      'For the NUTSHELL: is it legally accurate and consistent with the sheet (nothing overstated, nothing wrong for the sake of a rhyme)?',
      'Reply with ONLY JSON: {"recall": {"ok": true, "issue": ""}, "memory": [{"word": "FLED", "ok": true, "issue": "what is wrong, if anything"}]}',
      '', 'NUTSHELL: ' + (recall || '(none)'), 'MEMORY TRICKS TO CHECK:', cand.length ? cand.map(psMemLine).join('\n') : '(none)',
      '', 'SHEET:', text].join('\n');
  }
  // run(prompt, label) → a promise of Claude's JSON reply. Never rejects except when cancelled: a failure just means fewer tricks.
  function psMemorise(pg, n, run) {
    var text = psPageText(Object.assign({}, pg.content, { memory: [] }));
    var kept = [], recall = '', feedback = '';
    var round = function (tries) {
      return run(posterMemoryPrompt(text, n, pg.content.title || pg.title, feedback, kept), 'Memory tricks for page ' + n + (tries ? ' (second try)' : '')).then(function (r) {
        var seen = {}; kept.forEach(function (m) { seen[psMemKey(m.word || m.text)] = true; });
        var cand = (Array.isArray(r && r.memory) ? r.memory : []).map(psMem).filter(function (m) { var k = m && psMemKey(m.word || m.text); if (!m || seen[k]) return false; seen[k] = true; return true; });
        var rc = s_(r && r.recall, 300), dropped = (Array.isArray(r && r.memory) ? r.memory.length : 0) - cand.length;
        return run(posterMemCheckPrompt(text, recall ? '' : rc, cand), 'Checking the memory tricks on page ' + n).then(function (c) {
          var v = {}, bad = [];
          (Array.isArray(c && c.memory) ? c.memory : []).forEach(function (x) { var k = psMemKey(x && (x.word || x.text)); if (k) v[k] = x.ok === true ? true : s_(x.issue, 300) || 'not confirmed'; });
          cand.forEach(function (m) { var k = psMemKey(m.word || m.text); if (v[k] === true) kept.push(m); else bad.push((m.word || m.text) + ': ' + (typeof v[k] === 'string' ? v[k] : 'not confirmed by the check')); });
          if (dropped > 0) bad.push(plural(dropped, 'acronym') + ' did not spell its word letter by letter (each letter\'s word must start with that letter).');
          if (!recall && rc) { if (c && c.recall && c.recall.ok === true) recall = rc; else bad.push('NUTSHELL "' + rc + '": ' + (c && c.recall && s_(c.recall.issue, 300) || 'not confirmed')); }
          var acr = kept.some(function (m) { return m.kind === 'acronym'; });
          if (!acr && !bad.length) bad.push('You gave no acronym: at least one real-word acronym is required.');
          if ((!acr || !recall) && tries < 1) { feedback = bad.join('\n'); return round(tries + 1); }
        });
      });
    };
    return round(0).then(null, function (err) { if (err && err.code === 'cancelled') throw err; }).then(function () {
      pg.content.memory = kept.slice(0, 3);
      if (recall) pg.content.recall = recall;
      pg.content.tricks = true;
    });
  }
  // For posters made before memory tricks existed (or to redo them): every sheet gets the step above, then the set is saved.
  function addPosterTricks(d, onStep) {
    var doc = JSON.parse(JSON.stringify(d)), n = doc.pages.length;
    var ask = function (prompt, tries) { return claudeCaps.sample.json(prompt, { cache: false }).then(null, function (err) { if (!tries && (!err || err.code === 'invalid_json' || err.code === 'unavailable' || err.code === 'rate_limited')) return ask(prompt, 1); throw err; }); };
    return doc.pages.reduce(function (pr, pg, i) {
      return pr.then(function () { return psMemorise(pg, i + 1, function (prompt, label) { onStep(label + ' of ' + n); return ask(prompt, 0); }); });
    }, Promise.resolve()).then(function () {
      doc = cleanPoster(doc); delete psBlobs[doc.id];
      return saveRnDoc(doc).then(function () { return doc; });
    });
  }

  /* ---- writing a set ---- */
  function startPoster() {
    var ids = rn.sel.slice(), byCards = rn.mode !== 'sources';
    if (!claudeCaps.sample) { toast('Posters are written by Claude, which works when the app is opened in claude.ai.', { type: 'error' }); return; }
    if (!byCards && !ids.length) { toast('Tick at least one source.'); return; }
    if (rn.mode === 'topic' && !rn.topic) { toast('Choose a topic first.'); return; }
    if (rn.mode === 'concept' && !rn.concept.trim()) { toast('Type what you want the posters to be about.'); return; }
    // A typed request whose cards haven't been found yet: find them first, then carry on.
    if (rn.mode === 'concept' && !rnPicked()) { rnPickCards().then(function () { if (rnPicked() && rnPool().length) startPoster(); }); return; }
    if (byCards && !rnPool().length) { toast('No cards to work from — tick at least one.'); return; }
    var job = rn.job = { ctl: new AbortController(), steps: [], error: '', done: false };
    rn.view = 'gen'; renderRn();
    var step = function (label) { var s = { label: label, state: 'run' }; job.steps.push(s); renderRnProgress(); return s; };
    var ask = function (prompt, s) {
      var go = function (tries) {
        return claudeCaps.sample.json(prompt, { signal: job.ctl.signal, cache: false }).then(null, function (err) {
          if (err && err.code === 'cancelled') throw err;
          if (tries < 1 && (!err || err.code === 'invalid_json' || err.code === 'unavailable' || err.code === 'rate_limited')) return new Promise(function (r) { setTimeout(r, 1500); }).then(function () { return go(tries + 1); });
          throw err;
        });
      };
      return go(0).then(function (r) { if (s) s.state = 'ok'; renderRnProgress(); return r; }, function (err) { if (s) s.state = 'bad'; renderRnProgress(); throw err; });
    };
    var pool = function (tasks) {
      var i = 0, results = [];
      var worker = function () { if (job.ctl.signal.aborted || i >= tasks.length) return Promise.resolve(); var k = i++; return tasks[k]().then(function (r) { results[k] = r; }, function (e) { if (e && e.code === 'cancelled') throw e; results[k] = { error: e }; }).then(worker); };
      return Promise.all([worker(), worker()]).then(function () { return results; });
    };
    var srcs, pages, norm, items = [], byId = {}, outcomes = [], doc, title = '', focus = byCards ? rnLabel() : '', cards = byCards ? rnPool() : [];
    var s0 = step(byCards ? 'Gathering your ' + plural(cards.length, 'card') + (rn.useSrc ? ' and the matching pages of your sources' : '') : 'Reading your sources');
    (byCards ? rnCardMaterial(cards, focus, rn.useSrc) : Promise.all(ids.map(function (id) { return loadSourceText(id).then(function (t) { var m = sourceById(id); return { id: id, title: m ? m.title : id, module: m ? m.module : '', text: t || '' }; }); })).then(function (list) {
      var ok = list.filter(function (s) { return s.text.trim(); });
      if (!ok.length) throw { code: 'empty', message: 'Those sources have no text to work from.' };
      return { srcs: ok, pages: rnPages(ok), titles: ok.map(function (s, i) { return 'S' + (i + 1) + ' = ' + s.title; }).join('; ') };
    })).then(function (got) {
      srcs = got.srcs; pages = got.pages;
      norm = ' ' + normText(pages.map(function (p) { return p.text; }).join(' ')) + ' ';
      s0.state = 'ok';
      var chunks = rnChunks(pages), titles = got.titles;
      return pool(chunks.map(function (c, i) { var s = step('Listing every point' + (byCards ? ' on ' + focus : ' in your sources') + (chunks.length > 1 ? ' (part ' + (i + 1) + ' of ' + chunks.length + ')' : '')); return function () { return ask(inventoryPrompt(c, titles, i + 1, chunks.length, focus), s); }; }));
    }).then(function (res) {
      var good = res.filter(function (r) { return r && !r.error && Array.isArray(r.items); });
      if (good.length < res.length) throw (res.filter(function (r) { return r && r.error; })[0] || {}).error || { code: 'invalid_json' };
      // Merge the lists; the same case or statute named in two parts is one point.
      var seen = {};
      good.forEach(function (r) {
        if (!title) title = s_(r.title, 200);
        r.items.forEach(function (x) {
          if (!x || !s_(x.name)) return;
          var type = PS_TYPES.indexOf(x.type) !== -1 ? x.type : 'principle';
          var k = type + ':' + normText(x.name) + (type === 'case' || type === 'statute' ? '' : ':' + normText(x.point).slice(0, 60));
          if (seen[k]) { if (x.pri === 'must') seen[k].pri = 'must'; return; }
          var it = { id: 'i' + (items.length + outcomes.length + 1), type: type, name: s_(x.name, 300), cite: s_(x.cite, 160), point: s_(x.point, 500), topic: s_(x.topic, 120), page: s_(x.page, 20).replace(/\s+/g, ''),
            pri: ['must', 'should', 'detail'].indexOf(x.pri) !== -1 ? x.pri : 'should' };
          seen[k] = it; byId[it.id] = it;
          (type === 'outcome' ? outcomes : items).push(it);
        });
      });
      if (!items.length) throw { code: 'empty', message: 'Claude couldn\'t find any points in those sources.' };
      var sp = step('Planning the posters (' + plural(items.length, 'point') + ' to cover)');
      return ask(posterPlanPrompt(items, rn.title || (byCards ? focus : ''), focus), sp);
    }).then(function (plan) {
      var pl = (Array.isArray(plan && plan.pages) ? plan.pages : []).slice(0, 6).map(function (p) { return { style: PS_STYLES[p && p.style] ? p.style : 'tiles', title: s_(p && p.title, 120) || 'Page', ids: psIds(p && p.ids).filter(function (id) { return byId[id] && byId[id].type !== 'outcome'; }) }; });
      if (!pl.length) pl = [{ style: 'tiles', title: title || 'Overview', ids: [] }];
      // Any point the plan forgot goes on the page that already holds most of its sub-topic.
      var placed = {}; pl.forEach(function (p) { p.ids = p.ids.filter(function (id) { if (placed[id]) return false; placed[id] = true; return true; }); });
      items.forEach(function (it) {
        if (placed[it.id]) return;
        var best = 0, score = -1;
        pl.forEach(function (p, i) { var n = p.ids.filter(function (id) { return byId[id].topic && byId[id].topic === it.topic; }).length; if (n > score) { score = n; best = i; } });
        pl[best].ids.push(it.id); placed[it.id] = true;
      });
      pl = pl.filter(function (p) { return p.ids.length; });
      if (!rn.title) title = s_(plan && plan.title, 200) || title;
      doc = { id: uid('ps'), title: rn.title || title, module: srcs.map(function (s) { return s.module; }).filter(Boolean)[0] || '', createdAt: nowISO(), focus: focus,
        sources: srcs.map(function (s) { return { id: s.id, title: s.title }; }), pages: [], items: items.concat(outcomes), outcomes: [], checks: 0 };
      // Write, check and (if needed) fix each page, two at a time.
      return pool(pl.map(function (p, i) {
        var mine = p.ids.map(function (id) { return byId[id]; });
        var others = pl.filter(function (q, j) { return j !== i; }).map(function (q) { return q.title; });
        var src = pagesFor(pages, mine.map(function (it) { return it.page; }), mine.map(function (it) { return it.name + ' ' + it.topic; })).filter(function (x, k, all) { return all.slice(0, k + 1).reduce(function (n, y) { return n + y.text.length; }, 0) <= PS_SRC_MAX; });
        var sw = step('Writing page ' + (i + 1) + ': ' + p.title + ' (' + PS_STYLES[p.style].toLowerCase() + ')');
        return function () {
          var pg = { style: p.style, title: p.title, content: null };
          var check = function (label) {
            var parts = psParts(pg.content, i + 1);
            var sc = step(label);
            // If Claude's check fails, our own check below still runs.
            return ask(posterCheckPrompt(mine, psPageText(pg.content), src), sc).then(null, function (err) { if (err && err.code === 'cancelled') throw err; return {}; }).then(function (r) {
              doc.checks++;
              var miss = psIds(r && r.missing).filter(function (id) { return byId[id] && p.ids.indexOf(id) !== -1; });
              // Also count anything our own check can't find on the page, whatever Claude said.
              mine.forEach(function (it) { if (!psFind(it, parts) && miss.indexOf(it.id) === -1) miss.push(it.id); });
              var wrong = (Array.isArray(r && r.wrong) ? r.wrong : []).map(function (w) { var id = s_(w && w.id, 20); return byId[id] && p.ids.indexOf(id) !== -1 ? { item: byId[id], issue: s_(w.issue, 400) } : null; }).filter(Boolean);
              // Memory aids: any the checker didn't pass (or didn't mention) count as failed. If Claude's check itself failed, none can stay.
              var verdict = {}; (Array.isArray(r && r.memory) ? r.memory : []).forEach(function (m) { var w = s_(m && (m.word || m.text), 300).replace(/[^A-Za-z]/g, '').toUpperCase(); if (w) verdict[w] = m.ok === true ? true : s_(m.issue, 300) || 'not confirmed'; });
              var badMem = pg.content.memory.map(function (m) { var k = (m.word || m.text).replace(/[^A-Za-z]/g, '').toUpperCase(), v = verdict[k]; return v === true ? null : { word: m.word || m.text, issue: typeof v === 'string' ? v : 'not confirmed by the check', m: m }; }).filter(Boolean);
              return { missing: miss.map(function (id) { return byId[id]; }), wrong: wrong, badMem: badMem };
            });
          };
          return ask(posterPagePrompt(p, i + 1, pl.length, mine, others, src, focus), sw).then(function (r) {
            pg.content = psContent(r, p.style);
            return check('Checking page ' + (i + 1) + ' against your sources');
          }).then(function (res) {
            if (!res.missing.length && !res.wrong.length && !res.badMem.length) return res;
            var sf = step('Fixing page ' + (i + 1) + ' (' + [res.missing.length ? plural(res.missing.length, 'missing point') : '', res.wrong.length ? plural(res.wrong.length, 'correction') : '', res.badMem.length ? plural(res.badMem.length, 'memory aid') : ''].filter(Boolean).join(', ') + ')');
            return ask(posterFixPrompt(pg, res.missing, res.wrong, src, res.badMem), sf).then(function (fixed) {
              var c = psContent(fixed, p.style);
              if (c.blocks.length || c.rows.length || c.hub) pg.content = c;
              return check('Checking page ' + (i + 1) + ' again');
            }, function (err) { if (err && err.code === 'cancelled') throw err; return res; });
          }).then(function (res) {
            // A memory aid that still hasn't passed the check is taken off: a wrong one is worse than none.
            var bad = res.badMem.map(function (b) { return b.m; });
            pg.content.memory = pg.content.memory.filter(function (m) { return bad.indexOf(m) === -1; });
            // Last resort: whatever is still missing goes into "Also know", word for word from the list of points.
            res.missing.forEach(function (it) { pg.content.also.push({ name: it.name + (it.cite ? ' ' + it.cite : ''), point: it.point, ids: [it.id], restored: true }); });
            res.wrong.forEach(function (w) {
              w.item.issue = w.issue;
              pg.content.also.push({ name: w.item.name + (w.item.cite ? ' ' + w.item.cite : ''), point: w.item.point, ids: [w.item.id], restored: true });
            });
            doc.pages[i] = pg;
            return psMemorise(pg, i + 1, function (prompt, label) { return ask(prompt, step(label)); });
          }, function (err) {
            if (err && err.code === 'cancelled') throw err;
            // The page couldn't be written: keep every point anyway, as a plain list.
            sw.state = 'bad'; renderRnProgress();
            pg.content = psContent({ title: p.title, subtitle: 'Claude couldn\'t lay this page out, so here are its points from your sources.', also: mine.map(function (it) { return { name: it.name + (it.cite ? ' ' + it.cite : ''), point: it.point, ids: [it.id], restored: true }; }) }, p.style);
            doc.pages[i] = pg;
          });
        };
      }));
    }).then(function () {
      doc.pages = doc.pages.filter(Boolean);
      // Final coverage: where did every point end up?
      var parts = [].concat.apply([], doc.pages.map(function (p, i) { return psParts(p.content, i + 1); }));
      var sf = step('Final coverage check');
      doc.items.forEach(function (it) {
        if (it.type === 'outcome') { it.status = 'outcome'; return; }
        var f = psFind(it, parts);
        if (it.issue) { it.status = 'flag'; it.where = f ? f.where : ''; }
        else if (f) { it.status = f.status; it.where = f.where; }
        else { // cannot happen after the restore step, but never let a point vanish silently
          var last = doc.pages[doc.pages.length - 1];
          last.content.also.push({ name: it.name, point: it.point, ids: [it.id], restored: true });
          it.status = 'restored'; it.where = 'Page ' + doc.pages.length + ' · Also know';
        }
        if ((it.type === 'case' || it.type === 'statute') && !rnInSources(it.name, norm)) it.notFound = true;
      });
      // Flag any case on the posters that isn't in the sources.
      doc.pages.forEach(function (p) {
        p.content.blocks.forEach(function (b) { b.points.forEach(function (pt) { if (pt.case && !rnInSources(pt.case, norm)) pt.notFound = true; }); });
        if (p.content.hub) p.content.hub.points.forEach(function (pt) { if (pt.case && !rnInSources(pt.case, norm)) pt.notFound = true; });
        p.content.rows.forEach(function (r) { if (!rnInSources(r.name, norm)) r.notFound = true; });
      });
      sf.state = 'ok';
      if (!outcomes.length) return;
      var so = step('Checking your learning outcomes');
      return ask(posterOutcomesPrompt(outcomes, doc.pages.map(function (p, i) { return 'PAGE ' + (i + 1) + '\n' + psPageText(p.content); }).join('\n\n')), so).then(function (r) {
        var got = Array.isArray(r && r.outcomes) ? r.outcomes : [];
        doc.outcomes = outcomes.map(function (o, i) { var g = got.filter(function (x) { return x && Math.round(num(x.n, 0)) === i + 1; })[0] || got[i] || {}; return { outcome: o.name, covered: g.covered !== false && !!(g.where || g.covered), where: s_(g.where, 200), note: s_(g.note, 600) }; });
      }, function (err) { if (err && err.code === 'cancelled') throw err; doc.outcomes = outcomes.map(function (o) { return { outcome: o.name, covered: false, where: '', note: 'Not checked.' }; }); });
    }).then(function () {
      doc = cleanPoster(doc);
      if (!doc.title) doc.title = srcs.map(function (s) { return s.title; }).join(' + ').slice(0, 200);
      var vs = step('Saving to your Revision posters');
      return saveRnDoc(doc).then(function () { vs.state = 'ok'; job.done = true; rn.doc = doc; rn.view = 'view'; renderRn(); renderRnCount();
        toast('Posters ready: “' + doc.title + '”.', { type: 'success' }); });
    }).then(null, function (err) {
      if (err && err.code === 'cancelled') return;
      if (err && (err.code === 'not_granted' || err.code === 'sampling_disabled')) claudeCaps.sample = null;
      job.error = err && err.message && err.code === 'empty' ? err.message : sampleErrorText(err);
      renderRnProgress();
    });
  }

  /* ---- coverage summary ---- */
  function psStats(d) {
    var pts = d.items.filter(function (it) { return it.type !== 'outcome'; });
    var c = function (st) { return pts.filter(function (it) { return it.status === st; }).length; };
    return { found: pts.length, full: c('full'), short: c('short'), restored: c('restored'), flag: c('flag'), notFound: pts.filter(function (it) { return it.notFound; }).length,
      must: pts.filter(function (it) { return it.pri === 'must'; }).length, mustFull: pts.filter(function (it) { return it.pri === 'must' && it.status === 'full'; }).length,
      outcomes: d.outcomes.length, outcomesOk: d.outcomes.filter(function (o) { return o.covered; }).length };
  }
  var PS_STATUS = { full: ['✓ on the poster', 'ok'], short: ['✓ one line (Also know)', 'ok'], restored: ['✓ put back by the check', 'warn'], flag: ['⚠ check this', 'bad'] };
  function posterCoverageHTML(d) {
    var st = psStats(d), pr = { must: 0, should: 1, detail: 2 };
    var rows = d.items.filter(function (it) { return it.type !== 'outcome'; }).slice().sort(function (a, b) { return pr[a.pri] - pr[b.pri] || a.id.localeCompare(b.id, 'en', { numeric: true }); });
    return '<div class="ps-sum">' +
      '<div><b>' + st.found + '</b><span>points found in your sources</span></div>' +
      '<div class="good"><b>' + (st.full + st.short + st.restored + st.flag) + '/' + st.found + '</b><span>on the posters</span></div>' +
      '<div class="good"><b>' + st.mustFull + '/' + st.must + '</b><span>must-know points in full</span></div>' +
      '<div' + (st.restored ? ' class="warn"' : '') + '><b>' + st.restored + '</b><span>left out at first, put back by the check</span></div>' +
      '<div' + (st.flag || st.notFound ? ' class="bad"' : '') + '><b>' + (st.flag + st.notFound) + '</b><span>to check yourself</span></div>' +
      (st.outcomes ? '<div' + (st.outcomesOk < st.outcomes ? ' class="warn"' : ' class="good"') + '><b>' + st.outcomesOk + '/' + st.outcomes + '</b><span>learning outcomes covered</span></div>' : '') + '</div>' +
      '<details class="ps-cov"' + (st.flag || st.notFound ? ' open' : '') + '><summary>Coverage check: every point found in your sources, and where it is on the posters</summary>' +
      '<div class="ps-table"><div class="ps-tr ps-th"><span>Point</span><span>Type</span><span>Priority</span><span>Source</span><span>Where on the posters</span><span>Status</span></div>' +
      rows.map(function (it) {
        var s = PS_STATUS[it.status] || PS_STATUS.full;
        return '<div class="ps-tr"><span><b>' + esc(it.name) + '</b>' + (it.point ? '<small>' + esc(it.point) + '</small>' : '') + (it.issue ? '<small class="bad">Check: ' + esc(it.issue) + '</small>' : '') + (it.notFound ? '<small class="bad">Not found in your sources — check</small>' : '') + '</span>' +
          '<span>' + esc(it.type) + '</span><span><i class="ps-pr ' + it.pri + '">' + it.pri.toUpperCase() + '</i></span><span>' + esc(it.page) + '</span><span>' + esc(it.where) + '</span><span class="' + s[1] + '">' + s[0] + '</span></div>';
      }).join('') + '</div>' +
      (d.outcomes.length ? '<h4 class="rn-sub">Learning outcomes</h4><div class="ps-table ps-out">' + d.outcomes.map(function (o) { return '<div class="ps-tr"><span>' + esc(o.outcome) + '</span><span class="' + (o.covered ? 'ok' : 'warn') + '">' + (o.covered ? '✓ ' : '⚠ ') + esc(o.where || (o.covered ? 'Covered' : 'Not fully covered')) + '</span><span>' + esc(o.note) + '</span></div>'; }).join('') + '</div>' : '') +
      '</details>';
  }
  function posterViewHTML(d) {
    return '<div class="ps-view"><div class="rn-cover"><h2>' + esc(d.title) + '</h2><p>' + (d.module ? esc(MODULE_LABEL[d.module]) + ' · ' : '') + plural(d.pages.length, 'page') + ' (' + d.pages.map(function (p) { return PS_STYLES[p.style]; }).join(', ') + ') · From: ' + esc(d.sources.map(function (s) { return s.title; }).join(', ')) + '</p></div>' +
      posterCoverageHTML(d) + '<div class="ps-preview" id="psPreview"><p class="muted"><span class="spinner"></span>Drawing the posters…</p></div></div>';
  }
  // Show the real PDF pages in the app (drawn by pdf.js, which the app already uses to read PDFs).
  function previewPoster(d) {
    var box = $('#psPreview'); if (!box) return;
    posterBlob(d).then(function (blob) { return blob.arrayBuffer(); }).then(function (buf) {
      return loadScript(LIBS.pdfWorker).then(function () { return loadScript(LIBS.pdf); }).then(function () { return window.pdfjsLib.getDocument({ data: new Uint8Array(buf), isEvalSupported: false }).promise; });
    }).then(function (pdf) {
      if (!$('#psPreview')) return;
      box.innerHTML = '';
      var w = Math.max(320, box.clientWidth || 800), n = 0;
      var next = function () {
        if (++n > pdf.numPages || !document.body.contains(box)) return;
        return pdf.getPage(n).then(function (pg) {
          var vp0 = pg.getViewport({ scale: 1 }), sc = w / vp0.width, dpr = Math.min(2, window.devicePixelRatio || 1), vp = pg.getViewport({ scale: sc * dpr });
          var cv = document.createElement('canvas'); cv.width = vp.width; cv.height = vp.height; cv.style.width = '100%'; cv.className = 'ps-page';
          box.appendChild(cv);
          return pg.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
        }).then(next);
      };
      return next();
    }).then(null, function () { if ($('#psPreview')) box.innerHTML = '<p class="muted">The preview couldn\'t be drawn here, but the PDF download still works.</p>'; });
  }

  /* ---- the PDF: desk-reference sheets (A4 landscape) ----
     Designed to be printed and read in an exam: white paper, dark text, colour only in thin rules and headings (little
     ink), a comfortable minimum size (body text never below 9.5pt), and generous spacing. A sheet that doesn't fit at that
     size carries on onto a second page instead of being squeezed. Every sheet: title, IN A NUTSHELL, the layout, then the
     answer plan, exam traps and tips, and "Also know" as a tidy list. Cases: name + citation, the memorable fact
     (the hook) and the principle. */
  var PS_W = 841.89 - 64;        // content width (A4 landscape, 32pt side margins)
  var PS_INK = '#1b2130', PS_SOFT = '#f6f7f9';
  var PS_ACC = ['#1f4e8c', '#6b3a96', '#0b6e66', '#9c4318', '#2a6e3a', '#7d5a00'];
  function psRuns(p, s, acc) {
    var r = [];
    if (p.lead) r.push({ text: p.lead + (p.text ? ': ' : ''), bold: true, color: PS_INK });
    if (p.text) r.push({ text: p.text });
    return r.concat(psFlags(p, s));
  }
  function psFlags(x, s) {
    var out = [];
    if (x.added) out.push({ text: '  (added, not in your reading)', italics: true, color: PS_C.amber, fontSize: 8 * s });
    if (x.unverified) out.push({ text: '  (unverified)', italics: true, color: PS_C.amber, fontSize: 8 * s });
    if (x.notFound) out.push({ text: '  (not in your sources — check)', italics: true, color: PS_C.red, fontSize: 8 * s });
    return out;
  }
  // A box with an optional thin outline or a coloured bar down its left side (no heavy fills).
  function psBox(stack, o) {
    return { table: { widths: ['*'], body: [[{ stack: stack, fillColor: o.fill || null }]] }, margin: o.margin || [0, 0, 0, 0], unbreakable: o.keep !== false,
      layout: { hLineWidth: function () { return o.line || 0; }, vLineWidth: function (i) { return o.left ? (i === 0 ? o.left : 0) : (o.line || 0); },
        hLineColor: function () { return o.color || PS_C.line; }, vLineColor: function () { return o.color || PS_C.line; },
        paddingLeft: function () { return o.pad == null ? 8 : o.pad; }, paddingRight: function () { return o.padR == null ? (o.pad == null ? 8 : o.pad) : o.padR; }, paddingTop: function () { return o.padY == null ? 5 : o.padY; }, paddingBottom: function () { return o.padY == null ? 5 : o.padY; } } };
  }
  function psTag(t, col, s) { return { text: t.toUpperCase(), bold: true, color: col, fontSize: 7.6 * s, characterSpacing: 0.25 }; }
  function psNote(kind, t, s) {
    var red = kind === 'trap', col = red ? PS_C.red : PS_C.green;
    return psBox([psTag(red ? 'Exam trap' : 'Exam tip', col, s), { text: t, margin: [0, 1.5, 0, 0] }], { left: 2.5, color: col, pad: 8, padY: 3 });
  }
  // One point: a case gets its own little entry (name and citation / the memorable fact / the principle); anything else is a bullet.
  function psPointNode(p, s, acc) {
    if (p.case) {
      var st = [{ text: [{ text: p.case, bold: true, color: acc }, p.cite ? { text: '  ' + p.cite, color: PS_C.muted, fontSize: 8 * s } : ''].concat(p.text || p.hook ? [] : psFlags(p, s)) }];
      if (p.hook) st.push({ text: p.hook, italics: true, color: '#4a5266', margin: [0, 0.5, 0, 0] });
      if (p.text || p.lead) st.push({ text: psRuns(p, s, acc), margin: [0, 0.8, 0, 0] });
      return { stack: st, margin: [0, 2.6 * s, 0, 2.6 * s], unbreakable: true };
    }
    var head = p.cite ? [{ text: '  ' + p.cite, color: PS_C.muted, fontSize: 8 * s }] : [];
    return { columns: [{ width: 10, text: '•', color: acc, bold: true }, { width: '*', text: psRuns(p, s, acc).concat(head) }], columnGap: 0, margin: [0, 1.8 * s, 0, 1.8 * s], unbreakable: true };
  }
  function psPoints(points, s, acc) { return points.map(function (p) { return psPointNode(p, s, acc); }); }
  function psTest(t, s, acc) { return psBox([psTag('The test', acc, s), { text: t, bold: true, margin: [0, 1.5, 0, 0] }], { left: 2.5, color: acc, fill: PS_SOFT, pad: 8, padY: 4, margin: [0, 2, 0, 4] }); }
  // A card: label, heading under a thin rule, the test, the points and a trap.
  function psCard(b, s, acc, o) {
    o = o || {};
    var col = b.kind === 'yes' ? PS_C.green : b.kind === 'no' ? PS_C.red : b.kind === 'branch' ? PS_C.amber : acc;
    var st = [];
    if (o.num) st.push({ columns: [{ width: 'auto', text: String(o.num), bold: true, color: col, fontSize: 19 * s, margin: [0, -3, 7, 0] }, { width: '*', stack: [b.label ? psTag((b.kind === 'yes' ? 'If yes  ' : b.kind === 'no' ? 'If no  ' : '') + b.label, col, s) : (b.kind === 'yes' || b.kind === 'no' ? psTag(b.kind === 'yes' ? 'If yes' : 'If no', col, s) : ''), { text: b.heading, bold: true, fontSize: 12 * s, color: PS_INK }] }] });
    else { if (b.label || b.kind === 'yes' || b.kind === 'no') st.push(psTag(b.label || (b.kind === 'yes' ? 'If yes' : 'If no'), col, s)); if (b.heading) st.push({ text: b.heading, bold: true, fontSize: 12 * s, color: PS_INK, margin: [0, 0.5, 0, 0] }); }
    st.push({ canvas: [{ type: 'line', x1: 0, y1: 0, x2: o.w || 150, y2: 0, lineWidth: 1.3, lineColor: col }], margin: [0, 3, 0, 3] });
    if (b.test) st.push(psTest(b.test, s, col));
    if (b.text) st.push({ text: b.text, margin: [0, 1, 0, 2] });
    st = st.concat(psPoints(b.points, s, col));
    if (b.trap) st.push({ text: [{ text: 'TRAP  ', bold: true, color: PS_C.red, fontSize: 7.6 * s, characterSpacing: 0.25 }, b.trap], margin: [0, 3, 0, 0] });
    return { stack: st, margin: [0, 0, 0, o.gap == null ? 10 : o.gap] };
  }
  // Lay cards out in rows of up to n columns.
  function psGrid(cards, n, s, acc, o) {
    o = o || {}; var out = [], gap = 18, w = (PS_W - gap * (n - 1)) / n;
    for (var i = 0; i < cards.length; i += n) {
      var row = cards.slice(i, i + n), cols = row.map(function (b, k) { return { width: w, stack: [psCard(b, s, o.pal ? PS_ACC[(i + k) % PS_ACC.length] : acc, { w: w, num: o.num ? i + k + 1 : 0 })] }; });
      while (cols.length < n) cols.push({ width: w, text: '' });
      out.push({ columns: cols, columnGap: gap });
    }
    return out;
  }
  function psCols(n) { return n <= 1 ? 1 : n === 2 ? 2 : n === 4 ? 2 : n <= 6 ? 3 : 4; }
  function psMain(p, s, acc) {
    var c = p.content, out = [];
    if (p.style === 'tiles') {
      var tiles = c.blocks.filter(function (b) { return b.kind !== 'branch'; }), extra = c.blocks.filter(function (b) { return b.kind === 'branch'; });
      out = out.concat(psGrid(tiles, tiles.length <= 4 ? Math.max(1, tiles.length) : 3, s, acc, { pal: true }));
      if (extra.length) out.push(psTag('Special rules & exceptions', PS_C.amber, s), { text: '', margin: [0, 3] }); 
      if (extra.length) out = out.concat(psGrid(extra, psCols(extra.length), s, acc));
    } else if (p.style === 'flow') {
      // The test in order: numbered steps in reading order (down, then across), outcomes marked IF YES / IF NO.
      var steps = c.blocks.filter(function (b) { return b.kind !== 'branch'; }), branches = c.blocks.filter(function (b) { return b.kind === 'branch'; });
      out.push(psTag('Apply in this order', acc, s), { text: '', margin: [0, 2] });
      out = out.concat(psGrid(steps, steps.length <= 3 ? Math.max(1, steps.length) : steps.length === 4 ? 4 : 3, s, acc, { num: true }));
      if (branches.length) { out.push({ canvas: [{ type: 'line', x1: 0, y1: 0, x2: PS_W, y2: 0, lineWidth: 0.6, lineColor: PS_C.line }], margin: [0, 0, 0, 6] }, psTag('Special rules & exceptions', PS_C.amber, s), { text: '', margin: [0, 2] }); out = out.concat(psGrid(branches, psCols(branches.length), s, acc)); }
    } else if (p.style === 'mindmap') {
      // The central idea across the top, the factors around it below.
      var hub = c.hub || { heading: p.title, text: '', points: [] };
      out.push(psBox([psTag('The central idea', acc, s), { text: hub.heading, bold: true, fontSize: 14 * s, color: PS_INK, margin: [0, 1, 0, 1] }, hub.text ? { text: hub.text, fontSize: 10.5 * s } : ''].concat(psPoints(hub.points, s, acc)), { line: 1.2, color: acc, pad: 10, padY: 7, margin: [0, 0, 0, 10] }));
      out.push(psTag('The factors', acc, s), { text: '', margin: [0, 2] });
      out = out.concat(psGrid(c.blocks, psCols(c.blocks.length), s, acc, { pal: true }));
    } else if (p.style === 'cases') {
      var tl = c.timeline, n = tl.length;
      if (n) {
        var dots = [{ type: 'line', x1: 0, y1: 5, x2: PS_W, y2: 5, lineWidth: 1, lineColor: acc }];
        tl.forEach(function (t, k) { dots.push({ type: 'ellipse', x: (k + 0.5) * PS_W / n, y: 5, r1: 3.5, r2: 3.5, color: '#ffffff', lineColor: acc, lineWidth: 1.3 }); });
        out.push({ columns: tl.map(function (t) { return { width: '*', text: t.year, alignment: 'center', bold: true, color: acc, fontSize: 9.5 * s }; }) });
        out.push({ canvas: dots, margin: [0, 1, 0, 2] });
        out.push({ columns: tl.map(function (t) { return { width: '*', alignment: 'center', fontSize: 8.4 * s, text: [{ text: t.name, bold: true }, t.tag ? { text: '\n' + t.tag, color: PS_C.muted } : ''] }; }), margin: [0, 0, 0, 10] });
      }
      if (c.rows.length) {
        var th = function (t) { return { text: t.toUpperCase(), bold: true, color: acc, fontSize: 7.6 * s, characterSpacing: 0.25 }; };
        var body = [[th('Case'), th('Remember it by'), th('Held / principle'), th('Use it when')]], grp = null;
        c.rows.forEach(function (r) {
          if (r.group && r.group !== grp) { grp = r.group; body.push([{ text: r.group.toUpperCase(), colSpan: 4, bold: true, color: acc, fontSize: 8.2 * s, characterSpacing: 0.25, margin: [0, 4, 0, 0] }, '', '', '']); }
          body.push([{ text: [{ text: r.name, bold: true, color: PS_INK }, r.cite ? { text: '\n' + r.cite, fontSize: 8 * s, color: PS_C.muted } : ''].concat(psFlags(r, s)) },
            { text: [r.hook ? { text: r.hook, italics: true } : '', r.hook && r.facts ? '\n' : '', r.facts ? { text: r.facts, color: '#4a5266' } : ''] },
            { text: r.held }, { text: [r.use, r.tag ? { text: '  ' + r.tag.toUpperCase(), bold: true, color: /narrow|limit|overrul/i.test(r.tag) ? PS_C.red : acc, fontSize: 7.6 * s } : ''] }]);
        });
        out.push({ table: { headerRows: 1, dontBreakRows: true, widths: ['22%', '22%', '31%', '25%'], body: body },
          layout: { hLineWidth: function (k) { return k === 1 ? 1.2 : 0.5; }, vLineWidth: function () { return 0; }, hLineColor: function (k) { return k === 1 ? acc : '#dfe2e8'; },
            paddingTop: function () { return 4 * s; }, paddingBottom: function () { return 4 * s; }, paddingLeft: function (k) { return k ? 7 : 0; }, paddingRight: function () { return 7; } } });
      }
      if (c.blocks.length) { out.push({ text: '', margin: [0, 6] }); out = out.concat(psGrid(c.blocks, psCols(c.blocks.length), s, acc, { pal: true })); }
    }
    return out;
  }
  // Memory words: the word large and spaced, then each letter (bold, in colour) with what it stands for. Thin outline, no fill.
  // Memory words: the word large and spaced, what it is for, then the letters in one run ("F Frequent · L Locality · …"),
  // each letter bold in colour and, where a synonym is used, the item it stands for after "=". Thin outline, no fill.
  function psMemBox(m, s, acc) {
    var st = [psTag(m.kind === 'acronym' ? 'Memory word' + (m.for ? ' · ' + m.for : '') : 'Memory trick' + (m.for ? ' · ' + m.for : ''), acc, s)];
    if (m.kind === 'acronym') st.push({ text: m.word, bold: true, color: acc, fontSize: 19 * s, characterSpacing: 3, margin: [0, 1, 0, 1] });
    else st.push({ text: '“' + m.text + '”', italics: true, color: PS_INK, fontSize: 11 * s, margin: [0, 2, 0, 2] });
    var run = [];
    m.letters.forEach(function (x, k) {
      if (k) run.push({ text: '   ·   ', color: PS_C.line });
      var whole = x.stands.charAt(0).toUpperCase() === x.l;   // "Frequent" → bold F + "requent"; "The locality" → "L The locality"
      run.push({ text: x.l + (whole ? '' : ' '), bold: true, color: acc, fontSize: 11 * s }, { text: whole ? x.stands.slice(1) : x.stands, color: PS_INK });
      if (psMeans(x)) run.push({ text: ' (= ' + x.means + ')', color: PS_C.muted, fontSize: 8.8 * s });
    });
    if (run.length) st.push({ text: run, margin: [0, 0.5, 0, 0] });
    return psBox(st, { line: 0.8, color: acc, pad: 9, padY: 5, margin: [0, 0, 0, 0] });
  }
  // The top band: IN A NUTSHELL (the catchy line) beside the memory words when they fit side by side, otherwise underneath.
  function psTopBand(c, s, acc) {
    var nut = c.recall ? psBox([psTag('In a nutshell', acc, s), { text: c.recall, fontSize: 11.5 * s, color: PS_INK, margin: [0, 1.5, 0, 0] }], { left: 3, color: acc, fill: PS_SOFT, pad: 10, padY: 6 }) : null;
    var mem = c.memory.map(function (m) { return psMemBox(m, s, acc); });
    if (!mem.length) return nut ? [Object.assign(nut, { margin: [0, 0, 0, 10] })] : [];
    if (nut && mem.length === 1) return [{ columnGap: 12, margin: [0, 0, 0, 10], columns: [{ width: '*', stack: [nut] }, { width: '*', stack: mem }] }];
    var row = { columnGap: 12, margin: [0, 0, 0, 10], columns: mem.map(function (b) { return { width: '*', stack: [b] }; }) };
    return nut ? [Object.assign(nut, { margin: [0, 0, 0, 8] }), row] : [row];
  }
  function psPageContent(d, p, n, of, s) {
    var c = p.content, acc = PS_ACC[(n - 1) % PS_ACC.length], out = [];
    out.push({ columns: [{ width: '*', stack: [psTag('Sheet ' + n + ' of ' + of + (d.module ? '  ·  ' + MODULE_LABEL[d.module] : ''), acc, s), { text: c.title || p.title, bold: true, color: PS_INK, fontSize: 21 * s, margin: [0, 1, 0, 0] }] },
      { width: 'auto', text: c.subtitle, color: PS_C.muted, fontSize: 9 * s, alignment: 'right', margin: [10, 14 * s, 0, 0] }] });
    out.push({ canvas: [{ type: 'line', x1: 0, y1: 2, x2: PS_W, y2: 2, lineWidth: 1, lineColor: acc }], margin: [0, 3, 0, 8] });
    out = out.concat(psTopBand(c, s, acc));
    out = out.concat(psMain(p, s, acc));
    // The bottom of the sheet: answer plan, statutes and other boxes, traps and tips, also know.
    var foot = [];
    if (c.plan.length) {
      var runs = []; c.plan.forEach(function (x, i) { if (i) runs.push({ text: '   ›   ', color: acc, bold: true }); runs.push({ text: (i + 1) + '  ', bold: true, color: acc }, { text: x }); });
      foot.push(psBox([psTag('Answer plan', acc, s), { text: runs, margin: [0, 2, 0, 0] }], { line: 0.8, color: acc, pad: 9, padY: 5, margin: [0, 0, 0, 8] }));
    }
    if (c.strip.length) foot.push({ columnGap: 18, margin: [0, 0, 0, 8], columns: c.strip.map(function (x) { return { width: '*', stack: [psTag(x.heading || 'Also', acc, s), { canvas: [{ type: 'line', x1: 0, y1: 0, x2: 60, y2: 0, lineWidth: 1, lineColor: acc }], margin: [0, 2, 0, 3] }, { text: x.text }] }; }) });
    var notes = c.traps.map(function (t) { return psNote('trap', t, s); }).concat(c.tips.map(function (t) { return psNote('tip', t, s); }));
    if (notes.length) foot.push({ columnGap: 14, margin: [0, 0, 0, 8], columns: notes.slice(0, 4).map(function (x) { return Object.assign({ width: '*' }, x); }) });
    if (c.also.length) {
      var k = c.also.length > 8 ? 3 : 2, per = Math.ceil(c.also.length / k), cols = [];
      for (var i = 0; i < k; i++) cols.push({ width: '*', stack: c.also.slice(i * per, (i + 1) * per).map(function (a) { return { text: [{ text: a.name, bold: true, color: PS_INK }, a.point ? { text: '  ' + a.point } : ''], margin: [0, 1.5, 0, 1.5] }; }) });
      foot.push({ stack: [psTag('Also know', acc, s), { canvas: [{ type: 'line', x1: 0, y1: 0, x2: PS_W, y2: 0, lineWidth: 0.6, lineColor: PS_C.line }], margin: [0, 2, 0, 3] }, { columns: cols, columnGap: 18 }], margin: [0, 0, 0, 4] });
    }
    if (foot.length) out.push({ text: '', margin: [0, 2] });
    return out.concat(foot);
  }
  function psDef(d, pages, scales, counts) {
    var content = [], starts = [], at = 1;
    pages.forEach(function (p, i) {
      starts.push(at); at += (counts && counts[i]) || 1;
      var nodes = psPageContent(d, p, i + 1, d.pages.length, scales[i]);
      content.push({ stack: nodes, fontSize: 10 * scales[i], pageBreak: i ? 'before' : undefined });
    });
    var sheetOf = function (pg) { var k = 0; for (var i = 0; i < starts.length; i++) if (pg >= starts[i]) k = i; return k; };
    return {
      pageSize: 'A4', pageOrientation: 'landscape', pageMargins: [32, 30, 32, 30], info: { title: d.title, subject: 'Revision posters', creator: 'Law Revision Repository' },
      header: function (cur) { var k = sheetOf(cur); if (!counts || cur === starts[k]) return null; return { text: [(pages[k].content.title || pages[k].title) + '  ', { text: '(continued)', italics: true }], color: PS_C.muted, fontSize: 8, margin: [32, 14, 32, 0] }; },
      footer: function (cur, total) { psDef.count = total; return { columns: [{ text: d.title + '  ·  From: ' + d.sources.map(function (x) { return x.title; }).join('; '), color: PS_C.muted, fontSize: 7 }, { text: 'Page ' + cur + ' of ' + total, alignment: 'right', color: PS_C.muted, fontSize: 7, width: 'auto' }], margin: [32, 8, 32, 0] }; },
      content: content, defaultStyle: { font: 'Roboto', fontSize: 10, lineHeight: 1.22, color: '#2a3142' }
    };
  }
  function psPages(def) { return new Promise(function (res, rej) { psDef.count = 0; try { window.pdfMake.createPdf(def).getBuffer(function () { res(psDef.count); }); } catch (e) { rej(e); } }); }
  // The largest comfortable size at which a sheet fits one page; never below 0.95 (body 9.5pt). If it still doesn't fit,
  // it continues onto another page rather than shrinking.
  var PS_SCALES = [1.1, 1.05, 1, 0.95];
  function psFit(d, p) {
    var i = 0;
    var tryAt = function () {
      return psPages(psDef(d, [p], [PS_SCALES[i]])).then(function (n) {
        if (n <= 1 || i === PS_SCALES.length - 1) return { s: PS_SCALES[i], n: Math.max(1, n) };
        i++; return tryAt();
      });
    };
    return tryAt();
  }
  function posterBlob(d) {
    if (psBlobs[d.id]) return Promise.resolve(psBlobs[d.id]);
    return loadScript(LIBS.pdfmake).then(function () { return loadScript(LIBS.pdfmakeFonts); }).then(function () {
      if (!window.pdfMake) throw new Error('The PDF maker couldn\'t load. Check your internet connection.');
      var safe = pdfSafe(d);
      return safe.pages.reduce(function (pr, p) { return pr.then(function (fs) { return psFit(safe, p).then(function (x) { return fs.concat([x]); }); }); }, Promise.resolve([])).then(function (fits) {
        return new Promise(function (res, rej) { try { window.pdfMake.createPdf(psDef(safe, safe.pages, fits.map(function (f) { return f.s; }), fits.map(function (f) { return f.n; }))).getBlob(function (b) { psBlobs[d.id] = b; res(b); }); } catch (e) { rej(e); } });
      });
    });
  }
  // The coverage check as its own printable PDF.
  function coverageDef(d) {
    var st = psStats(d), pr = { must: 0, should: 1, detail: 2 };
    var rows = d.items.filter(function (it) { return it.type !== 'outcome'; }).slice().sort(function (a, b) { return pr[a.pri] - pr[b.pri] || a.id.localeCompare(b.id, 'en', { numeric: true }); });
    var th = function (t) { return { text: t, bold: true, fontSize: 7.5, color: '#4a536a' }; };
    var lab = { full: 'Yes', short: 'Yes (one line)', restored: 'Yes (put back by the check)', flag: 'Check this' };
    var tile = function (big, l, col) { return psBox([{ text: String(big), bold: true, fontSize: 18, color: col || PS_C.ink }, { text: l, fontSize: 7.5, color: PS_C.muted }], { fill: PS_C.soft, pad: 7, padY: 5 }); };
    var content = [
      { text: 'Coverage check: ' + d.title, bold: true, fontSize: 17, margin: [0, 0, 0, 2] },
      { text: 'Every point Claude found in your sources, and where it is on your posters.  From: ' + d.sources.map(function (x) { return x.title; }).join('; '), color: PS_C.muted, fontSize: 8.5, margin: [0, 0, 0, 8] },
      { columnGap: 6, columns: [tile(st.found, 'points found in your sources'), tile((st.full + st.short + st.restored + st.flag) + '/' + st.found, 'on the posters', PS_C.green), tile(st.mustFull + '/' + st.must, 'must-know points in full', PS_C.green), tile(st.restored, 'put back by the check', st.restored ? PS_C.amber : null), tile(st.flag + st.notFound, 'to check yourself', st.flag + st.notFound ? PS_C.red : null)].concat(st.outcomes ? [tile(st.outcomesOk + '/' + st.outcomes, 'learning outcomes covered', st.outcomesOk < st.outcomes ? PS_C.amber : PS_C.green)] : []).map(function (x) { return Object.assign({ width: '*' }, x); }), margin: [0, 0, 0, 10] },
      { table: { headerRows: 1, widths: ['38%', '9%', '8%', '7%', '22%', '16%'], body: [[th('Point'), th('Type'), th('Priority'), th('Source'), th('Where on the posters'), th('On the posters?')]].concat(rows.map(function (it) {
        return [{ text: [{ text: it.name, bold: true }, it.point ? { text: '\n' + it.point, color: PS_C.muted, fontSize: 7.5 } : '', it.issue ? { text: '\nCheck: ' + it.issue, color: PS_C.red, fontSize: 7.5 } : '', it.notFound ? { text: '\nNot found in your sources — check', color: PS_C.red, fontSize: 7.5 } : ''] },
          it.type, { text: it.pri.toUpperCase(), bold: it.pri === 'must', fontSize: 7.5 }, it.page, it.where, { text: lab[it.status] || 'Yes', bold: true, color: it.status === 'flag' ? PS_C.red : it.status === 'restored' ? PS_C.amber : PS_C.green }];
      })) }, layout: { hLineWidth: function (i) { return i === 1 ? 1 : 0.3; }, vLineWidth: function () { return 0; }, hLineColor: function () { return PS_C.line; }, paddingTop: function () { return 3; }, paddingBottom: function () { return 3; } }, fontSize: 8.3 }
    ];
    if (d.outcomes.length) content.push({ text: 'Learning outcomes', bold: true, fontSize: 12, margin: [0, 12, 0, 4] }, { table: { headerRows: 1, widths: ['45%', '25%', '30%'], body: [[th('Outcome'), th('Where'), th('Note')]].concat(d.outcomes.map(function (o) { return [o.outcome, { text: (o.covered ? 'Covered: ' : 'Not fully: ') + o.where, color: o.covered ? PS_C.green : PS_C.amber }, o.note]; })) }, layout: 'lightHorizontalLines', fontSize: 8.3 });
    return { pageSize: 'A4', pageOrientation: 'landscape', pageMargins: [30, 26, 30, 30], content: content, defaultStyle: { font: 'Roboto', fontSize: 8.5, lineHeight: 1.15, color: PS_C.ink },
      footer: function (cur, total) { return { text: 'Coverage check  ·  ' + cur + ' / ' + total, alignment: 'right', fontSize: 6.5, color: PS_C.muted, margin: [30, 10, 30, 0] }; } };
  }
  function savePdf(blob, name) {
    name = name.replace(/[^\w\s–\-().,&']/g, '').replace(/\s+/g, ' ').trim().slice(0, 120) + '.pdf';
    if (claudeCaps.downloads) {
      return claudeCaps.downloads.save({ filename: name, data: blob }).then(null, function (err) {
        if (err && err.code === 'declined') return;
        throw new Error('This view can\'t save files. Open the app in claude.ai in a web browser to download the PDF.');
      });
    }
    var url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    return Promise.resolve();
  }
  function downloadPoster(d) { return posterBlob(d).then(function (b) { return savePdf(b, d.title + ' – posters'); }); }
  function downloadCoverage(d) {
    return loadScript(LIBS.pdfmake).then(function () { return loadScript(LIBS.pdfmakeFonts); }).then(function () {
      return new Promise(function (res, rej) { try { window.pdfMake.createPdf(coverageDef(pdfSafe(d))).getBlob(res); } catch (e) { rej(e); } });
    }).then(function (b) { return savePdf(b, d.title + ' – coverage check'); });
  }
