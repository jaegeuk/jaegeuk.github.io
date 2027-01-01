/* The games are one app now, with its service worker in ../sw.js. This one only removes itself. */
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.delete('blocks-v1').then(function () { return self.registration.unregister(); }));
});
