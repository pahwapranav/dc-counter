/* Keeps a copy of the app on the device so it opens without internet.
   Change VERSION whenever any file changes, or devices will keep the old copy. */
const VERSION = '1.0.1';
const CACHE = 'dc-counter:' + self.registration.scope + ':' + VERSION;
const FILES = ['./', 'index.html', 'styles.css', 'build-info.js', 'core.js', 'store.js', 'app.js', 'manifest.webmanifest', 'font-display.woff2', 'font-text.woff2', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'SETUP-GUIDE.html', 'Code.gs'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('dc-counter:' + self.registration.scope + ':') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('message', e => { if (e.data === 'update') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || !u.href.startsWith(self.registration.scope)) return; // the Sheet is never cached
  e.respondWith(caches.open(CACHE).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
