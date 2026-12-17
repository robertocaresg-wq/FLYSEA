(() => {
  const url = "https://flysea.onrender.com/";
  const apple = /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent);
  const ios = apple && navigator.maxTouchPoints > 0;

  const download = document.getElementById("downloadFlysea");
  const installDialog = document.getElementById("flyInstallDialog");
  let installEvent = null, justInstalled = false;
  window.addEventListener("beforeinstallprompt", event => {
    if(!download)return;event.preventDefault(); installEvent = event;
    if (installDialog?.open) renderInstaller();
  });
  window.addEventListener("appinstalled", () => {
    justInstalled = true; installEvent = null;
    if (installDialog?.open) renderInstaller();
  });
  const installed = () => justInstalled || !!navigator.standalone || matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches;
  const platform = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints>1) ? "ios" : /Android/i.test(navigator.userAgent) ? "android" : "desktop";
  const byId = id => document.getElementById(id);
  function renderInstaller(){
    if(!installDialog?.isConnected)return;
    const already=installed();
    byId("installIntro").textContent = already ? "FLYSEA ya está instalada en este dispositivo. Puedes compartir el enlace para instalarla en otro." : "Instala FLYSEA gratis en la pantalla de inicio de tu dispositivo.";
    byId("nativeInstall").hidden=already||!installEvent;
    byId("installIOS").hidden=already||platform!=="ios";
    byId("installAndroid").hidden=already||platform!=="android"||!!installEvent;
    byId("installDesktop").hidden=already||platform!=="desktop"||!!installEvent;
    byId("shareInstall").hidden=!navigator.share;
  }
  if(download&&installDialog){
    const status=byId("installStatus"),field=byId("installLink");
    download.onclick=()=>{status.textContent="";field.hidden=true;renderInstaller();if(!installDialog.open)installDialog.showModal();};
    byId("closeInstall").onclick=()=>installDialog.close();
    byId("nativeInstall").onclick=async()=>{
      if(!installEvent)return;const pending=installEvent;installEvent=null;
      byId("nativeInstall").disabled=true;
      try{await pending.prompt();const choice=await pending.userChoice;
        status.textContent=choice?.outcome==="accepted"?"Instalación solicitada. Revisa el icono en tu dispositivo.":"Instalación cancelada. Puedes intentarlo de nuevo desde el menú del navegador.";
      }catch{status.textContent="No se pudo abrir el instalador. Usa las indicaciones del navegador."}
      finally{byId("nativeInstall").disabled=false;renderInstaller()}
    };
    byId("shareInstall").onclick=async()=>{
      try{await navigator.share({title:"FLYSEA",text:"Instala FLYSEA en tu pantalla de inicio",url});}
      catch(e){if(e.name!=="AbortError")status.textContent="No se pudo compartir. Usa Copiar enlace permanente."}
    };
    byId("copyInstall").onclick=async()=>{
      try{await navigator.clipboard.writeText(url);status.textContent="Enlace copiado."}
      catch{field.hidden=false;field.focus();field.select();status.textContent="Mantén pulsado el enlace y elige Copiar."}
    };
  }

  function installation(host) {
    if (navigator.standalone || matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches) return;
    const help = document.createElement("details");
    help.style.cssText = "margin:14px 0 4px;line-height:1.45;text-align:left";
    help.innerHTML = "<summary>Instalar FLYSEA</summary>";
    function line(text) {
      const p = document.createElement("p");
      p.textContent = text;
      help.append(p);
    }
    if (!/Android/.test(navigator.userAgent))
      line("iPhone · Abre la página en Safari. Toca Compartir → Añadir a pantalla de inicio. Activa «Abrir como app web» si aparece y toca Añadir.");
    if (!ios)
      line("Android · En Chrome, abre ⋮ → Añadir a pantalla de inicio → Instalar. Si solo aparece «Crear acceso directo», elige esa opción.");
    line("Abre FLYSEA desde el icono. Si te solicita acceso, el administrador debe aprobarlo. Las actualizaciones se aplican al volver a abrir la app con conexión.");
    host.append(help);
    window.addEventListener("appinstalled", () => help.remove(), {once:true});
  }

  const actions = document.getElementById("actions");
  if (!actions) {
    // El acceso privado se genera después de comprobar la sesión.
    const observer = new MutationObserver(() => {
      const login = document.getElementById("fsLogin");
      if (login?.querySelector("input[name=nickname]")) {
        observer.disconnect();
        installation(login);
      } else if (!document.documentElement.classList.contains("locked")) observer.disconnect();
    });
    observer.observe(document.body, {childList:true});
    observer.observe(document.documentElement, {attributes:true, attributeFilter:["class"]});
    return;
  }

  const open = document.createElement("button");
  open.type = "button";
  open.textContent = "Compartir FLYSEA";
  actions.after(open);
  const dialog = document.createElement("dialog");
  dialog.setAttribute("aria-labelledby","shareTitle");
  dialog.style.cssText = "width:min(92vw,390px);max-height:88vh;border:0;border-radius:20px;padding:20px;background:var(--fs-surface,#102a36);color:var(--fs-fg,white);text-align:center";
  dialog.innerHTML = `
    <style>
      #flyShare::backdrop{background:#00131db3}
      #flyShare a,#flyShare button{display:block;width:100%;margin:6px 0;padding:12px;border-radius:12px;background:var(--fs-button,#125665);color:inherit;text-decoration:none;font:inherit}
      #flyShare summary{padding:10px 0;cursor:pointer}
      #flyShare img{max-width:100%;height:auto;border-radius:8px}
      #flyShare [hidden]{display:none}
    </style>
    <form method="dialog"><button style="float:right;width:auto;margin:0;padding:8px 12px" aria-label="Cerrar">✕</button></form>
    <h2 id="shareTitle" style="margin:6px 0">Compartir FLYSEA</h2>
    <p style="clear:both">El acceso requiere autorización del administrador.</p>
    <a id="wa" target="_blank" rel="noopener noreferrer">WhatsApp</a>
    <a id="mail">Correo electrónico</a>
    <button id="native" hidden>Menú nativo</button>
    <button id="copyLink">Copiar enlace permanente</button>
    <small role="status"></small>
    <input aria-label="Enlace permanente" readonly hidden>
    <details><summary>Mostrar código QR</summary>
      <img src="./FLYSEA-QR.png" width="256" height="256" alt="Código QR de FLYSEA">
      <a href="./FLYSEA-QR.png" download="FLYSEA-QR.png">Guardar código QR</a>
    </details>`;
  dialog.id = "flyShare";
  document.body.append(dialog);
  installation(dialog);
  const get = selector => dialog.querySelector(selector);
  const body = encodeURIComponent("FLYSEA · Acceso con autorización del administrador.\n" + url);
  get("#wa").href = "https://wa.me/?text=" + body;
  get("#mail").href = "mailto:?subject=FLYSEA&body=" + body;
  const status = get("small");
  const native = get("#native");
  if (navigator.share) {
    native.hidden = false;
    if (apple) native.textContent = "Menú nativo · Elige AirDrop si está disponible";
    native.onclick = async () => {
      try { await navigator.share({title:"FLYSEA", url}); }
      catch (e) {
        if (e.name !== "AbortError") status.textContent = "No se pudo compartir. Prueba a copiar el enlace.";
      }
    };
  }
  const field = get("input");
  field.value = url;
  get("#copyLink").onclick = async () => {
    try {
      await navigator.clipboard.writeText(url);
      status.textContent = "Enlace copiado";
    } catch {
      field.hidden = false;
      field.focus();
      field.select();
      status.textContent = "Mantén pulsado el enlace y selecciona Copiar.";
    }
  };
  open.onclick = () => {
    status.textContent = "";
    field.hidden = true;
    dialog.showModal();
    dialog.scrollTop = 0;
  };
})();

;(function(){const version='2026.12.17.5',key='app-release-seen:'+version;function show(){try{if(localStorage.getItem(key))return}catch{}const notice=document.createElement('dialog');notice.setAttribute('aria-label','Actualización de aplicación');const title=document.createElement('h2');title.textContent='Aplicación actualizada correctamente';const p=document.createElement('p');p.textContent='Versión '+version+' · No necesitas descargar ni instalar archivos.';const b=document.createElement('button');b.type='button';b.textContent='Continuar';b.onclick=()=>{try{localStorage.setItem(key,'1')}catch{}notice.close();notice.remove()};notice.append(title,p,b);document.body.append(notice);if(typeof notice.showModal==='function')notice.showModal();else notice.setAttribute('open','');}if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',show,{once:true});else show()})();

;(function(){const key='icon-test-2026-12-17-7';function show(){try{if(localStorage.getItem(key))return}catch{}const d=document.createElement('dialog');const h=document.createElement('h2');h.textContent='Nuevo icono de FLYSEA · Prueba';const p=document.createElement('p');p.textContent='Prueba de actualización del icono. El diseño original se conserva.';const a=document.createElement('a');a.href='https://marlene-bienestar.onrender.com/FLYSEA.mobileconfig';a.textContent='Descargar icono para iPhone';const info=document.createElement('p');info.textContent='En Safari, acepta la descarga y abre Configuración → Perfil descargado → Instalar. Solo contiene un acceso web eliminable, sin firma. En Android, utiliza Instalar aplicación desde Chrome.';const b=document.createElement('button');b.textContent='Ya lo actualicé';b.onclick=()=>{try{localStorage.setItem(key,'1')}catch{}d.close();d.remove()};d.append(h,p,a,info,b);document.body.append(d);const open=()=>{if(!document.querySelector('dialog[open]'))d.showModal();else setTimeout(open,800)};open()}if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',show,{once:true});else show()})();
