import webpush from "npm:web-push@3.6.7";
const key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const url=Deno.env.get("SUPABASE_URL")!;
async function rpc(name:string,args:object){
 const response=await fetch(url+"/rest/v1/rpc/"+name,{method:"POST",headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json"},body:JSON.stringify(args)});
 if(!response.ok)throw Error("RPC "+response.status);
 return response.status===204?null:response.json();
}
Deno.serve(async request=>{
 if(request.method!=="POST")return new Response(null,{status:405});
 const {ticket}=await request.json().catch(()=>({}))||{};
 if(typeof ticket!=="string"||!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(ticket))return new Response(null,{status:403});
 try{
  let data=await rpc("fs_chat_dispatch",{job:ticket});
  if(!data)data=await rpc("fs_chat_dispatch_test",{job:ticket});
  if(!data)return new Response(null,{status:403});
  if(data.test)await new Promise(resolve=>setTimeout(resolve,5000));
  const priv=JSON.parse(data.jwk).d;
  const outcomes=await Promise.allSettled((data.targets||[]).map(async (sub:{endpoint:string,keys:{p256dh:string,auth:string}})=>{
   if(!["https://web.push.apple.com","https://fcm.googleapis.com","https://updates.push.services.mozilla.com"].includes(new URL(sub.endpoint).origin))return 0;
   try{
    const result=await webpush.sendNotification(sub,JSON.stringify({kind:"chat",count:Math.max(0,Number(data.count)||0),id:data.event_id,test:!!data.test}),{TTL:86400,urgency:"high",timeout:8000,vapidDetails:{subject:"https://flysea.onrender.com/",publicKey:data.public_key,privateKey:priv}});
    return result.statusCode;
   }catch(error){
    const status=(error as {statusCode?:number}).statusCode||0;
    if(status===404||status===410)await rpc("fs_chat_expire_push",{device:sub.endpoint});
    return status;
   }
  }));
  const delivery=outcomes.map(r=>r.status==="fulfilled"?r.value:0);
  return Response.json({delivery},{status:delivery.some(s=>s<200||s>=300)?502:200});
 }catch{return new Response(null,{status:500})}
});