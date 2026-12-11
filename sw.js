// Service worker: cangkang aplikasi tersedia offline; data pasar/berita selalu langsung dari jaringan.
const V = 'll-v9';
const SHELL = ['./', 'index.html', 'styles.css', 'js/core.js', 'js/views-research.js', 'js/views-tools.js', 'js/views-content.js', 'js/views-markets.js', 'js/main.js', 'icon.svg', 'manifest.webmanifest'];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(V).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/.netlify/') || u.pathname.startsWith('/api/') || /^\/(catatan|analisis|topik|sitemap\.xml|robots\.txt)/.test(u.pathname)) return;
  e.respondWith(
    fetch(r).then((res) => {
      if (res.ok) { const cp = res.clone(); caches.open(V).then((c) => c.put(r, cp)); }
      return res;
    }).catch(() => caches.match(r).then((m) => m || caches.match('./')))
  );
});
