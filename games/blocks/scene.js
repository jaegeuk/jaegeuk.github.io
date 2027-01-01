/* The harbour behind the board. The sky moves on by one time of day per level. */
(function () {
  'use strict';
  /*  sky: top, middle, horizon;  sea;  far shore;  light;  stars 0-1;  sun height (-: moon);  cloud colour */
  var TIMES = [
    ['#3a4a94', '#c584b4', '#ffcfa6', '#5b6bb0', '#5d5694', '#ffe6c2', 0.2, 0.13, '#ffd9d2'],   /* dawn */
    ['#3f9fe6', '#9fdcf5', '#effaf0', '#2f97c8', '#6fa8cc', '#fffbe6', 0, 0.66, '#ffffff'],     /* day */
    ['#5596da', '#c4dce2', '#ffe7ab', '#4590ba', '#7f97ba', '#fff3c4', 0, 0.38, '#fff6e0'],     /* afternoon */
    ['#4b2f86', '#ea6385', '#ffbf68', '#7a4684', '#64305f', '#ffe0a0', 0.05, 0.1, '#ff9f9a'],   /* sunset */
    ['#1f2670', '#7552ae', '#ee9cb9', '#40409a', '#362d72', '#ffdcee', 0.6, -0.42, '#a77cc4'],  /* dusk */
    ['#08103a', '#1b2f74', '#4a70b8', '#16296a', '#10204e', '#e6eeff', 1, -0.68, '#3a4f92']     /* night */
  ].map(function (t) { return t.map(function (v) { return typeof v === 'string' ? rgb(v) : v; }); });
  var PAINTS = ['#f2705e', '#f7bd45', '#45c48e', '#4ba6ee', '#a583ea', '#f59ac0'].map(rgb), WHITE = [255, 255, 255], BLACK = [0, 0, 0];
  function rgb(h) { return [1, 3, 5].map(function (i) { return parseInt(h.substr(i, 2), 16); }); }
  function css(c, a) { return 'rgba(' + c.map(Math.round).join(',') + ',' + (a === undefined ? 1 : a) + ')'; }
  function mix(a, b, k) { return Array.isArray(a) ? a.map(function (v, i) { return v + (b[i] - v) * k; }) : a + (b - a) * k; }

  var cv = document.getElementById('scene'), g = cv.getContext('2d'), w = 0, h = 0, deck = 0, boardW = 0, stars = [], stock = [], clouds = [], rockets = [], party = 0;
  var now = TIMES[0], from = now, to = now, k = 1, lastDraw = -1e9, clock = 0;
  var seed = 7; function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
  for (var i = 0; i < 110; i++) stars.push([rnd(), rnd() * 0.75, 0.6 + rnd() * 1.2, rnd() * 6]);
  for (i = 0; i < 60; i++) stock.push([1 + Math.floor(rnd() * 3.4), Math.floor(rnd() * 6)]);
  for (i = 0; i < 7; i++) clouds.push([rnd(), 0.08 + rnd() * 0.5, 0.6 + rnd() * 0.8, 0.3 + rnd() * 0.7]);

  function resize(deckY, bw) {
    var d = Math.min(2, window.devicePixelRatio || 1);
    w = window.innerWidth; h = window.innerHeight; deck = deckY; boardW = bw;
    cv.width = w * d; cv.height = h * d; g.setTransform(d, 0, 0, d, 0, 0);
    lastDraw = -1e9;
  }
  function time(level, instant) {
    var t = TIMES[(level - 1) % TIMES.length];
    if (t === to) return;
    from = now; to = t; k = instant ? 1 : 0; if (instant) now = t;
    lastDraw = -1e9;
  }
  function disc(x, y, r) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  function cloud(x, y, s) {
    g.beginPath(); g.moveTo(x - s, y); g.arc(x - s * 0.55, y - s * 0.12, s * 0.3, Math.PI, Math.PI * 1.6); g.arc(x - s * 0.05, y - s * 0.3, s * 0.42, Math.PI * 1.1, Math.PI * 1.8);
    g.arc(x + s * 0.5, y - s * 0.14, s * 0.3, Math.PI * 1.4, Math.PI * 2); g.quadraticCurveTo(x + s * 1.05, y, x + s * 0.8, y); g.closePath(); g.fill();
  }
  function hills(base, size, wave, shift, color) {
    g.fillStyle = color; g.beginPath(); g.moveTo(0, base);
    for (var x = 0; x <= w + 16; x += 16) g.lineTo(x, base - size * (0.5 + 0.3 * Math.sin(x / wave + shift) + 0.2 * Math.sin(x / wave * 2.3 + shift * 2)));
    g.lineTo(w, base); g.fill();
  }
  function crane(x, base, s, color, lit) {       /* a ship-to-shore crane, seen from the side */
    g.strokeStyle = g.fillStyle = color; g.lineCap = 'round';
    function lines(width, l) { g.lineWidth = Math.max(1, s * width); g.beginPath(); l.forEach(function (q) { g.moveTo(x + q[0] * s, base + q[1] * s); g.lineTo(x + q[2] * s, base + q[3] * s); }); g.stroke(); }
    lines(0.032, [[-0.24, 0, -0.2, -1], [0.24, 0, 0.2, -1], [-0.22, -0.48, 0.22, -0.48], [-0.2, -1, 0, -1.4], [0.2, -1, 0, -1.4]]);
    lines(0.045, [[-0.95, -1, 0.55, -1]]);
    lines(0.01, [[0, -1.4, -0.9, -1], [0, -1.4, -0.5, -1], [0, -1.4, 0.5, -1], [-0.22, -0.48, 0.2, -1]]);
    g.beginPath(); g.roundRect(x + s * 0.24, base - s * 1.14, s * 0.24, s * 0.13, s * 0.02); g.roundRect(x - s * 0.62, base - s * 0.99, s * 0.1, s * 0.1, s * 0.02); g.fill();
    g.fillRect(x - s * 0.575, base - s * 0.9, 1, s * 0.3); g.fillRect(x - s * 0.66, base - s * 0.62, s * 0.18, s * 0.07);
    if (lit > 0.3) { g.fillStyle = 'rgba(255,120,110,' + lit * (0.6 + 0.4 * Math.sin(clock / 700 + x)) + ')'; disc(x, base - s * 1.41, 2.2); disc(x - s * 0.95, base - s, 1.8); }
  }
  function boat(x, y, s, t) {                    /* a small sailing boat crossing the bay */
    y += Math.sin(t / 900) * 1.5;
    g.fillStyle = css(mix(now[5], WHITE, 0.5)); g.beginPath(); g.moveTo(x, y - s * 1.5); g.lineTo(x, y - s * 0.2); g.lineTo(x + s * 0.8, y - s * 0.2); g.fill();
    g.fillStyle = css(mix(rgb('#f2705e'), now[3], 0.2)); g.beginPath(); g.moveTo(x - s * 0.1, y - s * 1.3); g.lineTo(x - s * 0.1, y - s * 0.2); g.lineTo(x - s * 0.6, y - s * 0.2); g.fill();
    g.fillStyle = css(mix(now[4], BLACK, 0.25)); g.beginPath(); g.moveTo(x - s * 0.9, y - s * 0.1); g.lineTo(x + s, y - s * 0.1); g.quadraticCurveTo(x + s * 0.7, y + s * 0.3, x + s * 0.3, y + s * 0.3); g.lineTo(x - s * 0.5, y + s * 0.3); g.fill();
  }
  function fireworks(t, hz) {
    if (t < party && Math.random() < 0.11) {
      var c = PAINTS[Math.floor(Math.random() * 6)], x = w * (0.08 + Math.random() * 0.84), y = hz * (0.1 + Math.random() * 0.45), n = 34, p = [];
      for (var i = 0; i < n; i++) { var a = i / n * 6.283, v = (i % 2 ? 1 : 0.62) * (0.9 + Math.random() * 0.2); p.push([Math.cos(a) * v, Math.sin(a) * v]); }
      rockets.push({ x: x, y: y, t: t, c: mix(c, WHITE, 0.25), p: p, r: Math.min(w, h) * (0.1 + Math.random() * 0.09) });
    }
    rockets = rockets.filter(function (f) { return t - f.t < 1500; });
    rockets.forEach(function (f) {
      var a = (t - f.t) / 1500, e = 1 - Math.pow(1 - a, 3);
      g.fillStyle = css(f.c, (1 - a) * 0.95);
      f.p.forEach(function (q) { for (var j = 0; j < 3; j++) { var d = f.r * Math.max(0, e - j * 0.07); g.beginPath(); g.arc(f.x + q[0] * d, f.y + q[1] * d + a * a * f.r * 0.5, (2.4 - j * 0.6) * (1 - a * 0.5), 0, 7); g.fill(); } });
    });
  }

  function draw(t, still) {
    if (k < 1) { k = Math.min(1, k + Math.min(80, t - clock) / 1800); now = to.map(function (v, i) { return mix(from[i], v, k); }); }
    clock = t;
    var busy = rockets.length || t < party;
    if (t - lastDraw < (busy ? 30 : 50) || (still && k >= 1 && lastDraw > 0)) return;
    lastDraw = t;
    var hz = Math.max(h * 0.55, Math.min(deck - 30, h * 0.79)), sky = g.createLinearGradient(0, 0, 0, hz), dark = now[6], i, x, y;
    sky.addColorStop(0, css(now[0])); sky.addColorStop(0.58, css(now[1])); sky.addColorStop(1, css(now[2]));
    g.fillStyle = sky; g.fillRect(0, 0, w, hz + 1);
    if (dark > 0.02) stars.forEach(function (s) { g.fillStyle = 'rgba(255,255,255,' + dark * (0.5 + 0.4 * Math.sin(t / 900 + s[3])) + ')'; disc(s[0] * w, s[1] * hz, s[2]); });

    /* sun, or the moon after dark */
    var moon = now[7] < 0, sx = w * 0.9, sy = hz - hz * Math.abs(now[7]) - 8, r = Math.max(22, Math.min(w, h) * (moon ? 0.042 : 0.058)), R = r * 7;
    g.save(); g.beginPath(); g.rect(0, 0, w, hz); g.clip();
    var halo = g.createRadialGradient(sx, sy, r * 0.6, sx, sy, R); halo.addColorStop(0, css(now[5], 0.55)); halo.addColorStop(0.3, css(now[5], 0.18)); halo.addColorStop(1, css(now[5], 0));
    g.fillStyle = halo; g.fillRect(sx - R, sy - R, R * 2, R * 2);
    g.fillStyle = css(now[5]); disc(sx, sy, r);
    if (moon) { g.fillStyle = css(mix(now[5], now[1], 0.22)); disc(sx - r * 0.3, sy - r * 0.2, r * 0.2); disc(sx + r * 0.3, sy + r * 0.25, r * 0.26); disc(sx + r * 0.2, sy - r * 0.45, r * 0.12); }
    clouds.forEach(function (c) {
      var s = Math.max(50, Math.min(130, w * 0.09)) * c[2]; x = ((c[0] * (w + s * 4) + t * 0.004 * c[3]) % (w + s * 4)) - s * 2;
      g.fillStyle = css(now[8], 0.28 + 0.3 * c[3]); cloud(x, c[1] * hz, s);
    });
    fireworks(t, hz);

    /* hills in the haze, then the quay with its containers and cranes */
    hills(hz, h * 0.15, 190, 1.2, css(mix(now[4], now[2], 0.66))); hills(hz, h * 0.085, 120, 4, css(mix(now[4], now[2], 0.42)));
    var cs = Math.min(h * 0.27, w * 0.17), far = css(mix(now[4], now[2], 0.08));
    crane(w * 0.1, hz, cs, far, dark); crane(w * 0.245, hz, cs * 0.78, far, dark); crane(w * 0.79, hz, cs * 0.92, far, dark);
    var u = Math.max(9, Math.min(17, w / 75)), n = Math.ceil(w / (u * 2.5)) + 1;
    for (i = 0; i < n; i++) for (var j = 0, c = stock[i % stock.length]; j < c[0]; j++) {
      g.fillStyle = css(mix(now[4], PAINTS[(c[1] + j * 2) % 6], 0.3)); g.beginPath(); g.roundRect(i * u * 2.5, hz - 5 - (j + 1) * u, u * 2.38, u - 1.2, 2); g.fill();
    }
    g.fillStyle = css(mix(now[4], BLACK, 0.18)); g.fillRect(0, hz - 5, w, 5);
    if (dark > 0.3) for (i = 0; i < n; i += 2) { x = i * u * 2.5 + u; g.fillStyle = 'rgba(255,222,150,' + dark * 0.2 + ')'; disc(x, hz - 5, 6); g.fillStyle = 'rgba(255,232,180,' + dark + ')'; disc(x, hz - 5, 1.6); }
    if (dark < 0.3) {                            /* gulls by day */
      g.strokeStyle = css(mix(now[4], BLACK, 0.1), 0.75 * (1 - dark * 3)); g.lineWidth = 1.6;
      for (i = 0; i < 4; i++) { x = ((t * 0.018 + i * 170 + (i % 2) * 60) % (w + 200)) - 100; y = hz * (0.3 + 0.07 * i) + Math.sin(t / 1400 + i * 2) * 14; var f = 3 + Math.sin(t / 130 + i * 2) * 2.4; g.beginPath(); g.moveTo(x - 8, y - f); g.quadraticCurveTo(x - 3, y - f * 0.7, x, y); g.quadraticCurveTo(x + 3, y - f * 0.7, x + 8, y - f); g.stroke(); }
    }
    g.restore();

    /* sea */
    var sea = g.createLinearGradient(0, hz, 0, h); sea.addColorStop(0, css(mix(now[3], now[2], 0.45))); sea.addColorStop(0.3, css(now[3])); sea.addColorStop(1, css(mix(now[3], BLACK, 0.3)));
    g.fillStyle = sea; g.fillRect(0, hz, w, h - hz);
    g.fillStyle = css(now[5]);
    for (i = 0; i < 18; i++) {                   /* light broken up on the water */
      y = hz + 5 + i * i * 0.8 + i * 3; if (y > h) break;
      var ww = r * (0.5 + i * 0.17) * (0.7 + 0.3 * Math.sin(t / 500 + i * 1.7)); g.globalAlpha = 0.6 - i * 0.03; g.beginPath(); g.roundRect(sx - ww + Math.sin(t / 700 + i) * 5, y, ww * 2, 2.4, 1.2); g.fill();
    }
    for (i = 0; i < 34; i++) { var q = stars[i]; y = hz + 8 + q[1] * 1.3 * (h - hz); g.globalAlpha = 0.28 * Math.max(0, Math.sin(t / 800 + q[3] * 3)); g.beginPath(); g.roundRect(q[0] * w, y, 10 + q[2] * 12, 2, 1); g.fill(); }
    g.globalAlpha = 1;
    boat(w - ((t * 0.006) % (w + 120)) + 60, hz + Math.max(12, (h - hz) * 0.13), Math.max(11, Math.min(18, w / 60)), t);

    /* the ship under the board */
    var cx = w / 2, half = Math.min(boardW / 2 + Math.max(60, w * 0.16), w * 0.56), bot = Math.max(deck + 34, h - 14), bow = Math.min(80, half * 0.27), L = cx - half, E = cx + half, top = deck - 10;
    function hull(a, b0) { var ka = (a - top) / (bot + 20 - top), kb = (b0 - top) / (bot + 20 - top); g.beginPath(); g.moveTo(L + bow * 0.4 * ka, a); g.lineTo(E + bow * 0.55 - bow * 1.15 * ka, a); g.lineTo(E + bow * 0.55 - bow * 1.15 * kb, b0); g.lineTo(L + bow * 0.4 * kb, b0); g.closePath(); g.fill(); }
    var room = w > 700 && half - boardW / 2 > 90 && L > 0;
    if (room) {                                  /* bridge at the stern */
      var bx = L + 14, bw = Math.min(86, half - boardW / 2 - 26), lit = dark > 0.3 || now[7] < 0.2;
      g.fillStyle = '#f4f6fc'; g.beginPath(); g.roundRect(bx, top - 40, bw, 42, [6, 6, 0, 0]); g.roundRect(bx + bw * 0.12, top - 64, bw * 0.7, 26, [6, 6, 0, 0]); g.fill();
      g.fillStyle = css(mix(now[4], BLACK, 0.1), 0.16); g.fillRect(bx, top - 40, bw, 3);
      g.fillStyle = lit ? '#ffdf94' : '#5f86bd';
      for (i = 0; i < 3; i++) { g.beginPath(); g.roundRect(bx + bw * (0.2 + i * 0.2), top - 57, bw * 0.14, 9, 2); g.fill(); }
      for (i = 0; i < 4; i++) disc(bx + bw * (0.17 + i * 0.22), top - 19, 4);
      g.fillStyle = '#f2705e'; g.beginPath(); g.roundRect(bx + bw * 0.3, top - 88, bw * 0.24, 26, 3); g.fill(); g.fillStyle = '#fff'; g.fillRect(bx + bw * 0.3, top - 80, bw * 0.24, 5);
      for (i = 0; i < 4; i++) { var a = ((t / 3200 + i / 4) % 1); g.fillStyle = css(mix(now[8], WHITE, 0.3), 0.45 * (1 - a)); disc(bx + bw * 0.42 - a * 34, top - 92 - a * 46, 4 + a * 11); }
    }
    var steel = g.createLinearGradient(0, top, 0, bot); steel.addColorStop(0, '#3d548f'); steel.addColorStop(1, '#26355f');
    g.fillStyle = steel; hull(top, bot + 20);
    g.fillStyle = '#f4f6fc'; hull(top, top + 5);
    if (bot - 10 > top + 26) { g.fillStyle = 'rgba(255,255,255,0.85)'; hull(bot - 13, bot - 10); }
    g.fillStyle = '#e2604f'; hull(bot - 10, bot + 20);
    if (bot - top > 44) for (i = 0; i < Math.floor(half / 26); i++) { x = L + 44 + i * 52; if (x > E - bow) break; g.fillStyle = 'rgba(255,255,255,0.75)'; disc(x, (top + bot) / 2 - 2, 4.6); g.fillStyle = dark > 0.3 ? '#ffdf94' : '#25355e'; disc(x, (top + bot) / 2 - 2, 3); }

    /* near waves over the hull */
    for (i = 0; i < 3; i++) {
      g.fillStyle = css(mix(now[3], i === 0 ? mix(now[2], WHITE, 0.3) : BLACK, [0.4, 0.06, 0.24][i]), i === 0 ? 0.75 : 1); g.beginPath(); g.moveTo(0, h);
      for (x = 0; x <= w + 10; x += 10) g.lineTo(x, bot - 1 + i * 5 + Math.sin(x / [38, 52, 44][i] + t / [1100, -1300, 900][i] + i * 2) * 3);
      g.lineTo(w, h); g.fill();
    }
  }
  window.Scene = { resize: resize, time: time, draw: draw, celebrate: function (ms) { party = performance.now() + ms; } };
})();
