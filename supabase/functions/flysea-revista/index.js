import webpush from "npm:web-push@3.6.7";
import {folder,catalog,publicFiles} from "./catalog.mjs";
const env=k=>Deno.env.get(k);
async function json(url,options){
 const r=await fetch(url,{...options,signal:AbortSignal.timeout(20000)});
 if(!r.ok)throw Error("HTTP "+r.status);
 return r.status===204?null:r.json();
}
function rpc(name,args={}){
 const key=env("SUPABASE_SERVICE_ROLE_KEY");
 return json(env("SUPABASE_URL")+"/rest/v1/rpc/"+name,{method:"POST",
 headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json"},body:JSON.stringify(args)});
}
async function library(){
 const page=await fetch("https://drive.google.com/embeddedfolderview?id="+folder,{redirect:"error",signal:AbortSignal.timeout(15000)});
 if(!page.ok)throw Error("Drive folder "+page.status);
 const items=catalog(publicFiles(await page.text()));
 if(!items.length)throw Error("No public editions");
 // Verificar la cabecera real del PDF antes de anunciarlo.
 const verified=[];
 for(const item of items){
  const response=await fetch("https://drive.google.com/uc?export=download&id="+item.file_id,
    {headers:{Range:"bytes=0-4"},signal:AbortSignal.timeout(10000)});
  const reader=response.body?.getReader();
  const {value}=await reader?.read()||{};
  await reader?.cancel();
  if(!response.ok||!value||new TextDecoder().decode(value.slice(0,5))!=="%PDF-")continue;
  verified.push(item);
 }
 if(!verified.length)throw Error("No downloadable PDFs");
 return verified;
}
Deno.serve(async req=>{
 if(req.method!=="POST")return new Response(null,{status:405});
 const {ticket}=await req.json().catch(()=>({}))||{};
 if(typeof ticket!=="string"||!/^[-a-f0-9]{36}$/.test(ticket)||!await rpc("fs_revista_ticket",{ticket}))
   return new Response(null,{status:403});
 const items=await library();
 const batch=await rpc("fs_revista_sync",{items});
 for(let i=0;i<batch.jobs.length;i+=10){
  await Promise.all(batch.jobs.slice(i,i+10).map(async job=>{
   let code=0;
   try{
    const result=await webpush.sendNotification(job.target,JSON.stringify({kind:"revista",volume:job.volume,count:job.count}),
     {TTL:86400,urgency:"high",timeout:8000,vapidDetails:{subject:"https://flysea.onrender.com/",publicKey:batch.key,privateKey:JSON.parse(batch.jwk).d}});
    code=result.statusCode;
   }catch(e){code=e.statusCode||0}
   await rpc("fs_revista_result",{delivery:job.id,code});
  }));
 }
 return Response.json({volumes:items.map(i=>i.volume),attempts:batch.jobs.length});
});
