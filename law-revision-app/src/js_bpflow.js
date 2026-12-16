  /* ---------- Textbook flowcharts around the big poster ----------
     Owner, 16 Dec: "extract all of the flowcharts (only the ones relevant to the topics in my big posters) from each of these 3
     textbooks … change their style … so that they match the style of the posters and then dot them around the edge of each of the
     big posters … a little interactive marker next to where it discusses it … when I click that marker it automatically whisks me
     to the relevant flowchart … you must not change any of the content in the flowcharts at all".
     - The flowcharts are the owner's textbook content: they live ONLY in the owner's db as `bpflow/<cheat id>/items/<id>`
       {id, n (figure number), title, page, book, anchor (a poster heading), svg, w, h, at}. Never commit them.
       Each svg was redrawn by Claude Code from the PDF's own vector paths and text: every word copied character for character,
       same layout, only colours, line weights and the font changed (blue boxes, orange lines and arrows, like the posters).
     - `bigPosterFlows` runs INSIDE the poster frame (stringified, injected before the engine; the engine calls `window.__bpFl(api)`).
       Cards sit in lanes around the board's edges, each on the side nearest its heading; a small orange "▦ n" tab sits after the
       heading's text. Tap the tab → fly to the card; "◀ Back" → back to where you were. Index tab "▦ Flowcharts".
     - App side: `bpflOpen(c)` listens to the collection and sends 'fl' {list} to the frame. */
  function bigPosterFlows() {
    var d = document, win = window, ORG = '#ff6b1a', BLUE = '#0b6fb8', INK = '#16181d';
    win.__bpFl = function (api) {
      var css = [
        '#flLayer{position:absolute;left:0;top:0;width:0;height:0}',
        '.fl-card{position:absolute;box-sizing:border-box;background:#fff;border:2.5px solid ' + BLUE + ';border-radius:12px;padding:16px 20px 14px;box-shadow:0 10px 34px rgba(22,24,29,.16);font:400 13px/1.3 Archivo,"Archivo Narrow",Arial,sans-serif;color:' + INK + ';cursor:zoom-in}',
        '.fl-card::before{content:"";position:absolute;left:20px;right:20px;top:-2.5px;height:5px;background:' + ORG + ';border-radius:0 0 4px 4px}',
        '.fl-card.hit{animation:flHit 1.6s ease-out}',
        '@keyframes flHit{0%{box-shadow:0 0 0 0 rgba(255,107,26,.85),0 10px 34px rgba(22,24,29,.16)}100%{box-shadow:0 0 0 34px rgba(255,107,26,0),0 10px 34px rgba(22,24,29,.16)}}',
        '.fl-hd{display:flex;align-items:baseline;gap:10px;margin:2px 0 12px;flex-wrap:wrap}',
        '.fl-tag{font:700 11px/1 "Archivo Narrow",Archivo,sans-serif;letter-spacing:.08em;color:#fff;background:' + BLUE + ';border-radius:4px;padding:5px 7px 4px;white-space:nowrap}',
        '.fl-tag b{color:#fff}',
        '.fl-hd h4{margin:0;font:800 20px/1.15 Archivo,sans-serif;color:' + BLUE + '}',
        '.fl-svg svg{display:block;height:auto}',
        '.fl-ft{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:12px;padding-top:9px;border-top:1.5px dashed ' + ORG + ';font:500 11.5px/1.3 "Archivo Narrow",Archivo,sans-serif;color:#555b66}',
        '.fl-back{all:unset;cursor:pointer;flex:none;font:700 12.5px/1 Archivo,sans-serif;color:#fff;background:' + ORG + ';border-radius:999px;padding:7px 12px 6px;white-space:nowrap}',
        '.fl-back:hover{background:#e85a0c}',
        '.fl-mks{position:absolute;display:flex;gap:.22em;transform:translateY(-50%);white-space:nowrap;z-index:3}',
        '.fl-mk{all:unset;box-sizing:border-box;cursor:pointer;display:inline-flex;align-items:center;gap:.22em;height:1.5em;padding:0 .42em 0 .3em;border-radius:.75em;background:' + ORG + ';color:#fff;font:700 1em/1 Archivo,sans-serif;box-shadow:0 0 0 .12em #fff,0 0 0 .3em rgba(255,107,26,.32);animation:flGlow 2.8s ease-in-out infinite}',
        '.fl-mk svg{width:1.05em;height:1.05em;flex:none}',
        '.fl-mk:hover{background:#e85a0c}',
        '.fl-mk.hit{animation:flHit2 1.6s ease-out}',
        '@keyframes flGlow{0%,100%{box-shadow:0 0 0 .12em #fff,0 0 0 .3em rgba(255,107,26,.32)}50%{box-shadow:0 0 0 .12em #fff,0 0 0 .5em rgba(255,107,26,.14)}}',
        '@keyframes flHit2{0%{box-shadow:0 0 0 .12em #fff,0 0 0 0 rgba(255,107,26,.9)}100%{box-shadow:0 0 0 .12em #fff,0 0 0 1.6em rgba(255,107,26,0)}}',
        '@media (prefers-reduced-motion:reduce){.fl-mk{animation:none}}',
        '#flPick{position:fixed;z-index:30;background:#fff;border:2px solid ' + BLUE + ';border-radius:12px;box-shadow:0 10px 30px rgba(0,0,0,.22);padding:8px;display:flex;flex-direction:column;gap:4px;max-width:min(340px,calc(100vw - 16px));font:500 14px/1.25 Archivo,sans-serif}',
        '#flPick[hidden]{display:none}',
        '#flPick .h{font:700 11px/1 "Archivo Narrow",Archivo,sans-serif;letter-spacing:.08em;color:' + ORG + ';padding:4px 6px 2px}',
        '#flPick button{all:unset;cursor:pointer;padding:8px 10px;border-radius:8px;color:' + INK + '}',
        '#flPick button b{color:#fff;background:' + BLUE + ';border-radius:4px;padding:2px 5px;margin-right:7px;font-size:12px}',
        '#flPick button:hover,#flPick button:focus-visible{background:#fde3d3}'
      ].join('');
      var st = d.createElement('style'); st.textContent = css; d.head.appendChild(st);
      var layer = d.createElement('div'); layer.id = 'flLayer'; api.board.appendChild(layer);
      var pick = d.createElement('div'); pick.id = 'flPick'; pick.className = 'bp-ui'; pick.hidden = true; d.body.appendChild(pick);
      pick.addEventListener('click', function (e) { var b = e.target.closest('button[data-id]'); if (b) { pick.hidden = true; go(b.getAttribute('data-id'), true); } });
      function hidePick() { pick.hidden = true; }
      api.onApply.push(function () { if (!pick.hidden) hidePick(); });
      d.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !pick.hidden) { e.stopPropagation(); hidePick(); } }, true);
      function showPick(mk, ids) {
        pick.innerHTML = '<div class="h">FLOWCHARTS FROM YOUR TEXTBOOK</div>' + ids.filter(function (id) { return byId[id]; }).map(function (id) { var f = byId[id]; return '<button type="button" data-id="' + esc(id) + '"><b>' + esc(f.n) + '</b>' + esc(f.title) + '</button>'; }).join('');
        pick.hidden = false;
        var r = mk.getBoundingClientRect(), pw = pick.offsetWidth, ph = pick.offsetHeight, W = api.W(), H = api.H();
        var x = Math.max(8, Math.min(W - pw - 8, r.left + r.width / 2 - pw / 2)), y = r.bottom + 8;
        if (y + ph > H - 8) y = Math.max(8, r.top - ph - 8);
        pick.style.left = x + 'px'; pick.style.top = y + 'px';
      }
      var list = [], byId = {}, cards = {}, heads = {}, back = null, S = 1.45, GAP = 36, M = 70;
      var ICON = '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="5" y="1" width="6" height="4" rx="1" fill="none" stroke="#fff" stroke-width="1.6"/><rect x="1" y="11" width="5" height="4" rx="1" fill="none" stroke="#fff" stroke-width="1.6"/><rect x="10" y="11" width="5" height="4" rx="1" fill="none" stroke="#fff" stroke-width="1.6"/><path d="M8 5v3M3.5 11V8h9v3" fill="none" stroke="#fff" stroke-width="1.6"/></svg>';
      function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
      function norm(s) { return String(s || '').replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim().toLowerCase(); }
      // The drawings come from the owner's own db, but only plain drawing elements are ever put in the page.
      var TAGS = { svg: 1, path: 1, text: 1, g: 1, tspan: 1 };
      var ATTRS = { viewBox: 1, width: 1, height: 1, 'font-family': 1, fill: 1, d: 1, stroke: 1, 'stroke-width': 1, 'stroke-linejoin': 1, 'stroke-linecap': 1, 'stroke-dasharray': 1, 'fill-rule': 1, x: 1, y: 1, 'font-size': 1, 'font-style': 1, 'font-weight': 1, textLength: 1, lengthAdjust: 1 };
      function cleanSvg(src) {
        var doc; try { doc = new DOMParser().parseFromString(String(src), 'image/svg+xml'); } catch (e) { return null; }
        var root = doc && doc.documentElement; if (!root || root.nodeName !== 'svg' || doc.getElementsByTagName('parsererror').length) return null;
        (function walk(el) {
          [].slice.call(el.children).forEach(function (c) { if (!TAGS[c.nodeName]) el.removeChild(c); else walk(c); });
          [].slice.call(el.attributes).forEach(function (a) { if (!ATTRS[a.name] || /url\s*\(|javascript:|expression/i.test(a.value)) el.removeAttribute(a.name); });
        })(root);
        return d.importNode(root, true);
      }
      function headingFor(anchor) {
        var a = norm(anchor), hs = [].slice.call(api.board.querySelectorAll('.sheet h1,.sheet h2,.sheet h3,.sheet h4')).filter(function (h) { return !h.closest('.bp-hero'); });
        return hs.filter(function (h) { return norm(h.textContent) === a; })[0] || hs.filter(function (h) { return norm(h.textContent).indexOf(a) === 0; })[0] || null;
      }
      function textEnd(h) {
        // the end of the heading's words, in board units (the tab goes right after them)
        var rg = d.createRange(); rg.selectNodeContents(h);
        var rs = [].slice.call(rg.getClientRects()).filter(function (r) { return r.width > 0; }), v = api.view;
        var hb = h.getBoundingClientRect(), last = rs.length ? rs[rs.length - 1] : hb;
        return { x: (last.right - v.x) / v.k, y: ((last.top + last.bottom) / 2 - v.y) / v.k, right: (hb.right - v.x) / v.k, top: (hb.top - v.y) / v.k };
      }
      function cardHTML(f) {
        return '<div class="fl-hd"><span class="fl-tag">FLOWCHART <b>' + esc(f.n) + '</b></span><h4>' + esc(f.title) + '</h4></div><div class="fl-svg"></div>' +
          '<div class="fl-ft"><span>From your ' + esc(f.book || 'textbook') + ', Figure ' + esc(f.n) + (f.page ? ', p ' + esc(f.page) : '') + ' · wording exactly as printed</span>' +
          (f.anchor ? '<button type="button" class="fl-back" data-fl="back" data-id="' + esc(f.id) + '">◀ Back to “' + esc(f.anchor) + '”</button>' : '') + '</div>';
      }
      function build() {
        layer.innerHTML = ''; cards = {}; heads = {}; byId = {};
        var BW = api.BW, BH = api.BH, items = [];
        list.forEach(function (f) {
          var svg = cleanSvg(f.svg); if (!svg) return;
          byId[f.id] = f;
          var w = Math.max(60, +f.w || 300), h = Math.max(40, +f.h || 200);
          svg.setAttribute('width', (w * S).toFixed(1)); svg.setAttribute('height', (h * S).toFixed(1));
          var el = d.createElement('div'); el.className = 'fl-card'; el.setAttribute('data-fl', 'card'); el.setAttribute('data-id', f.id);
          el.innerHTML = cardHTML(f); el.querySelector('.fl-svg').appendChild(svg);
          el.style.width = (w * S + 45) + 'px'; el.style.visibility = 'hidden'; layer.appendChild(el);
          var hd = f.anchor ? headingFor(f.anchor) : null, r = hd ? api.rectOf([hd]) : null;
          cards[f.id] = el;
          items.push({ f: f, el: el, hd: hd, ax: r ? r.x + r.w / 2 : BW / 2, ay: r ? r.y + r.h / 2 : BH / 2, w: el.offsetWidth, h: el.offsetHeight });
          if (hd) { var key = list.indexOf(f) + ''; (hd._fl = hd._fl || []).push(f); heads[f.id] = hd; }
        });
        // choose a side for each card: the nearest edge, but a side that is filling up costs more (another lane further out)
        var used = { t: 0, b: 0, l: 0, r: 0 }, len = { t: BW, b: BW, l: BH, r: BH };
        items.slice().sort(function (a, b) { return Math.min(a.ax, BW - a.ax, a.ay, BH - a.ay) - Math.min(b.ax, BW - b.ax, b.ay, BH - b.ay); }).forEach(function (it) {
          var dist = { l: it.ax, r: BW - it.ax, t: it.ay, b: BH - it.ay }, best = null, bc = Infinity;
          Object.keys(dist).forEach(function (s) {
            var along = s === 't' || s === 'b' ? it.w : it.h, c = dist[s] + 900 * Math.floor((used[s] + along + GAP) / (len[s] + (s === 't' || s === 'b' ? BW * 0.9 : 0)));
            if (c < bc) { bc = c; best = s; }
          });
          it.side = best; used[best] += (best === 't' || best === 'b' ? it.w : it.h) + GAP;
        });
        // pack each side into lanes: as many lanes as the side needs, cards shared out evenly (in order along the side), then each
        // lane is spread so every card stays as close as it can to its heading. Top and bottom lanes may run past the corners.
        var box = { x0: 0, y0: 0, x1: BW, y1: BH };
        ['t', 'b', 'l', 'r'].forEach(function (s) {
          var hz = s === 't' || s === 'b', its = items.filter(function (it) { return it.side === s; });
          if (!its.length) return;
          var ext = hz ? BW * 0.45 : 0, lo = -ext, hi = len[s] + ext, span = hi - lo;
          its.sort(function (a, b) { return hz ? a.ax - b.ax : a.ay - b.ay; });
          var total = its.reduce(function (t, it) { return t + (hz ? it.w : it.h) + GAP; }, 0), nl = Math.max(1, Math.ceil(total / span)), lanes = [];
          var sz = function (it) { return (hz ? it.w : it.h) + GAP; };
          for (; ; nl++) { // add lanes until every lane fits along the side
            lanes = []; for (var i = 0; i < nl; i++) lanes.push({ its: [], depth: 0, sum: 0 });
            its.forEach(function (it, i) { var ln = lanes[i % nl]; ln.its.push(it); ln.sum += sz(it); });
            if (lanes.every(function (ln) { return ln.sum <= span + GAP; }) || nl >= its.length) break;
          }
          lanes.forEach(function (ln) {
            var prev = -Infinity;
            ln.its.forEach(function (it) { var size = hz ? it.w : it.h; it.at = Math.max(lo, (hz ? it.ax : it.ay) - size / 2, prev + GAP); prev = it.at + size; ln.depth = Math.max(ln.depth, hz ? it.h : it.w); });
            var next = Infinity;
            for (var j = ln.its.length - 1; j >= 0; j--) { var it = ln.its[j], size = hz ? it.w : it.h; it.at = Math.max(lo, Math.min(it.at, Math.min(hi, next - GAP) - size)); next = it.at; }
          });
          var off = M;
          lanes.forEach(function (ln) {
            ln.its.forEach(function (it) {
              var x, y;
              if (s === 't') { x = it.at; y = -off - it.h; } else if (s === 'b') { x = it.at; y = BH + off; }
              else if (s === 'l') { x = -off - it.w; y = it.at; } else { x = BW + off; y = it.at; }
              it.el.style.left = x + 'px'; it.el.style.top = y + 'px'; it.el.style.visibility = '';
              box.x0 = Math.min(box.x0, x); box.y0 = Math.min(box.y0, y); box.x1 = Math.max(box.x1, x + it.w); box.y1 = Math.max(box.y1, y + it.h);
            });
            off += ln.depth + GAP;
          });
        });
        // one small tab after each heading's words (several flowcharts on one heading share it: tapping it offers a choice)
        var done = [];
        items.forEach(function (it) {
          var hd = it.hd; if (!hd || done.indexOf(hd) >= 0) return; done.push(hd);
          var fl = hd._fl, fs = parseFloat(getComputedStyle(hd).fontSize) || 14, p = textEnd(hd), g = d.createElement('div');
          g.className = 'fl-mks'; g.style.fontSize = Math.max(8, Math.min(13, fs * 0.6)) + 'px';
          var one = fl.length === 1;
          g.innerHTML = '<button type="button" class="fl-mk" data-fl="mk" data-ids="' + esc(fl.map(function (f) { return f.id; }).join(',')) + '" title="' +
            esc(one ? 'Flowchart ' + fl[0].n + ': ' + fl[0].title + ' (from your textbook)' : fl.length + ' flowcharts from your textbook: ' + fl.map(function (f) { return f.n; }).join(', ')) + '" aria-label="' +
            esc(one ? 'Go to flowchart ' + fl[0].n + ', ' + fl[0].title : fl.length + ' flowcharts for this part') + '">' + ICON + (one ? esc(fl[0].n) : '×' + fl.length) + '</button>';
          layer.appendChild(g);
          var gw = g.offsetWidth, gh = g.offsetHeight, x = p.x + fs * 0.35, y = p.y;
          if (x + gw > p.right + 2) { x = p.right - gw; y = p.top - gh * 0.45; } // no room after the words: a badge on the heading's top corner
          g.style.left = x + 'px'; g.style.top = y + 'px';
          hd._fl = null;
        });
        api.flBox = list.length ? box : null;
        if (api.refreshBounds) api.refreshBounds();
        else if (api.flBox) { var c = api.cnt, Mx = Math.max(BW, BH) * 1.2; c.x0 = Math.min(c.x0, box.x0); c.y0 = Math.min(c.y0, box.y0); c.x1 = Math.max(c.x1, box.x1); c.y1 = Math.max(c.y1, box.y1); api.bnd = { x0: c.x0 - Mx, y0: c.y0 - Mx, x1: c.x1 + Mx, y1: c.y1 + Mx }; }
        if (api.showFlTab) api.showFlTab(Object.keys(cards).length);
        api.renderList();
      }
      function flash(el) { if (!el) return; el.classList.remove('hit'); void el.offsetWidth; el.classList.add('hit'); setTimeout(function () { el.classList.remove('hit'); }, 1700); }
      function go(id, from) {
        var el = cards[id]; if (!el) return;
        back = { id: id, view: from ? { x: api.view.x, y: api.view.y, k: api.view.k } : null };
        api.setFocus(null); api.hideHint();
        api.fly(api.viewFor(api.rectOf([el]), api.phone() ? 4 : 2.4), 0, function () { flash(el); });
      }
      function mkFor(id) { return [].slice.call(layer.querySelectorAll('.fl-mk')).filter(function (m) { return (m.getAttribute('data-ids') || '').split(',').indexOf(id) >= 0; })[0]; }
      function goBack(id) {
        var mk = mkFor(id), hd = heads[id];
        var done = function () { flash(mk); };
        if (back && back.id === id && back.view) { var v = back.view; back = null; api.setFocus(null); return api.fly(v, 0, done); }
        back = null;
        if (hd) { var ch = api.chainFor(hd); if (ch.length) { api.goLevel(ch, ch.length - 1); setTimeout(done, 900); } }
      }
      api.preTap = function (t) {
        var e = t && t.closest && t.closest('[data-fl]'); if (!e) { hidePick(); return false; }
        var k = e.getAttribute('data-fl'), id = e.getAttribute('data-id');
        if (k === 'mk') { var ids = (e.getAttribute('data-ids') || '').split(',').filter(Boolean); if (ids.length === 1) { hidePick(); go(ids[0], true); } else showPick(e, ids); return true; }
        hidePick();
        if (k === 'back') goBack(id);
        else if (k === 'card') { api.setFocus(null); api.fly(api.viewFor(api.rectOf([e]), api.phone() ? 4 : 2.4)); }
        return true;
      };
      api.flHTML = function () {
        var ids = Object.keys(cards); if (!ids.length) return '<p>No flowcharts on this poster.</p>';
        var num = function (n) { var p = String(n).split('.'); return (+p[0]) * 1000 + (+p[1] || 0); };
        return '<p>From your textbook, redrawn in the poster\'s colours. The words are exactly as printed.</p>' + ids.map(function (id) { return byId[id]; }).sort(function (a, b) { return num(a.n) - num(b.n); }).map(function (f) {
          return '<button type="button" data-flgo="' + esc(f.id) + '"><b>' + esc(f.n) + '</b> ' + esc(f.title) + '<span class="cnt">' + (heads[f.id] ? esc(f.anchor) : 'p ' + esc(f.page)) + '</span></button>';
        }).join('');
      };
      api.flGo = function (id) { go(id, true); };
      win.addEventListener('message', function (e) {
        var m = e.data; if (!m || m.bp !== 'fl' || !Array.isArray(m.list)) return;
        list = m.list.filter(function (f) { return f && typeof f.id === 'string' && typeof f.svg === 'string'; });
        build();
      });
      win.__bpfl = { list: function () { return list; }, cards: function () { return Object.keys(cards).length; }, marks: function () { return layer.querySelectorAll('.fl-mk').length; },
        go: function (id) { go(id, true); }, back: goBack, mk: mkFor, pick: function () { return pick; }, box: function () { return api.flBox; }, card: function (id) { return cards[id]; } };
    };
  }

  /* ---------- the app side ---------- */
  var bpfl = { c: null, unsub: null };
  function bpflClean(x) {
    if (!x || typeof x !== 'object') return null;
    var s = function (v, n) { return typeof v === 'string' ? v.slice(0, n) : ''; };
    if (typeof x.id !== 'string' || !/^[a-z0-9-]{1,40}$/i.test(x.id) || typeof x.svg !== 'string' || x.svg.length > 80000 || !/^<svg[\s>]/.test(x.svg)) return null;
    var num = function (v) { v = +v; return isFinite(v) && v > 0 && v < 5000 ? v : 0; };
    return { id: x.id, n: s(x.n, 12), title: s(x.title, 200), page: num(x.page), book: s(x.book, 80), anchor: s(x.anchor, 160), svg: x.svg, w: num(x.w), h: num(x.h) };
  }
  function bpflOpen(c) {
    bpflStop();
    var db = ch.db; bpfl.c = c;
    if (!db) return;
    try {
      bpfl.unsub = db.collection('bpflow/' + c.id + '/items').onSnapshot(function (snap) {
        if (bpfl.c !== c) return;
        bpbSend({ bp: 'fl', list: snap.docs.map(function (d) { return bpflClean(d.data()); }).filter(Boolean) });
      }, function () { /* no flowcharts: nothing is added */ });
    } catch (e) { /* fine */ }
  }
  function bpflStop() {
    if (bpfl.unsub && typeof bpfl.unsub === 'function') try { bpfl.unsub(); } catch (e) { /* fine */ }
    bpfl.unsub = null; bpfl.c = null;
  }
