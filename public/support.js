(()=>{
const id=s=>document.getElementById(s);
const admin=!!id('dashboard');
const styles=document.createElement('style');
styles.textContent=`
html.locked dialog.fsHelp{visibility:hidden!important}
dialog.fsHelp{box-sizing:border-box;position:fixed;inset:0;margin:auto;padding:0;border:none;border-radius:20px;width:min(94vw,540px);height: min(88dvh,820px);max-height:90dvh;overflow:auto;overscroll-behavior:contain;background:#f1f5f7;color:#132f40;font:15px/1.45 system-ui;z-index:99999;text-align:left}
.fsHelp::backdrop{background:#081d30b8}
.fsHelp *{box-sizing:border-box;overflow-wrap:anywhere}
.fsHelp .bar{position:sticky;top:0;z-index:3;background:#113248;color:white;padding:14px 16px;display:flex;align-items:center;gap:12px;justify-content:space-between}
.fsHelp .body{padding:14px;display:grid;gap:12px}
.fsHelp .panel{display:grid;gap:8px;min-width:0;margin:0;background:white;color:#132f40;border-radius:13px;padding:13px;border:1px solid #d4e2e7}
.fsHelp button,.fsHelp a,.fsHelp input,.fsHelp select,.fsHelp textarea{position:static!important;width:100%!important;max-width:100%;margin:0!important;padding:10px!important;min-height:44px!important;border-radius:10px!important;font:inherit!important;display:block;box-shadow:none!important}
.fsHelp button,.fsHelp a{background:#0c5961!important;color:white!important;border:none!important;font-weight:600!important;text-align:center;text-decoration:none}
.fsHelp .bar button{width:auto!important;background:#224c61!important}
.fsHelp button:disabled{opacity:.6}
.fsHelp input,.fsHelp textarea,.fsHelp select{background:#f8fafb!important;color:#102a36!important;border:1px solid #c3d6dc;font-size:16px!important}
.fsHelp small{color:#496170;font-size:13px}
.fsHelp summary{cursor:pointer;font-weight:bold;padding:6px}
.fsHelp .note{white-space:pre-wrap}
.fsHelp .done,.fsState.done{color:#106041;background:#ddf5e8}
.fsHelp .pending,.fsState.pending{color:#785307;background:#fff1c8}
.fsHelp .error,.fsState.error{color:#902330;background:#ffe1e6}
.fsHelp .work,.fsState.work{color:#104b87;background:#dceefe}
.fsHelp .off,.fsState.off{color:#475666;background:#e6ebee}
.fsHelp .note,.fsState{padding:8px 10px;border-radius:9px;font-weight:600;font-size:14px;display:block;margin:5px 0}
.fsHelp .note:empty{display:none}
.fsHelp .history{display:grid;gap:8px}
.fsHelp .history .panel{border-left:4px solid #15737a}
.fsHelp .history .panel.own{border-left-color:#839aae}
.fsHelp .notice{position:sticky;top:74px;z-index:2}
`;
document.head.append(styles);
const el=(p,tag,text='',cls='')=>{const n=document.createElement(tag);n.textContent=text;if(cls)n.className=cls;p.append(n);return n};
const stamp=x=>new Date(x).toLocaleString('es-CL',{timeZone:'America/Santiago',dateStyle:'medium',timeStyle:'short'});
const api=async(op,person,info={},ref_id=null,payload=null)=>{
 Account.guard();
 const {data,error}=await Account.client.rpc('fs_support',{op,person,info,ref_id,payload});
 Account.guard();
 if(error||!data)throw Error(error?.message?.includes('ya está cargado')?'El archivo ya está cargado.':'No se pudo confirmar la operación. Actualiza el historial antes de reintentar.');
 return data;
};
const tag=(p,text,kind)=>el(p,'div',text,'fsState '+kind);
const label={help:'Ayuda solicitada',message:'Mensaje',diagnostic:'Diagnóstico compartido',file:'Archivo cargado',task:'Solicitud',resolved:'Resuelto',accept:'Recibido',decline:'No autorizado',done:'Realizado',failed:'Intento fallido'};
const color={help:'pending',message:'work',file:'done',task:'pending',resolved:'done',accept:'done',decline:'error',done:'done',failed:'error',diagnostic:'work'};
const tasks=['Diagnóstico','Respaldo','Sincronización','Cámara','Ubicación','Notificaciones','Nombre'];
const dataURL=file=>new Promise((ok,fail)=>{const reader=new FileReader();reader.onload=()=>ok(reader.result.split(',')[1]);reader.onerror=fail;reader.readAsDataURL(file)});
async function diagnostic(){
 const lines=['Versión de asistencia 1 · '+(document.querySelector('[data-private*="revision.mjs"]')?.dataset.private.split('?')[1]||'sin versión'),
  'Conexión '+(navigator.onLine?'en línea':'sin conexión'),
  'Apariencia '+(id('appearance')?.value||'sin configurar'),
  'Avisos '+(window.Notification?.permission||'sin información'),
  'Sincronización '+(window.fsSyncState||'sin confirmar')];
 for(const name of ['camera','geolocation']){
  let state='sin información';try{state=({granted:'permitido',denied:'bloqueado',prompt:'por solicitar'})[(await navigator.permissions.query({name})).state]||state}catch{}
  lines.push((name==='camera'?'Cámara ':'Ubicación ')+state)
 }
 return lines.join('\n')
}
function open(person,user,copy,license){
 if(document.querySelector('dialog.fsHelp'))return;
 const dialog=el(document.body,'dialog','','fsHelp'),urls=[];
 const head=el(dialog,'div','','bar');el(head,'strong',admin?'Asistencia · '+(user.name||user.email):'Ayuda y documentos');
 const close=el(head,'button','Cerrar');close.onclick=()=>dialog.close();
 dialog.onclose=()=>{urls.forEach(x=>URL.revokeObjectURL(x));dialog.remove();if(!admin)badge();else window.dispatchEvent(new Event('fs-support-refresh'))};
 dialog.setAttribute('data-flysea-no-dismiss','');
 dialog.oncancel=e=>{if(locking)e.preventDefault()};
 dialog.onclick=e=>{if(e.target===dialog&&!locking){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()}};
 const body=el(dialog,'div','','body'),notice=el(body,'div','','notice note');
 notice.setAttribute('role','status');
 let locking=false,history,rows=[],preview;
 const tell=(msg,kind='work')=>{notice.className='notice note '+kind;notice.textContent=msg};
 function button(parent,title,fn){
  const b=el(parent,'button',title);b.type='button';
  b.onclick=async()=>{
   if(locking)return;locking=true;close.disabled=true;b.disabled=true;tell('Procesando…');
   try{Account.guard();await fn();if(notice.textContent==='Procesando…')tell('Listo','done')}
   catch(e){tell(e.message||'No se pudo completar la acción','error')}
   finally{b.disabled=false;locking=false}
  };return b;
 }
 const panel=(title,fold=false)=>{
  const p=el(body,fold?'details':'div','','panel');el(p,fold?'summary':'strong',title);return p;
 };
 const option=(p,items,title)=>{const s=el(p,'select');s.setAttribute('aria-label',title);for(const item of items)s.add(new Option(item,item));return s};
 const field=(p,hint)=>{const f=el(p,'textarea');f.placeholder=hint;f.setAttribute('aria-label',hint);f.maxLength=600;f.rows=2;return f};
 const save=async(op,info={},ref=null,payload=null)=>{
  await api(op,person,info,ref,payload);
  tell(label[op]+' · Guardado','done');
  try{await refresh()}catch{tell('Guardado. Actualiza para ver el historial.','pending')}
 };
 if(admin){
  const view=panel('Ver como usuario · Solo lectura');
  el(view,'strong',user.name||'Usuario');el(view,'small',user.email);
  tag(view,user.state+' · '+(user.online?'Activo':'Inactivo'),user.online?'done':'off');
  tag(view,user.photo?'Foto cargada':'Foto sin confirmar',user.photo?'done':'off');
  if(license?.loaded){
   const days=Math.round((Date.parse(license.expiry)-Date.parse(new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Santiago'}).format(new Date())))/86400000);
   tag(view,'Licencia cargada · '+(days<0?'Vencida':days<=30?'Próxima a vencer':'Vigente')+' · '+license.expiry.split('-').reverse().join('/'),days<0?'error':days<=30?'pending':'done');
  }else tag(view,'Licencia vinculada sin confirmar','off');
  tag(view,copy==null?'Respaldo sin confirmar':!copy.enabled?'Respaldo desactivado':(copy.status||'Pendiente')+(copy.verified?' · Última copia '+stamp(copy.verified):''),!copy?.enabled?'off':copy.status==='Verificado'?'done':copy.status==='En curso'?'work':copy.status==='Pendiente'?'pending':'error');
  el(view,'small','Resumen del perfil. Solo se muestran ajustes del teléfono si el usuario comparte un diagnóstico.');
  preview=el(view,'div');
  const upload=panel('Cargar documento o fotografía',true);
  const category=option(upload,['Licencia','Fotografía','Documento'],'Tipo de archivo');
  const file=el(upload,'input');file.type='file';file.accept='application/pdf,image/jpeg,image/png';
  el(upload,'small','PDF, JPG o PNG de hasta 8 MB. Se guarda una copia independiente. Comprueba el titular antes de cargar.');
  const comment=field(upload,'Instrucciones opcionales');
  button(upload,'Cargar al perfil',async()=>{
   const f=file.files[0];if(!f||!f.size||f.size>8388608||!['application/pdf','image/jpeg','image/png'].includes(f.type))throw Error('Selecciona un PDF, JPG o PNG de hasta 8 MB.');
   if(!confirm('¿Cargar '+f.name+' para '+user.name+' ('+user.email+')? Los archivos anteriores se conservarán.'))return tell('');
   await save('file',{category:category.value,name:f.name,type:f.type,text:comment.value},null,await dataURL(f));file.value='';comment.value='';
  });
  const actions=panel('Solicitar configuración o reparación',true);
  const task=option(actions,tasks,'Acción solicitada'),details=field(actions,'Indicaciones para el usuario');
  el(actions,'small','La persona decide cuándo aceptar. El sistema del teléfono controla sus permisos.');
  button(actions,'Enviar solicitud',async()=>{await save('task',{task:task.value,text:details.value.trim()});details.value=''});
 }else{
  const privacy=panel('Asistencia privada');
  el(privacy,'small','Solo tú y Administración pueden ver esta conversación. Los archivos recibidos se conservan por separado. Revisarlos no cambia tu configuración.');
  button(privacy,'Compartir diagnóstico',async()=>{if(!await share())tell('')});
 }
 async function share(){
  const text=await diagnostic();
  if(!confirm('¿Compartir este resumen con Administración?\n\n'+text))return false;
  await save('diagnostic',{text});return true;
 }
 if(!admin){
  const versions=panel('Copias anteriores en este dispositivo',true);
  const results=el(versions,'div');
  button(versions,'Consultar copias',async()=>{
   results.replaceChildren();
   const prefix=Account.prefix+'support-version-';
   await new Promise((resolve,reject)=>{
    const req=indexedDB.open('flysea-documents',1);
    req.onerror=()=>reject(Error('Sin acceso a los archivos locales.'));
    req.onupgradeneeded=()=>req.result.createObjectStore('docs');
    req.onsuccess=()=>{
     const db=req.result,tx=db.transaction('docs','readonly'),docs=tx.objectStore('docs');
     const cur=docs.openKeyCursor(IDBKeyRange.bound(prefix,prefix+'\uffff'),'prev');
     cur.onsuccess=()=>{
      const c=cur.result;if(!c)return;
      const key=c.key;
      button(results,'Recuperar '+key.substring(prefix.length).split('|')[1]+' · '+stamp(Number(key.substring(prefix.length).split('|')[0])),async()=>{
       const file=await new Promise((ok,bad)=>{const dbReq=indexedDB.open('flysea-documents',1);dbReq.onerror=bad;dbReq.onsuccess=()=>{const db=dbReq.result;const read=db.transaction('docs').objectStore('docs').get(key);read.onerror=bad;read.onsuccess=()=>ok(read.result);db.close()}});
       Account.guard();
       const url=URL.createObjectURL(file instanceof Blob?file:new Blob([file.bytes],{type:file.type}));urls.push(url);
       const link=el(results,'a','Abrir copia anterior');link.href=url;link.target='_blank';link.rel='noopener';
      });
      c.continue();
     };
     tx.oncomplete=()=>{db.close();resolve()};tx.onabort=()=>{db.close();reject(Error('No se pudieron consultar las copias.'))}
    }
   });
   if(!results.childElementCount)el(results,'small','Todavía no hay versiones locales anteriores.');
  });
 }
 const conversation=panel(admin?'Responder al usuario':'Pedir ayuda');
 const message=field(conversation,admin?'Escribe una respuesta':'Describe el problema sin incluir contraseñas');
 const send=async kind=>{if(!message.value.trim())throw Error('Escribe un mensaje.');await save(kind,{text:message.value.trim()});message.value=''};
 if(!admin)button(conversation,'Solicitar ayuda',()=>send('help'));
 button(conversation,'Enviar mensaje',()=>send('message'));
 button(conversation,'Marcar como resuelto',async()=>{if(!confirm('¿Marcar la consulta como resuelta?'))return tell('');await save('resolved',{text:message.value.trim()});message.value=''});
 const log=panel('Historial y archivos');
 const filter=option(log,['Todo','Documentos','Solicitudes','Conversación'],'Filtrar historial');filter.onchange=()=>draw();
 button(log,'Actualizar historial',()=>refresh());
 history=el(log,'div','','history');
 const more=button(log,'Ver anteriores',async()=>refresh(rows.at(-1).id));more.hidden=true;
 async function refresh(before=null){
  const result=await api('list',person,{},before);
  rows=before?[...rows,...result]:result;
  more.hidden=result.length<100;draw();
 }
 async function retrieve(r){
  const data=await api('download',person,{},r.id);
  const bytes=Uint8Array.from(atob(data.data),c=>c.charCodeAt(0));
  return new File([bytes],r.details.name,{type:data.type});
 }
 async function perform(r){
  const task=r.details.task;
  if(!confirm('¿Aceptar la solicitud de '+task+'?'))return tell('');
  if(task==='Nombre'||task==='Notificaciones'){
   const target=task==='Nombre'?id('editName'):id('avisos')||id('chatPushSettings');
   if(!target||target.hidden)throw Error('Esta opción no está disponible en este dispositivo.');
   dialog.close();if(task==='Nombre')target.click();else if(id('fsAlertSettings'))id('fsAlertSettings').open=true;target.scrollIntoView({block:'center'});return;
  }
  try{
   if(task==='Diagnóstico'){if(!await share())return tell('')}
   else if(task==='Respaldo'){if(!await window.fsRetryCopy?.())throw Error('Revisa que Drive esté activo y vuelve a intentar cuando termine la copia actual.')}
   else if(task==='Sincronización'){if(!await window.fsRetrySync?.())throw Error('Sincronización pendiente. Revisa la conexión.')}
   else if(task==='Cámara'){const stream=await navigator.mediaDevices.getUserMedia({video:true,audio:false});stream.getTracks().forEach(t=>t.stop())}
   else if(task==='Ubicación')await new Promise((ok,fail)=>navigator.geolocation.getCurrentPosition(()=>ok(),fail,{timeout:15000}));
   else throw Error('Solicitud desconocida.');
  }catch(e){await save('failed',{},r.id);throw Error(['Ubicación','Cámara'].includes(task)?'Comprueba los permisos del teléfono y vuelve a intentar.':e.message)}
  await save('done',{},r.id);
 }
 function draw(){
  history.replaceChildren();
  if(preview){
   preview.replaceChildren();
   const d=rows.find(r=>r.kind==='diagnostic'&&r.own);
   if(d){el(preview,'small','Último diagnóstico compartido · '+stamp(d.created));el(preview,'div',d.details.text,'note off')}
   else el(preview,'small','Sin diagnóstico en el historial visible');
  }
  for(const r of rows){
   const {kind,details:d}=r;
   if(filter.value==='Documentos'&&kind!=='file'||filter.value==='Solicitudes'&&!['task','help','failed','done','decline','accept'].includes(kind)||filter.value==='Conversación'&&!['message','help','resolved'].includes(kind))continue;
   const p=el(history,'div','','panel'+(r.own?' own':''));
   el(p,'small',r.author+' · '+stamp(r.created));
   tag(p,(label[kind]||kind)+' · #'+(r.parent||r.id),color[kind]||'off');
   if(d.task)el(p,'strong',d.task);
   if(d.category)el(p,'strong',d.category+' · '+d.name);
   if(d.text)el(p,'div',d.text).style.whiteSpace='pre-wrap';
   if(kind!=='file'&&kind!=='task')continue;
   const pending=!r.outcome||r.outcome==='failed';
   const state=r.outcome;
   const text=kind==='file'?(state==='accept'?'Recepción confirmada':state==='decline'?'Recepción rechazada':'Falta confirmar recepción'):
    state==='done'?'Autorizado y realizado':state==='failed'?'No completado · Reintentar':state==='decline'?'No autorizado':'Autorización pendiente';
   tag(p,text,color[state]||'pending');
   if(kind==='file'){
    button(p,'Recuperar esta versión',async()=>{
     const f=await retrieve(r),url=URL.createObjectURL(f);urls.push(url);
     const link=el(p,'a','Abrir '+f.name);link.href=url;link.target='_blank';link.rel='noopener';
     const dl=el(p,'a','Descargar copia');dl.href=url;dl.download='FLYSEA-'+r.id+({'application/pdf':'.pdf','image/jpeg':'.jpg','image/png':'.png'}[f.type]);
    });
    if(!admin&&d.category==='Licencia'&&d.type==='application/pdf'&&r.outcome!=='decline'){
     button(p,'Revisar en el formulario de licencia',async()=>{
      const input=id('singlePDF');
      if(!input||input.disabled||id('documentMode').value!=='one'||input.files.length)throw Error('Selecciona Una licencia y termina cualquier carga pendiente antes de continuar.');
      if(!confirm('¿Preparar el PDF en el formulario? Revisa fechas y cobertura antes de pulsar Guardar.'))return tell('');
      const dt=new DataTransfer();dt.items.add(await retrieve(r));
      if(input.files.length||id('documentMode').value!=='one')throw Error('El formulario ha cambiado. Revisa la licencia actual.');
      input.files=dt.files;
      dialog.close();input.dispatchEvent(new Event('change',{bubbles:true}));input.scrollIntoView({block:'center'});
     });
    }
   }
   if(admin||!pending)continue;
   if(kind==='file')button(p,'Confirmar recepción',()=>save('accept',{},r.id));
   else{
    if(['Nombre','Notificaciones'].includes(d.task)) {
     button(p,'Ir a configuración',()=>perform(r));
     button(p,'Confirmar que lo hice',async()=>{if(confirm('¿Ya completaste el ajuste?'))await save('done',{},r.id);else tell('')});
    }else button(p,'Aceptar y realizar',()=>perform(r));
   }
   button(p,'Rechazar',async()=>{if(confirm('¿Rechazar esta solicitud?'))await save('decline',{},r.id);else tell('')});
  }
  if(!history.childElementCount)el(history,'small','Sin gestiones en esta vista.');
 }
 dialog.showModal();tell('Consultando…');
 refresh().then(()=>tell('')).catch(e=>tell(e.message,'error'));
}
let mine;
let supportRows=null,paintProfile=()=>{};
function setupChecklist(){
 const anchor=id('fsAlertSettings')||id('revistaSettings');if(!anchor)return;
 const css=el(document.head,'style');
 css.textContent=`
 #fsChecklist .fsLine.fsSwitch{grid-template-columns:20px minmax(0,1fr) auto 36px;gap:6px;opacity:1}
 #fsChecklist .fsTrack{display:block;background:#697887;border-radius:12px;width:36px;height:22px;padding:3px;box-sizing:border-box}
 #fsChecklist .fsTrack:before{display:block;content:"";width:16px;height:16px;border-radius:50%;background:white}
 #fsChecklist [aria-checked=true] .fsTrack{background:#087758}
 #fsChecklist [aria-checked=true] .fsTrack:before{transform:translateX(14px)}
 #fsChecklist button:disabled .fsTrack{opacity:.45}
 #fsChecklist .fsSwitchNote{display:block;font:13px/1.4 system-ui;color:inherit;margin:6px 0 10px}
 #fsChecklist .fsSwitchNote:empty{display:none}
 #fsChecklist .fsEnableAll{min-height:44px;background:#116650;color:white;border-radius:12px;width:100%;margin:0;font:600 15px system-ui}
 #fsChecklist{--profile-ink:#153648;--profile-line:#cbd8df;--profile-card:#fff;padding:0;margin:22px 0 18px;border:0;background:transparent!important;color:var(--profile-ink)!important;letter-spacing:normal;text-align:left}
 html.dark #fsChecklist{--profile-ink:#f5f5f5;--profile-line:#494949;--profile-card:#191919}
 html.light #fsChecklist{--profile-ink:#182f3b;--profile-line:#cbd8df;--profile-card:#fff}
 #fsChecklist .fsGroup{margin:0 0 14px;min-width:0}
 #fsChecklist .fsGroupTitle{display:block;color:var(--profile-ink)!important;font:700 16px/1.25 system-ui;margin:0 0 7px;letter-spacing:normal}
 #fsChecklist .fsGroupRows{border:1px solid var(--profile-line);border-radius:13px;background:var(--profile-card);overflow:hidden}
 #fsChecklist .fsLine{display:grid!important;grid-template-columns:21px minmax(0,1fr) auto 11px;align-items:center;gap:8px;min-height:45px;width:100%;text-align:left;font:600 14px/1.3 system-ui!important;color:var(--profile-ink)!important;background:transparent!important;border:0!important;border-radius:0!important;box-shadow:none!important;margin:0!important;padding:8px 10px!important;letter-spacing:normal}
 #fsChecklist .fsLine+.fsLine{border-top:1px solid var(--profile-line)!important}
 #fsChecklist .fsLine:active{background:color-mix(in srgb,var(--profile-ink) 7%,transparent)!important}
 #fsChecklist .fsLine svg{width:20px;height:20px;display:block;flex:none;color:var(--profile-ink)}
 #fsChecklist .fsLine .fsChevron{width:12px;height:12px;opacity:.75}
 #fsChecklist .fsLine .fsLineTitle{color:var(--profile-ink)!important;min-width:0;overflow-wrap:normal;hyphens:auto}
 #fsChecklist .fsState{margin:0!important;padding:5px 8px;font-size:12px;max-width:122px;text-align:right;line-height:1.2;border-radius:9px;white-space:normal}
 @media(max-width:370px){#fsChecklist .fsLine{grid-template-columns:18px minmax(0,1fr) auto 9px;gap:5px;padding:8px 7px!important;font-size:13px!important}#fsChecklist .fsLine svg{width:18px;height:18px}#fsChecklist .fsState{font-size:11px;max-width:98px;padding:5px 6px}}
 .fsFlag{display:block!important;margin:7px 0!important;width:fit-content;max-width:100%;letter-spacing:normal}
 [data-choice=yes] [aria-pressed=true]{outline:3px solid #60d6a8!important}
 [data-choice=no] [aria-pressed=true]{outline:3px solid #ff8892!important}
 #fsChecklist details.fsMore{background:transparent!important;color:var(--profile-ink)!important;padding:0!important;margin:6px 0 0!important;border:0}
 #avisos .fsLine.fsSwitch{min-height:42px;padding:5px 9px!important}
 #avisos .fsLine.fsSwitch .fsState{font-size:11px;padding:2px 3px;max-width:70px;background:transparent!important;color:inherit!important;opacity:.78}
 #avisos .fsSwitch.planned .fsTrack{background:#94702a}
 #fsChecklist #avisos .fsEnableAll{min-height:36px;margin:7px 0 0;font-size:14px}
 #fsChecklist #avisos .fsSwitchNote{font-size:12px;margin:5px 2px}
 #fsChecklist #avisos .fsMore>summary{min-height:34px;padding:6px}
 #fsAlertSettings[hidden],#notificaciones[hidden],#avisos [hidden]{display:none!important}
 #fsChecklist .fsMore>summary{cursor:pointer;padding:10px 7px;font-weight:650;font-size:13px;color:var(--profile-ink)!important;min-height:42px}
 `;
 const box=document.createElement('section');box.id='fsChecklist';box.setAttribute('aria-label','Estado de mi perfil');anchor.before(box);
 const group=title=>{
  const holder=el(box,'div','','fsGroup');el(holder,'h2',title,'fsGroupTitle');
  return {holder,rows:el(holder,'div','','fsGroupRows')};
 };
 const account=group('Cuenta y documentos'),backup=group('Respaldo'),help=group('Asistencia'),permissions=group('Notificaciones y avisos');
 const more=el(permissions.holder,'details','','fsMore'),summary=el(more,'summary','Más permisos');
 const list=el(more,'div','','fsGroupRows'),refs=new Map(),flags=new Map();
 const choices={yes:['Autorizado','done'],no:['No autorizado','error'],pending:['Pendiente','pending'],wait:['En proceso','work'],na:['No disponible','off'],unknown:['Sin confirmar','off']};
 const icons={
  weatherPushSettings:'<path d="M6 16a5 5 0 1 1 2-10 6 6 0 0 1 11 4 3 3 0 0 1 0 6h-3M12 11l-3 5h5l-3 6"/>',
  screen:'<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M10 18h4"/>',
  driveAlerts:'<path d="M7 18a5 5 0 1 1 1-10 6 6 0 0 1 11 3 4 4 0 0 1-1 7M13 11v4m0 3v1"/>',
  notificaciones:'<path d="M4 18h16l-2-4V9a6 6 0 0 0-12 0v5zM10 21h4"/>',
  accessBanner:'<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M7 10h10M7 14h6"/>',
  access:'<circle cx="12" cy="8" r="3"/><path d="M5 20v-2a7 7 0 0 1 14 0v2"/>',
  license:'<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  photo:'<path d="M3 7h4l2-3h6l2 3h4v13H3z"/><circle cx="12" cy="13" r="3.5"/>',
  drive:'<path d="M7 19a5 5 0 1 1 .8-9.9 6.5 6.5 0 0 1 12.5 2A4 4 0 0 1 18 19z"/>',
  backup:'<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
  files:'<path d="M3 7V5h7l2 2h9v13H3z"/>',
  requests:'<path d="m3 8 9-5 9 5-9 5zM3 12l9 5 9-5M3 16l9 5 9-5"/>',
  revistaSettings:'<path d="M12 5v15M12 5Q6 2 3 5v13q5-2 9 2 4-4 9-2V5q-3-3-9 0"/>',
  chatPushSettings:'<path d="M20 11a8 8 0 0 1-8 8H8l-5 3 1.5-6A8 8 0 1 1 20 11z"/>',
  geophysicalPushSettings:'<path d="M2 12h5l3-8 4 16 3-8h5"/>',
  phone:'<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>',
  camera:'<rect x="3" y="6" width="18" height="13" rx="2"/><circle cx="12" cy="12.5" r="3.5"/>',
  geolocation:'<path d="M20 10c0 5-8 11-8 11s-8-6-8-11a8 8 0 1 1 16 0z"/><circle cx="12" cy="10" r="2.5"/>'
 };
 const icon=(parent,shape,cls='')=>{
  const holder=el(parent,'span','','fsIcon'+(cls?' '+cls:''));
  holder.innerHTML='<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"'+(cls?' class="'+cls+'"':'')+'>'+shape+'</svg>';
 };
 const row=(key,title,dest,group)=>{
  const b=el(group,dest?'button':'div','','fsLine');icon(b,icons[key]);el(b,'span',title,'fsLineTitle');
  const label=el(b,'span','','fsState off');refs.set(key,label);
  if(dest){icon(b,'<path d="m9 5 7 7-7 7"/>','fsChevron');b.type='button';b.onclick=()=>{
    const target=typeof dest==='function'?dest():id(dest);
    if(target===mine){mine.click();return}
    if(target){
     for(let parent=target.closest('details');parent;parent=parent.parentElement?.closest('details'))parent.open=true;
     target.scrollIntoView({block:'center'});
    }
  }}else el(b,'span');
 };
 const set=(key,txt,kind)=>{const n=refs.get(key);if(!n)return;
  if(n.textContent!==txt)n.textContent=txt;n.className='fsState '+kind;
 };
 row('access','Acceso a FLYSEA',null,account.rows);set('access','Autorizado','done');
 row('license','Licencia de pesca',()=>id('recoveredLicense')||id('licenses'),account.rows);
 row('photo','Foto de perfil',()=>id('localAvatar')||id('identityCard'),account.rows);
 
 row('backup','Estado de la copia',()=>id('fsDriveStatus')||id('actions'),backup.rows);
 const openStatus=refs.get('backup').parentElement,normalStatus=openStatus.onclick;
 openStatus.onclick=()=>{
  if(window.member?.admin&&id('fsDriveStatus')?.dataset.backup==='Autorización de Google pendiente'){
   location.href='./admin.html#respaldo';return
  }
  normalStatus()
 };
 row('files','Archivos',()=>mine,help.rows);
 row('requests','Gestiones',()=>mine,help.rows);
 const settings=[['weatherPushSettings','Tiempo y tsunami'],['geophysicalPushSettings','Sismos'],['chatPushSettings','Mensajes'],['revistaSettings','Revista FLYSEA']];
 if(window.member?.admin){
  settings.push(['notificaciones','Solicitudes de acceso'],['driveAlerts','Fallas de Drive']);
  const box=el(anchor,'section');box.id='driveAlerts';box.hidden=true;
  const yes=el(box,'button','Autorizar'),no=el(box,'button','No autorizar'),msg=el(box,'small');
  msg.setAttribute('role','status');yes.type=no.type='button';
  async function driveAlertState(onoff=null){
   box.dataset.choice='wait';yes.disabled=no.disabled=true;
   try{
    if(!navigator.serviceWorker||!window.PushManager||!window.Notification){box.dataset.choice='na';return}
    if(onoff===true&&Notification.permission!=='granted'&&await Notification.requestPermission()!=='granted'){
     msg.textContent='Autoriza las notificaciones en el teléfono.';box.dataset.choice='no';return
    }
    const reg=await navigator.serviceWorker.ready;
    let sub=await reg.pushManager.getSubscription();
    const call=async(flag)=>{
     Account.guard();
     const keys=sub?.toJSON().keys;
     const {data,error}=await Account.client.rpc('fs_drive_alerts',{device:sub?.endpoint||null,p256key:keys?.p256dh||null,authkey:keys?.auth||null,onoff:flag});
     Account.guard();if(error||!data)throw Error();return data;
    };
    if(onoff===true&&!sub){
     const {key}=await call(null);
     const raw=atob(key.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(key.length/4)*4,'='));
     sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:Uint8Array.from(raw,c=>c.charCodeAt(0))})
    }
    const info=await call(onoff);
    box.dataset.choice=info.subscribed&&Notification.permission==='granted'?'yes':'no';
    msg.textContent='';
   }catch{box.dataset.choice='unknown';msg.textContent='No se pudo confirmar el aviso de Drive.'}
   finally{yes.disabled=no.disabled=false}
  }
  yes.onclick=()=>driveAlertState(true);no.onclick=()=>driveAlertState(false);
  driveAlertState();
 }
 const master='screen';
 row(master,'Notificaciones en pantalla',master,permissions.rows);
 for(const [key,title] of settings)row(key,title,key,permissions.rows);
 if(window.member?.admin)row('accessBanner','Solicitudes en la app','notificaciones',permissions.rows);
 row('drive','Respaldo en Drive',()=>id('fsDriveStatus'),backup.rows);
 const options=[...settings,['drive','Respaldo en Drive']];
 const source=k=>id(k==='drive'?'fsDriveStatus':k);
 const stateOf=k=>source(k)?.dataset.choice||'unknown';
  const repaired=k=>k==='chatPushSettings'||k==='notificaciones';
 const pref=k=>Account.prefix+'notice-default:'+k;
 function selected(k){
  if(stateOf(k)==='yes')return true;
  if(k==='driveAlerts')return false;
  if(['unknown','na','wait'].includes(stateOf(k)))return false;
  if(k==='weatherPushSettings'&&localStorage.getItem('flysea-weather-consent:'+Account.uid)==='no')return false;
  if(k==='geophysicalPushSettings'&&localStorage.getItem('flysea-event-consent:'+Account.uid)==='no')return false;
  if(k==='chatPushSettings'&&localStorage.getItem('flysea-chat-notify:'+Account.uid)==='0')return false;
  return localStorage.getItem(pref(k))!=='off';
 }
 function control(k,on){
  const s=source(k);
  if(!s)return;
  if(k==='drive')return s;
  if(k==='notificaciones')return s.querySelector('button');
  if(k==='chatPushSettings')return s.querySelector('[data-chat-toggle]');
  if(k.endsWith('PushSettings'))return s.querySelector(on?'[data-event-yes]':'[data-event-no]');
  return s.querySelectorAll('button')[on?0:1];
 }
 const feedback=el(permissions.holder,'small','','fsSwitchNote');
 feedback.setAttribute('role','status');
 permissions.holder.insertBefore(feedback,more);
 const note=el(permissions.holder,'small','Tiempo y sismos usan tu zona aproximada hasta 7 días. Los avisos no sustituyen al SAE.','fsSwitchNote');
 permissions.holder.insertBefore(note,more);
 const all=el(permissions.holder,'button','Autorizar seleccionados','fsEnableAll');
 all.type='button';permissions.holder.insertBefore(all,feedback);
 let changing=false,initializing=true;
 setTimeout(()=>{initializing=false;refreshSwitches()},10000);
 function available(k){
  const state=stateOf(k),btn=control(k,state!=='yes');
  return (['yes','no','pending'].includes(state)||repaired(k)&&state==='unknown'&&btn?.dataset.retry==='yes')&&btn&&!btn.disabled&&typeof btn.onclick==='function';
 }
 const buttonFor=k=>refs.get(k).parentElement;
 function switchFor(k,title,fn){
  const b=buttonFor(k);b.classList.add('fsSwitch');
  b.setAttribute('role','switch');b.setAttribute('aria-label',title);
  b.lastElementChild.remove();
  el(b,'span','','fsTrack').setAttribute('aria-hidden','true');
  b.onclick=fn;
 }
 const banner=()=>id('notificaciones')?.querySelector('input');
 function refreshSwitches(){
  let count=0,pending=0,loading=false;
  for(const [key] of options){
   const b=buttonFor(key),on=stateOf(key)==='yes',ready=available(key);
   const planned=key!=='drive'&&ready&&!on&&selected(key);
   b.setAttribute('aria-checked',String(on||(!repaired(key)&&planned)));
   b.disabled=changing||(!ready&&(!repaired(key)||stateOf(key)==='wait'));
   if(key==='drive')continue;
   if(on)count++;
   if(planned)pending++;
   if(initializing&&(stateOf(key)==='wait'||!source(key)?.dataset.choice))loading=true;
   const status=on?'Activo':planned?'Por autorizar':repaired(key)&&stateOf(key)==='unknown'?(ready?'Reintentar':'Sin confirmar'):ready?'Inactivo':stateOf(key)==='wait'?'…':'No disponible';
   set(key,status,on?'done':planned?'pending':'off');
   b.setAttribute('aria-description',status);
   b.classList.toggle('planned',planned)
  }
  const m=buttonFor(master);
  m.setAttribute('aria-checked',String(count>0));
  m.setAttribute('aria-label',count?'Desactivar notificaciones en pantalla':pending?'Autorizar notificaciones seleccionadas':'Activar todas las notificaciones en pantalla');
  m.disabled=changing||loading||!settings.some(([k])=>available(k));
  set(master,loading?'…':count?count+'/'+settings.length:pending?'Pendiente':'Inactivo',count?'done':'off');
  all.hidden=!pending;all.disabled=changing||loading;
  all.textContent=changing?'Actualizando…':'Autorizar seleccionados';
  if(refs.has('accessBanner')){
   const input=banner(),b=buttonFor('accessBanner');
   b.disabled=!input||changing;b.setAttribute('aria-checked',String(!!input?.checked));
   set('accessBanner',input?.checked?'Activo':'Inactivo',input?.checked?'done':'off')
  }
 }
 async function apply(items,on){
  if(changing)return;
  changing=true;refreshSwitches();feedback.textContent='';
  const failed=[];
  try{
   if(on&&items.some(([k])=>k!=='drive')&&window.Notification?.permission!=='granted'){
    if(!window.Notification||await Notification.requestPermission()!=='granted'){
     feedback.textContent='Permite las notificaciones del teléfono y abre FLYSEA desde su icono.';return
    }
   }
   for(const [key,title] of items){
    if(!available(key)){failed.push(title);continue}
    try{
     Account.guard();
     if(on!==(stateOf(key)==='yes'))await control(key,on).onclick();
     if(on!==(stateOf(key)==='yes')||stateOf(key)==='unknown')failed.push(title);
     else if(key!=='drive')localStorage.setItem(pref(key),on?'on':'off');
    }catch{failed.push(title)}
   }
   if(failed.length)feedback.textContent=(items.length===1&&source(items[0][0])?.querySelector('[data-event-status],[role="status"]')?.textContent)||'Revisa los permisos de '+failed.join(', ')+'.';
  }catch{feedback.textContent='Revisa los permisos del teléfono.'}
  finally{changing=false;paint()}
 }
 all.onclick=()=>apply(settings.filter(([k])=>available(k)&&selected(k)&&stateOf(k)!=='yes'),true);
 switchFor(master,'Notificaciones en pantalla',()=>{
  const on=!settings.some(([k])=>stateOf(k)==='yes');
  const ready=settings.filter(([k])=>available(k));
  const chosen=ready.filter(([k])=>selected(k));
  return apply(on&&chosen.length?chosen:ready,on)
 });
 for(const item of options){
  const [key,title]=item;
  switchFor(key,title,()=>{
    if(!repaired(key))return apply([item],key==='drive'?stateOf(key)!=='yes':!selected(key));
    if(!available(key)){
     feedback.textContent=source(key)?.querySelector('[data-event-status],[role="status"]')?.textContent||'No se pudo comprobar '+title+'. Vuelve a abrir FLYSEA.';
     return;
    }
    if(control(key,true)?.dataset.retry==='yes'){
     return Promise.resolve(control(key,true).onclick()).finally(()=>{paint();feedback.textContent=source(key)?.querySelector('[data-event-status],[role="status"]')?.textContent||'Revisa el estado e intenta activar el aviso.'});
    }
    return apply([item],stateOf(key)!=='yes');
   });
 }
 if(refs.has('accessBanner'))switchFor('accessBanner','Solicitudes en la app',()=>{banner()?.click();refreshSwitches()});
 permissions.holder.id='avisos';
 for(const test of anchor.querySelectorAll('[data-chat-test],[data-chat-badge-test]')){
  const proxy=el(more,'button',test.textContent);proxy.type='button';
  proxy.onclick=async()=>{await test.onclick?.();feedback.textContent=id('chatPushSettings').querySelector('[role=status]').textContent};
  const sync=()=>{proxy.hidden=test.hidden;proxy.disabled=test.disabled};sync();
  new MutationObserver(sync).observe(test,{attributes:true})
 }
 anchor.hidden=true;if(id('notificaciones'))id('notificaciones').hidden=true;
 row('phone','Avisos del teléfono',null,list);
 row('camera','Cámara',null,list);row('geolocation','Ubicación',null,list);
 const flag=(key,node,txt,color)=>{
  if(!node)return;
  if(!flags.has(key)){const n=document.createElement('span');node.after(n);flags.set(key,n)}
  const n=flags.get(key);if(n.textContent!==txt)n.textContent=txt;
  n.className='fsState fsFlag '+color;
 };
 function paint(){
  const d=id('licenses')?.dataset||{};
  const local=[d.pdf,d.pdfInland,d.legacy],loaded=d.remote==='loaded'||local.includes('loaded');
  const empty=local.every(s=>s==='empty')&&d.remote==='empty';
  const fileList=supportRows?.filter(r=>r.kind==='file')||[];
  const received=fileList.some(r=>r.details.category==='Licencia'&&r.outcome!=='decline');
  if(loaded)set('license',d.remote==='loaded'?'Cargada':'Cargada en el teléfono','done');
  else if(received)set('license','Recibida · Revisar','pending');
  else if(empty)set('license','No cargada','pending');
  else set('license',...choices.unknown);
  for(const [field,key] of [['licenseStart','pdf'],['licenseStartInland','pdfInland']]){
   const target=id(field)?.closest('label');
   const available=d[key]==='loaded';
   const choice=id(key)?.files?.length||(!id(key)?.closest('details')?.hidden&&id('singlePDF')?.files?.length);
   flag(key,target,choice?'Nuevo PDF sin guardar':available?'PDF local cargado':d.remote==='loaded'?'PDF central disponible':d[key]==='empty'?'Sin PDF local':'PDF local sin confirmar',choice?'pending':available||d.remote==='loaded'?'done':'off');
  }
  let declared=false;try{declared=localStorage.getItem(Account.prefix+'resident')==='yes'&&!!localStorage.getItem(Account.prefix+'birth')}catch{}
  flag('identity',id('identityPanel')?.querySelector('summary'),declared?'Declaración guardada':'Sin declaración guardada',declared?'done':'off');
  const photo=window.member?.photo||d.photo==='loaded'||d.localAvatar==='loaded';
  set('photo',photo?'Cargada':d.localAvatar==='empty'?'No cargada':'Sin confirmar',photo?'done':d.localAvatar==='empty'?'pending':'off');
  const drive=id('fsDriveStatus'),choice=drive?.dataset.choice||'unknown',backup=drive?.dataset.backup;
  set('drive',...choices[choice]);flag('drive',drive,'Respaldo · '+choices[choice][0],choices[choice][1]);
  if(choice==='yes')set('backup',backup||'Sin confirmar',backup==='Verificado'?'done':['En curso','Reintentando'].includes(backup)?'work':['Pendiente','Conexión con Drive pendiente'].includes(backup)?'pending':backup?'error':'off');
  else set('backup',choice==='no'?'Desactivado':'Sin confirmar','off');
  if(supportRows){
   const waiting=supportRows.filter(r=>['file','task'].includes(r.kind)&&(!r.outcome||r.outcome==='failed')).length;
   const count=fileList.length;
   set('files',count?count+(count===1?' cargado':' cargados'):'Sin archivos',count?'done':'off');
   set('requests',waiting?waiting+' por revisar':'Sin pendientes',waiting?'pending':'done');
  }else{set('files',...choices.unknown);set('requests',...choices.unknown)}
  let pending=0;
  for(const [key] of settings){
   const section=id(key),state=section?.dataset.choice||'unknown';
   const [txt,kind]=choices[state]||choices.unknown;
   set(key,txt,kind);if(state==='pending')pending++;
   flag(key,section?.querySelector('h2'),txt,kind);
   if(section&&key!=='chatPushSettings'){
    const buttons=section.querySelectorAll('button');
    if(buttons.length===2)buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(state===(i?'no':'yes'))));
   }
  }
  refreshSwitches();summary.textContent='Permisos y pruebas';

  set('phone',...choices[({granted:'yes',denied:'no',default:'pending'})[window.Notification?.permission]||'na']);
 }
 paintProfile=paint;
 const check=async key=>{
  set(key,...choices.unknown);
  try{const s=await navigator.permissions.query({name:key});
   const show=()=>set(key,...choices[({granted:'yes',denied:'no',prompt:'pending'})[s.state]||'unknown']);
   s.onchange=show;show()
  }catch{}
 };
 document.addEventListener('change',e=>{if(['pdf','pdfInland','singlePDF','documentMode','scopeChoice'].includes(e.target.id))paint()});
 document.addEventListener('click',e=>{if(['saveExemption','removeExemption'].includes(e.target.id))paint()});
 const controlsObserver=new MutationObserver(refreshSwitches);
 controlsObserver.observe(anchor,{subtree:true,attributes:true,attributeFilter:['disabled']});
 controlsObserver.observe(id('actions'),{subtree:true,attributes:true,attributeFilter:['disabled']});
 const observer=new MutationObserver(paint);
 observer.observe(document.body,{subtree:true,attributes:true,attributeFilter:['data-choice','data-backup','data-remote','data-legacy','data-pdf','data-pdf-inland','data-local-avatar','data-photo']});
 const update=()=>{if(!document.hidden){paint();check('camera');check('geolocation')}};
 document.addEventListener('visibilitychange',update);update();
 const revealHash=()=>{if(['#avisos','#notificaciones','#fsAlertSettings',...settings.map(([k])=>'#'+k)].includes(location.hash))requestAnimationFrame(()=>permissions.holder.scrollIntoView({block:'center'}))};
 window.addEventListener('flysea-access-state',refreshSwitches);
 window.addEventListener('storage',()=>setTimeout(refreshSwitches,0));
 if(window.member?.admin)setTimeout(refreshSwitches,4000);
 addEventListener('hashchange',revealHash);revealHash();
}
async function badge(){
 if(!mine)return;
 try{
  const data=await api('list',Account.uid);
  while(data.length&&data.length%100===0){
   const prev=await api('list',Account.uid,{},data.at(-1).id);
   if(!prev.length||prev[0].id>=data.at(-1).id)break;
   data.push(...prev);
  }
  supportRows=data;paintProfile();
  const count=data.filter(r=>['file','task'].includes(r.kind)&&(!r.outcome||r.outcome==='failed')).length;
  mine.textContent='Ayuda y documentos'+(count?' · '+count+' pendientes':data[0]?.kind==='message'&&!data[0].own?' · Respuesta de Administración':'');
 }catch{supportRows=null;paintProfile();mine.textContent='Ayuda y documentos'}
}
if(admin){
 window.fsOverview=()=>api('overview',null).catch(()=>null);
 window.fsAssist=(card,u,copy,licenses,overview)=>{
  if(u.state!=='Autorizado'||!u.owner)return;
  const info=tag(card,'Consultando asistencia…','work');
  const btn=el(card,'button','Asistir al perfil');btn.type='button';
  let lic;
  licenses.then(x=>{lic=x?.[u.owner]});
  btn.onclick=()=>open(u.owner,u,copy,lic);
  overview.then(all=>{
   const a=all?.[u.owner];
   info.className='fsState '+(!all?'off':a?.open||a?.pending?'pending':a?.files?'done':'off');
   info.textContent=!all?'Asistencia sin confirmar':!a?'Sin gestiones de asistencia':[
    a.open?'Ayuda solicitada':'Asistencia',a.files?a.files+' archivos cargados':'Sin archivos',a.accepted+' con recepción confirmada',a.pending+' pendientes'].join(' · ');
  });
 };
}else if(id('actions')){
 mine=document.createElement('button');mine.type='button';mine.textContent='Ayuda y documentos';
 id('actions').before(mine);mine.onclick=()=>open(Account.uid);setupChecklist();badge();
 addEventListener('pageshow',badge);document.addEventListener('visibilitychange',()=>{if(!document.hidden)badge()});
}
})();