/* The harbour behind the board. The sky moves on by one time of day per level. */
(function () {
  'use strict';
  /*           sky top    middle     horizon    sea        far shore  light on water, stars 0-1, sun height (-1: moon) */
  var TIMES = [
    ['#27345f', '#8a5f86', '#f3a27a', '#37476f', '#2a3358', '#ffd0a0', 0.25, 0.10],   /* dawn */
    ['#2f7fb8', '#7ab8d6', '#d5ecea', '#246d8f', '#3f7590', '#ffffff', 0, 0.62],      /* day */
    ['#3b6ea6', '#a9b6b6', '#f6d391', '#33617f', '#4b6276', '#fff0c0', 0, 0.36],      /* afternoon */
    ['#45224f', '#c2483f', '#ffa24a', '#4c2747', '#331a3d', '#ffc06a', 0.05, 0.05],   /* sunset */
    ['#141a43', '#4a3a78', '#b0668f', '#232552', '#171a3c', '#e8a8d0', 0.55, -0.3],   /* dusk */
    ['#060a1c', '#0f1a3b', '#25406e', '#0c1733', '#080e22', '#b8d0ff', 1, -0.6]       /* night */
  ].map(function (t) { return t.map(function (v) { return typeof v === 'string' ? rgb(v) : v; }); });
  function rgb(h) { return [1, 3, 5].map(function (i) { return parseInt(h.substr(i, 2), 16); }); }
  function css(c, a) { return 'rgba(' + c.map(Math.round).join(',') + ',' + (a === undefined ? 1 : a) + ')'; }
  function mix(a, b, k) { return Array.isArray(a) ? a.map(function (v, i) { return v + (b[i] - v) * k; }) : a + (b - a) * k; }

  var cv = document.getElementById('scene'), g = cv.getContext('2d'), w = 0, h = 0, deck = 0, boardW = 0, stars = [], stock = [];
  var now = TIMES[0], from = now, to = now, k = 1, lastDraw = -1e9, clock = 0;
  var seed = 7; function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
  for (var i = 0; i < 90; i++) stars.push([rnd(), rnd() * 0.6, 0.5 + rnd() * 1.1, rnd() * 6]);
  for (i = 0; i < 46; i++) stock.push(1 + Math.floor(rnd() * 4));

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

  function crane(x, base, s, color, lit) {       /* a ship-to-shore crane, seen from the side */
    g.strokeStyle = g.fillStyle = color; g.lineWidth = Math.max(2, s * 0.045); g.beginPath();
    [[-0.28, 0, -0.2, -1], [0.28, 0, 0.2, -1], [-0.24, -0.45, 0.24, -0.45], [-0.95, -1, 0.6, -1], [-0.2, -1, 0, -1.42], [0.2, -1, 0, -1.42],
      [0, -1.42, -0.9, -1], [0, -1.42, 0.55, -1], [-0.24, -0.45, 0.2, -1]].forEach(function (l) { g.moveTo(x + l[0] * s, base + l[1] * s); g.lineTo(x + l[2] * s, base + l[3] * s); });
    g.stroke();
    if (lit > 0.3) { g.fillStyle = 'rgba(255,90,70,' + lit * (0.55 + 0.45 * Math.sin(clock / 700 + x)) + ')'; g.beginPath(); g.arc(x, base - s * 1.44, 2.5, 0, 7); g.arc(x - s * 0.95, base - s, 2, 0, 7); g.fill(); }
  }

  function draw(t, still) {
    if (k < 1) { k = Math.min(1, k + Math.min(80, t - clock) / 1800); now = to.map(function (v, i) { return mix(from[i], v, k); }); }
    clock = t;
    if (t - lastDraw < 50 || (still && k >= 1 && lastDraw > 0)) return;
    lastDraw = t;
    var hz = Math.max(h * 0.55, Math.min(deck - 24, h * 0.8)), sky = g.createLinearGradient(0, 0, 0, hz), dark = now[6];
    sky.addColorStop(0, css(now[0])); sky.addColorStop(0.6, css(now[1])); sky.addColorStop(1, css(now[2]));
    g.fillStyle = sky; g.fillRect(0, 0, w, hz);
    if (dark > 0.02) stars.forEach(function (s) {
      g.fillStyle = 'rgba(255,255,255,' + dark * (0.55 + 0.35 * Math.sin(t / 900 + s[3])) + ')'; g.fillRect(s[0] * w, s[1] * hz, s[2], s[2]);
    });
    /* sun, or the moon after dark */
    var moon = now[7] < 0, sx = w * 0.9, sy = hz - hz * Math.abs(now[7]) - 8, r = Math.max(20, Math.min(w, h) * (moon ? 0.035 : 0.055));
    var halo = g.createRadialGradient(sx, sy, r * 0.5, sx, sy, r * 5);
    halo.addColorStop(0, css(now[5], 0.38)); halo.addColorStop(1, css(now[5], 0));
    g.fillStyle = halo; g.fillRect(sx - r * 5, Math.max(0, sy - r * 5), r * 10, Math.min(hz, sy + r * 5) - Math.max(0, sy - r * 5));
    g.save(); g.beginPath(); g.rect(0, 0, w, hz); g.clip();
    g.fillStyle = css(now[5]); g.beginPath(); g.arc(sx, sy, r, 0, 7); g.fill();
    /* far quay: stacked containers and cranes */
    var u = Math.max(10, Math.min(20, w / 60)), n = Math.ceil(w / (u * 2.2)), far = css(now[4]);
    g.fillStyle = far;
    for (var i = 0; i < n; i++) { var c = stock[i % stock.length]; g.fillRect(i * u * 2.2, hz - 6 - c * u * 0.8, u * 2.1, c * u * 0.8 + 6); }
    if (dark > 0.3) for (i = 0; i < n; i += 3) { g.fillStyle = 'rgba(255,214,130,' + dark * 0.75 + ')'; g.fillRect(i * u * 2.2 + u, hz - 4 - stock[i % stock.length] * u * 0.5, 3, 3); }
    var cs = Math.min(h * 0.26, w * 0.17);
    crane(w * 0.09, hz, cs, far, dark); crane(w * 0.24, hz, cs * 0.8, far, dark); crane(w * 0.8, hz, cs * 0.95, far, dark);
    g.restore();
    /* sea */
    var sea = g.createLinearGradient(0, hz, 0, h); sea.addColorStop(0, css(mix(now[3], now[2], 0.28))); sea.addColorStop(0.35, css(now[3])); sea.addColorStop(1, css(mix(now[3], [0, 0, 0], 0.35)));
    g.fillStyle = sea; g.fillRect(0, hz, w, h - hz);
    for (i = 0; i < 16; i++) {                       /* light broken up on the water */
      var y = hz + 5 + i * i * 0.9 + i * 3, ww = r * (0.8 + i * 0.16) * (0.75 + 0.25 * Math.sin(t / 500 + i * 1.7)); if (y > h) break;
      g.fillStyle = css(now[5], 0.4 - i * 0.02); g.fillRect(sx - ww + Math.sin(t / 700 + i) * 4, y, ww * 2, 2);
    }
    /* the ship under the board */
    var cx = w / 2, half = Math.min(boardW / 2 + Math.max(60, w * 0.16), w * 0.56), bot = Math.max(deck + 34, h - 14), bow = Math.min(70, half * 0.25);
    g.fillStyle = '#1c2436'; g.beginPath(); g.moveTo(cx - half, deck - 10); g.lineTo(cx + half + bow * 0.5, deck - 10); g.lineTo(cx + half - bow * 0.6, bot + 20); g.lineTo(cx - half + bow * 0.4, bot + 20); g.closePath(); g.fill();
    g.fillStyle = '#b23a2c'; g.beginPath(); g.moveTo(cx - half + bow * 0.24, bot - 8); g.lineTo(cx + half - bow * 0.28, bot - 8); g.lineTo(cx + half - bow * 0.6, bot + 20); g.lineTo(cx - half + bow * 0.4, bot + 20); g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.75)'; g.fillRect(cx - half + 2, deck - 10, half * 2 + bow * 0.5 - 6, 2);
    /* near waves over the hull */
    for (var q = 0; q < 2; q++) {
      g.fillStyle = css(mix(now[3], q ? [0, 0, 0] : now[2], q ? 0.25 : 0.12)); g.beginPath(); g.moveTo(0, h);
      for (var x = 0; x <= w + 12; x += 12) g.lineTo(x, bot + 2 + q * 6 + Math.sin(x / 46 + t / (q ? 900 : -1200) + q * 2) * 3);
      g.lineTo(w, h); g.fill();
    }
  }
  window.Scene = { resize: resize, time: time, draw: draw };
})();
