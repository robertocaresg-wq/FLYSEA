(()=> {
"use strict";
const $=id=>document.getElementById(id), {client,uid}=Account;
let directory=null, target=null, busy=false, sending=false, generation=0, mode="messages", saving=false, feedback="";
const pending=new Map();
const setNotice=text=>{$("notice").textContent=text;$("threadNotice").textContent=text};
function fitChat(){const viewport=window.visualViewport;document.documentElement.style.setProperty("--chat-height",Math.round(viewport?.height||window.innerHeight)+"px");document.documentElement.style.setProperty("--chat-top",Math.round(viewport?.offsetTop||0)+"px")}
window.visualViewport?.addEventListener("resize",fitChat);window.visualViewport?.addEventListener("scroll",fitChat);window.addEventListener("resize",fitChat);
function el(tag,text,cls){const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n}
function button(text,fn){const b=el("button",text);b.type="button";b.onclick=fn;return b}
async function rpc(name,args){Account.guard();const {data,error}=await client.rpc(name,args);if(error)throw error;Account.guard();return data}
function clearThread(){generation++;target=null;document.body.classList.remove("chat-open");$("thread").hidden=true;$("messages").replaceChildren();$("draft").value="";$("contacts").hidden=false}
function renderDirectory(){
 const host=$("contacts");host.replaceChildren();
 $("adminTab").hidden=!directory.admin;
 setNotice(feedback||(directory.enabled?"":"Mensajería pendiente de autorización del administrador."));
 if(mode==="admin"&&!directory.admin)mode="messages";
 $("msgTab").setAttribute("aria-pressed",String(mode==="messages"));$("adminTab").setAttribute("aria-pressed",String(mode==="admin"));
 const users=directory.contacts||[];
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
  if(!active.length)host.append(el("p","No hay contactos habilitados.","muted"));
  for(const u of active){
   const row=button("",()=>openThread(u));row.className="contact";
   if(typeof u.photo==="string"&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(u.photo)){const img=el("img");img.src=u.photo;img.alt="";row.append(img)}
   else row.append(el("span",String(u.name||"?").split(/\s+/).slice(0,2).map(w=>w[0]).join("").toUpperCase(),"initials"));
   row.append(el("span",u.name||"Sin nombre","name"));
   if(u.unread)row.append(el("span",String(u.unread),"unread"));
   host.append(row);
  }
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
 }catch{directory=null;clearThread();$("contacts").replaceChildren();$("adminTab").hidden=true;$("notice").textContent="No se pudo comprobar el acceso. Revisa tu conexión y pulsa Actualizar."}
 finally{busy=false}
}
async function openThread(u){feedback="";target=u;document.body.classList.add("chat-open");fitChat();generation++;$("contacts").hidden=true;$("search").hidden=true;$("thread").hidden=false;$("threadName").textContent=u.name;const avatar=$("threadAvatar");avatar.replaceChildren();if(typeof u.photo==="string"&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(u.photo)){const img=el("img");img.src=u.photo;img.alt="";avatar.append(img)}else avatar.textContent=String(u.name||"?").split(/\s+/).slice(0,2).map(w=>w[0]).join("").toUpperCase();$("messages").replaceChildren();setNotice("");$("draft").disabled=false;$("draft").readOnly=false;$("draft").focus({preventScroll:true});await loadThread()}
async function loadThread(){
 if(!target)return;
 const current=target.id,g=++generation;
 try{
  const data=await rpc("fs_chat_thread",{target:current});if(g!==generation||!target||target.id!==current)return;
  const host=$("messages"),near=host.scrollHeight-host.scrollTop-host.clientHeight<100,wasEmpty=!host.children.length;
  const rows=[];let lastDay="";for(const m of data||[]){const date=new Date(m.sent_at),day=date.toLocaleDateString("es-CL",{day:"numeric",month:"long"});if(day!==lastDay){rows.push(el("div",day,"chat-day"));lastDay=day}const bubble=el("div",null,m.sender===uid?"bubble own":"bubble");bubble.append(el("div",m.body));const when=date.toLocaleTimeString("es-CL",{hour:"2-digit",minute:"2-digit"});bubble.append(el("small",when+(m.sender===uid?(m.read_at?" · Leído":" · Enviado"):"")));rows.push(bubble)}
  host.replaceChildren(...(rows.length?rows:[el("p","Todavía no hay mensajes.","muted")]));
  if(near||wasEmpty)host.scrollTop=host.scrollHeight;
  setNotice(feedback);
 }catch{if(g===generation){setNotice("No se pudo actualizar la conversación. Tu texto se conserva.");}}
}
async function sendMessage(e){
 e?.preventDefault();if(!target||sending)return;const current=target.id,body=$("draft").value.trim();if(!body){setNotice("Escribe un mensaje antes de enviar.");$("draft").focus();return;}
 sending=true;feedback="Enviando…";setNotice(feedback);$("send").disabled=true;$("send").textContent="Enviando…";
 try{const id=await rpc("fs_chat_send",{target:current,message:body});if(!id)throw Error();if(target?.id===current){if($("draft").value.trim()===body)$("draft").value="";feedback="Mensaje enviado.";setNotice(feedback);await loadThread();$("messages").scrollTop=$("messages").scrollHeight}}
 catch(error){feedback=error?.code==="42501"?"No se envió: verifica que ambos perfiles estén autorizados.":"No se envió. Tu mensaje se conserva para reintentar.";setNotice(feedback)}
 finally{sending=false;$("send").disabled=false;$("send").textContent="Enviar";if(target?.id===current)$("draft").focus({preventScroll:true})}
}
$("send").addEventListener("click",sendMessage);
$("draft").addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.isComposing)sendMessage(e)});
$("back").onclick=()=>{if(sending)return;feedback="";clearThread();refresh()};
$("search").oninput=()=>{if(directory&&!target)renderDirectory()};
$("refresh").onclick=()=>refresh();
$("msgTab").onclick=()=>{if(saving||sending)return;if(pending.size&&!confirm("Tienes permisos sin guardar. ¿Descartar cambios?"))return;pending.clear();feedback="";mode="messages";clearThread();if(directory)renderDirectory();refresh()};
$("adminTab").onclick=()=>{if(saving||sending)return;feedback="";mode="admin";clearThread();if(directory)renderDirectory();refresh()};
if(location.hash==="#administracion")mode="admin";
const appearance=localStorage.getItem("flysea-appearance");if(appearance==="light"||appearance==="dark")document.documentElement.dataset.theme=appearance;
refresh();const timer=setInterval(()=>{if(!document.hidden&&!document.documentElement.classList.contains("locked")&&!sending&&!saving&&mode!=="admin"&&document.activeElement!==$("draft"))refresh()},5000);
document.addEventListener("visibilitychange",()=>{if(document.hidden){$("messages").replaceChildren()}else refresh()});
navigator.serviceWorker?.addEventListener("message",event=>{if(event.data?.kind==="chat"&&!document.hidden&&!sending&&mode!=="admin")refresh()});
addEventListener("pagehide",()=>{clearThread();$("contacts").replaceChildren()});
})();