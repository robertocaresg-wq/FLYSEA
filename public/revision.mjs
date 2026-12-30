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
const appearance=el("appearance");
function syncTheme(){
 const value=preference();
 if(appearance)appearance.value=value;
 theme(value);
}
if(appearance)appearance.onchange=()=>{
 localStorage.setItem(key,appearance.value);
 localStorage.setItem("flysea-appearance",appearance.value);
 syncTheme();
};
syncTheme();
system.onchange=syncTheme;
addEventListener("pageshow",syncTheme);
addEventListener("storage",e=>{if(e.key===key)syncTheme()});
function ageExemption(today,birth,resident){if(!resident||!/^\d{4}-\d{2}-\d{2}$/.test(birth||'')||birth>today)return false;const d=new Date(birth+'T00:00:00Z');if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==birth)return false;const age=+today.slice(0,4)-+birth.slice(0,4)-(today.slice(5)<birth.slice(5)?1:0);return age<12||age>65;}
const exempt=today=>ageExemption(today,localStorage.getItem(Account.prefix+'birth'),localStorage.getItem(Account.prefix+'resident')==='yes');
const waters={sea:"Mar",inland:"Aguas continentales"};
let recovered=null;
function reportLicense(key,value){
 const box=el("licenses");if(box?.dataset)box.dataset[key]=value;
}
let recovering=false;
async function recoverLicense(){
 if(recovering||recovered||!Account.uid||!Account.client||!(el("homeLicense")||el("user")||el("modeLicense")))return;
 recovering=true;
 try{
  Account.guard();
  // Recuperar el documento del usuario autenticado, sin depender de Drive.
  const stored=await Account.client.rpc("fs_license_document",{read_pdf:false});
  Account.guard();
  let data=stored.error?null:stored.data;
  if(!data?.owner){
   const legacy=await Account.client.functions.invoke("license-recovery",{body:{}});
   Account.guard();if(legacy.error)throw legacy.error;data=legacy.data;
  }
  if(!data?.owner){reportLicense('remote','empty');return}
  if(data.owner!==Account.uid||data.coverage!=="both"||(!data.privateStore&&!/^[\w-]{15,100}$/.test(data.file||"")))throw Error();
  const {status}=licenseStatus({...data,today:localDay()});
  if(!["vigente","próxima a vencer","vencida","aún no vigente"].includes(status))throw Error();
  recovered=data;reportLicense('remote','loaded');
  const box=el("licenses");
  if(box){
   const card=document.createElement("section");
   card.id="recoveredLicense";
   card.style.cssText="padding:12px;margin:10px 0;border:1px solid currentColor;border-radius:12px;display:grid;gap:6px";
   const title=document.createElement("strong"),dates=document.createElement("span"),link=document.createElement("a");
   title.textContent="Licencia cargada · "+status+" · Aguas continentales y mar";
   dates.textContent=[data.start,data.expiry].filter(Boolean).map(d=>d.split("-").reverse().join("/")).join(" – ");
   link.target="_blank";link.rel="noopener noreferrer";
   if(data.privatePdf||data.privateStore){
    if(data.number)title.textContent+=" · N.º "+data.number;
    const retry=document.createElement("button");
    retry.type="button";retry.textContent="Reintentar abrir PDF";retry.hidden=true;
    const prepare=async()=>{
     retry.hidden=true;link.removeAttribute("href");link.textContent="Cargando licencia original…";
     try{
      let pdf;
      if(data.privateStore){
       const result=await Account.client.rpc("fs_license_document",{read_pdf:true});
       Account.guard();
       if(result.error||result.data?.owner!==Account.uid||result.data?.number!==data.number||typeof result.data?.pdf!=="string")throw Error();
       pdf=new Blob([Uint8Array.from(atob(result.data.pdf),c=>c.charCodeAt(0))],{type:"application/pdf"});
      }else{
       const result=await Account.client.functions.invoke("license-recovery?document=1",{body:{}});
       Account.guard();if(result.error||!(result.data instanceof Blob))throw Error();
       pdf=result.data.slice(0,result.data.size,"application/pdf");
      }
      if(await pdf.slice(0,5).text()!=="%PDF-")throw Error();
      Account.guard();
      const url=URL.createObjectURL(pdf);
      link.href=url;link.textContent="Abrir licencia original (PDF)";
      addEventListener("pagehide",e=>{if(!e.persisted)URL.revokeObjectURL(url)},{once:true});
     }catch{link.textContent="PDF guardado; no se pudo abrir.";retry.hidden=false}
    };
    retry.onclick=prepare;card.append(title,dates,link,retry);prepare();
   }else{
    link.textContent="Abrir licencia original en Drive";
    link.href="https://drive.google.com/file/d/"+data.file+"/view";card.append(title,dates,link);
   }
   el("documentMode").closest("label").before(card);
  }
  window.dispatchEvent(new Event("license-recovered"));
 }catch{reportLicense('remote','unknown')}
 finally{recovering=false}
}
addEventListener("online",recoverLicense);
addEventListener("pageshow",e=>{if(e.persisted)recoverLicense()});
const sharedKey=Account.prefix+"sharedLicense";
const sharedWater=()=>["sea","inland"].find(w=>w===localStorage.getItem(sharedKey));
const legacyKey=Account.prefix+"licenseWater";
// Una licencia anterior conserva sus claves y su PDF al asignarle un ambiente.
function licensePrefix(water){
 return localStorage.getItem(legacyKey)===water ? Account.prefix : Account.prefix+"license-"+water+"-";
}
const localDay=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Santiago"}).format(new Date());
function statusFor(water,useShared=true){
 const prefix=licensePrefix((useShared&&sharedWater())||water),today=localDay();
 const expiry=localStorage.getItem(prefix+"expiry");
 if(!expiry&&recovered){
   const {status}=licenseStatus({...recovered,today});
   return "Licencia "+status+" · "+recovered.expiry.split("-").reverse().join("/")+" · Ambas modalidades";
 }
 const {status}=licenseStatus({today,start:localStorage.getItem(prefix+"start"),expiry});
 const label=status[0].toUpperCase()+status.slice(1);
 return exempt(today)?"Exención por edad declarada":label+(expiry?" · "+expiry.split("-").reverse().join("/"):"")+(useShared&&sharedWater()?" · Ambas modalidades":"");
}
function licenseForm(water){
 const suffix=water==="sea"?"":"Inland";
 return `<details class="waterLicense" id="licencia-${water}">
  <summary>${waters[water]}<span id="validity${suffix}"></span></summary>
  <div id="editor${suffix}">
  <label class="individualFile">Adjuntar PDF de pesca ${waters[water].toLowerCase()}<input type="file" id="pdf${suffix}" accept="application/pdf" disabled></label>
  <small id="suggestion${suffix}" role="status"></small>
  <label>Inicio de vigencia<input type="date" id="licenseStart${suffix}"></label>
  <label>Vencimiento<input type="date" id="expiry${suffix}"></label>

  <a id="documentLink${suffix}" hidden>Descargar licencia de ${waters[water].toLowerCase()}</a>
  <div id="fileMsg${suffix}" role="status"></div>
  <button type="button" id="saveLicense${suffix}">Guardar licencia de ${waters[water].toLowerCase()}</button>
  <div id="verifyLicense${suffix}" hidden><small>Autenticidad pendiente de confirmación oficial.</small><a href="https://pescarecreativa.sernapesca.cl/validate-lic" target="_blank" rel="noopener noreferrer">Verificar en SERNAPESCA</a></div>
  </div>
 </details>`;
}
const licenseForms=`<div id="licenses"><b>Licencias de pesca</b>
 <label>¿Qué vas a cargar?<select id="documentMode">
 <option value="one">Una licencia</option><option value="two">Dos licencias</option><option value="card">Carné de identidad</option></select></label>
 <div id="singleUpload">
 <label>Adjuntar licencia<input type="file" id="singlePDF" accept="application/pdf" disabled></label>
 <label>Cobertura según el documento<select id="scopeChoice"><option value="inland">Pesca aguas continentales</option><option value="sea">Pesca mar</option><option value="both">Pesca aguas continentales y mar</option></select></label>
 <small id="singleNotice" role="status"></small></div>
 <small id="documentHelp"></small>
 <div id="legacyLicense" hidden></div>
 ${licenseForm("sea")}${licenseForm("inland")}`;
const panel=el('panel');
if(panel){
 const home=!!el('user');
 panel.innerHTML=(home?licenseForms+'<details id="identityPanel"><summary>Exención por edad · Cédula de identidad</summary><small>Chilenos o extranjeros residentes menores de 12 o mayores de 65 años. También hay exención por inscripción en el Registro Nacional de la Discapacidad. Aquí solo se declara la edad. Lectura local, sin verificación oficial.</small><label>Adjuntar cédula (foto o PDF)<input id="identityFile" type="file" accept="image/*,application/pdf"></label><label>Fecha de nacimiento<input id="birth" type="date"></label><label><input id="resident" type="checkbox"> Soy chileno/a o extranjero/a residente</label><button type="button" id="saveExemption">Guardar exención</button><button type="button" id="removeExemption">Quitar exención</button><p id="identityMsg" role="status"></p></details><a id="portal">Servicios SERNAPESCA ↗</a></div>':'')+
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
  const mode=el("documentMode"),choice=el("scopeChoice");
  const has=w=>!!localStorage.getItem(licensePrefix(w)+"expiry");
  const requested=location.hash.split("#licencia-")[1];
  let primary=sharedWater()||([ "sea","inland" ].includes(requested)?requested:has("sea")?"sea":"inland");
  mode.value=!sharedWater()&&has("sea")&&has("inland")?"two":"one";
  choice.value=sharedWater()?"both":primary;
  const fieldFor=w=>name=>el(name+(w==="sea"?"":"Inland"));
  function layout(){
    const one=mode.value==="one",two=mode.value==="two";
    el("singleUpload").hidden=!one;
    el("identityPanel").hidden=one||two;
    el("identityPanel").open=!one&&!two;
    el("documentHelp").textContent=two?"Carga y guarda un PDF por ambiente. Hasta 8 MB por archivo.":one?"PDF de hasta 8 MB. Confirma la cobertura y las fechas antes de guardar.":"El carné permite revisar la exención por edad. La imagen se procesa en este dispositivo.";
    for(const w of Object.keys(waters)){
      const details=el("licencia-"+w),field=fieldFor(w);
      details.hidden=!(two||one&&w===primary);
      details.open=!details.hidden;
      field("pdf").parentElement.hidden=!two;
      details.querySelector("summary").firstChild.textContent=one?"Licencia de pesca":"Pesca "+waters[w].toLowerCase();
      field("saveLicense").textContent=one?"Guardar licencia":"Guardar pesca "+waters[w].toLowerCase();
      field("documentLink").textContent="PDF cargado en este dispositivo · Descargar";
    }
  }
  function refresh(){
    for(const w of Object.keys(waters)){
      fieldFor(w)("validity").textContent=statusFor(w,mode.value!=="two");
    }
  }
  let previousMode=mode.value;
  mode.onchange=()=>{
    const inputs=[el("singlePDF"),el("pdf"),el("pdfInland")];
    if(inputs.some(input=>input.files.length)){
      if(!confirm("¿Cambiar de opción y descartar los archivos sin guardar?")){mode.value=previousMode;return}
      for(const input of inputs){input.readToken=null;input.value="";input.pending=null}
      for(const w of Object.keys(waters))restore(w);
      el("singleNotice").textContent="";
    }
    previousMode=mode.value;
    layout();refresh();
  };
  function restore(w){
    const field=fieldFor(w),prefix=licensePrefix(w);
    field("licenseStart").value=localStorage.getItem(prefix+"start")||"";
    field("expiry").value=localStorage.getItem(prefix+"expiry")||"";
    field("fileMsg").textContent=field("suggestion").textContent="";
  }
  const single=el("singlePDF");
  async function readSingle(suggest=true){
    const notice=el("singleNotice");
    notice.textContent="";
    let result;
    try{result=await readDocument(single,notice)}
    catch{notice.textContent="No se pudo leer el PDF. Vuelve a seleccionarlo.";return}
    if(!result||mode.value!=="one")return;
    if(suggest&&result.water){
      choice.value=result.water;
      if(result.water!=="both")primary=result.water;
      layout();
    }
    notice.textContent="Revisa la cobertura y las fechas antes de guardar.";
    fillDates(fieldFor(primary),result);
  }
  single.onchange=()=>readSingle();
  choice.onchange=()=>{
    const previous=primary;
    if(choice.value!=="both")primary=choice.value;
    layout();
    const input=el("singlePDF");
    if(input.pending&&previous!==primary){
      const from=fieldFor(previous),to=fieldFor(primary);
      for(const name of ["licenseStart","expiry"])to(name).value=from(name).value;
      restore(previous);
    }else if(input.files.length&&!input.pending)readSingle(false);
  };
  layout();
  el("portal").href="https://pescarecreativa.sernapesca.cl/";
  for(const water of Object.keys(waters)){
    const field=name=>el(name+(water==="sea"?"":"Inland"));
    const prefix=licensePrefix(water);
    const start=field("licenseStart"),expiry=field("expiry"),msg=field("fileMsg");
    start.value=localStorage.getItem(prefix+"start")||"";
    expiry.value=localStorage.getItem(prefix+"expiry")||"";
    field("verifyLicense").hidden=!expiry.value;
    field("saveLicense").onclick=async()=>{
      Account.guard();
      if(!start.value||!expiry.value||start.value>expiry.value){
        msg.textContent="Revisa las fechas de inicio y vencimiento antes de guardar.";
        return;
      }
      const both=mode.value==="one"&&choice.value==="both";
      const input=mode.value==="one"?el("singlePDF"):field("pdf");
      if(input.files.length){
        if(!input.pending){msg.textContent="Espera a que termine la lectura o revisa el archivo.";return}
        if(!field("documentLink").hidden&&!confirm("¿Reemplazar el PDF guardado de esta licencia?"))return;
      }
      if(both&&sharedWater()!==water){
        const other=water==="sea"?"inland":"sea";
        const existing=localStorage.getItem(licensePrefix(other)+"expiry");
        if(!confirm("¿Confirmas que esta licencia cubre mar y aguas continentales?"+(existing?" La otra ficha se conservará y volverá a mostrarse si eliges una sola modalidad.":"")))return;
      }
      if(!both&&sharedWater()&&!confirm("¿Dejar de usar la licencia compartida y mostrar cada permiso por separado?"))return;
      if(input.pending){
        try{await field("pdf").persist(input.pending)}
        catch{msg.textContent="No se pudo guardar el PDF en este dispositivo.";return}
        input.value="";input.pending=null;
      }
      el("singleNotice").textContent="";
      if(both)localStorage.setItem(sharedKey,water);
      else localStorage.removeItem(sharedKey);
      field("suggestion").textContent="";
      localStorage.setItem(prefix+"start",start.value);
      localStorage.setItem(prefix+"expiry",expiry.value);
      localStorage.setItem(prefix+"reviewed","yes");
      refresh();
      msg.textContent=both?"Datos guardados para mar y aguas continentales.":"Datos de "+waters[water].toLowerCase()+" guardados en este dispositivo.";
      field("verifyLicense").hidden=false;
    };
    const details=el("licencia-"+water);
    if(location.hash==="#"+details.id&&!details.hidden){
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
  if(birth.value&&resident.checked)im.textContent="Declaración guardada en este dispositivo. No se conserva la imagen.";
  el('saveExemption').onclick=()=>{Account.guard();const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Santiago'}).format(new Date());if(!ageExemption(today,birth.value,resident.checked)){im.textContent='No cumple los requisitos de exención por edad o faltan datos.';return;}localStorage.setItem(Account.prefix+'birth',birth.value);localStorage.setItem(Account.prefix+'resident','yes');im.textContent='Exención declarada guardada. Identidad sin verificación oficial.';refresh();};
  el('removeExemption').onclick=()=>{Account.guard();localStorage.removeItem(Account.prefix+'birth');localStorage.removeItem(Account.prefix+'resident');birth.value='';resident.checked=false;im.textContent='Exención eliminada.';refresh();};
  refresh();addEventListener('license-recovered',refresh);addEventListener('pageshow',refresh);setInterval(refresh,60000);
  files(legacy,water=>{
    if(mode.value!=="one"||single.files.length||sharedWater())return;
    const other=water==="sea"?"inland":"sea";
    if(water===primary&&!has(other)&&fieldFor(other)("documentLink").hidden)return;
    if(has(other)||!fieldFor(other)("documentLink").hidden){mode.value=previousMode="two"}
    else if(!requested){choice.value=primary=water}
    layout();refresh();
  });
 }
}
function files(legacy,found){
 const req=indexedDB.open('flysea-documents',1);
 req.onupgradeneeded=()=>req.result.createObjectStore('docs');
 const fail=(target=el)=>target('fileMsg').textContent='No se pudo acceder al archivo local.';
 req.onerror=()=>{fail();fail(name=>el(name+'Inland'))};
 req.onsuccess=()=>{
  const store=()=>req.result.transaction('docs','readwrite').objectStore('docs');
  const old=store().get(Account.prefix+"pdf");
  old.onsuccess=()=>{legacy(old.result);reportLicense('legacy',old.result?'loaded':'empty')};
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
   function versionedWrite(data){
     const docs=store(),previous=docs.get(id);
     previous.onsuccess=()=>{
       if(previous.result)docs.add(previous.result,Account.prefix+'support-version-'+Date.now()+'|'+(isPDF?'Licencia '+waters[water]:'Foto de perfil')+'|'+crypto.randomUUID());
       docs.put(data,id);
     };
     return previous;
   }
   function show(file){
    if(!file)return;
    reportLicense(type,'loaded');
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
     reportLicense(type,read.result?'loaded':'empty');
     if(isPDF){
       if(read.result)found(water);
       field("pdf").disabled=false;
       el("singlePDF").disabled=el("pdf").disabled||el("pdfInland").disabled;
     }
   };
   if(isPDF){
     field("pdf").persist=data=>new Promise((resolve,reject)=>{
       const write=versionedWrite(data);
       write.transaction.oncomplete=()=>{show(data);resolve()};
       write.transaction.onabort=reject;
     });
     field("pdf").onchange=async e=>{
       const result=await readDocument(e.target,field("fileMsg"));
       if(!result)return;
       field("suggestion").textContent=result.water&&result.water!==water?"El ambiente detectado no coincide. Revisa el PDF antes de guardar.":"";
       fillDates(field,result);
     };
     continue;
   }
   el(type).onchange=async e=>{
    const file=e.target.files[0];if(!file)return;
    if(file.size>8388608||!/^image\/(jpeg|png|webp)$/.test(file.type))return alert('Formato incorrecto o archivo mayor de 8 MB.');
    if(type==='localAvatar'){
      try{
        const image=await createImageBitmap(file);
        const side=Math.min(image.width,image.height);
        const canvas=document.createElement('canvas');canvas.width=canvas.height=160;
        canvas.getContext('2d').drawImage(image,(image.width-side)/2,(image.height-side)/2,side,side,0,0,160,160);
        image.close();
        const result=await Account.client.rpc('fs_access',{picture:canvas.toDataURL('image/jpeg',0.8)});
        if(result.error||!result.data)throw Error();
        reportLicense('photo','loaded');el('avatar').hidden=true;
      }catch{return alert('No se pudo guardar la foto. Revisa el formato y la conexión.')}
    }
    const bytes=await file.arrayBuffer();Account.guard();const write=versionedWrite({bytes,type:file.type});
    write.transaction.oncomplete=()=>show(file);write.transaction.onabort=()=>fail(field);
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
if(Account.uid&&(el("homeLicense")||el("user"))){
 const releaseKey=Account.prefix+"release-3.4.155";
 try{if(localStorage.getItem(releaseKey)!=="seen"){
  const notice=document.createElement("aside");notice.id="profileReleaseNotice";
  notice.style.cssText="margin:8px 0;padding:10px 12px;border-radius:12px;background:#14243c;color:white;font:14px system-ui";
  const text=document.createElement("p");text.textContent="Actualización · 24/12/2026: decoración de las celebraciones adaptada a cada pantalla, sin ocupar filas ni cubrir los accesos. Se retira automáticamente al terminar cada fecha.";
  const close=document.createElement("button");close.type="button";close.textContent="Entendido";
  close.onclick=()=>{try{localStorage.setItem(releaseKey,"seen")}catch{}notice.remove()};
  notice.append(text,close);document.querySelector("header")?.after(notice);
 }}catch{}
}
let dismissedVersion="";
function offerRefresh(version){
  if(dismissedVersion===version)return;
  if(el("versionNotice"))return;
  const notice=document.createElement("div");
  notice.id="versionNotice";
  notice.style.cssText="position:fixed;z-index:20000;top:env(safe-area-inset-top,0px);left:0;right:0;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;background:#14243c;color:white;padding:12px;box-sizing:border-box;font:14px system-ui";
  const message=document.createElement("span");message.textContent="Nueva versión disponible. Guarda tus cambios antes de recargar.";message.style.cssText="flex:1 1 180px;min-width:0";notice.append(message);
  const buttons=document.createElement("div");buttons.style.cssText="display:flex;gap:8px;flex:0 0 auto;margin-left:auto";notice.append(buttons);
  for(const label of ["Recargar","Luego"]){
    const button=document.createElement("button");
    button.type="button";
    button.style.cssText="width:auto!important;min-width:max-content;flex:none;margin:0;padding:9px 12px;font-size:14px;white-space:nowrap;word-break:normal;overflow-wrap:normal;border-radius:9px";
    button.textContent=label;
    button.onclick=()=>{if(label==="Luego"){dismissedVersion=version;notice.remove();}else location.reload();};
    buttons.append(button);
  }
  document.body.append(notice);
}
if(worker){
  const askVersion=()=>worker.controller?.postMessage("flysea-version");
  worker.addEventListener("message",event=>{
    if(event.source===worker.controller && event.data?.type==="flysea-version" &&
       event.data.cacheName!=="flysea-shell-"+buildVersion.replace(/\.(\d+)$/,"-$1")){
      const version=event.data.cacheName;
      fetch("./index.html?check=version",{cache:"no-store"}).then(r=>{if(!r.ok)throw Error();return r.text();}).then(html=>{const latest=html.match(/revision\.mjs\?v=([\d.]+)"/)?.[1];if(latest&&latest!==buildVersion&&version==="flysea-shell-"+latest.replace(/\.(\d+)$/,"-$1"))offerRefresh(version);}).catch(()=>{});
    }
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
if(refreshVersion){
  const announce=document.createElement("span");
  announce.setAttribute("role","status");announce.setAttribute("aria-live","polite");
  announce.style.cssText="position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0";
  refreshVersion.insertAdjacentElement("afterend",announce);
  let resetRefresh;
  const setRefreshState=(state,message)=>{
    clearTimeout(resetRefresh);
    refreshVersion.dataset.refreshState=state;
    refreshVersion.setAttribute("aria-label",message);
    refreshVersion.title=message;
    announce.textContent=message;
    if(state!=="checking")resetRefresh=setTimeout(()=>{delete refreshVersion.dataset.refreshState;refreshVersion.setAttribute("aria-label","Comprobar actualización");refreshVersion.title="Comprobar actualización";},2600);
  };
  refreshVersion.onclick=async()=>{
    if(refreshVersion.disabled)return;
    refreshVersion.disabled=true;
    refreshVersion.setAttribute("aria-busy","true");
    setRefreshState("checking","Comprobando actualización");
    try{
      const response=await fetch("./index.html?check=version",{cache:"no-store"});
      if(!response.ok)throw Error();
      const html=await response.text();
      if(!navigator.onLine || !html.includes("revision.mjs?v="))throw Error();
      if(!html.includes("revision.mjs?v="+buildVersion+'"'))return location.reload();
      await (await worker?.getRegistration())?.update();
      setRefreshState("ok","Versión "+buildVersion+" al día");
    }catch{
      setRefreshState("error","Sin verificar. Reintentar actualización");
    }finally{refreshVersion.disabled=false;refreshVersion.removeAttribute("aria-busy")}
  };
}


// Consulta preventiva al inicio, solo con permiso de ubicación.
if(el('weatherStatus')){
 const status=el('weatherStatus');
 status.textContent='◷ Consultando tiempo local…';
 const gate=document.createElement('dialog');gate.className='weatherDialog';gate.innerHTML='<h2>Tiempo local</h2><p>Consultando avisos meteorológicos…</p><form method="dialog"><button>Continuar sin esperar</button></form>';document.body.append(gate);let dismissed=false;gate.addEventListener('close',()=>{dismissed=true});const unavailable=()=>{status.textContent='⚠ Tiempo local sin verificar · activa la ubicación';status.style.setProperty('color','#cbd5e1','important');if(gate.open)gate.close();};const deadline=setTimeout(unavailable,25000);
 const loadWeather=async (coords,reference=false)=>{
 try{
 const url=new URL('https://api.open-meteo.com/v1/forecast');
 url.search=new URLSearchParams({latitude:coords.latitude,longitude:coords.longitude,hourly:'weather_code,wind_speed_10m,wind_gusts_10m,rain,snowfall,temperature_2m',forecast_hours:'12',current:'weather_code,is_day,cloud_cover,precipitation,snowfall',timezone:'auto'});
 const response=await fetch(url,{signal:(typeof AbortSignal.timeout==='function'?AbortSignal.timeout(12000):undefined)});if(!response.ok)throw Error();const {hourly:h,current}=await response.json();
 if(current&&Number.isFinite(current.weather_code)){
 const n=current.weather_code,root=document.documentElement,home=!!document.getElementById('initialSky')&&document.body.classList.contains('home');
 if(home&&typeof window.flyseaPaintHomeSky==='function'){window.flyseaPaintHomeSky(current,null,false);}
 else if(!home||root.dataset.homeSkyLive!=='yes'){
  root.dataset.sky=n>=95?'storm':[71,73,75,77,85,86].includes(n)?'snow':n>=51?'rain':n>=45?'fog':n===3?'cloud':n>=1?'partly':'clear';
  root.dataset.skyNight=current.is_day===0?'yes':'no';
 }
 if(!home){const sky=document.createElement('div');sky.className='weatherSky';sky.setAttribute('aria-hidden','true');sky.innerHTML='<i></i><i></i>';document.body.prepend(sky);const head=document.querySelector('body > header');if(head){head.style.setProperty('position','relative','important');head.style.setProperty('z-index','2','important');}document.body.style.setProperty('background','transparent','important');sky.style.setProperty('z-index','0','important');}
}if(!h?.time?.length)throw Error();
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
   const today=localDay(),source=sharedWater();
   const records=(source?[source]:["inland","sea"]).map(w=>{
     const prefix=licensePrefix(w),expiry=localStorage.getItem(prefix+"expiry");
     const {status,days}=licenseStatus({today,start:localStorage.getItem(prefix+"start"),expiry});
     return {w,expiry,status,active:days>=0};
   }).filter(r=>r.expiry);
   const recoveredStatus=recovered?licenseStatus({...recovered,today}):null;
   const fallback=recoveredStatus&&(!records.length||(!records.some(r=>r.active)&&recoveredStatus.days>=0));
   if(fallback)records.splice(0,records.length,{w:"inland",expiry:recovered.expiry,status:recoveredStatus.status,active:recoveredStatus.days>=0});
   const active=records.filter(r=>r.active);
   const shown=active.length?active:records;
   const pending=!localStorage.getItem(legacyKey)&&localStorage.getItem(Account.prefix+"expiry");
   el("licenseHeadline").textContent=active.length?"Licencia vigente":exempt(today)?"Exención por edad declarada":!records.length?pending?"Licencia pendiente de asignación":"Registrar licencia de pesca":records.every(r=>r.status==="vencida")?"Licencia vencida":"Licencia sin vigencia actual";
   el("licenseHeadline").style.setProperty("color",active.length?(active.some(r=>r.status==="próxima a vencer")?"#ffd166":"#62e6a2"):exempt(today)?"#62e6a2":records.length?"#ff7777":"#ffffff","important");
   el("licenseScope").textContent=!shown.length?"":fallback||source||shown.length===2?"Pesca aguas continentales y mar":"Pesca "+waters[shown[0].w].toLowerCase();
   el("licenseDates").textContent=records.map(r=>(records.length>1?waters[r.w]+" · ":"")+(r.active?r.status==="próxima a vencer"?"Próxima a vencer":"Vence":r.status)+" "+r.expiry.split("-").reverse().join("/")).join("\n");
 };
 updateLicense();addEventListener("license-recovered",updateLicense);addEventListener("pageshow",updateLicense);setInterval(updateLicense,60000);
}
const currentWater=el("modeLicense");
if(currentWater){
 const water=document.body.dataset.page==="sea"?"sea":"inland";
 currentWater.href="./perfil.html#licencia-"+water;
 const update=()=>currentWater.textContent="Licencia de "+waters[water].toLowerCase()+" · "+statusFor(water);
 update();addEventListener("license-recovered",update);addEventListener("pageshow",update);
}
function fillDates(field,result){
 const {start,expiry}=result;
 field("licenseStart").value=start||"";
 field("expiry").value=expiry||"";
 const ready=start&&expiry;
 field("fileMsg").textContent=ready?"Fechas detectadas. Revísalas y pulsa Guardar licencia.":"No se pudieron leer ambas fechas. Completa los campos antes de guardar.";
 const save=field("saveLicense");
 save.textContent="Guardar licencia";
 const details=save.closest("details");
 details.open=true;
 requestAnimationFrame(()=>field("licenseStart").closest("label").scrollIntoView({block:"start"}));
}
async function readDocument(input,msg){
 const file=input.files[0],token=Symbol();
 input.readToken=token;input.pending=null;
 if(!file)return;
 msg.textContent="Leyendo PDF…";
 if(file.size>8388608||await file.slice(0,5).text()!=="%PDF-"){
   msg.textContent="Selecciona un PDF válido de hasta 8 MB.";return;
 }
 const bytes=await file.arrayBuffer();
 let result={};
 try{
 const pdfjs=await import('./pdfjs/pdf.min.mjs');
 pdfjs.GlobalWorkerOptions.workerSrc='./pdfjs/pdf.worker.min.mjs';
 const pdf=await pdfjs.getDocument({data:new Uint8Array(bytes.slice(0)),isEvalSupported:false,useWorkerFetch:false}).promise;
 let text='';for(let i=1;i<=Math.min(pdf.numPages,20);i++){const page=await pdf.getPage(i);text+=' '+(await page.getTextContent()).items.map(x=>x.str||'').join(' ')}await pdf.destroy();
 const normalized=text.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
 const inland=/\b(?:aguas? continentales?|rios y lagos)\b/.test(normalized);
 const sea=/\b(?:mar|maritimas?|marinas?)\b/.test(normalized);
 result={...extractLicenseDates(text),water:suggestsBothWaters(text)?"both":sea===inland?null:sea?"sea":"inland"};
 }catch{/* PDF escaneado o lector sin conexión. Se permite la carga manual. */}
 if(input.readToken!==token)return;
 input.pending={bytes,type:"application/pdf"};
 return result;
}

if(window.member?.admin)import('./notices.mjs?v=3').catch(()=>console.warn('Avisos no disponibles'));

/* Captura adicional de dos caras: conserva el flujo de PDF existente. */
if(el("user")){
 function installTwoSides(input){
  if(!input||input.dataset.twoSides)return;input.dataset.twoSides="yes";
  const box=document.createElement("details");box.style.cssText="padding:10px;margin:8px 0";const title=document.createElement("summary");title.textContent="Fotografiar documento por ambos lados";box.append(title);
  const sides=[];for(const name of ["Anverso","Reverso"]){const label=document.createElement("label");label.textContent=name;const f=document.createElement("input");f.type="file";f.accept="image/*";f.setAttribute("capture","environment");const preview=document.createElement("img");preview.hidden=true;preview.style.cssText="max-width:100%;max-height:180px;object-fit:contain";let url;f.onchange=()=>{if(url)URL.revokeObjectURL(url);preview.hidden=!f.files.length;if(f.files.length){url=URL.createObjectURL(f.files[0]);preview.src=url}};label.append(f,preview);box.append(label);sides.push(f)}
  const msg=document.createElement("small");msg.setAttribute("role","status");const go=document.createElement("button");go.type="button";go.textContent="Usar ambas fotografías";box.append(go,msg);
  go.onclick=async()=>{if(sides.some(f=>!f.files.length)){msg.textContent="Fotografía ambos lados primero.";return}if(input.disabled){msg.textContent="Espera a que esté disponible la carga.";return}go.disabled=true;try{
   const images=[];for(const f of sides){const im=await createImageBitmap(f.files[0]);const scale=Math.min(1,1400/Math.max(im.width,im.height));const canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(im.width*scale));canvas.height=Math.max(1,Math.round(im.height*scale));canvas.getContext("2d").drawImage(im,0,0,canvas.width,canvas.height);im.close();const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",.82));if(!blob)throw Error();images.push({w:canvas.width,h:canvas.height,bytes:new Uint8Array(await blob.arrayBuffer())})}
   const enc=new TextEncoder(),chunks=[],offsets=[0];let size=0;function push(v){const b=typeof v==="string"?enc.encode(v):v;chunks.push(b);size+=b.length}function obj(n,parts){offsets[n]=size;push(n+" 0 obj\n");for(const p of parts)push(p);push("\nendobj\n")}
   push("%PDF-1.4\n");obj(1,["<< /Type /Catalog /Pages 2 0 R >>"]);obj(2,["<< /Type /Pages /Count 2 /Kids [3 0 R 6 0 R] >>"]);images.forEach((im,i)=>{const n=3+i*3,w=im.w,h=im.h;obj(n,["<< /Type /Page /Parent 2 0 R /MediaBox [0 0 "+w+" "+h+"] /Resources << /XObject << /Im "+(n+1)+" 0 R >> >> /Contents "+(n+2)+" 0 R >>"]);obj(n+1,["<< /Type /XObject /Subtype /Image /Width "+w+" /Height "+h+" /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length "+im.bytes.length+" >>\nstream\n",im.bytes,"\nendstream"]);const draw="q "+w+" 0 0 "+h+" 0 0 cm /Im Do Q";obj(n+2,["<< /Length "+draw.length+" >>\nstream\n"+draw+"\nendstream"])});
   const xref=size;push("xref\n0 9\n0000000000 65535 f \n");for(let i=1;i<=8;i++)push(String(offsets[i]).padStart(10,"0")+" 00000 n \n");push("trailer\n<< /Size 9 /Root 1 0 R >>\nstartxref\n"+xref+"\n%%EOF");const file=new File(chunks,"documento-ambos-lados.pdf",{type:"application/pdf"});if(file.size>8388608)throw Error();const dt=new DataTransfer();dt.items.add(file);input.files=dt.files;input.dispatchEvent(new Event("change",{bubbles:true}));msg.textContent="Ambas caras preparadas. Revisa los datos y continúa con el guardado habitual.";
  }catch{msg.textContent="No se pudieron preparar las fotos. Intenta nuevamente."}finally{go.disabled=false}};
  input.closest("label").after(box);
 }
 for(const id of ["singlePDF","pdf","pdfInland","identityFile"])installTwoSides(el(id));
}

/* Lectura local del QR, independiente del guardado. No equivale a autenticidad. */
if(el("user")){
 const official="https://pescarecreativa.sernapesca.cl/validate-lic";
 async function inspectQR(file){
  if(!("BarcodeDetector" in window))return null;
  const detector=new BarcodeDetector({formats:["qr_code"]});
  if(file.type==="application/pdf"){
   const pdfjs=await import("./pdfjs/pdf.min.mjs");pdfjs.GlobalWorkerOptions.workerSrc="./pdfjs/pdf.worker.min.mjs";
   const pdf=await pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false}).promise;
   try{for(let i=1;i<=Math.min(pdf.numPages,4);i++){const p=await pdf.getPage(i),v=p.getViewport({scale:2}),canvas=document.createElement("canvas");canvas.width=Math.ceil(v.width);canvas.height=Math.ceil(v.height);await p.render({canvasContext:canvas.getContext("2d"),viewport:v}).promise;const codes=await detector.detect(canvas);if(codes.length)return codes[0].rawValue}}finally{await pdf.destroy()}
  }else{const image=await createImageBitmap(file);try{return (await detector.detect(image))[0]?.rawValue||null}finally{image.close()}}
  return null;
 }
 for(const id of ["singlePDF","pdf","pdfInland","identityFile"]){
  const input=el(id);if(!input)continue;const identity=id==="identityFile";const status=document.createElement("div");status.setAttribute("role","status");status.style.cssText="font-size:13px;margin:6px 0";input.closest("label").after(status);let seq=0;
  input.addEventListener("change",async()=>{const file=input.files[0],n=++seq;if(!file)return;status.textContent="Revisando código QR…";let qr=null;try{qr=await inspectQR(file)}catch{}if(n!==seq)return;
   status.replaceChildren(document.createTextNode(qr?"QR leído. Autenticidad oficial pendiente.": "Verificación oficial pendiente. QR no leído o lector no disponible."));
   if(!identity){let href=official;try{const u=new URL(qr);if(u.protocol==="https:"&&u.hostname==="pescarecreativa.sernapesca.cl"&&u.pathname.startsWith("/validate-lic"))href=u.href}catch{}const a=document.createElement("a");a.href=href;a.target="_blank";a.rel="noopener noreferrer";a.textContent="Consultar SERNAPESCA";status.append(document.createElement("br"),a)}
   else{const a=document.createElement("a");a.href="https://www.registrocivil.cl/";a.target="_blank";a.rel="noopener noreferrer";a.textContent="Consultar Registro Civil";status.append(document.createElement("br"),a)}
  },true);
 }
}

recoverLicense();

