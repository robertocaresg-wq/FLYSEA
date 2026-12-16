(()=> {
"use strict";
const $=id=>document.getElementById(id), {client,uid}=Account;
let directory=null, target=null, busy=false, sending=false, generation=0, mode="messages", saving=false, feedback="", choosing=false;
const pending=new Map();
const setNotice=text=>{$("notice").textContent=text;$("threadNotice").textContent=text};
function fitChat(){const viewport=window.visualViewport;document.documentElement.style.setProperty("--chat-height",Math.round(viewport?.height||window.innerHeight)+"px");document.documentElement.style.setProperty("--chat-top",Math.round(viewport?.offsetTop||0)+"px")}
window.visualViewport?.addEventListener("resize",fitChat);window.visualViewport?.addEventListener("scroll",fitChat);window.addEventListener("resize",fitChat);
function el(tag,text,cls){const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n}
function button(text,fn){const b=el("button",text);b.type="button";b.onclick=fn;return b}
async function rpc(name,args){Account.guard();const {data,error}=await client.rpc(name,args);if(error)throw error;Account.guard();return data}
function clearThread(){generation++;target=null;document.body.classList.remove("chat-open");$("thread").hidden=true;$("messages").replaceChildren();$("draft").value="";$("contacts").hidden=false}
function previewTime(value){
 const date=new Date(value),now=new Date();if(!value||Number.isNaN(date.getTime()))return "";
 if(date.toDateString()===now.toDateString())return date.toLocaleTimeString("es-CL",{hour:"2-digit",minute:"2-digit"});
 const yesterday=new Date(now);yesterday.setDate(now.getDate()-1);
 return date.toDateString()===yesterday.toDateString()?"Ayer":date.toLocaleDateString("es-CL",{day:"numeric",month:"short"});
}
function makeAvatar(u){
 const avatar=el("span",null,"contactAvatar");
 if(typeof u.photo==="string"&&/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(u.photo)){
  const img=el("img");img.src=u.photo;img.alt="";avatar.append(img);
 }else avatar.textContent=String(u.name||"?").trim().split(/\s+/).slice(0,2).map(w=>w[0]||"").join("").toUpperCase();
 return avatar;
}
function renderDirectory(){
 const host=$("contacts");host.replaceChildren();
 $("adminTab").hidden=!directory.admin;$("chatNav").hidden=!directory.admin;
 setNotice(feedback||(directory.enabled?"":"Mensajería pendiente de autorización del administrador."));
 if(mode==="admin"&&!directory.admin)mode="messages";
 $("msgTab").setAttribute("aria-pressed",String(mode==="messages"));$("adminTab").setAttribute("aria-pressed",String(mode==="admin"));
 const users=directory.contacts||[];
 $("listTools").hidden=mode!=="messages"||!directory.enabled;
 $("newChat").textContent=choosing?"Ver conversaciones":"Nuevo mensaje";
 $("newChat").setAttribute("aria-pressed",String(choosing));
 $("listTitle").textContent=choosing?"Elegir integrante":"Conversaciones";
 $("listHeading").hidden=mode!=="messages"||!directory.enabled;
 if(mode==="admin"){
  host.append(el("h2","Autorizar integrantes"));
  host.append(el("p","Al desactivar, se conserva el historial. Solo los integrantes habilitados pueden conversar.","muted"));
  for(const u of users){
   const row=el("article",null,"contact"),name=el("div",u.name||"Sin nombre","name"),toggle=el("input");
   toggle.type="checkbox";toggle.checked=pending.has(u.id)?pending.get(u.id):u.enabled;toggle.disabled=saving;toggle.setAttribute("aria-label","Habilitar mensajería para "+u.name);
   toggle.onchange=()=>{if(toggle.checked===u.enabled)pending.delete(u.id);else pending.set(u.id,toggle.checked);feedback=pending.size?"Cambios pendientes. Pulsa Guardar.":"";setNotice(feedback);const save=$("savePermissions");if(save)save.disabled=!pending.size};
   row.append(name,toggle);host.append(row);
  }
  const save=button(saving?"Guardando…":"Guardar cambios",savePermissions);save.id="savePermissions";save.className="primaryAction";save.disabled=saving||pending.size===0;host.append(save);
 }else if(directory.enabled){
  const q=$("search").value.trim().toLowerCase();
  const active=users.filter(u=>u.enabled&&String(u.name||"").toLowerCase().includes(q));
  const recent=active.filter(u=>u.last_at).sort((a,b)=>new Date(b.last_at)-new Date(a.last_at));
  const available=active.filter(u=>!u.last_at).sort((a,b)=>String(a.name).localeCompare(String(b.name),"es"));
  const draw=u=>{
   const row=button("",()=>openThread(u));row.className="contact conversation";
   row.append(makeAvatar(u));
   const info=el("span",null,"contactInfo"),top=el("span",null,"contactTop"),bottom=el("span",null,"contactBottom");
   top.append(el("span",u.name||"Sin nombre","name"));
   if(u.last_at&&!choosing)top.append(el("time",previewTime(u.last_at),"lastTime"));
   const own=u.last_sender===uid;
   const preview=choosing?"Iniciar conversación":u.last_at?(own?"Tú: ":"")+String(u.last_body||""):"Iniciar conversación";
   bottom.append(el("span",preview,"lastPreview"));
   if(u.unread&&!choosing){const badge=el("span",String(u.unread),"unread");badge.setAttribute("aria-label",u.unread+" mensajes sin leer");bottom.append(badge);row.classList.add("hasUnread")}
   else if(own&&u.last_at&&!choosing)bottom.append(el("span",u.last_read?"Leído":"Enviado","lastStatus"));
   info.append(top,bottom);row.append(info);host.append(row);
  };
  if(!active.length)host.append(el("p",q?"No encontramos integrantes.":"No hay integrantes habilitados.","emptyList"));
  if(choosing){active.sort((a,b)=>String(a.name).localeCompare(String(b.name),"es")).forEach(draw)}
  else{recent.forEach(draw);if(available.length){host.append(el("h3","Contactos disponibles","sectionLabel"));available.forEach(draw)}}
 }
 $("search").hidden=mode!=="messages"||!directory.enabled;
}
async function savePermissions(){
 if(saving||!pending.size)return;saving=true;feedback="Guardando permisos…";renderDirectory();
 let saved=0;
 try{
  for(const [id,value] of [...pending]){
   await rpc("fs_chat_enable",{target:id,onoff:value});pending.delete(id);saved++;
  }
  feedback="Cambios guardados correctamente.";
 }catch{feedback=saved?"Algunos permisos se guardaron. Reintenta los pendientes.":"No se pudieron guardar los cambios. Reintenta."}
 finally{saving=false;await refresh(true);if(directory&&!target)renderDirectory()}
}
async function refresh(force=false){
 if(busy||(!force&&saving))return;busy=true;
 try{
  const data=await rpc("fs_chat_directory");if(!data)throw Error();
  directory=data;
  if(target&&(!data.enabled||!data.contacts.some(u=>u.id===target.id&&u.enabled)))clearThread();
  if(!target)renderDirectory();else await loadThread();
 }catch{directory=null;clearThread();$("contacts").replaceChildren();$("adminTab").hidden=true;$("chatNav").hidden=true;$("listTools").hidden=true;$("listHeading").hidden=true;$("notice").textContent="No se pudo comprobar el acceso. Revisa tu conexión y pulsa Actualizar."}
 finally{busy=false}
}
async function openThread(u){feedback="";choosing=false;target=u;document.body.classList.add("chat-open");fitChat();generation++;$("contacts").hidden=true;$("search").hidden=true;$("thread").hidden=false;$("threadName").textContent=u.name;const avatar=$("threadAvatar");avatar.replaceChildren();if(typeof u.photo==="string"&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(u.photo)){const img=el("img");img.src=u.photo;img.alt="";avatar.append(img)}else avatar.textContent=String(u.name||"?").split(/\s+/).slice(0,2).map(w=>w[0]).join("").toUpperCase();$("messages").replaceChildren();setNotice("");$("draft").disabled=false;$("draft").readOnly=false;$("draft").focus({preventScroll:true});await loadThread()}
async function loadThread(){
 if(!target)return;
 const current=target.id,g=++generation;
 try{
  const data=await rpc("fs_chat_thread",{target:current});if(g!==generation||!target||target.id!==current)return;
  const host=$("messages"),near=host.scrollHeight-host.scrollTop-host.clientHeight<100,wasEmpty=!host.children.length;
  const rows=[];let lastDay="",lastSender="";for(const m of data||[]){const date=new Date(m.sent_at),day=date.toLocaleDateString("es-CL",{day:"numeric",month:"long"});if(day!==lastDay){rows.push(el("div",day,"chat-day"));lastDay=day;lastSender=""}const bubble=el("div",null,m.sender===uid?"bubble own":"bubble");if(lastSender===m.sender)bubble.classList.add("continued");lastSender=m.sender;bubble.append(el("div",m.body));const when=date.toLocaleTimeString("es-CL",{hour:"2-digit",minute:"2-digit"});bubble.append(el("small",when+(m.sender===uid?(m.read_at?" · Leído":" · Enviado"):"")));rows.push(bubble)}
  host.replaceChildren(...(rows.length?rows:[el("p","Todavía no hay mensajes.","muted")]));
  if(near||wasEmpty)host.scrollTop=host.scrollHeight;
  setNotice(feedback);
 }catch{if(g===generation){setNotice("No se pudo actualizar la conversación. Tu texto se conserva.");}}
}
async function sendMessage(e){
 e?.preventDefault();if(!target||sending)return;const current=target.id,body=$("draft").value.trim();if(!body){setNotice("Escribe un mensaje antes de enviar.");$("draft").focus();return;}
 sending=true;feedback="Enviando…";setNotice(feedback);$("send").disabled=true;$("send").textContent="Enviando…";
 try{const id=await rpc("fs_chat_send",{target:current,message:body});if(!id)throw Error();if(target?.id===current){if($("draft").value.trim()===body)$("draft").value="";feedback="";setNotice(feedback);await loadThread();$("messages").scrollTop=$("messages").scrollHeight}}
 catch(error){feedback=error?.code==="42501"?"No se envió: verifica que ambos perfiles estén autorizados.":"No se envió. Tu mensaje se conserva para reintentar.";setNotice(feedback)}
 finally{sending=false;$("send").disabled=false;$("send").textContent="Enviar";if(target?.id===current)$("draft").focus({preventScroll:true})}
}
$("send").addEventListener("click",sendMessage);
$("draft").addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.isComposing)sendMessage(e)});
$("back").onclick=()=>{if(sending)return;feedback="";clearThread();refresh()};
$("newChat").onclick=()=>{choosing=!choosing;$("search").value="";if(directory)renderDirectory()};
$("search").oninput=()=>{if(directory&&!target)renderDirectory()};
$("refresh").onclick=()=>refresh();
$("msgTab").onclick=()=>{if(saving||sending)return;if(pending.size&&!confirm("Tienes permisos sin guardar. ¿Descartar cambios?"))return;pending.clear();feedback="";mode="messages";choosing=false;clearThread();if(directory)renderDirectory();refresh()};
$("adminTab").onclick=()=>{if(saving||sending)return;feedback="";mode="admin";choosing=false;clearThread();if(directory)renderDirectory();refresh()};
if(location.hash==="#administracion")mode="admin";
const appearance=localStorage.getItem("flysea-appearance");if(appearance==="light"||appearance==="dark")document.documentElement.dataset.theme=appearance;
refresh();const timer=setInterval(()=>{if(!document.hidden&&!document.documentElement.classList.contains("locked")&&!sending&&!saving&&mode!=="admin"&&document.activeElement!==$("draft"))refresh()},5000);
document.addEventListener("visibilitychange",()=>{if(document.hidden){$("messages").replaceChildren()}else refresh()});
navigator.serviceWorker?.addEventListener("message",event=>{if(event.data?.kind==="chat"&&!document.hidden&&!sending&&mode!=="admin")refresh()});
addEventListener("pagehide",()=>{clearThread();$("contacts").replaceChildren()});
})();