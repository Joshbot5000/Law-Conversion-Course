  /* ======================================================================
     J.U.R.I.S. — Judicial Understanding & Recall Intelligence System
     (main edition; owner, 15 Dec: "an interactive spider-web brain … like a
     Jarvis futuristic hub … grab and interact with ideas that float around …
     a random cool animation every time I click … the law presented clearly,
     concisely and accurately").
     A live force-directed web of the owner's whole library:
       core → modules → areas (topic before " – ") → topics → cards.
     Everything shown is the owner's own cards, word for word (no Claude, no
     invented law). Clicks fire a random transition from JR_FX (never one of
     the last three); cards open in a HUD panel with its own random entrance.
     ====================================================================== */
  var JR_HUE = { contract: '#36e0ff', tort: '#ffb02e', els: '#b58cff', criminal: '#ff5c7a', land: '#5cff9d', trusts: '#3ef0d0', eu: '#6c9bff' };
  var jr = { open: false, nodes: {}, vis: [], links: [], syn: [], cam: { x: 0, y: 0, k: 0.62 }, to: { x: 0, y: 0, k: 0.62 },
    area: null, topic: null, card: null, hover: null, drag: null, pan: null, pts: {}, raf: 0, t0: 0, last: 0, w: 0, h: 0, dpr: 1,
    fxLast: [], fxBusy: false, scan: false, voice: false, tts: null, pulses: [], whisperAt: 0, idleAt: 0, eye: { x: 0, y: 0, blink: 0 },
    quiz: false, attract: null, sprites: {}, trail: [] };
  function jrOn() { return EDITION !== 'friends'; }
  function jrReduced() { return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; }
  function jrArea(topic) { return String(topic || 'General').replace(/[’‘]/g, "'").split(' – ')[0].split(' / ')[0].trim() || 'General'; }
  function jrNorm(s) { return String(s || '').toLowerCase().replace(/[’‘]/g, "'").replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim(); }

  /* ---- the graph ---- */
  function jrIndex() {
    var mods = {}, areas = {}, topics = {};
    state.entries.forEach(function (e) {
      var m = e.module, a = m + '|' + jrArea(e.topic), t = m + '|' + (e.topic || 'General');
      (mods[m] = mods[m] || { n: 0, areas: {} }).n++;
      mods[m].areas[a] = 1;
      (areas[a] = areas[a] || { m: m, name: jrArea(e.topic), n: 0, topics: {} }).n++;
      areas[a].topics[t] = 1;
      (topics[t] = topics[t] || { m: m, a: a, name: e.topic || 'General', cards: [] }).cards.push(e);
    });
    jr.ix = { mods: mods, areas: areas, topics: topics };
  }
  function jrNode(id, kind, label, extra) {
    var n = jr.nodes[id];
    if (!n) {
      n = jr.nodes[id] = { id: id, kind: kind, label: label, x: (Math.random() - 0.5) * 60, y: (Math.random() - 0.5) * 60, vx: 0, vy: 0, ph: Math.random() * 6.28, born: performance.now() };
    }
    n.label = label; n.r = { core: 46, mod: 30, area: 15, topic: 10, card: 7 }[kind];
    for (var k in extra) n[k] = extra[k];
    return n;
  }
  function jrSpawnAt(n, p) { if (!n.placed && p) { var a = Math.random() * 6.28; n.x = p.x + Math.cos(a) * 8; n.y = p.y + Math.sin(a) * 8; n.vx = Math.cos(a) * 9; n.vy = Math.sin(a) * 9; n.placed = true; n.born = performance.now(); } }
  function jrBuild() {
    var ix = jr.ix, vis = [], links = [];
    var core = jrNode('core', 'core', 'J.U.R.I.S.', { x: 0, y: 0, placed: true }); vis.push(core);
    var mids = MODULES.map(function (m) { return m.id; }).filter(function (m) { return ix.mods[m]; });
    mids.forEach(function (m, i) {
      var n = jrNode('m:' + m, 'mod', MODULE_LABEL[m], { m: m, n: ix.mods[m].n });
      if (!n.placed) { var a = i / mids.length * 6.283 - 1.57; n.x = Math.cos(a) * 300; n.y = Math.sin(a) * 300; n.placed = true; }
      vis.push(n); links.push([core, n, 300, 0.02]);
      Object.keys(ix.mods[m].areas).sort().forEach(function (ak) {
        var A = ix.areas[ak], an = jrNode('a:' + ak, 'area', A.name, { m: m, key: ak, n: A.n });
        an.r = Math.min(24, 9 + Math.sqrt(A.n) * 1.6);
        jrSpawnAt(an, n); vis.push(an); links.push([n, an, 95 + Math.min(70, A.n), 0.035]);
        if (jr.area === ak) Object.keys(A.topics).sort().forEach(function (tk) {
          var T = ix.topics[tk], tn = jrNode('t:' + tk, 'topic', T.name, { m: m, key: tk, n: T.cards.length });
          jrSpawnAt(tn, an); vis.push(tn); links.push([an, tn, 80, 0.05]);
          if (jr.topic === tk) T.cards.forEach(function (e) {
            var cn = jrNode('c:' + e.id, 'card', e.name, { m: m, e: e });
            jrSpawnAt(cn, tn); vis.push(cn); links.push([tn, cn, 58 + Math.min(40, T.cards.length), 0.06]);
          });
        });
      });
    });
    jr.vis = vis; jr.links = links; jrHeat(1);
    jr.syn = jr.topic ? jrSynapses() : [];
  }
  // Cross-links: a card on screen whose text names another card on screen (by its name or short case name).
  function jrShort(e) { var n = e.name.replace(/\s*\[[^\]]*\]|\s*\([^)]*\)/g, ''); var m = /^(.+?) v\.? /.exec(n); return jrNorm(m ? m[1] + ' v' : n); }
  function jrLinksOf(e, pool) {
    var txt = jrNorm([e.facts, e.ratio, e.strategy].join(' ')), out = [];
    pool.forEach(function (o) { if (o.id === e.id) return; var s = jrShort(o); if (s.length >= 6 && txt.indexOf(s) !== -1) out.push(o); });
    return out;
  }
  function jrSynapses() {
    var cards = jr.vis.filter(function (n) { return n.kind === 'card'; }), es = cards.map(function (n) { return n.e; }), out = [];
    cards.forEach(function (n) { jrLinksOf(n.e, es).forEach(function (o) { out.push([n, jr.nodes['c:' + o.id]]); }); });
    return out;
  }

  /* ---- physics ---- */
  // The layout "cools": forces fade out after a change and then everything stands perfectly still (nothing wobbles while you read).
  function jrHeat(h) { jr.heat = Math.max(jr.heat || 0, h); }
  function jrStep(dt) {
    var V = jr.vis, i, j, a, b, dx, dy, d2, d, f, now = performance.now();
    if (jr.drag || jr.attract) jrHeat(0.5);
    var heat = jr.heat || 0;
    if (heat < 0.004) { for (i = 0; i < V.length; i++) { V[i].vx = V[i].vy = 0; } return; }
    jr.heat = heat * Math.pow(0.972, dt);
    for (i = 0; i < V.length; i++) {
      a = V[i];
      for (j = i + 1; j < V.length; j++) {
        b = V[j]; dx = b.x - a.x; dy = b.y - a.y; d2 = dx * dx + dy * dy + 0.01;
        if (d2 > 160000) continue;
        var rr = (a.r + b.r + 14); f = (a.kind === 'card' || b.kind === 'card' ? 900 : 2400) / d2;
        if (d2 < rr * rr) f += 0.06 * (rr - Math.sqrt(d2)) / Math.sqrt(d2);
        f *= heat; a.vx -= dx * f; a.vy -= dy * f; b.vx += dx * f; b.vy += dy * f;
      }
    }
    jr.links.forEach(function (L) {
      a = L[0]; b = L[1]; dx = b.x - a.x; dy = b.y - a.y; d = Math.sqrt(dx * dx + dy * dy) + 0.01;
      f = (d - L[2]) * L[3] * heat; dx /= d; dy /= d;
      if (a.kind !== 'core') { a.vx += dx * f * 0.5; a.vy += dy * f * 0.5; }
      b.vx -= dx * f; b.vy -= dy * f;
    });
    var at = jr.attract;
    if (at && now > at.until) jr.attract = at = null;
    for (i = 0; i < V.length; i++) {
      a = V[i];
      if (at) { dx = at.x - a.x; dy = at.y - a.y; d = Math.sqrt(dx * dx + dy * dy) + 1; a.vx += dx / d * at.pull + (-dy / d) * at.swirl; a.vy += dy / d * at.pull + (dx / d) * at.swirl; }
      if (a.kind === 'core') { a.vx += -a.x * 0.02 * heat; a.vy += -a.y * 0.02 * heat; }
      if (jr.drag && jr.drag.node === a) { a.vx = 0; a.vy = 0; continue; }
      a.vx *= 0.86; a.vy *= 0.86;
      a.x += a.vx * dt; a.y += a.vy * dt;
    }
  }
  function jrImpulse(wx, wy, power) {
    jrHeat(0.8);
    jr.vis.forEach(function (n) { var dx = n.x - wx, dy = n.y - wy, d = Math.sqrt(dx * dx + dy * dy) + 20; n.vx += dx / d * power * 300 / d; n.vy += dy / d * power * 300 / d; });
  }

  /* ---- drawing ---- */
  function jrSprite(col) {
    if (jr.sprites[col]) return jr.sprites[col];
    var c = document.createElement('canvas'); c.width = c.height = 128; var g = c.getContext('2d');
    var gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, col); gr.addColorStop(0.22, col + 'aa'); gr.addColorStop(0.5, col + '22'); gr.addColorStop(1, col + '00');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return (jr.sprites[col] = c);
  }
  function jrCol(n) {
    if (jr.scan && n.kind === 'card') { var w = cardWeakness(n.e); return w > 1.6 ? '#ff4d6d' : w > 0.6 ? '#ffb02e' : state.perf.c[n.e.id] || state.progress[n.e.id] ? '#5cff9d' : '#8aa0b8'; }
    if (jr.scan && (n.kind === 'topic' || n.kind === 'area')) { var cs = state.entries.filter(function (e) { return n.kind === 'topic' ? n.key === e.module + '|' + (e.topic || 'General') : n.key === e.module + '|' + jrArea(e.topic); }); var tw = cs.reduce(function (s, e) { return s + cardWeakness(e); }, 0) / Math.max(1, cs.length); return tw > 1.1 ? '#ff4d6d' : tw > 0.4 ? '#ffb02e' : '#5cff9d'; }
    return n.kind === 'core' ? '#7ff3ff' : JR_HUE[n.m] || '#36e0ff';
  }
  function jrW2S(x, y) { return { x: (x - jr.cam.x) * jr.cam.k + jr.w / 2, y: (y - jr.cam.y) * jr.cam.k + jr.h / 2 }; }
  function jrS2W(x, y) { return { x: (x - jr.w / 2) / jr.cam.k + jr.cam.x, y: (y - jr.h / 2) / jr.cam.k + jr.cam.y }; }
  function jrDraw(now) {
    var g = jr.ctx, k = jr.cam.k, W = jr.w, H = jr.h;
    g.setTransform(jr.dpr, 0, 0, jr.dpr, 0, 0);
    g.fillStyle = '#020812'; g.fillRect(0, 0, W, H);
    // hex grid that drifts with the camera
    var s = 46 * k, ox = (-jr.cam.x * k + W / 2) % (s * 1.732), oy = (-jr.cam.y * k + H / 2) % (s * 1.5);
    g.strokeStyle = 'rgba(54,224,255,0.045)'; g.lineWidth = 1; g.beginPath();
    for (var yy = oy - s * 1.5; yy < H + s; yy += s * 1.5) for (var xx = ox - s * 1.732; xx < W + s; xx += s * 1.732) {
      var cx = xx + ((Math.round((yy - oy) / (s * 1.5)) & 1) ? s * 0.866 : 0); g.moveTo(cx + s * 0.5, yy); g.arc(cx, yy, s * 0.5, 0, 6.283);
    }
    g.stroke();
    g.save(); g.translate(W / 2, H / 2); g.scale(k, k); g.translate(-jr.cam.x, -jr.cam.y);
    // links
    jr.links.forEach(function (L) {
      var a = L[0], b = L[1], c = jrCol(b);
      g.strokeStyle = c + (b.kind === 'card' ? '55' : b.kind === 'mod' ? '66' : '40'); g.lineWidth = (b.kind === 'mod' ? 1.6 : 1) / Math.max(0.5, k);
      g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
    });
    g.setLineDash([4 / k, 5 / k]); g.strokeStyle = 'rgba(255,176,46,0.55)';
    jr.syn.forEach(function (L) { g.beginPath(); g.moveTo(L[0].x, L[0].y); g.quadraticCurveTo((L[0].x + L[1].x) / 2 + 20, (L[0].y + L[1].y) / 2 - 20, L[1].x, L[1].y); g.stroke(); });
    g.setLineDash([]);
    // thought pulses travelling the web
    jr.pulses = jr.pulses.filter(function (p) { return p.t < 1; });
    if (Math.random() < 0.12 && jr.links.length) { var L0 = jr.links[(Math.random() * jr.links.length) | 0]; jr.pulses.push({ a: Math.random() < 0.5 ? L0[0] : L0[1], b: null, L: L0, t: 0, sp: 0.008 + Math.random() * 0.02 }); }
    jr.pulses.forEach(function (p) {
      p.t += p.sp; var A = p.L[0], B = p.L[1], x = A.x + (B.x - A.x) * p.t, y = A.y + (B.y - A.y) * p.t, spr = jrSprite(jrCol(B)), z = 16 / k;
      g.globalAlpha = Math.sin(p.t * 3.14); g.drawImage(spr, x - z / 2, y - z / 2, z, z); g.globalAlpha = 1;
    });
    // nodes
    jr.vis.forEach(function (n) {
      if (n.kind === 'core') return;
      var c = jrCol(n), grow = Math.min(1, (now - n.born) / 500), r = n.r * (0.3 + 0.7 * grow) * (jr.hover === n ? 1.25 : 1) * (jr.card && jr.card === n ? 1.4 : 1);
      var gz = r * 5.2; g.drawImage(jrSprite(c), n.x - gz / 2, n.y - gz / 2, gz, gz);
      g.fillStyle = '#04101f'; g.beginPath(); g.arc(n.x, n.y, r, 0, 6.283); g.fill();
      g.strokeStyle = c; g.lineWidth = (n.kind === 'mod' ? 2.4 : 1.5) / Math.max(0.6, k); g.stroke();
      if (n.kind === 'mod' || n.kind === 'area') { g.beginPath(); g.arc(n.x, n.y, r * 0.55, n.ph, n.ph + 4); g.stroke(); }
      if (n.kind === 'card') { g.fillStyle = c; g.beginPath(); g.arc(n.x, n.y, r * 0.42, 0, 6.283); g.fill(); }
      var show = n.kind === 'mod' || (n.kind === 'area' && k > 0.42) || n.kind === 'topic' || n.kind === 'card' || jr.hover === n;
      if (show) {
        var fs = { mod: 15, area: 11.5, topic: 11, card: 10 }[n.kind] / Math.max(0.55, Math.min(1.6, k)) * (k < 0.55 && n.kind !== 'mod' ? 0.9 : 1);
        var lbl = n.label.length > 46 && jr.hover !== n ? n.label.slice(0, 44) + '…' : n.label;
        if (n.kind === 'topic' && n.label.indexOf(' – ') > 0) lbl = n.label.split(' – ').slice(1).join(' – ');
        g.font = (n.kind === 'mod' ? '700 ' : n.kind === 'card' ? '500 ' : '600 ') + fs + 'px ui-monospace, "SF Mono", Menlo, Consolas, monospace';
        g.textAlign = 'center'; g.textBaseline = 'top';
        g.fillStyle = 'rgba(2,8,18,0.72)'; var tw = g.measureText(lbl).width; g.fillRect(n.x - tw / 2 - 3, n.y + r + 3, tw + 6, fs + 4);
        g.fillStyle = n.kind === 'mod' ? c : jr.hover === n ? '#ffffff' : 'rgba(214,240,255,0.92)'; g.fillText(lbl, n.x, n.y + r + 5);
        if (n.kind === 'mod' || n.kind === 'area') { g.font = '500 ' + fs * 0.78 + 'px ui-monospace, Menlo, monospace'; g.fillStyle = c + 'bb'; g.fillText(n.n + ' cards', n.x, n.y + r + fs + 8); }
      }
    });
    jrCore(g, now);
    g.restore();
  }
  // The arc reactor at the centre: rotating rings and an eye that follows you.
  function jrCore(g, now) {
    var n = jr.nodes.core; if (!n) return;
    var x = n.x, y = n.y, R = 46, t = now / 1000;
    g.drawImage(jrSprite('#36e0ff'), x - R * 3.4, y - R * 3.4, R * 6.8, R * 6.8);
    g.lineWidth = 2; g.strokeStyle = '#7ff3ff';
    for (var i = 0; i < 3; i++) { g.beginPath(); g.arc(x, y, R - i * 9, t * (i % 2 ? -1.3 : 0.9) + i, t * (i % 2 ? -1.3 : 0.9) + i + 4.4); g.stroke(); }
    for (var s = 0; s < 12; s++) { var a = s / 12 * 6.283 + t * 0.4; g.beginPath(); g.moveTo(x + Math.cos(a) * (R + 6), y + Math.sin(a) * (R + 6)); g.lineTo(x + Math.cos(a) * (R + 12), y + Math.sin(a) * (R + 12)); g.stroke(); }
    // radar sweep
    var sw = t * 1.6 % 6.283, gr = g.createRadialGradient(x, y, 0, x, y, R * 3);
    gr.addColorStop(0, 'rgba(54,224,255,0.16)'); gr.addColorStop(1, 'rgba(54,224,255,0)');
    g.fillStyle = gr; g.beginPath(); g.moveTo(x, y); g.arc(x, y, R * 3, sw, sw + 0.5); g.fill();
    var e = jr.eye, bl = jr.eye.blink > now ? 0.15 : 1;
    g.fillStyle = '#04101f'; g.beginPath(); g.ellipse(x, y, 17, 17 * bl, 0, 0, 6.283); g.fill();
    g.fillStyle = '#bffaff'; g.beginPath(); g.ellipse(x + e.x * 7, y + e.y * 7, 6.5, 6.5 * bl, 0, 0, 6.283); g.fill();
    if (Math.random() < 0.004) jr.eye.blink = now + 140;
  }
  function jrFrame(now) {
    if (!jr.open) return;
    var dt = Math.min(2, (now - (jr.last || now)) / 16.7); jr.last = now;
    jrStep(dt);
    // camera glides to where it's going
    var c = jr.cam, to = jr.to;
    if (jr.follow) { var po = jrPanelOffset(); to.x = jr.follow.x + po / c.k; to.y = jr.follow.y; }
    else if (jr.fit && !jr.drag) jrFitTo(jr.fit);
    c.x += (to.x - c.x) * 0.08; c.y += (to.y - c.y) * 0.08; c.k += (to.k - c.k) * 0.08;
    jrDraw(now);
    if (now - jr.idleAt > 14000 && now > jr.whisperAt) jrWhisper();
    jr.raf = requestAnimationFrame(jrFrame);
  }
  // Keep a group of nodes in view: the camera centres on them and zooms so they all fit below the header.
  function jrFitTo(test) {
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, any = false;
    jr.vis.forEach(function (n) { if (!test(n)) return; any = true; var r = n.r + 10; x0 = Math.min(x0, n.x - r - 50); x1 = Math.max(x1, n.x + r + 50); y0 = Math.min(y0, n.y - r); y1 = Math.max(y1, n.y + r + 22); });
    if (!any) return;
    // room left on screen: below the header, beside the card panel (desktop) or above it (phone)
    var p = $('#jrPanel'), open = p && !p.hidden, L = 12, R = jr.w - 12, top = jr.w < 700 ? 140 : 92, B = jr.h - 34;
    if (open && jr.w > 700) R = jr.w - p.offsetWidth - 28; else if (open) B = jr.h - p.offsetHeight - 16;
    var k = Math.max(0.18, Math.min(1.6, Math.min((R - L) / (x1 - x0), (B - top) / (y1 - y0)))), a = jr.fitAnchor;
    jr.to.k = k; jr.to.x = (x0 + x1) / 2; jr.to.y = (y0 + y1) / 2;
    if (a && k < 0.75) { jr.to.k = k = 0.75; jr.to.x = a.x; jr.to.y = a.y; } // too many cards to show at once: centre on the one you picked
    jr.to.x -= ((L + R) / 2 - jr.w / 2) / k; jr.to.y -= ((top + B) / 2 - jr.h / 2) / k;
  }
  function jrPanelOffset() { var p = $('#jrPanel'); return p && !p.hidden && jr.w > 700 ? Math.min(240, (p.offsetWidth + 16) / 2) : 0; }
  function jrResize() {
    var cv = jr.cv, fx = jr.fxc; if (!cv) return;
    var r = cv.parentNode.getBoundingClientRect(); jr.w = r.width; jr.h = r.height; jr.dpr = Math.min(2, window.devicePixelRatio || 1);
    [cv, fx].forEach(function (c) { c.width = Math.round(jr.w * jr.dpr); c.height = Math.round(jr.h * jr.dpr); c.style.width = jr.w + 'px'; c.style.height = jr.h + 'px'; });
  }

  /* ---- the voice in the machine ---- */
  function jrSay(text, cls, action) {
    var log = $('#jrLog'); if (!log) return;
    var line = document.createElement('div'); line.className = 'jr-line' + (cls ? ' ' + cls : '');
    log.appendChild(line);
    while (log.children.length > 5) log.removeChild(log.firstChild);
    var i = 0, full = '› ' + text;
    (function type() { if (!line.isConnected) return; line.textContent = full.slice(0, i += 2); if (i < full.length) setTimeout(type, 14); else if (action) { var b = document.createElement('button'); b.type = 'button'; b.className = 'jr-act'; b.textContent = action.label; b.addEventListener('click', action.go); line.appendChild(b); } })();
    if (jr.voice && jr.tts && !cls) jr.tts.speak(text, { voice: 'glassy' }).catch(function () {});
  }
  function jrWhisper() {
    jr.whisperAt = performance.now() + 16000 + Math.random() * 12000;
    var ents = state.entries; if (!ents.length) return;
    var roll = Math.random();
    if (roll < 0.4) {
      var w = jrWeakTopics()[0];
      if (w) return jrSay('Neural sweep: "' + w.name + '" is running weakest (' + plural(w.n, 'card') + '). Want to go in?', '', { label: 'Deep dive', go: function () { jrGoTopic(w.key, null); } });
    }
    if (roll < 0.7) {
      var never = ents.filter(function (e) { return !state.perf.c[e.id] && !state.progress[e.id]; });
      if (never.length) { var e1 = never[(Math.random() * never.length) | 0]; return jrSay(plural(never.length, 'card') + ' have never been tested. One of them: ' + e1.name + '.', '', { label: 'Show me', go: function () { jrGoCard(e1, null); } }); }
    }
    var e2 = ents[(Math.random() * ents.length) | 0];
    jrSay('Random recall: ' + e2.name + ' (' + (e2.topic || MODULE_LABEL[e2.module]) + '). Do you remember it?', '', { label: 'Test me', go: function () { jr.quiz = true; jrGoCard(e2, null); } });
  }
  function jrWeakTopics() {
    var t = {};
    state.entries.forEach(function (e) { var k = e.module + '|' + (e.topic || 'General'); var o = t[k] = t[k] || { key: k, name: e.topic || 'General', n: 0, w: 0 }; o.n++; o.w += cardWeakness(e); });
    return Object.keys(t).map(function (k) { var o = t[k]; o.avg = o.w / o.n; return o; }).filter(function (o) { return o.avg > 0.2; }).sort(function (a, b) { return b.avg - a.avg; });
  }

  /* ---- transitions: a random one every time ---- */
  function jrAnim(ms, step, done) { var t0 = performance.now(); (function f(now) { var t = Math.min(1, (now - t0) / ms); step(t); if (t < 1) requestAnimationFrame(f); else if (done) done(); })(t0); }
  function jrFxClear() { var g = jr.fxc.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, jr.fxc.width, jr.fxc.height); g.setTransform(jr.dpr, 0, 0, jr.dpr, 0, 0); return g; }
  function jrStageAnim(frames, ms, origin) {
    var st = $('#jrStage'); st.style.transformOrigin = origin || '50% 50%';
    return st.animate(frames, { duration: ms, easing: 'cubic-bezier(.6,.05,.25,1)' });
  }
  var JR_FX = {
    warp: function (x, y, swap, done) { // hyperspace jump
      var stars = []; for (var i = 0; i < 260; i++) stars.push({ a: Math.random() * 6.283, d: Math.random() * 40, v: 4 + Math.random() * 18, h: Math.random() < 0.2 ? '#ffb02e' : '#bff6ff' });
      jrStageAnim([{ transform: 'scale(1)', filter: 'blur(0)' }, { transform: 'scale(2.8)', filter: 'blur(7px) brightness(2)', offset: 0.48 }, { transform: 'scale(.3)', filter: 'blur(5px) brightness(1.6)', offset: 0.52 }, { transform: 'scale(1)', filter: 'blur(0)' }], 1100, x + 'px ' + y + 'px');
      var swapped = false;
      jrAnim(1100, function (t) {
        var g = jrFxClear(), sp = t < 0.5 ? t * 2 : (1 - t) * 2;
        stars.forEach(function (s) { s.d += s.v * (0.3 + sp * 3); var x1 = x + Math.cos(s.a) * s.d, y1 = y + Math.sin(s.a) * s.d, L = 4 + sp * 90; g.strokeStyle = s.h; g.globalAlpha = Math.min(1, sp * 1.6); g.lineWidth = 1.2; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x1 + Math.cos(s.a) * L, y1 + Math.sin(s.a) * L); g.stroke(); });
        g.globalAlpha = Math.max(0, 1 - Math.abs(t - 0.5) * 9); g.fillStyle = '#e8fdff'; g.fillRect(0, 0, jr.w, jr.h); g.globalAlpha = 1;
        if (!swapped && t >= 0.5) { swapped = true; swap(); }
      }, function () { jrFxClear(); done(); });
    },
    tunnel: function (x, y, swap, done) { // time machine
      jrStageAnim([{ transform: 'none', filter: 'none' }, { transform: 'rotate(-14deg) scale(1.9)', filter: 'sepia(1) hue-rotate(-10deg) brightness(1.3)', offset: 0.5 }, { transform: 'rotate(10deg) scale(.6)', filter: 'sepia(.8)', offset: 0.52 }, { transform: 'none', filter: 'none' }], 1300, x + 'px ' + y + 'px');
      var sw = false, nums = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
      jrAnim(1300, function (t) {
        var g = jrFxClear(), e = t < 0.5 ? t * 2 : (1 - t) * 2;
        for (var i = 0; i < 9; i++) {
          var r = ((i / 9 + t * 1.8) % 1); r = r * r * Math.max(jr.w, jr.h) * 1.1;
          g.strokeStyle = 'rgba(255,176,46,' + (0.65 * e) + ')'; g.lineWidth = 2 + r / 90; g.beginPath(); g.ellipse(x, y, r, r * 0.92, t * 3 + i, 0, 6.283); g.stroke();
          if (i % 3 === 0) { g.fillStyle = 'rgba(255,220,160,' + 0.8 * e + ')'; g.font = (10 + r / 18) + 'px Georgia, serif'; g.textAlign = 'center'; for (var h = 0; h < 12; h += 2) { var a = h / 12 * 6.283 + t * (i % 2 ? 6 : -6); g.fillText(nums[h], x + Math.cos(a) * r, y + Math.sin(a) * r); } }
        }
        if (!sw && t >= 0.5) { sw = true; swap(); }
      }, function () { jrFxClear(); done(); });
    },
    stretch: function (x, y, swap, done) { // pulled like elastic
      var dir = Math.random() < 0.5 ? 1 : -1;
      jrStageAnim([{ transform: 'none' }, { transform: 'scale(1.9,.45) skewX(' + (-18 * dir) + 'deg)', offset: 0.42 }, { transform: 'scale(.55,1.5) skewX(' + (10 * dir) + 'deg)', offset: 0.62 }, { transform: 'scale(1.12,.92)', offset: 0.8 }, { transform: 'scale(.97,1.03)', offset: 0.9 }, { transform: 'none' }], 1050, x + 'px ' + y + 'px');
      var sw = false;
      jrAnim(1050, function (t) {
        var g = jrFxClear(), e = Math.sin(t * 3.14);
        g.strokeStyle = 'rgba(54,224,255,' + 0.5 * e + ')'; for (var i = 0; i < 26; i++) { var yy = (i / 26) * jr.h + Math.sin(i * 7) * 9; g.lineWidth = 1 + (i % 3); g.beginPath(); g.moveTo(x - dir * e * 600, yy); g.lineTo(x + dir * e * 220, yy); g.stroke(); }
        if (!sw && t >= 0.42) { sw = true; swap(); }
      }, function () { jrFxClear(); done(); });
    },
    boomerang: function (x, y, swap, done) { // thrown out and caught again
      var el = document.createElement('div'); el.className = 'jr-boom'; el.innerHTML = '<svg viewBox="0 0 64 64" width="64" height="64"><path d="M6 50 C 14 18, 30 8, 58 6 C 38 16, 24 28, 18 56 Z" fill="none" stroke="#ffb02e" stroke-width="4" stroke-linejoin="round"/><path d="M6 50 C 14 18, 30 8, 58 6" fill="none" stroke="#fff3d6" stroke-width="1.5"/></svg>';
      $('#jrRoot').appendChild(el);
      var dir = x > jr.w / 2 ? -1 : 1, RX = Math.max(260, jr.w * 0.42), RY = Math.max(140, jr.h * 0.3), sw = false, trail = [];
      var node = jr.hover || jr.card; if (node) { node.vx += dir * 60; node.vy -= 30; }
      jrAnim(1250, function (t) {
        var a = t * 6.283, px = x + dir * RX * (1 - Math.cos(a)) / 2 * 1.6, py = y - RY * Math.sin(a) * 0.9 + (t * (1 - t)) * 60;
        el.style.transform = 'translate(' + (px - 32) + 'px,' + (py - 32) + 'px) rotate(' + (t * 1800 * dir) + 'deg) scale(' + (1 + Math.sin(t * 3.14) * 0.8) + ')';
        trail.push([px, py]); if (trail.length > 22) trail.shift();
        var g = jrFxClear(); trail.forEach(function (p, i) { g.fillStyle = 'rgba(255,176,46,' + (i / trail.length * 0.5) + ')'; g.beginPath(); g.arc(p[0], p[1], 2 + i * 0.5, 0, 6.283); g.fill(); });
        if (!sw && t >= 0.5) { sw = true; swap(); }
      }, function () { el.remove(); var g = jrFxClear(); jrAnim(260, function (t) { g = jrFxClear(); g.strokeStyle = 'rgba(255,176,46,' + (1 - t) + ')'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, 10 + t * 90, 0, 6.283); g.stroke(); }, function () { jrFxClear(); done(); }); });
    },
    iris: function (x, y, swap, done) { // a portal opens on the click
      var cov = $('#jrCover'), R = Math.hypot(Math.max(x, jr.w - x), Math.max(y, jr.h - y)) + 40;
      cov.style.display = 'block';
      var a = cov.animate([{ clipPath: 'circle(0px at ' + x + 'px ' + y + 'px)' }, { clipPath: 'circle(' + R + 'px at ' + x + 'px ' + y + 'px)' }], { duration: 520, easing: 'cubic-bezier(.7,0,.3,1)', fill: 'forwards' });
      jrAnim(1100, function (t) { var g = jrFxClear(); for (var i = 0; i < 3; i++) { var r = (t * 1.4 - i * 0.12) * R; if (r <= 0) continue; g.strokeStyle = 'rgba(127,243,255,' + Math.max(0, 0.8 - t) + ')'; g.lineWidth = 3 - i; g.beginPath(); g.arc(x, y, r, 0, 6.283); g.stroke(); } }, null);
      a.onfinish = function () { swap(); var b = cov.animate([{ clipPath: 'circle(' + R + 'px at 50% 50%)' }, { clipPath: 'circle(0px at 50% 50%)' }], { duration: 560, easing: 'cubic-bezier(.7,0,.3,1)', fill: 'forwards' }); b.onfinish = function () { cov.style.display = 'none'; a.cancel(); b.cancel(); jrFxClear(); done(); }; };
    },
    glitch: function (x, y, swap, done) { // signal corruption
      var src = jr.cv, sw = false;
      jrStageAnim([{ filter: 'none' }, { filter: 'hue-rotate(90deg) saturate(3)', offset: 0.2 }, { filter: 'hue-rotate(-60deg) contrast(2)', offset: 0.45 }, { filter: 'invert(1) hue-rotate(180deg)', offset: 0.5 }, { filter: 'hue-rotate(40deg)', offset: 0.7 }, { filter: 'none' }], 780);
      jrAnim(780, function (t) {
        var g = jrFxClear(), e = Math.sin(t * 3.14);
        g.setTransform(1, 0, 0, 1, 0, 0);
        for (var i = 0; i < 14; i++) { var h = Math.random() * 40 + 4, yy = Math.random() * src.height, off = (Math.random() - 0.5) * 120 * e * jr.dpr; g.globalAlpha = 0.9; g.drawImage(src, 0, yy, src.width, h, off, yy, src.width, h); g.globalCompositeOperation = 'lighter'; g.fillStyle = i % 2 ? 'rgba(255,0,80,0.25)' : 'rgba(0,255,255,0.22)'; g.fillRect(0, yy, src.width, h); g.globalCompositeOperation = 'source-over'; }
        g.globalAlpha = 1;
        if (!sw && t >= 0.5) { sw = true; swap(); }
      }, function () { jrFxClear(); done(); });
    },
    blackhole: function (x, y, swap, done) { // everything is pulled in, then explodes back out
      var wpt = jrS2W(x, y); jr.attract = { x: wpt.x, y: wpt.y, pull: 3.2, swirl: 2.4, until: performance.now() + 620 };
      var sw = false;
      jrAnim(1200, function (t) {
        var g = jrFxClear(), grow = t < 0.55 ? t / 0.55 : Math.max(0, 1 - (t - 0.55) / 0.2), R = 10 + grow * 70;
        var gr = g.createRadialGradient(x, y, R * 0.2, x, y, R * 2.2); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.45, 'rgba(0,0,0,0.95)'); gr.addColorStop(0.55, 'rgba(255,176,46,0.7)'); gr.addColorStop(0.7, 'rgba(181,140,255,0.35)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(x, y, R * 2.2, 0, 6.283); g.fill();
        g.strokeStyle = 'rgba(255,220,170,' + grow * 0.8 + ')'; g.lineWidth = 2; g.beginPath(); g.ellipse(x, y, R * 1.6, R * 0.45, t * 9, 0, 6.283); g.stroke();
        if (!sw && t >= 0.55) { sw = true; jrImpulse(wpt.x, wpt.y, 9); swap(); }
        if (t > 0.55 && t < 0.75) { g.globalAlpha = 1 - (t - 0.55) / 0.2; g.fillStyle = '#fff6e0'; g.beginPath(); g.arc(x, y, (t - 0.55) * 2400, 0, 6.283); g.fill(); g.globalAlpha = 1; }
      }, function () { jrFxClear(); done(); });
    },
    shockwave: function (x, y, swap, done) { // a ground-shaking pulse
      var wpt = jrS2W(x, y); jrImpulse(wpt.x, wpt.y, 7);
      jrStageAnim([{ transform: 'none' }, { transform: 'translate(9px,-6px)' }, { transform: 'translate(-8px,7px)' }, { transform: 'translate(6px,4px)' }, { transform: 'translate(-4px,-3px)' }, { transform: 'none' }], 520);
      var sw = false;
      jrAnim(900, function (t) {
        var g = jrFxClear();
        for (var i = 0; i < 4; i++) { var r = Math.max(0, t - i * 0.08) * Math.max(jr.w, jr.h) * 1.1; g.strokeStyle = 'rgba(127,243,255,' + Math.max(0, 0.9 - t - i * 0.1) + ')'; g.lineWidth = 8 - i * 2; g.beginPath(); g.arc(x, y, r, 0, 6.283); g.stroke(); }
        if (!sw && t >= 0.3) { sw = true; swap(); }
      }, function () { jrFxClear(); done(); });
    },
    flip: function (x, y, swap, done) { // the world turns over like a page
      var ax = Math.random() < 0.5 ? 'Y' : 'X', sgn = Math.random() < 0.5 ? 1 : -1, a = jrStageAnim([{ transform: 'perspective(900px) rotate' + ax + '(0deg)' }, { transform: 'perspective(900px) rotate' + ax + '(' + 90 * sgn + 'deg) scale(.8)' }], 420);
      a.onfinish = function () { swap(); var b = jrStageAnim([{ transform: 'perspective(900px) rotate' + ax + '(' + -90 * sgn + 'deg) scale(.8)' }, { transform: 'perspective(900px) rotate' + ax + '(' + 8 * sgn + 'deg)', offset: 0.8 }, { transform: 'perspective(900px) rotate' + ax + '(0deg)' }], 520); b.onfinish = done; };
    },
    rain: function (x, y, swap, done) { // a downpour of legal glyphs
      var cols = Math.ceil(jr.w / 16), drops = [], glyph = '§¶⚖∴v.RJ01ΣΩ';
      for (var i = 0; i < cols; i++) drops.push({ y: -Math.random() * jr.h, v: 9 + Math.random() * 14 });
      var sw = false;
      jrAnim(1150, function (t) {
        var g = jrFxClear(), e = Math.sin(t * 3.14);
        g.fillStyle = 'rgba(2,8,18,' + 0.75 * e + ')'; g.fillRect(0, 0, jr.w, jr.h);
        g.font = '15px ui-monospace, Menlo, monospace';
        drops.forEach(function (d, i) { d.y += d.v; for (var k = 0; k < 9; k++) { g.fillStyle = k === 0 ? 'rgba(220,255,255,' + e + ')' : 'rgba(54,224,255,' + e * (1 - k / 9) + ')'; g.fillText(glyph[(i * 7 + k + ((d.y / 16) | 0)) % glyph.length], i * 16, d.y - k * 16); } });
        if (!sw && t >= 0.5) { sw = true; swap(); }
      }, function () { jrFxClear(); done(); });
    },
    shatter: function (x, y, swap, done) { // the old view breaks into shards
      var src = document.createElement('canvas'); src.width = jr.cv.width; src.height = jr.cv.height; src.getContext('2d').drawImage(jr.cv, 0, 0);
      var shards = [], cw = jr.w / 7, chh = jr.h / 5;
      for (var i = 0; i < 7; i++) for (var j = 0; j < 5; j++) [0, 1].forEach(function (h) {
        var p = h ? [[i, j], [i + 1, j], [i + 1, j + 1]] : [[i, j], [i, j + 1], [i + 1, j + 1]], pts = p.map(function (q) { return [q[0] * cw, q[1] * chh]; });
        var cx = (pts[0][0] + pts[1][0] + pts[2][0]) / 3, cy = (pts[0][1] + pts[1][1] + pts[2][1]) / 3, dx = cx - x, dy = cy - y, d = Math.hypot(dx, dy) + 1;
        shards.push({ pts: pts, cx: cx, cy: cy, vx: dx / d * (6 + Math.random() * 10), vy: dy / d * (6 + Math.random() * 10) - 4, rot: (Math.random() - 0.5) * 0.3, delay: d / 2200 });
      });
      swap();
      jrAnim(1000, function (t) {
        var g = jrFxClear();
        shards.forEach(function (s) {
          var tt = Math.max(0, t - s.delay); if (tt >= 1) return;
          var k = tt * 60, ox = s.vx * k, oy = s.vy * k + 0.5 * 0.9 * k * k * 0.25, r = s.rot * k;
          g.save(); g.globalAlpha = 1 - tt; g.translate(s.cx + ox, s.cy + oy); g.rotate(r); g.translate(-s.cx, -s.cy);
          g.beginPath(); g.moveTo(s.pts[0][0], s.pts[0][1]); g.lineTo(s.pts[1][0], s.pts[1][1]); g.lineTo(s.pts[2][0], s.pts[2][1]); g.closePath(); g.clip();
          g.drawImage(src, 0, 0, src.width, src.height, 0, 0, jr.w, jr.h); g.strokeStyle = 'rgba(127,243,255,.7)'; g.stroke(); g.restore();
        });
      }, function () { jrFxClear(); done(); });
    },
    crt: function (x, y, swap, done) { // old-TV switch off, then back on
      var a = jrStageAnim([{ transform: 'none', filter: 'none' }, { transform: 'scale(1.04,.006)', filter: 'brightness(4)', offset: 0.55 }, { transform: 'scale(0,.006)', filter: 'brightness(6)' }], 460);
      a.onfinish = function () { swap(); var b = jrStageAnim([{ transform: 'scale(0,.006)', filter: 'brightness(6)' }, { transform: 'scale(1.04,.006)', filter: 'brightness(4)', offset: 0.45 }, { transform: 'none', filter: 'none' }], 520); b.onfinish = done; };
    }
  };
  var JR_FX_NAMES = Object.keys(JR_FX);
  function jrFx(x, y, swap, then) {
    if (jrReduced() || jr.fxBusy) { swap(); if (then) then(); return; }
    var pool = JR_FX_NAMES.filter(function (n) { return jr.fxLast.indexOf(n) === -1; }), name = window.__jrForceFx || pool[(Math.random() * pool.length) | 0];
    jr.fxLast.push(name); if (jr.fxLast.length > 3) jr.fxLast.shift();
    jr.fxBusy = true; $('#jrRoot').setAttribute('data-fx', name);
    var finished = false, fin = function () { if (finished) return; finished = true; jr.fxBusy = false; $('#jrStage').getAnimations().forEach(function (a) { a.cancel(); }); if (then) then(); };
    try { JR_FX[name](x, y, swap, fin); } catch (e) { swap(); fin(); }
    setTimeout(fin, 2600); // never stuck
  }

  /* ---- going places ---- */
  function jrFocus(n, k) { jr.follow = null; jr.fit = null; jr.to.x = n.x; jr.to.y = n.y; jr.to.k = k; setTimeout(function () { if (jr.open) jr.follow = n; }, 30); }
  function jrCrumbs() {
    var c = $('#jrTrail'); if (!c) return;
    var bits = [['core', 'J.U.R.I.S.']];
    var a = jr.area && jr.ix.areas[jr.area], t = jr.topic && jr.ix.topics[jr.topic];
    if (a) { bits.push(['m:' + a.m, MODULE_LABEL[a.m]]); bits.push(['a:' + jr.area, a.name]); }
    if (t && jrNorm(t.name) !== jrNorm(a ? a.name : '')) bits.push(['t:' + jr.topic, t.name.split(' – ').slice(1).join(' – ') || t.name]);
    if (jr.card) bits.push(['c:' + jr.card.e.id, jr.card.e.name]);
    c.innerHTML = bits.map(function (b, i) { return '<button type="button" class="jr-crumb" data-jrgo="' + esc(b[0]) + '">' + esc(b[1]) + '</button>'; }).join('<span class="jr-sep">›</span>');
  }
  function jrGoArea(key, pt) {
    var A = jr.ix.areas[key]; if (!A) return;
    jrFx(pt ? pt.x : jr.w / 2, pt ? pt.y : jr.h / 2, function () {
      jr.area = key; jr.topic = null; jrClosePanel(true);
      var tks = Object.keys(A.topics);
      if (tks.length === 1) jr.topic = tks[0];
      jrBuild(); jr.follow = null; jr.fitAnchor = null; jr.fit = function (o) { return o.id === 'a:' + key || o.kind === 'topic' || o.kind === 'card'; }; jrCrumbs();
      jrSay(A.name + ': ' + plural(tks.length, 'topic') + ', ' + plural(A.n, 'card') + '.', 'sys');
    });
  }
  function jrGoTopic(key, pt) {
    var T = jr.ix.topics[key]; if (!T) return;
    jrFx(pt ? pt.x : jr.w / 2, pt ? pt.y : jr.h / 2, function () {
      jr.area = T.a; jr.topic = key; jrClosePanel(true); jrBuild();
      jr.follow = null; jr.fitAnchor = null; jr.fit = function (o) { return o.id === 't:' + key || o.kind === 'card'; }; jrCrumbs();
      jrSay(T.name + ': ' + plural(T.cards.length, 'card') + ' online.' + (jr.syn.length ? ' ' + plural(jr.syn.length, 'connection') + ' between them (amber).' : ''), 'sys');
    });
  }
  function jrGoCard(e, pt) {
    var tk = e.module + '|' + (e.topic || 'General');
    jrFx(pt ? pt.x : jr.w / 2, pt ? pt.y : jr.h / 2, function () {
      if (jr.topic !== tk) { jr.area = e.module + '|' + jrArea(e.topic); jr.topic = tk; jrBuild(); }
      var n = jr.nodes['c:' + e.id]; jr.card = n; jrPanel(e); jr.follow = null; jr.fitAnchor = n; jr.fit = function (o) { return o.id === 't:' + tk || o.kind === 'card'; }; jrCrumbs();
    });
  }
  function jrHome(pt) {
    jrFx(pt ? pt.x : jr.w / 2, pt ? pt.y : jr.h / 2, function () { jr.area = jr.topic = null; jrClosePanel(true); jrBuild(); jr.follow = null; jr.fitAnchor = null; jr.fit = function () { return true; }; jrCrumbs(); });
  }
  function jrFitK() { return Math.max(0.32, Math.min(0.8, Math.min(jr.w, jr.h) / 980)); }

  /* ---- the card panel ---- */
  function jrPanel(e) {
    var p = $('#jrPanel'), T = jr.ix.topics[e.module + '|' + (e.topic || 'General')], sib = T ? T.cards : [e], i = sib.indexOf(e);
    var links = jrLinksOf(e, state.entries.filter(function (o) { return o.module === e.module; })).slice(0, 8);
    var back = state.entries.filter(function (o) { return o.module === e.module && o.id !== e.id && jrLinksOf(o, [e]).length; }).slice(0, 6);
    var w = cardWeakness(e), tested = state.perf.c[e.id] || state.progress[e.id];
    var meter = !tested ? ['Not tested yet', 0.08, '#8aa0b8'] : w > 1.6 ? ['Needs work', 0.3, '#ff4d6d'] : w > 0.6 ? ['Getting there', 0.62, '#ffb02e'] : ['Solid', 0.92, '#5cff9d'];
    var sec = function (lbl, txt, cls) { return txt ? '<section class="jr-sec ' + (cls || '') + '"><h4>' + lbl + '</h4><p>' + esc(txt).replace(/\n/g, '<br>') + '</p></section>' : ''; };
    var ruleLbl = e.type === 'case' ? 'Ratio / principle' : e.type === 'statute' ? 'What it says' : 'The rule';
    p.innerHTML = '<div class="jr-p-head"><span class="jr-type jr-t-' + e.type + '">' + esc(e.type) + '</span>' + (e.verified ? '<span class="jr-ver" title="You marked this card as verified">✔ verified</span>' : '') +
      '<button type="button" class="jr-x" data-jr="close" aria-label="Close">✕</button></div>' +
      '<h3 class="jr-name" id="jrName"></h3>' + (e.citation ? '<div class="jr-cite">' + esc(e.citation) + '</div>' : '') +
      '<div class="jr-where">' + esc(MODULE_LABEL[e.module]) + ' · ' + esc(e.topic || 'General') + '</div>' +
      '<div class="jr-meter"><span style="width:' + Math.round(meter[1] * 100) + '%;background:' + meter[2] + '"></span></div><div class="jr-mlbl" style="color:' + meter[2] + '">' + meter[0] + '</div>' +
      (jr.quiz ? '<div class="jr-quiz"><p>Recall it first: what is the ' + (e.type === 'case' ? 'principle from this case' : e.type === 'statute' ? 'provision about' : 'rule') + '?</p><button type="button" class="jr-btn jr-primary" data-jr="reveal">Reveal</button></div>' : '') +
      '<div class="jr-body' + (jr.quiz ? ' jr-hidden' : '') + '">' + sec(ruleLbl, e.ratio, 'jr-rule') + sec('Facts', e.facts) + sec('In the exam', e.strategy) +
      (links.length || back.length ? '<section class="jr-sec"><h4>Connected</h4><div class="jr-links">' + links.concat(back.filter(function (b) { return links.indexOf(b) === -1; })).map(function (o) { return '<button type="button" class="jr-chip" data-jrcard="' + esc(o.id) + '">' + esc(o.name) + '</button>'; }).join('') + '</div></section>' : '') +
      (jr.quiz ? '<div class="jr-rate"><span>How did you do?</span><button type="button" class="jr-btn" data-jr="rate" data-s="1">Knew it</button><button type="button" class="jr-btn" data-jr="rate" data-s="0.5">Partly</button><button type="button" class="jr-btn" data-jr="rate" data-s="0">Didn\'t</button></div>' : '') + '</div>' +
      '<div class="jr-p-foot"><button type="button" class="jr-btn" data-jr="prev"' + (i > 0 ? '' : ' disabled') + '>‹ Prev</button><span>' + (i + 1) + ' / ' + sib.length + '</span><button type="button" class="jr-btn" data-jr="next"' + (i < sib.length - 1 ? '' : ' disabled') + '>Next ›</button>' +
      '<span class="spacer"></span>' + (jr.tts ? '<button type="button" class="jr-btn" data-jr="read" title="Read it aloud">🔊</button>' : '') +
      '<button type="button" class="jr-btn" data-jr="quizme">' + (jr.quiz ? 'Study mode' : 'Test me') + '</button></div>';
    p.hidden = false; p.scrollTop = 0;
    jrDecrypt($('#jrName'), e.name);
    var ins = [
      [{ transform: 'translateX(110%) skewX(-12deg)', opacity: 0 }, { transform: 'translateX(-4%) skewX(3deg)', opacity: 1, offset: 0.75 }, { transform: 'none', opacity: 1 }],
      [{ transform: 'translateY(-120%) rotate(-4deg)', opacity: 0 }, { transform: 'translateY(6%) rotate(1deg)', opacity: 1, offset: 0.7 }, { transform: 'translateY(-2%)', offset: 0.85 }, { transform: 'none', opacity: 1 }],
      [{ transform: 'scale(.1)', filter: 'blur(14px)', opacity: 0 }, { transform: 'scale(1.04)', filter: 'blur(0)', opacity: 1, offset: 0.7 }, { transform: 'none', opacity: 1 }],
      [{ transform: 'perspective(900px) rotateX(-92deg)', opacity: 0, transformOrigin: 'top' }, { transform: 'perspective(900px) rotateX(12deg)', opacity: 1, offset: 0.7, transformOrigin: 'top' }, { transform: 'none', opacity: 1, transformOrigin: 'top' }],
      [{ transform: 'rotate(-540deg) scale(.15)', opacity: 0 }, { transform: 'none', opacity: 1 }],
      [{ clipPath: 'inset(0 100% 0 0)', opacity: 1 }, { clipPath: 'inset(0 0 0 0)', opacity: 1 }],
      [{ transform: 'perspective(900px) rotateY(80deg) translateX(30%)', opacity: 0 }, { transform: 'none', opacity: 1 }]
    ];
    if (!jrReduced()) p.animate(ins[(Math.random() * ins.length) | 0], { duration: 620, easing: 'cubic-bezier(.2,.8,.2,1)' });
    [].forEach.call(p.querySelectorAll('.jr-sec'), function (s, k) { s.style.animationDelay = (0.25 + k * 0.09) + 's'; });
    if (jr.voice && jr.tts && !jr.quiz) jr.tts.speak((e.name + '. ' + (e.ratio || e.facts || '')).slice(0, 1900), { voice: 'glassy' }).catch(function () {});
  }
  function jrDecrypt(el, text) {
    var chars = '█▓▒░<>/\\|#§¶01', i = 0, n = text.length;
    if (jrReduced()) { el.textContent = text; return; }
    (function f() { if (!el.isConnected) return; i += Math.max(1, n / 22); var out = text.slice(0, i); for (var k = Math.floor(i); k < n; k++) out += text[k] === ' ' ? ' ' : chars[(Math.random() * chars.length) | 0]; el.textContent = out; if (i < n) setTimeout(f, 28); else el.textContent = text; })();
  }
  function jrClosePanel(quiet) { var p = $('#jrPanel'); if (!p) return; jr.card = null; if (quiet || p.hidden) { p.hidden = true; return; } var a = p.animate([{ opacity: 1 }, { opacity: 0, transform: 'translateX(40px)' }], { duration: 200 }); a.onfinish = function () { p.hidden = true; }; jrCrumbs(); }

  /* ---- searching ---- */
  function jrSearch(q) {
    var w = jrNorm(q).split(' ').filter(function (x) { return x.length > 1; }), out = [];
    if (!w.length) return out;
    Object.keys(jr.ix.topics).forEach(function (k) { var T = jr.ix.topics[k], s = jrNorm(T.name + ' ' + MODULE_LABEL[T.m]); if (w.every(function (x) { return s.indexOf(x) !== -1; })) out.push({ kind: 'topic', key: k, label: T.name, sub: MODULE_LABEL[T.m] + ' · ' + plural(T.cards.length, 'card'), score: 3 }); });
    state.entries.forEach(function (e) {
      var nm = jrNorm(e.name), s = nm + ' ' + jrNorm(e.topic + ' ' + e.citation), hit = w.every(function (x) { return s.indexOf(x) !== -1; });
      if (!hit) { var body = jrNorm(e.ratio + ' ' + e.facts); hit = w.every(function (x) { return s.indexOf(x) !== -1 || body.indexOf(x) !== -1; }); if (hit) out.push({ kind: 'card', e: e, label: e.name, sub: e.topic, score: 1 }); return; }
      out.push({ kind: 'card', e: e, label: e.name, sub: MODULE_LABEL[e.module] + ' · ' + e.topic, score: nm.indexOf(w[0]) === 0 ? 4 : 2 });
    });
    return out.sort(function (a, b) { return b.score - a.score; }).slice(0, 9);
  }
  function jrRenderResults() {
    var q = $('#jrQ').value, box = $('#jrRes'), res = jr.res = jrSearch(q);
    box.hidden = !q.trim();
    box.innerHTML = res.length ? res.map(function (r, i) { return '<button type="button" class="jr-r' + (i === 0 ? ' on' : '') + '" data-jrres="' + i + '"><b>' + (r.kind === 'topic' ? '◎ ' : '◆ ') + esc(r.label) + '</b><small>' + esc(r.sub || '') + '</small></button>'; }).join('') : '<div class="jr-none">Nothing in your library matches that.</div>';
  }
  function jrPick(i) { var r = jr.res && jr.res[i]; if (!r) return; $('#jrQ').value = ''; $('#jrRes').hidden = true; $('#jrQ').blur(); if (r.kind === 'topic') jrGoTopic(r.key, null); else jrGoCard(r.e, null); }

  /* ---- opening and closing ---- */
  function openJuris() {
    if (!jrOn()) return;
    if (window.__jrTest) { window.__jr = jr; window.__jrW2S = jrW2S; window.__jrFxNames = JR_FX_NAMES; window.__jrHit = jrHit; window.__jrClick = jrClick; }
    var root = $('#jrRoot'); jr.open = true; root.hidden = false; document.body.classList.add('jr-noscroll');
    jr.cv = $('#jrCanvas'); jr.fxc = $('#jrFx'); jr.ctx = jr.cv.getContext('2d');
    jrIndex(); jrResize(); jr.area = jr.topic = null; jr.card = null; $('#jrPanel').hidden = true; jrBuild();
    jr.cam = { x: 0, y: 0, k: 0.05 }; jr.to = { x: 0, y: 0, k: jrFitK() }; jr.follow = null; jr.fitAnchor = null; jr.fit = function () { return true; };
    jr.idleAt = performance.now(); jr.whisperAt = performance.now() + 9000; jr.last = 0;
    $('#jrLog').innerHTML = '';
    var h = new Date().getHours(), hi = h < 12 ? 'Good morning.' : h < 18 ? 'Good afternoon.' : 'Good evening.';
    var nm = Object.keys(jr.ix.mods).length;
    jrSay(hi + ' J.U.R.I.S. online. ' + plural(state.entries.length, 'card') + ' across ' + plural(nm, 'module') + ' loaded.');
    setTimeout(function () { if (jr.open) jrSay('Drag anything. Throw it. Click a node to go deeper, or press / to search.', 'sys'); }, 1700);
    $('#jrStat').textContent = plural(state.entries.length, 'node') + ' · ' + plural(Object.keys(jr.ix.topics).length, 'topic');
    jrCrumbs();
    if (!jr.tts && window.claude && window.claude.use) window.claude.use('tts').then(function (t) { jr.tts = t || null; $('#jrVoice').hidden = !jr.tts; }, function () {});
    cancelAnimationFrame(jr.raf); jr.raf = requestAnimationFrame(jrFrame);
    if (!jrReduced()) root.animate([{ opacity: 0, filter: 'brightness(3) blur(8px)' }, { opacity: 1, filter: 'none' }], { duration: 700 });
  }
  function closeJuris() {
    var root = $('#jrRoot'); if (!jr.open) return;
    if (jr.tts) try { jr.tts.stop(); } catch (e) { /* ignore */ }
    var fin = function () { jr.open = false; cancelAnimationFrame(jr.raf); root.hidden = true; document.body.classList.remove('jr-noscroll'); };
    if (jrReduced()) return fin();
    root.animate([{ transform: 'none', opacity: 1 }, { transform: 'scale(1.03,.004)', opacity: 1, filter: 'brightness(4)', offset: 0.6 }, { transform: 'scale(0,.004)', opacity: 0 }], { duration: 420 }).onfinish = fin;
  }
  function jrHit(sx, sy) {
    var w = jrS2W(sx, sy), best = null, bd = 1e9;
    jr.vis.forEach(function (n) { var d = Math.hypot(n.x - w.x, n.y - w.y), r = Math.max(n.r + 6, 18 / jr.cam.k); if (d < r && d < bd) { bd = d; best = n; } });
    return best;
  }
  function jrClick(n, pt) {
    if (jr.fxBusy) return;
    if (n.kind === 'core') { jrHome(pt); return; }
    if (n.kind === 'mod') { var A = Object.keys(jr.ix.mods[n.m].areas); jrFx(pt.x, pt.y, function () { jr.area = jr.topic = null; jrClosePanel(true); jrBuild(); jr.follow = null; jr.fitAnchor = null; jr.fit = function (o) { return o.kind === 'core' || o.m === n.m; }; jrCrumbs(); jrSay(MODULE_LABEL[n.m] + ': ' + plural(A.length, 'area') + ', ' + plural(n.n, 'card') + '. Pick an area.', 'sys'); }); return; }
    if (n.kind === 'area') return jrGoArea(n.key, pt);
    if (n.kind === 'topic') return jrGoTopic(n.key, pt);
    if (n.kind === 'card') return jrGoCard(n.e, pt);
  }
  function bindJuris() {
    var btn = $('#jrBtn'); if (!btn) return;
    btn.hidden = !jrOn(); if (!jrOn()) return;
    btn.addEventListener('click', openJuris);
    var root = $('#jrRoot'), cv = $('#jrCanvas');
    window.addEventListener('resize', function () { if (jr.open) jrResize(); });
    cv.addEventListener('pointerdown', function (ev) {
      jr.idleAt = performance.now(); cv.setPointerCapture(ev.pointerId);
      jr.pts[ev.pointerId] = { x: ev.offsetX, y: ev.offsetY };
      var ids = Object.keys(jr.pts);
      if (ids.length === 2) { var A = jr.pts[ids[0]], B = jr.pts[ids[1]]; jr.pinch = { d: Math.hypot(A.x - B.x, A.y - B.y), k: jr.to.k }; jr.drag = null; jr.pan = null; return; }
      var n = jrHit(ev.offsetX, ev.offsetY), w = jrS2W(ev.offsetX, ev.offsetY);
      if (n) jr.drag = { node: n, ox: n.x - w.x, oy: n.y - w.y, sx: ev.offsetX, sy: ev.offsetY, moved: 0, hist: [[w.x, w.y, performance.now()]] };
      else jr.pan = { sx: ev.offsetX, sy: ev.offsetY, cx: jr.to.x, cy: jr.to.y, moved: 0 };
      jr.follow = null;
    });
    cv.addEventListener('pointermove', function (ev) {
      var p = jr.pts[ev.pointerId]; if (p) { p.x = ev.offsetX; p.y = ev.offsetY; }
      var core = jr.nodes.core; if (core) { var cs = jrW2S(core.x, core.y), dx = ev.offsetX - cs.x, dy = ev.offsetY - cs.y, d = Math.hypot(dx, dy) + 1; jr.eye.x = dx / d * Math.min(1, d / 200); jr.eye.y = dy / d * Math.min(1, d / 200); }
      if (jr.pinch) { jr.fit = null; var ids = Object.keys(jr.pts); if (ids.length === 2) { var A = jr.pts[ids[0]], B = jr.pts[ids[1]]; jr.to.k = jr.cam.k = Math.max(0.2, Math.min(3, jr.pinch.k * Math.hypot(A.x - B.x, A.y - B.y) / jr.pinch.d)); } return; }
      if (jr.drag) { var w = jrS2W(ev.offsetX, ev.offsetY), n = jr.drag.node; n.x = w.x + jr.drag.ox; n.y = w.y + jr.drag.oy; jr.drag.moved += Math.abs(ev.movementX) + Math.abs(ev.movementY); jr.drag.hist.push([w.x, w.y, performance.now()]); if (jr.drag.hist.length > 6) jr.drag.hist.shift(); cv.style.cursor = 'grabbing'; return; }
      if (jr.pan) { jr.fit = null; jr.pan.moved += Math.abs(ev.movementX) + Math.abs(ev.movementY); jr.to.x = jr.cam.x = jr.pan.cx - (ev.offsetX - jr.pan.sx) / jr.cam.k; jr.to.y = jr.cam.y = jr.pan.cy - (ev.offsetY - jr.pan.sy) / jr.cam.k; return; }
      var h = jrHit(ev.offsetX, ev.offsetY); if (h !== jr.hover) { jr.hover = h; cv.style.cursor = h ? 'pointer' : 'grab'; }
    });
    var up = function (ev) {
      delete jr.pts[ev.pointerId];
      if (jr.pinch) { if (Object.keys(jr.pts).length < 2) jr.pinch = null; return; }
      if (jr.drag) {
        var d = jr.drag; jr.drag = null; cv.style.cursor = 'pointer'; jrHeat(0.8);
        if (d.moved < 6) jrClick(d.node, { x: ev.offsetX, y: ev.offsetY });
        else { var h = d.hist, a = h[0], b = h[h.length - 1], dt = Math.max(16, b[2] - a[2]) / 16.7; d.node.vx = (b[0] - a[0]) / dt * 1.6; d.node.vy = (b[1] - a[1]) / dt * 1.6; } // thrown
      } else if (jr.pan) { var pm = jr.pan.moved; jr.pan = null; if (pm < 4 && jr.card) jrClosePanel(); }
    };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', function (ev) {
      ev.preventDefault(); jr.idleAt = performance.now(); jr.follow = null; jr.fit = null;
      var before = jrS2W(ev.offsetX, ev.offsetY), k = Math.max(0.2, Math.min(3, jr.to.k * Math.exp(-ev.deltaY * 0.0015)));
      jr.cam.k = jr.to.k = k; var after = jrS2W(ev.offsetX, ev.offsetY);
      jr.cam.x = jr.to.x = jr.cam.x + before.x - after.x; jr.cam.y = jr.to.y = jr.cam.y + before.y - after.y;
    }, { passive: false });
    root.addEventListener('click', function (ev) {
      var c = ev.target.closest('[data-jrcard]'); if (c) { var e = byId(c.getAttribute('data-jrcard')); if (e) jrGoCard(e, { x: ev.clientX, y: ev.clientY }); return; }
      var g = ev.target.closest('[data-jrgo]');
      if (g) { var id = g.getAttribute('data-jrgo'), pt = { x: ev.clientX, y: ev.clientY }; if (id === 'core') jrHome(pt); else if (id[0] === 'm') jrClick(jr.nodes[id], pt); else if (id[0] === 'a') jrGoArea(id.slice(2), pt); else if (id[0] === 't') jrGoTopic(id.slice(2), pt); return; }
      var r = ev.target.closest('[data-jrres]'); if (r) return jrPick(+r.getAttribute('data-jrres'));
      var b = ev.target.closest('[data-jr]'); if (!b) return;
      var a = b.getAttribute('data-jr'), cur = jr.card && jr.card.e;
      if (a === 'exit') closeJuris();
      else if (a === 'close') jrClosePanel();
      else if (a === 'scan') { jr.scan = !jr.scan; b.classList.toggle('on', jr.scan); jrSay(jr.scan ? 'Memory scan on: green solid, amber shaky, red needs work, grey untested.' : 'Memory scan off.', 'sys'); }
      else if (a === 'voice') { jr.voice = !jr.voice; b.classList.toggle('on', jr.voice); if (jr.voice) jrSay('Voice on.'); else if (jr.tts) jr.tts.stop(); }
      else if (a === 'surprise') {
        var pool = state.entries.slice().sort(function () { return Math.random() - 0.5; }).slice(0, 40).sort(function (x, y) { return cardWeakness(y) - cardWeakness(x); });
        if (pool[0]) { jr.quiz = true; jrSay('Pulling something you need: ' + pool[0].name + '.', 'sys'); jrGoCard(pool[0], { x: ev.clientX, y: ev.clientY }); }
      }
      else if (a === 'home') jrHome({ x: ev.clientX, y: ev.clientY });
      else if (!cur) return;
      else if (a === 'next' || a === 'prev') { var T = jr.ix.topics[cur.module + '|' + (cur.topic || 'General')], i = T.cards.indexOf(cur) + (a === 'next' ? 1 : -1); if (T.cards[i]) jrGoCard(T.cards[i], { x: ev.clientX, y: ev.clientY }); }
      else if (a === 'reveal') { var bd = $('#jrPanel .jr-body'); bd.classList.remove('jr-hidden'); b.parentNode.remove(); if (!jrReduced()) bd.animate([{ opacity: 0, filter: 'blur(6px)' }, { opacity: 1, filter: 'none' }], { duration: 380 }); }
      else if (a === 'rate') { var s = +b.getAttribute('data-s'); memoryFlash(cur.id, s); memorySession('flash', 1, s, [cur.topic]); jrSay(s === 1 ? 'Logged. Locked in.' : s ? 'Logged as partly. It\'ll come round again.' : 'Logged. Marked for another go.', 'sys'); b.parentNode.innerHTML = '<span class="jr-done">Saved to your progress ✓</span>'; }
      else if (a === 'quizme') { jr.quiz = !jr.quiz; jrPanel(cur); }
      else if (a === 'read' && jr.tts) jr.tts.speak((cur.name + '. ' + (cur.ratio || '') + ' ' + (cur.facts ? 'Facts: ' + cur.facts : '')).slice(0, 1990), { voice: 'glassy' }).catch(function () {});
    });
    $('#jrQ').addEventListener('input', jrRenderResults);
    $('#jrQ').addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); jrPick(0); } else if (ev.key === 'Escape') { this.value = ''; $('#jrRes').hidden = true; this.blur(); } });
    document.addEventListener('keydown', function (ev) {
      if (!jr.open || ev.target === $('#jrQ')) return;
      ev.stopPropagation(); // the app's own shortcuts sleep while the hub is open
      if (ev.key === '/' && document.activeElement !== $('#jrQ')) { ev.preventDefault(); $('#jrQ').focus(); }
      else if (ev.key === 'Escape' && document.activeElement !== $('#jrQ')) { if (!$('#jrPanel').hidden) jrClosePanel(); else if (jr.topic || jr.area) jrHome(null); else closeJuris(); }
      else if ((ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') && jr.card) { var bb = document.querySelector('#jrPanel [data-jr="' + (ev.key === 'ArrowRight' ? 'next' : 'prev') + '"]'); if (bb && !bb.disabled) bb.click(); }
    }, true);
  }
