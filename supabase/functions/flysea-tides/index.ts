import {createClient} from "npm:@supabase/supabase-js@2";
const ports = new Map<string,number[]>([
  ["Corral",[-39.89,-73.43]],
  ["San Vicente",[-36.73,-73.15]],
  ["Tocopilla",[-22.09,-70.2]],
  ["Mejillones",[-23.1,-70.45]],
  ["Chañaral",[-26.35,-70.63]],
  ["Huasco",[-28.47,-71.22]],
  ["Los Vilos",[-31.91,-71.51]],
  ["Quintero",[-32.78,-71.53]],
  ["Constitución",[-35.33,-72.42]],
  ["Buchupureo",[-36.13,-72.8]],
  ["Pichilemu",[-34.38,-72.01]],
  ["Chacao",[-41.83,-73.53]],
  ["Castro",[-42.48,-73.76]],
  ["Quellón",[-43.12,-73.61]],
  ["Chaitén",[-42.92,-72.71]],
  ["Puerto Chacabuco",[-45.46,-72.82]],
  ["Puerto Natales",[-51.73,-72.51]],
  ["Puerto Williams",[-54.93,-67.61]],
  ["Curiñanco",[-39.7,-73.41]],
  ["Calfuco",[-39.78,-73.4]],
  ["Mehuín",[-39.43,-73.22]],
  ["Niebla",[-39.87,-73.4]],
  ["Puerto Saavedra",[-38.79,-73.4]],
  ["Queule",[-39.38,-73.22]],
  ["Bahía Mansa",[-40.58,-73.74]],
  ["Ancud",[-41.87,-73.83]],
  ["Puerto Montt",[-41.48,-72.95]],
  ["Talcahuano",[-36.71,-73.11]],
  ["Valparaíso",[-33.03,-71.63]],
  ["San Antonio",[-33.58,-71.62]],
  ["Coquimbo",[-29.95,-71.34]],
  ["Caldera",[-27.07,-70.83]],
  ["Antofagasta",[-23.65,-70.4]],
  ["Iquique",[-20.21,-70.15]],
  ["Arica",[-18.47,-70.32]],
  ["Punta Arenas",[-53.16,-70.91]]
]);
const headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"apikey, content-type, authorization, x-client-info"};
Deno.serve(async req=>{
  const reply=(body:unknown,status=200)=>Response.json(body,{status,headers});
  if(req.method==="OPTIONS")return new Response(null,{headers});
  // Public predictions only. Check the app's publishable key. No profile or GPS input.
  if(req.headers.get("apikey")!=="sb_publishable_wD_0AakieA210Tta45ecVg_LWaowNGm")return reply(null,401);
  const port=new URL(req.url).searchParams.get("port")||"";
  const point=ports.get(port);
  if(req.method!=="GET"||!point)return reply(null,400);
  try{
    const db=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const table=()=>db.from("flysea_tide_cache");
    const today=new Date().toISOString().slice(0,10);
    const read=()=>table().select("*").eq("port",port).maybeSingle();
    const {data:old,error}=await read();
    if(error)return reply({error:"read"},503);
    const fallback=()=>old?.payload?reply(old.payload):reply(null,503);
    if(old?.requested===today && old.payload?.batch===today || (old?.requested===today && old.payload?.start===today))return fallback();
    // Atomic reservation: 36 fixed points x two seven-day credits per UTC day.
    const key=Deno.env.get("TIDES_WATCH_API_KEY")?.trim() || (await db.rpc("flysea_tide_credential")).data;
    if(!key)return reply({error:"configuration"},503);
    const lock=old?await table().update({requested:today}).eq("port",port).lt("requested",today).select("port"):
      await table().insert({port,requested:today}).select("port");
    if(lock.error||!lock.data?.length){
      if(old?.payload)return fallback();
      for(let i=0;i<4;i++){
        await new Promise(resolve=>setTimeout(resolve,400));
        const {data}=await read();
        if(data?.payload)return reply(data.payload);
      }
      return fallback();
    }
    const url=new URL("https://api.tides.watch/v1/tides");
    const start=new Date(Date.parse(today)-86400000).toISOString().slice(0,10);
    url.search=new URLSearchParams({lat:String(point[0]),lon:String(point[1]),days:"14",start:start+"T00:00:00Z",units:"m"}).toString();
    const res=await fetch(url,{headers:{"x-api-key":key},signal:AbortSignal.timeout(8000),redirect:"error"});
    if(!res.ok)return old?.payload?fallback():reply({error:"provider",status:res.status},502);
    const {station,datum,units,extremes,attribution}=await res.json();
    if(!station?.type||!datum||units!=="m"||typeof attribution!=="string"||!attribution.trim()||
       !Array.isArray(extremes)||!extremes.length||!extremes.every(e=>["high","low"].includes(e.type)&&Number.isFinite(Date.parse(e.time))&&Number.isFinite(e.height)))
      return old?.payload?fallback():reply({error:"format"},502);
    const payload={batch:today,start,days:14,port,station,datum,units,extremes,attribution};
    const saved=await table().update({payload}).eq("port",port).eq("requested",today);
    return saved.error?reply({error:"cache"},503):reply(payload);
  }catch{return reply({error:"unavailable"},503)}
});