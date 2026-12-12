const cacheName = 'kamitsubaki-live-companion-v1';
const scope = '/live-companion/';
const assets = new Set([scope+'reader.js',scope+'reader.css']);
const reader = /^\/live-companion\/(zh|ja|en|zh-hk|zh-tw)\/?$/;

self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || !(assets.has(url.pathname) || reader.test(url.pathname))) return;
  event.respondWith((async () => {
    try {
      const response = await fetch(event.request);
      if (response.ok) return response;
    } catch {
      // Network and browser offline mode both use the same cached reader.
    }
    const cache = await caches.open(cacheName);
    const cachePath = reader.test(url.pathname) && !url.pathname.endsWith('/') ? url.pathname+'/' : url.pathname;
    return await cache.match(cachePath) || Response.error();
  })());
});
