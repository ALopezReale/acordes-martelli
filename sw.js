// Acordes Martelli — service worker (funciona sin conexión en el escenario)
const VERSION = 'am-1.3.0';
const SHELL = ['./', 'index.html', 'css/app.css?v=1.3.0', 'js/app.js?v=1.3.0', 'js/chords.js?v=1.3.0', 'js/store.js?v=1.3.0', 'js/importer.js?v=1.3.0', 'js/share.js?v=1.3.0', 'manifest.webmanifest', 'icons/favicon.svg', 'icons/icon-192.png', 'data/db.json'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Fuentes de Google: primero caché
  if (url.host.includes('fonts.g')) {
    e.respondWith(caches.match(req).then((r) => r || fetch(req).then((res) => { const cp = res.clone(); caches.open(VERSION).then((c) => c.put(req, cp)); return res; })));
    return;
  }
  if (url.origin !== location.origin) return;
  // Todo lo propio: primero red (siempre lo último), si no hay conexión, caché
  const key = url.pathname.endsWith('/data/db.json') ? new Request(url.origin + url.pathname) : req;
  e.respondWith(
    fetch(req, { cache: 'no-cache' }).then((res) => {
      if (res.ok) { const cp = res.clone(); caches.open(VERSION).then((c) => c.put(key, cp)); }
      return res;
    }).catch(() => caches.match(key, { ignoreSearch: true }).then((r) => r || caches.match('index.html')))
  );
});
