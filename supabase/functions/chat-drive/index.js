const env=key=>Deno.env.get(key);
const ROOT='1hZyqGTecMsiD2Taz7pswNvZniy7Uyc1W';
const FOLDER='FLYSEA - Adjuntos cifrados';
const typeFolder='application/vnd.google-apps.folder';
const fields='id,name,mimeType,shared,ownedByMe,trashed,parents,sha256Checksum';
const headers={'Access-Control-Allow-Origin':'https://flysea.onrender.com','Access-Control-Allow-Headers':'authorization,apikey,x-client-info,content-type','Access-Control-Allow-Methods':'POST,OPTIONS','Cache-Control':'no-store'};
const validId=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{10,200}$/.test(id);
function check(ok){if(!ok)throw Error('Validation failed')}
async function request(url,init={}){
 const response=await fetch(url,{...init,redirect:'error',signal:AbortSignal.timeout(45000)});
 if(!response.ok)throw Error('Remote request failed '+response.status);
 return response;
}
async function json(url,init){return (await request(url,init)).json()}
function bytes(value){const raw=atob(value),data=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)data[i]=raw.charCodeAt(i);return data}
function base64(data){let s='';for(let i=0;i<data.length;i+=8192)s+=String.fromCharCode(...data.subarray(i,i+8192));return btoa(s)}
function privateFile(f,parent){return validId(f?.id)&&f.ownedByMe===true&&f.shared===false&&f.trashed===false&&(!parent||f.parents?.includes(parent))}
Deno.serve(async req=>{
 const reply=(status,data)=>Response.json(data,{status,headers});
 if(req.method==='OPTIONS')return reply(200,{ok:true});
 const auth=req.headers.get('authorization');
 if(req.method!=='POST'||!auth)return reply(401,{error:'Sesión requerida'});
 let action,mid;
 try{const body=await req.json();action=body.action;mid=body.mid;if(!['archive','read'].includes(action)||!(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(mid)))throw Error()}catch{return reply(400,{error:'Solicitud inválida'})}
 const rpc=(name,args={},server=false)=>{
  const key=env(server?'SUPABASE_SERVICE_ROLE_KEY':'SUPABASE_ANON_KEY');
  return json(env('SUPABASE_URL')+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:key,Authorization:server?'Bearer '+key:auth,'Content-Type':'application/json'},body:JSON.stringify(args)});
 };
 const authorized=()=>rpc('fs_chat_drive_access',{mid});
 const service=(op,extra={})=>rpc('fs_chat_drive_service',{mid,action:op,...extra},true);
 try{check(await authorized()===true)}catch{return reply(403,{error:'Sin autorización'})}
 try{
  const data=await service(action==='archive'?'stage':'read');
  if(action==='archive'&&data.archived)return reply(200,{archived:true});
  if(action==='read'&&data.payload){check(await authorized()===true);return reply(200,{filename:data.filename,mime:data.mime,payload:data.payload})}
  let client_id=env('FLYSEA_DRIVE_CLIENT_ID'),client_secret=env('FLYSEA_DRIVE_CLIENT_SECRET');
  let refresh_token=await rpc('fs_drive_token',{},true);
  if(refresh_token?.startsWith('{')){const saved=JSON.parse(refresh_token);client_id=saved.client_id;client_secret=saved.client_secret;refresh_token=saved.refresh_token}
  check(client_id&&client_secret&&refresh_token);
  const token=await json('https://oauth2.googleapis.com/token',{method:'POST',body:new URLSearchParams({client_id,client_secret,refresh_token,grant_type:'refresh_token'})});
  check(token.access_token);
  const drive=(path,init={})=>json('https://www.googleapis.com/'+path,{...init,headers:{Authorization:'Bearer '+token.access_token,...init.headers}});
  const get=id=>{check(validId(id));return drive('drive/v3/files/'+id+'?fields='+fields)};
  const list=async(parent,name)=>{check(validId(parent));const q="'"+parent+"' in parents and name='"+name+"' and trashed=false";const result=await drive('drive/v3/files?fields=files('+fields+'),nextPageToken&pageSize=100&q='+encodeURIComponent(q));return result.files||[]};
  const root=await get(ROOT);check(privateFile(root)&&root.mimeType===typeFolder);
  if(action==='archive'){
   let folders=(await list(ROOT,FOLDER)).filter(f=>privateFile(f,ROOT)&&f.mimeType===typeFolder);
   if(!folders.length){const created=await drive('drive/v3/files?fields='+fields,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:FOLDER,mimeType:typeFolder,parents:[ROOT]})});check(privateFile(created,ROOT)&&created.mimeType===typeFolder);folders=[created]}
   const parent=folders.sort((a,b)=>a.id.localeCompare(b.id))[0].id,name='chat-'+mid+'.bin';
   const matches=await list(parent,name);
   let file=matches.find(f=>privateFile(f,parent)&&f.sha256Checksum===data.hash);
   if(!file){
    const boundary=crypto.randomUUID(),cipher=bytes(data.cipher);
    const body=new Blob(['--'+boundary+'\r\nContent-Type: application/json\r\n\r\n',JSON.stringify({name,parents:[parent],mimeType:'application/octet-stream'}),'\r\n--'+boundary+'\r\nContent-Type: application/octet-stream\r\n\r\n',cipher,'\r\n--'+boundary+'--\r\n']);
    file=await drive('upload/drive/v3/files?uploadType=multipart&fields='+fields,{method:'POST',headers:{'Content-Type':'multipart/related; boundary='+boundary},body});
   }
   check(privateFile(file,parent)&&file.sha256Checksum===data.hash);
   check(await authorized()===true);
   const result=await service('commit',{file_id:file.id,checksum:data.hash});
   check(result.archived===true);
   return reply(200,{archived:true});
  }
  const file=await get(data.drive_id);
  check(privateFile(file)&&file.name==='chat-'+mid+'.bin'&&file.sha256Checksum===data.hash&&file.parents?.length===1);
  const parent=await get(file.parents[0]);check(privateFile(parent,ROOT)&&parent.name===FOLDER&&parent.mimeType===typeFolder);
  const response=await request('https://www.googleapis.com/drive/v3/files/'+file.id+'?alt=media',{headers:{Authorization:'Bearer '+token.access_token}});
  const encrypted=new Uint8Array(await response.arrayBuffer());check(encrypted.length<=4300000&&encrypted.length>0);
  const result=await service('decrypt',{payload:base64(encrypted)});
  check(await authorized()===true);
  return reply(200,result);
 }catch(error){console.warn('chat-drive: '+action+' pending or unavailable');return reply(503,{error:action==='archive'?'Respaldo pendiente':'Adjunto temporalmente no disponible'})}
});