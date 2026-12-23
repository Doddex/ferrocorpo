// Offline: prima la rete per i file dell'app (così gli aggiornamenti arrivano subito), poi la copia salvata.
const C = 'ferrocorpo-5', FILES = ['./', 'index.html', 'stile.css', 'three.min.js', 'corpo.js', 'motore.js', 'esercizi.js', 'anatomia.js', 'app.js', 'manifest.webmanifest', 'icona-192.png', 'icona-512.png', ...['barlow-latin-400', 'barlow-latin-500', 'barlow-latin-600', 'barlow-condensed-latin-600', 'barlow-condensed-latin-700', 'barlow-condensed-latin-800'].map((f) => 'font/' + f + '-normal.woff2')];
self.addEventListener('install', (e) => e.waitUntil(caches.open(C).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== C).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const u = new URL(e.request.url), fixed = /three\.min\.js$|\.woff2$/.test(u.pathname);
  if (u.origin !== location.origin) return;
  const net = () => fetch(e.request).then((r) => { if (r.ok) { const k = r.clone(); caches.open(C).then((c) => c.put(e.request, k)); } return r; });
  e.respondWith(fixed ? caches.match(e.request).then((r) => r || net()) : net().catch(() => caches.match(e.request, { ignoreSearch: true })));
});
