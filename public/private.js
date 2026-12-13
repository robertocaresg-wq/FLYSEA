(async () => {
  const {client,uid}=Account;
  const panel=location.pathname.endsWith('/admin.html');
  const root=document.documentElement;
  const lock=()=>root.classList.add('locked');
  const ownerMail='roberto.caresg@gmail.com';
  function adminLogin(){
    const host=document.querySelector('#fsLogin');
    host.querySelector('h2').textContent='Administración';
    host.querySelector('form').remove();
    host.querySelector('small').remove();
    const status=host.querySelector('p');
    status.textContent='';
    const access=document.createElement('form');
    access.method='post';
    access.innerHTML='<label>Correo de administrador<input type="email" autocomplete="username" name="email" required></label><label>Contraseña de administrador<input type="password" autocomplete="current-password" name="password" required></label><button>Entrar a Administración</button>';
    status.before(access);
    const back=document.createElement('a');
    back.href='./';
    back.style.color='#8cf1db';
    back.textContent='Volver al acceso por correo';
    const recover=document.createElement('button');
    recover.textContent='Crear o recuperar contraseña';
    host.append(recover,back);
    if(location.search.includes('clave=1')){
      status.textContent='Abre esta página en el navegador donde ya tienes sesión. Si no tienes sesión, solicita un enlace de verificación.';
    }
    recover.onclick=async()=>{
      if(access.elements.email.value.trim().toLowerCase()!==ownerMail){status.textContent="Escribe el correo de administrador para solicitar el enlace.";return;}
      recover.disabled=true;
      status.textContent='Solicitando enlace…';
      try{
        const {error}=await client.auth.resetPasswordForEmail(ownerMail,{
          redirectTo:location.origin+'/admin.html?clave=1'
        });
        if(error)throw error;
        status.textContent='Abre el enlace en este navegador y entra en Administración para crear tu contraseña.';
      }catch{
        status.textContent='No se pudo enviar el enlace. Si tienes una sesión abierta, usa ese navegador. De lo contrario, hay que restablecer el envío de correo.';
      }finally{recover.disabled=false}
    };
    access.onsubmit=async event=>{
      event.preventDefault();
      const button=access.querySelector('button');
      button.disabled=true;
      status.textContent='Verificando…';
      try{
        const email=access.elements.email.value.trim().toLowerCase();
        if(email!==ownerMail)throw Error();
        const {error,data}=await client.auth.signInWithPassword({
          email,password:access.elements.password.value
        });
        if(error||!data.session)throw Error();
        location.replace('./admin.html');
      }catch{
        status.textContent='No se pudo verificar tu cuenta. Usa la contraseña de FLYSEA y comprueba la conexión.';
      }finally{
        access.elements.password.value='';
        button.disabled=false;
      }
    };
  }
  function passwordSettings(){
    const box=document.createElement('details');
    box.open=new URLSearchParams(location.search).get('clave')==='1';
    box.style.cssText='margin:16px 0;padding:16px;background:#163b49;color:white;border-radius:16px';
    box.innerHTML='<summary>Crear o cambiar contraseña</summary><form method="post"><p>Elige una contraseña exclusiva de FLYSEA de al menos 12 caracteres.</p><label>Nueva contraseña<input type="password" name="first" autocomplete="new-password" minlength="12" required></label><label>Repetir contraseña<input type="password" name="repeat" autocomplete="new-password" minlength="12" required></label><button>Guardar contraseña</button><p role="status"></p></form>';
    for(const field of box.querySelectorAll('input'))field.style.cssText='display:block;width:100%;box-sizing:border-box;font-size:16px;padding:12px;margin:6px 0 14px;border-radius:10px';
    const form=box.querySelector('form'), status=form.querySelector('[role=status]');
    form.onsubmit=async event=>{
      event.preventDefault();
      const password=form.elements.first.value;
      if(password!==form.elements.repeat.value){
        status.textContent='Las contraseñas no coinciden.';
        return;
      }
      const button=form.querySelector('button');
      button.disabled=true;
      status.textContent='Verificando sesión…';
      try{
        Account.guard();
        const check=await client.rpc('fs_access',{panel:true});
        if(check.error||!check.data?.admin)throw Error();
        Account.guard();
        const {error}=await client.auth.updateUser({password});
        if(error)throw error;
        status.textContent='Contraseña guardada. Ya puedes usarla para entrar a Administración.';
      }catch{
        status.textContent='No se guardó la contraseña. Comprueba la conexión y vuelve a verificar tu sesión.';
      }finally{
        form.reset();
        button.disabled=false;
      }
    };
    document.querySelector('header').after(box);
  }
  function login(message){
    lock();
    document.body.innerHTML='<main id="fsLogin"><img width="72" src="./flysea-icon-v8-192.png" alt=""><h1>FLYSEA</h1><h2>Acceso privado</h2><form><label>Nombre<input name="nickname" autocomplete="name" maxlength="60" required pattern=".*\\S.*"></label><label>Correo electrónico<input type="email" name="mail" autocomplete="email" maxlength="254" required></label><button>Continuar</button></form><p role="status"></p><small>La primera solicitud requiere autorización. Una vez aprobada, vuelve aquí y abre el enlace de tu correo en este navegador. La sesión se mantendrá en este dispositivo. Registramos las solicitudes y la actividad de acceso.</small></main>';
    const form=document.querySelector('#fsLogin form'),status=document.querySelector('#fsLogin p');
    if(panel)return adminLogin();
    const system=matchMedia('(prefers-color-scheme: dark)');
    form.insertAdjacentHTML('beforebegin','<label>Fondo<select id="loginTheme"><option value="auto">Automático</option><option value="dark">Negro</option><option value="light">Blanco</option></select></label>');
    const selector=document.querySelector('#loginTheme');
    selector.value=localStorage.getItem('flysea-appearance')||'auto';
    function apply(){
      const dark=selector.value==='dark'||(selector.value==='auto'&&system.matches);
      root.dataset.loginTheme=dark?'dark':'light';
      root.style.colorScheme=root.dataset.loginTheme;
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content',dark?'#000000':'#ffffff');
    }
    selector.onchange=()=>{
      localStorage.setItem('flysea-appearance',selector.value);
      localStorage.setItem('flysea-login-theme',selector.value);
      apply();
    };
    system.onchange=apply;
    apply();
    const alternate=document.createElement('a');
    alternate.href='./admin.html';
    alternate.style.cssText='display:block;margin:12px 0;color:#8cf1db';
    alternate.textContent='Acceso de administrador';
    function showOption(){
      if(form.mail.value.trim().toLowerCase()===ownerMail)form.after(alternate);
      else alternate.remove();
    }
    form.mail.oninput=showOption;
    showOption();
    status.textContent=message;
    let poll,revision=0;
    const button=form.querySelector('button');
    function stopWaiting(){
      revision++;
      clearTimeout(poll);
      button.textContent='Continuar';
    }
    form.addEventListener('input',stopWaiting);
    function waitForApproval(ticket){
      const generation=revision,until=Date.now()+14*60000;
      status.textContent='Solicitud en revisión. Deja esta pantalla abierta para saber cuándo puedes entrar.';
      button.textContent='Consultar de nuevo';
      async function check(){
        if(generation!==revision||!form.isConnected)return;
        if(Date.now()>until){status.textContent='Pulsa Consultar de nuevo para actualizar el estado.';return}
        if(!document.hidden){
          try{
            const result=await client.rpc('fs_login_ready',{code:ticket}).abortSignal(AbortSignal.timeout(8000));
            if(generation!==revision)return;
            if(result.data===true){
              button.textContent='Recibir enlace de acceso';
              status.textContent='¡Acceso aprobado! Pulsa Recibir enlace de acceso y revisa tu correo.';
              button.focus();
              return;
            }
            if(result.error)throw result.error;
            status.textContent='Solicitud en revisión. Te avisaremos aquí al aprobarse.';
          }catch{if(generation===revision)status.textContent='Reconectando para consultar la aprobación…'}
        }
        poll=setTimeout(check,6000);
      }
      poll=setTimeout(check,5000);
    }
    form.onsubmit=async e=>{
      e.preventDefault();
      stopWaiting();
      const generation=revision;
      button.disabled=true;
      status.textContent='Consultando…';
      try{
        showOption();
        const mail=form.mail.value.trim().toLowerCase();
        const {data,error}=await client.rpc('fs_begin_login',{mail,nickname:form.nickname.value.trim()}).abortSignal(AbortSignal.timeout(10000));
        if(generation!==revision)return;
        if(error)throw error;
        if(!data?.approved){
          if(!data?.ticket)throw Error();
          waitForApproval(data.ticket);
          return;
        }
        status.textContent="Enviando el enlace a tu correo…";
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
        status.textContent=result.error?(result.error.status>=500?'El servicio de correo no pudo enviar el enlace. Inténtalo más tarde.':'No se pudo enviar el enlace. Comprueba el correo o inténtalo más tarde.'):'Revisa tu correo y abre el enlace en este navegador.';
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
        if(panel&&result.data.admin)passwordSettings();
        const scripts=document.querySelectorAll('script[data-private]');
        // Download in parallel after authorization, keep execution in dependency order.
        for(const node of scripts){
          const link=document.createElement('link');
          link.rel=node.dataset.private.includes('.mjs')?'modulepreload':'preload';
          link.as='script';link.href=node.dataset.private;document.head.append(link);
        }
        for(const node of scripts){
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
