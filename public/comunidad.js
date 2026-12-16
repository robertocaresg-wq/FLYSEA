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

const MAX_ATTACHMENT=4*1024*1024, mimeByExt={jpg:"image/jpeg",jpeg:"image/jpeg",png:"image/png",webp:"image/webp",pdf:"application/pdf",txt:"text/plain",docx:"application/vnd.openxmlformats-officedocument.wordprocessingml.document",xlsx:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"};
let draftAttachment=null, draftURL=null, preparing=false, selecting=0, mediaEpoch=0, lastRender="", observer=null, viewerToken=0;
const mediaCache=new Map();
const isPhoto=mime=>/^image\/(jpeg|png|webp)$/.test(mime);
function sizeLabel(n){return n>=1048576?(n/1048576).toFixed(1)+" MB":Math.max(1,Math.round(n/1024))+" KB"}
function toggleMenu(open){$("attachMenu").hidden=!open;$("attachToggle").setAttribute("aria-expanded",String(open))}
function updateAttachUI(){ const restricted=target?.can_send===false;$("attachToggle").disabled=sending||preparing||restricted;$("cameraToggle").disabled=sending||preparing||restricted;$("emojiToggle").disabled=sending||preparing||restricted;$("removeAttachment").disabled=sending;$("send").disabled=sending||preparing||restricted; }
function clearAttachment(){selecting++;preparing=false;draftAttachment=null;if(draftURL)URL.revokeObjectURL(draftURL);draftURL=null;$("attachmentThumb").removeAttribute("src");$("attachmentDraft").hidden=true;$("draft").placeholder="Escribe un mensaje";toggleMenu(false);updateAttachUI()}
function closeViewer(){viewerToken++;const d=$("mediaViewer");if(d.open)d.close();$("mediaImage").removeAttribute("src");$("mediaImage").hidden=true;$("mediaDownload").removeAttribute("href");$("mediaDownload").hidden=true}
function clearMedia(){mediaEpoch++;lastRender="";observer?.disconnect();observer=null;closeViewer();for(const v of mediaCache.values()){if(v.url)URL.revokeObjectURL(v.url)}mediaCache.clear()}

let archiveBusy=false,lastArchive=0;
async function driveRPC(action,mid){
 Account.guard();
 const {data,error}=await client.functions.invoke("chat-drive",{body:{action,mid}});
 if(error)throw error;Account.guard();return data;
}
async function archivePending(force=false,first=null){
 if(archiveBusy||document.hidden||!navigator.onLine||!directory?.enabled)return;
 if(!force&&Date.now()-lastArchive<60000)return;
 archiveBusy=true;lastArchive=Date.now();
 try{
  const ids=await rpc("fs_chat_drive_pending");
  const queue=[...new Set([...(first?[first]:[]),...(Array.isArray(ids)?ids:[])])].slice(0,5);
  for(const mid of queue){
   if(document.hidden)break;
   try{const result=await driveRPC("archive",mid);if(first===mid&&result?.archived&&target&&!sending){feedback="Adjunto guardado en Drive.";setNotice(feedback)}}
   catch{if(first===mid&&target&&!sending){feedback="Adjunto enviado. Respaldo en Drive pendiente; se reintentará.";setNotice(feedback)}break}
  }
 }catch{}finally{archiveBusy=false}
}

function loadPhoto(file){
 return new Promise((resolve,reject)=>{const img=new Image(),url=URL.createObjectURL(file);img.onload=()=>{URL.revokeObjectURL(url);resolve(img)};img.onerror=()=>{URL.revokeObjectURL(url);reject(Error("Formato de fotografía no compatible."))};img.src=url})
}
async function preparePhoto(file){
 const img=await loadPhoto(file),scale=Math.min(1,1800/Math.max(img.naturalWidth,img.naturalHeight));
 if(!img.naturalWidth||!img.naturalHeight)throw Error("No se pudo abrir la fotografía.");
 const c=document.createElement("canvas");c.width=Math.max(1,Math.round(img.naturalWidth*scale));c.height=Math.max(1,Math.round(img.naturalHeight*scale));
 const ctx=c.getContext("2d");if(!ctx)throw Error("No se pudo preparar la fotografía.");
 ctx.fillStyle="#fff";ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,0,0,c.width,c.height);
 const blob=await new Promise(resolve=>c.toBlob(resolve,"image/jpeg",.84));if(!blob)throw Error("No se pudo preparar la fotografía.");
 return {blob,mime:"image/jpeg",filename:(file.name.replace(/\.[^.]+$/,"").slice(0,140)||"fotografia")+".jpg"};
}
async function chooseFile(file,photo){
 if(!file||!target||sending)return;
 const current=target.id,token=++selecting;preparing=true;updateAttachUI();feedback="Preparando adjunto…";setNotice(feedback);
 try{
  if(file.size>30*1024*1024)throw Error("El archivo es demasiado grande.");
  const ext=file.name.split(".").pop().toLowerCase(),mime=mimeByExt[ext];
  let next;
  if(photo)next=await preparePhoto(file);
  else {if(!mime)throw Error("Formato no admitido. Usa fotos, PDF, TXT, Word o Excel.");next={blob:file,mime,filename:file.name.slice(0,150)}}
  if(!next.blob.size||next.blob.size>MAX_ATTACHMENT)throw Error("El archivo debe pesar como máximo 4 MB.");
  if(target?.id!==current||token!==selecting)return;
  if(draftURL)URL.revokeObjectURL(draftURL);draftURL=null;draftAttachment=next;
  const thumb=$("attachmentThumb");thumb.hidden=!isPhoto(next.mime);thumb.removeAttribute("src");
  if(!thumb.hidden){draftURL=URL.createObjectURL(next.blob);thumb.src=draftURL}
  $("attachmentName").textContent=next.filename;$("attachmentSize").textContent=sizeLabel(next.blob.size);
  $("attachmentDraft").hidden=false;$("draft").placeholder="Añadir comentario (opcional)";feedback="";setNotice("");
 }catch(error){if(token===selecting&&target?.id===current){feedback=error.message||"No se pudo adjuntar.";setNotice(feedback)}}
 finally{if(token===selecting){preparing=false;updateAttachUI()}}
}
function asBase64(blob){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(",")[1]);reader.onerror=()=>reject(Error("No se pudo leer el archivo."));reader.readAsDataURL(blob)})}
async function getMedia(m){
 if(mediaCache.has(m.id))return mediaCache.get(m.id).promise;
 const epoch=mediaEpoch,entry={url:null,promise:null};
 entry.promise=(async()=>{
  let data=await rpc("fs_chat_get_attachment",{message_id:m.id});if(!data?.payload)data=await driveRPC("read",m.id);
  if(epoch!==mediaEpoch||!target||!data?.payload)throw Error("Adjunto no disponible");
  const raw=atob(data.payload),arr=new Uint8Array(raw.length);
  for(let i=0;i<raw.length;i++)arr[i]=raw.charCodeAt(i);
  const url=URL.createObjectURL(new Blob([arr],{type:isPhoto(data.mime)?data.mime:"application/octet-stream"}));
  entry.url=url;
  if(mediaCache.size>16){for(const [id,old] of mediaCache){if(id!==m.id&&old.url&&$("mediaDownload").getAttribute("href")!==old.url){URL.revokeObjectURL(old.url);mediaCache.delete(id);break}}}
  return {url,filename:data.filename,mime:data.mime};
 })().catch(error=>{if(mediaCache.get(m.id)===entry)mediaCache.delete(m.id);throw error});
 mediaCache.set(m.id,entry);return entry.promise;
}
async function showMedia(m){
 const token=++viewerToken,d=$("mediaViewer");
 $("mediaTitle").textContent=m.attachment.filename;$("mediaStatus").textContent="Cargando…";$("mediaImage").hidden=true;$("mediaDownload").hidden=true;
 if(!d.open)d.showModal();
 try{const data=await getMedia(m);if(token!==viewerToken||!d.open)return;
  if(isPhoto(data.mime)){$("mediaImage").src=data.url;$("mediaImage").alt=data.filename;$("mediaImage").hidden=false}
  const link=$("mediaDownload");link.href=data.url;link.download=data.filename;link.textContent=isPhoto(data.mime)?"Guardar fotografía":"Descargar archivo";link.hidden=false;$("mediaStatus").textContent="";
 }catch{if(token===viewerToken)$("mediaStatus").textContent="No se pudo cargar. Cierra y vuelve a intentar."}
}
function mediaBubble(m){
 const item=button("",()=>showMedia(m));item.className="mediaButton";item.setAttribute("aria-label","Abrir "+m.attachment.filename);
 if(isPhoto(m.attachment.mime)){
  const placeholder=el("span","Cargar fotografía","photoPlaceholder");item.append(placeholder);
  const fetchImage=async()=>{try{const data=await getMedia(m);if(!item.isConnected)return;const img=el("img",null,"photoPreview");img.alt="Fotografía enviada";img.src=data.url;item.replaceChildren(img)}catch{if(item.isConnected)placeholder.textContent="Abrir fotografía"}};
  if("IntersectionObserver" in window){
   if(!observer)observer=new IntersectionObserver(entries=>{for(const ent of entries)if(ent.isIntersecting){observer.unobserve(ent.target);ent.target._loadPhoto?.()}},{root:$("messages"),rootMargin:"100px"});
   item._loadPhoto=fetchImage;observer.observe(item);
  }else {setTimeout(fetchImage,0)}
 }else{const row=el("span",null,"filePreview"),info=el("span"),ext=m.attachment.filename.split(".").pop().toUpperCase().slice(0,5);row.append(el("span",ext,"fileMark"));info.append(el("strong",m.attachment.filename),el("small",sizeLabel(m.attachment.size)+" · Abrir"));row.append(info);item.append(row)}
 return item;
}
$("attachToggle").onclick=()=>{if(!sending&&!preparing){closeEmoji();toggleMenu($("attachMenu").hidden)}};


const emojiGroups={
 "Caras":[["😀","Sonrisa"],["😃","Sonrisa alegre"],["😄","Risa"],["😁","Sonrisa amplia"],["😆","Carcajada"],["😂","Lágrimas de risa"],["🤣","Reír a carcajadas"],["🙂","Sonrisa leve"],["🙃","Boca abajo"],["😉","Guiño"],["😊","Feliz"],["☺️","Contento"],["😍","Enamorado"],["🥰","Cariño"],["😘","Beso"],["😋","Delicioso"],["😜","Broma"],["🤪","Locura"],["😎","Gafas de sol"],["🤩","Admiración"],["🥳","Celebración"],["🤔","Pensativo"],["🤫","Silencio"],["🤭","Risa discreta"],["😮","Sorpresa"],["😬","Nervios"],["😐","Neutral"],["😴","Dormido"],["😌","Alivio"],["😅","Risa nerviosa"],["😔","Triste"],["😢","Llorar"],["😭","Llanto"],["😤","Frustración"],["😡","Enojo"],["😱","Susto"],["😳","Rubor"],["🤗","Abrazo"],["🫡","Saludo"],["🥹","Emoción"]],
 "Gestos":[["👋","Saludar"],["🤚","Mano levantada"],["✋","Alto"],["👌","De acuerdo"],["🤌","Gesto de mano"],["✌️","Victoria"],["🤞","Suerte"],["🤟","Te quiero"],["🤙","Llamar"],["👈","Izquierda"],["👉","Derecha"],["👆","Arriba"],["👇","Abajo"],["👍","Me gusta"],["👎","No me gusta"],["👏","Aplausos"],["🙌","Celebración"],["👐","Manos abiertas"],["🤝","Apretón de manos"],["🙏","Gracias"],["💪","Fuerza"],["👊","Puño"],["✊","Puño levantado"],["🤜","Puño a la derecha"],["🤛","Puño a la izquierda"]],
 "Corazones":[["❤️","Corazón rojo"],["🧡","Corazón naranja"],["💛","Corazón amarillo"],["💚","Corazón verde"],["💙","Corazón azul"],["💜","Corazón morado"],["🤍","Corazón blanco"],["🖤","Corazón negro"],["🤎","Corazón marrón"],["💔","Corazón roto"],["💕","Dos corazones"],["💖","Corazón brillante"],["💗","Corazón creciente"],["💓","Latido"],["💝","Regalo de corazón"],["💯","Cien"],["✨","Brillos"],["⭐","Estrella"],["🔥","Fuego"]],
 "Naturaleza":[["🎣","Pesca"],["🐟","Pez"],["🐠","Pez tropical"],["🐡","Pez globo"],["🦈","Tiburón"],["🐬","Delfín"],["🐙","Pulpo"],["🦐","Camarón"],["🦀","Cangrejo"],["🦅","Águila"],["🐦","Pájaro"],["🌊","Ola"],["💧","Agua"],["☀️","Sol"],["🌤️","Sol y nubes"],["☁️","Nube"],["🌧️","Lluvia"],["⛈️","Tormenta"],["🌬️","Viento"],["🌈","Arcoíris"],["🌙","Luna"],["🌅","Amanecer"],["🌄","Montañas"],["🏔️","Montaña nevada"],["⛰️","Montaña"],["🌲","Árbol"],["🌳","Bosque"],["🍃","Hojas"],["🏕️","Campamento"],["🏞️","Parque natural"]],
 "Objetos":[["📷","Cámara"],["📸","Fotografía"],["📱","Teléfono"],["💬","Mensaje"],["📍","Ubicación"],["🗺️","Mapa"],["🧭","Brújula"],["⏰","Reloj"],["📅","Calendario"],["✅","Confirmado"],["❌","Incorrecto"],["⚠️","Advertencia"],["❓","Pregunta"],["❗","Exclamación"],["🔔","Notificación"],["🎉","Fiesta"],["🎁","Regalo"],["🏆","Trofeo"],["☕","Café"],["🍕","Pizza"],["🚗","Automóvil"],["🚤","Lancha"],["⛵","Velero"],["🇨🇱","Chile"]]
};
let recentEmoji=[],emojiCategory="Caras",emojiCaret=null;
function closeEmoji(){ $("emojiPicker").hidden=true;$("emojiToggle").setAttribute("aria-expanded","false");emojiCaret=null; }
function rememberCaret(){const d=$("draft");if(typeof d.selectionStart==="number")emojiCaret=[d.selectionStart,d.selectionEnd];}
function insertEmoji(value,name){
 const d=$("draft"),pos=emojiCaret||[d.value.length,d.value.length],start=Math.min(pos[0],d.value.length),end=Math.min(pos[1],d.value.length);
 const next=d.value.slice(0,start)+value+d.value.slice(end);
 if(next.length>d.maxLength){setNotice("El mensaje alcanzó el límite de caracteres.");return}
 d.value=next;const cursor=start+value.length;emojiCaret=[cursor,cursor];d.setSelectionRange(cursor,cursor);
 recentEmoji=[[value,name],...recentEmoji.filter(e=>e[0]!==value)].slice(0,24);
 if(emojiCategory==="Recientes")renderEmoji();
}
function renderEmoji(){
 const tabs=$("emojiTabs"),grid=$("emojiGrid");
 tabs.replaceChildren();for(const category of ["Recientes",...Object.keys(emojiGroups)]){
  const b=button(category,()=>{emojiCategory=category;renderEmoji()});b.setAttribute("aria-pressed",String(category===emojiCategory));tabs.append(b);
 }
 const items=emojiCategory==="Recientes"?recentEmoji:emojiGroups[emojiCategory];grid.replaceChildren();grid.scrollTop=0;
 if(!items.length){grid.append(el("p","Los emojis que uses aparecerán aquí.","emptyEmoji"));return}
 for(const [value,name] of items){const b=button(value,()=>insertEmoji(value,name));b.title=name;b.setAttribute("aria-label",name);grid.append(b)}
}
$("emojiToggle").onclick=()=>{
 if(sending||preparing||!target)return;
 if(!$("emojiPicker").hidden){closeEmoji();return}
 toggleMenu(false);rememberCaret();$("draft").blur();emojiCategory=recentEmoji.length?"Recientes":"Caras";renderEmoji();$("emojiPicker").hidden=false;$("emojiToggle").setAttribute("aria-expanded","true");
};
$("emojiClose").onclick=closeEmoji;
$("draft").addEventListener("focus",closeEmoji);

let cameraStream=null,cameraGeneration=0,cameraOpening=false;
function stopCameraStream(){
 if(cameraStream){cameraStream.getTracks().forEach(t=>t.stop());cameraStream=null}
 const video=$("cameraPreview");video.pause();video.srcObject=null;video.hidden=true;$("takeCameraPhoto").disabled=true;
}
function closeCamera(){
 cameraGeneration++;cameraOpening=false;stopCameraStream();
 if($("cameraViewer").open)$("cameraViewer").close();
}
function cameraFallback(message){
 $("cameraStatus").textContent=message;$("takeCameraPhoto").disabled=true;
}
async function openCamera(){
 if(!target||sending||preparing)return;
 Account.guard();closeEmoji();toggleMenu(false);$("draft").blur();
 const dialog=$("cameraViewer"),video=$("cameraPreview");
 cameraGeneration++;const token=cameraGeneration;stopCameraStream();cameraOpening=true;
 $("cameraStatus").textContent="Abriendo cámara…";if(!dialog.open)dialog.showModal();
 if(!navigator.mediaDevices?.getUserMedia){cameraOpening=false;cameraFallback("Usa la cámara del teléfono para tomar la fotografía.");return}
 try{
  const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"}},audio:false});
  if(token!==cameraGeneration||!dialog.open||!target){stream.getTracks().forEach(t=>t.stop());return}
  cameraStream=stream;video.srcObject=stream;video.hidden=false;
  video.onloadedmetadata=()=>{if(token===cameraGeneration&&video.videoWidth){$("takeCameraPhoto").disabled=false;$("cameraStatus").textContent=""}};
  await video.play();
  if(token===cameraGeneration&&video.videoWidth){$("takeCameraPhoto").disabled=false;$("cameraStatus").textContent=""}
 }catch(error){
  if(token!==cameraGeneration)return;stopCameraStream();
  const denied=error?.name==="NotAllowedError"||error?.name==="PermissionDeniedError";
  cameraFallback(denied?"Permiso de cámara no concedido. Usa la cámara del teléfono o habilita el acceso en los ajustes.":"La cámara en vivo no está disponible. Usa la cámara del teléfono.");
 }finally{if(token===cameraGeneration)cameraOpening=false}
}
async function takeCameraPhoto(){
 const video=$("cameraPreview"),token=cameraGeneration,current=target?.id;
 if(!current||!cameraStream||!video.videoWidth||!video.videoHeight)return;
 $("takeCameraPhoto").disabled=true;$("cameraStatus").textContent="Preparando fotografía…";
 try{
  const frame=video.getBoundingClientRect(),ratio=frame.width>0&&frame.height>0?frame.width/frame.height:video.videoWidth/video.videoHeight;
  let sw=video.videoWidth,sh=video.videoHeight;
  if(sw/sh>ratio)sw=sh*ratio;else sh=sw/ratio;
  const sx=(video.videoWidth-sw)/2,sy=(video.videoHeight-sh)/2;
  const scale=Math.min(1,1800/Math.max(sw,sh)),canvas=document.createElement("canvas");
  canvas.width=Math.max(1,Math.round(sw*scale));canvas.height=Math.max(1,Math.round(sh*scale));
  const context=canvas.getContext("2d");if(!context)throw Error();
  context.drawImage(video,sx,sy,sw,sh,0,0,canvas.width,canvas.height);
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",.90));if(!blob)throw Error();
  if(token!==cameraGeneration||target?.id!==current)return;
  const file=new File([blob],"fotografia-"+Date.now()+".jpg",{type:"image/jpeg"});
  closeCamera();await chooseFile(file,true);
 }catch{if(token===cameraGeneration){$("cameraStatus").textContent="No se pudo capturar. Intenta otra vez o usa la cámara del teléfono.";$("takeCameraPhoto").disabled=false}}
}
$("cameraToggle").onclick=openCamera;
$("pickCamera").onclick=openCamera;
$("closeCamera").onclick=closeCamera;
$("cameraViewer").addEventListener("close",()=>{cameraGeneration++;cameraOpening=false;stopCameraStream()});
$("takeCameraPhoto").onclick=takeCameraPhoto;
$("cameraInput").addEventListener("click",()=>{cameraGeneration++;cameraOpening=false;stopCameraStream();cameraFallback("Toma una fotografía en la cámara del teléfono.")});
$("cameraInput").onchange=()=>{const file=$("cameraInput").files?.[0];$("cameraInput").value="";if(file){closeCamera();chooseFile(file,true)}};

for(const [buttonId,inputId,photo] of [["pickPhotos","photoInput",true],["pickFiles","fileInput",false]]){
 $(buttonId).onclick=()=>{toggleMenu(false);$(inputId).click()};
 $(inputId).onchange=()=>{const file=$(inputId).files?.[0];$(inputId).value="";chooseFile(file,photo)};
}
$("removeAttachment").onclick=()=>{clearAttachment();feedback="";setNotice("")};
$("closeMedia").onclick=closeViewer;
$("mediaViewer").addEventListener("close",()=>{viewerToken++;$("mediaImage").removeAttribute("src");$("mediaDownload").removeAttribute("href")});


let prefBusy=false;
function toggleThreadMenu(open){$("threadMenu").hidden=!open;$("threadOptions").setAttribute("aria-expanded",String(open))}
function syncPreferences(){
 if(!target)return;
 const restricted=target.can_send===false;
 $("thread").classList.toggle("restricted",restricted);
 $("chatBlocked").hidden=!restricted;
 $("chatBlocked").textContent=target.blocked?"Restringiste esta conversación. Puedes reactivarla en Opciones.":"No está disponible el envío de mensajes en esta conversación.";
 $("threadSubtitle").textContent=target.blocked?"Conversación restringida":target.muted?"Avisos silenciados":"Conversación privada";
 $("muteChat").textContent=target.muted?"Activar avisos":"Silenciar avisos";
 $("blockChat").textContent=target.blocked?"Reactivar conversación":"Restringir conversación";
 $("muteChat").disabled=prefBusy;$("blockChat").disabled=prefBusy;
 $("draft").disabled=restricted;
 if(restricted){closeEmoji();toggleMenu(false);$("draft").blur()}
 updateAttachUI();
}
async function setPreference(kind){
 if(!target||prefBusy||sending)return;
 const current=target.id,value=kind==="mute"?!target.muted:!target.blocked;
 if(kind==="block"&&value&&!confirm("¿Restringir esta conversación? Ninguno de los dos podrá enviar mensajes nuevos hasta que la reactives. El historial se conserva."))return;
 prefBusy=true;toggleThreadMenu(false);syncPreferences();
 try{
  const result=await rpc("fs_chat_preference",{target:current,preference:kind,onoff:value});
  if(target?.id===current&&result){Object.assign(target,result);const cached=directory?.contacts?.find(u=>u.id===current);if(cached)Object.assign(cached,result);feedback=kind==="mute"?(value?"Avisos silenciados para este contacto.":"Avisos reactivados."):(value?"Conversación restringida.":"Conversación reactivada.");setNotice(feedback)}
 }catch{if(target?.id===current){feedback="No se pudo guardar la preferencia. Intenta nuevamente.";setNotice(feedback)}}
 finally{prefBusy=false;syncPreferences();refresh(true);window.refreshChatUnread?.()}
}
$("threadOptions").onclick=()=>{if(!prefBusy&&!sending){closeEmoji();toggleMenu(false);toggleThreadMenu($("threadMenu").hidden)}};
$("muteChat").onclick=()=>setPreference("mute");
$("blockChat").onclick=()=>setPreference("block");

function clearThread(){clearTimeout(readTimer);$("jumpLatest").hidden=true;toggleThreadMenu(false);$("thread").classList.remove("restricted");$("chatBlocked").hidden=true;closeEmoji();closeCamera();clearMedia();clearAttachment();generation++;target=null;document.body.classList.remove("chat-open");$("thread").hidden=true;$("messages").replaceChildren();$("draft").value="";$("contacts").hidden=false}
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
   toggle.type="checkbox";toggle.checked=pending.has(u.id)?pending.get(u.id):u.enabled;toggle.disabled=saving||u.contact_admin;toggle.setAttribute("aria-label","Habilitar mensajería para "+u.name);
   toggle.onchange=()=>{if(toggle.checked===u.enabled)pending.delete(u.id);else pending.set(u.id,toggle.checked);feedback=pending.size?"Cambios pendientes. Pulsa Guardar.":"";setNotice(feedback);const save=$("savePermissions");if(save)save.disabled=!pending.size};
   row.append(name);if(u.contact_admin)row.append(el("span","Administrador","adminRole"));row.append(toggle);host.append(row);
  }
  const save=button(saving?"Guardando…":"Guardar cambios",savePermissions);save.id="savePermissions";save.className="primaryAction";save.disabled=saving||pending.size===0;host.append(save);
 }else if(directory.enabled){
  const q=$("search").value.trim().toLowerCase();
  const active=users.filter(u=>u.enabled&&String(u.name||"").toLowerCase().includes(q));
  const recent=active.filter(u=>u.last_at).sort((a,b)=>new Date(b.last_at)-new Date(a.last_at));
  const available=active.filter(u=>!u.last_at).sort((a,b)=>String(a.name).localeCompare(String(b.name),"es"));
  const draw=u=>{
   const row=button("",()=>openThread(u));row.className="contact conversation"+(u.muted?" isMuted":"")+(u.blocked?" isRestricted":"");
   row.append(makeAvatar(u));
   const info=el("span",null,"contactInfo"),top=el("span",null,"contactTop"),bottom=el("span",null,"contactBottom");
   top.append(el("span",u.name||"Sin nombre","name"));if(u.blocked||u.muted)top.append(el("span",u.blocked?"Restringido":"Silenciado","contactBadge"));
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
  if(!target)renderDirectory();else {if(!prefBusy){const fresh=data.contacts.find(u=>u.id===target.id);if(fresh){target=fresh;syncPreferences()}}await loadThread()}archivePending();
 }catch{directory=null;clearThread();$("contacts").replaceChildren();$("adminTab").hidden=true;$("chatNav").hidden=true;$("listTools").hidden=true;$("listHeading").hidden=true;$("notice").textContent="No se pudo comprobar el acceso. Revisa tu conexión y pulsa Actualizar."}
 finally{busy=false}
}
async function openThread(u){$("jumpLatest").hidden=true;clearMedia();clearAttachment();feedback="";choosing=false;target=u;document.body.classList.add("chat-open");fitChat();generation++;$("contacts").hidden=true;$("search").hidden=true;$("thread").hidden=false;$("threadName").textContent=u.name;const avatar=$("threadAvatar");avatar.replaceChildren();if(typeof u.photo==="string"&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(u.photo)){const img=el("img");img.src=u.photo;img.alt="";avatar.append(img)}else avatar.textContent=String(u.name||"?").split(/\s+/).slice(0,2).map(w=>w[0]).join("").toUpperCase();$("messages").replaceChildren();setNotice("");$("draft").readOnly=false;syncPreferences();if(target.can_send!==false)$("draft").focus({preventScroll:true});await loadThread()}

let readTimer=0,readBusy=false;
function scheduleRead(){clearTimeout(readTimer);if(target&&!document.hidden)readTimer=setTimeout(markVisibleRead,450)}
async function markVisibleRead(){
 if(readBusy||!target||document.hidden||document.documentElement.classList.contains("locked")||document.querySelector("dialog[open]"))return;
 const host=$("messages"),area=host.getBoundingClientRect();
 if(!area.height||!area.width)return;
 const viewport=window.visualViewport,top=Math.max(area.top,viewport?.offsetTop||0),bottom=Math.min(area.bottom,(viewport?.offsetTop||0)+(viewport?.height||window.innerHeight));
 const ids=[...host.querySelectorAll('[data-unread="1"]')].filter(row=>{const r=row.getBoundingClientRect();return r.height>0&&Math.min(r.bottom,bottom)-Math.max(r.top,top)>=Math.min(48,r.height*.5)}).map(row=>row.dataset.messageId);
 if(!ids.length)return;
 const current=target.id;readBusy=true;
 try{
  await rpc("fs_chat_mark_read",{target:current,visible_ids:ids});
  if(target?.id===current)for(const row of host.querySelectorAll('[data-unread="1"]'))if(ids.includes(row.dataset.messageId))delete row.dataset.unread;
  window.refreshChatUnread?.();
 }catch{}finally{readBusy=false;if(target&&target.id!==current)scheduleRead()}
}
$("markChatRead").onclick=async()=>{
 if(!target||prefBusy||sending)return;
 const current=target.id;toggleThreadMenu(false);
 if(!confirm("¿Marcar todos los mensajes de esta conversación como leídos?"))return;
 try{await rpc("fs_chat_mark_all_read",{target:current});if(target?.id===current){feedback="Conversación marcada como leída.";await loadThread()}window.refreshChatUnread?.()}
 catch{setNotice("No se pudo marcar la conversación. Reintenta.")}
};
function updateJump(){
 const host=$("messages");$("jumpLatest").hidden=!target||!host.children.length||host.scrollHeight-host.scrollTop-host.clientHeight<=110;
}
function jumpToLatest(){
 const host=$("messages");
 const smooth=!matchMedia("(prefers-reduced-motion: reduce)").matches;
 if(typeof host.scrollTo==="function")host.scrollTo({top:host.scrollHeight,behavior:smooth?"smooth":"auto"});
 else host.scrollTop=host.scrollHeight;
 updateJump();
}
$("jumpLatest").onclick=jumpToLatest;
const onMessageViewport=()=>{updateJump();scheduleRead()};
$("messages").addEventListener("scroll",onMessageViewport,{passive:true});
$("messages").addEventListener("load",onMessageViewport,true);
if("ResizeObserver" in window)new ResizeObserver(onMessageViewport).observe($("messages"));
window.visualViewport?.addEventListener("resize",onMessageViewport);
document.addEventListener("close",scheduleRead,true);

async function loadThread(){
 if(!target)return;
 const current=target.id,g=++generation;
 try{
  const data=await rpc("fs_chat_thread",{target:current});window.refreshChatUnread?.();if(g!==generation||!target||target.id!==current)return;
  const host=$("messages"),near=host.scrollHeight-host.scrollTop-host.clientHeight<100,wasEmpty=!host.children.length,priorTop=host.scrollTop,hostTop=host.getBoundingClientRect().top;
  const anchor=!near&&!wasEmpty?Array.from(host.children).find(n=>n.dataset.messageId&&n.getBoundingClientRect().bottom>hostTop):null;
  const anchorId=anchor?.dataset.messageId,anchorOffset=anchor?anchor.getBoundingClientRect().top-hostTop:0;
  const signature=JSON.stringify((data||[]).map(m=>[m.id,m.read_at,m.attachment]));
  if(signature===lastRender&&host.children.length){updateJump();scheduleRead();setNotice(feedback);return}
  lastRender=signature;observer?.disconnect();observer=null;
  const rows=[];let lastDay="",lastSender="";for(const m of data||[]){const date=new Date(m.sent_at),day=date.toLocaleDateString("es-CL",{day:"numeric",month:"long"});if(day!==lastDay){rows.push(el("div",day,"chat-day"));lastDay=day;lastSender=""}const bubble=el("div",null,m.sender===uid?"bubble own":"bubble");bubble.dataset.messageId=m.id;if(m.sender!==uid&&!m.read_at)bubble.dataset.unread="1";if(lastSender===m.sender)bubble.classList.add("continued");lastSender=m.sender;if(m.attachment){bubble.classList.add("media");bubble.append(mediaBubble(m));if(m.attachment.has_caption)bubble.append(el("div",m.body,"captionText"))}else bubble.append(el("div",m.body));const when=date.toLocaleTimeString("es-CL",{hour:"2-digit",minute:"2-digit"});bubble.append(el("small",when+(m.sender===uid?(m.read_at?" · Leído":" · Enviado"):"")));rows.push(bubble)}
  host.replaceChildren(...(rows.length?rows:[el("p","Todavía no hay mensajes.","muted")]));
  if(near||wasEmpty)host.scrollTop=host.scrollHeight;
  else {const restored=anchorId?Array.from(host.children).find(n=>n.dataset.messageId===anchorId):null;if(restored)host.scrollTop+=restored.getBoundingClientRect().top-host.getBoundingClientRect().top-anchorOffset;else host.scrollTop=priorTop}
  updateJump();scheduleRead();setNotice(feedback);
 }catch{if(g===generation){setNotice("No se pudo actualizar la conversación. Tu texto se conserva.");}}
}
async function sendMessage(e){
 e?.preventDefault();if(!target||target.can_send===false||sending||preparing)return;const current=target.id,body=$("draft").value.trim(),attached=draftAttachment;if(!body&&!attached){setNotice("Escribe un mensaje antes de enviar.");$("draft").focus();return;}
 closeEmoji();sending=true;feedback="Enviando…";setNotice(feedback);updateAttachUI();$("send").textContent="Enviando…";
 try{const id=attached?await rpc("fs_chat_send_attachment",{target:current,caption:body,filename:attached.filename,mime:attached.mime,payload:await asBase64(attached.blob)}):await rpc("fs_chat_send",{target:current,message:body});if(!id)throw Error();if(target?.id===current){if($("draft").value.trim()===body)$("draft").value="";if(attached===draftAttachment)clearAttachment();feedback="";setNotice(feedback);await loadThread();$("messages").scrollTop=$("messages").scrollHeight;if(attached)setTimeout(()=>archivePending(true,id),0)}}
 catch(error){feedback=error?.code==="42501"?"No se envió: verifica que la conversación esté habilitada.":error?.code==="54000"?"Límite de almacenamiento de adjuntos alcanzado.":"No se envió. Tu mensaje y adjunto se conservan para reintentar.";setNotice(feedback)}
 finally{sending=false;updateAttachUI();$("send").textContent="Enviar";if(target?.id===current&&target.can_send!==false)$("draft").focus({preventScroll:true})}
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
document.addEventListener("visibilitychange",()=>{if(document.hidden){clearTimeout(readTimer);if(cameraStream&&!cameraOpening){stopCameraStream();cameraFallback("Cámara pausada. Puedes usar la cámara del teléfono o volver a abrirla.")}clearMedia();$("messages").replaceChildren()}else refresh()});
setInterval(()=>archivePending(),60000);addEventListener("online",()=>archivePending(true));
navigator.serviceWorker?.addEventListener("message",event=>{if(event.data?.kind==="chat"&&!document.hidden&&!sending&&mode!=="admin")refresh()});
addEventListener("pagehide",()=>{clearThread();$("contacts").replaceChildren()});
})();