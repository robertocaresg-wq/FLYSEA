const cacheName = "flysea-shell-3.4-112";
const shell = ["private.js","private.css","notices.mjs",
  "pdfjs/pdf.min.mjs","pdfjs/pdf.worker.min.mjs","revision.css","revision.mjs","licencias.mjs","alertas.mjs","exifr.js","fuentes-oficiales.json","catalogo-especies-borrador.json","flysea-icon-v8-180.png","flysea-icon-v8-192.png","flysea-icon-v8-512.png",
  "./",
  "index.html",
  "mar.html",
  "mosca.html",
  "perfil.html",
  "ayuda.html","ayuda.js",
  "perfil.js","drive.js","distribucion.js","FLYSEA-QR.png",
  "inicio.js","visitas.js",
  "config.js",
  "cuenta.js",
  "supabase.js",
  "591.supabase.js",
  "astro.js","tiempo.mjs",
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
// Only the startup shell is prefetched; larger tools are cached the first time they are used.
const initial = ["./","index.html","mar.html","mosca.html","perfil.html",
 "private.js?v=rapido-1","private.css?v=3.4.24","config.js","supabase.js","591.supabase.js","cuenta.js?v=3.4.24",
 "distribucion.js","mobile.css?v=2.9-rc1","mobile.css?v=rc4-36","revision.css?v=3.4.24",
 "revision.mjs?v=3.4.49","licencias.mjs","alertas.mjs","notices.mjs","inicio.js?v=34","drive.js?v=38","capture.js?v=ley-43","app.js?v=entrada-71","actividad.js?v=dial-102","manifest.webmanifest","flysea-icon-v8-192.png","flysea-icon-v8-512.png"];
const paths = new Set(
  shell.map((s) => new URL(s, self.location.href).pathname),
);
self.addEventListener("install", (e) =>
  e.waitUntil(
    (async () => {
      const cache = await caches.open(cacheName);
      await cache.addAll(initial.map((s) => new Request(s, { cache: "reload" })));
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
  // Only explicitly allowlisted public assets are cached; session verification is always online.
  const navigation=e.request.mode==="navigate" || /[.]html$/.test(url.pathname) || url.pathname.endsWith("/") || url.pathname.endsWith("/config.js");
  e.respondWith((async()=>{
    const cache=await caches.open(cacheName);
    if(!navigation){const saved=await cache.match(e.request);if(saved)return saved;}
    try{
      const response=await fetch(e.request,{cache:"no-cache"});
      if(!response.ok)throw Error("Recurso no disponible");
      try{e.waitUntil(cache.put(e.request,response.clone()).catch(()=>{}));}catch{}
      return response;
    }catch{
      // HTML remains network-first; never substitute one versioned script for another.
      return (await cache.match(e.request)) || (navigation ? await cache.match(url.pathname) : undefined) || Response.error();
    }
  })());
});

// Una página restaurada puede seguir mostrando recursos de la versión anterior.
self.addEventListener("message", event => {
  if (event.data === "flysea-version")
    event.source?.postMessage({type:"flysea-version",cacheName});
});

// El contenido de las conversaciones nunca se incluye en el aviso.
self.addEventListener("push",event=>{
 let chat=false;try{chat=event.data?.json()?.kind==="chat"}catch{}
 const options=chat?{body:"Tienes un mensaje nuevo. Abre FLYSEA para leerlo.",icon:"./flysea-icon-v8-192.png",tag:"flysea-chat",renotify:true,data:{url:"./comunidad.html"}}:{body:"Nueva solicitud de acceso. Toca para revisar.",icon:"./flysea-icon-v8-192.png",tag:"flysea-access",renotify:true,data:{url:"./admin.html?pendientes=1"}};
 event.waitUntil(Promise.all([self.registration.showNotification("FLYSEA",options),self.clients.matchAll({type:"window",includeUncontrolled:true}).then(clients=>{if(chat)clients.forEach(c=>c.postMessage({kind:"chat"}))})]));
});
self.addEventListener("notificationclick",event=>{
 if(!["flysea-access","flysea-chat"].includes(event.notification.tag))return;
 event.notification.close();
 const url=new URL(event.notification.tag==="flysea-chat"?"./comunidad.html":"./admin.html?pendientes=1",self.location.href).href;
 event.waitUntil((async()=>{const clients=await self.clients.matchAll({type:"window",includeUncontrolled:true});const existing=clients.find(c=>c.url===url);if(existing)return existing.focus();return self.clients.openWindow(url)})());
});