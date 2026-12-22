const cacheName = "hp-lab-static-v1";
self.addEventListener("install", (event) =>
  event.waitUntil(
    caches
      .open(cacheName)
      .then((c) =>
        c.addAll([
          "/lab/",
          "/lab/health-provida-logo.png",
          "/lab/health-provida-icon.png",
          "/lab/lab-scientist.png",
          "/lab/sample-rack.png",
        ]),
      )
      .then(() => self.skipWaiting()),
  ),
);
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (event) => {
  const req = event.request,
    u = new URL(req.url);
  if (
    req.method !== "GET" ||
    u.origin !== self.location.origin ||
    !u.pathname.startsWith("/lab/") ||
    u.search ||
    req.headers.has("authorization")
  )
    return;
  if (req.mode === "navigate") {
    event.respondWith(fetch(req).catch(() => caches.match("/lab/")));
    return;
  }
  if (!/^\/lab\/(assets\/[\w.-]+\.(js|css|woff2)|[\w-]+\.png)$/.test(u.pathname)) return;
  event.respondWith(
    caches.open(cacheName).then(async (c) => {
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok && !res.headers.get("cache-control")?.includes("no-store"))
        await c.put(req, res.clone());
      return res;
    }),
  );
});
