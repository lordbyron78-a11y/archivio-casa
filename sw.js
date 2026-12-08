const V = 'archivio-v7';
const FILES = ['./', 'index.html', 'app.js', 'style.css', 'qrcode.js', 'zxing.js', 'manifest.webmanifest', 'icon.svg', 'icon-maskable.svg'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // prima la rete (aggiornamenti subito), cache se offline
  e.respondWith(fetch(e.request,{cache:'no-cache'}).then(r => {
    const copy = r.clone(); caches.open(V).then(c => c.put(e.request, copy)); return r;
  }).catch(() => caches.match(e.request).then(r => r || caches.match('index.html'))));
});
