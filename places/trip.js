/* 여행: day routes with sights and restaurants, bookings, and a share link.
   Trips stay in this browser. A share link carries the trip itself after the #, which browsers do not send to the server. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var K = window.PlacesKit, el = K.el, btn = K.btn, link = K.link;
  var KINDS = K.KINDS.concat([['stay', '숙소', '🏨'], ['move', '이동', '🚆']]);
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
      lat: p ? p[0] : null, lng: p ? p[1] : null, addr: str(s.addr, 200), link: K.http(str(s.link, 800)), web: K.http(str(s.web, 800)),
      tel: str(s.tel, 40).replace(/[^\d+\-() ]/g, ''), book: s.book === 'need' || s.book === 'done' ? s.book : '', code: str(s.code, 80), memo: str(s.memo, 1000), auto: s.auto ? 1 : 0
    };
  }
  function cleanTrip(t) {
    if (!t || !t.place || !Array.isArray(t.days)) return null;
    var p = K.okPos(t.lat, t.lng);
    return {
      id: str(t.id || K.newId(), 24), place: str(t.place, 80), start: /^\d{4}-\d\d-\d\d$/.test(t.start) ? t.start : '', lat: p ? p[0] : null, lng: p ? p[1] : null,
      days: t.days.slice(0, 14).map(function (d) { return (Array.isArray(d) ? d : []).slice(0, 40).map(cleanStop).filter(Boolean); })
    };
  }
  var trips = [], mine = [], cur = null, day = 0, guest = false;
  try { trips = (JSON.parse(localStorage.getItem(KEY)) || []).map(cleanTrip).filter(Boolean); } catch (e) { /* storage off */ }
  function save() {
    if (guest) return;
    try { localStorage.setItem(KEY, JSON.stringify(trips)); } catch (e) { msg('이 기기에 저장하지 못했어요. 저장 공간이나 시크릿 모드를 확인해 주세요.'); }
  }
  function msg(t) { $('msg').textContent = t; }
  function byTime(a, b) { return (a.time || '99') < (b.time || '99') ? -1 : (a.time || '99') > (b.time || '99') ? 1 : 0; }
  function dayDate(i) { if (!cur.start) return null; var p = cur.start.split('-'); return new Date(+p[0], p[1] - 1, +p[2] + i); }
  function dayName(i) { var d = dayDate(i); return (i + 1) + '일차' + (d ? ' ' + (d.getMonth() + 1) + '/' + d.getDate() + '(' + DAYS[d.getDay()] + ')' : ''); }

  /* ---- screen ---- */
  var map = K.tiles(L.map('map').setView([37.5, 127], 3)), layer = L.layerGroup().addTo(map);
  function placed(list) { return list.filter(function (s) { return s.lat != null; }); }
  function at(s) { return [s.lat, s.lng]; }
  function gmap(s) {
    return s.link || 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(s.name + (s.addr ? ' ' + s.addr : cur.place ? ' ' + cur.place : ''));
  }
  function render() {
    $('trip').hidden = !cur; $('guest').hidden = !guest;
    layer.clearLayers();
    if (!cur) { msg('아직 여행이 없어요. + 새 여행을 눌러 가는 곳을 알려주세요.'); return; }
    day = Math.min(day, cur.days.length - 1);
    var sel = $('trips'); sel.textContent = '';
    (guest ? [cur] : trips).forEach(function (t) { var o = el('option', '', t.place + (t.start ? ' · ' + t.start.replace(/-/g, '.') : '')); o.value = t.id; sel.appendChild(o); });
    sel.value = cur.id;
    $('t-info').textContent = cur.days.length + '일 · ' + cur.days.reduce(function (n, d) { return n + d.length; }, 0) + '곳';
    ['t-edit', 'add', 'suggest', 'tidy'].forEach(function (id) { $(id).style.display = guest ? 'none' : ''; });

    var box = $('days'); box.textContent = '';
    cur.days.forEach(function (d, i) {
      var b = btn('', dayName(i), function () { day = i; msg(''); render(); });
      b.setAttribute('aria-pressed', String(i === day)); box.appendChild(b);
    });

    var list = cur.days[day].sort(byTime), ol = $('stops'), prev = null, n = 0;
    ol.textContent = '';
    if (!list.length) ol.appendChild(el('li', 't-leg', '')).appendChild(el('span', '', guest ? '일정이 없어요.' : '비어 있어요. 하루 추천을 누르거나 장소를 추가하세요.'));
    list.forEach(function (s) {
      if (s.lat != null) {
        n++;
        if (prev) { var leg = el('li', 't-leg'); leg.appendChild(el('span', '', '↓ 직선거리 ' + K.far(map.distance(at(prev), at(s))))); ol.appendChild(leg); }
        L.marker(at(s), { icon: L.divIcon({ className: '', html: '<div class="t-num">' + n + '</div>', iconSize: [30, 30] }), title: s.name, alt: s.name }).addTo(layer)
          .on('click', function () { $('s-' + s.id).scrollIntoView({ behavior: 'smooth', block: 'center' }); });
        prev = s;
      }
      ol.appendChild(row(s, s.lat != null ? n : 0));
    });
    var pts = placed(list).map(at);
    if (pts.length > 1) L.polyline(pts, { color: '#c2492f', weight: 3, dashArray: '6 7', interactive: false }).addTo(layer);
    if (pts.length) map.fitBounds(pts, { padding: [40, 40], maxZoom: 15, animate: false });
    else if (cur.lat != null) map.setView([cur.lat, cur.lng], 12, { animate: false });
    $('dir').style.display = pts.length > 1 ? '' : 'none';
    if (pts.length > 1) $('dir').href = directions(pts);
    $('tidy').disabled = pts.length < 3;
    renderBooks();
  }
  function directions(pts) {
    var s = pts.map(function (p) { return p.join(','); });
    return 'https://www.google.com/maps/dir/?api=1&origin=' + s[0] + '&destination=' + s[s.length - 1] + (s.length > 2 ? '&waypoints=' + encodeURIComponent(s.slice(1, -1).slice(0, 9).join('|')) : '');
  }
  function badge(s) { return el('span', 't-book ' + (s.book === 'done' ? 't-done' : 't-need'), s.book === 'done' ? '예약함' + (s.code ? ' · ' + s.code : '') : '예약해야 함'); }
  function bookLinks(box, s) {
    if (s.tel) { var a = el('a', '', '전화'); a.href = 'tel:' + s.tel.replace(/[^\d+]/g, ''); box.appendChild(a); }
    if (s.web) box.appendChild(link('홈페이지', s.web));
    box.appendChild(link('구글 맵', gmap(s)));
  }
  function row(s, n) {
    var li = el('li'); li.id = 's-' + s.id;
    li.appendChild(el('span', 't-time', s.time || '-'));
    var b = el('div');
    b.appendChild(btn('p-name', (n ? n + '. ' : '') + kind(s.kind)[2] + ' ' + s.name, function () { if (s.lat != null) map.setView(at(s), 16); }));
    var meta = [s.addr, s.lat == null ? '위치 없음' : ''].filter(Boolean).join(' · ');
    if (meta) b.appendChild(el('p', 'p-meta', meta));
    if (s.memo) b.appendChild(el('p', 'p-memo', s.memo));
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
  $('trips').addEventListener('change', function () { var id = this.value; cur = trips.filter(function (t) { return t.id === id; })[0] || cur; day = 0; msg(''); render(); });

  /* ---- suggestions from OpenStreetMap (Overpass) ---- */
  function overpass(q) {
    return fetch('https://overpass-api.de/api/interpreter', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'data=' + encodeURIComponent('[out:json][timeout:25];(' + q + ');out center 1500;') })
      .then(function (r) { if (!r.ok) throw r; return r.json(); })
      .then(function (d) { if (!d.elements.length && d.remark) throw d; return d.elements.map(fromOsm).filter(Boolean); });
  }
  function fromOsm(e) {
    var t = e.tags || {}, p = e.center || e, name = t['name:ko'] || t.name;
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
  function fill(idx) {
    var trip = cur, c = [trip.lat, trip.lng], u = used(), plan = [], km = function (m) { return m * 1000; };
    msg('가볼 곳을 찾는 중…');
    return sights(c, km(8)).then(function (l) { return l.length >= idx.length * 3 ? l : sights(c, km(25)); }).then(function (l) {
      idx.forEach(function (i) {
        var a = best(l, c, u, 0.15); if (!a) return;
        var b = best(l, at(a), u, 1), d = b && best(l, at(b), u, 1);
        plan.push({ i: i, s: shortest([a, b, d].filter(Boolean)) });
      });
      if (!plan.length) throw 'none';
      msg('맛집을 찾는 중…');
      var pts = []; plan.forEach(function (p) { pts.push(at(p.s[0]), at(p.s[p.s.length - 1])); });
      return foods(pts, 700).then(function (f) { return f.length >= plan.length * 2 ? f : foods(pts, 2500); }).catch(function () { return null; });
    }).then(function (f) {
      var eat = (f || []).concat(myFood());
      plan.forEach(function (p) {
        var s = p.s, last = s[s.length - 1], times = ['10:00', '13:30', '15:30'];
        var out = s.map(function (x, n) { return stop(x, times[n]); });
        var near = function (q) { return eat.filter(function (x) { return map.distance(at(q), at(x)) < 3000; }); };
        var lunch = best(near(s[0]), at(s[0]), u, 2), dinner = best(near(last), at(last), u, 2);
        if (lunch) out.push(stop(lunch, '12:00'));
        if (dinner) out.push(stop(dinner, '18:30'));
        trip.days[p.i] = trip.days[p.i].concat(out);
      });
      save(); render();
      msg((f ? '' : '맛집은 지금 못 찾았어요. ') + '추천을 넣었어요. 영업시간과 휴무일은 구글 맵에서 꼭 확인하세요.');
    }).catch(function (e) {
      render(); msg(e === 'none' ? '이 근처에서 추천할 곳을 못 찾았어요. + 장소로 직접 넣어 주세요.' : '추천 서버가 바쁘거나 연결이 안 돼요. 잠시 뒤 하루 추천을 다시 눌러 주세요.');
    });
  }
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
    if (cur.days[day].length && !confirm('지금 일정은 두고 추천 장소를 더할까요?')) return;
    b.disabled = true; fill([day]).then(function () { b.disabled = false; });
  });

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
    editing = t;
    $('trip-title').textContent = t ? '여행 수정' : '새 여행'; $('g-ok').textContent = t ? '저장' : '만들기';
    $('g-place').value = t ? t.place : ''; $('g-date').value = t ? t.start : ''; $('g-days').value = t ? t.days.length : 1;
    $('g-del').style.display = t ? '' : 'none'; $('g-autobox').style.display = t ? 'none' : ''; $('g-err').textContent = '';
    $('trip-dlg').showModal();
  }
  $('new').addEventListener('click', function () { openTrip(null); });
  $('t-edit').addEventListener('click', function () { openTrip(cur); });
  $('g-cancel').addEventListener('click', function () { $('trip-dlg').close(); });
  $('g-del').addEventListener('click', function () {
    if (!confirm(editing.place + ' 여행을 삭제할까요?')) return;
    trips = trips.filter(function (t) { return t !== editing; }); cur = trips[trips.length - 1] || null; day = 0;
    save(); $('trip-dlg').close(); msg(''); render();
  });
  $('trip-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var place = $('g-place').value.trim(), n = Math.max(1, Math.min(14, Math.round(+$('g-days').value || 1))), t = editing, err = $('g-err');
    if (!place) { err.textContent = '가는 곳을 넣어 주세요.'; return; }
    if (t && t.days.slice(n).some(function (d) { return d.length; }) && !confirm('줄어드는 날의 일정은 지워집니다. 계속할까요?')) return;
    var ok = $('g-ok'); ok.disabled = true; err.textContent = '';
    var known = t && t.place === place && t.lat != null;
    (known ? Promise.resolve([{ lat: t.lat, lon: t.lng }]) : K.lookup(place).catch(function () { return null; })).then(function (r) {
      ok.disabled = false;
      if (!$('trip-dlg').open) return;
      if (r && !r.length) { err.textContent = '그런 곳을 못 찾았어요. 도시 이름으로 다시 써 보세요.'; return; }
      var p = r ? K.okPos(r[0].lat, r[0].lon) : null, fresh = !t;
      if (fresh) { leaveGuest(); t = { id: K.newId(), days: [] }; trips.push(t); }
      t.place = place; t.start = $('g-date').value; t.lat = p ? p[0] : null; t.lng = p ? p[1] : null;
      while (t.days.length < n) t.days.push([]);
      t.days.length = n; cur = t; if (fresh) day = 0;
      msg(p ? '' : '여행지 위치를 못 가져와서 추천은 못 넣었어요. 나중에 여행 수정에서 다시 저장해 주세요.');
      save(); $('trip-dlg').close(); render();
      if (fresh && p && $('g-auto').checked) fill(t.days.map(function (d, i) { return i; }));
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
  function openStop(s) {
    st = s; var v = s || { kind: 'food', book: '' };
    $('stop-title').textContent = s ? '장소 수정' : '장소 추가'; $('s-del').style.display = s ? '' : 'none';
    ['name', 'time', 'addr', 'tel', 'code', 'web', 'memo', 'book'].forEach(function (k) { $('s-' + k).value = v[k] || ''; });
    extra = { link: v.link || '' }; sk = v.kind; paint(); $('s-found').textContent = ''; $('s-err').textContent = '';
    var d = $('s-day'); d.textContent = ''; cur.days.forEach(function (x, i) { var o = el('option', '', dayName(i)); o.value = i; d.appendChild(o); }); d.value = day;
    var m = $('s-mine'); m.textContent = ''; m.appendChild(el('option', '', '직접 입력')).value = '';
    mine.forEach(function (p) { var o = el('option', '', kind(p.kind)[2] + ' ' + p.name); o.value = p.id; m.appendChild(o); });
    $('s-minebox').style.display = s || !mine.length ? 'none' : '';
    $('stop-dlg').showModal(); $('stop-dlg').scrollTop = 0;
    if (!pick) { pick = K.tiles(L.map('pick').setView(map.getCenter(), 12)); pick.on('click', function (e) { var w = e.latlng.wrap(); setPos([w.lat, w.lng]); }); }
    pick.invalidateSize(); pick.setView(map.getCenter(), Math.min(map.getZoom(), 13), { animate: false });
    setPos(v.lat != null ? at(v) : null);
  }
  $('add').addEventListener('click', function () { openStop(null); });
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
    var v = { id: st ? st.id : K.newId(), kind: sk, link: extra.link, lat: pos && +pos[0].toFixed(6), lng: pos && +pos[1].toFixed(6), auto: st && st.auto && st.name === $('s-name').value.trim() };
    ['name', 'time', 'addr', 'tel', 'code', 'web', 'memo', 'book'].forEach(function (k) { v[k] = $('s-' + k).value.trim(); });
    if (!v.name) { $('s-err').textContent = '이름을 넣어 주세요.'; return; }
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
    var c = JSON.parse(JSON.stringify(t));
    c.days.forEach(function (d) { d.forEach(function (s) {
      if (!codes) { delete s.code; if (!s.auto) delete s.memo; }
      Object.keys(s).forEach(function (k) { if (s[k] === '' || s[k] === 0 && k === 'auto' || s[k] == null) delete s[k]; });
      ['lat', 'lng'].forEach(function (k) { if (s[k] != null) s[k] = +s[k].toFixed(5); });
    }); });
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
      cur.days.forEach(function (d) { d.forEach(function (s) { var o = had[s.id]; if (o && o.name === s.name) { s.code = s.code || o.code; s.memo = s.memo || o.memo; } }); });   // links may leave these out
      trips[trips.indexOf(old)] = cur;
    } else trips.push(cur);
    leaveGuest(); msg('저장했어요.'); save(); render();
  });
  function start() {
    var m = location.hash.match(/^#t=(.+)$/);
    guest = false; cur = trips[trips.length - 1] || null; day = 0; msg('');
    if (!m) return render();
    unpack(m[1]).then(function (t) { cur = t; guest = true; render(); }).catch(function () { render(); msg('공유 링크를 읽을 수 없어요. 링크가 잘렸는지 확인해 주세요.'); });
  }
  window.addEventListener('hashchange', start);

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
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(function () {});
})();
