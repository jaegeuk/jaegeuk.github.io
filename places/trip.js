/* 여행: day routes with sights and restaurants, bookings, and a share link.
   Trips stay in this browser. A share link carries the trip itself after the #, which browsers do not send to the server. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var K = window.PlacesKit, el = K.el, btn = K.btn, link = K.link;
  var KINDS = K.KINDS.concat([['stay', '숙소', '🏨'], ['move', '이동', '🚆']]);
  // labels for the three kinds of booking; times are local to each place, as printed on the ticket
  var INFO = {
    air: { t: '비행기', e: '✈️', name: '항공편 (예: KE018)', from: '출발 공항', to: '도착 공항', start: '출발', end: '도착', on: '출발', off: '도착', hint: '표에 적힌 현지 시각 그대로 넣으세요.' },
    stay: { t: '호텔', e: '🏨', name: '호텔 이름', start: '체크인', end: '체크아웃', on: '체크인', off: '체크아웃' },
    car: { t: '렌트카', e: '🚗', name: '렌트카 회사', from: '빌리는 곳', to: '돌려주는 곳', start: '빌리는 시간', end: '돌려주는 시간', on: '차 빌리기', off: '차 돌려주기' },
    eat: { t: '식당', e: '🍜', name: '식당 이름', start: '예약 시간', end: '', on: '', off: '' }    // from the calendar only; becomes a booked stop
  };
  var KEY = 'places-trips-v1', DAYS = '일월화수목금토';
  function kind(k) { return KINDS.filter(function (x) { return x[0] === k; })[0] || KINDS[2]; }
  function str(v, n) { return String(v == null ? '' : v).slice(0, n); }

  /* ---- data ---- */
  // everything from storage or a share link is rebuilt here
  function cleanStop(s) {
    if (!s || !s.name) return null;
    var p = K.okPos(s.lat, s.lng);
    return {
      id: str(s.id || K.newId(), 24), name: str(s.name, 100), kind: kind(s.kind)[0], time: /^\d\d:\d\d$/.test(s.time) ? s.time : '',
      lat: p ? p[0] : null, lng: p ? p[1] : null, addr: str(s.auto ? asWritten(s.addr, p) : s.addr, 200), near: str(asWritten(s.near, p), 120), link: K.http(str(s.link, 800)), web: K.http(str(s.web, 800)),
      tel: str(s.tel, 40).replace(/[^\d+\-() ]/g, ''), book: s.book === 'need' || s.book === 'done' ? s.book : '', code: str(s.code, 80), memo: str(s.memo, 1000), auto: s.auto ? 1 : 0, want: str(s.want, 20), must: s.must ? 1 : 0,
      pin: /^(ok|area|none|user)$/.test(s.pin) ? s.pin : '',        // how sure the place on the map is
      of: /^.{1,24}:[az]$/.test(s.of) ? s.of : '', on: /^\d{4}-\d\d-\d\d$/.test(s.on) ? s.on : '', cal: calUrlOk(s.cal)      // of: the start (a) or end (z) of this booking in info; cal: its event in Google Calendar; on: the date a table is booked for
    };
  }
  function calUrlOk(v) { v = str(v, 600); return /^https:\/\/(www|calendar)\.google\.com\/calendar\//.test(v) ? v : ''; }
  // an address once fetched in Korean for a place abroad is fetched again as it is written there
  function asWritten(v, p) { return p && /[가-힣]/.test(v || '') && K.tongue(p) !== 'ko' ? '' : v; }
  function when(v) { return /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(v) ? v : ''; }
  function cleanInfo(b) {
    if (!b || !b.name || !INFO[b.type]) return null;
    var p = K.okPos(b.lat, b.lng);
    return {
      id: str(b.id || K.newId(), 24), type: b.type, name: str(b.name, 100), from: str(b.from, 100), to: str(b.to, 100), addr: str(b.addr, 200), start: when(b.start), end: when(b.end),
      lat: p ? p[0] : null, lng: p ? p[1] : null, code: str(b.code, 80), tel: str(b.tel, 40).replace(/[^\d+\-() ]/g, ''), web: K.http(str(b.web, 800)), memo: str(b.memo, 1000), tz: str(b.tz, 40), pin: /^(ok|area|none|user)$/.test(b.pin) ? b.pin : '', spot: str(b.spot, 200),
      cal: calUrlOk(b.cal), wove: /^[az]{1,2}$/.test(b.wove) ? b.wove : ''      // wove: which ends already became stops
    };
  }
  function cleanTrip(t) {
    if (!t || !t.place || !Array.isArray(t.days)) return null;
    var p = K.okPos(t.lat, t.lng);
    return {
      id: str(t.id || K.newId(), 24), place: str(t.place, 80), start: /^\d{4}-\d\d-\d\d$/.test(t.start) ? t.start : '', lat: p ? p[0] : null, lng: p ? p[1] : null,
      digest: t.digest && t.digest.text ? { text: str(t.digest.text, 4000), at: +t.digest.at || 0 } : null,      // notes on the older part of the conversation
      shown: (Array.isArray(t.shown) ? t.shown : []).slice(-90).map(function (x) { return str(x, 200); }),      // restaurants already suggested, not to be shown again
      chat: (Array.isArray(t.chat) ? t.chat : []).slice(-1000).map(function (c) { return c && (c.me || c.it) ? { me: str(c.me, 500), it: str(c.it, 2000), at: +c.at || 0 } : null; }).filter(Boolean),      // the conversation about this trip
      info: (Array.isArray(t.info) ? t.info : []).slice(0, 40).map(cleanInfo).filter(Boolean),
      days: t.days.slice(0, 14).map(function (d) { return (Array.isArray(d) ? d : []).slice(0, 40).map(cleanStop).filter(Boolean); })
    };
  }
  var trips = [], mine = [], cur = null, day = 0, guest = false;
  function loadTrips() { try { trips = (JSON.parse(localStorage.getItem(KEY)) || []).map(cleanTrip).filter(Boolean); } catch (e) { /* storage off */ } }
  loadTrips();
  function save() {
    if (guest) return;
    try { localStorage.setItem(KEY, JSON.stringify(trips)); window.Sync.changed(); } catch (e) { msg('이 기기에 저장하지 못했어요. 저장 공간이나 시크릿 모드를 확인해 주세요.'); }
  }
  function msg(t) { $('msg').textContent = t; }
  function byTime(a, b) { return (a.time || '99') < (b.time || '99') ? -1 : (a.time || '99') > (b.time || '99') ? 1 : 0; }
  function dayDate(i) { if (!cur.start) return null; var p = cur.start.split('-'); return new Date(+p[0], p[1] - 1, +p[2] + i); }
  function mins(t) { return +t.slice(0, 2) * 60 + +t.slice(3); }
  // a trip is over the day after its last day; one without a date never is
  function over(t) { if (!t.start) return false; var p = t.start.split('-'), n = new Date(); return new Date(+p[0], p[1] - 1, +p[2] + t.days.length) <= new Date(n.getFullYear(), n.getMonth(), n.getDate()); }
  function byStart(a, b) { return (a.start || '9999') < (b.start || '9999') ? -1 : (a.start || '9999') > (b.start || '9999') ? 1 : 0; }
  function firstTrip() { return trips.filter(function (t) { return !over(t); }).sort(byStart)[0] || null; }       // the one under way, or the next
  // closing a trip only puts it away: the page then shows the list, also the next time it is opened
  var SHUT = 'places-trip-closed';
  function shut(v) { try { if (v === undefined) return localStorage.getItem(SHUT) === '1'; if (v) localStorage.setItem(SHUT, '1'); else localStorage.removeItem(SHUT); } catch (e) { /* this visit only */ } return !!v; }
  function opening() { return shut() ? null : firstTrip(); }
  function showTrip(t) { cur = t; day = 0; cur.days.forEach(function (d, i) { if (isToday(i)) day = i; }); msg(''); render(); document.querySelector('.p-side').scrollTop = 0; }
  function tripRows(ul, l) {
    ul.textContent = '';
    l.forEach(function (t) {
      var b = btn('p-hit', '', function () { showTrip(t); });
      b.appendChild(el('strong', '', t.place)); b.appendChild(el('span', 'p-meta', (t.start ? t.start.replace(/-/g, '.') + ' · ' : '') + t.days.length + '일 · ' + t.days.reduce(function (n, d) { return n + d.length; }, 0) + '곳'));
      if (t === cur) b.setAttribute('aria-current', 'true');
      ul.appendChild(el('li')).appendChild(b);
    });
  }
  function renderPast() {
    if (cur && !guest) { var rt = cur; setTimeout(function () { if (cur === rt) recheck(rt); }, 1500); }
    var l = guest ? [] : trips.filter(over).sort(byStart).reverse(), next = cur || guest ? [] : trips.filter(function (t) { return !over(t); }).sort(byStart);
    $('past').hidden = !l.length; $('past-sum').textContent = '지난 여행 (' + l.length + ')'; tripRows($('past-list'), l);
    $('mine').hidden = !next.length; tripRows($('mine-list'), next);
  }
  function dayName(i) { var d = dayDate(i); return (i + 1) + '일차' + (d ? ' ' + (d.getMonth() + 1) + '/' + d.getDate() + '(' + DAYS[d.getDay()] + ')' : ''); }

  /* ---- screen ---- */
  var map = K.tiles(L.map('map', { zoomSnap: 0.25 }).setView([37.5, 127], 3)); var inView = []; K.split(map, function () { return inView; }); window.TripMap.start(map);
  var layer = L.layerGroup().addTo(map);
  // the whole screen for the map, to see names and addresses
  $('big').addEventListener('click', function () {
    var on = document.body.classList.toggle('m-wide'); this.setAttribute('aria-pressed', String(on)); this.textContent = on ? '일정 보기' : '크게 보기';
    map.invalidateSize({ animate: false }); if (inView.length) { var z = map.getSize(); map.fitBounds(inView, { padding: [Math.min(90, z.x / 6), Math.min(90, z.y / 6)], maxZoom: 16, animate: false }); }
  });
  // the airport at home is in the list, but would stretch the map of a day at the other end
  function away(s) { return !!s.of && !!cur && cur.lat != null && s.lat != null && map.distance(at(s), [cur.lat, cur.lng]) > 400000; }
  function placed(list) { return list.filter(function (s) { return s.lat != null && !away(s); }); }
  function at(s) { return [s.lat, s.lng]; }
  // from one airport to another they fly: no streets, no driving time. Nor is a long way to or from an airport driven when the other end is not on file
  function port(s) { var b = origin(s); return b ? b.type === 'air' : /(공항|空港|airport)\s*(\([A-Z]{3}\))?(\s*(제?\s*\d?\s*(여객)?터미널|terminal)\s*\w{0,2})?( 출발| 도착)?$/i.test(s.name || ''); }
  // a plane leaves from here / lands here: a booking, or a stop that says so. "출발" with want is where a drive starts, after landing
  function takeoff(s) { return port(s) && (s.of ? /:a$/.test(s.of) : !s.want && / 출발$/.test(s.name)); }
  function landing(s) { return port(s) && (s.of ? /:z$/.test(s.of) : / 도착$/.test(s.name)); }
  var sky = {};                                            // stops reached by air because an airport without a place on the map lies before them
  function skies(list) { var up = false; list.forEach(function (s) { if (s.lat == null) { if (port(s)) up = true; return; } if (up) sky[s.id] = 1; else delete sky[s.id]; up = false; }); }
  function flies(a, b) {
    var d = map.distance(at(a), at(b)), p = port(a), q = port(b);
    return d > 5000 && ((p && q) || takeoff(a) || landing(b) || (!!sky[b.id] && d > 100000) || ((p || q) && d > 300000) || (d > 300000 && byAir()) || (d > 100000 && homey(a) !== homey(b) && cur.days[day].some(port)));
  }
  // a trip with a flight in it: hotel and home are not joined by road
  function byAir() { return !!cur && (cur.info.some(function (b) { return b.type === 'air'; }) || cur.days.some(function (d) { return d.some(port); })); }
  function homey(s) { return /^(집|귀가)( |$)/.test(s.name || '') || (s.lat != null && atHome(at(s))); }
  // the airport of that day on the side of home: where they land coming back, or leave from going out
  function homePort(list, back) { var h = list.filter(homey)[0] || home(); return h && h.lat != null ? list.filter(function (s) { return s.lat != null && s.time && (back ? landing(s) : takeoff(s)) && map.distance(at(s), at(h)) < 150000; }).sort(byTime)[back ? 'pop' : 'shift']() || null : null; }
  // airports are put where they are, by name: one without a place would be skipped, and hotel and home joined across it
  function ground(trip) {
    var n = 0, h = home(), c = trip.lat != null ? [trip.lat, trip.lng] : null;
    trip.days.forEach(function (d) { d.forEach(function (s) {
      if (!port(s) || s.pin === 'user') return; var b = origin(s), own = b && (/:a$/.test(s.of) ? b.from : b.to), l = window.Airports.find(s.name.replace(ENDING, ''), c); if (!l.length && own) l = window.Airports.find(own, c);
      var x = l.length === 1 ? l[0] : l.filter(function (y) { return (c && map.distance(y.p, c) < 150000) || (h && map.distance(y.p, at(h)) < 150000); })[0]; if (!x) return;
      if (s.lat == null || (l.length === 1 && map.distance(at(s), x.p) > 6000)) { s.lat = x.p[0]; s.lng = x.p[1]; s.pin = 'ok'; s.near = ''; n++; }
    }); });
    return n;
  }
  /* what an earlier version put in by road on the day of the flight: home before the plane has landed, or leaving the hotel after it left */
  function mend(trip) {
    var n = 0; trip.days.forEach(function (d, i) {
      var z = homePort(d, true), up = d.filter(function (s) { return takeoff(s) && s.time; }).sort(byTime)[0];
      if (z) d.forEach(function (s) { if ((s.want === '도착' || (!s.want && !/출발/.test(s.name) && !homePort(d, false))) && !s.book && homey(s) && s.time && s.time < z.time) { s.time = up5(mins(z.time) + 30 + map.distance(at(z), at(s)) / 800); s.memo = ''; n++; } });
      if (z && up) trip.days[i] = d.filter(function (s) { var go = s.want === '출발' && !s.book && !port(s) && !homey(s) && s.time > up.time && s.time < z.time; if (go) n++; return !go; });
    });
    return n;
  }
  function atHome(p) { var h = home(); return !!h && map.distance(p, [h.lat, h.lng]) < 200; }
  function priv(s) { return /^(출발|도착)$/.test(s.want) && /^(집|귀가|지금 위치)( |$)/.test(s.name) || (s.lat != null && s.id[0] !== 'c' && atHome(at(s))); }      // home and the present spot stay out of shared links
  function gmap(s) {
    var bk = origin(s); if (bk && !s.link) return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(s.name.replace(ENDING, '') + (bk.type !== 'air' && s.addr ? ' ' + s.addr : ''));
    return s.link || 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(s.name + (s.addr ? ' ' + s.addr : cur.place ? ' ' + cur.place : ''));
  }
  /* the list of trips, in short on the map: where, when, how long. Past trips only while their list is open, or when there are no others */
  function overview() {
    function span(t) {
      if (!t.start) return '날짜 미정'; var p = t.start.split('-'), a = new Date(+p[0], p[1] - 1, +p[2]), z = new Date(+p[0], p[1] - 1, +p[2] + t.days.length - 1), y = a.getFullYear() === new Date().getFullYear() ? '' : a.getFullYear() + '.';
      return y + (a.getMonth() + 1) + '.' + a.getDate() + (t.days.length > 1 ? '~' + (z.getMonth() === a.getMonth() ? '' : (z.getMonth() + 1) + '.') + z.getDate() : '');
    }
    var next = trips.filter(function (t) { return !over(t); }), l = (next.length && !$('past').open ? next : trips.slice()).sort(byStart), out = [];
    l.forEach(function (t) {
      var all = [].concat.apply([], t.days), known = all.filter(function (s) { return !priv(s); }), p = t.lat != null ? t : placed(known)[0] || placed(t.info || [])[0]; if (!p) return;
      var some = known.filter(function (s) { return s.kind !== 'move' && s.kind !== 'stay'; }).map(function (s) { return s.name; }).filter(function (n, i, a) { return a.indexOf(n) === i; });
      out.push({ name: t.place, time: span(t), where: t.days.length + '일 · ' + all.length + '곳' + (some.length ? ' · ' + some.slice(0, 2).join(', ') + (some.length > 2 ? ' 등' : '') : ''), kind: over(t) ? 'move' : 'food', icon: '🧳', lat: p.lat, lng: p.lng, n: 0, open: function () { showTrip(t); } });
    });
    // the short way around: Seoul and California are neighbors across the Pacific
    var w = out.map(function (o) { return o.lng; }), far = function (l) { return Math.max.apply(null, l) - Math.min.apply(null, l); }, e = w.map(function (x) { return x < 0 ? x + 360 : x; });
    if (out.length && far(e) < far(w)) out.forEach(function (o, i) { o.lng = e[i]; });
    inView = out.map(at); if (!out.length) return;
    var z = map.getSize(), pad = [Math.min(110, z.x / 6), Math.min(80, z.y / 6)], fit = inView, soon = out.filter(function (o) { return o.kind === 'food'; });
    if (map.getBoundsZoom(L.latLngBounds(fit), false, L.point(pad).multiplyBy(2)) < 2) fit = (soon.length ? soon : out.slice(-1)).map(at);      // too far apart for a small map: the ones to come
    map.fitBounds(fit, { padding: pad, maxZoom: 10, animate: false }); window.TripMap.draw(out, [], function () {});
  }
  $('past').addEventListener('toggle', function () { if (!cur) { window.TripMap.clear(); overview(); } });
  function render() {
    $('trip').hidden = $('trip-bar').hidden = !cur; $('guest').hidden = !guest; $('chat').style.display = $('chat-split').style.display = cur && !guest ? '' : 'none';
    $('chat-form').style.display = guest ? 'none' : ''; $('chat-in').placeholder = cur ? dayName(Math.min(day, cur.days.length - 1)) + ' · 예: 점심은 라멘' : '예: 교토 2박 3일 일정 짜줘';      // always there, also on the list of trips
    $('chat').parentNode.classList.toggle('solo', !cur || guest);
    layer.clearLayers(); window.TripMap.clear(); renderPast();
    if (cur && !guest) shut(false);
    if (!cur) { overview(); if (shut() && !$('mine').hidden) return; msg(trips.length ? '다가오는 여행이 없어요. + 새 여행을 누르면 캘린더의 예약부터 찾아요.' : '아직 여행이 없어요. + 새 여행을 누르면 캘린더의 비행기, 호텔, 렌트카부터 찾아요.'); return; }
    day = Math.min(day, cur.days.length - 1);
    var sel = $('trips'); sel.textContent = '';
    (guest ? [cur] : trips.filter(function (t) { return !over(t) || t === cur; }).sort(byStart)).forEach(function (t) { var o = el('option', '', t.place + (t.start ? ' · ' + t.start.replace(/-/g, '.') : '') + (over(t) ? ' (지난 여행)' : '')); o.value = t.id; sel.appendChild(o); });
    sel.value = cur.id;
    $('t-info').textContent = cur.days.length + '일 · ' + cur.days.reduce(function (n, d) { return n + d.length; }, 0) + '곳';
    ['t-edit', 'add', 'plan', 'suggest', 'nearby', 'tidy'].forEach(function (id) { $(id).style.display = guest ? 'none' : ''; });
    showChat();

    var box = $('days'); box.textContent = '';
    cur.days.forEach(function (d, i) {
      var b = btn('', dayName(i), function () { day = i; msg(''); render(); });
      b.setAttribute('aria-pressed', String(i === day)); box.appendChild(b);
    });

    if (!guest) { if (weave(cur) + ground(cur) + mend(cur)) save(); lean(cur); }
    renderInfo();
    var list = cur.days[day].sort(byTime), ol = $('stops'), prev = null, n = 0, evs = events(day), drawn = [], legRows = [];
    function before(time) { while (evs.length && (time == null || evs[0].time <= time)) ol.appendChild(evRow(evs.shift())); }
    ol.textContent = ''; skies(list);
    if (!list.length && !evs.length) ol.appendChild(el('li', 't-leg', '')).appendChild(el('span', '', guest ? '일정이 없어요.' : '비어 있어요. 하루 추천을 누르거나 장소를 추가하세요.'));
    list.forEach(function (s) {
      before(s.time || null);
      var on = s.lat != null;
      if (on) {
        n++;
        if (prev) { var leg = el('li', 't-leg'), txt = el('span', '', sky[s.id] ? '' : '↓ ' + (flies(prev, s) ? '✈️ 비행기로 이동' : '직선거리 ' + K.far(map.distance(at(prev), at(s))))); leg.appendChild(txt); if (!sky[s.id]) ol.appendChild(leg); legRows.push({ txt: txt, a: prev, b: s }); }
        drawn.push({ name: s.name, time: s.time, where: s.addr || s.near, kind: s.kind, lat: s.lat, lng: s.lng, n: n, icon: face(s, true), book: s.book, map: gmap(s), show: function () { $('s-' + s.id).scrollIntoView({ behavior: 'smooth', block: 'center' }); } });
        prev = s;
      }
      ol.appendChild(row(s, on ? n : 0));
    });
    before(null);
    var known1 = list.filter(function (s) { return s.lat != null; }), pts = known1.map(at), am = hotel(day - 1), pm = hotel(day), last1 = known1[known1.length - 1];
    if (pm && last1 && takeoff(last1) && map.distance(at(last1), at(pm)) < 150000) pm = null;      // they have flown: no way back to the hotel
    // on a trip by plane the night's hotel is not drawn to or from home
    if (pm && last1 && byAir() && (homey(last1) || landing(last1)) && map.distance(at(last1), at(pm)) > 100000) pm = null;
    if (am && known1[0] && byAir() && (homey(known1[0]) || sky[known1[0].id]) && map.distance(at(known1[0]), at(am)) > 100000) am = null;
    var near1 = placed(list), flown = known1.some(function (s, i) { return i && flies(known1[i - 1], s); });
    if (flown && cur.lat != null) near1 = near1.filter(function (s) { return map.distance(at(s), [cur.lat, cur.lng]) < 400000; });
    var view = (near1.length ? near1 : known1).map(at);      // the far airport is drawn, but not what the map shows first
    [am, pm].forEach(function (h, i) {
      if (!h || (i && h === am)) return;
      if (!drawn.some(function (d) { return map.distance([d.lat, d.lng], at(h)) < 30; })) drawn.push({ name: h.name, time: '', where: h.addr, kind: 'stay', lat: h.lat, lng: h.lng, n: 0, map: 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(h.name + ' ' + (h.addr || cur.place)) });
      view.push(at(h));
    });
    // Google Maps gets the longest part that goes by road; the day starts and ends at the hotel
    var mineStart = startHere(day), way = [], run1 = [], nodes = known1.slice();
    if (nodes.length && mineStart) nodes.unshift({ name: '', lat: mineStart[0], lng: mineStart[1] }); else if (nodes.length && am) nodes.unshift(am);
    if (pts.length && pm && map.distance(pts[pts.length - 1], at(pm)) > 50) nodes.push(pm);
    nodes.forEach(function (s, i) { if (i && flies(nodes[i - 1], s)) run1 = []; run1.push(at(s)); if (run1.length > way.length) way = run1.slice(); });
    inView = view;
    var z = map.getSize(), pad = Math.min(64, Math.round(Math.min(z.x, z.y) / 6));                      // room for the labels; a small map cannot spare it
    if (view.length) map.fitBounds(view, { padding: [pad, pad], maxZoom: 15, animate: false });
    else if (cur.lat != null) map.setView([cur.lat, cur.lng], 12, { animate: false });
    // the drawn way starts and ends at the hotel too; the leg texts in the list belong to the stops between
    var road = known1.slice(), off = 0; if (pts.length && am && map.distance(at(am), pts[0]) > 50) { road.unshift(am); off = 1; } if (pts.length && pm && map.distance(at(pm), pts[pts.length - 1]) > 50) road.push(pm);
    window.TripMap.draw(drawn, road.map(at), function (l) { legRows.forEach(function (t, i) {
      var x = l[i + off]; if (!x || x.mode === 'air') return;
      ride1[t.a.id + t.b.id] = Math.round(x.s / 60);
      var gap = t.a.time && t.b.time ? mins(t.b.time) - mins(t.a.time) : null, short = gap != null && x.s / 60 > gap + 2;
      t.txt.textContent = '↓ ' + window.TripMap.legText(x) + (short ? ' ⚠️ 시간이 ' + Math.ceil(x.s / 60 - gap) + '분 모자라요' : ''); t.txt.classList.toggle('t-short', short);
    }); }, road.map(function (s, i) { var b = road[i + 1]; return !!b && flies(s, b) && (sky[b.id] ? 'none' : true); }));
    addresses(list);
    $('dir').style.display = way.length > 1 ? '' : 'none';
    if (way.length > 1) $('dir').href = directions(way);
    $('tidy').disabled = near1.length < 3;
    renderBooks();
  }
  var ride1 = {};                                          // minutes between two stops, as last measured
  // stops without an address get one from the map, one a second
  var asked = {};
  function addresses(list) {
    var trip = cur, want = list.filter(function (s) { return s.lat != null && !priv(s) && !s.addr && !s.near && !asked[s.id + s.lat]; }), got = 0;
    want.reduce(function (p, s) {
      asked[s.id + s.lat] = 1;
      return p.then(function () { return window.TripMap.address(at(s)); }).then(function (a) { if (a) { s.near = str(a, 120); got++; } }).catch(function () { /* it stays without */ });
    }, Promise.resolve()).then(function () { if (!got) return; if (!guest && trips.indexOf(trip) >= 0) save(); if (cur === trip && !working && !document.querySelector('dialog[open]')) render(); });
  }
  function directions(pts) {
    var s = pts.map(function (p) { return p.join(','); });
    return 'https://www.google.com/maps/dir/?api=1&origin=' + s[0] + '&destination=' + s[s.length - 1] + (s.length > 2 ? '&waypoints=' + encodeURIComponent(s.slice(1, -1).slice(0, 9).join('|')) : '');
  }
  function badge(s) { var bk = origin(s), c = bk && bk.code || s.code; return el('span', 't-book ' + (s.book === 'done' ? 't-done' : 't-need'), s.book === 'done' ? '예약함' + (c ? ' · ' + c : '') : '예약해야 함'); }
  function bookLinks(box, s) {
    var bk = origin(s), cal = bk && bk.cal || s.cal, tel = s.tel || bk && bk.tel;
    if (cal && !guest) box.appendChild(link('📅 캘린더 예약', cal));
    if (bk && bk.web) box.appendChild(link('예약 확인', bk.web));
    if (bk && bk.type === 'air') box.appendChild(link('운항 상태', 'https://www.google.com/search?q=' + encodeURIComponent(bk.name + ' flight status')));
    if (bk && !guest) box.appendChild(btn('', '예약 내용', function () { openInfo(bk); }));
    if (tel) { var a = el('a', '', '전화'); a.href = 'tel:' + tel.replace(/[^\d+]/g, ''); box.appendChild(a); }
    if (s.web) box.appendChild(link('홈페이지', s.web));
    box.appendChild(link('구글 맵', gmap(s)));
    if (s.book !== 'done' && ['food', 'cafe', 'do', 'see'].indexOf(s.kind) >= 0) box.appendChild(btn('', '예약 방법', function () { howTo(s); }));
  }
  function howTo(s) {
    var i = cur.days.findIndex(function (d) { return d.indexOf(s) >= 0; }), d = i >= 0 ? dayDate(i) : null;
    window.Booking.open({ name: s.name, kind: s.kind, lat: s.lat, lng: s.lng, tel: s.tel, web: s.web, map: gmap(s), city: cur.place, time: s.time, code: s.code,
      date: d ? d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2) : '' },
      guest ? null : function (code) { s.book = 'done'; if (code) s.code = code; save(); render(); msg(s.name + ' 예약을 표시했어요.'); });
  }
  function row(s, n) {
    var li = el('li'); li.id = 's-' + s.id;
    li.appendChild(el('span', 't-time', s.time || '-'));
    var b = el('div');
    b.appendChild(btn('p-name', (n ? n + '. ' : '') + face(s) + ' ' + s.name, function () { if (s.lat != null) map.setView(at(s), 16); }));
    var meta = [s.addr || s.near, s.lat == null ? s.pin === 'none' ? '⚠️ 확실한 위치를 못 찾았어요. 수정에서 주소를 넣어 주세요' : '위치 없음' : s.pin === 'area' ? '대략 위치' : ''].filter(Boolean).join(' · ');
    if (meta) b.appendChild(el('p', 'p-meta', meta));
    if (s.memo) b.appendChild(el('p', 'p-memo', s.memo));
    if (s.must) b.appendChild(el('span', 't-book t-must', '꼭 가기'));
    if (s.book) b.appendChild(badge(s));
    var ls = el('div', 'p-links'); bookLinks(ls, s);
    if (!guest) {
      if (s.auto && s.lat != null) ls.appendChild(btn('', '다른 곳', function () { swap(s, this); }));
      ls.appendChild(btn('', '수정', function () { openStop(s); }));
    }
    b.appendChild(ls); li.appendChild(b);
    return li;
  }
  function renderBooks() {
    var ul = $('book-list'), n = 0; ul.textContent = '';
    cur.days.forEach(function (d, i) {
      d.forEach(function (s) {
        if (s.book !== 'need') return;
        n++;
        var li = el('li'); li.appendChild(el('div', '', dayName(i) + (s.time ? ' ' + s.time : '') + ' · ' + s.name));
        var ls = el('div', 'p-links'); bookLinks(ls, s);
        if (!guest) ls.appendChild(btn('', '예약했어요', function () { s.book = 'done'; save(); render(); }));
        li.appendChild(ls); ul.appendChild(li);
      });
    });
    $('books').hidden = !n;
  }
  /* ---- flights, hotels, cars ---- */
  function dayOf(w) {                                      // which day of the trip a date falls on
    if (!w || !cur.start) return null;
    var a = w.slice(0, 10).split('-'), b = cur.start.split('-');
    return Math.round((Date.UTC(+a[0], a[1] - 1, +a[2]) - Date.UTC(+b[0], b[1] - 1, +b[2])) / 864e5);
  }
  function hotel(night) {                                  // where we sleep on the night after that day
    return cur.info.filter(function (b) { return b.type === 'stay' && b.lat != null && b.start && b.end && dayOf(b.start) <= night && night < dayOf(b.end); })[0] || null;
  }
  /* Bookings become stops of the plan: the airport, check-in and check-out, the car. The booking itself stays in info (the hotel nights and free hours
     come from there) and the stop leads to it. Each end is put in once: taken out by hand, it stays out. */
  var ENDING = / (출발|도착|체크인|체크아웃|차 빌리기|차 돌려주기)$/;
  function origin(s) { var id = s.of && s.of.slice(0, -2); return id && cur ? cur.info.filter(function (b) { return b.id === id; })[0] || null : null; }
  function face(s, only) { var b = origin(s); return b ? INFO[b.type].e : s.want && homey(s) ? '🏠' : s.kind === 'move' && port(s) ? '✈️' : only ? '' : kind(s.kind)[2]; }
  function thereSide(trip, b, p) {                         // is this end of the flight at the destination, not at home?
    var l = trip.info.filter(function (x) { return x.type === 'air' && x.start; }).map(function (x) { return utc(x.start); }).sort(), t = utc(b.start), mid = Date.parse(trip.start + 'T00:00Z') + trip.days.length * DAY / 2;
    return (t <= mid || (l.length > 1 && t === l[0])) === (p === 'z');
  }
  function endOf(trip, b, p, pos) {                        // what the stop says
    var w = p === 'a' ? b.start : b.end, note = '', line = b.type === 'air' && b.end && b.end <= b.start; if (!w || (line && p === 'z')) return null;      // line: across the date line it lands before it left
    var lng = pos ? pos[1] : b.type !== 'air' || thereSide(trip, b, p) ? trip.lng : null, ms = b.tz && lng != null ? shift(w, b.tz, lng) : utc(w);
    if (Math.abs(ms - utc(w)) >= 2 * 36e5) { w = new Date(ms).toISOString().slice(0, 16); note = ' 시각은 현지 시간으로 어림했어요. 표와 비교해 주세요.'; }
    var o = { i: Math.round((Date.parse(w.slice(0, 10)) - Date.parse(trip.start)) / DAY), time: w.slice(11), memo: note.trim(), addr: '', kind: 'move' };
    if (b.type === 'air') {
      var c = p === 'a' ? b.from : b.to, other = p === 'a' ? b.to : b.from;
      o.name = (c ? /공항|airport/i.test(c) ? c : c + ' 공항' : '공항') + (p === 'a' ? ' 출발' : ' 도착'); o.addr = c; o.memo = b.name + ' ' + o.time + (p === 'a' ? ' 출발' + (other ? ' → ' + other : '') + (line ? ', 현지 ' + b.end.slice(11) + ' 도착' : '') : ' 도착') + '.' + note;
    } else if (b.type === 'stay') { o.kind = 'stay'; o.name = b.name + (p === 'a' ? ' 체크인' : ' 체크아웃'); o.addr = b.addr; }
    else { o.name = (b.name.replace(/\s*(rental car|car rental|rent-?a-?car|car pick-?up|렌트카|렌터카)\s*/ig, ' ').trim() || b.name) + (p === 'a' ? ' 차 빌리기' : ' 차 돌려주기'); o.addr = p === 'a' ? b.from : b.to || b.from; if (p === 'z' && !b.to && b.from) o.memo = ('돌려주는 곳이 예약에 없어서 빌린 곳으로 넣었어요. ' + o.memo).trim(); }
    // no car before the plane has landed, no check-out after it left: the calendar often has only the day
    if (b.type !== 'air') trip.info.forEach(function (f) {
      if (f.type !== 'air' || thereSide(trip, f, 'z') !== (p === 'a')) return;
      var e = endOf(trip, f, p === 'a' ? 'z' : 'a'), t = e && e.i === o.i ? mins(e.time) + (p === 'a' ? b.type === 'car' ? 45 : 90 : b.type === 'car' ? -120 : -180) : null;
      if (t == null || t < 0 || t > 1435 || (p === 'a' ? t <= mins(o.time) : t >= mins(o.time))) return;
      o.time = up5(t); o.memo = (o.memo + ' 비행기 ' + e.time + (p === 'a' ? ' 도착' : ' 출발') + '에 맞춘 시간이에요.').trim();
    });
    o.name = str(o.name, 100); return o;
  }
  // mode: '' puts in what is new, 'day' also follows the dates, 'all' also the hour and name (after the booking was changed)
  function weave(trip, mode, only) {
    if (!trip.start) return 0; var n = 0;
    trip.info.forEach(function (b) {
      if (only && b !== only) return;
      ['a', 'z'].forEach(function (p) {
        var key = b.id + ':' + p, id = str('b' + p + b.id, 24), ex = null, k = -1;
        trip.days.forEach(function (d, i) { d.forEach(function (s) { if (!ex && (s.of === key || s.id === id)) { ex = s; k = i; } }); });
        if (!ex && b.wove.indexOf(p) >= 0) return;
        if (ex && !mode && ex.of && b.wove.indexOf(p) >= 0) return;
        var v = endOf(trip, b, p, ex && b.type === 'air' && ex.lat != null ? at(ex) : null), fits = v && v.i >= 0 && v.i < trip.days.length;
        if (!ex && !fits) return; n++;
        if (ex && !fits) { if (mode) { trip.days[k].splice(trip.days[k].indexOf(ex), 1); b.wove = b.wove.replace(p, ''); return; } }
        if (ex) {
          ex.of = key; ex.book = 'done';
          if (mode && k !== v.i) { trip.days[k].splice(trip.days[k].indexOf(ex), 1); trip.days[v.i].push(ex); }
          if (mode === 'all') { var place = b.type === 'air' && ex.addr === v.addr && ex.lat != null; ex.time = v.time; ex.memo = v.memo; if (!place) { ex.name = v.name; if (ex.addr !== v.addr && b.type !== 'stay' && ex.pin !== 'user') { ex.lat = ex.lng = null; ex.near = ex.pin = ''; delete hunted[ex.id]; } ex.addr = v.addr; } }
        } else if ((ex = alike(trip.days[v.i], b, p, v))) { ex.of = key; ex.book = 'done'; ex.auto = 0; }
        else trip.days[v.i].push(cleanStop({ id: id, name: v.name, kind: v.kind, time: v.time, addr: v.addr, memo: v.memo, book: 'done', of: key }));
        if (b.wove.indexOf(p) < 0) b.wove += p;
      });
    });
    // a booked table stays on its date too
    if (mode === 'day') [].concat.apply([], trip.days).filter(function (s) { return s.on; }).forEach(function (s) {
      var i = Math.round((Date.parse(s.on) - Date.parse(trip.start)) / DAY), k = trip.days.findIndex(function (d) { return d.indexOf(s) >= 0; });
      if (i >= 0 && i < trip.days.length && i !== k) { trip.days[k].splice(trip.days[k].indexOf(s), 1); trip.days[i].push(s); n++; }
    });
    return n;
  }
  // the same thing put in by hand or by the chat before: that one is kept
  function alike(list, b, p, v) {
    return list.filter(function (s) {
      if (s.of || !s.time || Math.abs(mins(s.time) - mins(v.time)) > 240 || / 복귀$/.test(s.name)) return false;
      if (b.type === 'air') return AIRPORT.test(s.name) && (p === 'z') === (s.want === '출발' || / 출발$/.test(s.name));
      return b.type === 'stay' && p === 'a' && s.want !== '출발' && ((s.lat != null && b.lat != null && map.distance(at(s), at(b)) < 150) || (flat(s.name).indexOf(flat(b.name)) >= 0 && flat(b.name).length > 3));
    })[0] || null;
  }
  function unweave(trip, b) { trip.days = trip.days.map(function (d) { return d.filter(function (s) { return !s.of || s.of.slice(0, -2) !== b.id; }); }); }
  function lean(trip) {                                    // a check-in stands where its hotel stands
    trip.days.forEach(function (d) { d.forEach(function (s) { var b = s.of && trip.info.filter(function (x) { return x.id === s.of.slice(0, -2); })[0]; if (b && b.type === 'stay' && s.pin !== 'user') { if (s.lat !== b.lat || s.lng !== b.lng) s.near = ''; s.lat = b.lat; s.lng = b.lng; s.addr = b.addr; s.pin = b.pin; } }); });
  }
  /* where the airports and rental desks are; only what is certain goes on the map */
  var hunted = {};
  function locateEnds(trip) {
    var l = []; trip.days.forEach(function (d, i) { d.forEach(function (s) { if (s.of && s.lat == null && !s.pin && !hunted[s.id]) l.push(s); }); });
    return l.reduce(function (q, s) {
      return q.then(function () {
        var b = cur === trip && !guest ? origin(s) : null; if (!b || b.type === 'stay' || s.lat != null) return;
        hunted[s.id] = 1; var p = s.of.slice(-1), there = b.type === 'car' || thereSide(trip, b, p), i = trip.days.findIndex(function (d) { return d.indexOf(s) >= 0; }), c = p === 'a' ? b.from : b.to;
        var twin = b.type === 'car' && p === 'z' && (!b.to || b.to === b.from) && [].concat.apply([], trip.days).filter(function (x) { return x.of === b.id + ':a' && x.lat != null; })[0];
        var job = twin ? Promise.resolve({ p: at(twin), name: '' }) : b.type === 'air' ? findAirport(c, i, p === 'a', there) : (AIRPORT.test(s.addr) || /^[A-Z]{3}$/.test(s.addr.trim())) && !/\d/.test(s.addr) ? findAirport(s.addr, i, p === 'a', true).then(function (r) { return r && { p: r.p, name: '' }; })
          : s.addr ? window.Match.find({ name: b.name, addr: s.addr, near: trip.lat != null ? [trip.lat, trip.lng] : null, city: '' }).then(function (r) { return r && { p: r.p, name: '', pin: r.level }; }) : Promise.resolve(null);
        return job.then(function (r) {
          if (!r || cur !== trip || s.lat != null || !trip.days.some(function (d) { return d.indexOf(s) >= 0; })) return;
          s.lat = r.p[0]; s.lng = r.p[1]; s.pin = r.pin || 'ok'; if (r.name) s.name = str(r.name + (p === 'a' ? ' 출발' : ' 도착'), 100);
          if (b.type === 'air' && b.tz) { var v = endOf(trip, b, p, r.p), k = trip.days.findIndex(function (d) { return d.indexOf(s) >= 0; }); if (v && v.i >= 0 && v.i < trip.days.length) { s.time = v.time; s.memo = v.memo; if (v.i !== k) { trip.days[k].splice(trip.days[k].indexOf(s), 1); trip.days[v.i].push(s); } } }
          save(); if (!working && !document.querySelector('dialog[open]')) render();
        });
      }).catch(function () { /* it stays without a place */ }).then(function () { return wait(1100); });
    }, Promise.resolve());
  }
  function findAirport(text, i, leaving, there) {
    var known1 = window.Airports.find(text, null); if (known1.length === 1) return Promise.resolve(known1[0]);      // a city with several is not a sure thing
    var code = window.Airports.code(text), by = code ? K.osm('nwr["aeroway"="aerodrome"]["iata"="' + code + '"]', 3).then(function (l) {
      var e = l[0], c = e && (e.center || e), p = c && K.okPos(c.lat, c.lon); return p && e.tags && e.tags.name ? { name: e.tags.name, p: p } : null;
    }).catch(function () { return null; }) : Promise.resolve(null);
    return by.then(function (r) { return r || !there ? r : airport(text || '공항', i, leaving); });
  }
  function events(i) {
    var out = [];
    cur.info.forEach(function (b) {
      var k = INFO[b.type], a = dayOf(b.start) === i, z = dayOf(b.end) === i, h = b.end.slice(11);
      if (b.type === 'air' && a && z && !b.wove) out.push({ time: b.start.slice(11), b: b, text: b.name + ' ' + [b.from, b.to].filter(Boolean).join(' → '), sub: h + ' 도착' + (b.tz ? '' : ' (현지 시각)') });
      else {
        if (a && b.wove.indexOf('a') < 0) out.push({ time: b.start.slice(11), b: b, text: b.name + ' ' + k.on, sub: b.from });
        if (z && b.wove.indexOf('z') < 0 && !(b.type === 'air' && b.end <= b.start)) out.push({ time: h, b: b, text: b.name + ' ' + k.off, sub: b.to });
      }
    });
    return out.sort(byTime);
  }
  function evRow(e) {
    var li = el('li', 't-ev'), b = el('div');
    li.appendChild(el('span', 't-time', e.time)); b.appendChild(el('p', 'p-memo', INFO[e.b.type].e + ' ' + e.text));
    if (e.sub) b.appendChild(el('p', 'p-meta', e.sub));
    li.appendChild(b); return li;
  }
  function pretty(w) { return w ? +w.slice(5, 7) + '/' + +w.slice(8, 10) + '(' + DAYS[new Date(w.slice(0, 10) + 'T12:00').getDay()] + ') ' + w.slice(11) : ''; }
  function renderInfo() {
    var ul = $('info-list'), g = $('info-find'); ul.textContent = ''; g.textContent = '';
    cur.info.sort(function (a, b) { return (a.start || '9') < (b.start || '9') ? -1 : 1; }).forEach(function (b) {
      var k = INFO[b.type], li = el('li');
      li.appendChild(el('div', 'p-name', k.e + ' ' + b.name));
      var r = [b.from, b.to].filter(Boolean).join(' → '); if (r) li.appendChild(el('p', 'p-meta', r));
      if (b.start) li.appendChild(el('p', 'p-meta', k.on + ' ' + pretty(b.start)));
      if (b.end) li.appendChild(el('p', 'p-meta', k.off + ' ' + pretty(b.end)));
      if (b.tz) li.appendChild(el('p', 'p-meta', '시각은 캘린더 시간대(' + b.tz + ') 기준이에요. 현지 시각은 표를 확인하세요.'));
      if (b.addr) li.appendChild(el('p', 'p-meta', b.addr));
      if (b.type === 'stay' && !guest) {
        if (b.lat != null && b.spot && b.pin !== 'user' && (!b.addr || b.pin === 'area')) li.appendChild(el('p', 'p-meta', '📍 ' + (b.pin === 'area' ? '대략 이 근처예요: ' : '지도 위치: ') + b.spot));
        else if (b.pin === 'none') li.appendChild(el('p', 'p-meta t-short', '⚠️ 확실한 위치를 못 찾아 지도에 안 넣었어요. 수정에서 주소를 넣어 주세요.'));
      }
      if (b.code) li.appendChild(el('p', 'p-memo', '예약 번호 ' + b.code));
      if (b.memo) li.appendChild(el('p', 'p-memo', b.memo));
      var ls = el('div', 'p-links');
      if (b.tel) { var a = el('a', '', '전화'); a.href = 'tel:' + b.tel.replace(/[^\d+]/g, ''); ls.appendChild(a); }
      if (b.web) ls.appendChild(link('예약 확인', b.web));
      if (b.type === 'air') ls.appendChild(link('운항 상태', 'https://www.google.com/search?q=' + encodeURIComponent(b.name + ' flight status')));
      else ls.appendChild(link('구글 맵', 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(b.name + ' ' + (b.addr || b.from || cur.place))));
      if (!guest) ls.appendChild(btn('', '수정', function () { openInfo(b); }));
      li.appendChild(ls); ul.appendChild(li);
    });
    $('info-sum').textContent = '비행기 · 호텔 · 렌트카' + (cur.info.length ? ' (' + cur.info.length + ')' : '');
    $('info').style.display = guest && !cur.info.length ? 'none' : '';
    $('info-add').style.display = g.style.display = guest ? 'none' : '';
    var on = cur.start ? ' ' + cur.start : '';
    g.appendChild(el('span', 'p-meta', '아직이면 찾아보기'));
    g.appendChild(link('항공권', 'https://www.google.com/travel/flights?q=' + encodeURIComponent('flights to ' + cur.place + on)));
    g.appendChild(link('호텔', 'https://www.google.com/travel/search?q=' + encodeURIComponent(cur.place + ' 호텔')));
    g.appendChild(link('렌트카', 'https://www.google.com/search?q=' + encodeURIComponent(cur.place + ' 렌트카' + on)));
  }
  var inf = null, itype = 'air', IF = ['name', 'from', 'to', 'addr', 'start', 'end', 'code', 'tel', 'web', 'memo'];
  function openInfo(b, type) {
    inf = b; itype = b ? b.type : type;
    var k = INFO[itype], v = b || {};
    $('info-title').textContent = k.t + (b ? ' 수정' : ' 추가');
    ['name', 'from', 'to', 'start', 'end'].forEach(function (f) { $('i-' + f + '-l').textContent = k[f] || ''; });
    $('i-route').style.display = k.from ? '' : 'none'; $('i-addr-box').style.display = itype === 'stay' ? '' : 'none';
    IF.forEach(function (f) { $('i-' + f).value = v[f] || ''; });
    if (!b && cur.start) {
      $('i-start').value = cur.start + (itype === 'stay' ? 'T15:00' : 'T10:00');
      var d = dayDate(itype === 'stay' ? Math.max(1, cur.days.length - 1) : cur.days.length - 1);
      if (itype !== 'air') $('i-end').value = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2) + (itype === 'stay' ? 'T11:00' : 'T18:00');
    }
    $('i-hint').textContent = k.hint || ''; $('i-err').textContent = ''; $('i-del').style.display = b ? '' : 'none';
    $('info-dlg').showModal(); $('info-dlg').scrollTop = 0;
  }
  document.querySelectorAll('[data-add]').forEach(function (b) { b.addEventListener('click', function () { openInfo(null, b.dataset.add); }); });
  $('i-cancel').addEventListener('click', function () { $('info-dlg').close(); });
  $('i-del').addEventListener('click', function () { unweave(cur, inf); cur.info = cur.info.filter(function (b) { return b !== inf; }); save(); $('info-dlg').close(); msg(''); render(); });

  /* from Google Calendar, through the user's own Apps Script (calendar.gs) */
  var calNew = false, CAL = 'places-calendar-url', calUrl = '', found = [];
  try { calUrl = localStorage.getItem(CAL) || ''; } catch (e) { /* storage off */ }
  // only real bookings: the script sends anything that might be travel, and this decides
  var CARS = /\b(hertz|avis|sixt|alamo|turo|europcar|thrifty)\b|롯데렌터카|쏘카/i, CARWORD = /rental car|car rental|rent-?a-?car|car (pick-?up|return|hire)|렌트카|렌터카|렌트 ?차/i, CARMAYBE = /\b(budget|enterprise|national|dollar)\b.*\b(rent|rental|car|pick-?up)\b/i;
  var HOTELS = /\b(hotel|hostel|motel|resort|airbnb|vrbo|ryokan|guest ?house|marriott|hilton|hyatt|sheraton|westin|hampton|courtyard|fairfield|residence inn|holiday inn|radisson|novotel|ibis|four seasons|ritz-carlton)\b|호텔|호스텔|모텔|리조트|펜션|숙소|숙박|에어비앤비|게스트하우스|료칸|민박/i;
  var EATS = /^(reservation|table|dinner|lunch|brunch|breakfast|supper)\b.*?\b(at|for)\b|^(dinner|lunch|brunch) ?@/i, EATWORD = /식당|레스토랑|맛집|점심|저녁|런치|디너|브런치|식사|오마카세|restaurant/i, EATAPP = /opentable|resy\.com|exploretock|yelp.*reservation|catchtable|캐치테이블|tabelog|테이블링/i;
  function sort(t, all, hrs, where, note) {                // 'air' | 'stay' | 'car' | 'eat' | ''
    if (/meeting|미팅|회의|회식|세미나|워크숍|workshop|webinar|review|sync\b|\b1:1\b|취소|cancel|하기$|알아보|검색|결제|payment|deadline|마감/i.test(t) && !/^(flight to|stay at) /i.test(t)) return '';
    if (/^flight (to|from) /i.test(t) || /항공편|비행기|항공권/.test(t) || (/flight|항공|air(lines?|ways)?\b|✈/i.test(t) && /\b([A-Z]{2}|[A-Z]\d|\d[A-Z])\s?\d{1,4}\b/.test(t))) return 'air';
    if (CARS.test(t) || CARWORD.test(t) || CARMAYBE.test(t)) return 'car';
    if (/^stay at /i.test(t)) return 'stay';
    if (HOTELS.test(t) && (all || hrs >= 8 || /check-?in|체크인/i.test(t))) return 'stay';       // dinner at a hotel is not a stay
    if (!all && hrs <= 5 && (EATS.test(t) || EATAPP.test(note || '') || (EATWORD.test(t) && (/예약|reserv/i.test(t) || where)))) return 'eat';
    return '';
  }
  var notes = {};                                          // booking texts whose address the rules could not read; never stored
  // the event itself in Google Calendar; an invitation from elsewhere has another id there, so then its day
  function calLink(e) {
    var id = str(e.id, 500).replace(/\/\d+$/, ''), own = /^([a-z0-9_]+)@google\.com$/i.exec(id), c = str(e.cal, 300);
    if (own && c && /^[\x21-\x7e]+$/.test(c)) return 'https://www.google.com/calendar/event?eid=' + btoa(own[1] + ' ' + c).replace(/=+$/, '');
    var d = /^(\d{4})-(\d\d)-(\d\d)/.exec(str(e.start, 16)); return d ? 'https://calendar.google.com/calendar/r/day/' + d[1] + '/' + +d[2] + '/' + +d[3] : '';
  }
  function fromCal(e, tz) {
    var t = str(e.title, 200), all = !!e.allDay, w = str(e.where, 200), note = str(e.note, 6000), m, s = str(e.start, 16), z = str(e.end, 16);
    var no = (note.match(/(?:confirmation|booking|reservation|예약|확인)\s*(?:number|code|no\.?|번호|#)?\s*[:：#]\s*([A-Z0-9-]{5,20})\b/i) || [])[1] || '';
    var hrs = all ? 24 : (Date.parse(z + ':00Z') - Date.parse(s + ':00Z')) / 36e5, type = sort(t, all, hrs, w, note);
    if (!type) return null;
    var b = { id: 'c' + hash(str(e.id, 500)), code: no, cal: calLink(e) };
    if (type === 'air') {
      m = t.match(/\b([A-Z]{2}|[A-Z]\d|\d[A-Z])\s?(\d{1,4})\b/);
      b.type = 'air'; b.name = m ? m[1] + m[2] : t; b.from = w;
      var to = t.match(/flight to ([^(]+)/i) || t.match(/^(.+?)행 (?:항공|비행)/); if (to) b.to = to[1].trim();
      if (!all && !e.local) b.tz = str(tz, 40);
    } else if (type === 'eat') {
      b.type = 'eat'; b.addr = w; b.name = t.replace(/^(reservation|table|dinner|lunch|brunch|breakfast|supper)\b.*?\b(at|for)\s+(?!\d+ )/i, '').replace(/^(dinner|lunch|brunch) ?@ ?/i, '').replace(/\s*(점심|저녁|런치|디너|브런치|식사)?\s*예약\s*$/, '').trim() || t;
      if (!e.zoned) b.tz = str(tz, 40);
    } else if (type === 'car') { b.type = 'car'; b.name = t; b.from = w; }
    else { b.type = 'stay'; b.name = t.replace(/^(stay at|hotel:?|check-?in:?)\s+/i, '').replace(/\s*(숙박|체크인)$/, ''); b.addr = w; }
    if (all) {                                             // an all-day end is the day after: right for a checkout, one too many for the rest
      var d = b.type === 'stay' ? z : new Date(Date.parse(z + 'T00:00Z') - 864e5).toISOString().slice(0, 10);
      s += b.type === 'stay' ? 'T15:00' : 'T10:00'; z = b.type === 'air' ? '' : d + (b.type === 'stay' ? 'T11:00' : 'T18:00');
    }
    if (type === 'stay' && hrs < 8) z = '';                // only the check-in hour is on the calendar
    // the address in the booking is used just as it stands: the place field when it has one, else the notes
    if (b.type === 'stay' || b.type === 'eat') {
      var wh = window.Match.inText(str(e.where, 500), b.name), nt = window.Match.inText(note, b.name);
      b.addr = wh.addr || (/\d/.test(w) ? w : nt.addr || w); b.tel = wh.tel || nt.tel;
    }
    if (!b.addr || !/\d/.test(b.addr)) { var raw = note.replace(/<br\s*\/?>|<\/(?:p|div|li|tr)>/gi, '\n').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').trim(); if (/\d/.test(raw) && raw.length > 15) notes[b.id] = (str(e.where, 500) + '\n' + raw).replace(/((?:confirmation|booking|reservation|itinerary|member|예약|확인)[^\n\d]{0,25})[A-Z0-9-]{5,20}/gi, '$1***').replace(/\b\d{8,}\b/g, '***'); }
    b.start = s; b.end = z;
    return cleanInfo(b);
  }
  function hash(s) { var h = 5381; for (var i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return h.toString(36); }
  var CALOFF = 'places-calendar-off';                      // calendars switched off; new ones start switched on
  function calOff() { try { return JSON.parse(localStorage.getItem(CALOFF)) || {}; } catch (e) { return {}; } }
  function list(ul, say) {
    ul.textContent = '';
    say(found.length ? '쓸 캘린더를 켜고, 넣을 예약을 고르세요. 여행 날짜와 겹치는 것은 미리 골라 뒀어요.' : '고른 캘린더에는 앞으로 1년 안에 비행기, 호텔, 렌트카, 식당 예약이 없어요.');
    found.forEach(function (b, i) {
      var li = el('li'), l = el('label', 't-check'), c = el('input'), x = el('span'), a = dayOf(b.start), z = b.end ? dayOf(b.end) : a, had = cur.info.some(function (o) { return o.id === b.id; }) || !!find(b.id);
      c.type = 'checkbox'; c.value = i; c.checked = !had && a != null && (b.type === 'eat' ? a >= 0 && a < cur.days.length : a <= cur.days.length && z >= -1);
      x.appendChild(el('strong', '', INFO[b.type].e + ' ' + b.name)); x.appendChild(el('span', 'p-meta', ' ' + pretty(b.start) + (had ? ' · 이미 있음' : '')));
      l.appendChild(c); l.appendChild(x); li.appendChild(l); ul.appendChild(li);
    });
    $('cal-ok').disabled = !found.length;
  }
  var AI = 'places-ai', ai = false;                         // the script has a Gemini key
  try { ai = !!calUrl && localStorage.getItem(AI) === '1'; } catch (e) { /* storage off */ }
  function setAi(on) { ai = on; try { localStorage.setItem(AI, on ? '1' : '0'); } catch (e) { /* this visit only */ } showAi(); }
  /* ---- settings: the Google connection and the backup in one place ---- */
  function openSet() { if (!$('set-dlg').open) $('set-dlg').showModal(); $('set-dlg').scrollTop = 0; showSet(true); }
  function showSet(check) {
    showBak(); showHome(); showLift(); if (check && calUrl) window.Sync.now();
    var on = !!calUrl, say = function (t) { $('set-msg').textContent = t; };
    $('set-cal').textContent = on ? '연결됨' : '연결 안 됨'; $('set-ai').textContent = ai ? '켜짐 (' + window.Brain.who() + ')' : on ? '꺼짐 (스크립트에 키 필요)' : '연결 안 됨';
    $('set-on').style.display = on ? 'none' : ''; $('set-off').style.display = $('set-check').style.display = on ? '' : 'none';
    $('set-pick').textContent = '';
    if (!on) return say('연결하면 비행기, 호텔, 렌트카를 캘린더에서 가져오고 AI와 채팅할 수 있어요.');
    if (!check) return;
    say('연결을 확인하는 중…');
    var asked = calUrl;
    readCal().then(function (d) {
      if (asked !== calUrl) return;
      $('set-ai').textContent = ai ? '켜짐 (' + window.Brain.who() + ')' : '꺼짐 (스크립트에 키 필요)';
      $('set-pick').textContent = ''; pickCals($('set-pick'), d, function (l) { say(d.evs.length ? '쓸 캘린더를 고르세요. 비행기·호텔·렌트카·식당 예약 ' + l.length + '개가 보여요.' : '앞으로 1년 안에 비행기, 호텔, 렌트카, 식당 예약이 없어요.'); });
    }).catch(function () { if (asked === calUrl) { $('set-cal').textContent = '연결됨 (지금은 응답 없음)'; say(CALERR); } });
  }
  function unlink() {
    if (!confirm('구글 캘린더' + (ai ? '와 AI' : '') + ' 연결을 끊을까요? 이미 가져온 예약은 여행에 그대로 남아요.')) return;
    calUrl = ''; found = []; dropCal();
    try { [CAL, CALOFF, AI, 'places-ai-who'].forEach(function (k) { localStorage.removeItem(k); }); } catch (x) { /* nothing kept */ }
    $('cal-url').value = ''; ai = false; showAi();
    if ($('cal-dlg').open) loadCal();
    if ($('set-dlg').open) { showSet(false); $('set-msg').textContent = '연결을 끊었어요. 구글 쪽까지 완전히 막으려면 Apps Script의 배포 관리에서 보관처리하세요.'; }
  }
  function showLift(v) { var l = K.lift(v); $('lift-now').textContent = '지금 ' + l.now + (l.more ? ' (직접 ' + (l.more > 0 ? '+' : '') + l.more + ')' : ' (자동)') + ' · ' + l.text; if (map) map.invalidateSize(); }
  $('lift-up').addEventListener('click', function () { showLift(K.lift().more + 20); });
  $('lift-down').addEventListener('click', function () { showLift(K.lift().more - 20); });
  $('lift-auto').addEventListener('click', function () { showLift(null); });
  $('gear').addEventListener('click', openSet);
  $('home-del').addEventListener('click', function () { setHome(null); });
  $('home-form').addEventListener('submit', function (e) {
    e.preventDefault(); var q = $('home-in').value.trim(); if (!q) return; $('home-now').textContent = '찾는 중…';
    locate(q, null).then(function (f) { if (!f) { $('home-now').textContent = '주소를 못 찾았어요. 번지와 도시까지 써 주세요.'; return; } $('home-in').value = ''; setHome({ addr: q, lat: f.p[0], lng: f.p[1] }); });
  });
  $('set-close').addEventListener('click', function () { $('set-dlg').close(); });
  $('set-on').addEventListener('click', function () { calNew = 'set'; $('cal-dlg').showModal(); loadCal(); });
  $('set-check').addEventListener('click', function () { showSet(true); });
  $('set-off').addEventListener('click', unlink);

  function showBak() {
    var t = window.Sync.status();
    $('set-bak').textContent = !calUrl ? '지금은 이 기기에만 저장돼요. 구글을 연결하면 맛집과 여행이 내 Drive에 자동으로 저장되고, 다른 기기에서도 똑같이 보여요.' : t.ok === false ? '⚠️ ' + t.text : '켜져 있어요. ' + (t.text || '저장하는 중…');
  }
  function showAi() {
    var p = $('chat-ai'); p.textContent = '';
    if (ai) { p.textContent = '✨ ' + window.Brain.who() + ' 연결됨'; p.appendChild(el('span', 'ai-more', '. 편하게 말해 주세요. 일정, 대화, 집 주소가 ' + (window.Brain.who() === '클로드' ? '앤트로픽으로(클로드가 안 되면 구글로)' : '구글로') + ' 전송됩니다.')); }
    else { p.appendChild(document.createTextNode('간단한 말만 알아들어요. ')); p.appendChild(btn('t-undo t-inline', 'AI 연결하기', function () { calNew = false; $('cal-dlg').showModal(); loadCal(); })); }
    $('cal-ai').textContent = !calUrl ? '' : ai ? '✨ ' + window.Brain.who() + ' 채팅이 켜져 있어요.' : 'AI 채팅은 꺼져 있어요. 켜려면 스크립트를 최신 코드로 바꾸고 GEMINI_KEY나 CLAUDE_KEY를 넣은 뒤 새 버전으로 배포하세요.';
  }
  // what is over is left out; in the middle of a trip its earlier bookings (the flight out) stay with it
  function current(evs) {
    var now = Date.now() - new Date().getTimezoneOffset() * 6e4;
    function end(b) { return Math.max(utc(b.start), b.end ? utc(b.end) : 0); }
    var keep = {};
    groups(evs.map(function (x) { return x.b; }).sort(function (a, b) { return a.start < b.start ? -1 : 1; })).forEach(function (g) {
      if (g.list.some(function (b) { return (b.type === 'stay' || b.type === 'car') && utc(b.start) <= now && end(b) >= now; })) g.list.forEach(function (b) { keep[b.id] = 1; });
    });
    return evs.filter(function (x) { return x.b.start && (end(x.b) >= now || keep[x.b.id]); });
  }
  /* what was found last time is shown at once, and checked against the calendar meanwhile */
  var CALKEEP = 'places-cal-keep', calNow = null;          // calNow: { url, at, p } the reading under way or just done
  function keptCal() {
    try { var k = JSON.parse(localStorage.getItem(CALKEEP)); if (!k || k.v !== 1 || k.url !== hash(calUrl)) return null; var evs = current(k.evs.map(function (x) { return { cal: str(x.cal, 300), b: cleanInfo(x.b) }; }).filter(function (x) { return x.b; })); return { cals: k.cals, evs: evs }; } catch (e) { return null; }
  }
  function dropCal() { calNow = null; try { localStorage.removeItem(CALKEEP); } catch (e) { /* storage off */ } }
  // show(result, old): perhaps twice, first with the kept one. fail() only when there is nothing to show
  function withCal(show, fail) {
    var k = keptCal(), was = k && JSON.stringify(k); if (k) show(k, true);
    return readCal().then(function (d) { show(d, false, was === JSON.stringify(d)); }, function (e) { fail(e, !!k); });
  }
  function readCal() {                                     // one reading serves everything that asks meanwhile
    if (calNow && calNow.url === calUrl && Date.now() - calNow.at < 30000) return calNow.p;
    var me1 = { url: calUrl, at: Date.now() }; me1.p = fetchCal().then(function (d) { me1.at = Date.now(); return d; }, function (e) { if (calNow === me1) calNow = null; throw e; });
    calNow = me1; return me1.p;
  }
  function fetchCal() {                                    // -> { cals, evs: [{ cal, b }] }
    var asked = calUrl;
    return fetch(calUrl).then(function (r) { return r.json(); }).then(function (d) {
      if (asked !== calUrl) throw new Error('unlinked');
      var cals = (Array.isArray(d.calendars) ? d.calendars : []).map(function (c) { return { id: str(c.id, 300), name: str(c.name, 80), n: 0 }; });
      var evs = d.events.map(function (e) { try { return { cal: str(e.cal, 300), b: fromCal(e, d.tz) }; } catch (x) { return null; } }).filter(function (x) { return x && x.b; });
      evs = current(evs);
      evs.forEach(function (x) { cals.forEach(function (c) { if (c.id === x.cal) c.n++; }); });
      try { localStorage.setItem('places-ai-who', d.who === 'claude' ? 'claude' : 'gemini'); } catch (e) { /* this visit only */ }
      setAi(!!d.ai); setTimeout(function () { fresh(evs); }, 0);
      var got = { cals: cals.sort(function (a, b) { return b.n - a.n; }), evs: evs };
      try { localStorage.setItem(CALKEEP, JSON.stringify({ v: 1, url: hash(asked), cals: got.cals, evs: got.evs })); } catch (e) { /* read again next time */ }
      return got;
    });
  }
  function pickCals(box, d, show) {                        // on/off buttons; show gets the bookings of the calendars that are on
    var off = calOff(); box.textContent = '';
    function on() {
      var seen = {};                                       // the same booking can sit in two calendars
      show(d.evs.filter(function (x) { return off[x.cal] || seen[x.b.id] ? false : (seen[x.b.id] = true); }).map(function (x) { return x.b; }).sort(function (a, b) { return a.start < b.start ? -1 : 1; }));
    }
    d.cals.filter(function (c) { return c.n; }).forEach(function (c) {       // calendars without bookings are not worth a button
      var b = btn('', c.name + ' ' + c.n, function () {
        if (off[c.id]) delete off[c.id]; else off[c.id] = 1;
        try { localStorage.setItem(CALOFF, JSON.stringify(off)); } catch (x) { /* this visit only */ }
        b.setAttribute('aria-pressed', String(!off[c.id])); on();
      });
      b.setAttribute('aria-pressed', String(!off[c.id])); box.appendChild(b);
    });
    on();
  }
  var CALERR = '캘린더를 읽지 못했어요. 인터넷 연결과, 배포할 때 액세스를 "모든 사용자"로 했는지 확인해 주세요.';
  function loadCal() {
    var ul = $('cal-list'), say = function (t) { $('cal-msg').textContent = t; };
    ul.textContent = ''; $('cal-pick').textContent = ''; found = [];
    $('cal-setup').style.display = calUrl ? 'none' : ''; $('cal-ok').style.display = $('cal-reset').style.display = calUrl ? '' : 'none'; $('cal-ok').disabled = true;
    showAi();
    if (!calUrl) return say('');
    say('캘린더를 읽는 중…');
    var asked = calUrl, trip = cur, first = true;
    withCal(function (d, old, same) {
      if (asked !== calUrl || cur !== trip || !$('cal-dlg').open) return;
      var note = old ? '\n지난번에 찾은 예약이에요. 새 예약이 있는지 확인하는 중…' : '';
      if (same) { $('cal-msg').textContent = $('cal-msg').textContent.split('\n')[0]; return; }
      // what was ticked or unticked by hand stays so
      var set = {}; if (!first) document.querySelectorAll('#cal-list input').forEach(function (c) { var b = found[+c.value]; if (b) set[b.id] = c.checked; }); first = false;
      pickCals($('cal-pick'), d, function (l) { found = l; list(ul, function (t) { say(t + note); }); document.querySelectorAll('#cal-list input').forEach(function (c) { var b = found[+c.value]; if (b && b.id in set) c.checked = set[b.id]; }); });
    }, function (e, kept) { if (asked === calUrl) say(kept ? $('cal-msg').textContent.split('\n')[0] + '\n새 예약은 지금 확인하지 못했어요.' : CALERR); });
  }

  /* a new trip starts from the calendar: bookings close in time become one suggested trip */
  var DAY = 864e5, chosen = [];
  function utc(w) { return Date.parse(w + ':00Z'); }
  function groups(l) {
    var out = [];
    l.filter(function (b) { return b.start && b.type !== 'eat'; }).forEach(function (b) {
      var g = out[out.length - 1], a = utc(b.start), z = Math.max(a, b.end ? utc(b.end) : 0);
      // a gap of up to 3 days still belongs together; so does a flight home within 3 weeks of a flight out with no hotel on file
      var near = g && (a - g.z <= 3 * DAY || (b.type === 'air' && g.list.length && g.list.every(function (x) { return x.type === 'air'; }) && !g.back && a - g.z <= 21 * DAY));
      if (!near) out.push(g = { z: z, list: [] }); else if (a - g.z > 3 * DAY) g.back = true;
      g.list.push(b); g.z = Math.max(g.z, z);
    });
    // a table joins a trip when it falls inside one; dinner near home does not make a trip
    l.filter(function (b) { return b.type === 'eat' && b.start; }).forEach(function (b) {
      var g = out.filter(function (x) { return utc(b.start) >= utc(x.list[0].start) && utc(b.start) <= x.z; })[0]; if (g) (g.eats = g.eats || []).push(b);
    });
    out.forEach(function (g) { g.list = g.list.concat(g.eats || []); });
    return out;
  }
  function guess(l) {
    var f = l.filter(function (b) { return b.type === 'air' && b.to; })[0], c = l.filter(function (b) { return b.type === 'car' && b.from; })[0], h = l.filter(function (b) { return b.type === 'stay'; })[0];
    return f ? f.to : h ? h.name : c ? c.from : l[0].name;
  }
  function span(l) {
    var a = l[0].start.slice(0, 10), z = a;
    l.forEach(function (b) { [b.start, b.end].forEach(function (w) { if (w && w.slice(0, 10) > z) z = w.slice(0, 10); if (w && w.slice(0, 10) < a) a = w.slice(0, 10); }); });
    return { a: a, z: z, n: Math.round((Date.parse(z) - Date.parse(a)) / DAY) + 1 };
  }
  function short(d) { return +d.slice(5, 7) + '/' + +d.slice(8, 10); }
  function loadGroups() {
    var say = function (t) { $('g-calmsg').textContent = t; }, ul = $('g-groups');
    ul.textContent = ''; $('g-pick').textContent = ''; $('g-connect').style.display = calUrl ? 'none' : '';
    if (!calUrl) return say('한 번 연결하면 캘린더의 비행기, 호텔, 렌트카로 여행을 바로 만들 수 있어요.');
    say('캘린더에서 예약을 찾는 중…');
    var asked = calUrl;
    withCal(function (d, old, same) {
      if (asked !== calUrl || !$('trip-dlg').open || editing) return;
      if (same || (!old && chosen.length)) { say($('g-calmsg').textContent.split('\n')[0]); return; }      // nothing new, or one is picked already
      pickCals($('g-pick'), d, function (l) {
        var have = {}, gs; ul.textContent = '';
        trips.forEach(function (t) { t.info.forEach(function (b) { have[b.id] = 1; }); t.days.forEach(function (d) { d.forEach(function (x) { have[x.id] = 1; }); }); });
        gs = groups(l).filter(function (g) { return g.list.some(function (b) { return !have[b.id]; }); });
        say((gs.length ? '어떤 여행을 만들까요?' : l.length ? '캘린더의 예약은 모두 여행에 들어 있어요.' : '캘린더에 앞으로의 비행기, 호텔, 렌트카 예약이 없어요.') + (old ? '\n새 예약이 있는지 확인하는 중…' : ''));
        gs.forEach(function (g) {
          var s = span(g.list), b = btn('t-group', '', function () { take(g.list, b); });
          b.appendChild(el('strong', '', guess(g.list)));
          b.appendChild(el('span', 'p-meta', short(s.a) + (s.z !== s.a ? ' ~ ' + short(s.z) : '') + ' · ' + g.list.map(function (x) { return INFO[x.type].e; }).join(' ')));
          b.setAttribute('aria-pressed', 'false'); ul.appendChild(el('li')).appendChild(b);
        });
      });
    }, function (e, kept) { if (asked === calUrl) say(kept ? $('g-calmsg').textContent.split('\n')[0] + '\n새 예약은 지금 확인하지 못했어요.' : CALERR); });
  }
  function take(l, b) {                                    // fill the form in; nothing is made until 만들기
    var s = span(l), n = guess(l), job = take.job = (take.job || 0) + 1;
    chosen = l.map(cleanInfo); gHere = null; $('g-err').textContent = '';
    document.querySelectorAll('.t-group').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
    $('g-place').value = n; $('g-date').value = s.a; $('g-days').value = Math.min(14, s.n);
    var ul = $('g-chosen'); ul.textContent = '';
    chosen.forEach(function (x) { ul.appendChild(el('li', '', INFO[x.type].e + ' ' + x.name + ' · ' + pretty(x.start))); });
    $('g-ok').scrollIntoView({ block: 'end', behavior: 'smooth' });
    // the hotel says best where the trip really is
    var h = chosen.filter(function (x) { return x.type === 'stay'; })[0];
    var fly = chosen.filter(function (x) { return x.type === 'air' && x.to; })[0];
    if (h) matchOne(h, null, fly ? fly.to : '').then(function (r) {
      var p = r && r.p; if (!p || job !== take.job) return;
      return K.nameAt(p).then(function (c) {
        if (job !== take.job || $('g-place').value !== n) return;      // already changed by hand
        $('g-place').value = c || n; gHere = { name: c || n, p: p, hotel: true };
      });
    }).catch(function () { /* the name from the ticket will do */ });
  }
  $('g-connect').addEventListener('click', function () { calNew = true; $('cal-dlg').showModal(); loadCal(); });

  /* arrival and departure decide which hours of a day are free */
  function shift(w, tz, lng) {                             // a calendar-zone time, moved to roughly local time at that longitude
    if (!tz || lng == null) return utc(w);
    try {
      var t = utc(w), p = new Date(new Date(t).toLocaleString('en-US', { timeZone: tz }) + ' UTC').getTime() - t;
      return t - p + Math.round(lng / 15) * 36e5;
    } catch (e) { return utc(w); }
  }
  function backBy(i) { return cur.days[i].reduce(function (t, s) { return s.want === '호텔 복귀' && s.time && s.time < t ? s.time : t; }, '99:99'); }
  function free(i) { return SLOTS.filter(function (s) { return isFree(i, s[0]) && s[0] < backBy(i); }); }
  function isFree(i, time) {
    var air = cur.info.filter(function (b) { return b.type === 'air' && b.start; }).sort(function (a, b) { return a.start < b.start ? -1 : 1; });
    if (!cur.start || !air.length) return true;
    var first = utc(air[0].start), out = air.filter(function (b) { return utc(b.start) - first < 1.25 * DAY; }), home = air.filter(function (b) { return out.indexOf(b) < 0; })[0], last = out[out.length - 1];
    if (!home && dayOf(air[0].start) > 0 && dayOf(air[0].start) >= cur.days.length - 1) { home = air[0]; last = null; }   // only the flight home is on file
    var from = last ? shift(last.end || last.start, last.tz, cur.lng) + 1.5 * 36e5 : -Infinity, to = home ? shift(home.start, home.tz, cur.lng) - 3 * 36e5 : Infinity;
    var base = Date.parse(cur.start + 'T00:00Z') + i * DAY;
    var t = base + mins(time) * 6e4;
    return t >= from && t <= to;
  }
  $('cal').addEventListener('click', function () { calNew = false; $('cal-dlg').showModal(); loadCal(); });
  $('cal-close').addEventListener('click', function () { $('cal-dlg').close(); });
  $('cal-setup').addEventListener('submit', function (e) {
    e.preventDefault(); var u = $('cal-url').value.trim();
    if (!/^https:\/\/script\.google\.com\/.+\/exec$/.test(u)) { $('cal-msg').textContent = 'https://script.google.com 으로 시작하고 /exec 로 끝나는 웹 앱 URL을 넣어 주세요.'; return; }
    calUrl = u; setTimeout(window.Sync.now, 1500); try { localStorage.setItem(CAL, u); } catch (x) { /* this visit only */ }
    if (calNew) { $('cal-dlg').close(); if (calNew === 'set') showSet(true); else loadGroups(); } else loadCal();
  });
  $('cal-reset').addEventListener('click', unlink);
  function seat(trip, eats) {                              // a booked table goes into its day; returns the ones that fit no day
    var miss = [];
    eats.forEach(function (b) {
      var w = b.start, note = b.memo, ms = shift(w, b.tz, trip.lng);
      if (b.tz && Math.abs(ms - utc(w)) >= 2 * 36e5) { w = new Date(ms).toISOString().slice(0, 16); note = '시각은 현지 시간으로 어림했어요. 예약 확인서와 비교해 주세요.'; }
      var i = trip.start ? Math.round((Date.parse(w.slice(0, 10)) - Date.parse(trip.start)) / DAY) : -1;
      if (i < 0 || i >= trip.days.length) { miss.push(b.name); return; }
      trip.days = trip.days.map(function (d) { return d.filter(function (s) { return s.id !== b.id; }); });
      // it takes the place of a suggested meal around the same time
      trip.days[i] = trip.days[i].filter(function (s) { return !(s.auto && !s.book && s.kind === 'food' && s.time && Math.abs(mins(s.time) - mins(w.slice(11))) < 100); });
      trip.days[i].push(cleanStop({ id: b.id, name: b.name, kind: 'food', time: w.slice(11), addr: b.addr, book: 'done', code: b.code, memo: note, tel: b.tel, cal: b.cal, on: w.slice(0, 10) }));
    });
    return miss;
  }
  /* a booking's place on the map: only what match.js can prove; otherwise it stays off the map and says so */
  function matchOne(b, near, city) {
    var text = notes[b.id]; if (text && !/\d/.test(b.addr) && window.Brain.on()) {
      delete notes[b.id];
      return window.Brain.readBooking(b.name, text).then(function (a) { if (a.addr) b.addr = a.addr; if (a.tel && !b.tel) b.tel = str(a.tel, 40); }, function () { /* then without */ }).then(function () { return matchOne(b, near, city); });
    }
    return window.Match.find({ name: b.name, addr: b.addr, near: near, city: city || '', google: window.Brain.on() ? window.Brain.where : null }).then(function (r) {
      b.pin = r ? r.level : 'none'; b.lat = r ? r.p[0] : null; b.lng = r ? r.p[1] : null; if ('spot' in b) b.spot = r ? str(r.text, 200) : ''; if ('near' in b) b.near = '';
      return r;
    });
  }
  function locateAll(trip, l) {
    return l.reduce(function (q, b) {
      return q.then(function () {
        var old = b.lat != null ? at(b) : null, stay = 'spot' in b, c = trip.lat != null ? [trip.lat, trip.lng] : null, name1 = b.name;
        // a town that was itself read off a wrong hotel is no help
        if (stay && old && c && map.distance(old, c) < 60000) c = null;
        var here = function () { return stay ? trip.info.indexOf(b) >= 0 : trip.days.some(function (d) { return d.indexOf(b) >= 0; }); };
        return matchOne(b, c, '').then(function (r) {
          if (b.name !== name1 || !here()) return;
          if (old && stay && (!r || map.distance(old, r.p) > 300)) moved(trip, b, old, r && r.p);
          save(); if (cur === trip) render();
        });
      }).catch(function () { /* no answer now: asked again next time */ }).then(function () { return wait(1100); });
    }, Promise.resolve());
  }
  // the hotel was somewhere else: what had been copied from it follows
  function moved(trip, b, old, now) {
    trip.days.forEach(function (d) { d.forEach(function (s) { if (s.lat != null && map.distance(at(s), old) < 60 && s.pin !== 'user') { s.lat = now ? now[0] : null; s.lng = now ? now[1] : null; s.near = ''; s.addr = b.addr; if (!now) s.pin = 'none'; } }); });
    if (!now) return;
    if (trip.lat != null && map.distance([trip.lat, trip.lng], old) < 60000 && map.distance(old, now) > 60000) {
      var name = trip.place; trip.lat = now[0]; trip.lng = now[1];
      K.nameAt(old, 'ko').then(function (o) { return o && o === name ? o : wait(1100).then(function () { return K.nameAt(old); }); }).then(function (o) { return o && o === name ? wait(1100).then(function () { return K.nameAt(now); }) : ''; }).then(function (n) { if (n && trip.place === name) { trip.place = n; save(); if (cur === trip) render(); } }).catch(function () { /* keeps its name */ });
    }
    var off = 0; trip.days.forEach(function (d) { d.forEach(function (s) { if (s.auto && s.lat != null && map.distance(at(s), now) > 150000) off++; }); });
    if (cur === trip) msg('"' + b.name + '" 위치를 바로잡았어요: ' + b.spot + (off ? '\n전 위치를 보고 추천한 ' + off + '곳이 남아 있어요. 채팅에 "추천 일정 다 빼줘"라고 쓰면 지워져요.' : ''));
  }
  function locateEats(trip) { var l = []; trip.days.forEach(function (d) { d.forEach(function (s) { if (s.book === 'done' && s.lat == null && !s.pin && s.id[0] === 'c') l.push(s); }); }); return locateAll(trip, l); }
  function locateStays(trip, add) { return locateAll(trip, add.filter(function (b) { return b.type === 'stay' && !b.pin; })); }
  // bookings placed before they were checked this way are checked once
  var rechecked = {}, calWait = !!calUrl;                  // the calendar is read first: an address there counts most
  function recheck(trip) {
    if (guest || rechecked[trip.id] || calWait) return; rechecked[trip.id] = 1;
    var l = trip.info.filter(function (b) { return b.type === 'stay' && !b.pin; }); trip.days.forEach(function (d) { d.forEach(function (s) { if (s.id[0] === 'c' && s.book === 'done' && !s.pin) l.push(s); }); });
    (l.length ? locateAll(trip, l) : Promise.resolve()).then(function () { return locateEnds(trip); });
  }
  // an address corrected in the calendar comes along
  function tried(id) { var l = {}; try { l = JSON.parse(localStorage.getItem('places-read')) || {}; if (id) { l[id] = 1; localStorage.setItem('places-read', JSON.stringify(l)); } } catch (e) { /* asked again next time */ } return l; }
  function fresh(evs) {
    if (guest) return; var n = 0, lk = {}; evs.forEach(function (x) { if (x.b.cal) lk[x.b.id] = x.b.cal; });
    trips.forEach(function (t) { t.info.concat.apply(t.info, t.days).forEach(function (o) { if (lk[o.id] && o.cal !== lk[o.id]) { o.cal = lk[o.id]; n++; } }); });
    evs.forEach(function (x) { var nt = !!notes[x.b.id] && !tried()[x.b.id]; if (!x.b.addr && !nt) return; trips.forEach(function (t) { var b = t.info.filter(function (o) { return o.id === x.b.id; })[0]; if (!b) t.days.forEach(function (d) { d.forEach(function (s) { if (s.id === x.b.id) b = s; }); }); if (b && x.b.tel && !b.tel) { b.tel = x.b.tel; n++; } if (b && nt && !/\d/.test(b.addr) && b.pin !== 'user') { tried(x.b.id); b.pin = ''; delete rechecked[t.id]; n++; } else if (b && x.b.addr && b.addr !== x.b.addr && b.pin !== 'user') { b.addr = x.b.addr; b.pin = ''; delete rechecked[t.id]; n++; } }); });
    if (n) { save(); if (cur) render(); }
  }
  $('cal-ok').addEventListener('click', function () {
    var trip = cur, add = [];
    document.querySelectorAll('#cal-list input:checked').forEach(function (c) { add.push(cleanInfo(found[+c.value])); });
    if (!add.length) { $('cal-msg').textContent = '넣을 예약을 골라 주세요.'; return; }
    var eats = add.filter(function (b) { return b.type === 'eat'; }), miss; add = add.filter(function (b) { return b.type !== 'eat'; });
    trip.info = trip.info.filter(function (o) { return !add.some(function (b) { if (b.id === o.id) b.wove = o.wove; return b.id === o.id; }); }).concat(add); weave(trip);
    miss = seat(trip, eats);
    save(); $('cal-dlg').close(); render(); msg('예약 ' + (add.length + eats.length - miss.length) + '개를 일정에 넣었어요.' + (miss.length ? ' 여행 날짜 밖이라 뺀 식당: ' + miss.join(', ') + '.' : '') + (trip.start ? '' : ' 여행 수정에서 시작하는 날을 넣으면 날짜별 일정에도 나와요.'));
    locateStays(trip, add).then(function () { return locateEats(trip); }).then(function () { return locateEnds(trip); });
  });
  $('info-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var v = { id: inf ? inf.id : K.newId(), type: itype }, trip = cur;
    IF.forEach(function (f) { v[f] = $('i-' + f).value.trim(); });
    if (!v.name) { $('i-err').textContent = '이름을 넣어 주세요.'; return; }
    // a flight may land "before" it left, across the date line
    if (itype !== 'air' && v.start && v.end && v.end <= v.start) { $('i-err').textContent = INFO[itype].end + '이 ' + INFO[itype].start + '보다 빨라요.'; return; }
    if (inf && inf.start === v.start && inf.end === v.end) v.tz = inf.tz;
    var same = inf && inf.name === v.name && inf.addr === v.addr;
    if (same) { v.lat = inf.lat; v.lng = inf.lng; v.pin = inf.pin; v.spot = inf.spot; }
    if (inf) { v.cal = inf.cal; v.wove = inf.wove; }
    v = cleanInfo(v);
    trip.info = trip.info.filter(function (b) { return b.id !== v.id; }).concat(v); weave(trip, 'all', v);
    save(); $('info-dlg').close(); if (!trip.start) $('info').open = true; msg(trip.start ? '' : '여행 수정에서 시작하는 날을 넣으면 날짜별 일정에도 나와요.'); render();
    if (itype !== 'stay') return locateEnds(trip);
    if (same && v.lat != null) return;
    msg('호텔 위치를 찾는 중…');
    var old = inf && inf.lat != null ? at(inf) : null;
    matchOne(v, trip.lat != null && !(old && map.distance(old, [trip.lat, trip.lng]) < 60000) ? [trip.lat, trip.lng] : null, trip.place).then(function (r) {
      if (trip.info.indexOf(v) < 0) return;
      if (r && old && map.distance(old, r.p) > 300) moved(trip, v, old, r.p);
      save(); if (cur === trip) { render(); msg(r ? '호텔을 지도에 표시했어요' + (r.level === 'area' ? ' (대략 위치)' : '') + ': ' + r.text : '저장했어요. 확실한 위치를 못 찾았으니 번지와 도시가 있는 주소를 넣어 보세요.'); }
    }).catch(function () { msg('저장했어요. 호텔 위치는 지금 못 찾았어요.'); });
  });

  $('close').addEventListener('click', function () {
    if (talking || working > 0) { msg('답이 나온 뒤에 닫아 주세요.'); return; }
    var was = cur, mine1 = !guest; if (guest) { guest = false; history.replaceState(null, '', location.pathname); }
    shut(true); cur = null; day = 0; offered = null; render(); document.querySelector('.p-side').scrollTop = 0;
    if (mine1) msg('"' + was.place + '" 여행을 닫았어요. 저장돼 있으니 아래에서 누르면 다시 열려요.');
  });
  $('trips').addEventListener('change', function () { var id = this.value; cur = trips.filter(function (t) { return t.id === id; })[0] || cur; day = 0; msg(''); render(); });

  /* ---- suggestions from OpenStreetMap (Overpass) ---- */
  function overpass(q) {
    return K.osm(q).then(function (l) { return l.map(fromOsm).filter(Boolean); });
  }
  function fromOsm(e) {
    var t = e.tags || {}, p = e.center || e, name = t.name;
    if (!name || p.lat == null) return null;
    var food = t.amenity === 'restaurant';
    // no star ratings in this data: being in Wikipedia, or keeping its contact details filled in, stands in for "well known"
    var score = (t.wikidata || t.wikipedia ? 3 : 0) + (t.website || t['contact:website'] ? 1 : 0) + (t.phone || t['contact:phone'] ? 0.5 : 0) + (t.opening_hours ? 0.5 : 0) + (t['name:ko'] ? 1 : 0) + (food && t.cuisine ? 0.5 : 0);
    return {
      name: name, kind: food ? 'food' : t.tourism === 'theme_park' || t.tourism === 'zoo' || t.tourism === 'aquarium' ? 'do' : 'see', lat: p.lat, lng: p.lon, score: score,
      tel: (t.phone || t['contact:phone'] || '').split(';')[0], web: (t.website || t['contact:website'] || '').split(';')[0],
      addr: [t['addr:housenumber'], t['addr:street'], t['addr:city']].filter(Boolean).join(' '),
      book: food && /^(yes|required|recommended)$/.test(t.reservation || '') ? 'need' : '', memo: t.cuisine && food ? t.cuisine.replace(/_/g, ' ').replace(/;/g, ', ') : '', auto: 1
    };
  }
  function around(m, p) { return '(around:' + m + ',' + p[0].toFixed(5) + ',' + p[1].toFixed(5) + ')'; }
  function sights(p, m) {
    var a = around(m, p);
    return overpass('nwr["tourism"~"^(attraction|museum|viewpoint|theme_park|zoo|aquarium|gallery)$"]["name"]["wikidata"]' + a + ';nwr["historic"~"^(castle|monument|palace|temple|ruins)$"]["name"]["wikidata"]' + a + ';nwr["leisure"~"^(park|garden)$"]["name"]["wikidata"]' + a + ';');
  }
  function foods(pts, m) { return overpass(pts.map(function (p) { return 'nwr["amenity"="restaurant"]["name"]' + around(m, p) + ';'; }).join('')); }
  function used() { var u = {}; cur.days.forEach(function (d) { d.forEach(function (s) { u[s.name] = 1; }); }); return u; }
  function best(list, p, u, perKm) {
    var top = null, v = -1e9;
    list.forEach(function (x) { if (u[x.name]) return; var s = x.score - map.distance(p, at(x)) / 1000 * perKm; if (s > v) { v = s; top = x; } });
    if (top) u[top.name] = 1;
    return top;
  }
  function stop(x, time) { var s = cleanStop(x); s.id = K.newId(); s.time = time; return s; }
  function myFood() {   // restaurants I rated 4 or 5 count as strong picks
    return mine.filter(function (p) { return p.kind === 'food' && p.lat != null && p.star >= 4; })
      .map(function (p) { return { name: p.name, kind: 'food', lat: p.lat, lng: p.lng, score: 6, link: p.link, addr: p.addr, memo: '가본 맛집 ' + '★'.repeat(p.star), auto: 1 }; });
  }
  var SLOTS = [['10:00', 1], ['12:00', 0], ['13:30', 1], ['15:30', 1], ['18:30', 0]];   // 1: a sight, 0: a meal
  // idx: days to fill; from: start here instead of the middle of town; hours(i): the free slots of day i
  // must: { day: [places] } that go in first; plain: only those, no suggestions
  function gaps(hours) { return function (i) { return hours(i).filter(function (s) { return apart(cur.days[i], s[0]) >= 45; }); }; }
  var working = 0;                                         // routes being built: do not swap the data underneath them
  function done(p) { working++; var f = function () { working--; }; p.then(f, f); return p; }
  function fill(idx, from, hours, must, plain) { return done(fill1(idx, from, hours, must, plain)); }
  function fill1(idx, from, hours, must, plain) {
    var trip = cur, c = from || [trip.lat, trip.lng], u = used(), plan = [], km = 1000;
    var free = {}, want = 0;
    idx = idx.filter(function (i) { free[i] = hours(i); want += free[i].filter(function (x) { return x[1]; }).length; return free[i].length || (must && must[i]); });
    if (!idx.length) { msg('이날은 추천을 넣을 빈 시간이 없어요. + 장소로 직접 넣을 수 있어요.'); return Promise.resolve(); }
    msg('가볼 곳을 찾는 중…');
    return (want && !plain ? sights(c, 8 * km).then(function (l) { return l.length >= want ? l : sights(c, 25 * km); }).catch(function (e) { if (must) return []; throw e; }) : Promise.resolve([])).then(function (l) {
      idx.forEach(function (i) {
        var mine = (must && must[i]) || [], eats = mine.filter(function (y) { return y.kind === 'food'; }), s = mine.filter(function (y) { return y.kind !== 'food'; });
        var slots = free[i], need = slots.filter(function (y) { return y[1]; }).length, x = s.length ? at(s[s.length - 1]) : eats.length ? at(eats[0]) : c;
        if (s.length > need) { slots = tight(i, s.length, slots); need = s.length; }
        for (var n = s.length; n < need; n++) { var b = plain ? null : best(l, x, u, n || from || mine.length ? 1 : 0.15); if (!b) break; s.push(b); x = at(b); }
        if (!from) s = shortest(s);
        // walk through the day: each meal goes near wherever we are by then
        var seq = [], k = 0, spot = s[0] ? at(s[0]) : c;
        if (from) spot = c;
        slots.forEach(function (t) {
          if (t[1]) { if (s[k]) { seq.push({ t: t[0], x: s[k] }); spot = at(s[k]); } k++; } else if (eats.length) seq.push({ t: t[0], x: eats.shift() });
          else if (!plain) seq.push({ t: t[0], near: spot });
        });
        eats.forEach(function (y, n) { seq.push({ t: n ? '20:30' : '16:30', x: y }); });
        if (seq.length && (s.length || !need || from)) plan.push({ i: i, seq: seq });
      });
      var pts = []; plan.forEach(function (p) { p.seq.forEach(function (q) { if (q.near) pts.push(q.near); }); });
      if (!plan.length) throw 'none';
      if (plain || !pts.length) return [];
      msg('맛집을 찾는 중…');
      return foods(pts, 700).then(function (f) { return f.length >= pts.length ? f : foods(pts, 2500); }).catch(function () { return null; });
    }).then(function (f) {
      var eat = (f || []).concat(myFood()), n = 0;
      plan.forEach(function (p) {
        p.seq.forEach(function (q) {
          var x = q.x || best(eat.filter(function (y) { return map.distance(q.near, at(y)) < 3000; }), q.near, u, 2);
          if (x) { trip.days[p.i].push(stop(x, q.t)); n++; }
        });
      });
      if (!n) throw f ? 'none' : 'busy';
      save(); render();
      msg((f ? '' : '맛집은 지금 못 찾았어요. ') + '추천을 넣었어요. 영업시간과 휴무일은 구글 맵에서 꼭 확인하세요.');
    }).catch(function (e) {
      render(); msg(e === 'none' ? '이 근처에서 추천할 곳을 못 찾았어요. + 장소로 직접 넣어 주세요.' : '추천 서버가 바쁘거나 연결이 안 돼요. 잠시 뒤 다시 눌러 주세요.');
    });
  }
  // more places than usual in one day: closer times, still clear of meals, flights and what is already there
  function tight(i, n, slots) {
    var t = { 4: ['09:30', '11:00', '13:30', '15:30'], 5: ['09:00', '10:30', '13:30', '15:00', '16:45'] }[n] || ['09:00', '10:00', '11:00', '13:15', '14:30', '15:45', '17:00', '20:00', '21:00', '21:45'];
    var ok = t.filter(function (x) { return isFree(i, x) && x < backBy(i) && apart(cur.days[i], x) >= 30; });
    for (var m = 9 * 60 + 15; ok.length < n && m < 22 * 60; m += 15) { var h = ('0' + Math.floor(m / 60)).slice(-2) + ':' + ('0' + m % 60).slice(-2); if (isFree(i, h) && ok.indexOf(h) < 0) ok.push(h); }
    while (ok.length < n) ok.push('22:00');                // no room left; show them at the end of the day
    return ok.slice(0, n).sort().map(function (x) { return [x, 1]; }).concat(slots.filter(function (x) { return !x[1]; })).sort(function (a, b) { return a[0] < b[0] ? -1 : 1; });
  }

  /* ---- a plan around the places you name ---- */
  function names(t) {                                      // one per line or comma; a pasted link stays whole, commas and all
    var l = []; t.split('\n').forEach(function (x) { l = l.concat(/https?:\/\//.test(x) ? x.match(/https?:\/\/\S+/)[0] : x.split(/[,、]/)); });
    return l.map(function (x) { return x.trim().replace(/^(?:[-*•]|\d+[.)])\s*/, ''); }).filter(Boolean).slice(0, 25);
  }
  function wait(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }
  function resolve(list, known) {                          // -> { ok: [places], no: [names] }
    var out = { ok: [], no: [], busy: false }, trip = cur;
    return list.reduce(function (p, n, k) {
      return p.then(function () {
        var url = /^https?:/.test(n) ? K.readMap(n) : null, name = url ? url.name : n, flat = name.replace(/\s/g, '');
        var old = known[flat] || mine.filter(function (m) { return m.lat != null && m.name.replace(/\s/g, '') === flat; })[0];
        if (url && url.pos) { out.ok.push({ name: name || '이름 없는 곳', kind: 'see', lat: url.pos[0], lng: url.pos[1], link: n }); return; }
        if (old) { out.ok.push(old); return; }
        if (!name) { out.no.push(n); return; }
        msg('가고 싶은 곳을 찾는 중… ' + (k + 1) + '/' + list.length);
        return K.lookup(name + ' ' + trip.place).then(function (r) { return r.length ? r : wait(1100).then(function () { return K.lookup(name); }); }).then(function (r) {
          var hit = r.filter(function (x) { var q = K.okPos(x.lat, x.lon); return q && (trip.lat == null || map.distance(q, [trip.lat, trip.lng]) < 2e5) && !(/^(city|state|country|administrative)$/.test(x.type) && trip.lat != null && map.distance(q, [trip.lat, trip.lng]) < 2000); })[0];
          if (!hit) { out.no.push(name); return; }
          out.ok.push({ name: name, kind: /^(restaurant|fast_food|bar|pub)$/.test(hit.type) ? 'food' : hit.type === 'cafe' ? 'cafe' : 'see', lat: +hit.lat, lng: +hit.lon, addr: str(hit.display_name, 200) });
        }).catch(function () { out.no.push(name); out.busy = true; }).then(function () { return k < list.length - 1 ? wait(1100) : null; });
      });
    }, Promise.resolve()).then(function () { return out; });
  }
  function tour(l, start) {                                // one short path through everything: nearest next, then uncross
    var left = l.slice(), o = [], p = start;
    while (left.length) { left.sort(function (a, b) { return map.distance(p, at(a)) - map.distance(p, at(b)); }); var x = left.shift(); o.push(x); p = at(x); }
    for (var again = true, n = 0; again && n < 30; n++) {
      again = false;
      for (var i = 0; i < o.length - 1; i++) for (var j = i + 1; j < o.length; j++) {
        var t = o.slice(0, i).concat(o.slice(i, j + 1).reverse(), o.slice(j + 1));
        if (length(t) < length(o) - 1) { o = t; again = true; }
      }
    }
    return o;
  }
  function split(o, days) {                                // cut the path into days: little walking, none overfull
    var n = o.length, D = days.length, best = [], from = [];
    for (var d = 0; d <= D; d++) { best.push([]); from.push([]); for (var k = 0; k <= n; k++) best[d][k] = d || k ? Infinity : 0; }
    for (d = 1; d <= D; d++) for (k = 0; k <= n; k++) for (var j = 0; j <= k; j++) {
      var c = k - j, over = Math.max(0, c - days[d - 1].room), v = best[d - 1][j] + length(o.slice(j, k)) + over * over * 4e4 + c * c * 700;
      if (v < best[d][k]) { best[d][k] = v; from[d][k] = j; }
    }
    var out = {};
    for (d = D, k = n; d > 0; d--) { j = from[d][k]; if (k > j) out[days[d - 1].i] = o.slice(j, k); k = j; }
    return out;
  }
  function planAround(list, extra) { return done(planAround1(list, extra)); }
  function planAround1(list, extra) {
    var trip = cur, known = {}, was;
    trip.days.forEach(function (d) { d.forEach(function (s) { if (s.must && s.lat != null) known[s.name.replace(/\s/g, '')] = s; }); });
    return resolve(list, known).then(function (r) {
      if (cur !== trip) return;
      var lost = r.no.length ? '못 찾은 곳: ' + r.no.join(', ') + (r.busy ? ' (검색이 잠깐 안 돼요. 잠시 뒤 다시 해 보세요). ' : ' (영어나 현지 이름으로 써 보세요). ') : '';
      if (!r.ok.length) { msg(lost); return; }
      was = trip.days;
      trip.days = trip.days.map(function (d) { return d.filter(function (s) { return s.book === 'done' || !(s.auto || s.must); }); });
      var have = used(), seen = {}, ok = r.ok.filter(function (x) { if (have[x.name] || seen[x.name]) return false; return (seen[x.name] = true); }).map(function (x) { return { name: x.name, kind: x.kind, lat: x.lat, lng: x.lng, addr: x.addr, link: x.link, tel: x.tel, web: x.web, memo: x.memo, book: x.book, code: x.code, must: 1 }; });
      if (trip.lat == null) { trip.lat = r.ok[0].lat; trip.lng = r.ok[0].lng; }
      var hours = function (i) { return free(i).filter(function (s) { return apart(trip.days[i], s[0]) >= 45; }); };
      var all = trip.days.map(function (d, i) { return i; }), days = all.map(function (i) { return { i: i, room: hours(i).filter(function (s) { return s[1]; }).length }; });
      var h = hotel(0) || hotel(1), must = split(tour(ok, startHere(0) || (h ? at(h) : [trip.lat, trip.lng])), days);
      return fill(all, null, hours, must, !extra).then(function () {
        var n = trip.days.reduce(function (a, d) { return a + d.filter(function (s) { return s.must; }).length; }, 0);
        if (ok.length && !n) { trip.days = was; save(); render(); return; }
        day = Math.max(0, trip.days.findIndex(function (d) { return d.some(function (s) { return s.must; }); })); render();
        var some = trip.days.some(function (d) { return d.some(function (s) { return s.auto; }); });
        msg(lost + '가고 싶은 곳 ' + n + '곳을 중심으로 짰어요. ' + (extra && !some ? '근처 추천과 맛집은 지금 못 찾았으니 잠시 뒤 하루 추천을 눌러 보세요. ' : '') + '영업시간과 휴무일은 구글 맵에서 꼭 확인하세요.');
      });
    });
  }
  $('plan').addEventListener('click', function () {
    var l = []; cur.days.forEach(function (d) { d.forEach(function (s) { if (s.must) l.push(s.name); }); });
    $('m-list').value = l.join('\n'); $('must-dlg').showModal();
  });
  $('m-cancel').addEventListener('click', function () { $('must-dlg').close(); });
  $('must-form').addEventListener('submit', function (e) {
    e.preventDefault(); var l = names($('m-list').value), b = $('plan'); if (!l.length) return;
    $('must-dlg').close(); b.disabled = true; planAround(l, true).then(function () { b.disabled = false; }, function () { b.disabled = false; });
  });
  function swap(s, b) {
    b.disabled = true; msg('다른 곳을 찾는 중…');
    var u = used(); (swap.no = swap.no || {})[s.name] = 1; Object.keys(swap.no).forEach(function (n) { u[n] = 1; });
    (s.kind === 'food' ? foods([at(s)], 1000) : sights(at(s), 5000)).then(function (l) {
      var x = best(l, at(s), u, 1);
      if (!x) { b.disabled = false; return msg('근처에 다른 곳이 없어요.'); }
      var n = stop(x, s.time); n.id = s.id; Object.keys(n).forEach(function (k) { s[k] = n[k]; });
      save(); render(); msg('바꿨어요.');
    }).catch(function () { b.disabled = false; msg('추천 서버가 바빠요. 잠시 뒤 다시 눌러 주세요.'); });
  }
  $('suggest').addEventListener('click', function () {
    var b = this;
    if (cur.lat == null) return msg('여행지 위치를 몰라요. 여행 수정에서 지역 이름을 다시 저장해 주세요.');
    if (cur.days[day].length && !confirm('지금 일정은 두고 빈 시간에 추천 장소를 더할까요?')) return;
    b.disabled = true; var p = startHere(day);
    fill([day], p, gaps(p ? todayLeft : free)).then(function () { b.disabled = false; });
  });

  /* from where I stand, for what is left of today */
  function hm(d) { return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }
  function todayLeft(i) { return todayHours().filter(function (s) { return isFree(i, s[0]); }); }
  function todayHours() {
    var now = new Date(), d = dayDate(day);
    if (d && d.toDateString() !== now.toDateString()) return SLOTS;
    var left = SLOTS.filter(function (s) { return s[0] > hm(now); });
    if (left.length) return left;
    var soon = new Date(Math.ceil((now.getTime() + 15 * 6e4) / 18e5) * 18e5);
    return [[soon.getDate() === now.getDate() ? hm(soon) : '23:30', 0]];
  }
  function whereAmI() {
    if (me.here) return Promise.resolve(me.here);
    return new Promise(function (ok, no) {
      if (!navigator.geolocation) return no();
      navigator.geolocation.getCurrentPosition(function (g) { ok([g.coords.latitude, g.coords.longitude]); }, no, { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 });
    });
  }
  function isToday(i) { var d = dayDate(i); return !!d && d.toDateString() === new Date().toDateString(); }
  function startHere(i) {                                  // today's route starts where I am, when I am in the area
    return !guest && me.here && isToday(i) && (cur.lat == null || map.distance(me.here, [cur.lat, cur.lng]) < 1e5) ? me.here : null;
  }
  var NOWHERE = '위치를 못 가져왔어요. 위치 권한을 확인해 주세요.';
  var seenHere = false, me = K.follow(map, $('locate'), msg, function () {
    if (!seenHere && cur && startHere(day)) { seenHere = true; render(); }
  });
  $('nearby').addEventListener('click', function () {
    var b = this, trip = cur, i = day; b.disabled = true; msg('내 위치를 찾는 중…');
    whereAmI().then(function (p) {
      if (cur !== trip || day !== i) return;
      if (trip.lat != null && map.distance(p, [trip.lat, trip.lng]) > 1e5 && !confirm('지금 ' + trip.place + '에서 멀리 있어요. 그래도 지금 있는 곳 주변으로 추천할까요?')) return msg('');
      me.start(false);
      return fill([i], p, gaps(todayLeft));
    }, function () { msg(NOWHERE); }).then(function () { b.disabled = false; });
  });
  var gHere = null;
  $('g-here').addEventListener('click', function () {
    var b = this, err = $('g-err'); b.disabled = true; err.textContent = '위치를 찾는 중…';
    whereAmI().then(function (p) {
      return K.nameAt(p).catch(function () { return ''; }).then(function (n) {
        var name = n || '내 주변'; $('g-place').value = name; gHere = { name: name, p: p }; err.textContent = '';
        if (!$('g-date').value) { var d = new Date(); $('g-date').value = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
      });
    }, function () { err.textContent = NOWHERE; }).then(function () { b.disabled = false; });
  });

  /* ---- chat: say what you want and it goes into the route (wish.js reads the words) ---- */
  function down() {
    var l = $('chat-log'); l.scrollTop = l.scrollHeight;
    if (document.body.classList.contains('m-wide')) $('big').click();            // the answer is in the list, not on the big map
    requestAnimationFrame(settle);
  }
  function settle() {
    var l = $('chat-log'), side = document.querySelector('.p-side'); $('chat').classList.toggle('talked', !!l.children.length); l.scrollTop = l.scrollHeight;
    var end = l.lastElementChild; if (end && end.offsetHeight > l.clientHeight) l.scrollTop += end.getBoundingClientRect().top - l.getBoundingClientRect().top;      // a long answer is read from its beginning
    if (!l.children.length || !side.clientHeight || !cur) return;
    var up = $('days').getBoundingClientRect().top - side.getBoundingClientRect().top; if (up > 8) side.scrollTop += up - 4;      // the day's plan stays in sight above the talk
  }
  function bubble(who, text) { var li = el('li', 't-say t-' + who, text); $('chat-log').appendChild(li); down(); return li; }
  function apart(list, time) { return list.reduce(function (n, s) { return s.time ? Math.min(n, Math.abs(mins(s.time) - mins(time))) : n; }, 999); }
  function openTime(i, kind) {                             // a natural hour with nothing in it yet
    var tries = { food: ['12:00', '18:30', '13:30', '20:00'], cafe: ['14:45', '11:15', '16:30', '10:00'] }[kind] || ['10:00', '13:30', '15:30', '17:00', '11:15', '20:00'], list = cur.days[i];
    var ok = tries.filter(function (t) { return isFree(i, t); });
    return ok.filter(function (t) { return apart(list, t) >= 45; })[0] || ok.filter(function (t) { return apart(list, t) >= 20; })[0] || ok[0] || tries[0];
  }
  function anchor(i, time, near) {                         // where we are around that time
    var h = hotel(i) || hotel(i - 1), list = placed(cur.days[i]).filter(function (s) { return s.time; }).sort(byTime);
    if (near === 'me') return whereAmI();
    if (near === 'hotel' && h) return Promise.resolve(at(h));
    var before = list.filter(function (s) { return s.time <= time; }), s = before[before.length - 1] || list[0] || h;
    return s ? Promise.resolve(at(s)) : cur.lat != null ? Promise.resolve([cur.lat, cur.lng]) : Promise.reject('where');
  }
  function put(i, x, o) {                                  // meals and exact times take over a suggested stop; booked ones stay
    var list = cur.days[i], out = null, s = stop(x, o.time);
    if (o.want) s.want = o.want.label;
    if (!o.solo && (o.slot || o.exact || o.swap)) list.forEach(function (y) {
      if (!out && y.auto && !y.book && y.time && Math.abs(mins(y.time) - mins(o.time)) < 60 && (y.kind === 'food') === (s.kind === 'food')) out = y;
    });
    if (out) { list.splice(list.indexOf(out), 1); if (!o.exact) s.time = out.time; }
    list.push(s);
    return dayName(i) + ' ' + s.time + '에 ' + s.name + (o.want && x.score != null ? ' (' + o.want.label + ')' : '') + ' 넣었어요.' + (out ? ' ' + out.name + ' 대신이에요.' : '') + (isFree(i, s.time) ? '' : ' 비행기 시간과 겹칠 수 있으니 확인하세요.');
  }
  function search(q, p) {                                  // walk outwards until something turns up
    return [1500, 6000, 25000].reduce(function (pr, m) {
      return pr.then(function (l) {
        return l.length ? l : K.osm(q.map(function (f) { return 'nwr["name"]' + f + around(m, p) + ';'; }).join(''), 400).then(function (r) { return r.map(fromOsm).filter(Boolean); });
      });
    }, Promise.resolve([]));
  }
  function byName(o, i) {
    return K.lookup(o.name + ' ' + cur.place).then(function (r) { return r.length ? r : K.lookup(o.name); }).then(function (r) {
      var hit = r.filter(function (x) { var p = K.okPos(x.lat, x.lon); return p && (cur.lat == null || map.distance(p, [cur.lat, cur.lng]) < 1.5e5); })[0];
      // the same chain in another town is not the one asked for
      if (hit && window.Match.covers(o.name, [hit.name, hit.display_name].join(' ')) < 0.5 && !/[가-힣]/.test(o.name) && !/^\d/.test(o.name)) hit = null;
      if (!hit && cur.lat != null) return K.search(o.name, [cur.lat, cur.lng], false).then(function (l) { var y = l.filter(function (x) { return x.far < 6e4; })[0]; return y ? { name: y.name, lat: y.lat, lon: y.lng, type: y.type, display_name: y.addr } : null; }).catch(function () { return null; });
      return hit;
    }).then(function (hit) {
      if (!hit || /^(place|boundary)$/.test(hit.category || '')) return null;   // a town is not a stop
      var eat = /^(restaurant|fast_food|bar|pub)$/.test(hit.type), cafe = hit.type === 'cafe', k = o.want ? o.want.kind : eat ? 'food' : cafe ? 'cafe' : 'see';
      k = o.kind || k; o.time = o.time || openTime(i, k);
      return put(i, { name: o.show || hit.name || o.name, memo: o.memo || '', kind: k, lat: hit.lat, lng: hit.lon, addr: str(hit.display_name, 200), auto: 1 }, o);
    });
  }
  function takeOut(o, i) {
    var list = cur.days[i], gone = list.filter(function (s) {
      if (o.name && s.name.replace(/\s/g, '').indexOf(o.name.replace(/\s/g, '')) >= 0) return true;
      if (o.want && (s.want === o.want.label || (o.want.label === '카페' && s.kind === 'cafe') || (o.want.label === '맛집' && s.kind === 'food' && !o.time) || (o.want.label === '명소' && s.kind === 'see'))) return true;
      return !o.want && !o.name && !s.of && o.time && s.time && Math.abs(mins(s.time) - mins(o.time)) < 60;
    });
    if (!gone.length && o.want) gone = list.filter(function (s) { return (s.name + ' ' + s.memo).indexOf(o.want.label) >= 0 || (o.want.kind === s.kind && o.time && s.time && Math.abs(mins(s.time) - mins(o.time)) < 60); });
    if (!gone.length) return dayName(i) + '에서 뺄 곳을 못 찾았어요. 이름을 그대로 써 주세요.';
    cur.days[i] = list.filter(function (s) { return gone.indexOf(s) < 0; });
    return dayName(i) + '에서 ' + gone.map(function (s) { return s.name; }).join(', ') + ' 뺐어요.';
  }
  function goHome(i, time) {                               // back at the hotel by then; later suggestions make way
    var h = hotel(i) || hotel(i - 1), list = cur.days[i], off = [], said = '';
    if (!h) return dayName(i) + '에 묵는 호텔 위치가 없어요. 비행기 · 호텔 · 렌트카에 호텔을 먼저 넣어 주세요.';
    list = list.filter(function (s) { return s.want !== '호텔 복귀'; });
    list.slice().sort(byTime).forEach(function (s) {
      if (!s.time || s.time < time) return;
      if (!s.auto || s.book) { if (s.time > time) said += ' ' + s.time + ' ' + s.name + '은(는) 직접 정한 곳이라 그대로 뒀어요.'; return; }
      list.splice(list.indexOf(s), 1);
      var m = mins(time) - 75, t = ('0' + Math.floor(m / 60)).slice(-2) + ':' + ('0' + m % 60).slice(-2);
      if (s.kind === 'food' && m >= 16 * 60 && apart(list, t) >= 60) { s.time = t; list.push(s); said += ' 저녁은 ' + t + ' ' + s.name + '으로 당겼어요.'; } else off.push(s.name);
    });
    var b = cleanStop({ name: h.name + ' 복귀', kind: 'stay', time: time, lat: h.lat, lng: h.lng, addr: h.addr, want: '호텔 복귀' });
    list.push(b); cur.days[i] = list;
    return dayName(i) + ' ' + time + '에 호텔로 돌아와요.' + said + (off.length ? ' ' + off.join(', ') + '은(는) 뺐어요.' : '');
  }

  /* what Gemini proposes, carried out by the same code as the simple words; every place must exist on the map */
  function ask(text, extra) {
    window.Brain.trip = cur.id;
    var t = { place: cur.place, start: cur.start, currentDay: day + 1, today: new Date().toDateString(), days: cur.days.map(function (d, i) {
      return { day: i + 1, date: cur.start ? dayName(i) : '', freeHours: free(i).map(function (s) { return s[0]; }), stops: d.slice().sort(byTime).map(function (s) { return { id: s.id, time: s.time, name: s.name, kind: s.kind, booked: s.book === 'done', must: !!s.must }; }) };
    }), bookings: cur.info.map(function (b) { return { type: b.type, name: b.name, address: b.addr || b.spot || undefined, from: b.from, to: b.to, start: b.start, end: b.end }; }) };   // no codes, phones, links or notes
    if (extra) Object.keys(extra).forEach(function (k) { t[k] = extra[k]; });
    if (window.Brain.on()) return window.Brain.plan(text, t, cur.chat, window.Wish.labels).then(function (a) { if (!Array.isArray(a.edits)) throw { ai: 'busy' }; return a; }, function (e) { if (e && e.ai === 'old') return ask(text, extra); throw e; });
    var c = window.AbortController ? new AbortController() : null, timer = setTimeout(function () { if (c) c.abort(); }, 90000);
    return fetch(calUrl, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, signal: c ? c.signal : undefined, body: JSON.stringify({ text: text, trip: t, log: cur.chat.slice(-6).map(function (c) { return { me: c.me, it: c.it.slice(0, 400) }; }), wants: window.Wish.labels }) })
      .then(function (r) { return r.json(); }).then(function (a) { if (!a || a.error || !Array.isArray(a.edits)) throw { ai: (a && a.error) || 'busy' }; return a; })
      .then(function (a) { clearTimeout(timer); return a; }, function (e) { clearTimeout(timer); throw e && e.ai ? e : { ai: 'busy' }; });
  }
  function find(id) { var r = null; cur.days.forEach(function (d, i) { d.forEach(function (s) { if (s.id === id) r = { s: s, i: i }; }); }); return r; }
  // the stop an edit is about: by its id, else by its name (same day and time first)
  function target(e) {
    var f = e.id ? find(String(e.id)) : null, n = flat(e.name), l = []; if (f || n.length < 2) return f;
    cur.days.forEach(function (d, i) { d.forEach(function (s) { var x = flat(s.name); if (x === n || (x.length > 1 && (x.indexOf(n) >= 0 || n.indexOf(x) >= 0))) l.push({ s: s, i: i, p: (x === n ? 4 : 0) + (i === Math.round(+e.day) - 1 ? 2 : 0) + (e.time && s.time === e.time ? 1 : 0) }); }); });
    return l.sort(function (a, b) { return b.p - a.p; })[0] || null;
  }
  function booking(e) { var n = flat(e.name); return cur.info.filter(function (b) { return b.id === e.id; })[0] || (n.length > 1 && cur.info.filter(function (b) { var x = flat(b.name); return x.indexOf(n) >= 0 || n.indexOf(x) >= 0; })[0]) || null; }
  // what keeps an answer from doing what was asked; '' when it is fine
  var CHANGE = /(빼|뺀|뺄|지워|지우|삭제|없애|비워|취소|바꿔|바꾸|옮겨|옮기|넣어|추가|미뤄|당겨|변경)/;
  function amiss(a, text) {
    var l = Array.isArray(a.edits) ? a.edits : [];
    if (a.action === 'answer' || a.action === 'edit' && !l.length) return CHANGE.test(text) && !/[?？]\s*$/.test(text) ? 'edits was empty, so nothing changed.' : '';
    if (a.action !== 'edit') return '';
    return l.map(function (e) { return !e ? '' : /^(remove|move|change|booked)$/.test(e.act) && !target(e) ? 'No stop in TRIP has id "' + str(e.id, 24) + '" or name "' + str(e.name, 60) + '".' : e.act === 'removebooking' && !booking(e) ? 'No booking has id "' + str(e.id, 24) + '".' : ''; }).filter(Boolean).slice(0, 5).join(' ');
  }
  var batch = { text: '', n: 0 };                          // the message being carried out, and how many stops it removes
  function doEdit(e) {
    var i = Math.round(+e.day) - 1, time = /^\d\d:\d\d$/.test(e.time) && e.time < '24:00' ? e.time : '', f = target(e), lost = function () { return Promise.resolve('⚠️ ' + (str(e.name, 60) || '말씀하신 곳') + ': 일정에서 못 찾아서 그대로예요.'); };
    var val = str(e.value, 20).trim(), done = function (t) { return Promise.resolve(t); }, kept = function (l) { return l.some(function (s) { return s.book === 'done'; }); };
    if (e.act === 'start') {
      var ds = /^(\d{4})-(\d\d)-(\d\d)$/.exec(val), dt = ds && new Date(+ds[1], ds[2] - 1, +ds[3]); if (!dt || dt.getMonth() !== ds[2] - 1 || val === cur.start) return done('');
      cur.start = val; weave(cur, 'day'); return done('→ 시작하는 날을 ' + dayName(0).replace(/^\S+ /, '') + '로 바꿨어요.' + (kept([].concat.apply([], cur.days)) || cur.info.length ? ' 예약은 예약한 날짜에 그대로 있으니 확인하세요.' : ''));
    }
    if (e.act === 'length') {
      var len = Math.round(+val); if (!(len >= 1 && len <= 14) || len === cur.days.length) return done('');
      if (kept([].concat.apply([], cur.days.slice(len)))) return done('줄어드는 날에 예약한 곳이 있어서 날수는 그대로 뒀어요.');
      while (cur.days.length < len) cur.days.push([]); cur.days.length = len; weave(cur, 'day'); return done('→ ' + len + '일로 바꿨어요.');
    }
    if (e.act === 'addday') { if (cur.days.length > 13 || !(i >= 0 && i <= cur.days.length)) return done(''); cur.days.splice(i, 0, []); weave(cur, 'day'); return done('+ ' + dayName(i) + '을 새로 넣었어요.'); }
    if (e.act === 'removebooking') { var bk = booking(e); if (!bk) return lost(); unweave(cur, bk); cur.info.splice(cur.info.indexOf(bk), 1); return done('− ' + bk.name + ' (실제 예약은 그대로예요. 캘린더에서 다시 가져오면 또 들어와요)'); }
    if (e.act === 'remove') {
      if (!f) return lost();
      // several at once must not sweep a booking away by accident
      if (f.s.book === 'done' && batch.n > 1 && flat(batch.text).indexOf(flat(f.s.name)) < 0) return done(f.s.name + '은(는) 예약한 곳이라 그대로 뒀어요. 빼려면 이름을 써서 말해 주세요.');
      cur.days[f.i].splice(cur.days[f.i].indexOf(f.s), 1); return done('− ' + f.s.name + (f.s.book === 'done' ? ' (실제 예약은 그대로이니 따로 취소하세요)' : ''));
    }
    if (!(i >= 0 && i < cur.days.length)) return e.act === 'home' || e.act === 'tidy' ? done('') : done('⚠️ 그 날짜는 이 여행에 없어서 그대로예요.');
    if (e.act === 'clearday') { var left = cur.days[i].filter(function (s) { return s.book === 'done'; }), cut = cur.days[i].length - left.length; cur.days[i] = left; return done((cut ? '− ' + dayName(i) + ' ' + cut + '곳을 뺐어요.' : dayName(i) + '에는 뺄 곳이 없어요.') + (left.length ? ' 예약한 곳은 그대로예요: ' + left.map(function (s) { return s.name; }).join(', ') : '')); }
    if (e.act === 'removeday') {
      if (cur.days.length < 2) return done('하루뿐인 여행이라 그날은 못 빼요.');
      if (kept(cur.days[i])) return done(dayName(i) + '에는 예약한 곳이 있어서 그대로 뒀어요.');
      var gone = dayName(i); cur.days.splice(i, 1); weave(cur, 'day'); return done('− ' + gone + '을 뺐어요.');
    }
    if (e.act === 'swapdays') { var k2 = Math.round(+val) - 1; if (!(k2 >= 0 && k2 < cur.days.length) || k2 === i) return done(''); if (kept(cur.days[i].concat(cur.days[k2]))) return done('예약한 곳이 있는 날이라 바꾸지 않았어요.'); var tmp = cur.days[i]; cur.days[i] = cur.days[k2]; cur.days[k2] = tmp; return done('⇄ ' + (i + 1) + '일차와 ' + (k2 + 1) + '일차를 바꿨어요.'); }
    if (e.act === 'booked') { if (!f) return lost(); if (!/^(done|need|none)$/.test(val)) return done(''); f.s.book = val === 'none' ? '' : val; return done('✓ ' + f.s.name + ': ' + { done: '예약함', need: '예약 필요', none: '예약 표시를 지웠어요' }[val]); }
    if (e.act === 'change') {
      if (!f) return lost();
      var ch = [], nm = str(e.name, 100).trim(), me = str(e.memo, 1000).trim(), old = f.s.name;
      if (time && time !== f.s.time) { ch.push((f.s.time ? f.s.time + ' → ' : '') + time); f.s.time = time; }
      if (nm && nm !== f.s.name) { ch.push('이름 "' + nm + '"'); f.s.name = nm; }
      if (['food', 'cafe', 'do', 'see'].indexOf(e.kind) >= 0 && e.kind !== f.s.kind && f.s.kind !== 'move') f.s.kind = e.kind;
      if (me && me !== f.s.memo) { ch.push('메모'); f.s.memo = me; }
      if (!ch.length) return done('');
      f.s.auto = 0;                                        // chosen on purpose now, so clearing suggestions leaves it
      return done('✎ ' + old + ': ' + ch.join(', ') + (f.s.book === 'done' && ch[0].indexOf(time) >= 0 && time ? ' (실제 예약은 안 바뀌니 가게에 확인하세요)' : ''));
    }
    if (e.act === 'move') {
      if (!f) return lost();
      cur.days[f.i].splice(cur.days[f.i].indexOf(f.s), 1); f.s.time = time || f.s.time; f.s.on = ''; cur.days[i].push(f.s);
      return done('→ ' + dayName(i) + ' ' + f.s.time + ' ' + f.s.name + (f.s.book === 'done' ? ' (실제 예약은 안 바뀌니 가게에 확인하세요)' : ''));
    }
    if (e.act === 'home') return Promise.resolve(goHome(i, time || '18:00'));
    if (e.act === 'fill' || e.act === 'tidy') { day = i; return doWish({ act: e.act, text: '' }, i); }
    if (e.act !== 'add') return Promise.resolve('');
    var k = ['food', 'cafe', 'do', 'see'].indexOf(e.kind) >= 0 ? e.kind : 'see', w = window.Wish.want(str(e.want, 20)), name = str(e.name, 100).trim(), local = str(e.local, 100).trim(), why = str(e.why, 80);
    var o = { act: 'add', time: time, exact: true, solo: true, want: w, near: null }, c = known[flat(name)] || known[flat(local)];
    if (c) {                                               // from the list of real places we sent: no lookup needed
      if (used()[c.name]) return Promise.resolve('');
      return Promise.resolve('+ ' + put(i, Object.assign({}, c, { memo: why || c.memo || '', auto: 1 }), { time: time || openTime(i, c.kind), exact: true, solo: true }));
    }
    return (name || local ? wait(1100).then(function () { return byName({ name: local || name, show: name || local, kind: k, time: time, exact: true, solo: true, memo: why }, i); }) : Promise.resolve(null)).then(function (r) {
      if (r) return '+ ' + r;
      if (!w) return '"' + (name || local) + '"은(는) 지도에서 못 찾아서 넣지 않았어요.';
      return doWish(o, i).then(function (x) { return '+ ' + x; });
    }).catch(function () { return (name || local) + ': 지금은 지도에서 확인하지 못해 넣지 않았어요.'; });
  }
  function flat(t) { return String(t || '').replace(/\s/g, '').toLowerCase(); }
  var known = {}, shown = '';
  /* the conversation belongs to its trip: saved here and in Drive with it, shown again next time, and sent along so the AI remembers */
  function chatKey(t) { return t.id + ':' + t.chat.length + ':' + (t.chat.length ? t.chat[t.chat.length - 1].at : 0); }
  function remember(t, me, it) {
    var e = { me: str(me, 500), it: str(it, 2000), at: Date.now() }; t.chat.push(e); if (t.chat.length > 1000) t.chat.splice(0, t.chat.length - 1000);
    if (cur === t) shown = chatKey(t); save(); $('chat-del').hidden = false; setTimeout(function () { takeNotes(t.id); }, 1500); return e;
  }
  // a long conversation: its older part becomes notes, so that the AI still knows it when it no longer fits
  var noting = false;
  function takeNotes(id) {
    var t = trips.filter(function (x) { return x.id === id; })[0]; if (!t || noting || guest || !window.Brain.on()) return;
    var from = t.digest ? t.digest.at : 0, l = t.chat.filter(function (c) { return c.at > from; }), size = function (c) { return c.me.length + c.it.length + 20; }, all = l.reduce(function (n, c) { return n + size(c); }, 0); if (all < 26000) return;
    var old = [], n = 0; l.some(function (c) { if (n > all - 10000) return true; n += size(c); old.push(c); return false; });
    noting = true; window.Brain.digest(t.digest && t.digest.text, old).then(function (text) {
      var x = trips.filter(function (y) { return y.id === id; })[0]; if (text && x && x.chat.length) { x.digest = { text: text, at: old[old.length - 1].at }; save(); }
    }, function () { /* next time */ }).then(function () { noting = false; });
  }
  var offered = null;                                      // the restaurants on the cards, for "두 번째 집으로"
  function offers(t) { return offered && offered.trip === t.id ? offered.list.map(function (x, n) { return { n: String(n + 1), name: x.name, dishes: x.menu && x.menu.length ? x.menu.map(function (m) { return m.ko; }) : undefined, type: x.type || undefined, rating: x.rating || undefined, price: x.price || undefined, times: x.say || undefined }; }) : undefined; }
  function showChat() {
    $('chat-del').hidden = !cur.chat.length;
    if (guest || shown === chatKey(cur)) return;
    shown = chatKey(cur); var l = $('chat-log'); l.textContent = '';
    cur.chat.forEach(function (c) { if (c.me) l.appendChild(el('li', 't-say t-me', c.me)); if (c.it) l.appendChild(el('li', 't-say t-it', c.it)); });
    $('chat').classList.toggle('talked', !!l.children.length); l.scrollTop = l.scrollHeight;
  }
  function doWish(o, i) {
    if (o.act === 'remove') return Promise.resolve(takeOut(o, i));
    if (o.act === 'home') return Promise.resolve(goHome(i, o.time));
    if (o.act === 'around') {
      var l = []; cur.days.forEach(function (d) { d.forEach(function (s) { if (s.must) l.push(s.name); }); });
      return planAround(l.concat(o.names.filter(function (n) { return l.indexOf(n) < 0; })), true).then(function () { return $('msg').textContent; });
    }
    if (o.act === 'tidy') { $('tidy').click(); return Promise.resolve($('msg').textContent); }
    if (o.act === 'fill') return fill([i], startHere(i), gaps(startHere(i) ? todayLeft : free)).then(function () { return $('msg').textContent; });
    if (o.act === 'none') return Promise.resolve('"' + o.text + '"은 못 알아들었어요. "점심은 라멘", "3시에 카페", "금각사 넣어줘", "저녁 빼줘"처럼 써 주세요.');
    return (o.name ? byName(o, i) : Promise.resolve(null)).then(function (done) {
      if (done) return done;
      if (!o.want) return '"' + o.name + '"을 이 근처에서 못 찾았어요. 정확한 이름이나 영어·현지 이름으로 써 보세요.';
      o.time = o.time || openTime(i, o.want.kind);
      return anchor(i, o.time, o.near).then(function (p) {
        return search(o.want.q, p).then(function (l) {
          var no = used(); cur.shown.forEach(function (n) { no[n] = 1; }); var x = best(l, p, no, 1) || best(l, p, used(), 1); if (x && o.want.kind === 'food') cur.shown.push(x.name);      // not the same one every time
          if (!x) return '근처에서 ' + o.want.label + ' 갈 만한 곳을 못 찾았어요.';
          x.kind = o.want.kind; return put(i, x, o);
        });
      });
    }).catch(function (e) { return e === 'where' ? '여행지 위치를 몰라서 찾을 수 없어요. 여행 수정에서 다시 저장해 주세요.' : o.near === 'me' && !(e && e.status) ? NOWHERE : '지금은 찾을 수 없어요. 잠시 뒤 다시 말해 주세요.'; });
  }
  var talking = false;
  function talk(text, spread, pre, byRule) {                            // spread: wishes with no day go to different days
    if (talking || !text) return;
    if (!spread && !pre && !byRule && window.Brain.on()) { think(text); return; }      // Gemini reads it first; the word rules below are the fallback
    if (!pre) {
    if (/예약/.test(text) && /어떻게|방법|하는 ?법|하려면/.test(text)) {      // "니시키 스시 예약 어떻게 해?"
      var flat = text.replace(/\s/g, ''), named = null, open1 = [];
      cur.days.forEach(function (d) { d.forEach(function (s) { if (flat.indexOf(s.name.replace(/\s/g, '')) >= 0) named = s; }); });
      open1 = cur.days[day].slice().sort(byTime).filter(function (s) { return s.kind === 'food' && s.book !== 'done'; });
      bubble('me', text); named = named || open1[0];
      bubble('it', named ? named.name + ' 예약 방법을 열었어요.' + (open1.length > 1 && flat.indexOf(named.name.replace(/\s/g, '')) < 0 ? ' 다른 곳은 일정에서 "예약 방법"을 누르세요.' : '') : '예약할 식당이 아직 없어요. 먼저 식당을 넣어 주세요.');
      if (named) howTo(named);
      return;
    }
    if (!spread && /(추천|일정|자동)/.test(text) && /(다|모두|전부|전체|싹)/.test(text) && /(빼|지워|삭제|없애)/.test(text)) { clearAuto(text); return; }
    var way = !spread && window.Wish.route(text), eat = !spread && window.Wish.onway(text);
    if (eat && !(way && /까지/.test(text))) { onWay(text, { want: eatWant(text) }); return; }
    if (way) { if (eat) way.meal = eatWant(text) || '식당'; goFull(text, way); return; }
    if (!spread && window.Wish.plan(text)) { planTalk(text); return; }
    }
    var trip = cur, was = snap(trip), list = window.Wish.read(text, trip.days.length), open = trip.days.map(function (d, i) { return i; }).filter(function (i) { return free(i).length > 2; }), n = 0;
    if (!open.length) open = [day];
    var smart = !!pre || (ai && calUrl && !window.Wish.simple(text, list));
    if (!pre || !pre.quiet) bubble('me', text); var wait = bubble('it', smart ? '생각하는 중…' : '찾는 중…'), said = [];
    talking = true; $('chat-go').disabled = true;
    var used1 = '';                                        // which model answered
    var each = [];                                         // "매일" means the same wish on every day
    list.forEach(function (o) { if (o.every) trip.days.forEach(function (d, i) { each.push(Object.assign({}, o, { day: i })); }); else each.push(o); });
    // a sentence we cannot really read must not end up as a made-up place name
    var lost = window.Wish.hard(text) && each.some(function (o) { return o.act === 'add' && o.name; });
    function plain() { if (lost) { said.push('이런 부탁은 AI를 연결하면 알아들어요. 지금은 "점심은 라멘", "금각사 넣어줘", "6시에 호텔로 복귀"처럼 짧게 써 주세요.'); return Promise.resolve(); } return each.reduce(function (p, o) {
      return p.then(function () {
        if (cur !== trip) return;
        var i = o.day != null ? o.day : spread ? open[n++ % open.length] : day;
        if (i < 0 || i >= trip.days.length) { said.push('이 여행은 ' + trip.days.length + '일이에요. 날짜를 확인해 주세요.'); return; }
        return doWish(o, i).then(function (r) { said.push(r); if (cur === trip) { if (!o.every) day = i; render(); } });
      });
    }, Promise.resolve()); }
    return (!smart ? plain() : (pre ? Promise.resolve(pre) : ask(text)).then(function (a) {
      if (cur !== trip) return;
      used1 = a.model ? modelName(a.model) : '';
      if (a.reply) { said.push(str(a.reply, 600)); wait.textContent = said[0]; }
      batch = { text: text, n: a.edits.filter(function (e) { return e && e.act === 'remove'; }).length };
      return a.edits.slice(0, 60).reduce(function (p, e) {
        return p.then(function () { return cur === trip && e ? doEdit(e) : ''; }).then(function (r) { if (r) { said.push(r); wait.textContent = said.join('\n'); down(); } if (cur === trip) render(); });
      }, Promise.resolve());
    }, function (e) {
      said.push(window.Brain.why(e.ai));
      if (list.every(function (o) { return o.act !== 'none' && !(o.act === 'add' && o.name); })) { said.push('대신 간단히 처리했어요.'); return plain(); }
    })).then(function () {
      // never leave "뺄게요" standing when nothing was done
      if (pre && snap(trip) === was && (pre.edits.length || pre.miss)) { if (!said.some(function (x, k) { return k && x; })) said = [said[0], '⚠️ 하지만 일정은 바뀌지 않았어요. 장소 이름을 그대로 써서 다시 말해 주세요.'].filter(Boolean); }
      wait.textContent = said.join('\n') || '무엇을 넣을까요?';
      var full = wait.textContent;
      if (used1) wait.appendChild(el('span', 't-by', used1));
      remember(trip, pre && pre.quiet ? '' : text, full);
      if (snap(trip) !== was) undoable(wait, trip, was);
      down();
    }).then(function () { talking = false; $('chat-go').disabled = false; });
  }
  /* Gemini decides what a message asks for; each action has its own hands */
  function think(text) {
    window.Brain.trip = cur.id; var trip = cur, a1 = bubble('me', text), a2 = bubble('it', '생각하는 중…'), at0 = day;
    talking = true; $('chat-go').disabled = true;
    var ctx = { place: trip.place, start: trip.start, currentDay: day + 1, suggestedNow: offers(trip), hotelKnown: !!(hotel(day) || hotel(day - 1)), days: trip.days.map(function (d, i) { return { day: i + 1, date: trip.start ? dayName(i) : '', freeHours: free(i).map(function (x) { return x[0]; }), stops: d.slice().sort(byTime).map(function (x, k, l) { return { id: x.id, time: x.time, name: x.name, kind: x.kind, minutesFromPrevious: k ? ride1[l[k - 1].id + x.id] : undefined, booked: x.book === 'done', suggested: !!x.auto, address: priv(x) ? undefined : x.addr || x.near || undefined }; }) }; }),
      bookings: trip.info.map(function (b) { return { id: b.id, type: b.type, name: b.name, address: b.addr || b.spot || undefined, phone: b.type === 'stay' || b.type === 'car' ? b.tel || undefined : undefined, from: b.from, to: b.to, start: b.start, end: b.end }; }) };
    function free1() { talking = false; $('chat-go').disabled = false; a1.remove(); a2.remove(); }
    var miss = '';
    return window.Brain.chat(text, ctx, trip.chat, window.Wish.labels).then(function (a) {
      miss = cur === trip ? amiss(a, text) : ''; if (!miss) return a;
      return window.Brain.chat(text, ctx, trip.chat, window.Wish.labels, miss).then(function (b) { miss = amiss(b, text); return b; }, function () { return a; });      // one more try, told what was wrong
    }).then(function (a) {
      if (cur !== trip || day !== at0) { free1(); return; }
      free1();
      var days = (Array.isArray(a.days) ? a.days : []).map(function (n) { return Math.round(n) - 1; }).filter(function (i) { return i >= 0 && i < trip.days.length; }), way = a.action === 'route' && window.Brain.route(a.route);
      if (way) { if (days.length) way.day = days[0]; return goFull(text, way); }
      if (a.action === 'onway') return onWay(text, Object.assign({}, a.onway));
      if (a.action === 'choose') { var pick1 = offered && offered.trip === trip.id ? offered.list[Math.round(+a.id) - 1] : null; if (pick1) return pick1.go(text); a = { action: 'answer', reply: a.reply || '어느 집인지 이름으로 말해 주세요.', model: a.model }; }
      if (a.action === 'plan') return planTalk(text, { days: scope(text, days) });
      if (a.action === 'clear') return clearAuto(text, days);
      if (a.action === 'booking') { var f = find(String(a.id || '')); if (f) { bubble('me', text); bubble('it', f.s.name + ' 예약 방법을 열었어요.'); remember(trip, text, f.s.name + ' 예약 방법을 열었어요.'); howTo(f.s); return; } }
      // one place to eat without a name: let Claude look on Google Maps and the family choose
      var meals = a.action === 'edit' ? a.edits.filter(function (e) { return e && e.act === 'add' && (e.kind === 'food' || e.kind === 'cafe') && !e.name && !e.local; }) : [];
      if (meals.length === 1) {
        var rest = a.edits.filter(function (e) { return e !== meals[0]; });
        return rest.length ? talk(text, false, { reply: '', edits: rest, model: a.model }).then(function () { return eatNear(text, meals[0], true); }) : eatNear(text, meals[0]);
      }
      // emptying days: only the ones meant
      if (a.action === 'edit' && Array.isArray(a.edits) && !saysDay(text) && !whole(text)) { var did = {}; a.edits = a.edits.filter(function (e) { if (!e || !/^(clearday|fill|tidy)$/.test(e.act)) return true; if (did[e.act]) return false; did[e.act] = 1; e.day = at0 + 1; return true; }); }
      return talk(text, false, { reply: a.reply || (a.action === 'route' ? '어디까지 가는지 주소나 이름을 알려주세요.' : ''), edits: a.action === 'edit' && Array.isArray(a.edits) ? a.edits : [], model: a.model, miss: miss });
    }, function (e) {
      free1(); talk(text, false, null, true);
      if (e && e.ai === 'old') bubble('it', '스크립트를 최신 코드로 바꾸면 AI가 말을 직접 해석해요. 이번에는 예전 방식으로 처리했어요.');
      else if (e && e.ai !== 'busy') bubble('it', window.Brain.why(e.ai) + ' 단어 규칙으로 처리했어요.');
    });
  }
  function snap(t) { return JSON.stringify({ days: t.days, start: t.start, info: t.info }); }
  function undoable(li, trip, was) {
    li.appendChild(btn('t-undo', '되돌리기', function () {
      var o = JSON.parse(was); if (Array.isArray(o)) o = { days: o, start: trip.start };
      trip = trips.filter(function (t) { return t.id === trip.id; })[0] || trip;      // another device's changes may have come in since
      if (o.info) trip.info = o.info.map(cleanInfo).filter(Boolean);
      trip.days = o.days.map(function (d) { return d.map(cleanStop).filter(Boolean); }); trip.start = o.start; this.remove();
      remember(trip, '되돌리기', '바로 앞에서 바꾼 것을 되돌렸어요.'); if (cur === trip) render();
    }));
  }
  // "추천 일정 다 빼줘": what was put in by itself goes; typed, wanted and booked places stay
  /* Said without a day, it is about the day that is open. The whole trip only when they say so, or when it came from the list of trips (wide). */
  var wide = '';
  function whole(text) { return wide === text || /전체|모든 ?날|모든 ?일정|매일|날마다|전 ?일정|여행 ?내내|all days|every day/i.test(text); }
  function saysDay(text) { return window.Wish.day(text, cur.days.length) != null || !!window.Wish.trip(text).date || /\d\s*일차|첫 ?날|마지막|오늘|내일|모레|어제|[월화수목금토일]요일|\d\s*\/\s*\d|\d\s*월|\d\s*일(?!정)|주말|남은|나머지|다른 ?날|다음 ?날|전날|이틀|사흘|째 ?날|그 ?날|\bday\b/i.test(text) || /^(응|네|넵|예|어|그래|좋아|ㅇㅇ|오케이|ok|yes)(?![가-힣a-z])/i.test(text.trim()); }      // a yes is about the day that was asked about
  // the days an answer may touch: what it says when the user named days, else the open one
  function named(text) {                                   // -1: a day this trip does not have
    var i = window.Wish.day(text, cur.days.length), on = window.Wish.trip(text).date; if (i == null && on && cur.start) i = cur.days.findIndex(function (d, k) { return dayDate(k).toDateString() === on.toDateString(); });
    return i == null ? day : i >= 0 && i < cur.days.length ? i : -1;
  }
  function scope(text, days) { return saysDay(text) ? days && days.length ? days : [named(text)] : whole(text) ? cur.days.map(function (d, i) { return i; }) : [day]; }
  function others(text, ds) { return ds && ds.length === 1 && cur.days.length > 1 && !saysDay(text) ? '\n다른 날도 같이 하려면 "전체 일정"이라고 말해 주세요.' : ''; }
  function clearAuto(text, days) {
    days = scope(text, days);
    if (days[0] === -1) { bubble('me', text); bubble('it', '이 여행은 ' + cur.days.length + '일이에요. 날짜를 확인해 주세요.'); return; }
    var trip = cur, was = JSON.stringify(trip.days), n = 0;
    var all = !/(추천|자동|알아서)/.test(text), left = 0;     // "일정 다 빼줘" means everything, "추천 일정 다 빼줘" only the suggestions
    trip.days = trip.days.map(function (l, i) { return days.indexOf(i) < 0 ? l : l.filter(function (s) { var go = all ? s.book !== 'done' : s.auto && !s.book; if (go) n++; else left++; return !go; }); });
    bubble('me', text); var li = bubble('it', (days.length === 1 && days[0] >= 0 ? dayName(days[0]) + ': ' : '') + (n ? (all ? '' : '추천으로 넣은 ') + n + '곳을 뺐어요.' : all ? '뺄 곳이 없어요.' : '추천으로 넣은 곳이 없어요.') + (left ? all ? ' 예약한 ' + left + '곳은 그대로예요.' : ' 직접 넣거나 예약한 ' + left + '곳은 그대로예요. 다 빼려면 "일정 다 빼줘"라고 써 주세요.' : '') + others(text, days));
    remember(trip, text, li.textContent); if (n) { render(); undoable(li, trip, was); down(); }
  }

  /* one way to one place by a set time. Home is kept on this device only: not in Drive's trip data as an address, not sent to Gemini, not in share links. */
  var HOME = 'places-home';
  function home() { try { var h = JSON.parse(localStorage.getItem(HOME)); return h && K.okPos(h.lat, h.lng) ? h : null; } catch (e) { return null; } }
  function setHome(h) { try { if (h) localStorage.setItem(HOME, JSON.stringify(h)); else localStorage.removeItem(HOME); } catch (e) { /* this visit only */ } showHome(); }
  function showHome() { var h = home(); $('home-now').textContent = h ? h.addr : '아직 없어요.'; $('home-del').style.display = h ? '' : 'none'; }
  // a pasted address often starts with the name of the place, which the search does not understand
  function locate(q, near, venue) {
    var tries = [q], add = function (t) { t = t && t.trim(); if (t && tries.indexOf(t) < 0) tries.push(t); }, m = q.match(/^[^\d]*?(\d+\s.+)$/); if (m) add(m[1]);
    add(tries[tries.length - 1].replace(/,?\s*(USA|United States|미국)\.?$/i, ''));
    var z = /(\d{1,6}\s+[^,]+),.*\b(\d{5})\b/.exec(q); if (z) add(z[1] + ', ' + z[2]);      // the city's name is what differs most often
    if (venue && z) add(venue + ', ' + z[2]);
    var us = K.usAddress(q), street = us ? us.replace(/^\S+\s+(?:[NSEW]\.?\s+)?/, '').split(/[\s,]/)[0].toLowerCase() : '';
    var asked = 0, failed = 0; locate.down = false;
    return tries.reduce(function (p, t, i) {
      return p.then(function (f) { return f || (i ? wait(1100) : Promise.resolve()).then(function () { asked++; return K.lookup(t); }).then(function (l) { var x = l[0]; return x ? { p: K.okPos(x.lat, x.lon), text: x.display_name } : null; }).catch(function () { failed++; return null; }); });
    }, Promise.resolve(null)).then(function (f) {
      locate.down = !f && failed === asked;                // no answer at all is not the same as "no such place"
      return f || tries.reduce(function (p, t) { return p.then(function (g) { return g || K.search(t, near, false).then(function (l) { l = l.filter(function (x) { return !street || (x.name + ' ' + x.addr).toLowerCase().indexOf(street) >= 0; }); return l[0] ? { p: [l[0].lat, l[0].lng], text: l[0].addr } : null; }).catch(function () { return null; }); }); }, Promise.resolve(null));
    });
  }
  function askHome(li, then) {
    li.textContent = '집이 어디인지 한 번만 알려주세요. 이 기기에 저장하고, 물어볼 때 AI에게도 알려줘요.';
    var box = el('div', 'b-home'), i = el('input'), note = el('p', 'p-hint'), row = el('div', 'p-row');
    i.placeholder = '집 주소'; i.setAttribute('aria-label', '집 주소');
    function ok(h) { setHome(h); box.remove(); then(h); }
    row.appendChild(btn('p-btn p-primary', '저장', function () {
      var q = i.value.trim(); if (!q) return; note.textContent = '찾는 중…';
      locate(q, null).then(function (f) { if (!f) { note.textContent = '주소를 못 찾았어요. 번지와 도시까지 써 주세요.'; return; } ok({ addr: q, lat: f.p[0], lng: f.p[1] }); });
    }));
    row.appendChild(btn('p-btn', '지금 여기가 집', function () { note.textContent = '위치를 찾는 중…'; whereAmI().then(function (p) { ok({ addr: '저장한 위치', lat: p[0], lng: p[1] }); }, function () { note.textContent = NOWHERE; }); }));
    box.appendChild(i); box.appendChild(row); box.appendChild(note); li.appendChild(box); down();
  }
  function back(time, m) { var t = Math.max(0, mins(time) - m); t = Math.floor(t / 5) * 5; return ('0' + Math.floor(t / 60)).slice(-2) + ':' + ('0' + t % 60).slice(-2); }
  // the hotel or rental desk named in a request, as booked
  function booked(q, i) {
    if (!q || /^\d/.test(q) && !cur.info.some(function (b) { return b.addr && flat(b.addr) === flat(q); })) return null;
    var l = cur.info.filter(function (b) { return b.lat != null && (window.Match.covers(b.name, q) >= 0.7 || (flat(q).length > 3 && flat(b.name).indexOf(flat(q)) >= 0) || (b.addr && flat(b.addr) === flat(q))); });
    return l[0] || (/^(우리 ?)?(호텔|숙소|hotel)$/i.test(q.trim()) ? hotel(i) || hotel(i - 1) : null);
  }
  /* "공항": which one, and when. The flights in the bookings decide; without one, the big airport nearest to the hotel. */
  var AIRPORT = /공항|airport/i;
  function flightOn(i, leaving) {
    var l = cur.info.filter(function (b) { var w = leaving ? b.start : b.end || b.start; return b.type === 'air' && w && dayOf(w) === i; }).sort(function (a, b) { return a.start < b.start ? -1 : 1; });
    return (leaving ? l[0] : l[l.length - 1]) || null;
  }
  function airport(q, i, leaving) {
    var f = flightOn(i, leaving), h = hotel(i) || hotel(i - 1) || cur.info.filter(function (b) { return b.type === 'stay' && b.lat != null; })[0], near = h ? at(h) : cur.lat != null ? [cur.lat, cur.lng] : null;
    var own = window.Airports.words(q).join(' '), city = f ? leaving ? f.from : f.to : '', code = window.Airports.code(q) || (own ? '' : window.Airports.code(city)), us = !!h && !!K.usAddress(h.addr || h.spot || '');
    // named outright: it may well be far from the trip, such as the one at home
    if (own || code) {
      var mine1 = [].concat.apply([], cur.days).filter(function (s) { return s.lat != null && own && AIRPORT.test(s.name) && window.Match.covers(own, s.name) >= 0.9; })[0], sure = window.Airports.find(code && !own ? code : q, near)[0];
      if (mine1 || sure) return Promise.resolve({ name: mine1 ? mine1.name.replace(ENDING, '') : sure.name, p: mine1 ? at(mine1) : sure.p, flight: f });
    }
    // just "the airport": the well-known one close by
    var by1 = !own && !code && !city && near && (us || !h) ? window.Airports.near(near) : null; if (by1) return Promise.resolve({ name: by1.name, p: by1.p, flight: f });
    var ask1 = near ? K.osm('nwr["aeroway"="aerodrome"]["iata"](around:120000,' + near[0].toFixed(4) + ',' + near[1].toFixed(4) + ')', 60) : Promise.resolve([]);
    return ask1.catch(function () { return []; }).then(function (l) {
      l = l.map(function (e) { var t = e.tags || {}, c = e.center || e, p = K.okPos(c.lat, c.lon), name = t.name || ''; return p && name ? { name: name, iata: t.iata, icao: t.icao || '', p: p, all: [name, t['name:en'], t['name:ko'], t.official_name, t.city_served, t.iata].filter(Boolean).join(' '), big: /international|국제|国際/i.test([name, t['name:en'], t['aerodrome:type'], t.official_name].join(' ')) ? 1 : 0, far: map.distance(p, near) } : null; }).filter(Boolean);
      var fit = function (w) { return w ? l.filter(function (x) { return window.Match.covers(w, x.all) >= 0.6; }) : []; }, order = function (a, b) { return b.big - a.big || a.far - b.far; };
      var hit = l.filter(function (x) { return code && x.iata === code; })[0] || fit(own).sort(order)[0] || fit(city).sort(order)[0];
      if (!hit && !own) hit = l.filter(function (x) { return !us || /^[KP]/.test(x.icao); }).sort(order)[0];      // not the one across the border
      if (hit) return { name: hit.name, p: hit.p, flight: f };
      if (own) return farAirport(q, own).then(function (x) { return x || slow(); }).then(function (x) { return x && { name: x.name, p: x.p, flight: f }; });
      return slow();
      function slow() {
      var t = own ? q : city ? city + ' airport' : ''; if (!t) return null;
      return locate(/공항|airport/i.test(t) ? t : t + ' airport', near).then(function (x) { return x && (!near || map.distance(x.p, near) < 200000) ? { name: own || city + ' Airport', p: x.p, flight: f } : null; });
      }
    });
  }
  // an airport that is not in the list: only something that is an airport and has that name
  function farAirport(q, own) {
    var name = q.split(/[,(]/)[0].trim(), fits = function (n, kind) { return /aerodrome|airport|aeroway/i.test(kind) && window.Match.covers(own, n) >= 0.6; };
    return K.lookup(name).catch(function () { return []; }).then(function (l) {
      var x = l.filter(function (r) { return fits([r.name, r.display_name].join(' '), [r.category, r.type].join(' ')); })[0], p = x && K.okPos(x.lat, x.lon); if (p) return { name: x.name || name, p: p };
      return K.search(name, null, false).catch(function () { return []; }).then(function (m) { var y = m.filter(function (r) { return fits(r.name, r.type); })[0]; return y ? { name: y.name, p: [y.lat, y.lng] } : null; });
    });
  }
  // a booking's time as the clock on the wall there
  function wall(w, b, p) { return b.tz ? new Date(shift(w, b.tz, p[1])).toISOString().slice(11, 16) : w.slice(11); }
  function up5(m) { m = Math.min(1435, Math.ceil(m / 5) * 5); return ('0' + Math.floor(m / 60)).slice(-2) + ':' + ('0' + m % 60).slice(-2); }

  // a place already in the plan, named or by its address: that day first
  function inDay(q, i) {
    if (!q || flat(q).length < 2) return null; var us = flat(K.usAddress(q)), n = flat(q), best1 = null;
    cur.days.forEach(function (d, k) { d.forEach(function (s) {
      if (s.lat == null || priv(s)) return; var x = flat(s.name.replace(/ 출발$/, '')), p = us && flat(K.usAddress(s.addr)) === us ? 3 : x === n ? 3 : !us && (x.indexOf(n) >= 0 || (x.length > 3 && n.indexOf(x) >= 0)) ? 2 : 0;
      if (p && k === i) p += 2; if (p && (!best1 || p > best1.p)) best1 = { p: p, s: s };
    }); });
    return best1 && best1.s;
  }
  function goThere(text, w, note) {
    if (talking) return Promise.resolve();
    var trip = cur, was = JSON.stringify(trip.days), i = w.day != null ? w.day : window.Wish.day(text, trip.days.length), on = window.Wish.trip(text).date;
    if (i == null && on && trip.start) { i = trip.days.findIndex(function (d, k) { return dayDate(k).toDateString() === on.toDateString(); }); if (i < 0) { bubble('me', text); bubble('it', '그 날짜는 이 여행에 없어요. 여행 수정에서 날짜를 먼저 확인해 주세요.'); return Promise.resolve(); } }
    if (i == null) i = day; if (i < 0 || i >= trip.days.length) i = day;
    bubble('me', text); var li = bubble('it', '가는 길을 찾는 중…');
    var h = hotel(i - 1) || hotel(i), from = w.from === 'home' ? home() : null;
    if (w.from === 'home' && !from) { return new Promise(function (done) { askHome(li, function () { li.remove(); $('chat-log').lastChild.remove(); goThere(text, w, note).then(done); }); }); }
    talking = true; $('chat-go').disabled = true;
    var origin = from ? Promise.resolve({ name: '집', p: [from.lat, from.lng] }) : w.from === 'hotel' && h ? Promise.resolve({ name: h.name, p: at(h) }) : w.from === 'me' || w.from === 'hotel' ? whereAmI().then(function (p) { return { name: '지금 위치', p: p }; }, function () { return null; }) : AIRPORT.test(w.from) ? airport(w.from, i, false) : booked(w.from, i) ? Promise.resolve({ name: booked(w.from, i).name, p: at(booked(w.from, i)) }) : inDay(w.from, i) ? Promise.resolve({ name: inDay(w.from, i).name, p: at(inDay(w.from, i)) }) : locate(w.from, trip.lat != null ? [trip.lat, trip.lng] : null).then(function (f) { return f ? { name: w.from, p: f.p } : null; });
    return origin.then(function (a) {
      if (!a) { li.textContent = w.from === 'me' || w.from === 'hotel' ? '출발하는 곳을 몰라요. 위치를 켜거나 "집에서 출발"처럼 써 주세요.' : (AIRPORT.test(w.from) ? '어느 공항인지 모르겠어요. "San Diego International Airport에서"처럼 공항 이름을 써 주세요.' : '출발하는 곳을 못 찾았어요: ' + w.from); return; }
      var hb = booked(w.to, i) || booked(w.venue, i); if (hb && hb.lat != null) { if (!w.label) w.label = hb.name; w.venue = ''; w.to = hb.addr || hb.name; }
      var toAir = !hb && AIRPORT.test(w.to), hh = home(), toHome = !hb && (/^(우리 ?)?(집|home)$/i.test(w.to.trim()) || !!hh && flat(w.to) === flat(hh.addr));
      if (toHome && !hh) { li.textContent = '집 주소가 아직 없어요. 설정(톱니바퀴)의 "집"에 넣고 다시 말해 주세요.'; return; }
      var st2 = hb || toAir || toHome ? null : inDay(w.to, i) || inDay(w.venue, i);
      return (hb && hb.lat != null ? Promise.resolve({ p: at(hb), text: hb.addr || hb.spot || hb.name }) : toAir ? airport(w.to, i, true) : toHome ? Promise.resolve({ p: [hh.lat, hh.lng], text: '' }) : st2 ? Promise.resolve({ p: at(st2), text: st2.addr || st2.name }) : locate(w.to, a.p, w.venue)).then(function (b) {
        if (b && !toHome && atHome(b.p)) toHome = true;
        if (toHome) { w.label = '집 도착'; w.venue = ''; w.to = '집'; }
        if (b && st2) { w.label = w.label || st2.name.replace(/ 출발$/, ''); w.venue = ''; }
        if (b && toAir) { w.to = w.label = b.name; w.venue = ''; b.text = ''; }
        if (!b || !b.p) {
          li.textContent = locate.down ? '지도 검색이 지금 응답하지 않아요. 잠시 뒤 다시 말해 주세요.' : '말은 알아들었는데, 지도에서 이 주소를 못 찾았어요: ' + w.to + '\n건물 이름이나 가까운 큰길로 다시 써 보세요.';
          var g0 = link('구글 맵에서 길 보기', 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(w.to) + '&travelmode=driving'); g0.className = 't-go'; li.appendChild(g0); return;
        }
        var gap1 = map.distance(a.p, b.p), fromAir = AIRPORT.test(w.from);
        if ((toAir && fromAir && gap1 > 5000) || ((toAir || fromAir) && (gap1 > 300000 || (gap1 > 100000 && /비행기|항공|flight/i.test(text))))) {
          var in1 = [].concat.apply([], trip.days).filter(function (s) { return s.of && port(s); }).length;
          li.textContent = a.name + '에서 ' + b.name + '까지는 비행기로 가는 구간이라 길찾기를 하지 않았어요.' + (in1 ? ' 비행기 예약은 이미 일정에 들어 있어요.' : ' 비행기 예약을 캘린더에서 가져오거나 일정 아래 "비행기 · 호텔 · 렌트카"에 넣으면 공항 출발과 도착이 일정에 들어가요.'); remember(trip, text, li.textContent); return;
        }
        var fromHome = w.from === 'home' || atHome(a.p);
        if (toHome !== fromHome && byAir() && gap1 > 100000) {
          // they fly: only the road between home and the airport goes in, at the time the plane gives
          var hp = homePort(trip.days[i], toHome), hm = toHome ? b.p : a.p, other = -1; trip.days.forEach(function (d, k) { if (other < 0 && homePort(d, toHome)) other = k; });
          if (!hp) { li.textContent = (toHome ? '집에 돌아올 때는' : '갈 때는') + ' 비행기를 타는 여행이라 차로 가는 길은 넣지 않았어요.' + (other >= 0 ? ' 비행기는 ' + dayName(other) + '에 있어요. 그날을 고르고 다시 말해 주세요.' : ' 비행기 예약이 그날 일정에 있고 공항 위치가 지도에 있으면, 공항과 집 사이 길을 넣어 드려요.'); remember(trip, text, li.textContent); return; }
          return window.TripMap.ride(toHome ? at(hp) : hm, toHome ? hm : at(hp)).then(function (c) {
            if (cur !== trip) return;
            var go = c ? c.s / 60 : map.distance(at(hp), hm) / 800, t = toHome ? up5(mins(hp.time) + 30 + go) : back(hp.time, go + 120);
            trip.days[i] = trip.days[i].filter(function (s) { return !(/^(출발|도착)$/.test(s.want) && !s.book && (homey(s) || s.name === str(a.name + ' 출발', 100))); });
            trip.days[i].push(cleanStop({ name: toHome ? '집 도착' : '집 출발', kind: toHome ? 'do' : 'move', time: t, lat: hm[0], lng: hm[1], want: toHome ? '도착' : '출발', memo: toHome ? '비행기에서 나오는 데 30분으로 잡았어요.' : '공항에 2시간 전에 도착하도록 잡았어요.' }));
            day = i; save(); render();
            li.textContent = dayName(i) + '\n' + (toHome ? '비행기로 돌아오니까 공항에서 집까지만 넣었어요.\n' + hp.time + ' ' + hp.name + ' → ' + t + ' 집 도착' : '비행기로 가니까 집에서 공항까지만 넣었어요.\n' + t + ' 집 출발 → ' + hp.time + ' ' + hp.name) + (c ? '\n차로 ' + window.TripMap.mins(c.s) + ', ' + K.far(c.m) + '. 막히는 시간은 빠져 있어요.' : '\n걸리는 시간을 못 가져와서 어림한 시간이에요.');
            remember(trip, text, li.textContent); undoable(li, trip, was); return true;
          });
        }
        return window.TripMap.ride(a.p, b.p).then(function (c) {
          if (cur !== trip) return;
          var venue = w.venue || (w.to.match(/^([^\d,]{3,}?)\s+\d/) || [])[1] || '', name = [w.label, venue].filter(Boolean).join(' · ') || w.to.split(',')[0], street = toHome ? '' : st2 ? st2.addr : venue && w.to.indexOf(venue) === 0 ? w.to.slice(venue.length).replace(/^[,\s]+/, '') : /\d/.test(w.to) ? w.to : str(b.text, 200);
          /* no time given: the flight says it, or the check-in hour; failing that a guess that is named as one. The start always goes in. */
          var early = 20, start = w.start, leave = w.leave, drive = c ? c.s / 60 : 60, why = '', memoA = '', memoB = '', fl = a.flight, land = '';
          if (fl && fl.end) { land = wall(fl.end, fl, a.p); memoA = '비행기 ' + land + ' 도착. 나오는 데 45분으로 잡았어요.'; }
          if (!leave && !start && land) { leave = up5(mins(land) + 45); why = '비행기가 ' + land + '에 도착해서, 나오는 데 45분을 잡았어요.'; }
          if (!leave && !start && toAir && b.flight) { start = wall(b.flight.start, b.flight, b.p); early = 120; memoB = '비행기 ' + start + ' 출발. 2시간 전에 도착하도록 잡았어요.'; why = '비행기가 ' + start + '에 떠나서, 2시간 전에 도착하게 했어요.'; }
          if (!leave && !start && hb && hb.type === 'stay' && dayOf(hb.start) === i) { var ci = hb.start.slice(11); leave = back(ci, drive); why = '시간을 안 쓰셔서 체크인 ' + ci + '에 맞췄어요. 다르면 "2시에 출발"처럼 말해 주세요.'; }
          if (!leave && !start) { var nw = new Date(), m10 = 600; if (trip.start && dayDate(i).toDateString() === nw.toDateString()) m10 = Math.max(600, nw.getHours() * 60 + nw.getMinutes() + 10); leave = up5(m10); why = '시간을 안 쓰셔서 ' + leave + ' 출발로 넣었어요. 다르면 "2시에 출발"처럼 말해 주세요.'; }
          if (!leave) leave = back(start, drive + early);
          var arrive = early === 120 ? back(start, early) : start || (c ? up5(mins(leave) + drive) : ''), list = trip.days[i], out = [];
          if (start && !memoB) memoB = start + ' 시작. ' + early + '분 일찍 도착하도록 잡았어요.';
          // suggested stops that fall into the drive, or before the plane has landed, make way; everything else is left alone
          list = list.filter(function (s) { var go = s.auto && !s.book && s.time && ((arrive && s.time >= leave && s.time <= arrive) || (AIRPORT.test(w.from) && s.time < leave)); if (go) out.push(s.name); return !go; });
          list = list.filter(function (s) { return !(s.want === '출발' && (s.time === leave || s.name === str(a.name + ' 출발', 100))) && !(s.want === '도착' && s.name === name); });
          var ofA = fl ? fl.id + ':z' : '', ofB = hb && hb.type === 'stay' && dayOf(hb.start) === i ? hb.id + ':a' : toAir && b.flight ? b.flight.id + ':a' : '';
          list = list.filter(function (s) { return !s.of || (s.of !== ofA && s.of !== ofB); });
          list.push(cleanStop({ name: a.name + ' 출발', of: ofA, book: ofA ? 'done' : '', kind: 'move', time: leave, lat: a.p[0], lng: a.p[1], want: '출발', memo: memoA }));
          list.push(cleanStop({ name: name, of: ofB, book: ofB ? 'done' : '', kind: hb && hb.type === 'stay' ? 'stay' : 'do', time: arrive, lat: b.p[0], lng: b.p[1], addr: street, want: '도착', memo: memoB }));
          trip.days[i] = list; day = i; save(); render();
          li.textContent = (note ? note + '\n' : '') + dayName(i) + '\n' + leave + ' ' + a.name + ' 출발 → ' + (arrive ? arrive + ' ' : '') + name
            + (c ? '\n차로 ' + window.TripMap.mins(c.s) + ', ' + K.far(c.m) + (w.start && !w.leave ? '. 시작 20분 전에 도착하는 시간이에요.' : '.') + ' 막히는 시간은 빠져 있으니 떠나기 전에 구글 맵으로 확인하세요.' : '\n걸리는 시간을 지금 못 가져왔어요. 시간은 어림이니 구글 맵으로 확인해 주세요.') + (why ? '\n' + why : '')
            + (w.leave && w.start && c && mins(w.leave) + c.s / 60 > mins(w.start) ? '\n⚠️ 이 시간에 떠나면 늦어요.' : '') + (out.length ? '\n이동 시간과 겹친 추천은 뺐어요: ' + out.join(', ') : '');
          var g = link('구글 맵으로 가는 길', 'https://www.google.com/maps/dir/?api=1&origin=' + a.p.join(',') + '&destination=' + (toHome || st2 ? b.p.join(',') : encodeURIComponent(w.to)) + '&travelmode=driving'); g.className = 't-go'; li.appendChild(g);
          remember(trip, text, li.firstChild.nodeValue); undoable(li, trip, was); return true;
        });
      });
    }).catch(function () { li.textContent = '지금은 길을 찾을 수 없어요. 잠시 뒤 다시 말해 주세요.'; }).then(function (ok) { talking = false; $('chat-go').disabled = false; down(); return ok; });
  }
  // the way, and a place to eat on it when that was asked for too
  function goFull(text, way, note) { return goThere(text, way, note).then(function (ok) { if (ok && way.meal) return onWay(text, { want: way.meal, quiet: true }); }); }
  function eatWant(text) { var m = window.Wish.labels.filter(function (l) { return l !== '맛집' && text.indexOf(l) >= 0; })[0]; if (m) return m; var l = window.Wish.read(text, 1).filter(function (o) { return o.want && o.want.kind !== 'do' && o.want.kind !== 'see'; })[0]; return l ? l.want.label : ''; }

  /* restaurants from Google Maps, found by Claude: shown as cards to choose from, with Google named as the source and a link to each.
     Google's results may not be put on another map, so the pin is looked up on the free map by itself, and ratings and hours are not kept. */
  var gmiss = '';                                          // why Google Maps could not be used last time
  function googleEat(text, li, c) {
    window.Brain.trip = c.trip.id;
    gmiss = ''; if (!window.Brain.on()) return Promise.resolve(false);
    var trip = c.trip, was = snap(trip), d = null; if (c.day) { var z = dayDate(c.i); d = z.getFullYear() + '-' + ('0' + (z.getMonth() + 1)).slice(-2) + '-' + ('0' + z.getDate()).slice(-2); }
    li.textContent = window.Brain.who() + '가 구글 맵에서 찾는 중…';
    return window.Brain.eat(text, c.about, { query: (c.want || '') + ' restaurant', line: c.line || null, at: c.at, day: d || '', from: Math.max(0, Math.round(c.eat)), to: Math.round(c.eat) + 50, avoid: trip.shown.concat(trip.days[c.i].map(function (s) { return s.name; })) }, trip.chat).then(function (a) {
      if (cur !== trip) return true;
      if (!a.places.length) { var no = (str(a.reply, 300) || '마땅한 곳을 못 찾았어요.') + (trip.shown.length ? '\n이미 보여드린 곳은 빼고 찾았어요.' : ''); li.textContent = no; remember(trip, c.quiet ? '' : text, no); return true; }
      li.textContent = str(a.reply, 300) || '이런 곳이 있어요.'; var cards = [];
      a.places.forEach(function (x) {
        trip.shown.push(x.id, str(x.name, 200)); var b = el('div', 'e-card'), t = el('p', 'e-time', c.times ? '시간을 계산하는 중…' : ''), go = btn('p-btn', '이 집으로', function () { choose(x, b); }); x.go = function (said) { return choose(x, b, said); };
        b.appendChild(el('strong', '', str(x.name, 100))); b.appendChild(el('span', 'e-meta', [x.rating ? '★ ' + x.rating + ' (' + Number(x.reviews || 0).toLocaleString() + ')' : '', x.price, str(x.type, 40), x.open ? '그 시간에 영업' : '영업시간 확인 필요'].filter(Boolean).join(' · ')));
        var dish = (Array.isArray(x.menu) ? x.menu : []).map(function (m) { var k = str(m.ko, 40), as = str(m.as, 40); return !k || k.toLowerCase() === as.toLowerCase() ? as : k + ' (' + as + ')'; });
        if (dish.length) b.appendChild(el('p', 'e-menu', '🍽️ ' + dish.join(', '))); else if (x.why) b.appendChild(el('p', '', str(x.why, 200)));
        if (c.times) b.appendChild(t);
        var row = el('div', 'p-row'); row.appendChild(go); var m = link('Google Maps', K.http(x.link) || 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(x.name) + '&query_place_id=' + encodeURIComponent(x.id)); m.className = 'p-btn'; row.appendChild(m); b.appendChild(row); li.appendChild(b); cards.push([x, t]);
      });
      if (a.v < 25) li.appendChild(el('p', 'p-hint', '주력 메뉴는 스크립트를 최신 코드(VERSION 25)로 바꾸면 나와요.'));
      li.appendChild(btn('t-undo', '다른 집 더 보기', function () { if (!talking && cur === trip) c.again(); }));
      li.appendChild(el('span', 't-by', '식당 정보: Google Maps' + (a.places.some(function (x) { return x.menu && x.menu.length; }) ? ' · 메뉴는 후기에 나온 것' : '') + (a.model ? ' · ' + modelName(a.model) : '')));
      offered = { trip: trip.id, list: a.places };
      // ratings stay with Google; names, dishes and our own times are remembered
      var tale = function () { return (str(a.reply, 300) ? str(a.reply, 300) + '\n' : '') + '보여드린 식당:\n' + a.places.map(function (x, n) { return (n + 1) + '. ' + x.name + (x.menu && x.menu.length ? ' (' + x.menu.map(function (m) { return m.ko; }).join(', ') + ')' : '') + (x.say ? ' — ' + x.say.replace(/\n/g, ', ') : ''); }).join('\n'); };
      var mem = remember(trip, c.quiet ? '' : text, tale()); down();
      if (c.times) cards.reduce(function (q, k) { return q.then(function () { return c.times(k[0]).then(function (w) { k[0].w = w; k[1].textContent = k[0].say = c.tell(w); mem.it = str(tale(), 2000); if (trip.chat.indexOf(mem) >= 0) save(); }, function () { k[1].textContent = '시간은 지금 계산하지 못했어요.'; }); }); }, Promise.resolve());
      return true;
    }, function (e) { gmiss = e && e.ai || 'busy'; if (gmiss === 'none') gmiss = ''; li.textContent = '무료 지도에서 찾는 중…'; return false; });
    function choose(x, b, said) {
      if (talking || cur !== trip) return Promise.resolve(); talking = true; var wait1 = el('p', '', '일정에 넣는 중…'); b.appendChild(wait1);
      return Promise.all([x.w || !c.times ? x.w : c.times(x), pin(x)]).then(function (v) {
        var t = c.place(x, v[0], v[1]); day = c.i; save(); render(); wait1.remove();
        var me1 = said || x.name + '(으)로'; bubble('me', me1); var say1 = bubble('it', t + (v[1] ? '' : '\n무료 지도에서 위치를 못 찾아 핀은 없어요. 일정의 구글 맵 링크로 찾아가세요.')); remember(trip, me1, say1.textContent); undoable(say1, trip, was);
      }).catch(function () { wait1.textContent = '지금은 넣지 못했어요. 잠시 뒤 다시 눌러 주세요.'; }).then(function () { talking = false; down(); });
    }
    function pin(x) {
      var g = [x.lat, x.lng], close = function (l) { return l.map(function (y) { return K.okPos(y.lat, y.lon != null ? y.lon : y.lng); }).filter(function (p) { return p && map.distance(p, g) < 600; })[0] || null; };
      return (K.usAddress(x.addr) ? K.lookup(x.addr).then(close).catch(function () { return null; }) : Promise.resolve(null)).then(function (p) { return p || K.search(x.name, g, false).then(close).catch(function () { return null; }); });
    }
  }
  function fromTo(name, d) { return '🚗 ' + str(name, 40).replace(/ 출발$/, '') + '에서 차로 ' + window.TripMap.mins(d.s) + ' · ' + K.far(d.m); }
  // "점심은 라멘": somewhere near where they are at that hour
  function eatNear(text, e, quiet) {
    var trip = cur, i = Math.round(+e.day) - 1; if (!(i >= 0 && i < trip.days.length)) i = day;
    var w = window.Wish.want(str(e.want, 20)), k = e.kind === 'cafe' ? 'cafe' : 'food', time = /^\d\d:\d\d$/.test(e.time) ? e.time : openTime(i, k);
    if (!quiet) bubble('me', text); var li = bubble('it', '식당을 찾는 중…'); talking = true; $('chat-go').disabled = true;
    var prev = placed(trip.days[i]).filter(function (s) { return s.time && s.time <= time; }).sort(byTime).pop() || hotel(i - 1);      // where they come from
    return anchor(i, time).then(function (p) {
      return googleEat(text, li, { trip: trip, i: i, day: trip.start, at: p, eat: mins(time), want: w ? w.label : k === 'cafe' ? 'cafe' : '', about: { eatAt: time, where: 'near their stops around that time', food: w ? w.label : k }, quiet: quiet,
        times: prev && function (x) { return window.TripMap.ride(at(prev), [x.lat, x.lng]).then(function (d) { return { d: d }; }); }, tell: function (w) { return w.d ? fromTo(prev.name, w.d) : '걸리는 시간은 지금 계산하지 못했어요.'; },
        place: function (x, n, pos) { return put(i, { name: x.name, kind: k, lat: pos && pos[0], lng: pos && pos[1], link: x.link, auto: 0 }, { time: time, exact: true }); },
        again: function () { return eatNear('다른 집 더 보여줘', e); } });
    }, function () { return false; }).then(function (ok) {
      talking = false; $('chat-go').disabled = false;
      if (ok) { down(); return; }
      li.remove(); if (!quiet) $('chat-log').lastChild.remove(); return talk(text, false, { reply: '', edits: [e], model: '', quiet: quiet });
    });
  }

  /* somewhere to eat between two stops: real places along the road, times worked out from real drives (onway.js) */
  function onWay(text, o) {
    window.Brain.trip = cur.id;
    if (talking) return Promise.resolve();
    var trip = cur, i = day, W = window.OnWay, f = o.to_id && find(String(o.to_id)); if (f) i = f.i;
    if (!o.quiet) bubble('me', text); var li = bubble('it', '가는 길의 식당을 찾는 중…'), was = snap(trip), base = trip.days[i].slice(), out = [];
    function say(t) { li.textContent = t; remember(trip, o.quiet ? '' : text, t); down(); }
    var list = placed(base).filter(function (s) { return s.time; }).sort(byTime), onto = f && list.indexOf(f.s) > 0 && f.s.want !== '가는 길' ? f.s : null;
    if (!onto) onto = list.filter(function (s, k) { return k && s.want === '도착'; })[0];
    if (!onto) list.forEach(function (s, k) { if (k && s.want !== '가는 길' && !flies(list[k - 1], s) && (!onto || map.distance(at(list[k - 1]), at(s)) > map.distance(at(list[list.indexOf(onto) - 1]), at(onto)))) onto = s; });
    if (!onto) { say('어디에서 어디로 가는 길인지 아직 일정에 없어요. "집에서 출발해서 12:30까지 (주소) 가는 길에 식당 넣어줘"처럼 써 주세요.'); return Promise.resolve(); }
    // what was suggested for this stretch before makes way for the new one
    var g = o.from_id && find(String(o.from_id)), start = g && g.i === i && g.s.lat != null && g.s.time && g.s.time < onto.time && !(g.s.auto && g.s.kind === 'food') ? g.s : null, k = list.indexOf(onto);
    var goes = function (s) { return s.want === '가는 길' && !s.book || s.auto && !s.book && ( s.kind === 'food' || s.kind === 'cafe'); };
    if (!start) for (k = k - 1; k >= 0; k--) if (!goes(list[k])) { start = list[k]; break; }
    if (!start) { say('출발하는 곳을 몰라요. "집에서 출발"처럼 출발하는 곳도 써 주세요.'); return Promise.resolve(); }
    if (flies(start, onto)) { say('공항에서 공항까지는 비행기로 가는 구간이라 가는 길에 들를 식당이 없어요.'); return Promise.resolve(); }
    base = base.filter(function (s) { var go = goes(s) && s.time && s.time > start.time && s.time < onto.time; if (go) out.push(s.name); return !go; });
    var skip = {}; trip.shown.concat(out).forEach(function (n) { skip[n] = 1; }); base.forEach(function (s) { skip[s.name] = 1; });
    talking = true; $('chat-go').disabled = true;
    var want = window.Wish.want(str(o.want, 20)), filters = want && want.kind !== 'do' && want.kind !== 'see' && want.label !== '맛집' ? want.q : ['["amenity"~"^(restaurant|fast_food|food_court)$"]'];
    var landed = start.want === '출발' && /^비행기 /.test(start.memo), fixed = start.want !== '출발' || landed, loose = onto.want === '도착' && !/시작|^비행기/.test(onto.memo), by = loose ? null : onto.want === '도착' ? mins(onto.time) - (/^비행기/.test(onto.memo) ? 0 : W.EARLY) : onto.time ? mins(onto.time) : null;
    var later = function (d, w) { return loose ? d.map(function (s) { return s.id === onto.id ? Object.assign({}, s, { time: W.clock(Math.ceil(w.there / 5) * 5) }) : s; }) : d; };
    return window.TripMap.ride(at(start), at(onto)).then(function (c) {
      if (!c || !c.line.length) { say('지금은 가는 길을 못 가져와서 식당을 못 찾았어요. 잠시 뒤 다시 말해 주세요.'); return; }
      var stay0 = fixed && !landed ? { food: 50, cafe: 30, do: 60, see: 60 }[start.kind] || 0 : 0;
      var p = { drive: c.s / 60, metres: c.m, by: fixed ? null : by, fixed: fixed, leave: mins(start.time) + stay0, meal: /^\d\d:\d\d$/.test(o.time || '') ? mins(o.time) : null };
      var mid = W.best(p), eatm = W.eatAt(p, mid, 50), spot = W.spot(c.line, mid);
      function seatG(x) { return Promise.all([window.TripMap.ride(at(start), [x.lat, x.lng]), window.TripMap.ride([x.lat, x.lng], at(onto))]).then(function (d) { if (!d[0] || !d[1]) throw new Error('ride'); var w = W.times(Object.assign({}, p, { by: by }), { type: 'restaurant' }, d[0].s, d[1].s); w.d = d[0]; return w; }); }
      // Google Maps first, searched by Claude; the free map below when that is not set up
      return googleEat(text, li, { trip: trip, i: i, day: trip.start, at: spot, line: W.stretch(c.line, mid, c.m), eat: eatm, want: want ? want.label : '',
        about: { eatAbout: W.clock(Math.max(0, eatm)), where: 'on the road from ' + (start.want === '출발' ? 'home' : start.name) + ' to ' + onto.name, driveMinutes: Math.round(p.drive), minutesToEat: 50, food: want ? want.label : '' },
        times: seatG, tell: function (w) { return fromTo(start.name, w.d) + '\n' + W.clock(w.leave) + ' 출발 → ' + W.clock(w.eat) + ' 식사 → ' + W.clock(w.there) + ' 도착' + (w.extra > 1 ? ' (+' + w.extra + '분)' : '') + (w.late ? ' ⚠️ ' + w.late + '분 늦음' : ''); },
        place: function (x, w, pin) {
          var d = base.filter(function (s) { return s.id !== start.id; }), st1 = Object.assign({}, start); if (!fixed && w.leave >= 0) st1.time = W.clock(w.leave);
          d.push(cleanStop(st1)); d.push(cleanStop({ name: x.name, kind: 'food', time: W.clock(w.eat), lat: pin && pin[0], lng: pin && pin[1], link: x.link, want: '가는 길', memo: '식사 ' + w.stay + '분으로 계산' })); trip.days[i] = later(d, w);
          return dayName(i) + '\n' + W.clock(w.leave) + ' ' + start.name.replace(/ 출발$/, '') + ' 출발' + (st1.time !== start.time ? ' (원래 ' + start.time + ')' : '') + '\n' + W.clock(w.eat) + ' ' + x.name + ', ' + w.stay + '분 식사\n' + W.clock(w.there) + ' ' + onto.name + ' 도착' + (onto.want === '도착' && /시작/.test(onto.memo) ? ', ' + onto.time + ' 시작' : '') + '\n막히는 시간은 빠져 있어요.' + (w.late ? '\n⚠️ 이대로면 ' + w.late + '분 늦어요.' : '') + (out.length ? '\n전에 넣은 곳은 뺐어요: ' + out.join(', ') : '');
        }, again: function () { return onWay('다른 집 더 보여줘', { want: o.want, time: o.time, from_id: start.id, to_id: onto.id }); }, quiet: o.quiet }).then(function (ok) { if (ok) return;
      return W.find(c.line, p, filters, trip.start ? dayDate(i) : null, skip).then(function (l) {
        if (!l.length && trip.shown.length) { trip.shown = []; save(); say('새로 보여드릴 곳이 더 없어요. 다음에는 처음부터 다시 보여드릴게요. 다른 음식으로 말해 보셔도 돼요.'); return; }
        if (!l.length) { say((want && want.label !== '맛집' ? '가는 길에서 ' + want.label + ' 파는 곳을' : '가는 길에서 식당을') + ' 못 찾았어요. 다른 음식으로 말해 보세요. 일정은 그대로예요.'); return; }
        if (fixed) p.by = by;
        l = l.slice(0, 40);
        var ask1 = window.Brain.on() ? window.Brain.pick(text, l.map(function (x, n) { return { n: n, name: x.name, type: x.type, cuisine: x.cuisine || undefined, hours: x.hours || undefined, open: x.open, eatAt: W.clock(x.eat), kmOffRoad: +(x.off / 1000).toFixed(1) }; }), { from: start.name, to: onto.name, driveMinutes: Math.round(p.drive), wanted: want ? want.label : '', turnedDown: out }, trip.chat).catch(function () { return null; }) : Promise.resolve(null);
        return ask1.then(function (a) {
          var top = a && Array.isArray(a.order) ? a.order.map(function (n) { return l[n]; }).filter(Boolean) : [], first = top[0], by1 = first && a.model ? modelName(a.model) : '';
          l.forEach(function (x) { if (top.length < 3 && top.indexOf(x) < 0 && !top.some(function (y) { return y.name === x.name; })) top.push(x); });
          function seatAt(x) {
            return Promise.all([window.TripMap.ride(at(start), at(x)), window.TripMap.ride(at(x), at(onto))]).then(function (d) {
              if (!d[0] || !d[1]) throw new Error('ride');
              return { x: x, a: d[0].s, b: d[1].s, w: W.times(p, x, d[0].s, d[1].s) };
            });
          }
          function put1(z) {
            var x = z.x, w = z.w, d = base.filter(function (s) { return s.id !== start.id; }), st1 = Object.assign({}, start), old = start.time;
            if (!fixed && w.leave >= 0) st1.time = W.clock(w.leave);
            d.push(cleanStop(st1)); d.push(cleanStop({ name: x.name, kind: x.type === 'cafe' ? 'cafe' : 'food', time: W.clock(w.eat), lat: x.lat, lng: x.lng, addr: x.addr, tel: x.tel, web: x.web, auto: 1, want: '가는 길', memo: [x.cuisine, '식사 ' + w.stay + '분으로 계산'].filter(Boolean).join(' · ') }));
            trip.days[i] = later(d, w); day = i; save(); if (cur === trip) render();
            var t = dayName(i) + '\n' + W.clock(w.leave) + ' ' + start.name.replace(/ 출발$/, '') + ' 출발' + (st1.time !== old ? ' (원래 ' + old + ')' : '') + '\n' + W.clock(w.eat) + ' ' + x.name + (x.cuisine ? ' (' + x.cuisine + ')' : '') + ', ' + w.stay + '분 식사\n' + W.clock(w.there) + ' ' + onto.name + ' 도착' + (onto.want === '도착' && /시작/.test(onto.memo) ? ', ' + onto.time + ' 시작' : '')
              + '\n운전: ' + start.name.replace(/ 출발$/, '') + '에서 식당까지 ' + window.TripMap.mins(z.a) + ', 식당에서 ' + window.TripMap.mins(z.b) + (w.extra > 1 ? ' (바로 가는 것보다 ' + w.extra + '분 더)' : '') + '. 막히는 시간은 빠져 있어요.'
              + (w.late ? '\n⚠️ 이대로면 ' + w.late + '분 늦어요. 먼저 출발하거나 식사를 줄여야 해요.' : '') + (x === first && a.why ? '\n' + str(a.why, 200) : a && !first ? '\n딱 맞는 곳은 못 골라서 길에서 가까운 곳으로 넣었어요.' : '')
              + '\n' + (x.open ? '지도에 적힌 영업시간으로는 열려 있어요. 연휴에는 다를 수 있으니 확인하세요.' : '영업시간은 지도에 없거나 확실하지 않아요. 꼭 확인하세요.') + (out.length ? '\n전에 추천한 곳은 뺐어요: ' + out.join(', ') : '');
            return t;
          }
          function show(z, box) {
            var t = put1(z); box.textContent = t; if (by1) box.appendChild(el('span', 't-by', by1));
            var m1 = link('구글 맵에서 영업시간·평점 보기', 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(z.x.local + ' ' + (z.x.addr || z.x.lat + ',' + z.x.lng))); m1.className = 't-go'; box.appendChild(m1);
            var m2 = link('구글 맵으로 가는 길 (식당 들러서)', 'https://www.google.com/maps/dir/?api=1&origin=' + at(start).join(',') + '&waypoints=' + z.x.lat + ',' + z.x.lng + '&destination=' + at(onto).join(',') + '&travelmode=driving'); m2.className = 't-go'; box.appendChild(m2);
            var three = [z.x].concat(top.filter(function (x) { return x !== z.x; }).slice(0, 2)); offered = { trip: trip.id, list: three };
            three.slice(1).forEach(function (x) {
              var alt = btn('t-undo', '대신 ' + x.name + (x.cuisine ? ' (' + str(x.cuisine, 20) + ')' : ''), function () {
                if (talking || cur !== trip) return; talking = true; this.textContent = '시간을 계산하는 중…';
                seatAt(x).then(function (y) { remember(trip, '대신 ' + x.name, show(y, box)); }, function () { box.appendChild(el('p', '', '지금은 시간을 계산하지 못했어요.')); }).then(function () { talking = false; down(); });
              }); x.go = function () { alt.click(); }; box.appendChild(alt);
            });
            z.x.go = function (said) { bubble('me', said); bubble('it', z.x.name + '은(는) 이미 일정에 들어 있어요.'); }; undoable(box, trip, was); return t;
          }
          // the first that does not cost a long way round
          return top.reduce(function (q, x) { return q.then(function (z) { return z && z.w.extra <= 25 ? z : seatAt(x).then(function (y) { return !z || y.w.extra < z.w.extra ? y : z; }, function () { return z; }); }); }, Promise.resolve(null)).then(function (z) {
            if (!z) { say('식당은 찾았지만 걸리는 시간을 지금 계산하지 못해서 넣지 않았어요. 잠시 뒤 다시 말해 주세요.'); return; }
            if (cur !== trip) return;
            top.slice(0, 3).forEach(function (x) { trip.shown.push(x.name); });
            var hint = gmiss; remember(trip, o.quiet ? '' : text, show(z, li)); if (hint) li.insertBefore(el('p', 'p-hint', '무료 지도에서 찾았어요. ' + window.Brain.why(hint)), li.firstChild.nextSibling);
          });
        });
      }); });
    }).catch(function () { li.textContent = '지금은 식당을 찾을 수 없어요. 잠시 뒤 다시 말해 주세요. 일정은 그대로예요.'; }).then(function () { talking = false; $('chat-go').disabled = false; down(); });
  }

  /* "일정 넣어줘": real places around the trip are collected, Gemini makes a route of them, and it goes into the days.
     o: { days: [indexes], picks: [places just suggested] } */
  function planTalk(text, o) {
    o = o || {}; if (talking) return Promise.resolve();
    var trip = cur, was = JSON.stringify(trip.days), one = window.Wish.day(text, trip.days.length), picks = o.picks || [], on = window.Wish.trip(text).date;
    if (one == null && on && trip.start) one = trip.days.findIndex(function (d, i) { return dayDate(i).toDateString() === on.toDateString(); });
    var hrs = function (i) { return gaps(isToday(i) ? todayLeft : free)(i); };
    var ds = o.days || (one != null ? [one] : scope(text, null)) || [day], idx = ds.filter(function (i) { return i >= 0 && i < trip.days.length && hrs(i).length; });
    bubble('me', text); var wait = bubble('it', '갈 만한 곳을 모으는 중…'), by = '', reply = '', lost = [];
    if (trip.lat == null) { wait.textContent = '여행지 위치를 몰라요. 여행 수정에서 지역 이름을 다시 저장해 주세요.'; return Promise.resolve(); }
    if (!idx.length) { wait.textContent = '일정을 넣을 빈 시간이 없어요. "저녁 빼줘"처럼 먼저 비우거나 다른 날을 골라 주세요.'; return Promise.resolve(); }
    talking = true; $('chat-go').disabled = true; known = {};
    var c = [trip.lat, trip.lng], h = hotel(idx[0]) || hotel(idx[0] - 1), base = startHere(idx[0]) || (h ? at(h) : c), smart = ai && calUrl;
    function plain(note) {
      reply = note; var must = null; if (picks.length) { must = {}; must[idx[0]] = picks.slice(0, 6); }
      return fill(idx, startHere(idx[0]), hrs, must).then(function () { reply += (reply ? ' ' : '') + $('msg').textContent; });
    }
    function plan() {
      var none = function () { return []; };
      return sights(base, 8000).then(function (l) { return l.length >= idx.length * 3 ? l : sights(base, 25000); }).catch(none).then(function (s) {
        s.sort(function (a, b) { return b.score - map.distance(base, at(b)) / 8000 - (a.score - map.distance(base, at(a)) / 8000); }); s = s.slice(0, 20 + idx.length * 8);
        return foods([base].concat(s.slice(0, 4).map(at)), 900).catch(none).then(function (f) {
          f.sort(function (a, b) { return b.score - a.score; });
          var all = picks.concat(s, f.slice(0, 30 + idx.length * 8));
          all.forEach(function (x) { [x.name, x.local].forEach(function (n) { if (n && !known[flat(n)]) known[flat(n)] = x; }); });
          wait.textContent = window.Brain.who() + '가 동선을 짜는 중…';
          return ask(text.slice(0, 200) + '\n[planDays의 날마다 freeHours를 채우는 하루 동선을 만들어 add로 넣어라. 하루 볼거리 2~4곳에 점심과 저녁 식당. planPlaces에 있는 곳을 먼저 쓰고 name은 거기 적힌 그대로. picked는 방금 추천한 곳이니 꼭 넣어라. east/north(km)가 가까운 곳끼리 이어서 덜 걷게. 이미 있는 일정은 지우지 마라.]', {
            planDays: idx.map(function (i) { return i + 1; }), days: trip.days.map(function (d, i) { return { day: i + 1, date: trip.start ? dayName(i) : '', freeHours: idx.indexOf(i) >= 0 ? hrs(i).map(function (x) { return x[0]; }) : [], stops: d.slice().sort(byTime).map(function (x) { return { id: x.id, time: x.time, name: x.name, kind: x.kind, booked: x.book === 'done' }; }) }; }),
            picked: picks.map(function (x) { return x.name; }),
            planPlaces: all.map(function (x) { return { name: x.name, kind: x.kind, cuisine: x.kind === 'food' ? x.memo || undefined : undefined, east: +((x.lng - base[1]) * 111 * Math.cos(base[0] * Math.PI / 180)).toFixed(1), north: +((x.lat - base[0]) * 111).toFixed(1) }; })
          });
        });
      }).then(function (a) {
        if (cur !== trip) return;
        by = a.model ? modelName(a.model) : ''; reply = str(a.reply, 600);
        return a.edits.filter(function (e) { return e && (e.act === 'add' || e.act === 'home') && idx.indexOf(Math.round(+e.day) - 1) >= 0; }).slice(0, 80).reduce(function (p, e) {
          return p.then(function () { return cur === trip ? doEdit(e) : ''; }).then(function (x) { if (/^"|: 지금은/.test(x || '')) lost.push(str(e.name || e.local, 60)); });
        }, Promise.resolve());
      }).then(function () {
        if (cur === trip && JSON.stringify(trip.days) === was) return plain('AI가 고른 곳을 지도에서 못 찾아 다른 추천으로 넣었어요.');
      });
    }
    return (smart ? plan().catch(function (e) { return plain(window.Brain.why(e && e.ai) + ' 대신 기본 추천으로 넣었어요.'); }) : plain('')).then(function () {
      var old = {}; JSON.parse(was).forEach(function (d) { d.forEach(function (x) { old[x.id] = 1; }); });
      var lines = trip.days.map(function (d, i) { var n = d.filter(function (x) { return !old[x.id]; }).sort(byTime); return n.length ? dayName(i) + ': ' + n.map(function (x) { return x.time + ' ' + x.name; }).join(' → ') : ''; }).filter(Boolean);
      wait.textContent = [reply].concat(lines, lost.length ? ['지도에서 못 찾아 뺀 곳: ' + lost.join(', ')] : []).filter(Boolean).join('\n') || '넣을 곳을 못 찾았어요.'; if (lines.length) wait.textContent += others(text, ds);
      remember(trip, text, wait.textContent);
      if (by) wait.appendChild(el('span', 't-by', by));
      if (lines.length) {
        save();
        wait.appendChild(btn('t-undo', '되돌리기', function () { trip.days = JSON.parse(was).map(function (d) { return d.map(cleanStop); }); save(); this.remove(); if (cur === trip) render(); }));
        if (cur === trip) { day = idx[0]; render(); msg('일정을 넣었어요. 영업시간과 휴무일은 구글 맵에서 확인하세요.'); }
      }
      down();
    }).catch(function () { wait.textContent = '지금은 일정을 짜지 못했어요. 잠시 뒤 다시 말해 주세요.'; }).then(function () { talking = false; known = {}; $('chat-go').disabled = false; down(); });
  }
  function modelName(m) { return window.Brain.modelName(m); }

  /* the first screen hands over "일정 넣어줘": find the trip it belongs to, or make one, then plan it */
  // said on the list of trips: it goes to the trip it is about, or starts a new one
  function listTalk(text) {
    if (talking) return;
    var live = trips.filter(function (t) { return !over(t); }).sort(byStart), named = trips.filter(function (t) { return t.place.length > 1 && flat(text).indexOf(flat(t.place)) >= 0; })[0];
    function open(t) { showTrip(t); wide = text; talk(text); }
    if (named) return open(named);
    if (live.length && !window.Wish.plan(text)) return open(live[0]);
    function rule() {
      if (live.length && !window.Wish.trip(text).rest) return open(live[0]);
      if (window.Wish.isTrip(text)) return takeOver({ text: text });
      msg('먼저 여행을 고르거나 "교토 2박 3일 일정 짜줘"처럼 어디로 가는지 써 주세요.');
    }
    if (!window.Brain.on()) return rule();
    msg('생각하는 중…'); talking = true; window.Brain.trip = null;
    window.Brain.find(text, { town: '', nearby: [], saved: [] }, []).then(function (a) {
      talking = false; if (cur) return; msg('');
      if (live.length && !(a.action === 'plan' && a.place)) return open(live[0]);
      if (a.action === 'plan' || a.action === 'route' || a.action === 'add') return takeOver({ text: text, ai: a });
      msg((str(a.reply, 300) ? str(a.reply, 300) + '\n' : '') + '여행을 고르거나 어디로 가는지 써 주시면 일정에 넣을게요.');
    }, function () { talking = false; if (!cur) rule(); });
  }
  function takeOver(given) {
    var q = given || null; if (!q) try { q = JSON.parse(sessionStorage.getItem('places-plan')); sessionStorage.removeItem('places-plan'); } catch (e) { /* storage off */ }
    history.replaceState(null, '', location.pathname);
    if (!q || !q.text) return false;
    var w = window.Wish.trip(q.text), picks = (Array.isArray(q.picks) ? q.picks : []).map(function (x) { var s = cleanStop(x); return s && s.lat != null ? s : null; }).filter(Boolean), here = K.okPos((q.here || [])[0], (q.here || [])[1]);
    var g = q.ai || null, way = g ? window.Brain.route(g.action === 'route' ? g.route : null) : window.Wish.route(q.text), single = g ? g.action === 'add' : !way && !window.Wish.plan(q.text);
    if (g) { var gd = /^(\d{4})-(\d\d)-(\d\d)$/.exec(g.date || ''); w = { rest: str(g.place, 60).trim(), date: gd ? new Date(+gd[1], gd[2] - 1, +gd[3]) : null, days: Math.max(0, Math.min(14, Math.round(+g.days || 0))) }; }                // "일정에 금각사 넣어줘"
    msg('일정을 준비하는 중…');
    if (way) way.day = null;
    var where = way ? locate(way.to, here, way.venue).then(function (f) { return f ? K.nameAt(f.p).catch(function () { return ''; }).then(function (n) { return { name: n || '가는 길', p: f.p }; }) : null; }) : w.rest && w.rest.length < 25 && !window.Wish.hard(w.rest) && !single ? K.lookup(w.rest).then(function (r) { r = r.filter(function (y) { return /^(place|boundary)$/.test(y.category || ''); }); var p = r.length && K.okPos(r[0].lat, r[0].lon); return p ? { name: w.rest, p: p } : null; }).catch(function () { return null; }) : Promise.resolve(null);
    var guess1 = '';
    where.then(function (x) {
      if (x || way || (given && w.rest && !single)) return x;
      var p = picks.length ? at(picks[0]) : here; if (!p) return null;
      return K.nameAt(p).catch(function () { return ''; }).then(function (n) { return { name: n || '내 주변', p: p }; });
    }).then(function (x) {
      var live = trips.filter(function (t) { return !over(t); }).sort(byStart), iso = w.date ? w.date.getFullYear() + '-' + ('0' + (w.date.getMonth() + 1)).slice(-2) + '-' + ('0' + w.date.getDate()).slice(-2) : '', i = -1;
      if (way && !iso) {                                   // no day given: today, or tomorrow when it is already too late
        var z = new Date(), nowt = ('0' + z.getHours()).slice(-2) + ':' + ('0' + z.getMinutes()).slice(-2); if ((way.start || way.leave || '99') < nowt) z.setDate(z.getDate() + 1);
        iso = z.getFullYear() + '-' + ('0' + (z.getMonth() + 1)).slice(-2) + '-' + ('0' + z.getDate()).slice(-2); guess1 = '날짜를 안 쓰셔서 ' + (z.getMonth() + 1) + '월 ' + z.getDate() + '일로 넣었어요. 다르면 여행 수정에서 시작하는 날을 바꿔 주세요.';
      }
      if (way && !x) { render(); return msg('도착하는 곳을 못 찾았어요. 주소를 번지부터 써 주세요.'); }
      // a town was named but not found: never put it into some other trip
      if (!x && !way && !single && !picks.length && w.rest && !window.Wish.hard(w.rest)) { render(); return msg('"' + w.rest + '"이(가) 어디인지 못 찾았어요. 도시 이름을 그 나라 말이나 영어로 써 보세요. 예: "Kyoto 2박 3일 일정 짜줘"'); }
      if (single && live.length) x = null;                 // one place goes to the trip that is on
      var t = live.filter(function (t) {
        if (x && (t.lat == null || map.distance(x.p, [t.lat, t.lng]) > 6e4)) return false;
        if (!iso) return true;
        i = t.start ? Math.round((Date.parse(iso) - Date.parse(t.start)) / DAY) : -1; return i >= 0 && i < t.days.length;
      })[0], n = w.days || 1;
      if (!t) {
        if (!x) { render(); return msg('어디로 가는지 알려주세요. 예: "교토 2박 3일 일정 짜줘"'); }
        var d = new Date(); t = { id: K.newId(), chat: [], shown: [], place: x.name, start: iso || d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2), lat: x.p[0], lng: x.p[1], info: [], days: [] };
        while (t.days.length < n) t.days.push([]);
        trips.push(t); i = -1;
      }
      cur = t; day = i >= 0 ? i : 0; (Array.isArray(q.log) ? q.log : []).slice(-4).forEach(function (c) { if (c && c.me) t.chat.push({ me: str(c.me, 500), it: str(c.it, 1200), at: Date.now() }); }); save(); render();
      if (single) { talk(q.text); return; }
      if (way) { msg(''); way.day = day; goFull(q.text, way, guess1); return; }
      msg('일정을 짜는 중이에요…');
      planTalk(q.text, { picks: picks, days: i >= 0 ? [i] : cur.days.map(function (d, k) { return k; }) });
    });
    return true;
  }

  /* the bar between the days and the talk: drag to share the space; two taps go back to the usual sizes */
  (function () {
    var bar = $('chat-split'), low = bar.parentNode, KEY2 = 'places-chat-size', v = null, grab = null, tap = 0;
    try { v = +localStorage.getItem(KEY2) || null; } catch (e) { /* storage off */ }
    function now() { return $('chat').getBoundingClientRect().height / low.getBoundingClientRect().height * 100; }
    function show() { low.classList.toggle('sized', !!v); if (v) low.style.setProperty('--chat', v.toFixed(1) + '%'); bar.setAttribute('aria-valuenow', Math.round(v || now())); }
    function set(x) { v = Math.max(15, Math.min(80, x)); show(); }
    function keep() { try { if (v) localStorage.setItem(KEY2, v.toFixed(1)); else localStorage.removeItem(KEY2); } catch (e) { /* this visit only */ } $('chat-log').scrollTop = $('chat-log').scrollHeight; }
    bar.setAttribute('aria-valuemin', 15); bar.setAttribute('aria-valuemax', 80);
    bar.addEventListener('pointerdown', function (e) { if (e.button) return; grab = { off: e.clientY - bar.getBoundingClientRect().bottom, y: e.clientY, moved: false }; bar.setPointerCapture(e.pointerId); bar.classList.add('on'); e.preventDefault(); });
    bar.addEventListener('pointermove', function (e) {
      if (!grab || (!grab.moved && Math.abs(e.clientY - grab.y) < 4)) return;
      grab.moved = true; var b = low.getBoundingClientRect(); set((b.bottom - (e.clientY - grab.off)) / b.height * 100);
    });
    function end() {
      if (!grab) return; bar.classList.remove('on'); var t = Date.now();
      if (grab.moved) { v = Math.max(15, Math.min(80, now())); show(); keep(); t = 0; } else if (t - tap < 400) { v = null; show(); keep(); t = 0; }
      tap = t; grab = null;
    }
    bar.addEventListener('pointerup', end); bar.addEventListener('pointercancel', end);
    bar.addEventListener('keydown', function (e) { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') set(now() + (e.key === 'ArrowUp' ? 5 : -5)); else if (e.key === 'Enter') { v = null; show(); } else return; keep(); e.preventDefault(); });
    show();
  })();
  $('chat-in').addEventListener('focus', function () { if (cur) settle(); });
  $('chat-form').addEventListener('submit', function (e) { e.preventDefault(); if (talking) return; var t = $('chat-in').value.trim(); if (!t) return; $('chat-in').value = ''; if (cur) talk(t); else listTalk(t); });
  ['일정 넣어줘', '점심은 라멘', '오후에 카페', '야경 보고 싶어', '6시에 호텔로 복귀', '저녁 빼줘'].forEach(function (t) { $('chat-ex').appendChild(btn('', t, function () { talk(t); })); });
  $('forget').addEventListener('click', function () {
    if (talking || !confirm('모든 여행과 첫 화면의 대화를 지울까요? 일정은 그대로 남아요. AI도 다 잊어요.')) return;
    trips.forEach(function (t) { t.chat = []; t.digest = null; }); offered = null; shown = ''; try { localStorage.removeItem('places-asklog'); } catch (e) { /* storage off */ }
    save(); if (cur && !guest) showChat(); $('forget-msg').textContent = '모두 지웠어요.';
  });
  $('chat-del').addEventListener('click', function () { if (talking || !confirm('이 여행의 대화를 모두 지울까요? 일정은 그대로 남아요. AI도 이 대화를 잊어요.')) return; cur.chat = []; cur.digest = null; offered = null; shown = ''; save(); showChat(); });
  showAi();

  /* ---- shorter order ---- */
  function length(l) { var d = 0; for (var i = 1; i < l.length; i++) d += map.distance(at(l[i - 1]), at(l[i])); return d; }
  function orders(l) { if (l.length < 2) return [l]; var o = []; l.forEach(function (x, i) { orders(l.slice(0, i).concat(l.slice(i + 1))).forEach(function (r) { o.push([x].concat(r)); }); }); return o; }
  function shortest(l) { return orders(l).reduce(function (a, b) { return length(b) < length(a) - 1 ? b : a; }); }
  // meals, stays, travel and booked stops keep their time; the rest swap time slots
  $('tidy').addEventListener('click', function () {
    var list = placed(cur.days[day]).sort(byTime), slots = [];
    list.forEach(function (s, i) { if (s.time && !s.book && ['cafe', 'do', 'see'].indexOf(s.kind) >= 0) slots.push(i); });
    if (slots.length < 2) return msg('순서를 바꿀 수 있는 곳이 2곳 이상 있어야 해요. 식사와 예약한 곳은 그대로 둡니다.');
    if (slots.length > 7) return msg('하루에 7곳까지만 정리할 수 있어요.');
    var before = length(list), top = null, low = before;
    orders(slots.map(function (i) { return list[i]; })).forEach(function (o) {
      var l = list.slice(); slots.forEach(function (i, n) { l[i] = o[n]; });
      var d = length(l); if (d < low - 1) { low = d; top = o; }
    });
    if (!top) return msg('이미 가장 짧은 순서예요.');
    var times = slots.map(function (i) { return list[i].time; });
    top.forEach(function (s, n) { s.time = times[n]; });
    save(); render(); msg('동선을 ' + K.far(before - low) + ' 줄였어요.');
  });

  /* ---- new / edit trip ---- */
  var editing = null;
  function openTrip(t) {
    editing = t; gHere = null; chosen = []; take.job = (take.job || 0) + 1; $('g-chosen').textContent = ''; $('g-cal').style.display = t ? 'none' : '';
    $('trip-title').textContent = t ? '여행 수정' : '새 여행'; $('g-ok').textContent = t ? '저장' : '만들기';
    $('g-place').value = t ? t.place : ''; $('g-date').value = t ? t.start : ''; $('g-days').value = t ? t.days.length : 1;
    $('g-del').style.display = t ? '' : 'none'; $('g-autobox').style.display = $('g-wishbox').style.display = $('g-mustbox').style.display = t ? 'none' : ''; $('g-wish').value = $('g-must').value = ''; $('g-err').textContent = '';
    $('trip-dlg').showModal(); $('trip-dlg').scrollTop = 0;
    if (!t) loadGroups();
  }
  $('new').addEventListener('click', function () { openTrip(null); });
  $('t-edit').addEventListener('click', function () { openTrip(cur); });
  $('g-cancel').addEventListener('click', function () { $('trip-dlg').close(); });
  $('g-del').addEventListener('click', function () {
    if (!confirm(editing.place + ' 여행을 삭제할까요?')) return;
    trips = trips.filter(function (t) { return t !== editing; }); cur = firstTrip(); day = 0;
    save(); $('trip-dlg').close(); msg(''); render();
  });
  $('trip-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var place = $('g-place').value.trim(), n = Math.max(1, Math.min(14, Math.round(+$('g-days').value || 1))), t = editing, err = $('g-err');
    if (!place) { err.textContent = '가는 곳을 넣어 주세요.'; return; }
    if (t && t.days.slice(n).some(function (d) { return d.length; }) && !confirm('줄어드는 날의 일정은 지워집니다. 계속할까요?')) return;
    var ok = $('g-ok'); ok.disabled = true; err.textContent = '';
    var known = t && t.place === place && t.lat != null;
    var here = gHere && gHere.name === place ? gHere.p : null;
    (here ? Promise.resolve([{ lat: here[0], lon: here[1] }]) : known ? Promise.resolve([{ lat: t.lat, lon: t.lng }]) : K.lookup(place).catch(function () { return null; })).then(function (r) {
      ok.disabled = false;
      if (!$('trip-dlg').open) return;
      if (r && !r.length) { err.textContent = '그런 곳을 못 찾았어요. 도시 이름으로 다시 써 보세요.'; return; }
      var p = r ? K.okPos(r[0].lat, r[0].lon) : null, fresh = !t;
      if (fresh) { leaveGuest(); t = { id: K.newId(), days: [], chat: [], shown: [], info: chosen.filter(function (b) { return b.type !== 'eat'; }) }; trips.push(t); }
      t.place = place; t.start = $('g-date').value; t.lat = p ? p[0] : null; t.lng = p ? p[1] : null;
      while (t.days.length < n) t.days.push([]);
      t.days.length = n; cur = t; if (fresh) day = 0; weave(t, 'day');
      msg(p ? '' : '여행지 위치를 못 가져와서 추천은 못 넣었어요. 나중에 여행 수정에서 다시 저장해 주세요.');
      if (fresh && chosen.length) { $('info').open = false; seat(t, chosen.filter(function (b) { return b.type === 'eat'; })); }
      save(); $('trip-dlg').close(); render();
      // first where the hotels are, then the plan around them
      var stays = fresh ? locateStays(t, t.info) : Promise.resolve(); if (fresh) stays.then(function () { return locateEats(t); }).then(function () { return locateEnds(t); });
      var must = names($('g-must').value), wish = $('g-wish').value.trim(), auto = $('g-auto').checked, me1 = here && !gHere.hotel, ready = Promise.resolve(), hold = fresh && t.info.some(function (b) { return b.type === 'stay'; });
      if (hold && p && (must.length || auto)) msg('예약을 일정에 넣었어요. 호텔 위치를 찾는 중…');
      if (fresh) ready = (hold ? Promise.race([stays, wait(8000)]) : ready).then(function () {
        if (cur !== t) return;
        if (must.length) return planAround(must, auto);
        if (p && auto) return me1 && t.days.length === 1 ? fill([0], here, todayLeft) : fill(t.days.map(function (d, i) { return i; }), me1 ? here : null, gaps(free));
      });
      if (fresh && wish) ready.then(function () { if (cur === t) talk(wish, true); });
    });
  });

  /* ---- add / edit stop ---- */
  var st = null, sk = 'food', pos = null, pick = null, mark = null, job = 0, extra = {};
  KINDS.forEach(function (k) { var b = btn('', k[2] + ' ' + k[1], function () { sk = k[0]; paint(); }); b.dataset.k = k[0]; $('s-kind').appendChild(b); });
  function paint() { Array.prototype.forEach.call($('s-kind').children, function (b) { b.setAttribute('aria-pressed', String(b.dataset.k === sk)); }); }
  function setPos(p, text) {
    pos = p; job++; if (mark) { mark.remove(); mark = null; }
    if (p) { mark = L.marker(p, { icon: L.divIcon({ className: '', html: '<div class="t-num">●</div>', iconSize: [30, 30] }) }).addTo(pick); pick.setView(p, Math.max(pick.getZoom(), 15)); }
    $('s-pos').textContent = text || (p ? '위치를 정했어요. 지도를 누르면 옮길 수 있어요.' : '찾기를 쓰거나 지도를 눌러 위치를 정하세요.');
  }
  function openStop(s, draft) {
    st = s; var v = s || draft || { kind: 'food', book: '' };
    $('stop-title').textContent = s ? '장소 수정' : '장소 추가'; $('s-del').style.display = s ? '' : 'none';
    ['name', 'time', 'addr', 'tel', 'code', 'web', 'memo', 'book'].forEach(function (k) { $('s-' + k).value = v[k] || ''; });
    extra = { link: v.link || '' }; sk = v.kind; paint(); $('s-found').textContent = ''; $('s-err').textContent = '';
    var d = $('s-day'); d.textContent = ''; cur.days.forEach(function (x, i) { var o = el('option', '', dayName(i)); o.value = i; d.appendChild(o); }); d.value = day;
    var m = $('s-mine'); m.textContent = ''; m.appendChild(el('option', '', '직접 입력')).value = '';
    mine.forEach(function (p) { var o = el('option', '', kind(p.kind)[2] + ' ' + p.name); o.value = p.id; m.appendChild(o); });
    $('s-minebox').style.display = s || !mine.length ? 'none' : '';
    finder.clear();
    $('stop-dlg').showModal(); $('stop-dlg').scrollTop = 0;
    if (!pick) { pick = K.tiles(L.map('pick').setView(map.getCenter(), 12)); pick.on('click', function (e) { var w = e.latlng.wrap(); setPos([w.lat, w.lng]); }); }
    pick.invalidateSize(); pick.setView(map.getCenter(), Math.min(map.getZoom(), 13), { animate: false });
    setPos(v.lat != null ? at(v) : null);
  }
  $('add').addEventListener('click', function () { openStop(null); });
  K.shops(map, function () { return cur && !guest ? { text: '+ ' + (day + 1) + '일차에 추가', run: function (p) { openStop(null, p); } } : null; });
  $('s-cancel').addEventListener('click', function () { $('stop-dlg').close(); });
  $('stop-dlg').addEventListener('close', function () { job++; });
  $('s-mine').addEventListener('change', function () {
    var id = this.value, p = mine.filter(function (x) { return x.id === id; })[0]; if (!p) return;
    $('s-name').value = p.name; $('s-addr').value = p.addr || ''; $('s-memo').value = p.memo || ''; sk = p.kind; paint();
    extra.link = p.link || ''; setPos(p.lat != null ? at(p) : null);
  });
  $('s-addr').addEventListener('input', function () {
    if (!/^https?:/.test(this.value)) return;
    var r = K.readMap(this.value); extra.link = this.value.trim(); this.value = '';
    if (r.name && !$('s-name').value) $('s-name').value = r.name;
    if (r.pos) setPos(r.pos, '링크에서 위치를 읽었어요.'); else $('s-pos').textContent = '링크는 넣었지만 위치는 안 들어 있어요. 찾거나 지도를 눌러 주세요.';
  });
  var finder = K.finder($('s-q'), $('s-hits'), function (t) { $('s-qmsg').textContent = t; }, function () {
    // near me when I am there; otherwise near that day's stops, the hotel, or the town
    var c = cur.lat != null ? [cur.lat, cur.lng] : null, i = +$('s-day').value || 0, l = placed(cur.days[i] || []).sort(byTime), h = hotel(i) || hotel(i - 1);
    if (me.here && (!c || map.distance(me.here, c) < 5e4)) return me.here;
    return l.length ? at(l[l.length - 1]) : h ? at(h) : c;
  }, function (x) {
    $('s-name').value = x.name; $('s-addr').value = x.addr; extra.link = ''; sk = x.kind; paint(); $('s-found').textContent = '';
    setPos([x.lat, x.lng], '검색한 곳의 위치예요. 지도를 누르면 옮길 수 있어요.');
  });
  $('s-go').addEventListener('click', finder.go);
  $('s-find').addEventListener('click', function () {
    var a = $('s-addr').value.trim(), n = $('s-name').value.trim(), ul = $('s-found'), j = ++job;
    if (!a && !n) { $('s-pos').textContent = '이름이나 주소를 먼저 넣어 주세요.'; return; }
    ul.textContent = ''; $('s-pos').textContent = '찾는 중…';
    K.lookup(a || n + ' ' + cur.place).then(function (r) { return r.length || !n ? r : K.lookup(n); }).then(function (r) {
      if (j !== job) return;
      $('s-pos').textContent = r.length ? '맞는 곳을 고르세요.' : '못 찾았어요. 지도를 눌러 주세요.';
      r.forEach(function (x) { ul.appendChild(el('li')).appendChild(btn('', x.display_name, function () { ul.textContent = ''; setPos(K.okPos(x.lat, x.lon)); })); });
    }).catch(function () { if (j === job) $('s-pos').textContent = '검색이 안 돼요. 지도를 눌러 주세요.'; });
  });
  $('stop-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var v = { id: st ? st.id : K.newId(), kind: sk, link: extra.link, of: st && st.of, cal: st && st.cal, want: st && st.want, must: st && st.must, lat: pos && +pos[0].toFixed(6), lng: pos && +pos[1].toFixed(6), auto: st && st.auto && st.name === $('s-name').value.trim() };
    ['name', 'time', 'addr', 'tel', 'code', 'web', 'memo', 'book'].forEach(function (k) { v[k] = $('s-' + k).value.trim(); });
    if (!v.name) { $('s-err').textContent = '이름을 넣어 주세요.'; return; }
    if (st && st.lat === v.lat && st.lng === v.lng) { v.near = st.near; v.pin = st.addr === v.addr && st.name === v.name ? st.pin : st.lat != null ? 'user' : ''; } else if (v.lat != null) v.pin = 'user';
    v = cleanStop(v);
    cur.days = cur.days.map(function (d) { return d.filter(function (s) { return s.id !== v.id; }); });
    day = +$('s-day').value; cur.days[day].push(v);
    save(); $('stop-dlg').close(); msg(''); render();
  });
  $('s-del').addEventListener('click', function () { cur.days[day] = cur.days[day].filter(function (s) { return s !== st; }); save(); $('stop-dlg').close(); msg(''); render(); });

  /* ---- share link ---- */
  function b64(u8) { var s = ''; for (var i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function unb64(s) { s = atob(s.replace(/-/g, '+').replace(/_/g, '/')); var a = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; }
  function pipe(u8, t) { return new Response(new Blob([u8]).stream().pipeThrough(t)).arrayBuffer().then(function (b) { return new Uint8Array(b); }); }
  function pack(t, codes) {
    var c = JSON.parse(JSON.stringify(t)); delete c.chat; delete c.shown; delete c.digest;      // the conversation is never shared
    c.days.forEach(function (d) { d.forEach(function (s) {
      delete s.cal;                                        // the link holds the calendar's e-mail address
      if (priv(s)) { delete s.lat; delete s.lng; delete s.addr; delete s.near; delete s.link; if (home() && s.name.indexOf(home().addr) >= 0) s.name = '집'; }      // home
      if (!codes) { delete s.code; if (!s.auto) delete s.memo; }
      Object.keys(s).forEach(function (k) { if (s[k] === '' || s[k] === 0 && (k === 'auto' || k === 'must') || s[k] == null) delete s[k]; });
      ['lat', 'lng'].forEach(function (k) { if (s[k] != null) s[k] = +s[k].toFixed(5); });
    }); });
    c.info.forEach(function (b) {
      delete b.cal;
      if (!codes) { delete b.code; delete b.memo; delete b.web; }        // a confirmation link can open the booking itself
      Object.keys(b).forEach(function (k) { if (b[k] === '' || b[k] == null) delete b[k]; });
    });
    var u = new TextEncoder().encode(JSON.stringify(c));
    return window.CompressionStream ? pipe(u, new CompressionStream('deflate')).then(function (z) { return 'z' + b64(z); }) : Promise.resolve('j' + b64(u));
  }
  function unpack(s) {
    if (s.length > 200000) return Promise.reject();
    return Promise.resolve().then(function () { var u = unb64(s.slice(1)); return s[0] === 'z' ? pipe(u, new DecompressionStream('deflate')) : u; })
      .then(function (u) { var t = cleanTrip(JSON.parse(new TextDecoder().decode(u))); if (!t || !t.days.length) throw 0; return t; });
  }
  function makeLink() {
    $('h-send').disabled = true;
    return pack(cur, $('h-code').checked).then(function (s) { $('h-url').value = location.origin + location.pathname + '#t=' + s; $('h-send').disabled = false; })
      .catch(function () { $('h-msg').textContent = '링크를 만들지 못했어요.'; });
  }
  $('share').addEventListener('click', function () { $('h-msg').textContent = ''; $('h-code').checked = false; $('share-dlg').showModal(); makeLink(); });
  $('h-code').addEventListener('change', makeLink);
  $('h-close').addEventListener('click', function () { $('share-dlg').close(); });
  $('h-send').addEventListener('click', function () {
    var url = $('h-url').value;
    if (navigator.share) { navigator.share({ title: cur.place + ' 여행', url: url }).catch(function (e) { if (e.name !== 'AbortError') copy(url); }); return; }
    copy(url);
  });
  function copy(url) {
    (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(function () { $('h-msg').textContent = '링크를 복사했어요. 카톡이나 문자에 붙여 넣으세요.'; })
      .catch(function () { $('h-url').select(); $('h-msg').textContent = '위 링크를 길게 눌러 복사하세요.'; });
  }
  function leaveGuest() { if (!guest) return; guest = false; history.replaceState(null, '', location.pathname); }
  $('keep').addEventListener('click', function () {
    var old = trips.filter(function (t) { return t.id === cur.id; })[0];
    if (old) {
      if (!confirm('이미 있는 여행이에요. 받은 내용으로 바꿀까요?')) return;
      var had = {}; old.days.forEach(function (d) { d.forEach(function (s) { had[s.id] = s; }); });
      cur.days.forEach(function (d) { d.forEach(function (s) { var o = had[s.id]; if (o && o.name === s.name) { s.code = s.code || o.code; s.memo = s.memo || o.memo; s.cal = s.cal || o.cal; } }); });   // links may leave these out
      cur.info.forEach(function (b) { old.info.forEach(function (o) { if (o.id === b.id) { b.code = b.code || o.code; b.memo = b.memo || o.memo; b.web = b.web || o.web; b.cal = b.cal || o.cal; } }); });
      trips[trips.indexOf(old)] = cur;
    } else trips.push(cur);
    leaveGuest(); msg('저장했어요.'); save(); render();
  });
  function start() {
    var m = location.hash.match(/^#t=(.+)$/);
    if (location.hash === '#plan') { guest = false; cur = null; if (takeOver()) return; }
    guest = false; cur = opening(); day = 0; msg('');
    if (!m) {
      if (cur) cur.days.forEach(function (d, i) { if (isToday(i)) day = i; });      // during a trip, open on today
      render();
      if (cur ? isToday(day) : !inView.length) me.open();       // the list of trips has a map of its own
      return;
    }
    unpack(m[1]).then(function (t) { cur = t; guest = true; render(); }).catch(function () { render(); msg('공유 링크를 읽을 수 없어요. 링크가 잘렸는지 확인해 주세요.'); });
  }
  window.addEventListener('hashchange', start);
  if (location.hash === '#settings') { history.replaceState(null, '', location.pathname); setTimeout(openSet, 0); }

  /* my visited places: the public list plus this browser's own */
  function loadMine(base) {
    var s = {}, by = {};
    try { s = JSON.parse(localStorage.getItem('places-v1')) || {}; } catch (e) { /* storage off */ }
    base.forEach(function (p) { by[p.id] = p; }); Object.keys(s.items || {}).forEach(function (id) { by[id] = s.items[id]; });
    mine = Object.keys(by).filter(function (id) { return !(s.gone || {})[id] && by[id].name; }).map(function (id) { return by[id]; });
  }
  loadMine([]);
  fetch('places.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }).then(function (d) { loadMine(d.places); }).catch(function () { /* offline */ });
  start();
  if (calUrl && !guest) readCal().catch(function () { /* keep what was known */ }).then(function () { setTimeout(function () { calWait = false; if (cur) recheck(cur); }, 50); }); else calWait = false;      // the key in the script may have changed since last time
  window.Sync.start({
    busy: function () { return !!document.querySelector('dialog[open]:not(#set-dlg)') || talking || working > 0; },
    reload: function () {
      var id = cur && cur.id; loadTrips(); loadMine([]);
      if (guest) return;
      cur = trips.filter(function (t) { return t.id === id; })[0] || opening(); if (!cur || cur.id !== id) day = 0;
      render();
    },
    status: showBak
  });
  K.app();
})();
