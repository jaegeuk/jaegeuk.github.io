/* 벽돌 깨기: bounce the ball off the ship and break every container. Touch, mouse, keyboard, gamepad. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var t = Kit.words({
    ko: { together: '각자 기기로 함께', leave: '나가기', menu: '게임은 계속 진행 중입니다.', out: '남은 사람들이 겨루는 중입니다.', win: '{p} 승리!', wait: '방을 만든 사람이 다시 시작하면 이어집니다.', lone: '상대가 모두 나갔습니다.', sent: '{n}줄 보냄!', got: '+{n}줄', once: '한 번 더', rule: '벽돌을 연달아 10개 깨거나 판을 비우면 상대에게 벽돌 줄을 보냅니다. 마지막까지 남으면 승리.', title: '벽돌 깨기', score: '점수', level: '단계', pause: '일시정지', intro: '손가락이나 마우스로 배를 움직여\n공을 놓치지 마세요.', play: '시작', again: '다시 하기', resume: '계속하기', over: '끝', paused: '일시정지', best: '최고', record: '최고 기록!', stage: '{n}단계', W: '넓은 배', M: '공 추가', S: '천천히', H: '목숨 +1' },
    en: { together: 'Together, each on their own', leave: 'Leave', menu: 'The game goes on.', out: 'The others are still playing.', win: '{p} wins!', wait: 'The next game begins when the room\'s maker starts it.', lone: 'Everybody else has left.', sent: '{n} sent!', got: '+{n}', once: 'Rematch', rule: 'Break 10 in a row without touching the ship, or clear the board, to send rows to a rival. The last one left wins.', title: 'Brick Breaker', score: 'Score', level: 'Level', pause: 'Pause', intro: 'Move the ship with a finger or the mouse\nand keep the ball in play.', play: 'Start', again: 'Play again', resume: 'Resume', over: 'Game over', paused: 'Paused', best: 'Best', record: 'New best!', stage: 'Level {n}', W: 'Wide ship', M: 'More balls', S: 'Slow', H: 'Extra life' }
  });
  document.title = t('title') + ' · Jaegeuk Kim';
  var W = 360, H = 500, COLS = 9, BW = 38, BH = 18, X0 = (W - COLS * BW) / 2, Y0 = 46, PY = H - 34, BR = 6;
  var INK = ['#f2705e', '#f7bd45', '#45c48e', '#4ba6ee', '#a583ea', '#f59ac0', '#8d9ab8'];
  /* digits are colours, x takes two hits */
  var MAPS = [
    ['111111111', '222222222', '000000000', '333333333', '444444444'],
    ['1.1.1.1.1', '.2.2.2.2.', '3.3.3.3.3', '.4.4.4.4.', '5.5.5.5.5', '.0.0.0.0.'],
    ['....1....', '...111...', '..22222..', '.3333333.', 'x4444444x', '.5555555.', '..00000..'],
    ['55.....55', '555...555', '11xxxxx11', '111...111', '.22...22.', '.2222222.', '..33333..'],
    ['x0x0x0x0x', '111111111', '2.......2', '2.44444.2', '2.4xxx4.2', '2.44444.2', '333333333'],
    ['4.4.4.4.4', '444444444', 'xxxx.xxxx', '555...555', '55.....55', '111.x.111', '000000000', '.2222222.']
  ];
  var state = 'ready', bricks = [], balls = [], drops = [], bits = [], words = [], ship, score = 0, shown = 0, lives = 3, level = 1, combo = 0, slow = 0, flash = 0, overAt = 0, record = false;
  var keys = { l: false, r: false }, cv = $('board'), g = cv.getContext('2d'), k = 1;

  var net = false, menu = false, won = null, clock = 0, held = 0;
  function speed() { return Math.min(net ? 520 : 430, 235 + level * 17 + (net ? clock / 1000 : 0)) * (slow > 0 ? 0.68 : 1); }
  function build() {
    bricks = [];
    MAPS[(level - 1) % MAPS.length].forEach(function (r, y) { r.split('').forEach(function (c, x) { if (c !== '.') bricks.push({ x: X0 + x * BW, y: Y0 + y * BH, c: c === 'x' ? 6 : +c, hp: c === 'x' ? 2 : 1, lit: 0 }); }); });
  }
  function serve() { balls = [{ x: ship.x, y: PY - BR - 9, vx: 0, vy: 0, stuck: true, trail: [] }]; combo = 0; }
  function start() {
    score = shown = 0; lives = 3; level = 1; record = false; drops = []; bits = []; words = []; slow = 0;
    ship = { x: W / 2, w: 74, to: W / 2, wide: 0 }; build(); serve(); state = 'play'; say(t('stage').replace('{n}', 1), H * 0.55, 30); Sound.play('start'); paint();
  }
  /* ---- a room: everybody on their own board, rows go to rivals ---- */
  var ROWS = Math.ceil(H / BH);
  var picture = {
    snap: function () {
      var c = [], i; for (i = 0; i < COLS * ROWS; i++) c.push(0);
      function dot(x, y, v) { x = Math.floor((x - X0) / BW); y = Math.floor(y / BH); if (x >= 0 && x < COLS && y >= 0 && y < ROWS) c[y * COLS + x] = v; }
      bricks.forEach(function (b) { dot(b.x + BW / 2, b.y + BH / 2, b.c + 1); });
      if (state === 'play') { dot(ship.x - ship.w / 4, PY, 9); dot(ship.x + ship.w / 4, PY, 9); balls.forEach(function (b) { dot(b.x, b.y, 8); }); }
      return c.join('');
    },
    get score() { return score; }, top: function () { return lives * 20 + Math.max(0, 30 - Math.ceil(bricks.length / COLS)); }, owed: function () { return 0; }, isOver: function () { return state === 'over'; }
  };
  function begin() { net = true; menu = false; won = null; clock = 0; start(); held = 3000; $('rivals').hidden = false; fit(); rivals(); }
  function quit() { Lobby.back(); home(); }
  function home() { net = menu = false; $('rivals').hidden = true; state = 'ready'; level = 1; lives = 3; build(); serve(); drops = []; words = []; Scene.time(1); fit(); paint(); }
  function sendRows(n) { if (!net) return; Room.send(n); say(t('sent').replace('{n}', n), PY - 90, 22); }
  function gotRows(n) {
    if (!net || state !== 'play') return;
    bricks.forEach(function (b) { b.y += BH * n; });
    for (var r = 0; r < n; r++) for (var x = 0; x < COLS; x++) bricks.push({ x: X0 + x * BW, y: Y0 + r * BH, c: 6, hp: 1, lit: 1 });
    bricks = bricks.filter(function (b) { return b.y < PY - 90; });      /* never down to the ship */
    balls.forEach(function (b) { if (!b.stuck && b.y < Y0 + BH * 12 && b.vy < 0) b.y += BH * n; });
    say(t('got').replace('{n}', n), H * 0.5, 26); flash = 0.7; Sound.play('land', true); Pads.rumble(200, 0.6);
  }
  function finished(no) {
    if (!net) return;
    won = no; menu = false; state = 'over'; overAt = performance.now();
    if (no === Room.me) { if (!Kit.calm.matches) Scene.celebrate(7000); setTimeout(function () { Sound.play('clear', 4, 3); }, 500); }
    setTimeout(paint, 1000); paint(); rivals();
  }
  function rivals() {
    if (!net) return;
    var l = Room.players.filter(function (p) { return p.no !== Room.me; }), v = $('rivals'), wide = innerWidth >= 760, c = wide ? (innerWidth > 1000 && l.length < 5 ? 9 : 6) : 4, ch = wide ? c * 0.62 : 2.4, w = COLS * c, h = ROWS * ch, lab = 18, cols = wide ? Math.min(2, l.length || 1) : l.length || 1, d = window.devicePixelRatio || 1, gap = 10;
    var fw = cols * (w + gap), fh = Math.ceil((l.length || 1) / cols) * (h + lab + gap);
    if (v.width !== Math.round(fw * d) || v.height !== Math.round(fh * d)) { v.width = Math.round(fw * d); v.height = Math.round(fh * d); v.style.width = fw + 'px'; v.style.height = fh + 'px'; }
    var q = v.getContext('2d'); q.setTransform(d, 0, 0, d, 0, 0); q.clearRect(0, 0, fw, fh); q.textBaseline = 'middle';
    l.forEach(function (p, i) {
      var x = i % cols * (w + gap) + 2, y = Math.floor(i / cols) * (h + lab + gap), T = Lobby.tints[p.no];
      q.font = '400 14px "Blocks Display", sans-serif'; q.lineWidth = 4; q.lineJoin = 'round'; q.strokeStyle = '#141d40'; q.strokeText((p.no + 1) + 'P', x, y + 9); q.fillStyle = T; q.fillText((p.no + 1) + 'P', x, y + 9);
      y += lab; q.fillStyle = 'rgba(18,26,58,0.92)'; q.fillRect(x, y, w, h); q.globalAlpha = p.alive ? 1 : 0.4;
      for (var n = 0; n < p.grid.length; n++) { var u = +p.grid[n]; if (u) { q.fillStyle = u === 8 ? '#ffe2a0' : u === 9 ? '#fff' : INK[u - 1]; q.fillRect(x + n % COLS * c, y + Math.floor(n / COLS) * ch, c - 0.5, ch - 0.5); } }
      q.globalAlpha = 1; q.strokeStyle = p.alive ? T : '#76839f'; q.lineWidth = 2; q.strokeRect(x, y, w, h);
      if (!p.alive && p.grid) { q.fillStyle = '#fff'; q.textAlign = 'center'; q.font = '400 15px "Blocks Display", sans-serif'; q.fillText('KO', x + w / 2, y + h / 2); q.textAlign = 'left'; }
    });
  }
  function launch() {
    var go = false;
    balls.forEach(function (b) { if (b.stuck) { b.stuck = false; var a = (Math.random() - 0.5) * 0.7; b.vx = Math.sin(a); b.vy = -Math.cos(a); go = true; } });
    if (go) Sound.play('rotate');
  }
  function press(a) {
    if (a === 'left' || a === 'right' || a === 'down') return;
    Sound.wake();
    if (state === 'play' && !menu) { if (a === 'pause') pause(); else launch(); } else main();
  }
  function main() {
    if (net) { if (menu) { menu = false; paint(); } else if (state === 'over' && won !== null && performance.now() - overAt > 900) Room.start(); return; }
    if (state === 'paused') { state = 'play'; paint(); } else if (state === 'ready' || performance.now() - overAt > 900) start();
  }
  function pause() {
    if (net) { if (state === 'play') { menu = !menu; paint(); } return; }      /* the others play on */
    if (state === 'play') { state = 'paused'; paint(); } }
  function say(text, y, s) { words.push({ text: text, y: y, s: s, t: 0 }); }
  function burst(x, y, c, n) { if (!Kit.calm.matches) for (var i = 0; i < n && bits.length < 200; i++) bits.push({ x: x, y: y, vx: (Math.random() - 0.5) * 190, vy: (Math.random() - 0.8) * 190, t: 0, c: c, s: 2 + Math.random() * 4 }); }

  function hit(b) {
    b.hp--; b.lit = 1;
    if (b.hp > 0) { Sound.play('land', true); return; }
    bricks.splice(bricks.indexOf(b), 1); combo++; score += 10 * level + Math.min(combo, 20) * 2;
    burst(b.x + BW / 2, b.y + BH / 2, INK[b.c], 9); Sound.play(combo % 8 === 0 ? 'clear' : 'rotate', 1, Math.min(6, combo / 8));
    var q = Math.random(); if (q < 0.17) drops.push({ x: b.x + BW / 2, y: b.y + BH / 2, k: q < 0.055 ? 'W' : q < 0.11 ? 'M' : q < 0.15 ? 'S' : 'H' });
    if (net && combo % 10 === 0) sendRows(1);
    if (!bricks.length) { if (net) sendRows(2); level++; drops = []; slow = 0; build(); serve(); say(t('stage').replace('{n}', level), H * 0.55, 30); Sound.play('level'); Scene.time(level); }
  }
  function take(d) {
    say(t(d.k), PY - 50, 20); Sound.play('clear', 1, 2); Pads.rumble(90, 0.3);
    if (d.k === 'W') ship.wide = 14000; else if (d.k === 'S') slow = 9000; else if (d.k === 'H') lives = Math.min(5, lives + 1);
    else balls.slice(0, 3).forEach(function (b) { if (!b.stuck) [-0.5, 0.5].forEach(function (a) { balls.push({ x: b.x, y: b.y, vx: b.vx * Math.cos(a) - b.vy * Math.sin(a), vy: b.vx * Math.sin(a) + b.vy * Math.cos(a), trail: [] }); }); });
  }
  function fly(b, dist) {                /* small steps, so nothing is jumped over */
    for (var left = dist; left > 0; left -= 3) {
      var s = Math.min(3, left), n = bricks.length;
      b.x += b.vx * s; b.y += b.vy * s;
      if (b.x < BR) { b.x = BR; b.vx = Math.abs(b.vx); } else if (b.x > W - BR) { b.x = W - BR; b.vx = -Math.abs(b.vx); }
      if (b.y < BR) { b.y = BR; b.vy = Math.abs(b.vy); }
      for (var i = 0; i < bricks.length; i++) {
        var q = bricks[i], dx = b.x - Math.max(q.x, Math.min(b.x, q.x + BW)), dy = b.y - Math.max(q.y, Math.min(b.y, q.y + BH));
        if (dx * dx + dy * dy >= BR * BR) continue;
        if (Math.abs(dx) > Math.abs(dy)) b.vx = Math.abs(b.vx) * (dx > 0 ? 1 : -1); else b.vy = Math.abs(b.vy) * (dy > 0 || (dy === 0 && b.vy < 0) ? 1 : -1);
        hit(q); break;
      }
      if (n && level && b.stuck) return;
      if (b.vy > 0 && b.y > PY - 8 - BR && b.y < PY + 6 && Math.abs(b.x - ship.x) < ship.w / 2 + BR) {
        var a = Math.max(-1, Math.min(1, (b.x - ship.x) / (ship.w / 2))) * 1.05; b.vx = Math.sin(a); b.vy = -Math.cos(a); b.y = PY - 8 - BR; combo = 0; Sound.play('land', false);
      }
      if (Math.abs(b.vy) < 0.16) { b.vy = b.vy < 0 ? -0.16 : 0.16; var m = Math.hypot(b.vx, b.vy); b.vx /= m; b.vy /= m; }      /* never stuck going sideways */
      if (b.y > H + 20) return;
    }
  }
  function step(dt, pad) {
    if (net) { clock += dt; if (balls.length && balls.every(function (b) { return b.stuck; })) { held -= dt; if (held <= 0) launch(); } else held = 3000; }      /* no waiting in a match */
    var move = (keys.r || pad.right ? 1 : 0) - (keys.l || pad.left ? 1 : 0); if (!keys.l && !keys.r && pad.x) move = pad.x;
    ship.wide = Math.max(0, ship.wide - dt); slow = Math.max(0, slow - dt); ship.w += ((ship.wide > 0 ? 112 : 74) - ship.w) * Math.min(1, dt / 90);
    if (move) ship.x += move * 0.48 * dt; else if (ship.to !== null) ship.x += (ship.to - ship.x) * Math.min(1, dt / 22);
    if (move) ship.to = null;
    ship.x = Math.max(ship.w / 2 + 2, Math.min(W - ship.w / 2 - 2, ship.x));
    balls.slice().forEach(function (b) { if (b.stuck) { b.x = ship.x; return; } b.trail.push([b.x, b.y]); if (b.trail.length > 9) b.trail.shift(); fly(b, speed() * dt / 1000); });
    balls = balls.filter(function (b) { return b.y < H + 20; });
    drops = drops.filter(function (d) { d.y += 0.105 * dt; if (d.y > PY - 12 && d.y < PY + 14 && Math.abs(d.x - ship.x) < ship.w / 2 + 12) { take(d); return false; } return d.y < H + 20; });
    if (!balls.length) {
      lives--; flash = 1; Pads.rumble(300, 0.7); ship.wide = 0;
      if (lives > 0) { Sound.play('land', true); serve(); } else {
        state = 'over'; overAt = performance.now(); Sound.play('over');
        if (!net && score > Kit.get('bricks-best')) { Kit.put('bricks-best', score); record = true; if (!Kit.calm.matches) Scene.celebrate(6000); }
        setTimeout(paint, 950);
      }
    }
  }

  /* ---- drawing ---- */
  function shade(c, to, a) { var v = [1, 3, 5].map(function (i) { return parseInt(c.substr(i, 2), 16); }); return 'rgb(' + v.map(function (x) { return Math.round(x + (to - x) * a); }).join(',') + ')'; }
  function pill(x, y, w, h, r, fill) { g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = fill; g.fill(); }
  function crate(b) {
    var c = INK[b.c], m = g.createLinearGradient(0, b.y, 0, b.y + BH); m.addColorStop(0, shade(c, 255, 0.3)); m.addColorStop(0.5, c); m.addColorStop(1, shade(c, 0, 0.15));
    pill(b.x + 1, b.y + 1, BW - 2, BH - 2, 5, shade(c, 0, 0.5)); pill(b.x + 2, b.y + 2, BW - 4, BH - 4, 4, m);
    g.fillStyle = shade(c, 0, 0.16); g.globalAlpha = 0.6; for (var i = 0; i < 5; i++) g.fillRect(b.x + 6.5 + i * 6, b.y + 6.5, 1.6, BH - 11); g.globalAlpha = 1;
    pill(b.x + 5, b.y + 3.5, BW - 10, 1.8, 1, 'rgba(255,255,255,0.55)');
    if (b.hp > 1) { g.strokeStyle = '#eef2fb'; g.lineWidth = 1.5; g.beginPath(); g.roundRect(b.x + 2.5, b.y + 2.5, BW - 5, BH - 5, 4); g.stroke(); }
    if (b.lit > 0) { g.globalAlpha = b.lit * 0.7; pill(b.x + 1, b.y + 1, BW - 2, BH - 2, 5, '#fff'); g.globalAlpha = 1; }
  }
  function drawShip() {
    var x = ship.x, w = ship.w / 2, y = PY;
    pill(x - w * 0.34, y - 17, w * 0.5, 11, [4, 4, 0, 0], '#f4f6fc'); pill(x - w * 0.18, y - 25, w * 0.18, 9, 2, '#f2705e'); g.fillStyle = '#5f86bd'; for (var i = 0; i < 3; i++) g.fillRect(x - w * 0.28 + i * w * 0.15, y - 14, w * 0.09, 4);
    g.beginPath(); g.moveTo(x - w, y - 8); g.lineTo(x + w, y - 8); g.quadraticCurveTo(x + w * 0.95, y + 8, x + w * 0.72, y + 10); g.lineTo(x - w * 0.76, y + 10); g.quadraticCurveTo(x - w * 0.96, y + 4, x - w, y - 8);
    var m = g.createLinearGradient(0, y - 8, 0, y + 10); m.addColorStop(0, '#5470b8'); m.addColorStop(0.62, '#2c3f78'); m.addColorStop(0.64, '#e2604f'); m.addColorStop(1, '#c04838'); g.fillStyle = m; g.fill();
    pill(x - w, y - 9.5, w * 2, 4, 2, ship.wide > 0 ? '#ffd35c' : '#fff');
  }
  function draw(dt) {
    g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, W, H);
    var bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, 'rgba(14,20,46,0.86)'); bg.addColorStop(1, 'rgba(34,46,92,0.78)'); pill(0, 0, W, H, 14, bg);
    if (state === 'play' && flash > 0) { flash = Math.max(0, flash - dt / 400); g.globalAlpha = flash * 0.4; pill(0, 0, W, H, 14, '#f2705e'); g.globalAlpha = 1; }
    for (var i = 0; i < lives; i++) { g.fillStyle = '#f2705e'; var hx = 18 + i * 20; g.beginPath(); g.moveTo(hx, 27); g.bezierCurveTo(hx - 14, 17, hx - 6, 8, hx, 15); g.bezierCurveTo(hx + 6, 8, hx + 14, 17, hx, 27); g.fill(); }
    bricks.forEach(function (b) { b.lit = Math.max(0, b.lit - dt / 160); crate(b); });
    drops.forEach(function (d) {
      var c = { W: '#ffd35c', M: '#4ba6ee', S: '#45c48e', H: '#f59ac0' }[d.k]; pill(d.x - 14, d.y - 9, 28, 18, 9, '#fff'); pill(d.x - 12, d.y - 7, 24, 14, 7, c);
      g.fillStyle = '#16204a'; g.font = '700 12px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText({ W: '↔', M: '●●', S: '≈', H: '♥' }[d.k], d.x, d.y + 1);
    });
    balls.forEach(function (b) {
      b.trail.forEach(function (p, i) { g.globalAlpha = i / 26; g.fillStyle = '#ffe2a0'; g.beginPath(); g.arc(p[0], p[1], BR * (0.3 + i / 13), 0, 7); g.fill(); }); g.globalAlpha = 1;
      var m = g.createRadialGradient(b.x - 2, b.y - 2, 1, b.x, b.y, BR); m.addColorStop(0, '#fff'); m.addColorStop(1, '#ffc23d'); g.fillStyle = m; g.beginPath(); g.arc(b.x, b.y, BR, 0, 7); g.fill();
    });
    if (ship) drawShip();
    bits = bits.filter(function (p) { p.t += dt; p.vy += 0.5 * dt; p.x += p.vx * dt / 1000; p.y += p.vy * dt / 1000; g.globalAlpha = Math.max(0, 1 - p.t / 600); g.fillStyle = p.c; g.fillRect(p.x, p.y, p.s, p.s); return p.t < 600; }); g.globalAlpha = 1;
    words = words.filter(function (p) {
      p.t += dt; var a = p.t / 1200; if (a >= 1) return false;
      g.globalAlpha = a > 0.7 ? (1 - a) / 0.3 : 1; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.font = '400 ' + p.s * (a < 0.1 ? 0.6 + a * 4 : 1) + 'px "Blocks Display", "Arial Black", sans-serif';
      g.lineWidth = p.s * 0.24; g.strokeStyle = '#10182c'; g.strokeText(p.text, W / 2, p.y - a * 12); g.fillStyle = '#ffc94d'; g.fillText(p.text, W / 2, p.y - a * 12); g.globalAlpha = 1; return true;
    });
    if (shown !== score) { shown += Math.ceil((score - shown) * 0.25); $('score').textContent = shown; }
    if ($('level').textContent !== String(level)) $('level').textContent = level;
  }
  function paint() {
    $('c-pick').hidden = true; $('go').hidden = false; $('alt').hidden = state === 'paused'; $('alt').textContent = t(net ? 'leave' : 'together');
    if (net) {
      var end = won !== null; $('pause').disabled = state !== 'play'; $('cover').hidden = state === 'play' ? !menu : performance.now() - overAt < 900; if ($('cover').hidden) return;
      $('c-title').textContent = end ? (won < 0 ? t('over') : t('win').replace('{p}', (won + 1) + 'P')) : state === 'over' ? t('over') : t('title');
      $('c-text').textContent = end ? Lobby.tally(function (p) { return p.no === Room.me ? score : p.score; }) + '\n' + (Room.players.length < 2 ? t('lone') : Room.host ? '' : t('wait')) : t(state === 'over' ? 'out' : 'menu');
      $('go').hidden = end ? !Room.host || Room.players.length < 2 : state === 'over'; $('go').textContent = t(end ? 'once' : 'resume'); return;
    }
    $('cover').hidden = state === 'play'; $('pause').disabled = state !== 'play'; if (state === 'play') return;
    var best = Kit.get('bricks-best');
    $('c-title').textContent = state === 'ready' ? t('title') : t(state);
    $('c-text').textContent = state === 'ready' ? t('intro') + (best ? '\n' + t('best') + ' ' + best : '') : state === 'over' ? t('score') + ' ' + score + '\n' + (record ? t('record') : t('best') + ' ' + best) : '';
    $('go').textContent = t(state === 'ready' ? 'play' : state === 'over' ? 'again' : 'resume');
  }
  function fit() {
    var m = $('main'), s = getComputedStyle(m), h = m.clientHeight - parseFloat(s.paddingTop) - parseFloat(s.paddingBottom) - (net && innerWidth < 760 ? $('rivals').offsetHeight + 10 : 0), w = m.clientWidth - 24, z = Math.min(h / H, w / W, 1.7), d = window.devicePixelRatio || 1;
    cv.style.width = W * z + 'px'; cv.style.height = H * z + 'px'; cv.width = Math.round(W * z * d); cv.height = Math.round(H * z * d); k = cv.width / W;
    Scene.resize(cv.getBoundingClientRect().bottom, W * z);
  }

  function aim(e) { var b = cv.getBoundingClientRect(); if (ship) ship.to = (e.clientX - b.left) / b.width * W; }
  document.addEventListener('pointermove', function (e) { if (state === 'play') aim(e); });
  var downAt = 0;
  cv.addEventListener('pointerdown', function (e) { aim(e); downAt = e.timeStamp; if (e.pointerType === 'mouse') press('rotate'); });
  cv.addEventListener('pointerup', function (e) { if (e.pointerType !== 'mouse') press('rotate'); });      /* place with a finger, let go to launch */
  document.addEventListener('keydown', function (e) {
    var b = e.target.closest && e.target.closest('button, a');
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') { keys.l = true; e.preventDefault(); } else if (e.code === 'ArrowRight' || e.code === 'KeyD') { keys.r = true; e.preventDefault(); }
    else if ((e.code === 'Space' || e.code === 'Enter' || e.code === 'ArrowUp') && !b) { e.preventDefault(); if (!e.repeat) press('rotate'); } else if (e.code === 'KeyP' || e.code === 'Escape') { if (!e.repeat) press('pause'); }
  });
  document.addEventListener('keyup', function (e) { if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.l = false; else if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.r = false; });
  window.addEventListener('blur', function () { keys.l = keys.r = false; pause(); }); document.addEventListener('visibilitychange', function () { if (document.hidden) pause(); });
  Kit.click('go', main); Kit.click('alt', function () { if (net) quit(); else Lobby.show(); }); Kit.click('pause', pause); Kit.sound();
  window.addEventListener('resize', fit);
  ship = { x: W / 2, w: 74, to: W / 2, wide: 0 }; build(); serve(); fit(); paint(); Scene.time(1, true);
  Lobby.init({ title: t('title'), rule: t('rule'), room: { game: 'bricks', max: 6, size: COLS * ROWS, top: 99 }, board: function () { return net ? picture : null; }, start: begin, end: finished, take: gotRows, boards: rivals, lost: home, change: function () { if (net) { rivals(); paint(); } } });
  window.BricksGame = { get: function () { return { state: state, net: net, bricks: bricks.length, lives: lives }; }, lives: function (n) { lives = n; balls = []; }, send: sendRows };
  var last = performance.now();
  requestAnimationFrame(function frame(now) { var dt = Math.min(34, Math.max(0, now - last)); last = now; var p = Kit.pads(Lobby.open ? function () {} : press); if (state === 'play') step(dt, p); draw(dt); Scene.draw(now, Kit.calm.matches); requestAnimationFrame(frame); });
})();
