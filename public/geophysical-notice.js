(()=>{
"use strict";
const panel=document.querySelector(".forecastNotice"),status=document.getElementById("weatherStatus");
const A=typeof Account!=="undefined"?Account:null;
if(!panel||!status||!A?.client||!A.uid||panel.dataset.eventsReady)return;
panel.dataset.eventsReady="yes";
const subtitle=panel.querySelector(":scope > div"),footer=panel.querySelector(":scope > small");
if(!subtitle||!footer)return;
const normalTitle=subtitle.textContent;
const originalBorder=panel.style.borderColor,originalShadow=panel.style.boxShadow;
if(getComputedStyle(panel).position==="static")panel.style.position="relative";
let coords=null,events=[],checked=0,shown=false,index=-1,sub=null,reg=null,key=null,enabled=false,checking=false,busy=false,lastLocationSync=0;
const layer=document.createElement("div");layer.hidden=true;
layer.setAttribute("role","status");layer.setAttribute("aria-live","polite");
layer.style.cssText="position:absolute;z-index:1;box-sizing:border-box;display:none;align-items:center;justify-content:center;text-align:left;overflow:hidden;padding:4px 7px;border:1px solid #ffd166;border-radius:7px;background:#362819;color:#ffe0a0;font:600 clamp(12px,3.4vw,17px)/1.2 system-ui;pointer-events:none";
panel.append(layer);
const action=document.createElement("a");action.href="#";action.style.cssText="color:inherit;text-decoration:underline;white-space:nowrap";
const disclaimer=document.createTextNode("No reemplaza alertas oficiales · ");
function footerState(){
 footer.replaceChildren(disclaimer,action);
 action.textContent=enabled?"Avisos activos":"Activar avisos al teléfono";
 action.title=enabled?"Desactivar notificaciones sísmicas y borrar la zona guardada":"Recibir avisos sísmicos por ubicación aproximada";
}
function hint(s){action.textContent=s;setTimeout(footerState,4500)}
footerState();
const rpc=async(name,args={})=>{A.guard();const {data,error}=await A.client.rpc(name,args);if(error)throw error;A.guard();return data};
const getPosition=()=>new Promise((resolve,reject)=>{if(!navigator.geolocation)return reject(new Error("ubicación"));navigator.geolocation.getCurrentPosition(p=>resolve({lat:p.coords.latitude,lon:p.coords.longitude}),reject,{timeout:9000,maximumAge:300000})});
function km(a,b){const rad=Math.PI/180,lat=(b.lat-a.lat)*rad,lon=(b.lon-a.lon)*rad,h=Math.sin(lat/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin(lon/2)**2;return Math.round(12742*Math.asin(Math.sqrt(Math.min(1,h))))}
function candidates(){
 if(!coords||!checked||Date.now()-checked>12*60000)return [];
 return events.filter(e=>Date.now()-Date.parse(e.occurred)<6*3600000&&Date.parse(e.occurred)<=Date.now()+120000&&Number.isFinite(e.mag)&&Number.isFinite(e.lat)&&Number.isFinite(e.lon)).map(e=>({...e,km:km(coords,e)})).filter(e=>e.mag>=5&&e.km<=200||e.mag>=4.5&&e.km<=75).sort((a,b)=>Date.parse(b.occurred)-Date.parse(a.occurred));
}
function placeLayer(){
 if(!shown)return;
 const p=panel.getBoundingClientRect(),s=status.getBoundingClientRect();
 Object.assign(layer.style,{left:(s.left-p.left-panel.clientLeft)+"px",top:(s.top-p.top-panel.clientTop)+"px",width:s.width+"px",height:s.height+"px"});
}
let animation=null;
function restore(){
 if(!shown)return;shown=false;
 layer.style.display="none";layer.hidden=true;status.style.removeProperty("visibility");status.removeAttribute("aria-hidden");
 subtitle.textContent=normalTitle;panel.style.borderColor=originalBorder;panel.style.boxShadow=originalShadow;
 animation?.cancel();animation=null;
}
function tick(){
 if(document.hidden){restore();return}
 const items=candidates();if(!items.length){restore();return}
 if(shown){restore();return}
 index=(index+1)%items.length;const e=items[index];shown=true;
 subtitle.textContent="Aviso sísmico informativo · USGS";
 layer.textContent="Sismo M "+e.mag.toFixed(1).replace(".",",")+" · "+e.km+" km · "+new Date(e.occurred).toLocaleTimeString("es-CL",{hour:"2-digit",minute:"2-digit"});
 layer.hidden=false;layer.style.display="flex";placeLayer();
 status.style.setProperty("visibility","hidden","important");status.setAttribute("aria-hidden","true");
 const color=e.mag>=6?"#ff8a80":"#ffd166";panel.style.borderColor=color;layer.style.borderColor=color;layer.style.color=color;layer.style.background=e.mag>=6?"#4b2225":"#362819";
 if(!matchMedia("(prefers-reduced-motion: reduce)").matches){
  layer.animate?.([{opacity:.35},{opacity:1}],{duration:400,easing:"ease-out"});
  animation=panel.animate?.([{boxShadow:"0 0 0 transparent"},{boxShadow:"0 0 9px "+color+"77"},{boxShadow:"0 0 0 transparent"}],{duration:2100,iterations:Infinity});
 }
}
if(typeof ResizeObserver==="function"){const ro=new ResizeObserver(placeLayer);ro.observe(status);ro.observe(panel)}
async function refresh(){
 if(checking||document.hidden)return;checking=true;
 try{
  const d=await rpc("fs_event_read");checked=Date.parse(d?.checked_at);events=Array.isArray(d?.events)?d.events:[];
  if(!candidates().length)restore();
 }catch{checked=0;restore()}finally{checking=false}
}
async function deviceState(){
 if(!("serviceWorker" in navigator&&"PushManager" in window&&"Notification" in window))return;
 reg=await navigator.serviceWorker.getRegistration();sub=await reg?.pushManager?.getSubscription();
 const data=await rpc("fs_event_settings",{device:sub?.endpoint||null});
 key=data?.key;enabled=!!data?.subscribed;footerState();
 if(enabled&&Notification.permission!=="granted"){await rpc("fs_event_settings",{device:sub?.endpoint||null,onoff:false});enabled=false;footerState()}
}
async function syncLocation(){
 if(!enabled||!sub||!coords)return;
 const s=sub.toJSON();
 await rpc("fs_event_settings",{device:s.endpoint,p256:s.keys.p256dh,secret:s.keys.auth,lat:Math.round(coords.lat*10)/10,lon:Math.round(coords.lon*10)/10,onoff:true});
 lastLocationSync=Date.now();
}
action.onclick=async e=>{
 e.preventDefault();if(busy)return;busy=true;
 try{
  if(enabled){await rpc("fs_event_settings",{device:sub?.endpoint||null,onoff:false});enabled=false;footerState();return}
  const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
  if(ios&&!navigator.standalone&&!matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches){hint("Abre FLYSEA desde su icono");return}
  if(!("serviceWorker" in navigator&&"PushManager" in window&&"Notification" in window)){hint("Avisos no compatibles");return}
  if(!coords){hint("Activa la ubicación y reintenta");return}
  if(!confirm("¿Recibir avisos sísmicos? Se guardará únicamente tu última zona aproximada (unos 11 km) durante un máximo de 7 días. Puedes desactivar los avisos desde este mismo lugar. No reemplazan al SAE ni a las autoridades."))return;
  const permission=await Notification.requestPermission();if(permission!=="granted"){hint("Permiso de avisos no concedido");return}
  reg=await navigator.serviceWorker.register("./sw.js",{updateViaCache:"none"});if(!reg.active)reg=await navigator.serviceWorker.ready;
  sub=await reg.pushManager.getSubscription();
  const data=await rpc("fs_event_settings",{device:sub?.endpoint||null});key=data?.key;if(!key)throw new Error("clave no disponible");
  if(!sub){const raw=atob(key.replace(/-/g,"+").replace(/_/g,"/").padEnd(Math.ceil(key.length/4)*4,"="));sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:Uint8Array.from(raw,c=>c.charCodeAt(0))})}
  enabled=true;
  try{await syncLocation()}catch(e){enabled=false;throw e}footerState();
 }catch{hint("No se pudo activar · reintenta")}finally{busy=false}
};
async function locate(){
 try{coords=await getPosition();if(enabled)await syncLocation().catch(()=>{});await refresh()}catch{coords=null;restore()}
}
deviceState().catch(()=>{}).finally(locate);
setInterval(tick,5000);setInterval(refresh,120000);
setInterval(()=>{if(!document.hidden&&Date.now()-lastLocationSync>300000)locate()},300000);
document.addEventListener("visibilitychange",()=>{if(document.hidden)restore();else{locate();refresh()}});
window.addEventListener("pageshow",()=>{locate();refresh()});
})();