  /* ------------------------------------------------------------------
     U14. REVISION CHECKLISTS — the owner's own revision checklists (e.g.
          an oral assessment checklist written with Claude), to tick off
          during revision. Main edition only: the content is the owner's
          own notes, stored in their claude.ai database as
          `checklist/<id>` (never in this public repo, never in the
          friends' edition). Ticks save as you go.
          Format: {id, title, source, module, createdAt, ticks: {itemId: true},
            blocks: [{t:'h'|'p'|'q', x} | {t:'c', id, x, sub:[x]} |
                     {t:'tbl', head:[a,b], rows:[{id, a, b}]}]}
          A "[Almost certain]" / "[Likely]" / "[Curveball]" at the start of
          an item (or of the question above it) is its priority.
     ------------------------------------------------------------------ */
  var CL_PRI = { 'almost certain': 'certain', likely: 'likely', curveball: 'curve' };
  var CL_PRI_LABEL = { certain: 'Almost certain', likely: 'Likely', curve: 'Curveball' };
  var cl = { cur: null, filter: 'all', hideDone: false, pending: {}, timer: null, open: {} };
  state.checklists = [];

  function clOn() { return EDITION !== 'friends'; }
  function sanitizeChecklist(d) {
    if (!d || typeof d !== 'object' || typeof d.id !== 'string' || !Array.isArray(d.blocks)) return null;
    var blocks = d.blocks.map(function (b) {
      if (!b || typeof b !== 'object') return null;
      if (b.t === 'h' || b.t === 'p' || b.t === 'q') return { t: b.t, x: s_(b.x, 2000) };
      if (b.t === 'c' && typeof b.id === 'string') return { t: 'c', id: b.id.slice(0, 40), x: s_(b.x, 4000), sub: arr(b.sub, 30, 2000) };
      if (b.t === 'tbl' && Array.isArray(b.rows)) return { t: 'tbl', head: arr(b.head, 2, 200), rows: b.rows.map(function (r) { return r && typeof r.id === 'string' ? { id: r.id.slice(0, 40), a: s_(r.a, 1000), b: s_(r.b, 1000) } : null; }).filter(Boolean).slice(0, 200) };
      return null;
    }).filter(Boolean).slice(0, 800);
    var ticks = {}; if (d.ticks && typeof d.ticks === 'object') Object.keys(d.ticks).forEach(function (k) { if (d.ticks[k] === true) ticks[k] = true; });
    return { id: d.id.replace(/[^A-Za-z0-9_\-]/g, '-').slice(0, 80), title: s_(d.title, 200) || 'Checklist', source: typeof d.source === 'string' && /^https:\/\//.test(d.source) ? d.source.slice(0, 300) : '',
      module: MODULE_LABEL[modId(d.module)] ? modId(d.module) : '', createdAt: s_(d.createdAt, 40), blocks: blocks, ticks: ticks };
  }
  function startChecklistCloud(db) {
    if (!clOn()) return;
    db.collection('checklist').onSnapshot(function (snap) {
      state.checklists = snap.docs.map(function (d) { return sanitizeChecklist(d.data()); }).filter(Boolean);
      // Keep ticks made here that haven't been saved yet.
      if (cl.cur) { var now = state.checklists.filter(function (c) { return c.id === cl.cur.id; })[0]; if (now) { Object.keys(cl.pending).forEach(function (k) { if (cl.pending[k]) now.ticks[k] = true; else delete now.ticks[k]; }); cl.cur = now; } }
      renderChecklistCount();
      if (!$('#clModal').hidden) renderChecklists();
    }, function () { /* stays as it is */ });
  }
  function renderChecklistCount() { var c = $('#clCount'); if (c) c.textContent = String(state.checklists.length); var b = $('#clBtn'); if (b) b.hidden = !clOn(); }
  function importChecklists(list) {
    if (!Array.isArray(list) || !clOn() || store.mode !== 'cloud' || !claudeCaps.db) return Promise.resolve(0);
    var have = {}; state.checklists.forEach(function (c) { have[c.id] = true; });
    var todo = list.map(sanitizeChecklist).filter(function (c) { return c && !have[c.id]; });
    return todo.reduce(function (p, c) { return p.then(function () { return claudeCaps.db.collection('checklist').doc(c.id).set(c); }); }, Promise.resolve()).then(function () { return todo.length; });
  }

  /* ---- ticking (saved a moment after you stop clicking) ---- */
  function clTick(id, on) {
    if (!cl.cur) return;
    if (on) cl.cur.ticks[id] = true; else delete cl.cur.ticks[id];
    cl.pending[id] = on;
    clearTimeout(cl.timer); cl.timer = setTimeout(clFlush, 700);
    clProgress();
  }
  function clFlush() {
    if (!cl.cur || !claudeCaps.db) return;
    var pend = cl.pending; cl.pending = {};
    // Unticked items are saved as false (merge-writes can't remove a field); only true counts as ticked.
    var data = {}; Object.keys(pend).forEach(function (k) { data[k] = !!pend[k]; });
    if (!Object.keys(data).length) return;
    setSync('busy');
    claudeCaps.db.collection('checklist').doc(cl.cur.id).update({ ticks: data }).then(function () { if (!anyQueued()) setSync('ok'); }, function () {
      Object.keys(pend).forEach(function (k) { if (!(k in cl.pending)) cl.pending[k] = pend[k]; });
      setSync('error', 'Your ticks couldn\'t be saved'); clearTimeout(cl.timer); cl.timer = setTimeout(clFlush, 4000);
    });
  }

  /* ---- what each item is ---- */
  function clItems(c) { var out = []; c.blocks.forEach(function (b) { if (b.t === 'c') out.push(b.id); else if (b.t === 'tbl') b.rows.forEach(function (r) { out.push(r.id); }); }); return out; }
  function clPri(text) { var m = /^\s*\[(almost certain|likely|curveball)\]\s*/i.exec(text || ''); return m ? CL_PRI[m[1].toLowerCase()] : ''; }
  function clStrip(text) { return String(text || '').replace(/^\s*\[(almost certain|likely|curveball)\]\s*/i, ''); }
  function clChip(p) { return p ? '<span class="cl-pri cl-' + p + '">' + CL_PRI_LABEL[p] + '</span>' : ''; }
  // Sections: each heading and everything under it, with its own progress.
  function clSections(c) {
    var secs = [], cur = null, q = '';
    c.blocks.forEach(function (b, i) {
      if (b.t === 'h') { cur = { i: i, title: b.x, blocks: [], items: [] }; secs.push(cur); q = ''; return; }
      if (!cur) { cur = { i: -1, title: '', blocks: [], items: [] }; secs.push(cur); }
      if (b.t === 'q') q = clPri(b.x);
      if (b.t === 'c') { b.pri = clPri(b.x) || q; cur.items.push(b.id); }
      if (b.t === 'tbl') b.rows.forEach(function (r) { cur.items.push(r.id); });
      cur.blocks.push(b);
    });
    return secs;
  }

  /* ---- the window ---- */
  function openChecklists(id) {
    if (id) cl.cur = state.checklists.filter(function (c) { return c.id === id; })[0] || null;
    renderChecklists(); openModal($('#clModal'));
  }
  function renderChecklists() {
    var body = $('#clBody'), foot = $('#clFoot'); if (!body) return;
    if (!cl.cur) {
      var list = state.checklists.slice().sort(function (a, b) { return a.title.localeCompare(b.title); });
      body.innerHTML = list.length ? '<div class="rn-list">' + list.map(function (c) {
        var all = clItems(c), done = all.filter(function (k) { return c.ticks[k]; }).length;
        return '<div class="rn-item"><div class="rn-item-text"><b>' + esc(c.title) + '</b><span>' + (c.module ? esc(MODULE_LABEL[c.module]) + ' · ' : '') + done + ' of ' + all.length + ' ticked</span><div class="pc-prog"><i style="width:' + (all.length ? Math.round(done / all.length * 100) : 0) + '%"></i></div></div>' +
          '<div class="rn-item-tools"><button type="button" class="btn btn-sm btn-primary" data-cl="open" data-id="' + esc(c.id) + '">Open</button></div></div>';
      }).join('') + '</div>' : '<div class="empty" style="padding:24px 16px"><h3>No checklists yet</h3><p>' + (store.mode === 'cloud' ? 'Ask Claude to add a revision checklist to your app and it will appear here.' : 'Checklists live in your claude.ai app.') + '</p></div>';
      foot.innerHTML = '<span class="spacer"></span><button type="button" class="btn" data-close>Close</button>';
      return;
    }
    var c = cl.cur, secs = clSections(c);
    var show = function (b) {
      if (b.t !== 'c') return true;
      if (cl.hideDone && c.ticks[b.id]) return false;
      return cl.filter === 'all' || b.pri === cl.filter;
    };
    var html = '<div class="cl-head"><h3>' + esc(c.title) + '</h3><div class="cl-prog-line"><span id="clProgText"></span>' + (c.source ? ' · <a href="' + esc(c.source) + '" target="_blank" rel="noopener">Open the original doc</a>' : '') + '</div><div class="pc-prog cl-prog"><i id="clProgBar"></i></div>' +
      '<div class="cl-tools"><div class="seg">' + [['all', 'All'], ['certain', 'Almost certain'], ['likely', 'Likely'], ['curve', 'Curveball']].map(function (f) { return '<button type="button" class="seg-btn' + (cl.filter === f[0] ? ' on' : '') + '" data-cl="filter" data-f="' + f[0] + '">' + f[1] + '</button>'; }).join('') + '</div>' +
      '<label class="cl-hide"><input type="checkbox" id="clHideDone"' + (cl.hideDone ? ' checked' : '') + '> Hide ticked</label></div></div>';
    secs.forEach(function (s, si) {
      var open = cl.open[c.id + '|' + si] !== false;
      if (s.title) html += '<button type="button" class="cl-sec' + (open ? ' open' : '') + '" data-cl="sec" data-s="' + si + '"><span class="cl-caret">▸</span><b>' + esc(s.title) + '</b><span class="cl-sec-n" data-secn="' + si + '"></span></button>';
      if (!open) return;
      var inner = '', q = null;
      s.blocks.forEach(function (b) {
        if (b.t === 'p') inner += '<p class="cl-p">' + esc(b.x).replace(/\[(Almost certain|Likely|Curveball)\]/g, function (m, p) { return clChip(CL_PRI[p.toLowerCase()]); }) + '</p>';
        else if (b.t === 'q') { q = b; }
        else if (b.t === 'c') {
          if (!show(b)) return;
          if (q) { inner += '<p class="cl-q">' + clChip(clPri(q.x)) + '<b>' + esc(clStrip(q.x)) + '</b></p>'; q = null; }
          inner += '<label class="cl-item' + (c.ticks[b.id] ? ' done' : '') + '"><input type="checkbox" data-clid="' + b.id + '"' + (c.ticks[b.id] ? ' checked' : '') + '><span>' + (clPri(b.x) ? clChip(clPri(b.x)) : '') + esc(clStrip(b.x)) +
            (b.sub.length ? '<ul>' + b.sub.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '') + '</span></label>';
        }
        else if (b.t === 'tbl') {
          if (cl.filter !== 'all') return;
          var rows = b.rows.filter(function (r) { return !(cl.hideDone && c.ticks[r.id]); });
          inner += '<div class="cl-tbl"><table><thead><tr><th></th><th>' + esc(b.head[0] || '') + '</th><th>' + esc(b.head[1] || '') + '</th></tr></thead><tbody>' + rows.map(function (r) {
            return '<tr class="' + (c.ticks[r.id] ? 'done' : '') + '"><td><input type="checkbox" data-clid="' + r.id + '"' + (c.ticks[r.id] ? ' checked' : '') + ' aria-label="Done"></td><td>' + esc(r.a) + '</td><td>' + esc(r.b) + '</td></tr>';
          }).join('') + '</tbody></table></div>';
        }
      });
      html += '<div class="cl-sec-body">' + inner + '</div>';
    });
    body.innerHTML = html;
    foot.innerHTML = '<button type="button" class="btn" data-cl="list">← All checklists</button><span class="spacer"></span><button type="button" class="btn btn-ghost" data-cl="reset">Untick all</button><button type="button" class="btn" data-close>Close</button>';
    clProgress();
  }
  function clProgress() {
    var c = cl.cur; if (!c) return;
    var all = clItems(c), done = all.filter(function (k) { return c.ticks[k]; }).length, t = $('#clProgText'), bar = $('#clProgBar');
    if (t) t.textContent = done + ' of ' + all.length + ' ticked (' + (all.length ? Math.round(done / all.length * 100) : 0) + '%)';
    if (bar) bar.style.width = (all.length ? done / all.length * 100 : 0) + '%';
    clSections(c).forEach(function (s, si) { var el = document.querySelector('[data-secn="' + si + '"]'); if (el) { var d = s.items.filter(function (k) { return c.ticks[k]; }).length; el.textContent = s.items.length ? d + '/' + s.items.length : ''; el.classList.toggle('all', s.items.length > 0 && d === s.items.length); } });
  }
  function bindChecklists() {
    renderChecklistCount();
    var btn = $('#clBtn'); if (!btn) return;
    btn.addEventListener('click', function () { openChecklists(); });
    var m = $('#clModal');
    m._onClose = function () { clFlush(); };
    m.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-cl]'); if (!b) return;
      var a = b.getAttribute('data-cl');
      if (a === 'open') { cl.cur = state.checklists.filter(function (c) { return c.id === b.getAttribute('data-id'); })[0] || null; renderChecklists(); }
      else if (a === 'list') { clFlush(); cl.cur = null; renderChecklists(); }
      else if (a === 'filter') { cl.filter = b.getAttribute('data-f'); renderChecklists(); }
      else if (a === 'sec') { var k = cl.cur.id + '|' + b.getAttribute('data-s'); cl.open[k] = cl.open[k] === false; renderChecklists(); }
      else if (a === 'reset') {
        dialog({ title: 'Untick everything?', message: 'All ' + clItems(cl.cur).length + ' items in “' + cl.cur.title + '” will be unticked. The checklist itself stays.', buttons: [{ label: 'Cancel', value: false }, { label: 'Untick all', value: true, style: 'btn-danger' }] })
          .then(function (yes) { if (!yes) return; Object.keys(cl.cur.ticks).forEach(function (k) { clTick(k, false); }); renderChecklists(); });
      }
    });
    m.addEventListener('change', function (ev) {
      var t = ev.target;
      if (t.matches('[data-clid]')) { clTick(t.getAttribute('data-clid'), t.checked); var row = t.closest('.cl-item, tr'); if (row) row.classList.toggle('done', t.checked); if (cl.hideDone && t.checked) setTimeout(renderChecklists, 350); }
      else if (t.id === 'clHideDone') { cl.hideDone = t.checked; renderChecklists(); }
    });
    window.addEventListener('pagehide', clFlush);
  }
