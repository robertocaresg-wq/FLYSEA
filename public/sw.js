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
// version 2.3.1
