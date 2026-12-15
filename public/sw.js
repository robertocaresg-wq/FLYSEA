const cacheName = "flysea-shell-3.4-70";
const shell = ["private.js","private.css","notices.mjs",
  "pdfjs/pdf.min.mjs","pdfjs/pdf.worker.min.mjs","revision.css","revision.mjs","licencias.mjs","alertas.mjs","exifr.js","fuentes-oficiales.json","catalogo-especies-borrador.json","flysea-icon-v8-180.png","flysea-icon-v8-192.png","flysea-icon-v8-512.png",
  "./",
  "index.html",
  "mar.html",
  "mosca.html",
  "perfil.html",
  "perfil.js","drive.js","distribucion.js","FLYSEA-QR.png",
  "inicio.js","visitas.js",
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
        if (key.startsWith("flysea-shell-") && key !== cacheName)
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
    url.searchParams.get("check") === "version" ||
    !paths.has(url.pathname)
  )
    return;
  // Only public static assets of this release. HTML and auth stay network-first.
  if(url.search==='?v=3.4.24' && !url.pathname.endsWith('/revision.mjs') && /[.](m?js|css)$/.test(url.pathname)){
    e.respondWith(caches.open(cacheName).then(async cache=>
      (await cache.match(url.pathname)) || fetch(e.request)));
    return;
  }
  e.respondWith(
    fetch(e.request, { cache: "no-cache" }).then(response => {
      if (!response.ok) throw new Error("Recurso no disponible");
      return response;
    }).catch(async () => {
      const cache = await caches.open(cacheName);
      return (await cache.match(url.pathname)) || Response.error();
    }),
  );
});

// Una página restaurada puede seguir mostrando recursos de la versión anterior.
self.addEventListener("message", event => {
  if (event.data === "flysea-version")
    event.source?.postMessage({type:"flysea-version",cacheName});
});

// The push is intentionally empty. Details require an authenticated admin session.
self.addEventListener("push",event=>{
  event.waitUntil(self.registration.showNotification("FLYSEA",{
    body:"Nueva solicitud de acceso. Toca para revisar.",
    icon:"./flysea-icon-v8-192.png",tag:"flysea-access",renotify:true
  }));
});
self.addEventListener("notificationclick",event=>{
 if(event.notification.tag!=="flysea-access")return;
 event.notification.close();
 event.waitUntil(self.clients.openWindow(new URL("./admin.html?pendientes=1",self.location.href).href));
});
