/* On every release raise the number below and the ?v= in index.html and trip.html; open pages then reload.
   내 맛집 지도 service worker: installable page and share target.
   Network first; falls back to the last copy of the page files when offline. */
var CACHE = 'places-v56';
var SHELL = ['./', 'places.css', 'places.js', 'mapkit.js', 'sync.js', 'booking.js', 'ask.js', 'brain.js', 'onway.js', 'match.js', 'airports.js', 'screen.js', 'mapstyle.js', 'trip.html', 'trip.js', 'tripmap.js', 'wish.js', 'places.json', 'leaflet/leaflet.js', 'leaflet/leaflet.css', 'maplibre/maplibre-gl.js', 'maplibre/leaflet-maplibre-gl.js', 'maplibre/maplibre-gl.css', '../style.css', 'icon-192.png'];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL); }).catch(function () {}));
  self.skipWaiting();
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (l) { return Promise.all(l.filter(function (n) { return /^places-v/.test(n) && n !== CACHE; }).map(function (n) { return caches.delete(n); })); }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(u.origin + u.pathname, { cache: 'no-cache', credentials: 'same-origin' }).then(function (r) {
    if (r.ok) { var copy = r.clone(); caches.open(CACHE).then(function (c) { c.put(u.origin + u.pathname, copy); }); }
    return r;
  }).catch(function () {
    return caches.match(e.request, { ignoreSearch: true }).then(function (m) { return m || caches.match('./'); });
  }));
});
