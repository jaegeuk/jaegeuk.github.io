/* Shared by the places page and the trip page: map look, links, search, small DOM helpers. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var KINDS = [['food', '맛집', '🍜'], ['cafe', '카페', '☕'], ['do', '할거리', '🎡'], ['see', '볼거리', '🏞️']];
  function http(u) { return /^https?:\/\//i.test(u || '') ? u : ''; }
  function newId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function kind(k) { return KINDS.filter(function (x) { return x[0] === k; })[0] || KINDS[0]; }

  /* ---- reading links ---- */
  function okPos(a, b) {
    if (a == null || b == null || a === '' || b === '') return null;
    a = +a; b = +b;
    return isFinite(a) && isFinite(b) && Math.abs(a) <= 90 && Math.abs(b) <= 180 ? [a, b] : null;
  }
  function readMap(url) {
    var out = { name: '', pos: null }, m;
    try { url = decodeURIComponent(url.replace(/\+/g, ' ')); } catch (e) { /* keep as is */ }
    if ((m = url.match(/\/maps\/place\/([^/@?]+)/))) out.name = m[1].trim();
    // !3d!4d is the place itself; @ is only the middle of the screen
    m = url.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/) || url.match(/[?&](?:q|query|ll)=(-?\d+\.\d+), ?(-?\d+\.\d+)/) || url.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
    if (m) out.pos = okPos(m[1], m[2]);
    return out;
  }

  /* ---- small DOM helpers ---- */
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function btn(cls, text, fn) { var b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', fn); return b; }
  function link(text, href) { var a = el('a', '', text); a.href = href; a.target = '_blank'; a.rel = 'noopener'; return a; }
  function far(m) { return m < 1000 ? Math.round(m / 10) * 10 + 'm' : (m < 1e5 ? (m / 1000).toFixed(1) : Math.round(m / 1000)) + 'km'; }

  /* ---- map look: OpenFreeMap vector styles (no key); plain OpenStreetMap tiles as the fallback ---- */
  var darkMode = matchMedia('(prefers-color-scheme: dark)'), look = 'auto', drawn = [], glReady = null, noGL = !hasGL();
  function hasGL() {
    try { var g = document.createElement('canvas').getContext('webgl2'); if (!g) return false; var x = g.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); return true; } catch (e) { return false; }
  }
  try { look = localStorage.getItem('places-style') || 'auto'; } catch (e) { /* storage off */ }
  function script(src) {
    return new Promise(function (ok, no) { var t = el('script'); t.src = src; t.onload = ok; t.onerror = no; document.head.appendChild(t); });
  }
  function loadGL() {
    return glReady || (glReady = script('maplibre/maplibre-gl.js').then(function () { return script('maplibre/leaflet-maplibre-gl.js'); }));
  }
  function plain(d) {
    if (d.layer) d.layer.remove();
    d.layer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(d.map);
  }
  function koreanNames(g) {
    g.getStyle().layers.forEach(function (l) {
      if (l.type === 'symbol' && l.layout && /\bname\b|name[:_]/.test(JSON.stringify(l.layout['text-field'] || '')))
        g.setLayoutProperty(l.id, 'text-field', ['coalesce', ['get', 'name:ko'], ['get', 'name']]);
    });
  }
  function draw(d) {
    var own, want = look === 'auto' ? (darkMode.matches ? 'dark' : 'pastel') : look, turn = d.turn = (d.turn || 0) + 1;
    own = want === 'pastel' || want === 'dark';
    if (want === 'osm' || noGL) return plain(d);
    loadGL().then(function () {
      if (turn !== d.turn) return;
      if (d.layer) { d.layer.remove(); d.layer = null; }
      d.layer = L.maplibreGL({
        style: own ? window.PlacesStyle.build(want === 'dark') : 'https://tiles.openfreemap.org/styles/' + want,
        attributionControl: { customAttribution: '<a href="https://openfreemap.org">OpenFreeMap</a> &copy; <a href="https://www.openmaptiles.org/">OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }
      }).addTo(d.map);
      var g = d.layer.getMaplibreMap(), up = false;
      if (own) {
        window.PlacesStyle.badges(g);
        g.on('data', function (e) { if (e.dataType === 'source' && e.sourceDataType === 'metadata') up = true; });   // the tile server answered
      } else g.on('style.load', function () { up = true; koreanNames(g); });
      g.on('error', function (e) { if (!up && e.error && e.error.status != null && turn === d.turn) { up = true; setTimeout(function () { if (turn === d.turn) plain(d); }, 0); } });
    }).catch(function () { noGL = true; if (turn === d.turn) { d.layer = null; plain(d); } });   // no WebGL, or the script did not load
  }
  function tiles(map) { var d = { map: map }; map.setMinZoom(2); map.setMaxZoom(19); map.attributionControl.setPrefix(false); drawn.push(d); draw(d); return map; }
  darkMode.addEventListener('change', function () { if (look === 'auto') drawn.forEach(draw); });
  $('style').value = look;
  if (!$('style').value) $('style').value = look = 'auto';
  $('style').addEventListener('change', function () {
    look = this.value;
    try { localStorage.setItem('places-style', look); } catch (e) { /* storage off */ }
    drawn.forEach(draw);
  });

  function pin(k) { return L.divIcon({ className: '', html: '<div class="p-pin"><span>' + kind(k)[2] + '</span></div>', iconSize: [34, 34], iconAnchor: [17, 41] }); }

  // OpenStreetMap search; only runs on a tap or a share, never while typing
  function lookup(q) {
    return fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&accept-language=ko&q=' + encodeURIComponent(q))
      .then(function (r) { if (!r.ok) throw r; return r.json(); });
  }

  // OpenStreetMap objects through Overpass; q is a list of statements
  function osm(q, max) {
    return fetch('https://overpass-api.de/api/interpreter', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'data=' + encodeURIComponent('[out:json][timeout:25];(' + q + ');out center ' + (max || 1500) + ';') })
      .then(function (r) { if (!r.ok) throw r; return r.json(); })
      .then(function (d) { if (!d.elements.length && d.remark) throw d; return d.elements; });
  }

  /* ---- tap a shop on the map to see what it is ---- */
  var TYPES = {
    restaurant: '음식점', fast_food: '패스트푸드', cafe: '카페', bar: '바', pub: '펍', bakery: '빵집', ice_cream: '아이스크림', food_court: '푸드코트',
    supermarket: '마트', convenience: '편의점', department_store: '백화점', mall: '쇼핑몰', clothes: '옷가게', shoes: '신발', books: '서점', gift: '기념품', hairdresser: '미용실', beauty: '뷰티', electronics: '전자제품', grocery: '식료품점', shop: '상점', clothing_store: '옷가게',
    pharmacy: '약국', hospital: '병원', clinic: '의원', dentist: '치과', bank: '은행', atm: 'ATM', fuel: '주유소', charging_station: '충전소', parking: '주차장', toilets: '화장실', post_office: '우체국', police: '경찰서', library: '도서관', school: '학교', college: '대학', university: '대학교', cinema: '영화관', theatre: '공연장', place_of_worship: '종교 시설',
    hotel: '호텔', motel: '모텔', hostel: '호스텔', guest_house: '게스트하우스', lodging: '숙소', attraction: '명소', museum: '박물관', gallery: '갤러리', viewpoint: '전망대', theme_park: '놀이공원', zoo: '동물원', aquarium: '수족관', artwork: '미술 작품', park: '공원', garden: '정원', playground: '놀이터', fitness_centre: '헬스장', sports_centre: '체육관', bus_stop: '버스 정류장', bus: '버스 정류장', railway: '역', station: '역', castle: '성', monument: '기념물'
  };
  function type(t) { var k = t.amenity || (t.shop && t.shop !== 'yes' ? t.shop : '') || t.tourism || t.leisure || t.historic || (t.shop ? 'shop' : ''); return { id: k, name: TYPES[k] || (t.shop ? '상점' : k.replace(/_/g, ' ')) }; }
  function guess(id) {
    if (/^(cafe|bakery|ice_cream)$/.test(id)) return 'cafe';
    if (/^(restaurant|fast_food|bar|pub|food_court)$/.test(id)) return 'food';
    return /^(attraction|museum|gallery|viewpoint|park|garden|castle|monument|artwork)$/.test(id) ? 'see' : 'do';
  }
  function hours(h) {
    var d = { Mo: '월', Tu: '화', We: '수', Th: '목', Fr: '금', Sa: '토', Su: '일', PH: '공휴일', SH: '방학' };
    return h.replace(/\b(Mo|Tu|We|Th|Fr|Sa|Su|PH|SH)\b/g, function (x) { return d[x]; }).replace(/\b(off|closed)\b/g, '휴무').replace(/^24\/7$/, '24시간').replace(/\s*;\s*/g, '\n').replace(/,(?=\S)/g, ', ');
  }
  // action: { text, run(place) }, or a function returning one or null
  function shops(map, action) {
    var turn = 0, frame = map.getContainer().parentNode;
    map.on('popupopen', function () { frame.classList.add('p-open'); });      // the popup needs the corners
    map.on('popupclose', function () { frame.classList.remove('p-open'); });
    map.on('click', function (e) {
      var d = drawn.filter(function (x) { return x.map === map; })[0], g = d && d.layer && d.layer.getMaplibreMap && d.layer.getMaplibreMap();
      var at = e.latlng.wrap(), hit = null, my = ++turn;
      if (g) try {
        var c = g.project([e.latlng.lng, e.latlng.lat]);
        g.queryRenderedFeatures([[c.x - 16, c.y - 16], [c.x + 16, c.y + 16]]).forEach(function (f) {
          if (f.sourceLayer !== 'poi' || !f.properties.name || f.geometry.type !== 'Point') return;
          var q = g.project(f.geometry.coordinates), far = Math.hypot(q.x - c.x, q.y - c.y);
          if (!hit || far < hit.far) hit = { far: far, p: f.properties, at: L.latLng(f.geometry.coordinates[1], f.geometry.coordinates[0]).wrap() };
        });
      } catch (x) { /* style still loading */ }
      if (!hit && map.getZoom() < 17) return;              // far out, a tap is just a tap
      var pos = hit ? hit.at : at, pop = L.popup({ className: 'p-pop', maxWidth: 280, minWidth: 210 }).setLatLng(pos);
      var first = hit && { name: hit.p['name:ko'] || hit.p.name, type: TYPES[hit.p.subclass] || TYPES[hit.p.class] || '', id: hit.p.subclass || hit.p.class || '', lat: pos.lat, lng: pos.lng, t: {} };
      if (first) pop.setContent(box(first, '자세한 정보를 찾는 중…')).openOn(map);
      var near = '(around:' + (hit ? 60 : 20) + ',' + pos.lat.toFixed(6) + ',' + pos.lng.toFixed(6) + ')';
      osm(['amenity', 'shop', 'tourism', 'leisure', 'historic'].map(function (k) { return 'nwr["name"]["' + k + '"]' + near + ';'; }).join(''), 80).then(function (list) {
        if (my !== turn) return;
        var top = null, low = 1e9;
        list.forEach(function (o) {
          var t = o.tags, q = o.center || o;
          if (q.lat == null || (hit && [t.name, t['name:ko'], t['name:en']].indexOf(hit.p.name) < 0)) return;
          var m = map.distance(pos, [q.lat, q.lon]); if (m < low) { low = m; top = o; }
        });
        if (!top) { if (first) pop.setContent(box(first, '등록된 상세 정보가 없어요.')); return; }
        var t = top.tags, q = top.center || top, k = type(t), full = { name: t['name:ko'] || t.name, type: k.name, id: k.id, lat: q.lat, lng: q.lon, t: t };
        pop.setContent(box(full, '')); if (!first) pop.setLatLng([q.lat, q.lon]).openOn(map);
      }).catch(function () { if (my === turn && first) pop.setContent(box(first, '상세 정보를 지금 못 가져왔어요.')); });
    });
    function box(s, note) {
      var t = s.t, b = el('div'), web = http((t.website || t['contact:website'] || '').split(';')[0]), tel = (t.phone || t['contact:phone'] || '').split(';')[0].replace(/[^\d+\-() ]/g, '');
      var addr = t['addr:full'] || [[t['addr:housenumber'], t['addr:street']].filter(Boolean).join(' '), t['addr:city']].filter(Boolean).join(', ');
      b.appendChild(el('strong', 'p-pop-name', s.name));
      var sub = [s.type, t.cuisine ? t.cuisine.replace(/_/g, ' ').replace(/;/g, ', ') : ''].filter(Boolean).join(' · ');
      if (sub) b.appendChild(el('p', 'p-meta', sub));
      if (t.opening_hours) b.appendChild(el('p', 'p-memo', hours(t.opening_hours)));
      if (addr) b.appendChild(el('p', 'p-meta', addr));
      if (note) b.appendChild(el('p', 'p-meta', note));
      var l = el('div', 'p-links');
      if (tel) { var a = el('a', '', '전화'); a.href = 'tel:' + tel.replace(/[^\d+]/g, ''); l.appendChild(a); }
      if (web) l.appendChild(link('홈페이지', web));
      l.appendChild(link('별점·리뷰 (구글 맵)', 'https://www.google.com/maps/search/' + encodeURIComponent(s.name) + '/@' + s.lat.toFixed(6) + ',' + s.lng.toFixed(6) + ',18z'));
      b.appendChild(l);
      var act = action();
      if (act) b.appendChild(btn('p-btn p-primary', act.text, function () { map.closePopup(); act.run({ name: s.name, kind: guess(s.id), lat: s.lat, lng: s.lng, addr: addr, tel: tel, web: web }); }));
      return b;
    }
  }
  window.PlacesKit = { osm: osm, shops: shops, KINDS: KINDS, kind: kind, http: http, newId: newId, okPos: okPos, readMap: readMap, el: el, btn: btn, link: link, far: far, tiles: tiles, pin: pin, lookup: lookup };
})();
