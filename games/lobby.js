/* Making and joining a room, for the smaller games (blocks/ has its own, with the one-screen match).
   Lobby.init({ title, rule, room, start(seed, round), end(no), log(list), take(n), boards(), lost(), change(), board() }) */
(function () {
  'use strict';
  var ko = Kit.lang === 'ko', W = ko ? {
    together: '각자 기기로 함께', make: '방 만들기', or: '친구가 만든 방이 있으면 코드를 넣으세요', join: '참가', code: '방 코드', scan: '친구 폰의 카메라로 찍으면 들어옵니다', share: '링크 보내기', copied: '링크를 복사했습니다', text: '{g} 같이 하자! 방 코드 {c}',
    lead: '각자 자기 폰이나 컴퓨터로 합니다. 최대 {n}명.', making: '방을 만드는 중…', find: '1/2 · {c}번 방을 찾는 중…', reach: '2/2 · 방을 찾았습니다. 그 기기와 연결하는 중…', relay: '2/2 · 직접 연결이 안 되어 중계 서버로 연결하는 중…',
    host: '다 모이면 시작을 누르세요. 이 화면은 켜 두세요.', guest: '{c}번 방에 들어왔습니다. 방을 만든 사람이 시작하면 바로 시작합니다.', busy: '지금 게임 중입니다. 다음 판부터 함께 합니다.', me: '나', free: '비어 있음', here: '참가', back: '뒤로', play: '시작', win: '승',
    noroom: '그 번호의 방이 없습니다. 코드와 게임 이름을 확인하고, 방을 만든 기기의 화면이 켜져 있는지 봐 주세요.', full: '방이 꽉 찼습니다.', closed: '방이 닫혔습니다.', signal: '인터넷의 연결 안내 서버에 닿지 못했습니다. 인터넷 연결이나 VPN, 광고 차단을 확인하고 다시 해 보세요.', route: '방은 찾았는데 기기끼리 이어지지 않습니다. 잠시 뒤 다시 해 보세요.'
  } : {
    together: 'Together, each on their own', make: 'Make a room', or: 'If a friend made a room, type its code', join: 'Join', code: 'Room code', scan: 'Scan with a friend\'s phone camera to come in', share: 'Send the link', copied: 'Link copied', text: 'Play {g} with me! Room {c}',
    lead: 'Everyone plays on their own phone or computer. Up to {n}.', making: 'Making the room…', find: '1/2 · Looking for room {c}…', reach: '2/2 · Found it. Connecting to that device…', relay: '2/2 · No direct way. Connecting through a relay…',
    host: 'Press Start when everybody is in. Keep this screen on.', guest: 'You are in room {c}. The game begins when its maker starts it.', busy: 'A game is on. You join from the next one.', me: 'you', free: 'free', here: 'in', back: 'Back', play: 'Start', win: 'won',
    noroom: 'There is no room with that code. Check the code and the game, and that the screen of the device that made the room is on.', full: 'The room is full.', closed: 'The room was closed.', signal: 'Could not reach the introduction server on the internet. Check the connection, VPN or ad blocker and try again.', route: 'Found the room, but the devices cannot reach each other. Try again in a moment.'
  };
  var box = document.createElement('section'), o = null, L = window.Lobby = { open: false, tints: ['#f7bd45', '#5ab2f2', '#52cc98', '#f58a7a', '#b394f0', '#f7a3c8'], word: W.together };
  box.className = 'lobby'; box.id = 'lobby'; box.hidden = true; box.setAttribute('aria-labelledby', 'l-title');
  box.innerHTML = '<h2 id="l-title"></h2><p id="n-say" role="status"></p><div id="n-idle"><button type="button" class="solid" id="n-make"></button><p class="l-dev" id="n-or"></p><div class="n-join"><input id="n-code" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="5" autocomplete="off" placeholder="12345"><button type="button" class="quiet" id="n-join"></button></div></div>' +
    '<div id="n-room" hidden><div id="n-qr"></div><div><p class="l-dev" id="n-scan"></p><p class="l-dev" id="n-lab"></p><b id="n-num"></b><button type="button" class="quiet" id="n-share"></button></div></div><ol id="l-seats" aria-live="polite"></ol><p id="l-rule"></p><div class="s-row"><span></span><button type="button" class="quiet" id="l-back"></button><button type="button" class="solid" id="l-go"></button></div>';
  document.body.appendChild(box);
  function $(id) { return document.getElementById(id); }
  function put(id, v) { $(id).textContent = v; }
  put('l-title', W.together); put('n-make', W.make); put('n-or', W.or); put('n-join', W.join); put('n-scan', W.scan); put('n-lab', W.code); put('n-share', W.share); put('l-back', W.back); put('l-go', W.play); $('n-code').setAttribute('aria-label', W.code);

  function link() { return location.origin + location.pathname + '?room=' + Room.code; }
  function paint() {
    var s = Room.state, inside = s === 'ready' || s === 'wait', ready = s === 'ready', host = Room.host;
    $('n-idle').hidden = inside; $('n-room').hidden = !(ready && host); $('l-seats').hidden = !ready; $('l-go').hidden = !(ready && host); $('l-go').disabled = Room.players.length < 2;
    put('n-say', (s === 'wait' ? (host ? W.making : W[Room.step || 'find']) : s === 'lost' ? W[Room.why] || '' : !ready ? W.lead : host ? W.host : Room.playing ? W.busy : W.guest).replace('{c}', Room.code).replace('{n}', Room.max)); $('n-say').classList.toggle('bad', s === 'lost');
    if (ready && host && $('n-qr').name !== Room.code) { $('n-qr').name = Room.code; $('n-qr').textContent = ''; TVQR.renderSvg($('n-qr'), link(), { ecc: 'M', margin: 3 }); put('n-num', Room.code); }
    var ol = $('l-seats'); ol.textContent = ''; ol.className = Room.max > 4 ? 'six' : 'duo';
    for (var i = 0; i < Room.max; i++) {
      var p = Room.players.filter(function (p) { return p.no === i; })[0], li = document.createElement('li'), b = document.createElement('b'), d = document.createElement('span');
      b.textContent = (i + 1) + 'P'; d.textContent = !p ? W.free : p.no === Room.me ? W.me : W.here; li.className = p ? 'in' : ''; li.style.setProperty('--tint', L.tints[i]); li.appendChild(b); li.appendChild(d); ol.appendChild(li);
    }
  }
  function show(keep) { if (!keep) Room.forget(); L.open = true; box.hidden = false; paint(); }
  function hide() { L.open = false; box.hidden = true; }
  var events = {
    change: function () { if (Room.state === 'lost' && !L.open) { o.lost(); show(true); } if (L.open) paint(); else if (o.change) o.change(); },
    start: function (seed, round) { hide(); o.start(seed, round); }, end: function (no) { if (!L.open) o.end(no); },
    log: function (l) { if (!L.open && o.log) o.log(l); }, take: function (n) { if (o.take) o.take(n); }, boards: function () { if (o.boards) o.boards(); }
  };
  function join(c) { c = String(c).replace(/\D/g, ''); if (c.length !== 5) { $('n-code').focus(); return; } Room.join(c, events, o.board || null); paint(); }
  function share() {
    var d = { title: o.title, text: W.text.replace('{g}', o.title).replace('{c}', Room.code), url: link() };
    if (navigator.share && matchMedia('(pointer: coarse)').matches) { navigator.share(d).catch(function () {}); return; }
    navigator.clipboard.writeText(d.url).then(function () { put('n-share', W.copied); setTimeout(function () { put('n-share', W.share); }, 1800); }, function () {});
  }
  L.show = show; L.back = function () { Room.leave(); hide(); };
  /* who won how often, one line per player */
  L.tally = function (score) { return Room.players.map(function (p) { return (p.no + 1) + 'P' + (p.no === Room.me ? ' (' + W.me + ')' : '') + (score ? ' ' + score(p) : '') + ' · ' + p.wins + (ko ? '' : ' ') + W.win; }).join('\n'); };
  L.init = function (options) {
    o = options; put('l-rule', o.rule); Room.setup(o.room);
    Kit.click('n-make', function () { Room.create(events, o.board || null); paint(); }); Kit.click('n-join', function () { join($('n-code').value); }); Kit.click('n-share', share);
    Kit.click('l-back', function () { L.back(); }); Kit.click('l-go', Room.start);
    document.addEventListener('keydown', function (e) {      /* before the game hears it */
      if (!L.open) return; var b = e.target.closest && e.target.closest('button'); e.stopImmediatePropagation();
      if (e.code === 'Escape') L.back(); else if (e.code === 'Enter' && !b) { if (e.target.id === 'n-code') join(e.target.value); else if (Room.host) Room.start(); }
    }, true);
    var m = /[?&]room=(\d{5})\b/.exec(location.search);
    if (m) { history.replaceState(null, '', location.pathname); show(); join(m[1]); }
  };
})();
