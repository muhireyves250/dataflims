// Saves files whose content never changes under the same name, so an installed app opens faster.
// Pages and /api are left to the network, so accounts, payments and new movies are always current.
const CACHE = 'timebox-files-v1';

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name !== CACHE).map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  const saved = url.pathname.startsWith('/assets/') || url.pathname.startsWith('/fonts/') || url.pathname.startsWith('/uploads/');
  if (event.request.method !== 'GET' || url.origin !== self.location.origin || !saved) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(event.request);
    if (hit) return hit;
    const response = await fetch(event.request);
    // Saved on the side: a full disk or a cut-off download must never stop the page from getting its file.
    if (response.ok) event.waitUntil(cache.put(event.request, response.clone()).catch(() => {}));
    return response;
  })());
});
