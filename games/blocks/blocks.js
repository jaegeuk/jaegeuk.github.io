/* 블록 쌓기: turn and stack the falling pieces, fill a row to clear it. Keyboard, touch and gamepad (../pad.js). */
(function () {
  'use strict';
  var W = 9, H = 18;
  var FIRST = 170, REPEAT = 45;          /* ms before a held direction repeats, and between repeats */
  var FAST = 32, LOCK = 450, LOCK_FAST = 140, CLEAR = 200, PER_LEVEL = 8;
  var POINTS = [0, 100, 250, 450, 700, 1000];
  var $ = function (id) { return document.getElementById(id); };

  /* ---- words ---- */
  var T = {
    ko: {
      title: '블록 쌓기', next: '다음', score: '점수', best: '최고', lines: '지운 줄', level: '단계', pause: '일시정지', resume: '계속하기',
      play: '시작', replay: '다시 하기', over: '끝', paused: '일시정지', newbest: '최고 기록!',
      intro: '가로줄을 빈틈없이 채우면 지워집니다.', left: '왼쪽', right: '오른쪽', rotate: '회전', drop: '빠르게 내리기',
      keys: '← → 이동\n↑ 회전\n↓ 또는 스페이스 빠르게 내리기\nP 일시정지',
      nopad: '게임패드를 연결하고 아무 버튼이나 누르면 버튼 지정 화면이 열립니다.', padon: '게임패드 연결됨', padoff: '게임패드 연결이 끊겼습니다.',
      padset: '버튼 다시 지정', stitle: '게임패드 버튼 지정', skip: '건너뛰기', again: '처음부터', cancel: '나중에', close: '닫기',
      ask: { rotate: '회전에 쓸 버튼을 누르세요', drop: '빠르게 내리기에 쓸 버튼을 누르세요', pause: '일시정지에 쓸 버튼을 누르세요', left: '왼쪽으로 갈 방향 버튼을 누르세요', right: '오른쪽으로 갈 방향 버튼을 누르세요' },
      release: '버튼에서 손을 떼세요', used: '이미 지정한 버튼입니다. 다른 버튼을 누르세요.', direction: '방향 버튼은 이동에 씁니다. 다른 버튼을 누르세요.',
      ready: '저장했습니다. 눌러서 확인해 보세요', move: '이동은 왼쪽 스틱과 방향 버튼입니다. 아래로 밀어도 빠르게 내려갑니다.',
      moveraw: '왼쪽 스틱은 바로 쓸 수 있습니다. 방향 버튼이 없으면 왼쪽·오른쪽은 건너뛰세요.', press: '시작: {b}', button: '버튼', axis: '축', lang: 'EN'
    },
    en: {
      title: 'Block Stack', next: 'Next', score: 'Score', best: 'Best', lines: 'Rows', level: 'Level', pause: 'Pause', resume: 'Resume',
      play: 'Start', replay: 'Play again', over: 'Game over', paused: 'Paused', newbest: 'New best!',
      intro: 'Fill a row with no gaps to clear it.', left: 'Left', right: 'Right', rotate: 'Rotate', drop: 'Drop faster',
      keys: '← → move\n↑ rotate\n↓ or Space drop faster\nP pause',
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
  var INK = {
    light: ['#c4694c', '#cf9a3c', '#6f9468', '#5b7f9e', '#8c6a94', '#a08763'],
    dark: ['#d0795c', '#d6a64e', '#83a87b', '#7196b5', '#a382ab', '#b39a75']
  };
  var KICKS = [[0, 0], [-1, 0], [1, 0], [0, -1], [-1, -1], [1, -1], [-2, 0], [2, 0]];

  function cells(name) {
    var out = [];
    SHAPES[name].forEach(function (r, y) { for (var x = 0; x < r.length; x++) if (r[x] === '#') out.push([x, y]); });
    return out;
  }

  /* ---- game ---- */
  var state = 'ready', grid, piece, queue, uid, score = 0, lines = 0, level = 1, best = 0, record = false;
  var fall, lockT, lockMoves, clearing, overAt = 0, note = '';
  try { best = +localStorage.getItem('blocks-best') || 0; } catch (e) { /* storage off */ }

  function row() { var r = []; for (var i = 0; i < W; i++) r.push(null); return r; }
  function reset() {
    grid = []; for (var y = 0; y < H; y++) grid.push(row());
    queue = []; uid = 0; score = 0; lines = 0; level = 1; clearing = null; piece = null; record = false;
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
    piece = { id: ++uid, color: COLOR[name], n: n, c: c, x: Math.floor((W - n) / 2), y: -top };
    fall = 0; lockT = 0; lockMoves = 0;
    held.drop = false;                   /* a button still held from the last piece must be pressed again */
    if (hits(piece.c, piece.x, piece.y)) gameOver();
  }
  function start() { reset(); note = ''; state = 'playing'; spawn(); drawNext(); paintInfo(); paintCover(); }
  function gameOver() {
    state = 'over'; overAt = performance.now();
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
    else if (state === 'ready' || (state === 'over' && performance.now() - overAt > 600)) start();
  }

  function touchLock() { if (lockT && lockMoves < 12) { lockT = 0; lockMoves++; } }
  function move(dx) {
    if (!piece || hits(piece.c, piece.x + dx, piece.y)) return false;
    piece.x += dx; touchLock(); return true;
  }
  function rotate() {
    if (!piece) return;
    var c = piece.c.map(function (q) { return [piece.n - 1 - q[1], q[0]]; });
    for (var i = 0; i < KICKS.length; i++) {
      var x = piece.x + KICKS[i][0], y = piece.y + KICKS[i][1];
      if (!hits(c, x, y)) { piece.c = c; piece.x = x; piece.y = y; touchLock(); return; }
    }
  }
  function settle() {
    var out = false;
    piece.c.forEach(function (q) {
      var y = q[1] + piece.y;
      if (y < 0) out = true; else grid[y][q[0] + piece.x] = { color: piece.color, id: piece.id };
    });
    piece = null;
    if (out) { gameOver(); return; }
    var full = [];
    grid.forEach(function (r, y) { if (r.every(Boolean)) full.push(y); });
    if (full.length) {
      score += POINTS[full.length] * level; lines += full.length; level = 1 + Math.floor(lines / PER_LEVEL);
      clearing = { rows: full, t: 0 };
    } else spawn();
    if (state === 'playing') { drawNext(); paintInfo(); }
  }
  function tick(dt) {
    if (clearing) {
      clearing.t += dt;
      if (clearing.t >= CLEAR) {
        grid = grid.filter(function (r, y) { return clearing.rows.indexOf(y) < 0; });
        while (grid.length < H) grid.unshift(row());
        clearing = null; spawn(); drawNext();
      }
      return;
    }
    if (!piece) return;
    if (hits(piece.c, piece.x, piece.y + 1)) {
      fall = 0; lockT += dt;
      if (lockT >= (held.drop ? LOCK_FAST : LOCK)) settle();
      return;
    }
    lockT = 0;
    var pace = Math.max(90, 800 * Math.pow(0.84, level - 1));
    if (held.drop) pace = Math.min(pace, FAST);
    fall += dt;
    while (fall >= pace && !hits(piece.c, piece.x, piece.y + 1)) {
      fall -= pace; piece.y++;
      if (held.drop) { score++; $('score').textContent = score; }
    }
  }

  /* ---- input: every device reports actions going down and up ---- */
  var held = { left: false, right: false, drop: false }, dir = 0, dirT = 0, repeating = false;
  function clearHeld() { held.left = held.right = held.drop = false; dir = 0; }
  function press(a) {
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
    if (e.code === 'Enter' && !onButton && state !== 'playing') { main(); return; }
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
  $('go').addEventListener('click', function () { this.blur(); main(); });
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

  /* ---- drawing ---- */
  var cv = $('board'), g = cv.getContext('2d'), nx = $('next'), ng = nx.getContext('2d'), size = 0, dpr = 1, css = {};
  var darkQ = matchMedia('(prefers-color-scheme: dark)'), calm = matchMedia('(prefers-reduced-motion: reduce)');
  function colors() {
    var s = getComputedStyle(document.documentElement);
    css = { well: s.getPropertyValue('--well').trim(), line: s.getPropertyValue('--well-line').trim(), fg: s.getPropertyValue('--fg').trim(), ink: darkQ.matches ? INK.dark : INK.light };
  }
  function fit() {
    var st = $('stage'), s = getComputedStyle(st), narrow = matchMedia('(max-width: 560px)').matches, info = document.querySelector('.info');
    dpr = window.devicePixelRatio || 1;
    var q = narrow ? 11 : 20;
    nx.width = q * 4 * dpr; nx.height = q * 2.4 * dpr; nx.style.width = q * 4 + 'px'; nx.style.height = q * 2.4 + 'px'; nx.q = q;
    var h = st.clientHeight - parseFloat(s.paddingTop) - parseFloat(s.paddingBottom) - (narrow ? info.offsetHeight + 8 : 0);
    var w = st.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight) - (narrow ? 0 : info.offsetWidth + 28);
    size = Math.max(10, Math.floor(Math.min(h / H, w / W, 44)));
    cv.width = W * size * dpr; cv.height = H * size * dpr; cv.style.width = W * size + 'px'; cv.style.height = H * size + 'px';
    if (grid) { draw(); drawNext(); }
  }
  /* A piece is one smooth slab: each cell is inset, and joined to neighbours of the same piece. */
  function slab(c, list, s, ox, oy, fill, stroke) {
    var i = Math.max(1, s * 0.05), r = s * 0.22, set = {};
    list.forEach(function (q) { set[q[0] + ',' + q[1]] = 1; });
    function has(x, y) { return set[x + ',' + y]; }
    c.beginPath();
    list.forEach(function (q) {
      var x = q[0], y = q[1], X = ox + x * s, Y = oy + y * s, L = has(x - 1, y), R = has(x + 1, y), U = has(x, y - 1), D = has(x, y + 1);
      var x0 = X + (L ? 0 : i), x1 = X + s - (R ? 0 : i), y0 = Y + (U ? 0 : i), y1 = Y + s - (D ? 0 : i);
      c.roundRect(x0, y0, x1 - x0, y1 - y0, [L || U ? 0 : r, R || U ? 0 : r, R || D ? 0 : r, L || D ? 0 : r]);
    });
    if (stroke) {                        /* landing mark: a tint, so it never reads as a placed piece */
      c.globalAlpha = 0.22; c.fillStyle = stroke; c.fill(); c.globalAlpha = 1;
    } else { c.fillStyle = fill; c.fill(); }
  }
  function draw() {
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = css.well; g.fillRect(0, 0, W * size, H * size);
    g.fillStyle = css.line;
    for (var x = 1; x < W; x++) g.fillRect(x * size - 0.5, 0, 1, H * size);
    var groups = {};
    grid.forEach(function (r, y) {
      r.forEach(function (b, x) {
        if (!b || (clearing && clearing.rows.indexOf(y) >= 0)) return;
        (groups[b.id] = groups[b.id] || { color: b.color, c: [] }).c.push([x, y]);
      });
    });
    Object.keys(groups).forEach(function (k) { slab(g, groups[k].c, size, 0, 0, css.ink[groups[k].color]); });
    if (clearing) {                      /* full rows close in towards the middle */
      var p = calm.matches ? 0 : Math.min(1, clearing.t / CLEAR), half = W * size / 2 * (1 - p);
      g.fillStyle = css.fg;
      clearing.rows.forEach(function (y) { g.fillRect(W * size / 2 - half, y * size + 2, half * 2, size - 4); });
    }
    if (piece && state !== 'ready') {
      var d = 0; while (!hits(piece.c, piece.x, piece.y + d + 1) && d < H) d++;
      if (d > 0) slab(g, piece.c, size, piece.x * size, (piece.y + d) * size, null, css.ink[piece.color]);
      slab(g, piece.c, size, piece.x * size, piece.y * size, css.ink[piece.color]);
    }
  }
  function drawNext() {
    ng.setTransform(dpr, 0, 0, dpr, 0, 0); ng.clearRect(0, 0, nx.q * 4, nx.q * 2.4);
    if (state === 'ready') return;
    if (!queue.length) refill();
    var c = cells(queue[0]), xs = c.map(function (q) { return q[0]; }), ys = c.map(function (q) { return q[1]; });
    var top = Math.min.apply(null, ys), left = Math.min.apply(null, xs), tall = Math.max.apply(null, ys) - top + 1;
    slab(ng, c, nx.q, -left * nx.q, (2.4 - tall) / 2 * nx.q - top * nx.q, css.ink[COLOR[queue[0]]]);
  }
  function paintInfo() {
    $('score').textContent = score; $('best').textContent = best; $('lines').textContent = lines; $('level').textContent = level;
  }
  function paintCover() {
    var p = firstPad();
    $('cover').hidden = state === 'playing';
    $('pause').style.visibility = state === 'playing' ? 'visible' : 'hidden';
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
    if (state === 'playing') { slide(dt); tick(dt); draw(); }
    requestAnimationFrame(frame);
  }
  darkQ.addEventListener('change', function () { colors(); draw(); drawNext(); });
  window.addEventListener('resize', fit);
  reset(); colors(); words(); paintInfo();
  requestAnimationFrame(function (n) { last = n; frame(n); });
})();
