(()=>{
"use strict";
const {client,uid}=Account;if(!uid||!client)return;
const badge=document.getElementById("chatHomeAlert"),settings=document.getElementById("chatPushSettings");
const consentKey="flysea-chat-notify:"+uid;
let lastCount=0,badgeTestUntil=0,badgeTestTimer=0;
let busy=false,registration=null,subscription=null,key=null,opted=false,enabled=false,checking=false,again=false,canUse=false,retry=false,prepared=false;
const rpc=async(name,args={})=>{Account.guard();const {data,error}=await client.rpc(name,args);if(error)throw error;Account.guard();return data};
function consent(value){try{if(value!==undefined)localStorage.setItem(consentKey,value?"1":"0");return localStorage.getItem(consentKey)==="1"}catch{return false}}
async function updateAppBadge(count){
 const n=Math.max(0,Math.min(9999,Math.floor(Number(count)||0)));
 try{if(n&&navigator.setAppBadge)await navigator.setAppBadge(n);else if(!n&&navigator.clearAppBadge)await navigator.clearAppBadge()}catch{}
 try{const worker=navigator.serviceWorker?.controller||(await navigator.serviceWorker?.getRegistration())?.active;worker?.postMessage({type:"flysea-chat-badge",count:n})}catch{}
}
function showBadge(data){
 const count=data?.enabled?Number(data.count)||0:0;lastCount=count;if(Date.now()>=badgeTestUntil)updateAppBadge(count);
 if(!badge)return;
 badge.hidden=!data?.enabled;
 const label=count?(count===1?"1 mensaje nuevo":count+" mensajes nuevos"):"Mensajes";
 badge.querySelector("[data-chat-label]").textContent=label;badge.setAttribute("aria-label",label);badge.title=label;
 const dot=badge.querySelector("[data-chat-count]");dot.hidden=!count;dot.textContent=count>99?"99+":String(count);
 badge.classList.toggle("has-unread",count>0);
}
async function unread(){
 if(document.hidden)return;if(checking){again=true;return}checking=true;
 try{const data=await rpc("fs_chat_unread");if(!document.hidden)showBadge(data)}catch{}finally{checking=false;if(again){again=false;unread()}}
}
window.refreshChatUnread=unread;
window.addEventListener("pageshow",unread);
document.addEventListener("visibilitychange",()=>{if(!document.hidden){badgeTestUntil=0;clearTimeout(badgeTestTimer);unread()}});
navigator.serviceWorker?.addEventListener("message",event=>{if(event.data?.kind==="chat")unread()});
unread();setInterval(unread,10000);
let button,status,test,badgeTest;
function message(s){if(status)status.textContent=s}
function render(){
 if(!settings)return;
 settings.dataset.choice=busy?'wait':retry?'unknown':!prepared?'wait':!enabled?'pending':!canUse?'na':opted&&Notification.permission==='granted'?'yes':'no';
 settings.hidden=false;button.dataset.retry=retry?'yes':'no';button.disabled=busy||(!retry&&(!canUse||!registration||!key||!enabled));
 button.textContent=busy?"Actualizando…":retry?"Reintentar conexión":opted?"Desactivar notificaciones":"Activar notificaciones";
 if(test){test.hidden=!opted;test.disabled=busy||!opted}
 if(badgeTest){badgeTest.hidden=!enabled;badgeTest.disabled=busy}
}
async function getState(onoff=null){
 const s=subscription?.toJSON();
 return rpc("fs_chat_push",{device:s?.endpoint||null,p256:s?.keys?.p256dh||null,secret:s?.keys?.auth||null,onoff});
}
window.disableChatPush=async()=>{
 try{
  if("serviceWorker" in navigator){const reg=await navigator.serviceWorker.getRegistration();const sub=await reg?.pushManager?.getSubscription();if(sub){subscription=sub;await getState(false)}}
 }catch{}finally{await updateAppBadge(0)}
};
if(!settings)return;
button=settings.querySelector("[data-chat-toggle]")||settings.querySelector("button");
status=settings.querySelector("[role=status]");test=settings.querySelector("[data-chat-test]");badgeTest=settings.querySelector("[data-chat-badge-test]");
async function prepare(){
 settings.hidden=false;retry=false;prepared=false;render();message("Comprobando permisos del dispositivo…");
 const state=await rpc("fs_chat_unread");enabled=!!state.enabled;prepared=true;showBadge(state);
 if(!enabled){render();message("Mensajería pendiente de autorización del administrador.");return}
 const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
 if(ios&&!navigator.standalone&&!matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches){render();message("En iPhone, instala FLYSEA en la pantalla de inicio y ábrela desde su icono para activar los avisos.");return}
 if(!("serviceWorker" in navigator&&"PushManager" in window&&"Notification" in window)){render();message("Este navegador no admite avisos en segundo plano.");return}
 registration=await navigator.serviceWorker.register("./sw.js",{updateViaCache:"none"});
 registration.update().catch(()=>{});
 if(!registration.active)registration=await Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>setTimeout(()=>reject(Error('Worker no disponible')),10000))]);
 subscription=await registration.pushManager.getSubscription();
 const result=await getState();key=result.key;opted=!!result.subscribed;canUse=!!key;if(!key)throw Error("Clave no disponible");
 if(opted&&Notification.permission!=="granted"){await getState(false);opted=false}
 if(opted)consent(true);
 else if(consent()&&subscription&&Notification.permission==="granted"){const rebound=await getState(true);opted=!!rebound.subscribed}
 render();
 message(opted?"Notificaciones activadas en este teléfono. Puedes probarlas con la app cerrada.":Notification.permission==="denied"?"Permiso desactivado en el teléfono. Revisa Ajustes > Notificaciones > FLYSEA.":"Activa los avisos para recibir mensajes incluso con FLYSEA cerrada.");
}
async function retryPrepare(){
 try{await prepare()}catch{retry=true;prepared=true;render();message("No pudimos comprobar los avisos. Pulsa Reintentar conexión.")}
}
button.onclick=async()=>{
 if(retry)return retryPrepare();
 if(busy||!canUse||!registration||!key||!enabled)return;
 busy=true;render();
 try{
  if(opted){await getState(false);opted=false;consent(false);message("Notificaciones desactivadas en este teléfono.")}
  else{
   const permission=Notification.permission==="granted"?"granted":await Notification.requestPermission();
   if(permission!=="granted"){message("Autoriza las notificaciones en los ajustes del teléfono.");return}
   subscription=await registration.pushManager.getSubscription();
   if(!subscription){const raw=atob(key.replace(/-/g,"+").replace(/_/g,"/").padEnd(Math.ceil(key.length/4)*4,"="));subscription=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:Uint8Array.from(raw,c=>c.charCodeAt(0))})}
   const result=await getState(true);opted=!!result.subscribed;if(!opted)throw Error();consent(true);
   message("Notificaciones activadas. Pulsa Enviar prueba para comprobarlas.");
  }
 }catch{message("No se pudo confirmar el cambio. Revisa la conexión y vuelve a intentarlo.")}
 finally{busy=false;render();unread()}
};
if(test)test.onclick=async()=>{
 if(busy||!opted||!subscription)return;
 busy=true;render();
 try{if(!await rpc("fs_chat_test_push",{device:subscription.endpoint}))throw Error();message("Prueba solicitada. Sal de FLYSEA y revisa el centro de notificaciones.")}
 catch(error){message(error?.code==="22023"?"Espera 30 segundos antes de enviar otra prueba.":"No se pudo solicitar la prueba. Revisa la conexión.")}
 finally{busy=false;render()}
};
if(badgeTest)badgeTest.onclick=async()=>{
 if(!("Notification" in window)||Notification.permission!=="granted"){message("Primero autoriza las notificaciones del teléfono.");return}
 if(typeof navigator.setAppBadge!=="function"){message("Este dispositivo no admite el globo numérico desde esta ventana. Abre FLYSEA desde el icono instalado.");return}
 badgeTestUntil=Date.now()+60000;clearTimeout(badgeTestTimer);
 try{await navigator.setAppBadge(Math.max(1,lastCount));message("Prueba temporal: sal a la pantalla de inicio y busca el número sobre FLYSEA. Se restablece al regresar o después de un minuto.");badgeTestTimer=setTimeout(()=>{badgeTestUntil=0;unread()},60000)}
 catch{badgeTestUntil=0;message("El teléfono no permitió activar el globo. Revisa los ajustes de notificaciones.")}
};
retryPrepare();
})();