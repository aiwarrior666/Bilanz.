const C = 'bilanz-v24';
/* Neue Version: frisch vom Server holen, nicht aus dem Zwischenspeicher des Browsers, sonst käme kurz nach einem Besuch noch die alte Seite in den neuen Cache */
self.addEventListener('install', e => {
  e.waitUntil(caches.open(C).then(c => c.addAll(['./', 'index.html', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png'].map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('bilanz-') && k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
/* zuerst aus dem Speicher, im Hintergrund aktualisieren: läuft komplett offline */
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const nav = e.request.mode === 'navigate';
  e.respondWith(caches.match(e.request, { ignoreSearch: nav }).then(hit => {
    const net = fetch(e.request).then(r => {
      if (r && r.ok && !new URL(e.request.url).search) { const cp = r.clone(); caches.open(C).then(c => c.put(e.request, cp)); }
      return r;
    }).catch(() => hit);
    return hit || net;
  }));
});
