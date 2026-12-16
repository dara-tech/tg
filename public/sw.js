const CACHE_NAME = 'telegram-web-v10';

const PRECACHE_META = ['/manifest.json', '/icons/splash-dark.png', '/icons/icon-192.png'];

const HTML_HEADERS = { 'Content-Type': 'text/html; charset=utf-8' };

// Pull the current shell and its hashed /assets/* bundles into the cache at
// install time so the very next launch is fully self-contained/offline-safe.
async function precacheShell(cache) {
  try {
    const htmlRes = await fetch(new Request('/index.html', { cache: 'reload' }));
    if (htmlRes && htmlRes.ok) {
      const html = await htmlRes.text();
      await cache.put('/index.html', new Response(html, { status: 200, headers: HTML_HEADERS }));
      await cache.put('/', new Response(html, { status: 200, headers: HTML_HEADERS }));
      const assetUrls = new Set(html.match(/\/assets\/[A-Za-z0-9._-]+/g) || []);
      await Promise.allSettled(
        [...assetUrls].map(async (url) => {
          try {
            const res = await fetch(new Request(url, { cache: 'reload' }));
            if (res && res.status === 200) await cache.put(url, res);
          } catch {}
        })
      );
    }
  } catch (err) {
    console.warn('[SW] Shell precache error (non-fatal):', err);
  }
  await Promise.allSettled(
    PRECACHE_META.map(async (url) => {
      try {
        const res = await fetch(new Request(url, { cache: 'reload' }));
        if (res && res.status === 200) await cache.put(url, res);
      } catch {}
    })
  );
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => precacheShell(cache)).catch((err) => {
      console.warn('[SW] Precache error (non-fatal):', err);
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  // Skip API routes and Cloudflare AI endpoints
  if (url.pathname.startsWith('/api/')) return;

  // Navigation requests (opening PWA, reloading): Stale-While-Revalidate for instantaneous 0ms startup
  if (event.request.mode === 'navigate') {
    const networkUpdate = fetch(event.request)
      .then(async (response) => {
        if (response && response.status === 200) {
          try {
            const html = await response.clone().text();
            const cache = await caches.open(CACHE_NAME);
            await cache.put('/index.html', new Response(html, { status: 200, headers: HTML_HEADERS }));
            await cache.put(event.request, new Response(html, { status: 200, headers: HTML_HEADERS }));
          } catch {}
        }
        return response;
      })
      .catch(() => null);
    event.waitUntil(networkUpdate.then(() => {}, () => {}));

    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        const cached =
          (await cache.match(event.request).catch(() => null)) ||
          (await cache.match('/index.html').catch(() => null)) ||
          (await cache.match('/').catch(() => null));
        if (cached) return cached;
        const networkResponse = await networkUpdate;
        return (
          networkResponse ||
          (await cache.match('/index.html')) ||
          (await cache.match('/'))
        );
      })()
    );
    return;
  }

  // Static assets: Cache-first with network fallback
  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((response) => {
        if (
          response &&
          response.status === 200 &&
          (url.pathname.startsWith('/assets/') ||
            url.pathname.startsWith('/icons/') ||
            url.pathname.startsWith('/mediapipe/') ||
            url.pathname.startsWith('/models/') ||
            url.pathname.endsWith('.woff2'))
        ) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone)).catch(() => {});
        }
        return response;
      });
    })
  );
});
