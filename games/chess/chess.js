/* 체스: against the computer (engine.js in a worker) or for two on one device. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var t = Kit.words({
    ko: { together: '각자 기기로 함께', theirs: '상대 차례 · {p}', waiting: '상대 기기를 기다리는 중…', leave: '나가기', sure: '정말 나갈까요?', left: '상대가 나갔습니다.', wait: '방을 만든 사람이 다시 시작하면 이어집니다.', lostNet: '아쉽게 졌어요', rule: '둘이 각자 기기로 둡니다. 흑과 백은 판마다 바뀝니다.', title: '체스', intro: '말을 누르면 갈 수 있는 곳이 보입니다.', easy: '쉬움', mid: '보통', hard: '어려움', two: '둘이서', play: '시작', again: '한 번 더', undo: '무르기', fresh: '새 게임', w: '백', b: '흑', turn: '{p} 차례', you: '내 차례 · {p}', think: '컴퓨터가 생각 중', check: ' · 체크!', mate: '체크메이트', win: '{p} 승리!', won: '승리!', lost: '컴퓨터 승리', draw: '무승부', stale: '둘 곳이 없습니다 (스테일메이트)', bare: '말이 부족해 승부가 나지 않습니다', fifty: '50수 동안 잡힌 말과 폰의 움직임이 없었습니다', three: '같은 모양이 세 번 나왔습니다', promo: '무엇으로 바꿀까요?', names: ['', '폰', '나이트', '비숍', '룩', '퀸', '킹'] },
    en: { together: 'Together, each on their own', theirs: 'Their turn · {p}', waiting: 'Waiting for the other device…', leave: 'Leave', sure: 'Really leave?', left: 'The other player has left.', wait: 'The next game begins when the room\'s maker starts it.', lostNet: 'You lost', rule: 'Two players, each on their own device. Colours swap every game.', title: 'Chess', intro: 'Tap a piece to see where it can go.', easy: 'Easy', mid: 'Medium', hard: 'Hard', two: 'Two players', play: 'Start', again: 'Play again', undo: 'Undo', fresh: 'New game', w: 'White', b: 'Black', turn: '{p} to move', you: 'Your turn · {p}', think: 'The computer is thinking', check: ' · Check!', mate: 'Checkmate', win: '{p} wins!', won: 'You win!', lost: 'Computer wins', draw: 'Draw', stale: 'No legal move (stalemate)', bare: 'Not enough pieces left to win', fifty: '50 moves without a capture or a pawn move', three: 'The same position came up three times', promo: 'Turn it into what?', names: ['', 'pawn', 'knight', 'bishop', 'rook', 'queen', 'king'] }
  });
  document.title = t('title') + ' · Jaegeuk Kim';
  var s = Chess.fresh(), level = 'mid', state = 'ready', me = 1, log = [], keys = [], moves = [], sel = -1, cur = -1, drag = null, promo = null, why = '', winner = 0, overAt = 0, asked = 0, games = 0, slide = null, worker = null;
  try { level = localStorage.getItem('chess-level') || 'mid'; } catch (e) { /* storage off */ }
  if (['easy', 'mid', 'hard', 'two'].indexOf(level) < 0) level = 'mid';
  function human() { return state === 'play' && (!me || s.t === me); }

  /* ---- a room: the same board on two devices ---- */
  var net = false, sureT = 0;
  function seat(no) { var l = Room.players.map(function (p) { return p.no; }); return no === l[Room.round % 2 ? 0 : 1]; }      /* does this player have the first move this time */
  function quit() { Lobby.back(); net = false; clear(); }
  function leaving() {                   /* asked twice, since it gives the game away */
    if (!net) { clear(); return; }
    if (sureT) { clearTimeout(sureT); sureT = 0; quit(); return; }
    sureT = setTimeout(function () { sureT = 0; paint(); }, 2600); paint();
  }
  function clear() { asked++; state = 'ready'; s = Chess.fresh(); log = []; me = 1; sel = cur = -1; promo = drag = slide = null; paint(); }
  function begin() {
    clear(); net = true; keys = [Chess.key(s)]; moves = Chess.legal(s); why = ''; winner = 0; state = 'play'; me = seat(Room.me) ? 1 : -1; Sound.play('start'); paint();
  }
  function told(l) {                     /* the other device's list of moves: add what is new, if it is a legal move of theirs */
    if (!net || l.length <= log.length || !log.every(function (u, i) { return l[i] === u.m; })) return;
    for (var i = log.length; i < l.length && state === 'play'; i++) { if (s.t === me || moves.indexOf(l[i]) < 0) return; go(l[i]); }
  }
  function finished(no) {                /* the host says it is over */
    if (!net) return;
    if (state === 'play') { why = 'left'; winner = no === Room.me ? me : -me; state = 'over'; overAt = performance.now(); setTimeout(paint, 1500); }
    paint();
  }
  function main() { if (!net) start(); else Room.start(); }
  function ask() {
    if (net) return;
    if (state !== 'play' || human()) return;
    var n = ++asked, since = performance.now();
    function got(m) { if (n === asked && state === 'play') setTimeout(function () { if (n === asked && state === 'play') go(m); }, Math.max(0, 450 - (performance.now() - since))); }
    try {
      if (!worker) worker = new Worker('engine.js?v=1');
      worker.onmessage = function (e) { if (e.data.n === n) got(e.data.m); };
      worker.onerror = function () { worker = null; got(Chess.think(s, level === 'hard' ? 'mid' : level, keys)); };
      worker.postMessage({ n: n, s: s, level: level, seen: keys });
    } catch (e) { setTimeout(function () { got(Chess.think(s, level === 'hard' ? 'mid' : level, keys)); }, 30); }
  }
  function start() {
    s = Chess.fresh(); log = []; keys = [Chess.key(s)]; sel = cur = -1; promo = drag = slide = null; why = ''; winner = 0; asked++; state = 'play';
    me = level === 'two' ? 0 : games % 2 ? -1 : 1; games++; moves = Chess.legal(s); Sound.play('start'); paint(); ask();
  }
  function go(m) {
    var from = m & 63, to = m >> 6 & 63, u = Chess.make(s, m); log.push(u); keys.push(Chess.key(s)); sel = -1; promo = null; slide = drag && drag.done ? null : { to: to, from: from, t: performance.now() }; drag = null;
    moves = Chess.legal(s); if (net && -s.t === me) Room.log(log.map(function (q) { return q.m; }));
    var chk = Chess.inCheck(s, s.t), k = keys[keys.length - 1];
    if (!moves.length) { why = chk ? 'mate' : 'stale'; winner = chk ? -s.t : 0; } else if (Chess.bare(s)) why = 'bare'; else if (s.h >= 100) why = 'fifty'; else if (keys.filter(function (q) { return q === k; }).length > 2) why = 'three';
    Sound.play('land', !!u.x); if (chk) Sound.play('rotate'); Pads.rumble(50, u.x ? 0.5 : 0.25);
    if (why) {
      state = 'over'; overAt = performance.now(); var mine = winner && (!me || winner === me); if (net) { var who = Room.players.filter(function (p) { return seat(p.no) === (winner > 0); })[0]; Room.finish(winner && who ? who.no : -1); } else if (me && mine) Kit.put('chess-wins', Kit.get('chess-wins') + 1);
      if (mine && !Kit.calm.matches) Scene.celebrate(5500); setTimeout(function () { Sound.play(mine ? 'clear' : 'over', 3, 2); }, 350); setTimeout(paint, 1500);
    }
    paint(); ask();
  }
  function undo() {
    if (net || state !== 'play' || !human()) return; var n = me ? 2 : 1; if (log.length < n || (me < 0 && log.length < 3)) return;
    while (n--) { Chess.undo(s, log.pop()); keys.pop(); } moves = Chess.legal(s); sel = -1; promo = slide = null; Sound.play('rotate'); paint();
  }
  function targets(f) { return moves.filter(function (m) { return (m & 63) === f; }); }
  function pick(q) {                     /* a square was chosen: select a piece, or move the selected one */
    if (!human()) return false;
    if (sel >= 0 && sel !== q) { var l = targets(sel).filter(function (m) { return (m >> 6 & 63) === q; }); if (l.length > 1) { promo = l; paint(); return true; } if (l.length) { go(l[0]); return true; } }
    var old = sel; sel = s.b[q] * s.t > 0 && sel !== q ? q : -1; if (sel !== old) Sound.play('move'); return false;
  }
  function press(a) {
    Sound.wake();
    if (state !== 'play') { if ((a === 'rotate' || a === 'pause') && (state === 'ready' || performance.now() - overAt > 1500)) main(); return; }
    if (promo) { if (a === 'rotate') go(promo[0]); return; }
    if (a === 'rotate') { if (cur < 0) cur = me < 0 ? 12 : 52; else pick(cur); return; }
    if (a === 'drop') { if (sel >= 0) sel = -1; else undo(); return; }
    var d = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[a]; if (!d) return; var f = me < 0 ? -1 : 1;
    if (cur < 0) cur = me < 0 ? 12 : 52; else cur = ((cur & 7) + d[0] * f + 8) % 8 + ((cur >> 3) + d[1] * f + 8) % 8 * 8; Sound.play('move');
  }

  /* ---- pieces, drawn on a 100 by 100 square ---- */
  var BASE = 'M26 89q-4 0-4-4 0-8 9-9h38q9 1 9 9 0 4-4 4z', SHAPE = [null,
    'M50 19a15 15 0 0 1 9 27q-1 2 0 4 1 15 9 26H32q8-11 9-26 1-2 0-4a15 15 0 0 1 9-27z',
    'M34 77q-1-17 13-27-9 1-15 8-5 5-10 0-3-5 1-10 8-13 15-19l1-13q0-3 3-1l9 8q23 5 25 32 1 13-4 22z',
    'M50 12q5 0 5 5 0 2-1 4 15 12 15 25 0 9-8 14 1 10 6 17H33q5-7 6-17-8-5-8-14 0-13 15-25-1-2-1-4 0-5 5-5z',
    'M27 20q0-3 3-3h6q3 0 3 3v6h6v-6q0-3 3-3h4q3 0 3 3v6h6v-6q0-3 3-3h6q3 0 3 3v17l-9 8 2 32H34l2-32-9-8z',
    'M21 30l13 15 4-25 12 21 12-21 4 25 13-15-8 35q0 6 2 12H27q2-6 2-12z',
    'M50 37q-5-10-16-9-14 3-12 18 2 11 11 18l-1 13h36l-1-13q9-7 11-18 2-15-12-18-11-1-16 9z'].map(function (p) { return p && new Path2D(p); });
  var FOOT = new Path2D(BASE), CROSS = new Path2D('M50 31V12M42 19h16'), SLASH = new Path2D('M50 30v16M42 38h16');
  function piece(c, p, x, y, z) {
    if (!p) return;                      /* taken back while it was still sliding */
    var w = p > 0, a = Math.abs(p), m = c.createLinearGradient(0, 10, 0, 90), edge = w ? '#5a6494' : '#10173a';
    if (w) { m.addColorStop(0, '#fff'); m.addColorStop(0.55, '#f6f3fb'); m.addColorStop(1, '#cfcde6'); } else { m.addColorStop(0, '#6d7fc0'); m.addColorStop(0.45, '#3b4a86'); m.addColorStop(1, '#222c5c'); }
    c.save(); c.translate(x, y); c.scale(z / 100, z / 100); c.lineJoin = c.lineCap = 'round';
    c.fillStyle = 'rgba(30,20,60,0.22)'; c.beginPath(); c.ellipse(50, 89, 31, 6, 0, 0, 7); c.fill();
    if (a === 6) { c.strokeStyle = edge; c.lineWidth = 11; c.stroke(CROSS); c.strokeStyle = w ? '#fff' : '#5a6bab'; c.lineWidth = 5; c.stroke(CROSS); }
    c.strokeStyle = edge; c.lineWidth = 5; [SHAPE[a], FOOT].forEach(function (q) { c.stroke(q); c.fillStyle = m; c.fill(q); });
    if (a === 5) [[21, 29], [38, 19], [62, 19], [79, 29]].forEach(function (q) { c.beginPath(); c.arc(q[0], q[1], 5, 0, 7); c.lineWidth = 4; c.stroke(); c.fillStyle = w ? '#ffd35c' : '#ffb15c'; c.fill(); });
    if (a === 3) { c.lineWidth = 3.5; c.strokeStyle = w ? '#8a92bd' : '#aebbe8'; c.stroke(SLASH); }
    if (a === 2) { c.fillStyle = w ? edge : '#dfe6ff'; c.beginPath(); c.arc(47, 36, 3.4, 0, 7); c.fill(); }
    c.restore();
  }

  var cv = $('board'), g = cv.getContext('2d'), z = 40, rim = 10, d = 1;
  function fit() {
    var m = $('main'), c = getComputedStyle(m), h = m.clientHeight - parseFloat(c.paddingTop) - parseFloat(c.paddingBottom) - $('acts').offsetHeight - 10, w = Math.floor(Math.max(240, Math.min(h, m.clientWidth - 16, 720)));
    d = window.devicePixelRatio || 1; rim = w * 0.022; z = (w - 2 * rim) / 8; cv.style.width = cv.style.height = w + 'px'; cv.width = cv.height = Math.round(w * d); Scene.resize(cv.getBoundingClientRect().bottom, w);
  }
  function X(q) { var v = q & 7; return rim + (me < 0 ? 7 - v : v) * z; }
  function Y(q) { var v = q >> 3; return rim + (me < 0 ? 7 - v : v) * z; }
  function draw(now) {
    var w = cv.width / d, q; g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, w);
    g.fillStyle = '#31417a'; g.beginPath(); g.roundRect(0, 0, w, w, 12); g.fill(); g.save(); g.beginPath(); g.roundRect(rim, rim, w - 2 * rim, w - 2 * rim, 6); g.clip();
    var last = log.length ? log[log.length - 1].m : -1, chk = state !== 'ready' && Chess.inCheck(s, s.t) ? s.b.indexOf(6 * s.t) : -1;
    for (q = 0; q < 64; q++) {
      var dark = (q & 1) ^ (q >> 3 & 1); g.fillStyle = dark ? '#7fa6d6' : '#eef3fb'; g.fillRect(X(q), Y(q), z + 0.5, z + 0.5);
      if (last >= 0 && (q === (last & 63) || q === (last >> 6 & 63))) { g.fillStyle = 'rgba(255,205,80,0.5)'; g.fillRect(X(q), Y(q), z + 0.5, z + 0.5); }
      if (q === sel) { g.fillStyle = 'rgba(255,170,60,0.75)'; g.fillRect(X(q), Y(q), z + 0.5, z + 0.5); }
      if (q === chk) { var r = g.createRadialGradient(X(q) + z / 2, Y(q) + z / 2, z * 0.1, X(q) + z / 2, Y(q) + z / 2, z * 0.7); r.addColorStop(0, 'rgba(240,70,50,0.95)'); r.addColorStop(1, 'rgba(240,70,50,0)'); g.fillStyle = r; g.fillRect(X(q), Y(q), z, z); }
      g.fillStyle = dark ? '#eef3fb' : '#6f93c4'; g.font = '600 ' + Math.max(9, z * 0.19) + 'px sans-serif'; g.textBaseline = 'alphabetic';
      if (Y(q) > w - rim - z * 1.1) { g.textAlign = 'right'; g.fillText('abcdefgh'[q & 7], X(q) + z * 0.95, Y(q) + z * 0.94); } if (X(q) < rim + 1) { g.textAlign = 'left'; g.fillText(8 - (q >> 3), X(q) + z * 0.05, Y(q) + z * 0.21); }
    }
    g.restore();
    if (sel >= 0) targets(sel).forEach(function (m) { var o = m >> 6 & 63, x = X(o) + z / 2, y = Y(o) + z / 2; g.beginPath(); if (s.b[o] || m >> 15 === 1) { g.lineWidth = z * 0.09; g.strokeStyle = 'rgba(240,90,60,0.8)'; g.arc(x, y, z * 0.44, 0, 7); g.stroke(); } else { g.fillStyle = 'rgba(40,60,130,0.38)'; g.arc(x, y, z * 0.15, 0, 7); g.fill(); } });
    var a = slide && !Kit.calm.matches ? Math.min(1, (now - slide.t) / 190) : 1; if (a >= 1) slide = null; a = 1 - Math.pow(1 - a, 3);
    for (q = 0; q < 64; q++) if (s.b[q] && !(slide && slide.to === q) && !(drag && drag.moved && drag.from === q)) piece(g, s.b[q], X(q), Y(q), z);
    if (slide) piece(g, s.b[slide.to], X(slide.from) + (X(slide.to) - X(slide.from)) * a, Y(slide.from) + (Y(slide.to) - Y(slide.from)) * a, z);
    if (cur >= 0 && human()) { g.strokeStyle = '#f2654f'; g.lineWidth = 3; g.beginPath(); g.roundRect(X(cur) + 2, Y(cur) + 2, z - 4, z - 4, 5); g.stroke(); }
    if (drag && drag.moved) piece(g, s.b[drag.from], drag.x - z * 0.62, drag.y - z * (drag.touch ? 1.15 : 0.7), z * 1.24);
  }
  function paint() {
    var end = state === 'over', who = t(s.t > 0 ? 'w' : 'b'), chk = state === 'play' && Chess.inCheck(s, s.t);
    $('turn').innerHTML = ''; var dot = document.createElement('i'); dot.className = s.t > 0 ? 'wh' : 'bk'; dot.hidden = state !== 'play'; $('turn').appendChild(dot);
    $('turn').appendChild(document.createTextNode(state !== 'play' ? t('title') : (!me ? t('turn').replace('{p}', who) : s.t === me ? t('you').replace('{p}', who) : net ? (Room.quiet() ? t('waiting') : t('theirs').replace('{p}', who)) : t('think')) + (chk ? t('check') : '')));
    $('undo').hidden = net; $('new').hidden = net && end; $('new').textContent = net ? t(sureT ? 'sure' : 'leave') : t('fresh');
    $('undo').disabled = !human() || log.length < (me < 0 ? 3 : me ? 2 : 1); $('new').disabled = state === 'ready';
    $('promo').hidden = !promo; if (promo) { $('p-ask').textContent = t('promo'); $('p-row').textContent = ''; promo.forEach(function (m) { var r = m >> 12 & 7, x = document.createElement('button'), c = document.createElement('canvas'); x.type = 'button'; x.className = 'quiet'; x.setAttribute('aria-label', t('names')[r]); c.width = c.height = 112; c.style.width = c.style.height = '56px'; piece(c.getContext('2d'), r * s.t, 0, 0, 112); x.appendChild(c); x.addEventListener('click', function () { go(m); }); $('p-row').appendChild(x); }); }
    $('cover').hidden = state === 'play' || (end && performance.now() - overAt < 1450); if (state === 'play') return;
    $('c-title').textContent = !end ? t('title') : !winner ? t('draw') : !me ? t('win').replace('{p}', t(winner > 0 ? 'w' : 'b')) : winner === me ? t('won') : t(net ? 'lostNet' : 'lost');
    $('c-text').textContent = end ? t(why) : t('intro'); 
    if (end && net) $('c-text').textContent += '\n' + Lobby.tally() + (Room.host || why === 'left' ? '' : '\n' + t('wait'));
    $('go').hidden = end && net && (!Room.host || Room.players.length < 2); $('c-pick').hidden = end && net; $('alt').textContent = t(end && net ? 'leave' : 'together'); $('go').textContent = t(end ? 'again' : 'play');
    Array.prototype.forEach.call($('c-pick').children, function (x) { x.setAttribute('aria-pressed', x.value === level); });
  }
  ['easy', 'mid', 'hard', 'two'].forEach(function (v) { var x = document.createElement('button'); x.type = 'button'; x.className = 'quiet'; x.value = v; x.textContent = t(v); x.addEventListener('click', function () { level = v; games = 0; Kit.put('chess-level', v); x.blur(); paint(); }); $('c-pick').appendChild(x); });

  function spot(e) { var r = cv.getBoundingClientRect(), x = Math.floor((e.clientX - r.left - rim) / z), y = Math.floor((e.clientY - r.top - rim) / z); if (x < 0 || y < 0 || x > 7 || y > 7) return -1; return me < 0 ? (7 - y) * 8 + 7 - x : y * 8 + x; }
  cv.addEventListener('pointerdown', function (e) {
    cur = -1; if (promo) { promo = null; paint(); return; } var q = spot(e), r = cv.getBoundingClientRect(); if (q < 0 || !human()) return;
    var was = sel; if (pick(q)) return;
    if (s.b[q] * s.t > 0) { sel = q; drag = { from: q, x: e.clientX - r.left, y: e.clientY - r.top, x0: e.clientX, y0: e.clientY, moved: false, again: was === q, touch: e.pointerType !== 'mouse' }; try { cv.setPointerCapture(e.pointerId); } catch (x) { /* gone already */ } }
  });
  cv.addEventListener('pointermove', function (e) { if (!drag) return; var r = cv.getBoundingClientRect(); drag.x = e.clientX - r.left; drag.y = e.clientY - r.top; if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > 7) drag.moved = true; });
  cv.addEventListener('pointerup', function (e) {
    if (!drag) return; var k = drag, q = spot(e); drag = null;
    if (k.moved && q >= 0 && q !== k.from && human()) { var l = targets(k.from).filter(function (m) { return (m >> 6 & 63) === q; }); if (l.length > 1) { promo = l; paint(); } else if (l.length) { go(l[0]); slide = null; } } else if (!k.moved && k.again) sel = -1;
  });
  cv.addEventListener('pointercancel', function () { drag = null; });
  document.addEventListener('keydown', function (e) {
    if (e.target.closest && e.target.closest('button, a') && (e.code === 'Enter' || e.code === 'Space')) return;
    var a = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', Space: 'rotate', Enter: 'rotate', Backspace: 'drop', KeyZ: 'drop', Escape: 'drop' }[e.code]; if (a && !(e.code === 'Escape' && sel < 0)) { e.preventDefault(); press(a); }
  });
  Kit.click('go', main); Kit.click('alt', function () { if (net) quit(); else Lobby.show(); }); Kit.click('undo', undo); Kit.click('new', leaving); Kit.sound();
  window.addEventListener('resize', fit); paint(); fit(); Scene.time(Kit.sky(), true);
  requestAnimationFrame(function frame(now) { Kit.steer(Lobby.open ? function () {} : press, now); draw(now); Scene.draw(now, Kit.calm.matches); requestAnimationFrame(frame); });
  Lobby.init({ title: t('title'), rule: t('rule'), room: { game: 'chess', max: 2, turn: true }, start: begin, log: told, end: finished, lost: function () { net = false; clear(); }, change: function () { if (net) paint(); } });
  setInterval(function () { if (net && state === 'play') paint(); }, 2000);      /* notices a device that went quiet */
  window.ChessGame = { set: function (v, as) { s = v; me = as; log = []; keys = [Chess.key(s)]; moves = Chess.legal(s); state = 'play'; sel = -1; paint(); ask(); }, get: function () { return { s: s, state: state, why: why, winner: winner, log: log.length, me: me, net: net }; } };
})();
