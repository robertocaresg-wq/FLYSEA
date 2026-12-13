(async () => {
  const {client,uid}=Account;
  const panel=location.pathname.endsWith('/admin.html');
  const root=document.documentElement;
  const lock=()=>root.classList.add('locked');
  function login(message){
    lock();
    document.body.innerHTML='<main id="fsLogin"><img width="72" src="./flysea-icon-v8-192.png" alt=""><h1>FLYSEA</h1><h2>Acceso privado</h2><form><label>Nombre<input name="nickname" autocomplete="name" maxlength="60" required pattern=".*\\S.*"></label><label>Correo electrónico<input type="email" name="mail" autocomplete="email" maxlength="254" required></label><button>Continuar</button></form><p role="status"></p><small>La primera solicitud requiere autorización. Una vez aprobada, vuelve aquí y abre el enlace de tu correo en este navegador. La sesión se mantendrá en este dispositivo. Registramos las solicitudes y la actividad de acceso.</small></main>';
    const form=document.querySelector('#fsLogin form'),status=document.querySelector('#fsLogin p');
    status.textContent=message;
    form.onsubmit=async e=>{
      e.preventDefault();
      const button=form.querySelector('button');
      button.disabled=true;
      status.textContent='Consultando…';
      try{
        const mail=form.mail.value.trim().toLowerCase();
        const {data,error}=await client.rpc('fs_request',{mail,nickname:form.nickname.value.trim()});
        if(error)throw error;
        if(!data){
          status.textContent='Sin acceso autorizado. Las solicitudes nuevas quedan pendientes de revisión.';
          return;
        }
        const result=await client.auth.signInWithOtp({email:mail,options:{
          emailRedirectTo:location.origin+'/',shouldCreateUser:mail!=='roberto.caresg@gmail.com'
        }});
        if(!result.error&&mail==='roberto.caresg@gmail.com'&&!document.querySelector('#adminOTP')){
          const fallback=document.createElement('details');
          fallback.id='adminOTP';
          fallback.innerHTML='<summary>¿Recibiste un código de administrador?</summary><input aria-label="Código de administrador" autocomplete="one-time-code" inputmode="numeric"><button>Verificar</button>';
          status.after(fallback);
          fallback.querySelector('button').onclick=async()=>{
            const token=fallback.querySelector('input').value.trim();
            const verified=await client.auth.verifyOtp({email:mail,token,type:'email'});
            if(verified.error)status.textContent='Código no válido o vencido.';
            else location.replace('./perfil.html');
          };
        }
        status.textContent=result.error?'No se pudo enviar el enlace. Comprueba el correo o inténtalo más tarde.':'Revisa tu correo y abre el enlace en este navegador.';
      }catch{status.textContent='No se pudo consultar el acceso. Revisa tu conexión.'}
      finally{button.disabled=false}
    };
  }
  let checking=false,started=false,failed=false;
  async function verify(){
    if(checking||failed)return;
    checking=true;
    try{
      const {data:{session},error}=await client.auth.getSession();
      if(error)throw error;
      if(!session&&started)return location.replace('./');
      if(!session)return login(location.search.includes('error')?'Enlace vencido o inválido.':'');
      if(session.user.id!==uid)return location.reload();
      const result=await client.rpc('fs_access',{panel}).abortSignal(AbortSignal.timeout(16000));
      if(result.error)throw result.error;
      if(!result.data){
        lock();
        if(panel)return location.replace('./perfil.html');
        await client.auth.signOut({scope:'local'});
        return login('Acceso no autorizado.');
      }
      if(!started){
        started=true;
        window.member=result.data;
        for(const node of document.querySelectorAll('script[data-private]')){
          const script=document.createElement('script');
          script.src=node.dataset.private;
          if(script.src.includes('revision.mjs'))script.type='module';
          await new Promise((ok,fail)=>{
            script.onload=ok;script.onerror=fail;document.body.append(script);
          });
        }
        setInterval(()=>{if(!document.hidden)verify()},40000);
        document.addEventListener('visibilitychange',()=>document.hidden?lock():verify());
        addEventListener('pagehide',lock);
        addEventListener('pageshow',e=>{if(e.persisted)verify()});
      }
      if(!document.hidden){
        root.classList.remove('locked');
        window.dispatchEvent(new Event('resize'));
      }
    }catch{
      lock();
      failed=true;
      document.body.innerHTML='<main id="fsLogin"><p>No se pudo verificar la sesión. Necesitas conexión para continuar.</p><button>Reintentar</button></main>';
      document.querySelector('#fsLogin button').onclick=()=>location.reload();
    }finally{checking=false}
  }
  await verify();
})();
