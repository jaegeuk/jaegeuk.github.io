/* Sounds made on the spot with Web Audio; nothing to download. */
(function () {
  'use strict';
  var ac = null, out = null, on = true, noise = null;
  try { on = localStorage.getItem('blocks-sound') !== 'off'; } catch (e) { /* storage off */ }
  function wake() {                      /* browsers only allow sound after a key, click or touch */
    if (!on) return;
    var C = window.AudioContext || window.webkitAudioContext;
    if (!ac && C) {
      ac = new C(); out = ac.createDynamicsCompressor(); var v = ac.createGain(); v.gain.value = 0.5; out.connect(v); v.connect(ac.destination);
      noise = ac.createBuffer(1, ac.sampleRate * 0.4, ac.sampleRate); var d = noise.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ac && ac.state === 'suspended') ac.resume().catch(function () {});
  }
  function ready() { return on && ac && ac.state === 'running'; }
  function tone(type, f0, f1, at, len, vol) {
    var t = ac.currentTime + at, o = ac.createOscillator(), v = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + len);
    v.gain.setValueAtTime(0.0001, t); v.gain.linearRampToValueAtTime(vol, t + 0.006); v.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(v); v.connect(out); o.start(t); o.stop(t + len + 0.02);
  }
  function hiss(freq, q, at, len, vol) {
    var t = ac.currentTime + at, s = ac.createBufferSource(), f = ac.createBiquadFilter(), v = ac.createGain();
    s.buffer = noise; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    v.gain.setValueAtTime(vol, t); v.gain.exponentialRampToValueAtTime(0.0001, t + len);
    s.connect(f); f.connect(v); v.connect(out); s.start(t); s.stop(t + len);
  }
  var S = {
    move: function () { hiss(2400, 3, 0, 0.03, 0.12); },
    rotate: function () { tone('triangle', 330, 520, 0, 0.07, 0.14); },
    land: function (hard) {                /* steel on steel */
      tone('sine', hard ? 120 : 95, 42, 0, 0.16, hard ? 0.7 : 0.4); hiss(700, 1, 0, 0.09, hard ? 0.45 : 0.22);
      if (hard) { tone('square', 415, 400, 0, 0.12, 0.05); tone('square', 623, 610, 0, 0.09, 0.03); }
    },
    clear: function (n, combo) {
      var base = 392 * Math.pow(2, Math.min(combo - 1, 6) / 12), steps = [1, 1.25, 1.5, 2, 2.5, 3];
      for (var i = 0; i <= n; i++) { tone('square', base * steps[i], base * steps[i], i * 0.07, 0.18, 0.13); tone('triangle', base * steps[i] * 2, base * steps[i] * 2, i * 0.07, 0.24, 0.12); }
      hiss(1300, 0.7, 0.05, 0.35, 0.2);
    },
    level: function () { [0, 0.42].forEach(function (a, i) { tone('sawtooth', 110, 108, a, i ? 0.8 : 0.3, 0.2); tone('sawtooth', 165, 162, a, i ? 0.8 : 0.3, 0.15); }); },   /* ship's horn */
    over: function () { [330, 262, 208, 131].forEach(function (f, i) { tone('square', f, f * 0.97, i * 0.16, 0.24, 0.12); }); tone('sine', 90, 36, 0.64, 0.6, 0.5); },
    start: function () { [262, 392, 523].forEach(function (f, i) { tone('square', f, f, i * 0.08, 0.12, 0.11); }); }
  };
  window.Sound = {
    wake: wake,
    play: function (name, a, b) { if (ready()) S[name](a, b); },
    on: function () { return on; },
    toggle: function () { on = !on; try { localStorage.setItem('blocks-sound', on ? 'on' : 'off'); } catch (e) { /* storage off */ } if (on) wake(); return on; }
  };
})();
