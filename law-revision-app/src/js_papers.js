  /* ------------------------------------------------------------------
     U16. PAST PAPERS — practice exam papers (owner, 17 Dec: "put them into the law revision app … its own section like
          JURIS, the quick tests, sort it"). The papers are the hub's own practice papers in ULaw's timed online exam layout
          (law-conversion-hub/past-papers/<module>/, built into `PP_DATA` by src/make_papers.py). They are NOT generated here
          and nothing is sent to Claude: the page only shows them, times an attempt and keeps the owner's answer and self-marks
          in THIS browser (`lawRevisionApp.v1.pastpapers`; never the database). Tabs per paper: Pre-reading / Question paper
          (the Schedule repeats the pre-reading, put back from the stored copy) / Mark scheme / My answer. While a timed attempt
          runs (2 h clock that keeps going when the window is closed, ⏸ pause), the mark scheme stays hidden until "Finish".
     ------------------------------------------------------------------ */
  var PP_KEY = 'lawRevisionApp.v1.pastpapers', PP_SECS = 2 * 60 * 60, PP_WORDS = 3500;
  var pp = { view: 'list', mod: 0, n: 1, tab: 'ad', timer: null, saveT: null, recs: null };
  if (window.__ppExpose) window.__pp = pp;   // tests only

  function ppRecs() {
    if (pp.recs) return pp.recs;
    var r = {};
    try { r = JSON.parse(localStorage.getItem(PP_KEY) || '{}') || {}; } catch (e) { r = {}; }
    pp.recs = (r && typeof r === 'object') ? r : {};
    return pp.recs;
  }
  function ppSaveNow() { clearTimeout(pp.saveT); try { localStorage.setItem(PP_KEY, JSON.stringify(ppRecs())); } catch (e) { /* private window: kept for this visit */ } }
  function ppSave() { clearTimeout(pp.saveT); pp.saveT = setTimeout(ppSaveNow, 600); }
  function ppMod() { return PP_DATA.modules[pp.mod] || PP_DATA.modules[0]; }
  function ppPaper() { var m = ppMod(); return m.papers[pp.n - 1] || m.papers[0]; }
  function ppKey(n) { return ppMod().key + '-' + (n || pp.n); }
  function ppRec(n) { var r = ppRecs(), k = ppKey(n); if (!r[k] || typeof r[k] !== 'object') r[k] = { a: '', b: '', bq: 'B1', marks: [] }; if (!Array.isArray(r[k].marks)) r[k].marks = []; return r[k]; }
  function ppPeek(n) { var r = ppRecs()[ppKey(n)]; return r && typeof r === 'object' ? r : null; }
  function ppUsed(rec) { return (rec.used || 0) + (rec.since ? Date.now() - rec.since : 0); }
  function ppLive(rec) { return !!(rec && rec.started && !rec.finished); }
  function ppWords(s) { var m = String(s || '').match(/[^\s]+/g); return m ? m.length : 0; }
  function ppClock(ms) {
    var neg = ms < 0, s = Math.floor(Math.abs(ms) / 1000), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60;
    return (neg ? '−' : '') + h + ':' + (m < 10 ? '0' : '') + m + ':' + (x < 10 ? '0' : '') + x;
  }

  /* ---- a small, safe Markdown renderer (everything is escaped first) ---- */
  function ppSlug(s) { return 'pp-a-' + String(s).toLowerCase().replace(/[*_`]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }
  function ppLink(text, url, n) {
    if (/^https:\/\//.test(url)) return '<a href="' + url + '" target="_blank" rel="noopener noreferrer">' + text + '</a>';
    var m = url.match(/^(?:\.\.\/)?(?:paper-(\d+)\/)?([123])-[a-z-]+\.md$/);
    if (m) return '<a href="#" data-pp-go="' + (m[1] || n || 1) + ':' + ['ad', 'qp', 'ms'][+m[2] - 1] + '">' + text + '</a>';
    var g = url.match(/README\.md(?:#([a-z0-9-]+))?$/);
    if (g) return '<a href="#" data-pp-go="guide:' + (g[1] || '') + '">' + text + '</a>';
    return text;
  }
  function ppInline(s, n) {
    s = esc(s);
    s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
    s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function (_, t, u) { return ppLink(t, u.replace(/&amp;/g, '&'), n); });
    s = s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/\*(?!\s)([^*]+?)\*/g, '<em>$1</em>');
    return s;
  }
  var PP_LIST = /^(\s*)([-*]|\d+\.) (.*)$/;
  function ppIsBlock(l) { return /^#{1,6} /.test(l) || /^>/.test(l) || /^\|/.test(l) || PP_LIST.test(l) || /^---+\s*$/.test(l) || /^<p align/.test(l); }
  function ppMd(md, n) {
    var L = String(md || '').replace(/\r/g, '').split('\n'), out = [], i = 0;
    while (i < L.length) {
      var l = L[i], m;
      if (!l.trim()) { i++; continue; }
      if (/^<p align="center">…<\/p>\s*$/.test(l)) { out.push('<p class="pp-c">…</p>'); i++; continue; }
      if ((m = l.match(/^(#{1,6}) (.*)$/))) {
        var lv = Math.min(6, m[1].length + 1);
        out.push('<h' + lv + ' class="pp-h' + m[1].length + '" id="' + ppSlug(m[2]) + '">' + ppInline(m[2], n) + '</h' + lv + '>'); i++; continue;
      }
      if (/^---+\s*$/.test(l)) { out.push('<hr>'); i++; continue; }
      if (/^>/.test(l)) {
        var q = []; while (i < L.length && /^>/.test(L[i])) { q.push(L[i].replace(/^> ?/, '')); i++; }
        out.push('<blockquote>' + ppMd(q.join('\n'), n) + '</blockquote>'); continue;
      }
      if (/^\|/.test(l)) {
        var rows = []; while (i < L.length && /^\|/.test(L[i])) { rows.push(L[i]); i++; }
        var cells = function (r) { return r.trim().replace(/^\||\|$/g, '').split('|').map(function (c) { return c.trim(); }); };
        var h = '<div class="pp-tblwrap"><table class="pp-tbl"><thead><tr>' + cells(rows[0]).map(function (c) { return '<th>' + ppInline(c, n) + '</th>'; }).join('') + '</tr></thead><tbody>';
        rows.slice(/^\|[\s:|-]+\|?\s*$/.test(rows[1] || '') ? 2 : 1).forEach(function (r) { h += '<tr>' + cells(r).map(function (c) { return '<td>' + ppInline(c, n) + '</td>'; }).join('') + '</tr>'; });
        out.push(h + '</tbody></table></div>'); continue;
      }
      if (PP_LIST.test(l)) {
        var items = [];
        while (i < L.length) {
          var x = L[i], lm = x.match(PP_LIST);
          if (lm) { items.push({ ind: lm[1].length, ord: /\d/.test(lm[2]), num: parseInt(lm[2], 10) || 1, text: lm[3] }); i++; continue; }
          if (x.trim() && /^\s/.test(x) && items.length) { items[items.length - 1].text += '\n' + x.trim(); i++; continue; }
          if (!x.trim()) { var nx = L[i + 1] || ''; if (PP_LIST.test(nx) || (/^\s+\S/.test(nx))) { i++; continue; } }
          break;
        }
        out.push(ppList(items, 0, items[0].ind, n).h); continue;
      }
      var p = [];
      while (i < L.length && L[i].trim() && (!p.length || !ppIsBlock(L[i]))) { p.push(L[i]); i++; }
      out.push('<p>' + p.map(function (x) { return ppInline(x, n); }).join('<br>') + '</p>');
    }
    return out.join('\n');
  }
  function ppList(items, k, ind, n) {
    var ord = items[k].ord, h = ord ? '<ol' + (items[k].num !== 1 ? ' start="' + items[k].num + '"' : '') + '>' : '<ul>';
    while (k < items.length && items[k].ind >= ind) {
      if (items[k].ind > ind) { var r = ppList(items, k, items[k].ind, n); h = h.replace(/<\/li>$/, '') + r.h + '</li>'; k = r.k; continue; }
      h += '<li>' + items[k].text.split('\n').map(function (x) { return ppInline(x, n); }).join('<br>') + '</li>'; k++;
    }
    return { h: h + (ord ? '</ol>' : '</ul>'), k: k };
  }

  /* ---- the question paper: head + Schedule (pre-reading put back) + tail ---- */
  function ppQuestionPaper(p) {
    if (p.qpTail == null) return p.qp;
    var j = p.ad.indexOf('## Contents');
    var rep = p.ad.slice(j).replace(/^(#{1,5}) /gm, '#$1 ').replace(/\n+$/, '');
    return p.qp + PP_DATA.sched + rep + p.qpTail;
  }

  /* ---- views ---- */
  function ppStatus(n) {
    var r = ppPeek(n); if (!r) return '<span class="pp-st">Not tried yet</span>';
    if (ppLive(r)) return '<span class="pp-st pp-st-live">⏱ Attempt in progress · ' + ppClock(PP_SECS * 1000 - ppUsed(r)) + ' left' + (r.since ? '' : ' (paused)') + '</span>';
    var last = r.marks && r.marks[r.marks.length - 1];
    if (last) return '<span class="pp-st pp-st-done">Last self-mark: <strong>' + (last.a + last.b) + '/100</strong> (' + esc(formatDate(last.at)) + ')' + (r.marks.length > 1 ? ' · ' + r.marks.length + ' marks saved' : '') + '</span>';
    if (r.finished) return '<span class="pp-st">Finished — not marked yet</span>';
    if (ppWords(r.a) + ppWords(r.b)) return '<span class="pp-st">Answer started</span>';
    return '<span class="pp-st">Not tried yet</span>';
  }
  function ppListHTML() {
    var m = ppMod(), h = '<div class="pp-intro"><p><strong>' + m.papers.length + ' full ' + esc(m.label) + ' practice papers</strong> in the layout of the ULaw timed online exam: Part A (60 marks, with pre-reading) and a choice in Part B (40 marks). 2 hours, 3,500 words, open book.</p>' +
      '<p class="pp-small">Practice papers written for your revision hub — not official University of Law papers. The cases and statutes in the pre-reading are quoted word for word from the official sources; the people and facts in the questions are invented.</p>' +
      '<p class="pp-steps"><span>1. Read the pre-reading the day before</span><span>2. Start a timed attempt</span><span>3. Finish, then mark yourself with the mark scheme</span></p>' +
      '<button type="button" class="btn" data-pp="guide">📖 How to use them &amp; how the marking works</button></div><div class="pp-cards">';
    m.papers.forEach(function (p) {
      var mp = p.map || [];
      h += '<div class="pp-card"><div class="pp-card-head"><h3>Paper ' + p.n + '</h3>' + ppStatus(p.n) + '</div>' +
        '<dl class="pp-map"><dt>Part A</dt><dd>' + ppInline(mp[0] || '', p.n) + '</dd><dt>Part B1</dt><dd>' + ppInline(mp[1] || '', p.n) + '</dd><dt>Part B2</dt><dd>' + ppInline(mp[2] || '', p.n) + '</dd></dl>' +
        '<div class="pp-card-foot"><button type="button" class="btn" data-pp="open" data-n="' + p.n + '" data-tab="ad">📄 Pre-reading</button><button type="button" class="btn btn-primary" data-pp="open" data-n="' + p.n + '" data-tab="' + (ppLive(ppPeek(p.n)) ? 'ans' : 'qp') + '">' + (ppLive(ppPeek(p.n)) ? '⏱ Carry on' : 'Open paper') + '</button></div></div>';
    });
    return h + '</div>';
  }
  function ppBarHTML(rec) {
    if (ppLive(rec)) {
      var left = PP_SECS * 1000 - ppUsed(rec), w = ppWords(rec.a) + ppWords(rec.b);
      return '<div class="pp-bar pp-bar-live"><span class="pp-clock' + (left < 0 ? ' pp-over' : left < 600000 ? ' pp-low' : '') + '" id="ppClock">' + (left < 0 ? 'Time is up · ' + ppClock(-left) + ' over' : ppClock(left) + ' left') + '</span>' +
        '<span class="pp-wc' + (w > PP_WORDS ? ' pp-over' : '') + '" id="ppWc">' + w.toLocaleString('en-GB') + ' / 3,500 words</span><span class="spacer"></span>' +
        '<button type="button" class="btn btn-sm" data-pp="pause">' + (rec.since ? '⏸ Pause' : '▶ Resume') + '</button><button type="button" class="btn btn-sm btn-primary" data-pp="finish">✓ Finish</button></div>';
    }
    return '<div class="pp-bar"><span class="pp-small">' + (rec.finished ? 'Attempt finished ' + esc(formatDate(new Date(rec.finished).toISOString())) + ' · ' + ppClock(ppUsed(rec)) + ' used. ' : 'Sit it like the real thing: the clock runs for 2 hours and the mark scheme stays hidden until you finish. ') + '</span><span class="spacer"></span>' +
      '<button type="button" class="btn btn-sm btn-primary" data-pp="start">⏱ ' + (rec.finished ? 'New timed attempt' : 'Start a timed attempt') + '</button></div>';
  }
  function ppAnswerHTML(rec) {
    return '<div class="pp-ans"><label class="pp-lab" for="ppA">Part A <span class="pp-small" id="ppWa">' + ppWords(rec.a) + ' words</span></label>' +
      '<textarea id="ppA" class="pp-ta" spellcheck="true" placeholder="Your Part A answer…">' + esc(rec.a || '') + '</textarea>' +
      '<label class="pp-lab" for="ppB">Part B <select id="ppBq"><option value="B1"' + (rec.bq === 'B2' ? '' : ' selected') + '>Question B1</option><option value="B2"' + (rec.bq === 'B2' ? ' selected' : '') + '>Question B2</option></select> <span class="pp-small" id="ppWb">' + ppWords(rec.b) + ' words</span></label>' +
      '<textarea id="ppB" class="pp-ta" spellcheck="true" placeholder="Your Part B answer…">' + esc(rec.b || '') + '</textarea>' +
      '<p class="pp-small">Saved as you type, in this browser only. <button type="button" class="btn btn-sm" data-pp="copy">📋 Copy my answer</button></p></div>';
  }
  function ppMarkFormHTML(rec) {
    var h = '<div class="pp-self"><h3>Mark yourself</h3><p class="pp-small">Tick off the points to note you covered, read “Where answers go wrong”, then pick a band using the table and descriptors below.</p>' +
      '<div class="pp-selfrow"><label>Part A <input type="number" id="ppMa" min="0" max="60" inputmode="numeric"> / 60</label>' +
      '<label>Part B (' + esc(rec.bq || 'B1') + ') <input type="number" id="ppMb" min="0" max="40" inputmode="numeric"> / 40</label>' +
      '<button type="button" class="btn btn-sm btn-primary" data-pp="savemark">Save my mark</button></div>';
    if (rec.marks.length) h += '<ul class="pp-marks">' + rec.marks.slice().reverse().map(function (k) { return '<li><strong>' + (k.a + k.b) + '/100</strong> — Part A ' + k.a + '/60, Part B (' + esc(k.bq) + ') ' + k.b + '/40 · ' + esc(formatDate(k.at)) + (k.words ? ' · ' + k.words.toLocaleString('en-GB') + ' words' : '') + '</li>'; }).join('') + '</ul>';
    return h + '</div>';
  }
  function ppPaperHTML() {
    var p = ppPaper(), rec = ppRec(p.n), live = ppLive(rec), tabs = [['ad', '📄 Pre-reading'], ['qp', '✎ Question paper'], ['ms', '✓ Mark scheme'], ['ans', '✍ My answer']];
    var h = '<div class="pp-top"><button type="button" class="btn btn-sm" data-pp="list">◀ All papers</button><div class="pp-tabs" role="tablist">' +
      tabs.map(function (t) { return '<button type="button" role="tab" class="pp-tab' + (pp.tab === t[0] ? ' on' : '') + '" aria-selected="' + (pp.tab === t[0]) + '" data-pp="tab" data-tab="' + t[0] + '">' + t[1] + (t[0] === 'ms' && live ? ' 🔒' : '') + '</button>'; }).join('') + '</div></div>' + ppBarHTML(rec);
    if (pp.tab === 'ans') {
      h += '<div class="pp-split"><div class="pp-doc pp-side" id="ppDoc">' + ppMd(ppQuestionPaper(p), p.n) + '</div>' + ppAnswerHTML(rec) + '</div>';
    } else if (pp.tab === 'ms' && live) {
      h += '<div class="pp-lock"><p>🔒 <strong>The mark scheme is hidden while your timed attempt is running.</strong></p><p class="pp-small">Finish the attempt first (you can still read the pre-reading and the question paper).</p>' +
        '<button type="button" class="btn btn-primary" data-pp="finish">✓ Finish my attempt and show it</button></div>';
    } else {
      if (pp.tab === 'ms' && (rec.finished || ppWords(rec.a) + ppWords(rec.b))) h += ppMarkFormHTML(rec);
      h += '<div class="pp-doc" id="ppDoc">' + ppMd(pp.tab === 'ad' ? p.ad : pp.tab === 'qp' ? ppQuestionPaper(p) : p.ms, p.n) + '</div>';
    }
    return h;
  }
  function renderPapers(keepScroll) {
    var body = $('#ppBody'), foot = $('#ppFoot'), m = ppMod(), top = keepScroll ? body.scrollTop : 0;
    var title = pp.view === 'paper' ? '📜 ' + m.label + ' · Practice paper ' + pp.n : pp.view === 'guide' ? '📜 How to use the papers' : '📜 Past papers';
    $('#ppTitleH').textContent = title;
    if (pp.view === 'paper') body.innerHTML = ppPaperHTML();
    else if (pp.view === 'guide') body.innerHTML = '<div class="pp-top"><button type="button" class="btn btn-sm" data-pp="list">◀ All papers</button></div><div class="pp-doc">' + ppMd(m.readme, 0) + '</div>';
    else body.innerHTML = ppListHTML();
    foot.innerHTML = '<span class="foot-note spacer">Practice papers for revision, not official ULaw papers. Answers and marks stay in this browser.</span><button type="button" class="btn" data-close>Close</button>';
    body.scrollTop = top;
    ppTickStart();
  }
  function ppGo(n, tab) { pp.view = 'paper'; pp.n = n; pp.tab = tab; renderPapers(); }

  /* ---- timed attempt ---- */
  function ppTickStart() {
    clearInterval(pp.timer); pp.timer = null;
    if (pp.view !== 'paper' || $('#ppModal').hidden) return;
    var rec = ppRec(pp.n); if (!ppLive(rec) || !rec.since) return;
    pp.timer = setInterval(ppTick, 1000);
  }
  function ppTick() {
    var el = $('#ppClock'), rec = ppRec(pp.n); if (!el || !ppLive(rec)) return;
    var left = PP_SECS * 1000 - ppUsed(rec);
    el.textContent = left < 0 ? 'Time is up · ' + ppClock(-left) + ' over' : ppClock(left) + ' left';
    el.className = 'pp-clock' + (left < 0 ? ' pp-over' : left < 600000 ? ' pp-low' : '');
    if (left < 0 && !rec.toldUp) { rec.toldUp = 1; ppSave(); toast('Time is up: 2 hours have passed. Finish your sentence, then press Finish.', { timeout: 6000 }); }
  }
  function ppStart() {
    var rec = ppRec(pp.n), go = function () {
      if (rec.finished || ppWords(rec.a) + ppWords(rec.b)) { rec.a = ''; rec.b = ''; }
      rec.started = Date.now(); rec.since = Date.now(); rec.used = 0; rec.finished = 0; rec.toldUp = 0;
      ppSaveNow(); pp.tab = pp.tab === 'ms' ? 'qp' : pp.tab; renderPapers();
    };
    if (ppWords(rec.a) + ppWords(rec.b)) {
      dialog({ title: 'Start a new timed attempt?', message: 'Your current answer for this paper (' + (ppWords(rec.a) + ppWords(rec.b)) + ' words) will be cleared. Saved marks are kept. Copy the answer first if you want to keep it.', buttons: [{ label: 'Cancel', value: false }, { label: 'Clear it and start', value: true, style: 'btn-danger' }] })
        .then(function (yes) { if (yes) go(); });
    } else go();
  }
  function ppFinish() {
    var rec = ppRec(pp.n); if (!ppLive(rec)) return;
    rec.used = ppUsed(rec); rec.since = 0; rec.finished = Date.now(); ppSaveNow();
    pp.tab = 'ms'; renderPapers();
  }
  function openPapers() { renderPapers(); openModal($('#ppModal')); ppTickStart(); }
  function bindPapers() {
    var btn = $('#ppBtn'); if (!btn || typeof PP_DATA === 'undefined' || !PP_DATA.modules.length) return;
    btn.hidden = false;
    btn.addEventListener('click', openPapers);
    var m = $('#ppModal');
    m._onClose = function () { clearInterval(pp.timer); pp.timer = null; ppSaveNow(); };
    m.addEventListener('click', function (ev) {
      var go = ev.target.closest('[data-pp-go]');
      if (go) {
        ev.preventDefault();
        var g = go.getAttribute('data-pp-go').split(':');
        if (g[0] === 'guide') { pp.view = 'guide'; renderPapers(); var a = g[1] && document.getElementById('pp-a-' + g[1]); if (a) a.scrollIntoView(); }
        else ppGo(+g[0], g[1]);
        return;
      }
      var b = ev.target.closest('[data-pp]'); if (!b) return;
      var a = b.getAttribute('data-pp'), rec = ppRec(pp.n);
      if (a === 'list') { pp.view = 'list'; renderPapers(); }
      else if (a === 'guide') { pp.view = 'guide'; renderPapers(); }
      else if (a === 'open') ppGo(+b.getAttribute('data-n'), b.getAttribute('data-tab'));
      else if (a === 'tab') { pp.tab = b.getAttribute('data-tab'); renderPapers(); }
      else if (a === 'start') ppStart();
      else if (a === 'finish') ppFinish();
      else if (a === 'pause') {
        if (rec.since) { rec.used = ppUsed(rec); rec.since = 0; } else rec.since = Date.now();
        ppSaveNow(); renderPapers(true);
      }
      else if (a === 'copy') {
        var txt = 'PART A\n\n' + (rec.a || '') + '\n\nPART B (' + (rec.bq || 'B1') + ')\n\n' + (rec.b || '');
        var done = function () { toast('Answer copied'); };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(done, function () { toast('Copy did not work here: select the text and copy it instead.'); });
        else toast('Copy did not work here: select the text and copy it instead.');
      }
      else if (a === 'savemark') {
        var ma = Math.round(+$('#ppMa').value), mb = Math.round(+$('#ppMb').value);
        if (!($('#ppMa').value !== '' && ma >= 0 && ma <= 60) || !($('#ppMb').value !== '' && mb >= 0 && mb <= 40)) { toast('Enter Part A out of 60 and Part B out of 40.'); return; }
        rec.marks.push({ at: nowISO(), a: ma, b: mb, bq: rec.bq || 'B1', words: ppWords(rec.a) + ppWords(rec.b) });
        rec.marks = rec.marks.slice(-20); ppSaveNow(); renderPapers(true); toast('Mark saved: ' + (ma + mb) + '/100');
      }
    });
    m.addEventListener('input', function (ev) {
      var t = ev.target; if (t.id !== 'ppA' && t.id !== 'ppB') return;
      var rec = ppRec(pp.n); rec[t.id === 'ppA' ? 'a' : 'b'] = t.value.slice(0, 200000); ppSave();
      var wa = ppWords(rec.a), wb = ppWords(rec.b);
      $('#ppWa').textContent = wa + ' words'; $('#ppWb').textContent = wb + ' words';
      var wc = $('#ppWc'); if (wc) { wc.textContent = (wa + wb).toLocaleString('en-GB') + ' / 3,500 words'; wc.className = 'pp-wc' + (wa + wb > PP_WORDS ? ' pp-over' : ''); }
    });
    m.addEventListener('change', function (ev) { if (ev.target.id === 'ppBq') { ppRec(pp.n).bq = ev.target.value === 'B2' ? 'B2' : 'B1'; ppSaveNow(); } });
    window.addEventListener('pagehide', ppSaveNow);
  }
