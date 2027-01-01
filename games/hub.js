/* The list of games: what the installed app opens with. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var t = Kit.words({
    ko: { pick: '게임 고르기', blocks: '블록 쌓기', blocksD: '항구 크레인으로 컨테이너를 쌓아요. 혼자, 한 화면에서 넷, 각자 폰으로 여섯까지.', bricks: '벽돌 깨기', bricksD: '배로 공을 튕겨 컨테이너를 모두 깨세요. 혼자, 또는 각자 기기로 여섯까지.', omok: '오목', omokD: '돌 다섯 개를 먼저 이으면 승리. 컴퓨터와, 또는 둘이서 한 기기나 각자 기기로.', chess: '체스', chessD: '컴퓨터와 세 단계로, 또는 둘이서 한 기기나 각자 기기로.', best: '최고 {n}', wins: '컴퓨터에게 {n}승' },
    en: { pick: 'Pick a game', blocks: 'Block Stack', blocksD: 'Stack containers from a harbour crane. Alone, four on one screen, or six on their own phones.', bricks: 'Brick Breaker', bricksD: 'Bounce the ball off your ship and break every container. Alone, or up to six on their own devices.', omok: 'Five in a Row', omokD: 'First to line up five stones wins. Against the computer, or for two on one device or two.', chess: 'Chess', chessD: 'Against the computer at three levels, or for two on one device or two.', best: 'Best {n}', wins: '{n} wins over the computer' }
  });
  document.title = t('games') + ' · Jaegeuk Kim';
  function rec(id, n, k) { $(id).textContent = n ? t(k).replace('{n}', n) : ''; }
  function records() { rec('rec-blocks', Kit.get('blocks-best'), 'best'); rec('rec-bricks', Kit.get('bricks-best'), 'best'); rec('rec-omok', Kit.get('omok-wins'), 'wins'); rec('rec-chess', Kit.get('chess-wins'), 'wins'); }
  records(); window.addEventListener('pageshow', records);
  $('site').hidden = Kit.app;
  Kit.sound(); Kit.install('inst', 'inst-say');

  var cards = Array.prototype.slice.call(document.querySelectorAll('.g-cards a'));
  function go(d) { var i = cards.indexOf(document.activeElement); cards[i < 0 ? 0 : (i + d + cards.length) % cards.length].focus(); Sound.play('move'); }
  function act(a) {
    if (a === 'left') go(-1); else if (a === 'right' || a === 'down') go(1);
    else if (cards.indexOf(document.activeElement) >= 0) document.activeElement.click(); else go(1);
  }
  document.addEventListener('keydown', function (e) { var a = { ArrowLeft: 'left', ArrowUp: 'left', ArrowRight: 'right', ArrowDown: 'right' }[e.code]; if (a) { e.preventDefault(); act(a); } });
  function size() { Scene.resize(innerHeight - 54, Math.min(260, innerWidth * 0.3)); }
  window.addEventListener('resize', size); size(); Scene.time(Kit.sky(), true);
  (function frame(now) { Kit.pads(act); Scene.draw(now, Kit.calm.matches); requestAnimationFrame(frame); })(performance.now());
})();
