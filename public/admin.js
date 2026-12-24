const dashboard=document.getElementById("dashboard");
let search="";
const summary = document.getElementById("summary"),
  list = document.querySelector("main"),
  nav = document.querySelector("nav");
const [prev, refresh, next] = nav.children;
let selected=new URLSearchParams(location.search).has("pendientes")?"Pendiente":"Registrados", page = 0,
  request = 0,
  timer;
function clearPanel() {
  dashboard.hidden=true; dashboard.replaceChildren();
  clearTimeout(timer);
  request++;
  list.replaceChildren();
  nav.hidden = true;
  summary.textContent = "Panel protegido";
}
function date(value) {
  return value
    ? new Date(value).toLocaleString("es-CL", {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "Sin acceso";
}
function supportStatus(card,u,events,licenses,id,copy,failed){
  const box=document.createElement("section");
  box.style.cssText="display:grid;gap:5px;margin:12px 0;padding:12px;border-radius:12px;background:#edf4f6;color:#123644;font-size:14px";
  const title=document.createElement("strong");
  title.textContent="Documentos y gestiones";
  box.append(title);
  const row=(label,done=false)=>{
    const line=document.createElement("div");
    line.textContent=label;
    if(done)line.style.cssText="color:#116343;font-weight:650";
    box.append(line);return line;
  };
  const license=row("Licencia · Consultando…");
  const mark=(text,state)=>{row(text).className="fsState "+state};
  mark(u.photo?"Foto de perfil · Cargada":"Foto de perfil · No cargada",u.photo?"done":"pending");
  mark("Acceso · "+(u.state==="Autorizado"?"Autorizado":u.state==="Pendiente"?"Pendiente de autorización":"No autorizado · "+u.state),u.state==="Autorizado"?"done":u.state==="Pendiente"?"pending":"error");
  mark("Respaldo en Drive · "+(failed?"Sin confirmar":!copy?"Pendiente de autorización":copy.enabled?"Autorizado":"No autorizado"),failed?"off":!copy?"pending":copy.enabled?"done":"error");
  license.className="fsState off";
  const last=events.find(e=>u.email&&e.email===u.email&&(/ → /.test(e.event)||/^Aprobado ·/.test(e.event)));
  if(last)row("Gestión realizada · "+last.event+" · "+date(last.at));
  card.append(box);
  licenses.then(records=>{
    if(id!==request)return;
    const entry=records?.[u.owner];
    if(!records){license.textContent="Licencia · Consulta no disponible";return}
    if(!entry?.loaded){license.textContent="Licencia · Sin documento central vinculado";return}
    license.className="fsState done";
    license.textContent="Licencia · Cargada · Vencimiento "+entry.expiry.split("-").reverse().join("/");
  });
}
// Mantener la ficha visible aunque cambie el orden de los usuarios.
let pausedView;
function captureView(){
  const card=Array.from(list.children).find(node=>!node.hidden && node.getBoundingClientRect().bottom>0);
  return {
    y:scrollY,
    key:card?.dataset.person,
    top:card?.getBoundingClientRect().top,
    expanded:Array.from(dashboard.querySelectorAll("details[open]"),d=>d.firstElementChild.textContent)
  };
}
function restoreView(view){
  if(!view)return;
  for(const d of dashboard.querySelectorAll("details")){
    if(view.expanded.includes(d.firstElementChild.textContent))d.open=true;
  }
  const card=Array.from(list.children).find(node=>!node.hidden && node.dataset.person===view.key);
  const y=card && view.y>0 && view.top<innerHeight ? scrollY+card.getBoundingClientRect().top-view.top : view.y;
  scrollTo({top:y,behavior:"instant"});
}
function scheduleRefresh(){
  clearTimeout(timer);
  timer=setTimeout(()=>loadDirectory(page,true),30000);
}
function interacting(){
  return document.querySelector("dialog[open], #dashboard :focus:is(input,select), main button:disabled, #dashboard article button:disabled");
}
async function loadDirectory(index,automatic=false) {
  if(document.hidden)return;
  if(automatic && interacting())return scheduleRefresh();
  clearTimeout(timer);
  const id = ++request;
  if(dashboard.hidden)summary.textContent = "Verificando acceso…";
  try {
    Account.guard();
    if (!Account.uid) throw Error();
    const {data,error}=await Account.client.rpc("fs_manage");
    if(!data||error)throw error||Error();
    if (id !== request) return;
    Account.guard();
    const overview=window.fsOverview();
    const licenses=Promise.resolve().then(()=>Account.client.functions.invoke("license-recovery?summary=1",{body:{}}))
      .then(({data,error})=>{Account.guard();return error?null:data?.assigned}).catch(()=>null);
    const [report,backups,devices]=await Promise.all([
      Account.client.rpc("fs_admin"),Account.client.rpc("fs_backup_admin"),
      Promise.resolve(Account.client.rpc("fs_devices")).catch(()=>({error:true}))
    ]);
    // Resolver los textos que cambian la altura antes de restaurar la posición.
    if(!dashboard.hidden || pausedView)await Promise.allSettled([licenses,overview]);
    if(id!==request || document.hidden)return;
    Account.guard();
    if(automatic && interacting())return scheduleRefresh();
    const view=pausedView || (!dashboard.hidden && captureView());
    pausedView=null;
    dashboard.replaceChildren();
    list.replaceChildren();
    if(report.error||!report.data){
      dashboard.hidden=false;
      dashboard.textContent="Las estadísticas opcionales no están disponibles en este momento.";
    }else renderDashboard(report.data);
    const log=document.createElement("details");
    log.innerHTML="<summary>Accesos y cambios recientes</summary>";
    if(!data.events?.length)log.append("Aún no hay solicitudes ni cambios registrados.");
    for(const e of data.events??[]){
      const row=document.createElement("p");
      row.textContent=[date(e.at),e.email,e.event].join(" · ");
      log.append(row);
    }
    dashboard.prepend(log);
    dashboard.prepend(drivePanel);
    if(location.hash==='#respaldo'&&!drivePanel.open&&!drivePanel.dataset.opened){
      drivePanel.dataset.opened='1';
      drivePanel.open=true;
      drivePanel.scrollIntoView();
    }
    const filter=document.createElement("select");
    filter.setAttribute("aria-label","Estado");
    const matches=(u,state)=>state==="Registrados"||state===u.state||
      (u.state==="Autorizado" && state===(u.online?"Activo":"Inactivo"));
    for(const state of ["Registrados","Pendiente","Autorizado","Activo","Inactivo","Desactivado","Bloqueado","Rechazado"]){
      filter.add(new Option(state+" · "+data.users.filter(u=>matches(u,state)).length,state));
    }
    filter.value=selected;
    filter.onchange=()=>{selected=filter.value;loadDirectory(0)};
    const title=document.createElement("h2");
    title.textContent="Actividad de usuarios";
    const totals=document.createElement("p");
    const count=state=>data.users.filter(u=>matches(u,state)).length;
    totals.textContent="Activos · "+count("Activo")+"   |   Inactivos · "+count("Inactivo")+"   |   Pendientes · "+count("Pendiente");
    filter.style.cssText="font:inherit;width:100%;padding:12px;border-radius:12px;margin-bottom:12px";
    dashboard.prepend(title,totals,filter);
    renderDevices(devices);
    page = index;
    for (const u of data.users.filter(u=>matches(u,selected))) {
      const card = document.createElement("article");
      card.dataset.person=u.id;
      const copy=backups.data?.[u.owner];
      const status=copy?.status==='En curso'&&Date.now()-Date.parse(copy.attempted)>300000
        ? 'Pendiente de confirmación' : copy?.status;
      if(u.photo){
        const photo=new Image(72,72);
        photo.src=u.photo;photo.alt="Foto de perfil";photo.style.borderRadius="50%";card.append(photo);
      }
      for (const [tag, label] of [
        ["h2", u.name || "Nombre pendiente"],
        ["p", u.email],
        ["span", u.state+(u.state==="Autorizado"?(u.online?" · Activo":" · Inactivo"):"")],
        ["p", "Registro · " + date(u.registered)],
        ["p", "Última conexión · " + date(u.seen)],
        ["p",u.visits+" visitas · nueva visita tras 30 min sin actividad"],
        ["p","Google Drive · "+(backups.error?"Estado no disponible":!copy?.enabled?"Sin consentimiento activo":status+(copy.attempted?" · "+date(copy.attempted):""))+(copy?.verified?" · Última copia verificada "+date(copy.verified):"")],
      ]) {
        const node = document.createElement(tag);
        node.textContent = label;
        card.append(node);
      }
      supportStatus(card,u,data.events||[],licenses,id,copy,!!backups.error);
      window.fsAssist(card,u,backups.error?undefined:copy,licenses,overview);
      list.append(card);
      if (u.owner !== Account.uid) {
        for (const [label, desired] of [[u.state==="Pendiente"?"Autorizar":"Reactivar","Autorizado"],["Rechazar","Rechazado"],["Desactivar","Desactivado"],["Bloquear","Bloqueado"]]) {
          if (u.state==="Pendiente"&&desired==="Autorizado")continue;
          if (desired===u.state || (desired==="Rechazado" && u.state!=="Pendiente")) continue;
          const button = document.createElement("button");
          button.textContent = label;
          button.onclick = async () => {
            if (!confirm(label + " la cuenta de " + u.email + " sin borrar registros?")) return;
            button.disabled = true;
            try {
              Account.guard();
              const result = await Account.client.rpc("fs_manage", {person:u.id, desired});
              if (result.error||!result.data) throw result.error;
              await loadDirectory(page);
            } catch {
              button.disabled = false;
              summary.textContent = "No se pudo cambiar el estado. Actualiza el panel.";
            }
          };
          card.append(button);
        }
      }
    }
    summary.textContent = "Registrados · " + data.users.length;
    nav.hidden = false;
    prev.hidden=next.hidden=true;

    queueMicrotask(()=>{
      if(id!==request || !view)return;
      if(document.documentElement.classList.contains('locked')){
        const unlocked=()=>{
          if(id!==request || !document.documentElement.classList.contains('locked')){
            removeEventListener('resize',unlocked);
            if(id===request)restoreView(view);
          }
        };
        addEventListener('resize',unlocked);
      }else restoreView(view);
    });
    scheduleRefresh();
  } catch {
    if (id === request) {
      clearPanel();
      summary.textContent = "No se pudo cargar la actividad. Pulsa Actualizar para reintentar.";
      nav.hidden=false;
      prev.hidden=next.hidden=true;
    }
  }
}
addEventListener("fs-support-refresh",()=>{if(!document.hidden)loadDirectory(page)});
addEventListener('flysea-request',()=>{if(!dashboard.hidden)loadDirectory(0,true)});
prev.onclick = () => loadDirectory(page - 1);
next.onclick = () => loadDirectory(page + 1);
refresh.onclick = () => loadDirectory(page);
addEventListener("pagehide", clearPanel);
loadDirectory(0);
document.addEventListener("visibilitychange", () => {
  if(document.hidden){
    if(!dashboard.hidden)pausedView=captureView();
    clearPanel();
  }else loadDirectory(page);
});



function renderDashboard(data){
  dashboard.hidden=false;
  function item(parent,tag,label){
    const node=document.createElement(tag);
    node.textContent=label;
    parent.append(node);
    return node;
  }
  const archive=item(dashboard,"details","");
  item(archive,"summary","Perfiles anteriores e historial");
  const stats=item(dashboard,"details","");
  item(stats,"summary","Visitas por día, dispositivo y sección");
  const overview=item(stats,"article","");
  overview.style.margin="14px 0";
  item(overview,"h2","Actividad · últimos 90 días");
  item(overview,"p","Solo con consentimiento · Chile continental · Cada apertura o acción medida cuenta como visita.");
  for(const [title,value] of Object.entries(data.stats??{})){
    item(overview,"p",title+" · "+(title.includes("acceso")?date(value):value??"—"));
  }
  for(const [title,series] of [["Visitas diarias",data.days],["Visitantes por dispositivo",data.devices],["Uso por sección",data.sections]]){
    item(overview,"h2",title);
    const rows=Object.entries(series||{}).sort((a,b)=>series===data.days?b[0].localeCompare(a[0]):b[1]-a[1]);
    if(!rows.length)item(overview,"p","Aún sin actividad");
    for(const [label,value] of rows){
      const line=item(overview,"div",label+" · "+value+" ");
      const bar=item(line,"meter","");
      bar.max=Math.max(...Object.values(series));
      bar.value=value;bar.style.width="45%";
    }
  }
  const log=item(archive,"details","");
  item(log,"summary","Historial administrativo · últimas 100 acciones");
  for(const record of data.audit??[])item(log,"p",date(record.at_time)+" · "+record.operation+" · "+record.target);
  item(archive,"h2","Perfiles anteriores · "+(data.profiles??[]).length);
  item(archive,"p","Identidades sin verificar. El bloqueo solo afecta al registro actual. Eliminar quita el nombre remoto y conserva los datos locales.");
  const input=item(dashboard,"input","");
  input.type="search";input.placeholder="Buscar por nombre o cuenta";input.value=search;
  input.style.cssText="padding:12px;border-radius:12px;width:100%;box-sizing:border-box;font:inherit";
  const results=item(archive,"div","");
  function filter(){
    search=input.value.toLowerCase();
    for(const card of [...results.children,...list.children])card.hidden=!card.textContent.toLowerCase().includes(search);
  }
  input.oninput=filter;
  for(const user of data.profiles??[]){
    const card=item(results,"article","");
    card.style.margin="10px 0";
    item(card,"h2",user.name+" · "+user.state);
    item(card,"small",user.id);
    item(card,"p","Registro · "+date(user.created)+" · Última apertura del perfil · "+date(user.seen));
    for(const action of ["Modificar",user.state==="Activo"?"Bloqueado":"Activo","Eliminar"]){
      const label=({Bloqueado:"Bloquear",Activo:"Desbloquear"})[action]||action;
      const button=item(card,"button",label);
      button.onclick=async()=>{
        const nickname=action==="Modificar"?prompt("Nuevo nombre",user.name)?.trim():null;
        if(action==="Modificar"&&(!nickname||nickname.length>70))return;
        if(!confirm("¿"+label+" el perfil de "+user.name+"?"))return;
        button.disabled=true;
        const {error}=await Account.client.rpc("fs_admin",{action_name:action,person:user.id,nickname});
        if(error){button.disabled=false;alert("No se pudo aplicar el cambio.");return}
        loadDirectory(page);
      };
    }
  }

  queueMicrotask(filter);
}

function renderDevices({data,error}){
  const box=document.createElement('section');
  dashboard.prepend(box);
  const title=document.createElement('h2');
  box.append(title);
  if(error||!Array.isArray(data)){
    title.textContent='No se pudieron consultar los dispositivos. Pulsa Actualizar.';
    return;
  }
  title.textContent='Dispositivos pendientes · '+data.filter(d=>d.state==='Pendiente').length;
  const active=document.createElement('details');
  active.innerHTML='<summary>Dispositivos autorizados</summary>';
  box.append(active);
  for(const d of data){
    const pending=d.state==='Pendiente';
    const card=document.createElement('article');
    const name=document.createElement('strong'),info=document.createElement('p');
    name.textContent=d.name+' · '+d.device+' · '+d.id.slice(0,8);
    info.textContent=d.email+' · '+date(d.created)+' · '+d.state;
    card.append(name,info);
    if(pending){
      const warning=document.createElement('p');
      warning.textContent='Correo declarado sin verificar. Comprueba la referencia con la persona por un medio de confianza antes de autorizar.';
      card.append(warning);
    }
    for(const [label,decision] of pending?[['Autorizar dispositivo','Aprobado'],['Rechazar dispositivo','Rechazado']]:[['Revocar dispositivo','Revocado']]){
      const button=document.createElement('button');
      button.textContent=label;
      button.onclick=async()=>{
        const question=decision==='Aprobado'
          ?'¿Confirmaste con la persona la referencia '+d.id.slice(0,8)+'? Este navegador tendrá acceso a los datos de '+d.email+'.'
          :label+' · '+d.email+' · '+d.id.slice(0,8)+'?';
        if(!confirm(question))return;
        button.disabled=true;
        const result=await Account.client.rpc('fs_devices',{request_id:d.id,decision});
        if(result.error){button.disabled=false;alert('No se pudo aplicar el cambio. Actualiza el panel.');return}
        loadDirectory(0);
      };
      card.append(button);
    }
    if(pending)box.insertBefore(card,active);else active.append(card);
  }
}

// El código de un solo uso pasa directamente al servidor. El panel se
// vuelve a montar al regresar de la ventana de Google en Safari.
const drivePanel=document.createElement('details');
const driveTitle=document.createElement('summary');
const driveMessage=document.createElement('p');
const driveConnect=document.createElement('button');
const driveCheck=document.createElement('button');
driveTitle.textContent='Google Drive · Respaldo central';
driveMessage.setAttribute('role','status');
driveConnect.textContent='Aceptar y autorizar en Google';
driveCheck.textContent='Comprobar conexión';
const importDrive=document.createElement('button');
importDrive.textContent='Seleccionar JSON de Google';
importDrive.hidden=true;
importDrive.onclick=()=>{
  const picker=document.createElement('input');
  picker.type='file';
  picker.accept='.json,application/json';
  picker.onchange=async()=>{
    const file=picker.files?.[0];
    if(!file)return;
    if(file.size>16384){driveMessage.textContent='Selecciona solo el JSON de Google.';return;}
    await driveAction('import',file);
  };
  picker.click();
};
drivePanel.append(driveTitle,driveMessage,importDrive,driveConnect,driveCheck);
let codeClient,driveBusy=false,loadingGoogle=false;
const lastDriveResult='drive-result-'+Account.uid;
function showDriveResult(message){
  driveMessage.textContent=message;
  try{sessionStorage.setItem(lastDriveResult,JSON.stringify({message,at:Date.now()}));}catch{}
}
async function driveAction(kind,body={}){
  driveBusy=true;
  importDrive.disabled=driveConnect.disabled=driveCheck.disabled=true;
  driveMessage.textContent='Comprobando conexión…';
  try{
    Account.guard();
    const {data,error}=await Account.client.functions.invoke('central-backup?kind='+kind,{body});
    Account.guard();
    if(error||!data?.message)throw Error();
    driveMessage.textContent=data.message;
    if(kind==='connect'||kind==='verify')showDriveResult(data.message);
    if(data.ready){try{sessionStorage.removeItem(lastDriveResult);}catch{}}
    if(kind==='configuration'&&data.clientId&&!data.ready){
      try{
        const last=JSON.parse(sessionStorage.getItem(lastDriveResult));
        if(last&&Date.now()-last.at<900000)driveMessage.textContent=data.message+' · Último intento: '+last.message;
      }catch{}
    }
    const missing=data.message.startsWith('Falta configurar');
    if(kind==='import'&&data.clientId)importDrive.hidden=true;
    if(kind==='configuration')importDrive.hidden=!missing;
    driveConnect.hidden=data.ready||missing||!importDrive.hidden;
    if(!data.ready&&data.clientId&&!codeClient&&!loadingGoogle){
      loadingGoogle=true;
      const script=document.createElement('script');
      script.src='https://accounts.google.com/gsi/client';
      script.onerror=()=>{
        loadingGoogle=false;
        driveMessage.textContent='Google no disponible. Pulsa Comprobar conexión para reintentar.';
      };
      script.onload=()=>{
        loadingGoogle=false;
        codeClient=google.accounts.oauth2.initCodeClient({
          client_id:data.clientId,
          scope:'https://www.googleapis.com/auth/drive.file',
          include_granted_scopes:false,
          ux_mode:'popup',select_account:true,
          callback:result=>{
            if(result.code)driveAction('connect',{code:result.code});
            else showDriveResult('Google no concedió acceso.');
          },
          error_callback:()=>{if(!driveBusy)showDriveResult('Google no terminó la autorización. Abre el enlace en Safari.');}
        });
        driveConnect.disabled=driveBusy;
      };
      document.head.append(script);
    }
  }catch{driveMessage.textContent='No se pudo consultar el servidor de respaldo.';}
  finally{driveBusy=false;importDrive.disabled=driveCheck.disabled=false;driveConnect.disabled=!codeClient;}
}
driveConnect.disabled=true;
driveConnect.onclick=()=>{Account.guard();
  driveMessage.textContent='Esperando la respuesta de Google…';
  try{codeClient.requestCode();}catch{showDriveResult('No se pudo abrir Google. Abre el enlace en Safari.');}};
driveCheck.onclick=()=>driveAction(codeClient?'verify':'configuration');
drivePanel.ontoggle=()=>{
  if(drivePanel.open&&!driveBusy&&!driveMessage.textContent)driveAction('configuration');
};
