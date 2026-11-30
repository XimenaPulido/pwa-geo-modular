// sw.js - Service Worker con precaché del App Shell (solo Promesas)

const CACHE_NAME = 'geopwa-v2';

const APP_SHELL = [
  './',
  './index.html',
  './styles.css',
  './geo-helper.js', // Módulo de geolocalización precacheado
  './app.js',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((claves) => Promise.all(
        claves
          .filter((clave) => clave !== CACHE_NAME)
          .map((clave) => caches.delete(clave))
      ))
      .then(() => self.clients.claim())
  );
});

// Cache First para el App Shell; red como respaldo.
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  event.respondWith(
    caches.match(event.request)
      .then((respuestaCache) => respuestaCache || fetch(event.request))
      .catch(() => caches.match('./index.html'))
  );
});
