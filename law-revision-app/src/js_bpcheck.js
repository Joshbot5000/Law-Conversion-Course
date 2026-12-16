  /* ======================================================================
     BIG POSTER CHECKLIST (owner, 16 Dec: "a checklist for each topic within
     the module … the key principles … key cases and statutes/key sections …
     some sort of a drop down menu within the big posters … tick off each
     part … it should then save to the big poster so that every time I come
     back to it it remembers what I have done").
     - The CONTENT is the owner's (written by Claude Code from the verified
       cheat sheets and the owner's cards, checked online) and lives in the
       owner's db as `bpcheck/<cheat id>` {id, module, title, units[{id, n,
       title, p[{id,t}], c[{id,name,pt}], s[{id,name,pt}]}]}. Never in this
       repo.
     - Ticks: `bpticks/<cheat id>` {id, t:{itemId: true|false}, at}, merge-
       written (false = unticked; the page db can't delete a field), live on
       every device (collection snapshot).
     - `bigPosterChecklist` runs INSIDE the poster frame (stringified, like
       the whiteboard): "✅ Checklist" in the top bar opens a drawer with a
       drop-down per unit, three groups (principles / cases / statutes),
       progress per unit and overall, "Hide ticked", a filter box, "📍 Show
       on poster" for anything the poster mentions, "Untick unit".
     - It also owns the frame's 'flush' reply: before the poster closes the
       app asks the frame to send every unsaved change (whiteboard items and
       ticks) at once, so closing straight after an edit loses nothing.
     ====================================================================== */
  function bigPosterChecklist() {
    var d = document, win = window;
    win.__bpCk = function (api) {
      var esc = api.esc, BLUE = '#0b6fb8', ORG = '#ff6b1a';
      function $(id) { return d.getElementById(id); }
      function send(m) { try { win.parent.postMessage(m, '*'); } catch (x) { /* fine */ } }
      var css = [
        '#ckDrawer{top:0;right:0;bottom:0;width:min(470px,100vw);background:#fff;box-shadow:-10px 0 40px rgba(0,0,0,.22);transform:translateX(105%);transition:transform .28s ease;display:flex;flex-direction:column;z-index:6}',
        '#ckDrawer.open{transform:none}',
        '#ckHead{padding:12px 12px 10px;border-bottom:1.6px solid #16181d;display:grid;gap:8px}',
        '#ckHead .r{display:flex;align-items:center;gap:8px}',
        '#ckHead .r b{font:400 16px "Archivo Black",sans-serif;color:' + BLUE + ';flex:1}',
        '#ckProg{font:600 13px Archivo,sans-serif;color:#5b6170}',
        '#ckProg b{color:#16181d}',
        '.ck-bar{height:8px;border-radius:99px;background:#eceae4;overflow:hidden;position:relative}',
        '.ck-bar i{position:absolute;left:0;top:0;bottom:0;background:' + ORG + ';border-radius:99px;transition:width .3s}',
        '#ckSave{font:600 12px Archivo,sans-serif;color:#1d9a58;white-space:nowrap}',
        '#ckSave.err{color:#d92d3a}',
        '#ckTools{display:flex;gap:6px;align-items:center;flex-wrap:wrap}',
        '#ckF{flex:1;min-width:120px;height:34px;border:1.4px solid #c3c8d2;border-radius:999px;padding:0 12px;font:500 14px Archivo,system-ui,sans-serif;outline:0;color:#16181d;background:#fff}',
        '#ckF:focus{border-color:' + BLUE + '}',
        '.ck-tg{all:unset;cursor:pointer;font:700 12px Archivo,sans-serif;padding:8px 11px;border-radius:999px;border:1.4px solid #c3c8d2;white-space:nowrap}',
        '.ck-tg.on{border-color:' + ORG + ';color:' + ORG + '}',
        '#ckList{flex:1;overflow:auto;padding:8px 10px 40px;-webkit-overflow-scrolling:touch;overscroll-behavior:contain}',
        '.ck-u{border:1.6px solid #16181d;border-radius:12px;margin:8px 0;background:#fff}',
        '.ck-u>summary{list-style:none;cursor:pointer;padding:11px 12px;display:grid;grid-template-columns:auto 1fr auto;gap:4px 10px;align-items:center}',
        '.ck-u>summary::-webkit-details-marker{display:none}',
        '.ck-u>summary .n{font:400 12px "Archivo Black",sans-serif;color:#fff;background:' + BLUE + ';border-radius:999px;padding:4px 9px;white-space:nowrap}',
        '.ck-u.all>summary .n{background:#1d9a58}',
        '.ck-u>summary .t{font:700 14px/1.25 Archivo,sans-serif;color:#16181d}',
        '.ck-u>summary .pc{font:700 12px Archivo,sans-serif;color:#5b6170;white-space:nowrap}',
        '.ck-u>summary .ck-bar{grid-column:1/-1;height:5px}',
        '.ck-u>summary .ar{display:inline-block;transition:transform .2s;color:' + ORG + ';margin-left:4px}',
        '.ck-u[open]>summary .ar{transform:rotate(90deg)}',
        '.ck-u[open]>summary{border-bottom:1.4px dashed #c3c8d2}',
        '.ck-g{padding:6px 8px 2px}',
        '.ck-g h4{margin:6px 4px 4px;font:400 12.5px "Archivo Black",sans-serif;color:' + BLUE + ';display:flex;gap:8px;align-items:center;text-transform:uppercase;letter-spacing:.3px}',
        '.ck-g h4 span{font:700 11px Archivo,sans-serif;color:#5b6170;text-transform:none;letter-spacing:0}',
        '.ck-r{display:flex;align-items:flex-start;gap:4px;border-radius:8px}',
        '.ck-r:hover{background:#f6f4ef}',
        '.ck-r label{flex:1;display:flex;gap:10px;align-items:flex-start;padding:7px 6px;cursor:pointer;font:500 13.5px/1.38 Archivo,sans-serif;color:#16181d}',
        '.ck-r input{flex:none;width:20px;height:20px;margin:0;accent-color:' + ORG + ';cursor:pointer}',
        '.ck-r b{font-weight:800;color:#16181d}',
        '.ck-r .pt{color:#3d4250}',
        '.ck-r.done label{color:#8a8f9a}',
        '.ck-r.done b,.ck-r.done .pt{color:#8a8f9a;text-decoration:line-through;text-decoration-color:rgba(255,107,26,.7)}',
        '.ck-go{all:unset;cursor:pointer;flex:none;font-size:15px;padding:6px 7px;border-radius:8px}',
        '.ck-go:hover{background:#ffe9dc}',
        '.ck-ft{display:flex;justify-content:flex-end;gap:6px;padding:4px 10px 10px}',
        '.ck-ft button{all:unset;cursor:pointer;font:700 12px Archivo,sans-serif;color:#5b6170;padding:6px 10px;border-radius:999px;border:1.2px solid #c3c8d2}',
        '.ck-ft button.sure{color:#d92d3a;border-color:#d92d3a}',
        '.ck-none{padding:16px 6px;color:#5b6170;font:500 14px/1.4 Archivo,sans-serif}',
        '#bpCkB.pulse{animation:ckp 1.2s ease 2}',
        '@keyframes ckp{50%{box-shadow:0 0 0 6px rgba(255,107,26,.35)}}',
        '#bpCkB .ckn{font:700 11px Archivo,sans-serif;color:#5b6170}',
        '@media (max-width:700px){#bpCkB .ckn{display:none}#ckHead .r{padding-left:58px;min-height:44px}}'
      ].join('\n');
      var st = d.createElement('style'); st.textContent = css; d.head.appendChild(st);
      var dr = d.createElement('div'); dr.id = 'ckDrawer'; dr.className = 'bp-ui'; dr.setAttribute('aria-label', 'Checklist');
      dr.innerHTML = '<div id="ckHead"><div class="r"><b>✅ Checklist</b><span id="ckSave"></span><button type="button" class="bp-btn" id="ckClose" aria-label="Close the checklist">✕</button></div>' +
        '<div id="ckProg"></div><div class="ck-bar"><i id="ckBar" style="width:0"></i></div>' +
        '<div id="ckTools"><input id="ckF" type="search" placeholder="Find in the checklist" autocomplete="off" aria-label="Find in the checklist">' +
        '<button type="button" class="ck-tg" id="ckHide">Hide ticked</button><button type="button" class="ck-tg" id="ckAll">Open all</button></div></div><div id="ckList"></div>';
      d.body.appendChild(dr);
      var btn = $('bpCkB');

      var list = null, ticks = {}, pend = {}, sendT = null, hide = false, filt = '', openU = {}, sure = null, boardText = null;
      try { openU = JSON.parse(localStorage.getItem('lr-bp-ck-open') || '{}') || {}; } catch (x) { openU = {}; }
      function saveOpen() { try { localStorage.setItem('lr-bp-ck-open', JSON.stringify(openU)); } catch (x) { /* sandboxed: fine */ } }
      function items(u) { return u.p.concat(u.c, u.s); }
      function done(arr) { return arr.filter(function (x) { return ticks[x.id]; }).length; }
      function allItems() { var a = []; (list ? list.units : []).forEach(function (u) { a = a.concat(items(u)); }); return a; }

      // Where on the poster is it mentioned? (cases and statutes only)
      function bText() {
        if (boardText !== null) return boardText;
        // One string per text node: the poster search matches within a text node, so only offer what it can find.
        boardText = [];
        [].slice.call(api.board.querySelectorAll('.sheet:not(.bp-hero)')).forEach(function (sh) {
          var tw = d.createTreeWalker(sh, NodeFilter.SHOW_TEXT, null);
          while (tw.nextNode()) { var v = tw.currentNode.nodeValue.replace(/\s+/g, ' ').toLowerCase(); if (v.trim().length > 2) boardText.push(v); }
        });
        boardText = '\u0001' + boardText.join('\u0001') + '\u0001';
        return boardText;
      }
      var GENERIC = /^(r|re|the|ag|ag's|dpp|attorney-general|a|b|c|f|g|p|t|x|j|jm|bm|mpc|cc|v)$/i;
      function placeFor(x) {
        var name = x.name || '', tries = [];
        var base = name.replace(/\s*[\[(].*$/, '').replace(/[;,].*$/, '').trim();
        if (/ Act \d{4}/.test(name)) {
          var act = name.split(',')[0].trim(), yr = (act.match(/\d{4}/) || [''])[0];
          var ini = act.replace(/\d{4}/, '').replace(/\([^)]*\)/g, '').split(/\s+/).filter(function (w) { return /^[A-Z]/.test(w); }).map(function (w) { return w[0]; }).join('');
          tries.push(act); if (ini.length >= 2) tries.push(ini + ' ' + yr);
        } else {
          tries.push(base);
          var parts = base.split(/\s+v\s+/);
          parts.forEach(function (p) { p = p.replace(/^(R|Re)\s+/, '').trim(); var w = p.split(/\s+/)[0] || ''; if (w.length >= 4 && !GENERIC.test(w)) tries.push(w); });
        }
        var t = bText();
        for (var i = 0; i < tries.length; i++) { var q = tries[i].trim(); if (q.length >= 3 && t.indexOf(q.toLowerCase()) >= 0) return q; }
        return '';
      }

      function rowHTML(x) {
        var on = !!ticks[x.id], q = x.name ? placeFor(x) : '';
        var body = x.name ? '<span><b>' + esc(x.name) + '</b> <span class="pt">– ' + esc(x.pt) + '</span></span>' : '<span>' + esc(x.t) + '</span>';
        return '<div class="ck-r' + (on ? ' done' : '') + '" data-row="' + x.id + '"><label><input type="checkbox" data-ck="' + x.id + '"' + (on ? ' checked' : '') + '>' + body + '</label>' +
          (q ? '<button type="button" class="ck-go" data-q="' + esc(q) + '" title="Show on the poster" aria-label="Show ' + esc(x.name) + ' on the poster">📍</button>' : '') + '</div>';
      }
      function match(x) {
        if (hide && ticks[x.id]) return false;
        if (!filt) return true;
        return ((x.t || '') + ' ' + (x.name || '') + ' ' + (x.pt || '')).toLowerCase().indexOf(filt) >= 0;
      }
      function render() {
        var L = $('ckList');
        if (!list) { L.innerHTML = '<p class="ck-none">Loading your checklist…</p>'; return; }
        var h = '', shown = 0;
        list.units.forEach(function (u) {
          var all = items(u), dn = done(all), groups = [['p', 'Key principles'], ['c', 'Key cases'], ['s', 'Key statutes & sections']], inner = '';
          groups.forEach(function (g) {
            var arr = u[g[0]]; if (!arr.length) return;
            var vis = arr.filter(match); if (!vis.length) return;
            inner += '<div class="ck-g"><h4>' + g[1] + ' <span data-gc="' + u.id + g[0] + '">' + done(arr) + '/' + arr.length + '</span></h4>' + vis.map(rowHTML).join('') + '</div>';
            shown += vis.length;
          });
          if (!inner && (filt || hide)) return;
          var open = filt || openU[list.id + ':' + u.id];
          h += '<details class="ck-u' + (dn === all.length ? ' all' : '') + '" data-u="' + u.id + '"' + (open ? ' open' : '') + '><summary><span class="n">Unit ' + u.n + '</span><span class="t">' + esc(u.title) + '<span class="ar">›</span></span>' +
            '<span class="pc" data-uc="' + u.id + '">' + dn + '/' + all.length + '</span><span class="ck-bar"><i data-ub="' + u.id + '" style="width:' + (all.length ? Math.round(dn * 100 / all.length) : 0) + '%"></i></span></summary>' +
            (inner || '<p class="ck-none">All ticked. ' + (hide ? 'Turn off "Hide ticked" to see them.' : '') + '</p>') +
            '<div class="ck-ft"><button type="button" data-untick="' + u.id + '">Untick this unit</button></div></details>';
        });
        if (!h) h = '<p class="ck-none">' + (filt ? 'Nothing in the checklist matches "' + esc(filt) + '".' : 'Everything is ticked. Brilliant!') + '</p>';
        L.innerHTML = h;
        counts();
      }
      function counts() {
        if (!list) return;
        var all = allItems(), dn = done(all), pc = all.length ? Math.round(dn * 100 / all.length) : 0;
        $('ckProg').innerHTML = '<b>' + dn + '</b> of ' + all.length + ' ticked · ' + pc + '%';
        $('ckBar').style.width = pc + '%';
        btn.innerHTML = '✅<span class="l"> Checklist</span> <span class="ckn">' + pc + '%</span>';
        list.units.forEach(function (u) {
          var a = items(u), n = done(a), el = d.querySelector('[data-uc="' + u.id + '"]'), b = d.querySelector('[data-ub="' + u.id + '"]'), det = d.querySelector('[data-u="' + u.id + '"]');
          if (el) el.textContent = n + '/' + a.length;
          if (b) b.style.width = (a.length ? Math.round(n * 100 / a.length) : 0) + '%';
          if (det) det.classList.toggle('all', n === a.length);
          ['p', 'c', 's'].forEach(function (g) { var e = d.querySelector('[data-gc="' + u.id + g + '"]'); if (e) e.textContent = done(u[g]) + '/' + u[g].length; });
        });
      }
      var saveSt = '';
      function status(s) { saveSt = s; var el = $('ckSave'); el.className = s === 'err' ? 'err' : ''; el.textContent = s === 'busy' ? 'Saving…' : s === 'ok' ? '✓ Saved' : s === 'err' ? '⚠ Not saved yet' : ''; el.title = s === 'err' ? 'Your ticks couldn\'t be saved yet. It keeps trying, and they stay ticked here.' : ''; }
      function flushTicks() {
        clearTimeout(sendT); sendT = null;
        if (!Object.keys(pend).length) return;
        send({ bp: 'tick', t: pend }); pend = {};
      }
      function tick(id, v) {
        if (v) ticks[id] = true; else delete ticks[id];
        pend[id] = !!v; status('busy');
        clearTimeout(sendT); sendT = setTimeout(flushTicks, 150);
        var r = d.querySelector('[data-row="' + id + '"]'); if (r) { r.classList.toggle('done', !!v); var cb = r.querySelector('input'); if (cb) cb.checked = !!v; }
        counts();
      }
      function open(on) {
        dr.classList.toggle('open', on);
        if (on) { if (api.openIdx) api.openIdx(false); if (!$('ckList').firstChild) render(); }
      }
      api.closeCk = function () { open(false); };
      api.ckOpen = function () { return dr.classList.contains('open'); };
      btn.addEventListener('click', function () { open(!dr.classList.contains('open')); });
      $('ckClose').addEventListener('click', function () { open(false); });
      $('ckHide').addEventListener('click', function () { hide = !hide; this.classList.toggle('on', hide); render(); });
      $('ckAll').addEventListener('click', function () {
        var dets = [].slice.call(d.querySelectorAll('.ck-u')), anyClosed = dets.some(function (x) { return !x.open; });
        dets.forEach(function (x) { x.open = anyClosed; openU[list.id + ':' + x.getAttribute('data-u')] = anyClosed; });
        saveOpen(); this.textContent = anyClosed ? 'Close all' : 'Open all';
      });
      var fT = null;
      $('ckF').addEventListener('input', function () { var v = this.value; clearTimeout(fT); fT = setTimeout(function () { filt = v.trim().toLowerCase(); render(); }, 180); });
      $('ckF').addEventListener('keydown', function (e) { e.stopPropagation(); if (e.key === 'Escape') { this.value = ''; filt = ''; render(); } });
      $('ckList').addEventListener('change', function (e) { var id = e.target.getAttribute && e.target.getAttribute('data-ck'); if (id) tick(id, e.target.checked); });
      $('ckList').addEventListener('toggle', function (e) { var u = e.target.getAttribute && e.target.getAttribute('data-u'); if (u && list && !filt) { openU[list.id + ':' + u] = e.target.open; saveOpen(); } }, true);
      $('ckList').addEventListener('click', function (e) {
        var go = e.target.closest('[data-q]');
        if (go) {
          e.preventDefault(); var q = go.getAttribute('data-q');
          open(false);
          var n = api.search ? api.search(q) : 0;
          btn.classList.remove('pulse'); void btn.offsetWidth; btn.classList.add('pulse');
          if (!n && api.toast) api.toast('Couldn\'t find it on the poster.');
          return;
        }
        var un = e.target.closest('[data-untick]');
        if (un) {
          var uid = un.getAttribute('data-untick');
          if (sure !== uid) { sure = uid; un.classList.add('sure'); un.textContent = 'Tap again to untick all of it'; setTimeout(function () { if (sure === uid) { sure = null; un.classList.remove('sure'); un.textContent = 'Untick this unit'; } }, 3500); return; }
          sure = null;
          list.units.forEach(function (u) { if (u.id === uid) items(u).forEach(function (x) { if (ticks[x.id]) tick(x.id, false); }); });
          render();
        }
      });
      function onKey(e) { if (e.key === 'Escape' && dr.classList.contains('open')) { e.stopPropagation(); open(false); } }
      d.addEventListener('keydown', onKey, true);

      function flushAll() {
        if (api.flushWb) api.flushWb();
        flushTicks();
      }
      win.addEventListener('pagehide', flushAll);
      d.addEventListener('visibilitychange', function () { if (d.visibilityState === 'hidden') flushAll(); });
      win.addEventListener('message', function (e) {
        if (e.source !== win.parent) return;
        var m = e.data; if (!m || typeof m.bp !== 'string') return;
        if (m.bp === 'flush') { flushAll(); send({ bp: 'flushed' }); }
        else if (m.bp === 'ck') {
          list = m.list && Array.isArray(m.list.units) ? m.list : null;
          ticks = {}; Object.keys(m.ticks || {}).forEach(function (k) { if (m.ticks[k] === true) ticks[k] = true; });
          Object.keys(pend).forEach(function (k) { if (pend[k]) ticks[k] = true; else delete ticks[k]; });
          btn.hidden = !list;
          if (list) { counts(); if (dr.classList.contains('open') || $('ckList').firstChild) render(); }
        } else if (m.bp === 'ckt') {
          if (!list) return;
          var nt = {}; Object.keys(m.ticks || {}).forEach(function (k) { if (m.ticks[k] === true) nt[k] = true; });
          Object.keys(pend).forEach(function (k) { if (pend[k]) nt[k] = true; else delete nt[k]; });
          var changed = allItems().some(function (x) { return !!nt[x.id] !== !!ticks[x.id]; });
          ticks = nt;
          if (changed) allItems().forEach(function (x) { var r = d.querySelector('[data-row="' + x.id + '"]'); if (r) { r.classList.toggle('done', !!ticks[x.id]); var cb = r.querySelector('input'); if (cb) cb.checked = !!ticks[x.id]; } });
          counts();
        } else if (m.bp === 'cksaved') { if (!Object.keys(pend).length && !sendT) status('ok'); }
        else if (m.bp === 'ckerr') status('err');
      });
      win.__bpck = { open: open, tick: tick, ticks: function () { return ticks; }, list: function () { return list; }, placeFor: placeFor, render: render, flush: flushAll,
        setFilter: function (v) { filt = String(v || '').toLowerCase(); render(); }, setHide: function (v) { hide = !!v; render(); } };
    };
  }

  /* ---------- the app side ---------- */
  var bpck = { c: null, list: null, ticks: null, pend: {}, busy: false, timer: null, unsub: null };
  function bpckClean(l, cid) {
    if (!l || !Array.isArray(l.units)) return null;
    var s = function (v, n) { return typeof v === 'string' ? v.slice(0, n) : ''; }, idOk = function (v) { return typeof v === 'string' && /^[a-z0-9]{2,24}$/i.test(v); };
    var units = l.units.slice(0, 40).map(function (u) {
      if (!u || !idOk(u.id)) return null;
      var grp = function (arr, named) { return (Array.isArray(arr) ? arr : []).slice(0, 120).filter(function (x) { return x && idOk(x.id); }).map(function (x) { return named ? { id: x.id, name: s(x.name, 200), pt: s(x.pt, 400) } : { id: x.id, t: s(x.t, 500) }; }); };
      return { id: u.id, n: typeof u.n === 'number' ? u.n : 0, title: s(u.title, 200), p: grp(u.p), c: grp(u.c, true), s: grp(u.s, true) };
    }).filter(Boolean);
    return units.length ? { id: cid, title: s(l.title, 120), module: s(l.module, 20), units: units } : null;
  }
  function bpckTicks(t) { var o = {}; if (t && typeof t === 'object') Object.keys(t).forEach(function (k) { if (t[k] === true && /^[a-z0-9]{2,24}$/i.test(k)) o[k] = true; }); return o; }
  function bpckView() { var o = {}; Object.keys(bpck.ticks || {}).forEach(function (k) { o[k] = true; }); Object.keys(bpck.pend).forEach(function (k) { if (bpck.pend[k]) o[k] = true; else delete o[k]; }); return o; }
  function bpckOpen(c) {
    bpckStop();
    var db = ch.db; bpck.c = c; bpck.list = null; bpck.ticks = null;
    if (!db) return;
    db.collection('bpcheck').doc(c.id).get().then(function (snap) {
      if (bpck.c !== c) return;
      bpck.list = snap && snap.exists ? bpckClean(snap.data(), c.id) : null;
      bpckPush(true);
    }, function () { /* no checklist: the button stays hidden */ });
    try {
      bpck.unsub = db.collection('bpticks').onSnapshot(function (snap) {
        if (bpck.c !== c) return;
        var doc = snap.docs.filter(function (x) { return x.id === c.id; })[0];
        var first = bpck.ticks === null;
        bpck.ticks = bpckTicks(doc ? (doc.data() || {}).t : null);
        bpckPush(first);
      }, function () { /* ticks still work locally and are written on change */ });
    } catch (e) { /* fine */ }
  }
  function bpckPush(full) {
    if (!bpck.list || bpck.ticks === null) return;
    if (full || !bpck.sent) { bpck.sent = true; bpbSend({ bp: 'ck', list: bpck.list, ticks: bpckView() }); }
    else bpbSend({ bp: 'ckt', ticks: bpckView() });
  }
  function bpckStop() {
    if (bpck.unsub && typeof bpck.unsub === 'function') try { bpck.unsub(); } catch (e) { /* fine */ }
    bpck.unsub = null; bpck.sent = false; bpck.c = null;
  }
  // Ticks are written straight away (a write already on its way gathers the next ones), merged into `t`, and retried until they land.
  function bpckTick(m) {
    var c = bpck.c || bpck.lastC; if (!c || !m.t || typeof m.t !== 'object') return;
    bpck.lastC = c;
    Object.keys(m.t).forEach(function (k) { if (/^[a-z0-9]{2,24}$/i.test(k)) bpck.pend[k] = m.t[k] === true; });
    bpckWrite(c);
  }
  function bpckWrite(c) {
    var db = ch.db; if (!db || bpck.busy || !Object.keys(bpck.pend).length) return;
    var data = bpck.pend; bpck.pend = {}; bpck.busy = true;
    var ref = db.collection('bpticks').doc(c.id);
    function done(ok) {
      bpck.busy = false;
      if (ok) { if (bpck.ticks) Object.keys(data).forEach(function (k) { if (data[k]) bpck.ticks[k] = true; else delete bpck.ticks[k]; }); if (bpck.c === c) bpbSend({ bp: 'cksaved' }); }
      else {
        Object.keys(data).forEach(function (k) { if (!(k in bpck.pend)) bpck.pend[k] = data[k]; });
        if (bpck.c === c) bpbSend({ bp: 'ckerr' });
        clearTimeout(bpck.timer); bpck.timer = setTimeout(function () { bpckWrite(c); }, 4000);
        return;
      }
      bpckWrite(c);
    }
    ref.update({ t: data, at: Date.now() }).then(function () { done(true); }, function () {
      // The first tick on this poster: the doc doesn't exist yet. Only create it if it really isn't there (never overwrite ticks).
      ref.get().then(function (s) {
        if (s && s.exists) return done(false);
        return ref.set({ id: c.id, t: data, at: Date.now() }).then(function () { done(true); }, function () { done(false); });
      }, function () { done(false); });
    });
  }
