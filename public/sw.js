const cacheName = "flysea-shell-3.4-173";
const shell = ["celebraciones.js","navidad-trineo.webp","sanidad.js","instalar.html","private.js?v=app-5","chat-notify.js","support.js","revista.js?v=1","private.js","private.css","notices.mjs","geophysical-notice.js",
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
// Refresh the cached fishing entry with the compact weather header.
const initial = ["celebraciones.js?v=3","navidad-trineo.webp?v=1","sanidad.js?v=1","instalar.html","private.js?v=app-5","flysea-icon-v8-180.png","tiempo.mjs?v=11","revista.js?v=1","./","index.html","mar.html","mosca.html","perfil.html","geophysical-notice.js?v=9",
 "private.js?v=rapido-2","private.js?v=entrada151","distribucion.js?v=dom151","private.css?v=3.4.24","config.js","supabase.js","591.supabase.js","cuenta.js?v=3.4.24",
 "distribucion.js?v=icon9","mobile.css?v=2.9-rc1","mobile.css?v=rc4-36","revision.css?v=3.4.24",
 "revision.mjs?v=3.4.155","revision.mjs?v=3.4.173","chat-notify.js?v=6","licencias.mjs","alertas.mjs","notices.mjs?v=3","support.js?v=8","inicio.js?v=34","drive.js?v=41","capture.js?v=ley-43", "app.js?v=entrada-75","manifest.webmanifest","flysea-icon-v8-192.png","flysea-icon-v8-512.png"];
const paths = new Set(
  shell.map((s) => new URL(s, self.location.href).pathname),
);

const maintenanceKey=new URL("__flysea_cache_maintenance__",self.location.href).href;
const pinned=new Set(initial.map(x=>new URL(x,self.location.href).href));
let maintenanceRunning=null,lastMaintenance=0;
async function cleanShell(force=false){
 if(maintenanceRunning)return maintenanceRunning;
 if(!force&&Date.now()-lastMaintenance<86400000)return;
 maintenanceRunning=(async()=>{
  const cache=await caches.open(cacheName);
  if(!force){const marker=await cache.match(maintenanceKey);const timestamp=Number(await marker?.text());if(timestamp>0&&Date.now()-timestamp<86400000){lastMaintenance=timestamp;return}}
  for(const key of await caches.keys())if(key.startsWith("flysea-shell-")&&key!==cacheName)await caches.delete(key);
  const groups=new Map();
  for(const req of await cache.keys()){
   if(req.url===maintenanceKey||pinned.has(req.url))continue;
   const url=new URL(req.url);
   if(url.origin!==location.origin||!paths.has(url.pathname)){await cache.delete(req);continue}
   if(!groups.has(url.pathname))groups.set(url.pathname,[]);
   groups.get(url.pathname).push(req);
  }
  // Keep the two most recently inserted variants; never remove the current startup shell.
  for(const group of groups.values())for(const req of group.slice(0,Math.max(0,group.length-2)))await cache.delete(req);
  lastMaintenance=Date.now();await cache.put(maintenanceKey,new Response(String(lastMaintenance)));
 })().catch(()=>{}).finally(()=>{maintenanceRunning=null});
 return maintenanceRunning;
}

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
      await cleanShell(true);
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
  e.waitUntil(cleanShell());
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
  if (event.data === "flysea-version"){
    event.source?.postMessage({type:"flysea-version",cacheName});event.waitUntil(cleanShell());
  }
});

// Actualiza el contador propio de la app; nunca almacena textos del chat.
// Serializar los dos contadores incluso si el navegador reinicia el worker.
let badgeQueue=Promise.resolve();
function combinedBadge(kind,count){
 badgeQueue=badgeQueue.catch(()=>{}).then(async()=>{
  const cache=await caches.open("flysea-revista-badge");
  const key=new URL("./__revista_counts",self.location.href).href;
  const previous=await cache.match(key);
  const counts=previous?await previous.json():{chat:0,revista:0};
  counts[kind]=Math.max(0,Math.min(9999,Math.floor(count)));
  await cache.put(key,new Response(JSON.stringify(counts)));
  const total=counts.chat+counts.revista;
  if(total)await self.navigator.setAppBadge?.(total);
  else await self.navigator.clearAppBadge?.();
 }).catch(()=>{});
 return badgeQueue;
}
self.addEventListener("message",event=>{
 const m=event.data;
 if(m?.type!=="revista-badge"||!Number.isFinite(m.count))return;
 event.waitUntil((async()=>{
  await combinedBadge("revista",m.count);
  if(m.opened)for(const n of await self.registration.getNotifications({tag:"flysea-revista:"+m.opened}))n.close();
 })());
});
async function magazinePush({volume,count}){
 if(!Number.isInteger(volume)||volume<2||volume>999999||!Number.isFinite(count))return;
 const body="Nueva edición de Revista FLYSEA disponible. Descubre nuestro volumen "+String(volume).padStart(3,"0");
 await self.registration.showNotification("FLYSEA",{body,icon:"./flysea-icon-v8-192.png",tag:"flysea-revista:"+volume,renotify:false});
 await combinedBadge("revista",count);
 for(const c of await self.clients.matchAll({type:"window"}))c.postMessage({kind:"revista"});
}
async function applyChatBadge(count,clearNotices=false){
 if(!Number.isFinite(count))return;
 const total=Math.max(0,Math.min(9999,Math.floor(count)));
 await combinedBadge("chat",total);
 if(total===0&&clearNotices){try{for(const n of await self.registration.getNotifications())if(n.tag==="flysea-chat"||n.tag.startsWith("flysea-chat:"))n.close()}catch{}}
}
self.addEventListener("message",event=>{
 if(event.data?.type==="flysea-chat-badge"&&Number.isFinite(event.data.count))event.waitUntil(applyChatBadge(event.data.count,true));
});
// Las solicitudes de ingreso mantienen su canal original.
self.addEventListener("push",event=>{
 let data={};try{data=event.data?.json()||{}}catch{}
 if(data.kind==="geophysical"&&data.coast===true){
  if(!Number.isFinite(data.time)||Math.abs(Date.now()-data.time)>15*60000)return;
  event.waitUntil(self.registration.showNotification("FLYSEA · Alerta sanitaria en Chile",{body:"Actualización de sectores con restricciones sanitarias. Revisa las playas y las indicaciones para pescar.",icon:"./flysea-icon-v8-192.png",tag:"flysea-sanitaria",renotify:true}));return;
 }
 if(data.kind==="drive-admin"){
  const body={auth:"Google requiere renovar la autorización. Toca para revisar el respaldo central.",connection:"No se pudo comprobar la conexión con Drive. Se reintentará automáticamente.",copy:"Hay una copia sin verificar. Toca para revisar los respaldos."}[data.issue];
  if(typeof body==="string")event.waitUntil(self.registration.showNotification("FLYSEA · Respaldo en Drive",{body,tag:"flysea-drive-admin",icon:"./flysea-icon-v8-192.png",renotify:true}));return;
 }
 if(data.kind==="weather"||data.kind==="pacific"){
  if(!Number.isFinite(data.time)||Math.abs(Date.now()-data.time)>12*60000||!Array.isArray(data.items)||!data.items.length)return;
  const pacific=data.kind==="pacific";
  const body=pacific?"El PTWC prevé posible amenaza para costas de Chile. Revisa las instrucciones de SHOA y SENAPRED.":"Posibles riesgos en tu última zona durante las próximas 12 h · "+data.items.join(", ")+" · Open-Meteo";
  event.waitUntil(self.registration.showNotification(pacific?"FLYSEA · Boletín de tsunami del Pacífico":"FLYSEA · Aviso meteorológico",{body,tag:"flysea-event:"+data.kind,renotify:true,icon:"./flysea-icon-v8-192.png"}));return;
 }
 if(data.kind==="revista"){event.waitUntil(magazinePush(data));return}
 if(data.kind==="geophysical"){
  const mag=Number(data.mag),km=Number(data.km),ts=Date.parse(data.occurred);
  if(typeof data.id!=="string"||!/^[A-Za-z0-9_-]{1,100}$/.test(data.id)||!Number.isFinite(mag)||mag<4.5||mag>10||!Number.isFinite(km)||km<0||km>200||!Number.isFinite(ts)||Date.now()-ts>3600000||ts>Date.now()+120000)return;
  event.waitUntil(self.registration.showNotification("FLYSEA · Aviso sísmico",{body:"USGS: sismo M "+mag.toFixed(1).replace(".",",")+" a unos "+Math.round(km)+" km de tu última zona. Consulta información oficial.",icon:"./flysea-icon-v8-192.png",tag:"flysea-event:"+data.id,renotify:false,data:{url:"./index.html"}}));return;
 }
 const chat=data.kind==="chat",test=chat&&data.test===true;
 const id=typeof data.id==="string"&&/^[a-f0-9-]{36}$/i.test(data.id)?data.id:"";
 const tag=chat?(test?"flysea-chat-test":id?"flysea-chat:"+id:"flysea-chat"):"flysea-access:"+crypto.randomUUID();
 const options=chat?{body:test?"Prueba de notificación de mensajes.":"Tienes un mensaje nuevo. Abre FLYSEA para leerlo.",icon:"./flysea-icon-v8-192.png",tag,renotify:true,data:{url:"./comunidad.html"}}:{body:"Nueva solicitud de acceso. Toca para revisar.",icon:"./flysea-icon-v8-192.png",tag,data:{url:"./admin.html?pendientes=1"}};
 if(!chat){
  event.waitUntil((async()=>{
   try{await self.registration.showNotification("FLYSEA",options)}
   catch{await self.registration.showNotification("FLYSEA",{body:options.body,tag})}
  })());
  return;
 }
 event.waitUntil(Promise.all([
 self.registration.showNotification("FLYSEA",options).then(()=>chat&&Number.isFinite(data.count)?applyChatBadge(data.count):undefined),
 self.clients.matchAll({type:"window",includeUncontrolled:true}).then(clients=>{if(chat)clients.forEach(c=>c.postMessage({kind:"chat"}))})
 ]));
});
self.addEventListener("notificationclick",event=>{
 const tag=event.notification.tag;
 if(tag==="flysea-sanitaria"){
  event.notification.close();event.waitUntil(self.clients.openWindow(new URL("./index.html#sanitaria",self.location.href).href));return;
 }
 if(tag==="flysea-drive-admin"){
  event.notification.close();
  event.waitUntil(self.clients.openWindow(new URL("./admin.html#respaldo",self.location.href).href));return;
 }
 if(/^flysea-revista:[0-9]{1,6}$/.test(tag)){
  event.notification.close();
  const url=new URL("./index.html",self.location.href);
  url.searchParams.set("revista",tag.split(":")[1]);
  event.waitUntil(self.clients.openWindow(url.href));return;
 }
 if(tag==="flysea-event:pacific"){event.notification.close();event.waitUntil(self.clients.openWindow("https://senapred.cl/alertas/"));return}
 if(tag.startsWith("flysea-event:")){
  event.notification.close();const url=new URL("./index.html",self.location.href).href;
  event.waitUntil((async()=>{const clients=await self.clients.matchAll({type:"window",includeUncontrolled:true});const existing=clients.find(c=>c.url===url||c.url===new URL("./",self.location.href).href);if(existing)return existing.focus();return self.clients.openWindow(url)})());return;
 }
 const chat=tag==="flysea-chat"||tag==="flysea-chat-test"||tag.startsWith("flysea-chat:");
 if(tag!=="flysea-access"&&!tag.startsWith("flysea-access:")&&!chat)return;
 event.notification.close();
 const url=new URL(chat?"./comunidad.html":"./admin.html?pendientes=1",self.location.href).href;
 event.waitUntil((async()=>{const clients=await self.clients.matchAll({type:"window",includeUncontrolled:true});const existing=clients.find(c=>c.url===url);if(existing)return existing.focus();return self.clients.openWindow(url)})());
});
