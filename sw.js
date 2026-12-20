// Merkt sich die App-Dateien, damit alles ohne Internet läuft.
// WICHTIG: Bei jeder Änderung an Dateien in app/ die Zahl bei VERSION erhöhen.
const VERSION = 'haushaltsbuch-v4';
const DATEIEN = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './manifest.webmanifest',
  './icons/icon.svg',
  './icons/icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

self.addEventListener('install', (ev) => {
  ev.waitUntil(caches.open(VERSION).then((c) => c.addAll(DATEIEN)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (ev) => {
  ev.waitUntil(
    caches.keys()
      .then((namen) => Promise.all(namen.filter((n) => n !== VERSION).map((n) => caches.delete(n))))
      .then(() => self.clients.claim())
  );
});

// Erst aus dem Speicher antworten (schnell, geht offline), im Hintergrund auffrischen.
self.addEventListener('fetch', (ev) => {
  const anfrage = ev.request;
  if (anfrage.method !== 'GET' || new URL(anfrage.url).origin !== self.location.origin) return;
  ev.respondWith(
    caches.open(VERSION).then((cache) =>
      cache.match(anfrage, { ignoreSearch: true }).then((treffer) => {
        const frisch = fetch(anfrage)
          .then((antwort) => {
            if (antwort && antwort.ok) cache.put(anfrage, antwort.clone());
            return antwort;
          })
          .catch(() => treffer);
        return treffer || frisch;
      })
    )
  );
});
