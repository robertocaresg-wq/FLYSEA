// Database webhook authenticated with an expiring, one-use ticket. Empty Web Push
// wakes the service worker without sending applicant details to the push provider.
const enc = new TextEncoder();
const b64 = (bytes: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll("+","-").replaceAll("/","_").replace(/=+$/,"");
const json = (value: unknown) => b64(enc.encode(JSON.stringify(value)));
const alg = {name:"ECDSA", namedCurve:"P-256"};
async function rpc(name:string, args:object){
  const key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const r=await fetch(Deno.env.get("SUPABASE_URL")+"/rest/v1/rpc/"+name,{
    method:"POST",headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json"},
    body:JSON.stringify(args)
  });
  if(!r.ok) throw Error("RPC "+r.status);
  return r.status===204?null:r.json();
}
async function authorization(endpoint:string,key:CryptoKey,pub:string){
  const aud=new URL(endpoint).origin;
  if(!["https://web.push.apple.com","https://fcm.googleapis.com","https://updates.push.services.mozilla.com"].includes(aud))throw Error("Provider");
  const token=json({typ:"JWT",alg:"ES256"})+"."+json({aud,exp:Math.floor(Date.now()/1000)+3600,sub:"https://flysea.onrender.com/"});
  const signature=await crypto.subtle.sign({name:"ECDSA",hash:"SHA-256"},key,enc.encode(token));
  return "vapid t="+token+"."+b64(signature)+", k="+pub;
}
Deno.serve(async req=>{
  const {ticket}=await req.json().catch(()=>({}))||{};
  if(req.method!=="POST"||typeof ticket!=="string"||!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(ticket))return new Response(null,{status:403});
  const pair=await crypto.subtle.generateKey(alg,true,["sign","verify"]) as CryptoKeyPair;
  const data=await rpc("fs_dispatch",{job:ticket,pub:b64(await crypto.subtle.exportKey("raw",pair.publicKey)),priv:JSON.stringify(await crypto.subtle.exportKey("jwk",pair.privateKey))});
  if(!data)return new Response(null,{status:403});
  const key=data.setup?pair.privateKey:await crypto.subtle.importKey("jwk",JSON.parse(data.jwk),alg,false,["sign"]);
  if(data.setup)await authorization("https://web.push.apple.com/",key,"test");
  const results=await Promise.allSettled((data.targets||[]).map(async (device:string)=>{
    const auth=await authorization(device,key,data.key);
    // Apple rejects the previous Topic. The worker groups alerts by notification tag.
    const res=await fetch(device,{method:"POST",redirect:"error",body:new Uint8Array(),signal:AbortSignal.timeout(8000),
      headers:{Authorization:auth,TTL:"1800",Urgency:"high"}});
    const info=res.ok?{}:await res.json().catch(()=>({}));
    const reason=/^[a-zA-Z_]{1,60}$/.test(info?.reason||"")?info.reason:undefined;
    if(res.ok)await res.body?.cancel();
    if([404,410].includes(res.status))await rpc("fs_expire_device",{device});
    return {status:res.status,reason};
  }));
  const delivery=results.map(r=>r.status==="fulfilled"?r.value:{status:0,reason:r.reason?.name==="TimeoutError"?"Timeout":"TransportError"});
  return Response.json({delivery},{status:delivery.some(r=>r.status<200||r.status>=300)?502:200});
});
