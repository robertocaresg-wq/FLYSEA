// Dismiss transient windows by a tap outside, without triggering the element behind.
(() => {
  if(window.flyseaOutsideDismiss)return;
  window.flyseaOutsideDismiss=true;
  let pressed=null;
  const visible=node=>!!node&&node.isConnected&&!node.hidden&&node.getClientRects().length>0&&getComputedStyle(node).visibility!=="hidden";
  const outsideRect=(node,e)=>{const r=node.getBoundingClientRect();return e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom};
  function activeModal(target){
    const direct=target instanceof Element?target.closest("dialog[open]"):null;
    if(direct)return direct;
    try{const dialogs=document.querySelectorAll("dialog:modal");return dialogs[dialogs.length-1]||null}catch{const dialogs=document.querySelectorAll("dialog[open]");return dialogs[dialogs.length-1]||null}
  }
  function hasUnsaved(dialog){
    if(dialog.matches("[data-flysea-no-dismiss],[aria-busy=true]"))return true;
    for(const form of dialog.querySelectorAll("form:not([method=dialog])")){
      if(form.matches("[data-flysea-no-dismiss],[aria-busy=true]"))return true;
      for(const input of form.querySelectorAll("input:not([readonly]):not([type=hidden]):not([type=search]), textarea:not([readonly]), select")){
        if(input.disabled)continue;
        if(input.type==="file"&&input.files?.length)return true;
        if(input.type==="checkbox"||input.type==="radio"){if(input.checked!==input.defaultChecked)return true}
        else if(input.tagName==="SELECT"){if([...input.options].some(o=>o.selected!==o.defaultSelected)&&[...input.options].some(o=>o.defaultSelected))return true}
        else if(input.value!==input.defaultValue)return true;
      }
    }
    return false;
  }
  function dismissDialog(dialog){
    if(hasUnsaved(dialog))return;
    if(typeof dialog.requestClose==="function")dialog.requestClose("dismiss");
    else if(dialog.dispatchEvent(new Event("cancel",{cancelable:true})))dialog.close("dismiss");
  }
  function candidate(e){
    const target=e.target;
    if(!(target instanceof Element))return null;
    const dialog=activeModal(target);
    if(dialog){
      if(dialog.open&&visible(dialog)&&outsideRect(dialog,e))return {node:dialog,close:()=>dismissDialog(dialog)};
      return null;
    }
    if(document.querySelector("[data-side-menu]"))return null; // The forecast drawer already manages its backdrop.
    for(const [id,triggerId] of [["threadMenu","threadOptions"],["attachMenu","attachToggle"],["emojiPicker","emojiToggle"]]){
      const node=document.getElementById(id),trigger=document.getElementById(triggerId);
      if(!visible(node))continue;
      if(node.contains(target)||trigger?.contains(target))return null;
      return {node,close:()=>trigger?.click()};
    }
    for(const id of ["versionNotice","releaseNotice","profileReleaseNotice"]){
      const node=document.getElementById(id);
      if(!visible(node))continue;
      if(node.contains(target))return null;
      const button=id==="versionNotice"?[...node.querySelectorAll("button")].find(b=>b.textContent.trim()==="Luego"):node.querySelector("button");
      if(button)return {node,close:()=>button.click()};
    }
    return null;
  }
  document.addEventListener("pointerdown",e=>{
    if(!e.isPrimary||e.button!==0){pressed=null;return}
    pressed={node:candidate(e)?.node||null,x:e.clientX,y:e.clientY};
  },true);
  document.addEventListener("pointercancel",()=>{pressed=null},true);
  document.addEventListener("click",e=>{
    if(!e.isTrusted||e.detail===0)return; // Keyboard and programmatic clicks retain their usual behavior.
    const start=pressed;pressed=null;
    const next=candidate(e);
    if(!next||start&&(start.node!==next.node||Math.hypot(e.clientX-start.x,e.clientY-start.y)>16))return;
    e.preventDefault();e.stopImmediatePropagation();
    next.close();
  },true);
})();

(async () => {
  const {client,uid}=Account;
  async function birthRequest(params={}){
    Account.guard();
    const {data,error}=await client.rpc('flysea_birth_date',params).abortSignal(AbortSignal.timeout(12000));
    Account.guard();
    if(error||!data?.today)throw Error();
    return data;
  }
  function birthForm(host,state,done){
    const f=document.createElement('form');
    f.innerHTML=`<p>Ingresa tu fecha de nacimiento completa. El año es privado. Para el saludo usamos solo el día y el mes.</p>
    <div style="display:grid;grid-template-columns:1fr 1fr 1.4fr;gap:8px">
    <label>Día<input name="dd" placeholder="DD" autocomplete="bday-day" maxlength="2"></label>
    <label>Mes<input name="mm" placeholder="MM" autocomplete="bday-month" maxlength="2"></label>
    <label>Año<input name="yyyy" placeholder="AAAA" autocomplete="bday-year" maxlength="4"></label></div>
    <label style="display:flex;align-items:center;gap:10px;margin:14px 0"><input type="checkbox" name="greeting" style="width:20px;height:20px;margin:0;flex:none">Recibir saludo de cumpleaños por correo</label>
    <div role="status" aria-live="polite"></div><button type="submit">${done?'Guardar y continuar':'Guardar cambios'}</button>`;
    const {dd,mm,yyyy,greeting}=f.elements;
    for(const field of [dd,mm,yyyy]){
      field.required=true;field.inputMode='numeric';field.pattern=field===yyyy?'[0-9]{4}':'[0-9]{1,2}';
      field.style.cssText='width:100%;min-width:0;box-sizing:border-box;padding:10px 3px;font-size:16px;text-align:center;border-radius:9px;background:white;color:#102a36';
    }
    const [y,m,d]=(state.dob||'-'+(state.md||'-')).split('-');
    yyyy.value=y;mm.value=m;dd.value=d;greeting.checked=state.send;
    const msg=f.querySelector('[role=status]'),btn=f.querySelector('button');
    f.onsubmit=async e=>{
      e.preventDefault();if(btn.disabled)return;
      const dob=[yyyy.value,mm.value.padStart(2,'0'),dd.value.padStart(2,'0')].join('-');
      const date=new Date(dob+'T00:00:00Z');
      if(!Number(yyyy.value)||!Number.isFinite(+date)||date.toISOString().slice(0,10)!==dob||dob>state.today){
        msg.textContent='Revisa el día, el mes y el año. La fecha debe existir y no puede ser futura.';return;
      }
      btn.disabled=true;msg.textContent='Guardando…';
      try{
        const saved=await birthRequest({dob,send_greeting:greeting.checked});
        if(saved.dob!==dob)throw Error();
        msg.textContent='Fecha guardada.';
        if(done)done(saved);
      }catch{msg.textContent='No se pudo guardar. Revisa tu conexión y vuelve a intentarlo.'}
      finally{btn.disabled=false}
    };
    host.append(f);
  }
  async function completeBirthday(){
    let state=await birthRequest();
    if(!state.dob){
      loading.innerHTML='<h1>FLYSEA</h1><h2>Fecha de nacimiento</h2><small>Dato obligatorio para completar tu perfil</small>';
      state=await new Promise(resolve=>birthForm(loading,state,resolve));
      loading.textContent='Abriendo FLYSEA…';
    }
    const section=document.getElementById('fsBirthday');
    if(section){
      section.innerHTML='<summary>Fecha de nacimiento · Obligatoria</summary>';
      birthForm(section,state);section.hidden=false;
    }
  }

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
  function moveToNewHome(session){
    if(session || uid || location.origin!=='https://flysea.onrender.com' ||
       !['/','/index.html'].includes(location.pathname) || location.search || location.hash ||
       navigator.onLine===false || callback || linkError) return false;
    try {
      return ![waitKey,verifierKey,'flysea-pending-device','flysea-auth'].some(k=>localStorage.getItem(k));
    }catch{return false}
  }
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
      if(node.dataset.private.includes("visitas.js"))continue;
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
    access.innerHTML='<label>Correo de administrador<input type="email" autocomplete="username" name="email" required></label><label><span>PIN de administrador (4 dígitos)</span><input type="password" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" autocomplete="current-password" name="password" required></label><button>Entrar a Administración</button>';
    status.before(access);
    const back=document.createElement('a');
    back.href='./';
    back.style.color='#8cf1db';
    back.textContent='Volver al acceso por correo';
    const recover=document.createElement('button');
    recover.textContent='Crear o recuperar PIN por correo';
    const old=document.createElement('button');
    old.type='button';
    let legacy=false;
    old.textContent='Usar contraseña anterior';
    access.after(old);
    old.onclick=()=>{
      legacy=!legacy;
      const field=access.elements.password;
      field.value='';
      field.inputMode=legacy?'text':'numeric';
      if(legacy){field.removeAttribute('pattern');field.removeAttribute('maxlength');}
      else {field.pattern='[0-9]{4}';field.maxLength=4;}
      access.querySelector('span').textContent=legacy?'Contraseña anterior':'PIN de administrador (4 dígitos)';
      old.textContent=legacy?'Volver al PIN':'Usar contraseña anterior';
      status.textContent='';
      field.focus();
    };
    host.append(recover,back);
    if(location.search.includes('clave=1')){
      status.textContent='Abre esta página en el navegador donde ya tienes sesión. Si no tienes sesión, solicita un enlace de verificación.';
    }
    recover.onclick=async()=>{
      if(access.elements.email.value.trim().toLowerCase()!==ownerMail){status.textContent="Para crear tu PIN, abre Administración en el dispositivo donde ya tienes sesión.";return;}
      recover.disabled=true;
      status.textContent='Solicitando enlace…';
      try{
        const {error}=await client.auth.resetPasswordForEmail(ownerMail,{
          redirectTo:location.origin+'/admin.html?clave=1'
        });
        if(error)throw error;
        status.textContent='Abre el enlace en este navegador y entra en Administración para crear tu PIN de cuatro dígitos.';
      }catch(error){
        status.textContent=error?.status===429||error?.code==='over_email_send_rate_limit'
          ? 'Límite temporal de correos. Si ya abriste el enlace, vuelve a ese navegador y busca Crear o cambiar PIN en Administración. Si no tienes sesión, espera antes de solicitar otro enlace.'
          : 'No se pudo enviar el enlace. Comprueba la conexión. Si ya entraste, abre Administración en ese navegador y elige Crear o cambiar PIN.';
      }finally{recover.disabled=false}
    };
    access.onsubmit=async event=>{
      event.preventDefault();
      const button=access.querySelector('button');
      button.disabled=true;
      status.textContent='Verificando…';
      try{
        const email=access.elements.email.value.trim().toLowerCase();
        if(legacy&&email!==ownerMail){status.textContent='Comprueba el correo de administrador.';return;}
        if(!legacy){
          const {data,error}=await client.functions.invoke(email===ownerMail?'flysea-admin-pin':'flysea-personal-pin',{body:{action:'enter',email,pin:access.elements.password.value}});
          if(error){
            const code=error.context?.status;
            status.textContent=code===429?'Límite de intentos. Espera una hora o recupera tu PIN por correo.':code===401?'PIN incorrecto o aún sin crear. Si es tu primera vez, elige Crear o recuperar PIN por correo.':'No se pudo conectar al servicio de PIN. Vuelve a intentarlo.';
            return;
          }
          const session=await client.auth.setSession(data);
          if(session.error||!session.data.session)throw Error();
          location.replace('./admin.html');
          return;
        }
        const {error,data}=await client.auth.signInWithPassword({
          email,password:access.elements.password.value
        });
        if(error||!data.session)throw Error();
        location.replace('./admin.html?clave=1');
      }catch{
        status.textContent='No se pudo iniciar sesión. Prueba la recuperación por correo.';
      }finally{
        access.elements.password.value='';
        button.disabled=false;
      }
    };
  }
  function passwordSettings(personal=false){
    const box=document.createElement('details');
    box.open=new URLSearchParams(location.search).get('clave')==='1';
    box.style.cssText='margin:16px 0;padding:16px;background:#163b49;color:white;border-radius:16px';
    box.innerHTML='<summary>Crear o cambiar PIN</summary><form method="post"><p>Elige 4 dígitos. El PIN sustituye la contraseña anterior. Tras cinco fallos se bloquea una hora.</p><label>Nuevo PIN<input type="password" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" name="first" autocomplete="new-password" required></label><label>Repite el PIN<input type="password" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" name="repeat" autocomplete="new-password" required></label><button>Guardar PIN</button><p role="status"></p></form>';
    if(personal)box.querySelector('p').textContent='Elige cuatro dígitos para entrar a Administración. Tus sesiones seguirán abiertas. Después de cinco intentos fallidos, el ingreso por PIN se pausa una hora.';
    for(const field of box.querySelectorAll('input'))field.style.cssText='display:block;width:100%;box-sizing:border-box;font-size:16px;padding:12px;margin:6px 0 14px;border-radius:10px';
    const form=box.querySelector('form'), status=form.querySelector('[role=status]');
    form.onsubmit=async event=>{
      event.preventDefault();
      const password=form.elements.first.value;
      if(password!==form.elements.repeat.value){
        status.textContent='Los PIN no coinciden.';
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
        if(personal){
          const result=await client.rpc('fs_my_pin',{new_pin:password});
          if(result.error||result.data!=='saved')throw Error();
          status.textContent='PIN guardado. Puedes seguir usando FLYSEA con tu sesión actual.';
          return;
        }
        const {error}=await client.functions.invoke('flysea-admin-pin',{body:{action:'setup',email:ownerMail,pin:password}});
        if(error)throw error;
        status.textContent='PIN guardado. Ingresa con tu correo y PIN de cuatro dígitos.';
      }catch{
        status.textContent='No se guardó el PIN. Comprueba la conexión y vuelve a verificar tu sesión.';
      }finally{
        form.reset();
        button.disabled=false;
      }
    };
    document.querySelector('header').after(box);
  }
  function login(message){
    lock();
    document.body.innerHTML='<main id="fsLogin"><img width="72" src="./flysea-icon-v8-192.png" alt=""><h1>FLYSEA</h1><h2>Acceso privado</h2><form><label>Nombre<input name="nickname" autocomplete="name" maxlength="60" required pattern=".*\\S.*"></label><label>Correo electrónico<input type="email" name="mail" autocomplete="email" maxlength="254" required></label><button>Solicitar acceso</button></form><p role="status"></p><small>El administrador autoriza cada navegador. No se enviarán correos. Tu sesión quedará guardada aquí. Registramos las solicitudes y la actividad de acceso.</small></main>';
    const form=document.querySelector('#fsLogin form'),status=document.querySelector('#fsLogin p');
    const appLink=document.createElement('a');
    appLink.href='./instalar.html';
    appLink.innerHTML='<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/></svg>';appLink.title='Instalar FLYSEA';appLink.setAttribute('aria-label','Instalar FLYSEA');
    appLink.style.cssText='display:flex;justify-content:center;align-items:center;min-height:44px;border:1px solid currentColor;border-radius:12px;color:inherit;font-weight:650;text-decoration:none;margin:10px 0';
    if(!navigator.standalone&&!matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches){appLink.style.width='44px';appLink.style.float='right';document.querySelector('#fsLogin').prepend(appLink);}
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
    alternate.href='./admin.html?ingreso=pin';
    alternate.style.cssText='display:block;margin:12px 0;color:#8cf1db';
    alternate.textContent='Entrar con PIN · Administración';
    alternate.style.cssText=appLink.style.cssText;alternate.style.width='100%';alternate.style.float='none';
    form.before(alternate);
    status.textContent=message;
    const button=form.querySelector('button');
    const pendingKey='flysea-pending-device';
    const device=/iPhone/.test(navigator.userAgent)?'iPhone':/Android/.test(navigator.userAgent)?'Android':ios?'iPad':'Computador';
    let timer,busy=false;
    const cancel=document.createElement('button');
    cancel.type='button';
    cancel.hidden=true;
    cancel.textContent='Cancelar solicitud';
    cancel.style.cssText='background:transparent;color:inherit;border:1px solid currentColor';
    status.after(cancel);
    cancel.onclick=async()=>{
      const pending=localStorage.getItem(pendingKey);
      if(!pending||busy||!confirm('¿Cancelar la solicitud de este navegador?'))return;
      busy=true;button.disabled=true;
      clearTimeout(timer);
      try{
        const {proof_key}=JSON.parse(pending);
        const {error}=await client.rpc('fs_cancel_request',{proof_key}).abortSignal(AbortSignal.timeout(10000));
        if(error)throw error;
        restoreForm('Puedes corregir tus datos o volver a solicitar acceso.');
      }catch{status.textContent='Revisa la conexión y vuelve a intentar la cancelación.'}
      finally{busy=false;button.disabled=false}
    };
    function restoreForm(text){
      clearTimeout(timer);
      cancel.hidden=true;
      localStorage.removeItem(pendingKey);
      status.textContent=text;
      button.textContent='Solicitar acceso';
      form.nickname.readOnly=form.mail.readOnly=false;
    }
    async function requestDevice(create=false){
      if(busy||!form.isConnected)return;
      clearTimeout(timer);
      busy=true;
      button.disabled=true;
      let pending=localStorage.getItem(pendingKey);
      try{
        if(await resume())return;
        if(create&&!pending){
          const mail=form.mail.value.trim().toLowerCase();
          if(mail===ownerMail)return location.assign('./admin.html?ingreso=pin');
          if(!form.nickname.value.trim()){status.textContent='Escribe tu nombre.';return}
          const bytes=crypto.getRandomValues(new Uint8Array(32));
          const proof_key=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
          pending=JSON.stringify({mail,nick:form.nickname.value.trim(),proof_key});
          localStorage.setItem(pendingKey,pending);
        }
        if(!pending)return;
        cancel.hidden=false;
        const saved=JSON.parse(pending);
        form.mail.value=saved.mail;form.nickname.value=saved.nick;
        form.nickname.readOnly=form.mail.readOnly=true;
        const args={proof_key:saved.proof_key};
        if(create)Object.assign(args,{mail:saved.mail,nick:saved.nick,device});
        const {data,error}=await client.rpc('fs_device_request',args).abortSignal(AbortSignal.timeout(12000));
        if(error||!data)throw Error();
        if(data.state==='Aprobado'){
          status.textContent='Dispositivo aprobado. Iniciando sesión…';
          const result=await client.functions.invoke('device-access',{body:{proof_key:saved.proof_key}});
          if(result.error||!result.data?.access_token)throw Error();
          const auth=await client.auth.setSession(result.data);
          if(auth.error||!auth.data.session)throw Error();
          localStorage.removeItem(pendingKey);
          return location.replace('./');
        }
        if(data.state==='Pendiente'||data.state==='En proceso'){
          button.textContent='Consultar estado';
          status.textContent=data.state==='Pendiente'
            ?'Solicitud en revisión · '+data.ref+' · Confirma esta referencia con el administrador. La aplicación se abrirá al aprobarse. Puedes volver aquí desde este navegador.'
            :'Comprobando la sesión…';
          timer=setTimeout(()=>{if(!document.hidden)requestDevice()},6000);
          return;
        }
        if(data.state==='Conectado'&&await resume())return;
        restoreForm(({Rechazado:'Solicitud rechazada. Consulta al administrador.',Revocado:'Acceso revocado. Consulta al administrador.',Espera:'Demasiadas solicitudes. Espera diez minutos.'})[data.state]||'La solicitud caducó. Puedes pedir acceso de nuevo.');
      }catch{
        status.textContent='No se pudo comprobar la solicitud. Revisa la conexión y pulsa Consultar estado.';
        button.textContent='Consultar estado';
      }finally{
        busy=false;
        button.disabled=false;
      }
    }
    form.onsubmit=e=>{e.preventDefault();requestDevice(!localStorage.getItem(pendingKey))};
    function recheck(){
      if(!document.hidden&&localStorage.getItem(pendingKey))requestDevice();
    }
    document.addEventListener('visibilitychange',recheck);
    addEventListener('online',recheck);
    recheck();
  }
  let checking=false,started=false,failed=false;
  async function verify(){
    if(checking||failed)return;
    checking=true;
    try{
      const {data:{session},error}=await client.auth.getSession();
      if(error)throw error;
      if(!started&&moveToNewHome(session))return location.replace('https://flysea.robertocares.com/');
      if(!session&&started)return location.replace('./');
      if(!session){
        if(callback&&!started&&await finishLogin())return;
        return login(callback||linkError?'Este enlace ya no sirve. Solicita acceso desde este navegador.':'');
      }
      localStorage.removeItem(waitKey);
      localStorage.removeItem("flysea-pending-device");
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
        if(session.user.email?.toLowerCase()===ownerMail){
          return location.replace('./admin.html?ingreso=pin');
        }
        if(panel)return location.replace('./perfil.html');
        await client.auth.signOut({scope:'local'});
        return login('Acceso no autorizado.');
      }
      if(!started){
        await completeBirthday();
        started=true;
        window.member=result.data;
        if(result.data.admin){
          const personal=session.user.email?.toLowerCase()!==ownerMail;
          if(panel&&!personal)passwordSettings();
          if(personal&&(panel||document.body.classList.contains("home"))){
            client.rpc('fs_my_pin',{new_pin:null}).then(({data,error})=>{
              if(error||!['pending','ready'].includes(data))return;
              Account.guard();
              if(panel){passwordSettings(true);return}
              if(data!=='pending')return;
              const notice=document.createElement('aside');
              notice.style.cssText='position:relative;z-index:3;margin:8px auto;padding:12px;width:min(94%,500px);box-sizing:border-box;background:#14364a;color:white;border-radius:14px;text-align:center';
              const link=document.createElement('a');
              link.href='./admin.html?clave=1';link.style.cssText='color:white;display:block;padding:10px;font-weight:600';
              link.textContent='Crea tu PIN de 4 dígitos para Administración. Tu sesión seguirá abierta.';
              const later=document.createElement('button');later.type='button';later.textContent='Más tarde';later.onclick=()=>notice.remove();
              notice.append(link,later);document.querySelector('header').before(notice);
            }).catch(()=>{});
          }
        }
        const scripts=document.querySelectorAll('script[data-private]');
        const optional=[];
        for(const node of scripts){
          if(node.dataset.private.includes("visitas.js")){optional.push(node);continue;}
          const script=document.createElement('script');
          script.src=node.dataset.private;
          if(script.src.includes('revision.mjs'))script.type='module';
          await new Promise((ok,fail)=>{
            script.onload=ok;script.onerror=fail;document.body.append(script);
          });
        }
        loading.remove();
        if(optional.length){const later=()=>{for(const node of optional){const script=document.createElement("script");script.src=node.dataset.private;document.body.append(script);}};if("requestIdleCallback" in window)requestIdleCallback(later,{timeout:1200});else setTimeout(later,150);}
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
  // Reauthenticate without trusting or erasing a previous browser session.
  // Private scripts still require a successful fs_access check after sign-in.
  if(panel && returnUrl.searchParams.get('ingreso')==='pin' && !callback && !linkError){
    history.replaceState(history.state,'','./admin.html');
    login('Ingresa de nuevo con tu correo de administrador y tu PIN de 4 dígitos.');
    return;
  }
  await verify();
})();
