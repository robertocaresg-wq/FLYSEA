(()=> {
"use strict";
const $=id=>document.getElementById(id), {client,uid}=Account;
let directory=null, target=null, busy=false, sending=false, generation=0, mode="messages";
function el(tag,text,cls){const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n}
function button(text,fn){const b=el("button",text);b.type="button";b.onclick=fn;return b}
async function rpc(name,args){Account.guard();const {data,error}=await client.rpc(name,args);if(error)throw error;Account.guard();return data}
function clearThread(){generation++;target=null;$("thread").hidden=true;$("messages").replaceChildren();$("draft").value="";$("contacts").hidden=false}
function renderDirectory(){
 const host=$("contacts");host.replaceChildren();
 $("adminTab").hidden=!directory.admin;
 $("notice").textContent=directory.enabled?"":"Mensajería pendiente de autorización del administrador.";
 if(mode==="admin"&&!directory.admin)mode="messages";
 $("msgTab").setAttribute("aria-pressed",String(mode==="messages"));$("adminTab").setAttribute("aria-pressed",String(mode==="admin"));
 const users=directory.contacts||[];
 if(mode==="admin"){
  host.append(el("h2","Autorizar integrantes"));
  host.append(el("p","Al desactivar, se conserva el historial. Solo los integrantes habilitados pueden conversar.","muted"));
  for(const u of users){
   const row=el("article",null,"contact"),name=el("div",u.name||"Sin nombre","name"),toggle=el("input");
   toggle.type="checkbox";toggle.checked=u.enabled;toggle.setAttribute("aria-label","Habilitar mensajería para "+u.name);
   toggle.onchange=async()=>{toggle.disabled=true;try{await rpc("fs_chat_enable",{target:u.id,onoff:toggle.checked});await refresh(true)}catch{toggle.checked=!toggle.checked;$("notice").textContent="No fue posible cambiar el permiso."}finally{toggle.disabled=false}};
   row.append(name,toggle);host.append(row);
  }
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
async function refresh(force=false){
 if(busy&&!force)return;busy=true;
 try{
  const data=await rpc("fs_chat_directory");if(!data)throw Error();
  directory=data;
  if(target&&(!data.enabled||!data.contacts.some(u=>u.id===target.id&&u.enabled)))clearThread();
  if(!target)renderDirectory();else await loadThread();
 }catch{directory=null;clearThread();$("contacts").replaceChildren();$("adminTab").hidden=true;$("notice").textContent="No se pudo comprobar el acceso. Revisa tu conexión y pulsa Actualizar."}
 finally{busy=false}
}
async function openThread(u){target=u;generation++;$("contacts").hidden=true;$("search").hidden=true;$("thread").hidden=false;$("threadName").textContent=u.name;$("messages").replaceChildren();$("notice").textContent="";await loadThread()}
async function loadThread(){
 if(!target)return;
 const current=target.id,g=++generation;
 try{
  const data=await rpc("fs_chat_thread",{target:current});if(g!==generation||!target||target.id!==current)return;
  const host=$("messages"),near=host.scrollHeight-host.scrollTop-host.clientHeight<100,wasEmpty=!host.children.length;
  const rows=(data||[]).map(m=>{const bubble=el("div",null,m.sender===uid?"bubble own":"bubble");bubble.append(el("div",m.body));const when=new Date(m.sent_at).toLocaleString("es-CL",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"});bubble.append(el("small",when+(m.sender===uid?(m.read_at?" · Leído":" · Enviado"):"")));return bubble});
  host.replaceChildren(...(rows.length?rows:[el("p","Todavía no hay mensajes.","muted")]));
  if(near||wasEmpty)host.scrollTop=host.scrollHeight;
  $("notice").textContent="";
 }catch{if(g===generation){clearThread();$("contacts").replaceChildren();$("notice").textContent="Conversación no disponible. Actualiza para comprobar el acceso."}}
}
$("composer").onsubmit=async e=>{
 e.preventDefault();if(!target||sending)return;const current=target.id,body=$("draft").value.trim();if(!body)return;
 sending=true;$("send").disabled=true;
 try{await rpc("fs_chat_send",{target:current,message:body});if(target?.id===current){$("draft").value="";await loadThread();$("messages").scrollTop=$("messages").scrollHeight}}
 catch{$("notice").textContent="No se envió el mensaje. Comprueba la conexión y los permisos."}
 finally{sending=false;$("send").disabled=false}
};
$("back").onclick=()=>{clearThread();refresh()};
$("search").oninput=()=>{if(directory&&!target)renderDirectory()};
$("refresh").onclick=()=>refresh();
$("msgTab").onclick=()=>{mode="messages";clearThread();if(directory)renderDirectory();refresh()};
$("adminTab").onclick=()=>{mode="admin";clearThread();if(directory)renderDirectory();refresh()};
if(location.hash==="#administracion")mode="admin";
const appearance=localStorage.getItem("flysea-appearance");if(appearance==="light"||appearance==="dark")document.documentElement.dataset.theme=appearance;
refresh();const timer=setInterval(()=>{if(!document.hidden&&!document.documentElement.classList.contains("locked")&&!sending)refresh()},5000);
document.addEventListener("visibilitychange",()=>{if(document.hidden){clearThread();$("contacts").replaceChildren()}else refresh()});
addEventListener("pagehide",()=>{clearThread();$("contacts").replaceChildren()});
})();