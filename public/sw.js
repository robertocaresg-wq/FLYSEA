const cacheName = "flysea-shell-2.8";
const shell = [
  "./",
  "index.html",
  "mar.html",
  "mosca.html",
  "perfil.html",
  "perfil.js",
  "inicio.js",
  "config.js",
  "cuenta.js",
  "supabase.js",
  "591.supabase.js",
  "astro.js",
  "actividad.js",
  "marine.js",
  "capture.js",
  "app.js",
  "charts.js",
  "mobile.css",
  "capture.css",
  "leaflet/leaflet.js",
  "leaflet/leaflet.css",
  "aguas.json",
  "mar.jpg",
  "mosca.jpg",
  "manifest.webmanifest",
  ...Array.from({ length: 8 }, (_, i) => "land-" + i + ".jpg"),
];
const paths = new Set(
  shell.map((s) => new URL(s, self.location.href).pathname),
);
self.addEventListener("install", (e) =>
  e.waitUntil(
    (async () => {
      const cache = await caches.open(cacheName);
      await cache.addAll(shell.map((s) => new Request(s, { cache: "reload" })));
      await self.skipWaiting();
    })(),
  ),
);
self.addEventListener("activate", (e) =>
  e.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key.startsWith("flysea") && key !== cacheName)
          await caches.delete(key);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (
    e.request.method !== "GET" ||
    url.origin !== location.origin ||
    !paths.has(url.pathname)
  )
    return;
  e.respondWith(
    fetch(e.request, { cache: "no-cache" }).catch(() =>
      caches.match(url.pathname),
    ),
  );
});
