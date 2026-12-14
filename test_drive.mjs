import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
let handler,enabled=false,shared=false;
const statuses=[],calls=[];
const reply=data=>Response.json(data);
const folder={id:'folder',ownedByMe:true,shared:false,trashed:false,mimeType:'application/vnd.google-apps.folder'};
const sample=JSON.stringify({points:[],files:[]});
const hash=Buffer.from(await webcrypto.subtle.digest('SHA-256',Buffer.from(sample))).toString('hex');
const ctx={Response,URL,URLSearchParams,AbortSignal,Blob,crypto:webcrypto,
  Deno:{serve:fn=>handler=fn,env:{get:k=>'mock-'+k}},
  fetch:async(url,opts)=>{
    calls.push(url);
    if(url.endsWith('/fs_drive_token'))return reply("mock-refresh");
    if(url.endsWith('/fs_backup'))return reply({enabled,owner:'user',changed:'now'});
    if(url.endsWith('/fs_backup_report')){
      assert.equal(opts.headers.Authorization,'Bearer mock-SUPABASE_SERVICE_ROLE_KEY');
      statuses.push(JSON.parse(opts.body).outcome);
      return reply(true);
    }
    if(url.includes('oauth2.googleapis.com'))return reply({access_token:'mock'});
    assert.equal(opts.headers.Authorization,'Bearer mock');
    if(url.includes('upload/'))return reply({...folder,id:'copy',parents:['folder'],sha256Checksum:hash});
    if(url.includes('files?fields=')){
      const query=new URL(url).searchParams.get('q');
      return reply({files:query.includes("name='user'")?[{...folder,parents:[query.split("'")[1]]}]:[]});
    }
    return reply({...folder,shared});
  }};
vm.runInNewContext(readFileSync('supabase/functions/central-backup/index.js','utf8'),ctx);
const run=()=>handler(new Request('https://example.test/?kind=journal',{method:'POST',headers:{authorization:'Bearer mock-user'},body:sample}));
assert.equal((await run()).status,403);
assert.equal(calls.length,1);
enabled=shared=true;
assert.equal((await run()).status,503);
assert(!calls.some(x=>x.includes('upload/')));
shared=false;
assert.equal((await run()).status,200);
assert.equal(statuses.at(-1),'Verificado');
assert.equal(calls.filter(x=>x.includes('upload/')).length,1);
console.log('Consentimiento, privacidad, renovación simulada y verificación correctos');

let admin=false,stored=false;
const original=ctx.fetch;
ctx.fetch=async(url,opts)=>{
  if(url.endsWith('/fs_backup_admin'))return admin?reply({}):Response.json({}, {status:403});
  if(url.endsWith('/fs_drive_token')){
    assert.equal(opts.headers.Authorization,'Bearer mock-SUPABASE_SERVICE_ROLE_KEY');
    if(!JSON.parse(opts.body).replacement)return reply(null);
    assert.equal(JSON.parse(opts.body).replacement,'test-refresh-only');
    stored=true;
    return reply('ok');
  }
  if(url.includes('oauth2.googleapis.com')){
    if(opts.body.get('grant_type')==='authorization_code')return reply({refresh_token:'test-refresh-only'});
    assert.equal(opts.body.get('refresh_token'),'test-refresh-only');
    return reply({access_token:'mock'});
  }
  if(url.includes('drive/v3/files/'))return reply({...folder,shared,capabilities:{canAddChildren:true}});
  return original(url,opts);
};
const connect=()=>handler(new Request('https://example.test/?kind=connect',{method:'POST',
  headers:{authorization:'Bearer mock-user',origin:'https://flysea.onrender.com'},
  body:JSON.stringify({code:'testing-authorization'})}));
assert.equal((await connect()).status,403);
admin=shared=true;
await connect();
assert(!stored);
shared=false;
const response=await (await connect()).json();
assert(stored);
assert(!response.message.includes('test-refresh-only'));
console.log('Acceso de administrador y validación previa al almacenamiento correctos');
const configuration=async()=> (await handler(new Request('https://example.test/?kind=configuration',{method:'POST',headers:{authorization:'Bearer mock-user'}}))).json();
assert.deepEqual(await configuration(),{clientId:'mock-FLYSEA_DRIVE_CLIENT_ID',message:'Falta aceptar la autorización de Google'});
ctx.Deno.env.get=k=>k.startsWith('FLYSEA_DRIVE_')?undefined:'mock-'+k;
assert.match((await configuration()).message,/Falta configurar/);
let vault=null;
const beforeImport=ctx.fetch;
ctx.fetch=async(url,opts)=>{
  if(!url.endsWith('/fs_drive_token'))return beforeImport(url,opts);
  assert.equal(opts.headers.Authorization,'Bearer mock-SUPABASE_SERVICE_ROLE_KEY');
  const {replacement}=JSON.parse(opts.body);
  if(!replacement)return reply(vault);
  vault=replacement;
  return reply('ok');
};
const origin='https://flysea.onrender.com';
const web={client_id:'461229513431-demo.apps.googleusercontent.com',client_secret:'GOCSPX-fake-test-credential',javascript_origins:[origin]};
const uploadConfig=(config,source=origin)=>handler(new Request('https://example.test/?kind=import',{method:'POST',headers:{authorization:'Bearer mock-user',origin:source},body:new Blob([JSON.stringify({web:config})])}));
admin=false;
assert.equal((await uploadConfig(web)).status,403);
admin=true;
assert.equal((await uploadConfig(web,'https://example.org')).status,403);
await uploadConfig({...web,javascript_origins:[]});
assert.equal(vault,null);
const accepted=await (await uploadConfig(web)).json();
assert.equal(accepted.clientId,web.client_id);
assert(!JSON.stringify(accepted).includes(web.client_secret));
assert.equal((await configuration()).clientId,web.client_id);
await connect();
assert.equal(JSON.parse(vault).refresh_token,'test-refresh-only');
assert.equal((await uploadConfig(web)).status,409);
assert.equal((await configuration()).ready,true);
console.log('Importación aislada, protección del secreto y bloqueo de reemplazo correctos');
vault=null;
const workingRpc=ctx.fetch;
ctx.fetch=async(url,opts)=>url.endsWith('/fs_drive_token')&&JSON.parse(opts.body).replacement
  ? Response.json({}, {status:403}):workingRpc(url,opts);
assert.match((await (await uploadConfig(web)).json()).message,/guardar el JSON en el servidor/);

const version=readFileSync('public/sw.js','utf8').match(/flysea-shell-([\d.]+-\d+)/)[1];
for(const page of ['admin','index','perfil','mar','mosca']){
  const html=readFileSync('public/'+page+'.html','utf8');
  assert.equal(html.match(/revision\.mjs\?v=([\d.]+)/)[1].replace(/\.(\d+)$/,'-$1'),version);
}
ctx.Deno.env.get=k=>'mock-'+k;
ctx.fetch=async(url,opts)=>url.includes('oauth2.googleapis.com')?Response.json({error:'invalid_grant',error_description:'private'},{status:400}):workingRpc(url,opts);
const rejection=await (await connect()).json();
assert.match(rejection.message,/invalid_grant/);
assert(!rejection.message.includes('private'));
ctx.fetch=async(url,opts)=>url.includes('drive/v3/files/')?Response.json({},{status:404}):workingRpc(url,opts);
assert.match((await (await connect()).json()).message,/Bitácora.*404/);
console.log('Versión sincronizada y errores de Drive identificados sin revelar datos');
ctx.fetch=workingRpc;
ctx.Deno.env.get=k=>k.startsWith("FLYSEA_DRIVE_")?undefined:"mock-"+k;
await uploadConfig(web);
const mediaRoot='1CSV-JRSoQwucuaHdP02d6BXvs5VgwQ6o';
let parentId='1hZyqGTecMsiD2Taz7pswNvZniy7Uyc1W',created=0;
ctx.fetch=async(url,opts)=>{
  if(url.includes('/files/'+mediaRoot))return Response.json({},{status:404});
  if(url.includes('/files?fields=')&&opts.method==='POST'){
    created++;
    assert.deepEqual(JSON.parse(opts.body).parents,[parentId]);
    return reply({...folder,id:'staged',parents:[parentId],capabilities:{canAddChildren:true}});
  }
  if(url.includes('/files/staged'))return reply({...folder,id:'staged',parents:[parentId],capabilities:{canAddChildren:true}});
  return workingRpc(url,opts);
};
const verify=async()=> (await handler(new Request('https://example.test/?kind=verify',{method:'POST',headers:{authorization:'Bearer mock-user'}}))).json();
assert.match((await (await connect()).json()).message,/Falta ubicar/);
assert.equal(JSON.parse(vault).mediaId,'staged');
assert.match((await verify()).message,/Falta ubicar/);
parentId=mediaRoot;
assert.match((await verify()).message,/ambas carpetas comprobado/);
assert.equal(created,1);
console.log('Subcarpeta privada pendiente y verificación de destino correctas');

assert.equal((await configuration()).ready,true);

let runMobile,label;
const history=[],requests=[];
const consentState={enabled:true,owner:'user',status:'Pendiente'};
const mobile={
  navigator:{onLine:true},document:{hidden:false,addEventListener(){},createElement:()=>({setAttribute(){},set textContent(v){this.value=v;history.push(v)},get textContent(){return this.value}})},
  Blob,AbortController,TextEncoder,crypto:webcrypto,addEventListener(){},setInterval(){},
  setTimeout(fn,ms){if(ms===2000)runMobile=fn},clearTimeout(){},
  localStorage:{getItem(){return null},setItem(){}},
  indexedDB:{open(){
    const tx={objectStore:()=>({get(){return {}}})};
    const req={result:{transaction:()=>tx,close(){}}};
    queueMicrotask(()=>{req.onsuccess();tx.oncomplete()});
    return req;
  }},
  Capture:{store:async()=>({original:new Blob(['test']),card:new Blob(['card'])})},
  Account:{uid:'user',prefix:'test',guard(){},snapshot:()=>({points:[{photoId:'sample'}]}),client:{
    rpc:async()=>({data:consentState}),functions:{invoke:async path=>{
      const kind=path.split('=')[1];requests.push(kind);
      if(kind==='journal')consentState.status='Verificado';
      return {data:{message:'mock'}};
    }}
  }}
};
vm.runInNewContext(readFileSync('public/drive.js','utf8'),mobile);
mobile.configureDrive({append:(button,status)=>{label=status}});
await runMobile();
assert.deepEqual(requests,['start','media','media','journal']);
assert(history.includes('Enviando archivo 2 de 2…'));
assert.equal(label.textContent,'Verificado');
console.log('Progreso de fotografías y bitácora probado con datos simulados');
for(const accept of [false,true]){
  requests.length=0;
  let prompts=0, saved=[];
  let state={enabled:false};
  const first={...mobile,document:{...mobile.document,documentElement:{classList:{contains:()=>false}},querySelector:()=>null},
    confirm(){prompts++;return accept},
    Account:{...mobile.Account,client:{...mobile.Account.client,rpc:async(name,{choice})=>{
      if(choice!==null){saved.push(choice);state={owner:'user',enabled:choice}}
      return {data:state};
    }}}};
  for(let visit=0;visit<2;visit++){
    vm.runInNewContext(readFileSync('public/drive.js','utf8'),{...first});
    await runMobile();
    if(!visit)assert.deepEqual(requests,accept?['start','media','media','journal']:[]);
  }
  assert.equal(prompts,1);
  assert.deepEqual(saved,[accept]);
  if(!accept)assert.equal(requests.length,0);
}
console.log('Primer ingreso y decisión persistente probados');
