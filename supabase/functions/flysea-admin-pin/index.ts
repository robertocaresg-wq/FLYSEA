const base=Deno.env.get('SUPABASE_URL')!;
const adminKey=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const anon=Deno.env.get('SUPABASE_ANON_KEY')!;
const ownerMail='roberto.caresg@gmail.com';
const headers={'Access-Control-Allow-Origin':'https://flysea.onrender.com','Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store'};
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers});
async function gate(action:string,receipt?:string){
 const r=await fetch(base+'/rest/v1/rpc/fs_pin_gate',{method:'POST',headers:{apikey:adminKey,Authorization:'Bearer '+adminKey,'Content-Type':'application/json'},body:JSON.stringify({action,receipt})});
 if(!r.ok)throw Error();
 return r.json();
}
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response('ok',{headers});
 if(req.method!=='POST')return reply({},405);
 try{
  const {action,email,pin}=await req.json();
  if(!['setup','enter'].includes(action)||typeof pin!=='string'||!/^\d{4}$/.test(pin)||email!==ownerMail)return reply({},400);
  const auth={apikey:anon,Authorization:req.headers.get('Authorization')||'','Content-Type':'application/json'};
  if(action==='setup'){
   const user=await fetch(base+'/auth/v1/user',{headers:auth});
   if(!user.ok||(await user.json()).email!==ownerMail)return reply({},403);
   const access=await fetch(base+'/rest/v1/rpc/fs_access',{method:'POST',headers:auth,body:JSON.stringify({panel:true})});
   if(!access.ok||!(await access.json())?.admin)return reply({},403);
  }
  const g=await gate(action);
  if(g.blocked)return reply({},429);
  const enc=new TextEncoder();
  const k=await crypto.subtle.importKey('raw',enc.encode(g.key),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const password='Fs4!'+btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign('HMAC',k,enc.encode(email+'|'+pin)))));
  if(action==='setup'){
   const r=await fetch(base+'/auth/v1/user',{method:'PUT',headers:auth,body:JSON.stringify({password})});
   if(!r.ok && (await r.json()).code!=='same_password')return reply({},422);
   await gate('finish',g.ticket);
   return reply({ok:true});
  }
  const r=await fetch(base+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:anon,'Content-Type':'application/json'},body:JSON.stringify({email,password})});
  if(!r.ok)return reply({},r.status===429||g.last?429:r.status===400?401:503);
  const {access_token,refresh_token,user}=await r.json();
  if(!access_token||!refresh_token||user?.email!==ownerMail)return reply({},401);
  await gate('finish',g.ticket);
  return reply({access_token,refresh_token});
 }catch{return reply({},503)}
});