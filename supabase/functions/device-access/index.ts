// The browser presents a single-use secret. Only an approved request can be redeemed.
// The service key and the provider's one-time login link never leave this function.
const origin="https://flysea.onrender.com";
const headers={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"content-type,apikey,authorization,x-client-info","Access-Control-Allow-Methods":"POST,OPTIONS","Cache-Control":"no-store"};
const reply=(body:object,status=200)=>Response.json(body,{headers,status});
const key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
async function post(path:string,body:object){
  const res=await fetch(Deno.env.get("SUPABASE_URL")+path,{
    method:"POST",headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json"},
    body:JSON.stringify(body),signal:AbortSignal.timeout(10000)
  });
  if(!res.ok){ console.error(path,res.status); throw Error("provider"); }
  return res.json();
}
Deno.serve(async req=>{
  if(req.method==="OPTIONS")return new Response(null,{headers});
  if(req.method!=="POST"||req.headers.get("origin")!==origin)return reply({error:"denied"},403);
  try{
    const {proof_key}=await req.json();
    if(typeof proof_key!=="string"||!/^[a-f0-9]{64}$/.test(proof_key))return reply({error:"invalid"},400);
    const rpc="/rest/v1/rpc/fs_redeem_device";
    const grant=await post(rpc,{proof_key});
    if(!grant?.email||grant.email.toLowerCase()==="roberto.caresg@gmail.com")return reply({error:"denied"},403);
    const link=await post("/auth/v1/admin/generate_link",{type:"magiclink",email:grant.email});
    if(!link.hashed_token||link.email?.toLowerCase()!==grant.email||(grant.owner&&grant.owner!==link.id))throw Error();
    const session=await post("/auth/v1/verify",{type:"email",token_hash:link.hashed_token});
    if(session.user?.id!==link.id||session.user.email?.toLowerCase()!==grant.email)throw Error();
    // Read session_id only from the Auth service's own HTTPS response.
    const payload=session.access_token.split(".")[1].replaceAll("-","+").replaceAll("_","/");
    const sid=JSON.parse(atob(payload)).session_id;
    if(!sid||!(await post(rpc,{proof_key,person:link.id,sid}))?.ok)return reply({error:"denied"},403);
    return reply({access_token:session.access_token,refresh_token:session.refresh_token});
  }catch{return reply({error:"unavailable"},503)}
});
