// OAuth GIS. El token de Drive solo vive en memoria durante esta página.
function configureDrive(host, accountEmail) {
  if (!flyConfig.googleClientId) return;
  const button = document.createElement("button");
  button.textContent = "Respaldar bitácora en Google Drive";
  button.disabled = true;
  host.append(button);
  const script = document.createElement("script");
  script.src = "https://accounts.google.com/gsi/client";
  script.onerror = () => notice("Google Drive no disponible.");
  script.onload = () => {
    let token, expires = 0;
    const auth = google.accounts.oauth2.initTokenClient({
      client_id: flyConfig.googleClientId,
      scope: "openid email https://www.googleapis.com/auth/drive.file",
      hint: accountEmail,
      callback(result) {
        if (result.error || !result.access_token) return notice("Drive no autorizado.");
        token = result.access_token;
        expires = Date.now() + (Number(result.expires_in)-60)*1000;

        upload();
      },
    });
    function reportDrive(seconds) {
      return Account.client.rpc("fs_access",{drive_seconds:seconds});
    }
    async function api(path, options={}) {
      Account.guard();
      const response = await fetch("https://www.googleapis.com/"+path,{
        ...options, redirect:"error",
        headers:{...options.headers, Authorization:"Bearer "+token},
      });
      if(response.status===401){expires=0;await reportDrive(0);}
      if(!response.ok) throw Error();
      return response.json();
    }
    function upload(){
      return run(async()=>{
        const {data:{user},error}=await Account.client.auth.getUser();
        if(error||user.id!==Account.uid||!user.email_confirmed_at) throw Error();
        const googleUser=await api("oauth2/v3/userinfo");
        if(!googleUser.email_verified || googleUser.email.toLowerCase()!==user.email.toLowerCase()){
          expires=0;
          token=null;
          await reportDrive(0);
          return notice("Selecciona el correo verificado de tu cuenta FLYSEA.");
        }
        const seconds=Math.floor((expires-Date.now())/1000);
        const access=await reportDrive(Math.max(0,seconds));
        if(seconds<=0||access.error||!access.data)throw Error();
        const data=await backup(true);
        const folderType="application/vnd.google-apps.folder";
        const folder={name:"FLYSEA · Bitácora",mimeType:folderType,appProperties:{owner:Account.uid}};
        const fields="id,ownedByMe,shared";
        const q="trashed=false and mimeType='"+folderType+"' and appProperties has { key='owner' and value='"+Account.uid+"' }";
        const list=await api("drive/v3/files?fields=files("+fields+")&q="+encodeURIComponent(q));
        const target=list.files.find(x=>x.ownedByMe&&x.shared===false)||
          await api("drive/v3/files?fields="+fields,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(folder)});
        if(!target.ownedByMe||target.shared!==false||!target.id) throw Error();
        const form=new FormData();
        const meta={name:"FLYSEA-"+new Date().toISOString()+".json",parents:[target.id]};
        form.append("metadata",new Blob([JSON.stringify(meta)],{type:"application/json"}));
        form.append("file",new Blob([JSON.stringify(data)],{type:"application/json"}));
        const saved=await api("upload/drive/v3/files?uploadType=multipart&fields="+fields,{method:"POST",body:form});
        if(!saved.id||!saved.ownedByMe||saved.shared!==false) throw Error();
        notice("Copia privada creada en Drive. Incluye originales y coordenadas.");
      });
    }
    button.disabled=false;
    button.onclick=()=>{
      if(!confirm("¿Guardar una nueva copia privada con fotografías originales y ubicaciones en tu Drive?"))return;
      if(token&&Date.now()<expires) upload();
      else auth.requestAccessToken({prompt:""});
    };
  };
  document.head.append(script);
}
