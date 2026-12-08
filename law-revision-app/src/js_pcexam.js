  /* ------------------------------------------------------------------
     U13c. RATIO FM — EXAM QUESTION EPISODES (owner asked)
         The listener types an exam question (and optional leads, e.g. "Emily
         Jackson and Penney Lewis criticise the current approach"). Claude picks
         the relevant cards and says what they don't cover. If the episode needs
         more than the cards, the question goes to the RESEARCH DESK: a Claude
         Code session OUTSIDE the page (the page can't reach the web), which
         researches reputable legal sources and verifies every point
         (scripts/RESEARCH_DESK.md). Only then is the episode written, from the
         cards + the verified points, and a fact-check pass removes anything the
         cards or the research don't support before it is saved.
         Research records: main / a friend's own studio → `pcres/<id>` in their
         database; friends using the owner's studio → `studioq/<uid>/eps/<id>`
         with kind 'research' (counts as one of their 10 a week).
     ------------------------------------------------------------------ */
  pc.question = ''; pc.leads = ''; pc.qpick = null; pc.qbusy = false; pc.research = 'auto'; pc.theme = 'football'; pc.res = []; pc.drafting = {};

  /* ---- 1. which cards answer the question ---- */
  // The library index for the card pick. A big library is too much to send at once, so the cards are first ranked here by how
  // many of the question's words they share (name, topic, module, rule), and the best go up to a size budget.
  var PC_STOP = 'about above after again against also although among and answer answering approach area areas argue arguments around assess based been before being between both case cases change consider considering could critically current currently debate defined describe discuss does each either especially essay evaluate examine expected explain extent fully given have having into issue issues just law laws legal more most much must need only other particular present presenting question reference refer relation relevant should some such than that their them then there these they this those through under upon using what when where whether which while will with within would your'.split(' ');
  function pcExamWords(t) { var stop = {}; PC_STOP.forEach(function (w) { stop[w] = 1; }); return (String(t).toLowerCase().match(/[a-z]{4,}/g) || []).filter(function (w) { return !stop[w]; }).map(function (w) { return w.slice(0, 6); }); }
  function pcExamIndex(budget, text) {
    budget = budget || 45000;
    var qw = {}; pcExamWords(text != null ? text : pc.question + ' ' + pc.leads).forEach(function (w) { qw[w] = (qw[w] || 0) + 1; });
    var rows = state.entries.filter(function (e) { return e.ratio || e.facts; }).map(function (e) {
      var head = pcExamWords(e.name + ' ' + e.topic + ' ' + (MODULE_LABEL[e.module] || '')), body = pcExamWords(vdClip(e.ratio || e.facts, 400)), sc = 0, seen = {};
      head.forEach(function (w) { if (qw[w] && !seen[w]) { sc += 3; seen[w] = 1; } });
      body.forEach(function (w) { if (qw[w] && !seen[w]) { sc += 1; seen[w] = 1; } });
      return { e: e, sc: sc + (e.key ? 0.5 : 0), line: '[' + e.id + '] ' + (MODULE_LABEL[e.module] || '') + ' | ' + vdClip(e.topic, 60) + ' | ' + e.type + ' | ' + vdClip(e.name, 90) };
    });
    // Whole topics that match go in together, so a topic's leading cases aren't split up.
    var topicSc = {}; rows.forEach(function (r) { var k = r.e.module + '|' + r.e.topic; topicSc[k] = Math.max(topicSc[k] || 0, r.sc); });
    rows.forEach(function (r) { r.sc += (topicSc[r.e.module + '|' + r.e.topic] || 0) * 0.5; });
    rows.sort(function (a, b) { return b.sc - a.sc; });
    var out = [], n = 0;
    for (var i = 0; i < rows.length && n + rows[i].line.length < budget; i++) { out.push(rows[i].line); n += rows[i].line.length + 1; }
    return out.join('\n');
  }
  function pcExamPickPrompt(budget) {
    return ['PODCAST CARD PICK',
      'A law student wants a revision podcast that helps them answer this exam question:', '"' + pc.question.trim() + '"',
      pc.leads.trim() ? 'They also want it to include: "' + pc.leads.trim() + '"' : '',
      'From their library below, choose the cards a strong answer would use (at most ' + PC_MAX_CARDS + ', most important first): the leading cases, statutes and principles, and any card on the specific context the question names. Leave out cards that are only loosely related.',
      'Then judge honestly how well those cards ALONE cover what a top answer needs (the law, the arguments for and against, academic views, reform, and the context the question names). "cover": "good" only if nothing important is missing; "partial" if some parts are missing; "thin" if most is missing. In "needs", list in a few words each what is missing (e.g. "academic criticism of the duty to act", "reform proposals", "how the law applies to doctors"). Name no case or academic you are not sure of.',
      'Reply with ONLY JSON: {"ids": ["card ids"], "cover": "good|partial|thin", "needs": ["..."]}',
      '', 'LIBRARY (id | module | topic | type | name; the cards most likely to be relevant):', pcExamIndex(budget)].filter(Boolean).join('\n');
  }
  function pcExamPick() {
    if (!pc.question.trim() || pc.qbusy) return;
    if (!claudeCaps.sample) { toast('Finding cards uses Claude, which works when the app is opened in claude.ai.', { type: 'error' }); return; }
    pc.qbusy = true; pc.excluded = {}; pcExamPoolUI();
    var asked = pc.question.trim();
    var ask = function (budget) { return claudeCaps.sample.json(pcExamPickPrompt(budget), { cache: false, modelTier: 'quick' }); };
    var tryAt = function (budget) { return ask(budget).then(null, function (err) { if (err && err.code === 'prompt_too_large' && budget > 3000) return tryAt(Math.floor(budget / 3)); throw err; }); };
    tryAt(45000).then(function (r) {
      var have = {}; state.entries.forEach(function (e) { have[e.id] = true; });
      pc.qpick = { q: asked, ids: arr(r && r.ids, PC_MAX_CARDS, 120).filter(function (id) { return have[id]; }), cover: ['good', 'partial', 'thin'].indexOf(r && r.cover) !== -1 ? r.cover : 'partial', needs: arr(r && r.needs, 8, 160) };
    }, function (err) { toast(sampleErrorText(err), { type: 'error' }); }).then(function () { pc.qbusy = false; if (pc.view === 'new') renderPodcast(); });
  }
  function pcExamPool() {
    if (!pc.qpick || pc.qpick.q !== pc.question.trim()) return [];
    var by = {}; state.entries.forEach(function (e) { by[e.id] = e; });
    return pc.qpick.ids.map(function (id) { return by[id]; }).filter(Boolean);
  }
  function pcExamPoolUI() { var el = $('#pcPool'), go = $('#pcFoot [data-pc="make"]'); if (el) el.innerHTML = pcExamPoolHTML(); if (go) go.disabled = !pcMakeOk(); }
  function pcExamPoolHTML() {
    if (pc.qbusy) return '<p><span class="spinner"></span> Claude is reading your question and picking the cards that answer it…</p>';
    if (!pc.question.trim()) return '<p class="muted">Write your question above, then find the cards that answer it.</p>';
    if (!pc.qpick || pc.qpick.q !== pc.question.trim()) return '<button type="button" class="btn btn-primary" data-pc="qpick">🔍 Find my cards for this question</button>' + (pc.qpick ? ' <span class="muted">The question has changed.</span>' : '');
    var all = pcExamPool(), used = all.filter(function (e) { return !pc.excluded[e.id]; }).length, q = pc.qpick;
    var cov = { good: 'Your cards cover this question well.', partial: 'Your cards cover part of this question.', thin: 'Your cards only cover a little of this question.' }[q.cover];
    return '<div class="pc-cover-note ' + q.cover + '"><b>' + cov + '</b>' + (q.needs.length ? ' Missing: ' + esc(q.needs.join('; ')) + '.' : '') + ' <button type="button" class="btn btn-sm btn-ghost" data-pc="qpick">Pick again</button></div>' +
      (all.length ? '<div class="vd-pool-head">The show will use <b>' + plural(used, 'card') + '</b>. Untick any you don\'t want:</div><div class="vd-pool-list">' +
        all.map(function (e) { return '<label class="vd-pool-card"><input type="checkbox" data-pccard="' + esc(e.id) + '"' + (pc.excluded[e.id] ? '' : ' checked') + '><span><b>' + esc(e.name) + '</b><small>' + esc(MODULE_LABEL[e.module] + ' · ' + e.topic) + '</small></span></label>'; }).join('') + '</div>'
        : '<p class="muted">None of your cards are about this question, so the episode will rely on the research.</p>');
  }
  function pcMakeOk() {
    if (!claudeCaps.sample) return false;
    if (pc.mode !== 'question') return pcPool().length > 0;
    if (!pc.qpick || pc.qpick.q !== pc.question.trim()) return false;
    return pcPool().length > 0 || pcWillResearch();
  }

  /* ---- 2. research: who can do it, and whether this episode needs it ---- */
  // 'main' = the owner's studio; 'own' = a friend's own studio; 'shared' = a friend using the owner's studio; '' = none here.
  function pcResWhere() {
    if (store.mode !== 'cloud' || !claudeCaps.db) return '';
    if (EDITION !== 'friends') return 'main';
    if (pc.own && pc.own.on) return 'own';
    return pcSharedOn() ? 'shared' : '';
  }
  function pcWillResearch() {
    if (pc.mode !== 'question' || pc.research === 'off' || !pcResWhere()) return false;
    if (pc.research === 'on') return true;
    var q = pc.qpick;
    return !q || q.cover !== 'good' || q.needs.length > 0 || pc.leads.trim().length > 0 ||
      /for and against|argument|critic|evaluat|assess|discuss|reform|academic|view|debate|to what extent|consider|justif/i.test(pc.question);
  }
  function pcResHTML() {
    var where = pcResWhere(), w = where === 'shared' ? pcWeek() : null;
    var note = !where ? (EDITION === 'friends' ? 'Research needs your app saved to claude.ai (ask the app\'s owner for Editor access), so this episode will use your cards only.' : 'Research needs the app opened in claude.ai, so this episode will use your cards only.')
      : where === 'main' ? 'Your studio helper researches it online, on reputable legal sources only (legislation, judgments, the Law Commission, academics\' own published work), and double-checks every point. Then the episode is written from your cards and the checked research. Usually 10-20 minutes.'
      : where === 'own' ? 'Your own studio researches it online and double-checks every point the next time it runs; then the episode is written from your cards and the checked research.'
      : 'The studio researches it online and double-checks every point (it checks every hour, 8am to 10pm); then the episode is written from your cards and the checked research. It counts as one of your ' + PC_WEEK_CAP + ' studio episodes this week (' + w.left + ' left).';
    var b = function (v, l) { return '<button type="button" class="seg-btn' + (pc.research === v ? ' on' : '') + '" data-pc="res" data-r="' + v + '">' + l + '</button>'; };
    return '<div class="form-field"><span class="lbl">Research beyond my cards</span><div class="seg">' + b('auto', 'When needed') + b('on', 'Always') + b('off', 'Never') + '</div>' +
      '<small class="muted">' + esc(note) + ' Nothing is used unless it has been checked against its source; anything that can\'t be checked is left out.</small></div>';
  }
  // The cards, briefly, for the research desk (a friend's cards are private, so they travel with the request).
  function pcResCards(pool) {
    var n = 0;
    return pool.map(function (e) { return { n: e.name, t: e.type, c: s_(e.citation, 120), r: vdClip(e.ratio || e.facts, 420) }; }).filter(function (c) { n += c.n.length + c.r.length; return n < 22000; });
  }
  function pcResSend(pool, th) {
    var where = pcResWhere(), id = uid('pc'), at = nowISO();
    var rec = { id: id, question: s_(pc.question.trim(), 8000), leads: s_(pc.leads.trim(), 4000), theme: pcThemeOf(th || pc.theme), length: pc.length, module: (pool[0] && pool[0].module) || '',
      cardIds: pool.map(function (e) { return e.id; }), needs: pc.qpick ? pc.qpick.needs : [], cards: pcResCards(pool), model: pc.studioModel, at: at, status: 'queued' };
    var go = where === 'shared'
      ? claudeCaps.db._raw.collection('studioq').doc(pc.uid).set({ at: at }).then(function () { return pcSqRef().doc(id).set({ kind: 'research', podId: id, title: s_(rec.question, 120), at: at, status: 'queued', rq: rec }); })
      : claudeCaps.db.collection('pcres').doc(id).set(rec);
    return go.then(function () {
      if (where !== 'shared') pcStudioPoke();
      pc.res = pc.res.filter(function (r) { return r.id !== id; }).concat([pcResClean(rec, where === 'shared')]);
      pc.view = 'list'; renderPodcast();
      toast(where === 'main' ? 'Sent to the research desk. Your episode appears here once the research is checked and the show is written (usually 10-20 minutes; keep the app open to have it written straight away).'
        : 'Sent to the research desk. Your episode appears here once the research is checked and the show is written.', { type: 'success', timeout: 10000 });
    });
  }

  /* ---- 3. the research records, and writing the episode once the research is back ---- */
  function pcResClean(x, shared) {
    if (!x || typeof x !== 'object' || typeof x.id !== 'string') return null;
    return { id: x.id, shared: !!shared, question: s_(x.question, 8000), leads: s_(x.leads, 4000), theme: pcThemeOf(x.theme), length: x.length === 'quick' ? 'quick' : 'full', module: s_(x.module, 30),
      cardIds: arr(x.cardIds, PC_MAX_CARDS, 120), status: s_(x.status, 20), error: s_(x.error, 300), at: s_(x.at, 40), brief: x.brief && typeof x.brief === 'object' ? x.brief : null };
  }
  function pcResStart(db) {
    if (EDITION === 'friends' && !(db && db._raw)) return;
    db.collection('pcres').onSnapshot(function (snap) {
      var mine = snap.docs.map(function (d) { return pcResClean(d.data(), false); }).filter(Boolean);
      pc.res = pc.res.filter(function (r) { return r.shared; }).concat(mine);
      pcResChanged();
    }, function () { /* no research */ });
  }
  // From the shared queue (studioq) snapshot.
  function pcResFromQueue(docs) {
    var shared = docs.filter(function (x) { return x.kind === 'research' && x.rq; }).map(function (x) { var r = pcResClean(Object.assign({}, x.rq, { status: x.status, error: x.error, brief: x.brief }), true); return r; }).filter(Boolean);
    pc.res = pc.res.filter(function (r) { return !r.shared; }).concat(shared);
    pcResChanged();
  }
  function pcResChanged() {
    pc.res.forEach(function (r) {
      if (r.status === 'ready' && r.brief && !pc.drafting[r.id] && !state.podcasts.some(function (p) { return p.id === r.id; })) pcResDraft(r);
    });
    if (!$('#pcModal').hidden && pc.view === 'list') renderPodcast();
  }
  function pcResDone(r) {
    if (r.shared) return Promise.resolve();   // the queue document becomes the recording request (or is marked done) by pcDraft
    return claudeCaps.db.collection('pcres').doc(r.id).delete().then(null, function () {});
  }
  function pcResDraft(r, noBrief) {
    if (!claudeCaps.sample) return;
    var by = {}; state.entries.forEach(function (e) { by[e.id] = e; });
    var pool = r.cardIds.map(function (id) { return by[id]; }).filter(Boolean);
    var brief = noBrief ? null : pcBriefClean(r.brief);
    if (!brief && !pool.length) {
      pc.drafting[r.id] = 'failed:' + (noBrief ? 'none of your cards are about this question.' : 'nothing could be verified from a reputable source, and none of your cards cover this question, so there is nothing reliable to make it from.');
      if (!$('#pcModal').hidden && pc.view === 'list') renderPodcast();
      return;
    }
    pc.drafting[r.id] = 'writing';
    if (!$('#pcModal').hidden && pc.view === 'list') renderPodcast();
    toast('The research for “' + vdClip(r.question, 60) + '” is checked. Writing your episode…', { timeout: 6000 });
    pcDraft({ id: r.id, pool: pool, label: r.question, len: r.length, theme: r.theme, question: r.question, leads: r.leads, brief: brief, module: r.module, res: r }).then(function () {
      delete pc.drafting[r.id]; pc.res = pc.res.filter(function (x) { return x.id !== r.id; }); return pcResDone(r);
    }, function (err) {
      pc.drafting[r.id] = 'failed:' + (err && err.message ? err.message : sampleErrorText(err));
      if (!$('#pcModal').hidden && pc.view === 'list') renderPodcast();
    });
  }
  function pcBriefClean(b) {
    if (!b || !Array.isArray(b.points)) return null;
    var pts = b.points.slice(0, 40).map(function (x, i) {
      if (!x || typeof x !== 'object' || !x.text) return null;
      var url = typeof x.url === 'string' && /^https:\/\//.test(x.url) ? x.url.slice(0, 500) : '';
      return { id: /^r\d{1,3}$/.test(x.id) ? x.id : 'r' + (i + 1), kind: s_(x.kind, 20), text: s_(x.text, 600), who: s_(x.who, 120), work: s_(x.work, 240), title: s_(x.title, 240), url: url, quote: s_(x.quote, 500) };
    }).filter(function (x) { return x && x.url; });
    return pts.length ? { points: pts, unconfirmed: (Array.isArray(b.unconfirmed) ? b.unconfirmed : []).slice(0, 10).map(function (u) { return { lead: s_(u && u.lead, 200), why: s_(u && u.why, 300) }; }) } : null;
  }
  function pcResListHTML() {
    var rs = pc.res.filter(function (r) { return !state.podcasts.some(function (p) { return p.id === r.id; }); });
    if (!rs.length) return '';
    return '<div class="pc-resroom"><h4>🔎 In the research room</h4>' + rs.map(function (r) {
      var d = pc.drafting[r.id], st;
      if (d === 'writing') st = '<span class="spinner"></span> Research checked — writing the episode and fact-checking it…';
      else if (d && d.indexOf('failed:') === 0) st = '<span class="warn">The episode couldn\'t be written: ' + esc(d.slice(7)) + '</span> <button type="button" class="btn btn-sm" data-pc="resRetry" data-id="' + esc(r.id) + '">Try again</button>';
      else if (r.status === 'failed') st = '<span class="warn">The research couldn\'t be completed' + (r.error ? ': ' + esc(r.error) : '') + '</span> <button type="button" class="btn btn-sm" data-pc="resCards" data-id="' + esc(r.id) + '">Make it from my cards only</button>';
      else if (r.status === 'ready') st = 'Research checked. It is written as soon as the app is open (it is now).';
      else st = '<span class="spinner"></span> ' + (r.status === 'researching' ? 'Researching and checking every point…' : 'Waiting for the research desk…');
      return '<div class="rn-item"><div class="rn-item-text"><b>' + esc(vdClip(r.question, 140)) + '</b><span>' + PC_THEMES[r.theme].icon + ' ' + esc(PC_THEMES[r.theme].show) + ' · ' + (r.length === 'quick' ? 'Quick refresher' : 'Full episode') + '</span><small>' + st + '</small></div>' +
        (r.shared ? '' : '<div class="rn-item-tools"><button type="button" class="btn btn-sm btn-ghost" data-pc="resDel" data-id="' + esc(r.id) + '">Cancel</button></div>') + '</div>';
    }).join('') + '</div>';
  }

  /* ---- 4. the fact-check before the episode is saved ---- */
  function pcCheckPrompt(segs, pool, brief) {
    return ['PODCAST FACT CHECK',
      'You are a meticulous legal fact-checker for a revision podcast. A law student will rely on it in an exam, so nothing false or unsupported may stay in.',
      'Check EVERY line that states a legal rule, a case name, the facts or outcome of a case, a statute or section, a date or a court, or that attributes a view or argument to a named person (an academic, a judge, a body such as the Law Commission).',
      'A line passes only if what it states is supported by the CARDS or the VERIFIED RESEARCH below. Plain-English simplification is fine. Analogies, jokes, banter and clearly invented teaching scenarios are fine, as long as they are not presented as real law or a real case.',
      'A view may be attributed to a named person ONLY if a research point with that person as "who" supports exactly that view. Overstating a view, a case or a rule is a failure.',
      'For each failing line, give a corrected line that keeps the same speaker and tone and says only what the sources support, or "" to cut it.',
      'Reply with ONLY JSON: {"fixes": [{"s": 0, "l": 0, "why": "", "text": ""}]} where s and l are the numbers before each line. If everything passes: {"fixes": []}.',
      '', 'SCRIPT:', segs.map(function (sg, i) { return sg.auto ? '' : sg.lines.map(function (l, j) { return 's' + i + '.l' + j + ' [' + l.who + '] ' + pcSay(l.text); }).join('\n') + (sg.quiz ? '\ns' + i + '.l99 [model answer shown on screen to the question "' + sg.quiz.q + '"] ' + sg.quiz.a : ''); }).filter(Boolean).join('\n'),
      '', 'CARDS:', pool.map(function (e) { return '- ' + e.name + (e.citation ? ' (' + e.citation + ')' : '') + ': ' + vdClip(e.facts, 400) + ' | ' + vdClip(e.ratio, 500); }).join('\n') || '(none)',
      '', 'VERIFIED RESEARCH:', brief ? brief.points.map(function (x) { return '- ' + x.id + ' [' + x.kind + ']' + (x.who ? ' ' + x.who : '') + (x.work ? ' (' + x.work + ')' : '') + ': ' + x.text; }).join('\n') : '(none)'].join('\n');
  }
  function pcFactCheck(segs, pool, brief, signal) {
    var ask = function () { return claudeCaps.sample.json(pcCheckPrompt(segs, pool, brief), { signal: signal, cache: false, modelTier: 'default' }); };
    return ask().then(null, function (err) { if (err && err.code === 'cancelled') throw err; return ask(); }).then(function (r) {
      if (!r || !Array.isArray(r.fixes)) throw new Error('the fact-check didn\'t answer properly');
      var fix = {}, n = 0;
      r.fixes.forEach(function (f) { if (f && typeof f.s === 'number' && typeof f.l === 'number') fix[f.s + '.' + f.l] = typeof f.text === 'string' ? f.text : ''; });
      var out = segs.map(function (sg, i) {
        if (sg.auto) return sg;
        var lines = [];
        sg.lines.forEach(function (l, j) {
          var k = i + '.' + j;
          if (!(k in fix)) { lines.push(l); return; }
          n++;
          var t = s_(fix[k].replace(/\s+/g, ' '), 1400).trim();
          if (t) lines.push(Object.assign({}, l, { text: t, over: false, under: false }));
        });
        // The on-screen model answer of a check-in (line 99): corrected, or the check-in loses its quiz if it can't be supported.
        var qz = sg.quiz;
        if (qz && (i + '.99') in fix) { n++; var qa = s_(fix[i + '.99'].replace(/\s+/g, ' '), 900).trim(); qz = qa ? Object.assign({}, qz, { a: qa }) : null; }
        return lines.length ? Object.assign({}, sg, { lines: lines, quiz: qz }) : null;
      }).filter(Boolean);
      return { segs: out, fixed: n };
    });
  }
  // Case names in the research count as known.
  function pcBriefNames(brief) {
    if (!brief) return [];
    var names = [], re = /\b((?:R \([A-Z][\w'&.-]*\) )?[A-Z][\w'&.-]*(?: [A-Z][\w'&.-]*){0,4}) (?:v|versus) ([A-Z][\w'&.-]*(?: [A-Z][\w'&.-]*){0,4})/g;
    brief.points.forEach(function (x) { var m, t = x.text + ' ' + x.title + ' ' + x.work; while ((m = re.exec(t))) names.push(m[1] + ' v ' + m[2]); });
    return names;
  }

  /* ---- 5. the episode's sources (shown under the episode, never read out) ---- */
  function pcRefsHTML(p) {
    var refs = p.refs || [];
    if (!refs.length) return '<p class="muted">This episode is based on your cards only.</p>';
    var lab = { law: 'The law', case: 'Cases', statute: 'Legislation', for: 'Arguments for the current law', against: 'Arguments against / criticism', academic: 'Academic views', reform: 'Reform', context: 'The context in the question' };
    var groups = {}; refs.forEach(function (r) { (groups[lab[r.kind] ? r.kind : 'law'] = groups[lab[r.kind] ? r.kind : 'law'] || []).push(r); });
    return '<p class="muted">Every point below was checked against its source before the episode was written. The hosts only used these and your cards.' + (p.question ? ' <b>Question:</b> ' + esc(p.question) : '') + '</p>' +
      Object.keys(lab).filter(function (k) { return groups[k]; }).map(function (k) {
        return '<div class="pc-sec"><h4>' + lab[k] + '</h4>' + groups[k].map(function (r) {
          return '<p class="pc-ref">' + (r.who ? '<b>' + esc(r.who) + '</b>' + (r.work ? ', <i>' + esc(r.work) + '</i>' : '') + ': ' : '') + esc(r.text) + ' <a href="' + esc(r.url) + '" target="_blank" rel="noopener">' + esc(r.title || 'Source') + ' ↗</a></p>';
        }).join('') + '</div>';
      }).join('') + (p.unconfirmed && p.unconfirmed.length ? '<div class="pc-sec"><h4>Left out (couldn\'t be verified)</h4>' + p.unconfirmed.map(function (u) { return '<p class="pc-ref muted"><b>' + esc(u.lead) + '</b>: ' + esc(u.why) + '</p>'; }).join('') + '</div>' : '');
  }
