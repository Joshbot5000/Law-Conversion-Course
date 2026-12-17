  /* ======================================================================
     BIG POSTER (main edition; owner, 15 Dec: "a massive interactive digital
     poster for tort and contract … combines all of the separate posters …
     interact with and zoom in on certain principles … one big thing …
     seamlessly on both my laptop and phone"). `bigPosterEngine` runs INSIDE
     the sandboxed frame, on top of the stored cheat-sheet HTML: it lifts the
     A4 sheets onto one board (a 2×2 grid for 3 sheets) with a new overview
     panel (title, map of every section, word bank of every acronym, the
     REMEMBER lines), joined by the orange road. Nothing in the sheets is
     rewritten, so the design is exactly the printed one. Camera: drag, pinch,
     wheel / trackpad, keyboard; tap = drill in (sheet → column → section →
     block), "Out" = back; smooth flights; search with next/previous; index
     (sections, acronyms, cases); minimap. Crisp text: will-change only while
     moving. It must not use anything from the app (it is stringified).
     ====================================================================== */
  function bigPosterEngine(cfg) {
    var d = document, win = window;
    var sheets = [].slice.call(d.querySelectorAll('.sheet'));
    if (!sheets.length) return;
    var MM = 96 / 25.4, SW = 297 * MM, SH = 210 * MM, GAP = 20 * MM, PAD = 16 * MM;
    var ORG = '#ff6b1a', BLUE = '#0b6fb8';
    var css = [
      'html,body{margin:0!important;height:100%;overflow:hidden!important;overscroll-behavior:none;-webkit-text-size-adjust:100%}',
      '.bar,.viewer{display:none!important}',
      '#bpVp{position:fixed;inset:0;overflow:hidden;touch-action:none;cursor:grab;user-select:none;-webkit-user-select:none;background:#e4e1db radial-gradient(circle,#c9c5bd .9px,transparent 1.1px) 0 0/16px 16px}',
      '#bpVp.drag{cursor:grabbing}',
      '#bpBoard{position:absolute;left:0;top:0;transform-origin:0 0;background:#fff;box-shadow:0 24px 70px rgba(22,24,29,.28)}',
      '#bpBoard.mv{will-change:transform}',
      '#bpBoard .sheet{position:absolute;box-shadow:none!important;transform:none!important;margin:0}',
      '#bpBoard .bp-road{position:absolute;left:0;top:0;pointer-events:none;overflow:visible}',
      '#bpRing{position:absolute;border:3px solid ' + ORG + ';border-radius:8px;pointer-events:none;opacity:0;transition:opacity .35s;box-shadow:0 0 0 9999px rgba(22,24,29,.07)}',
      '#bpRing.on{opacity:1}',
      'mark.bp-hit{background:rgba(255,107,26,.32);color:inherit;border-radius:2px;padding:0 .3mm}',
      'mark.bp-hit.on{background:' + ORG + ';color:#fff}',
      /* overview panel */
      '.bp-hero{display:flex;flex-direction:column}',
      '.bp-in{flex:1;display:flex;flex-direction:column;min-height:0;transform-origin:0 0}',
      '.bp-hero .mast h1{font-size:38pt}',
      '.bp-map{display:grid;gap:4mm;margin:1mm 0 4mm}',
      '.bp-card{all:unset;box-sizing:border-box;cursor:pointer;border:1.6px solid #16181d;border-radius:3mm;padding:2.6mm 3mm 2mm;display:flex;flex-direction:column;gap:1mm;font:400 9pt/1.25 "Archivo Narrow","Arial Narrow",sans-serif;color:#16181d}',
      '.bp-card:hover{border-color:' + ORG + '}',
      '.bp-card .n{display:flex;align-items:center;gap:2mm;font:400 13pt/1 "Archivo Black",sans-serif;color:' + BLUE + '}',
      '.bp-card .n i{font-style:normal;color:' + ORG + ';border:1.4px solid ' + ORG + ';border-radius:50%;width:7.5mm;height:7.5mm;display:grid;place-items:center;font-size:11pt;flex:none}',
      '.bp-card small{color:#5b6170;font:600 8.5pt/1.25 Archivo,sans-serif}',
      '.bp-card ol{list-style:none;margin:1mm 0 0;padding:0;display:grid;gap:.6mm}',
      '.bp-card li{padding:0;margin:0;cursor:pointer}',
      '.bp-card li::before{display:none}',
      '.bp-card li b{font:400 8.5pt/1 "Archivo Black",sans-serif;color:' + ORG + ';margin-right:1.4mm}',
      '.bp-card li:hover{text-decoration:underline;text-decoration-color:' + ORG + '}',
      '.bp-h{display:flex;align-items:baseline;gap:3mm;margin:0 0 2mm!important}',
      '.bp-h span{font:600 9pt Archivo,sans-serif;color:#5b6170}',
      '.bp-bank{display:grid;grid-template-columns:repeat(auto-fill,minmax(52mm,1fr));gap:2mm 4mm;align-content:start}',
      '.bp-w{cursor:pointer;border-top:2px solid ' + BLUE + ';padding-top:1mm}',
      '.bp-w:nth-child(3n+2){border-color:' + ORG + '}',
      '.bp-w .w{display:block;font:400 15pt/1.05 "Archivo Black",sans-serif;color:#fff;-webkit-text-stroke:1.2px ' + BLUE + ';text-shadow:.7mm .5mm 0 rgba(255,107,26,.6);letter-spacing:1.2px}',
      '.bp-w .m{display:block;font:500 8.5pt/1.25 "Archivo Narrow",sans-serif;color:#16181d;margin-top:.8mm}',
      '.bp-w .m b{font:400 8.5pt "Archivo Black",sans-serif;color:' + BLUE + '}',
      '.bp-w:hover .m{text-decoration:underline;text-decoration-color:' + ORG + '}',
      '.bp-rem{margin-top:auto;padding-top:3mm;display:grid;gap:1mm;font:600 9pt/1.3 Archivo,sans-serif}',
      '.bp-rem div{display:flex;gap:2.5mm;align-items:baseline}',
      '.bp-rem i{font-style:normal;font:400 9pt "Archivo Black",sans-serif;color:#fff;background:' + BLUE + ';border-radius:999px;padding:.6mm 2mm;flex:none}',
      /* controls */
      '.bp-ui{position:fixed;z-index:3;font:600 14px/1 Archivo,system-ui,sans-serif;color:#16181d}',
      '#bpTop{top:10px;left:0;right:0;display:flex;gap:8px;align-items:center;padding:0 12px 0 ' + (12 + (cfg.lp || 0)) + 'px;pointer-events:none}',
      '#bpTop>*{pointer-events:auto}',
      '.bp-title{font:400 15px/1 "Archivo Black",Archivo,sans-serif;color:' + BLUE + ';background:#fff;padding:12px 14px;border-radius:999px;box-shadow:0 2px 10px rgba(0,0,0,.14);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:34vw}',
      '.bp-btn{font:600 14px/1 Archivo,system-ui,sans-serif;height:40px;min-width:40px;padding:0 13px;border-radius:999px;border:1.6px solid #16181d;background:#fff;color:#16181d;cursor:pointer;box-shadow:0 2px 10px rgba(0,0,0,.14);display:inline-flex;align-items:center;justify-content:center;gap:6px;white-space:nowrap}',
      '.bp-btn:hover{border-color:' + ORG + '}',
      '.bp-btn:disabled{opacity:.4;cursor:default}',
      '.bp-btn[hidden]{display:none}',
      '.bp-btn.pri{background:' + BLUE + ';border-color:' + BLUE + ';color:#fff}',
      '.bp-search{display:flex;align-items:center;gap:4px;background:#fff;border:1.6px solid #16181d;border-radius:999px;height:40px;padding:0 4px 0 14px;flex:1;max-width:420px;min-width:0;box-shadow:0 2px 10px rgba(0,0,0,.14)}',
      '.bp-search input{border:0;outline:0;font:500 15px Archivo,system-ui,sans-serif;flex:1;min-width:0;background:transparent;color:#16181d;padding:0}',
      '.bp-search .bp-btn{height:30px;min-width:30px;padding:0 8px;box-shadow:none;border:0}',
      '#bpCount{font:600 12px Archivo,sans-serif;color:#5b6170;white-space:nowrap}',
      '.bp-sp{flex:1}',
      '#bpZoom{right:12px;bottom:14px;display:flex;flex-direction:column;gap:8px}',
      '#bpZoom .bp-btn{width:44px;height:44px;padding:0;font-size:20px}',
      '#bpMini{left:12px;bottom:14px;background:rgba(255,255,255,.94);border:1.6px solid #16181d;border-radius:10px;cursor:pointer;box-shadow:0 2px 10px rgba(0,0,0,.14);overflow:hidden}',
      '#bpMini .t{position:absolute;border:1px solid #c3c8d2;background:#fff;font:400 11px "Archivo Black",sans-serif;color:' + BLUE + ';display:grid;place-items:center;box-sizing:border-box}',
      '#bpMini .t.h{color:' + ORG + '}',
      '#bpMini .v{position:absolute;border:2px solid ' + ORG + ';border-radius:2px;background:rgba(255,107,26,.1);box-sizing:border-box}',
      '#bpCrumb{left:50%;bottom:14px;transform:translateX(-50%);display:flex;align-items:center;gap:8px;background:#fff;border:1.6px solid #16181d;border-radius:999px;padding:5px 6px 5px 14px;box-shadow:0 2px 10px rgba(0,0,0,.14);max-width:calc(100vw - 260px);transition:opacity .25s}',
      '#bpCrumb.off{opacity:0;pointer-events:none}',
      '#bpCrumb span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px}',
      '#bpCrumb .bp-btn{height:32px;box-shadow:none}',
      '#bpHint{left:50%;top:50%;transform:translate(-50%,-50%);background:rgba(22,24,29,.86);color:#fff;border-radius:14px;padding:14px 18px;text-align:center;line-height:1.5;font-size:14px;pointer-events:none;transition:opacity .5s;max-width:80vw}',
      '#bpHint.off{opacity:0}',
      '#bpDrawer{top:0;right:0;bottom:0;width:min(400px,100vw);background:#fff;box-shadow:-10px 0 40px rgba(0,0,0,.22);transform:translateX(105%);transition:transform .28s ease;display:flex;flex-direction:column;z-index:4}',
      '#bpDrawer.open{transform:none}',
      '.bp-dh{display:flex;align-items:center;gap:8px;padding:12px;border-bottom:1.6px solid #16181d}',
      '.bp-dh b{font:400 16px "Archivo Black",sans-serif;color:' + BLUE + ';flex:1}',
      '.bp-tabs{display:flex;flex-wrap:wrap;gap:6px;padding:10px 12px 0}','.bp-tabs button[hidden]{display:none}',
      '.bp-tabs button{all:unset;cursor:pointer;font:700 13px Archivo,sans-serif;padding:8px 12px;border-radius:999px;border:1.4px solid #c3c8d2}',
      '.bp-tabs button.on{border-color:' + ORG + ';color:' + ORG + '}',
      '#bpList{flex:1;overflow:auto;padding:8px 12px 24px;-webkit-overflow-scrolling:touch;overscroll-behavior:contain}',
      '#bpList button{all:unset;box-sizing:border-box;display:block;width:100%;cursor:pointer;padding:8px 10px;border-radius:8px;font:500 14px/1.3 Archivo,sans-serif;color:#16181d}',
      '#bpList button:hover{background:#f3f1ed}',
      '#bpList .g{font:400 13px "Archivo Black",sans-serif;color:' + BLUE + ';padding:14px 10px 4px}',
      '#bpList .l2{padding-left:24px;font-size:13px;color:#5b6170}',
      '#bpList .ac b{font:400 16px "Archivo Black",sans-serif;color:' + BLUE + ';margin-right:8px}',
      '#bpList .cnt{float:right;color:#5b6170;font-size:12px}',
      '@media (max-width:700px){.bp-title,.bp-sp{display:none}.bp-search{max-width:none;padding-left:10px}.bp-search .bp-btn:disabled{display:none}#bpCount{font-size:11px}.bp-btn .l{display:none}#bpCrumb{max-width:calc(100vw - 150px);bottom:12px}#bpCrumb span{display:none}#bpMini{transform:scale(.8);transform-origin:0 100%}}'
    ].join('\n');
    var st = d.createElement('style'); st.textContent = css; d.head.appendChild(st);
    var mv = d.querySelector('meta[name=viewport]') || d.head.appendChild(d.createElement('meta'));
    mv.setAttribute('name', 'viewport'); mv.setAttribute('content', 'width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover');

    /* ---------- the board ---------- */
    function txt(el) { return el ? el.textContent.replace(/\s+/g, ' ').trim() : ''; }
    function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function short(s, n) { s = String(s).split(/[:;(]/)[0].trim(); var w = s.split(' '); return w.length > (n || 6) ? w.slice(0, n || 6).join(' ') + '…' : s; }
    var info = sheets.map(function (s, i) {
      var id = 's' + (i + 1); s.setAttribute('data-bp-id', id);
      var gates = [].slice.call(s.querySelectorAll('.gate')).map(function (g) { var c = g.cloneNode(true); var n = c.querySelector('i'); if (n) n.remove(); return txt(c); });
      var cols = [].slice.call(s.querySelectorAll('.col')).map(function (c, j) {
        c.setAttribute('data-bp-id', id + '-c' + (j + 1));
        return { el: c, id: id + '-c' + (j + 1), gate: gates[j] || '', h: txt(c.querySelector('h2')) || ('Part ' + (j + 1)) };
      });
      var f = s.querySelector('.foot'), fl = f && f.lastElementChild;
      return { el: s, id: id, title: txt(s.querySelector('h1')) || ('Sheet ' + (i + 1)), sub: txt(s.querySelector('.mast .sub')), cols: cols, foot: txt(fl) };
    });
    // Every acronym: .acr blocks, and runs of big letters inside a paragraph (e.g. "CAN" spelled with .kl).
    var acrs = [];
    sheets.forEach(function (s, si) {
      [].slice.call(s.querySelectorAll('.acr')).forEach(function (a) {
        var w = txt(a.querySelector('.w')); if (!w) return;
        var parts = [].slice.call(a.querySelectorAll(':scope > b')).map(function (b) { return [b.textContent.trim(), short(txt(b.nextElementSibling), 5)]; });
        acrs.push({ el: a, word: w, parts: parts, sheet: si });
      });
      [].slice.call(s.querySelectorAll('p,li')).forEach(function (p) {
        var ks = [].slice.call(p.querySelectorAll('b.kl')); if (ks.length < 3) return;
        var parts = ks.map(function (k) {
          var t = '', n = k.nextSibling;
          while (n && !(n.nodeType === 1 && n.classList && n.classList.contains('kl'))) { t += n.textContent; n = n.nextSibling; }
          return [k.textContent.trim(), short(k.textContent.trim() + t.replace(/^[\s·]+/, '').replace(/[\s·]+$/, ''), 5)];
        });
        acrs.push({ el: p, word: ks.map(function (k) { return k.textContent.trim(); }).join(''), parts: parts, sheet: si });
      });
    });
    acrs.forEach(function (a, i) { a.el.setAttribute('data-bp-acr', String(i)); });

    var title = cfg.title || txt(d.querySelector('title')) || 'Big poster';
    var hero = d.createElement('div'); hero.className = 'sheet bp-hero'; hero.setAttribute('data-bp-id', 'hero');
    hero.innerHTML = '<div class="bp-in"><header class="mast"><h1>' + esc(cfg.big || title) + '</h1><div class="sub">The whole module on one poster. Tap any part to zoom in, tap again to get closer. Drag, pinch or scroll to move.</div><div class="pg">★</div></header>' +
      '<div class="bp-map" style="grid-template-columns:repeat(' + info.length + ',1fr)">' + info.map(function (s, i) {
        return '<div class="bp-card" data-bp-go="' + s.id + '"><span class="n"><i>' + (i + 1) + '</i>' + esc(s.title) + '</span><small>' + esc(s.sub) + '</small><ol>' +
          s.cols.map(function (c) { return '<li data-bp-go="' + c.id + '">' + (c.gate ? '<b>' + esc(c.gate) + '</b>' : '') + esc(c.h) + '</li>'; }).join('') + '</ol></div>';
      }).join('') + '</div>' +
      (acrs.length ? '<h2 class="bp-h">Word bank <span>every acronym on the poster · tap one to find it</span></h2><div class="bp-bank">' + acrs.map(function (a, i) {
        return '<div class="bp-w" data-bp-go="acr-' + i + '"><span class="w">' + esc(a.word) + '</span><span class="m">' + a.parts.map(function (p) { return '<b>' + esc(p[0]) + '</b> ' + esc(p[1].replace(new RegExp('^' + p[0] + '\\b'), '').trim() || p[1]); }).join(' · ') + '</span></div>';
      }).join('') + '</div>' : '') +
      '<div class="bp-rem">' + info.filter(function (s) { return s.foot; }).map(function (s, i) { return '<div><i>' + (i + 1) + '</i><span>' + esc(s.foot) + '</span></div>'; }).join('') + '</div></div>';

    var vp = d.createElement('div'); vp.id = 'bpVp';
    var board = d.createElement('div'); board.id = 'bpBoard'; vp.appendChild(board);
    var tiles = [hero].concat(sheets), n = tiles.length;
    var COLS = n <= 3 ? n : Math.ceil(Math.sqrt(n)), ROWS = Math.ceil(n / COLS);
    var BW = PAD * 2 + COLS * SW + (COLS - 1) * GAP, BH = PAD * 2 + ROWS * SH + (ROWS - 1) * GAP;
    board.style.width = BW + 'px'; board.style.height = BH + 'px';
    var pos = tiles.map(function (t, i) { var c = i % COLS, r = Math.floor(i / COLS); return { x: PAD + c * (SW + GAP), y: PAD + r * (SH + GAP) }; });
    tiles.forEach(function (t, i) { t.style.left = pos[i].x + 'px'; t.style.top = pos[i].y + 'px'; t.style.transform = 'none'; board.appendChild(t); });
    [].slice.call(d.querySelectorAll('.viewer,.bar,.fit')).forEach(function (e) { if (!e.querySelector('.sheet')) e.remove(); });
    // The road: an orange dashed line through the gutters, from each panel to the next.
    var road = '';
    for (var i = 0; i < n - 1; i++) {
      var a = pos[i], b = pos[i + 1], ax, ay, bx, by, h = '';
      if (b.y === a.y) { ax = a.x + SW; ay = a.y + SH / 2; bx = b.x; by = ay; h = 'M' + ax + ' ' + ay + ' L' + bx + ' ' + by; }
      else { ax = a.x + SW / 2; ay = a.y + SH; bx = b.x + SW / 2; by = b.y; var my = (ay + by) / 2; h = 'M' + ax + ' ' + ay + ' C' + ax + ' ' + (my + 40) + ' ' + ax + ' ' + my + ' ' + ((ax + bx) / 2) + ' ' + my + ' S' + bx + ' ' + (my - 40) + ' ' + bx + ' ' + by; }
      road += '<path d="' + h + '" fill="none" stroke="' + ORG + '" stroke-width="3" stroke-dasharray="10 7"/><circle cx="' + bx + '" cy="' + by + '" r="7" fill="' + ORG + '"/>';
    }
    board.insertAdjacentHTML('afterbegin', '<svg class="bp-road" width="' + BW + '" height="' + BH + '" aria-hidden="true">' + road + '</svg>');
    var ring = d.createElement('div'); ring.id = 'bpRing'; board.appendChild(ring);
    d.body.appendChild(vp);

    // Fit the overview's contents into its panel (it is generated, so it may need to shrink a little).
    function fitHero() {
      var inn = hero.querySelector('.bp-in'); inn.style.transform = ''; inn.style.width = ''; inn.style.height = '';
      var avail = hero.clientHeight - parseFloat(getComputedStyle(hero).paddingTop) - parseFloat(getComputedStyle(hero).paddingBottom);
      var need = inn.scrollHeight;
      if (need > avail + 1) { var s = Math.max(0.6, avail / need); inn.style.transform = 'scale(' + s + ')'; inn.style.width = (100 / s) + '%'; inn.style.height = (avail / s) + 'px'; }
    }

    /* ---------- controls ---------- */
    var ui = d.createElement('div');
    ui.innerHTML = '<div id="bpTop" class="bp-ui"><span class="bp-title">' + esc(title) + '</span>' +
      '<label class="bp-search"><span aria-hidden="true">🔍</span><input id="bpQ" type="search" placeholder="Search the poster" autocomplete="off" enterkeyhint="search" aria-label="Search the poster"><span id="bpCount"></span>' +
      '<button type="button" class="bp-btn" id="bpPrev" aria-label="Previous match" disabled>▲</button><button type="button" class="bp-btn" id="bpNext" aria-label="Next match" disabled>▼</button></label>' +
      '<span class="bp-sp"></span><button type="button" class="bp-btn" id="bpCkB" hidden>✅<span class="l"> Checklist</span></button><button type="button" class="bp-btn" id="bpIdx">☰<span class="l"> Index</span></button></div>' +
      '<div id="bpZoom" class="bp-ui"><button type="button" class="bp-btn" id="bpIn" aria-label="Zoom in">+</button><button type="button" class="bp-btn" id="bpOutZ" aria-label="Zoom out">−</button><button type="button" class="bp-btn" id="bpFit" aria-label="Whole poster" title="Whole poster">⤢</button></div>' +
      '<div id="bpMini" class="bp-ui" aria-label="Map of the poster"></div>' +
      '<div id="bpCrumb" class="bp-ui off"><span id="bpWhere"></span><button type="button" class="bp-btn pri" id="bpBack">◀ Out</button></div>' +
      '<div id="bpHint" class="bp-ui">Tap any part to zoom in · tap again to get closer<br>Drag to move · pinch or scroll to zoom · ◀ Out to step back</div>' +
      '<div id="bpDrawer" class="bp-ui" aria-label="Index"><div class="bp-dh"><b>Index</b><button type="button" class="bp-btn" id="bpDClose" aria-label="Close the index">✕</button></div>' +
      '<div class="bp-tabs"><button type="button" data-tab="sec" class="on">Sections</button><button type="button" data-tab="acr">Acronyms</button><button type="button" data-tab="case">Cases</button><button type="button" data-tab="mine">✎ Mine</button><button type="button" data-tab="fl" id="bpFlTab" hidden>▦ Flowcharts</button></div><div id="bpList"></div></div>';
    while (ui.firstChild) d.body.appendChild(ui.firstChild);
    function $(s) { return d.getElementById(s); }

    /* ---------- camera ---------- */
    var view = { x: 0, y: 0, k: 1 }, anim = null, idleT = null, focus = null;
    // `api` is how the whiteboard layer (bigPosterWhiteboard) plugs in: bounds grow with your notes, hooks see gestures first.
    var api = { hook: null, bnd: { x0: 0, y0: 0, x1: BW, y1: BH }, cnt: { x0: 0, y0: 0, x1: BW, y1: BH }, topX: 0, leftX: 0, onApply: [] };
    function W() { return vp.clientWidth; } function H() { return vp.clientHeight; }
    function phone() { return W() < 700; }
    function topH() { return 62 + api.topX; } function botH() { return phone() ? 64 : 70; }
    function fitK() { return Math.min((W() - 24) / BW, (H() - topH() - botH()) / BH); }
    function kMin() { var b = api.cnt; return Math.min(fitK() * 0.7, Math.min((W() - 24) / (b.x1 - b.x0), (H() - topH() - botH()) / (b.y1 - b.y0)) * 0.9); } function kMax() { return phone() ? 7 : 5; }
    function clampV(v) {
      v.k = Math.max(kMin(), Math.min(kMax(), v.k));
      var cx = (W() / 2 - v.x) / v.k, cy = (H() / 2 - v.y) / v.k;
      var b = api.bnd; cx = Math.max(b.x0, Math.min(b.x1, cx)); cy = Math.max(b.y0, Math.min(b.y1, cy));
      v.x = W() / 2 - cx * v.k; v.y = H() / 2 - cy * v.k; return v;
    }
    function apply(moving) {
      board.style.transform = 'translate(' + view.x + 'px,' + view.y + 'px) scale(' + view.k + ')';
      if (moving) { board.classList.add('mv'); clearTimeout(idleT); idleT = setTimeout(function () { board.classList.remove('mv'); }, 180); }
      // the dotted table moves with the poster (dots stay 12-32 px apart on screen)
      var gs = 16 * view.k; while (gs < 12) gs *= 2; while (gs > 32) gs /= 2;
      vp.style.backgroundSize = gs + 'px ' + gs + 'px'; vp.style.backgroundPosition = view.x + 'px ' + view.y + 'px';
      drawMini();
      api.onApply.forEach(function (f) { f(); });
    }
    function rectOf(els) {
      var r = null;
      els.forEach(function (e) {
        var b = e.getBoundingClientRect(); if (!b.width && !b.height) return;
        var x0 = (b.left - view.x) / view.k, y0 = (b.top - view.y) / view.k, x1 = (b.right - view.x) / view.k, y1 = (b.bottom - view.y) / view.k;
        r = r ? { x0: Math.min(r.x0, x0), y0: Math.min(r.y0, y0), x1: Math.max(r.x1, x1), y1: Math.max(r.y1, y1) } : { x0: x0, y0: y0, x1: x1, y1: y1 };
      });
      return r && { x: r.x0, y: r.y0, w: r.x1 - r.x0, h: r.y1 - r.y0 };
    }
    function viewFor(r, kCap) {
      var m = phone() ? 10 : 28, aw = W() - 2 * m - api.leftX, ah = H() - topH() - botH() - 2 * m;
      var k = Math.min(aw / r.w, ah / r.h, kCap || (phone() ? 4.5 : 3)); k = Math.max(kMin(), k);
      var cx = r.x + r.w / 2, cy = r.y + r.h / 2;
      return { x: (W() + api.leftX) / 2 - cx * k, y: topH() + m + ah / 2 - cy * k, k: k };
    }
    function ease(t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
    function stopAnim() { if (anim) { cancelAnimationFrame(anim.raf); anim = null; } }
    function fly(to, ms, done) {
      stopAnim(); to = clampV({ x: to.x, y: to.y, k: to.k });
      var from = { x: view.x, y: view.y, k: view.k };
      var c0 = { x: (W() / 2 - from.x) / from.k, y: (H() / 2 - from.y) / from.k }, c1 = { x: (W() / 2 - to.x) / to.k, y: (H() / 2 - to.y) / to.k };
      var dist = Math.hypot(c1.x - c0.x, c1.y - c0.y), kmin = Math.min(from.k, to.k);
      var dip = Math.max(0, Math.log(dist * kmin / Math.max(W(), H()))) * 0.55;
      var dur = ms || Math.min(1100, 420 + 160 * Math.log(1 + dist * kmin / 300) + dip * 220);
      var t0 = performance.now();
      if (win.__bpInstant) dur = 1;
      function step(now) {
        var t = Math.max(0, Math.min(1, (now - t0) / dur)), e = ease(t);
        var lk = Math.log(from.k) + (Math.log(to.k) - Math.log(from.k)) * e - dip * Math.sin(Math.PI * t);
        var k = Math.exp(lk), cx = c0.x + (c1.x - c0.x) * e, cy = c0.y + (c1.y - c0.y) * e;
        // keep the target's on-screen centre where `to` puts it
        var ox = (W() / 2 - to.x) / to.k - c1.x, oy = 0;
        view.k = k; view.x = W() / 2 - (cx + ox) * k; view.y = H() / 2 - cy * k;
        if (t >= 1) { view.x = to.x; view.y = to.y; view.k = to.k; }
        apply(true);
        if (t < 1) anim.raf = requestAnimationFrame(step); else { anim = null; if (done) done(); }
      }
      anim = { raf: requestAnimationFrame(step) };
    }
    function zoomAt(px, py, k) {
      k = Math.max(kMin(), Math.min(kMax(), k));
      var bx = (px - view.x) / view.k, by = (py - view.y) / view.k;
      view.k = k; view.x = px - bx * k; view.y = py - by * k; clampV(view); apply(true);
    }
    function fitAll(ms) { setFocus(null); var c = api.cnt; fly(viewFor({ x: c.x0, y: c.y0, w: c.x1 - c.x0, h: c.y1 - c.y0 }), ms); }

    /* ---------- focus: sheet → column → section → block ---------- */
    function isHead(e) { return /^H[23]$/.test(e.tagName); }
    function section(col, child) {
      var kids = [].slice.call(col.children), i = kids.indexOf(child), s = i, e = i + 1;
      while (s > 0 && !isHead(kids[s])) s--;
      while (e < kids.length && !isHead(kids[e])) e++;
      return kids.slice(s, e);
    }
    function chainFor(t) {
      var out = [], tile = t.closest && t.closest('#bpBoard .sheet'); if (!tile) return out;
      out.push({ els: [tile], label: tile === hero ? 'Overview' : txt(tile.querySelector('h1')) });
      var col = t.closest('.col');
      if (col && tile.contains(col)) {
        out.push({ els: [col], label: txt(col.querySelector('h2')) });
        var child = t; while (child.parentElement && child.parentElement !== col) child = child.parentElement;
        if (child.parentElement === col) {
          var sec = section(col, child);
          if (sec.length > 1 && sec.length < col.children.length) out.push({ els: sec, label: txt(sec[0]) });
          if (!isHead(child) && (sec.length > 1)) out.push({ els: [child], label: short(txt(child), 7) });
        }
      } else {
        var part = t.closest('.mast,.road,.foot,.bp-map,.bp-bank,.bp-h,.bp-rem');
        if (part && tile.contains(part)) out.push({ els: [part], label: short(txt(part), 6) });
      }
      return out;
    }
    function setFocus(f) {
      focus = f;
      var c = $('bpCrumb');
      if (!f) { c.classList.add('off'); ring.classList.remove('on'); return; }
      $('bpWhere').textContent = f.chain.slice(0, f.level + 1).map(function (x) { return x.label; }).filter(Boolean).join(' › ');
      c.classList.remove('off');
      var r = rectOf(f.chain[f.level].els), p = 3 / Math.max(view.k, .2);
      if (r && f.level > 0) { ring.style.left = (r.x - 6) + 'px'; ring.style.top = (r.y - 6) + 'px'; ring.style.width = (r.w + 12) + 'px'; ring.style.height = (r.h + 12) + 'px'; ring.style.borderWidth = Math.max(2, 3 / f.k) + 'px'; ring.classList.add('on'); }
      else ring.classList.remove('on');
    }
    function goLevel(chain, level) {
      var r = rectOf(chain[level].els); if (!r) return;
      var to = viewFor(r); setFocus({ chain: chain, level: level, k: to.k }); fly(to);
    }
    function tap(t) {
      hideHint();
      var go = t.closest && t.closest('[data-bp-go]');
      if (go) return goTo(go.getAttribute('data-bp-go'));
      var chain = chainFor(t); if (!chain.length) return;
      for (var i = 0; i < chain.length; i++) {
        if (i === 0 && chain.length > 1 && phone()) continue; // a whole sheet is unreadable on a phone: go to the column
        var r = rectOf(chain[i].els); if (!r) continue;
        if (viewFor(r).k > view.k * 1.18) return goLevel(chain, i);
      }
      goLevel(chain, chain.length - 1);
    }
    function back() {
      if (!focus || focus.level === 0) return fitAll();
      goLevel(focus.chain, focus.level - 1);
    }
    function goTo(id, extra) {
      var el = null;
      if (/^acr-\d+$/.test(id)) el = d.querySelector('[data-bp-acr="' + id.slice(4) + '"]');
      else el = board.querySelector('[data-bp-id="' + id + '"]');
      if (!el) return;
      var chain = chainFor(extra || el);
      if (!chain.length) return;
      // the deepest level that contains the whole target
      var lvl = 0; chain.forEach(function (c, i) { if (c.els.some(function (e) { return e === el || e.contains(el) || el.contains(e) && c.els.length === 1; })) lvl = i; });
      if (el.classList.contains('acr') || el.hasAttribute('data-bp-acr')) { chain.push({ els: [el], label: txt(el.querySelector('.w')) || short(txt(el), 6) }); lvl = chain.length - 1; }
      goLevel(chain, lvl);
    }

    /* ---------- gestures ---------- */
    var pts = {}, g = null, vel = { x: 0, y: 0, t: 0 }, inert = null;
    /* CALIBRATION (owner, 17 Dec: drawing/erasing landed "significantly above" the finger or mouse). Screen points are
       measured against where the viewport REALLY is (vo, read at the start of every gesture), never assumed to be at 0,0:
       on phones the frame can be left shifted (e.g. after the keyboard closes), which put every stroke off by that much.
       unstick() also undoes any such shift. pts hold viewport-relative points (pinch centres need them). */
    var vo = { x: 0, y: 0 };
    function unstick() {
      try {
        if (win.scrollX || win.scrollY) win.scrollTo(0, 0);
        var se = d.scrollingElement; if (se && (se.scrollTop || se.scrollLeft)) { se.scrollTop = 0; se.scrollLeft = 0; }
        if (d.body.scrollTop || d.body.scrollLeft) { d.body.scrollTop = 0; d.body.scrollLeft = 0; }
        if (vp.scrollTop || vp.scrollLeft) { vp.scrollTop = 0; vp.scrollLeft = 0; }
      } catch (x) { /* fine */ }
    }
    function vpOff() { unstick(); var r = vp.getBoundingClientRect(); vo.x = r.left; vo.y = r.top; return vo; }
    function toBoard(x, y) { return { x: (x - vo.x - view.x) / view.k, y: (y - vo.y - view.y) / view.k }; }
    function count() { return Object.keys(pts).length; }
    function two() { var k = Object.keys(pts), a = pts[k[0]], b = pts[k[1]]; return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; }
    vp.addEventListener('pointerdown', function (e) {
      if (e.button !== undefined && e.button > 1) return;
      if (e.button === 1) e.preventDefault();
      try { vp.setPointerCapture(e.pointerId); } catch (x) { /* fine */ }
      if (e.target.closest && e.target.closest('textarea,input,select,[contenteditable],.wb-free')) return;
      if (!count()) vpOff();
      pts[e.pointerId] = { x: e.clientX - vo.x, y: e.clientY - vo.y };
      stopAnim(); if (inert) { cancelAnimationFrame(inert); inert = null; }
      if (count() === 1 && api.hook && api.hook.down(e, toBoard(e.clientX, e.clientY))) g = { m: 'hook' };
      else if (count() === 2 && g && g.m === 'hook') { api.hook.cancel(); var p0 = two(); g = { m: 'pinch', d0: p0.d || 1, x0: p0.x, y0: p0.y, v0: { x: view.x, y: view.y, k: view.k }, moved: 99 }; }
      else if (count() === 1) g = { m: 'pan', sx: e.clientX, sy: e.clientY, vx: view.x, vy: view.y, t: performance.now(), moved: 0, target: e.target };
      else if (count() === 2) { var p = two(); g = { m: 'pinch', d0: p.d || 1, x0: p.x, y0: p.y, v0: { x: view.x, y: view.y, k: view.k }, moved: 99 }; }
    });
    vp.addEventListener('pointermove', function (e) {
      if (!pts[e.pointerId] || !g) return;
      var lx = pts[e.pointerId].x + vo.x, ly = pts[e.pointerId].y + vo.y;
      pts[e.pointerId] = { x: e.clientX - vo.x, y: e.clientY - vo.y };
      if (g.m === 'hook') { api.hook.move(e, toBoard(e.clientX, e.clientY)); return; }
      if (g.m === 'pan') {
        var dx = e.clientX - g.sx, dy = e.clientY - g.sy; g.moved = Math.max(g.moved, Math.hypot(dx, dy));
        if (g.moved < 6) return;
        vp.classList.add('drag'); hideHint();
        var now = performance.now(), dt = Math.max(1, now - vel.t); vel = { x: (e.clientX - lx) / dt, y: (e.clientY - ly) / dt, t: now };
        view.x = g.vx + dx; view.y = g.vy + dy; clampV(view); apply(true);
      } else if (g.m === 'pinch' && count() >= 2) {
        hideHint();
        var p = two(), k = Math.max(kMin(), Math.min(kMax(), g.v0.k * p.d / g.d0));
        var bx = (g.x0 - g.v0.x) / g.v0.k, by = (g.y0 - g.v0.y) / g.v0.k;
        view.k = k; view.x = p.x - bx * k; view.y = p.y - by * k; clampV(view); apply(true);
      }
    });
    function up(e) {
      if (!pts[e.pointerId]) return;
      delete pts[e.pointerId]; vp.classList.remove('drag');
      if (!g) return;
      if (g.m === 'hook') { if (!count()) { api.hook.up(e, toBoard(e.clientX, e.clientY), e.type === 'pointercancel'); g = null; } return; }
      if (g.m === 'pan' && count() === 0) {
        if (g.moved < 8 && performance.now() - g.t < 600) { if (!(api.preTap && api.preTap(g.target)) && !(api.hook && api.hook.tap && api.hook.tap(g.target, toBoard(e.clientX, e.clientY)))) tap(g.target); }
        else if (performance.now() - vel.t < 80 && Math.hypot(vel.x, vel.y) > 0.25) {
          var vx = vel.x * 16, vy = vel.y * 16;
          var spin = function () { vx *= 0.92; vy *= 0.92; view.x += vx; view.y += vy; clampV(view); apply(true); if (Math.hypot(vx, vy) > 0.4) inert = requestAnimationFrame(spin); else inert = null; };
          inert = requestAnimationFrame(spin);
        }
        g = null;
      } else if (g.m === 'pinch') {
        if (count() === 1) { var k = Object.keys(pts)[0]; g = { m: 'pan', sx: pts[k].x, sy: pts[k].y, vx: view.x, vy: view.y, t: 0, moved: 99 }; }
        else if (!count()) g = null;
      }
    }
    vp.addEventListener('pointerup', up); vp.addEventListener('pointercancel', up);
    vp.addEventListener('wheel', function (e) {
      e.preventDefault(); stopAnim(); hideHint();
      var mouse = e.deltaMode === 1 || (e.deltaX === 0 && Math.abs(e.deltaY) >= 50 && Math.abs(e.deltaY) % 1 === 0);
      vpOff();
      if (e.ctrlKey || mouse) zoomAt(e.clientX - vo.x, e.clientY - vo.y, view.k * Math.exp(-e.deltaY * (e.ctrlKey ? 0.012 : (e.deltaMode === 1 ? 0.06 : 0.0022))));
      else { view.x -= e.deltaX; view.y -= e.deltaY; clampV(view); apply(true); }
    }, { passive: false });
    d.addEventListener('gesturestart', function (e) { e.preventDefault(); });
    win.addEventListener('resize', function () { vpOff(); clampV(view); apply(); fitHero(); });
    win.addEventListener('scroll', vpOff);
    if (win.visualViewport) { win.visualViewport.addEventListener('resize', vpOff); win.visualViewport.addEventListener('scroll', vpOff); }
    d.addEventListener('focusout', function () { setTimeout(vpOff, 60); setTimeout(vpOff, 400); }); // keyboard closing

    /* ---------- minimap ---------- */
    var mini = $('bpMini'), MS = 1;
    function buildMini() {
      MS = (phone() ? 120 : 160) / BW;
      mini.style.width = (BW * MS) + 'px'; mini.style.height = (BH * MS) + 'px';
      mini.innerHTML = tiles.map(function (t, i) { return '<div class="t' + (i ? '' : ' h') + '" style="left:' + (pos[i].x * MS) + 'px;top:' + (pos[i].y * MS) + 'px;width:' + (SW * MS) + 'px;height:' + (SH * MS) + 'px">' + (i ? i : '★') + '</div>'; }).join('') + '<div class="v" id="bpMV"></div>';
    }
    function drawMini() {
      var v = $('bpMV'); if (!v) return;
      var x0 = Math.max(0, -view.x / view.k), y0 = Math.max(0, (topH() - view.y) / view.k);
      var x1 = Math.min(BW, (W() - view.x) / view.k), y1 = Math.min(BH, (H() - view.y) / view.k);
      v.style.left = (x0 * MS) + 'px'; v.style.top = (y0 * MS) + 'px'; v.style.width = Math.max(4, (x1 - x0) * MS) + 'px'; v.style.height = Math.max(4, (y1 - y0) * MS) + 'px';
    }
    mini.addEventListener('click', function (e) {
      var r = mini.getBoundingClientRect(), sc = r.width / (BW * MS), bx = (e.clientX - r.left) / sc / MS, by = (e.clientY - r.top) / sc / MS;
      var k = Math.max(view.k, fitK() * 1.8); setFocus(null);
      fly({ x: W() / 2 - bx * k, y: (topH() + (H() - topH() - botH()) / 2) - by * k, k: k });
    });

    /* ---------- search ---------- */
    var hits = [], hi = -1, qT = null;
    function clearHits() {
      hits.forEach(function (m) { var p = m.parentNode; if (!p) return; p.replaceChild(d.createTextNode(m.textContent), m); p.normalize(); });
      hits = []; hi = -1;
    }
    function find(q) {
      clearHits();
      q = q.trim();
      if (q.length >= 2) {
        var re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+'), 'gi'), nodes = [];
        var tw = d.createTreeWalker(board, NodeFilter.SHOW_TEXT, { acceptNode: function (nd) { return nd.parentElement.closest('.bp-hero,svg,#bpRing,.wb-chk,.wb-ed,#flLayer') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT; } });
        while (tw.nextNode()) nodes.push(tw.currentNode);
        nodes.forEach(function (nd) {
          var s = nd.nodeValue, m, last = 0, frag = null; re.lastIndex = 0;
          while ((m = re.exec(s))) {
            if (!m[0]) { re.lastIndex++; continue; }
            frag = frag || d.createDocumentFragment();
            frag.appendChild(d.createTextNode(s.slice(last, m.index)));
            var mk = d.createElement('mark'); mk.className = 'bp-hit'; mk.textContent = m[0]; frag.appendChild(mk); hits.push(mk);
            last = m.index + m[0].length;
          }
          if (frag) { frag.appendChild(d.createTextNode(s.slice(last))); nd.parentNode.replaceChild(frag, nd); }
        });
      }
      $('bpCount').textContent = q.length < 2 ? '' : hits.length ? hits.length + ' found' : 'none';
      $('bpPrev').disabled = $('bpNext').disabled = !hits.length;
    }
    function showHit(i) {
      if (!hits.length) return;
      hi = (i + hits.length) % hits.length;
      hits.forEach(function (m, j) { m.classList.toggle('on', j === hi); });
      $('bpCount').textContent = (hi + 1) + ' of ' + hits.length;
      var m = hits[hi], blk = m.closest('li,p,.q,.acr,.ko>div,.pct,h3,h2,h1,.foot,.gate') || m;
      var chain = chainFor(m), lvl = chain.length - 1;
      var col = m.closest('.col'), r = rectOf([blk]), rc = col ? rectOf([col]) : r;
      var k = Math.min(viewFor({ x: rc.x, y: r.y, w: rc.w, h: r.h }).k, phone() ? 4 : 2.6);
      if (chain.length) setFocus({ chain: chain, level: lvl, k: k });
      fly({ x: W() / 2 - (r.x + r.w / 2) * k, y: (topH() + (H() - topH() - botH()) / 2) - (r.y + r.h / 2) * k, k: k });
    }
    $('bpQ').addEventListener('input', function () { clearTimeout(qT); var v = this.value; qT = setTimeout(function () { find(v); }, 220); });
    $('bpQ').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); clearTimeout(qT); if (!hits.length || hi < 0 && this.value.trim() !== (this._q || '')) find(this.value); this._q = this.value.trim(); showHit(e.shiftKey ? hi - 1 : hi + 1); if (phone()) this.blur(); }
      else if (e.key === 'Escape') { this.value = ''; find(''); this.blur(); }
    });
    $('bpNext').addEventListener('click', function (e) { e.preventDefault(); showHit(hi + 1); });
    $('bpPrev').addEventListener('click', function (e) { e.preventDefault(); showHit(hi - 1); });

    /* ---------- index ---------- */
    var tab = 'sec', cases = null;
    function caseList() {
      if (cases) return cases;
      var map = {};
      [].slice.call(board.querySelectorAll('.c')).forEach(function (c) {
        if (c.closest('.bp-hero')) return;
        var name = txt(c).replace(/[\s.,;:]+$/, ''); if (name.length < 3) return;
        var key = name.toLowerCase(); (map[key] = map[key] || { name: name, els: [] }).els.push(c);
      });
      cases = Object.keys(map).map(function (k) { return map[k]; }).sort(function (a, b) { return a.name.replace(/^(R|DPP|AG's|Re)\b\s*(v\s*)?/i, '').localeCompare(b.name.replace(/^(R|DPP|AG's|Re)\b\s*(v\s*)?/i, '')); });
      return cases;
    }
    function renderList() {
      var L = $('bpList'), h = '';
      if (tab === 'sec') info.forEach(function (s, i) {
        h += '<div class="g">' + (i + 1) + ' · ' + esc(s.title) + '</div><button type="button" data-go="' + s.id + '">Whole sheet</button>';
        s.cols.forEach(function (c) {
          h += '<button type="button" data-go="' + c.id + '"><b>' + esc(c.gate ? c.gate + ' · ' : '') + '</b>' + esc(c.h) + '</button>';
          [].slice.call(c.el.querySelectorAll(':scope > h3')).forEach(function (h3, j) { h += '<button type="button" class="l2" data-h3="' + c.id + ':' + j + '">' + esc(txt(h3)) + '</button>'; });
        });
      });
      else if (tab === 'acr') h = acrs.length ? acrs.map(function (a, i) { return '<button type="button" class="ac" data-go="acr-' + i + '"><b>' + esc(a.word) + '</b>' + esc(a.parts.map(function (p) { return p[1]; }).join(' · ')) + '</button>'; }).join('') : '<p>No acronyms on this poster.</p>';
      else if (tab === 'mine') h = api.mineHTML ? api.mineHTML() : '';
      else if (tab === 'fl') h = api.flHTML ? api.flHTML() : '';
      else h = caseList().map(function (c, i) { return '<button type="button" data-case="' + i + '">' + esc(c.name) + (c.els.length > 1 ? '<span class="cnt">' + c.els.length + ' places</span>' : '') + '</button>'; }).join('') || '<p>No cases found.</p>';
      L.innerHTML = h; L.scrollTop = 0;
    }
    function openIdx(on) { $('bpDrawer').classList.toggle('open', on); if (on) { renderList(); if (api.closeCk) api.closeCk(); } }
    $('bpIdx').addEventListener('click', function () { openIdx(!$('bpDrawer').classList.contains('open')); });
    $('bpDClose').addEventListener('click', function () { openIdx(false); });
    [].slice.call(d.querySelectorAll('.bp-tabs button')).forEach(function (b) {
      b.addEventListener('click', function () { tab = b.getAttribute('data-tab'); [].slice.call(d.querySelectorAll('.bp-tabs button')).forEach(function (x) { x.classList.toggle('on', x === b); }); renderList(); });
    });
    var caseAt = {};
    $('bpList').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (phone()) openIdx(false);
      if (b.hasAttribute('data-go')) return goTo(b.getAttribute('data-go'));
      if (b.hasAttribute('data-mine') && api.goMine) return api.goMine(b.getAttribute('data-mine'));
      if (b.hasAttribute('data-flgo') && api.flGo) return api.flGo(b.getAttribute('data-flgo'));
      if (b.hasAttribute('data-h3')) {
        var p = b.getAttribute('data-h3').split(':'), col = board.querySelector('[data-bp-id="' + p[0] + '"]'), h3 = col && col.querySelectorAll(':scope > h3')[+p[1]];
        if (h3) { var ch = chainFor(h3); goLevel(ch, ch.length - 1); } return;
      }
      if (b.hasAttribute('data-case')) {
        var i = +b.getAttribute('data-case'), c = caseList()[i], at = caseAt[i] = ((caseAt[i] == null ? -1 : caseAt[i]) + 1) % c.els.length;
        var el = c.els[at], chain = chainFor(el), blk = el.closest('li,p,.q,.acr,.ko>div,.pct') || el;
        chain.push({ els: [blk], label: c.name + (c.els.length > 1 ? ' (' + (at + 1) + ' of ' + c.els.length + ')' : '') });
        goLevel(chain, chain.length - 1);
      }
    });

    /* ---------- buttons, keys ---------- */
    function centreZoom(f) { stopAnim(); var k = Math.max(kMin(), Math.min(kMax(), view.k * f)); var cx = W() / 2, cy = (topH() + H() - botH()) / 2, bx = (cx - view.x) / view.k, by = (cy - view.y) / view.k; fly({ x: cx - bx * k, y: cy - by * k, k: k }, 320); }
    $('bpIn').addEventListener('click', function () { hideHint(); centreZoom(1.6); });
    $('bpOutZ').addEventListener('click', function () { hideHint(); centreZoom(1 / 1.6); });
    $('bpFit').addEventListener('click', function () { hideHint(); fitAll(); });
    $('bpBack').addEventListener('click', function () { back(); });
    d.addEventListener('keydown', function (e) {
      if (e.target && (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.target.isContentEditable)) return;
      if (api.hook && api.hook.key && api.hook.key(e)) return;
      var step = 90;
      if (e.key === '/') { e.preventDefault(); $('bpQ').focus(); }
      else if (e.key === 'Escape') { if (api.hook && api.hook.esc && api.hook.esc()) return; if ($('bpDrawer').classList.contains('open')) openIdx(false); else if (focus) back(); else if (win.parent !== win) win.parent.postMessage({ bp: 'close' }, '*'); }
      else if (e.key === '+' || e.key === '=') centreZoom(1.4);
      else if (e.key === '-' || e.key === '_') centreZoom(1 / 1.4);
      else if (e.key === '0') fitAll();
      else if (/^Arrow/.test(e.key)) { e.preventDefault(); stopAnim(); view.x += e.key === 'ArrowLeft' ? step : e.key === 'ArrowRight' ? -step : 0; view.y += e.key === 'ArrowUp' ? step : e.key === 'ArrowDown' ? -step : 0; clampV(view); apply(true); }
    });
    var hinted = false;
    function hideHint() { if (hinted) return; hinted = true; $('bpHint').classList.add('off'); }
    setTimeout(hideHint, 6000);

    /* ---------- start ---------- */
    function start() {
      fitHero(); buildMini();
      var f = viewFor({ x: 0, y: 0, w: BW, h: BH }); view.x = f.x; view.y = f.y; view.k = f.k; apply();
      win.__bp = { view: view, BW: BW, BH: BH, tiles: n, acrs: acrs.length, cases: function () { return caseList().length; }, hits: function () { return hits.length; },
        where: function () { return focus ? $('bpWhere').textContent : ''; }, goTo: goTo, back: back, fitAll: fitAll, tap: function (sel) { var e = board.querySelector(sel); if (e) tap(e); } };
      api.board = board; api.vp = vp; api.view = view; api.apply = apply; api.clampV = clampV; api.fly = fly; api.viewFor = viewFor;
      api.rectOf = rectOf; api.W = W; api.H = H; api.topH = topH; api.botH = botH; api.phone = phone; api.setFocus = setFocus; api.hideHint = hideHint;
      api.vpOff = vpOff; api.vo = vo; api.BW = BW; api.BH = BH; api.txt = txt; api.esc = esc; api.stopAnim = stopAnim; api.toBoard = toBoard; api.hero = hero; api.title = title;
      api.chainFor = chainFor; api.goLevel = goLevel; api.renderList = function () { if ($('bpDrawer').classList.contains('open') && (tab === 'mine' || tab === 'fl')) renderList(); };
      api.showFlTab = function (n) { $('bpFlTab').hidden = !n; };
      api.openIdx = openIdx; api.cfg = cfg;
      api.search = function (q) { var i = $('bpQ'); i.value = q; i._q = q; clearTimeout(qT); find(q); if (hits.length) showHit(0); return hits.length; };
      if (typeof win.__bpWb === 'function') win.__bpWb(api);
      if (typeof win.__bpCk === 'function') win.__bpCk(api);
      if (typeof win.__bpFl === 'function') win.__bpFl(api);
      win.__bp.api = api;
      try { win.parent.postMessage({ bp: 'ready' }, '*'); } catch (x) { /* fine */ }
    }
    var started = false;
    function go() { if (started) return; started = true; start(); }
    if (d.fonts && d.fonts.ready) d.fonts.ready.then(go, go);
    setTimeout(go, 1800);
  }
