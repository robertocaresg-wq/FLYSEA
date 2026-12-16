(()=>{
"use strict";
const panel=document.querySelector(".forecastNotice"),status=document.getElementById("weatherStatus"),profile=document.getElementById("geophysicalPushSettings");
const A=typeof Account!=="undefined"?Account:null;
if((!panel||!status)&&!profile||!A?.client||!A.uid||window.flyseaGeophysicalReady)return;
window.flyseaGeophysicalReady=true;
const subtitle=panel?.querySelector(":scope > div"),footer=panel?.querySelector(":scope > small"),home=!!(panel&&status&&subtitle&&footer);
const normalTitle=subtitle?.textContent;
const originalBorder=panel?.style.borderColor,originalShadow=panel?.style.boxShadow;
if(home&&getComputedStyle(panel).position==="static")panel.style.position="relative";
let coords=null,events=[],checked=0,shown=false,sub=null,reg=null,key=null,enabled=false,checking=false,busy=false,lastLocationSync=0,known=false;
const layer=document.createElement("div");layer.hidden=true;
layer.setAttribute("role","status");layer.setAttribute("aria-live","polite");
layer.style.cssText="position:absolute;z-index:1;box-sizing:border-box;display:none;align-items:center;justify-content:center;text-align:left;overflow:hidden;padding:1px 6px;border:1px solid #ffd166;border-radius:7px;background:#362819;color:#ffe0a0;font:600 clamp(12px,3.4vw,17px)/1.2 system-ui;pointer-events:none";
if(home)panel.append(layer);
const action=document.createElement("a");action.href="#";action.style.cssText="color:inherit;text-decoration:underline;white-space:nowrap";
const disclaimer=document.createTextNode("No reemplaza alertas oficiales · ");
const yes=profile?.querySelector("[data-event-yes]"),no=profile?.querySelector("[data-event-no]"),profileStatus=profile?.querySelector("[data-event-status]");
const choiceKey="flysea-event-consent:"+A.uid;
function savedChoice(){try{return localStorage.getItem(choiceKey)}catch{return null}}
function saveChoice(value){try{localStorage.setItem(choiceKey,value)}catch{}}
function footerState(){
 if(home)footer.replaceChildren(disclaimer,action);
 action.textContent=enabled?"Avisos activos":"Activar avisos al teléfono";
 action.title=enabled?"Desactivar notificaciones sísmicas y borrar la zona guardada":"Recibir avisos sísmicos por ubicación aproximada";
 if(profileStatus){
  profileStatus.textContent=!known?"Estado sin verificar":enabled?"Autorizado en este teléfono":savedChoice()==="no"?"No autorizado en este teléfono":"Pendiente de autorización";
  profileStatus.style.color=enabled?"#86efac":"inherit";
  yes.disabled=busy||!known||enabled;no.disabled=busy||!known||!enabled&&savedChoice()==="no";
 }
}
function hint(s){action.textContent=s;if(profileStatus)profileStatus.textContent=s;setTimeout(footerState,6500)}
footerState();
const rpc=async(name,args={})=>{A.guard();const {data,error}=await A.client.rpc(name,args);if(error)throw error;A.guard();return data};
const getPosition=()=>new Promise((resolve,reject)=>{if(!navigator.geolocation)return reject(new Error("ubicación"));navigator.geolocation.getCurrentPosition(p=>resolve({lat:p.coords.latitude,lon:p.coords.longitude}),reject,{timeout:9000,maximumAge:300000})});
function km(a,b){const rad=Math.PI/180,lat=(b.lat-a.lat)*rad,lon=(b.lon-a.lon)*rad,h=Math.sin(lat/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin(lon/2)**2;return Math.round(12742*Math.asin(Math.sqrt(Math.min(1,h))))}
function freshFeed(){return Number.isFinite(checked)&&checked>0&&Date.now()-checked>=-120000&&Date.now()-checked<=12*60000}
function candidates(){
 if(!coords||!freshFeed())return [];
 return events.filter(e=>Date.now()-Date.parse(e.occurred)<6*3600000&&Date.parse(e.occurred)<=Date.now()+120000&&Number.isFinite(e.mag)&&Number.isFinite(e.lat)&&Number.isFinite(e.lon)).map(e=>({...e,km:km(coords,e)})).filter(e=>e.mag>=5&&e.km<=200||e.mag>=4.5&&e.km<=75).sort((a,b)=>Date.parse(b.occurred)-Date.parse(a.occurred));
}
function placeLayer(){
 if(!shown)return;
 const p=panel.getBoundingClientRect(),s=status.getBoundingClientRect();
 Object.assign(layer.style,{left:(s.left-p.left-panel.clientLeft)+"px",top:(s.top-p.top-panel.clientTop)+"px",width:s.width+"px",height:s.height+"px"});
}
let animation=null,activeId="weather",nextAt=Date.now()+5000;
const SOFT_STATUS_MS=5000,EVENT_MS=12000,STRONG_EVENT_MS=15000;
function slides(){
 const list=[{id:"weather",duration:SOFT_STATUS_MS}];
 const available=!!coords&&freshFeed(),near=candidates();
 if(near.length){
  for(const e of near)list.push({id:"quake:"+e.id,title:"Sismo registrado · USGS",message:"M "+e.mag.toFixed(1).replace(".",",")+" · "+e.km+" km · "+new Date(e.occurred).toLocaleTimeString("es-CL",{hour:"2-digit",minute:"2-digit"}),duration:e.mag>=6?STRONG_EVENT_MS:EVENT_MS,color:e.mag>=6?"#ff8a80":"#ffd166",background:e.mag>=6?"#4b2225":"#362819",event:true});
 }else{
  list.push({id:"seismic-status",title:"Actividad sísmica · USGS",message:!coords?"Ubicación no disponible":!freshFeed()?"Datos sin verificar":"Sin sismos relevantes",duration:SOFT_STATUS_MS,color:available?"#86efac":"#cbd5e1",background:available?"#16392f":"#243448"});
 }
 // These categories have no validated automated official feed yet. Never infer absence.
 list.push({id:"volcanic-status",title:"Actividad volcánica",message:"Sin datos verificados",duration:SOFT_STATUS_MS,color:"#cbd5e1",background:"#243448"});
 list.push({id:"tsunami-status",title:"Alertas de tsunami",message:"Sin datos verificados",duration:SOFT_STATUS_MS,color:"#cbd5e1",background:"#243448"});
 return list;
}
function restore(){
 if(!shown)return;shown=false;
 layer.style.display="none";layer.hidden=true;status.style.removeProperty("visibility");status.removeAttribute("aria-hidden");
 subtitle.textContent=normalTitle;panel.style.borderColor=originalBorder;panel.style.boxShadow=originalShadow;
 animation?.cancel();animation=null;
}
function showSlide(item){
 activeId=item.id;nextAt=Date.now()+item.duration;
 if(item.id==="weather"){restore();return}
 animation?.cancel();animation=null;
 shown=true;subtitle.textContent=item.title;layer.textContent=item.message;
 layer.hidden=false;layer.style.display="flex";placeLayer();
 status.style.setProperty("visibility","hidden","important");status.setAttribute("aria-hidden","true");
 panel.style.borderColor=item.color;layer.style.borderColor=item.color;layer.style.color=item.color;layer.style.background=item.background;
 if(!matchMedia("(prefers-reduced-motion: reduce)").matches){
  layer.animate?.([{opacity:.35},{opacity:1}],{duration:400,easing:"ease-out"});
  if(item.event)animation=panel.animate?.([{boxShadow:"0 0 0 transparent"},{boxShadow:"0 0 9px "+item.color+"77"},{boxShadow:"0 0 0 transparent"}],{duration:2100,iterations:Infinity});
 }
}
function resetRotation(){restore();activeId="weather";nextAt=Date.now()+SOFT_STATUS_MS}
function tick(){
 if(!home)return;
 if(document.hidden){resetRotation();return}
 const deck=slides(),idx=deck.findIndex(s=>s.id===activeId);
 // If an event disappears or its source becomes stale, stop showing it immediately.
 if(activeId.startsWith("quake:")&&idx<0){showSlide(deck[1]);return}
 if(activeId==="seismic-status"&&(deck[1].event||layer.textContent!==deck[1].message)){showSlide(deck[1]);return}
 if(Date.now()<nextAt)return;
 showSlide(deck[(idx+1+deck.length)%deck.length]);
}
function refreshActiveStatus(){
 if(!home||document.hidden)return;
 const deck=slides(),idx=deck.findIndex(s=>s.id===activeId);
 if(activeId.startsWith("quake:")&&idx<0){showSlide(deck[1]);return}
 if(activeId==="seismic-status"){
  const seismic=deck[1];
  if(seismic.event||layer.textContent!==seismic.message)showSlide(seismic);
 }
}
if(home&&typeof ResizeObserver==="function"){const ro=new ResizeObserver(placeLayer);ro.observe(status);ro.observe(panel)}
async function refresh(){
 if(!home||checking||document.hidden)return;checking=true;
 try{
  const d=await rpc("fs_event_read");checked=Date.parse(d?.checked_at);events=Array.isArray(d?.events)?d.events:[];
  refreshActiveStatus();
 }catch{checked=0;events=[];refreshActiveStatus()}finally{checking=false}
}
async function deviceState(){
 if("serviceWorker" in navigator&&"PushManager" in window&&"Notification" in window){reg=await navigator.serviceWorker.getRegistration();sub=await reg?.pushManager?.getSubscription()}
 const data=await rpc("fs_event_settings",{device:sub?.endpoint||null});
 key=data?.key;enabled=!!data?.subscribed;known=true;
 if(enabled&&(savedChoice()==="no"||Notification.permission!=="granted")){await rpc("fs_event_settings",{device:sub?.endpoint||null,onoff:false});enabled=false}
 footerState();
}
async function syncLocation(){
 if(!enabled||!sub||!coords||savedChoice()==="no")return;
 const s=sub.toJSON();
 await rpc("fs_event_settings",{device:s.endpoint,p256:s.keys.p256dh,secret:s.keys.auth,lat:Math.round(coords.lat*10)/10,lon:Math.round(coords.lon*10)/10,onoff:true});
 lastLocationSync=Date.now();
}
async function authorize(on){
 if(busy||!known)return;busy=true;footerState();
 let message="";
 try{
  if(!on){await rpc("fs_event_settings",{device:sub?.endpoint||null,onoff:false});enabled=false;saveChoice("no");return}
  if(enabled)return;
  const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
  if(ios&&!navigator.standalone&&!matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches){message="Abre FLYSEA desde su icono";return}
  if(!("serviceWorker" in navigator&&"PushManager" in window&&"Notification" in window)){message="Avisos no compatibles";return}
  if(!confirm("¿Recibir avisos sísmicos? Se guardará únicamente tu última zona aproximada (unos 11 km) durante un máximo de 7 días. Puedes desactivar los avisos desde este mismo lugar. No reemplazan al SAE ni a las autoridades."))return;
  const permission=await Notification.requestPermission();if(permission!=="granted"){message="Permiso de avisos no concedido";return}
  if(!coords){try{coords=await getPosition()}catch{message="Activa la ubicación y reintenta";return}}
  reg=await navigator.serviceWorker.register("./sw.js",{updateViaCache:"none"});if(!reg.active)reg=await navigator.serviceWorker.ready;
  sub=await reg.pushManager.getSubscription();
  const data=await rpc("fs_event_settings",{device:sub?.endpoint||null});key=data?.key;if(!key)throw new Error("clave no disponible");
  if(!sub){const raw=atob(key.replace(/-/g,"+").replace(/_/g,"/").padEnd(Math.ceil(key.length/4)*4,"="));sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:Uint8Array.from(raw,c=>c.charCodeAt(0))})}
  const s=sub.toJSON();
  await rpc("fs_event_settings",{device:s.endpoint,p256:s.keys.p256dh,secret:s.keys.auth,lat:Math.round(coords.lat*10)/10,lon:Math.round(coords.lon*10)/10,onoff:true});
  enabled=true;lastLocationSync=Date.now();saveChoice("yes");
 }catch{message=on?"No se pudo autorizar · reintenta":"No se pudo desactivar · reintenta"}
 finally{busy=false;footerState();if(message)hint(message)}
}
action.onclick=e=>{e.preventDefault();if(known)authorize(!enabled)};
if(yes)yes.onclick=()=>authorize(true);
if(no)no.onclick=()=>authorize(false);
async function reloadState(){
 if(busy)return;
 try{await deviceState()}catch{known=false;enabled=false;footerState()}
 if(home||enabled)await locate();
}
async function locate(){
 try{coords=await getPosition();if(enabled)await syncLocation().catch(()=>{});await refresh()}catch{coords=null;refreshActiveStatus()}
}
reloadState();
if(home){setInterval(tick,1000);setInterval(refresh,120000)}
setInterval(()=>{if(!document.hidden&&Date.now()-lastLocationSync>300000)reloadState()},300000);
document.addEventListener("visibilitychange",()=>{if(document.hidden)resetRotation();else reloadState()});
window.addEventListener("pageshow",reloadState);
window.addEventListener("storage",e=>{if(e.key===choiceKey)reloadState()});
const releaseId="2026-12-16-event-status-rotation",releaseKey="flysea-release-seen:"+A.uid;
function release(){
 if(document.hidden||document.documentElement.classList.contains("locked")||document.getElementById("releaseNotice"))return;
 try{if(localStorage.getItem(releaseKey)===releaseId)return}catch{}
 const n=document.createElement("aside");n.id="releaseNotice";n.setAttribute("role","status");
 n.style.cssText="position:fixed;bottom:calc(env(safe-area-inset-bottom,0px) + 12px);left:50%;transform:translateX(-50%);width:min(90vw,400px);box-sizing:border-box;z-index:19999;background:#14243c;color:white;border-radius:12px;padding:12px;display:flex;gap:10px;align-items:center;font:13px system-ui;box-shadow:0 3px 15px #0004";
 const t=document.createElement("div");t.style.flex="1";const b=document.createElement("strong");b.textContent="Aplicación actualizada";
 const p=document.createElement("div");p.textContent="16/12/2026 · El aviso preventivo muestra el estado de cada categoría y destaca los eventos por más tiempo. Autoriza las notificaciones desde Mi perfil.";
 const link=document.createElement("a");link.href="./perfil.html#geophysicalPushSettings";link.textContent="Ir a Mi perfil";link.style.color="#b9e7ff";
 t.append(b,p,link);
 const x=document.createElement("button");x.type="button";x.textContent="Cerrar";x.style.cssText="width:auto!important;margin:0!important;padding:7px!important;font-size:12px!important";
 const dismiss=()=>{try{localStorage.setItem(releaseKey,releaseId)}catch{}n.remove()};x.onclick=dismiss;link.onclick=dismiss;n.append(t,x);document.body.append(n)
}
new MutationObserver(release).observe(document.documentElement,{attributes:true,attributeFilter:["class"]});
window.addEventListener("pageshow",release);release();
})();