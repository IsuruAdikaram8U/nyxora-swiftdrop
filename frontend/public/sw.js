/**
 * SwiftDrop Courier Progressive Web App (PWA) Service Worker
 * Handles offline caching and network resiliency for mobile couriers.
 */

// Bump this when the app shell/cache strategy changes so installed clients
// discard stale page responses after the next service-worker update.
const CACHE_NAME = 'swiftdrop-courier-v2';

const STATIC_ASSETS = [
  '/',
  '/manifest.json',
  '/courier/runsheet',
  '/favicon.ico',
];

// Install Event: Pre-cache essential app shell assets
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      console.log('[PWA ServiceWorker] Pre-caching offline app shell');
      return cache.addAll(STATIC_ASSETS).catch((err) => {
        console.warn('[PWA ServiceWorker] Non-fatal pre-cache warning:', err);
      });
    })
  );
  self.skipWaiting();
});

// Activate Event: Clean up outdated caches
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keyList) => {
      return Promise.all(
        keyList.map((key) => {
          if (key !== CACHE_NAME) {
            console.log('[PWA ServiceWorker] Removing old cache:', key);
            return caches.delete(key);
          }
        })
      );
    })
  );
  self.clients.claim();
});

// Fetch Event: Network-first for API requests and app pages. This keeps the
// online UI on the current Next.js build while retaining offline fallbacks.
self.addEventListener('fetch', (event) => {
  const requestUrl = new URL(event.request.url);

  // Bypass non-GET requests (PATCH/POST/DELETE must always reach server)
  if (event.request.method !== 'GET') {
    return;
  }

  // Service workers can observe requests initiated by browser extensions. Cache
  // only same-origin HTTP(S) requests handled by this application.
  if (
    (requestUrl.protocol !== 'http:' && requestUrl.protocol !== 'https:') ||
    requestUrl.origin !== self.location.origin
  ) {
    return;
  }

  // Never cache Next.js development assets or webpack HMR requests.
  if (requestUrl.pathname.startsWith('/_next/') || requestUrl.pathname === '/sw.js') {
    return;
  }

  // Network-First for API requests to ensure fresh parcel data
  if (requestUrl.pathname.startsWith('/api/')) {
    event.respondWith(
      fetch(event.request).catch(() => {
        return caches.match(event.request);
      })
    );
    return;
  }

  // Network-first for app pages and static resources. The previous
  // stale-while-revalidate strategy could keep an old page shell visible after
  // a deployment, even though the server had already been rebuilt.
  event.respondWith(
    fetch(event.request).then((networkResponse) => {
      if (networkResponse && networkResponse.ok && networkResponse.type === 'basic') {
        const responseToCache = networkResponse.clone();
        event.waitUntil(
          caches.open(CACHE_NAME).then((cache) => {
            return cache.put(event.request, responseToCache);
          }).catch((err) => {
            console.warn('[PWA ServiceWorker] Failed to cache response:', err);
          })
        );
      }
      return networkResponse;
    }).catch(() => {
      return caches.match(event.request);
    })
  );
});

