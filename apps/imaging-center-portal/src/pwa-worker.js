// The build injects only fingerprinted bundles, public artwork and the anonymous shell.
const assets = __FILES__;
const cacheName = "hp-imaging-" + __VERSION__;
self.addEventListener("install", (event) =>
  event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll(assets))),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("hp-imaging-") && k !== cacheName)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  ),
);
self.addEventListener("message", (event) => {
  if (event.data === "activate") self.skipWaiting();
});
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (
    event.request.method !== "GET" ||
    url.origin !== self.location.origin ||
    !url.pathname.startsWith("/imaging-center/") ||
    event.request.headers.has("authorization")
  )
    return;
  const page =
    event.request.mode === "navigate" && /^\/imaging-center\/(?:[a-z-]+\/?)?$/.test(url.pathname);
  const target = page ? "/imaging-center/index.html" : url.pathname;
  if (!assets.includes(target)) return;
  event.respondWith(
    caches.open(cacheName).then(async (c) => (await c.match(target)) || fetch(event.request)),
  );
});
