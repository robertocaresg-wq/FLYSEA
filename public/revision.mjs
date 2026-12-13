import {licenseStatus,extractLicenseDates,suggestsBothWaters} from './licencias.mjs';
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
const loginChoice=localStorage.getItem('flysea-login-theme');
if(loginChoice && Account.uid){
 localStorage.setItem(key,loginChoice);
 localStorage.removeItem('flysea-login-theme');
}
const preference=()=>localStorage.getItem(key)||localStorage.getItem('flysea-appearance')||'auto';
theme(preference());
system.onchange=()=>theme(preference());
function ageExemption(today,birth,resident){if(!resident||!/^\d{4}-\d{2}-\d{2}$/.test(birth||'')||birth>today)return false;const d=new Date(birth+'T00:00:00Z');if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==birth)return false;const age=+today.slice(0,4)-+birth.slice(0,4)-(today.slice(5)<birth.slice(5)?1:0);return age<12||age>65;}
const exempt=today=>ageExemption(today,localStorage.getItem(Account.prefix+'birth'),localStorage.getItem(Account.prefix+'resident')==='yes');
const waters={sea:"Mar",inland:"Ríos y lagos"};
const sharedKey=Account.prefix+"sharedLicense";
const sharedWater=()=>["sea","inland"].find(w=>w===localStorage.getItem(sharedKey));
const legacyKey=Account.prefix+"licenseWater";
// Una licencia anterior conserva sus claves y su PDF al asignarle un ambiente.
function licensePrefix(water){
 return localStorage.getItem(legacyKey)===water ? Account.prefix : Account.prefix+"license-"+water+"-";
}
const localDay=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Santiago"}).format(new Date());
function statusFor(water){
 const prefix=licensePrefix(sharedWater()||water),today=localDay();
 const expiry=localStorage.getItem(prefix+"expiry");
 const {status}=licenseStatus({today,start:localStorage.getItem(prefix+"start"),expiry});
 const label=status[0].toUpperCase()+status.slice(1);
 return exempt(today)?"Exención por edad declarada":label+(expiry?" · "+expiry.split("-").reverse().join("/"):"")+(sharedWater()?" · Ambas modalidades":"");
}
function licenseForm(water){
 const suffix=water==="sea"?"":"Inland";
 return `<details class="waterLicense" id="licencia-${water}">
  <summary>${waters[water]}<span id="validity${suffix}"></span></summary>
  <button type="button" hidden id="linked${suffix}">Ver y editar la licencia compartida</button>
  <div id="editor${suffix}">
  <label>Cobertura de la licencia<select id="coverage${suffix}">
   <option value="single">Solo ${waters[water].toLowerCase()}</option>
   <option value="both">Mar y aguas continentales</option>
  </select></label>
  <small id="suggestion${suffix}" role="status"></small>
  <label>Inicio de vigencia<input type="date" id="licenseStart${suffix}"></label>
  <label>Vencimiento<input type="date" id="expiry${suffix}"></label>
  <label>Adjuntar PDF local (hasta 8 MB)<input type="file" id="pdf${suffix}" accept="application/pdf" disabled></label>
  <a id="documentLink${suffix}" hidden>Descargar licencia de ${waters[water].toLowerCase()}</a>
  <div id="fileMsg${suffix}" role="status"></div>
  <button type="button" id="saveLicense${suffix}">Guardar licencia de ${waters[water].toLowerCase()}</button>
  <div id="verifyLicense${suffix}" hidden><small>Autenticidad pendiente de confirmación oficial.</small><a href="https://pescarecreativa.sernapesca.cl/validate-lic" target="_blank" rel="noopener noreferrer">Verificar en SERNAPESCA</a></div>
  </div>
 </details>`;
}
const licenseForms=`<div id="licenses"><b>Licencias de pesca</b>
 <small>Si tu licencia cubre mar y aguas continentales, abre una ficha y selecciona ambos ambientes en Cobertura. Fechas declaradas en este dispositivo, sin verificación oficial. Aviso desde 30 días antes.</small>
 <div id="legacyLicense" hidden></div>
 ${licenseForm("sea")}${licenseForm("inland")}`;
const panel=el('panel');
if(panel){
 const home=!!el('user');
 panel.innerHTML=(home?licenseForms+'<details><summary>Exención por edad · Cédula de identidad</summary><small>Chilenos o extranjeros residentes menores de 12 o mayores de 65 años. También hay exención por inscripción en el Registro Nacional de la Discapacidad. Aquí solo se declara la edad. Lectura local, sin verificación oficial.</small><label>Adjuntar cédula (foto o PDF)<input id="identityFile" type="file" accept="image/*,application/pdf"></label><label>Fecha de nacimiento<input id="birth" type="date"></label><label><input id="resident" type="checkbox"> Soy chileno/a o extranjero/a residente</label><button type="button" id="saveExemption">Guardar exención</button><button type="button" id="removeExemption">Quitar exención</button><p id="identityMsg" role="status"></p></details><a id="portal">Servicios SERNAPESCA ↗</a></div>':'')+
 '<details><summary>Seguridad · <strong id="securityStatus" aria-live="polite">Consultando…</strong></summary><p id="securityInfo" role="status"></p><button type="button" id="securityRefresh">Actualizar condiciones</button><p>Alertas oficiales: sin integración automática verificada. Consulta las fuentes antes de salir.</p> <div id="sources"></div><small>Pesca recreativa · fuentes revisadas el 13/12/2026. Verifica la resolución del sector y las modificaciones posteriores.</small><div id="laws"></div></details>';
 function link(id,label,url){
   const a=document.createElement('a');a.href=url;a.target='_blank';a.rel='noopener noreferrer';a.textContent=label+' ↗';el(id).append(a);
 }
 for(const [label,url] of Object.entries(sources)) link('sources',label,url);
  link('sources','DMC · Canal oficial RSS','https://archivos.meteochile.gob.cl/portaldmc/rss/rss.php');
  link('sources','SENAPRED · Alertas vigentes','https://senapred.cl/alertas/');
  link('sources','Armada · Avisos de temporal y marejadas','https://meteoarmada.directemar.cl/meteo/site/edic/base/port/inicio_liviana.html');
  link('sources','DIRECTEMAR · Situación portuaria','https://sitport.directemar.cl/#/general');
 let securityRequest=0;
 async function refreshSecurity(){
 const request=++securityRequest,status=el('securityStatus'),info=el('securityInfo');
 status.textContent='Consultando…';status.style.setProperty('color','#9ca3af','important');info.textContent='Consultando ubicación y pronóstico.';
 try{
 const coords=await new Promise((resolve,reject)=>{if(!navigator.geolocation)return reject(Error('Ubicación no disponible'));navigator.geolocation.getCurrentPosition(p=>resolve(p.coords),()=>reject(Error('Activa el permiso de ubicación')),{timeout:5000,maximumAge:300000});});
 const url=new URL('https://api.open-meteo.com/v1/forecast');url.search=new URLSearchParams({latitude:coords.latitude,longitude:coords.longitude,hourly:'weather_code,wind_speed_10m,wind_gusts_10m,rain,snowfall,temperature_2m',forecast_hours:'12',timezone:'auto'});
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),10000);let h;
 try{const response=await fetch(url,{signal:controller.signal,cache:'no-store'});if(!response.ok)throw Error('Pronóstico no disponible');h=(await response.json()).hourly;}finally{clearTimeout(timer);}
 const fields=['weather_code','wind_speed_10m','wind_gusts_10m','rain','snowfall','temperature_2m'];
 if(!h?.time?.length||!fields.every(k=>Array.isArray(h[k])&&h[k].length===h.time.length&&h[k].every(Number.isFinite)))throw Error('Pronóstico incompleto');
 const risks=new Set();for(let i=0;i<h.time.length;i++){if([95,96,99].includes(h.weather_code[i]))risks.add('Posible tormenta eléctrica');if(h.wind_speed_10m[i]>=40||h.wind_gusts_10m[i]>=60)risks.add('Viento fuerte o ráfagas');if(h.rain[i]>=10)risks.add('Lluvia intensa');if(h.snowfall[i]>0)risks.add('Posible nevada');if(h.temperature_2m[i]<=0)risks.add('Posible helada');}
 if(request!==securityRequest)return;
 status.textContent=risks.size?'Precaución meteorológica':'Pronóstico consultado';status.style.setProperty('color',risks.size?'#ca8a04':'#9ca3af','important');info.textContent=(risks.size?[...risks].join(' · '):'Sin umbrales preventivos detectados')+' · Open-Meteo · '+new Date().toLocaleString('es-CL')+' · No confirma ausencia de alertas oficiales ni seguridad para pescar.';
 }catch(e){if(request!==securityRequest)return;status.textContent='Información no disponible';status.style.setProperty('color','#9ca3af','important');info.textContent=(e.name==='AbortError'?'Tiempo de consulta agotado':e.message)+' · Alertas oficiales no verificadas.';}
 }
 el('securityRefresh').onclick=refreshSecurity;refreshSecurity();addEventListener('pageshow',e=>{if(e.persisted)refreshSecurity();});

 fetch('./fuentes-oficiales.json').then(r=>r.json()).then(({sources})=>{
   for(const {id,url} of sources) if(['temporadas','medidas 2026–27','normativa','alertas'].includes(id))link(id==='alertas'?'sources':'laws',id,url);
 }).catch(()=>link('laws','SUBPESCA','https://www.subpesca.cl/'));
 if(home){
  function refresh(){
    const source=sharedWater();
    for(const water of Object.keys(waters)){
      const suffix=water==="sea"?"":"Inland";
      const linked=!!source&&source!==water;
      el("editor"+suffix).hidden=linked;
      el("linked"+suffix).hidden=!linked;
      el("linked"+suffix).onclick=()=>{
        const target=el("licencia-"+sharedWater());
        target.open=true;
        target.scrollIntoView();
      };
    }
    el("validity").textContent=statusFor("sea");
    el("validityInland").textContent=statusFor("inland");
  }
  el("portal").href="https://pescarecreativa.sernapesca.cl/";
  for(const water of Object.keys(waters)){
    const field=name=>el(name+(water==="sea"?"":"Inland"));
    const prefix=licensePrefix(water);
    const start=field("licenseStart"),expiry=field("expiry"),msg=field("fileMsg");
    const coverage=field("coverage");
    coverage.value=sharedWater()===water?"both":"single";
    const updateLabel=()=>field("saveLicense").textContent=coverage.value==="both"?"Guardar para ambas modalidades":"Guardar licencia de "+waters[water].toLowerCase();
    coverage.onchange=updateLabel;
    updateLabel();
    start.value=localStorage.getItem(prefix+"start")||"";
    expiry.value=localStorage.getItem(prefix+"expiry")||"";
    field("verifyLicense").hidden=!expiry.value;
    field("saveLicense").onclick=()=>{
      Account.guard();
      if(!start.value||!expiry.value||start.value>expiry.value){
        msg.textContent="Revisa las fechas de inicio y vencimiento antes de guardar.";
        return;
      }
      coverage.readToken=null;
      const both=coverage.value==="both";
      if(both&&sharedWater()!==water){
        const other=water==="sea"?"inland":"sea";
        const existing=localStorage.getItem(licensePrefix(other)+"expiry");
        if(!confirm("¿Confirmas que esta licencia cubre mar y aguas continentales?"+(existing?" La otra ficha se conservará y volverá a mostrarse si eliges una sola modalidad.":"")))return;
      }
      if(both)localStorage.setItem(sharedKey,water);
      else if(sharedWater()===water)localStorage.removeItem(sharedKey);
      field("suggestion").textContent="";
      localStorage.setItem(prefix+"start",start.value);
      localStorage.setItem(prefix+"expiry",expiry.value);
      localStorage.setItem(prefix+"reviewed","yes");
      refresh();
      msg.textContent=both?"Licencia guardada para mar y aguas continentales.":"Licencia de "+waters[water].toLowerCase()+" guardada en este dispositivo.";
      field("verifyLicense").hidden=false;
    };
    const details=el("licencia-"+water);
    if(location.hash==="#"+details.id){
      details.open=true;
      requestAnimationFrame(()=>details.scrollIntoView());
    }
  }
  function legacy(file){
    if(localStorage.getItem(legacyKey))return;
    const start=localStorage.getItem(Account.prefix+"start"),end=localStorage.getItem(Account.prefix+"expiry");
    if(!file&&!start&&!end)return;
    const box=el("legacyLicense");
    box.hidden=false;
    box.replaceChildren();
    const label=document.createElement("b");
    label.textContent="Licencia anterior · ambiente pendiente";
    box.append(label);
    const info=document.createElement("div");
    info.textContent=[start,end].filter(Boolean).join(" – ");
    box.append(info);
    if(file){
      const link=document.createElement("a");
      link.href=URL.createObjectURL(file.bytes?new Blob([file.bytes],{type:"application/pdf"}):file);
      link.download="licencia-anterior.pdf";link.textContent="Consultar PDF anterior";box.append(link);
    }
    for(const [water,name] of Object.entries(waters)){
      const assign=document.createElement("button");
      assign.type="button";assign.textContent="Asignar a "+name;
      assign.onclick=()=>{
        Account.guard();
        const prefix=licensePrefix(water);
        if(localStorage.getItem(prefix+"expiry")||!el(water==="sea"?"documentLink":"documentLinkInland").hidden){
          info.textContent="Ya hay una licencia en ese ambiente. Se conservan ambos registros.";return;
        }
        if(!confirm("¿Asignar la licencia anterior a "+name+"? Se recargará el perfil. Guarda antes cualquier edición pendiente."))return;
        localStorage.setItem(legacyKey,water);
        history.replaceState(null,"","#licencia-"+water);
        location.reload();
      };
      box.append(assign);
    }
  }
  legacy();
  if(location.hash==="#licenses")requestAnimationFrame(()=>el("licenses").scrollIntoView());
  const birth=el('birth'),resident=el('resident'),im=el('identityMsg');birth.value=localStorage.getItem(Account.prefix+'birth')||'';resident.checked=localStorage.getItem(Account.prefix+'resident')==='yes';
  el('identityFile').onchange=async e=>{const f=e.target.files[0];if(!f)return;im.textContent='Leyendo documento localmente…';try{if(f.size>8388608)throw Error();let text='';if(f.type==='application/pdf'){const p=await import('https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/legacy/build/pdf.min.mjs');p.GlobalWorkerOptions.workerSrc='https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/legacy/build/pdf.worker.min.mjs';const doc=await p.getDocument({data:new Uint8Array(await f.arrayBuffer()),isEvalSupported:false}).promise;for(let i=1;i<=Math.min(doc.numPages,2);i++)text+=(await (await doc.getPage(i)).getTextContent()).items.map(x=>x.str).join(' ')+' ';}else if(f.type.startsWith('image/')&&'TextDetector' in window){text=(await new window.TextDetector().detect(await createImageBitmap(f))).map(x=>x.rawValue).join(' ');}const m=text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').match(/(?:fecha de nacimiento|nacimiento)\s*:?\s*(\d{1,2})[ ./-]+(\d{1,2}|ENE|FEB|MAR|ABR|MAY|JUN|JUL|AGO|SEP|OCT|NOV|DIC)[ ./-]+(\d{4})/i);if(!m)throw Error();const month=/^\d+$/.test(m[2])?+m[2]:['ENE','FEB','MAR','ABR','MAY','JUN','JUL','AGO','SEP','OCT','NOV','DIC'].indexOf(m[2].toUpperCase())+1;birth.value=m[3]+'-'+String(month).padStart(2,'0')+'-'+m[1].padStart(2,'0');im.textContent='Confirma la fecha detectada. No se conserva la imagen.';}catch{im.textContent='No fue posible leer la fecha automáticamente. Ingresa la fecha de nacimiento manualmente.';}finally{e.target.value='';}};
  el('saveExemption').onclick=()=>{Account.guard();const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Santiago'}).format(new Date());if(!ageExemption(today,birth.value,resident.checked)){im.textContent='No cumple los requisitos de exención por edad o faltan datos.';return;}localStorage.setItem(Account.prefix+'birth',birth.value);localStorage.setItem(Account.prefix+'resident','yes');im.textContent='Exención declarada guardada. Identidad sin verificación oficial.';refresh();};
  el('removeExemption').onclick=()=>{Account.guard();localStorage.removeItem(Account.prefix+'birth');localStorage.removeItem(Account.prefix+'resident');birth.value='';resident.checked=false;im.textContent='Exención eliminada.';refresh();};
  refresh();addEventListener('pageshow',refresh);setInterval(refresh,60000);
  panel.insertAdjacentHTML('afterend','<label>Apariencia <select id="appearance"><option value="auto">Automática</option><option value="light">Blanca</option><option value="dark">Oscura</option></select></label>');
  el('appearance').value=preference();
  el('appearance').onchange=e=>{localStorage.setItem(key,e.target.value);localStorage.setItem('flysea-appearance',e.target.value);theme(e.target.value)};
  files(legacy,refresh);
 }
}
function files(legacy,refreshProfile){
 const req=indexedDB.open('flysea-documents',1);
 req.onupgradeneeded=()=>req.result.createObjectStore('docs');
 const fail=(target=el)=>target('fileMsg').textContent='No se pudo acceder al archivo local.';
 req.onerror=()=>{fail();fail(name=>el(name+'Inland'))};
 req.onsuccess=()=>{
  const store=()=>req.result.transaction('docs','readwrite').objectStore('docs');
  const old=store().get(Account.prefix+"pdf");
  old.onsuccess=()=>legacy(old.result);
  for(const type of ['pdf','pdfInland','localAvatar']){
   const isPDF=type!=="localAvatar";
   const field=name=>el(name+(type==="pdfInland"?"Inland":""));
   const water=type==="pdfInland"?"inland":"sea";
   if(type==='localAvatar'){
    el('panel').insertAdjacentHTML('beforeend','<details><summary>Foto de perfil opcional</summary><p>La nueva foto se comparte con Administración como miniatura.</p><input id="localAvatar" type="file" accept="image/jpeg,image/png,image/webp"></details>');
    el('user').insertAdjacentHTML('beforebegin','<img hidden id="portrait" width="64" height="64" style="border-radius:50%;object-fit:cover" alt="Mi perfil">');
   }
   if(type==='localAvatar'){
     el('licenses').after(el(type).closest('details'));
     if(window.member?.photo){el('portrait').src=window.member.photo;el('portrait').hidden=false;el('avatar').hidden=true}
   }
   const prefix=licensePrefix(water);
   const id=isPDF?prefix+"pdf":Account.prefix+"avatar",target=isPDF?field("documentLink"):el("portrait");
   function show(file){
    if(!file)return;
    const url=URL.createObjectURL(file.bytes instanceof ArrayBuffer?new Blob([file.bytes],{type:file.type}):file);
    if(isPDF){
      if(target.href)URL.revokeObjectURL(target.href);
      target.href=url;target.download="licencia-"+water+".pdf";
      field("verifyLicense").hidden=false;
    }else target.src=url;
    target.hidden=false;
   }
   const read=store().get(id);
   if(isPDF)read.onerror=()=>fail(field);
   read.onsuccess=()=>{
     show(read.result);
     if(isPDF){
       field("pdf").disabled=false;
       if(read.result?.bytes&&!sharedWater()&&!localStorage.getItem(prefix+"reviewed"))recognizeLicense(read.result.bytes,field,true);
     }
   };
   el(type).onchange=async e=>{
    const file=e.target.files[0];if(!file)return;
    if(file.size>8388608||!(isPDF?await file.slice(0,5).text()==='%PDF-':/^image\/(jpeg|png|webp)$/.test(file.type)))return alert('Formato incorrecto o archivo mayor de 8 MB.');
    if(type==='localAvatar'){
      try{
        const image=await createImageBitmap(file);
        const side=Math.min(image.width,image.height);
        const canvas=document.createElement('canvas');canvas.width=canvas.height=160;
        canvas.getContext('2d').drawImage(image,(image.width-side)/2,(image.height-side)/2,side,side,0,0,160,160);
        image.close();
        const result=await Account.client.rpc('fs_access',{picture:canvas.toDataURL('image/jpeg',0.8)});
        if(result.error||!result.data)throw Error();
        el('avatar').hidden=true;
      }catch{return alert('No se pudo guardar la foto. Revisa el formato y la conexión.')}
    }
    const bytes=await file.arrayBuffer();Account.guard();const write=store().put({bytes,type:file.type},id);
    write.transaction.oncomplete=()=>{show(file);if(isPDF){
      localStorage.removeItem(prefix+"reviewed");
      if(sharedWater()===water)field("coverage").value="single";
      field("coverage").onchange();
      field("suggestion").textContent="";
      if(sharedWater()===water){localStorage.removeItem(sharedKey);refreshProfile();}
      recognizeLicense(bytes,field);
    }};write.transaction.onabort=()=>fail(field);
   };
  }
 };
}
window.showRisk=(host,rows)=>{
 const box=document.createElement('div');box.className='risk';box.textContent=forecastRisk(rows);host.prepend(box);
};
const worker=navigator.serviceWorker;
const buildVersion=new URL(import.meta.url).searchParams.get("v");
const refreshVersion=el("refreshVersion");
function offerRefresh(){
  if(el("versionNotice"))return;
  const notice=document.createElement("div");
  notice.id="versionNotice";
  notice.style.cssText="position:fixed;z-index:20000;top:env(safe-area-inset-top,0px);left:0;right:0;display:flex;align-items:center;justify-content:center;gap:12px;background:#14243c;color:white;padding:12px;font:15px system-ui";
  notice.textContent="Nueva versión disponible. Guarda tus cambios antes de recargar.";
  for(const label of ["Recargar","Luego"]){
    const button=document.createElement("button");
    button.type="button";
    button.style.cssText="width:auto;margin:0;padding:8px;font-size:14px";
    button.textContent=label;
    button.onclick=()=>label==="Luego"?notice.remove():location.reload();
    notice.append(button);
  }
  document.body.append(notice);
}
if(worker){
  const askVersion=()=>worker.controller?.postMessage("flysea-version");
  worker.addEventListener("message",event=>{
    if(event.source===worker.controller && event.data?.type==="flysea-version" &&
       event.data.cacheName!=="flysea-shell-"+buildVersion.replace(/\.(\d+)$/,"-$1"))offerRefresh();
  });
  worker.addEventListener("controllerchange",askVersion);
  async function checkUpdate(){
    if(document.visibilityState!=="visible")return;
    askVersion();
    if(navigator.onLine){
      try{await (await worker.getRegistration())?.update()}catch{}
    }
  }
  document.addEventListener("visibilitychange",checkUpdate);
  window.addEventListener("pageshow",checkUpdate);
  askVersion();
}
if(refreshVersion)refreshVersion.onclick=async()=>{
  refreshVersion.disabled=true;
  refreshVersion.textContent="Comprobando…";
  try{
    const response=await fetch("./index.html?check=version",{cache:"no-store"});
    if(!response.ok)throw Error();
    const html=await response.text();
    if(!navigator.onLine || !html.includes("revision.mjs?v="))throw Error();
    if(!html.includes("revision.mjs?v="+buildVersion+'"'))return location.reload();
    refreshVersion.textContent="Versión "+buildVersion+" al día";
    await (await worker?.getRegistration())?.update();
  }catch{
    refreshVersion.textContent="Sin verificar · Reintentar";
  }finally{refreshVersion.disabled=false}
};

// Consulta preventiva al inicio, solo con permiso de ubicación.
if(el('weatherStatus')){
 const status=el('weatherStatus');
 status.textContent='◷ Consultando tiempo local…';
 const gate=document.createElement('dialog');gate.className='weatherDialog';gate.innerHTML='<h2>Tiempo local</h2><p>Consultando avisos meteorológicos…</p><form method="dialog"><button>Continuar sin esperar</button></form>';document.body.append(gate);let dismissed=false;gate.addEventListener('close',()=>{dismissed=true});const unavailable=()=>{status.textContent='⚠ Tiempo local sin verificar · activa la ubicación';status.style.setProperty('color','#cbd5e1','important');if(gate.open)gate.close();};const deadline=setTimeout(unavailable,25000);
 const loadWeather=async (coords,reference=false)=>{
 try{
 const url=new URL('https://api.open-meteo.com/v1/forecast');
 url.search=new URLSearchParams({latitude:coords.latitude,longitude:coords.longitude,hourly:'weather_code,wind_speed_10m,wind_gusts_10m,rain,snowfall,temperature_2m',forecast_hours:'12',current:'weather_code,is_day',timezone:'auto'});
 const response=await fetch(url,{signal:(typeof AbortSignal.timeout==='function'?AbortSignal.timeout(12000):undefined)});if(!response.ok)throw Error();const {hourly:h,current}=await response.json();
 if(current&&Number.isFinite(current.weather_code)){const n=current.weather_code;document.documentElement.dataset.sky=n>=95?'storm':[71,73,75,77,85,86].includes(n)?'snow':n>=51?'rain':n>=45?'fog':n>=1?'cloud':'clear';document.documentElement.dataset.skyNight=current.is_day===0?'yes':'no';const sky=document.createElement('div');sky.className='weatherSky';sky.setAttribute('aria-hidden','true');sky.innerHTML='<i></i><i></i>';document.body.prepend(sky);const head=document.querySelector('body > header');if(head){head.style.setProperty('position','relative','important');head.style.setProperty('z-index','2','important');}document.body.style.setProperty('background','transparent','important');sky.style.setProperty('z-index','0','important');}if(!h?.time?.length)throw Error();
 const risks=new Set();for(let i=0;i<h.time.length;i++){if([95,96,99].includes(h.weather_code[i]))risks.add('Posible tormenta eléctrica');if(h.wind_speed_10m[i]>=40||h.wind_gusts_10m[i]>=60)risks.add('Viento fuerte o ráfagas');if(h.rain[i]>=10)risks.add('Lluvia intensa');if(h.snowfall[i]>0)risks.add('Posible nevada');if(h.temperature_2m[i]<=0)risks.add('Posible helada');}
 if(!reference){try{const marine=await fetch('https://marine-api.open-meteo.com/v1/marine?'+new URLSearchParams({latitude:coords.latitude,longitude:coords.longitude,hourly:'wave_height',forecast_hours:'12',cell_selection:'nearest'}),{signal:typeof AbortSignal.timeout==='function'?AbortSignal.timeout(4000):undefined});if(marine.ok){const m=await marine.json();const distance=111*Math.hypot(m.latitude-coords.latitude,(m.longitude-coords.longitude)*Math.cos(coords.latitude*Math.PI/180));const waves=(m.hourly?.wave_height||[]).filter(Number.isFinite);if(distance<=8&&waves.length&&Math.max(...waves)>=2.5)risks.add('Oleaje elevado (modelo marino)');}}catch{}}
 status.textContent=(reference?'Paillaco · referencia sin GPS · ':'Tiempo local · ')+(risks.size?'Aviso preventivo meteorológico':'Pronóstico consultado · sin umbrales detectados');
 clearTimeout(deadline);if(!risks.size){status.style.setProperty('color','#86efac','important');status.textContent='✓ '+status.textContent;}if(risks.size){status.textContent=(reference?'Paillaco · referencia sin GPS · ':'')+[...risks].join(' · ');const severe=risks.has('Posible tormenta eléctrica');status.style.setProperty('color',severe?'#ff8888':'#ffd166','important');status.style.setProperty('border','1px solid currentColor','important');status.replaceChildren();const icons={'Posible tormenta eléctrica':'⚡','Viento fuerte o ráfagas':'≋','Lluvia intensa':'☂','Posible nevada':'❄','Posible helada':'❄','Oleaje elevado (modelo marino)':'≈'};for(const risk of risks){const item=document.createElement('span');item.style.cssText='display:inline-flex;align-items:center;gap:6px;margin:3px 6px';const icon=document.createElement('span');icon.setAttribute('aria-hidden','true');icon.style.cssText='font-size:40px;line-height:1;flex-shrink:0';icon.textContent=icons[risk]||'⚠';item.append(icon,document.createTextNode(risk));status.append(item);}if(reference)status.append(document.createTextNode(' · Paillaco (referencia sin GPS)'));const detail=document.createElement('details');const summary=document.createElement('summary');summary.textContent='Aviso preventivo · próximas 12 horas';const p=document.createElement('p');p.textContent='Estimación Open-Meteo, no alerta oficial. Consulta DMC y SENAPRED antes de salir.';detail.append(summary,p);for(const [name,url] of [['DMC','https://www.meteochile.gob.cl/'],['SENAPRED','https://senapred.cl/alertas/']]){const a=document.createElement('a');a.href=url;a.target='_blank';a.rel='noopener';a.textContent=name;detail.append(a,document.createTextNode(' · '));}status.parentElement.append(detail);}gate.remove();
 }catch{clearTimeout(deadline);unavailable()}
 };
 const fallback=()=>loadWeather({latitude:-40.07,longitude:-72.87},true);
 if(!navigator.geolocation)fallback();else navigator.geolocation.getCurrentPosition(({coords})=>loadWeather(coords),fallback,{timeout:7000,maximumAge:300000});
}

if(el('homeLicense')){
 const regulations=document.createElement('a');
 regulations.href="https://www.sernapesca.cl/manuales_y_publicaciones/temporadas-de-pesca-recreativa-en-chile/";
 regulations.target="_blank";regulations.rel="noopener noreferrer";
 regulations.textContent="Pesca recreativa · temporadas y vedas oficiales ↗";
 regulations.style.display="block";
 el('homeLicense').after(regulations);
 const updateLicense=()=>{
   for(const [water,name] of Object.entries(waters)){
     const link=el("homeLicense-"+water);
     if(link)link.textContent=name+" · "+statusFor(water);
   }
   const pending=!localStorage.getItem(legacyKey)&&(localStorage.getItem(Account.prefix+"start")||localStorage.getItem(Account.prefix+"expiry"));
   el("legacyHint").hidden=!pending;
 };
 updateLicense();addEventListener("pageshow",updateLicense);setInterval(updateLicense,60000);
}
const currentWater=el("modeLicense");
if(currentWater){
 const water=document.body.dataset.page==="sea"?"sea":"inland";
 currentWater.href="./perfil.html#licencia-"+water;
 const update=()=>currentWater.textContent="Licencia de "+waters[water].toLowerCase()+" · "+statusFor(water);
 update();addEventListener("pageshow",update);
}
async function recognizeLicense(bytes,field,stored=false){
 const coverage=field("coverage"),token=Symbol();
 coverage.readToken=token;
 const saved=stored&&field("licenseStart").value;
 coverage.oninput=()=>{coverage.readToken=null;if(msg.textContent.startsWith("Leyendo"))msg.textContent="Revisa las fechas antes de guardar."};
 const msg=field('fileMsg');if(!saved)msg.textContent='Leyendo fechas del PDF…';
 try{
 const pdfjs=await import('https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs');
 pdfjs.GlobalWorkerOptions.workerSrc='https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs';
 const pdf=await pdfjs.getDocument({data:new Uint8Array(bytes.slice(0)),isEvalSupported:false}).promise;
 let text='';for(let i=1;i<=Math.min(pdf.numPages,20);i++){const page=await pdf.getPage(i);text+=' '+(await page.getTextContent()).items.map(x=>x.str||'').join(' ')}await pdf.destroy();
 if(coverage.readToken!==token)return;
 if(suggestsBothWaters(text)){
   coverage.value="both";
   coverage.onchange();
   field("suggestion").textContent="El PDF menciona ambos ambientes. Revisa la cobertura y guarda para confirmarla.";
 }
 if(saved)return;
 const dates=extractLicenseDates(text);if(!dates.start||!dates.expiry||dates.start>dates.expiry)throw Error('dates');
 msg.textContent='Fechas detectadas: '+dates.start+' a '+dates.expiry+'. Confirma que coincidan con el documento.';
 const button=document.createElement('button');button.type='button';button.textContent='Usar fechas detectadas';msg.append(button);button.onclick=()=>{Account.guard();field('licenseStart').value=dates.start;field('expiry').value=dates.expiry;msg.textContent='Fechas incorporadas. Presiona Guardar licencia.'};
 }catch{if(!saved&&coverage.readToken===token)msg.textContent='No fue posible reconocer ambas fechas. Revisa el PDF e ingrésalas manualmente.'}
}
