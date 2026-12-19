  /* ------------------------------------------------------------------
     U17. ESSAY BANK — predicted Part B essay questions (owner, 17 Dec: "click on a particular essay question and it will drop
          down with … for on the left in green and against on the right in red … in a clear sort of table structure").
          CONTENT = law-conversion-hub/past-papers/<module>/essay-bank.md (written by Claude Code from the owner's unit
          checklist and cards, in its own words), built into `PP_DATA.modules[i].essays` by src/make_papers.py. Nothing is
          sent to Claude or the database; the "ready" ticks stay in this browser (`lawRevisionApp.v1.essaybank`).
     ------------------------------------------------------------------ */
  var EB_KEY = 'lawRevisionApp.v1.essaybank';
  var eb = { unit: 0, q: '', ready: null };
  function ebMod() { for (var i = 0; i < PP_DATA.modules.length; i++) if (PP_DATA.modules[i].essays) return PP_DATA.modules[i]; return null; }
  function ebReady() {
    if (!eb.ready) { try { eb.ready = JSON.parse(localStorage.getItem(EB_KEY) || '{}') || {}; } catch (e) { eb.ready = {}; } }
    return eb.ready;
  }
  function ebSaveReady() { try { localStorage.setItem(EB_KEY, JSON.stringify(ebReady())); } catch (e) { /* private window */ } }
  function ebLikeClass(l) { return /very/i.test(l) ? 'eb-l3' : /^likely/i.test(l) ? 'eb-l2' : 'eb-l1'; }
  function ebPoint(t) { return '<li>' + ppInline(t, 0) + '</li>'; }
  function ebUnitName(u) { return u === 'X' ? 'Cross-unit' : 'Unit ' + u; }
  function ebText(q) { return [q.title, q.q, q.testing, q.forH, q.agH, q.concl, q.edge || ''].concat(q.fors, q.ags, q.auth).join(' ').toLowerCase(); }
  function ebQHTML(q, key) {
    var r = ebReady()[key + '-' + q.id];
    return '<details class="eb-q' + (r ? ' eb-done' : '') + '" data-eb-id="' + esc(q.id) + '">' +
      '<summary><span class="eb-num">' + esc(q.id) + '</span><span class="eb-sum"><span class="eb-title">' + ppInline(q.title, 0) + '</span>' +
      '<span class="eb-qtext">' + ppInline(q.q, 0) + '</span></span><span class="eb-meta"><span class="eb-like ' + ebLikeClass(q.likely) + '">' + esc(q.likely) + '</span>' +
      (r ? '<span class="eb-tick" title="You marked this one ready">✓ Ready</span>' : '') + '<span class="eb-chev" aria-hidden="true">▾</span></span></summary>' +
      '<div class="eb-body"><p class="eb-testing"><strong>What it\'s testing:</strong> ' + ppInline(q.testing, 0) + '</p>' +
      '<div class="eb-grid">' +
      '<div class="eb-col eb-for"><h4><span aria-hidden="true">✓</span> For — ' + esc(q.forH) + ' <span class="eb-n">' + q.fors.length + '</span></h4><ul>' + q.fors.map(ebPoint).join('') + '</ul></div>' +
      '<div class="eb-col eb-against"><h4><span aria-hidden="true">✗</span> Against — ' + esc(q.agH) + ' <span class="eb-n">' + q.ags.length + '</span></h4><ul>' + q.ags.map(ebPoint).join('') + '</ul></div></div>' +
      '<div class="eb-concl"><strong>⚖ A conclusion you could reach:</strong> ' + ppInline(q.concl, 0) + '</div>' +
      (q.edge ? '<div class="eb-edge"><strong>◆ Sharp angle:</strong> ' + ppInline(q.edge, 0) + '</div>' : '') +
      '<div class="eb-auth"><strong>Key authorities</strong><div class="eb-chips">' + q.auth.map(function (a) { return '<span class="eb-chip">' + ppInline(a, 0) + '</span>'; }).join('') + '</div></div>' +
      '<div class="eb-foot"><label class="eb-ready"><input type="checkbox" data-eb-ready="' + esc(q.id) + '"' + (r ? ' checked' : '') + '> I could write this one</label></div>' +
      '</div></details>';
  }
  function renderEssays() {
    var m = ebMod(), body = $('#ebBody'); if (!m) return;
    var E = m.essays, words = eb.q.toLowerCase().split(/\s+/).filter(Boolean), units = [];
    E.qs.forEach(function (q) { if (units.indexOf(q.unit) < 0) units.push(q.unit); });
    var shown = E.qs.filter(function (q) {
      if (eb.unit && q.unit !== eb.unit) return false;
      var t = ebText(q); return words.every(function (w) { return t.indexOf(w) >= 0; });
    });
    var ready = E.qs.filter(function (q) { return ebReady()[m.key + '-' + q.id]; }).length;
    var h = '<div class="eb-intro">' + ppMd(E.intro, 0) + '</div>' +
      '<div class="eb-tools"><div class="eb-units" role="tablist">' +
      [0].concat(units).map(function (u) { var n = u ? E.qs.filter(function (q) { return q.unit === u; }).length : E.qs.length; return '<button type="button" class="pp-tab' + (eb.unit === u ? ' on' : '') + '" data-eb-unit="' + u + '">' + (u ? ebUnitName(u) : 'All units') + ' <span class="eb-cnt">' + n + '</span></button>'; }).join('') +
      '</div><input type="search" id="ebSearch" class="eb-search" placeholder="Search questions, cases, points…" value="' + esc(eb.q) + '" aria-label="Search the essay bank">' +
      '<button type="button" class="btn btn-sm" data-eb="open">Open all</button><button type="button" class="btn btn-sm" data-eb="close">Close all</button>' +
      '<span class="eb-progress">' + ready + ' of ' + E.qs.length + ' ready</span></div>';
    if (!shown.length) h += '<p class="eb-none">No questions match. Try fewer words.</p>';
    var last = null;
    shown.forEach(function (q) {
      if (q.unit !== last) { if (last !== null) h += '</div>'; h += '<h3 class="eb-unit">' + ebUnitName(q.unit) + '</h3><div class="eb-list">'; last = q.unit; }
      h += ebQHTML(q, m.key);
    });
    if (last !== null) h += '</div>';
    var top = body.scrollTop, open = {};
    Array.prototype.forEach.call(body.querySelectorAll('details.eb-q[open]'), function (d) { open[d.getAttribute('data-eb-id')] = 1; });
    body.innerHTML = h;
    Array.prototype.forEach.call(body.querySelectorAll('details.eb-q'), function (d) { if (open[d.getAttribute('data-eb-id')]) d.open = true; });
    body.scrollTop = top;
  }
  function openEssays() { renderEssays(); openModal($('#ebModal')); }
  function bindEssays() {
    var btn = $('#ebBtn'); if (!btn || typeof PP_DATA === 'undefined' || !ebMod()) return;
    btn.hidden = false;
    btn.addEventListener('click', openEssays);
    var m = $('#ebModal');
    m.addEventListener('click', function (ev) {
      var u = ev.target.closest('[data-eb-unit]');
      if (u) { var uv = u.getAttribute('data-eb-unit'); eb.unit = uv === 'X' ? 'X' : (+uv || 0); renderEssays(); $('#ebBody').scrollTop = 0; return; }
      var a = ev.target.closest('[data-eb]');
      if (a) { var on = a.getAttribute('data-eb') === 'open'; Array.prototype.forEach.call(m.querySelectorAll('details.eb-q'), function (d) { d.open = on; }); }
    });
    m.addEventListener('change', function (ev) {
      var id = ev.target.getAttribute && ev.target.getAttribute('data-eb-ready'); if (!id) return;
      var k = ebMod().key + '-' + id;
      if (ev.target.checked) ebReady()[k] = true; else delete ebReady()[k];
      ebSaveReady(); renderEssays();
    });
    var t = null;
    m.addEventListener('input', function (ev) {
      if (ev.target.id !== 'ebSearch') return;
      eb.q = ev.target.value; clearTimeout(t);
      t = setTimeout(function () {
        var pos = ev.target.selectionStart; renderEssays();
        var s = $('#ebSearch'); s.focus(); try { s.setSelectionRange(pos, pos); } catch (e) {}
        if (eb.q.trim()) Array.prototype.forEach.call(m.querySelectorAll('details.eb-q'), function (d) { d.open = true; });
      }, 200);
    });
  }
