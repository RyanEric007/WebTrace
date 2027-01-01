self.oninstall = (e) =>
  e.waitUntil(caches.open(cacheName).then((c) => c.addAll(files)));
self.onactivate = (e) =>
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys())
        if (k.startsWith("wt3-") && k !== cacheName) await caches.delete(k);
      await clients.claim();
    })(),
  );
self.onfetch = (e) => {
  const u = new URL(e.request.url);
  if (u.origin !== location.origin || e.request.method !== "GET") return;
  const path = u.pathname.endsWith("/")
    ? u.pathname + "index.html"
    : u.pathname;
  e.respondWith(
    caches
      .open(cacheName)
      .then(async (c) => (await c.match(path)) || fetch(e.request)),
  );
};
