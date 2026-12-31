// Network first so updates arrive when online; the saved copy when offline.
const CACHE = 'herd-v1', FILES = ['./', 'index.html', 'store.js', 'map-clean.jpg', 'oswald.woff2', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'];
addEventListener('install', e => { skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); });
addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('herd-') && n != CACHE).map(n => caches.delete(n)))).then(() => clients.claim())));
addEventListener('fetch', e => {
  if (e.request.method != 'GET' || new URL(e.request.url).origin != location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    try {
      const r = await fetch(e.request, { signal: AbortSignal.timeout(4000) });
      if (r.ok) c.put(e.request, r.clone());
      return r;
    } catch { return (await c.match(e.request, { ignoreSearch: true })) || (e.request.mode == 'navigate' ? c.match('index.html') : Response.error()); }
  })());
});
