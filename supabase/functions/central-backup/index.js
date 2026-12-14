const env = key => Deno.env.get(key)
const roots = {journal:'1hZyqGTecMsiD2Taz7pswNvZniy7Uyc1W',media:'1CSV-JRSoQwucuaHdP02d6BXvs5VgwQ6o'}
const folder = 'application/vnd.google-apps.folder'
const headers = {'Access-Control-Allow-Origin':'https://flysea.onrender.com','Access-Control-Allow-Headers':'authorization,apikey,x-client-info,content-type','Access-Control-Allow-Methods':'POST,OPTIONS'}
const check = ok => {if(!ok) throw Error()}
async function json(url,init){
  const r=await fetch(url,{...init,redirect:'error',signal:AbortSignal.timeout(45000)})
  if(!r.ok){
    const error=Error()
    error.status=r.status
    if(url==='https://oauth2.googleapis.com/token'){
      const result=await r.json().catch(()=>({}))
      if(['invalid_client','invalid_grant','redirect_uri_mismatch','unauthorized_client'].includes(result?.error))error.reason=result.error
    }
    throw error
  }
  return r.json()
}
async function hash(blob){
  const bytes=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer())
  return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')
}
Deno.serve(async req=>{
  const reply=(status,message)=>Response.json({message},{headers,status})
  if(req.method==='OPTIONS')return reply(200,'OK')
  const auth=req.headers.get('authorization')
  if(!auth||req.method!=='POST')return reply(401,'Sesión requerida')
  const rpc=(name,args={},server=false)=>{
    const key=env(server?'SUPABASE_SERVICE_ROLE_KEY':'SUPABASE_ANON_KEY')
    return json(env('SUPABASE_URL')+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:key,Authorization:server?'Bearer '+key:auth,'Content-Type':'application/json'},body:JSON.stringify(args)})
  }
  const kind=new URL(req.url).searchParams.get('kind')
  let client_id=env('FLYSEA_DRIVE_CLIENT_ID')
  let client_secret=env('FLYSEA_DRIVE_CLIENT_SECRET')
  const exchange=params=>json('https://oauth2.googleapis.com/token',{
    method:'POST',body:new URLSearchParams({client_id,client_secret,...params})
  })
  let imported=false,mediaId=null
  async function savedToken(){
    const saved=await rpc('fs_drive_token',{},true)
    if(!saved?.startsWith('{'))return saved
    const config=JSON.parse(saved)
    client_id=config.client_id
    client_secret=config.client_secret
    imported=true
    mediaId=config.mediaId||null
    return config.refresh_token
  }
  if(['connect','configuration','verify','import'].includes(kind)){
    try{check(await rpc('fs_backup_admin'))}catch{return reply(403,'Solo Administración')}
    let step='vault'
    try{
      const current=await savedToken()
      if(kind==='import'){
        if(current||(!imported&&client_id&&client_secret))return reply(409,'Configuración existente')
        if(req.headers.get('origin')!==headers['Access-Control-Allow-Origin'])return reply(403,'Origen no permitido')
        const file=await req.blob()
        if(file.size>16384)return reply(400,'Archivo demasiado grande')
        const config=await file.text().then(JSON.parse).catch(()=>null)
        const web=config?.web
        if(!/^461229513431-[a-z0-9]+[.]apps[.]googleusercontent[.]com$/.test(web?.client_id)||
           web.client_id==='461229513431-tg6fadr6v29ub0g68oa37m1j08of6951.apps.googleusercontent.com'||
           !Array.isArray(web.javascript_origins)||!web.javascript_origins.includes(headers['Access-Control-Allow-Origin'])||
           typeof web.client_secret!=='string'||!/^GOCSPX-[a-zA-Z0-9_-]{12,256}$/.test(web.client_secret))
          return reply(200,'Selecciona el JSON del nuevo cliente web FLYSEA RESPALDO con origen https://flysea.onrender.com')
        client_id=web.client_id
        client_secret=web.client_secret
        check(await rpc('fs_drive_token',{replacement:JSON.stringify({client_id,client_secret})},true)==='ok')
      }
      if(!client_id||!client_secret)return reply(200,'Falta configurar el respaldo. Selecciona el archivo JSON del cliente web FLYSEA RESPALDO.')
      if(kind==='import'||(kind==='configuration'&&!current))
        return Response.json({clientId:client_id,message:'Falta aceptar la autorización de Google'},{headers})
      const status=(message,ready=false)=>Response.json({clientId:client_id,message,ready},{headers})
      let refresh_token
      if(kind==='connect'){
        check(req.headers.get('origin')===headers['Access-Control-Allow-Origin'])
        const {code}=await req.json()
        check(typeof code==='string'&&code.length>10&&code.length<4096)
        step='exchange'
        const grant=await exchange({code,grant_type:'authorization_code',redirect_uri:headers['Access-Control-Allow-Origin']})
        refresh_token=grant.refresh_token
      }else refresh_token=current
      if(!refresh_token){
        console.warn('drive-backup: missing_refresh')
        return reply(200,'Google no devolvió un permiso de renovación. La conexión sigue pendiente.')
      }
      step='refresh'
      const token=await exchange({refresh_token,grant_type:'refresh_token'})
      check(token.access_token)
      const fields='id,mimeType,ownedByMe,trashed,shared,parents,capabilities(canAddChildren)'
      const authHeaders={Authorization:'Bearer '+token.access_token}
      const getFolder=id=>json('https://www.googleapis.com/drive/v3/files/'+id+'?fields='+fields,{headers:authHeaders})
      const privateFolder=f=>f?.ownedByMe&&f.shared===false&&f.trashed===false&&
        f.mimeType===folder&&f.capabilities?.canAddChildren
      async function save(){
        step='save'
        check(await rpc('fs_backup_admin'))
        const replacement=imported?JSON.stringify({client_id,client_secret,refresh_token,mediaId}):refresh_token
        check(await rpc('fs_drive_token',{replacement},true)==='ok')
      }
      step='Bitácora'
      if(!privateFolder(await getFolder(roots.journal)))return reply(200,'Bitácora debe ser privada, propia y permitir escritura.')
      step='Capturas'
      let media,created=false
      try{
        media=await getFolder(mediaId||roots.media)
      }catch(error){
        if(error.status!==404||mediaId||!imported)throw error
        // The app can only manage folders it owns or was granted access to.
        // Stage an EMPTY folder and wait for placement by the Drive owner.
        media=await json('https://www.googleapis.com/drive/v3/files?fields='+fields,{
          method:'POST',headers:{...authHeaders,'Content-Type':'application/json'},
          body:JSON.stringify({name:'FLYSEA · Respaldos de capturas',mimeType:folder,parents:[roots.journal]})
        })
        check(media.id&&media.parents?.includes(roots.journal))
        mediaId=media.id
        created=true
      }
      if(!privateFolder(media))return reply(200,'Capturas debe ser privada, propia y permitir escritura.')
      if(mediaId&&!media.parents?.includes(roots.media)){
        check(media.parents?.includes(roots.journal))
        if(kind==='connect'||created)await save()
        return reply(200,'Permiso guardado. Falta ubicar la subcarpeta privada en Capturas. No vuelvas a autorizar.')
      }
      if(kind==='connect')await save()
      console.info('drive-backup: renewed and private folders verified')
      return status('Autorización renovada y acceso a ambas carpetas comprobado',true)
    }catch(error){
      console.warn('drive-backup:',kind,step,error.status||0,error.reason||'')
      if(kind==='import')return reply(200,'No se pudo guardar el JSON en el servidor. Conserva el archivo y vuelve a intentarlo.')
      if(kind==='configuration'&&step==='vault')return reply(200,'No se pudo leer la configuración del servidor.')
      if(step==='Capturas'||step==='Bitácora')return reply(200,'Google no permitió abrir la carpeta '+step+' ('+(error.status||'sin conexión')+').')
      if(step==='save'||step==='vault')return reply(200,'No se pudo leer o guardar el permiso en el servidor.')
      return Response.json({clientId:client_id,message:'Google rechazó '+(step==='refresh'?'la renovación':'el código de autorización')+' ('+(error.reason||error.status||'sin conexión')+').'},{headers})
    }
  }
  let state
  try{state=await rpc('fs_backup')}catch{}
  if(!state?.enabled||!state.owner)return reply(403,'Sin autorización')
  const uid=state.owner
  const report=async outcome=>check(await rpc('fs_backup_report',{person:uid,consent_at:state.changed,outcome},true))
  let problem='Autorización de Google pendiente'
  try{
    if(kind==='missing'){problem='Archivos locales incompletos';throw Error()}
    check(['journal','media','license','start'].includes(kind))
    const refresh_token=await savedToken()
    check(client_id&&client_secret&&refresh_token)
    const token=await exchange({refresh_token,grant_type:'refresh_token'})
    check(token.access_token)
    const drive=(path,init={})=>json('https://www.googleapis.com/'+path,{...init,headers:{Authorization:'Bearer '+token.access_token,...init.headers}})
    const fields='id,name,mimeType,shared,ownedByMe,trashed,parents,sha256Checksum'
    function validate(x,parent){
      check(x.id&&x.ownedByMe&&x.shared===false&&x.trashed===false&&(!parent||x.parents?.includes(parent)))
      return x
    }
    async function directory(root){
      const nested=root===roots.media&&mediaId
      if(nested)root=mediaId
      const base=validate(await drive('drive/v3/files/'+root+'?fields='+fields),nested?roots.media:null)
      check(base.mimeType===folder)
      const q="'"+root+"' in parents and name='"+uid+"' and trashed=false"
      const found=await drive('drive/v3/files?fields=files('+fields+')&q='+encodeURIComponent(q))
      check(found.files.length<=1)
      const sub=validate(found.files[0]||await drive('drive/v3/files?fields='+fields,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:uid,mimeType:folder,parents:[root]})}),root)
      check(sub.mimeType===folder)
      return sub.id
    }
    problem='Carpeta privada inaccesible'
    const parent=await directory(kind==='media'?roots.media:roots.journal)
    if(kind==='start'){
      await directory(roots.media)
      await report('En curso')
      return reply(200,'OK')
    }
    problem='Copia incompleta'
    const blob=await req.blob()
    check(blob.size>0&&blob.size<=40000000)
    const digest=await hash(blob)
    const lookup=async (dir,key)=>{
      const q="'"+dir+"' in parents and trashed=false and name='"+key+"'"
      const result=await drive('drive/v3/files?fields=files('+fields+')&q='+encodeURIComponent(q))
      return result.files.some(x=>validate(x,dir).sha256Checksum===key.split('.')[0])
    }
    const name=digest+({journal:'.json',license:'.pdf',media:'.bin'})[kind]
    if(kind==='journal'){
      const data=JSON.parse(await blob.text())
      check(Array.isArray(data.points)&&Array.isArray(data.files))
      const media=await directory(roots.media)
      for(const file of data.files){
        check(/^[a-f0-9]{64}\.(bin|pdf)$/.test(file.key))
        check(await lookup(file.key.endsWith('.bin')?media:parent,file.key))
      }
    }
    if(!await lookup(parent,name)){
      await report('En curso')
      const boundary=crypto.randomUUID()
      const body=new Blob(['--'+boundary+'\r\nContent-Type: application/json\r\n\r\n',JSON.stringify({name,parents:[parent]}),'\r\n--'+boundary+'\r\nContent-Type: application/octet-stream\r\n\r\n',blob,'\r\n--'+boundary+'--\r\n'])
      const saved=validate(await drive('upload/drive/v3/files?uploadType=multipart&fields='+fields,{method:'POST',headers:{'Content-Type':'multipart/related; boundary='+boundary},body}),parent)
      check(saved.sha256Checksum===digest)
    }
    if(kind==='journal')await report('Verificado')
    return reply(200,name)
  }catch{
    await report(problem).catch(()=>{})
    return reply(503,problem)
  }
})
