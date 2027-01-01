// Oh Bar: guest menu (#menu), bartender recipes (#bartender, #<drink id>) and a
// QR code for guests (#qr). The QR opens ?guest=<bar code>: the menu only, with
// ordering. Orders arrive on the bartender's #orders screen (see order.js, relay.js).
(function () {
  'use strict';
  var D = window.OHBAR, view = document.getElementById('view');
  var lang;
  try { lang = localStorage.getItem('ohbar-lang'); } catch (e) { /* storage off */ }
  if (lang !== 'en') lang = 'ko';   /* Korean unless English was picked here */
  var guest = /[?&]guest\b/.test(location.search);
  document.body.classList.toggle('guest', guest);
  var ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var room = (/[?&]guest=([a-z0-9]{8})\b/.exec(location.search) || [])[1];
  try {
    if (room) localStorage.setItem('ohbar-room', room);
    else if (guest) room = localStorage.getItem('ohbar-room') || undefined;   /* opened from the installed app */
  } catch (e) { /* storage off */ }
  var host = window.OHORDER.host, me = window.OHORDER.guest;
  var move = (/[?&]host=([a-z0-9]{8})\b/.exec(location.search) || [])[1];
  if (move) { host.adopt(move); history.replaceState(null, '', location.pathname + '#orders'); }
  /* this device used to be the bar: order from here, the other device receives */
  if (!guest && !host.on && host.moved) room = host.code();
  var fills = [], cart = {}, sending = false, allOpen = false;
  var glasses = {}, done = {};   /* per drink, for this visit only */

  var T = {
    ko: { orders: '주문', story: '손님에게 들려줄 이야기', led: 'LED 켜기', music: '음악', musicOn: '음악 켜기', musicOff: '음악 끄기', mYt: '유튜브', mBand: '내장 라운지', mVol: '소리', mGo: '찾기', mLink: '노래, 가수 검색 또는 유튜브 링크', mNotLink: '유튜브나 유튜브 뮤직 링크만 쓸 수 있어요.', mSkip: '다음 곡', mFold: '접기', mOpen: '펼치기', mSongs: '노래', mLists: '재생목록', mBusy: '찾는 중…', mNone: '찾은 게 없어요.', mQuota: '오늘 검색 한도를 다 썼어요. 내일 다시 되고, 그동안은 유튜브 링크를 붙여 넣으면 돼요.', mBadKey: '유튜브 검색 키가 맞지 않아요.', mNet: '검색하지 못했어요. 인터넷 연결을 확인해 주세요.', mKey: '검색하려면 유튜브 API 키가 필요해요. 노래방에서 쓰는 키를 한 번만 넣으면 이 기기에 저장돼요.', mKeyIn: '유튜브 API 키', mOutside: '키 없이 유튜브에서 찾기 (링크를 복사해 와서 붙여 넣으세요)', mBadList: '그 재생목록은 여기서 재생할 수 없어요. 공개나 일부 공개인지 확인해 주세요. 대신 기본 음악을 틀게요.', mNoYt: '유튜브를 재생할 수 없어서 내장 라운지 음악을 틀어요.', install: '앱으로 설치', iosG: 'Safari의 공유 버튼을 누르고 "홈 화면에 추가"를 고르세요.', ios: 'Safari의 공유 버튼을 누르고 "홈 화면에 추가"를 고르세요. 설치한 뒤에는 앱에서 주문 받기를 시작하고, 손님 QR도 앱에서 새로 띄우세요.', other: '브라우저 메뉴에서 "앱 설치" 또는 "홈 화면에 추가"를 고르세요.', splitNone: '주문이 들어오면 만드는 법이 여기에 나와요.', todo: '지금 만들 음료', all: '전체 레시피', madeit: '완성', tagO: '이 화면을 켜 두면 손님 주문이 들어와요.', tagG: '마실까 말까? 마시고 싶은 걸 눌러서 주문해 주세요.',
      add: '마실까 말까?', addA: '담기', view: '주문 보기', yours: '주문할 음료', name: '이름', note: '요청 사항 (선택)', notePh: '예: 덜 달게', send: '주문하기', sending: '보내는 중…', back: '더 고르기',
      sent: '주문이 들어갔어요.', failed: '바텐더에게 전달되지 않았어요. 다시 누르거나 직접 말씀해 주세요.',
      hint: '주문하려면 바에 있는 QR 코드를 찍어 주세요. 바텐더라면 위의 "주문"에서 주문 받기를 켜세요.', hintG: '주문하려면 바에 있는 QR 코드를 다시 찍어 주세요.', gblocked: '인터넷 연결이 막혀 있어요. 와이파이와 데이터를 바꿔 보거나 직접 말씀해 주세요.', gwait: '바에 연결하는 중…', gready: '지금 주문을 받고 있어요.', gclosed: '바텐더 화면이 꺼져 있어요. 주문하면 화면이 켜질 때 전달돼요.',
      my: '내 주문', rec: '추천', recMe: '나', recTold: '추천했어요. 다른 손님 메뉴에도 보여요. 주문할 때 적은 이름이 있으면 이름도 같이 보여요.', fav: '자주 마시는 메뉴', favTip: '음료 이름 옆의 ♡를 누르면 자주 마시는 메뉴로 맨 위에 모여요.', forget: '지우기', forgetAsk: '이 목록에서만 지워지고 주문은 취소되지 않아요. 이미 만들기 시작한 주문은 바텐더에게 말씀해 주세요. 지울까요?', bell: '화면이 꺼져 있어도 완성 알림 받기', cancelIt: '주문 취소', cancelAsk: '이 주문을 취소할까요?', s_asking: '취소 요청 중…', late: '이미 만들기 시작해서 취소하지 못했어요.', newOrder: '새 주문', p_guest: '손님이 취소함', s_sent: '보냈어요 · 바텐더 확인 전', s_new: '접수됨', s_making: '만드는 중', s_done: '완성! 가져가세요', s_cancelled: '취소됨',
      start: '주문 받기 시작', stop: '주문 그만 받기', off: '지금은 주문을 받지 않아요.', wait: '연결하는 중…', ready: '주문을 받고 있어요. 이 화면을 켜 두세요.', busy: '다른 화면에서 이미 주문을 받고 있어요. 그쪽을 닫으면 여기로 연결돼요.',
      none: '아직 들어온 주문이 없어요.', make: '만들기 시작', finish: '완성', cancel: '취소', past: '지난 주문', clear: '지난 주문 지우기', someone: '이름 없음', p_done: '완성', p_cancelled: '취소됨',
      elsewhere: '주문은 다른 기기에서 받고 있어요. 이 기기의 "메뉴"에서 주문하면 그쪽으로 가요.', takeBack: '이 기기에서 받기', take: '코드로 이어받기', takeHow: '지금 주문을 받는 기기의 "다른 기기에서 받기"에 나오는 바 코드를 적으세요.', codeWord: '바 코드', codeBad: '바 코드는 영어 소문자와 숫자 8자예요.', moveHow: '주문을 받을 기기(태블릿)의 카메라로 찍으세요. 그러면 그 기기에서만 주문을 받고, 인쇄한 주문 QR은 그대로 쓸 수 있어요.', sendLink: '링크로 보내기', move: '다른 기기에서 받기', moved: '링크를 복사했어요. 주문을 받을 기기에서 여세요.',
      menu: '메뉴', bartender: '바텐더', qr: 'QR', tagQ: '손님에게 이 화면을 보여 주거나 인쇄해서 바에 두세요.', scan: '카메라로 찍고 주문하세요', print: '인쇄하기', scanW: '카메라로 찍으면 와이파이에 연결돼요', wifi: '우리 집 와이파이', wifiAdd: '와이파이 QR 추가', wifiEdit: '와이파이 바꾸기', wifiName: '와이파이 이름', wifiPass: '비밀번호 (없으면 비워 두세요)', wifiNote: '이 기기에만 저장되고 인터넷에는 올라가지 않아요. 대문자와 소문자를 그대로 적어 주세요.', wifiShort: '와이파이 비밀번호는 8자 이상이에요.', wifiDrop: '와이파이 QR 지우기', save: '저장', close: '닫기', tagM: '집에서 즐기는 한 잔. 골라서 말씀해 주세요.', tagB: '재료를 준비하고, 끝낸 단계는 눌러서 표시하세요.',
      soon: '준비 중이에요.', alcohol: '알코올', nonalcoholic: '무알콜', caffeine: '카페인', dairy: '유제품', prep: '재료', glass: '잔', less: '한 잔 줄이기', more: '한 잔 늘리기',
      steps: '만드는 순서 (한 잔씩)', reset: '처음부터', card: '레시피 카드 사진', lang: 'EN' },
    en: { orders: 'Orders', story: 'Stories to tell guests', led: 'LED on', music: 'Music', musicOn: 'Music on', musicOff: 'Music off', mYt: 'YouTube', mBand: 'Built-in lounge', mVol: 'Volume', mGo: 'Find', mLink: 'Search songs, artists, or paste a YouTube link', mNotLink: 'Only YouTube and YouTube Music links work.', mSkip: 'Next', mFold: 'Fold', mOpen: 'Unfold', mSongs: 'Songs', mLists: 'Playlists', mBusy: 'Searching…', mNone: 'Nothing found.', mQuota: 'The daily search limit is used up. It works again tomorrow; until then, paste a YouTube link.', mBadKey: 'That YouTube search key does not work.', mNet: 'Could not search. Check the internet connection.', mKey: 'Searching needs a YouTube API key. Enter the one from the karaoke page once and it is kept on this device.', mKeyIn: 'YouTube API key', mOutside: 'Search on YouTube without a key (then copy a link back here)', mBadList: 'That playlist cannot play here. Check that it is public or unlisted. Playing the default instead.', mNoYt: 'YouTube will not play, so the built-in lounge music is on.', install: 'Install as an app', iosG: 'Tap Share in Safari, then "Add to Home Screen".', ios: 'Tap Share in Safari, then "Add to Home Screen". After that, start taking orders in the app and show the guest QR from the app too.', other: 'Open the browser menu and choose "Install app" or "Add to Home screen".', splitNone: 'When an order comes in, how to make it shows here.', todo: 'To make now', all: 'All recipes', madeit: 'ready', tagO: 'Keep this screen open and guest orders arrive here.', tagG: 'Add what you would like and send your order.',
      add: 'Add', addA: '', view: 'View order', yours: 'Your order', name: 'Name', note: 'Requests (optional)', notePh: 'e.g. less sweet', send: 'Send order', sending: 'Sending…', back: 'Keep browsing',
      sent: 'Your order is in.', failed: 'The bartender did not get it. Try again, or just tell your host.',
      hint: 'To order, scan the QR code at the bar. If you are the bartender, start taking orders under "Orders" above.', hintG: 'To order, scan the QR code at the bar again.', gblocked: 'Could not connect. Switch between Wi-Fi and mobile data, or tell your host.', gwait: 'Connecting to the bar…', gready: 'Taking orders now.', gclosed: 'The bartender\'s screen is off. Order anyway and it will arrive when it is back on.',
      my: 'My orders', rec: 'Recommend', recMe: 'me', recTold: 'Recommended. Other guests see it on their menus, with your name if you gave one when ordering.', fav: 'My usuals', favTip: 'Tap ♡ next to a drink to keep it at the top as one of your usuals.', forget: 'Remove', forgetAsk: 'This only removes it from your list. The order is not cancelled; once it is being made, ask the bartender. Remove it?', bell: 'Notify me when it is ready, even with the screen off', cancelIt: 'Cancel order', cancelAsk: 'Cancel this order?', s_asking: 'Asking to cancel…', late: 'Too late to cancel: it is already being made.', newOrder: 'New order', p_guest: 'Cancelled by guest', s_sent: 'Sent, waiting for the bartender', s_new: 'Received', s_making: 'Being made', s_done: 'Ready! Come and get it', s_cancelled: 'Cancelled',
      start: 'Start taking orders', stop: 'Stop taking orders', off: 'Not taking orders.', wait: 'Connecting…', ready: 'Taking orders. Keep this screen open.', busy: 'Another screen is already taking orders. Close it and this one will connect.',
      none: 'No orders yet.', make: 'Start making', finish: 'Done', cancel: 'Cancel', past: 'Past orders', clear: 'Clear past orders', someone: 'No name', p_done: 'Done', p_cancelled: 'Cancelled',
      elsewhere: 'Another device is taking the orders. What you order under "Menu" here goes there.', takeBack: 'Take orders here', take: 'Take over with a code', takeHow: 'Type the bar code shown under "Take orders on another device" on the device taking orders now.', codeWord: 'Bar code', codeBad: 'The bar code is 8 lowercase letters and digits.', moveHow: 'Scan this with the camera of the device that should take orders (the tablet). Only that one will receive, and printed order QRs keep working.', sendLink: 'Send as a link', move: 'Take orders on another device', moved: 'Link copied. Open it on the device that will take orders.',
      menu: 'Menu', bartender: 'Bartender', qr: 'QR', tagQ: 'Show this screen to guests, or print it for the bar.', scan: 'Scan with your camera to order', print: 'Print', scanW: 'Scan with your camera to join the Wi-Fi', wifi: 'Home Wi-Fi', wifiAdd: 'Add Wi-Fi QR', wifiEdit: 'Change Wi-Fi', wifiName: 'Network name', wifiPass: 'Password (leave empty if none)', wifiNote: 'Saved on this device only, never uploaded. Upper and lower case matter.', wifiShort: 'Wi-Fi passwords have at least 8 characters.', wifiDrop: 'Remove Wi-Fi QR', save: 'Save', close: 'Close', tagM: 'Drinks at home. Pick one and tell your host.', tagB: 'Gather the ingredients, then tap each step as you finish it.',
      soon: 'Coming soon.', alcohol: 'Alcohol', nonalcoholic: 'Alcohol-free', caffeine: 'Caffeine', dairy: 'Dairy', prep: 'Ingredients', glass: 'glass', less: 'One glass fewer', more: 'One glass more',
      steps: 'Steps (one glass at a time)', reset: 'Start over', card: 'Photo of the recipe card', lang: '한국어' }
  };
  function t(k) { return T[lang][k]; }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    for (var i = 3; i < arguments.length; i++) if (arguments[i]) e.appendChild(arguments[i]);
    return e;
  }
  function amount(n, unit) {
    if (unit === 'top') return lang === 'ko' ? '적당량' : 'to top';
    if (unit === 'oz') {
      var w = Math.floor(n + 0.01), f = { 0: '', 25: '¼', 33: '⅓', 50: '½', 67: '⅔', 75: '¾' }[Math.round(Math.max(n - w, 0) * 100)];
      return (f == null ? Math.round(n * 100) / 100 : (w || !f ? w : '') + f) + ' oz';
    }
    if (unit === 'ml' || unit === 'g') return n + ' ' + unit;
    if (lang === 'ko') return n + ({ scoop: '스쿱', shot: '샷', cube: '개', dash: '대시', tsp: '작은술', tbsp: '큰술', pinch: '꼬집', piece: '조각', leaf: '장', count: '개' }[unit] || ' ' + unit);
    if (unit === 'count') return String(n);
    if (unit === 'leaf') return n + (n > 1 ? ' leaves' : ' leaf');
    return n + ' ' + unit + (n > 1 && unit !== 'tsp' && unit !== 'tbsp' ? (unit === 'dash' || unit === 'pinch' ? 'es' : 's') : '');
  }
  function picture(d) {
    if (!d.img) return el('div', 'b-pic b-nopic', d[lang].charAt(0));
    var i = el('img', 'b-pic');
    i.src = 'img/' + d.img + '?v=2'; i.loading = 'lazy'; i.alt = ''; i.width = 600; i.height = 800;
    return i;
  }
  function points(d, key) {
    if (!d[key || 'points']) return null;
    var ul = el('ul', 'b-points');
    d[key || 'points'][lang].forEach(function (p) { ul.appendChild(el('li', '', p)); });
    return ul;
  }
  function names(d, tag) {
    return el('div', 'b-names', null, el(tag, '', d[lang]), el('p', 'b-alt', d[lang === 'ko' ? 'en' : 'ko']));
  }
  /* categories that have drinks first, empty ones last */
  function cats() {
    var full = [], empty = [];
    D.cats.forEach(function (c) {
      var ds = D.drinks.filter(function (d) { return d.cat === c.id; });
      (ds.length ? full : empty).push({ c: c, ds: ds });
    });
    return full.concat(empty);
  }

  /* ---- usual drinks, kept on this phone ---- */
  var favs = [];
  try { favs = JSON.parse(localStorage.getItem('ohbar-favs')) || []; } catch (e) { /* storage off */ }
  if (!Array.isArray(favs)) favs = [];
  function star(d) {
    var on = favs.indexOf(d.id) >= 0, b = button('b-star', on ? '♥' : '♡', function () {
      var top = b.getBoundingClientRect().top;
      favs = on ? favs.filter(function (i) { return i !== d.id; }) : favs.concat(d.id);
      try { localStorage.setItem('ohbar-favs', JSON.stringify(favs)); } catch (e) { /* storage off */ }
      view.dataset.now = ''; draw(false);
      var again = view.querySelector('.b-star[data-id="' + d.id + '"]');
      again.focus({ preventScroll: true });
      window.scrollBy(0, again.getBoundingClientRect().top - top);      /* the list above grew or shrank: stay put */
    });
    b.dataset.id = d.id;
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.setAttribute('aria-label', d[lang] + ' ' + t('fav'));
    return b;
  }
  /* recommendations, seen by everyone who has the menu open */
  var recs = window.OHORDER.recs, recFills = [], told = false;
  function recommend(d) {
    var row = el('div', 'b-rec'), b = button('', '', function () {
      recs.toggle(d.id);
      if (!recs.mine(d.id) || told) return;
      told = true;
      toast.textContent = t('recTold'); toast.className = 'b-toast b-good'; toast.hidden = false; clearTimeout(toastOff);
      toastOff = setTimeout(function () { toast.hidden = true; }, 5000);
    }), who = el('span');
    row.appendChild(b); row.appendChild(who);
    function fill() {
      var on = recs.mine(d.id), others = recs.names(d.id), n = others.length + (on ? 1 : 0);
      row.hidden = !recs.on();
      b.textContent = (on ? '★ ' : '☆ ') + t('rec') + (n ? ' ' + n : '');
      b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.setAttribute('aria-label', d[lang] + ' ' + t('rec') + (n ? ' ' + n : ''));
      var named = others.filter(Boolean), show = (on ? [t('recMe')] : []).concat(named.slice(0, 3)), rest = n - show.length;
      who.textContent = !show.length ? '' : show.join(', ') + (rest > 0 ? (lang === 'ko' ? ' 외 ' + rest + '명' : ' +' + rest) : '');
    }
    fill(); recFills.push(fill);
    return row;
  }
  recs.change = function () { recFills.forEach(function (f) { f(); }); };
  function usual() {
    var ds = favs.map(drink).filter(Boolean);
    if (!ds.length) { view.appendChild(el('p', 'b-favtip', t('favTip'))); return; }
    var ul = el('ul', 'b-usual');
    ds.forEach(function (d) { ul.appendChild(el('li', '', null, picture(d), el('b', '', d[lang]), ordering() ? counter(d) : null)); });
    view.appendChild(el('section', '', null, el('h2', '', t('fav')), ul));
  }
  /* guests who scanned the QR, or the bar's own device while it takes orders */
  function ordering() { return room || (!guest && host.on); }
  function menu() {
    if (!ordering()) view.appendChild(el('p', 'b-hint', t(guest ? 'hintG' : 'hint')));
    fills = []; recFills = [];
    usual();
    cats().forEach(function (g) {
      var s = el('section', 'b-cat', null, el('h2', '', g.c[lang]));
      s.style.setProperty('--n', g.ds.length || 1);       /* wide screens share a row by this */
      if (!g.ds.length) s.appendChild(el('p', 'b-soon', t('soon')));
      var grid = el('div', 'b-grid');
      g.ds.forEach(function (d) {
        var a = el('article', 'b-drink', null, picture(d), el('div', 'b-title', null, names(d, 'h3'), star(d)), el('p', 'b-desc', d.desc[lang]), points(d));
        if (d.has && d.has.length) a.appendChild(el('p', 'b-has', d.has.map(t).join(' · ')));
        a.appendChild(recommend(d));
        if (ordering()) a.appendChild(counter(d));
        grid.appendChild(a);
      });
      if (g.ds.length) s.appendChild(grid);
      view.appendChild(s);
    });
  }

  /* what was unfolded stays so when a new order redraws the screen */
  var unfolded = {};
  function fold(key, cls, title, inside) {
    var x = el('details', cls, null, el('summary', '', title), inside);
    x.open = !!unfolded[key];
    x.addEventListener('toggle', function () { if (x.isConnected) unfolded[key] = x.open; });
    return x;
  }
  function recipe(d) {
    var n = glasses[d.id] || 1, marks = done[d.id] || (done[d.id] = {});
    var a = el('article', 'b-recipe'); a.id = d.id;

    var count = el('output', '', '');
    var less = el('button', '', '−'), more = el('button', '', '+');
    less.type = more.type = 'button';
    less.setAttribute('aria-label', t('less')); more.setAttribute('aria-label', t('more'));
    var list = el('ul', 'b-ing');
    function fill() {
      glasses[d.id] = n;
      count.textContent = lang === 'ko' ? n + t('glass') : n + ' ' + t('glass') + (n > 1 ? 'es' : '');
      less.disabled = n <= 1; more.disabled = n >= 99;
      list.textContent = '';
      d.steps.forEach(function (s) {
        (s.items || []).forEach(function (i) {
          list.appendChild(el('li', '', null, el('span', '', i[lang === 'ko' ? 1 : 0]), el('b', '', amount(i[2] * n, i[3]))));
        });
      });
    }
    less.onclick = function () { n--; fill(); };
    more.onclick = function () { n++; fill(); };
    fill();

    var ol = el('ol', 'b-steps');
    d.steps.forEach(function (s, k) {
      var b = el('button', '', null, el('span', 'b-num', k + 1), el('span', 'b-do', s[lang]));
      if (s.items) {
        b.lastChild.appendChild(el('span', 'b-amt', s.items.map(function (i) {
          return i[lang === 'ko' ? 1 : 0] + ' ' + amount(i[2], i[3]);
        }).join(', ')));
      }
      b.type = 'button';
      b.setAttribute('aria-pressed', marks[k] ? 'true' : 'false');
      b.onclick = function () {
        marks[k] = !marks[k];
        b.setAttribute('aria-pressed', marks[k] ? 'true' : 'false');
      };
      ol.appendChild(el('li', '', null, b));
    });
    var reset = el('button', 'b-reset', t('reset'));
    reset.type = 'button';
    reset.onclick = function () {
      Object.keys(marks).forEach(function (k) { delete marks[k]; });
      ol.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', 'false'); });
    };

    a.appendChild(el('div', 'b-head', null, picture(d), names(d, 'h2')));
    if (d.points) a.appendChild(points(d));
    if (d.story) a.appendChild(fold(d.id + ' story', 'b-story', t('story'), points(d, 'story')));
    a.appendChild(el('div', 'b-row', null, el('h3', '', t('prep')), el('div', 'b-count', null, less, count, more)));
    a.appendChild(list);
    a.appendChild(el('div', 'b-row', null, el('h3', '', t('steps')), reset));
    a.appendChild(ol);
    if (d.card) {
      var img = el('img');
      img.src = 'img/' + d.card; img.loading = 'lazy'; img.width = 1400; img.height = 900;
      img.alt = d.en + ' recipe card';
      a.appendChild(fold(d.id + ' card', 'b-card', t('card'), img));
    }
    return a;
  }

  function todoList(box, q) {
    box.appendChild(el('h2', 'b-now', t('todo') + ' · ' + glassesText(q.reduce(function (n, x) { return n + x.n; }, 0))));
    var todo = el('div', 'b-many');
    box.appendChild(todo);
    q.forEach(function (x) {
      var d = drink(x.id); if (!d) return;
      glasses[d.id] = x.n;
      var a = recipe(d), who = el('ul', 'b-who');
      x.who.forEach(function (w) {
        who.appendChild(el('li', '', null, el('b', '', (w.o.name || t('someone')) + ' · ' + glassesText(w.n)), w.o.note ? el('span', '', w.o.note) : null));
      });
      a.insertBefore(who, a.children[1]);
      a.appendChild(button('b-solid', d[lang] + ' ' + glassesText(x.n) + ' ' + t('madeit'), function () {
        delete glasses[d.id]; delete done[d.id];
        host.made(d.id, x.who.map(function (w) { return w.o.id; }));
      }));
      todo.appendChild(a);
    });
  }

  function bartender() {
    var nav = el('nav', 'b-jump');
    nav.setAttribute('aria-label', t('bartender'));
    var q = host.queue(), queued = {}, all = view;
    q.forEach(function (x) { queued[x.id] = 1; });
    if (q.length) {                        /* ordered drinks first, already scaled */
      todoList(view, q);
      all = el('details', 'b-all', null, el('summary', '', t('all')));
      all.open = allOpen;
      all.addEventListener('toggle', function () { if (all.isConnected) allOpen = all.open; });
      view.appendChild(all);
    }
    all.appendChild(nav);
    var many = el('div', 'b-many');
    all.appendChild(many);
    cats().forEach(function (g) {
      g.ds.forEach(function (d) {
        if (queued[d.id]) return;
        var l = el('a', '', d[lang]); l.href = '#' + d.id; nav.appendChild(l);
        many.appendChild(recipe(d));
      });
    });
  }

  /* ---- ordering, guest side ---- */
  function button(cls, text, fn) { var b = el('button', cls, text); b.type = 'button'; b.onclick = fn; return b; }
  function drink(id) { return D.drinks.filter(function (d) { return d.id === id; })[0]; }
  function total() { return Object.keys(cart).reduce(function (n, k) { return n + cart[k]; }, 0); }
  function glassesText(n) { return lang === 'ko' ? n + t('glass') : n + ' ' + t('glass') + (n > 1 ? 'es' : ''); }
  function list(items) {
    return items.map(function (i) { var d = drink(i[0]); return (d ? d[lang] : i[0]) + ' × ' + i[1]; }).join(', ');
  }
  function counter(d, after) {
    var box = el('div', 'b-add');
    function put(n, focus) {
      if (n > 0) cart[d.id] = Math.min(n, 20); else delete cart[d.id];
      fills.forEach(function (f) { f(); }); if (after) fill();
      bar(); if (after) after();
      if (focus && box.isConnected) box.lastChild.focus();
    }
    function fill() {
      var n = cart[d.id] || 0;
      box.textContent = '';
      if (!n) { box.appendChild(button('b-first', t('add'), function () { put(1, true); })); box.lastChild.setAttribute('aria-label', (d[lang] + ' ' + t('add') + ' ' + t('addA')).trim()); return; }
      var l = button('', '−', function () { put(n - 1, true); }), m = button('', '+', function () { put(n + 1, true); });
      l.setAttribute('aria-label', d[lang] + ' ' + t('less')); m.setAttribute('aria-label', d[lang] + ' ' + t('more'));
      box.appendChild(l); box.appendChild(el('output', '', n)); box.appendChild(m);
    }
    fill();
    if (!after) fills.push(fill);             /* the same drink can show twice on the menu */
    return box;
  }
  var cartbar = document.getElementById('cartbar'), sheet = document.getElementById('sheet');
  function bar() {
    var n = total();
    cartbar.hidden = !n; cartbar.textContent = '';
    document.body.classList.toggle('has-cart', !!n);
    if (n) cartbar.appendChild(button('b-solid', t('view') + ' · ' + glassesText(n), openSheet));
  }
  function openSheet() {
    sheet.textContent = '';
    var form = el('form'), rows = el('ul', 'b-ing');
    function fill() {
      if (!total()) { sheet.close(); return; }
      rows.textContent = '';
      D.drinks.forEach(function (d) { if (cart[d.id]) rows.appendChild(el('li', '', null, el('span', '', d[lang]), counter(d, fill))); });
    }
    fill();
    function field(key, max) {
      var i = el('input'); i.type = 'text'; i.maxLength = max; i.id = 'f-' + key; i.autocomplete = key === 'name' ? 'given-name' : 'off';
      var l = el('label', '', t(key)); l.htmlFor = i.id;
      form.appendChild(l); form.appendChild(i);
      return i;
    }
    form.appendChild(el('h2', '', t('yours'))); form.appendChild(rows);
    var name = field('name', 30), note = field('note', 120), msg = el('p', 'b-msg'), go = el('button', 'b-solid', t('send'));
    name.required = true; note.placeholder = t('notePh'); msg.setAttribute('role', 'alert');
    try { name.value = localStorage.getItem('ohbar-name') || ''; } catch (e) { /* storage off */ }
    go.type = 'submit';
    form.appendChild(msg); form.appendChild(go);
    form.appendChild(button('b-plain', t('back'), function () { sheet.close(); }));
    form.onsubmit = function (e) {
      e.preventDefault();
      if (sending || !name.value.trim()) return;
      sending = true; go.disabled = true; go.textContent = t('sending'); msg.textContent = '';
      try { localStorage.setItem('ohbar-name', name.value.trim()); } catch (x) { /* storage off */ }
      var items = Object.keys(cart).map(function (k) { return [k, cart[k]]; });
      form.inert = true;
      me.send(items, name.value.trim(), note.value.trim(), function (ok) {
        sending = false; form.inert = false; go.disabled = false; go.textContent = t('send');
        if (!ok) { msg.textContent = t('failed'); return; }
        cart = {}; recs.rename(); sheet.close(); bar();
        if (!room) { location.hash = 'orders'; return; }
        view.dataset.now = ''; draw(false); window.scrollTo(0, 0);
      });
    };
    sheet.appendChild(form);
    if (!sheet.open) sheet.showModal();
  }
  sheet.addEventListener('cancel', function (e) { if (sending) e.preventDefault(); });
  sheet.addEventListener('close', function () { if (ordering()) { view.dataset.now = ''; draw(false); } });
  function why(x) { return x.why && x.why !== 'peer-unavailable' && x.why !== 'unavailable-id' ? ' (' + x.why + ')' : ''; }
  function guestStatus() {
    var live = document.getElementById('live'), box = document.getElementById('mine');
    live.textContent = t('g' + me.state) + why(me); live.dataset.s = me.state;
    box.textContent = '';
    if (!me.orders.length) return;
    var ul = el('ul', 'b-mine');
    me.orders.slice().reverse().forEach(function (o) {
      var li = el('li', '', null, el('b', '', t(o.cancel ? 's_asking' : 's_' + o.status)), el('span', '', list(o.items)));
      li.dataset.s = o.status;
      var can = !o.cancel && (o.status === 'sent' || o.status === 'new');
      var x = can ? button('b-plain', t('cancelIt'), function () { if (window.confirm(t('cancelAsk'))) me.cancel(o.id); }) : button('b-plain', t('forget'), function () {
        if (o.status !== 'done' && o.status !== 'cancelled' && !window.confirm(t('forgetAsk'))) return;
        me.forget(o.id);
      });
      x.setAttribute('aria-label', list(o.items) + ' ' + t(can ? 'cancelIt' : 'forget'));
      li.appendChild(x);
      if (o.late && o.status !== 'cancelled') li.appendChild(el('span', 'b-late', t('late')));
      ul.appendChild(li);
    });
    var past = me.orders.filter(function (o) { return o.status === 'done' || o.status === 'cancelled'; }).length;
    var waiting = me.orders.some(function (o) { return o.status !== 'done' && o.status !== 'cancelled'; });
    var bell = waiting && window.Notification && navigator.serviceWorker && Notification.permission === 'default' ?
      button('b-plain b-bell', t('bell'), function () { Promise.resolve(Notification.requestPermission()).then(guestStatus, guestStatus); }) : null;
    box.appendChild(el('section', '', null, el('h2', '', t('my')), ul, bell,
      past > 1 ? button('b-plain', t('clear'), function () { me.forget(); }) : null));
  }

  /* ---- ordering, bartender side ---- */
  var audio = null;
  function wakeAudio() {
    var A = window.AudioContext || window.webkitAudioContext;
    if (!A || !(host.on || room)) return;
    if (!audio) audio = new A();
    if (audio.state === 'suspended') audio.resume();
  }
  document.addEventListener('click', wakeAudio);
  function chime() {
    if (!audio) return;
    [[880, 0], [1175, 0.18]].forEach(function (n) {
      var o = audio.createOscillator(), g = audio.createGain(), at = audio.currentTime + n[1];
      o.frequency.value = n[0]; g.gain.setValueAtTime(0.3, at); g.gain.exponentialRampToValueAtTime(0.001, at + 0.5);
      o.connect(g); g.connect(audio.destination); o.start(at); o.stop(at + 0.5);
    });
  };
  host.fresh = function () {
    if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
    chime();
    var o = host.orders[host.orders.length - 1];
    if (!sign || !o) return;
    toast.textContent = t('newOrder') + ' · ' + (o.name || t('someone')) + ' · ' + list(o.items);
    toast.className = 'b-toast b-good'; toast.hidden = false; clearTimeout(toastOff);
    toastOff = setTimeout(function () { toast.hidden = true; }, 12000);
  };
  /* the bartender may be reaching for the bottle: say it on whatever screen is open */
  var toast = document.getElementById('toast'), toastOff = 0;
  host.cancelled = function (o) {
    toast.textContent = (o.name || t('someone')) + ' · ' + list(o.items) + ' · ' + t('p_guest');
    toast.className = 'b-toast'; toast.hidden = false; clearTimeout(toastOff);
    toastOff = setTimeout(function () { toast.hidden = true; }, 12000);
    if (navigator.vibrate) navigator.vibrate(300);
  };
  /* a guest's drink is ready. A page may only vibrate while it is on screen; with the
     screen off a notification does it, and otherwise it buzzes when the page is opened */
  var BUZZ = [500, 150, 500, 150, 800], owed = false;
  function buzz() { owed = false; if (navigator.vibrate) navigator.vibrate(BUZZ); chime(); }
  me.done = function (l) {
    if (!room) return;
    var what = l.map(function (o) { return list(o.items); }).join(', ');
    toast.textContent = t('s_done') + ' · ' + what;
    toast.className = 'b-toast b-good'; toast.hidden = false; clearTimeout(toastOff);
    toastOff = setTimeout(function () { toast.hidden = true; }, 60000);
    if (document.visibilityState === 'visible') { buzz(); return; }
    owed = true;
    if (window.Notification && Notification.permission === 'granted' && navigator.serviceWorker) {
      navigator.serviceWorker.ready.then(function (r) {
        return r.showNotification(t('s_done'), { body: what, icon: 'icon-192.png', tag: l[0].id, vibrate: BUZZ, data: location.href });
      }).catch(function () {});
    }
  };
  document.addEventListener('visibilitychange', function () { if (owed && document.visibilityState === 'visible') buzz(); });
  toast.onclick = function () {
    toast.hidden = true;
    if (sign) { goTo = 'orders'; signOff(); }
  };
  function ticket(o) {
    var time = new Date(o.at).toLocaleTimeString(lang === 'ko' ? 'ko-KR' : 'en-US', { hour: 'numeric', minute: '2-digit' });
    var a = el('article', 'b-ticket', null, el('div', 'b-row', null, el('h2', '', o.name || t('someone')), el('span', 'b-alt', time)));
    a.dataset.s = o.status;
    var ul = el('ul', 'b-ing');
    o.items.forEach(function (i) {
      var d = drink(i[0]); if (!d) return;
      var l = el('a', '', d[lang]); l.href = '#' + d.id;
      l.onclick = function (e) {              /* its recipe is on this same screen */
        var there = document.getElementById(d.id);
        if (there) { e.preventDefault(); there.scrollIntoView({ behavior: 'smooth' }); }
      };
      ul.appendChild(el('li', o.made && o.made[d.id] ? 'b-made' : '', null, l, el('b', '', glassesText(i[1]))));
    });
    a.appendChild(ul);
    if (o.note) a.appendChild(el('p', 'b-note', o.note));
    var next = o.status === 'new' ? ['make', 'making'] : ['finish', 'done'];
    a.appendChild(el('div', 'b-acts', null, button('b-solid', t(next[0]), function () { host.set(o.id, next[1]); }),
      button('b-plain', t('cancel'), function () { host.set(o.id, 'cancelled'); })));
    return a;
  }
  function hostLine() {
    var s = el('p', 'b-live', !host.on && host.moved ? t('elsewhere') : t(host.state) + (host.state === 'ready' ? '' : why(host)));
    s.dataset.s = host.state === 'ready' ? 'ready' : host.state === 'off' ? 'closed' : 'wait';
    return s;
  }
  /* hand the bar to another device: it scans this, and then only that one receives */
  function moveSheet() {
    var url = location.origin + location.pathname + '?host=' + host.code() + '#orders', code = el('div', 'b-code b-white');
    window.TVQR.renderSvg(code, url, { ecc: 'M', margin: 4 });
    var share = button('b-plain', t('sendLink'), function () {
      if (navigator.share) navigator.share({ title: 'Oh Bar', url: url }).catch(function () {});
      else if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { share.textContent = t('moved'); }, function () { window.prompt('', url); });
      else window.prompt('', url);
    });
    sheet.textContent = '';
    sheet.appendChild(el('form', '', null, el('h2', '', t('move')), el('p', 'b-alt', t('moveHow')), code,
      el('p', 'b-codeword', t('codeWord') + ' ' + host.code()), share, button('b-plain', t('close'), function () { sheet.close(); })));
    sheet.showModal();
  }
  function takeSheet() {
    var form = el('form'), i = el('input'), l = el('label', '', t('codeWord')), msg = el('p', 'b-msg'), go = el('button', 'b-solid', t('take'));
    i.id = 'take-code'; l.htmlFor = i.id; i.type = 'text'; i.maxLength = 12; i.autocomplete = 'off'; i.spellcheck = false; i.setAttribute('autocapitalize', 'none');
    msg.setAttribute('role', 'alert'); go.type = 'submit';
    [el('h2', '', t('take')), el('p', 'b-alt', t('takeHow')), l, i, msg, go, button('b-plain', t('close'), function () { sheet.close(); })].forEach(function (x) { form.appendChild(x); });
    form.onsubmit = function (e) {
      e.preventDefault();
      var c = i.value.trim().toLowerCase();
      if (!/^[a-z0-9]{8}$/.test(c)) { msg.textContent = t('codeBad'); return; }
      host.adopt(c); location.hash = 'orders'; location.reload();
    };
    sheet.textContent = ''; sheet.appendChild(form); sheet.showModal();
  }
  function orders() {
    var left = el('div', 'b-left'), right = el('div', 'b-right'), q = host.queue();
    var split = el('div', 'b-split', null, left, right);
    view.appendChild(split);
    left.appendChild(hostLine());
    if (!host.on) left.appendChild(button('b-solid', t(host.moved ? 'takeBack' : 'start'), function () {
      if (host.moved) { host.adopt(host.code()); location.reload(); return; }
      host.start(); wakeAudio();
    }));
    var open = host.orders.filter(function (o) { return o.status === 'new' || o.status === 'making'; });
    var past = host.orders.filter(function (o) { return o.status === 'done' || o.status === 'cancelled'; }).reverse();
    if (host.on && !open.length) left.appendChild(el('p', 'b-soon', t('none')));
    var grid = el('div', 'b-tickets');
    open.forEach(function (o) { grid.appendChild(ticket(o)); });
    left.appendChild(grid);
    if (past.length) {
      var ul = el('ul', 'b-past');
      past.forEach(function (o) { ul.appendChild(el('li', '', (o.name || t('someone')) + ' · ' + list(o.items) + ' · ' + t(o.byGuest ? 'p_guest' : 'p_' + o.status))); });
      left.appendChild(el('section', '', null, el('h2', '', t('past')), ul, button('b-plain', t('clear'), function () { host.clear(); })));
    }
    var foot = el('div', 'b-acts');
    if (host.on) foot.appendChild(button('b-plain', t('stop'), function () { host.stop(); }));
    foot.appendChild(button('b-plain', t('move'), moveSheet));
    foot.appendChild(button('b-plain', t('take'), takeSheet));
    left.appendChild(foot);
    if (q.length) todoList(right, q);
    else right.appendChild(el('p', 'b-soon', t('splitNone')));
  }
  function badge() {
    var n = guest ? 0 : host.waiting(), b = document.querySelector('[data-mode="orders"]');
    b.textContent = t('orders') + (n ? ' ' + n : '');
    b.classList.toggle('b-hot', n > 0);
    document.title = (n ? '(' + n + ') ' : '') + 'Oh Bar';
  }
  host.change = function () {
    if (guest) return;
    badge();
    if (!/^(orders|bartender|qr)/.test(view.dataset.now)) return;
    var halves = ['.b-left', '.b-right'], y = window.scrollY;
    var ys = halves.map(function (q) { var e = view.querySelector(q); return e ? e.scrollTop : 0; });
    view.dataset.now = ''; draw(false); window.scrollTo(0, y);
    halves.forEach(function (q, i) { var e = view.querySelector(q); if (e) e.scrollTop = ys[i]; });
  };
  me.change = function () { if (room) guestStatus(); };

  function qr() {
    /* showing the code means this device is the bar, so take orders right away */
    if (!host.on && !host.moved) setTimeout(function () { if (!host.on) host.start(); }, 0);
    view.appendChild(hostLine());
    var url = location.origin + location.pathname.replace(/index\.html$/, '') + '?guest=' + host.code();
    var link = el('a', '', url.replace(/^https?:\/\//, '').replace(/\?.*/, '')); link.href = url;
    var wifi = getWifi(), cards = el('div', 'b-qrs', null, qrCard('Oh Bar', url, 'scan', link));
    if (wifi) cards.appendChild(qrCard('Wi-Fi', wifiText(wifi), 'scanW', el('span', '', wifi.name)));
    view.appendChild(cards);
    view.appendChild(el('div', 'b-acts b-print', null, button('b-solid', t('print'), function () { window.print(); }),
      button('b-plain', t(wifi ? 'wifiEdit' : 'wifiAdd'), wifiSheet)));
  }
  function qrCard(title, text, say, foot) {
    var code = el('div', 'b-code');
    window.TVQR.renderSvg(code, text, { ecc: 'M', margin: 4 });
    var svg = code.querySelector('svg');
    if (svg) svg.setAttribute('aria-label', t(say));
    var name = el('p', 'b-qrname', title);
    if (title === 'Oh Bar') { var flat = el('img'); flat.src = 'logo.svg'; flat.alt = title; name.textContent = ''; name.appendChild(flat); }
    return el('div', 'b-qr', null, name, code, el('p', 'b-scan', T.ko[say]), el('p', 'b-scan2', T.en[say]), foot);
  }

  /* The home Wi-Fi is typed in on the bar's device and stays there: this site is public,
     so the password must never be written into these files. */
  function getWifi() {
    try { var w = JSON.parse(localStorage.getItem('ohbar-wifi')); return w && w.name ? w : null; } catch (e) { return null; }
  }
  function wifiText(w) {
    function q(v) { return v.replace(/([\\;,:"])/g, '\\$1'); }
    return 'WIFI:T:' + (w.pass ? 'WPA;S:' + q(w.name) + ';P:' + q(w.pass) : 'nopass;S:' + q(w.name)) + ';;';
  }
  function wifiSheet() {
    var w = getWifi() || { name: '', pass: '' }, form = el('form');
    function field(key, value, max) {
      var i = el('input'); i.type = 'text'; i.id = 'w-' + key; i.value = value; i.maxLength = max;
      i.autocomplete = 'off'; i.spellcheck = false; i.setAttribute('autocapitalize', 'none'); i.setAttribute('autocorrect', 'off');
      var l = el('label', '', t(key)); l.htmlFor = i.id;
      form.appendChild(l); form.appendChild(i);
      return i;
    }
    function store(v) {
      try { if (v) localStorage.setItem('ohbar-wifi', JSON.stringify(v)); else localStorage.removeItem('ohbar-wifi'); } catch (e) { /* storage off */ }
      sheet.close(); view.dataset.now = ''; draw(false);
    }
    form.appendChild(el('h2', '', t('wifi')));
    form.appendChild(el('p', 'b-alt', t('wifiNote')));
    var name = field('wifiName', w.name, 32), pass = field('wifiPass', w.pass, 63), msg = el('p', 'b-msg');
    name.required = true; msg.setAttribute('role', 'alert'); form.appendChild(msg);
    var go = el('button', 'b-solid', t('save')); go.type = 'submit'; form.appendChild(go);
    if (w.name) form.appendChild(button('b-plain', t('wifiDrop'), function () { store(null); }));
    form.appendChild(button('b-plain', t('close'), function () { sheet.close(); }));
    form.onsubmit = function (e) {
      e.preventDefault();
      if (!name.value) return;
      if (pass.value && pass.value.length < 8) { msg.textContent = t('wifiShort'); return; }
      store({ name: name.value, pass: pass.value });
    };
    sheet.textContent = ''; sheet.appendChild(form); sheet.showModal();
  }

  function draw(scroll) {
    var id = location.hash.slice(1);
    if (guest) id = 'menu';
    var isDrink = D.drinks.some(function (d) { return d.id === id; });
    var mode = isDrink || id === 'bartender' ? 'bartender' : id === 'qr' || id === 'orders' ? id : 'menu';
    /* resized half way through switching on, the sign can lose a letter: then it is simply on */
    if (document.body.dataset.screen && document.body.dataset.screen !== mode) document.querySelector('.b-logo').classList.add('lit');
    document.documentElement.lang = lang; document.body.dataset.screen = mode;
    document.getElementById('tagline').textContent = t(room && mode === 'menu' ? 'tagG' : { menu: 'tagM', bartender: 'tagB', orders: 'tagO', qr: 'tagQ' }[mode]);
    var lb = document.getElementById('lang'); lb.textContent = t('lang'); lb.lang = lang === 'ko' ? 'en' : 'ko';
    document.querySelectorAll('#mode [data-mode]').forEach(function (b) {
      b.textContent = t(b.dataset.mode);
      b.setAttribute('aria-pressed', b.dataset.mode === mode ? 'true' : 'false');
    });
    if (view.dataset.now !== mode + lang) {
      view.dataset.now = mode + lang;
      view.textContent = '';
      ({ menu: menu, bartender: bartender, orders: orders, qr: qr })[mode]();
    }
    /* the bar's screens keep everything in one line with the small sign; the menu has the corner for the language */
    var home = document.getElementById(mode === 'menu' ? 'top' : 'tools'), lb2 = document.getElementById('lang');
    if (lb2.parentNode !== home) home.appendChild(lb2);
    badge(); installText();
    document.getElementById('live').hidden = document.getElementById('mine').hidden = mode !== 'menu';
    if (room) guestStatus();
    if (room || mode === 'menu') bar(); else cartbar.hidden = true;
    if (scroll && isDrink) {
      var target = document.getElementById(id), box = target.closest('details');
      if (box) box.open = true;
      target.scrollIntoView();
    }
  }
  /* the two halves of the orders screen fill exactly what is left under the top line, which takes
     two rows on a narrow tablet; an unfolded music box is left out and scrolls away */
  function fit() {
    var s = view.querySelector('.b-split'), y = s ? Math.round(s.getBoundingClientRect().top + window.scrollY) : 0;
    if (y && y < 200) document.body.style.setProperty('--above', y + 'px'); else document.body.style.removeProperty('--above');
  }
  if (window.ResizeObserver) new ResizeObserver(fit).observe(document.querySelector('main'));
  document.querySelectorAll('#mode [data-mode]').forEach(function (b) {
    b.onclick = function () { location.hash = b.dataset.mode; };
  });
  document.getElementById('lang').onclick = function () {
    lang = lang === 'ko' ? 'en' : 'ko';
    try { localStorage.setItem('ohbar-lang', lang); } catch (e) { /* storage off */ }
    draw(false);
  };
  window.addEventListener('hashchange', function () { draw(true); });
  /* ---- music: its own button, and with the LED sign ---- */
  var sign = null, tune = window.OHMUSIC(document.getElementById('musicbox'), t, musicShow), withSign = false, mb = document.getElementById('music');
  function musicShow() {
    if (!tune) return;
    mb.setAttribute('aria-pressed', tune.on() ? 'true' : 'false');
    mb.setAttribute('aria-label', t(tune.on() ? 'musicOff' : 'musicOn'));
    if (sign && sign.contentDocument && sign.contentDocument.body) sign.contentDocument.body.classList.toggle('tv', tune.video());      /* room for the player */
  }
  function quiet(v) { try { if (v == null) return localStorage.getItem('ohbar-quiet') === '1'; localStorage.setItem('ohbar-quiet', v ? '1' : '0'); } catch (e) { return false; } }
  mb.onclick = function () {
    withSign = false;
    if (tune.on()) { quiet(true); tune.stop(); } else { quiet(false); tune.play(); }
  };

  /* ---- the LED sign, over this page: full screen at once (only a tap may ask for that, and it
     would be lost on the way to another page), while orders keep coming in underneath ---- */
  var goTo = '';
  function signOff(popped) {
    if (!sign) return;
    sign.remove(); sign = null; document.body.classList.remove('b-signed');
    if (withSign) { withSign = false; tune.stop(); }
    if (document.fullscreenElement) document.exitFullscreen().catch(function () {});
    if (popped !== true && history.state && history.state.sign) history.back();
    else if (goTo) { location.hash = goTo; goTo = ''; }
  }
  document.getElementById('led').onclick = function (e) {
    if (e.ctrlKey || e.metaKey || e.shiftKey || sign) return;
    e.preventDefault();
    var root = document.documentElement, ask = root.requestFullscreen || root.webkitRequestFullscreen;
    /* the installed app is full screen already; asking again would only bring up the browser's notice */
    if (ask && !window.matchMedia('(display-mode: fullscreen)').matches) { var p = ask.call(root, { navigationUI: 'hide' }); if (p && p.catch) p.catch(function () {}); }
    sign = el('iframe', 'b-sign');
    sign.title = 'Oh Bar LED'; sign.allow = 'fullscreen; screen-wake-lock'; sign.src = 'led.html'; sign.onload = musicShow;
    document.body.appendChild(sign); document.body.classList.add('b-signed');
    history.pushState({ sign: 1 }, '');         /* so the back key puts the sign out */
    if (!tune.on() && !quiet()) { withSign = true; tune.play(); }
    sign.focus();
  };
  window.addEventListener('popstate', function () {
    if (sign) signOff(true);
    if (goTo) { var g = goTo; goTo = ''; setTimeout(function () { location.hash = g; }, 0); }
  });
  document.addEventListener('fullscreenchange', function () { if (!document.fullscreenElement) signOff(); });   /* the back key */
  window.addEventListener('message', function (e) { if (e.origin === location.origin && e.data === 'ohbar-sign-off') signOff(); });

  /* ---- install as an app ---- */
  var prompt = null, inst = document.getElementById('install');
  var isApp = window.matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || navigator.standalone === true;
  function installText() {
    inst.hidden = isApp;
    inst.firstChild.textContent = t('install');
    document.getElementById('led').textContent = t('led');
    mb.textContent = t('music'); tune.words(); musicShow();
    inst.lastChild.textContent = t(ios ? (guest ? 'iosG' : 'ios') : 'other');
  }
  inst.firstChild.onclick = function () {
    if (!prompt) { inst.lastChild.hidden = !inst.lastChild.hidden; return; }
    var p = prompt; prompt = null;
    p.prompt();
  };
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); prompt = e; inst.lastChild.hidden = true; });
  window.addEventListener('appinstalled', function () { isApp = true; installText(); });
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(function () {});

  draw(true);
  setTimeout(function () { document.querySelector('.b-logo').classList.add('lit'); }, 2200);
  try { localStorage.removeItem('ohbar-size'); } catch (e) { /* storage off */ }
  if (room) me.join(room); else if (!guest) window.OHORDER.resume();
})();
