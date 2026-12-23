(()=>{
"use strict";
const panel=document.querySelector(".forecastNotice"),status=document.getElementById("weatherStatus"),profile=document.getElementById("geophysicalPushSettings");
const A=typeof Account!=="undefined"?Account:null;
if((!panel||!status)&&!profile||!A?.client||!A.uid||window.flyseaGeophysicalReady)return;
window.flyseaGeophysicalReady=true;
const subtitle=panel?.querySelector(":scope > div"),footer=panel?.querySelector(":scope > small"),home=!!(panel&&status&&subtitle&&footer);
const normalTitle=subtitle?.textContent;
const cardProperties=["background","outline","outline-offset","box-shadow"];
const cardOriginal=home?Object.fromEntries(cardProperties.map(k=>[k,{value:panel.style.getPropertyValue(k),priority:panel.style.getPropertyPriority(k)}])):{};
const statusDisplay=home?{value:status.style.getPropertyValue("display"),priority:status.style.getPropertyPriority("display")}:null;
function restoreProp(style,key,original){if(original?.value)style.setProperty(key,original.value,original.priority);else style.removeProperty(key)}
let coords=null,events=[],checked=0,shown=false,sub=null,reg=null,key=null,enabled=false,checking=false,busy=false,lastLocationSync=0,known=false;
const layer=document.createElement("p");layer.id="geophysicalVisibleStatus";layer.hidden=true;
layer.setAttribute("role","status");layer.setAttribute("aria-live","polite");
layer.style.cssText="box-sizing:border-box;display:none!important;align-items:center;text-align:left;overflow:hidden;padding:0;line-height:1.25;font-weight:700;font-size:clamp(13px,3.6vw,18px);pointer-events:none";
if(home)status.after(layer);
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
  profile.dataset.choice=busy?'wait':!known?'unknown':enabled?'yes':savedChoice()==='no'?'no':'pending';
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
function prepareLayer(){
 // Both elements occupy the same normal-flow position. No absolute overlay or coordinates.
 const computed=getComputedStyle(status),rect=status.getBoundingClientRect();
 layer.style.setProperty("height",Math.max(20,rect.height)+"px","important");
 layer.style.setProperty("margin-top",computed.marginTop,"important");
 layer.style.setProperty("margin-bottom",computed.marginBottom,"important");
 layer.style.setProperty("margin-left",computed.marginLeft,"important");
 layer.style.setProperty("margin-right",computed.marginRight,"important");
}
let animation=null,activeId="weather",nextAt=Date.now()+5000;
const SOFT_STATUS_MS=5000,EVENT_MS=12000,STRONG_EVENT_MS=15000;
function slides(){
 const list=[{id:"weather",duration:SOFT_STATUS_MS}];
 const available=!!coords&&freshFeed(),near=candidates();
 if(near.length){
  for(const e of near)list.push({id:"quake:"+e.id,title:"Aviso sísmico · USGS",message:"M "+e.mag.toFixed(1).replace(".",",")+" · "+e.km+" km · "+new Date(e.occurred).toLocaleTimeString("es-CL",{hour:"2-digit",minute:"2-digit"}),duration:e.mag>=6?STRONG_EVENT_MS:EVENT_MS,color:e.mag>=6?"#ff8a80":"#ffd166",background:e.mag>=6?"#4b2225":"#362819",event:true});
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
 layer.style.setProperty("display","none","important");layer.hidden=true;restoreProp(status.style,"display",statusDisplay);status.removeAttribute("aria-hidden");
 subtitle.textContent=normalTitle;for(const prop of cardProperties)restoreProp(panel.style,prop,cardOriginal[prop]);
 animation?.cancel();animation=null;
}
function showSlide(item){
 activeId=item.id;nextAt=Date.now()+item.duration;
 if(item.id==="weather"){restore();return}
 animation?.cancel();animation=null;
 if(!shown)prepareLayer();
 shown=true;subtitle.textContent=item.title;layer.textContent=item.message;
 status.style.setProperty("display","none","important");status.setAttribute("aria-hidden","true");layer.hidden=false;layer.style.setProperty("display","flex","important");
 // The existing page uses !important for its card background and border: override only this card while visible.
 panel.style.setProperty("background",item.background,"important");panel.style.setProperty("outline","1.5px solid "+item.color,"important");panel.style.setProperty("outline-offset","-1px","important");
 panel.style.setProperty("box-shadow",item.event?"0 0 10px "+item.color+"66":"none","important");layer.style.setProperty("color",item.color,"important");
 if(!matchMedia("(prefers-reduced-motion: reduce)").matches){
  layer.animate?.([{opacity:.2,transform:"translateY(3px)"},{opacity:1,transform:"translateY(0)"}],{duration:400,easing:"ease-out"});
  if(item.event)animation=panel.animate?.([{filter:"brightness(1)"},{filter:"brightness(1.08)"},{filter:"brightness(1)"}],{duration:2100,iterations:Infinity});
 }
}
function resetRotation(){restore();activeId="weather";nextAt=Date.now()+SOFT_STATUS_MS}
function tick(){
 if(!home)return;
 if(document.hidden||document.documentElement.classList.contains("locked")||!panel.getClientRects().length){resetRotation();return}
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
  if(!profile&&!confirm("¿Recibir avisos sísmicos? Se guardará únicamente tu última zona aproximada (unos 11 km) durante un máximo de 7 días. Puedes desactivar los avisos desde este mismo lugar. No reemplazan al SAE ni a las autoridades."))return;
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
// The weather subscription is independent of seismic, magazine and chat alerts.
(()=>{
 const box=document.getElementById("weatherPushSettings");
 const yes=box?.querySelector("[data-event-yes]"),no=box?.querySelector("[data-event-no]"),label=box?.querySelector("[data-event-status]");
 const pref="flysea-weather-consent:"+A.uid;
 let pending=false;
 const settings=args=>rpc("fs_weather_settings",args);
 
 function state(message,on=false){
  if(!box)return;
  label.textContent=message;yes.disabled=pending||on;no.disabled=pending;
  box.dataset.choice=pending?"wait":on?"yes":message.startsWith("Abre FLYSEA")?"na":message.startsWith("No se pudo")?"unknown":"no";
 }
 async function update(action){
  if(pending)return;
  pending=true;let message="No se pudo verificar. Reintenta.",on=false;
  state("Comprobando…");
  try{
   if(action==="off"){
    await settings({device:null,onoff:false});
    localStorage.setItem(pref,"no");message="No autorizado en este teléfono";return
   }
   if(!("serviceWorker" in navigator&&"PushManager" in window&&"Notification" in window)){
    message="Abre FLYSEA desde su icono en un teléfono compatible";return
   }
   if(action==="on"){
    if(await Notification.requestPermission()!=="granted"){message="Activa las notificaciones del teléfono";return}
   }
   const registration=await navigator.serviceWorker.getRegistration()||await navigator.serviceWorker.register("./sw.js",{updateViaCache:"none"});
   const ready=registration.active?registration:await navigator.serviceWorker.ready;
   let push=await ready.pushManager.getSubscription();
   const info=await settings({device:push?.endpoint||null});
   on=!!info?.subscribed;
   if(action==="sync"&&!on&&push&&localStorage.getItem(pref)==="yes"&&Notification.permission==="granted"){
    const s=push.toJSON();on=!!(await rpc("fs_weather_resume",{device:s.endpoint,p256:s.keys.p256dh,secret:s.keys.auth}));
   }
   if(action!=="on"&&!on){message=localStorage.getItem(pref)==="no"?"No autorizado en este teléfono":"Pendiente de autorización";return}
   if(Notification.permission!=="granted"){
    await settings({device:push?.endpoint||null,onoff:false});on=false;message="Permiso del teléfono desactivado";return
   }
   if(action==="on"&&!push){
    const raw=atob(info.key.replace(/-/g,"+").replace(/_/g,"/").padEnd(Math.ceil(info.key.length/4)*4,"="));
    push=await ready.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:Uint8Array.from(raw,c=>c.charCodeAt(0))});
   }
   if(!push)return;
   const zone=await getPosition().catch(()=>null);
   if(!zone){message=on?"Autorizado · no se pudo renovar tu zona":"Activa la ubicación y vuelve a autorizar";return}
   const s=push.toJSON();
   if(action!=="on"&&(!on||!(await settings({device:s.endpoint})).subscribed))return;
   const result=await settings({device:s.endpoint,p256:s.keys.p256dh,secret:s.keys.auth,lat:Math.round(zone.lat*10)/10,lon:Math.round(zone.lon*10)/10,onoff:true});
   on=!!result.subscribed;
   if(on){localStorage.setItem(pref,"yes");message="Autorizado en este teléfono"}
  }catch{message="No se pudo completar. Reintenta."}
  finally{pending=false;state(message,on)}
 }
 if(yes)yes.onclick=()=>update("on");
 if(no)no.onclick=()=>update("off");
 const refreshZone=()=>{if(!document.hidden&&(box||localStorage.getItem(pref)==="yes"))update("sync")};
 refreshZone();document.addEventListener("visibilitychange",refreshZone);
 setInterval(refreshZone,15*60000);
})();
const releaseId=window.member?.admin?"2026-12-22-drive-alerts":"2026-12-22-drive-retry",releaseKey="flysea-release-seen:"+A.uid;
function release(){
 if(document.hidden||document.documentElement.classList.contains("locked")||document.getElementById("releaseNotice"))return;
 try{if(localStorage.getItem(releaseKey)===releaseId)return}catch{}
 const n=document.createElement("aside");n.id="releaseNotice";n.setAttribute("role","status");
 n.style.cssText="position:fixed;bottom:calc(env(safe-area-inset-bottom,0px) + 12px);left:50%;transform:translateX(-50%);width:min(90vw,400px);box-sizing:border-box;z-index:19999;background:#14243c;color:white;border-radius:12px;padding:12px;display:flex;gap:10px;align-items:center;font:13px system-ui;box-shadow:0 3px 15px #0004";
 const t=document.createElement("div");t.style.flex="1";const b=document.createElement("strong");b.textContent="Aplicación actualizada";
 const p=document.createElement("div");p.textContent="22/12/2026 · Si se interrumpe la conexión, FLYSEA reintentará el respaldo en Drive mientras esté abierta.";
 const link=document.createElement("a");link.href="./perfil.html#fsDriveStatus";link.textContent="Ver respaldo";link.style.color="#b9e7ff";
 if(window.member?.admin){p.textContent="22/12/2026 · Puedes recibir avisos por fallas de Drive en el teléfono.";link.href="./perfil.html#avisos";link.textContent="Ver avisos"}
 t.append(b,p,link);
 const x=document.createElement("button");x.type="button";x.textContent="Cerrar";x.style.cssText="width:auto!important;margin:0!important;padding:7px!important;font-size:12px!important";
 const dismiss=()=>{try{localStorage.setItem(releaseKey,releaseId)}catch{}n.remove()};x.onclick=dismiss;link.onclick=dismiss;n.append(t,x);document.body.append(n)
}
new MutationObserver(release).observe(document.documentElement,{attributes:true,attributeFilter:["class"]});
window.addEventListener("pageshow",release);release();
})();