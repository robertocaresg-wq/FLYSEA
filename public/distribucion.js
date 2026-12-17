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

;(function(){const version='icon-2026-12-17-4',app="FLYSEA",storage='app-icon-confirmed:'+app+':'+version;function start(){if(document.getElementById('iconUpdateNotice'))return;let seen=false;try{seen=localStorage.getItem(storage)==='yes'}catch{}if(seen)return;const box=document.createElement('aside');box.id='iconUpdateNotice';box.setAttribute('aria-label','Actualización del icono');box.style.cssText='position:fixed;bottom:calc(80px + env(safe-area-inset-bottom,0px));left:12px;right:12px;max-width:420px;margin:auto;z-index:1000;padding:12px;border:1px solid #82968c;border-radius:14px;background:Canvas;color:CanvasText;box-shadow:0 4px 18px #0002;font:14px system-ui';box.innerHTML='<strong>Actualización de '+app+'</strong><p style="margin:5px 0;color:inherit">Actualiza el acceso directo de tu aplicación.</p><button type="button" data-icon-update>Actualizar icono</button> <button type="button" data-icon-done>Ya lo actualicé</button><div data-icon-guide hidden style="margin-top:8px"></div>';const guide=box.querySelector('[data-icon-guide]');box.querySelector('[data-icon-update]').onclick=()=>{guide.hidden=false;guide.textContent=/iPhone|iPad|iPod/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1?'Abre el enlace en Safari. Pulsa Compartir → Añadir a pantalla de inicio. Comprueba el nuevo acceso antes de retirar el anterior.':'Abre el enlace en Chrome y elige Instalar aplicación o Añadir a pantalla principal.';const a=document.createElement('a');a.href=location.origin+'/';a.target='_blank';a.rel='noopener';a.textContent=' Abrir enlace de instalación';a.style.color='inherit';guide.append(a);if(/iPhone|iPad|iPod/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1){const dl=document.createElement('a');dl.href=location.origin+'/FLYSEA.mobileconfig';dl.textContent='Descargar icono para iPhone';dl.style.cssText='display:block;margin:10px 0;padding:12px;border:1px solid currentColor;border-radius:8px;color:inherit';guide.append(dl);const p=document.createElement('p');p.textContent='Desde Safari, acepta la descarga y abre Configuración → Perfil descargado → Instalar. El perfil no está firmado y solo contiene un acceso web eliminable de FLYSEA. No borres el acceso anterior hasta probar el nuevo.';guide.append(p)}const url=location.origin+'/';const input=document.createElement('input');input.readOnly=true;input.value=url;input.style.cssText='width:100%;margin-top:8px;font-size:16px';input.onclick=()=>input.select();guide.append(input);const copy=document.createElement('button');copy.type='button';copy.textContent='Copiar enlace para Safari';copy.onclick=async()=>{try{await navigator.clipboard.writeText(url);copy.textContent='Copiado. Pega en Safari'}catch{input.focus();input.select();copy.textContent='Mantén pulsado el enlace y copia'}};guide.append(copy);if(navigator.share){const share=document.createElement('button');share.type='button';share.textContent='Compartir enlace';share.onclick=()=>navigator.share({title:app,url}).catch(()=>{});guide.append(share);}};box.querySelector('[data-icon-done]').onclick=()=>{try{localStorage.setItem(storage,'yes')}catch{}box.remove()};document.body.append(box)}if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start()})();
