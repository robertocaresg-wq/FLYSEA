const env = key => Deno.env.get(key)
const roots = {journal:'1hZyqGTecMsiD2Taz7pswNvZniy7Uyc1W',media:'1CSV-JRSoQwucuaHdP02d6BXvs5VgwQ6o'}
const folder = 'application/vnd.google-apps.folder'
const headers = {'Access-Control-Allow-Origin':'https://flysea.onrender.com','Access-Control-Allow-Headers':'authorization,apikey,x-client-info,content-type','Access-Control-Allow-Methods':'POST,OPTIONS'}
const check = ok => {if(!ok) throw Error()}
async function json(url,init){
  const r=await fetch(url,{...init,redirect:'error',signal:AbortSignal.timeout(45000)})
  check(r.ok)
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
  const client_id=env('FLYSEA_DRIVE_CLIENT_ID')
  const client_secret=env('FLYSEA_DRIVE_CLIENT_SECRET')
  const exchange=params=>json('https://oauth2.googleapis.com/token',{
    method:'POST',body:new URLSearchParams({client_id,client_secret,...params})
  })
  const savedToken=async()=>await rpc('fs_drive_token',{},true)
  if(['connect','configuration','verify'].includes(kind)){
    try{check(await rpc('fs_backup_admin'))}catch{return reply(403,'Solo Administración')}
    try{
      if(!client_id||!client_secret)return reply(200,'Falta configurar FLYSEA_DRIVE_CLIENT_ID y FLYSEA_DRIVE_CLIENT_SECRET en Supabase')
      if(kind==='configuration')return Response.json({clientId:client_id,message:await savedToken()?'Configurado':'Sin vincular'},{headers})
      let refresh_token
      if(kind==='connect'){
        check(req.headers.get('origin')===headers['Access-Control-Allow-Origin'])
        const {code}=await req.json()
        check(typeof code==='string'&&code.length>10&&code.length<4096)
        const grant=await exchange({code,grant_type:'authorization_code',redirect_uri:headers['Access-Control-Allow-Origin']})
        refresh_token=grant.refresh_token
      }else refresh_token=await savedToken()
      if(!refresh_token)return reply(200,'Google no concedió acceso sin conexión. Vuelve a autorizar.')
      const token=await exchange({refresh_token,grant_type:'refresh_token'})
      check(token.access_token)
      for(const root of Object.values(roots)){
        const file=await json('https://www.googleapis.com/drive/v3/files/'+root+
          '?fields=id,mimeType,ownedByMe,trashed,shared,capabilities(canAddChildren)',
          {headers:{Authorization:'Bearer '+token.access_token}}).catch(()=>null)
        if(!file?.ownedByMe||file.shared!==false||file.trashed!==false||
          file.mimeType!==folder||!file.capabilities?.canAddChildren)
          return reply(200,'No se pudo confirmar acceso privado a ambas carpetas. Revisa la cuenta y el permiso de Drive.')
      }
      if(kind==='connect'){
        check(await rpc('fs_backup_admin'))
        check(await rpc('fs_drive_token',{replacement:refresh_token},true)==='ok')
      }
      return reply(200,'Autorización renovada y acceso a ambas carpetas comprobado')
    }catch{return reply(200,'No se pudo renovar el acceso. Revisa la configuración de Google.')}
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
      const base=validate(await drive('drive/v3/files/'+root+'?fields='+fields))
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
