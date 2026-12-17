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
   const target=task==='Nombre'?id('editName'):id('chatPushSettings');
   if(!target||target.hidden)throw Error('Esta opción no está disponible en este dispositivo.');
   dialog.close();if(task==='Nombre')target.click();target.scrollIntoView({block:'center'});return;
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
 const anchor=id('revistaSettings');if(!anchor)return;
 const css=el(document.head,'style');
 css.textContent=`
 #fsChecklist{padding:13px;margin:14px 0;border-radius:16px;background:#f2f7fa;color:#153648;letter-spacing:normal;text-align:left}
 #fsChecklist strong{font-size:17px}
 #fsChecklist small{display:block;color:#415e70;font-size:13px;margin:4px 0 8px}
 #fsChecklist .fsLine{display:flex!important;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:4px 7px;min-height:42px;width:100%;text-align:left;font:600 14px/1.3 system-ui!important;color:#153648!important;background:transparent!important;border:0!important;border-top:1px solid #cedfe7!important;border-radius:0!important;box-shadow:none!important;margin:0!important;padding:6px 0!important;letter-spacing:normal}
 #fsChecklist .fsState{margin:0 0 0 auto;padding:5px 8px;font-size:13px;max-width:100%}
 .fsFlag{display:block!important;margin:7px 0!important;width:fit-content;max-width:100%;letter-spacing:normal}
 [data-choice=yes] [aria-pressed=true]{outline:3px solid #60d6a8!important}
 [data-choice=no] [aria-pressed=true]{outline:3px solid #ff8892!important}
 #fsChecklist details{background:transparent!important;color:#153648!important;padding:0!important;margin:0!important}
 #fsChecklist summary{cursor:pointer;padding:8px 0;font-weight:650;font-size:14px}
 `;
 const box=document.createElement('section');box.id='fsChecklist';anchor.before(box);
 el(box,'strong','Estado de mi perfil');
 el(box,'small','Toca un elemento para revisarlo. Los permisos son opcionales.');
 const main=el(box,'div'),more=el(box,'details'),summary=el(more,'summary','Permisos y avisos');
 const list=el(more,'div'),refs=new Map(),flags=new Map();
 const choices={yes:['Autorizado','done'],no:['No autorizado','error'],pending:['Pendiente','pending'],wait:['En proceso','work'],na:['No disponible','off'],unknown:['Sin confirmar','off']};
 const row=(key,title,dest,group=main)=>{
  const b=el(group,dest?'button':'div','','fsLine');el(b,'span',title);
  const label=el(b,'span','','fsState off');refs.set(key,label);
  if(dest){b.type='button';b.onclick=()=>{
    const target=typeof dest==='function'?dest():id(dest);
    if(target===mine){mine.click();return}
    if(target){target.closest('details')?.setAttribute('open','');target.scrollIntoView({block:'center'})}
  }}
 };
 const set=(key,txt,kind)=>{const n=refs.get(key);if(!n)return;
  if(n.textContent!==txt)n.textContent=txt;n.className='fsState '+kind;
 };
 row('access','Acceso a FLYSEA');set('access','Autorizado','done');
 row('license','Licencia de pesca',()=>id('recoveredLicense')||id('licenses'));
 row('photo','Foto de perfil',()=>id('localAvatar')||id('identityCard'));
 row('drive','Respaldo en Drive',()=>id('fsDriveStatus')||id('actions'));
 row('backup','Estado de la copia',()=>id('fsDriveStatus')||id('actions'));
 row('files','Archivos de asistencia',()=>mine);
 row('requests','Gestiones',()=>mine);
 const settings=[['revistaSettings','Revista'],['chatPushSettings','Avisos de mensajes'],['geophysicalPushSettings','Avisos sísmicos']];
 for(const [key,title] of settings)row(key,title,key,list);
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
   flag(key,target,choice?'Nuevo PDF sin guardar':available?'PDF local cargado':d[key]==='empty'?'Sin PDF local':'PDF local sin confirmar',choice?'pending':available?'done':'off');
  }
  let declared=false;try{declared=localStorage.getItem(Account.prefix+'resident')==='yes'&&!!localStorage.getItem(Account.prefix+'birth')}catch{}
  flag('identity',id('identityPanel')?.querySelector('summary'),declared?'Declaración guardada':'Sin declaración guardada',declared?'done':'off');
  const photo=window.member?.photo||d.photo==='loaded'||d.localAvatar==='loaded';
  set('photo',photo?'Cargada':d.localAvatar==='empty'?'No cargada':'Sin confirmar',photo?'done':d.localAvatar==='empty'?'pending':'off');
  const drive=id('fsDriveStatus'),choice=drive?.dataset.choice||'unknown',backup=drive?.dataset.backup;
  set('drive',...choices[choice]);flag('drive',drive,'Respaldo · '+choices[choice][0],choices[choice][1]);
  if(choice==='yes')set('backup',backup||'Sin confirmar',backup==='Verificado'?'done':backup==='En curso'?'work':backup==='Pendiente'?'pending':backup?'error':'off');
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
  summary.textContent='Permisos y avisos'+(pending?' · Pendientes ('+pending+')':'');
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
 const observer=new MutationObserver(paint);
 observer.observe(document.body,{subtree:true,attributes:true,attributeFilter:['data-choice','data-backup','data-remote','data-legacy','data-pdf','data-pdf-inland','data-local-avatar','data-photo']});
 const update=()=>{if(!document.hidden){paint();check('camera');check('geolocation')}};
 document.addEventListener('visibilitychange',update);update();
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