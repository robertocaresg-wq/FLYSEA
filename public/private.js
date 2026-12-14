(async () => {
  const {client,uid}=Account;
  const returnUrl=new URL(location.href);
  const callback=returnUrl.searchParams.get('code');
  const linkError=returnUrl.searchParams.has('error')||location.hash.includes('error=');
  if(callback||linkError){
    for(const key of ['code','error','error_code','error_description'])returnUrl.searchParams.delete(key);
    returnUrl.hash='';
    history.replaceState(history.state,'',returnUrl);
  }
  const waitKey='flysea-link-wait-v2';
  const verifierKey='flysea-auth-code-verifier';
  // Keep the last successful request intact if a resend fails or a stale link opens.
  async function finishLogin(){
    const previous=localStorage.getItem(verifierKey);
    if(!previous)return false;
    try{
      const {data,error}=await client.auth.exchangeCodeForSession(callback);
      if(error||!data.session)return false;
      localStorage.removeItem(waitKey);
      location.reload();
      return true;
    }finally{
      if(!localStorage.getItem('flysea-auth')&&!localStorage.getItem(verifierKey)){
        localStorage.setItem(verifierKey,previous);
      }
    }
  }
  const loading=document.createElement('main');
  loading.id='fsLogin';
  loading.textContent='Verificando acceso…';
  loading.setAttribute('role','status');
  document.body.append(loading);
  function preload(){
    for(const node of document.querySelectorAll('script[data-private]')){
      const link=document.createElement('link');
      link.rel=node.dataset.private.includes('.mjs')?'modulepreload':'preload';
      link.as='script';link.href=node.dataset.private;document.head.append(link);
    }
  }
  if(uid)preload();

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
    document.body.innerHTML='<main id="fsLogin"><img width="72" src="./flysea-icon-v8-192.png" alt=""><h1>FLYSEA</h1><h2>Acceso privado</h2><form><label>Nombre<input name="nickname" autocomplete="name" maxlength="60" required pattern=".*\\S.*"></label><label>Correo electrónico<input type="email" name="mail" autocomplete="email" maxlength="254" required></label><button>Continuar</button></form><p role="status"></p><small>La primera solicitud requiere autorización. Una vez aprobada, vuelve aquí y abre el enlace de tu correo en este navegador. La sesión se conserva en este navegador. Registramos las solicitudes y la actividad de acceso.</small></main>';
    const form=document.querySelector('#fsLogin form'),status=document.querySelector('#fsLogin p');
    if(panel){
      adminLogin();
      if(message)status.textContent=message;
      return;
    }
    // A tab can return from the background after sign-in in another tab.
    async function resume(){
      if(!form.isConnected)return false;
      const {data,error}=await client.auth.getSession();
      if(error)throw error;
      if(!data.session)return false;
      location.replace('./');
      return true;
    }
    function onReturn(){
      if(!document.hidden)resume().catch(()=>{
        status.textContent='No pudimos comprobar la sesión. Revisa la conexión y vuelve a abrir FLYSEA.';
      });
    }
    document.addEventListener('visibilitychange',onReturn);
    addEventListener('pageshow',e=>{if(e.persisted)onReturn()});
    addEventListener('online',onReturn);
    const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||(/Macintosh/.test(navigator.userAgent)&&navigator.maxTouchPoints>1);
    if(ios){
      const help=document.createElement('div');
      help.style.cssText='font-size:15px;margin:12px 0';
      help.textContent='¿Ya ingresaste? Abre FLYSEA donde iniciaste sesión. Chrome, Safari y el icono de inicio pueden guardar sesiones distintas.';
      if(!/CriOS/.test(navigator.userAgent)){
        const chrome=document.createElement('a');
        chrome.href='googlechromes://flysea.onrender.com/';
        chrome.textContent='Abrir FLYSEA en Chrome';
        chrome.style.cssText='display:block;margin:10px 0;color:inherit;font-weight:600';
        help.append(chrome);
      }
      form.before(help);
    }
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
    let countdown;
    function coolingDown(){
      clearTimeout(countdown);
      const seconds=Math.ceil((Number(localStorage.getItem(waitKey)||0)-Date.now())/1000);
      if(seconds>0&&seconds<=600){
        button.disabled=true;
        button.textContent='Volver a intentar en '+seconds+' s';
        countdown=setTimeout(coolingDown,1000);
        return true;
      }
      button.disabled=false;
      if(button.textContent.startsWith('Volver a intentar'))button.textContent='Continuar';
      return false;
    }
    if(coolingDown()&&!message)status.textContent='Revisa el último correo. Abre el enlace en este mismo navegador.';
    function stopWaiting(){
      revision++;
      clearTimeout(poll);
      if(!button.disabled)button.textContent='Continuar';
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
      if(button.disabled||coolingDown())return;
      stopWaiting();
      const generation=revision;
      button.disabled=true;
      status.textContent='Consultando…';
      try{
        if(await resume())return;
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
        if(await resume()||generation!==revision)return;
        status.textContent="Enviando el enlace a tu correo…";
        if(coolingDown())return;
        button.disabled=true;
        const previous=localStorage.getItem(verifierKey);
        localStorage.setItem(waitKey,String(Date.now()+61000));
        const result=await client.auth.signInWithOtp({email:mail,options:{
          emailRedirectTo:location.origin+'/',shouldCreateUser:mail!=='roberto.caresg@gmail.com'
        }});
        if(result.error){
          // A rejected resend must not invalidate the previous link in this browser.
          if(previous&&!localStorage.getItem('flysea-auth'))localStorage.setItem(verifierKey,previous);
          if(result.error.status===429){
            const delay=result.error.message?.match(/after (\d+) seconds?/i);
            const quota=!delay && (result.error.code==='over_email_send_rate_limit'||/email rate limit/i.test(result.error.message));
            const seconds=delay?Math.min(600,Number(delay[1])+1):61;
            localStorage.setItem(waitKey,String(Date.now()+seconds*1000));
            status.textContent=quota?'El servicio alcanzó el límite de correos. El contador solo indica cuándo puedes volver a intentar. Si recibiste un enlace, usa el más reciente.':'Aún es pronto para reenviar. Si recibiste un correo, abre el enlace más reciente aquí.';
            return;
          }
        }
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
        status.textContent=result.error?(result.error.status>=500?'El servicio de correo no pudo enviar el enlace. Inténtalo más tarde.':'No se pudo enviar el enlace. Comprueba el correo o inténtalo más tarde.'):'Revisa tu correo y abre el enlace más reciente aquí. Si el correo usa otro navegador, mantén pulsado el enlace, cópialo y pégalo en la barra de direcciones de esta pestaña. No lo compartas.';
      }catch{status.textContent='No se pudo consultar el acceso. Revisa tu conexión.'}
      finally{coolingDown()}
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
      if(!session){
        if(callback&&!started&&await finishLogin())return;
        return login(callback||linkError?'No se pudo verificar este enlace. Si ya lo abriste, pide uno nuevo solo una vez. Copia el enlace del nuevo correo sin abrirlo y pégalo en la barra de direcciones del navegador donde lo pediste.':'');
      }
      localStorage.removeItem(waitKey);
      if(session.user.id!==uid)return location.reload();
      const checkAccess=()=>client.rpc('fs_access',{panel}).abortSignal(AbortSignal.timeout(16000));
      let result=await checkAccess();
      if(result.status===401&&result.error?.code==='PGRST301'){
        const renewed=await client.auth.refreshSession();
        if(renewed.error||!renewed.data.session)throw Error();
        Account.guard();
        result=await checkAccess();
      }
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
        loading.remove();
        for(const node of scripts){
          const script=document.createElement('script');
          script.src=node.dataset.private;
          if(script.src.includes('revision.mjs'))script.type='module';
          await new Promise((ok,fail)=>{
            script.onload=ok;script.onerror=fail;document.body.append(script);
          });
        }
        if('serviceWorker' in navigator){
          setTimeout(()=>navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>{}),1500);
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
