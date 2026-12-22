// Access requests. The server checks administrator privileges on every call.
const {client,prefix}=Account;
const pref=prefix+'access-notices';
const active=()=>localStorage.getItem(pref)!=='no';
const host=document.querySelector('#themeSettings')||document.querySelector('#summary');
const bar=document.createElement('a');
bar.className='pendingAccess';
bar.href='./admin.html?pendientes=1';
bar.hidden=true;
bar.setAttribute('aria-live','polite');
document.body.append(bar);
const settings=document.createElement('div');
settings.className='noticeSettings';
settings.id='notificaciones';
settings.innerHTML='<strong>Notificaciones de acceso</strong><label><input type="checkbox"> Avisarme en FLYSEA cuando haya solicitudes pendientes</label><button type="button" disabled>Consultar notificaciones del teléfono…</button><small role="status"></small>';
if(host){host.after(settings);settings.hidden=!!document.getElementById('avisos')}
const checkbox=settings.querySelector('input'),button=settings.querySelector('button'),message=settings.querySelector('small');
checkbox.checked=active();
let registration,device,publicKey,busy=false,subscribed=false;
function pending(count){
  bar.hidden=!active()||!count;
  bar.textContent=count===1?'1 solicitud pendiente · Revisar':count+' solicitudes pendientes · Revisar';
  if(location.pathname.endsWith('/admin.html')){
    bar.hidden=true;
    if(active()&&count&&String(count)!==settings.dataset.count)window.dispatchEvent(new Event('flysea-request'));
    settings.dataset.count=String(count);
    settings.querySelector('strong').textContent='Notificaciones de acceso'+(active()?' · '+count+' pendientes':'');
  }
  if(host&&active())checkbox.parentElement.title=String(count)+' pendientes';
}
async function notices(enabled=null){
  const {data,error}=await client.rpc('fs_notices',{device:device?.endpoint||null,enabled}).abortSignal(AbortSignal.timeout(9000));
  if(error||!data)throw Error('No se pudo comprobar el estado. Reintenta con conexión.');
  pending(data.pending);
  return data;
}
async function refresh(){
 if(!active()||document.hidden||busy)return;
 try{await notices()}catch{bar.hidden=true}
}
checkbox.onchange=()=>{
  localStorage.setItem(pref,checkbox.checked?'yes':'no');
  pending(0);
  if(checkbox.checked)refresh();
};
document.addEventListener('visibilitychange',refresh);
addEventListener('pageshow',refresh);
addEventListener('storage',()=>{checkbox.checked=active();if(active())refresh();else bar.hidden=true});
setInterval(refresh,20000);
function render(){
  settings.dataset.choice=busy?'wait':subscribed?'yes':'no';
  button.disabled=busy;
  button.textContent=busy?'Actualizando…':subscribed?'Desactivar avisos del teléfono':'Activar avisos del teléfono';
}
async function prepare(){
 const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
 if(ios&&!navigator.standalone&&!matchMedia('(display-mode: standalone)').matches){
   button.textContent='Avisos del teléfono';
   message.textContent='En Safari, pulsa Compartir → Agregar a pantalla de inicio. Abre FLYSEA desde el icono para activar los avisos (iOS 16.4 o posterior).';
   return;
 }
 if(!('serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window)){
   button.textContent='Avisos del teléfono no disponibles';
   message.textContent='Puedes usar los avisos dentro de FLYSEA.';
   return;
 }
 try{
   await navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'});
   registration=await navigator.serviceWorker.ready;
   device=await registration.pushManager.getSubscription();
   const state=await notices();
   publicKey=state.key;
   subscribed=state.subscribed&&Notification.permission==='granted';
   if(!publicKey)throw Error();
   message.textContent='Solo para nuevas solicitudes de acceso en este dispositivo.';
   render();
 }catch{button.textContent='Reintentar conexión';button.disabled=false;registration=null}
}
button.onclick=async()=>{
 if(!registration){button.disabled=true;return prepare()}
 if(busy)return;
 busy=true;render();
 try{
   if(subscribed){
     await notices(false);
     subscribed=false;
     // Other categories share this PushSubscription.
     device=null;
     message.textContent='Avisos del teléfono desactivados.';
   }else{
     const permission=await Notification.requestPermission();
     if(permission!=='granted'){
       message.textContent='Permite las notificaciones de FLYSEA en los ajustes de tu dispositivo para activarlas.';
       return;
     }
     const raw=atob(publicKey.replace(/-/g,'+').replace(/_/g,'/').padEnd(88,'='));
     device=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:Uint8Array.from(raw,c=>c.charCodeAt(0))});
     subscribed=(await notices(true)).subscribed;
     if(!subscribed)throw Error();
     message.textContent='Avisos del teléfono activados para nuevas solicitudes.';
   }
 }catch{message.textContent='No se confirmó el cambio. Revisa los permisos y la conexión e inténtalo de nuevo.'}
 finally{busy=false;render()}
};
window.disableAccessPush=async()=>{
  const sub=await navigator.serviceWorker?.getRegistration()?.then(r=>r?.pushManager?.getSubscription());
  if(sub){
    device=sub;
    await Promise.allSettled([notices(false),sub.unsubscribe()]);
  }
};
if(host){
  prepare().finally(()=>{if(!settings.dataset.choice)settings.dataset.choice='na';window.dispatchEvent(new Event('flysea-access-state'))});
  if(location.hash==='#notificaciones'&&!document.getElementById('fsAlertSettings')){
    const jump=()=>settings.scrollIntoView({block:'center'});
    if(document.documentElement.classList.contains('locked'))addEventListener('resize',jump,{once:true});
    else requestAnimationFrame(jump);
  }
}
refresh();
