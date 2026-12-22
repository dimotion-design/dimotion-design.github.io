// Ускорение повторных заходов.
// Страница, стили и код: всегда из сети (обновления видны сразу), из кэша только без интернета.
// Картинки, шрифты, иконки: сразу из кэша, параллельно тихо обновляются.
// Видео, музыка, PDF и брифы идут напрямую (крупные и потоковые).
const V = "dimotion-v1";
self.addEventListener("install", e => { self.skipWaiting(); e.waitUntil(caches.open(V).then(c => c.addAll(["./", "index.html", "style.css", "app.js", "works.js"])).catch(() => {})); });
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== "GET" || u.origin !== location.origin || r.headers.has("range") || /\.(mp4|m4a|pdf|docx)$/i.test(u.pathname)) return;
  const fresh = r.mode === "navigate" || /\.(html|js|css)$/i.test(u.pathname) || u.pathname.endsWith("/");
  if (fresh) {
    e.respondWith(fetch(r).then(res => { if (res.ok) { const c = res.clone(); caches.open(V).then(x => x.put(r, c)); } return res; })
      .catch(() => caches.match(r).then(m => m || caches.match("index.html"))));
    return;
  }
  e.respondWith(caches.open(V).then(async c => {
    const hit = await c.match(r);
    const net = fetch(r).then(res => { if (res.ok && res.type === "basic") c.put(r, res.clone()); return res; }).catch(() => hit);
    if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
    return net;
  }));
});
