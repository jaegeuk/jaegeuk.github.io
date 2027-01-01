/* 오목: five in a row on a 15 by 15 board, against the computer or for two on one device. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var t = Kit.words({
    ko: { together: '각자 기기로 함께', theirs: '상대 차례 · {p}', waiting: '상대 기기를 기다리는 중…', leave: '나가기', sure: '정말 나갈까요?', left: '상대가 나갔습니다.', wait: '방을 만든 사람이 다시 시작하면 이어집니다.', lostNet: '아쉽게 졌어요', rule: '둘이 각자 기기로 둡니다. 흑과 백은 판마다 바뀝니다.', title: '오목', intro: '가로, 세로, 대각선으로\n돌 다섯 개를 먼저 이으면 승리.', easy: '쉬움', mid: '보통', hard: '어려움', two: '둘이서', play: '시작', again: '한 번 더', undo: '무르기', put: '놓기', fresh: '새 게임', black: '흑', white: '백', turn: '{p} 차례', think: '컴퓨터가 생각 중', you: '내 차례 · {p}', win: '{p} 승리!', won: '승리!', lost: '컴퓨터 승리', draw: '무승부', tally: '컴퓨터에게 모두 {n}승' },
    en: { together: 'Together, each on their own', theirs: 'Their turn · {p}', waiting: 'Waiting for the other device…', leave: 'Leave', sure: 'Really leave?', left: 'The other player has left.', wait: 'The next game begins when the room\'s maker starts it.', lostNet: 'You lost', rule: 'Two players, each on their own device. Colours swap every game.', title: 'Five in a Row', intro: 'Line up five stones first: across,\ndown or on a diagonal.', easy: 'Easy', mid: 'Medium', hard: 'Hard', two: 'Two players', play: 'Start', again: 'Play again', undo: 'Undo', put: 'Place', fresh: 'New game', black: 'Black', white: 'White', turn: '{p} to play', think: 'The computer is thinking', you: 'Your turn · {p}', win: '{p} wins!', won: 'You win!', lost: 'Computer wins', draw: 'Draw', tally: '{n} wins over the computer' }
  });
  document.title = t('title') + ' · Jaegeuk Kim';
  var N = 15, DIRS = [[1, 0], [0, 1], [1, 1], [1, -1]], VAL = [0, 1, 14, 130, 1600, 200000];
  var level = 'mid', state = 'ready', b = [], moves = [], turn = 1, me = 1, mark = null, cur = null, line = null, overAt = 0, timer = 0, coarse = matchMedia('(pointer: coarse)').matches, games = 0;
  try { level = localStorage.getItem('omok-level') || 'mid'; } catch (e) { /* storage off */ }
  if (['easy', 'mid', 'hard', 'two'].indexOf(level) < 0) level = 'mid';
  function at(x, y) { return x < 0 || y < 0 || x >= N || y >= N ? 3 : b[y * N + x]; }

  /* ---- rules ---- */
  function five(x, y) {
    var c = at(x, y);
    for (var d = 0; d < 4; d++) {
      var l = [[x, y]], i, dx = DIRS[d][0], dy = DIRS[d][1];
      for (i = 1; at(x + dx * i, y + dy * i) === c; i++) l.push([x + dx * i, y + dy * i]);
      for (i = 1; at(x - dx * i, y - dy * i) === c; i++) l.unshift([x - dx * i, y - dy * i]);
      if (l.length >= 5) return l;
    }
    return null;
  }

  /* ---- the computer: every window of five through a point that only one side can still fill counts for that side ---- */
  function worth(x, y, c) {
    var sum = 0, threats = 0;
    for (var d = 0; d < 4; d++) {
      var dx = DIRS[d][0], dy = DIRS[d][1], best = 0, open = 0;
      for (var s = -4; s <= 0; s++) {
        var n = 1, ok = true;
        for (var i = s; i < s + 5; i++) { if (!i) continue; var v = at(x + dx * i, y + dy * i); if (v === c) n++; else if (v) { ok = false; break; } }
        if (!ok) continue;
        sum += VAL[n]; if (n > best) { best = n; open = 1; } else if (n === best) open++;
      }
      if (best >= 4 || (best === 3 && open >= 2)) threats++;
      if (best === 4 && open >= 2) sum += 9000;      /* open four */
    }
    return sum + (threats > 1 ? 4000 : 0);
  }
  function options(c, most) {
    var l = [];
    for (var y = 0; y < N; y++) for (var x = 0; x < N; x++) {
      if (at(x, y)) continue;
      var near = false; for (var j = -2; j <= 2 && !near; j++) for (var i = -2; i <= 2; i++) { var v = at(x + i, y + j); if (v === 1 || v === 2) { near = true; break; } }
      if (near) l.push({ x: x, y: y, v: worth(x, y, c) * 1.15 + worth(x, y, 3 - c) - (Math.abs(x - 7) + Math.abs(y - 7)) * 0.1 });
    }
    return l.sort(function (p, q) { return q.v - p.v; }).slice(0, most);
  }
  function search(c, depth, alpha, beta) {      /* value for c, looking depth moves ahead */
    var l = options(c, 7); if (!l.length) return 0;
    if (!depth) return l[0].v;
    for (var i = 0; i < l.length; i++) {
      var m = l[i], w = worth(m.x, m.y, c), v;
      if (w >= VAL[5]) return 1e7 + depth;
      b[m.y * N + m.x] = c; v = w * 0.5 - search(3 - c, depth - 1, -beta, -alpha) * 0.9; b[m.y * N + m.x] = 0;
      if (v > alpha) alpha = v; if (alpha >= beta) break;
    }
    return alpha;
  }
  function think(c) {
    if (!moves.length) return [7, 7];
    var l = options(c, level === 'hard' ? 10 : 8); if (!l.length) return null;
    if (level === 'easy') { if (l[0].v > 30000) return [l[0].x, l[0].y]; var p = l[Math.floor(Math.random() * Math.random() * Math.min(6, l.length))]; return [p.x, p.y]; }
    if (level === 'mid') { var n = l.filter(function (m) { return m.v > l[0].v * 0.93; }), q = n[Math.floor(Math.random() * n.length)]; return [q.x, q.y]; }
    var best = l[0], top = -1e18;
    if (l[0].v < VAL[5]) l.forEach(function (m) { b[m.y * N + m.x] = c; var v = worth(m.x, m.y, c) * 0.5 - search(3 - c, 3, -1e18, -top) * 0.9; b[m.y * N + m.x] = 0; if (v > top) { top = v; best = m; } });
    return [best.x, best.y];
  }

  /* ---- a game ---- */
  function start() {
    clearTimeout(timer); b = []; for (var i = 0; i < N * N; i++) b.push(0);
    moves = []; turn = 1; mark = null; line = null; cur = null; state = 'play'; me = level === 'two' ? 0 : games % 2 ? 2 : 1; games++;
    Sound.play('start'); paint(); answer();
  }

  /* ---- a room: the same board on two devices ---- */
  var net = false, sureT = 0;
  function seat(no) { var l = Room.players.map(function (p) { return p.no; }); return no === l[Room.round % 2 ? 0 : 1]; }      /* does this player have the first move this time */
  function quit() { Lobby.back(); net = false; clear(); }
  function leaving() {                   /* asked twice, since it gives the game away */
    if (!net) { clear(); return; }
    if (sureT) { clearTimeout(sureT); sureT = 0; quit(); return; }
    sureT = setTimeout(function () { sureT = 0; paint(); }, 2600); paint();
  }
  function clear() { clearTimeout(timer); state = 'ready'; moves = []; line = null; mark = cur = null; for (var i = 0; i < N * N; i++) b[i] = 0; paint(); }
  function begin() {
    clearTimeout(timer); net = true; clear(); turn = 1; state = 'play'; left = false; me = seat(Room.me) ? 1 : 2; Sound.play('start'); paint();
  }
  function told(l) {                     /* the other device's list of moves: add what is new, if it is theirs to play */
    if (!net || l.length <= moves.length || !moves.every(function (m, i) { return l[i] === m[1] * N + m[0]; })) return;
    for (var i = moves.length; i < l.length && state === 'play'; i++) { var q = l[i]; if (q >= N * N || turn === me || b[q]) return; place(q % N, Math.floor(q / N)); }
  }
  function finished(no) {                /* the host says it is over */
    if (!net) return;
    if (state === 'play') { left = true; state = 'over'; overAt = performance.now(); if (no === Room.me) turn = me; setTimeout(paint, 1300); }
    paint();
  }
  var left = false;
  function answer() {
    if (net) return;
    if (state !== 'play' || !me || turn === me) return;
    paint(); timer = setTimeout(function () { var m = think(turn); if (m) place(m[0], m[1]); }, moves.length ? 380 : 250);
  }
  function place(x, y) {
    if (state !== 'play' || at(x, y)) return;
    b[y * N + x] = turn; moves.push([x, y, performance.now()]); mark = null; Sound.play('land', true); Pads.rumble(50, 0.25);
    if (net && turn === me) Room.log(moves.map(function (m) { return m[1] * N + m[0]; }));
    line = five(x, y);
    if (line || moves.length === N * N) {
      state = 'over'; overAt = performance.now(); var mine = line && (!me || turn === me);
      if (net) { var who = Room.players.filter(function (p) { return seat(p.no) === (turn === 1); })[0]; Room.finish(line && who ? who.no : -1); }
      else if (me && mine) Kit.put('omok-wins', Kit.get('omok-wins') + 1);
      setTimeout(function () { Sound.play(mine ? 'clear' : 'over', 3, 2); }, 350); if (mine && !Kit.calm.matches) Scene.celebrate(5500);
      setTimeout(paint, 1300); paint(); return;
    }
    turn = 3 - turn; paint(); answer();
  }
  function main() { if (!net) start(); else Room.start(); }
  function human() { return state === 'play' && (!me || turn === me); }
  function undo() {
    if (net || state !== 'play' || !moves.length || !human()) return;
    var n = me ? 2 : 1; if (moves.length < n || (me === 2 && moves.length < 3)) return;
    while (n--) { var m = moves.pop(); b[m[1] * N + m[0]] = 0; turn = 3 - turn; }
    mark = null; Sound.play('rotate'); paint();
  }
  function press(a) {
    Sound.wake();
    if (state !== 'play') { if ((a === 'rotate' || a === 'pause') && (state === 'ready' || performance.now() - overAt > 1300)) main(); return; }
    if (a === 'rotate') { if (human()) { if (cur) place(cur[0], cur[1]); else cur = [7, 7]; } return; }
    if (a === 'drop') { undo(); return; }
    var d = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[a]; if (!d) return;
    cur = cur ? [(cur[0] + d[0] + N) % N, (cur[1] + d[1] + N) % N] : [7, 7]; Sound.play('move');
  }

  /* ---- drawing ---- */
  var cv = $('board'), g = cv.getContext('2d'), px = 20, pad = 20, d = 1;
  function fit() {
    var m = $('main'), s = getComputedStyle(m), h = m.clientHeight - parseFloat(s.paddingTop) - parseFloat(s.paddingBottom) - $('acts').offsetHeight - 10, z = Math.floor(Math.max(240, Math.min(h, m.clientWidth - 16, 720)));
    d = window.devicePixelRatio || 1; px = z / (N + 0.5); pad = px * 0.75; cv.style.width = cv.style.height = z + 'px'; cv.width = cv.height = Math.round(z * d);
    Scene.resize(cv.getBoundingClientRect().bottom, z);
  }
  function X(i) { return pad + i * px; }
  function stone(x, y, c, r, a) {
    g.globalAlpha = a; g.fillStyle = 'rgba(70,35,5,0.35)'; g.beginPath(); g.arc(x + r * 0.08, y + r * 0.16, r, 0, 7); g.fill();
    var m = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r); if (c === 1) { m.addColorStop(0, '#7f8fc0'); m.addColorStop(0.5, '#2d3867'); m.addColorStop(1, '#141b3d'); } else { m.addColorStop(0, '#fff'); m.addColorStop(0.6, '#f3f1f6'); m.addColorStop(1, '#c6c3d6'); }
    g.fillStyle = m; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.globalAlpha = 1;
  }
  function draw(now) {
    var z = cv.width / d, i; g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, z, z);
    var m = g.createLinearGradient(0, 0, z, z); m.addColorStop(0, '#f8d596'); m.addColorStop(0.5, '#efc079'); m.addColorStop(1, '#e3ab60'); g.fillStyle = m; g.beginPath(); g.roundRect(0, 0, z, z, 14); g.fill();
    g.strokeStyle = 'rgba(170,110,40,0.16)'; g.lineWidth = 2; for (i = 0; i < 9; i++) { g.beginPath(); var wy = z * (i + 0.5) / 9; g.moveTo(4, wy); g.bezierCurveTo(z * 0.3, wy - 14 + i * 3, z * 0.6, wy + 16 - i * 2, z - 4, wy - 4); g.stroke(); }
    g.strokeStyle = 'rgba(95,55,15,0.75)'; g.lineWidth = 1; g.beginPath(); for (i = 0; i < N; i++) { g.moveTo(X(i), X(0)); g.lineTo(X(i), X(N - 1)); g.moveTo(X(0), X(i)); g.lineTo(X(N - 1), X(i)); } g.stroke();
    g.fillStyle = 'rgba(95,55,15,0.9)'; [3, 7, 11].forEach(function (y) { [3, 7, 11].forEach(function (x) { g.beginPath(); g.arc(X(x), X(y), px * 0.1, 0, 7); g.fill(); }); });
    moves.forEach(function (v, n) { var a = Kit.calm.matches ? 1 : Math.min(1, (now - v[2]) / 130); stone(X(v[0]), X(v[1]), n % 2 ? 2 : 1, px * 0.45 * (1.35 - 0.35 * a), 0.4 + 0.6 * a); });
    var l = moves[moves.length - 1]; if (l && !line) { g.fillStyle = '#f2654f'; g.beginPath(); g.arc(X(l[0]), X(l[1]), px * 0.11, 0, 7); g.fill(); }
    if (line) { var q = Kit.calm.matches ? 1 : Math.min(1, (now - overAt) / 500), s = line[0], e = line[line.length - 1]; g.strokeStyle = '#f2654f'; g.lineWidth = px * 0.18; g.lineCap = 'round'; g.beginPath(); g.moveTo(X(s[0]), X(s[1])); g.lineTo(X(s[0]) + (X(e[0]) - X(s[0])) * q, X(s[1]) + (X(e[1]) - X(s[1])) * q); g.stroke(); g.lineCap = 'butt'; }
    var h = mark || cur; if (h && human() && !at(h[0], h[1])) stone(X(h[0]), X(h[1]), turn, px * 0.45, 0.55);
    if (h && human()) { g.strokeStyle = '#f2654f'; g.lineWidth = 2.5; var w = px * (0.5 + (Kit.calm.matches ? 0 : 0.03 * Math.sin(now / 160))); g.beginPath(); g.roundRect(X(h[0]) - w, X(h[1]) - w, w * 2, w * 2, 5); g.stroke(); }
  }
  function paint() {
    var end = state === 'over', who = t(turn === 1 ? 'black' : 'white');
    $('turn').innerHTML = ''; var dot = document.createElement('i'); dot.className = turn === 1 ? 'bk' : 'wh'; $('turn').appendChild(dot); $('turn').appendChild(document.createTextNode(state !== 'play' ? t('title') : !me ? t('turn').replace('{p}', who) : turn === me ? t('you').replace('{p}', who) : net ? (Room.quiet() ? t('waiting') : t('theirs').replace('{p}', who)) : t('think'))); dot.hidden = state !== 'play';
    $('undo').hidden = net; $('new').hidden = net && end; $('new').textContent = net ? t(sureT ? 'sure' : 'leave') : t('fresh');
    $('undo').disabled = state !== 'play' || !human() || moves.length < (me === 2 ? 3 : me ? 2 : 1); $('new').disabled = state === 'ready';
    $('put').hidden = !coarse || (net && end); $('put').disabled = !mark || !human();
    $('cover').hidden = state === 'play' || (end && performance.now() - overAt < 1250); if (state === 'play') return;
    $('c-title').textContent = !end ? t('title') : !line && !left ? t('draw') : !me ? t('win').replace('{p}', who) : turn === me ? t('won') : t(net ? 'lostNet' : 'lost');
    var n = Kit.get('omok-wins'); $('c-text').textContent = end ? (me && n ? t('tally').replace('{n}', n) : '') : t('intro');
    if (end && net) $('c-text').textContent = (left ? t('left') + '\n' : '') + Lobby.tally() + (Room.host || left ? '' : '\n' + t('wait'));
    $('go').hidden = end && net && (!Room.host || Room.players.length < 2); $('c-pick').hidden = end && net; $('alt').textContent = t(end && net ? 'leave' : 'together');
    $('go').textContent = t(end ? 'again' : 'play');
    Array.prototype.forEach.call($('c-pick').children, function (x) { x.setAttribute('aria-pressed', x.value === level); });
  }
  ['easy', 'mid', 'hard', 'two'].forEach(function (v) { var x = document.createElement('button'); x.type = 'button'; x.className = 'quiet'; x.value = v; x.textContent = t(v); x.addEventListener('click', function () { level = v; games = 0; Kit.put('omok-level', v); x.blur(); paint(); }); $('c-pick').appendChild(x); });

  function spot(e) { var r = cv.getBoundingClientRect(), x = Math.round((e.clientX - r.left - pad) / px), y = Math.round((e.clientY - r.top - pad) / px); return x < 0 || y < 0 || x >= N || y >= N ? null : [x, y]; }
  cv.addEventListener('pointerdown', function (e) {
    var p = spot(e); cur = null; if (!p || !human() || at(p[0], p[1])) return;
    if (e.pointerType === 'mouse' || (mark && mark[0] === p[0] && mark[1] === p[1])) place(p[0], p[1]); else { mark = p; paint(); }      /* a finger covers the spot: show it first, then confirm */
  });
  cv.addEventListener('pointermove', function (e) { if (!human()) return; if (e.pointerType === 'mouse') cur = spot(e); else { var p = spot(e); if (p && !at(p[0], p[1]) && e.pressure) { mark = p; paint(); } } });
  cv.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') cur = null; });
  document.addEventListener('keydown', function (e) {
    if (e.target.closest && e.target.closest('button, a') && (e.code === 'Enter' || e.code === 'Space')) return;
    var a = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', Space: 'rotate', Enter: 'rotate', Backspace: 'drop', KeyZ: 'drop' }[e.code]; if (a) { e.preventDefault(); press(a); }
  });
  Kit.click('go', main); Kit.click('alt', function () { if (net) quit(); else Lobby.show(); }); Kit.click('undo', undo); Kit.click('put', function () { if (mark) place(mark[0], mark[1]); }); Kit.click('new', leaving); Kit.sound();
  for (var i = 0; i < N * N; i++) b.push(0);
  window.addEventListener('resize', fit); paint(); fit(); Scene.time(Kit.sky(), true);
  requestAnimationFrame(function frame(now) {
    Kit.steer(Lobby.open ? function () {} : press, now);
    draw(now); Scene.draw(now, Kit.calm.matches); requestAnimationFrame(frame);
  });
  Lobby.init({ title: t('title'), rule: t('rule'), room: { game: 'omok', max: 2, turn: true }, start: begin, log: told, end: finished, lost: function () { net = false; clear(); }, change: function () { if (net) paint(); } });
  setInterval(function () { if (net && state === 'play') paint(); }, 2000);      /* notices a device that went quiet */
  window.Omok = { think: think, get: function () { return { state: state, me: me, turn: turn, n: moves.length, net: net }; } };
})();
