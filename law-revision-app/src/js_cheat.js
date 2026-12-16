  /* ======================================================================
     EXAM CHEAT SHEETS (main edition): the owner's hand-built, fact-checked
     A4 cheat sheets (one HTML page per module, up to 3 printed sheets),
     shown at the top of the Revision posters window. The CONTENT lives in
     the owner's database as cheatsheet/<id> {id, title, module, pages,
     updatedAt, html, pdf}; it is never in this public repo. `pdf` = the
     same sheets printed to PDF by Chromium (an asset url, /_blob/<id>).
     ====================================================================== */
  state.cheats = [];
  var ch = { cur: null };
  function chOn() { return EDITION !== 'friends'; }
  function sanitizeCheat(d) {
    if (!d || typeof d.id !== 'string' || typeof d.html !== 'string' || !d.html) return null;
    return { id: d.id.slice(0, 80), title: String(d.title || 'Cheat sheet').slice(0, 120), module: modId(String(d.module || '')),
      kind: d.kind === 'flow' ? 'flow' : 'sheet',
      pages: Math.max(1, Math.min(d.kind === 'flow' ? 80 : 6, Number(d.pages) || 1)), updatedAt: String(d.updatedAt || ''),
      html: d.html.slice(0, d.kind === 'flow' ? 1500000 : 600000),
      more: Math.max(0, Math.min(20, Math.floor(Number(d.more) || 0))),
      pdf: typeof d.pdf === 'string' && /^\/_blob\/[0-9a-f]{32}$/.test(d.pdf) ? d.pdf : '' };
  }
  /* A document too big for one db record (the limit is 256 KB) keeps the rest of its html in
     cheatpart/<id>-1 … -<more> {id, i, html}; it is fetched and joined when the document is opened. */
  ch.full = {};
  function cheatJoined(c) {
    var f = c && c.more && ch.full[c.id];
    if (f && f.at === c.updatedAt) { c.html = f.html; c.more = 0; }
    return c;
  }
  function cheatFull(c) {
    if (!c.more) return Promise.resolve(c);
    if (!ch.db) return Promise.reject(new Error('no db'));
    var gets = [];
    for (var i = 1; i <= c.more; i++) gets.push(ch.db.collection('cheatpart').doc(c.id + '-' + i).get());
    return Promise.all(gets).then(function (docs) {
      var html = c.html;
      docs.forEach(function (d) {
        var x = d && d.exists !== false && d.data ? d.data() : null;
        if (!x || typeof x.html !== 'string') throw new Error('missing part');
        html += x.html;
      });
      ch.full[c.id] = { at: c.updatedAt, html: html };
      c.html = html; c.more = 0;
      return c;
    });
  }
  function startCheatCloud(db) {
    if (!chOn()) return;
    ch.db = db;
    db.collection('cheatsheet').onSnapshot(function (snap) {
      state.cheats = snap.docs.map(function (d) { return cheatJoined(sanitizeCheat(d.data())); }).filter(Boolean)
        .sort(function (a, b) { return a.title.localeCompare(b.title); });
      if (ch.cur) ch.cur = state.cheats.filter(function (c) { return c.id === ch.cur.id; })[0] || null;
      if (!$('#rnModal').hidden && rn.view === 'list') renderRn();
    }, function () { /* stays as it is */ });
  }
  function cheatRowHTML(c) {
    var flow = c.kind === 'flow';
    return '<div class="rn-item ch-item"><div class="rn-item-text"><b>' + esc(c.title) + '</b><span>' + (c.module ? esc(MODULE_LABEL[c.module] || '') + ' · ' : '') +
      plural(c.pages, 'A4 page') + (flow ? ' · ready to print' : ' · landscape') + '</span></div><div class="rn-item-tools">' +
      (flow ? '' : '<button type="button" class="btn btn-sm btn-primary" data-rn="chbig" data-id="' + esc(c.id) + '">🔍 Big poster</button>') +
      '<button type="button" class="btn btn-sm' + (flow ? ' btn-primary' : '') + '" data-rn="chopen" data-id="' + esc(c.id) + '">View</button>' +
      (c.pdf ? '<button type="button" class="btn btn-sm" data-rn="chpdf" data-id="' + esc(c.id) + '">⬇ PDF</button>' : '') +
      '<button type="button" class="btn btn-sm' + (c.pdf || flow ? '' : ' btn-primary') + '" data-rn="chsave" data-id="' + esc(c.id) + '">⬇ ' + (c.pdf ? 'HTML' : 'Download') + '</button></div></div>';
  }
  /* Flowchart posters (kind 'flow'): every textbook flowchart of a module on A4 pages, same riso style. */
  function cheatListHTML() {
    if (!chOn() || !state.cheats.length) return '';
    var sheets = state.cheats.filter(function (c) { return c.kind !== 'flow'; }),
      flows = state.cheats.filter(function (c) { return c.kind === 'flow'; });
    return (sheets.length ? '<section class="ch-sec"><h3 class="ch-h">📌 Exam cheat sheets</h3><p class="muted ch-note">Your whole module on ' +
      'a few A4 pages: acronyms, flowcharts and the cases, fact-checked. Print them for your exam desk, or open the 🔍 Big poster ' +
      'to explore the whole module on one zoomable poster (laptop or phone).</p><div class="rn-list">' +
      sheets.map(cheatRowHTML).join('') + '</div></section>' : '') +
      (flows.length ? '<section class="ch-sec"><h3 class="ch-h">▦ Flowchart posters</h3><p class="muted ch-note">Every flowchart from ' +
      'your textbook for each module, in the same blue and orange style, packed onto as few A4 sheets as will still print clearly. ' +
      'The wording is exactly as printed in the book, and each card gives the textbook page and the part of your poster it belongs to.</p><div class="rn-list">' +
      flows.map(cheatRowHTML).join('') + '</div></section>' : '') +
      '<h3 class="ch-h">Your revision posters</h3>';
  }
  // The sheet runs in a sandboxed frame (its own scripts scale it to fit); a message asks it to print.
  function cheatDoc(c) {
    var add = '<script>addEventListener("message",function(e){if(e.data==="lr-print")print();});<\/script>';
    return /<\/body>/i.test(c.html) ? c.html.replace(/<\/body>/i, add + '</body>') : c.html + add;
  }
  function cheatViewHTML(c) {
    return '<div class="ch-view"><iframe class="ch-frame" id="chFrame" title="' + esc(c.title) + '" sandbox="allow-scripts allow-modals"></iframe></div>' +
      '<p class="muted ch-tip">' + (c.pdf ? (c.kind === 'flow' ? 'To print: "⬇ PDF" and print it at actual size (100%) on A4 (the pages turn the right way by themselves).' : 'To print: "⬇ PDF" and print it at actual size (100%) on A4 landscape.') : 'To print: "🖨 Print", or download it and open it in your browser. Choose A4 landscape and turn on "Background graphics".') + '</p>';
  }
  function showCheat(c) {
    var body = $('#rnBody'), foot = $('#rnFoot');
    body.innerHTML = cheatViewHTML(c);
    $('#chFrame').srcdoc = cheatDoc(c);
    foot.innerHTML = '<button type="button" class="btn" data-rn="list">← All posters</button><span class="spacer"></span>' +
      (c.kind === 'flow' ? '' : '<button type="button" class="btn" data-rn="chbig" data-id="' + esc(c.id) + '">🔍 Big poster</button>') +
      (c.pdf ? '<button type="button" class="btn" data-rn="chsave" data-id="' + esc(c.id) + '">⬇ HTML</button>' +
        '<button type="button" class="btn btn-primary" data-rn="chpdf" data-id="' + esc(c.id) + '">⬇ PDF</button>' :
        '<button type="button" class="btn" data-rn="chprint">🖨 Print</button>' +
        '<button type="button" class="btn btn-primary" data-rn="chsave" data-id="' + esc(c.id) + '">⬇ Download</button>');
    body.scrollTop = 0;
  }
  function saveCheat(c, pdf) {
    var name = c.title.replace(/[\\/:*?"<>|]+/g, ' ').trim() + (pdf ? '.pdf' : '.html');
    if (pdf && !(pdf instanceof Blob)) {
      toast('Getting the PDF…', { timeout: 2500 });
      return fetch(c.pdf).then(function (r) { if (!r.ok) throw new Error(r.status); return r.blob(); })
        .then(function (b) { return saveCheat(c, new Blob([b], { type: 'application/pdf' })); })
        .then(null, function () { toast('The PDF couldn\'t be loaded. Try again, or use "⬇ HTML".', { type: 'error' }); });
    }
    var blob = pdf || new Blob([c.html], { type: 'text/html' });
    if (claudeCaps.downloads) return claudeCaps.downloads.save({ filename: name, data: blob }).then(null, function (err) {
      if (err && (err.code === 'cancelled' || err.code === 'declined')) return; toast('The file couldn\'t be saved.', { type: 'error' });
    });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  function cheatAction(a, el, got) {
    var id = el && el.getAttribute('data-id'), c = got || state.cheats.filter(function (x) { return x.id === id; })[0];
    if (c && c.more && (a === 'chopen' || a === 'chbig' || a === 'chsave')) {
      toast('Loading…', { timeout: 1500 });
      return cheatFull(c).then(function (full) { cheatAction(a, el, full); }, function () {
        toast('It couldn\'t be loaded. Try again in a moment.', { type: 'error' });
      });
    }
    if (a === 'chopen' && c) { ch.cur = c; rn.view = 'cheat'; renderRn(); }
    else if (a === 'chbig' && c && c.kind !== 'flow') openBigPoster(c);
    else if (a === 'chsave' && c) saveCheat(c);
    else if (a === 'chpdf' && c && c.pdf) saveCheat(c, true);
    else if (a === 'chprint') {
      var f = $('#chFrame');
      try { f.contentWindow.postMessage('lr-print', '*'); } catch (e) { /* falls through to the tip */ }
      toast('If no print window opens, use "⬇ Download" and print it from your browser.', { timeout: 6000 });
    }
  }

  /* The big poster: the same sheets on one zoomable board (`bigPosterEngine`, src/js_bigposter.js),
     full screen over the app, in a sandboxed frame. */
  function bigPosterDoc(c) {
    var mod = c.module && MODULE_LABEL[c.module] ? MODULE_LABEL[c.module] : '';
    var cfg = { title: c.title, big: (mod || c.title.replace(/\s*cheat sheet\s*$/i, '')).toUpperCase(), lp: 52 };
    var add = '<script>(' + bigPosterWhiteboard.toString() + ')();<\/script>' +
      '<script>(' + bigPosterChecklist.toString() + ')();<\/script>' +
      '<script>(' + bigPosterFlows.toString() + ')();<\/script>' +
      '<script>(' + bigPosterEngine.toString() + ')(' + JSON.stringify(cfg).replace(/</g, '\\u003c') + ');<\/script>';
    return /<\/body>/i.test(c.html) ? c.html.replace(/<\/body>/i, add + '</body>') : c.html + add;
  }
  function openBigPoster(c) {
    closeBigPoster(true);
    var old = $('#bpOverlayClosing'); if (old && old._fin) old._fin();
    var o = document.createElement('div'); o.id = 'bpOverlay'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-label', c.title + ' – big poster');
    o.innerHTML = '<iframe id="bpFrame" title="' + esc(c.title) + ' – big poster" sandbox="allow-scripts"></iframe>' +
      '<button type="button" class="bp-close" id="bpClose" aria-label="Close the big poster" title="Close (Esc)">✕</button>';
    document.body.appendChild(o);
    document.documentElement.classList.add('bp-lock');
    var f = $('#bpFrame'); bpbOpen(c, f); f.srcdoc = bigPosterDoc(c);
    f.addEventListener('load', function () { try { f.focus(); } catch (e) { /* fine */ } });
    $('#bpClose').addEventListener('click', closeBigPoster);
  }
  // Closing never loses an edit: the frame is asked to send everything still waiting (a note being typed, a stroke just drawn,
  // ticks) and is only removed once it says it has ('flushed'), or after 2 s. The overlay disappears at once.
  function closeBigPoster(now) {
    var o = $('#bpOverlay'); if (!o) return;
    var f = $('#bpFrame'), done = false;
    function fin() { if (done) return; done = true; if (bpb.frame === f) bpbClose(); o.remove(); }
    document.documentElement.classList.remove('bp-lock');
    if (now === true || !f || !bpb.ready || bpb.frame !== f) return fin();
    o.id = 'bpOverlayClosing'; f.id = 'bpFrameClosing'; o.style.display = 'none'; o._fin = fin;
    bpb.onFlushed = fin;
    try { f.contentWindow.postMessage({ bp: 'flush' }, '*'); } catch (e) { return fin(); }
    setTimeout(fin, 2000);
  }
  window.addEventListener('message', function (e) {
    var f = $('#bpFrame');
    if (f && e.source === f.contentWindow && e.data && e.data.bp === 'close') closeBigPoster();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && $('#bpOverlay')) { e.preventDefault(); e.stopImmediatePropagation(); closeBigPoster(); }
  }, true);
