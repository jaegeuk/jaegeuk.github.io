/* 예약 방법: how to book one place - the usual services of that country, what to say on the phone, and what to check.
   Services checked 2026-12-30 (Tock is gone: it became part of Resy). Links are web searches, so a changed site address does not break them. */
(function () {
  'use strict';
  var K = window.PlacesKit, el = K.el, btn = K.btn, link = K.link, dlg = null, now = null, ccs = {};
  var FORK = ['TheFork'], OT = ['OpenTable'];
  var HOW = {
    us: ['OpenTable', 'Resy'], ca: ['OpenTable', 'Resy'], gb: ['OpenTable', 'Resy'], ie: OT, au: OT, mx: OT, de: ['OpenTable', 'TheFork'],
    fr: FORK, it: FORK, es: FORK, pt: FORK, be: FORK, nl: FORK, ch: FORK, at: FORK, se: FORK,
    jp: ['Tabelog', 'TableCheck', 'OMAKASE'], kr: ['캐치테이블', '네이버 예약'], tw: ['inline', 'OpenRice'], hk: ['OpenRice', 'Chope'], mo: ['OpenRice'], sg: ['Chope'], th: ['Chope', 'OpenRice'], id: ['Chope']
  };
  var TIP = {
    jp: '라멘집이나 회전초밥처럼 예약을 안 받고 줄을 서는 곳도 많아요. 유명한 스시, 가이세키는 몇 주 전에 차기도 합니다. 일본어 전화만 받는 곳은 묵는 호텔 프런트에 부탁해 보세요.',
    kr: '한국 전화번호가 없으면 캐치테이블 국제판(CATCHTABLE)을 쓰세요. 이메일로 가입할 수 있어요.',
    us: '인기 있는 곳은 예약이 열리는 날 금방 차요. 앱에서 빈자리 알림을 켜 두면 취소 자리를 잡을 수 있습니다.'
  };
  var LANG = { us: 'en', gb: 'en', ca: 'en', au: 'en', ie: 'en', nz: 'en', sg: 'en', jp: 'ja', fr: 'fr', be: 'fr', it: 'it', es: 'es', mx: 'es', ar: 'es', cl: 'es', pe: 'es', co: 'es', de: 'de', at: 'de', tw: 'zh-TW', hk: 'zh-HK', mo: 'zh-HK', cn: 'zh-CN', kr: 'ko' };
  var SAY = {
    en: function (d, t, n, w) { return 'Hello, I would like to make a reservation for ' + n + (n === 1 ? ' person' : ' people') + ' on ' + d + ' at ' + t + '. The name is ' + w + '. Do you have a table available?'; },
    ja: function (d, t, n, w) { return 'こんにちは。' + d + 'の' + t + 'に、' + n + '名で予約をお願いしたいのですが、空いていますか？名前は' + w + 'です。'; },
    fr: function (d, t, n, w) { return 'Bonjour, je voudrais réserver une table pour ' + n + (n === 1 ? ' personne' : ' personnes') + ' le ' + d + ' à ' + t + ', au nom de ' + w + '. Avez-vous de la place ?'; },
    it: function (d, t, n, w) { return 'Buongiorno, vorrei prenotare un tavolo per ' + n + (n === 1 ? ' persona' : ' persone') + ' per ' + d + ' alle ' + t + ', a nome ' + w + '. Avete posto?'; },
    es: function (d, t, n, w) { return 'Hola, quisiera reservar una mesa para ' + n + (n === 1 ? ' persona' : ' personas') + ' el ' + d + ' a las ' + t + ', a nombre de ' + w + '. ¿Tienen mesa disponible?'; },
    de: function (d, t, n, w) { return 'Guten Tag, ich möchte am ' + d + ' um ' + t + ' einen Tisch für ' + n + (n === 1 ? ' Person' : ' Personen') + ' reservieren, auf den Namen ' + w + '. Haben Sie noch etwas frei?'; },
    'zh-TW': function (d, t, n, w) { return '您好，我想預約' + d + t + '，' + n + '位，姓名是' + w + '。請問還有位子嗎？'; },
    'zh-CN': function (d, t, n, w) { return '您好，我想预订' + d + t + '，' + n + '位，姓名是' + w + '。请问还有位子吗？'; },
    ko: function (d, t, n, w) { return '안녕하세요. ' + d + ' ' + t + '에 ' + n + '명 예약하고 싶은데 자리 있나요? 이름은 ' + w + '입니다.'; }
  };
  SAY['zh-HK'] = SAY['zh-TW'];
  var NAMES = { en: '영어', ja: '일본어', fr: '프랑스어', it: '이탈리아어', es: '스페인어', de: '독일어', 'zh-TW': '중국어', 'zh-HK': '중국어', 'zh-CN': '중국어', ko: '한국어' };

  function mem(k, v) { try { if (v == null) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
  function google(q) { return 'https://www.google.com/search?q=' + encodeURIComponent(q); }
  function country(p) {
    if (p.lat == null) return Promise.resolve('');
    var k = p.lat.toFixed(1) + ',' + p.lng.toFixed(1);
    if (ccs[k] != null) return Promise.resolve(ccs[k]);
    return fetch('https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=5&lat=' + p.lat.toFixed(3) + '&lon=' + p.lng.toFixed(3)).then(function (r) { if (!r.ok) throw r; return r.json(); }).then(function (d) {
      var a = d.address || {}, c = a.country_code || '', iso = a['ISO3166-2-lvl3'] || a['ISO3166-2-lvl4'] || '';
      if (c === 'cn' && /HK/.test(iso)) c = 'hk'; if (c === 'cn' && /MO$/.test(iso)) c = 'mo';
      return (ccs[k] = c);
    }).catch(function () { return ''; });
  }
  function field(label, type, value, on) {
    var l = el('label', '', label), i = el('input'); i.type = type; i.value = value; i.addEventListener('input', on); l.appendChild(i); l.input = i; return l;
  }
  function build() {
    dlg = el('dialog', 'p-dialog'); dlg.id = 'how-dlg'; dlg.setAttribute('aria-labelledby', 'how-title'); document.body.appendChild(dlg);
    dlg.addEventListener('close', function () { if (window.speechSynthesis) speechSynthesis.cancel(); });
  }

  // p: { name, kind, lat, lng, tel, web, map, city, date, time, code }; done(code): only where a booking can be ticked off
  function open(p, done) {
    if (!dlg) build();
    now = p; dlg.textContent = '';
    var h = el('h2', '', '예약 방법'); h.id = 'how-title'; dlg.appendChild(h);
    dlg.appendChild(el('p', 'b-name', p.name));
    var body = el('div'); dlg.appendChild(body); body.appendChild(el('p', 'p-hint', '나라에 맞는 방법을 찾는 중…'));
    var end = el('div', 'p-row p-end'); end.appendChild(btn('p-btn', '닫기', function () { dlg.close(); }));
    var code = null;
    if (done) {
      code = field('예약을 마쳤으면 예약 번호 (선택)', 'text', p.code || '', function () {}); code.input.maxLength = 80; dlg.appendChild(code);
      end.appendChild(btn('p-btn p-primary', '예약했어요', function () { dlg.close(); done(code.input.value.trim()); }));
    }
    dlg.appendChild(end); if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0;
    country(p).then(function (c) { if (now === p) fill(body, p, c); });
  }
  function fill(body, p, c) {
    body.textContent = '';
    var food = p.kind === 'food' || p.kind === 'cafe', near = p.name + (p.city ? ' ' + p.city : ''), ol = el('ol', 'b-steps');
    function step(title, text, links) {
      var li = el('li'); li.appendChild(el('strong', '', title)); if (text) li.appendChild(el('p', 'p-meta', text));
      if (links && links.length) { var d = el('div', 'p-links'); links.forEach(function (x) { d.appendChild(link(x[0], x[1])); }); li.appendChild(d); }
      ol.appendChild(li);
    }
    step('구글 맵 먼저 보기', food ? '"예약" 버튼이 있으면 거기서 바로 됩니다. 영업시간과 휴무일도 같이 확인하세요.' : '표가 필요한 곳이면 "입장권"이 나와요. 휴무일도 같이 확인하세요.', [['구글 맵 열기', p.map]]);
    if (p.web) step('홈페이지에서', food ? 'Reserve, Booking, 予約 같은 메뉴를 찾으세요.' : 'Tickets나 예약 메뉴를 찾으세요. 공식 홈페이지가 보통 가장 확실해요.', [['홈페이지 열기', p.web]]);
    else if (!food) step('공식 홈페이지 찾기', '무료이거나 예약이 필요 없는 곳도 많아요. 파는 곳이 여러 개면 공식 사이트인지 확인하세요.', [['공식 예약 검색', google(near + ' official tickets')]]);
    if (food) {
      var l = HOW[c] || OT;
      step('예약 앱에서', '이 식당이 있는지 이름으로 찾아보세요. 앱마다 받는 식당이 달라요.', l.map(function (n) { return [n, google(near + ' ' + n)]; }));
      step('전화로', p.tel ? '아래 문장을 읽거나 소리로 들려주세요.' : '전화번호는 구글 맵에 있어요. 아래 문장을 읽거나 소리로 들려주세요.');
    }
    body.appendChild(ol);
    if (food) script(body, p, LANG[c] || 'en');
    if (food && TIP[c]) body.appendChild(el('p', 'b-tip', '💡 ' + TIP[c]));
    body.appendChild(el('p', 'p-hint', '확정하기 전에 취소 규정과 노쇼 요금, 예약금을 확인하세요. 카드 번호를 요구하면 공식 사이트나 앱인지 먼저 보세요.'));
  }
  function script(body, p, lang) {
    var box = el('section', 'b-say'), out = el('p', 'b-text'), ko = el('p', 'p-meta'), d = p.date || new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
    out.lang = lang;
    var fd = field('날짜', 'date', d, draw), ft = field('시간', 'time', p.time || '18:30', draw), fn = field('인원', 'number', mem('places-party') || 2, draw), fw = field('예약 이름', 'text', mem('places-bookname') || '', draw);
    fn.input.min = 1; fn.input.max = 30; fw.input.placeholder = '영어로, 예: Kim'; fw.input.maxLength = 40;
    var g = el('div', 'b-grid'); [fd, ft, fn, fw].forEach(function (x) { g.appendChild(x); });
    box.appendChild(el('h3', '', '전화로 할 말 (' + NAMES[lang] + ')')); box.appendChild(g); box.appendChild(out); box.appendChild(ko);
    var row = el('div', 'p-row'), note = el('p', 'p-hint');
    if (p.tel) { var a = el('a', 'p-btn p-primary', '전화 걸기'); a.href = 'tel:' + p.tel.replace(/[^\d+]/g, ''); row.appendChild(a); }
    if (window.speechSynthesis) row.appendChild(btn('p-btn', '소리로 듣기', function () {
      speechSynthesis.cancel(); var u = new SpeechSynthesisUtterance(out.textContent); u.lang = lang === 'en' ? 'en-US' : lang; u.rate = 0.9;
      var has = speechSynthesis.getVoices(); note.textContent = has.length && !has.some(function (v) { return v.lang.slice(0, 2) === lang.slice(0, 2); }) ? '이 폰에 ' + NAMES[lang] + ' 음성이 없어 어색하게 들릴 수 있어요.' : '';
      speechSynthesis.speak(u);
    }));
    row.appendChild(btn('p-btn', '복사', function () { (navigator.clipboard ? navigator.clipboard.writeText(out.textContent) : Promise.reject()).then(function () { note.textContent = '복사했어요.'; }, function () { note.textContent = '문장을 길게 눌러 복사하세요.'; }); }));
    box.appendChild(row); box.appendChild(note); body.appendChild(box);
    function draw() {
      var v = fd.input.value || d, t = ft.input.value || '18:30', n = Math.max(1, Math.min(30, Math.round(+fn.input.value || 2))), w = fw.input.value.trim();
      mem('places-party', n); mem('places-bookname', w);
      var x = new Date(v + 'T' + t), loc = lang === 'en' ? 'en-US' : lang;
      function say(L, who) { return SAY[L](x.toLocaleDateString(L === 'en' ? 'en-US' : L, { month: 'long', day: 'numeric', weekday: 'long' }), x.toLocaleTimeString(L === 'en' ? 'en-US' : L, { hour: 'numeric', minute: '2-digit' }), n, who); }
      out.textContent = say(lang, w || '____'); out.lang = loc; ko.textContent = lang === 'ko' ? '' : '뜻: ' + say('ko', w || '____');
    }
    draw();
  }
  window.Booking = { open: open };
})();
