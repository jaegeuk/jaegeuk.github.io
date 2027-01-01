/* Games service worker: makes the list and every game installable as one app. Network first, so
   updates show at once; falls back to the last copy when offline. A new game goes into SHELL. */
var CACHE = 'games-v1';
var SHELL = ['./', 'hub.js', 'kit.js', 'kit.css', 'lobby.js', 'pad.js', 'manifest.webmanifest', 'icon-192.png', '../style.css', '../tv/qr.js',
  'blocks/', 'blocks/blocks.css', 'blocks/board.js', 'blocks/blocks.js', 'blocks/net.js', 'blocks/relay.js', 'blocks/scene.js', 'blocks/sound.js', 'blocks/display.woff2', 'blocks/card.jpg',
  'bricks/', 'bricks/bricks.js', 'bricks/card.jpg', 'omok/', 'omok/omok.js', 'omok/card.jpg', 'chess/', 'chess/chess.js', 'chess/engine.js', 'chess/card.jpg'];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL); }));
  self.skipWaiting();
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (l) {
    return Promise.all(l.filter(function (n) { return /^games-v/.test(n) && n !== CACHE; }).map(function (n) { return caches.delete(n); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var u = new URL(e.request.url), key = u.origin + u.pathname;          /* without ?v= and ?room= */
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
