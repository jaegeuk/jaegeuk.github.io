/* One playing field: the rules, the title-screen player and the drawing. blocks.js runs one of these per player. */
(function () {
  'use strict';
  var W = 12, H = 24;
  var FIRST = 115, REPEAT = 24;          /* ms before a held direction repeats, and between repeats */
  var STEP_FIRST = 220, STEP = 110;      /* the same for going down one cell at a time */
  var LOCK = 400, CLEAR = 230, DROPIN = 90, PER_LEVEL = 8;
  var POINTS = [0, 100, 250, 450, 700, 1000];
  var SEND = [0, 0, 1, 2, 4, 5];         /* rows a rival gets for clearing this many at once */
  var HASTE = 40000;                     /* in a match everybody speeds up one level this often */
  var calm = matchMedia('(prefers-reduced-motion: reduce)');

  /* ---- pieces: drawn in a square box so turning stays in place ---- */
  var SHAPES = {
    bar3: ['...', '###', '...'], corner: ['#.', '##'],
    bar4: ['....', '####', '....', '....'], square: ['##', '##'], tee: ['.#.', '###', '...'],
    ell: ['..#', '###', '...'], jay: ['#..', '###', '...'], ess: ['.##', '##.', '...'], zed: ['##.', '.##', '...'],
    flag: ['##.', '###', '...'], gulf: ['.##', '###', '...'], cup: ['#.#', '###', '...']
  };
  var SMALL = ['bar3', 'corner', 'bar4', 'square', 'tee', 'ell', 'jay', 'ess', 'zed'], BIG = ['flag', 'gulf', 'cup'];
  var COLOR = { bar3: 3, corner: 0, bar4: 1, square: 4, tee: 2, ell: 5, jay: 1, ess: 0, zed: 3, flag: 4, gulf: 2, cup: 5 };
  var INK = ['#f2705e', '#f7bd45', '#45c48e', '#4ba6ee', '#a583ea', '#f59ac0', '#76839f'];        /* the last one: freight from a rival, or a stopped pile */
  var KICKS = [[0, 0], [-1, 0], [1, 0], [0, -1], [-1, -1], [1, -1], [-2, 0], [2, 0]];

  function cells(name) {
    var out = [];
    SHAPES[name].forEach(function (r, y) { for (var x = 0; x < r.length; x++) if (r[x] === '#') out.push([x, y]); });
    return out;
  }

  /* ---- drawing one piece: a single glossy container with soft corners, whatever its shape ---- */
  function hex(c) { return [1, 3, 5].map(function (i) { return parseInt(c.substr(i, 2), 16); }); }
  function tone(c, to, k) { return 'rgb(' + hex(c).map(function (v) { return Math.round(v + (to - v) * k); }).join(',') + ')'; }
  var PAINT = {};
  function paint(ink) { return PAINT[ink] || (PAINT[ink] = { top: tone(ink, 255, 0.28), low: tone(ink, 0, 0.13), rim: tone(ink, 255, 0.6), edge: tone(ink, 0, 0.5), rib: tone(ink, 0, 0.17) }); }

  /* Corner points around a set of cells, clockwise, one list per loop. */
  function loops(list) {
    var set = {}, from = {}, out = [];
    list.forEach(function (q) { set[q[0] + ',' + q[1]] = 1; });
    function edge(x, y, dx, dy) { var k = x + ',' + y; (from[k] = from[k] || []).push([x, y, dx, dy]); }
    list.forEach(function (q) {
      var x = q[0], y = q[1];
      if (!set[x + ',' + (y - 1)]) edge(x, y, 1, 0);
      if (!set[(x + 1) + ',' + y]) edge(x + 1, y, 0, 1);
      if (!set[x + ',' + (y + 1)]) edge(x + 1, y + 1, -1, 0);
      if (!set[(x - 1) + ',' + y]) edge(x, y + 1, 0, -1);
    });
    Object.keys(from).forEach(function (k) {
      while (from[k].length) {
        var e = from[k].pop(), loop = [], first = e, n;
        for (;;) {
          var at = from[(e[0] + e[2]) + ',' + (e[1] + e[3])] || [], best = -1;
          for (n = 0; n < at.length; n++) if (best < 0 || (at[n][2] === -e[3] && at[n][3] === e[2])) best = n;    /* where two corners touch, stay on this side */
          var next = best < 0 ? first : at.splice(best, 1)[0];
          if (next[2] !== e[2] || next[3] !== e[3]) loop.push([next[0], next[1], e[2], e[3], next[2], next[3]]);
          if (best < 0) break;
          e = next;
        }
        out.push(loop);
      }
    });
    return out;
  }
  function trace(c, ls, s, inset, r) {
    c.beginPath();
    ls.forEach(function (l) {
      var p = l.map(function (v) { return [v[0] * s + inset * (-v[3] - v[5]), v[1] * s + inset * (v[2] + v[4])]; }), n = p.length;
      c.moveTo((p[n - 1][0] + p[0][0]) / 2, (p[n - 1][1] + p[0][1]) / 2);
      for (var i = 0; i < n; i++) { var q = p[(i + 1) % n]; c.arcTo(p[i][0], p[i][1], (p[i][0] + q[0]) / 2, (p[i][1] + q[1]) / 2, r); }
      c.closePath();
    });
  }
  function box(c, list, s, ink, lit) {
    var ls = loops(list), P = paint(ink), ys = list.map(function (q) { return q[1]; }), y0 = Math.min.apply(null, ys) * s, y1 = (Math.max.apply(null, ys) + 1) * s;
    var has = {}; list.forEach(function (q) { has[q[0] + ',' + q[1]] = 1; });
    trace(c, ls, s, s * 0.025, s * 0.25); c.fillStyle = P.edge; c.fill();
    var body = c.createLinearGradient(0, y0, 0, y1); body.addColorStop(0, P.top); body.addColorStop(0.5, ink); body.addColorStop(1, P.low);
    trace(c, ls, s, s * 0.07, s * 0.21); c.fillStyle = body; c.fill();
    c.save(); c.clip();
    c.lineCap = 'round';
    list.forEach(function (q) {          /* soft ribs, short of the edges */
      var X = q[0] * s, Y = q[1] * s, up = has[q[0] + ',' + (q[1] - 1)], dn = has[q[0] + ',' + (q[1] + 1)], a = Y + (up ? 0 : s * 0.33), b = Y + s - (dn ? 0 : s * 0.25);
      for (var i = 0; i < 3; i++) {
        var x = X + (i + 0.5) * s / 3;
        c.lineWidth = s * 0.085; c.strokeStyle = P.rib; c.globalAlpha = 0.5; c.beginPath(); c.moveTo(x, a); c.lineTo(x, b); c.stroke();
        c.lineWidth = s * 0.035; c.strokeStyle = P.rim; c.globalAlpha = 0.55; c.beginPath(); c.moveTo(x + s * 0.065, a); c.lineTo(x + s * 0.065, b); c.stroke();
      }
      c.globalAlpha = 1;
      if (!up) {                         /* gloss along the top */
        var l = has[(q[0] - 1) + ',' + q[1]] && !has[(q[0] - 1) + ',' + (q[1] - 1)] ? 0 : s * 0.24, rr = has[(q[0] + 1) + ',' + q[1]] && !has[(q[0] + 1) + ',' + (q[1] - 1)] ? 0 : s * 0.24;
        c.fillStyle = 'rgba(255,255,255,0.5)'; c.fillRect(X + l, Y + s * 0.13, s - l - rr, s * 0.085);
      }
    });
    c.restore();
    trace(c, ls, s, s * 0.085, s * 0.2); c.strokeStyle = 'rgba(255,255,255,0.3)'; c.lineWidth = Math.max(1, s * 0.035); c.stroke();
    if (lit) { trace(c, ls, s, s * 0.07, s * 0.21); c.fillStyle = 'rgba(255,255,255,' + lit * 0.45 + ')'; c.fill(); }
  }
  function turned(c, n) { return c.map(function (q) { return [n - 1 - q[1], q[0]]; }); }
  function row() { var r = []; for (var i = 0; i < W; i++) r.push(null); return r; }
  function preview(c, name, q, left0, top0) {
    var l = cells(name), xs = l.map(function (p) { return p[0]; }), ys = l.map(function (p) { return p[1]; });
    var top = Math.min.apply(null, ys), left = Math.min.apply(null, xs), tall = Math.max.apply(null, ys) - top + 1;
    c.save(); c.translate(left0 - left * q, top0 + (2.4 - tall) / 2 * q - top * q); box(c, l, q, INK[COLOR[name]]); c.restore();
  }

  /* o: canvas, tint, name, words() -> text, on: { sound, rumble, over, send } */
  function create(o) {
    var b = { score: 0, lines: 0, level: 1, shown: 0, wins: 0, canvas: o.canvas };
    var grid, piece, queue, uid, fall, lockT, lockMoves, clearing, combo, owed, clock, ended = true, overAt = 0, battle = false, demo = false, plan = null;
    var parts = [], pops = [], falling = null, jolt = 0, dirty = true, trolley = 0, rand = Math.random;
    var held = { left: false, right: false, down: false }, downT = 0, stepping = false, trail = null, early = [], dir = 0, dirT = 0, repeating = false;
    var cv = o.canvas, g = cv.getContext('2d'), pile = document.createElement('canvas'), pg = pile.getContext('2d'), size = 10, dpr = 1, mx = 0, mt = 0, mb = 0, tint = o.tint, headed = false;
    function play(n, x, y) { if (!demo) o.on.sound(n, x, y); }

    function reset() {
      grid = []; for (var y = 0; y < H; y++) grid.push(row());
      queue = []; uid = 0; b.score = b.lines = b.shown = 0; b.level = 1; combo = owed = clock = 0;
      clearing = piece = falling = trail = null; parts = []; pops = []; dirty = true; ended = false; b.clear();
    }
    /* seed: players of one match get the same pieces in the same order */
    function start(seed) {
      demo = false; battle = seed !== undefined;
      rand = battle ? function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; } : Math.random;
      reset(); spawn();
    }
    function attract() {
      battle = false; rand = Math.random; demo = true; reset(); spawn();
      for (var i = 0; i < 19 && piece; i++) {              /* begin with a few already stacked */
        var p = choose();
        while (p.turns--) piece.c = turned(piece.c, piece.n);
        piece.x = p.x; while (!hits(piece.c, piece.x, piece.y + 1)) piece.y++;
        settle(); if (clearing) tick(CLEAR);
      }
      if (calm.matches) piece = null;
    }
    function refill() {
      /* every small piece once per round; one five-cell piece joins from the fourth round of a match, or from level 4 alone */
      var bag = SMALL.slice(), i, j, k;
      if (battle ? uid > 26 : b.level >= 4) bag.push(BIG[Math.floor(rand() * BIG.length)]);
      for (i = bag.length - 1; i > 0; i--) { j = Math.floor(rand() * (i + 1)); k = bag[i]; bag[i] = bag[j]; bag[j] = k; }
      queue = queue.concat(bag);
    }
  function hits(c, px, py) {
    return c.some(function (q) { var x = q[0] + px, y = q[1] + py; return x < 0 || x >= W || y >= H || (y >= 0 && grid[y][x]); });
  }
  function spawn() {
    if (queue.length < 2) refill();
    var name = queue.shift(), n = SHAPES[name].length, c = cells(name);
    var top = Math.min.apply(null, c.map(function (q) { return q[1]; }));
    piece = { sx: Math.floor((W - n) / 2), sy: -top - 1, lit: 0, id: ++uid, color: COLOR[name], n: n, c: c, x: Math.floor((W - n) / 2), y: -top };
    fall = 0; lockT = 0; lockMoves = 0;
    plan = null;
    held.down = false;                   /* a button still held from the last piece must be pressed again */
    if (hits(piece.c, piece.x, piece.y)) { early = []; finish(); return; }
    early.splice(0).forEach(function (a) { if (a === 'rotate') rotate(); else move(a === 'left' ? -1 : 1); });
  }

    function finish() {
      if (demo) { attract(); return; }
      ended = true; overAt = performance.now(); piece = null; owed = 0; b.clear();
      play('over'); o.on.rumble(400, 0.8); o.on.over(b);
    }
  function touchLock() { if (lockT && lockMoves < 12) { lockT = 0; lockMoves++; } }
  function move(dx) {
    if (!piece || hits(piece.c, piece.x + dx, piece.y)) return false;
    piece.x += dx; touchLock(); if (!demo) play('move'); return true;
  }
  function rotate() {
    if (!piece) return;
    var c = piece.c.map(function (q) { return [piece.n - 1 - q[1], q[0]]; });
    for (var i = 0; i < KICKS.length; i++) {
      var x = piece.x + KICKS[i][0], y = piece.y + KICKS[i][1];
      if (!hits(c, x, y)) { piece.c = c; piece.x = x; piece.y = y; piece.lit = 1; touchLock(); if (!demo) play('rotate'); return; }
    }
  }

    function down() {
      if (!piece || hits(piece.c, piece.x, piece.y + 1)) return;
      piece.y++; fall = 0; b.score++; play('move');
    }
    function slam() {                    /* straight to the bottom, and it stays there */
      if (!piece) return;
      var y = piece.y; while (!hits(piece.c, piece.x, piece.y + 1)) piece.y++;
      b.score += 2 * (piece.y - y);
      var tops = {}; piece.c.forEach(function (q) { var x = q[0] + piece.x; tops[x] = Math.min(q[1], x in tops ? tops[x] : 9); });
      if (piece.y > y && !calm.matches) trail = { from: y, to: piece.y, tops: tops, color: INK[piece.color], t: 0 };
      settle(true);
    }
    function settle(hard) {
      var out = false, p = piece, solid = function (x, y) { return y >= H || (grid[y] && grid[y][x]); };
      if (!demo) {
        p.c.forEach(function (q) { if (solid(q[0] + p.x, q[1] + p.y + 1)) dust(q[0] + p.x, q[1] + p.y + 1, hard ? 4 : 2); });
        play('land', hard); jolt = Math.max(jolt, hard ? 7 : 2); if (hard) o.on.rumble(70, 0.35);
      }
      p.c.forEach(function (q) { var y = q[1] + p.y; if (y < 0) out = true; else grid[y][q[0] + p.x] = { color: p.color, id: p.id }; });
      piece = null; dirty = true;
      if (out) { finish(); return; }
      var full = [];
      grid.forEach(function (r, y) { if (r.every(Boolean)) full.push(y); });
      if (!full.length) { combo = 0; land(); if (!ended) spawn(); return; }
      var gain = POINTS[full.length] * b.level + 50 * combo * b.level, was = b.level;
      combo++; b.score += gain; b.lines += full.length; relevel();
      clearing = { rows: full, t: 0 };
      if (demo) return;
      var t = o.words(), mid = Math.min(full[0] + full.length / 2, H - 2.6), send = battle ? SEND[full.length] + (combo > 2 ? 1 : 0) : 0;
      if (t.rows[full.length]) pop(t.rows[full.length], mid - 1.6, 1.5, '#ffc53a');
      var less = Math.min(owed, send); owed -= less; send -= less;      /* first cancels what was coming */
      if (send) { o.on.send(b, send); pop(t.sent.replace('{n}', send), mid, 1.05, '#ff9a7a'); } else pop('+' + gain, mid, 1.05, '#fff');
      if (combo > 1) pop(t.combo.replace('{n}', combo), mid + 1.35, 0.95, '#7fe0b0');
      full.forEach(function (y) { for (var x = 0; x < W; x++) dust(x, y + 0.5, 2, INK[grid[y][x].color]); });
      jolt = Math.max(jolt, 3 + full.length * 2); play('clear', full.length, combo); o.on.rumble(90 + full.length * 60, 0.3 + full.length * 0.15);
      if (b.level > was && !battle) { pop(t.up.replace('{n}', b.level), 4.5, 1.9, '#ffc53a', 1700); setTimeout(function () { play('level'); }, 350); }
    }
    function relevel() { b.level = 1 + Math.floor(b.lines / PER_LEVEL) + (battle ? Math.floor(clock / HASTE) : 0); }
    /* Freight from a rival comes in from below: grey rows, all with the same gap. */
    function land() {
      if (!owed || ended) return;
      var n = Math.min(owed, 5), gap = Math.floor(Math.random() * W), out = false; owed -= n;
      for (var i = 0; i < n; i++) {
        if (grid.shift().some(Boolean)) out = true;
        var r = row(); for (var x = 0; x < W; x++) if (x !== gap) r[x] = { color: 6, id: --junk };
        grid.push(r);
      }
      falling = null; dirty = true; jolt = 9; play('land', true); o.on.rumble(200, 0.7);
      if (out) finish();
    }
    var junk = -1;
  function tick(dt) {
    if (clearing) {
      clearing.t += dt;
      if (clearing.t >= CLEAR) {
        var gone = clearing.rows, drop = [];
        for (var i = 0; i < H; i++) if (gone.indexOf(i) < 0) drop.push(gone.filter(function (y) { return y > i; }).length);
        while (drop.length < H) drop.unshift(0);
        grid = grid.filter(function (r, y) { return gone.indexOf(y) < 0; });
        while (grid.length < H) grid.unshift(row());
        falling = calm.matches ? null : { t: 0, by: drop }; dirty = true;
        clearing = null; land(); spawn();
      }
      return;
    }
    if (!piece) return;
    if (demo) steer(dt);
    if (hits(piece.c, piece.x, piece.y + 1)) {
      fall = 0; lockT += dt;
      if (lockT >= LOCK) settle();
      return;
    }
    lockT = 0;
    var pace = Math.max(90, 800 * Math.pow(0.84, b.level - 1));
    if (demo) pace = plan && plan.done ? 60 : 400;
    fall += dt;
    while (fall >= pace && !hits(piece.c, piece.x, piece.y + 1)) {
      fall -= pace; piece.y++;
    }
  }

  /* ---- title screen player: tries every spot, prefers low, flat and without holes ---- */
  function choose() {
    var bestV = -1e9, pick = { turns: 0, x: piece.x }, c = piece.c;
    for (var r = 0; r < 4; r++, c = turned(c, piece.n)) for (var x = -2; x < W; x++) {
      if (hits(c, x, piece.y)) continue;
      var y = piece.y; while (!hits(c, x, y + 1)) y++;
      var add = {}; c.forEach(function (q) { add[(q[0] + x) + ',' + (q[1] + y)] = 1; });
      var v = 0, prevTop = -1;
      for (var j = 0; j < H; j++) { var f = true; for (var i = 0; i < W; i++) if (!grid[j][i] && !add[i + ',' + j]) { f = false; break; } if (f) v += 8; }
      for (i = 0; i < W; i++) {
        var top = H, holes = 0;
        for (j = 0; j < H; j++) { var b = grid[j][i] || add[i + ',' + j]; if (b && top === H) top = j; else if (!b && top < H) holes++; }
        v -= holes * 7 + (H - top) * 0.5; if (prevTop >= 0) v -= Math.abs(top - prevTop) * 0.4; prevTop = top;
      }
      if (v > bestV) { bestV = v; pick = { turns: r, x: x }; }
    }
    pick.t = 0; return pick;
  }
  function steer(dt) {
    if (!plan) plan = choose();
    plan.t += dt; if (plan.done || plan.t < 110) return;
    plan.t = 0;
    if (plan.turns > 0) { piece.c = turned(piece.c, piece.n); plan.turns--; piece.lit = 1; } else if (plan.x !== piece.x && move(plan.x > piece.x ? 1 : -1)) { /* on its way */ } else plan.done = true;
  }


    function dust(x, y, n, color) {
      if (calm.matches) return;
      for (var i = 0; i < n && parts.length < 220; i++) parts.push({ x: x + Math.random(), y: y, vx: (Math.random() - 0.5) * 7, vy: -Math.random() * (color ? 9 : 4), t: 0, life: 300 + Math.random() * 350, s: 0.07 + Math.random() * 0.1, color: color || '#c9d2e4' });
    }
    function pop(text, y, s, color, life) { pops.push({ text: text, y: Math.max(1.2, Math.min(H - 1, y)), s: s, color: color, t: 0, life: life || 1000 }); }
    function effects(dt) {
      parts = parts.filter(function (p) { p.t += dt; p.vy += 22 * dt / 1000; p.x += p.vx * dt / 1000; p.y += p.vy * dt / 1000; return p.t < p.life; });
      pops = pops.filter(function (p) { p.t += dt; return p.t < p.life; });
      if (trail) { trail.t += dt; if (trail.t > 160) trail = null; }
      if (falling) { falling.t += dt; if (falling.t >= DROPIN) { falling = null; dirty = true; } }
      if (piece) {                       /* only the title screen glides: in play, what you press is what you see */
        var k = calm.matches || !demo ? 1 : 1 - Math.exp(-dt / 28);
        piece.sx += (piece.x - piece.sx) * k; piece.sy += (piece.y - piece.sy) * k; piece.lit = Math.max(0, piece.lit - dt / 130);
      }
      jolt *= Math.exp(-dt / 70); if (jolt < 0.2) jolt = 0;
      cv.style.transform = jolt && !calm.matches ? 'translateY(' + (jolt * Math.cos(performance.now() / 18)).toFixed(1) + 'px)' : '';
      if (b.shown !== b.score) { b.shown += Math.ceil((b.score - b.shown) * 0.2) || 1; if (b.shown > b.score) b.shown = b.score; }
    }

  function heap(c, off) {                /* off(y) gives how far a row is from where it belongs, in cells */
    var groups = {}, dead = ended ? H - (performance.now() - overAt) / 45 : H;
    grid.forEach(function (r, y) {
      var o = off ? off(y) : null, dx = o ? o[0] : 0, dy = o ? o[1] : 0;
      r.forEach(function (b, x) {
        if (!b) return;
        var color = y >= dead ? 6 : b.color, k = b.id + ':' + dx + ':' + dy + ':' + color;
        (groups[k] = groups[k] || { color: color, dx: dx, dy: dy, c: [] }).c.push([x, y]);
      });
    });
    Object.keys(groups).forEach(function (k) {
      var o = groups[k]; c.save(); c.translate(o.dx * size, o.dy * size); box(c, o.c, size, INK[o.color]); c.restore();
    });
    return dead > 0;
  }
function beam(x, y, w, h, color) {
      var m = g.createLinearGradient(0, y, 0, y + h); m.addColorStop(0, tone(color, 255, 0.45)); m.addColorStop(0.4, color); m.addColorStop(1, tone(color, 0, 0.25));
      g.fillStyle = m; g.beginPath(); g.roundRect(x, y, w, h, [h * 0.45, h * 0.45, 0, 0]); g.fill();
    }

    function head(full, base) {          /* name, wins, score and next piece above the crane in a match */
      var s = size, h = s * 1.9, y = base - h;
      g.fillStyle = 'rgba(24,33,66,0.88)'; g.beginPath(); g.roundRect(0, y, full, h, s * 0.25); g.fill();
      g.fillStyle = tint; g.beginPath(); g.roundRect(s * 0.25, y + s * 0.3, s * 1.75, s * 1.3, s * 0.2); g.fill();
      g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillStyle = '#121a2c'; g.font = '400 ' + s * 0.95 + 'px "Blocks Display", "Arial Black", sans-serif'; g.fillText(o.name, s * 1.125, y + h / 2 + s * 0.04);
      g.textAlign = 'left'; g.fillStyle = '#fff'; g.fillText(b.shown, s * 2.3, y + h / 2 + s * 0.04, s * 3.4);
      for (var i = 0; i < Math.min(b.wins, 5); i++) { g.fillStyle = '#ffc53a'; g.beginPath(); g.arc(s * (2.45 + i * 0.4), y + h - s * 0.24, s * 0.13, 0, 7); g.fill(); }
      if (queue[0]) preview(g, queue[0], s * 0.62, full - s * 2.8, y + s * 0.21);
    }
  function draw() {
    var s = size, bw = W * s, bh = H * s, full = bw + 2 * mx, i, now = performance.now(), top = H;
    for (i = 0; i < H; i++) if (grid[i].some(Boolean)) { top = i; break; }
    var danger = !demo && !ended && top < 5;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, full, bh + mt + mb);

    /* hold */
    var deep = g.createLinearGradient(0, mt, 0, mt + bh); deep.addColorStop(0, 'rgba(14,20,46,0.9)'); deep.addColorStop(1, 'rgba(30,40,80,0.88)');
    g.fillStyle = deep; g.fillRect(mx, mt, bw, bh);
    g.fillStyle = 'rgba(190,210,255,0.16)'; for (i = 1; i < W; i++) for (var j = 1; j < H; j++) g.fillRect(mx + i * s - 1, mt + j * s - 1, 2, 2);
    if (danger) { var red = g.createLinearGradient(0, mt, 0, mt + bh * 0.4); red.addColorStop(0, 'rgba(235,60,40,' + (0.26 + 0.12 * Math.sin(now / 170)) + ')'); red.addColorStop(1, 'rgba(235,60,40,0)'); g.fillStyle = red; g.fillRect(mx, mt, bw, bh * 0.4); }

    g.save(); g.beginPath(); g.rect(mx, mt, bw, bh); g.clip(); g.translate(mx, mt);
    var cx = null;
    if (piece) {
      var xs = piece.c.map(function (q) { return q[0]; }), lo = Math.min.apply(null, xs), hi = Math.max.apply(null, xs) + 1, sx = piece.sx * s;
      cx = sx + (lo + hi) / 2 * s;
      g.strokeStyle = 'rgba(210,222,245,0.55)'; g.lineWidth = Math.max(1, s * 0.05); g.beginPath();      /* cables down to the outer cells */
      [lo, hi - 1].forEach(function (col) {
        var y = Math.min.apply(null, piece.c.filter(function (q) { return q[0] === col; }).map(function (q) { return q[1]; }));
        var X = sx + (col + (col === lo ? 0.25 : 0.75)) * s; g.moveTo(cx + (X < cx ? -1 : 1) * s * 0.3, 0); g.lineTo(X, (piece.sy + y) * s + 2);
      });
      g.stroke();
    }
    if (clearing) {
      var ct = clearing.t, k = Math.max(0, (ct - 50) / (CLEAR - 50)), rows = clearing.rows;
      if (calm.matches) k = 0;
      heap(g, function (y) { var n = rows.indexOf(y); return n < 0 ? null : [(n % 2 ? -1 : 1) * k * k * (W + 1), 0]; });
      g.fillStyle = 'rgba(255,255,255,' + Math.max(0, 0.85 - ct / 90) + ')'; rows.forEach(function (y) { g.fillRect(0, y * s, bw, s); });
    } else if (falling) {
      var f = 1 - Math.pow(falling.t / DROPIN, 2);
      heap(g, function (y) { return [0, -falling.by[y] * f]; });
    } else {
      if (dirty) { pg.setTransform(dpr, 0, 0, dpr, 0, 0); pg.clearRect(0, 0, bw, bh); dirty = heap(pg) && ended; }
      g.drawImage(pile, 0, 0, bw, bh);
    }
    if (piece) {
      g.save(); g.translate(sx, piece.sy * s); box(g, piece.c, s, INK[piece.color], piece.lit); g.restore();
    }
    if (trail) {                         /* streaks behind a piece that was dropped */
      g.globalAlpha = 0.4 * (1 - trail.t / 160); g.fillStyle = trail.color;
      Object.keys(trail.tops).forEach(function (x) { g.fillRect(x * s + s * 0.12, (trail.from + trail.tops[x]) * s, s * 0.76, (trail.to - trail.from) * s); });
      g.globalAlpha = 1;
    }
    parts.forEach(function (p) { g.globalAlpha = 1 - p.t / p.life; g.fillStyle = p.color; g.fillRect(p.x * s, p.y * s, p.s * s, p.s * s); });
    g.globalAlpha = 1;
    g.restore();

    /* crane: legs, girder with its trolley, and the deck edge */
    [0, mx + bw].forEach(function (x) {
      var m = g.createLinearGradient(x, 0, x + mx, 0); m.addColorStop(0, tone(tint, 255, 0.35)); m.addColorStop(0.35, tint); m.addColorStop(1, tone(tint, 0, 0.28));
      g.fillStyle = m; g.fillRect(x, mt, mx, bh);
    });
    g.fillStyle = tone(tint, 0, 0.42);                /* round holes instead of a heavy lattice */
    for (i = 0; i < H; i++) [mx / 2, mx * 1.5 + bw].forEach(function (x) { g.beginPath(); g.arc(x, mt + (i + 0.5) * s, mx * 0.2, 0, 7); g.fill(); });
    var gh = s * 0.5, gy = mt - gh; beam(0, gy, full, gh, tint);
    for (i = 0; i < 2; i++) {            /* warning lamps */
      var lx = i ? full - mx * 0.5 : mx * 0.5, on = danger && Math.floor(now / 220) % 2 === i;
      g.fillStyle = on ? '#ff4a30' : '#6b2a22'; g.beginPath(); g.arc(lx, gy - s * 0.14, s * 0.17, Math.PI, 0); g.fill();
      if (on) { g.fillStyle = 'rgba(255,74,48,0.35)'; g.beginPath(); g.arc(lx, gy - s * 0.14, s * 0.42, 0, 7); g.fill(); }
    }
    var tx = mx + (cx === null ? trolley : cx); if (cx !== null) trolley = cx; tx = Math.max(s * 0.8, Math.min(full - s * 0.8, tx));
    g.fillStyle = '#f3f6fd'; g.beginPath(); g.roundRect(tx - s * 0.6, gy - s * 0.5, s * 1.2, s * 0.56, s * 0.16); g.fill();         /* cabin */
    g.fillStyle = '#3c5f9c'; g.beginPath(); g.roundRect(tx - s * 0.46, gy - s * 0.39, s * 0.92, s * 0.25, s * 0.07); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.45)'; g.fillRect(tx - s * 0.36, gy - s * 0.39, s * 0.14, s * 0.25);
    g.fillStyle = '#f2705e'; g.beginPath(); g.roundRect(tx - s * 0.5, gy + gh * 0.5, s, gh * 0.5, s * 0.08); g.fill();
    var dy = mt + bh, plank = g.createLinearGradient(0, dy, 0, dy + mb); plank.addColorStop(0, '#eef2fb'); plank.addColorStop(1, '#b4c0da');
    g.fillStyle = plank; g.beginPath(); g.roundRect(0, dy, full, mb, [0, 0, mb * 0.4, mb * 0.4]); g.fill();
    g.fillStyle = tint; g.fillRect(0, dy + mb * 0.36, full, mb * 0.22);

    if (battle) {
      if (owed > 0) {                        /* freight on its way: fills the left leg from the bottom */
        var up = Math.min(H, owed) * s; g.fillStyle = Math.floor(now / 200) % 2 ? '#ff5a3c' : '#c93320'; g.fillRect(mx * 0.12, mt + bh - up, mx * 0.76, up);
      }
      if (headed) head(full, gy - s * 0.75);
    }

    /* words that jump out */
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    pops.forEach(function (p) {
      var a = p.t / p.life, z = calm.matches ? 1 : a < 0.12 ? 0.5 + a / 0.12 * 0.65 : Math.max(1, 1.15 - (a - 0.12) * 1.5), px = p.s * s * z * 1.3;
      g.globalAlpha = a > 0.7 ? (1 - a) / 0.3 : 1; g.font = '400 ' + px + 'px "Blocks Display", "Arial Black", sans-serif';
      var Y = mt + (p.y - (calm.matches ? 0 : a * 1.1)) * s, most = bw * 0.96;
      g.lineWidth = px * 0.24; g.strokeStyle = '#10182c'; g.strokeText(p.text, full / 2, Y, most); g.fillStyle = p.color; g.fillText(p.text, full / 2, Y, most);
    });
    g.globalAlpha = 1;
  }

    b.clear = function () { early = []; held.left = held.right = held.down = false; dir = 0; };
    b.press = function (a) {
      if (ended || demo) return;
      if (a === 'drop') { slam(); return; }                /* never kept: the next piece has not been seen yet */
      if (!piece && a !== 'down' && early.length < 4) early.push(a);       /* pressed while rows leave: kept for the next piece */
      if (a === 'rotate') { rotate(); return; }
      held[a] = true;
      if (a === 'down') { downT = 0; stepping = false; down(); } else { dir = a === 'left' ? -1 : 1; dirT = 0; repeating = false; move(dir); }
    };
    b.release = function (a) {
      if (!(a in held)) return;
      held[a] = false;
      if (a !== 'down') { dir = held.left ? -1 : held.right ? 1 : 0; dirT = 0; repeating = false; }
    };
    b.step = function (dt) {
      if (ended) return;
      if (battle) { clock += dt; relevel(); }
      if (dir) { dirT += dt; while (dirT >= (repeating ? REPEAT : FIRST)) { dirT -= repeating ? REPEAT : FIRST; repeating = true; move(dir); } }
      if (held.down) { downT += dt; while (held.down && downT >= (stepping ? STEP : STEP_FIRST)) { downT -= stepping ? STEP : STEP_FIRST; stepping = true; down(); } }
      tick(dt);
    };
    b.fit = function (px, big) {         /* px: size of one cell; big: leave room for the match header */
      size = px; headed = big; dpr = window.devicePixelRatio || 1;
      mx = Math.round(size * 0.45); mt = Math.round(size * (big ? 3.25 : 1.2)); mb = Math.round(size * 0.55);
      var bw = W * size + 2 * mx, bh = H * size + mt + mb;
      cv.width = bw * dpr; cv.height = bh * dpr; cv.style.width = bw + 'px'; cv.style.height = bh + 'px';
      pile.width = W * size * dpr; pile.height = H * size * dpr; dirty = true;
      if (grid) draw();
      return { left: mx, top: mt, width: W * size, height: H * size, full: bw };
    };
    b.start = start; b.attract = attract; b.effects = effects; b.draw = draw;
    b.next = function () { return queue && queue[0]; };
    b.redraw = function () { dirty = true; };
    b.receive = function (n) { if (!ended) { owed += n; o.on.rumble(120, 0.4); } };
    b.owed = function () { return owed; };
    b.top = function () { for (var i = 0; i < H; i++) if (grid[i].some(Boolean)) return i; return H; };
    b.isOver = function () { return ended; }; b.isDemo = function () { return demo; };
    b.cheer = function (text, life) { pop(text, H / 2, 2.4, '#ffc53a', life || 2600); };
    b.paint = function (c) { tint = c; };
    /* the whole field as one digit per cell: 0 empty, else colour + 1 */
    b.snap = function () {
      var s = '', now = {}; if (piece) piece.c.forEach(function (q) { now[(q[0] + piece.x) + ',' + (q[1] + piece.y)] = piece.color + 1; });
      for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) s += now[x + ',' + y] || (grid[y][x] ? (ended ? 7 : grid[y][x].color + 1) : 0);
      return s;
    };
    b.halt = function () { piece = null; b.clear(); };
    b.progress = function () { return (b.lines % PER_LEVEL) / PER_LEVEL; };
    return b;
  }
  window.Board = { W: W, H: H, INK: INK, create: create, preview: preview, calm: calm };
})();
