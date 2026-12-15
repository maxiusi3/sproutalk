// Sproutalk offline-capable PWA Service Worker:
// - Network-First for HTML navigations so fresh Vercel releases load immediately when online
// - Cache-First for immutable hashed assets, storybook WebP backdrops, and PWA icons
// - Pre-caches the 4 storybook WebP backdrops for instant iPad standalone replay

const CACHE_NAME = 'sproutalk-static-v1';

const PRECACHE_URLS = [
  './',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './assets/art/town-meadow.webp',
  './assets/art/bg-lost-found.webp',
  './assets/art/bg-magic-shop.webp',
  './assets/art/bg-bakery.webp',
];

function isCacheableStaticPath(pathname) {
  return (
    pathname.includes('/assets/') ||
    pathname.includes('/icons/') ||
    pathname.endsWith('/manifest.webmanifest') ||
    pathname.endsWith('/og-cover.jpg')
  );
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.endsWith('/sw.js')) return;

  // HTML navigations: network-first with cached app-shell fallback
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            void caches.open(CACHE_NAME).then((cache) => cache.put('./', copy));
          }
          return response;
        })
        .catch(() => caches.match('./').then((cached) => cached || Response.error())),
    );
    return;
  }

  // Static JS/CSS/WebP/icons: cache-first, populate cache on miss
  if (isCacheableStaticPath(url.pathname)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response.ok) {
            const copy = response.clone();
            void caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        });
      }),
    );
  }
});
