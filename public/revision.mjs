import {licenseStatus} from './licencias.mjs';
import {sources,forecastRisk} from './alertas.mjs';
const el=id=>document.getElementById(id);
const key=Account.prefix+'appearance', system=matchMedia('(prefers-color-scheme: dark)');
function theme(value){
 const dark=value==='dark'||(value==='auto'&&system.matches);
 document.documentElement.classList.toggle('light',!dark);
 document.documentElement.classList.toggle('dark',dark);
 document.documentElement.style.colorScheme=dark?'dark':'light';
 document.querySelector('meta[name="theme-color"]')?.setAttribute('content',dark?'#101010':'#ffffff');
}
const preference=()=>localStorage.getItem(key)||'auto';
theme(preference());
system.onchange=()=>theme(preference());
const panel=el('panel');
if(panel){
 const home=!!el('welcome');
 panel.innerHTML=(home?'<details><summary>Licencia · <strong id="validity">Consultando…</strong></summary><small>Según la fecha registrada · Sin verificación oficial. Aviso desde 30 días antes.</small><label>Vencimiento<input type="date" id="expiry"></label><label>Adjuntar PDF local (hasta 8 MB)<input type="file" id="pdf" accept="application/pdf"></label><a id="documentLink" hidden>Descargar licencia</a><div id="fileMsg" role="status"></div><a id="portal">Servicios SERNAPESCA ↗</a></details>':'')+
 '<details><summary>Seguridad · <strong>Avisos sin verificar</strong></summary>Consulta vientos, tormentas, lluvia, nieve y heladas en DMC, emergencias en SENAPRED, crecidas en DGA y oleaje o cierres en DIRECTEMAR. Sin actualización oficial disponible. <div id="sources"></div><small>Vedas y temporadas · verifica la resolución del sector antes de pescar.</small><div id="laws"></div></details>';
 function link(id,label,url){
   const a=document.createElement('a');a.href=url;a.target='_blank';a.rel='noopener noreferrer';a.textContent=label+' ↗';el(id).append(a);
 }
 for(const [label,url] of Object.entries(sources)) link('sources',label,url);
 fetch('./fuentes-oficiales.json').then(r=>r.json()).then(({sources})=>{
   for(const {id,url} of sources) if(['temporadas','medidas 2026–27','normativa','alertas'].includes(id))link(id==='alertas'?'sources':'laws',id,url);
 }).catch(()=>link('laws','SUBPESCA','https://www.subpesca.cl/'));
 if(home){
  const expiry=el('expiry'), dateKey=Account.prefix+'expiry';
  expiry.value=localStorage.getItem(dateKey)||'';
  function refresh(){
    const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Santiago'}).format(new Date());
    const {status,officialPortal}=licenseStatus({today,expiry:localStorage.getItem(dateKey)});
    el('validity').textContent=status[0].toUpperCase()+status.slice(1);
    el('portal').href=officialPortal;
  }
  expiry.onchange=()=>{Account.guard();if(expiry.validity.valid)localStorage.setItem(dateKey,expiry.value);refresh()};
  refresh();addEventListener('pageshow',refresh);setInterval(refresh,60000);
  panel.insertAdjacentHTML('afterend','<label>Apariencia <select id="appearance"><option value="auto">Automática</option><option value="light">Blanca</option><option value="dark">Oscura</option></select></label>');
  el('appearance').value=preference();
  el('appearance').onchange=e=>{localStorage.setItem(key,e.target.value);theme(e.target.value)};
  if(!Account.uid){
   panel.insertAdjacentHTML('beforeend','<details><summary>Mi perfil · '+(Account.client?'Ingresar por correo':'Solo en este navegador')+'</summary><form id="access"><input id="nickname" placeholder="Nombre" required maxlength="60">'+(Account.client?'<input type="email" id="mail" placeholder="Correo" required>':'Dispositivo compartido: cualquier persona con este navegador puede ver tus datos locales. Volver a abrir conservará la información.')+'<button>'+(Account.client?'Enviar enlace de acceso':'Guardar nombre')+'</button></form><span id="response"></span></details>');
   const greet=name=>{if(name)el('welcome').textContent='¡Hola, '+name+'! ¿Dónde pescamos hoy?'};
   if(!Account.client)greet(localStorage.getItem('flysea-nickname'));
   el('access').onsubmit=async e=>{
    e.preventDefault();const name=el('nickname').value.trim();if(!name)return;
    if(!Account.client){localStorage.setItem('flysea-nickname',name);greet(name);return}
    try{
     const {error}=await Account.client.auth.signInWithOtp({email:el('mail').value.trim(),options:{data:{name},emailRedirectTo:location.origin+'/perfil.html'}});
     if(error)throw error;
     el('response').textContent='Revisa tu correo y abre el enlace aquí.';
    }catch{el('response').textContent='No se pudo solicitar el enlace.'}
   };
  }
  files();
 }
}
function files(){
 const req=indexedDB.open('flysea-documents',1);
 req.onupgradeneeded=()=>req.result.createObjectStore('docs');
 const fail=()=>el('fileMsg').textContent='No se pudo acceder al archivo local.';
 req.onerror=fail;
 req.onsuccess=()=>{
  const store=()=>req.result.transaction('docs','readwrite').objectStore('docs');
  for(const type of ['pdf','avatar']){
   if(type==='avatar'){
    el('panel').insertAdjacentHTML('beforeend','<details><summary>Foto de perfil local</summary><input id="avatar" type="file" accept="image/jpeg,image/png,image/webp"></details>');
    el('welcome').insertAdjacentHTML('beforebegin','<img hidden id="portrait" width="64" height="64" style="border-radius:50%;object-fit:cover" alt="Mi perfil">');
   }
   const id=Account.prefix+type, target=el(type==='pdf'?'documentLink':'portrait');
   function show(file){
    if(!file)return;
    const url=URL.createObjectURL(file.bytes instanceof ArrayBuffer?new Blob([file.bytes],{type:file.type}):file);
    if(type==='pdf'){target.href=url;target.download='licencia.pdf'}else target.src=url;
    target.hidden=false;
   }
   const read=store().get(id);read.onsuccess=()=>show(read.result);
   el(type).onchange=async e=>{
    const file=e.target.files[0];if(!file)return;
    if(file.size>8388608||!(type==='pdf'?await file.slice(0,5).text()==='%PDF-':/^image\/(jpeg|png|webp)$/.test(file.type)))return alert('Formato incorrecto o archivo mayor de 8 MB.');
    const bytes=await file.arrayBuffer();Account.guard();const write=store().put({bytes,type:file.type},id);
    write.transaction.oncomplete=()=>show(file);write.transaction.onabort=fail;
   };
  }
 };
}
window.showRisk=(host,rows)=>{
 const box=document.createElement('div');box.className='risk';box.textContent=forecastRisk(rows);host.prepend(box);
};
if(navigator.serviceWorker){
  const checkUpdate=async()=>{
    if(document.visibilityState!=="visible"||!navigator.onLine)return;
    try{await (await navigator.serviceWorker.getRegistration())?.update()}catch{}
  };
  document.addEventListener("visibilitychange",checkUpdate);
  if(navigator.serviceWorker.controller){
    navigator.serviceWorker.addEventListener("controllerchange",()=>{
      if(el("welcome")&&!document.querySelector("details[open]"))location.reload();
      else{
        const update=document.createElement("button");
        update.textContent="Nueva versión · Guardar cambios antes de recargar";
        update.onclick=()=>location.reload();
        document.body.prepend(update);
      }
    },{once:true});
  }
}
