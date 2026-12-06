// Service Worker: App-Dateien offline verfügbar machen.
// Bei Änderungen an der App die Versionsnummer erhöhen, damit iPhones das Update laden.
const VERSION = 'emob-v5';
const SHELL = [
  './', './index.html', './manifest.webmanifest', './css/app.css',
  './js/app.js', './js/config.js', './js/store.js', './js/stations.js', './js/engine.js', './js/ui.js', './js/db.js',
  './js/views/dashboard.js', './js/views/station.js', './js/views/map.js', './js/views/history.js',
  './js/views/prices.js', './js/views/tariffs.js', './js/views/settings.js', './js/views/car.js',
  './vendor/leaflet/leaflet.js', './vendor/leaflet/leaflet.css', './vendor/chart.umd.min.js',
  './icons/apple-touch-icon.png', './icons/icon-192.png', './icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return; // APIs & Karten immer live
  // Netzwerk zuerst (für Updates), bei Offline aus dem Cache
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        const copy = res.clone();
        caches.open(VERSION).then((c) => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request))
  );
});
