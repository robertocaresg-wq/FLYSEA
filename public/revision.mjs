import {licenseStatus,extractLicenseDates} from './licencias.mjs';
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
 const home=!!el('user');
 panel.innerHTML=(home?'<details><summary>Licencia · <strong id="validity">Consultando…</strong></summary><small>Según la fecha registrada · Sin verificación oficial. Aviso desde 30 días antes.</small><label>Inicio de vigencia<input type="date" id="licenseStart"></label><label>Vencimiento<input type="date" id="expiry"></label><label>Adjuntar PDF local (hasta 8 MB)<input type="file" id="pdf" accept="application/pdf"></label><a id="documentLink" hidden>Descargar licencia</a><div id="fileMsg" role="status"></div><button type="button" id="saveLicense">Guardar licencia</button><div id="verifyLicense" hidden><small>Autenticidad pendiente de confirmación oficial.</small><a href="https://pescarecreativa.sernapesca.cl/validate-lic" target="_blank" rel="noopener noreferrer">Verificar en SERNAPESCA</a></div><a id="portal">Servicios SERNAPESCA ↗</a></details>':'')+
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
  const start=el('licenseStart');start.value=localStorage.getItem(Account.prefix+'start')||'';start.onchange=()=>{Account.guard();localStorage.setItem(Account.prefix+'start',start.value);refresh()};
  function refresh(){
    const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Santiago'}).format(new Date());
    const {status,officialPortal}=licenseStatus({today,start:localStorage.getItem(Account.prefix+'start'),expiry:localStorage.getItem(dateKey)});
    el('validity').textContent=status[0].toUpperCase()+status.slice(1);
    el('portal').href=officialPortal;
  }
  expiry.onchange=()=>{Account.guard();if(expiry.validity.valid)localStorage.setItem(dateKey,expiry.value);refresh()};
  el('saveLicense').onclick=()=>{Account.guard();if(!start.value||!expiry.value||start.value>expiry.value){el('fileMsg').textContent='Revisa las fechas de inicio y vencimiento antes de guardar.';return}localStorage.setItem(Account.prefix+'start',start.value);localStorage.setItem(dateKey,expiry.value);refresh();el('fileMsg').textContent='Licencia guardada en este dispositivo. Autenticidad pendiente de verificación oficial.';el('verifyLicense').hidden=false;};
  refresh();addEventListener('pageshow',refresh);setInterval(refresh,60000);
  panel.insertAdjacentHTML('afterend','<label>Apariencia <select id="appearance"><option value="auto">Automática</option><option value="light">Blanca</option><option value="dark">Oscura</option></select></label>');
  el('appearance').value=preference();
  el('appearance').onchange=e=>{localStorage.setItem(key,e.target.value);theme(e.target.value)};
  if(!Account.uid){
   panel.insertAdjacentHTML('beforeend','<details><summary>Mi perfil · '+(Account.client?'Ingresar por correo':'Solo en este navegador')+'</summary><form id="access"><input id="nickname" placeholder="Nombre" required maxlength="60">'+(Account.client?'<input type="email" id="mail" placeholder="Correo" required>':'Dispositivo compartido: cualquier persona con este navegador puede ver tus datos locales. Volver a abrir conservará la información.')+'<button>'+(Account.client?'Enviar enlace de acceso':'Guardar nombre')+'</button></form><span id="response"></span></details>');
   const greet=name=>{if(name)el('user').textContent='¡Hola, '+name+'! ¿Dónde pescamos hoy?'};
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
  for(const type of ['pdf','localAvatar']){
   if(type==='localAvatar'){
    el('panel').insertAdjacentHTML('beforeend','<details><summary>Foto de perfil local</summary><input id="localAvatar" type="file" accept="image/jpeg,image/png,image/webp"></details>');
    el('user').insertAdjacentHTML('beforebegin','<img hidden id="portrait" width="64" height="64" style="border-radius:50%;object-fit:cover" alt="Mi perfil">');
   }
   const id=Account.prefix+(type==='localAvatar'?'avatar':type), target=el(type==='pdf'?'documentLink':'portrait');
   function show(file){
    if(!file)return;
    const url=URL.createObjectURL(file.bytes instanceof ArrayBuffer?new Blob([file.bytes],{type:file.type}):file);
    if(type==='pdf'){target.href=url;target.download='licencia.pdf'}else target.src=url;
    target.hidden=false;
   }
   const read=store().get(id);read.onsuccess=()=>{show(read.result);if(type==='pdf'&&read.result&&!localStorage.getItem(Account.prefix+'start'))recognizeLicense(read.result.bytes)};
   el(type).onchange=async e=>{
    const file=e.target.files[0];if(!file)return;
    if(file.size>8388608||!(type==='pdf'?await file.slice(0,5).text()==='%PDF-':/^image\/(jpeg|png|webp)$/.test(file.type)))return alert('Formato incorrecto o archivo mayor de 8 MB.');
    const bytes=await file.arrayBuffer();Account.guard();const write=store().put({bytes,type:file.type},id);
    write.transaction.oncomplete=()=>{show(file);if(type==='pdf'){el('verifyLicense').hidden=false;recognizeLicense(bytes)}};write.transaction.onabort=fail;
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
      if(el("welcome")&&!document.querySelector("details[open],dialog[open]"))location.reload();
      else{
        const update=document.createElement("button");
        update.textContent="Nueva versión · Guardar cambios antes de recargar";
        update.onclick=()=>location.reload();
        document.body.prepend(update);
      }
    },{once:true});
  }
}

// Consulta preventiva al inicio, solo con permiso de ubicación.
if(el('weatherStatus')){
 const status=el('weatherStatus');
 status.textContent='Consultando tiempo local…';
 const gate=document.createElement('dialog');gate.className='weatherDialog';gate.innerHTML='<h2>Tiempo local</h2><p>Consultando avisos meteorológicos…</p><form method="dialog"><button>Continuar sin esperar</button></form>';document.body.append(gate);gate.showModal();let dismissed=false;gate.addEventListener('close',()=>{dismissed=true});const unavailable=()=>{status.textContent='Tiempo local sin verificar · activa la ubicación';if(gate.open)gate.close();};const deadline=setTimeout(unavailable,9000);
 const loadWeather=async (coords,reference=false)=>{
 try{
 const url=new URL('https://api.open-meteo.com/v1/forecast');
 url.search=new URLSearchParams({latitude:coords.latitude,longitude:coords.longitude,hourly:'weather_code,wind_speed_10m,wind_gusts_10m,rain,snowfall,temperature_2m',forecast_hours:'12',current:'weather_code,is_day',timezone:'auto'});
 const response=await fetch(url,{signal:(typeof AbortSignal.timeout==='function'?AbortSignal.timeout(12000):undefined)});if(!response.ok)throw Error();const {hourly:h,current}=await response.json();
 if(current&&Number.isFinite(current.weather_code)){const n=current.weather_code;document.documentElement.dataset.sky=n>=95?'storm':[71,73,75,77,85,86].includes(n)?'snow':n>=51?'rain':n>=45?'fog':n>=1?'cloud':'clear';document.documentElement.dataset.skyNight=current.is_day===0?'yes':'no';const sky=document.createElement('div');sky.className='weatherSky';sky.setAttribute('aria-hidden','true');sky.innerHTML='<i></i><i></i>';document.body.prepend(sky);const head=document.querySelector('body > header');if(head){head.style.setProperty('position','relative','important');head.style.setProperty('z-index','2','important');}document.body.style.setProperty('background','transparent','important');sky.style.setProperty('z-index','0','important');}if(!h?.time?.length)throw Error();
 const risks=new Set();for(let i=0;i<h.time.length;i++){if([95,96,99].includes(h.weather_code[i]))risks.add('Posible tormenta eléctrica');if(h.wind_speed_10m[i]>=40||h.wind_gusts_10m[i]>=60)risks.add('Viento fuerte o ráfagas');if(h.rain[i]>=10)risks.add('Lluvia intensa');if(h.snowfall[i]>0)risks.add('Posible nevada');if(h.temperature_2m[i]<=0)risks.add('Posible helada');}
 status.textContent=(reference?'Paillaco · referencia sin GPS · ':'Tiempo local · ')+(risks.size?'Aviso preventivo meteorológico':'Pronóstico consultado · sin umbrales detectados');
 clearTimeout(deadline);if(risks.size&&!dismissed&&gate.open){const d=gate;d.innerHTML='<h2>Aviso meteorológico</h2><p id="weatherRisks"></p><p>Estimación preventiva para las próximas 12 horas. Fuente: Open-Meteo. No es una alerta oficial. Verifica DMC y SENAPRED antes de salir.</p><p><a href="https://www.meteochile.gob.cl/" target="_blank" rel="noopener">DMC</a> · <a href="https://senapred.cl/" target="_blank" rel="noopener">SENAPRED</a></p><form method="dialog"><button>Entendido</button></form>';d.querySelector('#weatherRisks').textContent=[...risks].join(' · ');}else if(gate.open)gate.close();
 }catch{clearTimeout(deadline);unavailable()}
 };
 const fallback=()=>loadWeather({latitude:-40.07,longitude:-72.87},true);
 if(!navigator.geolocation)fallback();else navigator.geolocation.getCurrentPosition(({coords})=>loadWeather(coords),fallback,{timeout:1800,maximumAge:300000});
}

if(el('homeLicense')){
 const updateLicense=()=>{
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Santiago'}).format(new Date());
 const {status}=licenseStatus({today,start:localStorage.getItem(Account.prefix+'start'),expiry:localStorage.getItem(Account.prefix+'expiry')});
 el('homeLicense').textContent='Licencia · '+status[0].toUpperCase()+status.slice(1);const colors=status==='vigente'?['#14532d','#dcfce7']:status==='vencida'?['#991b1b','#fee2e2']:status==='próxima a vencer'?['#854d0e','#fef3c7']:['#374151','#e5e7eb'];el('homeLicense').style.setProperty('color',colors[0],'important');el('homeLicense').style.setProperty('background',colors[1],'important');el('homeLicense').style.setProperty('border-color',colors[0],'important');
 el('homeLicense').title='Estado según fecha registrada, sin verificación oficial. Toca para gestionar en Mi perfil.';
 };updateLicense();addEventListener('pageshow',updateLicense);setInterval(updateLicense,60000);
}

async function recognizeLicense(bytes){
 const msg=el('fileMsg');msg.textContent='Leyendo fechas del PDF…';
 try{
 const pdfjs=await import('https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs');
 pdfjs.GlobalWorkerOptions.workerSrc='https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs';
 const pdf=await pdfjs.getDocument({data:new Uint8Array(bytes.slice(0)),isEvalSupported:false}).promise;
 let text='';for(let i=1;i<=Math.min(pdf.numPages,20);i++){const page=await pdf.getPage(i);text+=' '+(await page.getTextContent()).items.map(x=>x.str||'').join(' ')}await pdf.destroy();
 const dates=extractLicenseDates(text);if(!dates.start||!dates.expiry||dates.start>dates.expiry)throw Error('dates');
 msg.textContent='Fechas detectadas: '+dates.start+' a '+dates.expiry+'. Confirma que coincidan con el documento.';
 const button=document.createElement('button');button.type='button';button.textContent='Usar fechas detectadas';msg.append(button);button.onclick=()=>{Account.guard();el('licenseStart').value=dates.start;el('expiry').value=dates.expiry;msg.textContent='Fechas incorporadas. Presiona Guardar licencia.'};
 }catch{msg.textContent='No fue posible reconocer ambas fechas. Revisa el PDF e ingrésalas manualmente.'}
}
