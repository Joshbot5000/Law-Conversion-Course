  /* ======================================================================
     J.U.R.I.S. — Judicial Understanding & Recall Intelligence System
     (main edition). V2 (owner, 15 Dec): "make the bubbles planets in the most
     high-definition cool-looking 3D way possible … creative planet names/vibes
     based on the topic … still alive, things moving between the planets along
     lines … a galaxy out of a sci-fi movie … easier to find individual
     principles … a creative way of clearly and concisely bullet-pointing the
     information I need".
       Galaxy: the J.U.R.I.S. star in the middle; each MODULE is a star system
       (its own sun); each AREA (topic before " – ") is a PLANET orbiting it,
       drawn per pixel in WebGL (procedural terrain, lighting from its sun,
       clouds, night lights, atmosphere, rings). Planets stand still (they only
       spin) — the owner hated shaking. Ships fly along the hyperlanes.
       Click a planet → its console lists every topic and card (2 clicks to
       any principle); the ☰ star map lists everything; / searches.
       A card opens as an INTEL BRIEFING: gist + 2-5 bullets + facts + exam
       move, condensed by Claude FROM THE CARD ONLY, then checked against the
       card by a second strict pass ("JURIS BRIEFING CHECK"). Until then (or
       without Claude) the bullets are the card's own sentences, word for word.
       "Show the full card" always shows the card verbatim.
     ====================================================================== */
  var JR_HUE = { contract: '#36e0ff', tort: '#ffb02e', els: '#b58cff', criminal: '#ff5c7a', land: '#5cff9d', trusts: '#3ef0d0', eu: '#6c9bff' };
  var jr = { open: false, cam: { x: 0, y: 0, k: 0.3 }, to: { x: 0, y: 0, k: 0.3 }, w: 0, h: 0, dpr: 1, gdpr: 1, raf: 0, last: 0, t0: 0, gq: 1, ft: null, fn: 0, lastT: 0,
    sys: [], planets: [], moons: [], lanes: [], ships: [], hover: null, focus: null, view: 'galaxy', mod: null, card: null, drag: null, pan: null, pts: {},
    fxLast: [], fxBusy: false, scan: false, voice: false, tts: null, whisperAt: 0, idleAt: 0, eye: { x: 0, y: 0, blink: 0 }, speak: 0,
    quiz: false, full: false, attract: null, names: {}, namesAsked: false, briefs: {}, briefBusy: {}, mapOpen: false, filter: '' };
  function jrOn() { return EDITION !== 'friends'; }
  function jrReduced() { return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; }
  function jrArea(topic) { return String(topic || 'General').replace(/[’‘]/g, "'").split(' – ')[0].split(' / ')[0].trim() || 'General'; }
  function jrNorm(s) { return String(s || '').toLowerCase().replace(/[’‘]/g, "'").replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim(); }
  function jrHash(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function jrRnd(seed) { var x = seed || 1; return function () { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return ((x >>> 0) % 100000) / 100000; }; }
  function jrHex(h) { h = String(h || '').replace('#', ''); if (h.length === 3) h = h.replace(/./g, '$&$&'); var n = parseInt(h, 16) || 0; return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; }
  function jrRgb(c, a) { return 'rgba(' + Math.round(c[0] * 255) + ',' + Math.round(c[1] * 255) + ',' + Math.round(c[2] * 255) + ',' + (a === undefined ? 1 : a) + ')'; }

  /* ---- the library as a galaxy ---- */
  function jrIndex() {
    var mods = {}, areas = {}, topics = {};
    state.entries.forEach(function (e) {
      var m = e.module, a = m + '|' + jrArea(e.topic), t = m + '|' + (e.topic || 'General');
      (mods[m] = mods[m] || { n: 0, areas: {} }).n++;
      mods[m].areas[a] = 1;
      (areas[a] = areas[a] || { key: a, m: m, name: jrArea(e.topic), n: 0, topics: {} }).n++;
      areas[a].topics[t] = 1;
      (topics[t] = topics[t] || { key: t, m: m, a: a, name: e.topic || 'General', cards: [] }).cards.push(e);
    });
    jr.ix = { mods: mods, areas: areas, topics: topics };
  }
  function jrTopicShort(T) { var s = T.name.split(' – ').slice(1).join(' – '); return s || T.name; }

  // Planet looks. Claude may name them ("JURIS PLANET NAMES"); until then a themed name from this table.
  var JR_BIOMES = ['terran', 'lava', 'ice', 'gas', 'desert', 'toxic', 'crystal', 'storm', 'machine', 'rock'];
  var JR_PAL = {
    terran: ['#1b4f8a', '#3d7a3a', '#c2ab7c', '#86c8ff'], lava: ['#3a1a12', '#ff6a1a', '#ffd27a', '#ff7a3a'], ice: ['#e6f6ff', '#8fc8e8', '#2c5f80', '#c4ecff'],
    gas: ['#e0aa6e', '#8a4f2e', '#f5e4c6', '#ffd0a0'], desert: ['#d8a55a', '#9c5a2c', '#4a2414', '#ffc58a'], toxic: ['#16331a', '#5f9e26', '#c6ff3a', '#a8ff5a'],
    crystal: ['#3b1e6e', '#a77dff', '#7ff3ff', '#c9a8ff'], storm: ['#0a2a52', '#2a78bd', '#eef6ff', '#76bcff'], machine: ['#3c4452', '#36e0ff', '#ffb02e', '#86ecff'],
    rock: ['#6e6a66', '#a8a196', '#34312e', '#a8b0ba']
  };
  var JR_THEMES = [
    [/rylands/, 'lava', 'Escapia'], [/psychiatric|nervous shock/, 'toxic', 'Mindquake'], [/economic loss/, 'machine', 'Ledgerfall'], [/occupier/, 'terran', 'Threshold'],
    [/product/, 'machine', 'Defectron'], [/nuisance/, 'desert', 'Clamorra'], [/defamation|privacy|misuse of private/, 'toxic', 'Slandros'],
    [/vicarious/, 'gas', 'Proxima Vicaria'], [/employer/, 'machine', 'Forgeworks'], [/duty of care|duty/, 'terran', 'Dutyhold'], [/neglig|breach of duty|standard of care/, 'storm', 'Breachmoor'],
    [/causation|remoteness/, 'crystal', 'Chainlink'], [/trespass/, 'rock', 'Intrusa'], [/remed|damages|injunction/, 'gas', 'Remedion'],
    [/murder|homicide/, 'lava', 'Malice Prime'], [/manslaughter/, 'lava', 'Recklessa'], [/robbery/, 'desert', 'Forcegrab'], [/burglary/, 'rock', 'Nightfall'],
    [/theft|handling|making off/, 'desert', 'Kleptara'], [/fraud|decept/, 'toxic', 'Deceptor'], [/assault|battery|wound|harm|non-fatal|offences against/, 'lava', 'Bruiseheim'],
    [/mens rea|intention|reckless/, 'crystal', 'Intentia'], [/actus reus|omission/, 'rock', 'Actus Major'], [/attempt|conspir|inchoate|encourag/, 'storm', 'Almostia'],
    [/accessor|secondary|joint enterprise|complicity/, 'gas', 'Accomplix'], [/sexual/, 'storm', 'Consentia'], [/criminal damage|arson/, 'lava', 'Embervault'],
    [/offer|acceptance|formation|agreement/, 'crystal', 'Concordia'], [/consideration/, 'gas', 'Bargainos'], [/estoppel/, 'ice', 'Promissa'],
    [/intention to create/, 'terran', 'Bindwell'], [/exclusion|unfair|ucta/, 'rock', 'Exclusa'], [/term/, 'machine', 'Clausea'], [/misrep/, 'toxic', 'Falsehold'],
    [/mistake/, 'crystal', 'Errata'], [/frustration/, 'storm', 'Voidara'], [/duress|undue influence/, 'lava', 'Coercia'], [/illegality/, 'toxic', 'Taintora'],
    [/privity|third part/, 'terran', 'Outsideria'], [/capacity|minor/, 'ice', 'Minora'], [/discharge|performance|breach of contract|repudiat/, 'desert', 'Severa'],
    [/sovereign/, 'gas', 'Sovereign Prime'], [/statutory interpretation|interpretation/, 'machine', 'Lexicon IV'], [/prerogative/, 'gas', 'Crownfall'],
    [/judicial review|review/, 'crystal', 'Reviewa'], [/human rights|echr|hra/, 'terran', 'Libertas'], [/precedent|stare|court|judiciary/, 'rock', 'Stare Decis'],
    [/separation of powers|rule of law/, 'ice', 'Tripartia'], [/devolution/, 'terran', 'Devolvia'], [/convention/, 'storm', 'Customara'], [/legislat|parliament/, 'machine', 'Westmora'],
    [/easement/, 'terran', 'Passageway'], [/covenant/, 'ice', 'Bindhaven'], [/lease|tenan/, 'desert', 'Tenancia'], [/mortgage/, 'rock', 'Pledgefort'],
    [/registration|registered/, 'machine', 'Registra'], [/co-own|co own|joint tenan/, 'terran', 'Sharehold'], [/trust/, 'crystal', 'Fiducia'],
    [/defen[cs]e|self-defen|insanity|automatism|intoxication|necessity|consent/, 'ice', 'Bastion']
  ];
  function jrLook(A) {
    var h = jrHash(A.key), r = jrRnd(h || 7), nm = jrNorm(A.name), th = null, g = jr.names[A.key];
    for (var i = 0; i < JR_THEMES.length; i++) if (JR_THEMES[i][0].test(nm)) { th = JR_THEMES[i]; break; }
    var biome = g && JR_BIOMES.indexOf(g.biome) !== -1 ? g.biome : th ? th[1] : JR_BIOMES[h % 9];
    var pal = JR_PAL[biome].slice(), cols = g && g.colours && g.colours.length >= 3 ? g.colours : null;
    var name = g && g.name ? g.name : th ? th[2] : (function () { var w = A.name.replace(/[^A-Za-z ]/g, '').split(' ').filter(Boolean)[0] || 'Nova'; return w.slice(0, 5).replace(/^./, function (c) { return c.toUpperCase(); }) + ['ara', 'ion', 'is', 'os', 'ia', 'eon', 'ux', 'ar'][h % 8]; })();
    return { name: name, vibe: g && g.vibe ? g.vibe : '', biome: biome, c1: jrHex(cols ? cols[0] : pal[0]), c2: jrHex(cols ? cols[1] : pal[1]), c3: jrHex(cols ? cols[2] : pal[2]),
      atm: jrHex(pal[3]), ring: g && typeof g.ring === 'boolean' ? g.ring : biome === 'gas' ? r() < 0.75 : r() < 0.14, seed: (h % 997) / 13.7, tilt: (r() - 0.5) * 0.9,
      spin: (0.04 + r() * 0.06) * (r() < 0.2 ? -1 : 1), rn: [(r() - 0.5) * 0.8, 0.9 + r() * 0.5, (r() - 0.3) * 1.2] };
  }
  // Deterministic layout: nothing drifts. Systems on a ring round the core; planets on orbits round their sun.
  function jrLayout() {
    var mids = MODULES.map(function (m) { return m.id; }).filter(function (m) { return jr.ix.mods[m]; });
    var sys = [], planets = [], used = {}, maxR = 0;
    mids.forEach(function (m, si) {
      var keys = Object.keys(jr.ix.mods[m].areas).sort(function (a, b) { return jr.ix.areas[b].n - jr.ix.areas[a].n; });
      var S = { kind: 'sun', m: m, x: 0, y: 0, r: 70, col: jrHex(JR_HUE[m] || '#36e0ff'), label: MODULE_LABEL[m], n: jr.ix.mods[m].n, areas: keys, seed: si * 3.1 + 1, orbits: [] };
      var ring = 0, onRing = 0, R = 250, cap = 0, ang0 = (jrHash(m) % 628) / 100;
      keys.forEach(function (k, i) {
        if (onRing >= cap) { R = ring ? R + 150 : 250; cap = Math.max(5, Math.floor(2 * Math.PI * R / 175)); onRing = 0; ring++; S.orbits.push(R); ang0 += 0.9; }
        var left = keys.length - i, n = Math.min(cap, left + onRing), A = jr.ix.areas[k], look = jrLook(A);
        var base = look.name; if (used[base]) look.name = base + ' ' + ['II', 'III', 'IV', 'V', 'VI', 'VII'][Math.min(5, used[base] - 1)]; used[base] = (used[base] || 0) + 1;
        var a = ang0 + onRing / n * 2 * Math.PI + (ring % 2) * 0.35;
        planets.push({ kind: 'planet', key: k, m: m, sys: S, A: A, look: look, orbit: R, ang: a, bx: Math.cos(a) * R, by: Math.sin(a) * R * 0.86, r: Math.min(62, 24 + Math.sqrt(A.n) * 5.2), ox: 0, oy: 0, vx: 0, vy: 0 });
        onRing++;
      });
      S.R = (S.orbits[S.orbits.length - 1] || 250) + 80; maxR = Math.max(maxR, S.R); sys.push(S);
    });
    var M = sys.length, RM = M < 2 ? 0 : Math.max(900, (2 * maxR + 260) / (2 * Math.sin(Math.PI / M)));
    sys.forEach(function (S, i) { var a = i / M * 2 * Math.PI - Math.PI / 2; S.x = Math.cos(a) * RM; S.y = Math.sin(a) * RM; });
    planets.forEach(function (p) { p.bx += p.sys.x; p.by += p.sys.y; p.x = p.bx; p.y = p.by; });
    jr.core = { kind: 'core', x: 0, y: 0, r: 120, label: 'J.U.R.I.S.' };
    jr.sys = sys; jr.planets = planets; jr.pmap = {}; planets.forEach(function (p) { jr.pmap[p.key] = p; });
    jrLanes();
  }
  // Hyperlanes: core ↔ each sun, sun ↔ its planets' neighbours, and amber links between areas whose cards name each other.
  function jrLanes() {
    var L = [];
    jr.sys.forEach(function (S) {
      L.push({ a: jr.core, b: S, col: S.col, w: 2.2, kind: 'core' });
      var ps = jr.planets.filter(function (p) { return p.sys === S; });
      ps.forEach(function (p, i) { if (i < 3 || p.orbit === S.orbits[0]) L.push({ a: S, b: p, col: S.col, w: 1, kind: 'sys' }); var q = ps[i + 1]; if (q && q.orbit === p.orbit) L.push({ a: p, b: q, col: S.col, w: 0.8, kind: 'nb' }); });
    });
    var names = {}, seen = {};
    state.entries.forEach(function (e) { var s = jrShort(e); if (s.length >= 6) names[s] = e.module + '|' + jrArea(e.topic); });
    var keys = Object.keys(names);
    state.entries.forEach(function (e) {
      var from = e.module + '|' + jrArea(e.topic), txt = jrNorm([e.facts, e.ratio, e.strategy].join(' '));
      for (var i = 0; i < keys.length; i++) { var to = names[keys[i]]; if (to === from || txt.indexOf(keys[i]) === -1) continue; var id = from < to ? from + '>' + to : to + '>' + from; if (seen[id]) continue; seen[id] = 1; var a = jr.pmap[from], b = jr.pmap[to]; if (a && b) L.push({ a: a, b: b, col: [1, 0.69, 0.18], w: 1, kind: 'syn' }); }
    });
    jr.lanes = L.slice(0, 260);
    jr.ships = [];
    var n = Math.min(70, 14 + jr.lanes.length), rnd = jrRnd(99);
    for (var i = 0; i < n; i++) jr.ships.push({ lane: jr.lanes[(rnd() * jr.lanes.length) | 0], t: rnd(), sp: 0.0006 + rnd() * 0.0016, dir: rnd() < 0.5 ? 1 : -1, big: rnd() < 0.15 });
  }
  function jrShort(e) { var n = e.name.replace(/\s*\[[^\]]*\]|\s*\([^)]*\)/g, ''); var m = /^(.+?) v\.? /.exec(n); return jrNorm(m ? m[1] + ' v' : n); }
  function jrLinksOf(e, pool) {
    var txt = jrNorm([e.facts, e.ratio, e.strategy].join(' ')), out = [];
    pool.forEach(function (o) { if (o.id === e.id) return; var s = jrShort(o); if (s.length >= 6 && txt.indexOf(s) !== -1) out.push(o); });
    return out;
  }
  // The open planet's moons: one per topic, on slow circular orbits (smooth, never jittery).
  function jrMoons(P) {
    jr.moons = [];
    if (!P) return;
    var tks = Object.keys(P.A.topics).sort();
    if (tks.length < 2) return;
    tks.forEach(function (tk, i) { var T = jr.ix.topics[tk], h = jrHash(tk); jr.moons.push({ kind: 'moon', key: tk, T: T, p: P, d: P.r * (1.9 + (i % 3) * 0.55), a0: i / tks.length * 6.283, sp: (0.05 + (h % 7) / 100) * (i % 2 ? 1 : 0.8), r: Math.max(6, Math.min(14, 5 + Math.sqrt(T.cards.length) * 2)), look: { biome: 'rock', c1: jrHex(['#8a8580', '#9a8f80', '#7d8794', '#a39484'][h % 4]), c2: jrHex('#c9c2b6'), c3: jrHex('#3a3734'), atm: jrHex('#9aa0a8'), ring: false, seed: (h % 97) / 7, tilt: 0.2, spin: 0.05, rn: [0, 1, 0] } }); });
  }
  function jrMoonPos(mo, now) { var a = mo.a0 + now / 1000 * mo.sp * (jrReduced() ? 0 : 0.35); return { x: mo.p.x + Math.cos(a) * mo.d, y: mo.p.y + Math.sin(a) * mo.d * 0.55 }; }

  /* ---- camera ---- */
  function jrW2S(x, y) { return { x: (x - jr.cam.x) * jr.cam.k + jr.w / 2, y: (y - jr.cam.y) * jr.cam.k + jr.h / 2 }; }
  function jrS2W(x, y) { return { x: (x - jr.w / 2) / jr.cam.k + jr.cam.x, y: (y - jr.h / 2) / jr.cam.k + jr.cam.y }; }
  function jrRoom() { // the part of the screen not under the header, console or map
    var p = $('#jrPanel'), open = p && !p.hidden, L = 12, R = jr.w - 12, T = jr.w < 700 ? 182 : 96, B = jr.h - (jr.w < 700 ? 20 : 100);
    if (open && jr.w > 700) R = jr.w - p.offsetWidth - 28; else if (open) B = jr.h - p.offsetHeight - 10;
    if (jr.mapOpen && jr.w > 700) L = $('#jrMap').offsetWidth + 24;
    return { L: L, R: R, T: T, B: B };
  }
  function jrFrameBox(x0, y0, x1, y1, kMax) {
    var m = jrRoom(), k = Math.min((m.R - m.L) / Math.max(1, x1 - x0), (m.B - m.T) / Math.max(1, y1 - y0));
    k = Math.max(0.05, Math.min(kMax || 2.5, k));
    jr.to.k = k; jr.to.x = (x0 + x1) / 2 - ((m.L + m.R) / 2 - jr.w / 2) / k; jr.to.y = (y0 + y1) / 2 - ((m.T + m.B) / 2 - jr.h / 2) / k;
  }
  function jrFrameAll() { var x0 = -200, y0 = -200, x1 = 200, y1 = 200; jr.sys.forEach(function (S) { x0 = Math.min(x0, S.x - S.R); x1 = Math.max(x1, S.x + S.R); y0 = Math.min(y0, S.y - S.R); y1 = Math.max(y1, S.y + S.R); }); jrFrameBox(x0, y0, x1, y1); }
  function jrFrameSys(S) { jrFrameBox(S.x - S.R, S.y - S.R * 0.9, S.x + S.R, S.y + S.R * 0.9); }
  function jrFramePlanet(P) { var m = P.r * 3.1; jrFrameBox(P.bx - m, P.by - m * 0.75, P.bx + m, P.by + m * 0.75, 6); }
  function jrResize() {
    var cv = jr.cv; if (!cv) return;
    var r = cv.parentNode.getBoundingClientRect(); jr.w = r.width; jr.h = r.height; jr.dpr = Math.min(2, window.devicePixelRatio || 1); jr.gdpr = Math.min(1.5, jr.dpr) * (jr.gq || 1);
    cv.width = Math.round(jr.w * jr.gdpr); cv.height = Math.round(jr.h * jr.gdpr);
    [jr.ov, jr.fxc].forEach(function (c) { c.width = Math.round(jr.w * jr.dpr); c.height = Math.round(jr.h * jr.dpr); });
    [cv, jr.ov, jr.fxc].forEach(function (c) { c.style.width = jr.w + 'px'; c.style.height = jr.h + 'px'; });
    if (jr.gl) jr.gl.viewport(0, 0, cv.width, cv.height);
  }

  /* ---- WebGL: space, suns and planets, drawn per pixel ---- */
  var JR_NOISE = [
    'vec3 m289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}vec4 m289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}',
    'vec4 perm(vec4 x){return m289(((x*34.0)+1.0)*x);}vec4 tis(vec4 r){return 1.79284291400159-0.85373472095314*r;}',
    'float snoise(vec3 v){const vec2 C=vec2(1.0/6.0,1.0/3.0);const vec4 D=vec4(0.0,0.5,1.0,2.0);',
    'vec3 i=floor(v+dot(v,C.yyy));vec3 x0=v-i+dot(i,C.xxx);vec3 g=step(x0.yzx,x0.xyz);vec3 l=1.0-g;vec3 i1=min(g.xyz,l.zxy);vec3 i2=max(g.xyz,l.zxy);',
    'vec3 x1=x0-i1+C.xxx;vec3 x2=x0-i2+C.yyy;vec3 x3=x0-D.yyy;i=m289(i);',
    'vec4 p=perm(perm(perm(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));',
    'float n_=0.142857142857;vec3 ns=n_*D.wyz-D.xzx;vec4 j=p-49.0*floor(p*ns.z*ns.z);vec4 x_=floor(j*ns.z);vec4 y_=floor(j-7.0*x_);',
    'vec4 x=x_*ns.x+ns.yyyy;vec4 y=y_*ns.x+ns.yyyy;vec4 h=1.0-abs(x)-abs(y);vec4 b0=vec4(x.xy,y.xy);vec4 b1=vec4(x.zw,y.zw);',
    'vec4 s0=floor(b0)*2.0+1.0;vec4 s1=floor(b1)*2.0+1.0;vec4 sh=-step(h,vec4(0.0));vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;',
    'vec3 p0=vec3(a0.xy,h.x);vec3 p1=vec3(a0.zw,h.y);vec3 p2=vec3(a1.xy,h.z);vec3 p3=vec3(a1.zw,h.w);',
    'vec4 nm=tis(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));p0*=nm.x;p1*=nm.y;p2*=nm.z;p3*=nm.w;',
    'vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0);m=m*m;return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));}',
    'float fbm(vec3 p){float s=0.0,a=0.5;for(int i=0;i<5;i++){s+=a*snoise(p);p=p*2.03+vec3(1.7,9.2,3.1);a*=0.5;}return s;}',
    'float fbm3(vec3 p){float s=0.0,a=0.5;for(int i=0;i<3;i++){s+=a*snoise(p);p=p*2.07+vec3(4.1,1.3,7.7);a*=0.5;}return s;}',
    'float h31(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}',
    'vec3 h33(vec3 p){return fract(sin(vec3(dot(p,vec3(127.1,311.7,74.7)),dot(p,vec3(269.5,183.3,246.1)),dot(p,vec3(113.5,271.9,124.6))))*43758.5453);}',
    'vec3 vor(vec3 x){vec3 p=floor(x);vec3 f=fract(x);float d1=8.0,d2=8.0,id=0.0;for(int k=-1;k<=1;k++)for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec3 b=vec3(float(i),float(j),float(k));vec3 r=b-f+h33(p+b);float d=dot(r,r);if(d<d1){d2=d1;d1=d;id=h31(p+b);}else if(d<d2){d2=d;}}return vec3(sqrt(d1),sqrt(d2),id);}',
    'vec3 rotY(vec3 p,float a){float c=cos(a),s=sin(a);return vec3(c*p.x+s*p.z,p.y,-s*p.x+c*p.z);}',
    'vec3 rotZ(vec3 p,float a){float c=cos(a),s=sin(a);return vec3(c*p.x-s*p.y,s*p.x+c*p.y,p.z);}'
  ].join('\n');
  var JR_PREC = '#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\n';
  var JR_VS_QUAD = 'attribute vec2 aP;uniform vec2 uC;uniform float uS;uniform vec2 uR;uniform float uE;varying vec2 vU;void main(){vU=vec2(aP.x,-aP.y)*uE;vec2 px=uC+aP*uS*uE;vec2 c=px/uR*2.0-1.0;gl_Position=vec4(c.x,-c.y,0.0,1.0);}';
  var JR_VS_FULL = 'attribute vec2 aP;varying vec2 vU;void main(){vU=aP;gl_Position=vec4(aP,0.0,1.0);}';
  var JR_FS_BG = JR_PREC + JR_NOISE + [
    'uniform vec2 uR;uniform vec2 uCam;uniform float uK;uniform float uT;uniform vec4 uSys[8];uniform vec3 uSc[8];uniform float uN;varying vec2 vU;',
    'float stars(vec2 p,float cs,float th){vec2 c=floor(p/cs);vec2 f=fract(p/cs);float h=h31(vec3(c,cs));if(h<th)return 0.0;vec2 o=vec2(h31(vec3(c,1.7)),h31(vec3(c,9.1)))*0.8+0.1;float d=length(f-o)*cs;float tw=0.65+0.35*sin(uT*(1.0+h*3.0)+h*40.0);return exp(-d*d/(0.6+h*1.8))*tw*(h-th)/(1.0-th)*1.8;}',
    'void main(){vec2 fc=vec2(vU.x*0.5+0.5,0.5-vU.y*0.5)*uR;vec2 sp=(fc-uR*0.5)/uR.y;',
    'vec2 w=uCam+(fc-uR*0.5)/uK;vec2 far=uCam*0.18+sp*900.0;',
    'vec3 q=vec3(far*0.0016,0.0);float n1=fbm3(q+vec3(0.0,0.0,uT*0.004));float n2=fbm3(q*1.9+vec3(n1*1.6,3.0,1.0));',
    'vec3 col=vec3(0.006,0.012,0.03)+vec3(0.05,0.02,0.09)*smoothstep(-0.2,0.8,n2)+vec3(0.0,0.05,0.07)*smoothstep(0.1,0.9,n1);',
    'float band=exp(-pow(dot(far,normalize(vec2(0.42,1.0)))*0.0021,2.0));col+=vec3(0.07,0.05,0.09)*band*(0.5+0.5*n2);',
    'for(int i=0;i<8;i++){if(float(i)>=uN)break;vec2 d=w-uSys[i].xy;float r=uSys[i].z;float g=exp(-dot(d,d)/(r*r*1.6));col+=uSc[i]*g*0.16*(0.6+0.6*fbm3(vec3(w*0.0022,float(i))));}',
    'float c0=exp(-dot(w,w)/300000.0);col+=vec3(0.25,0.75,0.95)*c0*0.08;',
    'vec2 sc=fc;float s=stars(sc+uCam*uK*0.05,42.0,0.86)*0.55+stars(sc+uCam*uK*0.12,70.0,0.9)*0.8+stars(sc+uCam*uK*0.25,120.0,0.93)*1.1;',
    'vec3 tint=mix(vec3(0.75,0.85,1.0),vec3(1.0,0.85,0.7),h31(vec3(floor(sc/42.0),3.0)));col+=tint*s;',
    'col*=1.0-0.35*dot(sp,sp);gl_FragColor=vec4(col,1.0);}'
  ].join('\n');
  var JR_FS_SUN = JR_PREC + JR_NOISE + [
    'uniform vec3 uCol;uniform float uT,uPx,uSeed,uPulse;varying vec2 vU;',
    'void main(){vec2 p=vU;float r=length(p);vec3 col=vec3(0.0);float a=0.0;',
    'if(r<1.0){vec3 n=vec3(p,sqrt(1.0-r*r));vec3 s=rotY(n,uT*0.03+uSeed);float g=fbm(s*3.2+vec3(uSeed,0.0,uT*0.05));float g2=snoise(s*11.0+vec3(uT*0.12));',
    'float limb=pow(n.z,0.4);col=mix(uCol*1.25+0.15,vec3(1.0,0.98,0.93),0.45+0.35*g)*(0.82+0.18*g2)*limb*1.35;a=1.0;',
    'float e=smoothstep(1.0,1.0-2.5/uPx,r);col*=e;a=e;}',
    'float ang=atan(p.y,p.x);float rays=0.55+0.45*snoise(vec3(cos(ang)*2.5,sin(ang)*2.5,uT*0.12+r*0.5+uSeed));',
    'float co=exp(-(max(r,1.0)-1.0)*(2.6-uPulse*0.8))*(0.5+0.5*rays);float hot=exp(-(max(r,1.0)-1.0)*10.0);',
    'vec3 cc=uCol*co*0.95+vec3(1.0,0.97,0.9)*hot*0.55;float ca=clamp(co*0.85+hot*0.5,0.0,1.0)*(1.0-a);',
    'gl_FragColor=vec4(col+cc*(1.0-a),clamp(a+ca,0.0,1.0));}'
  ].join('\n');
  var JR_FS_PLANET = JR_PREC + JR_NOISE + [
    'uniform vec3 uC1,uC2,uC3,uAtm,uL,uRN;uniform float uB,uSeed,uT,uSpin,uRing,uPx,uHi,uTilt;uniform vec4 uScan;varying vec2 vU;',
    'void surf(vec3 sp,vec3 n,out vec3 alb,out vec3 ea,out vec3 en,out float spec,out float cl,out vec3 cc){',
    'ea=vec3(0.0);en=vec3(0.0);spec=0.05;cl=0.0;cc=vec3(1.0);vec3 s=sp+vec3(uSeed);',
    'if(uB<0.5){float h=fbm(s*2.1);float land=smoothstep(0.02,0.09,h);vec3 oc=mix(uC1*0.45,uC1*1.1,smoothstep(-0.5,0.03,h));vec3 gr=mix(uC2,uC3,smoothstep(0.12,0.6,h));',
    'float ice=smoothstep(0.76,0.86,abs(sp.y)+h*0.18);alb=mix(mix(oc,gr,land),vec3(0.93,0.96,1.0),ice);spec=(1.0-land)*(1.0-ice)*0.9;',
    'en=vec3(1.0,0.72,0.38)*land*(1.0-ice)*smoothstep(0.45,0.75,snoise(s*36.0))*0.9;cl=smoothstep(0.05,0.65,fbm(rotY(sp,uT*0.012)*2.6+vec3(uSeed*2.0,0.0,uT*0.004)))*0.85;}',
    'else if(uB<1.5){float rr=pow(1.0-abs(snoise(s*3.3)),7.0);float r2=pow(1.0-abs(snoise(s*9.0+3.0)),9.0);float h=fbm(s*2.4);',
    'alb=mix(uC1*0.3,uC1*1.1,smoothstep(-0.3,0.5,h));ea=uC2*(rr*1.7+r2*0.8)*(0.75+0.25*sin(uT*1.3+h*9.0))+uC3*smoothstep(0.5,0.75,h)*0.3;spec=0.15;',
    'cl=smoothstep(0.35,0.85,fbm3(sp*2.0+vec3(uT*0.01)))*0.4;cc=vec3(0.25,0.2,0.2);}',
    'else if(uB<2.5){float h=fbm(s*2.8);float cr=pow(1.0-abs(snoise(s*6.0)),12.0);alb=mix(uC1,uC2,smoothstep(-0.3,0.6,h));alb=mix(alb,uC3*0.7,cr*0.85);spec=0.6;',
    'cl=smoothstep(0.2,0.8,fbm3(rotY(sp,uT*0.01)*2.5+uSeed))*0.35;}',
    'else if(uB<3.5){float w=fbm(vec3(sp.x*1.4,sp.y*6.5,sp.z*1.4)+vec3(uSeed+uT*0.006,0.0,0.0));float b=sp.y*5.0+w*1.5;',
    'alb=mix(mix(uC1,uC2,0.5+0.5*sin(b*3.1)),uC3,(0.5+0.5*sin(b*1.7+1.3))*0.6);vec3 c=normalize(vec3(0.62,-0.28,0.73));float d=distance(sp,c);',
    'alb=mix(alb,uC3*1.1+vec3(0.12,0.04,0.0),smoothstep(0.22,0.06,d)*(0.65+0.35*sin(d*70.0-uT*0.6)));spec=0.04;}',
    'else if(uB<4.5){float h=fbm(s*2.3);float du=0.5+0.5*sin(sp.x*42.0+sp.z*27.0+h*14.0);float ca=pow(1.0-abs(snoise(s*5.0)),10.0);',
    'alb=mix(uC1,uC2,clamp(smoothstep(-0.2,0.5,h)+du*0.12,0.0,1.0));alb=mix(alb,uC3,ca*0.85);spec=0.04;cl=smoothstep(0.4,0.9,fbm3(sp*2.0+uT*0.005))*0.25;cc=vec3(1.0,0.9,0.8);}',
    'else if(uB<5.5){vec3 q=s*2.0;vec3 o=vec3(fbm3(q),fbm3(q+5.2),fbm3(q+1.3));float h=fbm(q+o*1.8);',
    'alb=mix(uC1,uC2,smoothstep(-0.3,0.45,h));ea=uC3*smoothstep(0.5,0.78,h)*0.3;en=uC3*smoothstep(0.3,0.6,h)*0.9;spec=0.3;cl=smoothstep(0.2,0.8,fbm3(sp*2.2+uT*0.008))*0.4;cc=vec3(0.75,1.0,0.6);}',
    'else if(uB<6.5){vec3 v=vor(s*3.2);float edge=1.0-smoothstep(0.0,0.07,v.y-v.x);alb=mix(uC1,uC2,v.z);',
    'alb+=0.22*cos(6.283*(vec3(0.0,0.33,0.67)+dot(n,uL)*1.3+v.z));ea=uC3*edge*0.85;spec=0.95;}',
    'else if(uB<7.5){float h=fbm(s*2.2);alb=mix(uC1*0.6,uC2,smoothstep(-0.4,0.5,h));spec=0.8;float lat=sp.y;',
    'vec3 sw=rotY(sp,lat*3.0+uT*0.02);cl=smoothstep(-0.05,0.5,fbm(sw*2.4+vec3(uSeed)))*0.95;cc=uC3;',
    'float fl=step(0.987,fract(sin(dot(floor(sp*7.0+uSeed),vec3(12.9,78.2,37.7))+floor(uT*4.0))*43758.5));en=vec3(0.75,0.88,1.0)*fl*cl*1.4;}',
    'else if(uB<8.5){float lon=atan(sp.z,sp.x);float la=asin(clamp(sp.y,-1.0,1.0));vec2 gg=vec2(lon,la)*7.6;',
    'float ln=max(smoothstep(0.9,1.0,fract(gg.x)),smoothstep(0.9,1.0,fract(gg.y)));float h=fbm3(s*3.0);',
    'alb=mix(uC1*0.55,uC1*1.2,smoothstep(-0.4,0.6,h))*(1.0-ln*0.4);ea=uC2*ln*0.55*(0.6+0.4*sin(uT*1.6+gg.x));en=uC3*step(0.62,snoise(s*26.0))*0.9;spec=0.7;}',
    'else{float h=fbm3(s*3.0);vec3 v=vor(s*4.0);float cr=smoothstep(0.32,0.12,v.x);float rim=smoothstep(0.3,0.36,v.x)*smoothstep(0.42,0.36,v.x);',
    'alb=mix(uC1,uC2,h*0.5+0.5)*(1.0-0.35*cr+0.25*rim);spec=0.02;}}',
    'void main(){vec2 p=vU;float r=length(p);vec3 L=normalize(uL);vec3 col=vec3(0.0);float a=0.0;float zs=-9.0;',
    'if(r<1.0){vec3 n=vec3(p,sqrt(1.0-r*r));zs=n.z;vec3 sp=rotY(rotZ(n,uTilt),uT*uSpin);vec3 alb,ea,en,cc;float spec,cl;surf(sp,n,alb,ea,en,spec,cl,cc);',
    'float nl=dot(n,L);float day=smoothstep(-0.1,0.3,nl);vec3 lit=alb*(0.03+1.1*max(nl,0.0));vec3 H=normalize(L+vec3(0.0,0.0,1.0));',
    'lit+=spec*pow(max(dot(n,H),0.0),46.0)*day*vec3(1.0,0.96,0.88)*0.75;lit=mix(lit,cc*(0.04+1.05*max(nl,0.0)),cl);',
    'lit+=ea*(1.0-cl*0.5)+en*(1.0-day)*(1.0-cl*0.8);float fr=pow(1.0-n.z,2.4);lit+=uAtm*fr*(0.1+0.9*smoothstep(-0.25,0.6,nl))*0.85;',
    'lit=mix(lit,lit*0.35+uScan.rgb*(0.25+0.75*day),uScan.a);lit+=uAtm*0.12*uHi;',
    'float e=smoothstep(1.0,1.0-2.0/uPx,r);col=lit*e;a=e;}',
    'if(r>=0.97){float hd=max(r-1.0,0.0);vec2 pd=p/max(r,0.001);float li=smoothstep(-0.45,0.7,dot(vec3(pd,0.0),L));',
    'float g=exp(-hd*(7.0-uHi*2.5))*(0.15+0.85*li)*0.75*(1.0-smoothstep(0.0,0.49,hd));col+=uAtm*g*(1.0-a);a=a+g*0.8*(1.0-a);}',
    'if(uRing>0.5){vec3 rn=normalize(uRN);float zr=-(p.x*rn.x+p.y*rn.y)/rn.z;vec3 q=vec3(p,zr);float rr=length(q);',
    'if(rr>1.35&&rr<2.35&&(r>=1.0||zr>zs)){float bd=0.55+0.45*sin(rr*36.0+snoise(vec3(rr*8.0,uSeed,0.0))*2.2);',
    'float ra=smoothstep(1.35,1.45,rr)*smoothstep(2.35,2.22,rr)*bd*0.8*smoothstep(0.015,0.05,abs(rr-1.86));',
    'float t=-dot(q,L);float sh=(t>0.0&&length(q+t*L)<1.0)?0.12:1.0;vec3 rc=mix(uC2,uC3,bd)*(0.25+0.85*abs(dot(rn,L)))*sh;',
    'col=rc*ra+col*(1.0-ra);a=ra+a*(1.0-ra);}}',
    'gl_FragColor=vec4(col,a);}'
  ].join('\n');
  function jrGLInit(cv) {
    var gl = null;
    try { gl = cv.getContext('webgl', { alpha: false, antialias: true, preserveDrawingBuffer: true, premultipliedAlpha: true }) || cv.getContext('experimental-webgl', { preserveDrawingBuffer: true }); } catch (e) { gl = null; }
    if (!gl || window.__jrNoGL) return null;
    var mk = function (vs, fs) {
      var sh = function (t, s) { var o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
      var p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.bindAttribLocation(p, 0, 'aP'); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      var u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (var i = 0; i < n; i++) { var inf = gl.getActiveUniform(p, i), nm = inf.name.replace(/\[0\]$/, ''); u[nm] = gl.getUniformLocation(p, nm); }
      return { p: p, u: u };
    };
    try {
      var G = { gl: gl, bg: mk(JR_VS_FULL, JR_FS_BG), sun: mk(JR_VS_QUAD, JR_FS_SUN), pl: mk(JR_VS_QUAD, JR_FS_PLANET) };
      G.buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, G.buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      return G;
    } catch (e) { if (window.console) console.warn('J.U.R.I.S. WebGL off:', e && e.message); return null; }
  }
  function jrGLDraw(now) {
    var G = jr.G, gl = G.gl, D = jr.gdpr, W = jr.cv.width, H = jr.cv.height, t = now / 1000, k = jr.cam.k;
    gl.viewport(0, 0, W, H); gl.disable(gl.BLEND); gl.useProgram(G.bg.p);
    var u = G.bg.u, sysv = [], sysc = [];
    jr.sys.slice(0, 8).forEach(function (S) { sysv.push(S.x, S.y, S.R, 0); sysc.push(S.col[0], S.col[1], S.col[2]); });
    while (sysv.length < 32) sysv.push(0, 0, 1, 0); while (sysc.length < 24) sysc.push(0, 0, 0);
    gl.uniform2f(u.uR, W, H); gl.uniform2f(u.uCam, jr.cam.x, jr.cam.y); gl.uniform1f(u.uK, k * D); gl.uniform1f(u.uT, t);
    gl.uniform4fv(u.uSys, sysv); gl.uniform3fv(u.uSc, sysc); gl.uniform1f(u.uN, Math.min(8, jr.sys.length));
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    var vis = function (x, y, R) { return x + R > -40 && x - R < jr.w + 40 && y + R > -40 && y - R < jr.h + 40; };
    // suns (J.U.R.I.S. core + each module)
    gl.useProgram(G.sun.p); u = G.sun.u; gl.uniform2f(u.uR, W, H); gl.uniform1f(u.uT, t);
    var drawSun = function (o, col, seed, pulse) {
      var s = jrW2S(o.x, o.y), rp = o.r * k; if (!vis(s.x, s.y, rp * 3.2) || rp < 0.6) return;
      gl.uniform2f(u.uC, s.x * D, s.y * D); gl.uniform1f(u.uS, Math.max(1.2, rp) * D); gl.uniform1f(u.uE, 3.2); gl.uniform3f(u.uCol, col[0], col[1], col[2]);
      gl.uniform1f(u.uPx, Math.max(1, rp * D)); gl.uniform1f(u.uSeed, seed); gl.uniform1f(u.uPulse, pulse); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
    drawSun(jr.core, [0.45, 0.9, 1.0], 0.3, Math.min(1, jr.speak));
    jr.sys.forEach(function (S) { drawSun(S, S.col, S.seed, jr.mod === S ? 0.35 : 0); });
    // planets and moons
    gl.useProgram(G.pl.p); u = G.pl.u; gl.uniform2f(u.uR, W, H); gl.uniform1f(u.uT, jrReduced() ? 0 : t);
    var drawPl = function (o, x, y, sun, hi, scan) {
      var L = o.look, s = jrW2S(x, y), rp = o.r * k, E = L.ring ? 2.45 : 1.5; if (!vis(s.x, s.y, rp * E) || rp < 0.5) return;
      var ls = jrW2S(sun.x, sun.y), dx = ls.x - s.x, dy = -(ls.y - s.y), dl = Math.hypot(dx, dy) || 1;
      gl.uniform2f(u.uC, s.x * D, s.y * D); gl.uniform1f(u.uS, Math.max(1, rp) * D); gl.uniform1f(u.uE, E);
      gl.uniform3fv(u.uC1, L.c1); gl.uniform3fv(u.uC2, L.c2); gl.uniform3fv(u.uC3, L.c3); gl.uniform3fv(u.uAtm, L.atm);
      gl.uniform3f(u.uL, dx / dl, dy / dl, 0.55); gl.uniform3fv(u.uRN, L.rn); gl.uniform1f(u.uB, JR_BIOMES.indexOf(L.biome)); gl.uniform1f(u.uSeed, L.seed);
      gl.uniform1f(u.uSpin, L.spin); gl.uniform1f(u.uRing, L.ring ? 1 : 0); gl.uniform1f(u.uPx, Math.max(1, rp * D)); gl.uniform1f(u.uHi, hi); gl.uniform1f(u.uTilt, L.tilt);
      gl.uniform4f(u.uScan, scan[0], scan[1], scan[2], scan[3]); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
    jr.planets.forEach(function (p) { drawPl(p, p.x, p.y, p.sys, jr.hover === p || jr.focus === p ? 1 : 0, jrScanCol(p)); });
    jr.moons.forEach(function (mo) { var q = jrMoonPos(mo, now); mo.x = q.x; mo.y = q.y; drawPl(mo, q.x, q.y, mo.p.sys, jr.hover === mo ? 1 : 0, [0, 0, 0, 0]); });
  }
  function jrScanCol(p) {
    if (!jr.scan) return [0, 0, 0, 0];
    var cs = []; Object.keys(p.A.topics).forEach(function (tk) { cs = cs.concat(jr.ix.topics[tk].cards); });
    var tested = cs.filter(function (e) { return state.perf.c[e.id] || state.progress[e.id]; }), w = tested.reduce(function (s, e) { return s + cardWeakness(e); }, 0) / Math.max(1, tested.length);
    var c = !tested.length ? [0.55, 0.6, 0.68] : w > 1.6 ? [1, 0.3, 0.42] : w > 0.6 ? [1, 0.69, 0.18] : [0.36, 1, 0.62];
    return [c[0], c[1], c[2], 0.7];
  }

  /* ---- the overlay: hyperlanes, ships, labels, the core's HUD ---- */
  function jrBodies(now) { var b = [jr.core].concat(jr.sys, jr.planets, jr.moons); return b; }
  function jrLanePt(L, t) { // a gentle curve between two bodies
    var a = L.a, b = L.b, mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, dx = b.x - a.x, dy = b.y - a.y, c = L.kind === 'syn' ? 0.22 : 0.08;
    var cx = mx - dy * c, cy = my + dx * c, u = 1 - t;
    return { x: u * u * a.x + 2 * u * t * cx + t * t * b.x, y: u * u * a.y + 2 * u * t * cy + t * t * b.y };
  }
  function jrOverDraw(now) {
    var g = jr.og, k = jr.cam.k, D = jr.dpr;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, jr.ov.width, jr.ov.height); g.setTransform(D, 0, 0, D, 0, 0);
    if (!jr.G) jrFallbackDraw(g, now);
    // everything behind the bodies: orbits, lanes, ships (clipped so the planets cover them)
    g.save(); g.beginPath(); g.rect(0, 0, jr.w, jr.h);
    jrBodies(now).forEach(function (o) { var s = jrW2S(o.x, o.y), r = o.r * k * (o.kind === 'sun' || o.kind === 'core' ? 1 : 0.98); if (r > 1.5) { g.moveTo(s.x + r, s.y); g.arc(s.x, s.y, r, 0, 6.283, true); } });
    g.clip('evenodd');
    jr.sys.forEach(function (S) { var c = jrW2S(S.x, S.y); g.strokeStyle = jrRgb(S.col, jr.mod === S ? 0.22 : 0.1); g.lineWidth = 1; g.setLineDash([2, 6]); S.orbits.forEach(function (R) { g.beginPath(); g.ellipse(c.x, c.y, R * k, R * k * 0.86, 0, 0, 6.283); g.stroke(); }); });
    g.setLineDash([]);
    jr.lanes.forEach(function (L) {
      var a = jrW2S(L.a.x, L.a.y), b = jrW2S(L.b.x, L.b.y); if (Math.max(a.x, b.x) < -50 || Math.min(a.x, b.x) > jr.w + 50 || Math.max(a.y, b.y) < -50 || Math.min(a.y, b.y) > jr.h + 50) return;
      var on = jr.focus && (L.a === jr.focus || L.b === jr.focus), al = L.kind === 'core' ? 0.32 : L.kind === 'syn' ? (on ? 0.6 : 0.22) : 0.16;
      g.strokeStyle = jrRgb(L.col, al); g.lineWidth = L.w * (on ? 1.6 : 1); if (L.kind === 'syn') g.setLineDash([5, 7]);
      g.beginPath(); for (var i = 0; i <= 16; i++) { var p = jrW2S.apply(null, (function (q) { return [q.x, q.y]; })(jrLanePt(L, i / 16))); if (i) g.lineTo(p.x, p.y); else g.moveTo(p.x, p.y); } g.stroke(); g.setLineDash([]);
    });
    jr.ships.forEach(function (s) {
      var L = s.lane, head = s.dir > 0 ? s.t : 1 - s.t, hp = jrLanePt(L, head), h = jrW2S(hp.x, hp.y);
      if (h.x < -20 || h.x > jr.w + 20 || h.y < -20 || h.y > jr.h + 20) return;
      var col = L.kind === 'syn' ? [1, 0.8, 0.45] : [0.75, 0.97, 1], n = 7;
      for (var i = 1; i <= n; i++) { var tt = head - s.dir * i * 0.012; if (tt < 0 || tt > 1) break; var q = jrLanePt(L, tt), p = jrW2S(q.x, q.y); g.fillStyle = jrRgb(col, (1 - i / n) * 0.55); g.beginPath(); g.arc(p.x, p.y, (s.big ? 2.2 : 1.4) * (1 - i / n * 0.6), 0, 6.283); g.fill(); }
      var gl = g.createRadialGradient(h.x, h.y, 0, h.x, h.y, s.big ? 9 : 6); gl.addColorStop(0, jrRgb([1, 1, 1], 0.95)); gl.addColorStop(0.3, jrRgb(col, 0.7)); gl.addColorStop(1, jrRgb(col, 0));
      g.fillStyle = gl; g.beginPath(); g.arc(h.x, h.y, s.big ? 9 : 6, 0, 6.283); g.fill();
    });
    g.restore();
    jrCoreHUD(g, now);
    // labels
    g.textAlign = 'center'; g.textBaseline = 'top';
    jr.sys.forEach(function (S) { var s = jrW2S(S.x, S.y), r = Math.max(6, S.r * k); g.font = '700 ' + Math.round(Math.max(13, Math.min(22, 12 + k * 14))) + 'px ui-monospace, Menlo, monospace'; g.fillStyle = jrRgb(S.col, 0.95); g.shadowColor = jrRgb(S.col, 0.8); g.shadowBlur = 10; g.fillText(S.label.toUpperCase(), s.x, s.y + r + 10); g.shadowBlur = 0; g.font = '11px ui-monospace, Menlo, monospace'; g.fillStyle = 'rgba(170,200,220,.8)'; g.fillText(plural(S.areas.length, 'planet') + ' · ' + plural(S.n, 'card'), s.x, s.y + r + 34); });
    // labels never pile up: system names first, then the planet under the pointer, then bigger planets; one that would overlap is left out
    var boxes = [], free = function (x, y, w, h) { for (var i = 0; i < boxes.length; i++) { var b = boxes[i]; if (x < b[0] + b[2] && x + w > b[0] && y < b[1] + b[3] && y + h > b[1]) return false; } boxes.push([x, y, w, h]); return true; };
    jr.sys.forEach(function (S) { var s = jrW2S(S.x, S.y), r = Math.max(6, S.r * k); boxes.push([s.x - 90, s.y + r + 8, 180, 40]); });
    jr.planets.slice().sort(function (a, b) { var ha = (jr.hover === a || jr.focus === a) ? 1 : 0, hb = (jr.hover === b || jr.focus === b) ? 1 : 0; return hb - ha || b.r - a.r; }).forEach(function (p) {
      var s = jrW2S(p.x, p.y), r = p.r * k, hot = jr.hover === p || jr.focus === p;
      if (!hot && (r < 7 || (jr.focus && jr.focus !== p && r > 60))) return;
      if (s.x < -100 || s.x > jr.w + 100 || s.y < -60 || s.y > jr.h + 60) return;
      var y = s.y + r * (p.look.ring ? 1.05 : 1) + 8;
      g.font = '11.5px system-ui, -apple-system, "Segoe UI", sans-serif'; var lw = Math.max(g.measureText(p.A.name + ' · ' + p.A.n).width, p.look.name.length * 8) + 8;
      if (!free(s.x - lw / 2, y - 2, lw, 34) && !hot) return;
      g.font = '700 ' + (hot ? 14 : 12.5) + 'px system-ui, -apple-system, "Segoe UI", sans-serif'; g.fillStyle = hot ? '#ffffff' : 'rgba(235,248,255,.92)'; g.shadowColor = 'rgba(0,0,0,.9)'; g.shadowBlur = 6;
      g.fillText(p.look.name, s.x, y); g.font = '11.5px system-ui, -apple-system, "Segoe UI", sans-serif'; g.fillStyle = jrRgb(p.sys.col, 0.95); g.fillText(p.A.name + ' · ' + p.A.n, s.x, y + 17); g.shadowBlur = 0;
    });
    if (jr.focus) {
      var F = jr.focus, fs = jrW2S(F.x, F.y), fr = F.r * k * 1.28 + 10, a0 = now / 4000;
      g.strokeStyle = jrRgb(F.sys.col, 0.75); g.lineWidth = 1.5;
      for (var i = 0; i < 4; i++) { g.beginPath(); g.arc(fs.x, fs.y, fr, a0 + i * 1.571, a0 + i * 1.571 + 0.5); g.stroke(); }
      jr.moons.forEach(function (mo) { var s = jrW2S(mo.x, mo.y), r = mo.r * k; if (r < 2) return; g.font = (jr.hover === mo ? '700 ' : '') + '11px system-ui, sans-serif'; g.fillStyle = jr.hover === mo ? '#fff' : 'rgba(200,220,235,.85)'; g.shadowColor = 'rgba(0,0,0,.9)'; g.shadowBlur = 5; g.fillText(jrTopicShort(mo.T).slice(0, 30), s.x, s.y + r + 4); g.shadowBlur = 0; });
    }
  }
  function jrCoreHUD(g, now) {
    var c = jrW2S(0, 0), R = jr.core.r * jr.cam.k; if (R < 3 || c.x < -400 || c.x > jr.w + 400 || c.y < -400 || c.y > jr.h + 400) return;
    var t = now / 1000, sp = Math.min(1, jr.speak);
    g.save(); g.translate(c.x, c.y);
    for (var i = 0; i < 3; i++) { var rr = R * (1.55 + i * 0.32), a = t * (0.05 + i * 0.03) * (i % 2 ? -1 : 1); g.strokeStyle = 'rgba(127,243,255,' + (0.35 - i * 0.08 + sp * 0.3) + ')'; g.lineWidth = 2 - i * 0.5;
      for (var s = 0; s < 6 + i * 3; s++) { var a0 = a + s / (6 + i * 3) * 6.283; g.beginPath(); g.arc(0, 0, rr, a0, a0 + 0.55 - i * 0.12); g.stroke(); } }
    var bl = jr.eye.blink > now ? 0.15 : 1, ex = jr.eye.x * R * 0.22, ey = jr.eye.y * R * 0.22;
    g.fillStyle = 'rgba(2,10,20,.55)'; g.beginPath(); g.ellipse(ex, ey, R * 0.34, R * 0.34 * bl, 0, 0, 6.283); g.fill();
    var pg = g.createRadialGradient(ex, ey, 0, ex, ey, R * 0.3); pg.addColorStop(0, 'rgba(255,255,255,.95)'); pg.addColorStop(0.35, 'rgba(127,243,255,.9)'); pg.addColorStop(1, 'rgba(54,224,255,0)');
    g.fillStyle = pg; g.beginPath(); g.ellipse(ex, ey, R * (0.2 + sp * 0.06), R * (0.2 + sp * 0.06) * bl, 0, 0, 6.283); g.fill();
    g.restore();
    if (Math.random() < 0.003) jr.eye.blink = now + 140;
    g.textAlign = 'center'; g.textBaseline = 'top'; g.font = '700 ' + Math.round(Math.max(12, Math.min(20, R * 0.2))) + 'px ui-monospace, Menlo, monospace';
    g.fillStyle = '#bff6ff'; g.shadowColor = 'rgba(54,224,255,.9)'; g.shadowBlur = 12; g.fillText('J . U . R . I . S .', c.x, c.y + R * 2.35 + 6); g.shadowBlur = 0;
  }
  var jrFbStars = null;
  function jrFallbackDraw(g, now) { // no WebGL: a simpler painted galaxy so the hub still works
    g.fillStyle = '#020812'; g.fillRect(0, 0, jr.w, jr.h);
    if (!jrFbStars) { var r = jrRnd(5); jrFbStars = []; for (var i = 0; i < 420; i++) jrFbStars.push([r(), r(), r()]); }
    jrFbStars.forEach(function (s) { g.fillStyle = 'rgba(220,240,255,' + (0.25 + s[2] * 0.6) + ')'; g.fillRect((s[0] * jr.w - jr.cam.x * 0.05 * s[2]) % jr.w, (s[1] * jr.h - jr.cam.y * 0.05 * s[2]) % jr.h, 1 + s[2], 1 + s[2]); });
    var body = function (o, col, glow, look) {
      var s = jrW2S(o.x, o.y), r = Math.max(1.5, o.r * jr.cam.k), gr = g.createRadialGradient(s.x - r * 0.35, s.y - r * 0.35, r * 0.1, s.x, s.y, r);
      if (look) { gr.addColorStop(0, jrRgb(look.c3)); gr.addColorStop(0.5, jrRgb(look.c2)); gr.addColorStop(1, jrRgb(look.c1, 1)); } else { gr.addColorStop(0, '#fff'); gr.addColorStop(0.6, jrRgb(col)); gr.addColorStop(1, jrRgb(col, 0.9)); }
      if (glow) { var hg = g.createRadialGradient(s.x, s.y, r, s.x, s.y, r * 2.6); hg.addColorStop(0, jrRgb(col, 0.45)); hg.addColorStop(1, jrRgb(col, 0)); g.fillStyle = hg; g.beginPath(); g.arc(s.x, s.y, r * 2.6, 0, 6.283); g.fill(); }
      g.fillStyle = gr; g.beginPath(); g.arc(s.x, s.y, r, 0, 6.283); g.fill();
    };
    body(jr.core, [0.45, 0.9, 1], true); jr.sys.forEach(function (S) { body(S, S.col, true); });
    jr.planets.forEach(function (p) { body(p, p.look.atm, false, p.look); }); jr.moons.forEach(function (m) { var q = jrMoonPos(m, now); m.x = q.x; m.y = q.y; body(m, m.look.atm, false, m.look); });
  }
  // A still of the whole scene for the glitch / shatter transitions.
  function jrSnap() {
    var c = document.createElement('canvas'); c.width = jr.fxc.width; c.height = jr.fxc.height;
    var x = c.getContext('2d'); try { x.drawImage(jr.cv, 0, 0, c.width, c.height); } catch (e) { /* ignore */ } x.drawImage(jr.ov, 0, 0, c.width, c.height); return c;
  }

  /* ---- motion: planets only move when you throw them, then spring home and stop dead ---- */
  function jrWake() { jr.moving = true; }
  function jrImpulse(wx, wy, power) { jrWake(); jr.planets.forEach(function (p) { var dx = p.x - wx, dy = p.y - wy, d = Math.sqrt(dx * dx + dy * dy) + 60; if (d > 2600) return; p.vx += dx / d * power * 260 / d * 3; p.vy += dy / d * power * 260 / d * 3; }); }
  function jrPhys(dt) {
    var at = jr.attract, now = performance.now(); if (at && now > at.until) jr.attract = at = null;
    if (!jr.moving && !at) return;
    var any = false;
    jr.planets.forEach(function (p) {
      if (jr.drag && jr.drag.p === p) { any = true; return; }
      if (at) { var dx = at.x - p.x, dy = at.y - p.y, d = Math.sqrt(dx * dx + dy * dy) + 1; p.vx += (dx / d * at.pull + (-dy / d) * at.swirl) * 1.5; p.vy += (dy / d * at.pull + (dx / d) * at.swirl) * 1.5; }
      p.vx += -p.ox * 0.045 * dt; p.vy += -p.oy * 0.045 * dt; p.vx *= Math.pow(0.84, dt); p.vy *= Math.pow(0.84, dt);
      p.ox += p.vx * dt; p.oy += p.vy * dt;
      if (Math.abs(p.ox) + Math.abs(p.oy) < 0.08 && Math.abs(p.vx) + Math.abs(p.vy) < 0.08) { p.ox = p.oy = p.vx = p.vy = 0; } else any = true;
      p.x = p.bx + p.ox; p.y = p.by + p.oy;
    });
    jr.moving = any || !!at;
  }
  function jrFrame(now) {
    if (!jr.open) return;
    var dt = Math.min(2.5, (now - (jr.last || now)) / 16.7); jr.last = now;
    // a slow graphics chip draws the 3D at a lower resolution rather than stutter (only ever steps down, so it can't flicker)
    if (jr.G && jr.last) { var ms = Math.min(1000, now - (jr.lastT || now)); jr.ft = jr.ft == null ? ms : jr.ft * 0.9 + ms * 0.1; if (++jr.fn % 10 === 0 && jr.ft > 42 && (jr.gq || 1) > 0.4) { jr.gq = Math.max(0.4, (jr.gq || 1) * 0.72); jrResize(); } }
    jr.lastT = now;
    var c = jr.cam, to = jr.to, f = 1 - Math.pow(0.9, dt);
    c.x += (to.x - c.x) * f; c.y += (to.y - c.y) * f; c.k *= Math.pow(to.k / c.k, f);
    if (Math.abs(to.k - c.k) < 1e-4 * to.k && Math.abs(to.x - c.x) < 0.05 && Math.abs(to.y - c.y) < 0.05) { c.x = to.x; c.y = to.y; c.k = to.k; }
    jrPhys(dt);
    if (!jrReduced()) jr.ships.forEach(function (s) { s.t += s.sp * dt; if (s.t > 1) { s.t = 0; s.dir = Math.random() < 0.5 ? 1 : -1; } });
    jr.speak = Math.max(0, jr.speak - 0.01 * dt);
    if (jr.G) jrGLDraw(now);
    jrOverDraw(now);
    if (now - jr.idleAt > 16000 && now > jr.whisperAt) jrWhisper();
    jr.raf = requestAnimationFrame(jrFrame);
  }

  /* ---- the voice in the machine ---- */
  function jrSay(text, cls, action) {
    var log = $('#jrLog'); if (!log) return;
    var line = document.createElement('div'); line.className = 'jr-line' + (cls ? ' ' + cls : '');
    log.appendChild(line); jr.speak = 1;
    while (log.children.length > 4) log.removeChild(log.firstChild);
    var i = 0, full = '› ' + text;
    (function type() { if (!line.isConnected) return; line.textContent = full.slice(0, i += 2); if (i < full.length) setTimeout(type, 14); else if (action) { var b = document.createElement('button'); b.type = 'button'; b.className = 'jr-act'; b.textContent = action.label; b.addEventListener('click', action.go); line.appendChild(b); } })();
    if (jr.voice && jr.tts && !cls) jr.tts.speak(text, { voice: 'glassy' }).catch(function () {});
  }
  function jrWhisper() {
    jr.whisperAt = performance.now() + 20000 + Math.random() * 15000;
    var ents = state.entries; if (!ents.length) return;
    var roll = Math.random();
    if (roll < 0.4) {
      var w = jrWeakTopics()[0];
      if (w) { var P = jr.pmap[jr.ix.topics[w.key].a]; return jrSay('Sensors show "' + w.name + '" running weakest' + (P ? ', on ' + P.look.name : '') + '. Want to go in?', '', { label: 'Take me there', go: function () { jrGoTopic(w.key, null); } }); }
    }
    if (roll < 0.7) {
      var never = ents.filter(function (e) { return !state.perf.c[e.id] && !state.progress[e.id]; });
      if (never.length) { var e1 = never[(Math.random() * never.length) | 0]; return jrSay(plural(never.length, 'card') + ' have never been tested. One of them: ' + e1.name + '.', '', { label: 'Show me', go: function () { jrGoCard(e1, null); } }); }
    }
    var e2 = ents[(Math.random() * ents.length) | 0];
    jrSay('Random recall: ' + e2.name + '. Do you remember it?', '', { label: 'Test me', go: function () { jr.quiz = true; jrGoCard(e2, null); } });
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
      var node = jr.hover && jr.hover.p; if (node) { node.vx += dir * 40; node.vy -= 20; jrWake(); }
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
      var src = jrSnap(), sw = false;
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
      var src = jrSnap();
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

  /* ---- planet names from Claude (fiction only; stored so they stay the same) ---- */
  var JR_NAMES_KEY = 'lawRevisionApp.v1.jrplanets', JR_BRIEF_KEY = 'lawRevisionApp.v1.jrbriefs';
  function jrCloud() { return store.mode === 'cloud' && claudeCaps.db; }
  function jrNamesClean(o) {
    if (!o || typeof o.key !== 'string') return null;
    var name = String(o.name || '').replace(/[^A-Za-z' \-]/g, '').trim();
    if (!/^[A-Za-z][A-Za-z' \-]{1,20}$/.test(name)) return null;
    var cols = Array.isArray(o.colours) ? o.colours.filter(function (c) { return /^#[0-9a-f]{6}$/i.test(c); }).slice(0, 3) : [];
    return { key: o.key.slice(0, 200), name: name, vibe: String(o.vibe || '').replace(/\s+/g, ' ').trim().slice(0, 70), biome: JR_BIOMES.indexOf(o.biome) !== -1 ? o.biome : '', colours: cols.length === 3 ? cols : null, ring: o.ring === true };
  }
  function jrNamesLoad() {
    var got = function (list) { (list || []).map(jrNamesClean).filter(Boolean).forEach(function (o) { jr.names[o.key] = o; }); };
    var p = jrCloud() ? claudeCaps.db.collection('jrmeta').doc('planets').get().then(function (d) { got(d.exists && d.data().list); }, function () {}) :
      Promise.resolve(got((function () { try { return JSON.parse(localStorage.getItem(JR_NAMES_KEY) || '[]'); } catch (e) { return []; } })()));
    return p.then(function () { jrRelook(); jrNamesAsk(); });
  }
  function jrRelook() { if (!jr.planets.length) return; var used = {}; jr.planets.forEach(function (p) { var L = jrLook(p.A), b = L.name; if (used[b]) L.name = b + ' ' + ['II', 'III', 'IV', 'V', 'VI', 'VII'][Math.min(5, used[b] - 1)]; used[b] = (used[b] || 0) + 1; p.look = L; }); }
  function jrNamesAsk() {
    var need = Object.keys(jr.ix.areas).filter(function (k) { return !jr.names[k]; });
    if (!need.length || jr.namesAsked || !claudeCaps.sample) return;
    jr.namesAsked = true;
    var list = need.slice(0, 60).map(function (k) { var A = jr.ix.areas[k]; return k + ' — ' + MODULE_LABEL[A.m] + ' · ' + A.name + ' (topics: ' + Object.keys(A.topics).map(function (t) { return jr.ix.topics[t].name; }).slice(0, 6).join('; ') + ')'; });
    var taken = Object.keys(jr.names).map(function (k) { return jr.names[k].name; });
    var prompt = 'JURIS PLANET NAMES\nA law revision app shows each area of law as a planet in a sci-fi galaxy. Invent a planet for each area below.\n' +
      'Rules: name = 1-2 words, max 18 characters, fictional and evocative, clearly inspired by that area\'s legal theme (e.g. theft → Kleptara, negligence → Breachmoor). ' +
      'Never a real planet, moon or star, a brand, or a name from an existing film, game or book. vibe = an atmospheric tagline, max 9 words, mood only, no legal statements. ' +
      'biome = one of terran, lava, ice, gas, desert, toxic, crystal, storm, machine, rock, chosen to suit the mood. colours = 3 hex colours suiting that biome (dark base, main, accent). ' +
      'ring = true for at most a quarter of the planets. Every name different' + (taken.length ? ', and not any of: ' + taken.join(', ') : '') + '.\n' +
      'Return JSON only: {"planets":[{"key":"<key exactly as given>","name":"","vibe":"","biome":"","colours":["#000000","#000000","#000000"],"ring":false}]}\n\nAREAS:\n' + list.join('\n');
    claudeCaps.sample.json(prompt, { modelTier: 'quick', cache: false }).then(function (r) {
      var add = (r && Array.isArray(r.planets) ? r.planets : []).map(jrNamesClean).filter(function (o) { return o && jr.ix.areas[o.key]; });
      if (!add.length) return;
      add.forEach(function (o) { jr.names[o.key] = o; });
      var all = Object.keys(jr.names).map(function (k) { return jr.names[k]; });
      if (jrCloud()) claudeCaps.db.collection('jrmeta').doc('planets').set({ list: all, at: new Date().toISOString() }).then(null, function () {});
      else try { localStorage.setItem(JR_NAMES_KEY, JSON.stringify(all)); } catch (e) { /* full */ }
      jrRelook(); if (jr.open) { jrSay('Star charts updated: ' + plural(add.length, 'planet') + ' named.', 'sys'); jrRefreshPanel(); }
    }, function () { /* keeps the built-in names */ });
  }

  /* ---- INTEL BRIEFINGS: the card, condensed (from the card only) and checked ---- */
  function jrSig(e) { return (jrHash([e.name, e.citation, e.ratio, e.facts, e.strategy].join('|')) >>> 0).toString(36); }
  function jrDocId(id) { return String(id).replace(/[^A-Za-z0-9_\-]/g, '-').slice(0, 120); }
  function jrSentences(t) { return String(t || '').replace(/\r/g, '').split(/\n+/).map(function (l) { return l.replace(/^\s*(?:[•\-–*]|\d+[.)])\s*/, '').trim(); }).filter(Boolean).reduce(function (out, l) { return out.concat(l.length > 180 ? l.replace(/([.;])\s+(?=[A-Z(‘'"])/g, '$1\n').split('\n') : [l]); }, []).map(function (s) { return s.trim(); }).filter(Boolean); }
  function jrQuickBrief(e) { // the card's own words, split into bullets (no rewording at all)
    var pts = jrSentences(e.ratio).slice(0, 8).map(function (s) { var m = /^([^:]{2,38}):\s+(.+)$/.exec(s); return m ? { k: m[1], t: m[2] } : { k: '', t: s }; });
    return { kind: 'card', gist: '', points: pts, facts: e.facts || '', exam: e.strategy || '' };
  }
  function jrBriefOf(e) { var b = jr.briefs[e.id]; return b && b.sig === jrSig(e) ? b : null; }
  function jrBriefClean(o, e) {
    if (!o) return null;
    var txt = jrNorm(entryNotes(e)), raw = jrNorm([e.name, e.citation, e.ratio, e.facts, e.strategy].join(' '));
    var trim = function (s, n) { s = String(s || '').replace(/\s+/g, ' ').trim(); var w = s.split(' '); return w.length > n ? w.slice(0, n).join(' ') + '…' : s; };
    var safe = function (s) { // drop a line that names a case or section the card doesn't mention
      var bad = false, m, re = /\b([A-Z][A-Za-z'’&.\-]+(?: [A-Z][A-Za-z'’&.\-]+)*) v\.? [A-Z]/g;
      while ((m = re.exec(s))) if (raw.indexOf(jrNorm(m[1])) === -1) bad = true;
      var rs = /\b(?:s|ss|section|sections|art|article|reg|para)\.? ?(\d+[A-Za-z]?)/gi; while ((m = rs.exec(s))) if (raw.indexOf(m[1].toLowerCase()) === -1) bad = true;
      return bad ? '' : s;
    };
    var pts = (Array.isArray(o.points) ? o.points : []).map(function (p) { return p && { k: trim(p.k, 4).replace(/[:.]$/, ''), t: safe(trim(p.t, 30)) }; }).filter(function (p) { return p && p.t; }).slice(0, 6);
    if (!pts.length || !txt) return null;
    return { id: e.id, sig: jrSig(e), kind: 'ai', gist: safe(trim(o.gist, 22)), points: pts, facts: e.type === 'case' ? safe(trim(o.facts, 30)) : '', exam: safe(trim(o.exam, 30)), checked: false, at: new Date().toISOString() };
  }
  function jrBriefLoad(cards) {
    var want = cards.filter(function (e) { return !(e.id in jr.briefs); });
    if (!want.length) return Promise.resolve();
    want.forEach(function (e) { jr.briefs[e.id] = null; });
    if (!jrCloud()) { try { var all = JSON.parse(localStorage.getItem(JR_BRIEF_KEY) || '{}'); want.forEach(function (e) { if (all[e.id]) jr.briefs[e.id] = all[e.id]; }); } catch (x) { /* ignore */ } return Promise.resolve(); }
    return Promise.all(want.map(function (e) { return claudeCaps.db.collection('jrbrief').doc(jrDocId(e.id)).get().then(function (d) { if (d.exists) { var v = d.data(); if (v && v.id === e.id) jr.briefs[e.id] = v; } }, function () {}); }));
  }
  function jrBriefSave(b) {
    jr.briefs[b.id] = b;
    if (jrCloud()) return claudeCaps.db.collection('jrbrief').doc(jrDocId(b.id)).set(b).then(null, function () {});
    try { var all = JSON.parse(localStorage.getItem(JR_BRIEF_KEY) || '{}'); all[b.id] = b; localStorage.setItem(JR_BRIEF_KEY, JSON.stringify(all)); } catch (x) { /* full */ }
  }
  function jrBriefPrompt(cards) {
    return 'JURIS BRIEFING\nYou turn a law student\'s OWN revision cards into short, clear briefing notes for revision.\n' +
      'HARD RULES: use ONLY what each card says. Never add law, cases, statutes, section numbers, facts, examples or opinions that are not on that card. ' +
      'Never change the meaning, and never make a rule sound wider or narrower than the card does. Keep legal terms, tests, case names and section numbers exactly as written. ' +
      'If the card is unclear, stay close to its wording rather than guessing. British English. Plain, punchy, exam-ready.\n' +
      'For EACH card return:\n- gist: the single most important takeaway, max 16 words.\n' +
      '- points: 2 to 5 bullets that TOGETHER cover every legal point in the card\'s rule / principle / what it says (nothing important left out). Each bullet = {"k": a label of 1-3 words such as Rule, Test, Exception, Defence, Effect, Key fact, Contrast, "t": max 22 words}.\n' +
      '- facts: cases only, what happened, max 22 words; otherwise "".\n- exam: how to use it in an answer, max 22 words, ONLY from the card\'s exam notes; "" if the card has none.\n' +
      'Return JSON only: {"briefs":[{"id":"<card id>","gist":"","points":[{"k":"","t":""}],"facts":"","exam":""}]}\n\nCARDS:\n' +
      cards.map(function (e) { return '[' + e.id + ']\n' + entryNotes(e); }).join('\n\n');
  }
  function jrCheckPrompt(pairs) {
    return 'JURIS BRIEFING CHECK\nYou are a strict checker. Each card below is the ONLY truth. Compare every briefing line with its own card.\n' +
      'A line FAILS if it adds anything that is not on the card (law, case, section, fact, example), changes the meaning, makes the rule wider or narrower, or gets a name or number wrong. ' +
      'Also list any IMPORTANT legal point the card makes that the briefing leaves out. Be calibrated: rewording that keeps the meaning is fine.\n' +
      'Return JSON only: {"fixes":[{"id":"<card id>","line":"gist|p1|p2|p3|p4|p5|p6|facts|exam","fix":"a corrected line the card fully supports, or \\"\\" to delete it","why":"short reason"}],"missing":[{"id":"<card id>","k":"label","t":"the missing point, max 22 words, as the card states it"}]}\n' +
      'Return empty arrays if everything is right.\n\n' +
      pairs.map(function (x) { var b = x.b; return 'CARD [' + x.e.id + ']\n' + entryNotes(x.e) + '\nBRIEFING [' + x.e.id + ']\ngist: ' + b.gist + '\n' + b.points.map(function (p, i) { return 'p' + (i + 1) + ' (' + p.k + '): ' + p.t; }).join('\n') + (b.facts ? '\nfacts: ' + b.facts : '') + (b.exam ? '\nexam: ' + b.exam : ''); }).join('\n\n');
  }
  function jrBriefFetch(e) {
    if (!claudeCaps.sample || jr.briefBusy[e.id] || jrBriefOf(e)) return;
    var T = jr.ix.topics[e.module + '|' + (e.topic || 'General')], sib = T ? T.cards : [e], i = sib.indexOf(e);
    var batch = [e].concat(sib.slice(i + 1).concat(sib.slice(0, Math.max(0, i))).filter(function (o) { return !jrBriefOf(o) && !jr.briefBusy[o.id]; })).slice(0, 6);
    batch.forEach(function (o) { jr.briefBusy[o.id] = true; });
    var done = function () { batch.forEach(function (o) { delete jr.briefBusy[o.id]; }); if (jr.card && batch.indexOf(jr.card) !== -1) jrBriefRender(true); jrPreviewRefresh(); };
    claudeCaps.sample.json(jrBriefPrompt(batch), { modelTier: 'quick', cache: false }).then(function (r) {
      var got = {}; (r && Array.isArray(r.briefs) ? r.briefs : []).forEach(function (o) { var c = batch.filter(function (x) { return o && String(x.id).toLowerCase() === String(o.id).toLowerCase(); })[0]; var b = c && jrBriefClean(o, c); if (b) got[c.id] = { e: c, b: b }; });
      var pairs = Object.keys(got).map(function (k) { return got[k]; }); if (!pairs.length) return done();
      return claudeCaps.sample.json(jrCheckPrompt(pairs), { cache: false }).then(function (ck) {
        (ck && Array.isArray(ck.fixes) ? ck.fixes : []).forEach(function (f) {
          var x = got[(batch.filter(function (o) { return f && String(o.id).toLowerCase() === String(f.id).toLowerCase(); })[0] || {}).id]; if (!x) return;
          var fixed = jrBriefClean({ gist: f.fix, points: [{ k: 'x', t: f.fix }], facts: f.fix, exam: f.fix }, x.e), nt = fixed ? fixed.points[0].t : '';
          var m = /^p(\d)$/.exec(f.line || '');
          if (m) { var j = +m[1] - 1; if (x.b.points[j]) { if (nt) x.b.points[j].t = nt; else x.b.points[j].t = ''; } }
          else if (f.line === 'gist' || f.line === 'facts' || f.line === 'exam') x.b[f.line] = nt;
        });
        (ck && Array.isArray(ck.missing) ? ck.missing : []).forEach(function (mm) {
          var x = got[(batch.filter(function (o) { return mm && String(o.id).toLowerCase() === String(mm.id).toLowerCase(); })[0] || {}).id]; if (!x) return;
          var add = jrBriefClean({ points: [{ k: mm.k || 'Also', t: mm.t }] }, x.e); if (add && x.b.points.length < 7) x.b.points.push(add.points[0]);
        });
        pairs.forEach(function (x) { x.b.points = x.b.points.filter(function (p) { return p.t; }); x.b.checked = true; if (x.b.points.length) jrBriefSave(x.b); });
        done();
      }, function () { pairs.forEach(function (x) { jr.briefs[x.e.id] = x.b; }); done(); }); // unchecked: shown as such, not saved, asked again next time
    }).then(null, done);
  }

  /* ---- going places ---- */
  function jrClear() { $('#jrPanel').hidden = true; jr.card = null; }
  function jrGoHome(pt) {
    jrFx(pt ? pt.x : jr.w / 2, pt ? pt.y : jr.h / 2, function () { jr.view = 'galaxy'; jr.mod = null; jr.focus = null; jr.moons = []; jrClear(); jrFrameAll(); jrCrumbs(); });
  }
  function jrGoSys(S, pt) {
    if (!S) return;
    jrFx(pt ? pt.x : jr.w / 2, pt ? pt.y : jr.h / 2, function () { jr.view = 'sys'; jr.mod = S; jr.focus = null; jr.moons = []; jr.card = null; jrPanelShow(jrSysHTML(S)); jrFrameSys(S); jrCrumbs();
      jrSay(S.label + ' system: ' + plural(S.areas.length, 'planet') + ', ' + plural(S.n, 'card') + '.', 'sys'); });
  }
  function jrGoPlanet(P, pt, topic, fx) {
    if (!P) return;
    var go = function () { jr.view = 'planet'; jr.mod = P.sys; jr.focus = P; jr.card = null; jr.quiz = false; jrMoons(P); jr.filter = ''; jrPanelShow(jrPlanetHTML(P)); jrFramePlanet(P); jrCrumbs();
      var cs = jrPlanetCards(P); jrBriefLoad(cs).then(jrPreviewRefresh);
      if (topic) jrShowTopic(topic);
      jrSay('Arriving at ' + P.look.name + ': ' + P.A.name + ', ' + plural(Object.keys(P.A.topics).length, 'topic') + ', ' + plural(P.A.n, 'card') + '.', 'sys'); };
    if (fx === false || jr.focus === P) go(); else jrFx(pt ? pt.x : jr.w / 2, pt ? pt.y : jr.h / 2, go);
  }
  function jrGoTopic(tk, pt) { var T = jr.ix.topics[tk]; if (!T) return; var P = jr.pmap[T.a]; if (jr.focus === P && jr.view === 'planet') return jrShowTopic(tk); jrGoPlanet(P, pt, tk); }
  function jrGoCard(e, pt) {
    if (!e) return;
    var P = jr.pmap[e.module + '|' + jrArea(e.topic)];
    var go = function () { if (jr.focus !== P) { jr.mod = P.sys; jr.focus = P; jrMoons(P); jrFramePlanet(P); } jr.view = 'card'; jr.card = e; jr.full = false; jrBriefLoad([e]).then(function () { if (jr.card === e) { jrBriefRender(); jrBriefFetch(e); } }); jrBriefRender(); jrCrumbs(); };
    if (P && jr.focus === P) go(); else jrFx(pt ? pt.x : jr.w / 2, pt ? pt.y : jr.h / 2, go);
  }
  function jrPlanetCards(P) { var cs = []; Object.keys(P.A.topics).sort().forEach(function (tk) { cs = cs.concat(jr.ix.topics[tk].cards); }); return cs; }
  function jrShowTopic(tk) {
    var sec = document.querySelector('#jrPanel [data-tsec="' + CSS.escape(tk) + '"]'); if (!sec) return;
    sec.open = true; sec.scrollIntoView({ block: 'start', behavior: jrReduced() ? 'auto' : 'smooth' });
    if (!jrReduced()) sec.animate([{ boxShadow: '0 0 0 2px rgba(127,243,255,.9)' }, { boxShadow: '0 0 0 0 rgba(127,243,255,0)' }], { duration: 1200 });
  }
  function jrCrumbs() {
    var c = $('#jrTrail'); if (!c) return;
    var bits = [['core', 'J.U.R.I.S.']];
    if (jr.mod) bits.push(['m:' + jr.mod.m, jr.mod.label]);
    if (jr.focus) bits.push(['p:' + jr.focus.key, jr.focus.look.name + ' · ' + jr.focus.A.name]);
    if (jr.card) bits.push(['c:' + jr.card.id, jr.card.name]);
    c.innerHTML = bits.map(function (b) { return '<button type="button" class="jr-crumb" data-jrgo="' + esc(b[0]) + '">' + esc(b[1]) + '</button>'; }).join('<span class="jr-sep">›</span>');
  }

  /* ---- the console (right-hand panel) ---- */
  var JR_BIOME_LBL = { terran: 'Ocean world', lava: 'Volcanic world', ice: 'Ice world', gas: 'Gas giant', desert: 'Desert world', toxic: 'Jungle world', crystal: 'Crystal world', storm: 'Storm world', machine: 'Machine world', rock: 'Rocky world' };
  function jrSwatch(L) { return 'background:radial-gradient(circle at 32% 30%,' + jrRgb(L.c3) + ',' + jrRgb(L.c2) + ' 45%,' + jrRgb(L.c1) + ' 100%);box-shadow:0 0 10px ' + jrRgb(L.atm, 0.6); }
  function jrMeter(cards) {
    var tested = cards.filter(function (e) { return state.perf.c[e.id] || state.progress[e.id]; }), w = tested.reduce(function (s, e) { return s + cardWeakness(e); }, 0) / Math.max(1, tested.length);
    var m = !tested.length ? ['Not tested yet', 0.06, '#8aa0b8'] : w > 1.6 ? ['Needs work', 0.3, '#ff4d6d'] : w > 0.6 ? ['Getting there', 0.62, '#ffb02e'] : ['Solid', 0.92, '#5cff9d'];
    return '<div class="jr-meter"><span style="width:' + Math.round(m[1] * 100) + '%;background:' + m[2] + '"></span></div><div class="jr-mlbl" style="color:' + m[2] + '">' + m[0] + (tested.length && tested.length < cards.length ? ' · ' + tested.length + ' of ' + cards.length + ' tested' : '') + '</div>';
  }
  function jrPreview(e) { var b = jrBriefOf(e); if (b && b.gist) return b.gist; var s = jrSentences(e.ratio)[0] || e.facts || ''; return s.length > 120 ? s.slice(0, 117).replace(/\s+\S*$/, '') + '…' : s; }
  function jrIcon(t) { return t === 'case' ? '◆' : t === 'statute' ? '§' : '●'; }
  function jrSysHTML(S) {
    var ps = jr.planets.filter(function (p) { return p.sys === S; });
    return '<div class="jr-p-head"><span class="jr-kicker" style="color:' + jrRgb(S.col) + '">STAR SYSTEM</span><button type="button" class="jr-x" data-jr="close" aria-label="Close">✕</button></div>' +
      '<h3 class="jr-name" id="jrName">' + esc(S.label) + '</h3><div class="jr-where">' + plural(ps.length, 'planet') + ' · ' + plural(S.n, 'card') + '</div>' + jrMeter(state.entries.filter(function (e) { return e.module === S.m; })) +
      '<div class="jr-plist">' + ps.map(function (p) { return '<button type="button" class="jr-pl" data-jrplanet="' + esc(p.key) + '"><i class="jr-sw" style="' + jrSwatch(p.look) + '"></i><span><b>' + esc(p.look.name) + '</b><small>' + esc(p.A.name) + ' · ' + plural(p.A.n, 'card') + '</small></span></button>'; }).join('') + '</div>';
  }
  function jrPlanetHTML(P) {
    var tks = Object.keys(P.A.topics).sort(), one = tks.length === 1;
    return '<div class="jr-p-head"><span class="jr-kicker" style="color:' + jrRgb(P.sys.col) + '">' + esc(JR_BIOME_LBL[P.look.biome] || 'Planet') + ' · ' + esc(P.sys.label) + ' system</span><button type="button" class="jr-x" data-jr="close" aria-label="Close">✕</button></div>' +
      '<div class="jr-phead"><i class="jr-sw jr-sw-lg" style="' + jrSwatch(P.look) + '"></i><div><h3 class="jr-name" id="jrName">' + esc(P.look.name) + '</h3><div class="jr-real">' + esc(P.A.name) + '</div>' + (P.look.vibe ? '<p class="jr-vibe">“' + esc(P.look.vibe) + '”</p>' : '') + '</div></div>' +
      jrMeter(jrPlanetCards(P)) +
      '<div class="jr-ptools"><input class="jr-filt" id="jrFilt" placeholder="Find a principle or case here…" autocomplete="off" aria-label="Find on this planet"><button type="button" class="jr-btn jr-primary" data-jr="ptest">🎯 Test me</button></div>' +
      '<div class="jr-topics">' + tks.map(function (tk) {
        var T = jr.ix.topics[tk];
        return '<details class="jr-tsec" data-tsec="' + esc(tk) + '"' + (one || tks.length <= 3 ? ' open' : '') + '><summary><span class="jr-moonic"></span>' + esc(jrTopicShort(T)) + '<small>' + T.cards.length + '</small></summary><ul>' +
          T.cards.map(function (e) { return '<li><button type="button" class="jr-item" data-jrcard="' + esc(e.id) + '" data-q="' + esc(jrNorm(e.name + ' ' + e.citation + ' ' + e.ratio)) + '"><i class="jr-ti jr-t-' + e.type + '">' + jrIcon(e.type) + '</i><span><b>' + esc(e.name) + '</b><small data-prev="' + esc(e.id) + '">' + esc(jrPreview(e)) + '</small></span></button></li>'; }).join('') + '</ul></details>';
      }).join('') + '</div>';
  }
  function jrPreviewRefresh() { [].forEach.call(document.querySelectorAll('#jrPanel [data-prev]'), function (el) { var e = byId(el.getAttribute('data-prev')); if (e) el.textContent = jrPreview(e); }); }
  function jrFilter(q) {
    var w = jrNorm(q).split(' ').filter(Boolean);
    [].forEach.call(document.querySelectorAll('#jrPanel .jr-tsec'), function (sec) {
      var any = false; [].forEach.call(sec.querySelectorAll('.jr-item'), function (b) { var hit = w.every(function (x) { return b.getAttribute('data-q').indexOf(x) !== -1; }); b.parentNode.hidden = !hit; any = any || hit; });
      sec.hidden = !any; if (w.length && any) sec.open = true;
    });
  }
  function jrPanelShow(html, keepScroll) {
    var p = $('#jrPanel'), was = p.hidden; p.innerHTML = html; p.hidden = false; if (!keepScroll) p.scrollTop = 0;
    var n = $('#jrName'); if (n) jrDecrypt(n, n.textContent);
    var ins = [
      [{ transform: 'translateX(110%) skewX(-12deg)', opacity: 0 }, { transform: 'translateX(-4%) skewX(3deg)', opacity: 1, offset: 0.75 }, { transform: 'none', opacity: 1 }],
      [{ transform: 'translateY(-120%) rotate(-4deg)', opacity: 0 }, { transform: 'translateY(6%) rotate(1deg)', opacity: 1, offset: 0.7 }, { transform: 'translateY(-2%)', offset: 0.85 }, { transform: 'none', opacity: 1 }],
      [{ transform: 'scale(.1)', filter: 'blur(14px)', opacity: 0 }, { transform: 'scale(1.04)', filter: 'blur(0)', opacity: 1, offset: 0.7 }, { transform: 'none', opacity: 1 }],
      [{ transform: 'perspective(900px) rotateX(-92deg)', opacity: 0, transformOrigin: 'top' }, { transform: 'perspective(900px) rotateX(12deg)', opacity: 1, offset: 0.7, transformOrigin: 'top' }, { transform: 'none', opacity: 1, transformOrigin: 'top' }],
      [{ clipPath: 'inset(0 100% 0 0)', opacity: 1 }, { clipPath: 'inset(0 0 0 0)', opacity: 1 }],
      [{ transform: 'perspective(900px) rotateY(80deg) translateX(30%)', opacity: 0 }, { transform: 'none', opacity: 1 }],
      [{ clipPath: 'circle(0% at 50% 0%)', opacity: 1 }, { clipPath: 'circle(150% at 50% 0%)', opacity: 1 }]
    ];
    if (!jrReduced() && !keepScroll) p.animate(ins[(Math.random() * ins.length) | 0], { duration: was ? 620 : 520, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }
  function jrRefreshPanel() {
    if ($('#jrPanel').hidden) return;
    if (jr.view === 'planet' && jr.focus) { var st = $('#jrPanel').scrollTop; jrPanelShow(jrPlanetHTML(jr.focus), true); $('#jrPanel').scrollTop = st; }
    else if (jr.view === 'sys' && jr.mod) jrPanelShow(jrSysHTML(jr.mod), true);
    else if (jr.view === 'card' && jr.card) jrBriefRender(true);
  }
  function jrBriefHTML(e, b, busy) {
    var bullets = b.points.map(function (p) { return (p.k ? '<li><b class="jr-k">' + esc(p.k) + '</b>' : '<li class="nok">') + '<span>' + esc(p.t) + '</span></li>'; }).join('');
    var status = b.kind === 'ai' ? (b.checked ? '<span class="jr-ok">✔ Condensed from your card and checked against it</span>' : '<span class="jr-warn">Condensed from your card · not double-checked yet</span>') :
      busy ? '<span class="jr-busy">⟳ Condensing… showing your card\'s own sentences meanwhile</span>' : '<span class="jr-ok">Your card\'s own sentences, word for word</span>';
    return '<div class="jr-brief' + (b.kind === 'card' ? ' jr-quickb' : '') + '">' +
      (b.gist ? '<div class="jr-gist"><span class="jr-lab">THE GIST</span><p>' + esc(b.gist) + '</p></div>' : '') +
      '<div class="jr-blk"><span class="jr-lab">' + (e.type === 'case' ? 'THE PRINCIPLE' : e.type === 'statute' ? 'WHAT IT SAYS' : 'KEY POINTS') + '</span><ol class="jr-pts">' + bullets + '</ol></div>' +
      (b.facts ? '<div class="jr-blk jr-facts"><span class="jr-lab">WHAT HAPPENED</span><p>' + esc(b.facts) + '</p></div>' : '') +
      (b.exam ? '<div class="jr-blk jr-exam"><span class="jr-lab">EXAM MOVE</span><p>' + esc(b.exam) + '</p></div>' : '') +
      '<div class="jr-src">' + status + '</div></div>';
  }
  function jrFullHTML(e) {
    var sec = function (lbl, txt, cls) { return txt ? '<section class="jr-sec ' + (cls || '') + '"><h4>' + lbl + '</h4><p>' + esc(txt).replace(/\n/g, '<br>') + '</p></section>' : ''; };
    return '<div class="jr-full">' + sec(e.type === 'case' ? 'Ratio / principle' : e.type === 'statute' ? 'What it says' : 'The rule', e.ratio, 'jr-rule') + sec('Facts', e.facts) + sec('In the exam', e.strategy) + '</div>';
  }
  function jrBriefRender(keep) {
    var e = jr.card; if (!e) return;
    var P = jr.focus, T = jr.ix.topics[e.module + '|' + (e.topic || 'General')], sib = T ? T.cards : [e], i = sib.indexOf(e);
    var links = jrLinksOf(e, state.entries.filter(function (o) { return o.module === e.module; })).slice(0, 8);
    var back = state.entries.filter(function (o) { return o.module === e.module && o.id !== e.id && jrLinksOf(o, [e]).length; }).slice(0, 6);
    var b = jrBriefOf(e) || jrQuickBrief(e), busy = !!jr.briefBusy[e.id];
    var html = '<div class="jr-p-head"><button type="button" class="jr-back" data-jr="back">‹ ' + esc(P ? P.look.name : 'Back') + '</button><span class="jr-type jr-t-' + e.type + '">' + esc(e.type) + '</span>' + (e.verified ? '<span class="jr-ver" title="You marked this card as verified">✔ verified</span>' : '') +
      '<button type="button" class="jr-x" data-jr="close" aria-label="Close">✕</button></div>' +
      '<h3 class="jr-name" id="jrName">' + esc(e.name) + '</h3>' + (e.citation ? '<div class="jr-cite">' + esc(e.citation) + '</div>' : '') +
      '<div class="jr-where">' + esc(MODULE_LABEL[e.module]) + ' · ' + esc(e.topic || 'General') + '</div>' + jrMeter([e]) +
      (jr.quiz ? '<div class="jr-quiz"><p>Recall it first: ' + (e.type === 'case' ? 'what is the principle from this case?' : e.type === 'statute' ? 'what does this provision say?' : 'what is the rule?') + '</p><button type="button" class="jr-btn jr-primary" data-jr="reveal">Reveal</button></div>' : '') +
      '<div class="jr-body' + (jr.quiz ? ' jr-hidden' : '') + '">' + (jr.full ? jrFullHTML(e) : jrBriefHTML(e, b, busy)) +
      (links.length || back.length ? '<section class="jr-sec"><h4>Connected</h4><div class="jr-links">' + links.concat(back.filter(function (x) { return links.indexOf(x) === -1; })).map(function (o) { return '<button type="button" class="jr-chip" data-jrcard="' + esc(o.id) + '">' + esc(o.name) + '</button>'; }).join('') + '</div></section>' : '') +
      (jr.quiz ? '<div class="jr-rate"><span>How did you do?</span><button type="button" class="jr-btn" data-jr="rate" data-s="1">Knew it</button><button type="button" class="jr-btn" data-jr="rate" data-s="0.5">Partly</button><button type="button" class="jr-btn" data-jr="rate" data-s="0">Didn\'t</button></div>' : '') + '</div>' +
      '<div class="jr-p-foot"><button type="button" class="jr-btn" data-jr="prev"' + (i > 0 ? '' : ' disabled') + '>‹</button><span>' + (i + 1) + ' / ' + sib.length + '</span><button type="button" class="jr-btn" data-jr="next"' + (i < sib.length - 1 ? '' : ' disabled') + '>›</button>' +
      '<span class="spacer"></span><button type="button" class="jr-btn" data-jr="full">' + (jr.full ? '⚡ Briefing' : '📄 Full card') + '</button>' + (jr.tts ? '<button type="button" class="jr-btn" data-jr="read" title="Read it aloud">🔊</button>' : '') +
      '<button type="button" class="jr-btn" data-jr="quizme">' + (jr.quiz ? 'Study' : 'Test me') + '</button></div>';
    jrPanelShow(html, keep);
    if (!keep) [].forEach.call(document.querySelectorAll('#jrPanel .jr-pts li, #jrPanel .jr-blk, #jrPanel .jr-gist'), function (s, k) { s.style.animationDelay = (0.18 + k * 0.07) + 's'; });
    if (jr.voice && jr.tts && !jr.quiz && !keep) jr.tts.speak(jrSpeech(e), { voice: 'glassy' }).catch(function () {});
  }
  function jrSpeech(e) { var b = jrBriefOf(e) || jrQuickBrief(e); return (e.name + '. ' + (b.gist ? b.gist + ' ' : '') + b.points.map(function (p) { return (p.k ? p.k + ': ' : '') + p.t; }).join(' ') + (b.exam ? ' In the exam: ' + b.exam : '')).slice(0, 1990); }
  function jrDecrypt(el, text) {
    var chars = '█▓▒░<>/\\|#§¶01', i = 0, n = text.length;
    if (jrReduced()) { el.textContent = text; return; }
    (function f() { if (!el.isConnected) return; i += Math.max(1, n / 22); var out = text.slice(0, i); for (var k = Math.floor(i); k < n; k++) out += text[k] === ' ' ? ' ' : chars[(Math.random() * chars.length) | 0]; el.textContent = out; if (i < n) setTimeout(f, 28); else el.textContent = text; })();
  }
  function jrClosePanel() {
    var p = $('#jrPanel'); if (p.hidden) return;
    if (jr.view === 'card' && jr.focus) { jr.view = 'planet'; jr.card = null; jrPanelShow(jrPlanetHTML(jr.focus)); jrBriefLoad(jrPlanetCards(jr.focus)).then(jrPreviewRefresh); jrCrumbs(); return; }
    var a = p.animate([{ opacity: 1 }, { opacity: 0, transform: 'translateX(40px)' }], { duration: 200 }); a.onfinish = function () { p.hidden = true; };
    jr.card = null; jrCrumbs();
  }

  /* ---- the star map (everything, one list) and search ---- */
  function jrMapHTML() {
    return '<div class="jr-map-h"><b>☰ Star map</b><button type="button" class="jr-x" data-jr="map" aria-label="Close the star map">✕</button></div>' +
      jr.sys.map(function (S) {
        return '<details class="jr-msys"' + (jr.mod === S ? ' open' : '') + '><summary style="color:' + jrRgb(S.col) + '">' + esc(S.label) + ' <small>' + S.n + '</small></summary>' +
          jr.planets.filter(function (p) { return p.sys === S; }).map(function (p) {
            return '<details class="jr-mpl"' + (jr.focus === p ? ' open' : '') + '><summary><i class="jr-sw" style="' + jrSwatch(p.look) + '"></i>' + esc(p.A.name) + ' <em>' + esc(p.look.name) + '</em></summary>' +
              '<button type="button" class="jr-mgo" data-jrplanet="' + esc(p.key) + '">Fly to ' + esc(p.look.name) + ' ›</button>' +
              Object.keys(p.A.topics).sort().map(function (tk) { var T = jr.ix.topics[tk]; return '<div class="jr-mtop">' + esc(jrTopicShort(T)) + '</div>' + T.cards.map(function (e) { return '<button type="button" class="jr-mcard" data-jrcard="' + esc(e.id) + '"><i class="jr-ti jr-t-' + e.type + '">' + jrIcon(e.type) + '</i>' + esc(e.name) + '</button>'; }).join(''); }).join('') + '</details>';
          }).join('') + '</details>';
      }).join('');
  }
  function jrMap(on) { jr.mapOpen = on === undefined ? !jr.mapOpen : on; var m = $('#jrMap'); if (jr.mapOpen) m.innerHTML = jrMapHTML(); m.hidden = !jr.mapOpen; var b = document.querySelector('[data-jr="map"].jr-tool'); if (b) b.classList.toggle('on', jr.mapOpen); }
  function jrSearch(q) {
    var w = jrNorm(q).split(' ').filter(function (x) { return x.length > 1; }), out = [];
    if (!w.length) return out;
    jr.planets.forEach(function (p) { var s = jrNorm(p.look.name + ' ' + p.A.name + ' ' + MODULE_LABEL[p.m]); if (w.every(function (x) { return s.indexOf(x) !== -1; })) out.push({ kind: 'planet', p: p, label: p.A.name, sub: 'Planet ' + p.look.name + ' · ' + MODULE_LABEL[p.m] + ' · ' + plural(p.A.n, 'card'), score: 3.5 }); });
    Object.keys(jr.ix.topics).forEach(function (k) { var T = jr.ix.topics[k], s = jrNorm(T.name + ' ' + MODULE_LABEL[T.m]); if (T.name !== jr.ix.areas[T.a].name && w.every(function (x) { return s.indexOf(x) !== -1; })) out.push({ kind: 'topic', key: k, label: T.name, sub: MODULE_LABEL[T.m] + ' · ' + plural(T.cards.length, 'card'), score: 3 }); });
    state.entries.forEach(function (e) {
      var nm = jrNorm(e.name), s = nm + ' ' + jrNorm(e.topic + ' ' + e.citation), hit = w.every(function (x) { return s.indexOf(x) !== -1; });
      if (!hit) { var body = jrNorm(e.ratio + ' ' + e.facts); hit = w.every(function (x) { return s.indexOf(x) !== -1 || body.indexOf(x) !== -1; }); if (hit) out.push({ kind: 'card', e: e, label: e.name, sub: e.topic, score: 1 }); return; }
      out.push({ kind: 'card', e: e, label: e.name, sub: MODULE_LABEL[e.module] + ' · ' + e.topic, score: nm.indexOf(w[0]) === 0 ? 4 : 2 });
    });
    return out.sort(function (a, b) { return b.score - a.score; }).slice(0, 10);
  }
  function jrRenderResults() {
    var q = $('#jrQ').value, box = $('#jrRes'), res = jr.res = jrSearch(q);
    box.hidden = !q.trim();
    box.innerHTML = res.length ? res.map(function (r, i) { return '<button type="button" class="jr-r' + (i === 0 ? ' on' : '') + '" data-jrres="' + i + '"><b>' + (r.kind === 'planet' ? '🪐 ' : r.kind === 'topic' ? '◎ ' : jrIcon(r.e.type) + ' ') + esc(r.label) + '</b><small>' + esc(r.sub || '') + '</small></button>'; }).join('') : '<div class="jr-none">Nothing in your library matches that.</div>';
  }
  function jrPick(i) { var r = jr.res && jr.res[i]; if (!r) return; $('#jrQ').value = ''; $('#jrRes').hidden = true; $('#jrQ').blur(); if (r.kind === 'planet') jrGoPlanet(r.p, null); else if (r.kind === 'topic') jrGoTopic(r.key, null); else jrGoCard(r.e, null); }

  /* ---- opening and closing ---- */
  function openJuris() {
    if (!jrOn()) return;
    var root = $('#jrRoot'); jr.open = true; root.hidden = false; document.body.classList.add('jr-noscroll');
    jr.cv = $('#jrCanvas'); jr.ov = $('#jrOver'); jr.fxc = $('#jrFx'); jr.og = jr.ov.getContext('2d');
    if (jr.G === undefined) jr.G = jrGLInit(jr.cv);
    jrIndex(); jrResize(); jrLayout(); jr.view = 'galaxy'; jr.mod = null; jr.focus = null; jr.card = null; jr.moons = []; jr.briefs = {}; $('#jrPanel').hidden = true; jrMap(false);
    if (window.__jrTest) { window.__jr = jr; window.__jrCards = function () { return state.entries; }; window.__jrW2S = jrW2S; window.__jrFxNames = JR_FX_NAMES; window.__jrHit = jrHit; window.__jrClick = jrClick; window.__jrGo = { planet: function (k) { jrGoPlanet(jr.pmap[k], null); }, card: function (id) { jrGoCard(byId(id), null); }, home: function () { jrGoHome(null); } }; }
    jrFrameAll(); jr.cam = { x: jr.to.x, y: jr.to.y, k: jr.to.k * 0.12 };
    jr.idleAt = performance.now(); jr.whisperAt = performance.now() + 12000; jr.last = 0;
    $('#jrLog').innerHTML = '';
    var h = new Date().getHours(), hi = h < 12 ? 'Good morning.' : h < 18 ? 'Good afternoon.' : 'Good evening.';
    jrSay(hi + ' J.U.R.I.S. online. ' + plural(jr.planets.length, 'planet') + ' in ' + plural(jr.sys.length, 'star system') + ', ' + plural(state.entries.length, 'card') + ' charted.');
    setTimeout(function () { if (jr.open) jrSay('Click a planet to land, ☰ for the star map, or press / to search.', 'sys'); }, 1600);
    $('#jrStat').textContent = plural(jr.planets.length, 'planet') + ' · ' + plural(state.entries.length, 'card') + (jr.G ? '' : ' · simple graphics');
    jrCrumbs(); jrNamesLoad();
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
    var w = jrS2W(sx, sy), best = null, bd = 1e9, k = jr.cam.k;
    var test = function (o) { var d = Math.hypot(o.x - w.x, o.y - w.y), r = Math.max(o.r * 1.08, 16 / k); if (d < r && d / r < bd) { bd = d / r; best = o; } };
    jr.moons.forEach(test); jr.planets.forEach(test); if (!best) { jr.sys.forEach(test); test(jr.core); }
    return best;
  }
  function jrClick(o, pt) {
    if (jr.fxBusy || !o) return;
    pt = pt || { x: jr.w / 2, y: jr.h / 2 };
    if (o.kind === 'core') return jrGoHome(pt);
    if (o.kind === 'sun') return jrGoSys(o, pt);
    if (o.kind === 'planet') return jrGoPlanet(o, pt);
    if (o.kind === 'moon') { if (jr.view !== 'planet') { jr.view = 'planet'; jr.card = null; jrPanelShow(jrPlanetHTML(o.p)); jrCrumbs(); } jrShowTopic(o.key); }
  }
  function bindJuris() {
    var btn = $('#jrBtn'); if (!btn) return;
    btn.hidden = !jrOn(); if (!jrOn()) return;
    btn.addEventListener('click', openJuris);
    var root = $('#jrRoot'), cv = $('#jrOver');
    window.addEventListener('resize', function () { if (jr.open) jrResize(); });
    cv.addEventListener('pointerdown', function (ev) {
      jr.idleAt = performance.now(); cv.setPointerCapture(ev.pointerId);
      jr.pts[ev.pointerId] = { x: ev.offsetX, y: ev.offsetY };
      var ids = Object.keys(jr.pts);
      if (ids.length === 2) { var A = jr.pts[ids[0]], B = jr.pts[ids[1]]; jr.pinch = { d: Math.hypot(A.x - B.x, A.y - B.y), k: jr.to.k }; jr.drag = null; jr.pan = null; return; }
      var o = jrHit(ev.offsetX, ev.offsetY), w = jrS2W(ev.offsetX, ev.offsetY);
      if (o) jr.drag = { o: o, p: o.kind === 'planet' ? o : null, sx: ev.offsetX, sy: ev.offsetY, wx: w.x, wy: w.y, ox: o.ox || 0, oy: o.oy || 0, moved: 0, hist: [[w.x, w.y, performance.now()]] };
      else jr.pan = { sx: ev.offsetX, sy: ev.offsetY, cx: jr.to.x, cy: jr.to.y, moved: 0 };
    });
    cv.addEventListener('pointermove', function (ev) {
      var p = jr.pts[ev.pointerId]; if (p) { p.x = ev.offsetX; p.y = ev.offsetY; }
      var cs = jrW2S(0, 0), dx = ev.offsetX - cs.x, dy = ev.offsetY - cs.y, d = Math.hypot(dx, dy) + 1; jr.eye.x = dx / d * Math.min(1, d / 260); jr.eye.y = dy / d * Math.min(1, d / 260);
      if (jr.pinch) { var ids = Object.keys(jr.pts); if (ids.length === 2) { var A = jr.pts[ids[0]], B = jr.pts[ids[1]]; jr.to.k = jr.cam.k = Math.max(0.03, Math.min(8, jr.pinch.k * Math.hypot(A.x - B.x, A.y - B.y) / jr.pinch.d)); } return; }
      if (jr.drag) {
        jr.drag.moved += Math.abs(ev.movementX) + Math.abs(ev.movementY);
        var P = jr.drag.p; if (P && jr.drag.moved > 6) { var w = jrS2W(ev.offsetX, ev.offsetY); P.ox = jr.drag.ox + w.x - jr.drag.wx; P.oy = jr.drag.oy + w.y - jr.drag.wy; P.x = P.bx + P.ox; P.y = P.by + P.oy; P.vx = P.vy = 0; jr.drag.hist.push([w.x, w.y, performance.now()]); if (jr.drag.hist.length > 6) jr.drag.hist.shift(); cv.style.cursor = 'grabbing'; jrWake(); }
        return;
      }
      if (jr.pan) { jr.pan.moved += Math.abs(ev.movementX) + Math.abs(ev.movementY); jr.to.x = jr.cam.x = jr.pan.cx - (ev.offsetX - jr.pan.sx) / jr.cam.k; jr.to.y = jr.cam.y = jr.pan.cy - (ev.offsetY - jr.pan.sy) / jr.cam.k; return; }
      var h = jrHit(ev.offsetX, ev.offsetY); if (h !== jr.hover) { jr.hover = h; cv.style.cursor = h ? 'pointer' : 'grab'; }
    });
    var up = function (ev) {
      delete jr.pts[ev.pointerId];
      if (jr.pinch) { if (Object.keys(jr.pts).length < 2) jr.pinch = null; return; }
      if (jr.drag) {
        var d = jr.drag; jr.drag = null; cv.style.cursor = 'pointer';
        if (d.moved < 6) jrClick(d.o, { x: ev.offsetX, y: ev.offsetY });
        else if (d.p) { var h = d.hist, a = h[0], b = h[h.length - 1], dt = Math.max(16, b[2] - a[2]) / 16.7; d.p.vx = (b[0] - a[0]) / dt * 1.4; d.p.vy = (b[1] - a[1]) / dt * 1.4; jrWake(); } // thrown: it flies, then springs home
      } else if (jr.pan) { jr.pan = null; }
    };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', function (ev) {
      ev.preventDefault(); jr.idleAt = performance.now();
      var before = jrS2W(ev.offsetX, ev.offsetY), k = Math.max(0.03, Math.min(8, jr.to.k * Math.exp(-ev.deltaY * 0.0015)));
      jr.cam.k = jr.to.k = k; var after = jrS2W(ev.offsetX, ev.offsetY);
      jr.cam.x = jr.to.x = jr.cam.x + before.x - after.x; jr.cam.y = jr.to.y = jr.cam.y + before.y - after.y;
    }, { passive: false });
    root.addEventListener('input', function (ev) { if (ev.target.id === 'jrFilt') jrFilter(ev.target.value); });
    root.addEventListener('click', function (ev) {
      jr.idleAt = performance.now();
      var pt = { x: ev.clientX, y: ev.clientY };
      var c = ev.target.closest('[data-jrcard]'); if (c) { var e = byId(c.getAttribute('data-jrcard')); if (e) { if (jr.w <= 700) jrMap(false); jrGoCard(e, pt); } return; }
      var pl = ev.target.closest('[data-jrplanet]'); if (pl) { if (jr.w <= 700) jrMap(false); jrGoPlanet(jr.pmap[pl.getAttribute('data-jrplanet')], pt); return; }
      var g = ev.target.closest('[data-jrgo]');
      if (g) { var id = g.getAttribute('data-jrgo'); if (id === 'core') jrGoHome(pt); else if (id[0] === 'm') jrGoSys(jr.sys.filter(function (S) { return 'm:' + S.m === id; })[0], pt); else if (id[0] === 'p') jrGoPlanet(jr.pmap[id.slice(2)], pt); return; }
      var r = ev.target.closest('[data-jrres]'); if (r) return jrPick(+r.getAttribute('data-jrres'));
      var b = ev.target.closest('[data-jr]'); if (!b) return;
      var a = b.getAttribute('data-jr'), cur = jr.card;
      if (a === 'exit') closeJuris();
      else if (a === 'close') { if (jr.view === 'card') { jr.view = 'planet'; jr.card = null; } $('#jrPanel').hidden = true; jrCrumbs(); }
      else if (a === 'back') jrClosePanel();
      else if (a === 'map') jrMap();
      else if (a === 'scan') { jr.scan = !jr.scan; b.classList.toggle('on', jr.scan); jrSay(jr.scan ? 'Memory scan on: green solid, amber shaky, red needs work, grey untested.' : 'Memory scan off.', 'sys'); }
      else if (a === 'voice') { jr.voice = !jr.voice; b.classList.toggle('on', jr.voice); if (jr.voice) jrSay('Voice on.'); else if (jr.tts) jr.tts.stop(); }
      else if (a === 'surprise' || a === 'ptest') {
        var pool = (a === 'ptest' && jr.focus ? jrPlanetCards(jr.focus) : state.entries).slice().sort(function () { return Math.random() - 0.5; }).slice(0, 40).sort(function (x, y) { return cardWeakness(y) - cardWeakness(x); });
        if (pool[0]) { jr.quiz = true; jrSay('Pulling something you need: ' + pool[0].name + '.', 'sys'); jrGoCard(pool[0], pt); }
      }
      else if (a === 'home') jrGoHome(pt);
      else if (!cur) return;
      else if (a === 'next' || a === 'prev') { var T = jr.ix.topics[cur.module + '|' + (cur.topic || 'General')], i = T.cards.indexOf(cur) + (a === 'next' ? 1 : -1); if (T.cards[i]) jrGoCard(T.cards[i], pt); }
      else if (a === 'full') { jr.full = !jr.full; jrBriefRender(); }
      else if (a === 'reveal') { var bd = $('#jrPanel .jr-body'); bd.classList.remove('jr-hidden'); b.parentNode.remove(); if (!jrReduced()) bd.animate([{ opacity: 0, filter: 'blur(6px)' }, { opacity: 1, filter: 'none' }], { duration: 380 }); }
      else if (a === 'rate') { var s = +b.getAttribute('data-s'); memoryFlash(cur.id, s); memorySession('flash', 1, s, [cur.topic]); jrSay(s === 1 ? 'Logged. Locked in.' : s ? 'Logged as partly. It\'ll come round again.' : 'Logged. Marked for another go.', 'sys'); b.parentNode.innerHTML = '<span class="jr-done">Saved to your progress ✓</span>'; }
      else if (a === 'quizme') { jr.quiz = !jr.quiz; jrBriefRender(); }
      else if (a === 'read' && jr.tts) jr.tts.speak(jrSpeech(cur), { voice: 'glassy' }).catch(function () {});
    });
    $('#jrQ').addEventListener('input', jrRenderResults);
    $('#jrQ').addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); jrPick(0); } else if (ev.key === 'Escape') { this.value = ''; $('#jrRes').hidden = true; this.blur(); } });
    document.addEventListener('keydown', function (ev) {
      if (!jr.open || ev.target === $('#jrQ')) return;
      ev.stopPropagation(); // the app's own shortcuts sleep while the hub is open
      var typing = ev.target && ev.target.id === 'jrFilt';
      if (ev.key === '/' && !typing) { ev.preventDefault(); $('#jrQ').focus(); }
      else if (ev.key === 'Escape') {
        if (typing) { ev.target.value = ''; jrFilter(''); ev.target.blur(); }
        else if (jr.mapOpen) jrMap(false);
        else if (jr.view === 'card') jrClosePanel();
        else if (jr.view === 'planet' && jr.mod) jrGoSys(jr.mod, null);
        else if (jr.view !== 'galaxy') jrGoHome(null);
        else closeJuris();
      }
      else if (typing) return;
      else if ((ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') && jr.card) { var bb = document.querySelector('#jrPanel [data-jr="' + (ev.key === 'ArrowRight' ? 'next' : 'prev') + '"]'); if (bb && !bb.disabled) bb.click(); }
      else if (ev.key === 'm' || ev.key === 'M') jrMap();
    }, true);
  }
