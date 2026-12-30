/* 내 맛집 지도: places I have been to, pinned on a map, with my YouTube videos.
   places.json (in the repo) is the public list; additions and edits stay in this browser on top of it. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var KINDS = [['food', '맛집', '🍜'], ['cafe', '카페', '☕'], ['do', '할거리', '🎡'], ['see', '볼거리', '🏞️']];
  var KEY = 'places-v1';

  /* ---- storage ---- */
  var mine = { items: {}, gone: {} }, base = [];
  try {
    var s = JSON.parse(localStorage.getItem(KEY));
    if (s && s.items) mine = { items: s.items, gone: s.gone || {} };
  } catch (e) { /* storage off */ }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(mine)); return true; } catch (e) { return false; }
  }
  function all() {
    var by = {};
    base.forEach(function (p) { by[p.id] = p; });
    Object.keys(mine.items).forEach(function (id) { by[id] = mine.items[id]; });
    return Object.keys(by).filter(function (id) { return !mine.gone[id]; }).map(function (id) { return by[id]; });
  }
  function http(u) { return /^https?:\/\//i.test(u || '') ? u : ''; }
  // anything read from a file goes through here
  function clean(p) {
    if (!p || typeof p !== 'object' || !p.name) return null;
    var pos = okPos(p.lat, p.lng);
    return {
      id: String(p.id || newId()), name: String(p.name).slice(0, 100), kind: kind(p.kind)[0],
      lat: pos ? pos[0] : null, lng: pos ? pos[1] : null, addr: String(p.addr || ''), link: http(String(p.link || '')),
      yt: (Array.isArray(p.yt) ? p.yt : []).filter(function (v) { return /^[\w-]{11}$/.test(v); }),
      star: Math.max(0, Math.min(5, Math.round(+p.star || 0))), date: /^\d{4}-\d\d-\d\d$/.test(p.date) ? p.date : '',
      memo: String(p.memo || ''), at: +p.at || 0
    };
  }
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
  function ytIds(text) {
    var re = /(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^\s#]*&)?v=|shorts\/|live\/|embed\/))([\w-]{11})/g, m, out = [];
    while ((m = re.exec(text))) if (out.indexOf(m[1]) < 0) out.push(m[1]);
    return out;
  }
  function gmap(p) {
    return p.link || 'https://www.google.com/maps/search/?api=1&query=' +
      encodeURIComponent(p.addr ? p.name + ' ' + p.addr : p.lat != null ? p.lat + ',' + p.lng : p.name);
  }

  /* ---- small DOM helpers ---- */
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function btn(cls, text, fn) { var b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', fn); return b; }
  function link(text, href) { var a = el('a', '', text); a.href = href; a.target = '_blank'; a.rel = 'noopener'; return a; }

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
    var want = look === 'auto' ? (darkMode.matches ? 'dark' : 'liberty') : look, turn = d.turn = (d.turn || 0) + 1;
    if (want === 'osm' || noGL) return plain(d);
    loadGL().then(function () {
      if (turn !== d.turn) return;
      if (d.layer) { d.layer.remove(); d.layer = null; }
      d.layer = L.maplibreGL({
        style: 'https://tiles.openfreemap.org/styles/' + want,
        attributionControl: { customAttribution: '<a href="https://openfreemap.org">OpenFreeMap</a> &copy; <a href="https://www.openmaptiles.org/">OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }
      }).addTo(d.map);
      var g = d.layer.getMaplibreMap(), up = false;
      g.on('style.load', function () { up = true; koreanNames(g); });
      g.on('error', function () { if (!up && turn === d.turn) { up = true; setTimeout(function () { if (turn === d.turn) plain(d); }, 0); } });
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

  /* ---- map + list ---- */
  var map = tiles(L.map('map').setView([37.5, 127], 3));
  var layer = L.layerGroup().addTo(map), marks = {}, filter = '', picked = '', fitted = '';
  var here = null, hereMark = null, hereRing = null, watch = null, sortedAt = null;

  function visible() {
    var q = $('q').value.trim().toLowerCase(), by = $('sort').value;
    return all().filter(function (p) {
      return (!filter || p.kind === filter) && (!q || (p.name + ' ' + p.memo + ' ' + p.addr).toLowerCase().indexOf(q) >= 0);
    }).sort(function (a, b) {
      if (by === 'name') return a.name.localeCompare(b.name, 'ko');
      if (by === 'near' && here) { var d = dist(a) - dist(b); if (d) return d < 0 ? -1 : 1; }
      if (by === 'star' && b.star !== a.star) return b.star - a.star;
      return (b.date || '').localeCompare(a.date || '') || b.at - a.at;
    });
  }
  function render() {
    var list = visible(), total = all().length, ul = $('list');
    ul.textContent = ''; layer.clearLayers(); marks = {};
    $('msg').textContent = !total ? '아직 기록한 곳이 없어요. + 추가를 눌러 첫 장소를 넣어 보세요.' : !list.length ? '맞는 곳이 없어요.' : list.length + '곳';
    list.forEach(function (p) {
      ul.appendChild(card(p));
      if (p.lat != null) marks[p.id] = L.marker([p.lat, p.lng], { icon: pin(p.kind), title: p.name, alt: p.name }).addTo(layer).on('click', function () { select(p.id, true); });
    });
    var pts = list.filter(function (p) { return p.lat != null; }).map(function (p) { return [p.lat, p.lng]; });
    var sig = JSON.stringify(pts.slice().sort());
    if (pts.length && sig !== fitted) map.fitBounds(pts, { padding: [40, 48], maxZoom: 15, animate: false });
    fitted = sig;
  }
  function card(p) {
    var li = el('li', p.id === picked ? 'on' : ''); li.id = 'p-' + p.id;
    var h = el('div', 'p-head');
    h.appendChild(btn('p-name', kind(p.kind)[2] + ' ' + p.name, function () { select(p.id, false); }));
    if (p.star) { var st = el('span', 'p-stars', '★'.repeat(p.star)); st.setAttribute('aria-label', '별점 ' + p.star); h.appendChild(st); }
    li.appendChild(h);
    var meta = [here && p.lat != null ? far(dist(p)) : '', p.date.replace(/-/g, '.'), p.addr, p.lat == null ? '위치 없음' : ''].filter(Boolean).join(' · ');
    if (meta) li.appendChild(el('p', 'p-meta', meta));
    if (p.memo) li.appendChild(el('p', 'p-memo', p.memo));
    if (p.yt.length) {
      var v = el('div', 'p-vids');
      p.yt.forEach(function (id) { v.appendChild(video(id, p.name)); });
      li.appendChild(v);
    }
    var ls = el('div', 'p-links');
    ls.appendChild(link('구글 맵', gmap(p)));
    p.yt.forEach(function (id, i) { ls.appendChild(link('YouTube' + (p.yt.length > 1 ? ' ' + (i + 1) : ''), 'https://youtu.be/' + id)); });
    ls.appendChild(btn('', '수정', function () { open(p); }));
    li.appendChild(ls);
    return li;
  }
  function video(id, name) {
    var b = btn('p-vid', '', function () {
      var f = el('iframe'); f.src = 'https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1&playsinline=1';
      f.title = name + ' 영상'; f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; f.allowFullscreen = true;
      var d = el('div', 'p-vid playing'); d.appendChild(f); b.replaceWith(d);
    });
    b.setAttribute('aria-label', name + ' 영상 재생');
    var im = el('img'); im.src = 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg'; im.alt = ''; im.loading = 'lazy';
    b.appendChild(im);
    return b;
  }
  function select(id, scroll) {
    picked = id;
    document.querySelectorAll('.p-list > li').forEach(function (li) { li.classList.toggle('on', li.id === 'p-' + id); });
    if (scroll) $('p-' + id).scrollIntoView({ behavior: 'smooth', block: 'start' });
    else if (marks[id]) {
      map.setView(marks[id].getLatLng(), Math.max(map.getZoom(), 15));
      if (matchMedia('(max-width: 899px)').matches) $('map').scrollIntoView({ behavior: 'smooth' });
    }
  }
  function chips(box, items, get, set) {
    items.forEach(function (k) {
      var b = btn('', (k[2] ? k[2] + ' ' : '') + k[1], function () { set(k[0]); paint(); });
      b.dataset.k = k[0]; box.appendChild(b);
    });
    function paint() { Array.prototype.forEach.call(box.children, function (b) { b.setAttribute('aria-pressed', String(b.dataset.k === get())); }); }
    paint(); return paint;
  }
  chips($('kinds'), [['', '전체']].concat(KINDS), function () { return filter; }, function (k) { filter = k; render(); });
  $('q').addEventListener('input', render);
  $('sort').addEventListener('change', function () { if (this.value === 'near' && !here) locate(false); render(); });

  /* ---- my location (kept in memory only, never saved) ---- */
  function dist(p) { return p.lat == null ? 1e12 : map.distance(here, [p.lat, p.lng]); }
  function far(m) { return m < 1000 ? Math.round(m / 10) * 10 + 'm' : (m < 1e5 ? (m / 1000).toFixed(1) : Math.round(m / 1000)) + 'km'; }
  function locate(move) {
    var say = function (t) { $('here-msg').textContent = t; };
    if (here && move) map.setView(here, Math.max(map.getZoom(), 15));
    if (watch != null) return;
    if (!navigator.geolocation) return say('이 브라우저는 위치를 쓸 수 없어요.');
    if (!here) say('내 위치를 찾는 중…');
    watch = navigator.geolocation.watchPosition(function (g) {
      var first = !here;
      here = [g.coords.latitude, g.coords.longitude]; say('');
      if (!hereMark) {
        hereRing = L.circle(here, { radius: g.coords.accuracy, color: '#1a73e8', weight: 1, fillOpacity: 0.12, interactive: false }).addTo(map);
        hereMark = L.marker(here, { icon: L.divIcon({ className: '', html: '<div class="p-dot"></div>', iconSize: [18, 18] }), title: '내 위치', alt: '내 위치', interactive: false, keyboard: false }).addTo(map);
      } else { hereMark.setLatLng(here); hereRing.setLatLng(here).setRadius(g.coords.accuracy); }
      $('locate').setAttribute('aria-pressed', 'true');
      if (first && move) map.setView(here, 15);
      // redraw the list only after a real move, so a playing video is not cut off by GPS jitter
      if ((!sortedAt || map.distance(sortedAt, here) > 100) && !document.querySelector('.p-vid.playing')) { sortedAt = here; render(); }
    }, function (e) {
      if (here && e.code !== 1) return;                    // a missed update: keep the last spot
      stop();
      say(e.code === 1 ? '위치 권한이 꺼져 있어요. 브라우저 설정에서 이 사이트의 위치를 허용해 주세요.' : '위치를 못 가져왔어요. 잠시 뒤 다시 눌러 주세요.');
    }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 });
  }
  function stop() { if (watch != null) navigator.geolocation.clearWatch(watch); watch = null; }
  $('locate').addEventListener('click', function () { locate(true); });
  // no GPS use in the background
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) stop(); else if (here) locate(false);
  });

  /* ---- add / edit ---- */
  var cur = null, pick = null, pickMark = null, pos = null, star = 0, fkind = 'food', job = 0;
  var paintKind = chips($('f-kind'), KINDS, function () { return fkind; }, function (k) { fkind = k; });
  for (var i = 1; i <= 5; i++) (function (n) {
    var b = btn('', '★', function () { star = star === n ? 0 : n; paintStar(); });
    b.setAttribute('aria-label', n + '점'); $('f-star').appendChild(b);
  })(i);
  function paintStar() {
    Array.prototype.forEach.call($('f-star').children, function (b, i) { b.classList.toggle('on', i < star); b.setAttribute('aria-pressed', String(i + 1 === star)); });
  }
  function today() { var d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); }
  function say(t) { $('f-pos').textContent = t; }

  function setPos(p, text) {
    pos = p; job++;                                        // a chosen spot beats any lookup still running
    if (pickMark) { pickMark.remove(); pickMark = null; }
    if (p) { pickMark = L.marker(p, { icon: pin(fkind) }).addTo(pick); pick.setView(p, Math.max(pick.getZoom(), 16)); }
    say(text || (p ? '위치를 정했어요. 지도를 누르면 옮길 수 있어요.' : '위 버튼을 쓰거나 지도를 눌러 위치를 정하세요. 나중에 해도 됩니다.'));
  }
  function open(p, isNew) {
    cur = isNew ? null : p; p = p || {};
    $('edit-title').textContent = cur ? '장소 수정' : '장소 추가';
    $('f-link').value = p.link || ''; $('f-name').value = p.name || ''; $('f-addr').value = p.addr || '';
    $('f-yt').value = (p.yt || []).map(function (id) { return 'https://youtu.be/' + id; }).join('\n');
    $('f-date').value = cur ? p.date : today(); $('f-memo').value = p.memo || '';
    $('f-found').textContent = ''; $('f-err').textContent = ''; $('f-del').hidden = !cur;
    $('f-del').style.display = cur ? '' : 'none';
    star = p.star || 0; fkind = p.kind || 'food'; paintStar(); paintKind();
    $('edit').showModal(); $('edit').scrollTop = 0;
    if (!pick) {
      pick = tiles(L.map('pick').setView(map.getCenter(), 13));
      pick.on('click', function (e) { var w = e.latlng.wrap(); setPos([w.lat, w.lng]); });
    }
    pick.invalidateSize();
    pick.setView(map.getCenter(), Math.min(map.getZoom(), 13), { animate: false });
    setPos(p.lat != null ? [p.lat, p.lng] : null);
  }
  function takeLink() {
    var r = readMap($('f-link').value);
    if (r.name && !$('f-name').value) $('f-name').value = r.name;
    if (r.pos) setPos(r.pos, '링크에서 위치를 읽었어요.');
    else if (/goo\.gl/.test($('f-link').value) && !pos) say('짧은 링크에는 위치가 안 들어 있어요. 이름·주소로 찾거나 지도를 눌러 주세요.');
  }
  $('f-link').addEventListener('input', takeLink);
  $('add').addEventListener('click', function () { open(null); });
  $('f-cancel').addEventListener('click', function () { $('edit').close(); });
  $('edit').addEventListener('close', function () { job++; });

  $('f-here').addEventListener('click', function () {
    if (!navigator.geolocation) return say('이 브라우저는 위치를 쓸 수 없어요.');
    say('위치를 찾는 중…'); var j = ++job;
    navigator.geolocation.getCurrentPosition(function (g) {
      if (j === job) setPos([g.coords.latitude, g.coords.longitude], '지금 위치로 정했어요 (오차 약 ' + Math.round(g.coords.accuracy) + 'm).');
    }, function () { if (j === job) say('위치를 못 가져왔어요. 위치 권한을 확인하거나 지도를 눌러 주세요.'); }, { enableHighAccuracy: true, timeout: 15000 });
  });

  // OpenStreetMap search; only runs on a tap or a share, never while typing
  function lookup(q) {
    return fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&accept-language=ko&q=' + encodeURIComponent(q))
      .then(function (r) { if (!r.ok) throw r; return r.json(); });
  }
  function find() {
    var a = $('f-addr').value.trim(), n = $('f-name').value.trim(), ul = $('f-found');
    if (!a && !n) return say('이름이나 주소를 먼저 넣어 주세요.');
    ul.textContent = ''; say('찾는 중…'); var j = ++job;
    lookup(a || n).then(function (r) { return r.length || !a || !n ? r : lookup(n); }).then(function (r) {
      if (j !== job) return;
      say(r.length ? '맞는 곳을 고르세요.' : '못 찾았어요. 주소를 넣거나 지도를 눌러 주세요.');
      r.forEach(function (x) {
        var li = el('li');
        li.appendChild(btn('', x.display_name, function () { ul.textContent = ''; setPos(okPos(x.lat, x.lon)); }));
        ul.appendChild(li);
      });
    }).catch(function () { if (j === job) say('검색이 안 돼요. 잠시 뒤 다시 하거나 지도를 눌러 주세요.'); });
  }
  $('f-find').addEventListener('click', find);

  $('form').addEventListener('submit', function (e) {
    e.preventDefault();
    var err = $('f-err'), yt = $('f-yt').value.trim(), ids = ytIds(yt), l = $('f-link').value.trim();
    var lines = yt.split(/\s+/).filter(Boolean);
    if (lines.some(function (x) { return !ytIds(x).length; })) { err.textContent = 'YouTube 링크를 확인해 주세요. 영상 링크만 넣을 수 있어요.'; return; }
    if (!$('f-name').value.trim()) { err.textContent = '이름을 넣어 주세요.'; return; }
    var p = clean({
      id: cur ? cur.id : newId(), at: cur ? cur.at : Date.now(), name: $('f-name').value.trim(), kind: fkind, link: l, addr: $('f-addr').value.trim(),
      lat: pos && +pos[0].toFixed(6), lng: pos && +pos[1].toFixed(6), yt: ids, star: star, date: $('f-date').value, memo: $('f-memo').value.trim()
    });
    var old = mine.items[p.id];
    mine.items[p.id] = p;
    if (!save()) {
      if (old) mine.items[p.id] = old; else delete mine.items[p.id];
      err.textContent = '저장하지 못했어요. 시크릿 모드이거나 저장 공간이 꽉 찼을 수 있어요.'; return;
    }
    picked = p.id; $('edit').close(); render();
  });
  $('f-del').addEventListener('click', function () {
    if (!cur || !confirm(cur.name + ' 기록을 삭제할까요?')) return;
    delete mine.items[cur.id];
    if (base.some(function (b) { return b.id === cur.id; })) mine.gone[cur.id] = 1;
    save(); $('edit').close(); render();
  });

  /* ---- backup ---- */
  $('export').addEventListener('click', function () {
    var a = el('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ places: all() }, null, 1)], { type: 'application/json' }));
    a.download = 'places.json'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
  });
  $('import').addEventListener('change', function () {
    var f = this.files[0]; this.value = ''; if (!f) return;
    f.text().then(function (t) {
      var l = JSON.parse(t).places.map(clean).filter(Boolean);
      l.forEach(function (p) { mine.items[p.id] = p; delete mine.gone[p.id]; });
      var ok = save(); render(); $('msg').textContent = ok ? l.length + '곳을 불러왔어요.' : '불러왔지만 이 기기에 저장하지 못했어요.';
    }).catch(function () { $('msg').textContent = '백업 파일을 읽을 수 없어요.'; });
  });

  /* ---- shared from Google Maps or YouTube (installed app, Android) ---- */
  function shared() {
    var q = new URLSearchParams(location.search), title = (q.get('title') || '').trim();
    var text = [q.get('text'), q.get('url')].filter(Boolean).join('\n');
    if (!title && !text) return;
    history.replaceState(null, '', location.pathname);
    var ids = ytIds(text);
    if (ids.length) return attach(ids, title);
    var url = (text.match(/https?:\/\/\S+/) || [''])[0];
    var lines = text.replace(/https?:\/\/\S+/g, '').split('\n').map(function (x) { return x.trim(); }).filter(Boolean);
    var name = title || lines.shift() || '';
    lines = lines.filter(function (x) { return x !== name; });
    open({ name: name, link: url, addr: lines[0] || '' }, true);
    takeLink();
    if (!pos && (name || lines[0])) find();
  }
  function attach(ids, title) {
    $('attach-name').textContent = title;
    var ul = $('attach-list'); ul.textContent = '';
    all().sort(function (a, b) { return b.at - a.at; }).forEach(function (p) {
      var li = el('li');
      li.appendChild(btn('', kind(p.kind)[2] + ' ' + p.name, function () {
        var c = clean(p); ids.forEach(function (id) { if (c.yt.indexOf(id) < 0) c.yt.push(id); });
        mine.items[c.id] = c; var ok = save(); $('attach').close(); render(); select(c.id, true);
        if (!ok) $('msg').textContent = '이 기기에 저장하지 못했어요.';
      }));
      ul.appendChild(li);
    });
    $('attach-new').onclick = function () { $('attach').close(); open({ yt: ids, memo: title }, true); };
    $('attach').showModal();
  }
  $('attach-cancel').addEventListener('click', function () { $('attach').close(); });

  fetch('places.json', { cache: 'no-cache' }).then(function (r) { return r.json(); })
    .then(function (d) { base = d.places.map(clean).filter(Boolean); }).catch(function () { /* offline: local list only */ })
    .then(function () { render(); shared(); });
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(function () {});
})();
