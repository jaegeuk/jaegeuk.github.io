/* Reads short Korean wishes ("2일차 점심은 라멘, 카페 빼줘") into plain orders for trip.js. Word rules only; no AI service is called. */
(function () {
  'use strict';
  function food(re) { return ['["amenity"~"^(restaurant|fast_food)$"]["cuisine"~"' + re + '",i]']; }
  // [ what people say, label, kind, OpenStreetMap filters ] - the first match in a phrase wins, so narrow words come first
  var WANTS = [
    [/라멘|라면/, '라멘', 'food', food('ramen')], [/스시|초밥|회전초밥/, '스시', 'food', food('sushi')], [/우동|소바|메밀/, '우동·소바', 'food', food('udon|soba')], [/튀김|덴푸라|텐동/, '튀김', 'food', food('tempura|tendon')], [/돈까스|돈카츠/, '돈카츠', 'food', food('tonkatsu')],
    [/야키니쿠|바비큐|bbq|삼겹살|갈비|고깃집|고기/i, '고기', 'food', food('barbecue|bbq|yakiniku|korean_bbq|steak')], [/스테이크/, '스테이크', 'food', food('steak')], [/피자/, '피자', 'food', food('pizza')], [/파스타|스파게티|이탈리/, '이탈리안', 'food', food('italian|pasta')],
    [/햄버거|버거/, '햄버거', 'food', food('burger')], [/쌀국수|베트남/, '베트남 음식', 'food', food('vietnamese|pho')], [/태국|팟타이/, '태국 음식', 'food', food('thai')], [/인도|커리|카레/, '커리', 'food', food('indian|curry')], [/타코|멕시코|부리또/, '멕시코 음식', 'food', food('mexican|tacos?|burrito')],
    [/딤섬|중식|중국 ?음식|중국집|짜장|마라/, '중식', 'food', food('chinese|dim_?sum|dumpling')], [/한식|한국 ?음식|김치|비빔밥|국밥|냉면/, '한식', 'food', food('korean')], [/일식|일본 ?음식/, '일식', 'food', food('japanese|sushi|ramen')], [/프랑스|프렌치/, '프렌치', 'food', food('french')], [/스페인|타파스/, '스페인 음식', 'food', food('spanish|tapas')],
    [/해산물|해물|생선|랍스터|조개|굴/, '해산물', 'food', food('seafood|fish|oyster|crab|lobster')], [/치킨|닭/, '치킨', 'food', food('chicken|yakitori')], [/비건|채식/, '채식', 'food', ['["amenity"="restaurant"]["diet:vegan"~"^(yes|only)$"]', '["amenity"="restaurant"]["diet:vegetarian"~"^(yes|only)$"]']],
    [/브런치/, '브런치', 'food', ['["amenity"~"^(restaurant|cafe)$"]["cuisine"~"breakfast|brunch",i]', '["amenity"~"^(restaurant|cafe)$"]["breakfast"="yes"]']],
    [/아이스크림|젤라또|빙수/, '아이스크림', 'cafe', ['["amenity"="ice_cream"]', '["shop"="ice_cream"]', '["cuisine"~"ice_cream|gelato",i]']], [/디저트|케이크|케익|간식/, '디저트', 'cafe', ['["shop"~"^(pastry|confectionery|chocolate)$"]', '["cuisine"~"dessert|cake",i]']], [/빵|베이커리/, '빵집', 'cafe', ['["shop"="bakery"]']], [/카페|커피|차 ?한 ?잔/, '카페', 'cafe', ['["amenity"="cafe"]']],
    [/이자카야/, '이자카야', 'food', ['["cuisine"~"izakaya",i]', '["amenity"="pub"]']], [/술집|술 |술$|맥주|와인 ?바|칵테일|펍/, '술집', 'food', ['["amenity"~"^(bar|pub|biergarten)$"]']],
    [/온천|노천탕|목욕|찜질|사우나/, '온천', 'do', ['["amenity"="public_bath"]', '["natural"="hot_spring"]', '["leisure"="sauna"]']], [/스파|마사지/, '마사지', 'do', ['["shop"="massage"]', '["leisure"="spa"]', '["amenity"="spa"]']],
    [/백화점|쇼핑몰|쇼핑|아울렛/, '쇼핑', 'do', ['["shop"~"^(mall|department_store)$"]']], [/시장/, '시장', 'do', ['["amenity"="marketplace"]']], [/기념품|선물/, '기념품', 'do', ['["shop"~"^(gift|souvenir)$"]']], [/서점|책방/, '서점', 'do', ['["shop"="books"]']],
    [/동물원/, '동물원', 'do', ['["tourism"="zoo"]']], [/수족관|아쿠아리움/, '수족관', 'do', ['["tourism"="aquarium"]']], [/놀이 ?공원|테마 ?파크/, '놀이공원', 'do', ['["tourism"="theme_park"]']], [/놀이터/, '놀이터', 'do', ['["leisure"="playground"]']], [/영화/, '영화관', 'do', ['["amenity"="cinema"]']], [/공연|뮤지컬|연극/, '공연장', 'do', ['["amenity"="theatre"]']], [/와이너리|와인/, '와이너리', 'do', ['["craft"="winery"]', '["tourism"="wine_cellar"]']], [/수영장|물놀이/, '물놀이', 'do', ['["leisure"~"^(water_park|swimming_pool)$"]["access"!="private"]']],
    [/미술관|갤러리/, '미술관', 'see', ['["tourism"="gallery"]', '["tourism"="museum"]["museum"="art"]']], [/박물관|뮤지엄/, '박물관', 'see', ['["tourism"="museum"]']], [/야경|전망|뷰 ?(좋은|맛집)|경치/, '전망 좋은 곳', 'see', ['["tourism"="viewpoint"]', '["man_made"="tower"]["tourism"]']], [/해변|바다|해수욕/, '바다', 'see', ['["natural"="beach"]']], [/등산|하이킹|산에|산 /, '산', 'see', ['["natural"="peak"]["wikidata"]']], [/폭포/, '폭포', 'see', ['["waterway"="waterfall"]']],
    [/신사|사찰|사원|절에|절 |절$/, '절·신사', 'see', ['["amenity"="place_of_worship"]["religion"~"^(buddhist|shinto)$"]["wikidata"]']], [/성당|교회/, '성당', 'see', ['["amenity"="place_of_worship"]["religion"="christian"]["wikidata"]']], [/성에|성 |성$|궁전|궁궐/, '성·궁', 'see', ['["historic"~"^(castle|palace)$"]']], [/정원/, '정원', 'see', ['["leisure"="garden"]']], [/공원|산책/, '공원', 'see', ['["leisure"="park"]']],
    [/관광지|명소|구경|볼거리/, '명소', 'see', ['["tourism"="attraction"]["wikidata"]']], [/맛집|식당|밥|식사|먹을/, '맛집', 'food', ['["amenity"="restaurant"]']]
  ];
  var WORDS = [[/아침|조식/, '08:30'], [/오전/, '10:00'], [/점심|런치|중식 ?시간/, '12:00'], [/오후|낮에/, '15:00'], [/저녁|디너/, '18:30'], [/밤에|밤 |밤$|야식/, '20:30']];
  // words that say how, when or with whom, never which place
  var NOISE = /^(일정(에|에다|에다가|을|으로|표|표에)?|동선(을|에|으로)?|코스(를|로)?|계획(을|에)?|이거|그거|이걸(로)?|그걸(로)?|이대로|그대로|거|것|추천한|추천해준|추천해|알려준|다|모두|빈|시간(에|을)?|나머지|알아서|제미나이(가)?|일찍|늦게|천천히|구경|구경하.*|맛있는|맛있게|유명한|좋은|괜찮은|예쁜|이쁜|조용한|가까운|근처|주변|하루|오늘|내일|일정|전부|다시|우리|같이|함께|(애들?|아이들?|아기|가족들?|부모님|아내|남편|친구들?|엄마|아빠)(이?랑|하고|과|와|이|도)?)$/;
  var HOME = /(호텔|숙소)\s*(로|에|에서|으로)?\s*(좀|일찍|다시)?\s*(복귀|돌아|들어가|들어오|귀가|쉬|휴식|가서 ?쉬|가자|갈래|가고)/;
  // anything that needs understanding rather than word matching goes to Gemini, when it is connected
  var HARD = /말고|대신|보다|너무|왜|어때|어떻|뭐가|\?|면 |면$|니까|는데|은데|ㄴ데|않|못 |덜|느긋|여유|분위기|비 ?오|날씨|유모차|부모님|아이|애들|아기|알레르기|바꿔|옮겨|미뤄|당겨|설명|알려/;
  function simple(text, list) {
    return text.length <= 40 && !HARD.test(text) && list.length > 0 && list.every(function (o) {
      return o.act !== 'none' && (o.act !== 'add' || !o.name || (!o.want && /넣어|추가|가고 ?싶|가자|들르/.test(o.text) && o.name.split(' ').length <= 3));
    });
  }
  var REMOVE = /빼|삭제|지워|취소|없애|제외/;

  function clock(t) {
    var m = t.match(/(오전|오후|아침|점심|저녁|밤|새벽)?\s*(\d{1,2})\s*시(?!간|작)\s*(?:(반)|(\d{1,2})\s*분)?/) || t.match(/()(\d{1,2}):(\d{2})/);
    if (!m) return null;
    var h = +m[2], colon = m[0].indexOf(':') > 0, min = colon ? +m[3] : m[3] ? 30 : +(m[4] || 0);
    if (h > 23 || min > 59) return null;
    if (!colon && h < 12 && (/오후|저녁|밤|점심/.test(m[1] || '') || (!m[1] && h < 8))) h += 12;     // "3시" on a trip means the afternoon
    return { text: m[0], time: ('0' + h).slice(-2) + ':' + ('0' + min).slice(-2) };
  }
  function when(t, days) {
    var m = t.match(/(\d{1,2})\s*일\s*(?:차|째)/), names = ['첫', '둘째|이튿', '셋째|사흘', '넷째', '다섯째'];
    if (m) return { text: m[0], day: +m[1] - 1 };
    if ((m = t.match(/마지막\s*날/))) return { text: m[0], day: days - 1 };
    for (var i = 0; i < names.length; i++) if ((m = t.match(new RegExp('(?:' + names[i] + ')\\s*날')))) return { text: m[0], day: i };
    return null;
  }
  // -> [{ act: 'add'|'remove'|'fill'|'tidy'|'around'|'home'|'none', day, time, exact, want: { label, kind, q }, name, near }]
  function read(text, days) {
    // "매일 6시에 호텔로 복귀"
    var last = null, m = text.match(/^(.+?)\s*(?:을|를)?\s*(?:위주|중심)\s*(?:으로|로)/);
    if (m) return [{ act: 'around', day: null, text: text, names: m[1].split(/\s*,\s*|\s*(?:이랑|랑|하고|그리고)\s+|(?:와|과)\s+/).map(function (x) { return x.trim(); }).filter(Boolean) }];
    return text.replace(/(그리고|그 ?다음에?|그런 ?다음|하고 나서)/g, ',').replace(/(고)\s+(?=\d+\s*일\s*[차째]|아침|점심|저녁|오전|오후|밤)/g, '$1,').split(/[,.\n!?~]+/).map(function (s) { return s.trim(); }).filter(Boolean).map(function (s) {
      var o = { act: 'add', day: null, time: '', text: s }, d = when(s, days), rest = s, c;
      if (d) { o.day = d.day; rest = rest.replace(d.text, ' '); }
      if ((c = clock(rest))) { o.time = c.time; o.exact = true; rest = rest.replace(c.text, ' '); }
      WORDS.forEach(function (w) { if (w[0].test(rest)) { if (!o.time) o.time = w[1]; o.slot = o.slot || w[1]; rest = rest.replace(w[0], ' '); } });
      if (/호텔\s*(근처|주변|옆|앞)|숙소\s*(근처|주변|옆|앞)/.test(rest)) { o.near = 'hotel'; rest = rest.replace(/(호텔|숙소)\s*(근처|주변|옆|앞)(에서|에|의)?/, ' '); }
      else if (/(내|여기|지금 있는 곳|현재 ?위치)\s*(근처|주변|에서)?/.test(rest) && /여기|주변|현재 ?위치|지금 있는/.test(rest)) { o.near = 'me'; rest = rest.replace(/(지금 있는 곳|현재 ?위치|여기|내)\s*(근처|주변)?(에서|에|의)?/, ' '); }
      if (/매일|날마다|모든 ?날/.test(s)) { o.every = true; rest = rest.replace(/매일|날마다|모든 ?날/, ' '); }
      if (REMOVE.test(rest)) o.act = 'remove';
      if (HOME.test(s)) { o.want = { label: '호텔 복귀', kind: 'stay', q: [] }; if (o.act === 'add') { o.act = 'home'; o.time = o.time || '18:00'; } if (o.day == null) o.day = last; last = o.day; return o; }
      if (/동선.*(정리|줄|짧)|순서.*정리/.test(s)) return { act: 'tidy', day: o.day, text: s };
      var w = WANTS.filter(function (x) { return x[0].test(rest); })[0];
      // what is left after the verbs and particles may be the name of a place
      var name = rest.split(/\s+/).filter(function (x) { return !NOISE.test(x); }).join(' ').replace(/(다른\s*(거|걸|곳)(으)?로|바꿔|바꾸|변경|추천|넣어|추가|들러|들르|들렀|가고|가보|가자|갈래|갈게|보고|보러|먹고|먹자|먹을래|마시고|하고|싶|원해|부탁|좋겠|좋아|빼|삭제|지워|취소|없애|제외|찾아|알려).*$/, '').replace(/\s+/g, ' ').trim().replace(/(에서|으로|에|을|를|은|는|이|가|도|로|만|의)$/, '').trim();
      if (w) {
        o.want = { label: w[1], kind: w[2], q: w[3] };
        var bare = name.replace(w[0], '').replace(/(맛집|집|음식|가게|전문점|좋은|맛있는|유명한|괜찮은|예쁜|이쁜|조용한|가까운|근처|주변|하나|한|곳|좀|꼭|한번|더|에서|은|는|을|를|이|가|도|에|로|으로|\s)/g, '');
        if (bare.length >= 2) o.name = name;               // "금각사 절" or "이치란 라멘": try it as a name first
      } else if (name.length >= 2 && !/^(좀|꼭|한번|더|뭐|그냥)$/.test(name)) o.name = name;
      else if (/추천/.test(s)) o.act = 'fill';
      else if (o.act === 'add' && o.slot && /^(12:00|18:30|08:30)$/.test(o.slot)) o.want = { label: '맛집', kind: 'food', q: ['["amenity"="restaurant"]'] };
      else if (o.act !== 'remove' || !o.time) o.act = 'none';
      if (o.day == null) o.day = last; last = o.day;       // "2일차 점심은 라멘, 저녁은 스시": both on day 2
      return o;
    });
  }
  // "일정 넣어줘", "하루 코스 짜줘": a whole plan, not one place ("일정에 금각사 넣어줘" is one place)
  var PLANWORD = /일정|동선|코스|스케줄|여행 ?계획/, PLANDO = /넣|추가|짜|만들|잡아|채워|세워|추천/;
  function rest(t) {
    return t.replace(/\d+\s*월\s*\d+\s*일(에|부터)?|\d+\s*박\s*\d+\s*일|\d+\s*일\s*(차|째)?(에|간|동안|짜리)?|당일치기|하루(짜리)?|오늘|내일|모레|(이번 ?)?주말(에)?|첫날|마지막 ?날|여행/g, ' ').replace(/(넣어|추가|짜|만들어|잡아|채워|세워|추천).*$/, '').split(/\s+/).filter(function (x) { return x && !NOISE.test(x); }).join(' ').replace(/(에서|으로|에|을|를|은|는|로|의)$/, '').trim();
  }
  // "집에서 출발해서 12:30 시작하는 경기 (주소) 까지": one way to one place, not a day plan.
  // -> { from: 'home'|'hotel'|'me'|name, to, label, start: arrive by, leave: set departure } or null
  function route(t) {
    if (!/까지|가는 ?(길|법|방법)|출발|도착|에서 .+로 (가는|가기|이동)/.test(t) || /출발 ?(시간|편)|도착 ?(시간|편)/.test(t) && !/까지/.test(t)) return null;
    var par = t.match(/[(（]([^()（）]{4,})[)）]/), out = par ? t.replace(par[0], ' @ ') : t, r = { from: 'me', to: '', label: '', start: '', leave: '' }, m, c;
    out = out.replace(/\d+\s*월\s*\d+\s*일(에)?|\d+\s*일\s*[차째](에|날)?|오늘|내일|모레/g, ' ');
    if ((m = out.match(/^(.*?)\s*에서\s*(.*?)(출발|나가|나와|떠나|시작해)\S*/))) {
      var f = m[1].replace(/^.*[,.]/, '').trim(); c = clock(m[2]); if (c) r.leave = c.time; else if ((c = clock(f))) { r.leave = c.time; f = f.replace(c.text, '').replace(/^\s*에\s*/, '').trim(); }
      r.from = /^(우리 ?)?집$/.test(f) ? 'home' : /호텔|숙소/.test(f) ? 'hotel' : !f || /여기|현재 ?위치|지금/.test(f) ? 'me' : f; out = out.slice(m[0].length);
    } else if ((m = out.match(/^\s*(집|우리 ?집|호텔|숙소|여기|현재 ?위치)\s*에?서/))) { r.from = /집/.test(m[1]) ? 'home' : /호텔|숙소/.test(m[1]) ? 'hotel' : 'me'; out = out.slice(m[0].length); }
    // "4시반 양궁장에서 집으로 가는 일정": the hour before the first place is when they leave
    else if ((m = out.match(/^(.+?)\s*에서\s+(.+?)\s*(으로|로|까지)\s*(가는|가기|이동)/))) {
      var a1 = m[1], t1 = clock(a1); if (t1) { r.leave = t1.time; a1 = a1.replace(t1.text, '').replace(/^\s*에\s*/, '').trim(); }
      if (a1) { r.from = a1; r.to = m[2].trim(); return r.to.length ? r : null; }
    }
    c = clock(out); if (c) { r.start = c.time; out = out.replace(c.text, ' '); }
    m = out.match(/^(.*?)(까지|가는 ?(길|법|방법)|(에|으로|로)?\s*도착)/); var mid = (m ? m[1] : out.replace(/(일정|동선|넣어|만들|짜).*$/, ''));
    if (!par && mid.replace(/@/g, '').trim().length < 2 && (c = out.match(/까지\s+(.+?)(에|으로|로)?\s*도착/))) mid = c[1];
    mid = mid.replace(/@/g, ' ').replace(/(에\s+)?시작(하는|되는|인)?|(에\s+)?(열리는|있는|하는)|늦지 ?않게|맞춰(서)?/g, ' ').replace(/^\s*(에|부터)\s+/, ' ').replace(/\s+/g, ' ').trim().replace(/(에|으로|로)$/, '').trim();
    r.to = par ? par[1].trim() : mid; r.label = par ? mid : '';
    return r.to.length >= 2 ? r : null;
  }
  function plan(t) { return !route(t) && PLANWORD.test(t) && PLANDO.test(t) && !/정리|줄여|빼|삭제|지워/.test(t) && !/일정(에|에다|에다가)\s+\S/.test(t.replace(/일정(에|에다|에다가)\s+(다|모두|이거|그거|그대로|이대로|알아서)?\s*(넣|추가)/, '')); }
  // where and when: { rest: what may be a town, date: Date or null, days: number or 0 }
  function trip(t) {
    var now = new Date(), d = null, n = 0, m;
    function plus(k) { return new Date(now.getFullYear(), now.getMonth(), now.getDate() + k); }
    if ((m = t.match(/(\d+)\s*월\s*(\d+)\s*일/))) { d = new Date(now.getFullYear(), m[1] - 1, +m[2]); if (d < plus(0)) d.setFullYear(d.getFullYear() + 1); }
    else if (/모레/.test(t)) d = plus(2); else if (/내일/.test(t)) d = plus(1); else if (/오늘/.test(t)) d = plus(0);
    else if (/주말/.test(t)) { d = plus((6 - now.getDay() + 7) % 7); n = 2; }
    var u = t.replace(/\d+\s*월\s*\d+\s*일/g, ' ');
    if ((m = u.match(/(\d+)\s*박\s*(\d+)\s*일/))) n = +m[2]; else if ((m = u.match(/(\d+)\s*박/))) n = +m[1] + 1; else if ((m = u.match(/(\d+)\s*일(?!\s*[차째])/))) n = +m[1]; else if (/당일|하루/.test(u)) n = 1;
    return { rest: rest(t), date: d, days: Math.min(14, n) };
  }
  // "가는 길에 식당 넣어줘", "가는 길에 점심"
  function onway(t) { return /(가는 ?(길|중|도중)|도중에|중간에)/.test(t) && /(식당|밥|식사|점심|저녁|아침|브런치|맛집|먹|휴게)/.test(t); }
  window.Wish = { onway: onway, plan: plan, route: route, isTrip: function (t) { return !!route(t) || PLANWORD.test(t) && PLANDO.test(t); }, trip: trip, day: function (t, n) { var w = when(t, n); return w ? w.day : null; }, read: read, simple: simple, hard: function (t) { return HARD.test(t); }, labels: WANTS.map(function (w) { return w[1]; }), want: function (l) { var w = WANTS.filter(function (x) { return x[1] === l; })[0]; return w ? { label: w[1], kind: w[2], q: w[3] } : null; } };
})();
