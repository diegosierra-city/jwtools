const BASE_PATH = '/jw-tools/';
const CACHE_NAME = 'jw-tools-v0.5.2';
const CORE = [
  '/jw-tools/',
  '/jw-tools/index.html',
  '/jw-tools/calendario.html',
  '/jw-tools/revisitas.html',
  '/jw-tools/estudios.html',
  '/jw-tools/mapa.html',
  '/jw-tools/notas.html',
  '/jw-tools/manifest.webmanifest',
  '/jw-tools/icon.svg',
  '/jw-tools/icon-192.png',
  '/jw-tools/icon-512.png',
  '/jw-tools/maskable-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    const assetUrls = new Set();

    const htmlRoutes = CORE.filter((route) => route === BASE_PATH || route.endsWith('.html'));
    await Promise.all(htmlRoutes.map(async (route) => {
      try {
        const response = await fetch(route);
        if (!response.ok) return;
        await cache.put(route, response.clone());
        const html = await response.text();
        for (const match of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
          const url = new URL(match[1], self.location.origin);
          if (url.origin === self.location.origin && (url.pathname.startsWith('/jw-tools/_app/') || /\.(css|js|woff2?)$/.test(url.pathname))) {
            assetUrls.add(url.href);
          }
        }
      } catch {
        // A route can be added to the cache after the first controlled visit.
      }
    }));

    const fontUrls = new Set();
    await Promise.allSettled(Array.from(assetUrls, async (url) => {
      const response = await fetch(url);
      if (!response.ok) return;
      await cache.put(url, response.clone());
      if (!new URL(url).pathname.endsWith('.css')) return;
      const css = await response.text();
      for (const match of css.matchAll(/url\(["']?([^"')]+)["']?\)/g)) {
        const asset = new URL(match[1], url);
        if (asset.origin === self.location.origin && /\.(woff2?|ttf|otf)$/.test(asset.pathname)) fontUrls.add(asset.href);
      }
    }));
    await Promise.allSettled(Array.from(fontUrls, async (url) => {
      const response = await fetch(url);
      if (response.ok) await cache.put(url, response);
    }));
    await Promise.allSettled(CORE.filter((url) => !htmlRoutes.includes(url)).map(async (url) => {
      const response = await fetch(url);
      if (response.ok) await cache.put(url, response);
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith('jw-tools-') && key !== CACHE_NAME).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(BASE_PATH)) return;

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response.ok) {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(request, response.clone());
        }
        return response;
      } catch {
        const routePath = url.pathname === BASE_PATH || url.pathname === '/jw-tools'
          ? '/jw-tools/index.html'
          : `${url.pathname.replace(/\/$/, '')}.html`;
        return (await caches.match(request)) || (await caches.match(routePath)) || (await caches.match('/jw-tools/index.html')) || Response.error();
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cached = await caches.match(request);
    if (cached) return cached;
    const response = await fetch(request);
    if (response.ok && (url.pathname.startsWith('/jw-tools/_app/') || CORE.includes(url.pathname))) {
      const cache = await caches.open(CACHE_NAME);
      await cache.put(request, response.clone());
    }
    return response;
  })());
});
