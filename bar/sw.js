/* Oh Bar service worker: makes the page installable. Network first, so updates show
   at once; falls back to the last copy when offline (menu and recipes keep working). */
var CACHE = 'ohbar-v10';
var SHELL = ['./', 'bar.css', 'fonts.css', 'bar.js', 'order.js', 'relay.js', 'drinks.js', '../style.css', '../tv/qr.js', 'icon-192.png', 'led.html', 'lounge.js', 'music.js', 'logo.svg'];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return c.addAll(SHELL).then(function () { return fetch('drinks.js'); }).then(function (r) { return r.text(); }).then(function (s) {
      /* pictures too, read from the menu itself */
      return c.addAll((s.match(/(?:img|card): '[^']+'/g) || []).map(function (m) { return 'img/' + m.split("'")[1]; }));
    });
  }).catch(function () {}));
  self.skipWaiting();
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (l) {
    return Promise.all(l.filter(function (n) { return /^ohbar-v/.test(n) && n !== CACHE; }).map(function (n) { return caches.delete(n); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var u = new URL(e.request.url), key = u.origin + u.pathname;
  if (e.request.method === 'GET' && u.hostname === 'cdn.jsdelivr.net' && /^\/npm\/(pretendard|@fontsource)/.test(u.pathname)) {
    /* font slices never change under their version: keep them */
    e.respondWith(caches.open('ohbar-fonts').then(function (c) {
      return c.match(u.href).then(function (m) {
        return m || fetch(u.href, { mode: 'cors', credentials: 'omit' }).then(function (r) { if (r.ok) c.put(u.href, r.clone()); return r; });
      });
    }));
    return;
  }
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
/* "your drink is ready": back to the page that ordered it */
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(function (l) {
    var c = l.filter(function (w) { return w.url === e.notification.data; })[0];
    return c ? c.focus() : self.clients.openWindow(e.notification.data);
  }));
});
