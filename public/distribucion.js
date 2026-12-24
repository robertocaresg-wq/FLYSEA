(() => {
  const url = "https://flysea.robertocares.com/";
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
  let chosenPlatform=platform;
  const platforms={ios:'IOS',android:'Android',desktop:'Desktop'};
  function renderInstaller(){
    if(!installDialog?.isConnected)return;
    const already=installed();
    byId("installIntro").textContent = already ? "FLYSEA ya está instalada en este dispositivo. Puedes compartir el enlace para instalarla en otro." : "Instala FLYSEA gratis en la pantalla de inicio de tu dispositivo.";
    byId("nativeInstall").textContent=platform==="android"?"Instalar en Android":"Instalar aplicación";
    byId("nativeInstall").hidden=already||!installEvent||chosenPlatform!==platform||platform==="ios";
    for(const [key,suffix] of Object.entries(platforms)){
      const selected=chosenPlatform===key;
      byId("install"+suffix).hidden=!selected;
      byId("choose"+suffix).setAttribute("aria-pressed",String(selected));
    }
    byId("shareInstall").hidden=!navigator.share;
  }
  if(download&&installDialog){
    const status=byId("installStatus"),field=byId("installLink");
    for(const [key,suffix] of Object.entries(platforms)){
      byId("choose"+suffix).onclick=()=>{chosenPlatform=key;status.textContent="";field.hidden=true;renderInstaller()};
    }
    download.onclick=()=>{chosenPlatform=platform;status.textContent="";field.hidden=true;renderInstaller();if(!installDialog.open)installDialog.showModal();};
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

  if(location.origin==="https://flysea.onrender.com" && !localStorage.getItem("flysea-dismiss-domain")){
    const info=document.createElement("details");
    info.style.cssText="margin:12px 0;padding:12px;border:1px solid #8095a866;border-radius:14px;text-align:left";
    info.innerHTML='<summary>Nueva dirección de FLYSEA</summary><p>Puedes seguir aquí. Al abrir la nueva dirección tendrás que iniciar sesión si aún no lo has hecho. Para recibir avisos allí, revisa los permisos de notificaciones.</p><a target="_blank" rel="noopener noreferrer" style="color:inherit;text-decoration:underline">Abrir flysea.robertocares.com</a><button type="button" style="display:block;margin-top:12px">No volver a mostrar</button>';
    info.querySelector('a').href=url;
    info.querySelector('button').onclick=()=>{info.remove();localStorage.setItem("flysea-dismiss-domain","1")};
    (document.getElementById("fsBirthday")||actions).before(info);
  }
  const open = document.createElement("button");
  open.type = "button";
  open.textContent = "Compartir FLYSEA";
  open.id="shareFlyseaButton";
  open.setAttribute("aria-haspopup","dialog");
  open.setAttribute("aria-controls","flyShare");
  open.insertAdjacentHTML("afterbegin",'<svg aria-hidden="true" width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V3m-5 5 5-5 5 5M6 11H4v10h16V11h-2"/></svg>');
  (document.querySelector("header h1")||actions).after(open);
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
      <img src="./FLYSEA-QR.png?v=dom151" width="256" height="256" alt="Código QR de FLYSEA">
      <a href="./FLYSEA-QR.png?v=dom151" download="FLYSEA-QR.png">Guardar código QR</a>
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


