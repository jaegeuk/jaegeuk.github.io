/* 블록 쌓기: the screens around the playing fields (board.js) — title, joining, matches, pause, gamepad setup (../pad.js). */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var TINTS = ['#f7bd45', '#5ab2f2', '#52cc98', '#f58a7a'], MAX = 4, COVER_AFTER = 1000;

  /* ---- words ---- */
  var T = {
    ko: {
      title: '블록 쌓기', next: '다음', score: '점수', best: '최고', lines: '실어 보낸 줄', sound: '소리', rows: ['', '', '두 줄!', '세 줄!', '네 줄!', '다섯 줄!'], combo: '연속 {n}', up: '{n}단계', sent: '{n}줄 보냄!', together: '함께 하기', quit: '처음으로', back: '뒤로', seat: '회전 버튼으로 참가', kb1: '키보드 화살표', kb2: '키보드 A D W S', pad: '게임패드', win: '{p} 승리!', draw: '무승부', again2: '한 번 더', lead: '참가할 기기에서 회전 버튼을 누르세요. 최대 4명, 빠지려면 내리기 버튼.', devices: '키보드 1: ← → ↑ ↓, 바로 내리기 스페이스   ·   키보드 2: A D W S, 바로 내리기 F\n게임패드는 연결된 수만큼 함께 할 수 있습니다.', rule: '두 줄 이상 한꺼번에 채우면 상대에게 줄을 보냅니다. 마지막까지 남으면 승리.', install: '앱으로 설치', instIos: 'Safari의 공유 버튼을 누르고\n"홈 화면에 추가"를 고르세요.', instMac: '메뉴 막대에서 파일 →\n"Dock에 추가"를 고르세요.', instAny: '주소창 오른쪽의 설치 아이콘이나\n브라우저 메뉴의 "앱 설치"를 누르세요.\nChrome이나 Edge에서 됩니다.', begin: '일시정지 버튼(엔터)으로 시작', solohint: '혼자: {a}  ·  함께: {b}', overhint: '한 번 더: {a}  ·  처음으로: {b}', level: '단계', pause: '일시정지', resume: '계속하기',
      play: '시작', replay: '다시 하기', over: '끝', paused: '일시정지', newbest: '최고 기록!',
      intro: '한 줄을 빈틈없이 채우면\n배로 실어 보냅니다.', left: '왼쪽', right: '오른쪽', rotate: '회전', drop: '바로 내리기', down: '한 칸 내리기',
      keys: '← → 이동\n↑ 회전\n↓ 한 칸씩 내리기\n스페이스 바로 내리기\nP 일시정지 · M 소리',
      nopad: '게임패드를 연결하고 아무 버튼이나 누르면 버튼 지정 화면이 열립니다.', padon: '게임패드 연결됨', padoff: '게임패드 연결이 끊겼습니다.',
      padset: '버튼 다시 지정', stitle: '게임패드 버튼 지정', skip: '건너뛰기', again: '처음부터', cancel: '나중에', close: '닫기',
      ask: { rotate: '회전에 쓸 버튼을 누르세요', drop: '바로 내리기에 쓸 버튼을 누르세요', pause: '일시정지에 쓸 버튼을 누르세요', left: '왼쪽으로 갈 방향 버튼을 누르세요', right: '오른쪽으로 갈 방향 버튼을 누르세요' },
      release: '버튼에서 손을 떼세요', used: '이미 지정한 버튼입니다. 다른 버튼을 누르세요.', direction: '방향 버튼은 이동에 씁니다. 다른 버튼을 누르세요.',
      ready: '저장했습니다. 눌러서 확인해 보세요', move: '이동은 왼쪽 스틱과 방향 버튼입니다. 아래로 밀면 한 칸씩 내려갑니다.',
      moveraw: '왼쪽 스틱은 바로 쓸 수 있습니다. 방향 버튼이 없으면 왼쪽·오른쪽은 건너뛰세요.', press: '시작: {b}', button: '버튼', axis: '축', lang: 'EN'
    },
    en: {
      title: 'Block Stack', next: 'Next', score: 'Score', best: 'Best', lines: 'Rows shipped', sound: 'Sound', rows: ['', '', 'Double!', 'Triple!', 'Four!', 'Five!'], combo: 'Combo {n}', up: 'Level {n}', sent: '{n} sent!', together: 'Play together', quit: 'Title', back: 'Back', seat: 'Press rotate to join', kb1: 'Keyboard arrows', kb2: 'Keyboard A D W S', pad: 'Gamepad', win: '{p} wins!', draw: 'Draw', again2: 'Rematch', lead: 'Press rotate on each device that is playing. Up to 4 players; press drop to leave.', devices: 'Keyboard 1: ← → ↑ ↓, drop Space   ·   Keyboard 2: A D W S, drop F\nEvery connected gamepad can join.', rule: 'Clear two or more rows at once to send rows to a rival. The last one standing wins.', install: 'Install as an app', instIos: 'Tap Share in Safari,\nthen "Add to Home Screen".', instMac: 'In the menu bar choose File →\n"Add to Dock".', instAny: 'Use the install icon in the address bar\nor "Install app" in the browser menu.\nWorks in Chrome and Edge.', begin: 'Press pause (or Enter) to start', solohint: 'Alone: {a}  ·  Together: {b}', overhint: 'Rematch: {a}  ·  Title: {b}', level: 'Level', pause: 'Pause', resume: 'Resume',
      play: 'Start', replay: 'Play again', over: 'Game over', paused: 'Paused', newbest: 'New best!',
      intro: 'Fill a row with no gaps\nto ship it out.', left: 'Left', right: 'Right', rotate: 'Rotate', drop: 'Drop', down: 'Down one',
      keys: '← → move\n↑ rotate\n↓ down one\nSpace drop\nP pause · M sound',
      nopad: 'Connect a gamepad and press any button to choose its buttons.', padon: 'Gamepad connected', padoff: 'The gamepad was disconnected.',
      padset: 'Change buttons', stitle: 'Choose gamepad buttons', skip: 'Skip', again: 'Start over', cancel: 'Later', close: 'Close',
      ask: { rotate: 'Press the button for rotate', drop: 'Press the button for drop', pause: 'Press the button for pause', left: 'Press the d-pad button for left', right: 'Press the d-pad button for right' },
      release: 'Let go of the buttons', used: 'That button is taken. Press another one.', direction: 'The d-pad is for moving. Press another button.',
      ready: 'Saved. Press them to check', move: 'Move with the left stick or the d-pad. Pushing down moves one cell at a time.',
      moveraw: 'The left stick already works. If there is no d-pad, skip left and right.', press: 'Press {b} to start', button: 'Button', axis: 'Axis', lang: '한국어'
    }
  };
  var lang;
  try { lang = localStorage.getItem('lang'); } catch (e) { /* storage off */ }
  if (lang !== 'ko' && lang !== 'en') lang = (navigator.language || '').toLowerCase().indexOf('ko') === 0 ? 'ko' : 'en';
  function t(k) { return T[lang][k]; }


  /* ---- who is playing ---- */
  var state = 'ready';                   /* ready (title), lobby, playing, paused, over */
  var battle = false, seats = [], games = [], best = 0, record = false, note = '', overAt = 0, winner = null;
  try { best = +localStorage.getItem('blocks-best') || 0; } catch (e) { /* storage off */ }

  function makeBoard(i) {
    var c = document.createElement('canvas'); c.id = i ? 'board' + (i + 1) : 'board'; c.setAttribute('role', 'img'); $('boards').appendChild(c);
    return Board.create({
      canvas: c, tint: TINTS[i], name: (i + 1) + 'P', words: function () { return T[lang]; },
      on: {
        sound: Sound.play,
        rumble: function (ms, k) { var p = battle ? padOf(seats[i]) : -1; if (p !== null) Pads.rumble(ms, k, p); },
        over: ended, send: send
      }
    });
  }
  function boards(n) {
    while (games.length > n) $('boards').removeChild(games.pop().canvas);
    while (games.length < n) games.push(makeBoard(games.length));
    document.body.classList.toggle('battle', battle);
  }
  function padOf(seat) { return seat && seat.src[0] === 'p' ? +seat.src.slice(1) : null; }
  function alive() { return games.filter(function (b) { return !b.isOver(); }); }
  /* Rows go to the rival who is doing best: the lowest pile, counting what is already on its way. */
  function send(from, n) {
    var to = alive().filter(function (b) { return b !== from; }).sort(function (a, b) { return (b.top() - b.owed()) - (a.top() - a.owed()); })[0];
    if (to) to.receive(n);
  }

  function title() {
    state = 'ready'; battle = false; seats = []; note = ''; $('lobby').hidden = true;
    boards(1); games[0].attract(); time(true); fit(); paintInfo(); paintCover();
  }
  function solo() {
    hint = '';
    battle = false; record = false; note = ''; state = 'playing'; boards(1); games[0].start(); time(true); fit(); paintInfo(); paintCover(); Sound.play('start');
  }
  function lobby() { state = 'lobby'; seats = []; $('cover').hidden = true; $('lobby').hidden = false; paintLobby(); }
  function match() {
    if (seats.length < 2) return;
    var seed = 1 + Math.floor(Math.random() * 2147483000);
    battle = true; note = ''; winner = null; state = 'playing'; $('lobby').hidden = true;
    boards(seats.length); fit();
    games.forEach(function (b, i) { b.wins = seats[i].wins; b.start(seed); });
    time(true); paintInfo(); paintCover(); Sound.play('start');
  }
  function ended(b) {
    if (!battle) {
      if (b.score > best) { best = b.score; record = true; if (!Board.calm.matches) Scene.celebrate(6000); try { localStorage.setItem('blocks-best', best); } catch (e) { /* storage off */ } }
    } else {
      var left = alive();
      if (left.length > 1) return;
      winner = left[0] || b;
      var i = games.indexOf(winner); seats[i].wins++; winner.wins = seats[i].wins; winner.halt(); if (!Board.calm.matches) Scene.celebrate(7000);
      setTimeout(function () { Sound.play('clear', 4, 3); }, 700);
    }
    state = 'over'; overAt = performance.now(); paintInfo(); paintCover();
  }
  function setPaused(p, why) {
    if (p && state === 'playing') state = 'paused';
    else if (!p && state === 'paused') state = 'playing';
    else return;
    note = why || '';
    games.forEach(function (b) { b.clear(); }); paintCover();
  }
  function ready4more() { return performance.now() - overAt > COVER_AFTER; }
  function main() {                      /* the big button */
    if (state === 'paused') setPaused(false);
    else if (state === 'ready') solo();
    else if (state === 'over' && ready4more()) { if (battle) match(); else solo(); }
  }
  function other() {                     /* the second button */
    if (state === 'ready') lobby(); else if (state === 'paused' || (state === 'over' && ready4more())) title();
  }
  function time(now) { Scene.time(games.reduce(function (m, b) { return Math.max(m, b.isDemo() ? 1 : b.level); }, 1), now); }

  /* ---- input: src is k1, k2, touch, or p + the pad's number ---- */
  function seatOf(src) { return seats.filter(function (s) { return s.src === src; })[0]; }
  function press(src, a) {
    if (a === 'down' && src[0] === 'k' && state !== 'playing') a = 'drop';      /* in the menus the down key stands for the drop button */
    Sound.wake();
    if (state === 'playing') {
      if (a === 'pause') { setPaused(true); return; }
      var i = battle ? seats.indexOf(seatOf(src)) : 0; if (games[i]) games[i].press(a);
    } else if (state === 'lobby') {
      var s = seatOf(src);
      if (a === 'pause') match();
      else if (a === 'rotate' && !s && seats.length < MAX) { seats.push({ src: src, id: idOf(src), wins: 0 }); Sound.play('land', true); paintLobby(); }
      else if (a === 'drop') { if (s) { seats.splice(seats.indexOf(s), 1); paintLobby(); } else if (!seats.length) title(); }
    } else if (a === 'rotate' || a === 'pause') main();
    else if (a === 'drop' && (state === 'ready' || (state === 'over' && performance.now() - overAt > 2 * COVER_AFTER))) other();
  }
  function release(src, a) { var i = battle ? seats.indexOf(seatOf(src)) : 0; if (games[i]) games[i].release(a); }

  var KEYS = {
    ArrowLeft: ['k1', 'left'], ArrowRight: ['k1', 'right'], ArrowDown: ['k1', 'down'], ArrowUp: ['k1', 'rotate'], Space: ['k1', 'drop'], KeyX: ['k1', 'rotate'],
    KeyA: ['k2', 'left'], KeyD: ['k2', 'right'], KeyS: ['k2', 'down'], KeyF: ['k2', 'drop'], KeyW: ['k2', 'rotate']
  };
  document.addEventListener('keydown', function (e) {
    if ($('setup').open || e.ctrlKey || e.metaKey || e.altKey) return;
    var onButton = e.target.closest && e.target.closest('button, a'), k = KEYS[e.code], enter = e.code === 'Enter' || e.code === 'Space';
    if (enter && onButton) return;
    if (enter && state !== 'playing') { e.preventDefault(); if (!e.repeat) { Sound.wake(); if (state === 'lobby') { if (e.code === 'Enter') match(); } else main(); } return; }
    if (e.code === 'KeyM') { if (!e.repeat) mute(); return; }
    if (e.code === 'Escape' && state === 'lobby') { title(); return; }
    if (e.code === 'KeyP' || e.code === 'Escape') { e.preventDefault(); if (!e.repeat && state !== 'lobby' && !(e.code === 'Escape' && state === 'ready')) press('k1', 'pause'); return; }
    if (!k) return;
    e.preventDefault();
    if (!e.repeat) press(k[0], k[1]);
  });
  document.addEventListener('keyup', function (e) { var k = KEYS[e.code]; if (k) release(k[0], k[1]); });
  window.addEventListener('blur', function () { setPaused(true); });
  document.addEventListener('visibilitychange', function () { if (document.hidden) setPaused(true); });

  Array.prototype.forEach.call(document.querySelectorAll('#touch button'), function (b) {
    var a = b.getAttribute('data-act');
    function down() { if (state !== 'lobby' && ((a !== 'drop' && a !== 'down') || state === 'playing')) press('touch', a); }
    function up() { if (b.classList.contains('on')) { b.classList.remove('on'); release('touch', a); } }
    b.addEventListener('pointerdown', function (e) { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (x) { /* gone already */ } b.classList.add('on'); down(); });
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
    b.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    b.addEventListener('click', function (e) { if (e.detail === 0) { down(); release('touch', a); } });   /* screen readers and keys */
  });
  function click(id, f) { $(id).addEventListener('click', function () { this.blur(); Sound.wake(); f(); }); }
  click('go', main); click('alt', other); click('l-go', match); click('l-back', title); click('sound', mute);
  click('pause', function () { setPaused(true); });
  click('lang', function () { lang = lang === 'ko' ? 'en' : 'ko'; try { localStorage.setItem('lang', lang); } catch (e) { /* storage off */ } words(); });
  function mute() { Sound.toggle(); paintSound(); }
  function paintSound() { $('wave').style.display = Sound.on() ? '' : 'none'; $('mute').style.display = Sound.on() ? 'none' : ''; $('sound').setAttribute('aria-pressed', Sound.on()); }

  /* ---- gamepads ---- */
  var prev = {}, padKey = null;
  function idOf(src) { var p = Pads.list().filter(function (p) { return 'p' + p.index === src; })[0]; return p ? p.id : ''; }
  function padInput() {
    var now = {}, open = $('setup').open, src, k;
    Pads.each(function (p, h) { now['p' + p.index] = h; });
    for (src in prev) for (k in prev[src]) if (prev[src][k] && !(now[src] && now[src][k])) release(src, k);
    if (!open) for (src in now) for (k in now[src]) if (now[src][k] && !(prev[src] && prev[src][k])) press(src, k);
    prev = now;                          /* kept current during setup too, so the last press there does nothing here */
    var l = Pads.list(), key = l.map(function (p) { return p.index + p.id; }).join('|');
    if (key !== padKey) {
      var lost = padKey !== null && l.length < padCount;
      padKey = key; padCount = l.length; reseat(l); paintPad();
      if (lost) setPaused(true, t('padoff'));
      if (state === 'lobby') paintLobby(); else if (state !== 'playing') paintCover();
    }
    if (!open) { var u = Pads.unknown(); if (u) openSetup(u); }
  }
  var padCount = 0;
  /* A pad that comes back may get another number: give it its old seat. */
  function reseat(l) {
    seats.forEach(function (s) {
      if (s.src[0] !== 'p' || l.some(function (p) { return 'p' + p.index === s.src; })) return;
      var p = l.filter(function (p) { return p.id === s.id && !seatOf('p' + p.index); })[0];
      if (p) s.src = 'p' + p.index;
    });
    if (state === 'lobby') seats = seats.filter(function (s) { return s.src[0] !== 'p' || l.some(function (p) { return 'p' + p.index === s.src; }); });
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
    setPaused(true);
    Pads.begin(p); $('s-pic').innerHTML = Pads.standard(p) ? picture(p) : '';
    $('setup').showModal(); paintSetup();
  }
  function closeSetup(play) {
    Pads.end();                          /* before the close event, or the next frame would open it again */
    if ($('setup').open) $('setup').close();
    if (play && !Pads.unknown() && (state === 'paused' || state === 'ready')) main();
  }
  $('setup').addEventListener('cancel', function () { Pads.end(); });
  $('setup').addEventListener('close', function () { Pads.end(); paintPad(); if (state === 'lobby') paintLobby(); else paintCover(); });
  click('padset', function () { var p = firstPad(); if (p) openSetup(p); });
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

  /* ---- install as an app ---- */
  var offer = null, hint = '', asApp = navigator.standalone === true || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches;
  document.body.classList.toggle('app', asApp);
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); offer = e; hint = ''; paintCover(); });
  window.addEventListener('appinstalled', function () { asApp = true; offer = null; hint = ''; paintCover(); });
  click('inst', function () {
    if (offer) { offer.prompt(); offer = null; return; }           /* a prompt can be shown once; the browser sends a new one if it was declined */
    var ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    hint = hint ? '' : ios ? 'instIos' : /Macintosh/.test(ua) && /Safari/.test(ua) && !/Chrom|Edg|Firefox/.test(ua) ? 'instMac' : 'instAny';
    paintCover();
  });

  /* ---- laying out and painting the page ---- */
  function fit() {
    var st = $('stage'), s = getComputedStyle(st), topbar = battle || matchMedia('(max-width: 700px)').matches, L = $('side-l'), R = $('side-r'), nx = $('next'), n = games.length;
    var d = window.devicePixelRatio || 1, q = topbar || innerHeight < 520 ? 10 : 24, gap = innerWidth < 700 ? 6 : 20;
    nx.width = q * 4 * d; nx.height = q * 2.4 * d; nx.style.width = q * 4 + 'px'; nx.style.height = q * 2.4 + 'px'; nx.q = q; nx.d = d; nx.name = null;
    var h = st.clientHeight - parseFloat(s.paddingTop) - parseFloat(s.paddingBottom) - (topbar ? Math.max(L.offsetHeight, R.offsetHeight) + 8 : 0);
    var w = st.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight) - (topbar ? 0 : 2 * (L.offsetWidth + 22)) - gap * (n - 1);
    var size = Math.max(5, Math.floor(Math.min(h / (Board.H + (battle ? 3.9 : 1.8)), w / n / (Board.W + 0.95), 44))), well;
    $('boards').style.gap = gap + 'px';
    games.forEach(function (b) { well = b.fit(size, battle); });
    var c = $('cover').style;
    ['left', 'top', 'width', 'height'].forEach(function (k) { c[k] = battle ? { left: 0, top: 0, width: '100%', height: '100%' }[k] : well[k] + 'px'; });
    Scene.resize(games[0].canvas.getBoundingClientRect().bottom, well.full * n + gap * (n - 1));
    paintNext();
  }
  function paintNext() {
    var nx = $('next'), g = nx.getContext('2d'), name = battle || state === 'ready' || state === 'lobby' ? '' : games[0].next();
    if (nx.name === name) return;
    nx.name = name; g.setTransform(nx.d, 0, 0, nx.d, 0, 0); g.clearRect(0, 0, nx.q * 4, nx.q * 2.4);
    if (name) Board.preview(g, name, nx.q, 0, 0);
  }
  function put(id, v) { v = String(v); if ($(id).textContent !== v) $(id).textContent = v; }
  function paintInfo() {
    var b = games[0], off = state === 'ready' || state === 'lobby';
    put('score', off ? 0 : b.shown); put('best', best); put('lines', off ? 0 : b.lines); put('level', off ? 1 : b.level);
    var m = (off ? 0 : b.progress() * 100) + '%'; if ($('meter').style.width !== m) $('meter').style.width = m;
    paintNext();
  }
  function paintCover() {
    var p = battle ? null : firstPad(), quick = Pads.list()[0], b = games[0], text = '', on = state === 'playing';
    $('cover').hidden = on || state === 'lobby' || (state === 'over' && !ready4more());
    $('pause').disabled = !on; $('pause').style.opacity = on ? 1 : 0.45;
    if (on || state === 'lobby') return;
    $('cover-title').textContent = state === 'ready' ? t('title') : state === 'over' && battle ? t('win').replace('{p}', (games.indexOf(winner) + 1) + 'P') : t(state);
    if (state === 'ready') text = t('intro');
    else if (state === 'paused') text = note + (quick ? (note ? '\n' : '') + nameOf(quick, 'rotate') + ' → ' + t('resume') : '');
    else if (!battle) text = t('score') + ' ' + b.score + (record ? '\n' + t('newbest') : '');
    else text = games.map(function (b, i) { return (i + 1) + 'P ' + b.score + ' · ' + b.wins + (lang === 'ko' ? '승' : b.wins === 1 ? ' win' : ' wins'); }).join('\n');
    if (quick && state !== 'paused') text += '\n' + t(state === 'ready' ? 'solohint' : 'overhint').replace('{a}', nameOf(quick, 'rotate')).replace('{b}', nameOf(quick, 'drop'));
    $('inst').hidden = state !== 'ready' || asApp;
    $('cover-text').textContent = state === 'ready' && hint ? t(hint) : text;
    $('go').textContent = state === 'ready' ? t('play') : state === 'over' ? t(battle ? 'again2' : 'replay') : t('resume');
    $('alt').textContent = state === 'ready' ? t('together') : t('quit');
  }
  function paintLobby() {
    var ol = $('l-seats'); ol.textContent = '';
    for (var i = 0; i < MAX; i++) {
      var li = document.createElement('li'), n = document.createElement('b'), d = document.createElement('span'), s = seats[i];
      n.textContent = (i + 1) + 'P';
      d.textContent = !s ? t('seat') : s.src === 'k1' ? t('kb1') : s.src === 'k2' ? t('kb2') : t('pad') + ' ' + (+s.src.slice(1) + 1);
      li.className = s ? 'in' : ''; li.style.setProperty('--tint', TINTS[i]); li.appendChild(n); li.appendChild(d); ol.appendChild(li);
    }
    $('l-go').disabled = seats.length < 2;
  }
  function words() {
    document.documentElement.lang = lang;
    document.title = t('title') + ' · Jaegeuk Kim';
    Array.prototype.forEach.call(document.querySelectorAll('[data-t]'), function (e) { e.textContent = t(e.getAttribute('data-t')); });
    Array.prototype.forEach.call(document.querySelectorAll('[data-l]'), function (e) { e.setAttribute('aria-label', t(e.getAttribute('data-l'))); });
    $('board').setAttribute('aria-label', t('title'));
    $('keys').textContent = t('keys'); $('lang').textContent = t('lang');
    paintPad(); paintCover(); paintLobby(); paintSetup(); fit();
  }

  var last = 0;
  function frame(now) {
    var dt = Math.min(50, now - last); last = now;
    padInput();
    if ($('setup').open) setupFrame();
    games.forEach(function (b) {
      if (state === 'playing' || b.isDemo()) b.step(dt);
      if (state !== 'paused') { b.effects(dt); b.draw(); }
    });
    if (state !== 'paused') { time(false); paintInfo(); }
    if (state === 'over' && $('cover').hidden && ready4more()) paintCover();
    Scene.draw(now, Board.calm.matches);
    requestAnimationFrame(frame);
  }
  window.addEventListener('resize', fit);
  document.addEventListener('pointerdown', Sound.wake);
  title(); words(); paintSound();
  if (/[?&]together\b/.test(location.search)) lobby();
  if (document.fonts) document.fonts.load('20px "Blocks Display"').then(function () { games.forEach(function (b) { b.redraw(); }); fit(); }, function () {});
  requestAnimationFrame(function (n) { last = n; frame(n); });
})();
