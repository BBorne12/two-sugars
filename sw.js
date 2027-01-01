// Lets the app open without a signal. Always prefers the newest version when online.
const CACHE = 'two-sugars-10';
const FILES = ['./', 'css/style.css', 'js/app.js', 'js/art.js', 'js/book.js', 'js/cloud.js', 'js/config.js', 'js/ideas.js', 'js/map.js', 'js/overture.js', 'js/places.js', 'js/scratch.js', 'js/sides.js', 'js/store.js', 'js/sync.js', 'manifest.webmanifest', 'icons/icon.svg'];
const FONTS = /^https:\/\/fonts\.(googleapis|gstatic)\.com\//;

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('two-sugars-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const { request } = e;
  const ours = request.url.startsWith(self.registration.scope);
  if (request.method !== 'GET' || !(ours || FONTS.test(request.url))) return;
  const fresh = async () => {
    const res = await fetch(request, ours ? { cache: 'no-cache' } : {}); // never mix files from two versions
    if (res.ok || res.type === 'opaque') {
      const copy = res.clone();
      e.waitUntil(caches.open(CACHE).then((c) => c.put(request, copy)));
    }
    return res;
  };
  e.respondWith(
    ours
      ? fresh().catch(async () => (await caches.match(request)) || (request.mode === 'navigate' && (await caches.match('./'))) || Response.error())
      : caches.match(request).then((hit) => hit || fresh()),
  );
});
