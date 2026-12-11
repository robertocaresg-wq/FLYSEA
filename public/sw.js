self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) =>
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys())
        if (k.startsWith("flysea")) await caches.delete(k);
      await self.clients.claim();
    })(),
  ),
);
// version 2.5

// Al volver a abrir la PWA, revalidar el HTML sin tocar los datos del usuario.
self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (
    request.mode === "navigate" &&
    new URL(request.url).origin === self.location.origin
  ) {
    event.respondWith(fetch(request, { cache: "no-cache" }));
  }
});
