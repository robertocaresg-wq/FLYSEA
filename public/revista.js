(async()=>{
 "use strict";
 const {uid,client}=Account;
 const settings=document.getElementById("revistaSettings"),link=document.getElementById("revistaLink");
 if(!uid||!client||(!settings&&!link))return;
 let reg,sub;
 async function state(args={}){
  Account.guard();
  const {data,error}=await client.rpc("fs_revista",{device:sub?.endpoint||null,...args});
  if(error)throw error;
  Account.guard();
  return data;
 }
 const post=data=>{
  const worker=navigator.serviceWorker?.controller||reg?.active;
  if(worker)worker.postMessage(data);
  else navigator.serviceWorker?.ready.then(r=>r.active?.postMessage(data)).catch(()=>{});
 };
 try{
  reg=await navigator.serviceWorker?.getRegistration();
  if(settings&&!reg&&navigator.serviceWorker&&"PushManager" in window){
   await navigator.serviceWorker.register("./sw.js",{updateViaCache:"none"});
   reg=await navigator.serviceWorker.ready;
  }
  sub=await reg?.pushManager?.getSubscription();
 }catch{}
 if(settings){
  const [yes,no]=settings.querySelectorAll("button"),status=settings.querySelector("small");
  const supported=reg?.pushManager&&"Notification" in window;
  const show=data=>{
   settings.dataset.choice=!supported?'na':data.enabled&&Notification.permission==='granted'?'yes':'no';
   status.textContent=!supported?"Para recibir avisos en iPhone, instala FLYSEA en Inicio y ábrela desde allí.":
    data.enabled&&Notification.permission==="granted"?"Avisos autorizados en este dispositivo.":"Avisos no autorizados en este dispositivo.";
   yes.disabled=!supported;no.disabled=false;
  };
  try{
   const initial=await state();
   show(initial);
   async function change(enable){
    settings.dataset.choice='wait';yes.disabled=no.disabled=true;
    try{
     if(enable){
      if(await Notification.requestPermission()!=="granted"){
       settings.dataset.choice="no";status.textContent="El dispositivo no permite notificaciones. Revisa sus ajustes.";return;
      }
      sub=await reg.pushManager.getSubscription()||await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:initial.key});
     }
     const keys=sub?.toJSON().keys;
     show(await state({onoff:enable,p256:keys?.p256dh,secret:keys?.auth}));
    }catch{settings.dataset.choice="unknown";status.textContent="No se pudo guardar la elección. Inténtalo de nuevo."}
    finally{yes.disabled=!supported;no.disabled=false}
   }
   yes.onclick=()=>change(true);no.onclick=()=>change(false);
  }catch{status.textContent="No se pudo consultar la autorización."}
  return;
 }
 const dialog=document.createElement("dialog");
 dialog.setAttribute("aria-label","Revista FLYSEA");
 dialog.style.cssText="width:min(92vw,760px);max-height:88dvh;padding:16px;border:1px solid #ffffff55;border-radius:16px;color:white;background:#142b40;box-sizing:border-box;overflow:auto";
 document.body.append(dialog);
 const add=(parent,tag,label,action)=>{
  const node=document.createElement(tag);node.textContent=label;
  if(action){node.type="button";node.onclick=action}
  if(action||tag==="a")node.style.cssText="display:inline-block;border:0;border-radius:10px;padding:12px;margin:4px;background:#dcecff;color:#163052;font:600 14px system-ui;text-decoration:none;cursor:pointer";
  parent.append(node);return node;
 };
 const badge=add(link,"span","");
 link.style.position="relative";
 badge.style.cssText="position:absolute;right:6px;top:6px;background:#b12437;border-radius:20px;padding:2px 7px;color:white";
 badge.hidden=true;
 let items=[];
 const name=i=>"Volumen "+String(i.volume).padStart(3,"0");
 const url=i=>"https://drive.google.com/file/d/"+i.file+"/";
 function update(data,opened){
  items=data.items;
  const count=items.filter(i=>i.pending).length;
  badge.hidden=!count;badge.textContent=count;
  post({type:"revista-badge",count,opened});
 }
 function panel(title){
  dialog.replaceChildren();
  add(dialog,"button","Cerrar",()=>dialog.close()).style.float="right";
  add(dialog,"h2",title).style.fontSize="19px";
  if(!dialog.open)dialog.showModal();
  dialog.scrollTop=0;
 }
 function actions(parent,i){
  const view=url(i)+"view";
  const download=add(parent,"a","Descargar");
  download.href="https://drive.google.com/uc?export=download&id="+i.file;
  download.target="_blank";download.rel="noopener";
  add(parent,"button","Compartir",async()=>{
   try{
    if(navigator.share)await navigator.share({title:"Revista FLYSEA · "+name(i),url:view});
    else {await navigator.clipboard.writeText(view);add(parent,"small","Enlace copiado")}
   }catch(e){if(e.name!=="AbortError")prompt("Copia el enlace",view)}
  });
 }
 function open(i){
  panel(name(i));
  add(dialog,"button","Biblioteca",library);
  actions(dialog,i);
  const frame=add(dialog,"iframe","");
  frame.title=name(i);frame.style.cssText="width:100%;height:60dvh;border:0;margin-top:10px";
  frame.onload=async()=>{
   if(!dialog.open||!frame.isConnected||!navigator.onLine)return;
   try{update(await state({opened:i.volume}),i.volume)}
   catch{add(dialog,"p","No se pudo guardar la lectura.")}
  };
  frame.src=url(i)+"preview";
  const direct=add(dialog,"a","Abrir en Drive");direct.href=url(i)+"view";direct.target="_blank";direct.rel="noopener";
 }
 function library(){
  panel("Revista FLYSEA");
  const grid=add(dialog,"div","");
  grid.style.cssText="display:grid;gap:16px;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr))";
  for(const i of items){
   const card=add(grid,"article","");
   const cover=add(card,"button","",()=>open(i));cover.style.cssText="display:block;width:100%;padding:0;border:0;background:transparent";
   const img=add(cover,"img","");img.alt="Portada · "+name(i);img.loading="lazy";
   img.style.cssText="display:block;width:100%;max-height:52dvh;object-fit:contain;border-radius:8px";
   img.src="https://drive.google.com/thumbnail?id="+i.file+"&sz=w640";
   add(card,"p",name(i)+" · "+i.date.split("-").reverse().join("/")+(i.pending?" · Nueva":""));
   add(card,"button","Leer",()=>open(i));actions(card,i);
  }
 }
 async function refresh(){update(await state())}
 try{await refresh()}catch{return}
 if(!items.length)return;
 link.onclick=e=>{e.preventDefault();library()};
 const current=new URL(location.href),requested=current.searchParams.get("revista");
 const target=items.find(i=>String(i.volume)===requested);
 if(requested){current.searchParams.delete("revista");history.replaceState(history.state,"",current)}
 const pending=items.find(i=>i.pending);
 const key="flysea-revista-1:"+uid;
 let first=true;
 try{first=!localStorage.getItem(key)}catch{}
 if(target)open(target);
 else if(first||pending){
  panel("Revista FLYSEA");
  if(first){
   add(dialog,"p","17/12/2026 · Ya puedes leer, descargar y compartir revistas. En Mi perfil puedes autorizar avisos de nuevas ediciones.");
   try{localStorage.setItem(key,"1")}catch{}
  }
  if(pending){
   add(dialog,"p","Nueva edición de Revista FLYSEA disponible. Descubre nuestro "+name(pending).toLowerCase());
   add(dialog,"button","Leer ahora",()=>open(pending));
  }
  add(dialog,"button","Ver biblioteca",library);
 }
 const check=()=>{if(!document.hidden)refresh().catch(()=>{})};
 document.addEventListener("visibilitychange",check);
 navigator.serviceWorker?.addEventListener("message",e=>{if(e.data?.kind==="revista")check()});
 setInterval(check,300000);
})();
