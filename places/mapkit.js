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

  // OpenStreetMap search; only runs on a tap or a share, never while typing
  function lookup(q) {
    return fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&accept-language=ko&q=' + encodeURIComponent(q))
      .then(function (r) { if (!r.ok) throw r; return r.json(); });
  }

  window.PlacesKit = { KINDS: KINDS, kind: kind, http: http, newId: newId, okPos: okPos, readMap: readMap, el: el, btn: btn, link: link, far: far, tiles: tiles, pin: pin, lookup: lookup };
})();
