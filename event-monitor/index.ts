import webpush from "npm:web-push@3.6.7";
const key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const url=Deno.env.get("SUPABASE_URL")!;
async function rpc(name:string,args:object){
 const response=await fetch(url+"/rest/v1/rpc/"+name,{method:"POST",headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json"},body:JSON.stringify(args)});
 if(!response.ok)throw Error("RPC "+name+" "+response.status);
 return response.json();
}
Deno.serve(async request=>{
 if(request.method!=="POST")return new Response(null,{status:405});
 const {ticket}=await request.json().catch(()=>({}))||{};
 if(typeof ticket!=="string"||!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(ticket))return new Response(null,{status:403});
 try{
  if(!await rpc("fs_event_consume",{ticket_id:ticket}))return new Response(null,{status:403});
  const response=await fetch("https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_day.geojson",{signal:AbortSignal.timeout(12000),headers:{Accept:"application/json"}});
  if(!response.ok)throw Error("USGS "+response.status);
  const feed=await response.json();
  if(!Array.isArray(feed.features)||!Number.isFinite(feed.metadata?.generated)||Math.abs(Date.now()-feed.metadata.generated)>15*60000)throw Error("Fuente desactualizada");
  const payload=feed.features.flatMap((f:any)=>{
   const p=f?.properties,c=f?.geometry?.coordinates;
   if(p?.type!=="earthquake"||!Array.isArray(c)||!Number.isFinite(p.mag)||!Number.isFinite(p.time)||!Number.isFinite(c[0])||!Number.isFinite(c[1])||typeof f.id!=="string")return [];
   return [{id:f.id,mag:p.mag,lat:c[1],lon:c[0],occurred:new Date(p.time).toISOString(),place:typeof p.place==="string"?p.place:"Evento sísmico"}];
  });
  const result=await rpc("fs_event_ingest",{payload});
  const targets=result?.targets||[];
  const privateKey=targets.length?JSON.parse(result.jwk).d:"";
  const outcomes=await Promise.allSettled(targets.map(async (t:any)=>{
   if(!["https://web.push.apple.com","https://fcm.googleapis.com","https://updates.push.services.mozilla.com"].includes(new URL(t.endpoint).origin))return false;
   await webpush.sendNotification({endpoint:t.endpoint,keys:t.keys},JSON.stringify({kind:"geophysical",id:t.id,mag:t.mag,km:t.km,occurred:t.occurred}),{TTL:1800,urgency:"high",timeout:8000,vapidDetails:{subject:"https://flysea.onrender.com/",publicKey:result.public_key,privateKey}});
   return true;
  }));
  return Response.json({source:"USGS",events:payload.length,notifications:targets.length,delivered:outcomes.filter(r=>r.status==="fulfilled"&&r.value).length});
 }catch(e){console.error("Monitor geofísico:",e instanceof Error?e.message:"fallo");return Response.json({error:"Fuente o monitor no disponible"},{status:502})}
});