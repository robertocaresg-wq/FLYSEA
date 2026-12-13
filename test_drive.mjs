import {readFileSync} from "node:fs";
import vm from "node:vm";
import assert from "node:assert/strict";
const reports=[];
let script,button,calls=0,uploads=0,email="ana@example.com",pending;
const ctx={
 document:{head:{append(s){script=s}},createElement(){return {}}},
 google:{accounts:{oauth2:{initTokenClient(opts){return {requestAccessToken(){calls++;opts.callback({access_token:'mock',expires_in:3600})}}}}}},
 flyConfig:{googleClientId:"example"},Account:{uid:"user",guard(){},client:{rpc:async(name,{drive_seconds})=>{assert.equal(name,"fs_access");reports.push(drive_seconds);return {data:{admin:false}}},auth:{getUser:async()=>({data:{user:{id:"user",email:"ana@example.com",email_confirmed_at:"test"}}})}}},
 notice(){},confirm:()=>true,run:fn=>pending=fn(),backup:async()=>({points:[]}),FormData,Blob,
 fetch:async(url,opts)=>{
  assert.equal(opts.headers.Authorization,"Bearer mock");
  const folder={id:"private",ownedByMe:true,shared:false};
  if(url.includes("upload/")){
    uploads++;
    assert.deepEqual(JSON.parse(await opts.body.get("metadata").text()).parents,["private"]);
  }
  return {ok:true,json:async()=>url.includes("userinfo")?{email,email_verified:true}:url.includes("?fields=files")?{files:[{id:"public",ownedByMe:true,shared:true},folder]}:folder};
 }
};
vm.runInNewContext(readFileSync("public/drive.js","utf8"),ctx);
ctx.configureDrive({append(b){button=b}},email);
script.onload();
for(let i=0;i<2;i++){button.onclick();await pending}
email="otro@example.com";button.onclick();await pending;
assert.ok(reports[0]>0 && reports[1]>0);assert.equal(reports[2],0);
assert.equal(uploads,2);assert.equal(calls,1);
console.log("Drive simulado: carpeta privada, reutilización y correo ajeno OK");
