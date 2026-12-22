// Sólo se ejecuta después del control de acceso de private.js.
const centralBackup = (() => {
  const {client,uid,prefix,guard}=Account;
  const notice='¿Autorizas respaldar automáticamente tus licencias, fotografías originales, capturas, ubicaciones y bitácoras de tus dispositivos en el Drive privado de Roberto Cares? Roberto podrá consultarlas. Puedes cambiar tu decisión en Mi perfil.';
  let asked=false;
  let running=false, button, label;
  const result = async request => {
    const {data,error}=await request;
    guard();
    if(error)throw error;
    return data;
  };
  function consent(choice=null){
    guard();
    return result(client.rpc('fs_backup',{choice}));
  }
  function show(state){
    if(!button)return;
    button.id="fsDriveStatus";button.dataset.choice=state.enabled?"yes":state.owner?"no":"pending";button.dataset.backup=state.enabled?state.status:"";
    button.disabled=false;
    button.textContent=state.enabled?'Desactivar respaldo automático':'Activar respaldo automático';
    label.textContent=state.enabled?state.status+(state.verified?' · Última verificación '+new Date(state.verified).toLocaleString():''):'Respaldo desactivado';
    button.onclick=async()=>{
      if(!confirm(state.enabled?'¿Detener las próximas copias? Las ya guardadas se conservarán.':notice))return;
      button.disabled=true;
      try{
        const next=await consent(!state.enabled);
        show(next);
        if(next.enabled)await runCopy();
      }catch{button.dataset.choice='unknown';button.disabled=false;label.textContent='No se pudo confirmar el cambio';}
    };
  }
  function documents(){
    return new Promise((resolve,reject)=>{
      const req=indexedDB.open('flysea-documents',1);
      req.onupgradeneeded=()=>req.result.createObjectStore('docs');
      req.onerror=()=>reject(req.error);
      req.onsuccess=()=>{
        const db=req.result,tx=db.transaction('docs','readonly');
        const files=[];
        for(const key of ['','license-sea-','license-inland-']){
          const read=tx.objectStore('docs').get(prefix+key+'pdf');
          read.onsuccess=()=>{
            const file=read.result;
            if(file)files.push({id:key+'pdf',blob:file instanceof Blob?file:new Blob([file.bytes],{type:file.type})});
          };
        }
        tx.onabort=()=>reject(tx.error);
        tx.oncomplete=()=>resolve(files);
        db.close();
      };
    });
  }
  async function sendOnce(kind,body={}){
    guard();
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),120000);
    try{
      const response=await result(client.functions.invoke('central-backup?kind='+kind,{body,signal:controller.signal}));
      return response.message;
    }finally{clearTimeout(timeout);}
  }
  // Reuse the same bytes. The server checks the Drive checksum before uploading.
  async function send(kind,body={}){
    const delays=[5000,20000,60000];
    for(let attempt=0;;attempt++){
      try{return await sendOnce(kind,body)}
      catch(error){
        const code=error?.context?.status||error?.status;
        if(kind==='missing'||attempt>=delays.length||document.hidden||!navigator.onLine||
           (code&&![408,429,500,502,503,504].includes(Number(code))))throw error;
        guard();
        const ms=delays[attempt];
        if(label)label.textContent='Reintento en '+(ms/1000)+' s';
        if(button)button.dataset.backup='Reintentando';
        await new Promise(resolve=>setTimeout(resolve,ms));
        guard();
        if(document.hidden||!navigator.onLine)throw error;
        const fresh=await consent();
        if(!fresh.enabled||fresh.owner!==uid||fresh.changed!==copyConsent)throw error;
      }
    }
  }
  let copyConsent;
  async function runCopy(force=false){
    if(!uid||running||document.hidden||!navigator.onLine)return;
    running=true;
    let local=false;
    try{
      let state=await consent();
      if(!asked && state.enabled===false && !state.owner){
        if(document.hidden || document.documentElement.classList.contains('locked') ||
           document.querySelector('dialog[open]'))return;
        asked=true;
        const choice=confirm(notice+'\n\nAceptar activa el respaldo. Cancelar permite seguir usando FLYSEA sin respaldo.');
        state=await consent();
        if(!state.owner && state.enabled===false)state=await consent(choice);
      }
      show(state);
      if(!state.enabled||state.owner!==uid)return;
      copyConsent=state.changed;
      const data={...Account.snapshot(),licenses:{},files:[]};
      for(const key of ['licenseWater','sharedLicense',...['','license-sea-','license-inland-'].flatMap(p=>['start','expiry','reviewed'].map(k=>p+k))]){
        data.licenses[key]=localStorage.getItem(prefix+key);
      }
      local=true;
      const docs=await documents();
      const fingerprint=JSON.stringify([state.changed,data,await Promise.all(docs.map(async d=>[d.id,Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await d.blob.arrayBuffer())))]))]);
      const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(fingerprint)))).join('-');
      const marker=prefix+'drive-verified';
      if(force!==true&&state.status==='Verificado'&&Date.now()-Date.parse(state.verified)<86400000&&localStorage.getItem(marker)===digest)return;
      local=false;
      const photos=new Set(data.points.map(p=>p.photoId).filter(Boolean));
      let done=0;
      const total=docs.length+photos.size*2;
      const progress=text=>{if(label&&!button.disabled&&button.textContent.startsWith('Desactivar'))label.textContent=text;};
      progress('Conectando con Drive…');
      await send('start');
      async function file(kind,id,blob){
        if(!blob?.size)throw Error();
        local=false;
        progress('Enviando archivo '+(++done)+' de '+total+'…');
        const key=await send(kind,blob);
        data.files.push({id,key,type:blob.type,name:blob.name});
        local=true;
      }
      local=true;
      for(const d of docs)await file('license',d.id,d.blob);
      for(const id of photos){
        const pair=await Capture.store(id);
        for(const part of ['original','card'])await file('media',id+'-'+part,pair[part]);
      }
      local=false;
      progress('Verificando bitácora y archivos…');
      await send('journal',new Blob([JSON.stringify(data)],{type:'application/json'}));
      const finalState=await consent();show(finalState);
      if(!finalState.enabled||finalState.changed!==copyConsent||finalState.status!=='Verificado')return false;
      localStorage.setItem(marker,digest);return true;
    }catch{
      if(local)await send('missing').catch(()=>{});
      if(label){
        const latest=await consent().catch(()=>null);
        if(latest)show(latest);
        if(latest?.enabled&&latest.status==='Conexión con Drive pendiente'){
          label.textContent='Conexión pendiente · Se reintentará con FLYSEA abierta';
        }
        if(!latest||(latest.enabled&&['En curso','Pendiente'].includes(latest.status)))
          label.textContent='Pendiente · Se reintentará con FLYSEA abierta';
      }
    }finally{running=false;}
  }
  window.fsRetryCopy=async()=>{
    if(running||!(await consent())?.enabled)return false;
    return runCopy(true);
  };
  addEventListener('online',runCopy);
  document.addEventListener('visibilitychange',runCopy);
  document.addEventListener('close',()=>{if(!asked)setTimeout(runCopy,500)},true);
  setInterval(runCopy,300000);
  setTimeout(runCopy,2000);
  return host=>{
    button=document.createElement('button');
    label=document.createElement('small');
    label.setAttribute('role','status');
    button.disabled=true;
    button.textContent='Consultar respaldo automático';
    host.append(button,label);
    consent().then(show).catch(()=>{label.textContent='Estado no disponible';});
  };
})();
function configureDrive(host){centralBackup(host);}
