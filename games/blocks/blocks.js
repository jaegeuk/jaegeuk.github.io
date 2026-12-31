/* 블록 쌓기: turn and stack the falling pieces, fill a row to clear it. Keyboard, touch and gamepad (../pad.js). */
(function () {
  'use strict';
  var W = 9, H = 18;
  var FIRST = 170, REPEAT = 45;          /* ms before a held direction repeats, and between repeats */
  var FAST = 32, LOCK = 450, LOCK_FAST = 140, CLEAR = 420, DROPIN = 130, PER_LEVEL = 8;
  var POINTS = [0, 100, 250, 450, 700, 1000];
  var $ = function (id) { return document.getElementById(id); };

  /* ---- words ---- */
  var T = {
    ko: {
      title: '블록 쌓기', next: '다음', score: '점수', best: '최고', lines: '실어 보낸 줄', sound: '소리', rows: ['', '', '두 줄!', '세 줄!', '네 줄!', '다섯 줄!'], combo: '연속 {n}', up: '{n}단계', level: '단계', pause: '일시정지', resume: '계속하기',
      play: '시작', replay: '다시 하기', over: '끝', paused: '일시정지', newbest: '최고 기록!',
      intro: '한 줄을 빈틈없이 채우면\n배로 실어 보냅니다.', left: '왼쪽', right: '오른쪽', rotate: '회전', drop: '빠르게 내리기',
      keys: '← → 이동\n↑ 회전\n↓ 또는 스페이스 빠르게 내리기\nP 일시정지 · M 소리',
      nopad: '게임패드를 연결하고 아무 버튼이나 누르면 버튼 지정 화면이 열립니다.', padon: '게임패드 연결됨', padoff: '게임패드 연결이 끊겼습니다.',
      padset: '버튼 다시 지정', stitle: '게임패드 버튼 지정', skip: '건너뛰기', again: '처음부터', cancel: '나중에', close: '닫기',
      ask: { rotate: '회전에 쓸 버튼을 누르세요', drop: '빠르게 내리기에 쓸 버튼을 누르세요', pause: '일시정지에 쓸 버튼을 누르세요', left: '왼쪽으로 갈 방향 버튼을 누르세요', right: '오른쪽으로 갈 방향 버튼을 누르세요' },
      release: '버튼에서 손을 떼세요', used: '이미 지정한 버튼입니다. 다른 버튼을 누르세요.', direction: '방향 버튼은 이동에 씁니다. 다른 버튼을 누르세요.',
      ready: '저장했습니다. 눌러서 확인해 보세요', move: '이동은 왼쪽 스틱과 방향 버튼입니다. 아래로 밀어도 빠르게 내려갑니다.',
      moveraw: '왼쪽 스틱은 바로 쓸 수 있습니다. 방향 버튼이 없으면 왼쪽·오른쪽은 건너뛰세요.', press: '시작: {b}', button: '버튼', axis: '축', lang: 'EN'
    },
    en: {
      title: 'Block Stack', next: 'Next', score: 'Score', best: 'Best', lines: 'Rows shipped', sound: 'Sound', rows: ['', '', 'Double!', 'Triple!', 'Four!', 'Five!'], combo: 'Combo {n}', up: 'Level {n}', level: 'Level', pause: 'Pause', resume: 'Resume',
      play: 'Start', replay: 'Play again', over: 'Game over', paused: 'Paused', newbest: 'New best!',
      intro: 'Fill a row with no gaps\nto ship it out.', left: 'Left', right: 'Right', rotate: 'Rotate', drop: 'Drop faster',
      keys: '← → move\n↑ rotate\n↓ or Space drop faster\nP pause · M sound',
      nopad: 'Connect a gamepad and press any button to choose its buttons.', padon: 'Gamepad connected', padoff: 'The gamepad was disconnected.',
      padset: 'Change buttons', stitle: 'Choose gamepad buttons', skip: 'Skip', again: 'Start over', cancel: 'Later', close: 'Close',
      ask: { rotate: 'Press the button for rotate', drop: 'Press the button for drop faster', pause: 'Press the button for pause', left: 'Press the d-pad button for left', right: 'Press the d-pad button for right' },
      release: 'Let go of the buttons', used: 'That button is taken. Press another one.', direction: 'The d-pad is for moving. Press another button.',
      ready: 'Saved. Press them to check', move: 'Move with the left stick or the d-pad. Pushing down also drops faster.',
      moveraw: 'The left stick already works. If there is no d-pad, skip left and right.', press: 'Press {b} to start', button: 'Button', axis: 'Axis', lang: '한국어'
    }
  };
  var lang;
  try { lang = localStorage.getItem('lang'); } catch (e) { /* storage off */ }
  if (lang !== 'ko' && lang !== 'en') lang = (navigator.language || '').toLowerCase().indexOf('ko') === 0 ? 'ko' : 'en';
  function t(k) { return T[lang][k]; }

  /* ---- pieces: drawn in a square box so turning stays in place ---- */
  var SHAPES = {
    bar3: ['...', '###', '...'], corner: ['#.', '##'],
    bar4: ['....', '####', '....', '....'], square: ['##', '##'], tee: ['.#.', '###', '...'],
    ell: ['..#', '###', '...'], jay: ['#..', '###', '...'], ess: ['.##', '##.', '...'], zed: ['##.', '.##', '...'],
    flag: ['##.', '###', '...'], gulf: ['.##', '###', '...'], cup: ['#.#', '###', '...']
  };
  var SMALL = ['bar3', 'corner', 'bar4', 'square', 'tee', 'ell', 'jay', 'ess', 'zed'], BIG = ['flag', 'gulf', 'cup'];
  var COLOR = { bar3: 3, corner: 0, bar4: 1, square: 4, tee: 2, ell: 5, jay: 1, ess: 0, zed: 3, flag: 4, gulf: 2, cup: 5 };
  var INK = ['#d94b32', '#eda520', '#2f9d6a', '#2f86c9', '#8f5cc0', '#d8cdb4', '#59647a'];        /* the last one is a stopped piece */
  var KICKS = [[0, 0], [-1, 0], [1, 0], [0, -1], [-1, -1], [1, -1], [-2, 0], [2, 0]];

  function cells(name) {
    var out = [];
    SHAPES[name].forEach(function (r, y) { for (var x = 0; x < r.length; x++) if (r[x] === '#') out.push([x, y]); });
    return out;
  }

  /* ---- game ---- */
  var state = 'ready', grid, piece, queue, uid, score = 0, lines = 0, level = 1, best = 0, record = false;
  var fall, lockT, lockMoves, clearing, overAt = 0, note = '', demo = false, plan = null, combo = 0;
  try { best = +localStorage.getItem('blocks-best') || 0; } catch (e) { /* storage off */ }

  function row() { var r = []; for (var i = 0; i < W; i++) r.push(null); return r; }
  function reset() {
    grid = []; for (var y = 0; y < H; y++) grid.push(row());
    queue = []; uid = 0; score = 0; lines = 0; level = 1; clearing = null; piece = null; record = false; combo = 0; falling = null; dirty = true; parts = []; pops = [];
  }
  function refill() {
    /* every small piece once per round; from level 4 one five-cell piece joins each round */
    var bag = SMALL.slice();
    if (level >= 4) bag.push(BIG[Math.floor(Math.random() * BIG.length)]);
    for (var i = bag.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), k = bag[i]; bag[i] = bag[j]; bag[j] = k; }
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
    held.drop = false;                   /* a button still held from the last piece must be pressed again */
    if (hits(piece.c, piece.x, piece.y)) gameOver();
  }
  function start() { demo = false; reset(); shown = 0; note = ''; state = 'playing'; Scene.time(1); spawn(); drawNext(); paintInfo(); paintCover(); Sound.play('start'); }
  function attract() { 
    reset(); demo = true; spawn();
    for (var i = 0; i < 11 && piece; i++) {                /* begin with a few already stacked */
      var p = choose();
      while (p.turns--) piece.c = turned(piece.c, piece.n);
      piece.x = p.x; while (!hits(piece.c, piece.x, piece.y + 1)) piece.y++;
      settle(); if (clearing) tick(CLEAR);
    }
    if (calm.matches) { demo = false; piece = null; }
  }     /* the title screen plays by itself */
  function gameOver() {
    if (demo) { attract(); return; }
    state = 'over'; overAt = performance.now(); piece = null; Sound.play('over'); Pads.rumble(400, 0.8);
    if (score > best) { best = score; record = true; try { localStorage.setItem('blocks-best', best); } catch (e) { /* storage off */ } }
    paintInfo(); paintCover();
  }
  function setPaused(p, why) {
    if (p && state === 'playing') state = 'paused';
    else if (!p && state === 'paused') state = 'playing';
    else return;
    note = why || '';
    clearHeld(); paintCover();
  }
  function main() {                      /* the one button on the cover */
    if (state === 'paused') setPaused(false);
    else if (state === 'ready' || (state === 'over' && performance.now() - overAt > COVER_AFTER)) start();
  }

  var COVER_AFTER = 1000;
  function touchLock() { if (lockT && lockMoves < 12) { lockT = 0; lockMoves++; } }
  function move(dx) {
    if (!piece || hits(piece.c, piece.x + dx, piece.y)) return false;
    piece.x += dx; touchLock(); if (!demo) Sound.play('move'); return true;
  }
  function rotate() {
    if (!piece) return;
    var c = piece.c.map(function (q) { return [piece.n - 1 - q[1], q[0]]; });
    for (var i = 0; i < KICKS.length; i++) {
      var x = piece.x + KICKS[i][0], y = piece.y + KICKS[i][1];
      if (!hits(c, x, y)) { piece.c = c; piece.x = x; piece.y = y; piece.lit = 1; touchLock(); if (!demo) Sound.play('rotate'); return; }
    }
  }
  function settle() {
    var out = false, hard = held.drop, p = piece, solid = function (x, y) { return y >= H || (grid[y] && grid[y][x]); };
    if (!demo) {
      p.c.forEach(function (q) { if (solid(q[0] + p.x, q[1] + p.y + 1)) dust(q[0] + p.x, q[1] + p.y + 1, hard ? 4 : 2); });
      Sound.play('land', hard); jolt = Math.max(jolt, hard ? 5 : 2); if (hard) Pads.rumble(70, 0.35);
    }
    p.c.forEach(function (q, i) {
      var y = q[1] + p.y;
      if (y < 0) out = true; else grid[y][q[0] + p.x] = { color: p.color, id: p.id, mark: i === 0 };
    });
    piece = null; dirty = true;
    if (out) { gameOver(); return; }
    var full = [];
    grid.forEach(function (r, y) { if (r.every(Boolean)) full.push(y); });
    if (full.length) {
      var gain = POINTS[full.length] * level + 50 * combo * level, was = level;
      combo++; score += gain; lines += full.length; level = 1 + Math.floor(lines / PER_LEVEL);
      clearing = { rows: full, t: 0 };
      if (!demo) {
        var mid = Math.min(full[0] + full.length / 2, H - 2.6);
        if (t('rows')[full.length]) pop(t('rows')[full.length], mid - 1.6, 1.5, '#ffc53a');
        pop('+' + gain, mid, 1.05, '#fff');
        if (combo > 1) pop(t('combo').replace('{n}', combo), mid + 1.35, 0.95, '#7fe0b0');
        full.forEach(function (y) { for (var x = 0; x < W; x++) dust(x, y + 0.5, 2, INK[grid[y][x].color]); });
        jolt = Math.max(jolt, 3 + full.length * 2); Sound.play('clear', full.length, combo); Pads.rumble(90 + full.length * 60, 0.3 + full.length * 0.15);
        if (level > was) { pop(t('up').replace('{n}', level), 4.5, 1.9, '#ffc53a', 1700); setTimeout(function () { Sound.play('level'); }, 350); }
      }
      Scene.time(level);
    } else { combo = 0; spawn(); }
    if (state === 'playing') { drawNext(); paintInfo(); }
  }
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
        clearing = null; spawn(); drawNext();
      }
      return;
    }
    if (!piece) return;
    if (demo) steer(dt);
    if (hits(piece.c, piece.x, piece.y + 1)) {
      fall = 0; lockT += dt;
      if (lockT >= (held.drop ? LOCK_FAST : LOCK)) settle();
      return;
    }
    lockT = 0;
    var pace = Math.max(90, 800 * Math.pow(0.84, level - 1));
    if (demo) pace = plan && plan.done ? 60 : 400;
    if (held.drop) pace = Math.min(pace, FAST);
    fall += dt;
    while (fall >= pace && !hits(piece.c, piece.x, piece.y + 1)) {
      fall -= pace; piece.y++;
      if (held.drop) score++;
    }
  }

  /* ---- title screen player: tries every spot, prefers low, flat and without holes ---- */
  function turned(c, n) { return c.map(function (q) { return [n - 1 - q[1], q[0]]; }); }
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

  /* ---- input: every device reports actions going down and up ---- */
  var held = { left: false, right: false, drop: false }, dir = 0, dirT = 0, repeating = false;
  function clearHeld() { held.left = held.right = held.drop = false; dir = 0; }
  function press(a) {
    Sound.wake();
    if (a === 'pause') { if (state === 'playing') setPaused(true); else main(); return; }
    if (state !== 'playing') { if (a === 'rotate') main(); return; }
    if (a === 'rotate') { rotate(); return; }
    held[a] = true;
    if (a !== 'drop') { dir = a === 'left' ? -1 : 1; dirT = 0; repeating = false; move(dir); }
  }
  function release(a) {
    if (!(a in held)) return;
    held[a] = false;
    if (a === 'drop') return;
    dir = held.left ? -1 : held.right ? 1 : 0; dirT = 0; repeating = false;
  }
  function slide(dt) {
    if (!dir) return;
    dirT += dt;
    while (dirT >= (repeating ? REPEAT : FIRST)) { dirT -= repeating ? REPEAT : FIRST; repeating = true; move(dir); }
  }

  var KEYS = { ArrowLeft: 'left', ArrowRight: 'right', ArrowDown: 'drop', Space: 'drop', ArrowUp: 'rotate', KeyX: 'rotate', KeyP: 'pause', Escape: 'pause' };
  document.addEventListener('keydown', function (e) {
    if ($('setup').open || e.ctrlKey || e.metaKey || e.altKey) return;
    var onButton = e.target.closest && e.target.closest('button, a');
    if (e.code === 'Enter' && !onButton && state !== 'playing') { Sound.wake(); main(); return; }
    if (e.code === 'KeyM') { if (!e.repeat) mute(); return; }
    var a = KEYS[e.code];
    if (!a || (e.code === 'Space' && onButton)) return;
    e.preventDefault();
    if (!e.repeat) press(a);
  });
  document.addEventListener('keyup', function (e) { if (KEYS[e.code]) release(KEYS[e.code]); });
  window.addEventListener('blur', function () { setPaused(true); });
  document.addEventListener('visibilitychange', function () { if (document.hidden) setPaused(true); });

  Array.prototype.forEach.call(document.querySelectorAll('#touch button'), function (b) {
    var a = b.getAttribute('data-act');
    function up() { if (b.classList.contains('on')) { b.classList.remove('on'); release(a); } }
    b.addEventListener('pointerdown', function (e) { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (x) { /* gone already */ } b.classList.add('on'); press(a); });
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
    b.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    b.addEventListener('click', function (e) { if (e.detail === 0) { press(a); release(a); } });   /* screen readers and keys */
  });
  $('go').addEventListener('click', function () { this.blur(); Sound.wake(); main(); });
  function mute() { Sound.toggle(); paintSound(); }
  function paintSound() { $('wave').style.display = Sound.on() ? '' : 'none'; $('mute').style.display = Sound.on() ? 'none' : ''; $('sound').setAttribute('aria-pressed', Sound.on()); }
  $('sound').addEventListener('click', function () { this.blur(); mute(); });
  $('pause').addEventListener('click', function () { this.blur(); press('pause'); });
  $('lang').addEventListener('click', function () {
    lang = lang === 'ko' ? 'en' : 'ko';
    try { localStorage.setItem('lang', lang); } catch (e) { /* storage off */ }
    this.blur(); words();
  });

  /* ---- gamepad ---- */
  var prev = {}, padKey = null;
  function padInput() {
    var now = Pads.read(), k;
    if (!$('setup').open) for (k in now) { if (now[k] && !prev[k]) press(k); else if (!now[k] && prev[k]) release(k); }
    prev = now;                          /* kept current during setup too, so the last press there does nothing here */
    var ids = Pads.list().map(function (p) { return p.id; }).join('|');
    if (ids !== padKey) {
      var lost = padKey && ids.length < padKey.length;
      padKey = ids; paintPad();
      if (lost) setPaused(true, t('padoff')); else if (state !== 'playing') paintCover();
    }
    if (!$('setup').open) { var u = Pads.unknown(); if (u) openSetup(u); }
  }
  function firstPad() { return Pads.list()[0]; }
  function words2() { return { button: t('button'), axis: t('axis') }; }
  function nameOf(p, a) { return Pads.label(p.id, Pads.standard(p), Pads.mapOf(p)[a], words2()); }
  function paintPad() {
    var p = firstPad();
    $('padset').hidden = !p;
    $('padline').textContent = !Pads.supported ? '' : p
      ? t('padon') + '\n' + t('rotate') + ' ' + nameOf(p, 'rotate') + '\n' + t('drop') + ' ' + nameOf(p, 'drop') + '\n' + t('pause') + ' ' + nameOf(p, 'pause')
      : t('nopad');
  }

  function openSetup(p) {
    setPaused(true); clearHeld();
    Pads.begin(p); $('s-pic').innerHTML = Pads.standard(p) ? picture(p) : '';
    $('setup').showModal(); paintSetup();
  }
  function closeSetup(play) {
    Pads.end();                          /* before the close event, or the next frame would open it again */
    if ($('setup').open) $('setup').close();
    if (play) { if (state === 'paused') setPaused(false); else start(); }
  }
  $('setup').addEventListener('cancel', function () { Pads.end(); });
  $('setup').addEventListener('close', function () { Pads.end(); paintPad(); paintCover(); });
  $('padset').addEventListener('click', function () { this.blur(); var p = firstPad(); if (p) openSetup(p); });
  $('s-close').addEventListener('click', function () { closeSetup(false); });
  $('s-done').addEventListener('click', function () { closeSetup(true); });
  $('s-again').addEventListener('click', function () { var p = Pads.pad(); if (p) { Pads.begin(p); paintSetup(); } });
  $('s-skip').addEventListener('click', function () { Pads.skipStep(); paintSetup(); });

  /* A plain pad seen from the front; buttons light up as they are pressed. */
  function picture(p) {
    var n = Pads.names(p.id), at = {
      0: [226, 98], 1: [246, 78], 2: [206, 78], 3: [226, 58], 12: [74, 60], 13: [74, 96], 14: [56, 78], 15: [92, 78],
      8: [128, 62], 9: [172, 62], 10: [112, 116], 11: [188, 116]
    }, s = '<svg viewBox="0 0 300 180" aria-hidden="true"><path class="body" d="M74 34h152c34 0 50 30 58 74 7 38-2 58-20 58-20 0-30-26-48-26H84c-18 0-28 26-48 26-18 0-27-20-20-58 8-44 24-74 58-74z"/>';
    [[4, 50], [6, 98], [7, 158], [5, 206]].forEach(function (q) {
      s += '<g data-b="' + q[0] + '"><rect class="b" x="' + q[1] + '" y="6" width="44" height="20" rx="8"/><text x="' + (q[1] + 22) + '" y="16">' + n[q[0]] + '</text></g>';
    });
    Object.keys(at).forEach(function (i) {
      var c = at[i], big = i === '10' || i === '11', txt = { 12: '↑', 13: '↓', 14: '←', 15: '→', 8: '', 9: '', 10: '', 11: '' }[i];
      s += '<g data-b="' + i + '"><circle class="b" cx="' + c[0] + '" cy="' + c[1] + '" r="' + (big ? 15 : i === '8' || i === '9' ? 7 : 10) + '"/><text x="' + c[0] + '" y="' + c[1] + '">' + (txt === undefined ? n[i] : txt) + '</text></g>';
    });
    return s + '</svg>';
  }
  function paintSetup() {
    var s = Pads.setup(); if (!s) return;
    var done = s.at >= s.steps.length, rot = Pads.label(s.id, s.std, s.map.rotate, words2());
    $('s-name').textContent = Pads.title(s.id);
    $('s-ask').textContent = done ? t('ready') : t('ask')[s.steps[s.at]];
    $('s-err').textContent = s.error ? t(s.error) : done ? t('press').replace('{b}', rot) : '';
    $('s-err').style.color = s.error ? '' : 'var(--muted)';
    $('s-steps').textContent = '';
    s.steps.forEach(function (a, i) {
      var li = document.createElement('li'), l = document.createElement('span'), v = document.createElement('span');
      li.setAttribute('data-a', a); li.className = i === s.at ? 'now' : s.map[a] ? 'ok' : '';
      l.textContent = t(a); v.textContent = s.map[a] ? Pads.label(s.id, s.std, s.map[a], words2()) : i < s.at ? '–' : '';
      li.appendChild(l); li.appendChild(v); $('s-steps').appendChild(li);
    });
    $('s-move').textContent = t(s.std || done ? 'move' : 'moveraw');
    $('s-close').textContent = done ? t('close') : t('cancel');
    $('s-skip').hidden = done || (s.steps[s.at] !== 'left' && s.steps[s.at] !== 'right');
    $('s-done').hidden = !done;
  }
  function setupFrame() {
    var r = Pads.step(), s = Pads.setup(), p = Pads.pad();
    if (r === 'gone') { closeSetup(false); return; }
    if (r === 'start') { closeSetup(true); return; }
    if (r === 'changed') paintSetup();
    Array.prototype.forEach.call($('s-pic').querySelectorAll('g'), function (g) {
      var i = +g.getAttribute('data-b');
      g.classList.toggle('hit', Pads.isDown(p, i));
      g.classList.toggle('set', Object.keys(s.map).some(function (a) { return s.map[a].t === 'b' && s.map[a].i === i; }));
    });
    if (s.test) Array.prototype.forEach.call($('s-steps').children, function (li) { li.classList.toggle('hit', !!s.test[li.getAttribute('data-a')]); });
  }

  /* ---- effects: dust, flying words, jolts ---- */
  var parts, pops, falling = null, jolt = 0, shown = 0, dirty = true;
  function dust(x, y, n, color) {
    if (calm.matches) return;
    for (var i = 0; i < n && parts.length < 260; i++) parts.push({ x: x + Math.random(), y: y, vx: (Math.random() - 0.5) * 7, vy: -Math.random() * (color ? 9 : 4), t: 0, life: 300 + Math.random() * 350, s: 0.07 + Math.random() * 0.1, color: color || '#c9d2e4' });
  }
  function pop(text, y, s, color, life) { pops.push({ text: text, y: Math.max(1.2, Math.min(H - 1, y)), s: s, color: color, t: 0, life: life || 1000 }); }
  function effects(dt) {
    parts = parts.filter(function (p) { p.t += dt; p.vy += 22 * dt / 1000; p.x += p.vx * dt / 1000; p.y += p.vy * dt / 1000; return p.t < p.life; });
    pops = pops.filter(function (p) { p.t += dt; return p.t < p.life; });
    if (falling) { falling.t += dt; if (falling.t >= DROPIN) { falling = null; dirty = true; } }
    if (piece) {                         /* the drawing glides after the real position */
      var k = calm.matches ? 1 : 1 - Math.exp(-dt / 28);
      piece.sx += (piece.x - piece.sx) * k; piece.sy += (piece.y - piece.sy) * k; piece.lit = Math.max(0, piece.lit - dt / 130);
    }
    jolt *= Math.exp(-dt / 70); if (jolt < 0.2) jolt = 0;
    $('wrap').style.transform = jolt && !calm.matches ? 'translateY(' + (jolt * Math.cos(performance.now() / 18)).toFixed(1) + 'px)' : '';
    if (!demo && shown !== score) { shown += Math.ceil((score - shown) * 0.2) || 1; if (shown > score) shown = score; $('score').textContent = shown; }
  }

  /* ---- drawing ---- */
  var cv = $('board'), g = cv.getContext('2d'), nx = $('next'), ng = nx.getContext('2d'), size = 0, dpr = 1, mx = 0, mt = 0, mb = 0;
  var pile = document.createElement('canvas'), pg = pile.getContext('2d');
  var calm = matchMedia('(prefers-reduced-motion: reduce)');
  function fit() {
    var st = $('stage'), s = getComputedStyle(st), narrow = matchMedia('(max-width: 700px)').matches, L = $('side-l'), R = $('side-r');
    dpr = window.devicePixelRatio || 1;
    var q = narrow || innerHeight < 520 ? 10 : 24;
    nx.width = q * 4 * dpr; nx.height = q * 2.4 * dpr; nx.style.width = q * 4 + 'px'; nx.style.height = q * 2.4 + 'px'; nx.q = q;
    var h = st.clientHeight - parseFloat(s.paddingTop) - parseFloat(s.paddingBottom) - (narrow ? Math.max(L.offsetHeight, R.offsetHeight) + 8 : 0);
    var w = st.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight) - (narrow ? 0 : 2 * (L.offsetWidth + 22));
    size = Math.max(9, Math.floor(Math.min(h / (H + 1.8), w / (W + 0.9), 44)));
    mx = Math.round(size * 0.45); mt = Math.round(size * 1.2); mb = Math.round(size * 0.55);
    var bw = W * size + 2 * mx, bh = H * size + mt + mb;
    cv.width = bw * dpr; cv.height = bh * dpr; cv.style.width = bw + 'px'; cv.style.height = bh + 'px';
    pile.width = W * size * dpr; pile.height = H * size * dpr; dirty = true;
    var c = $('cover').style; c.left = mx + 'px'; c.top = mt + 'px'; c.width = W * size + 'px'; c.height = H * size + 'px';
    Scene.resize(cv.getBoundingClientRect().bottom, bw);
    if (grid) { draw(); drawNext(); }
  }
  /* One piece is one container: a single ribbed steel body, whatever its shape. */
  function outline(c, list, s, i, r) {
    var set = {};
    list.forEach(function (q) { set[q[0] + ',' + q[1]] = 1; });
    function has(x, y) { return set[x + ',' + y]; }
    c.beginPath();
    list.forEach(function (q) {
      var x = q[0], y = q[1], l = has(x - 1, y), rt = has(x + 1, y), u = has(x, y - 1), d = has(x, y + 1);
      var x0 = x * s + (l ? 0 : i), x1 = (x + 1) * s - (rt ? 0 : i), y0 = y * s + (u ? 0 : i), y1 = (y + 1) * s - (d ? 0 : i);
      c.roundRect(x0, y0, x1 - x0, y1 - y0, [l || u ? 0 : r, rt || u ? 0 : r, rt || d ? 0 : r, l || d ? 0 : r]);
    });
    return has;
  }
  function box(c, list, s, ink, lit) {
    var has = outline(c, list, s, 0.5, s * 0.1), e = Math.max(1.5, s * 0.08);
    c.fillStyle = ink; c.fill(); c.fillStyle = 'rgba(6,10,22,0.6)'; c.fill();           /* dark edge */
    outline(c, list, s, e, s * 0.06); c.fillStyle = ink; c.fill();
    c.save(); c.clip();
    list.forEach(function (q) {
      var X = q[0] * s, Y = q[1] * s, i;
      for (i = 0; i < 4; i++) {          /* ribs */
        c.fillStyle = 'rgba(0,0,0,0.17)'; c.fillRect(X + (i + 0.5) * s / 4, Y, s / 11, s);
        c.fillStyle = 'rgba(255,255,255,0.13)'; c.fillRect(X + (i + 0.5) * s / 4 + s / 11, Y, s / 24, s);
      }
      if (!has(q[0], q[1] - 1)) { c.fillStyle = 'rgba(255,255,255,0.34)'; c.fillRect(X, Y + e, s, s * 0.1); }
      if (!has(q[0], q[1] + 1)) { c.fillStyle = 'rgba(0,0,0,0.28)'; c.fillRect(X, Y + s - e - s * 0.13, s, s * 0.14); }
      if (q[2]) {                        /* stencilled plate */
        c.fillStyle = 'rgba(255,255,255,0.88)'; c.fillRect(X + s * 0.22, Y + s * 0.34, s * 0.56, s * 0.34);
        c.fillStyle = '#1b2438'; c.font = '400 ' + s * 0.3 + 'px "Blocks Display", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('JK', X + s / 2, Y + s * 0.525);
      }
    });
    if (lit) { c.fillStyle = 'rgba(255,255,255,' + lit * 0.45 + ')'; list.forEach(function (q) { c.fillRect(q[0] * s, q[1] * s, s, s); }); }
    c.restore();
  }
  function heap(c, off) {                /* off(y) gives how far a row is from where it belongs, in cells */
    var groups = {}, dead = state === 'over' ? H - (performance.now() - overAt) / 45 : H;
    grid.forEach(function (r, y) {
      var o = off ? off(y) : null, dx = o ? o[0] : 0, dy = o ? o[1] : 0;
      r.forEach(function (b, x) {
        if (!b) return;
        var color = y >= dead ? 6 : b.color, k = b.id + ':' + dx + ':' + dy + ':' + color;
        (groups[k] = groups[k] || { color: color, dx: dx, dy: dy, c: [] }).c.push([x, y, b.mark]);
      });
    });
    Object.keys(groups).forEach(function (k) {
      var o = groups[k]; c.save(); c.translate(o.dx * size, o.dy * size); box(c, o.c, size, INK[o.color]); c.restore();
    });
    return dead > 0;
  }
  function beam(x, y, w, h, color) { g.fillStyle = color; g.fillRect(x, y, w, h); g.fillStyle = 'rgba(255,255,255,0.28)'; g.fillRect(x, y, w, Math.max(1, h * 0.12)); g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x, y + h * 0.85, w, h * 0.15); }
  function draw() {
    var s = size, bw = W * s, bh = H * s, full = bw + 2 * mx, i, now = performance.now(), top = H;
    for (i = 0; i < H; i++) if (grid[i].some(Boolean)) { top = i; break; }
    var danger = !demo && state === 'playing' && top < 5;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, full, bh + mt + mb);

    /* hold */
    g.fillStyle = 'rgba(13,19,36,0.9)'; g.fillRect(mx, mt, bw, bh);
    g.fillStyle = 'rgba(255,255,255,0.05)'; for (i = 1; i < W; i++) g.fillRect(mx + i * s - 0.5, mt, 1, bh);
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
      var ct = clearing.t, k = Math.max(0, (ct - 110) / (CLEAR - 110)), rows = clearing.rows;
      if (calm.matches) k = 0;
      heap(g, function (y) { var n = rows.indexOf(y); return n < 0 ? null : [(n % 2 ? -1 : 1) * k * k * (W + 1), 0]; });
      g.fillStyle = 'rgba(255,255,255,' + Math.max(0, 0.85 - ct / 150) + ')'; rows.forEach(function (y) { g.fillRect(0, y * s, bw, s); });
    } else if (falling) {
      var f = 1 - Math.pow(falling.t / DROPIN, 2);
      heap(g, function (y) { return [0, -falling.by[y] * f]; });
    } else {
      if (dirty) { pg.setTransform(dpr, 0, 0, dpr, 0, 0); pg.clearRect(0, 0, bw, bh); dirty = heap(pg) && state === 'over'; }
      g.drawImage(pile, 0, 0, bw, bh);
    }
    if (piece) {
      var d = 0; while (d < H && !hits(piece.c, piece.x, piece.y + d + 1)) d++;
      if (d > 0 && !demo) {              /* where it will land */
        g.save(); g.translate(piece.x * s, (piece.y + d) * s); outline(g, piece.c, s, s * 0.07, s * 0.06);
        g.globalAlpha = 0.3; g.fillStyle = INK[piece.color]; g.fill(); g.restore();
      }
      g.save(); g.translate(sx, piece.sy * s); box(g, piece.c.map(function (q, i) { return [q[0], q[1], i === 0]; }), s, INK[piece.color], piece.lit); g.restore();
    }
    parts.forEach(function (p) { g.globalAlpha = 1 - p.t / p.life; g.fillStyle = p.color; g.fillRect(p.x * s, p.y * s, p.s * s, p.s * s); });
    g.globalAlpha = 1;
    g.restore();

    /* crane: legs, girder with its trolley, and the deck edge */
    [0, mx + bw].forEach(function (x) {
      g.fillStyle = '#e8a91c'; g.fillRect(x, mt, mx, bh); g.fillStyle = 'rgba(255,255,255,0.3)'; g.fillRect(x, mt, mx * 0.14, bh); g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x + mx * 0.86, mt, mx * 0.14, bh);
    });
    g.strokeStyle = 'rgba(70,40,0,0.35)'; g.lineWidth = Math.max(1, s * 0.07); g.beginPath();
    for (i = 0; i < H; i++) [0, mx + bw].forEach(function (x) { var a = i % 2; g.moveTo(x + (a ? mx : 0), mt + i * s); g.lineTo(x + (a ? 0 : mx), mt + (i + 1) * s); });
    g.stroke();
    var gh = s * 0.5, gy = mt - gh; beam(0, gy, full, gh, '#f4b92b');
    for (i = 0; i < 2; i++) {            /* warning lamps */
      var lx = i ? full - mx * 0.5 : mx * 0.5, on = danger && Math.floor(now / 220) % 2 === i;
      g.fillStyle = on ? '#ff4a30' : '#6b2a22'; g.beginPath(); g.arc(lx, gy - s * 0.14, s * 0.17, Math.PI, 0); g.fill();
      if (on) { g.fillStyle = 'rgba(255,74,48,0.35)'; g.beginPath(); g.arc(lx, gy - s * 0.14, s * 0.42, 0, 7); g.fill(); }
    }
    var tx = mx + (cx === null ? trolley : cx); if (cx !== null) trolley = cx; tx = Math.max(s * 0.8, Math.min(full - s * 0.8, tx));
    g.fillStyle = '#232c42'; g.fillRect(tx - s * 0.62, gy - s * 0.5, s * 1.24, s * 0.5); g.fillStyle = '#e4eaf5'; g.fillRect(tx - s * 0.42, gy - s * 0.38, s * 0.84, s * 0.2);
    g.fillStyle = '#d94b32'; g.fillRect(tx - s * 0.5, gy + gh * 0.55, s, gh * 0.45);
    var dy = mt + bh; g.fillStyle = '#20283b'; g.fillRect(0, dy, full, mb); g.save(); g.beginPath(); g.rect(0, dy, full, mb * 0.55); g.clip();
    g.fillStyle = '#f4b92b'; g.fillRect(0, dy, full, mb); g.fillStyle = '#20283b';
    for (i = -1; i < full / (s * 0.5); i += 1) { var hx = i * s * 0.6; g.beginPath(); g.moveTo(hx, dy + mb * 0.55); g.lineTo(hx + s * 0.3, dy + mb * 0.55); g.lineTo(hx + s * 0.55, dy); g.lineTo(hx + s * 0.25, dy); g.fill(); }
    g.restore();

    /* words that jump out */
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    pops.forEach(function (p) {
      var a = p.t / p.life, z = calm.matches ? 1 : a < 0.12 ? 0.5 + a / 0.12 * 0.65 : Math.max(1, 1.15 - (a - 0.12) * 1.5), px = p.s * s * z;
      g.globalAlpha = a > 0.7 ? (1 - a) / 0.3 : 1; g.font = '400 ' + px + 'px "Blocks Display", "Arial Black", sans-serif';
      var Y = mt + (p.y - (calm.matches ? 0 : a * 1.1)) * s, most = bw * 0.96;
      g.lineWidth = px * 0.24; g.strokeStyle = '#10182c'; g.strokeText(p.text, full / 2, Y, most); g.fillStyle = p.color; g.fillText(p.text, full / 2, Y, most);
    });
    g.globalAlpha = 1;
  }
  var trolley = 0;
  function drawNext() {
    var q = nx.q; ng.setTransform(dpr, 0, 0, dpr, 0, 0); ng.clearRect(0, 0, q * 4, q * 2.4);
    if (state === 'ready') return;
    if (!queue.length) refill();
    var c = cells(queue[0]), xs = c.map(function (q) { return q[0]; }), ys = c.map(function (q) { return q[1]; });
    var top = Math.min.apply(null, ys), left = Math.min.apply(null, xs), tall = Math.max.apply(null, ys) - top + 1;
    ng.translate(-left * q, (2.4 - tall) / 2 * q - top * q); box(ng, c, q, INK[COLOR[queue[0]]]);
  }
  function paintInfo() {
    if (state === 'ready') return;
    $('meter').style.width = (lines % PER_LEVEL) / PER_LEVEL * 100 + '%'; $('best').textContent = best; $('lines').textContent = lines; $('level').textContent = level;
  }
  function paintCover() {
    var p = firstPad();
    $('cover').hidden = state === 'playing' || (state === 'over' && performance.now() - overAt < COVER_AFTER);
    $('pause').disabled = state !== 'playing'; $('pause').style.opacity = state === 'playing' ? 1 : 0.45;
    if (state === 'playing') return;
    $('cover-title').textContent = state === 'ready' ? t('title') : t(state);
    var text = state === 'ready' ? t('intro') : state === 'over' ? t('score') + ' ' + score + (record ? '\n' + t('newbest') : '') : note;
    if (p) text += (text ? '\n' : '') + (state === 'paused' ? nameOf(p, 'rotate') + ' → ' + t('resume') : t('press').replace('{b}', nameOf(p, 'rotate')));
    $('cover-text').textContent = text;
    $('go').textContent = state === 'ready' ? t('play') : state === 'over' ? t('replay') : t('resume');
  }
  function words() {
    document.documentElement.lang = lang;
    document.title = t('title') + ' · Jaegeuk Kim';
    Array.prototype.forEach.call(document.querySelectorAll('[data-t]'), function (e) { e.textContent = t(e.getAttribute('data-t')); });
    Array.prototype.forEach.call(document.querySelectorAll('[data-l]'), function (e) { e.setAttribute('aria-label', t(e.getAttribute('data-l'))); });
    cv.setAttribute('aria-label', t('title'));
    $('keys').textContent = t('keys'); $('lang').textContent = t('lang');
    paintPad(); paintCover(); paintSetup(); fit();
  }

  var last = 0;
  function frame(now) {
    var dt = Math.min(50, now - last); last = now;
    padInput();
    if ($('setup').open) setupFrame();
    if (state === 'playing') slide(dt);
    if (state === 'playing' || demo) tick(dt);
    if (state !== 'paused') { effects(dt); draw(); }
    if (state === 'over' && $('cover').hidden && performance.now() - overAt >= COVER_AFTER) paintCover();
    Scene.draw(now, calm.matches);
    requestAnimationFrame(frame);
  }
  window.addEventListener('resize', fit);
  document.addEventListener('pointerdown', Sound.wake);
  $('best').textContent = best;
  attract(); words(); paintSound();
  if (document.fonts) document.fonts.load('20px "Blocks Display"').then(function () { dirty = true; fit(); }, function () {});
  requestAnimationFrame(function (n) { last = n; frame(n); });
})();
