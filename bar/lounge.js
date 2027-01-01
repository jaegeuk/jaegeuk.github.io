// Quiet lounge music, played live by the browser: electric piano, soft bass and a brushed
// cymbal over slow jazz chords. Nothing is recorded or downloaded, and it never repeats exactly.
(function () {
  'use strict';
  var BEAT = 60 / 63;
  /* bass note, then the chord; one bar each */
  var SONGS = [
    [[38, 53, 57, 60, 64], [43, 53, 57, 59, 64], [36, 52, 55, 59, 62], [45, 55, 59, 60, 64]],
    [[41, 52, 57, 60, 67], [40, 55, 59, 62, 67], [38, 53, 57, 60, 64], [43, 53, 57, 60, 64]],
    [[45, 55, 59, 60, 64], [38, 53, 57, 60, 65], [43, 53, 59, 62, 64], [36, 52, 55, 59, 64]]
  ];
  var TUNE = [67, 69, 72, 74, 76, 79, 81, 84];
  function hz(n) { return 440 * Math.pow(2, (n - 69) / 12); }

  window.LOUNGE = function (ctx, out) {
    var dry = ctx.createGain(), wet = ctx.createGain(), room = ctx.createConvolver(), soft = ctx.createBiquadFilter(), calm = ctx.createDynamicsCompressor();
    var n = Math.floor(ctx.sampleRate * 2.6), ir = ctx.createBuffer(2, n, ctx.sampleRate);
    for (var c = 0; c < 2; c++) {
      var d = ir.getChannelData(c), low = 0;
      for (var i = 0; i < n; i++) { low += ((Math.random() * 2 - 1) - low) * 0.35; d[i] = low * Math.pow(1 - i / n, 3); }
    }
    room.buffer = ir; wet.gain.value = 0.5; dry.gain.value = 0.8;
    soft.type = 'lowpass'; soft.frequency.value = 3200;
    dry.connect(soft); wet.connect(room); room.connect(soft); soft.connect(calm); calm.connect(out);
    var hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), h = hiss.getChannelData(0);
    for (i = 0; i < h.length; i++) h[i] = Math.random() * 2 - 1;

    function voice(t, freq, type, level, attack, len, pan) {
      var o = ctx.createOscillator(), g = ctx.createGain(), p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      o.type = type; o.frequency.value = freq;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      o.connect(g);
      if (p) { p.pan.value = pan; g.connect(p); g = p; }
      g.connect(dry); g.connect(wet); o.start(t); o.stop(t + len + 0.05);
    }
    function keys(t, note, level, len, pan) {
      voice(t, hz(note), 'sine', level, 0.012, len, pan);
      voice(t, hz(note) * 2.001, 'sine', level * 0.22, 0.006, len * 0.5, pan);
      voice(t, hz(note) * 4, 'sine', level * 0.05, 0.003, 0.35, pan);
    }
    function brush(t, level) {
      var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = hiss; f.type = 'bandpass'; f.frequency.value = 5200; f.Q.value = 0.6;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + 0.04); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
      s.connect(f); f.connect(g); g.connect(dry); s.start(t, Math.random() * 0.5, 0.4);
    }
    var bar = 0, song = 0, at = 3;
    return {
      length: BEAT * 4,
      bar: function (t) {
        if (bar && bar % 8 === 0) song = (song + 1 + Math.floor(Math.random() * 2)) % SONGS.length;
        var ch = SONGS[song][bar % 4], rest = bar % 8 === 7;
        voice(t, hz(ch[0]), 'sine', 0.2, 0.03, BEAT * 3.4, 0);
        voice(t, hz(ch[0]) * 2, 'triangle', 0.03, 0.03, BEAT * 2, 0);
        if (Math.random() < 0.6) voice(t + BEAT * 2.5, hz(ch[0] + 12), 'sine', 0.09, 0.03, BEAT * 1.4, 0);
        for (var i = 1; i < 5; i++) keys(t + i * 0.035 + Math.random() * 0.02, ch[i], 0.075, BEAT * 4.6, (i - 2.5) * 0.25);
        if (Math.random() < 0.5) for (i = 2; i < 5; i++) keys(t + BEAT * 2.5 + i * 0.02, ch[i], 0.035, BEAT * 2, (i - 3) * 0.3);
        if (!rest) for (i = 0; i < 4; i++) {
          if (Math.random() > (i === 0 ? 0.35 : 0.5)) continue;
          at = Math.max(0, Math.min(TUNE.length - 1, at + Math.floor(Math.random() * 5) - 2));
          keys(t + BEAT * (i + (Math.random() < 0.35 ? 0.62 : 0)) + Math.random() * 0.02, TUNE[at], 0.05 + Math.random() * 0.025, BEAT * 2.6, 0.2);
        }
        for (i = 0; i < 4; i++) { brush(t + BEAT * i, i % 2 ? 0.02 : 0.009); if (i % 2) brush(t + BEAT * (i + 0.64), 0.007); }
        bar++;
      }
    };
  };
})();
