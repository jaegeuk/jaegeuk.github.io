/* Shared by the places page and the trip page: map look, links, search, small DOM helpers. */
(function () {
  'use strict';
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
  // distances are shown in miles; very short ones in feet
  function far(m) { var mi = m / 1609.344; return mi < 0.1 ? Math.round(m / 0.3048 / 10) * 10 + '피트' : (mi < 99.95 ? mi.toFixed(1) : Math.round(mi)) + '마일'; }

  /* ---- map look: pastel; plain OpenStreetMap tiles only as the fallback ---- */
  var drawn = [], glReady = null, noGL = !hasGL();
  function hasGL() {
    try { var g = document.createElement('canvas').getContext('webgl2'); if (!g) return false; var x = g.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); return true; } catch (e) { return false; }
  }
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
  function draw(d) {
    var turn = d.turn = (d.turn || 0) + 1;
    if (noGL) return plain(d);
    loadGL().then(function () {
      if (turn !== d.turn) return;
      if (d.layer) { d.layer.remove(); d.layer = null; }
      d.layer = L.maplibreGL({
        style: window.PlacesStyle.build(),
        attributionControl: { customAttribution: '<a href="https://openfreemap.org">OpenFreeMap</a> &copy; <a href="https://www.openmaptiles.org/">OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }
      }).addTo(d.map);
      var g = d.layer.getMaplibreMap(), up = false;
      window.PlacesStyle.badges(g);
      g.on('data', function (e) { if (e.dataType === 'source' && e.sourceDataType === 'metadata') up = true; });   // the tile server answered
      g.on('error', function (e) { if (!up && e.error && e.error.status != null && turn === d.turn) { up = true; setTimeout(function () { if (turn === d.turn) plain(d); }, 0); } });
    }).catch(function () { noGL = true; if (turn === d.turn) { d.layer = null; plain(d); } });   // no WebGL, or the script did not load
  }
  // the map data license asks for a visible credit: show it first, then fold it into a small button
  function credit(map) {
    var c = map.attributionControl.getContainer(), b = btn('p-credit', 'ⓘ', function () { set(c.classList.contains('p-fold')); });
    function set(open) { c.classList.toggle('p-fold', !open); b.setAttribute('aria-expanded', String(open)); }
    b.setAttribute('aria-label', '지도 출처');
    c.parentNode.appendChild(b); L.DomEvent.disableClickPropagation(b); set(true);
    var t = setTimeout(function () { set(false); }, 5000);
    map.on('mousedown touchstart dragstart click', function () { clearTimeout(t); set(false); });
  }
  function tiles(map) { var d = { map: map }; map.setMinZoom(2); map.setMaxZoom(19); map.attributionControl.setPrefix(false); credit(map); drawn.push(d); draw(d); return map; }
  function pin(k) { return L.divIcon({ className: '', html: '<div class="p-pin"><span>' + kind(k)[2] + '</span></div>', iconSize: [34, 34], iconAnchor: [17, 41] }); }

  // OpenStreetMap search; only runs on a tap or a share, never while typing
  // OpenStreetMap misses US addresses whose city is written another way ("McClellan Park" for McClellan), so those go to the Census Bureau first
  function lookup(q, box) {                                // box: prefer this area
    var us = usAddress(q);
    return us ? census(us).catch(function () { return []; }).then(function (l) { return l.length ? l : nomi(q, box); }) : nomi(q, box);
  }
  var ST = '(?:A[KLRZ]|C[AOT]|D[CE]|FL|GA|HI|I[ADLN]|K[SY]|LA|M[ADEINOST]|N[CDEHJMVY]|O[HKR]|PA|RI|S[CD]|T[NX]|UT|V[AT]|W[AIVY]|California)', US1 = new RegExp('\\b\\d{1,6}[A-Za-z]?\\s+[^\\d\\s].*?\\b' + ST + '\\.?,?\\s+\\d{5}\\b'), US2 = new RegExp('\\b\\d{1,6}[A-Za-z]?\\s+[^,]+,\\s*[^,]+,\\s*' + ST + '\\b');
  function usAddress(q) { if (window.Match) q = window.Match.usForm(q); var m = US1.exec(q) || US2.exec(q); return m && m[0].length < 150 ? m[0] : ''; }
  // The Census service answers only as a script. It runs in a sealed frame that cannot see this page, and only plain numbers come back.
  function census(a) {
    return new Promise(function (ok, no) {
      var f = document.createElement('iframe'), src = 'https://geocoding.geo.census.gov/geocoder/locations/onelineaddress?benchmark=Public_AR_Current&format=jsonp&callback=cb&address=' + encodeURIComponent(a).replace(/'/g, '%27');
      function end(go, v) { clearTimeout(timer); window.removeEventListener('message', hear); f.remove(); go(v); }
      function hear(e) {
        if (e.source !== f.contentWindow) return;
        var l = e.data && Array.isArray(e.data.hits) ? e.data.hits : null; if (!l) return end(no, new Error('census'));
        // the service also answers with the nearest it has: another number or postcode is another place
        var house = /^\d+/.exec(a), zip = (/\b[A-Z]{2}\.?,?\s+(\d{5})\b/.exec(a) || [])[1];
        end(ok, l.filter(function (x) { var m = String(x[2] || ''); return !m || ((!house || m.split(' ')[0] === house[0]) && (!zip || m.slice(-5) === zip)); }).map(function (x) { var p = okPos(x[1], x[0]); return p && [p[0], p[1], String(x[2] || '').slice(0, 200)]; }).filter(Boolean).slice(0, 1).map(function (p) { return { lat: p[0], lon: p[1], found: p[2], display_name: a, name: '', type: 'house', category: 'place_house' }; }));
      }
      var timer = setTimeout(function () { end(no, new Error('census')); }, 9000);
      f.setAttribute('sandbox', 'allow-scripts'); f.style.display = 'none'; f.setAttribute('aria-hidden', 'true'); f.title = '주소 찾기'; f.referrerPolicy = 'no-referrer';
      f.srcdoc = '<script>function cb(d){var h=[];try{h=d.result.addressMatches.map(function(m){return[+m.coordinates.x,+m.coordinates.y,String(m.matchedAddress||"")]})}catch(e){h=null}parent.postMessage({hits:h},"*")}<\/script><script src="' + src.replace(/&/g, '&amp;') + '" onerror="parent.postMessage({hits:null},\'*\')"><\/script>';
      window.addEventListener('message', hear); document.body.appendChild(f);
    });
  }
  // with the parts of the address, to check a hit against what was asked
  function nomiFull(q, lang) { return fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=8&addressdetails=1&namedetails=1&accept-language=' + lang + '&q=' + encodeURIComponent(q)).then(function (r) { if (!r.ok) throw r; return r.json(); }); }
  function nomi(q, box) {
    return fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&accept-language=und&q=' + encodeURIComponent(q) + (box ? '&viewbox=' + box : ''))
      .then(function (r) { if (!r.ok) throw r; return r.json(); });
  }

  /* ---- find a place by name while typing: Photon (made for that), and Nominatim too once the user asks for it ---- */
  // Around you first (about 30 km), nearest on top; the whole world only when nothing is near or the user presses the button.
  function search(q, near, deep) {
    var bad = 0, tries = 0, soft = function (p) { tries++; return p.catch(function () { bad++; return []; }); };
    function photon(box) {
      var u = 'https://photon.komoot.io/api/?limit=' + (box ? 20 : 8) + '&q=' + encodeURIComponent(q);
      if (near) u += '&lat=' + near[0].toFixed(3) + '&lon=' + near[1].toFixed(3) + '&zoom=14&location_bias_scale=0.1';
      if (box) u += '&bbox=' + box;
      return soft(fetch(u).then(function (r) { if (!r.ok) throw r; return r.json(); }).then(function (d) {
        return d.features.map(function (f) {
          var t = f.properties, c = f.geometry.coordinates;
          return { name: t.name || [t.street, t.housenumber].filter(Boolean).join(' '), addr: [[t.street, t.housenumber].filter(Boolean).join(' '), t.district, t.city, t.state, t.country].filter(function (x, i, l) { return x && l.indexOf(x) === i; }).join(', '), lat: c[1], lng: c[0], type: t.osm_value || '' };
        });
      }));
    }
    function nominatim(box) {
      return soft(lookup(q, box).then(function (l) { return l.map(function (x) { var n = x.name || x.display_name.split(',')[0]; return { name: n, addr: x.display_name.replace(n + ', ', ''), lat: +x.lat, lng: +x.lon, type: x.type || '' }; }); }));
    }
    var box = null;
    if (near) { var dy = 0.27, dx = Math.min(5, dy / Math.max(0.05, Math.cos(near[0] * Math.PI / 180))); box = [near[1] - dx, near[0] - dy, near[1] + dx, near[0] + dy].map(function (x) { return x.toFixed(3); }).join(','); }
    function tidy(l) {
      var out = [];
      l.forEach(function (x) {
        if (!x.name || !okPos(x.lat, x.lng) || out.some(function (y) { return L.latLng(x.lat, x.lng).distanceTo([y.lat, y.lng]) < 80 && (x.name === y.name || x.type === y.type); })) return;
        x.kind = guess(x.type); x.far = near ? L.latLng(near).distanceTo([x.lat, x.lng]) : null; out.push(x);
      });
      if (near) out.sort(function (a, b) { return a.far - b.far; });
      return out;
    }
    var first = box ? Promise.all([photon(box), deep ? nominatim(box) : []]) : Promise.resolve([[], []]);
    return first.then(function (r) {
      var local = tidy(r[0].concat(r[1]));
      if (local.length && !deep) return local.slice(0, 8);
      return Promise.all([photon(null), deep && !local.length ? nominatim(null) : []]).then(function (w) { return tidy(local.slice(0, 8).concat(w[0], w[1])).slice(0, 12); });
    }).then(function (l) { if (!l.length && bad === tries) throw 'search'; return l; });
  }
  // input + list; near(): where to look first; pick(place)
  function finder(input, ul, say, near, pick) {
    var timer = 0, job = 0;
    function go(deep) {
      var q = input.value.trim(), j = ++job; clearTimeout(timer);
      if (q.length < 2) { ul.textContent = ''; say(''); return; }
      var c = near(); say('찾는 중…');
      search(q, c, deep).then(function (l) {
        if (j !== job) return;
        ul.textContent = '';
        say(l.length ? (c && l[0].far > 5e4 ? '근처에는 없어서 먼 곳까지 찾았어요.' : '') : deep ? '못 찾았어요. 영어나 현지 이름, 주소로 찾거나 아래에 직접 넣어 주세요.' : '아직 못 찾았어요. 찾기를 누르면 더 넓게 찾아요.');
        l.forEach(function (x) {
          var b = btn('p-hit', '', function () { job++; ul.textContent = ''; input.value = ''; say(''); pick(x); });
          b.appendChild(el('strong', '', x.name)); b.appendChild(el('span', 'p-meta', [TYPES[x.type] || '', x.far != null ? far(x.far) : '', x.addr].filter(Boolean).join(' · ')));
          ul.appendChild(el('li')).appendChild(b);
        });
      }).catch(function () { if (j === job) { ul.textContent = ''; say('지금은 검색이 안 돼요. 아래에 직접 넣어 주세요.'); } });
    }
    input.addEventListener('input', function () { clearTimeout(timer); job++; timer = setTimeout(function () { go(false); }, 450); });
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); go(true); } });
    return { go: function () { go(true); }, clear: function () { job++; clearTimeout(timer); input.value = ''; ul.textContent = ''; say(''); } };
  }

  // OpenStreetMap objects through Overpass; q is a list of statements
  function osm(q, max) { return osmRaw('[out:json][timeout:25];(' + q + ');out center ' + (max || 1500) + ';'); }
  function osmRaw(q) {
    return fetch('https://overpass-api.de/api/interpreter', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'data=' + encodeURIComponent(q) })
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
      var first = hit && { name: hit.p.name, type: TYPES[hit.p.subclass] || TYPES[hit.p.class] || '', id: hit.p.subclass || hit.p.class || '', lat: pos.lat, lng: pos.lng, t: {} };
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
        var t = top.tags, q = top.center || top, k = type(t), full = { name: t.name, type: k.name, id: k.id, lat: q.lat, lng: q.lon, t: t };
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
      if (window.Booking && /^(food|cafe|see|do)$/.test(guess(s.id)) && /^(restaurant|cafe|bar|pub|museum|attraction|theme_park|zoo|aquarium|theatre|cinema|gallery|castle|public_bath|spa)$/.test(s.id)) l.appendChild(btn('', '예약 방법', function () {
        window.Booking.open({ name: s.name, kind: guess(s.id), lat: s.lat, lng: s.lng, tel: tel, web: web, city: t['addr:city'] || '', map: 'https://www.google.com/maps/search/' + encodeURIComponent(s.name) + '/@' + s.lat.toFixed(6) + ',' + s.lng.toFixed(6) + ',18z' });
      }));
      b.appendChild(l);
      var act = action();
      if (act) b.appendChild(btn('p-btn p-primary', act.text, function () { map.closePopup(); act.run({ name: s.name, kind: guess(s.id), lat: s.lat, lng: s.lng, addr: addr, tel: tel, web: web }); }));
      return b;
    }
  }
  // names and addresses are shown as each country writes them: 'und' asks the map for no translation at all
  function inKorea(p) { return p[0] > 33 && p[0] < 38.7 && p[1] > 124.5 && p[1] < 131 && !(p[0] < 34.8 && p[1] > 129); }
  function tongue(p) { return inKorea(p) ? 'ko' : 'und'; }
  function nameAt(p, lang) {                                     // the town a spot is in
    return fetch('https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=12&accept-language=' + (lang || tongue(p)) + '&lat=' + p[0].toFixed(4) + '&lon=' + p[1].toFixed(4))
      .then(function (r) { if (!r.ok) throw r; return r.json(); })
      .then(function (d) { var a = d.address || {}; return a.city || a.town || a.village || a.county || d.name || ''; });
  }

  /* ---- my location: a blue dot that follows; kept in memory only, never saved ---- */
  function follow(map, button, say, moved) {
    // open(): on page load, go to where the user is; no complaint if they say no, no jump once they touch the map
    var f = { here: null, start: start, open: function () { quiet = true; start(true); } }, mark, ring, watch = null, quiet = false, touched = false;
    map.getContainer().addEventListener('pointerdown', function () { touched = true; });
    function start(move) {
      if (f.here && move) map.setView(f.here, Math.max(map.getZoom(), 17));
      if (watch != null) return;
      if (!navigator.geolocation) return quiet || say('이 브라우저는 위치를 쓸 수 없어요.');
      if (!f.here && !quiet) say('내 위치를 찾는 중…');
      watch = navigator.geolocation.watchPosition(function (g) {
        var first = !f.here;
        f.here = [g.coords.latitude, g.coords.longitude]; if (first && !quiet) say('');
        if (!mark) {
          ring = L.circle(f.here, { radius: g.coords.accuracy, color: '#1a73e8', weight: 1, fillOpacity: 0.12, interactive: false }).addTo(map);
          mark = L.marker(f.here, { icon: L.divIcon({ className: '', html: '<div class="p-dot"></div>', iconSize: [18, 18] }), title: '내 위치', alt: '내 위치', interactive: false, keyboard: false }).addTo(map);
        } else { mark.setLatLng(f.here); ring.setLatLng(f.here).setRadius(g.coords.accuracy); }
        button.setAttribute('aria-pressed', 'true');
        if (first && move && !(quiet && touched)) map.setView(f.here, quiet ? 15 : 17);
        moved(f.here);
      }, function (e) {
        if (f.here && e.code !== 1) return;                // a missed update: keep the last spot
        stop();
        if (quiet) { quiet = false; return; }
        say(e.code === 1 ? '위치 권한이 꺼져 있어요. 브라우저 설정에서 이 사이트의 위치를 허용해 주세요.' : '위치를 못 가져왔어요. 잠시 뒤 다시 눌러 주세요.');
      }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 });
    }
    function stop() { if (watch != null) navigator.geolocation.clearWatch(watch); watch = null; }
    button.addEventListener('click', function () { if (quiet && !f.here) { stop(); touched = false; } quiet = false; start(true); });
    // no GPS use in the background
    document.addEventListener('visibilitychange', function () { if (document.hidden) stop(); else if (f.here) start(false); });
    return f;
  }
  /* ---- drag the bar between the map and the list; the size is remembered, one for tall and one for wide screens ---- */
  // area(): the spots that should stay in sight if they were before the drag
  function split(map, area) {
    var bar = document.getElementById('split'), main = bar.parentNode, wide = matchMedia('(min-width: 900px)'), KEY = 'places-split', size = {}, frame = 0;
    try { size = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { /* storage off */ }
    function key() { return wide.matches ? 'side' : 'map'; }
    function ok(v) { v = +v; return isFinite(v) && v > 0 ? Math.max(15, Math.min(85, v)) : null; }   // both halves stay reachable
    function show() {
      ['map', 'side'].forEach(function (k) { var v = ok(size[k]); if (v) main.style.setProperty('--' + k, v.toFixed(1) + '%'); else main.style.removeProperty('--' + k); });
      bar.setAttribute('aria-orientation', wide.matches ? 'vertical' : 'horizontal');
      bar.setAttribute('aria-valuemin', 15); bar.setAttribute('aria-valuemax', 85); bar.setAttribute('aria-valuenow', Math.round(now()));
      if (!frame) frame = requestAnimationFrame(function () { frame = 0; map.invalidateSize({ animate: false }); });
    }
    function now() {
      var m = main.getBoundingClientRect(), b = bar.getBoundingClientRect();
      return ok(size[key()]) || (wide.matches ? (m.right - b.right) / m.width : (b.top - m.top) / m.height) * 100;
    }
    function set(v) { size[key()] = ok(v) || 15; show(); }
    function save() { try { localStorage.setItem(KEY, JSON.stringify(size)); } catch (e) { /* this visit only */ } }
    function reset() { delete size[key()]; show(); save(); }
    function spots() { var a = area ? area() : []; return a.length ? L.latLngBounds(a) : null; }
    function inSight() { var a = spots(); return !!a && map.getBounds().contains(a); }
    function refit() { map.invalidateSize({ animate: false }); if (!inSight() && spots()) map.fitBounds(spots(), { padding: [24, 24], maxZoom: 15, animate: false }); }
    var grab = null, tap = 0;
    bar.addEventListener('pointerdown', function (e) {
      if (e.button) return;
      var b = bar.getBoundingClientRect(); grab = { off: wide.matches ? e.clientX - b.right : e.clientY - b.top, seen: inSight(), x: e.clientX, y: e.clientY, moved: false };
      bar.setPointerCapture(e.pointerId); bar.classList.add('on'); e.preventDefault();
    });
    bar.addEventListener('pointermove', function (e) {
      if (!grab) return;
      if (!grab.moved && Math.hypot(e.clientX - grab.x, e.clientY - grab.y) < 4) return;
      grab.moved = true; var m = main.getBoundingClientRect();
      set((wide.matches ? (m.right - (e.clientX - grab.off)) / m.width : (e.clientY - grab.off - m.top) / m.height) * 100);
    });
    function end() {
      if (!grab) return;
      var t = Date.now(); bar.classList.remove('on');
      if (grab.moved) save(); else if (t - tap < 400) { reset(); t = 0; }     // two taps: back to the usual size
      if (grab.seen) refit();
      tap = grab.moved ? 0 : t; grab = null;
    }
    bar.addEventListener('pointerup', end); bar.addEventListener('pointercancel', end);
    bar.addEventListener('keydown', function (e) {
      var d = { ArrowUp: -4, ArrowDown: 4, ArrowLeft: 4, ArrowRight: -4 }[e.key];
      if (e.key === 'Enter') reset(); else if (d && wide.matches === /Left|Right/.test(e.key)) { set(now() + d); save(); } else return;
      e.preventDefault();
    });
    wide.addEventListener('change', function () { show(); refit(); });
    show(); map.invalidateSize({ animate: false });          // the remembered size counts from the first view on
  }

  /* ---- updates: each release changes the version in sw.js, and an open page then reloads itself ---- */
  /* Some Android phones give an installed app a height that runs on under the navigation bar: the bottom is then cut off. The first page after
     a start can be right and the next one, after going to another page, wrong. So the page takes the smallest of what is known to be in sight:
     the height it is told, the smallest height any page here was told on this screen, and what a touch shows (its place on the glass minus
     its place in the page is where the page begins). --lift is how much shorter than 100dvh that is. A little more or less by hand: settings. */
  var MORE = 'places-lift-more', SEEN = 'places-lift-seen', FIT = 'places-fit', top1 = null, side1 = '';
  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function put(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* this visit only */ } }
  // one value for each way the device is held: { '440x979': 877 }
  function held() { return screen.width + 'x' + screen.height; }
  function read(k) { try { return +JSON.parse(get(k))[held()] || null; } catch (e) { return null; } }
  function write(k, v) { var o = null; try { o = JSON.parse(get(k)); } catch (e) { /* new */ } if (!o || typeof o !== 'object' || 's' in o) o = {}; o[held()] = v; put(k, JSON.stringify(o)); }
  // page pixels in one of the screen's: 1, or more when a tablet shows the page as on a computer
  function zoom() { var z = innerWidth / screen.width; return z > 1.02 ? z : 1; }
  function droid() { return !!window.isDroid && !!window.matchMedia && !matchMedia('(display-mode: browser)').matches && innerWidth / screen.width > 0.85; }      // narrower: half of a shared screen
  // the bar at the bottom with a little room: tablets have a taller one, a phone on its side a lower one
  function nav() { return Math.min(screen.width, screen.height) >= 600 ? 72 : screen.width > screen.height ? 32 : 52; }
  function typing() { return !!document.querySelector('input:focus, textarea:focus'); }
  function full() {                                        // what the style sheet calls 100dvh
    var d = document.createElement('div'); d.style.cssText = 'position:fixed;top:0;left:0;width:0;height:100vh;height:100dvh;visibility:hidden;pointer-events:none';
    document.documentElement.appendChild(d); var h = d.getBoundingClientRect().height; d.remove(); return h || innerHeight;
  }
  function room() {                                        // the height that is surely in sight
    if (side1 !== held()) { side1 = held(); top1 = null; }      // turned: what a touch showed no longer holds
    var z = zoom(), h = innerHeight / z, S = screen.height, k = read(FIT), top = top1 != null ? top1 : read(SEEN), r = h;
    if (!typing() && S - h >= 38 && S - h <= 170 && !(k && k <= h)) write(FIT, k = h);
    if (k && h - k <= 170) r = Math.min(r, k);         // much taller: another kind of window
    if (top != null) { if (top + h > S - 12) r = Math.min(r, S - top - nav()); }
    else if (S - h < 38) r = Math.min(r, S - 52 - nav());      // no page can have all of the screen but for a sliver
    return r * z;
  }
  function liftBy(v) {                                     // v: pixels more than by itself, null = none; without v: what is set
    if (v === null) { [MORE, SEEN, FIT].forEach(function (k) { put(k); }); top1 = null; } else if (v !== undefined) put(MORE, String(Math.max(-60, Math.min(200, v))));
    var on = droid(), f = full(), r = on ? room() : f, more = +get(MORE) || 0, now = Math.max(0, Math.round(f - r + more));
    document.documentElement.style.setProperty('--lift', now + 'px');
    return { now: now, more: more, text: [on ? '앱' : '브라우저', innerWidth + '×' + innerHeight, '화면 ' + screen.width + '×' + screen.height, '전체 ' + Math.round(f), '보임 ' + Math.round(r), '위쪽 ' + (top1 == null ? '?' : Math.round(top1))].join(' · ') };
  }
  function measure(e) {
    var t = e.changedTouches && e.changedTouches[0], v = window.visualViewport; if (!t || !droid() || (v && v.width < innerWidth * 0.98) || typing()) return;      // zoomed in with two fingers: nothing to learn
    room(); var top = t.screenY - (t.clientY - (v ? v.offsetTop : 0)) / zoom(); if (!(top >= 12 && top <= 130) || (top1 != null && Math.abs(top - top1) < 2)) return;
    top1 = top; write(SEEN, top); liftBy();
    window.dispatchEvent(new Event('resize'));             // the map fits itself to the new room
  }
  document.addEventListener('touchend', measure, { passive: true, capture: true });
  put('places-lift'); put('places-lift-v45');              // from before: a fixed height, no longer used
  // the height can settle late, and a page that comes back with the back button does not load again
  function again() { liftBy(); [100, 400, 1200].forEach(function (ms) { setTimeout(function () { liftBy(); }, ms); }); }
  again(); window.addEventListener('resize', function () { liftBy(); }); window.addEventListener('pageshow', again);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) again(); });
  function app() {
    var v = (document.querySelector('script[src^="mapkit.js?v="]') || { src: '' }).src.split('v=')[1];
    // iOS leaves the page shifted up after the keyboard closes
    document.addEventListener('focusout', function (e) { if (e.target.closest && e.target.closest('.p-ask')) setTimeout(function () { if (!document.querySelector('.p-ask input:focus')) window.scrollTo(0, 0); }, 60); });
    if (v) document.querySelector('.p-side').appendChild(el('p', 'p-meta', '버전 ' + v));
    if (!('serviceWorker' in navigator)) return;
    var had = !!navigator.serviceWorker.controller, due = false;
    function busy() { return document.querySelector('dialog[open], .p-vid.playing'); }   // never throw away typing
    function reload() { if (due && !busy()) { due = false; location.reload(); } }
    navigator.serviceWorker.addEventListener('controllerchange', function () { if (had) { due = true; reload(); } had = true; });
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(function (r) {
      document.addEventListener('visibilitychange', function () { if (!document.hidden) { reload(); r.update().catch(function () { /* offline */ }); } });
    }).catch(function () { /* the page works without it */ });
    document.querySelectorAll('dialog').forEach(function (d) { d.addEventListener('close', function () { setTimeout(reload, 1500); }); });
  }
  window.PlacesKit = { guess: guess, search: search, typeName: function (t) { return TYPES[t] || ''; }, finder: finder, split: split, app: app, lift: liftBy, nameAt: nameAt, follow: follow, osm: osm, osmRaw: osmRaw, shops: shops, KINDS: KINDS, kind: kind, http: http, newId: newId, okPos: okPos, readMap: readMap, el: el, btn: btn, link: link, far: far, tiles: tiles, pin: pin, lookup: lookup, usAddress: usAddress, census: census, nomi: nomiFull, tongue: tongue };
})();
