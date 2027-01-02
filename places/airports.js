/* Airports people here fly from and to: code, place, name, and what else they are called. Known without asking a map; others are looked up. */
(function () {
  var L = [
    ['SJC', 37.3626, -121.9290, 'San Jose Mineta International Airport', 'Norman Y. Mineta San José 산호세 새너제이 샌호세'], ['SFO', 37.6189, -122.3750, 'San Francisco International Airport', '샌프란시스코'], ['OAK', 37.7213, -122.2207, 'Oakland International Airport', 'San Francisco Bay 오클랜드'],
    ['SMF', 38.6954, -121.5908, 'Sacramento International Airport', '새크라멘토'], ['SAN', 32.7336, -117.1897, 'San Diego International Airport', 'Lindbergh 샌디에이고 샌디에고'], ['LAX', 33.9425, -118.4081, 'Los Angeles International Airport', '로스앤젤레스 엘에이 LA'],
    ['SNA', 33.6757, -117.8682, 'John Wayne Airport', 'Orange County Santa Ana 오렌지카운티 존웨인'], ['BUR', 34.2007, -118.3585, 'Hollywood Burbank Airport', 'Bob Hope 버뱅크'], ['ONT', 34.0560, -117.6012, 'Ontario International Airport', '온타리오'], ['LGB', 33.8177, -118.1516, 'Long Beach Airport', '롱비치'], ['PSP', 33.8297, -116.5067, 'Palm Springs International Airport', '팜스프링스'],
    ['LAS', 36.0801, -115.1522, 'Harry Reid International Airport', 'Las Vegas McCarran 라스베이거스 라스베가스'], ['SEA', 47.4490, -122.3093, 'Seattle–Tacoma International Airport', 'Seattle Tacoma SeaTac 시애틀'], ['PDX', 45.5887, -122.5975, 'Portland International Airport', '포틀랜드'], ['PHX', 33.4343, -112.0116, 'Phoenix Sky Harbor International Airport', '피닉스'],
    ['DEN', 39.8617, -104.6731, 'Denver International Airport', '덴버'], ['SLC', 40.7884, -111.9778, 'Salt Lake City International Airport', '솔트레이크시티'], ['DFW', 32.8968, -97.0380, 'Dallas Fort Worth International Airport', '댈러스 달라스'], ['IAH', 29.9844, -95.3414, 'George Bush Intercontinental Airport', 'Houston 휴스턴'], ['AUS', 30.1945, -97.6699, 'Austin-Bergstrom International Airport', '오스틴'],
    ['ORD', 41.9786, -87.9048, "O'Hare International Airport", 'Chicago 시카고 오헤어'], ['ATL', 33.6367, -84.4281, 'Hartsfield-Jackson Atlanta International Airport', '애틀랜타'], ['MCO', 28.4294, -81.3090, 'Orlando International Airport', '올랜도'], ['MIA', 25.7932, -80.2906, 'Miami International Airport', '마이애미'],
    ['JFK', 40.6398, -73.7789, 'John F. Kennedy International Airport', 'New York 뉴욕 케네디'], ['LGA', 40.7772, -73.8726, 'LaGuardia Airport', 'New York 뉴욕 라과디아'], ['EWR', 40.6925, -74.1687, 'Newark Liberty International Airport', 'New York 뉴욕 뉴어크'], ['BOS', 42.3643, -71.0052, 'Logan International Airport', 'Boston 보스턴'],
    ['IAD', 38.9445, -77.4558, 'Washington Dulles International Airport', '워싱턴 덜레스'], ['DCA', 38.8521, -77.0377, 'Ronald Reagan Washington National Airport', '워싱턴 레이건'], ['HNL', 21.3187, -157.9225, 'Daniel K. Inouye International Airport', 'Honolulu 호놀룰루'], ['OGG', 20.8986, -156.4305, 'Kahului Airport', 'Maui 마우이 카훌루이'],
    ['KOA', 19.7388, -156.0456, 'Ellison Onizuka Kona International Airport', '코나'], ['LIH', 21.9760, -159.3390, 'Lihue Airport', 'Kauai 카우아이 리후에'], ['YVR', 49.1939, -123.1844, 'Vancouver International Airport', '밴쿠버'],
    ['ICN', 37.4691, 126.4505, '인천국제공항', 'Incheon Seoul 서울 인천'], ['GMP', 37.5583, 126.7906, '김포국제공항', 'Gimpo Seoul 서울 김포'], ['CJU', 33.5113, 126.4930, '제주국제공항', 'Jeju 제주'], ['PUS', 35.1795, 128.9382, '김해국제공항', 'Gimhae Busan 부산 김해'],
    ['NRT', 35.7647, 140.3864, '成田国際空港', 'Narita Tokyo 도쿄 나리타'], ['HND', 35.5523, 139.7798, '東京国際空港', 'Haneda Tokyo 도쿄 하네다'], ['KIX', 34.4273, 135.2441, '関西国際空港', 'Kansai Osaka 오사카 간사이'], ['FUK', 33.5859, 130.4507, '福岡空港', 'Fukuoka 후쿠오카'], ['CTS', 42.7752, 141.6923, '新千歳空港', 'New Chitose Sapporo 삿포로 치토세']
  ];
  var DULL = /^(the|of|at|in|to|from|international|intl|airport|airfield|terminal|usa|us|국제|공항|국제공항|터미널|空港|国際空港)$/;
  function low(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC'); }
  function L_km(x, p) { return Math.hypot((x[1] - p[0]) * 111, (x[2] - p[1]) * 111 * Math.cos(p[0] * Math.PI / 180)); }
  function out(x) { return { name: x[3], p: [x[1], x[2]], code: x[0] }; }
  // what is left of a name once the address behind it and the general words are gone
  function words(q) { return low(String(q || '').split(/[,(]/)[0]).replace(/(국제)?공항(에서|까지|으로|에|로)?/g, ' ').split(/[^\p{L}]+/u).filter(function (w) { return w && !DULL.test(w); }); }
  function code(q) { var m = String(q || '').match(/\b[A-Z]{3}\b/g) || []; for (var i = 0; i < m.length; i++) { if (m[i] !== 'USA') return m[i]; } return ''; }
  window.Airports = {
    words: words, code: code,
    near: function (p) { var l = L.map(function (x) { return [L_km(x, p), x]; }).sort(function (a, b) { return a[0] - b[0]; }); return l[0][0] < 90 ? out(l[0][1]) : null; },
    // all that fit, best first; near decides between airports of one city
    find: function (q, near) {
      var c = code(q), hit = L.filter(function (x) { return x[0] === c; }); if (hit.length) return hit.map(out);
      var w = words(q); if (!w.length) return [];
      var far = function (x) { return near ? Math.hypot(x[1] - near[0], (x[2] - near[1]) * 0.8) : 0; };
      return L.filter(function (x) { var all = ' ' + low(x[0] + ' ' + x[3] + ' ' + x[4]).replace(/[^\p{L}]+/gu, ' ') + ' '; return (w.join('').length > 4 && all.replace(/ /g, '').indexOf(w.join('')) >= 0) || w.every(function (k) { return all.indexOf(' ' + k + ' ') >= 0 || (/[^\x00-\x7f]/.test(k) && all.indexOf(k) >= 0); }); }).sort(function (a, b) { return far(a) - far(b); }).map(out);
    }
  };
})();
