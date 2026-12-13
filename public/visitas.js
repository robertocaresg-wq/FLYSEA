(()=>{
 const client=Account.client;
 if(!client)return;
 const page=({"/mar.html":"Mar","/mosca.html":"Mosca","/perfil.html":"Perfil"})[location.pathname]||"Inicio";
 const ua=navigator.userAgent;
 const device=/iPhone/.test(ua)?"iPhone":/Android/.test(ua)?"Android":/iPad/.test(ua)||(/Macintosh/.test(ua)&&navigator.maxTouchPoints>1)?"iPad":"Computador";
 const key="fs-metrics", allowed=()=>localStorage.getItem(key)==="yes";
 function send(event_type,area=page){
   const secret=localStorage.getItem("fs-visitor");
   if(!secret||(!allowed()&&event_type!=="forget"))return;
   return client.rpc("fs_visit",{secret,area,device_name:device,event_type}).then(r=>r);
 }
 const box=document.createElement("details");
 box.style.cssText="position:relative;z-index:3;margin:12px auto;padding:14px;max-width:560px;background:#eef5f5;color:#102a36;border-radius:14px;font:15px/1.5 system-ui";
 box.innerHTML='<summary>Privacidad · Estadísticas opcionales</summary><p>Con tu permiso, FLYSEA guarda en Supabase un identificador aleatorio, dispositivo, secciones y horas de actividad durante 90 días para medir el uso. Sin nombre, ubicación ni capturas. El administrador consulta resultados agrupados. Puedes retirar el permiso y borrar las visitas de este navegador aquí.</p><button>Permitir</button> <button>Rechazar y borrar visitas</button><p role="status"></p>';
 document.body.append(box);
 const [yes,no]=box.querySelectorAll("button"),status=box.lastChild;
 function show(){status.textContent=allowed()?"Estadísticas activadas":"Estadísticas desactivadas"}
 show();
 yes.onclick=()=>{
   if(!allowed()){
     localStorage.setItem("fs-visitor",localStorage.getItem("fs-visitor")||crypto.randomUUID());
     localStorage.setItem(key,"yes");send("view");
   }
   show();
 };
 no.onclick=async()=>{
   localStorage.setItem(key,"no");show();
   const result=await send("forget");
   if(result?.error)status.textContent+=" · Borrado pendiente. Reintenta con conexión.";
   else localStorage.removeItem("fs-visitor");
 };
 if(!document.hidden)send("view");
 setInterval(()=>{if(!document.hidden)send("pulse")},60000);
 document.addEventListener("visibilitychange",()=>{if(!document.hidden)send("pulse")});
 for(const [id,area] of Object.entries({gps:"GPS",start:"Recorrido",entry:"Capturas",saveLicense:"Licencias"})){
   document.getElementById(id)?.addEventListener(id==="entry"?"submit":"click",()=>send("view",area));
 }
})();
