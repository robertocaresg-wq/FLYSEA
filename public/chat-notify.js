(()=>{
"use strict";
const {client,uid}=Account; if(!uid||!client)return;
const badge=document.getElementById("chatHomeAlert"), settings=document.getElementById("chatPushSettings");
let busy=false, registration=null, subscription=null, key=null, opted=false, enabled=false, checking=false;
const rpc=async(name,args={})=>{Account.guard();const {data,error}=await client.rpc(name,args);if(error)throw error;Account.guard();return data};
function showBadge(data){
 if(!badge)return;
 badge.hidden=!data?.enabled;
 const count=Number(data?.count)||0;
 const label=count?(count===1?"1 mensaje nuevo":count+" mensajes nuevos"):"Mensajes";badge.querySelector("[data-chat-label]").textContent=label;badge.setAttribute("aria-label",label);badge.title=label;
 const dot=badge.querySelector("[data-chat-count]");dot.hidden=!count;dot.textContent=count>99?"99+":String(count);
 badge.classList.toggle("has-unread",count>0);
}
async function unread(){
 if(!badge||checking||document.hidden)return;checking=true;
 try{showBadge(await rpc("fs_chat_unread"))}catch{badge.hidden=true}finally{checking=false}
}
window.addEventListener("pageshow",unread);
document.addEventListener("visibilitychange",()=>{if(!document.hidden)unread()});
navigator.serviceWorker?.addEventListener("message",event=>{if(event.data?.kind==="chat")unread()});
unread();if(badge)setInterval(unread,10000);
let button,status;
function message(s){if(status)status.textContent=s}
function render(){
 if(!settings)return;
 settings.hidden=!enabled;button.disabled=busy||!registration||!key;button.textContent=busy?"Actualizando…":opted?"Desactivar avisos del teléfono":"Activar avisos del teléfono";
}
async function getState(onoff=null){
 const s=subscription?.toJSON();
 return rpc("fs_chat_push",{device:s?.endpoint||null,p256:s?.keys?.p256dh||null,secret:s?.keys?.auth||null,onoff});
}
window.disableChatPush=async()=>{
 try{
  if(!("serviceWorker" in navigator))return;
  const reg=await navigator.serviceWorker.getRegistration();
  const sub=await reg?.pushManager?.getSubscription();
  if(sub){subscription=sub;await getState(false)}
 }catch{}
};
if(!settings)return;
button=settings.querySelector("button");status=settings.querySelector("[role=status]");
async function prepare(){
 const state=await rpc("fs_chat_unread");enabled=!!state.enabled;settings.hidden=!enabled;
 if(!enabled)return;
 const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
 if(ios&&!navigator.standalone&&!matchMedia("(display-mode: standalone)").matches){message("Para recibir avisos en iPhone, agrega FLYSEA a la pantalla de inicio y ábrela desde su icono.");return}
 if(!("serviceWorker" in navigator&&"PushManager" in window&&"Notification" in window)){message("Los avisos del teléfono no están disponibles en este navegador.");return}
 registration=await navigator.serviceWorker.register("./sw.js",{updateViaCache:"none"});
 await registration.update().catch(()=>{});
 registration=await navigator.serviceWorker.ready;
 subscription=await registration.pushManager.getSubscription();
 const result=await getState();key=result.key;opted=!!result.subscribed;
 if(opted&&Notification.permission!=="granted"){await getState(false);opted=false}
 render();message(opted?"Recibirás avisos de mensajes nuevos en este dispositivo.":"Puedes activar avisos incluso cuando FLYSEA esté cerrada.");
}
button.onclick=async()=>{
 if(busy||!registration||!key)return;
 busy=true;render();
 try{
  if(opted){await getState(false);opted=false;message("Avisos de mensajes desactivados en este teléfono.")}
  else {
   const permission=await Notification.requestPermission();
   if(permission!=="granted"){message("Autoriza las notificaciones en los ajustes del teléfono.");return}
   // Reutiliza la suscripción del administrador si existe; el consentimiento para chat es independiente.
   if(!subscription){const raw=atob(key.replace(/-/g,"+").replace(/_/g,"/").padEnd(Math.ceil(key.length/4)*4,"="));subscription=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:Uint8Array.from(raw,c=>c.charCodeAt(0))})}
   const result=await getState(true);opted=!!result.subscribed;if(!opted)throw Error();message("Avisos de mensajes activados en este teléfono.");
  }
 }catch{message("No se pudo confirmar el cambio. Revisa la conexión y vuelve a intentarlo.")}
 finally{busy=false;render()}
};
prepare().catch(()=>{settings.hidden=!enabled;message("No pudimos comprobar los avisos. Vuelve a abrir FLYSEA para reintentar.")});
})();