/* 블록 쌓기 service worker: makes the game installable. Network first, so updates show
   at once; falls back to the last copy when offline, where the whole game still works. */
var CACHE = 'blocks-v1';
var SHELL = ['./', 'blocks.css', 'board.js', 'blocks.js', 'net.js', 'scene.js', 'sound.js', 'display.woff2', 'manifest.webmanifest', 'icon-192.png', '../pad.js', '../../tv/qr.js', '../../style.css'];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL); }));
  self.skipWaiting();
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (l) {
    return Promise.all(l.filter(function (n) { return /^blocks-v/.test(n) && n !== CACHE; }).map(function (n) { return caches.delete(n); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var u = new URL(e.request.url), key = u.origin + u.pathname;          /* without ?v= and ?together */
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(key, { cache: 'no-cache', credentials: 'same-origin' }).then(function (r) {
    if (r.ok) { var copy = r.clone(); e.waitUntil(caches.open(CACHE).then(function (c) { return c.put(key, copy); })); }
    return r;
  }).catch(function () {
    return caches.open(CACHE).then(function (c) {
      return c.match(key).then(function (m) { return m || (e.request.mode === 'navigate' ? c.match('./') : null) || Response.error(); });
    });
  }));
});
