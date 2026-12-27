/* 집 노래방 service worker: makes the page installable (and a YouTube share target).
   Network first; falls back to the last copy of the page files when offline. */
var CACHE = 'karaoke-v4';
var SHELL = ['./', 'index.html', 'karaoke.css', 'karaoke.js', 'fx.js', '../style.css', 'icon-192.png'];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL); }).catch(function () {}));
  self.skipWaiting();
});
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', function (e) {
  var u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // always ask the server (GitHub Pages lets browsers keep files 10 minutes), so updates show at once
  e.respondWith(fetch(e.request.url, { cache: 'no-cache', credentials: 'same-origin' }).then(function (r) {
    if (r.ok) { var copy = r.clone(); caches.open(CACHE).then(function (c) { c.put(e.request, copy); }); }
    return r;
  }).catch(function () {
    return caches.match(e.request, { ignoreSearch: true }).then(function (m) { return m || caches.match('./'); });
  }));
});

/* tapping the score notification brings the karaoke page back */
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) if (list[i].url.indexOf('/karaoke/') >= 0 && 'focus' in list[i]) return list[i].focus();
    return self.clients.openWindow('./');
  }));
});
