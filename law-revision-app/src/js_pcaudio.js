  /* ------------------------------------------------------------------
     U13b. RATIO FM SOUND DESK — everything you hear in a podcast that
           isn't a voice is made here, in the page, for free: the theme
           tune, beds, stings (whistles, VAR beeps, the rewind, the phone
           ringing), the crowd at the ground, the "down the line" sound
           of reporters and callers, and the final mix of each segment
           (voices + music + crowd, with the music dipping under speech).
           Mixed segments are encoded to MP3 (lamejs) so a whole episode
           is one small file you can replay, scrub and save.
     ------------------------------------------------------------------ */
  var PC_SR = 24000;
  var PC_LAME = 'https://cdn.jsdelivr.net/npm/lamejs@1.2.1/lame.min.js';
  var PC_BPM = 128, PC_BEAT = 60 / PC_BPM;

  function pcMidi(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function pcOffline(sec) {
    var OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    return new OAC(1, Math.max(1, Math.ceil(sec * PC_SR)), PC_SR);
  }
  function pcRender(ctx) {
    return new Promise(function (resolve, reject) {
      ctx.oncomplete = function (e) { resolve(e.renderedBuffer.getChannelData(0)); };
      try { var p = ctx.startRendering(); if (p && p.then) p.then(function (b) { resolve(b.getChannelData(0)); }, reject); } catch (e) { reject(e); }
    });
  }
  function pcNoiseBuf(ctx) {
    if (ctx._noise) return ctx._noise;
    var n = PC_SR * 3, b = ctx.createBuffer(1, n, PC_SR), d = b.getChannelData(0), last = 0;
    for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    ctx._noise = b;
    // A softer, browner noise for crowds.
    var bb = ctx.createBuffer(1, n, PC_SR), dd = bb.getChannelData(0);
    for (var j = 0; j < n; j++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; dd[j] = last * 3.5; }
    ctx._brown = bb;
    return b;
  }
  function pcEnv(g, t, peak, a, hold, rel) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
    g.gain.setValueAtTime(Math.max(0.0002, peak), t + a + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + rel);
  }

  /* ---- instruments ---- */
  function pcKick(ctx, out, t, v) {
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.13);
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.4);
  }
  function pcHit(ctx, out, t, v, dur, type, freq, q, brown) {
    pcNoiseBuf(ctx);
    var s = ctx.createBufferSource(); s.buffer = brown ? ctx._brown : ctx._noise;
    var f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q || 0.7;
    var g = ctx.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random() * 2); s.stop(t + dur + 0.02);
  }
  function pcSnare(ctx, out, t, v) {
    pcHit(ctx, out, t, v, 0.17, 'bandpass', 1900, 0.8);
    var o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(200, t); o.frequency.exponentialRampToValueAtTime(140, t + 0.08);
    g.gain.setValueAtTime(v * 0.6, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.1); o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.12);
  }
  function pcHat(ctx, out, t, v) { pcHit(ctx, out, t, v, 0.045, 'highpass', 7000, 0.7); }
  function pcCrash(ctx, out, t, v) { pcHit(ctx, out, t, v, 1.7, 'highpass', 4500, 0.5); }
  // A fat two-oscillator synth voice: o.type, o.cut (filter), o.a/o.r (attack/release), o.vib (vibrato).
  function pcSynth(ctx, out, t, dur, midi, v, o) {
    o = o || {};
    var f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = o.q || 1.2;
    var cut = o.cut || 2400; f.frequency.setValueAtTime(cut * (o.bright || 2.2), t); f.frequency.exponentialRampToValueAtTime(cut, t + Math.min(dur, 0.25));
    var g = ctx.createGain(), a = o.a || 0.012, r = o.r || 0.12;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a);
    g.gain.setValueAtTime(v * (o.sus || 0.8), t + Math.max(a, dur - 0.02)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + r);
    f.connect(g); g.connect(out);
    [-7, 7].forEach(function (cents) {
      var osc = ctx.createOscillator(); osc.type = o.type || 'sawtooth'; osc.frequency.value = pcMidi(midi); osc.detune.value = cents;
      if (o.vib) { var l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = 5.5; lg.gain.value = o.vib; l.connect(lg); lg.connect(osc.detune); l.start(t + 0.15); l.stop(t + dur + r + 0.05); }
      osc.connect(f); osc.start(t); osc.stop(t + dur + r + 0.05);
    });
  }
  function pcChord(ctx, out, t, dur, notes, v, o) { notes.forEach(function (n) { pcSynth(ctx, out, t, dur, n, v / Math.sqrt(notes.length), o); }); }
  function pcRiser(ctx, out, t, dur, v) {
    pcNoiseBuf(ctx);
    var s = ctx.createBufferSource(); s.buffer = ctx._noise;
    var f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.4; f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(5500, t + dur);
    var g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + dur * 0.9); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.05);
    s.connect(f); f.connect(g); g.connect(out); s.start(t); s.stop(t + dur + 0.1);
  }
  function pcSwoosh(ctx, out, t, v, down) {
    pcNoiseBuf(ctx);
    var s = ctx.createBufferSource(); s.buffer = ctx._noise;
    var f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 2; f.frequency.setValueAtTime(down ? 4500 : 350, t); f.frequency.exponentialRampToValueAtTime(down ? 350 : 4500, t + 0.55);
    var g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.62);
    s.connect(f); f.connect(g); g.connect(out); s.start(t); s.stop(t + 0.7);
  }
  // The show's sound world (from its theme): 'crowd' = a stadium (football, the pit wall, gaming), 'room' = a busy room
  // (a kitchen, mission control, a villa, a theatre: no whistle, a quieter murmur), 'quiet' = no crowd at all (wildlife).
  var pcAmb = 'crowd';
  // The referee's pea whistle: a high tone with the pea's fast warble. Off the pitch, a soft chime instead.
  function pcWhistle(ctx, out, t, dur, v) {
    if (pcAmb !== 'crowd') { if (dur > 0.3) pcBell(ctx, out, t, v * 0.45); else pcBeep(ctx, out, t, 1568, Math.min(dur, 0.2), v * 0.35); return; }
    var o = ctx.createOscillator(), l = ctx.createOscillator(), lg = ctx.createGain(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.value = 2950; l.frequency.value = 27; lg.gain.value = 140;
    l.connect(lg); lg.connect(o.frequency);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.015); g.gain.setValueAtTime(v, t + dur - 0.04); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(out); o.start(t); l.start(t); o.stop(t + dur + 0.02); l.stop(t + dur + 0.02);
    pcHit(ctx, out, t, v * 0.25, dur, 'bandpass', 3000, 3);
  }
  function pcBeep(ctx, out, t, freq, dur, v, type) {
    var o = ctx.createOscillator(), g = ctx.createGain(); o.type = type || 'sine'; o.frequency.value = freq;
    pcEnv(g, t, v, 0.005, dur, 0.05); o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.08);
  }
  function pcBell(ctx, out, t, v) { [[1760, 1], [2640, 0.5], [3520, 0.3], [4400, 0.15]].forEach(function (p) { var o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = p[0]; g.gain.setValueAtTime(v * p[1], t); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.1); o.connect(g); g.connect(out); o.start(t); o.stop(t + 1.15); }); }
  function pcTick(ctx, out, t, v, hi) { pcHit(ctx, out, t, v, 0.03, 'bandpass', hi ? 3200 : 2400, 6); }
  function pcRing(ctx, out, t, v) { [0, 0.55].forEach(function (d) { [400, 450].forEach(function (f) { pcBeep(ctx, out, t + d, f, 0.38, v * 0.6); }); }); }
  // Tape rewinding: a chirpy, wobbling glide down, then the tape stops.
  function pcRewind(ctx, out, t, v) {
    var o = ctx.createOscillator(), l = ctx.createOscillator(), lg = ctx.createGain(), g = ctx.createGain(), f = ctx.createBiquadFilter();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(1400, t); o.frequency.exponentialRampToValueAtTime(260, t + 0.85);
    l.frequency.value = 17; lg.gain.value = 90; l.connect(lg); lg.connect(o.frequency);
    f.type = 'lowpass'; f.frequency.value = 2600; pcEnv(g, t, v, 0.03, 0.7, 0.15);
    o.connect(f); f.connect(g); g.connect(out); o.start(t); l.start(t); o.stop(t + 0.95); l.stop(t + 0.95);
    pcKick(ctx, out, t + 0.9, v * 0.8);
  }

  /* ---- the crowd at the ground ---- */
  function pcCrowd(ctx, out, t, dur, v, roars) {
    if (pcAmb === 'quiet') return;
    if (pcAmb === 'room') v *= 0.4;
    pcNoiseBuf(ctx);
    var bands = [[380, 0.9], [850, 1], [1700, 0.6], [3000, 0.25]];
    bands.forEach(function (b, k) {
      var s = ctx.createBufferSource(); s.buffer = k % 2 ? ctx._brown : ctx._noise; s.loop = true;
      var f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = b[0]; f.Q.value = 0.9;
      var g = ctx.createGain(), steps = Math.max(4, Math.ceil(dur * 2)), curve = new Float32Array(steps), w = 0.7;
      for (var i = 0; i < steps; i++) { w = Math.max(0.45, Math.min(1, w + (Math.random() - 0.5) * 0.25)); curve[i] = v * b[1] * w * (k % 2 ? 0.55 : 0.08); }
      curve[0] = 0.0001; curve[steps - 1] = 0.0001;
      g.gain.setValueCurveAtTime(curve, t, dur);
      s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random() * 2); s.stop(t + dur + 0.05);
    });
    (roars || []).forEach(function (rt) {
      [[700, 0.18], [1400, 0.12], [2600, 0.05]].forEach(function (b) {
        var s = ctx.createBufferSource(); s.buffer = ctx._noise; s.loop = true;
        var f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = b[0]; f.Q.value = 0.6;
        var g = ctx.createGain(); g.gain.setValueAtTime(0.0001, rt); g.gain.exponentialRampToValueAtTime(v * b[1] * 2.2, rt + 0.45); g.gain.setValueAtTime(v * b[1] * 2, rt + 1.6); g.gain.exponentialRampToValueAtTime(0.0001, rt + 3.4);
        s.connect(f); f.connect(g); g.connect(out); s.start(rt, Math.random() * 2); s.stop(rt + 3.5);
      });
      pcWhistle(ctx, out, rt + 0.15, 0.25, v * 0.05);
    });
  }

  /* ---- the Ratio FM theme (D major, 128 bpm, I–vi–IV–V) ---- */
  var PC_THEME = {
    bars: [{ root: 38, chord: [62, 66, 69] }, { root: 35, chord: [59, 62, 66] }, { root: 43, chord: [59, 62, 67] }, { root: 45, chord: [61, 64, 69] }],
    tune: [[[69, 0, 0.5], [74, 0.5, 0.5], [78, 1, 1], [81, 2, 2]], [[83, 0, 1], [81, 1, 0.5], [78, 1.5, 0.5], [74, 2, 2]], [[79, 0, 1], [78, 1, 0.5], [76, 1.5, 0.5], [74, 2, 1], [71, 3, 1]], [[73, 0, 1], [76, 1, 1], [81, 2, 1.5]]]
  };
  // The theme from bar `from` (0-3); returns the time it ends (after the final hit rings out).
  function pcTheme(ctx, out, t0, from, v) {
    v = v || 1; from = from || 0;
    var b = PC_BEAT, drums = ctx.createGain(); drums.gain.value = v; drums.connect(out);
    var mus = ctx.createGain(); mus.gain.value = v; mus.connect(out);
    if (from === 0) pcRiser(ctx, mus, t0 - 0.05, 1.0, 0.16);
    var t = t0 + (from === 0 ? 0.95 : 0);
    for (var bar = from; bar < 4; bar++) {
      var B = PC_THEME.bars[bar], bt = t + (bar - from) * 4 * b;
      for (var q = 0; q < 4; q++) { pcKick(ctx, drums, bt + q * b, 0.85); if (q % 2) pcSnare(ctx, drums, bt + q * b, 0.4); }
      for (var e = 0; e < 8; e++) { pcHat(ctx, drums, bt + e * b / 2 + b / 2 * (e % 2 ? 0 : 0.5), e % 2 ? 0.22 : 0.1); var off = [0, 0, 12, 0, 0, 12, 0, 7][e]; pcSynth(ctx, mus, bt + e * b / 2, b / 2 * 0.8, B.root + off, 0.32, { cut: 700, a: 0.005, r: 0.05 }); }
      [0, 1.5, 3].forEach(function (s) { pcChord(ctx, mus, bt + s * b, b * 0.38, B.chord, 0.34, { cut: 2600, a: 0.005, r: 0.12 }); });
      PC_THEME.tune[bar].forEach(function (n) { pcSynth(ctx, mus, bt + n[1] * b, n[2] * b * 0.92, n[0], 0.2, { cut: 3200, a: 0.03, r: 0.15, vib: 12, sus: 0.9 }); });
      if (bar === 3) { [3, 3.25, 3.5, 3.75].forEach(function (s, k) { pcSnare(ctx, drums, bt + s * b, 0.25 + k * 0.1); }); }
    }
    var end = t + (4 - from) * 4 * b;
    pcKick(ctx, drums, end, 1); pcCrash(ctx, drums, end, 0.3);
    pcChord(ctx, mus, end, 1.1, [50, 62, 66, 69, 74], 0.55, { cut: 2400, a: 0.01, r: 0.6, sus: 0.6 });
    pcSynth(ctx, mus, end, 1.1, 81, 0.22, { cut: 3400, a: 0.02, r: 0.6, vib: 14 });
    return end + 1.9;
  }
  // A soft looping bed (pads + light hats) to talk over; fades in and out.
  function pcBed(ctx, out, t0, dur, v) {
    var g = ctx.createGain(); g.connect(out);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(v, t0 + 0.8); g.gain.setValueAtTime(v, Math.max(t0 + 0.8, t0 + dur - 1.6)); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    var bar = 4 * PC_BEAT;
    for (var i = 0, t = t0; t < t0 + dur; i++, t += bar) {
      var B = PC_THEME.bars[i % 4];
      pcChord(ctx, g, t, bar * 0.95, B.chord.map(function (n) { return n - 12; }), 0.32, { type: 'triangle', cut: 1300, a: 0.35, r: 0.5, sus: 0.9, bright: 1.2 });
      pcSynth(ctx, g, t, bar * 0.9, B.root, 0.18, { type: 'triangle', cut: 500, a: 0.05, r: 0.3 });
      for (var e = 0; e < 8; e++) pcHat(ctx, g, t + e * PC_BEAT / 2, e % 2 ? 0.09 : 0.04);
      for (var k = 0; k < 4; k++) pcKick(ctx, g, t + k * PC_BEAT, 0.22);
    }
  }
  // Short stings that open segments. Each returns how long it lasts before speech should start.
  function pcSting(ctx, out, kind, t) {
    if (kind === 'tactics') { pcWhistle(ctx, out, t, 0.45, 0.18); for (var i = 0; i < 6; i++) pcSnare(ctx, out, t + 0.55 + i * 0.09, 0.15 + i * 0.05); pcKick(ctx, out, t + 1.1, 0.9); pcChord(ctx, out, t + 1.1, 0.5, [62, 66, 69, 74], 0.5, { cut: 2800, r: 0.3 }); return 1.75; }
    if (kind === 'case') { pcRewind(ctx, out, t, 0.12); pcChord(ctx, out, t + 1.05, 0.6, [59, 62, 66], 0.3, { type: 'triangle', cut: 1800, a: 0.02, r: 0.4 }); return 1.7; }
    if (kind === 'var') { pcBeep(ctx, out, t, 1046, 0.12, 0.16); pcBeep(ctx, out, t + 0.22, 1046, 0.12, 0.16); pcBeep(ctx, out, t + 0.44, 1318, 0.3, 0.18); pcKick(ctx, out, t + 0.8, 0.7); return 1.3; }
    if (kind === 'quickfire') { for (var j = 0; j < 8; j++) pcTick(ctx, out, t + j * (0.2 - j * 0.012), 0.5, j % 2); pcBell(ctx, out, t + 1.3, 0.12); return 1.9; }
    if (kind === 'fulltime') { pcWhistle(ctx, out, t, 0.28, 0.2); pcWhistle(ctx, out, t + 0.45, 0.28, 0.2); pcWhistle(ctx, out, t + 0.9, 1.0, 0.2); pcCrowd(ctx, out, t + 1.2, 4.5, 0.55, [t + 1.3]); return 2.4; }
    if (kind === 'phonein' || kind === 'call') { pcRing(ctx, out, t, 0.12); pcBeep(ctx, out, t + 1.2, 2200, 0.02, 0.1, 'square'); return 1.45; }
    if (kind === 'stab' || kind === 'explain' || kind === 'notebook' || kind === 'debate' || kind === 'exam') { pcKick(ctx, out, t, 0.7); pcChord(ctx, out, t, 0.18, [62, 66, 69], 0.42, { cut: 3000 }); pcChord(ctx, out, t + PC_BEAT * 0.75, 0.5, [64, 69, 73], 0.48, { cut: 3000, r: 0.35 }); pcKick(ctx, out, t + PC_BEAT * 0.75, 0.6); pcCrash(ctx, out, t + PC_BEAT * 0.75, 0.12); return 1.25; }
    return 0.3;
  }

  /* ---- voices: level, and the sound of a line from the ground or a phone ---- */
  function pcLevel(a) {
    var s = 0, n = a.length, step = Math.max(1, Math.floor(n / 20000));
    for (var i = 0; i < n; i += step) s += a[i] * a[i];
    var rms = Math.sqrt(s / Math.max(1, Math.ceil(n / step)));
    return rms > 0 ? Math.max(0.4, Math.min(4, 0.085 / rms)) : 1;
  }
  function pcLineChain(ctx, out, phone) {
    var hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = phone ? 380 : 230;
    var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = phone ? 3300 : 4200;
    var pk = ctx.createBiquadFilter(); pk.type = 'peaking'; pk.frequency.value = 1900; pk.gain.value = phone ? 6 : 4; pk.Q.value = 1;
    var sh = ctx.createWaveShaper(), c = new Float32Array(1024);
    for (var i = 0; i < 1024; i++) { var x = i / 511.5 - 1; c[i] = Math.tanh(x * (phone ? 2.2 : 1.6)) / Math.tanh(phone ? 2.2 : 1.6); }
    sh.curve = c;
    var g = ctx.createGain(); g.gain.value = 1.15;
    hp.connect(lp); lp.connect(pk); pk.connect(sh); sh.connect(g); g.connect(out);
    return hp;
  }

  /* ---- mixing one segment ----
     clips: [{li, who, kind: 'studio'|'ground'|'phone', audio: Float32Array, pause, roar}]
     Returns {audio, dur, times: [start of each clip]} */
  function pcMixSegment(seg, clips, opts) {
    opts = opts || {};
    var kind = seg.kind, t = 0.25, times = [], plan = [];
    pcAmb = seg.amb === 'room' || seg.amb === 'quiet' ? seg.amb : 'crowd';
    var lead = { tactics: 1, case: 1, var: 1, quickfire: 1, fulltime: 1, phonein: 0, explain: 1, notebook: 1, call: 1, debate: 1, exam: 1 }[kind] ? 'sting' : '';
    var stingLen = { tactics: 1.75, case: 1.7, var: 1.3, quickfire: 1.9, fulltime: 2.4, explain: 1.25, notebook: 1.25, call: 1.45, debate: 1.25, exam: 1.25 }[kind] || 0;
    if (kind === 'ident') t = 1.9; else if (lead) t = 0.15 + stingLen;
    var prev = null, ground = null, phoneAt = null, roars = [], ticks = [], dings = [];
    // The line to the ground opens before the first reporter line and closes after the last one; a host's
    // question in between is heard from the studio with the crowd still going underneath.
    var gIdx = clips.map(function (c, i) { return c.kind === 'ground' ? i : -1; }).filter(function (i) { return i !== -1; });
    var gFirst = gIdx.length ? gIdx[0] : -1, gLast = gIdx.length ? gIdx[gIdx.length - 1] : -1;
    // Natural, uneven pauses (the same every time this episode is recorded).
    var seed = (opts.seed || 1) * 9301 + 49297, rnd = function () { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
    var prevStart = 0;
    clips.forEach(function (c, i) {
      var dur = c.audio.length / PC_SR;
      // "Mm-hm", "Yeah": said quietly while the other host is still talking; it doesn't hold up the conversation.
      if (c.under && prev && prev.who !== c.who && !prev.pause && (t - prevStart) > 1.6) {
        var at = prevStart + Math.max(0.6, (t - prevStart) * (0.45 + rnd() * 0.25) - dur / 2);
        times.push(at); plan.push(['voice', at, c, 0.55]);
        return;
      }
      if (prev) {
        var gap = prev.who === c.who ? 0.2 + rnd() * 0.15 : (prev.kind !== 'studio' && c.kind !== 'studio' ? 0.15 : 0.12 + rnd() * 0.28);
        // Cutting in: starts just before the other person has finished.
        // A quick interjection comes in tight on the end of the other line, but never over its last word.
        if (c.over && prev.who !== c.who && !prev.pause && !prev.roar) gap = 0.04;
        if (prev.pause) { ticks.push([t + 0.1, prev.pause]); gap = prev.pause + 0.35; dings.push(t + prev.pause + 0.05); }
        if (prev.roar) { roars.push(t - 0.25); gap = Math.max(gap, 1.6); }
        t += gap;
      }
      if (i === gFirst) { plan.push(['swoosh', t, false]); t += 0.55; ground = [t - 0.4, null]; }
      if (i === gLast + 1 && gLast !== -1) { plan.push(['swoosh', t - 0.1, true]); ground[1] = t; t += 0.45; }
      if (c.kind === 'phone' && phoneAt === null) { phoneAt = t; t += 1.45; }
      times.push(t); plan.push(['voice', t, c, 1]); prevStart = t;
      t += dur;
      prev = c;
    });
    if (prev && prev.roar) { roars.push(t - 0.25); t += 1.8; }
    if (prev && prev.pause) { ticks.push([t + 0.1, prev.pause]); t += prev.pause + 0.4; }
    if (ground && ground[1] === null) ground[1] = t + 0.8;
    ground = ground ? [ground] : null;
    var musicEnd = t;
    var tail = kind === 'cold' ? 1.1 : kind === 'outro' ? 0 : kind === 'ident' ? 0 : 0.3;
    var total = t + tail;
    if (kind === 'ident') total = Math.max(total + 0.6, 1 + 0.95 + 16 * PC_BEAT + 1.3);
    if (kind === 'outro') total = t + 0.3 + 8 * PC_BEAT + 2.1;
    var ctx = pcOffline(total + 0.05);
    var master = ctx.createDynamicsCompressor();
    master.threshold.value = -14; master.knee.value = 10; master.ratio.value = 4; master.attack.value = 0.004; master.release.value = 0.2;
    master.connect(ctx.destination);
    var music = ctx.createGain(); music.connect(master);
    var fx = ctx.createGain(); fx.gain.value = 0.9; fx.connect(master);
    var crowd = ctx.createGain(); crowd.connect(master);
    // Studio microphones: a touch of warmth and presence, gentle compression and a small room, like a real radio studio.
    var studio = ctx.createGain(), hp = ctx.createBiquadFilter(), warm = ctx.createBiquadFilter(), pres = ctx.createBiquadFilter(), comp = ctx.createDynamicsCompressor(), room = ctx.createConvolver(), wet = ctx.createGain();
    hp.type = 'highpass'; hp.frequency.value = 75; warm.type = 'lowshelf'; warm.frequency.value = 170; warm.gain.value = 2.5; pres.type = 'peaking'; pres.frequency.value = 3200; pres.Q.value = 0.9; pres.gain.value = 2.5;
    comp.threshold.value = -22; comp.ratio.value = 3; comp.knee.value = 8; comp.attack.value = 0.006; comp.release.value = 0.15;
    var irn = Math.round(PC_SR * 0.32), ir = ctx.createBuffer(1, irn, PC_SR), ird = ir.getChannelData(0);
    for (var q = 0; q < irn; q++) ird[q] = (Math.random() * 2 - 1) * Math.pow(1 - q / irn, 3.2) * (q < 30 ? q / 30 : 1);
    room.buffer = ir; wet.gain.value = 0.09;
    studio.connect(hp); hp.connect(warm); warm.connect(pres); pres.connect(comp); comp.connect(master); comp.connect(room); room.connect(wet); wet.connect(master);
    var groundIn = pcLineChain(ctx, master, false), phoneIn = pcLineChain(ctx, master, true);
    // Music dips under speech ("ducking"); the crowd dips a little under the commentary.
    var duck = function (gainNode, low, high) {
      gainNode.gain.setValueAtTime(high, 0);
      plan.forEach(function (p) { if (p[0] !== 'voice') return; var s = p[1], e = s + p[2].audio.length / PC_SR; gainNode.gain.setTargetAtTime(low, Math.max(0, s - 0.15), 0.08); gainNode.gain.setTargetAtTime(high, e + 0.05, 0.25); });
    };
    duck(music, kind === 'ident' || kind === 'outro' ? 0.3 : 0.45, 1);
    duck(crowd, 0.55, 1);
    // Music and effects for this kind of segment.
    if (kind === 'ident') pcTheme(ctx, music, 0.05, 0, 0.9);
    else if (lead) pcSting(ctx, fx, kind, 0.1);
    if (kind === 'welcome') pcBed(ctx, music, 0, Math.min(total, 26), 0.32);
    if (kind === 'cold') { pcBed(ctx, music, 0, total, 0.14); pcRiser(ctx, fx, total - 1.05, 1.0, 0.14); }
    if (kind === 'outro') { pcBed(ctx, music, 0, musicEnd + 0.6, 0.3); pcTheme(ctx, music, musicEnd + 0.3, 2, 0.95); }
    if (kind === 'fulltime') pcBed(ctx, music, stingLen, Math.max(4, Math.min(total - stingLen, 20)), 0.12);
    plan.forEach(function (p) { if (p[0] === 'swoosh') pcSwoosh(ctx, fx, p[1], 0.18, p[2]); });
    (ground || []).forEach(function (gr) { pcCrowd(ctx, crowd, gr[0], Math.max(1, gr[1] - gr[0] + 0.6), 0.7, roars.filter(function (r) { return r >= gr[0] && r <= gr[1] + 1; })); });
    roars.filter(function (r) { return !(ground || []).some(function (gr) { return r >= gr[0] && r <= gr[1] + 1; }); }).forEach(function (r) { pcCrowd(ctx, crowd, r - 0.2, 3.6, 0.5, [r]); });
    if (phoneAt !== null) { pcRing(ctx, fx, phoneAt, 0.12); pcBeep(ctx, fx, phoneAt + 1.2, 2200, 0.02, 0.1, 'square'); }
    ticks.forEach(function (tk) { for (var x = 0; x < tk[1] * 2; x++) pcTick(ctx, fx, tk[0] + x * 0.5, 0.35, x % 2); });
    dings.forEach(function (d) { pcBell(ctx, fx, d, 0.1); });
    // The voices.
    plan.forEach(function (p) {
      if (p[0] !== 'voice') return;
      var c = p[2], buf = ctx.createBuffer(1, c.audio.length, PC_SR);
      buf.getChannelData(0).set(c.audio);
      var s = ctx.createBufferSource(); s.buffer = buf;
      var g = ctx.createGain(); g.gain.value = pcLevel(c.audio) * (c.kind === 'studio' ? 1 : 0.85) * (p[3] || 1);
      s.connect(g); g.connect(c.kind === 'ground' ? groundIn : c.kind === 'phone' ? phoneIn : studio);
      s.start(p[1]);
    });
    return pcRender(ctx).then(function (audio) {
      var peak = 0; for (var i = 0; i < audio.length; i++) { var a = Math.abs(audio[i]); if (a > peak) peak = a; }
      if (peak > 0.9) { var k = 0.9 / peak; for (var j = 0; j < audio.length; j++) audio[j] *= k; }
      return { audio: audio, dur: audio.length / PC_SR, times: times };
    });
  }

  /* ---- files ---- */
  function pcLame() {
    if (window.lamejs) return Promise.resolve(window.lamejs);
    if (pcLame.p) return pcLame.p;
    pcLame.p = new Promise(function (resolve) {
      var s = document.createElement('script'), done = false;
      var fin = function () { if (done) return; done = true; resolve(window.lamejs || null); };
      s.src = PC_LAME; s.async = true; s.onload = fin; s.onerror = fin; setTimeout(fin, 20000);
      document.head.appendChild(s);
    });
    return pcLame.p;
  }
  function pcInt16(a) { var o = new Int16Array(a.length); for (var i = 0; i < a.length; i++) { var x = Math.max(-1, Math.min(1, a[i])); o[i] = x < 0 ? x * 32768 : x * 32767; } return o; }
  // MP3 (64 kbps mono, constant bit rate, so pieces can simply be joined end to end). Yields to the page as it goes.
  function pcEncode(audio, kbps) {
    return pcLame().then(function (lame) {
      var pcm = pcInt16(audio);
      if (!lame) return { blob: pcWav(pcm), type: 'wav' };
      var enc = new lame.Mp3Encoder(1, PC_SR, kbps || 64), out = [], at = 0, block = PC_SR * 4;
      return new Promise(function (resolve) {
        (function step() {
          var end = Math.min(pcm.length, at + block);
          var b = enc.encodeBuffer(pcm.subarray(at, end)); if (b.length) out.push(new Uint8Array(b));
          at = end;
          if (at < pcm.length) { setTimeout(step, 0); return; }
          var f = enc.flush(); if (f.length) out.push(new Uint8Array(f));
          resolve({ blob: new Blob(out, { type: 'audio/mpeg' }), type: 'mp3' });
        })();
      });
    });
  }
  function pcWav(pcm) {
    var h = new DataView(new ArrayBuffer(44)), w = function (o, s) { for (var i = 0; i < s.length; i++) h.setUint8(o + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); h.setUint32(4, 36 + pcm.length * 2, true); w(8, 'WAVE'); w(12, 'fmt '); h.setUint32(16, 16, true); h.setUint16(20, 1, true); h.setUint16(22, 1, true);
    h.setUint32(24, PC_SR, true); h.setUint32(28, PC_SR * 2, true); h.setUint16(32, 2, true); h.setUint16(34, 16, true); w(36, 'data'); h.setUint32(40, pcm.length * 2, true);
    return new Blob([h.buffer, pcm.buffer], { type: 'audio/wav' });
  }
  // Recorded episodes are kept in this browser (IndexedDB 'lr-podcasts'), so they replay at once, even offline.
  function pcIdb(op, key, val) {
    return new Promise(function (resolve) {
      try {
        var rq = indexedDB.open('lr-podcasts', 1);
        rq.onupgradeneeded = function () { rq.result.createObjectStore('a'); };
        rq.onerror = function () { resolve(null); };
        rq.onsuccess = function () {
          try {
            var tx = rq.result.transaction('a', op === 'get' ? 'readonly' : 'readwrite'), st = tx.objectStore('a');
            var r = op === 'get' ? st.get(key) : op === 'del' ? st.delete(key) : st.put(val, key);
            r.onsuccess = function () { resolve(op === 'get' ? r.result || null : true); };
            r.onerror = function () { resolve(null); };
          } catch (e) { resolve(null); }
        };
      } catch (e) { resolve(null); }
    });
  }
