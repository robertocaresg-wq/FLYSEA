function solunar(lat, lon, start, end) {
  const A = Astronomy,
    o = new A.Observer(lat, lon, 0),
    events = [],
    sun = [],
    hour = 3600000;
  for (const body of ["Sun", "Moon"]) {
    for (const [name, direction, angle] of [
      ["Salida", 1],
      ["Puesta", -1],
      ["Tránsito lunar", 0, 0],
      ["Tránsito opuesto", 0, 12],
    ]) {
      if (!direction && body === "Sun") continue;
      let from = +start - 2 * hour;
      while (from < +end + 2 * hour) {
        const time = direction
          ? A.SearchRiseSet(body, o, direction, new Date(from), 2)
          : A.SearchHourAngle(body, o, angle, new Date(from)).time;
        if (!time || +time.date >= +end + 2 * hour) break;
        const t = +time.date;
        if (body === "Sun") {
          if (t >= start && t < end)
            sun.push({ name: direction === 1 ? "Amanecer" : "Atardecer", t });
        } else events.push({ name, t, r: direction ? 0.5 : 1 });
        from = t + 60000;
      }
    }
  }
  const phase = Math.abs(
    Math.cos((A.MoonPhase(new Date((+start + +end) / 2)) * Math.PI) / 180),
  );
  const score = (t) =>
    Math.round(
      10 +
        phase * 25 +
        Math.max(
          0,
          ...events.map(
            (e) => 45 * e.r * Math.exp(-(((e.t - t) / hour / e.r) ** 2)),
          ),
        ) +
        Math.max(
          0,
          ...sun.map((e) => 20 * Math.exp(-(((e.t - t) / hour) ** 2))),
        ),
    );
  const bars = Array.from({ length: 48 }, (_, i) =>
    score(+start + ((i + 0.5) * (end - start)) / 48),
  );
  const peak = Math.max(...bars);
  return {
    score,
    bars,
    sun,
    events: events
      .filter((e) => e.t + e.r * hour > start && e.t - e.r * hour < end)
      .sort((a, b) => a.t - b.t),
    level: [60, 70, 80].filter((n) => peak >= n).length,
  };
}
// The server receives a fixed coastal reference only, never the user's coordinates.
// Relative local range. Each value describes the leg starting at an extremum.
function tideStrength(batch,date,zone){
  if(!batch?.extremes?.length)return null;
  const day=new Intl.DateTimeFormat("sv-SE",{timeZone:zone}).format;
  const hour=new Intl.DateTimeFormat("en-GB",{timeZone:zone,hour:"2-digit",hourCycle:"h23"}).format;
  const list=batch.extremes.map(e=>({...e,t:Date.parse(e.time)})).sort((a,b)=>a.t-b.t);
  const legs=[];
  for(let i=1;i<list.length;i++){
    const x=list[i-1],y=list[i],dt=y.t-x.t;
    if(x.type===y.type||dt<=0||dt>18*3600000||![x.height,y.height].every(Number.isFinite))continue;
    legs.push({x,y,range:Math.abs(y.height-x.height),date:day(x.t)});
  }
  const mean=legs.reduce((sum,l)=>sum+l.range,0)/legs.length;
  if(!(mean>0)||legs.length<20)return null;
  const byTime=new Map();
  for(const leg of legs){
    leg.value=Math.min(120,Math.round(70*leg.range/mean));
    byTime.set(leg.x.t,leg.value);
  }
  const series=Array.from({length:15},(_,i)=>{
    const key=new Date(Date.parse(date)+(i-7)*86400000).toISOString().slice(0,10);
    const vals=key>=batch.start && key<day(Date.parse(batch.start)+(batch.days||7)*86400000)?legs.filter(l=>l.date===key).map(l=>l.value):[];
    return {key,value:vals.length?Math.round(vals.reduce((s,v)=>s+v,0)/vals.length):null};
  });
  const hours=Array(24).fill(null);
  // Use Chilean civil time, including DST. Never invent a skipped hour.
  for(let t=Date.parse(date);t<Date.parse(date)+30*3600000;t+=3600000){
    if(day(t)!==date)continue;
    const leg=legs.find(l=>l.x.t<=t&&l.y.t>t);
    if(!leg)continue;
    const {x,y,value}=leg;
    const fraction=(1-Math.cos(Math.PI*(t-x.t)/(y.t-x.t)))/2;
    hours[Number(hour(t))]={value,height:x.height+(y.height-x.height)*fraction};
  }
  return {series,byTime,hours,mean};
}
function tideColor(v){
  return v<50?"#78ff58":v<70?"#ffff00":v<90?"#ff8900":"#ff527a";
}
function tideDay(batch, date, zone) {
  if (!batch || !date || !batch.attribution) return [];
  const localDay = new Intl.DateTimeFormat("sv-SE",{timeZone:zone}).format;
  const localTime = new Intl.DateTimeFormat("en-GB",{timeZone:zone,hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format;
  const start = Date.parse(batch.start+"T00:00:00Z");
  const end = start + (batch.days || 7)*86400000;
  if (date < localDay(start) || date >= localDay(end)) return [];
  return batch.extremes.filter(e=>localDay(Date.parse(e.time))===date).map(e=>{
    const [h,m]=localTime(Date.parse(e.time)).split(":").map(Number);
    return {stamp:Date.parse(e.time),i:h+m/60,high:e.type==="high",v:e.height};
  }).sort((a,b)=>a.i-b.i);
}
const tideBatches=new Map();
function getTideBatch(port,refresh) {
  if(!port)return;
  const cached=tideBatches.get(port);
  if(cached && cached.expires>Date.now())return cached.data;
  const entry={expires:Date.now()+30000};
  tideBatches.set(port,entry);
  fetch(flyConfig.url+"/functions/v1/flysea-tides?port="+encodeURIComponent(port),
    {headers:{apikey:flyConfig.key},credentials:"omit"})
    .then(r=>r.ok?r.json():null).then(data=>{
      if(data?.port!==port||!data.attribution||!Array.isArray(data.extremes))return;
      entry.data=data;
      entry.expires=Date.now()+3600000;
      refresh();
    }).catch(()=>{ /* Keep the hourly estimate available. */ });
}
function actividad(el, sites, sea) {
  sites = sites.slice();
  if(sea && Account.uid){
    const seen=Account.prefix+"tides-watch-v2";
    try{
      if(!localStorage.getItem(seen)){
        const notice=document.createElement("p");
        notice.textContent="22 dic 2026 · Mareas incorpora el coeficiente local estimado, su gráfico y el detalle por hora.";
        notice.setAttribute("role","status");
        el.before(notice);
        localStorage.setItem(seen,"1");
        setTimeout(()=>notice.remove(),8500);
      }
    }catch{}
  }
  const tidePorts=sea?sites.filter(s=>["Corral","San Vicente","Tocopilla","Mejillones","Chañaral","Huasco","Los Vilos","Quintero","Constitución","Buchupureo","Pichilemu","Chacao","Castro","Quellón","Chaitén","Puerto Chacabuco","Puerto Natales","Puerto Williams","Curiñanco","Calfuco","Mehuín","Niebla","Puerto Saavedra","Queule","Bahía Mansa","Ancud","Puerto Montt","Talcahuano","Valparaíso","San Antonio","Coquimbo","Caldera","Antofagasta","Iquique","Arica","Punta Arenas"].includes(s[0])):[];let tidePort=null;
  const extra = fetch("./aguas.json")
    .then((r) => r.json())
    .then((rows) => {
      for (const [name, type, lat, lon] of rows) {
        if (
          sea
            ? !["Playa", "Desembocadura"].includes(type)
            : !["Río", "Estero", "Lago", "Laguna"].includes(type)
        )
          continue;
        if (lon < -80 || !Number.isFinite(lat) || !Number.isFinite(lon))
          continue;
        sites.push([name, lat, lon, "", type]);
      }
    })
    .catch(() => {});
  el.classList.add("fishActivity");
  el.innerHTML = `<style>
 .activity-open{overflow:hidden!important}
 html .activity-open .fishActivity{
   --paper:#000;--chrome:#1d1d20;--ink:#fff;--secondary:#bcbcc0;--line:#39393c;--blue:#229aff;--violet:#ae82ff;
   position:fixed;inset:0;z-index:9000;overflow-y:auto;overscroll-behavior:contain;
   background:var(--paper);color:var(--ink);font:16px/1.35 system-ui;
   padding-bottom:calc(114px + env(safe-area-inset-bottom));scroll-padding-top:102px;
 }
 html.light .activity-open .fishActivity{--paper:#fff;--chrome:#f2f2f5;--ink:#161619;--secondary:#58585e;--line:#d1d1d6;--blue:#0069cb;--violet:#7040b4}
 .fishActivity>*{max-width:720px;margin:auto;box-sizing:border-box}
 html body.activity-open .fishActivity button{cursor:pointer;color:var(--blue)!important;background:none!important;font:inherit;width:auto;min-height:40px;border:0;border-radius:0;margin:0;padding:4px 8px}
 .fishActivity .solHead,.fishActivity .solNav{background:var(--chrome);z-index:5}
 .fishActivity .solHead{position:sticky;top:0;padding-top:env(safe-area-inset-top)}
 .fishActivity .tabs,.fishActivity .headline,.fishActivity .dock,.fishActivity .tools{display:flex;align-items:center;justify-content:space-around;border-bottom:1px solid var(--line)}
 html .activity-open .fishActivity .tabs .chosen{color:var(--ink)!important;border-bottom:3px solid var(--violet)!important;font-weight:bold}
 .fishActivity .headline{padding:3px 12px;gap:12px;font-weight:600;font-size:clamp(15px,4.8vw,19px)}
 .fishActivity .headline div:nth-child(2){flex:1}
 .fishActivity .solNav{position:fixed;bottom:0;left:0;right:0;border-top:1px solid var(--line);padding-bottom:env(safe-area-inset-bottom)}
 .fishActivity .dock>*{min-width:0;margin:0;position:relative}
 .fishActivity .solPlace{flex:1}
 html .activity-open .fishActivity .solPlace select{appearance:none;-webkit-appearance:none;color:var(--ink)!important;background:transparent!important;border:0;padding:0 26px 0 12px;width:100%;font:600 16px system-ui;height:40px;margin:0;text-overflow:ellipsis}
 .fishActivity .solPlace::after{content:"▴";position:absolute;right:10px;top:9px;pointer-events:none;color:var(--ink)}
 .fishActivity .datePick{border-left:1px solid var(--line);font-weight:600;padding:8px 0 8px 8px;font-size:14px;white-space:nowrap}
 .fishActivity .datePick input{opacity:0;position:absolute;inset:0;width:100%;height:100%;margin:0}
 .fishActivity .datePick input::-webkit-calendar-picker-indicator{position:absolute;inset:0;width:100%;height:100%}
 html .activity-open .fishActivity .dock button{font-size:22px;color:var(--ink)!important}
 html .activity-open .fishActivity .tools button{color:var(--secondary)!important;font-size:13px;padding:6px}
 html .activity-open .fishActivity .tools button:first-child{color:var(--violet)!important}
 .fishActivity .tools i{display:block;font:20px system-ui}
 .fishActivity .sol{text-align:center;background:var(--paper);color:var(--ink)}
 .fishActivity .sol svg{filter:none!important}
 .fishActivity .fishMark{display:inline-block;width:24px;height:22px;vertical-align:middle;margin:0 1px}
 .fishActivity .heading{text-align:left;font:bold 22px system-ui;padding:11px 16px 20px}
 .fishActivity .today{text-align:left;padding:17px 16px 0;text-transform:uppercase;color:var(--secondary);font-size:13px}
 .fishActivity .cells{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;align-items:center;min-height:62px;border-bottom:1px solid var(--line)}
 .fishActivity .cells>div{position:relative;padding:8px 2px;font-size:clamp(15px,4.5vw,18px)}
 .fishActivity .cells>div+div:before{content:"";position:absolute;bottom:0;left:0;height:16px;border-left:1px solid var(--line)}
 .fishActivity .cells b{font-size:clamp(17px,5vw,21px);font-weight:600}
 html body.activity-open .fishActivity .sol small{display:block;color:var(--secondary)!important;font:12px system-ui;letter-spacing:.015em;text-transform:uppercase;margin-top:4px}
 .fishActivity .periodTitle{border-bottom:1px solid var(--line);padding:8px}
 .fishActivity .focus{color:var(--secondary);line-height:1.55}
 .fishActivity .plot{margin-top:58px;border-block:1px solid var(--line);padding-bottom:14px}
 .fishActivity .solChart{display:block;width:100%;max-height:53vh}
 html .activity-open .fishActivity .zoom{display:block;margin:4px 8% 0 auto;background:var(--chrome)!important;border:1px solid var(--line);border-radius:4px;color:var(--ink)!important;font-size:21px;padding:0 16px;min-height:32px}
 .fishActivity.expanded .plot{position:fixed;inset:0;background:var(--paper);z-index:10;margin:0;display:flex;flex-direction:column;justify-content:center}
 .fishActivity.expanded .solChart{max-height:70dvh}
 .fishActivity .help{margin-top:65px;background:var(--chrome);text-align:left;padding-bottom:28px}
 .fishActivity .helpTitle{padding:12px 18px;border-bottom:1px solid var(--line);color:var(--secondary);font-weight:600}
 .fishActivity .legend{display:grid;grid-template-columns:95px 1fr;padding:7px 18px;color:var(--secondary)}
 .fishActivity .legend>div{color:var(--ink)}
 .fishActivity :is(.solContext,.solLocation,.solWeekly),.fishActivity>small{display:block;padding:14px 16px;background:var(--chrome);border-bottom:1px solid var(--line)}
 .fishActivity summary{cursor:pointer}
 .fishActivity .solLocation input{width:100%}
 </style>
 <div class="solHead">
   <div data-forecast-bar></div>
   <div class="headline"><div class="emblem"></div><div class="caption">ACTIVIDAD DE LOS PECES</div><button data-list aria-label="Ver períodos">☷</button></div>
 </div>
 <label class="solPlace"><select aria-label="Lugar de pesca"></select></label><details class="solLocation"><summary>Buscar otro lugar · GPS</summary><label>Buscar sector<input type="search" placeholder="Nombre del lugar"></label><button type="button">Usar GPS</button></details><small></small>
 <label hidden>Fecha de actividad<select></select></label><div class="solNav" ><button type="button" data-prev aria-label="Día anterior">‹</button><input type="date" aria-label="Elegir día completo" style="flex:1;min-width:0"><button type="button" data-next aria-label="Día siguiente">›</button></div><div class="sol"></div>
 <details class="solContext"><summary>Información ambiental y metodología</summary><p>Estimación orientativa solunar, sin garantía científica de captura. El nivel diario resume el pico horario estimado según fase y pasos lunares, amanecer y atardecer. Los factores ambientales se muestran como contexto y no modifican el índice.</p>
 <p class="env"></p><a href="https://open-meteo.com/" target="_blank" rel="noopener">Modelos Open-Meteo</a></details>`;
  const [place, day] = el.querySelectorAll("select"),
    box = el.querySelector(".sol"),
    note = el.querySelector("small"),
    env = el.querySelector(".env");
  const search = el.querySelector("input");
  const calendar=el.querySelector("input[type=date]");
  const nav=el.querySelector(".solNav");
  const locationLabel=el.querySelector(".solPlace"),locationDetails=el.querySelector(".solLocation");
  const dock=document.createElement("div");
  dock.className="dock";
  dock.innerHTML='<div class="datePick"><span></span></div>';
  const datePick=dock.firstChild;
  datePick.append(calendar);
  dock.prepend(locationLabel,nav.querySelector("[data-prev]"));
  dock.append(nav.querySelector("[data-next]"));
  nav.append(dock);
  nav.insertAdjacentHTML("beforeend",`<div class="tools">
   <button data-start><i>⌁</i>Previsión</button>
   <button data-map><i>⌖</i>Lugar</button>
   <button data-week><i>▦</i>Semana</button>
   <button data-env><i>☼</i>${sea?'Mar':'Mosca'}</button>
   <button data-menu><i>☰</i>Menú</button></div>`);
  locationDetails.append(note);
  el.append(locationDetails);
  const jump=selector=>{
    const target=el.querySelector(selector);
    if(!target)return;
    if(target.tagName==="DETAILS")target.open=true;
    target.scrollIntoView({block:"start"});
  };
  el.querySelector("[data-list]").onclick=()=>jump(".periodList");
  let pressureRows=[], menuReadings={}, menuTimes=[], menuFieldTimes={}, solarDay=null, summaryHour=new Date().getHours();
  let riverSeries=null,marineReference=null,marineReferenceLabel="",detailLoaders={},forecastVariable={},detailStatus={probability:"idle",air:"idle",windSea:"idle"};
  const extraForecastTabs=new Set(["Oleaje","Caudal","Viento","Tiempo","Mar","Agua dulce","Probabilidad","Aire"]);
  const forecastSpecs={
   "Oleaje":[["wave_height","Altura significativa","m"],["wave_period","Período medio","s"],["wave_direction","Oleaje desde","°"],["swell_wave_height","Mar de fondo","m"],["swell_wave_period","Período de fondo","s"],["swell_wave_direction","Mar de fondo desde","°"],["wind_wave_height","Ola de viento","m"],["wind_wave_period","Período de viento","s"],["wind_wave_direction","Ola de viento desde","°"],["secondary_swell_wave_height","Mar de fondo secundario","m"],["secondary_swell_wave_period","Período secundario","s"],["secondary_swell_wave_direction","Origen secundario","°"]],
   "Caudal":[["river_discharge","Caudal modelado","m³/s"],["rain","Precipitación horaria","mm"],["precipitation_probability","Prob. precipitación","%"]],
   "Viento":[["wind_speed_10m","Velocidad a 10 m","km/h"],["wind_gusts_10m","Ráfagas","km/h"],["wind_direction_10m","Viento desde","°"]],
   "Tiempo":[["weather_code","Condición prevista","WMO"],["temperature_2m","Temperatura del aire","°C"],["apparent_temperature","Sensación térmica","°C"],["relative_humidity_2m","Humedad relativa","%"],["cloud_cover","Nubosidad","%"],["rain","Lluvia horaria","mm"],["precipitation_probability","Prob. precipitación","%"],["visibility","Visibilidad","m"],["dew_point_2m","Punto de rocío","°C"],["uv_index","Índice UV",""],["surface_pressure","Presión","hPa"],["shortwave_radiation","Radiación solar","W/m²"]],
   "Mar":[["sea_surface_temperature","Temperatura superficial del mar","°C"],["ocean_current_velocity","Velocidad corriente","km/h"],["ocean_current_direction","Corriente hacia","°"],["sea_level_height_msl","Nivel del mar modelado","m"],["wave_height","Oleaje significativo","m"],["wave_period","Período medio","s"]],
   "Agua dulce":[["river_discharge","Caudal modelado","m³/s"],["temperature_2m","Temperatura del aire","°C"],["rain","Lluvia horaria","mm"],["relative_humidity_2m","Humedad","%"]],
   "Probabilidad":[["prob_clear","Despejado (≤20% nubes)","%"],["prob_cloud","Cubierto (≥80% nubes)","%"],["prob_rain","Lluvia (≥0,1 mm)","%"],["prob_storm","Tormenta (código WMO)","%"],["prob_fog","Niebla (visibilidad <1 km)","%"],["prob_wind","Viento fuerte (≥35 km/h)","%"],["prob_snow","Nieve (≥0,1 cm)","%"],["prob_freeze","Helada (aire ≤0 °C)","%"],["precipitation_probability","Prob. precipitación · modelo","%"]],
   "Aire":[["us_aqi","Índice AQI (EE. UU.)",""],["ozone","O₃ · Ozono","µg/m³"],["carbon_monoxide","CO · Monóxido de carbono","µg/m³"],["nitrogen_dioxide","NO₂ · Dióxido de nitrógeno","µg/m³"],["sulphur_dioxide","SO₂ · Dióxido de azufre","µg/m³"],["pm2_5","PM2,5 · Partículas finas","µg/m³"],["pm10","PM10 · Partículas","µg/m³"]]
  };
  const weatherLabels={0:"Despejado",1:"Mayormente despejado",2:"Parcialmente nublado",3:"Cubierto",45:"Niebla",48:"Niebla helada",51:"Llovizna ligera",53:"Llovizna",55:"Llovizna intensa",56:"Llovizna helada",57:"Llovizna helada intensa",61:"Lluvia ligera",63:"Lluvia",65:"Lluvia intensa",66:"Lluvia helada",67:"Lluvia helada intensa",71:"Nevada ligera",73:"Nevada",75:"Nevada intensa",77:"Granos de nieve",80:"Chubascos ligeros",81:"Chubascos",82:"Chubascos intensos",85:"Chubascos de nieve",86:"Nevada intensa",95:"Tormenta",96:"Tormenta con granizo",97:"Tormenta intensa",99:"Tormenta con granizo intenso"};
  function forecastValue(key,hour){
   const values=menuReadings[key]||[],times=menuFieldTimes[key]||[];
   if(values.length===1&&times[0]&&!times[0].includes("T"))return values[0];
   const i=times.findIndex(t=>String(t).slice(11,13)===String(hour).padStart(2,"0"));
   return i>=0?values[i]:null;
  }
  function displayForecast(key,value,unit){
   if(!Number.isFinite(value))return "—";
   if(key==="weather_code")return weatherLabels[value]||"Código "+value;
   if(unit==="°"){const cardinal=["N","NNE","NE","ENE","E","ESE","SE","SSE","S","SSO","SO","OSO","O","ONO","NO","NNO"][Math.round(((value%360)+360)%360/22.5)%16];return Math.round(value)+"° "+cardinal;}
   if(key==="visibility")return value>=1000?(value/1000).toLocaleString("es-CL",{maximumFractionDigits:1})+" km":Math.round(value)+" m";
   return value.toLocaleString("es-CL",{maximumFractionDigits:unit==="m"?2:1})+(unit?" "+unit:"");
  }
  function aqLabel(v){return !Number.isFinite(v)?"Sin información":v<=50?"Buena":v<=100?"Moderada":v<=150?"Poco saludable para grupos sensibles":v<=200?"Poco saludable":v<=300?"Muy poco saludable":"Peligrosa";}
  function forecastNotes(name){
   if(name==="Oleaje"||name==="Mar")return "Modelo marino Open-Meteo · "+marineReferenceLabel+(name==="Mar"&&tidePort?" · nivel del mar: "+tidePort[0]:"")+". Las alturas son significativas, no máximas individuales. El nivel es respecto al nivel medio global; no sustituye tablas oficiales ni sirve para navegación costera.";
   if(name==="Caudal"||name==="Agua dulce")return "Caudal diario modelado por GloFAS para el río principal de una celda cercana (~5 km), cuando existe cobertura fluvial. No equivale al nivel ni temperatura del agua ni a una medición local; en lagos no se inventan mediciones. Tiempo: Open-Meteo.";
   if(name==="Probabilidad")return "Porcentaje de miembros disponibles del ensamble GFS 0,25° que cumplen el umbral indicado, con un mínimo de 10 miembros. La probabilidad de precipitación del modelo se muestra por separado. No son probabilidades de captura ni avisos oficiales.";
   if(name==="Aire")return "Estimación de CAMS Global (~45 km) / Open-Meteo. AQI de EE. UU.; no es el ICAP chileno ni una medición de estación.";
   return "Pronóstico meteorológico modelado por Open-Meteo, en hora local del lugar. Las direcciones del viento indican de dónde viene.";
  }
  function ensureForecastDetails(name){const key=name==="Probabilidad"?"probability":name==="Aire"?"air":name==="Viento"&&sea?"windSea":null;if(key&&detailStatus[key]==="idle"&&detailLoaders[key])detailLoaders[key]();}
  // Derived presentation of modeled wave heights; do not imply observations or upper bounds.
  const douglasStates=[
   ["Mar en calma","0 m"],["Mar rizada",">0–0,1 m"],["Marejadilla","0,1–0,5 m"],["Marejada","0,5–1,25 m"],["Fuerte marejada","1,25–2,5 m"],["Gruesa","2,5–4 m"],["Muy gruesa","4–6 m"],["Arbolada","6–9 m"],["Montañosa","9–14 m"],["Enorme","≥14 m"]
  ];
  const douglasColors=["#819dac","#41bddc","#36b0e2","#419ee4","#5487dc","#b778e5","#df8151","#ee714f","#de4b59","#bd3454"];
  function douglasLevel(v){if(!Number.isFinite(v)||v<0)return null;if(v===0)return 0;return v<.1?1:v<.5?2:v<1.25?3:v<2.5?4:v<4?5:v<6?6:v<9?7:v<14?8:9;}
  function waveNumber(v,d=1){return Number.isFinite(v)&&v>=0?v.toLocaleString("es-CL",{minimumFractionDigits:d,maximumFractionDigits:d}):"—";}
  const waveCardinal=v=>Number.isFinite(v)?["N","NNE","NE","ENE","E","ESE","SE","SSE","S","SSO","SO","OSO","O","ONO","NO","NNO"][Math.round(((v%360)+360)%360/22.5)%16]:"—";
  const waveNS="http://www.w3.org/2000/svg";
  function waveElement(tag,css,txt){const e=document.createElement(tag);if(css)e.style.cssText=css;if(txt!==undefined)e.textContent=txt;return e;}
  function waveSvg(box,label){const e=document.createElementNS(waveNS,"svg");e.setAttribute("viewBox",box);e.setAttribute("role","img");e.setAttribute("aria-label",label);e.style.cssText="display:block;width:100%;height:auto";return e;}
  function waveNode(parent,tag,attrs,txt){const e=document.createElementNS(waveNS,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);if(txt!==undefined)e.textContent=txt;parent.append(e);return e;}
  function waveTitle(text){return waveElement("h3","font-size:clamp(18px,5vw,23px);margin:14px 0 10px;font-weight:700",text);}
  function waveDirectionSvg(dir){
   const svg=waveSvg("0 0 126 126",Number.isFinite(dir)?"Origen "+waveCardinal(dir)+"; flecha hacia "+waveCardinal(dir+180):"Dirección sin datos");
   waveNode(svg,"circle",{cx:63,cy:63,r:54,stroke:"currentColor","stroke-opacity":.25,fill:"none","stroke-width":1.5});
   for(const [x,y,label] of [[63,21,"N"],[107,68,"E"],[63,111,"S"],[19,68,"O"]])waveNode(svg,"text",{x,y,"text-anchor":"middle","font-size":11,fill:"currentColor",opacity:.8},label);
   if(Number.isFinite(dir)){
    const g=waveNode(svg,"g",{transform:"rotate("+((dir+180)%360)+" 63 63)"});
    waveNode(g,"path",{d:"M63 30 L51 61 L60 57 L60 93 L66 93 L66 57 L75 61 Z",fill:"#38cfe6"});
   }else waveNode(svg,"text",{x:63,y:68,"text-anchor":"middle",fill:"currentColor","font-size":20},"—");
   waveNode(svg,"circle",{cx:63,cy:63,r:3,fill:"currentColor",opacity:.5});return svg;
  }
  function wavePeriodSvg(period){
   const svg=waveSvg("0 0 126 126",Number.isFinite(period)?"Período medio "+waveNumber(period)+" segundos":"Período sin datos");
   const xy=(n,r)=>{const a=(-135+270*n/20)*Math.PI/180;return [63+r*Math.sin(a),63-r*Math.cos(a)];};
   const arc=(from,to,r)=>{const a=xy(from,r),b=xy(to,r);return "M"+a.join(" ")+" A"+r+" "+r+" 0 "+((to-from)>13.333?1:0)+" 1 "+b.join(" ");};
   waveNode(svg,"path",{d:arc(0,20,46),fill:"none",stroke:"currentColor","stroke-opacity":.16,"stroke-width":10,"stroke-linecap":"round"});
   for(const n of [0,5,10,15,20]){const a=xy(n,35),b=xy(n,39);waveNode(svg,"line",{x1:a[0],y1:a[1],x2:b[0],y2:b[1],stroke:"currentColor",opacity:.65});const t=xy(n,28);waveNode(svg,"text",{x:t[0],y:t[1]+3,"font-size":9,"text-anchor":"middle",fill:"currentColor"},n===20?"20+":n);}
   if(Number.isFinite(period)&&period>=0){if(period>0)waveNode(svg,"path",{d:arc(0,Math.min(20,period),46),fill:"none",stroke:"#38cfe6","stroke-width":10,"stroke-linecap":"round"});const n=xy(Math.min(20,period),32);waveNode(svg,"line",{x1:63,y1:63,x2:n[0],y2:n[1],stroke:"#38cfe6","stroke-width":3.5,"stroke-linecap":"round"});}
   waveNode(svg,"circle",{cx:63,cy:63,r:4,fill:"#38cfe6"});return svg;
  }
  function makeWavePanel(onChooseHour){
   const overview=waveElement("div","margin:8px 0 14px;border:1px solid #8885;border-radius:16px;overflow:hidden");
   overview.dataset.waveOverview="";
   const hours=waveElement("section","margin:18px 0");hours.dataset.waveHourly="";
   const help=waveElement("section","margin:22px 0 4px;font-size:14px;line-height:1.48");help.dataset.waveHelp="";
   const head=waveElement("div","padding:14px 12px 6px");const caption=waveElement("div","font-size:12px;letter-spacing:.04em;opacity:.75");
   const stateTitle=waveTitle("Estado del oleaje");stateTitle.style.margin="7px 0 0";head.append(caption,stateTitle);
   const body=waveElement("div","padding:4px 10px 12px");overview.append(head,body);
   const gridStyle="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));text-align:center;gap:4px";
   const mkValue=(v,lab)=>{const e=waveElement("div","padding:7px 2px 8px;min-width:0");e.append(waveElement("strong","display:block;font-size:clamp(18px,5.5vw,28px);line-height:1.1;font-variant-numeric:tabular-nums",v),waveElement("span","display:block;margin-top:5px;font-size:11px;line-height:1.25;opacity:.8",lab));return e;};
   const tbody=waveElement("div","border:1px solid #8885;border-radius:12px;overflow:hidden;font-variant-numeric:tabular-nums");const rowStyle="display:grid;grid-template-columns:.65fr 1.15fr 1.15fr .65fr .85fr;align-items:center;gap:3px;width:100%;box-sizing:border-box;text-align:center;padding:10px 4px";
   hours.append(waveTitle("Previsión de oleaje"),waveElement("p","font-size:12px;opacity:.78;margin:4px 0 10px","Selecciona una hora para consultar su estado. Hs = altura significativa; P = período medio."),tbody);
   const heading=waveElement("div",rowStyle+";font-size:11px;font-weight:700;background:#8882");for(const t of ["Hora","Origen","Hs (m)","Estado","P (s)"])heading.append(waveElement("span","min-width:0",t));tbody.append(heading);
   const rows=[];
   const allHs=Array.from({length:24},(_,i)=>forecastValue("wave_height",i)).filter(v=>Number.isFinite(v)&&v>=0);const max=Math.max(0.1,...allHs);
   for(let h=0;h<24;h++){
    const hs=forecastValue("wave_height",h),dir=forecastValue("wave_direction",h),p=forecastValue("wave_period",h),level=douglasLevel(hs);
    const row=waveElement("button",rowStyle+";border:0;border-top:1px solid #8883;border-radius:0;background:transparent;color:inherit;min-height:43px;font:inherit;font-size:clamp(12px,3.6vw,15px)");row.type="button";row.dataset.waveHour=String(h);row.setAttribute("aria-label",String(h).padStart(2,"0")+":00, "+(level===null?"sin datos":douglasStates[level][0]));
    row.append(waveElement("span","white-space:nowrap",h+" h"));
    const origin=waveElement("span","display:flex;align-items:center;justify-content:center;gap:2px;min-width:0");origin.append(waveElement("span","white-space:nowrap",waveCardinal(dir)));
    if(Number.isFinite(dir))origin.append(waveElement("span","display:inline-block;color:#38cfe6;transform:rotate("+((dir+180)%360)+"deg);font-size:15px;line-height:1","▲"));row.append(origin);
    const height=waveElement("span","display:flex;justify-content:center;align-items:center;gap:4px;min-width:0");height.append(waveElement("span","white-space:nowrap",waveNumber(hs)));if(level!==null)height.append(waveElement("span","display:inline-block;width:clamp(5px,2.8vw,13px);height:"+Math.max(3,Math.round(25*hs/max))+"px;background:"+douglasColors[level]+";border-radius:2px;flex-shrink:0"));row.append(height,waveElement("strong","color:"+(level===null?"inherit":douglasColors[level]),level===null?"—":String(level)),waveElement("span","white-space:nowrap",waveNumber(p)));row.onclick=()=>onChooseHour(h);tbody.append(row);rows.push(row);
   }
   const label=waveTitle("Ayuda");help.append(label);
   for(const [t,desc] of [["Origen de las olas","El texto indica de dónde vienen las olas (grados desde el norte); la flecha indica hacia dónde avanzan."],["Período de oleaje","Tiempo medio entre crestas sucesivas, en segundos. Un período largo puede aumentar el impacto en la costa; el indicador muestra segundos, no una calificación de seguridad."],["Alturas de las olas","Hs es el promedio del tercio de olas más altas. La altura frecuente se aproxima a la mitad de Hs; las olas individuales grandes pueden alcanzar aproximadamente el doble de Hs, e incluso superarlo. Son estimaciones estadísticas, no una altura máxima garantizada."]])help.append(waveElement("h4","font-size:15px;margin:15px 0 4px",t),waveElement("p","margin:4px 0 10px;opacity:.85",desc));
   help.append(waveElement("h4","font-size:16px;margin:18px 0 8px","Escala Douglas · estado del mar"));
   const dt=waveElement("div","border:1px solid #8885;border-radius:10px;overflow:hidden");
   douglasStates.forEach(([name,range],i)=>{const r=waveElement("div","display:grid;grid-template-columns:24px minmax(0,1.25fr) minmax(0,1fr);gap:6px;align-items:center;padding:9px 8px;border-bottom:1px solid #8883;font-size:13px");r.append(waveElement("strong","color:"+douglasColors[i],String(i)),waveElement("span","",name),waveElement("span","text-align:right",range));dt.append(r);});help.append(dt);
   const caution=waveElement("p","padding:12px;border-left:3px solid #efa04e;background:#efa04e18;border-radius:6px;margin:14px 0","⚠ La previsión corresponde a aguas abiertas. En la costa la profundidad, el fondo, corrientes y orientación de la playa pueden alterar mucho el oleaje. No determina si es seguro pescar o navegar; consulta avisos marítimos oficiales.");
   help.append(caution,waveElement("p","font-size:12px;opacity:.75","Referencias: Organización Meteorológica Mundial (estado del mar), NOAA/NWS (alturas significativas y olas individuales). Datos de Open-Meteo."));
   function update(hour){
    caption.textContent=calendar.value+" · "+String(hour).padStart(2,"0")+":00 · modelo";
    const hs=forecastValue("wave_height",hour),dir=forecastValue("wave_direction",hour),period=forecastValue("wave_period",hour),level=douglasLevel(hs),valid=level!==null;
    body.replaceChildren();
    if(valid){
     const svg=waveSvg("0 0 330 94","Ilustración: altura frecuente, significativa y ola grande estimada");
     const scale=Math.max(.16,2*hs);
     for(const [i,f] of [.5,1,2].entries()){
      const x=i*110,amp=hs===0?0:Math.min(75,Math.max(2,75*hs*f/scale)),y=91-amp;
      waveNode(svg,"path",{d:"M"+x+" 91 C"+(x+20)+" 91 "+(x+34)+" "+y+" "+(x+63)+" "+y+" C"+(x+83)+" "+y+" "+(x+100)+" "+(y+amp*.18)+" "+(x+104)+" "+(y+amp*.35)+" C"+(x+78)+" "+(y+amp*.19)+" "+(x+73)+" 91 "+(x+110)+" 91 L"+(x+110)+" 94 L"+x+" 94 Z",fill:["#7be6f4","#38cfe6","#199ed1"][i]});
     }
     body.append(svg);
    }
    const heights=waveElement("div",gridStyle+";background:#36c9e51e;border-radius:9px;padding:6px 0;border:1px solid #36c9e544");
    heights.append(mkValue(valid?"≈ "+waveNumber(hs*.5)+" m":"—","FRECUENTE EST."),mkValue(valid?waveNumber(hs)+" m":"—","ALTURA SIG."),mkValue(valid?"≈ "+waveNumber(hs*2)+" m":"—","OLA GRANDE EST."));body.append(heights,waveElement("p","margin:5px 0 10px;font-size:11px;opacity:.8;text-align:center","Esquema de proporciones; una ola individual puede superar 2 × Hs."));
    const meters=waveElement("div","display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;text-align:center");
    for(const [svg,val,lab] of [[waveDirectionSvg(dir),Number.isFinite(dir)?waveCardinal(dir)+" "+Math.round(dir)+"°":"—","ORIGEN · flecha de avance"],[wavePeriodSvg(period),Number.isFinite(period)?waveNumber(period)+" s":"—","PERÍODO MEDIO"]]){const cell=waveElement("div","min-width:0;border:1px solid #8884;border-radius:12px;padding:7px 4px");const dial=waveElement("div","max-width:122px;margin:0 auto");dial.append(svg);cell.append(dial,mkValue(val,lab));meters.append(cell);}body.append(meters);
    const sea=waveElement("div","margin-top:14px;border-top:1px solid #8884;padding:10px 0 0");sea.append(waveElement("div","font-size:12px;font-weight:700;opacity:.83;margin-bottom:7px","ESTADO DEL MAR · DOUGLAS"));
    const scale=waveElement("div","display:grid;grid-template-columns:repeat(10,minmax(0,1fr));gap:3px;text-align:center");douglasStates.forEach(([name,range],i)=>{const cell=waveElement("div","min-width:0");cell.append(waveElement("div","height:8px;border-radius:2px;background:"+(level!==null&&i<=level?douglasColors[i]:"#8883")),waveElement("span","display:inline-flex;align-items:center;justify-content:center;border:1px solid "+(i===level?douglasColors[i]:"transparent")+";color:"+(i===level?douglasColors[i]:"inherit")+";border-radius:50%;width:23px;height:23px;font-size:12px;margin-top:5px",String(i)));cell.title=name+" · "+range;scale.append(cell);});sea.append(scale,waveElement("div","text-align:center;font-size:clamp(16px,4.8vw,23px);font-weight:650;padding:10px 0 2px",level===null?"Sin datos":level+" · "+douglasStates[level][0]));body.append(sea);
    rows.forEach((r,i)=>{r.style.background=i===hour?"#9461ef22":"transparent";r.setAttribute("aria-pressed",String(i===hour));});
   }
   return {overview,hours,help,update};
  }
  // Beaufort is a sustained-wind classification. Gust conversions are equivalent speeds only.
  const beaufortLimits=[0,1,6,12,20,29,39,50,62,75,89,103,118];
  const beaufortNames=["Calma","Ventolina","Flojito","Flojo","Bonancible","Fresquito","Fresco","Frescachón","Temporal","Temporal fuerte","Temporal duro","Temporal muy duro","Huracanado"];
  const windLandEffects=["El humo asciende casi verticalmente.","El humo indica la dirección del aire.","Se mueven las hojas y se siente el viento en la cara.","Hojas y ramillas en movimiento.","Se levantan polvo y papeles; se mueven ramas pequeñas.","Oscilan árboles pequeños.","Se mueven ramas grandes.","Se balancean árboles enteros; caminar contra el viento cuesta.","Pueden romperse ramillas.","Posibles daños ligeros en estructuras.","Posibles daños en árboles y edificios.","Posibles daños generalizados.","Viento excepcionalmente intenso y destructivo."];
  const windSeaEffects=["Superficie casi lisa.","Ondulaciones pequeñas.","Olas pequeñas con crestas sin espuma.","Empiezan a aparecer crestas blancas.","Olas con numerosas crestas blancas.","Olas moderadas con espuma.","Olas mayores y espuma más extensa.","Mar agitada, espuma arrastrada por el viento.","Olas altas y bandas de espuma.","Olas muy altas y espuma densa.","Mar muy gruesa; espuma en suspensión.","Visibilidad reducida por espuma.","Mar extrema; visibilidad muy reducida."];
  function beaufort(v){if(!Number.isFinite(v)||v<0)return null;const rounded=Math.round(v);return beaufortLimits.reduce((n,b,i)=>rounded>=b?i:n,0);}
  function windColor(b){return b===null?"#888":b===0?"#9aafb9":b<=3?"#51c76e":b<=6?"#f49b35":b<=9?"#ef486b":"#a472f0";}
  function windConvert(v,unit){if(!Number.isFinite(v)||v<0)return "—";return unit==="Beaufort"?String(beaufort(v)):waveNumber(unit==="m/s"?v/3.6:unit==="nudos"?v/1.852:v,unit==="km/h"?0:1);}
  let windUnit="km/h",windSeaGrid=null,windLandGrid=null;
  function windDial(b){
   const svg=waveSvg("0 0 126 126",b===null?"Fuerza sin datos":"Fuerza Beaufort "+b);
   const pt=(x,r)=>{const a=(-135+270*x/12)*Math.PI/180;return [63+r*Math.sin(a),63-r*Math.cos(a)];};
   for(let i=0;i<13;i++){const a=pt(Math.max(0,i-.47),46),z=pt(Math.min(12,i+.47),46);waveNode(svg,"path",{d:"M"+a.join(" ")+" A46 46 0 0 1 "+z.join(" "),fill:"none",stroke:windColor(i),"stroke-width":9,"stroke-opacity":b===null?.25:.9});}
   for(const v of [0,3,6,9,12]){const p=pt(v,32);waveNode(svg,"text",{x:p[0],y:p[1]+3,fill:"currentColor","font-size":9,"text-anchor":"middle"},v);}
   if(b!==null){const p=pt(b,37);waveNode(svg,"line",{x1:63,y1:63,x2:p[0],y2:p[1],stroke:"currentColor","stroke-width":3.2,"stroke-linecap":"round"});}
   waveNode(svg,"circle",{cx:63,cy:63,r:4,fill:"currentColor"});return svg;
  }
  function makeWindPanel(onChooseHour){
   const overview=waveElement("div","margin:6px 0 12px");overview.dataset.windOverview="";
   const hourly=waveElement("section","margin:18px 0");hourly.dataset.windHourly="";
   const help=waveElement("section","margin:24px 0;font-size:14px;line-height:1.45");help.dataset.windHelp="";
   const modes=sea?["land","sea"]:["land"], keys=["wind_speed_10m","wind_gusts_10m","wind_direction_10m"];
   const get=(mode,i,h)=>forecastValue((mode==="sea"?"sea_":"")+keys[i],h);
   const units=["km/h","m/s","nudos","Beaufort"],buttons=[];
   const toolbar=waveElement("div","display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px;margin:8px 0 12px");toolbar.setAttribute("aria-label","Unidades de viento");
   function textValue(v,l){const e=waveElement("div","min-width:0;padding:8px 2px;text-align:center");e.append(waveElement("strong","display:block;font-size:clamp(18px,5.4vw,25px);font-variant-numeric:tabular-nums",v),waveElement("small","display:block;font-size:11px;opacity:.8;margin-top:4px",l));return e;}
   function bar(b){const e=waveElement("div","display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:2px;margin:8px auto 0;max-width:150px");for(let j=1;j<=12;j++)e.append(waveElement("i","height:7px;background:"+(b!==null&&j<=b?windColor(b):"#8883")+";border-radius:2px"));return e;}
   function speeds(v,title,gust=false){const b=beaufort(v),block=waveElement("div","border-top:1px solid #8884;padding:10px 8px");
    block.append(waveElement("div","text-align:center;font-size:12px;font-weight:700;opacity:.8",title));
    const g=waveElement("div","display:grid;grid-template-columns:repeat(3,minmax(0,1fr));text-align:center;gap:3px");g.append(textValue(windConvert(v,"km/h"),"km/h"),textValue(windConvert(v,"m/s"),"m/s"),textValue(windConvert(v,"nudos"),"nudos"));block.append(g,bar(b));
    if(gust)block.append(waveElement("p","font-size:11px;opacity:.75;text-align:center;margin:5px 0 0","Equiv. velocidad: "+(b===null?"—":b+" Bft")+" · ráfaga, no viento sostenido"));
    return block;
   }
   function card(mode,h){
    const v=get(mode,0,h),gust=get(mode,1,h),dir=get(mode,2,h),b=beaufort(v);
    const c=waveElement("section","border:1px solid #8885;border-radius:15px;overflow:hidden;margin-bottom:12px");c.dataset.windMode=mode;
    const title=waveElement("div","padding:12px 10px 4px");title.append(waveElement("small","display:block;font-size:12px;opacity:.75",calendar.value+" · "+String(h).padStart(2,"0")+":00 · previsto"),waveTitle(mode==="sea"?"Estado en mar abierto":"Estado en tierra"));
    if(mode==="sea"){const status=detailStatus.windSea,ref=windSeaGrid&&Number.isFinite(windSeaGrid.lat)&&Number.isFinite(windSeaGrid.lon)?" · celda "+windSeaGrid.lat.toFixed(2)+", "+windSeaGrid.lon.toFixed(2):"";title.append(waveElement("p","font-size:12px;opacity:.8;margin:0 0 6px",status==="loading"?"Consultando viento marino…":status==="error"?"Viento marino no disponible para la fecha.":"Referencia marina: "+marineReferenceLabel+ref));if(windSeaGrid&&windLandGrid&&Math.abs(windSeaGrid.lat-windLandGrid.lat)<.001&&Math.abs(windSeaGrid.lon-windLandGrid.lon)<.001)title.append(waveElement("p","font-size:12px;opacity:.8;margin:0","La resolución del modelo coincide con la celda terrestre."));}
    c.append(title,waveElement("div","border-block:1px solid #8884;padding:10px;font-size:clamp(18px,5vw,24px);font-weight:700;text-align:center;color:"+(b===null?"inherit":windColor(b)),b===null?"Sin datos":b+" · "+beaufortNames[b]));
    const gauges=waveElement("div","display:grid;grid-template-columns:repeat(2,minmax(0,1fr));text-align:center;gap:6px;padding:8px");
    for(const [svg,val,lab] of [[waveDirectionSvg(dir),Number.isFinite(dir)?waveCardinal(dir)+" "+Math.round(dir)+"°":"—","ORIGEN · flecha de avance"],[windDial(b),b===null?"—":String(b),"FUERZA BEAUFORT"]]){const cell=waveElement("div","min-width:0");const dial=waveElement("div","max-width:130px;margin:auto");dial.append(svg);cell.append(dial,textValue(val,lab));gauges.append(cell);}c.append(gauges,speeds(v,"VIENTO A 10 M"));
    if(b!==null)c.append(waveElement("p","padding:5px 12px 12px;font-size:13px;opacity:.84;margin:0","Efecto orientativo: "+(mode==="sea"?windSeaEffects[b]:windLandEffects[b])));
    c.append(speeds(gust,"RÁFAGAS",true));return c;
   }
   hourly.append(waveTitle("Previsión de viento"),waveElement("p","font-size:12px;opacity:.8;margin:0 0 8px","Por hora: dirección, velocidad y ráfaga. Toca una hora para seleccionarla."),toolbar);
   const table=waveElement("div","border:1px solid #8885;border-radius:12px;overflow:hidden;font-variant-numeric:tabular-nums");hourly.append(table);
   const rowStyle="display:grid;grid-template-columns:"+ (sea?".65fr 1.5fr 1.5fr":".65fr 2fr")+";align-items:center;gap:2px;width:100%;text-align:center;box-sizing:border-box;padding:7px 4px";
   const header=waveElement("div",rowStyle+";font-size:11px;font-weight:700;background:#8882");header.append(waveElement("span","","HORA"));for(const m of modes)header.append(waveElement("span","",m==="sea"?"VIENTO EN MAR":"VIENTO EN TIERRA"));table.append(header);
   const rows=[];
   for(let h=0;h<24;h++){const row=waveElement("button",rowStyle+";border:0;border-top:1px solid #8883;border-radius:0;background:transparent;color:inherit;min-height:49px;font:inherit;font-size:clamp(11px,3.5vw,14px)");row.type="button";row.dataset.windHour=String(h);row.onclick=()=>onChooseHour(h);table.append(row);rows.push(row);}
   function drawRows(h){
    buttons.forEach((b,i)=>{const active=units[i]===windUnit;b.style.background=active?"#38cfe6":"#8882";b.style.color=active?"#15252d":"inherit";b.setAttribute("aria-pressed",String(active));});
    let max=.1;for(const m of modes)for(let i=0;i<24;i++)for(let k=0;k<2;k++){const v=get(m,k,i);if(Number.isFinite(v))max=Math.max(max,v);}
    for(const [i,row] of rows.entries()){row.replaceChildren(waveElement("span","white-space:nowrap",i+" h"));row.style.background=i===h?"#9461ef22":"transparent";row.setAttribute("aria-pressed",String(i===h));
     for(const mode of modes){const v=get(mode,0,i),gust=get(mode,1,i),dir=get(mode,2,i);
      const cell=waveElement("span","display:grid;grid-template-columns:minmax(0,.8fr) minmax(0,1.25fr);align-items:center;gap:3px;min-width:0");
      const origin=waveElement("span","display:flex;flex-direction:column;align-items:center;gap:4px;min-width:0");origin.append(waveElement("span","white-space:nowrap",waveCardinal(dir)));if(Number.isFinite(dir))origin.append(waveElement("i","display:inline-block;color:#38cfe6;font-style:normal;transform:rotate("+((dir+180)%360)+"deg)","▲"));cell.append(origin);
      const nums=waveElement("span","display:grid;gap:3px;min-width:0");for(const [x,isGust] of [[v,false],[gust,true]]){const line=waveElement("span","display:grid;grid-template-columns:30px minmax(0,1fr);gap:3px;align-items:center;min-width:0;text-align:right;opacity:"+(isGust?.76:1));line.append(waveElement("span","white-space:nowrap",windConvert(x,windUnit)));if(Number.isFinite(x))line.append(waveElement("span","display:block;width:"+Math.max(3,Math.min(100,x/max*100))+"%;height:11px;border-radius:2px;background:"+windColor(beaufort(x))));nums.append(line);}cell.append(nums);row.append(cell);
     }
    }
   }
   for(const u of units){const b=waveElement("button","min-width:0;padding:10px 2px;border:1px solid #8884;border-radius:7px;background:#8882;font:inherit;font-size:clamp(11px,3.4vw,14px);color:inherit",u);b.type="button";b.onclick=()=>{windUnit=u;drawRows(summaryHour);};toolbar.append(b);buttons.push(b);}
   help.append(waveTitle("Ayuda"));
   for(const [t,d] of [["Dirección","El nombre cardinal es el origen; la flecha señala hacia dónde sopla."],["Velocidad","Viento previsto a 10 metros. La escala Beaufort clasifica la intensidad sostenida; es orientativa cuando se aplica a un modelo."],["Ráfagas","Picos de velocidad previstos durante el intervalo anterior. El segundo valor de cada fila es la ráfaga; su equivalente Beaufort no representa fuerza sostenida."],["Tierra y mar","Tierra usa el pronóstico del lugar; en pesca marítima el segundo pronóstico pide una celda de mar de la referencia costera. La resolución del modelo puede coincidir o no reflejar exactamente el punto."]])help.append(waveElement("h4","margin:12px 0 4px;font-size:15px",t),waveElement("p","margin:4px 0 10px;opacity:.85",d));
   help.append(waveElement("h4","margin:16px 0 8px;font-size:16px","Escala Beaufort · 0–12"));
   const scale=waveElement("div","border:1px solid #8885;border-radius:10px;overflow:hidden");
   const knots=["<1","1–3","4–6","7–10","11–16","17–21","22–27","28–33","34–40","41–47","48–55","56–63","≥64"];
   const ms=["<0,3","0,3–1,5","1,6–3,3","3,4–5,4","5,5–7,9","8,0–10,7","10,8–13,8","13,9–17,1","17,2–20,7","20,8–24,4","24,5–28,4","28,5–32,6","≥32,7"];
   beaufortNames.forEach((n,i)=>{const row=waveElement("div","display:grid;grid-template-columns:24px minmax(0,1.2fr) minmax(0,1fr);gap:5px;align-items:center;padding:8px;border-bottom:1px solid #8883;font-size:13px");const range=i===0?"<1":i===12?"≥118":beaufortLimits[i]+"–"+(beaufortLimits[i+1]-1);row.append(waveElement("strong","color:"+windColor(i),String(i)),waveElement("span","",n),waveElement("span","text-align:right;line-height:1.45",range+" km/h · "+knots[i]+" nudos · "+ms[i]+" m/s"));scale.append(row);});help.append(scale,waveElement("p","margin:10px 0;font-size:12px;opacity:.8","Fuentes: Open-Meteo (pronóstico) y Met Office (escala Beaufort). Colores informativos, no avisos de seguridad. Consulta avisos oficiales antes de salir."));
   function update(h){overview.replaceChildren(...modes.map(m=>card(m,h)));drawRows(h);}
   return {overview,hourly,help,update};
  }
  // Solar ephemerides from Astronomy Engine; public-domain Natural Earth land outlines.
  const solarLandPath="M240.9,340.1 239.7,342 231,341.8 227.4,340.5 236.2,340.8 238.8,339.3 240.9,340.1Z M41.6,339 37.7,339.3 32.6,337.2 37.5,336.8 41.6,339Z M269.7,336.1 272.2,337 273.3,340.1 259,342.1 251.7,341.3 262.7,336.1 269.7,336.1Z M117.6,327 122.6,327 119.5,328.2 114.8,327.3 117.6,327Z M108.9,327 111.9,327.7 105.4,326.9 108.9,327Z M162,323.9 167.6,325 158.4,325 155.3,323.8 162,323.9Z M223.1,321.9 222.4,324.3 210.1,324.1 212.2,322.5 215.9,322.4 217.7,318.1 220.6,318.5 223.1,321.9Z M242.8,308.3 236,309.6 234.7,311 235.8,312.4 232.5,313 228.7,315.9 236.4,321.4 238.3,327.4 231.3,330.5 218.8,333.3 205.5,333.4 212.7,335.8 204.1,336.8 204,338.4 209.3,340.5 233.5,343.5 243.6,346.4 260.5,343.5 274.4,344.2 278.5,342.7 302.9,340.7 300.6,338.5 288.7,338.9 288.4,336.7 302.2,333.3 325,330.3 328.6,329 329.2,328.2 327.1,327.7 327.8,326.9 339.4,322.5 345.2,323.4 346.3,321.9 356.4,322.3 359.5,323.3 375.5,319.8 379.1,320 381.6,321.7 386.8,319.9 414.2,320.9 424,319.3 427.7,317 437.3,319.6 469.1,311.6 482.9,315.9 488.1,314.8 497.8,315.9 499.1,319.4 495.6,320.6 498.1,321.4 495.9,323.7 499.7,324.5 502,324.2 507.7,319.7 515.3,318.9 524.1,314.7 533.5,314.3 536,312.4 539.3,314.3 551.6,314.8 559.4,314.5 565.7,311.1 572.4,313.9 587.2,311.8 599.7,314.5 604.6,313.1 629.5,312.4 630.1,310.6 633.2,313.6 651,313.8 653.3,315.8 657.7,316.8 668.6,317.1 683.1,321.2 696.9,321.9 702.4,323.4 698.6,327.3 692.2,328.8 687.1,332.5 688.5,335.7 694,337.5 683.5,338.3 679.6,341.9 698.8,347.7 720,349.4 720,360 0,360 0,349.4 1.9,348.3 11.2,349.1 20.1,347.8 36.1,350.3 62.9,351.2 73.8,350.1 74.2,349.1 52.8,347.4 54.3,344.1 46.3,342.2 58.7,342.7 67.2,340.7 60.9,338.7 49.3,338.1 43.9,336.1 43.3,333.8 57.3,334.8 67.8,333 67.6,330.8 89.6,328.6 120.6,329 132.1,327.4 135.4,329.4 144.9,330.4 159.8,329.7 154.9,328.2 152.6,325.2 164.6,327.1 179.8,326.6 181.5,325.1 197.1,327.7 199.4,326.3 210.2,327.7 225.3,325 225.5,323.3 222.9,319.4 225.1,316.3 224.5,314.7 234,309.3 245.6,307.1 242.8,308.3Z M224.5,287.7 229.9,289.4 221.5,291 210.7,285.7 217.8,288.1 221.3,285 224.5,287.7Z M242.9,282.2 244.5,283.1 243.9,283.8 238.6,284.6 237.6,283.7 242.9,282.2Z M500.6,279.4 497.5,279.6 497.9,277.2 501.1,278.1 500.6,279.4Z M650.8,261.6 656.6,261.8 655.8,266.4 652.1,267.1 649.4,262.3 650.8,261.6Z M706,261.8 708.5,262.7 705.4,266.7 706.2,267.7 702.9,268.5 701.2,271.8 698.7,273.3 693.4,272.4 694.1,270.2 701,266.1 704.2,261.9 706,261.8Z M709.2,252.3 713.5,255.8 717,255.4 715.9,258.3 714.4,258.3 710.5,263.4 709.3,262.6 710.5,260.9 709.8,259.8 707.6,259 709.4,254.8 705.3,249.1 708.7,250.5 709.2,252.3Z M694.2,224.3 690.9,223.4 688.1,220.2 694.2,224.3Z M716.7,214.7 717.1,216.3 714.8,216.3 716.7,214.7Z M718.7,213.6 717.2,213.3 720,212.1 718.7,213.6Z M694.2,209.9 694.5,211.5 693.3,209.3 694.2,209.9Z M460.1,207.1 460.8,211.4 459.3,211.4 454.2,229.9 450.8,231.2 448.1,230 446.5,224.1 448.7,220.1 447.9,214.8 448.9,212.4 452.6,211.6 455.4,209.2 458.4,204.1 460.1,207.1Z M647.1,207.5 647.8,209.1 649.1,208.3 650.7,210 652.8,217.9 657.7,220.8 659.4,224.7 661.5,224.8 661.8,226.9 666.3,232.1 667.1,236.2 665.8,243.3 662,248.6 660,254.9 652.6,258.1 649.8,256.8 650.1,255.8 647.2,257.6 641.3,256 639.1,252.3 636.2,251.2 636.4,248.8 633.7,250.5 635.6,245.8 632,249.8 628.5,245.2 622.7,243 612.3,244.4 608.4,245.9 607.3,247.8 599.8,248 596,250.1 590.1,248.4 591.4,243.2 586.7,232.2 587.6,233.1 586.9,231.2 588.5,232.6 586.8,228.8 588.3,223.5 588.5,225 593.4,221.4 601.7,219.4 606,212.8 607.7,214.1 607.6,212.2 608.5,212.7 611.4,208.5 614.1,207.6 619.2,209.9 621.2,205.1 625.2,204.2 623.6,202.5 630.6,204.5 633,203.7 633.9,204.7 631,210 640.4,215.4 641.8,214.7 643.4,210.1 643.4,204.8 645,201.3 647.1,207.5Z M684.2,201 684.8,201.7 682.6,200.4 684.2,201Z M601.4,200.5 597.9,199.1 599.8,198.7 601.4,200.5Z M608.9,200.3 606.9,200.5 610.2,197.3 614.7,196.8 608.9,200.3Z M595.8,196.2 598.3,197.4 593.5,198.1 595.8,196.2Z M605.8,196.2 605.5,197.3 599.8,197.6 605.8,196.2Z M577.2,193.6 581.5,192.9 591.4,196.7 589.1,197.5 570.7,193.7 572.1,191.8 577.2,193.6Z M629.4,192.4 628.4,193.8 629,190.9 629.4,192.4Z M664,191 660.5,192.6 656.6,191.5 660.3,190 661.6,190.9 663.1,188.3 664.7,188.6 664,191Z M620.9,186.2 621.7,187.7 615.8,186.8 616.3,185.7 620.9,186.2Z M666.3,189 661.3,185.5 664.5,186.5 666.3,189Z M628.3,182.3 628.8,185.5 630.9,186.7 632.6,184.6 636.7,183.4 649.2,187.7 652,190.9 655.3,192.2 655.8,193.2 653.9,193.4 654.4,194.8 661.4,201.2 655.8,200.3 652.1,196.1 649.5,195.3 646.6,196.5 646.8,198 645.3,198.7 638.3,196.2 635.2,196.8 637.3,194.6 635.9,190.8 627.3,187.1 626,188.2 624,185.6 627.4,184.4 624.5,184.4 621,181.9 624.8,180.7 628.3,182.3Z M610.5,177.2 607.4,179.5 600.4,179.5 600.1,181 601.9,182.8 606.7,181.2 603,183.8 606.3,190.7 604.5,190.6 605.4,188.9 603,189.1 601.9,185.3 600.6,185.9 600.9,191.1 598.7,190.8 599,187 597.5,185.6 600.1,178.9 601.8,177.4 608.2,178.2 610.5,177.2Z M617.4,177.7 616.2,181.8 615.2,176.4 615.9,175.7 617.4,177.7Z M571.6,191.7 569.4,191.7 565.2,188.4 550.6,169 555,169.5 561.3,175.8 563.3,175.8 567.7,179.8 566.9,181.4 572.2,186.1 571.6,191.7Z M595.8,176.3 598,178.2 595.6,178.4 595,181.6 593.1,183 592.3,188 580.4,185.9 578.2,180.9 578.1,177.3 579.3,176 582.3,176.3 582.7,174.6 586,173.8 593.5,166.2 598.4,169.2 594.6,173.5 595.8,176.3Z M612.8,163.2 613.1,165.6 612.4,167.5 611.7,165.4 610.7,166.4 610.8,168.8 608.4,167.7 608.5,165.3 607.2,164.3 603.8,165.6 607,162.6 607.7,163.5 610.9,162 610.8,160.5 612.8,163.2Z M522.4,167.6 520.7,168.1 519.7,166.5 520.3,160.4 523.6,165 522.4,167.6Z M238.1,159.8 236.1,159.8 237.8,158.2 238.1,159.8Z M608,159.4 606,162 604.8,160.6 605.9,158.2 607,158.1 606.7,159.5 608.2,157.5 608,159.4Z M597,161.4 594.3,163.3 599,157.3 599.4,158.9 597,161.4Z M603.8,156.2 606.2,156.8 604,159.1 603.8,156.2Z M611,155.7 611.6,157.9 610,157.4 610.6,159.3 609.6,159.7 608.6,157 609.8,156.4 608.5,154.9 611,155.7Z M603.1,153.9 602.5,155.6 600.6,153.1 603.1,153.9Z M602.6,143 604.5,143 605,145.8 603.3,148.1 603.5,151.3 607.9,152.4 608.2,154.9 605.9,152.9 601.3,152.3 602,150.9 600.1,150.1 599.8,147.3 600.6,147.9 601.4,143 602.6,143Z M206.2,144.3 203.3,143.5 207.6,144.2 206.2,144.3Z M214.8,140.3 218.4,140.2 223.4,142.8 218.7,143.1 217.2,144.8 211.1,143.3 215.3,142.7 213.2,140.7 214.8,140.3Z M580.7,142.6 577.3,143 577.3,141.3 581.6,139.8 580.7,142.6Z M48.9,141.8 48.3,139.5 50.4,141 48.9,141.8Z M200.6,134.5 211.4,139.9 204.5,140.3 205.8,139.2 202.6,136.8 195.7,135.2 196.4,134.7 190.1,136.2 195.5,133.6 200.6,134.5Z M204.9,132.5 203.2,130.8 203.6,129.6 204.9,132.5Z M602.4,134.4 601.5,136.1 600.2,132.9 603,129.4 603.9,130 602.4,134.4Z M206,126.8 205.7,128.2 204.4,125.9 206,126.8Z M629.3,111.7 628.4,113.6 624.7,114 625.8,111.9 629.3,111.7Z M429.2,108.7 426,110.9 424.5,109.8 429.2,108.7Z M407.4,108.6 412.6,109.4 409.4,110.2 407,109.4 407.4,108.6Z M391,103.5 390.2,106.8 384.9,104.8 385.1,103.7 391,103.5Z M378.4,97.6 379.6,99 379.3,101.6 377.6,102.2 376.3,98.1 378.4,97.6Z M642,105.7 640.5,109.7 634.4,110.8 631.6,113.1 630.2,110.8 622,112.2 624,113.7 622.7,117.1 620.4,117.2 620.9,115.4 618.8,113.4 625.2,109.1 631.4,108.9 633.4,105.4 634.8,106.3 638.9,103.6 639.8,98.9 642.7,97.2 643.8,101.6 641.9,103.7 642,105.7Z M379.1,95.7 378.5,97.2 377.1,95.5 378.8,94 379.1,95.7Z M647.8,91.7 650.6,91.2 651.1,93.5 648.1,94 646.4,96 643.2,94.6 642.1,96.8 639.9,96.9 639.6,94.9 640.6,93.3 642.8,93.2 643.9,88.9 647.8,91.7Z M232.7,86.9 236,87.1 234.3,88.1 231.2,86.5 232.7,86.9Z M113,83 108.7,82.3 103.1,78.9 108.5,79.4 113,83Z M247.7,78.6 246.4,80.4 247.7,79.7 253,81.5 252.4,83 253.8,82.6 254.7,84.9 253.9,86.7 251.6,86.4 251.5,84.5 249.2,86.2 248,86.2 249.4,85.2 247.5,84.7 241.5,84.8 242.4,83.5 241.5,83 245.3,78.6 249.2,76.8 247.7,78.6Z M94.6,71.9 96.5,71.8 95.9,74 97.6,75.6 93.9,73.2 93.6,71.7 94.6,71.9Z M647.3,78.5 649.3,82 646.3,81.4 645.1,84.3 647,87.7 645.5,86.5 644.2,88.1 644.4,78.1 643.2,76.1 643.4,73.4 645.2,72.5 644.4,71.5 645.3,71.3 647.3,78.5Z M346.4,75.5 340,76.4 341.7,74.3 340.6,72.2 344.9,69.7 348.7,70.9 346.4,75.5Z M385.4,68.8 384.2,70.4 381.8,68.4 384.7,67.8 385.4,68.8Z M54,65.8 52,66.5 50.7,65.1 55.7,64.8 54,65.8Z M354,62.7 351.9,64.9 356.1,64.6 353.8,68.1 355.8,68.2 360.9,74.1 363.4,74.5 362.1,76.4 362.9,77.4 349.5,80.1 348.4,79.7 353.2,77.1 349.5,76 351.6,75.4 350.8,73 353.8,73.2 354.1,72 350.3,70.4 349.9,68.4 348.8,69.4 347.7,66.4 350,62.7 354,62.7Z M201.5,55.7 200.7,56.7 199.3,56 201.5,55.7Z M16.5,52.4 22.6,53.4 16.9,53.4 16.5,52.4Z M189.7,48.7 199.8,52.5 198,53.2 193.8,51.8 189,53.9 188.3,52.7 185.6,52.9 187.3,51.9 188.2,48.5 189.7,48.7Z M331,47.1 330.5,48.4 332.8,49.7 322.7,53 314.5,52.1 316.4,51.2 312.1,50.2 315.5,49.2 311.3,48.8 315.7,47.2 318.8,48.5 331,47.1Z M208.3,45.7 205.5,44.8 206.4,43.7 209.8,44 208.3,45.7Z M10,46.8 16.3,46.2 20.2,48 14.9,49.1 14.1,51.5 3.3,49.2 2.6,47.8 0.2,48.3 1.1,49.2 0,50 0,42.1 10.1,45.6 10,46.8Z M168.7,41.8 160.4,41.2 163.6,39.7 168.7,41.8Z M720,38.3 717.5,37.8 720,37 720,38.3Z M2.6,38.2 0,38.3 0,37 4.8,37.5 2.6,38.2Z M178.9,41 178.9,43 181.6,41.5 184,42.8 183.4,44.3 185.3,45.6 188.8,42.4 189,40.2 194.8,40.7 197.4,41.7 196.1,43.7 197.5,44.8 193.3,47.2 188.5,46.9 185.4,50.4 180.2,51.9 178.5,54.1 173.7,56 171.5,58.2 170.6,62.1 173.6,62.4 175.4,65.8 178.2,65.4 190,69.4 195.5,69.7 195.8,73.4 200.2,77.6 202.8,74.9 200.3,70.7 206.9,66.9 203,62.4 205.3,60.3 203.8,55.4 212.3,55.1 217.3,57.7 220.8,57.9 221.4,62.1 224.7,63.6 230.8,59.3 237.2,66.1 236.4,67.3 245.3,70.7 248.5,73.5 248.6,75.7 239.9,79.5 227.2,79.5 217.8,86.4 222.7,83.4 229.9,81.5 231.7,82.5 229.8,83.9 231.1,87.5 237,88.2 239,86 240.4,88.2 229.3,92.9 227.8,92.8 227.7,91.1 231.1,89.4 225.7,89.7 218.6,93.9 218.3,95.3 220.1,96.7 212.6,98.1 216.1,98.1 212.1,98.5 210.2,102.1 208.9,101 209.9,103.2 208.1,105.6 207.3,101.7 207.3,103.8 206.1,103.5 207.4,104.2 208.5,108.9 197.3,117.1 199.9,126.2 199.2,129.6 196.6,128.3 194.1,121.8 191.8,119.8 189.8,120.7 187.2,119.2 181.6,119.4 181.6,121.4 179.7,121.8 173.5,120.4 166.8,123.4 165.3,125.2 164.3,135.1 167.4,141.4 171.1,143.7 174.4,143 178.5,141.4 179.4,138 185.9,136.9 182.1,148.2 190,148 193.2,149.5 192.4,157.8 197.1,162.4 200.9,160.8 206.3,162.7 208.7,161.1 210.2,157.8 213.2,157.5 216.5,155.1 217.7,155.8 216.1,157.2 216.6,161.9 217.9,160.3 217.2,158.1 219.7,157.2 220.1,155.7 223.6,158.9 230.2,159.8 236.2,158.6 234.5,159.2 245.7,168.1 252.8,168.7 257.4,171.6 260.1,176.5 259.2,180.2 262.8,180.5 262.8,182.5 264.4,181.2 270.2,183.1 270.8,185.4 280,185.7 285.6,189.6 288.8,190.3 290.5,194.7 289.7,198 282.7,206.1 281.5,215.7 278.1,223.9 276,225.9 270.7,226.7 264.7,229.8 263,231.8 262.2,237.3 252.4,248.8 247.6,249.7 243.1,247.8 246.4,253.8 244.5,256.4 235.3,257.7 235.7,261.4 234.5,262.1 229.8,262.1 230,264.1 233.1,265.1 229.6,267 228.9,270.1 225.4,271.1 224.8,272.6 228.7,274.5 228,276.3 221.7,281.5 223.7,284.7 218.3,285.8 218,287.7 210.1,284.5 208.8,277.3 211.7,273.9 208.7,273.3 210.6,271.5 211.3,268.2 213.5,268.9 214.6,264.8 213.2,264.2 212.6,266.7 211.3,266.4 213.6,258.5 212.8,254.3 217.1,244.8 219.7,219.5 219.3,216.7 217.1,214.7 208,209.3 200.5,194.4 197.5,192.3 197.2,189.5 200.5,185.3 198.1,184.5 198.1,182.1 199.8,178.5 202.3,177.2 205.7,172.3 203.6,163.4 200.9,162.1 199,163.8 200,164.9 198.2,165.6 197.9,164.4 193,163.1 190,159.8 189.8,160.9 188.7,160.1 188.6,157.8 185,153.4 177.5,152.1 170.6,147.6 166.9,148.7 153,143.4 149,140.1 149.5,137.2 147.9,134.5 135.5,122.1 133.7,117.7 130.4,116.4 130.7,119.7 141.2,133.3 139.9,134.4 135.6,130.5 135.4,128 129.9,124.6 131.7,122.9 129,120.9 125.4,113.9 118.8,110.8 112.5,102.1 110.9,94.5 112.2,89 110.6,83.6 113.8,83.9 114.8,85.8 114.3,82 105.1,78.3 104.3,75.3 101.7,74.5 101.4,72.9 91.8,63.8 86.7,63.6 80.3,60.9 65.8,58.2 63.6,58.7 64,60 56.6,61.7 57.2,58.5 58.8,57.4 52,61.3 53.4,62.3 51.5,63.7 43.1,68 30.4,71.2 44.6,64.9 45.9,62.2 36.1,62.7 36.3,60.7 32.4,60.4 27.8,57 30.9,53.7 38.5,52.5 37,51.2 38.4,50.4 30.1,51.1 23.8,48.7 31.1,46.8 36.6,47.8 26.5,43.3 33.7,41.3 36.2,39.3 46.8,37.3 87,42.2 91.2,40.7 101.8,40.4 103.7,39 108.5,41 111.2,39.7 111.4,41.2 117.1,40.4 132.2,43.2 129.4,44.2 140.1,44 142.2,45.2 144.4,44.2 142.4,43.4 143.7,42.7 147.7,42.4 157.1,44.7 163.1,44.4 162.9,43.2 164.7,42.8 167.8,43.5 167.7,45.4 170.6,43.9 171.5,41.9 167.1,39.8 167.2,37.6 169.6,36.2 177,39.6 175.2,40.6 178.9,41Z M131.7,33.8 130.7,34.7 137.9,35.1 140.2,34.1 143.6,36.7 144.6,35.9 143.2,33.8 147,33.8 149.2,34.7 151.1,38 157.8,40.8 154.5,41 155.8,41.8 155.1,42.5 148.1,41.6 133.4,42.9 125.3,40.1 135.2,39.3 124.2,38.9 123.1,38.2 127.8,37.4 121.2,36.9 124.3,34.6 131.7,33.8Z M151,33.2 149.2,34.5 146.1,33.1 151,33.2Z M207.3,33.8 201,34.5 198.2,33.3 203.9,32.7 207.3,33.8Z M186.9,33.7 188.5,34.9 190.3,33.3 195.4,32.5 198.8,34.6 198.5,35.9 204.4,34.5 211.8,37.3 215.5,36.9 222.4,38.9 226.1,41.6 222.4,42.6 236.3,46.3 232.2,50 226.6,47.2 224,47.5 223.7,48.6 229.4,51.2 230.7,53.2 230,54.7 222.4,52.5 227.7,56.1 218,54.2 210.3,50.6 204.6,51.5 202.9,50.9 204.2,49.4 212.1,49.1 211.4,48.4 214.7,45.4 214.1,44.5 202.1,39.7 190.1,40.1 182.6,39.2 181,38.5 183.1,37.6 180.2,37.6 179.6,35.5 181.1,33.7 188.3,32.4 186.9,33.7Z M159.3,32.3 165.2,32.5 163.9,34 166.9,34.9 166.6,36.7 161.4,37.3 155,35 159.1,34.6 156.9,33.3 159.3,32.3Z M647.2,33.6 639.7,33.3 644.1,32.3 647.2,33.6Z M173.6,34.5 169.2,35.9 168,33.1 171,31.7 179,32.3 173.6,34.5Z M119.1,37.2 113.8,38.2 108.1,36.3 112.1,32.6 110.2,31.4 124.9,31.6 129,33 121.6,35 119.1,37.2Z M172.8,30 166.4,30.1 170.3,28.7 172.8,30Z M650.2,28.9 648.6,30.4 637.9,30.8 633.9,29.5 637.7,27.7 650.2,28.9Z M163,26.6 164.5,27.5 163.7,30 155,28.9 154.9,27.3 163,26.6Z M143.6,27.6 148.6,29 135.6,31.2 132.3,30.6 136.4,29.7 124.6,29.6 129.2,27 141.9,29.1 139,27.1 142.9,26.6 143.6,27.6Z M475.1,38.6 467.4,38.5 462.9,36 468.9,32.7 467,32.5 471.8,30.7 471.3,29.8 482.3,27.5 496.3,26.1 497.7,26.9 477,31.4 470.8,35.3 471.2,36.9 475.1,38.6Z M170.6,25.8 176.8,26.4 181.6,28.8 197.7,28.6 200.3,30.2 180.5,31 175.2,30.3 172.2,27.4 165.8,26.5 170.6,25.8Z M127.6,24.7 125.8,26.9 114.3,27.8 121.8,25 127.6,24.7Z M573.9,26.1 588.3,28.3 578.8,31.6 586,32 587.1,33.3 597.6,32.8 598,33.8 614,32.9 617.2,33.9 618.1,35.2 616.9,36 619.4,37.6 622.6,38.4 624.5,36.3 639.7,37 638.3,35.2 640.9,34.3 659,35.6 665.9,38.3 678,38.3 679.7,39.1 679.4,40.6 681.9,41.1 695.7,40.8 699.2,42.6 701.6,42 700,40.7 700.9,39.8 711.4,40.2 720,42.1 720,50.1 714.8,50.8 718.7,54 718.5,55.4 707.4,56.7 700.7,60.2 697.8,58.9 687.1,60.3 684,63.5 686.4,64.8 686.1,67.7 684.3,67.8 683.4,69.4 684.2,70.3 680.7,71.3 680,73.6 677.1,74.1 676.5,76.1 673.6,78 670.9,69.2 671.8,66.5 673.6,64.3 676.7,63.9 687.3,57.7 688.9,54.9 680.2,58.9 678.6,56.5 673.4,57.1 668.4,60.5 670.1,61.7 662.5,62.4 662.7,61 659.6,60.7 644.4,61.9 630.3,70.5 636.3,72.5 639.8,71.6 642.7,73.8 642.8,75.5 640.1,83.1 636.4,87.4 629.7,93.2 627.1,94.4 624.6,93.4 615.1,100.5 618.9,106.4 618.2,109.8 613,111.2 612.2,106.5 613.7,106.2 609.4,103.8 610.6,100.9 608.5,100.1 602.1,102.2 604.3,99.2 603.3,98.1 596.1,101.6 595.1,102.5 597.8,105.1 604.7,105.1 605,106.1 602.2,106.7 598.3,110.2 600.5,111.3 603.8,116.6 602.5,118.6 604.2,120.3 603.4,123.5 597.3,130.9 591.8,134.4 581.6,137.2 580.9,139.3 579.8,139.4 579.7,137.2 577,136.6 573.4,138.6 571.3,141.9 577.8,149.4 578.4,156.7 570.3,162.8 570.2,160.2 567,158.7 565.2,155.6 561.7,154.7 562,153.2 560.2,153.2 558.4,161.5 559.7,161.6 560.9,165.1 566.8,170.3 568.5,177.4 562.8,174.5 560.2,167.1 557,163.2 556.7,164.4 557.5,157.1 554.3,146.1 550.7,148.6 548.4,147.9 548.6,143.6 542.8,134.5 541,134.4 540.5,136.3 534,137 533,139.7 530.1,141 524.4,146.9 520.6,148.2 519.7,159.3 515.1,164.1 513.2,162.2 507.1,148 505.3,137.3 500.9,138.2 498.3,135.8 498.7,134.3 492.7,129.1 483,129.8 474.8,128.5 473,125.7 469.4,127 463,124.3 460.2,119.7 455.9,120 461.6,130.5 462,128 463.2,128.4 463.6,132 468,131.8 472.7,127.2 473.7,131.5 477.5,132.9 479.6,135.4 475.7,139.5 475.6,141.9 469.6,146.1 464.8,147.2 464.3,148.8 457.4,152 447,154.7 445.3,146.5 438.3,137.4 437,132.6 429.3,123.9 429.8,121 427.8,124.7 424.8,120.3 431.4,132.1 431.1,133.8 433.7,136 435,142.8 436.8,144 438.5,148.2 446.2,154.6 446.6,156.1 445.4,156.5 449.2,159.1 462.2,156 462.1,158.7 455.5,171.6 440.5,185.1 438.4,189.4 437.6,193 438.9,193.7 438.4,197 441,201.5 441.6,209.4 438.9,213.4 429.6,219.6 431.2,227.4 425.1,231.5 424.4,237.5 417.9,244.3 411.6,247.9 405.1,247.7 400.1,249.6 396.8,248.3 396.4,243.3 390.4,234.2 388.5,224.2 383.6,216.1 383.6,211.6 387.4,201.5 383.8,190.1 377.6,182.2 379.6,173.9 378.8,172.5 377,170.5 371.8,171.5 368.7,167.5 363.7,167.7 356.1,170.6 352,169.6 344.1,171.3 342,170.3 335.1,165.5 330.3,158.2 326.8,155.7 326.6,152.8 324.8,150.5 327.1,147.7 327.7,143.8 326.1,136.2 331.1,127.5 340.9,120.1 341.4,114.9 346.2,111.8 348.1,108.5 355.7,109.7 362.9,106.8 379,105.3 380.4,106.6 382.2,106.2 380.7,112.4 398.2,119.5 400.1,118 400.3,115.5 403.1,114.3 417.8,118.3 422,116.9 427.5,118.1 432,110.8 432.3,106.7 425,107.8 423.4,106.7 419.4,107.7 415.3,106.7 412.6,103.6 413.6,102 412.3,101.1 414.6,99.2 417.6,99.1 418.5,97.6 422.3,97.8 427,96 436.7,98.1 440.7,98 443.4,96.1 442.9,94.7 433.4,89.5 436.5,87.5 435.3,86.7 438.2,85.5 429.9,87.5 431,89.2 433.1,89.1 427.8,91.3 424.9,89.3 426.6,87.8 421.5,86.8 417.7,90.2 415.3,94.8 417.6,97.9 412.7,99.7 409.9,98.1 407.4,98.6 408.8,99.7 407.8,100.1 405.6,99 405.9,102.1 408.1,104.7 406.2,104.2 406.3,107.2 405,107.2 398.8,99.5 399.1,96.6 386.3,88.5 384.7,89.2 385.2,91.8 397,99.7 393.7,99.1 392.9,100.4 394.1,102.2 392.2,104 390.8,99.9 384.2,96.6 380.4,92.2 377.8,91.3 373.1,93.7 366.2,93.8 366.1,96.2 361.6,98 359.4,101.4 360.2,102.5 355.7,106.7 351.3,106.6 349.2,108.1 347,106.1 342.2,106.3 342.3,103.5 340.9,102.5 342.5,98.5 341.2,93.9 344,92.5 356.2,93.2 357.2,92 357.6,88 354.1,84.9 351,84.1 350.8,82.6 356.8,82.7 356.1,80.4 358,81.3 362.7,79.7 363.3,78.1 367.7,76.8 369.4,73.8 376.2,72.9 377.6,72 376.2,69 377.1,65.8 381.2,64.5 380.5,66.2 381.8,67.1 379.3,69.1 381.9,72 385,71.1 388.2,72.5 395.2,70.3 399.3,71.1 402.5,69.6 403.2,65.2 405,64.5 408.2,65.9 408.9,63.2 406.9,62.8 406.7,61.6 418.2,59.9 416.1,59 405.7,60.3 402.6,58.6 402.1,54.8 403.1,53.6 410.8,49.8 407.8,48 404.4,48.6 402.4,49.9 402.7,51.2 395.7,54.5 394.2,57.3 397.6,59.8 393.7,62.6 391.8,67.8 385.9,69.3 380.7,61.1 376.8,63.4 371.3,62.8 370,56.1 381.1,51 389.5,44.4 398.4,40.4 406,39.6 409.1,37.9 416.3,37.6 422.6,39.1 420,39.6 422.2,40.9 424.3,40.2 433,41.9 442.1,45.1 442.3,46.4 436.8,48 426.4,46.7 429.6,48.2 429.9,51.2 434,52.3 433,50.4 434.4,49.7 439.2,51 440.9,50.5 439.5,49 444.2,47 447.9,47.9 449.1,46.5 446.9,42.9 452.5,43.5 453.6,44.6 451.1,44.9 451.1,46 452.7,46.7 467.4,42.3 468.9,42.4 467,43.6 477.6,42.2 479.9,43.4 482.2,42.1 480.1,41 481.1,40.3 497,43.8 498.4,42.8 493.9,41.1 493.4,37.9 498.4,34.3 505.2,34.4 505.6,35.6 503.7,37.2 505.6,39.2 505.1,42 507.3,43.2 502.6,47.4 504.8,47.7 510.1,44.5 508.9,43.3 509.9,42 507.7,41.9 507.2,40.7 508.8,38.7 506.2,37.1 509.8,35.8 509.3,34.3 511.4,35.4 510.6,37.3 512.7,37.7 511.8,36.3 515.2,35.5 523,36.5 521,32.7 533.6,32.1 532,31.1 534.3,29.8 561.5,27.1 568.7,24.6 572.1,25.3 569.4,25.7 573.9,26.1Z M458.2,97.4 460.8,99.5 459.1,99.6 457.7,102.4 458.4,104.8 461.7,106.3 467.7,106.1 467.8,102.1 465.4,99.9 465.8,98.2 469.5,98.1 467.4,95.8 465.6,97.7 465,94.4 462.7,93.7 460.6,90.8 466.1,89.5 466.1,86.3 458.2,87.2 453.4,90.8 458.2,97.4Z M139.6,24.6 132.9,24.5 140.3,24 139.6,24.6Z M409.4,24.3 401.5,24.6 402.8,24.1 401.6,23.5 405.8,23.1 409.4,24.3Z M168.3,23.9 165.4,24.3 162.7,22.3 168.9,23.2 168.3,23.9Z M159.9,23.4 160.7,24.2 149.6,23.2 151.6,22.6 149,21.4 159.9,23.4Z M570.2,23.4 558.9,24.2 564.2,21.3 570.7,22.6 570.2,23.4Z M396.5,20.6 403.1,22.1 398.1,22.9 394.2,26.4 391.8,26.5 387.5,25.2 389.3,24.5 380.9,20.7 396.5,20.6Z M410.9,19.2 414.8,19.9 406,21.2 394.7,19.4 410.9,19.2Z M462.3,18.9 455.2,20 449.7,18.8 462.3,18.9Z M559.9,22.2 549.9,21.9 542.4,19.3 551.9,17.5 560.4,20.4 559.9,22.2Z M186,20.7 188.4,21.3 178.4,23.6 174.2,23.3 172.1,22.5 173.7,21.2 166.6,19.7 171.4,18 170.5,17.6 175.2,17.5 186,20.7Z M223,13.8 236.3,14.7 224.7,17 229,17 217.6,20.4 206.2,21.4 208.9,21.6 207.6,22 209.2,22.9 200.5,25.6 204.2,26.4 198.9,27.6 181,27.1 180.8,26.1 184.5,25.6 183.5,24.2 190,24.9 184.1,23.3 189.8,21.3 186.1,19.5 196.3,19.1 184.8,19 176.8,16.2 189,14.7 193.6,15.4 201.4,13.7 223,13.8Z M305.8,13 318.3,14.5 296.2,15.6 315.9,16.5 313.7,17.7 328.5,16.2 335.6,17.4 319.9,19.6 324.5,19.7 320.6,22.5 320.7,24.7 323.1,26 316.6,26.7 320.3,27.8 320.8,29.5 318.7,29.7 321.3,31.4 316.8,31.6 319.1,32.4 318.5,33.1 312.9,33.4 315.4,35.6 310.4,35.3 315.7,37.1 316.5,38.7 312.9,39.1 308.9,37.1 309.6,38.5 307.3,39.5 315.3,39.7 304.5,43.1 296.4,43.8 291.6,46.6 280.4,49.1 277.6,53 274.4,54.6 275.2,56.2 273.2,59.8 263.5,58.3 256.7,52.7 252.1,45.6 254,43.3 257,42.5 258.3,40.1 250.6,40.8 251.3,38.4 257.2,38.9 248.3,36.7 250.6,34.8 242.8,29 237.5,27.8 223,27.9 217.2,26 226.5,25.2 213.4,23.9 228.6,21.2 229.4,20.5 224,19.8 239.4,15.9 253.9,16.2 259.2,15.1 271,16.7 266.2,15.6 273.2,13.5 305.8,13Z";
  function renderSolarPanel(){
   if(!solarDay||!window.Astronomy){tabDialog.append("Datos solares no disponibles.");return;}
   const {start,end,lat,lon,zone="America/Santiago"}=solarDay,A=Astronomy,o=new A.Observer(lat,lon,0),dayLength=end-start;
   const fmt=new Intl.DateTimeFormat("es-CL",{timeZone:zone,hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
   const clock=t=>Number.isFinite(t)?fmt.format(new Date(t)):"—";
   const deg=v=>Number.isFinite(v)?Math.round(v)+"°":"—";
   const dur=v=>{if(!Number.isFinite(v)||v<0)return "—";const m=Math.round(v/60000);return (m>=60?Math.floor(m/60)+" h ":"")+m%60+" min";};
   const pos=t=>{const q=A.Equator("Sun",new Date(t),o,true,true),h=A.Horizon(new Date(t),o,q.ra,q.dec,"normal");return {alt:h.altitude,az:h.azimuth,dist:q.dist*A.KM_PER_AU};};
   const valid=t=>Number.isFinite(t)&&t>=start&&t<end?t:null;
   const event=(direction,angle)=>{try{const r=angle===null?A.SearchRiseSet("Sun",o,direction,new Date(start),dayLength/86400000):A.SearchAltitude("Sun",o,direction,new Date(start),dayLength/86400000,angle);return r?valid(+r.date):null;}catch{return null;}};
   const rise=event(1,null),set=event(-1,null);
   let transit=null;try{transit=valid(+A.SearchHourAngle("Sun",o,0,new Date(start)).time.date);}catch{}
   const a={};for(const angle of [-18,-12,-6,-4,6])a[angle]=[event(1,angle),event(-1,angle)];
   const samples=Array.from({length:97},(_,i)=>{const t=start+dayLength*i/96;return {t,...pos(t)};});
   const hours=[];for(let t=start;t<end;t+=3600000)hours.push({t,h:Number(clock(t).slice(0,2)),...pos(t)});
   let selected=hours.findIndex(e=>e.h===summaryHour);if(selected<0)selected=0;
   // For today's current hour use actual minutes until the user chooses a different time.
   const now=Date.now(),isToday=now>=start&&now<end;
   let selectedTime=isToday&&hours[selected]?.h===Number(clock(now).slice(0,2))?now:hours[selected].t;
   const wrap=waveElement("section","width:100%;max-width:760px;margin:auto;box-sizing:border-box;padding:0 4px;color:CanvasText");wrap.dataset.solarPanel="";
   const hero=waveElement("section","padding:8px 8px 14px;border:1px solid #8884;border-radius:14px;margin:8px 0 16px;text-align:center");hero.dataset.solarState="";
   const map=waveElement("section","margin:20px 0"),uv=waveElement("section","margin:20px 0"),curve=waveElement("section","margin:20px 0"),twilight=waveElement("section","margin:20px 0"),photo=waveElement("section","margin:20px 0"),table=waveElement("section","margin:20px 0"),help=waveElement("section","font-size:14px;line-height:1.5;margin:20px 0");
   map.dataset.solarMap="";uv.dataset.solarUv="";curve.dataset.solarCurve="";twilight.dataset.solarTwilight="";photo.dataset.solarPhoto="";table.dataset.solarHourly="";
   const grid=(pairs)=>{const g=waveElement("div","display:grid;grid-template-columns:repeat("+pairs.length+",minmax(0,1fr));border-block:1px solid #8884;text-align:center;margin:7px 0");for(const [v,l] of pairs){const c=waveElement("div","padding:11px 2px;min-width:0");c.append(waveElement("strong","display:block;font-size:clamp(16px,4.9vw,25px);overflow-wrap:anywhere;font-variant-numeric:tabular-nums",v),waveElement("small","display:block;font-size:11px;text-transform:uppercase;opacity:.78;margin-top:4px",l));g.append(c);}return g;};
   const label=(svg,x,y,s,size=12,fill="currentColor")=>waveNode(svg,"text",{x,y,"font-size":size,fill,"text-anchor":"middle","font-family":"system-ui"},s);
   function expand(parent,graphic,title){const b=waveElement("button","display:block;margin:8px 0 8px auto;border:1px solid #8884;background:#8882;color:inherit;border-radius:8px;font:inherit;font-size:13px;padding:8px 10px","⛶ Ampliar");b.type="button";b.onclick=()=>{const d=document.createElement("dialog");d.style.cssText="width:96%;max-width:960px;max-height:90dvh;box-sizing:border-box;background:Canvas;color:CanvasText;padding:12px;border:1px solid #8885;border-radius:12px";const c=waveElement("button","display:block;margin-left:auto;padding:8px;background:#8882;color:inherit;border:1px solid #8884;border-radius:8px","Cerrar ✕");c.onclick=()=>d.close();d.append(c,waveTitle(title),graphic.cloneNode(true));d.addEventListener("close",()=>d.remove(),{once:true});document.body.append(d);d.showModal();};parent.append(b);}
   function sunAt(t){const e=A.Equator("Sun",new Date(t),new A.Observer(0,0,0),true,true);return {dec:e.dec,lon:((e.ra-A.SiderealTime(new Date(t)))*15+540)%360-180};}
   function drawState(){const t=selectedTime,p=pos(t),day=rise!==null&&set!==null?t>=rise&&t<set:p.alt>0;hero.replaceChildren(waveTitle("Estado solar"),waveElement("small","opacity:.78",clock(t)+" · "+(Math.abs(t-now)<60000?"ahora":"hora seleccionada")),waveElement("div","font-size:18px;margin:9px 0",day?"Día":p.alt>=-18?"Crepúsculo":"Noche"));
    const s=waveSvg("0 0 340 118","Salida y puesta del sol");waveNode(s,"path",{d:"M110 91 A60 60 0 0 1 230 91Z",fill:day?"#f5a126":"#485185",opacity:.82});const progress=rise!==null&&set!==null?Math.max(0,Math.min(1,(t-rise)/(set-rise))):.5,theta=Math.PI*(1-progress);waveNode(s,"line",{x1:170,y1:91,x2:170+58*Math.cos(theta),y2:91-58*Math.sin(theta),stroke:"#fff","stroke-width":2.5});waveNode(s,"circle",{cx:170,cy:91,r:5,fill:"#242426"});label(s,57,62,clock(rise),20);label(s,57,80,"Salida",12);label(s,283,62,clock(set),20);label(s,283,80,"Puesta",12);hero.append(s);
    hero.append(grid(day?[[rise!==null?dur(t-rise):"—","Desde la salida"],[set!==null?dur(set-t):"—","Hasta la puesta"]]:[[deg(p.alt),"Elevación"],[deg(p.az)+" "+waveCardinal(p.az),"Acimut"]]));
   }
   function drawMap(){const s=waveSvg("0 0 720 360","Mapa de iluminación terrestre "+clock(selectedTime));const sub=sunAt(selectedTime),r=Math.PI/180,dayPaths=[];
    // Exact solar zenith test sampled on a 2-degree grid; no external map or location service.
    for(let y=0;y<180;y++){const phi=(89.5-y)*r;let begun=-1;for(let x=0;x<=360;x++){const lit=x<360&&(Math.sin(phi)*Math.sin(sub.dec*r)+Math.cos(phi)*Math.cos(sub.dec*r)*Math.cos((x-179.5-sub.lon)*r)>=0);if(lit&&begun<0)begun=x;if(!lit&&begun>=0){dayPaths.push("M"+(begun*2)+" "+(y*2)+"h"+((x-begun)*2)+"v2H"+begun*2+"Z");begun=-1;}}}
    waveNode(s,"rect",{width:720,height:360,fill:"#253856",rx:3});waveNode(s,"path",{d:solarLandPath,fill:"#697485","fill-rule":"evenodd"});const defs=waveNode(s,"defs",{}),clip=waveNode(defs,"clipPath",{id:"solar-day-region"});waveNode(clip,"path",{d:dayPaths.join(" ")});const g=waveNode(s,"g",{"clip-path":"url(#solar-day-region)"});waveNode(g,"rect",{width:720,height:360,fill:"#5894db"});waveNode(g,"path",{d:solarLandPath,fill:"#e9eee7","fill-rule":"evenodd"});waveNode(s,"circle",{cx:(sub.lon+180)*2,cy:(90-sub.dec)*2,r:8,fill:"#ffd15a",stroke:"#5d4900","stroke-width":2});waveNode(s,"circle",{cx:(lon+180)*2,cy:(90-lat)*2,r:5,fill:"#fa614f",stroke:"#fff","stroke-width":2});map.replaceChildren(waveTitle("Iluminación terrestre"),s,waveElement("p","font-size:12px;opacity:.8;margin:6px 0","Claro: día · Oscuro: noche · Amarillo: punto subsolar · Rojo: lugar elegido"));expand(map,s,"Iluminación terrestre");
   }
   const uvBands=[["Bajo","#73d755"],["Moderado","#efce38"],["Alto","#ff8d29"],["Muy alto","#f44265"],["Extremo","#9555e8"]];
   const band=v=>!Number.isFinite(v)?-1:v<3?0:v<6?1:v<8?2:v<11?3:4;
   const uvValue=h=>forecastValue("uv_index",h);
   function drawUv(){const value=uvValue(hours[selected].h),idx=band(value),values=hours.map(e=>uvValue(e.h)).filter(Number.isFinite),max=values.length?Math.max(...values):null;const s=waveSvg("0 0 340 190","Índice UV "+(Number.isFinite(value)?value:"sin datos"));const pt=(r,a)=>[170+r*Math.cos(a*Math.PI/180),145+r*Math.sin(a*Math.PI/180)];
    const boundaries=[0,3,6,8,11,14];for(let i=0;i<5;i++){const x=pt(95,180+boundaries[i]/14*180),y=pt(95,180+boundaries[i+1]/14*180);waveNode(s,"path",{d:"M"+x.join(",")+" A95 95 0 0 1 "+y.join(","),stroke:uvBands[i][1],fill:"none","stroke-width":31});}
    if(idx>=0){const z=pt(84,180+Math.min(14,Math.max(0,value))/14*180);waveNode(s,"line",{x1:170,y1:145,x2:z[0],y2:z[1],stroke:"currentColor","stroke-width":3});}waveNode(s,"circle",{cx:170,cy:145,r:5,fill:"currentColor"});label(s,170,176,idx>=0?weatherNumber(value)+" · "+uvBands[idx][0]:"Sin pronóstico UV",17);
    uv.replaceChildren(waveTitle("Índice ultravioleta"),s,grid([[Number.isFinite(value)?weatherNumber(value):"—","UV a las "+String(hours[selected].h).padStart(2,"0")+":00"],[Number.isFinite(max)?weatherNumber(max):"—","Máximo previsto del día"]]),waveElement("h4","margin:12px 0 6px","Protección solar"),waveElement("p","font-size:14px;line-height:1.45;margin:4px 0",idx<0?"Consulta el pronóstico UV antes de exponerte.":idx===0?"Exposición baja según el modelo. Considera protección si pasas mucho tiempo al aire libre.":idx>=3?"Evita la exposición directa al mediodía. Busca sombra; ropa, sombrero, gafas y protector solar.":"Busca sombra en horas centrales; usa ropa, sombrero, gafas y protector solar."));
    const rad=forecastValue("shortwave_radiation",hours[selected].h);uv.append(grid([[Number.isFinite(rad)?weatherNumber(rad)+" W/m²":"—","Radiación solar prevista"]]));
    const uvals=hours.map(e=>uvValue(e.h));if(values.length){const chart=waveSvg("0 0 340 118","Previsión UV horaria"),upper=Math.max(11,...values),x=i=>12+i*316/hours.length;uvals.forEach((v,i)=>{if(Number.isFinite(v))waveNode(chart,"rect",{x:x(i),y:88-v/upper*72,width:Math.max(1,316/hours.length-2),height:v/upper*72,fill:uvBands[band(v)][1]});});for(let i=0;i<hours.length;i+=4)label(chart,x(i)+4,105,hours[i].h+" h",10);uv.append(chart);}
    const radiation=hours.map(e=>forecastValue("shortwave_radiation",e.h)),rv=radiation.filter(Number.isFinite);if(rv.length){const chart=waveSvg("0 0 340 126","Radiación solar prevista por hora"),upper=Math.max(1,...rv),x=i=>12+i*316/hours.length;radiation.forEach((v,i)=>{if(Number.isFinite(v))waveNode(chart,"rect",{x:x(i),y:92-Math.max(0,v)/upper*72,width:Math.max(1,316/hours.length-2),height:Math.max(0,v)/upper*72,fill:i===selected?"#e58e24":"#e8bd62"});});for(let i=0;i<hours.length;i+=4)label(chart,x(i)+4,109,hours[i].h+" h",10);uv.append(waveElement("h4","margin:14px 0 4px","Radiación solar"),chart,waveElement("p","font-size:12px;opacity:.8","Máximo previsto: "+weatherNumber(Math.max(...rv))+" W/m²"));}
   }
   function drawCurve(){const s=waveSvg("0 0 340 224","Trayectoria solar y elevación por hora");const x=t=>36+(t-start)/dayLength*294,y=alt=>101-alt*.88;
    waveNode(s,"rect",{x:36,y:18,width:294,height:166,rx:5,fill:"#687f9c",opacity:.2});if(rise!==null&&set!==null&&set>rise)waveNode(s,"rect",{x:x(rise),y:18,width:x(set)-x(rise),height:166,fill:"#dfaa54",opacity:.15});
    for(let a of [-80,-40,0,40,80]){waveNode(s,"line",{x1:36,x2:330,y1:y(a),y2:y(a),stroke:"currentColor",opacity:a===0?.6:.12});label(s,18,y(a)+4,a+"°",10);}
    const poly=samples.map(p=>x(p.t)+","+y(p.alt)).join(" ");waveNode(s,"polyline",{points:poly,fill:"none",stroke:"#e8a82c","stroke-width":2.5});for(const [t,c] of [[rise,"#efa64a"],[set,"#efa64a"],[transit,"#70cbe5"]])if(t!==null){const p=pos(t);waveNode(s,"circle",{cx:x(t),cy:y(p.alt),r:4,fill:c});}
    const p=pos(selectedTime);waveNode(s,"line",{x1:x(selectedTime),x2:x(selectedTime),y1:18,y2:184,stroke:"#fa6a56","stroke-width":1.3});waveNode(s,"circle",{cx:x(selectedTime),cy:y(p.alt),r:6,fill:"#ffd15a",stroke:"#c57c00"});for(let i=0;i<=6;i++){const t=start+dayLength*i/6;label(s,x(t),202,i===6?"24 h":clock(t),10);}
    curve.replaceChildren(waveTitle("Salida y puesta de sol"),s);expand(curve,s,"Trayectoria solar");
    curve.append(grid([[clock(a[-6][0]),"Amanecer civil"],[clock(a[-6][1]),"Atardecer civil"]]),grid([[clock(rise),"Salida"],[clock(transit),"Tránsito"],[clock(set),"Puesta"]]),grid([[rise===null?"—":deg(pos(rise).az)+" "+waveCardinal(pos(rise).az),"Acimut salida"],[transit===null?"—":deg(pos(transit).alt),"Elevación máxima"],[set===null?"—":deg(pos(set).az)+" "+waveCardinal(pos(set).az),"Acimut puesta"]]));
    const daylight=rise!==null&&set!==null&&set>rise?set-rise:null;curve.append(grid([[dur(daylight===null?NaN:daylight),"Duración día"],[dur(daylight===null?NaN:dayLength-daylight),"Duración noche"]]),grid([[Math.round(p.dist).toLocaleString("es-CL")+" km","Distancia al sol"],[(2*Math.atan(695700/p.dist)*180/Math.PI*60).toFixed(2)+"′","Diámetro aparente"]]));
    s.addEventListener("click",e=>{const b=s.getBoundingClientRect(),t=start+Math.max(0,Math.min(1,((e.clientX-b.left)/b.width*340-36)/294))*dayLength;choose(hours.reduce((k,row,i)=>Math.abs(row.t-t)<Math.abs(hours[k].t-t)?i:k,0));});
   }
   function interval(section,name,b,e){section.append(waveElement("h4","background:#8882;text-align:center;padding:8px;margin:6px 0;font-size:15px",name),grid([[clock(b),"Inicio"],[clock(e),"Fin"],[b!==null&&e!==null?dur(e-b):"—","Duración"]]));}
   twilight.append(waveTitle("Crepúsculos"),waveElement("h4","text-align:center;margin:12px 0","Amanecer"));
   interval(twilight,"Astronómico",a[-18][0],a[-12][0]);interval(twilight,"Náutico",a[-12][0],a[-6][0]);interval(twilight,"Civil",a[-6][0],rise);
   twilight.append(waveElement("h4","text-align:center;margin:18px 0 8px","Atardecer"));interval(twilight,"Civil",set,a[-6][1]);interval(twilight,"Náutico",a[-6][1],a[-12][1]);interval(twilight,"Astronómico",a[-12][1],a[-18][1]);
   photo.append(waveTitle("Fotografía"),waveElement("h4","text-align:center;margin:10px 0","Amanecer"));interval(photo,"Hora azul",a[-6][0],a[-4][0]);interval(photo,"Hora dorada",a[-4][0],a[6][0]);photo.append(waveElement("h4","text-align:center;margin:18px 0 8px","Atardecer"));interval(photo,"Hora dorada",a[6][1],a[-4][1]);interval(photo,"Hora azul",a[-4][1],a[-6][1]);photo.append(waveElement("p","font-size:12px;opacity:.8","Ventanas fotográficas orientativas: azul con el centro solar entre −6° y −4°; dorada entre −4° y +6°. La nubosidad y el relieve modifican la luz real."));
   table.append(waveTitle("Posición del sol"));
   const rowCss="display:grid;grid-template-columns:.75fr 1.85fr 1fr .75fr;gap:4px;align-items:center;text-align:center;min-width:0;padding:9px 3px;width:100%;box-sizing:border-box;font-variant-numeric:tabular-nums";
   const head=waveElement("div",rowCss+";font-size:11px;font-weight:bold;background:#8882");for(const t of ["HORA","ACIMUT","ELEVACIÓN","UV"])head.append(waveElement("span","",t));table.append(head);
   const rows=hours.map((e,i)=>{const b=waveElement("button",rowCss+";border:0;border-bottom:1px solid #8883;border-radius:0;color:inherit;font:inherit;font-size:clamp(12px,3.9vw,17px);background:transparent");b.type="button";b.dataset.solarHour=String(e.h);b.onclick=()=>choose(i);table.append(b);return b;});
   function drawRows(){rows.forEach((b,i)=>{const e=hours[i],v=uvValue(e.h),k=band(v);b.replaceChildren(waveElement("span","",clock(e.t)),waveElement("span","white-space:nowrap",deg(e.az)+" "+waveCardinal(e.az)),waveElement("span","",deg(e.alt)));const cell=waveElement("span","display:flex;align-items:center;justify-content:center;gap:5px;white-space:nowrap");cell.append(waveElement("i","display:inline-block;width:10px;height:10px;border-radius:50%;background:"+(k>=0?uvBands[k][1]:"#8885")),waveElement("span","",Number.isFinite(v)?weatherNumber(v):"—"));b.append(cell);b.style.background=i===selected?"#9461ef33":"transparent";b.setAttribute("aria-pressed",String(i===selected));});}
   function draw(){drawState();drawMap();drawUv();drawCurve();drawRows();}
   function choose(i){selected=i;selectedTime=hours[i].t;summaryHour=hours[i].h;draw();}
   help.append(waveTitle("Ayuda"),waveElement("p","margin:6px 0","El índice UV mide la intensidad de radiación ultravioleta prevista; cuanto mayor sea, más protección se necesita."));
   for(let i=0;i<5;i++){const row=waveElement("div","display:grid;grid-template-columns:14px 1fr auto;gap:9px;align-items:center;padding:8px 4px;border-bottom:1px solid #8883");row.append(waveElement("i","width:12px;height:12px;border-radius:3px;background:"+uvBands[i][1]),waveElement("span","",uvBands[i][0]),waveElement("span","",["<3","3–5","6–7","8–10","11+"][i]));help.append(row);}
   for(const [t,d] of [["Acimut y elevación","Acimut: grados desde el norte en sentido horario. Elevación: altura angular respecto del horizonte."],["Crepúsculos","Civil: desde −6° hasta la salida; náutico: −12° a −6°; astronómico: −18° a −12°. En la tarde ocurre en orden inverso."],["Horarios fotográficos","Estimaciones geométricas para planificar fotografías; el color y visibilidad dependen de la atmósfera y el terreno."]]){const e=waveElement("details","padding:9px 3px;border-bottom:1px solid #8884");e.append(waveElement("summary","font-weight:600",t),waveElement("p","margin:8px 0",d));help.append(e);}
   const source=waveElement("p","font-size:12px;opacity:.8","Fuentes: Astronomy Engine (efemérides, horizonte ideal), Natural Earth (mapa de dominio público), Open-Meteo (UV y radiación modelados), OMS (protección solar). Horario local del lugar.");
   wrap.append(hero,map,uv,curve,twilight,photo,table,help,source);tabDialog.append(wrap);draw();
  }

  // Moon panel: ephemerides evaluated for the selected coordinates and Chilean civil day.
  const lunarEventCache=new Map();
  function renderMoonPanel(){
   if(!solarDay||!window.Astronomy){tabDialog.append("Información lunar no disponible.");return;}
   const {start,end,lat,lon,zone="America/Santiago"}=solarDay,A=Astronomy,o=new A.Observer(lat,lon,0),dayLength=end-start,now=Date.now();
   const fmt=new Intl.DateTimeFormat("es-CL",{timeZone:zone,hour:"2-digit",minute:"2-digit",hourCycle:"h23"}),dateFmt=new Intl.DateTimeFormat("es-CL",{timeZone:zone,day:"numeric",month:"short",year:"numeric"});
   const clock=t=>Number.isFinite(t)?fmt.format(new Date(t)):"—",dayLabel=t=>Number.isFinite(t)?dateFmt.format(new Date(t)):"—";
   const dur=t=>{if(!Number.isFinite(t)||t<0)return "—";const m=Math.round(t/60000);return (m>=60?Math.floor(m/60)+" h ":"")+m%60+" min";};
   const deg=v=>Number.isFinite(v)?Math.round(v)+"°":"—";
   const pos=t=>{const eq=A.Equator("Moon",new Date(t),o,true,true),h=A.Horizon(new Date(t),o,eq.ra,eq.dec,"normal");return {alt:h.altitude,az:h.azimuth,dist:eq.dist*A.KM_PER_AU};};
   const hours=[];for(let t=start;t<end;t+=3600000)hours.push({t,h:Number(clock(t).slice(0,2)),...pos(t)});
   let selected=hours.findIndex(e=>e.h===summaryHour);if(selected<0)selected=0;
   let selectedTime=now>=start&&now<end&&hours[selected].h===Number(clock(now).slice(0,2))?now:hours[selected].t;
   const transitions=[];for(const direction of [1,-1]){let t=start-36*3600000;for(let i=0;i<6&&t<end+36*3600000;i++){const ev=A.SearchRiseSet("Moon",o,direction,new Date(t),3);if(!ev||+ev.date>=end+36*3600000)break;transitions.push({t:+ev.date,direction});t=+ev.date+60000;}}
   transitions.sort((a,b)=>a.t-b.t);const todayEvents=transitions.filter(e=>e.t>=start&&e.t<end),rise=todayEvents.find(e=>e.direction===1)?.t??null,set=todayEvents.find(e=>e.direction===-1)?.t??null;
   let transit=null;try{const t=+A.SearchHourAngle("Moon",o,0,new Date(start)).time.date;if(t>=start&&t<end)transit=t;}catch{}
   let visible=0,prev=start;let up=(transitions.filter(e=>e.t<start).at(-1)?.direction??(pos(start).alt>0?1:-1))===1;for(const e of todayEvents){if(up)visible+=e.t-prev;up=e.direction===1;prev=e.t;}if(up)visible+=end-prev;
   const solarRise=solarDay.sun.find(e=>e.name==="Amanecer")?.t??null,solarSet=solarDay.sun.find(e=>e.name==="Atardecer")?.t??null;
   const samples=Array.from({length:97},(_,i)=>{const t=start+dayLength*i/96;return {t,...pos(t)};});
   const wrap=waveElement("section","width:100%;max-width:760px;margin:auto;box-sizing:border-box;padding:0 4px;color:CanvasText");wrap.dataset.moonPanel="";
   const hero=waveElement("section","padding:8px 8px 14px;border:1px solid #8884;border-radius:14px;margin:8px 0 16px;text-align:center");hero.dataset.moonState="";
   const curve=waveElement("section","margin:20px 0");curve.dataset.moonCurve="";
   const phase=waveElement("section","margin:20px 0;text-align:center");phase.dataset.moonPhase="";
   const events=waveElement("section","margin:20px 0");events.dataset.moonEvents="";
   const help=waveElement("section","font-size:14px;line-height:1.5;margin:20px 0");
   const grid=(pairs)=>{const g=waveElement("div","display:grid;grid-template-columns:repeat("+pairs.length+",minmax(0,1fr));border-block:1px solid #8884;text-align:center;margin:7px 0");for(const [v,l] of pairs){const c=waveElement("div","padding:10px 2px;min-width:0");c.append(waveElement("strong","display:block;font-size:clamp(15px,4.8vw,24px);overflow-wrap:anywhere;font-variant-numeric:tabular-nums",v),waveElement("small","display:block;font-size:11px;text-transform:uppercase;opacity:.78;margin-top:4px",l));g.append(c);}return g;};
   const label=(svg,x,y,s,size=12,fill="currentColor")=>waveNode(svg,"text",{x,y,"font-size":size,fill,"text-anchor":"middle","font-family":"system-ui"},s);
   function disk(s,cx,cy,r,angle,fraction=(1-Math.cos(angle*Math.PI/180))/2){waveNode(s,"circle",{cx,cy,r,fill:"#343944",stroke:"#8c8c8c","stroke-width":.9});if(fraction<=.00001)return;const side=angle<180?-1:1,p=[];for(let i=0;i<=48;i++){const y=-r+2*r*i/48,x=Math.sqrt(Math.max(0,r*r-y*y));p.push([cx+side*x,cy+y]);}for(let i=48;i>=0;i--){const y=-r+2*r*i/48,x=Math.sqrt(Math.max(0,r*r-y*y));p.push([cx+side*(1-2*fraction)*x,cy+y]);}waveNode(s,"path",{d:"M"+p.map(q=>q.join(",")).join(" L")+" Z",fill:"#f6f2df"});}
   const names=["Luna nueva","Creciente","Cuarto creciente","Gibosa creciente","Luna llena","Gibosa menguante","Cuarto menguante","Menguante"],quarters=[0,90,180,270];
   const eventText=t=>t===null?"—":clock(t)+(t<start?" · −1 día":t>=end?" · +"+Math.max(1,Math.round((t-end)/86400000)+1)+" día":"");
   function drawState(){const t=selectedTime,prev=transitions.filter(e=>e.t<=t).at(-1),next=transitions.find(e=>e.t>t),visibleNow=(prev?.direction??(pos(t).alt>0?1:-1))===1;hero.replaceChildren(waveTitle("Estado lunar"),waveElement("small","opacity:.78",clock(t)+" · "+(Math.abs(t-now)<60000?"ahora":"hora seleccionada")),waveElement("div","font-size:18px;margin:9px 0",visibleNow?"Luna sobre el horizonte":"Luna bajo el horizonte"));
    const s=waveSvg("0 0 340 125","Estado de la luna y próximos pasos");waveNode(s,"path",{d:"M110 91 A60 60 0 0 1 230 91Z",fill:visibleNow?"#8d73ce":"#36335b",opacity:.9});const progress=prev&&next?Math.max(0,Math.min(1,(t-prev.t)/(next.t-prev.t))):.5,theta=Math.PI*(1-progress);waveNode(s,"line",{x1:170,y1:91,x2:170+58*Math.cos(theta),y2:91-58*Math.sin(theta),stroke:"#fff","stroke-width":2.5});waveNode(s,"circle",{cx:170,cy:91,r:5,fill:"#202027"});for(const [v,x] of [[prev,57],[next,283]]){label(s,x,60,v?clock(v.t):"—",17);label(s,x,78,v?(v.direction===1?"Salida":"Puesta"):"Sin datos",12);if(v&&(v.t<start||v.t>=end))label(s,x,95,dayLabel(v.t).replace(/ 20\d\d$/,""),10);}hero.append(s,grid([[prev?dur(t-prev.t):"—","Desde "+(prev?.direction===1?"la salida":"la puesta")],[next?dur(next.t-t):"—","Hasta "+(next?.direction===1?"la salida":"la puesta")]]));}
   function drawCurve(){const s=waveSvg("0 0 340 220","Trayectoria lunar y horizonte"),x=t=>36+(t-start)/dayLength*294,y=alt=>101-alt*.88;waveNode(s,"rect",{x:36,y:18,width:294,height:166,rx:5,fill:"#687f9c",opacity:.2});
    if(solarRise!==null&&solarSet!==null&&solarSet>solarRise)waveNode(s,"rect",{x:x(solarRise),y:18,width:x(solarSet)-x(solarRise),height:166,fill:"#c4a16b",opacity:.18});
    for(const a of [-80,-40,0,40,80]){waveNode(s,"line",{x1:36,x2:330,y1:y(a),y2:y(a),stroke:"currentColor",opacity:a===0?.65:.13});label(s,17,y(a)+4,a+"°",10);}
    waveNode(s,"polyline",{points:samples.map(p=>x(p.t)+","+y(p.alt)).join(" "),fill:"none",stroke:"#a490dc","stroke-width":2.5});for(const ev of todayEvents){waveNode(s,"circle",{cx:x(ev.t),cy:y(pos(ev.t).alt),r:4,fill:"#b49aff",stroke:"#6957a4"});}if(transit!==null){const p=pos(transit);waveNode(s,"circle",{cx:x(transit),cy:y(p.alt),r:4,fill:"#f4eee0"});}
    const p=pos(selectedTime);waveNode(s,"line",{x1:x(selectedTime),x2:x(selectedTime),y1:18,y2:184,stroke:"#f27569","stroke-width":1.4});waveNode(s,"circle",{cx:x(selectedTime),cy:y(p.alt),r:6,fill:"#f5f2df",stroke:"#7b6ba7"});for(let i=0;i<=6;i++)label(s,36+294*i/6,202,i===6?"24 h":clock(start+dayLength*i/6),10);
    curve.replaceChildren(waveTitle("Salida y puesta de la luna"),s,waveElement("p","font-size:12px;opacity:.75","Franja clara: horas de sol · Toca el gráfico para elegir una hora."));
    const b=waveElement("button","display:block;margin:8px 0 8px auto;border:1px solid #8884;background:#8882;color:inherit;border-radius:8px;font:inherit;font-size:13px;padding:8px 10px","⛶ Ampliar");b.type="button";b.onclick=()=>{const d=document.createElement("dialog");d.style.cssText="width:96%;max-width:960px;max-height:90dvh;box-sizing:border-box;background:Canvas;color:CanvasText;padding:12px;border:1px solid #8885;border-radius:12px";const c=waveElement("button","display:block;margin-left:auto;padding:8px;background:#8882;color:inherit;border:1px solid #8884;border-radius:8px","Cerrar ✕");c.onclick=()=>d.close();d.append(c,waveTitle("Trayectoria lunar"),s.cloneNode(true));d.addEventListener("close",()=>d.remove(),{once:true});document.body.append(d);d.showModal();};curve.append(b);
    curve.append(grid([[clock(rise),"Salida luna"],[clock(transit),"Tránsito"],[clock(set),"Puesta luna"]]),grid([[rise===null?"—":deg(pos(rise).az)+" "+waveCardinal(pos(rise).az),"Acimut salida"],[set===null?"—":deg(pos(set).az)+" "+waveCardinal(pos(set).az),"Acimut puesta"]]),grid([[dur(visible),"Sobre horizonte"],[dur(dayLength-visible),"Bajo horizonte"]]),grid([[deg(p.alt),"Elevación · "+clock(selectedTime)],[deg(p.az)+" "+waveCardinal(p.az),"Acimut"]]));
    s.onclick=e=>{const r=s.getBoundingClientRect();const t=start+Math.max(0,Math.min(1,((e.clientX-r.left)/r.width*340-36)/294))*dayLength;choose(hours.reduce((k,row,i)=>Math.abs(row.t-t)<Math.abs(hours[k].t-t)?i:k,0));};
   }
   function drawPhase(){const t=selectedTime,angle=A.MoonPhase(new Date(t)),ill=A.Illumination("Moon",new Date(t)),fraction=ill.phase_fraction,km=ill.geo_dist*A.KM_PER_AU;let age=null;try{age=(t-+A.SearchMoonPhase(0,new Date(t),-35).date)/86400000;}catch{}
    const phaseIndex=angle<5||angle>=355?0:angle<85?1:angle<95?2:angle<175?3:angle<185?4:angle<265?5:angle<275?6:7,name=names[phaseIndex];phase.replaceChildren(waveTitle("Fase lunar"),waveElement("div","font-size:22px;font-weight:650;margin:9px 0",name));
    const s=waveSvg("0 0 240 158","Fase "+name+" · "+Math.round(fraction*100)+"% iluminada");s.style.maxWidth="300px";s.style.margin="auto";disk(s,120,79,62,angle,fraction);phase.append(s);
    const bar=waveElement("div","height:28px;background:#8883;border-radius:6px;overflow:hidden;position:relative;margin:10px 10px 4px");bar.append(waveElement("div","height:100%;width:"+fraction*100+"%;background:#8c60d9"),waveElement("strong","position:absolute;inset:0;display:grid;place-items:center;color:CanvasText;text-shadow:0 1px 4px #0008",Math.round(fraction*100)+" %"));phase.append(bar,waveElement("small","opacity:.8","Fracción iluminada · orientación ilustrativa para el hemisferio sur"));
    const orbit=waveSvg("0 0 340 310","Ciclo de ocho fases lunares");waveNode(orbit,"circle",{cx:170,cy:150,r:88,fill:"none",stroke:"#8885","stroke-width":6});const radians=(a)=>(a-90)*Math.PI/180,xy=a=>[170+88*Math.cos(radians(a)),150+88*Math.sin(radians(a))];const polar=xy(angle);waveNode(orbit,"path",{d:"M170 62 A88 88 0 "+(angle>180?1:0)+" 1 "+polar.join(" "),fill:"none",stroke:"#8c60d9","stroke-width":6});waveNode(orbit,"circle",{cx:polar[0],cy:polar[1],r:5,fill:"#ffd45b",stroke:"#fff","stroke-width":1});waveNode(orbit,"circle",{cx:170,cy:150,r:35,fill:"#326aa3",stroke:"#9dcce8"});label(orbit,170,154,"Tierra",12,"white");
    for(let i=0;i<8;i++){const a=i*45,theta=radians(a),x=170+113*Math.cos(theta),y=150+113*Math.sin(theta);disk(orbit,x,y,16,a);const labels=["Nueva","Creciente","C. creciente","G. creciente","Llena","G. menguante","C. menguante","Menguante"];const lx=Math.max(42,Math.min(298,x)),ly=y+(i===0?-22:i===4?32:i===2||i===6?29:29);label(orbit,lx,ly,labels[i],10);}
    phase.append(orbit,grid([[Number.isFinite(age)?age.toFixed(1)+" días":"—","Edad lunar"]]),grid([[Math.round(km).toLocaleString("es-CL")+" km","Distancia Tierra–Luna"],[(2*Math.atan(1737.4/km)*180/Math.PI*60).toFixed(2)+"′","Diámetro aparente"]]));
   }
   function drawEvents(){events.replaceChildren(waveTitle("Próximos eventos"),waveElement("h4","margin:10px 0","Fases lunares"));
    // Cache the year-scale calculations, not location or time selection. Global eclipse peaks may not be visible locally.
    const key=String(start);let cached=lunarEventCache.get(key);
    if(!cached){const list=[],eclipses=[];try{let q=A.SearchMoonQuarter(new Date(start));for(let i=0;i<5;i++){list.push({quarter:q.quarter,t:+q.time.date});q=A.NextMoonQuarter(q);}}catch{}
     try{let s=A.SearchGlobalSolarEclipse(new Date(start)),l=A.SearchLunarEclipse(new Date(start));for(let i=0;i<2;i++){eclipses.push({kind:s.kind,t:+s.peak.date,body:"Solar"});s=A.NextGlobalSolarEclipse(s.peak);}for(let i=0;i<3;i++){eclipses.push({kind:l.kind,t:+l.peak.date,body:"Lunar"});l=A.NextLunarEclipse(l.peak);}}catch{}
     cached={list,eclipses:eclipses.sort((a,b)=>a.t-b.t)};if(lunarEventCache.size>=10)lunarEventCache.clear();lunarEventCache.set(key,cached);}
    const rowCss="display:grid;grid-template-columns:34px minmax(0,1.1fr) minmax(0,.8fr) minmax(0,1.2fr);gap:3px;padding:10px 3px;align-items:center;text-align:center;border-top:1px solid #8884;font-size:clamp(12px,3.7vw,17px)";
    const phases=cached.list.filter(e=>e.t>=selectedTime).slice(0,4);
    for(const e of phases){const row=waveElement("div",rowCss),s=waveSvg("0 0 40 40","Fase lunar");disk(s,20,20,16,quarters[e.quarter]);row.append(s,waveElement("span","",dayLabel(e.t)),waveElement("span","",clock(e.t)),waveElement("strong","",names[e.quarter*2]));row.dataset.moonEvent="phase";events.append(row);}
    if(!phases.length)events.append(waveElement("p","opacity:.76","Fases futuras no disponibles."));
    events.append(waveElement("h4","margin:20px 0 6px","Próximos eclipses"),waveElement("p","font-size:12px;opacity:.8","Máximo global en hora local; no implica que se vea desde este lugar."));
    const kinds={annular:"anular",total:"total",partial:"parcial",penumbral:"penumbral"};
    for(const e of cached.eclipses.filter(e=>e.t>=selectedTime).slice(0,4)){const row=grid([[dayLabel(e.t),"Fecha"],[clock(e.t),"Hora máxima"],[e.body+" "+(kinds[e.kind]||e.kind),"Eclipse"]]);row.dataset.moonEvent="eclipse";events.append(row);}
   }
   function choose(i){selected=i;selectedTime=hours[i].t;summaryHour=hours[i].h;draw();}
   function draw(){drawState();drawCurve();drawPhase();drawEvents();}
   help.append(waveTitle("Ayuda"),waveElement("p","","Los horarios de salida y puesta se calculan para el horizonte ideal. La topografía, nubes y refracción real pueden cambiar la observación. Un guion indica que el evento no ocurre ese día. La iluminación lunar corresponde a la fracción visible del disco, no al brillo del cielo."));
   help.append(waveElement("p","font-size:12px;opacity:.8","Fuente de cálculos: Astronomy Engine. Fases y máximos de eclipses calculados astronómicamente; fechas y horas del lugar seleccionado."));
   wrap.append(hero,curve,phase,events,help);tabDialog.append(wrap);draw();
  }

  function weatherSunTimes(){
   const events=solarDay?.sun||[],fmt=new Intl.DateTimeFormat("es-CL",{timeZone:"America/Santiago",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
   const get=n=>{const e=events.find(e=>e.name===n);if(!e)return null;const value=fmt.format(new Date(e.t));const [h,m]=value.split(":").map(Number);return Number.isFinite(h)&&Number.isFinite(m)?{label:value,hour:h+m/60}:null;};
   return {rise:get("Amanecer"),set:get("Atardecer")};
  }
  function weatherGlyph(code,h,forceNight){
   if(!Number.isFinite(code))return "—";
   const {rise,set}=weatherSunTimes(),night=forceNight??(rise&&set&&(h<rise.hour||h>=set.hour));
   if(code===0)return night?"🌙":"☀️";if(code===1||code===2)return night?"🌙☁️":"🌤️";if(code===3)return "☁️";
   if(code===45||code===48)return "🌫️";if(code>=95)return "⛈️";
   if([56,57,66,67].includes(code))return "🌧️❄️";if(code>=71&&code<=77||[85,86].includes(code))return "🌨️";
   if(code>=80&&code<=82)return "🌦️";if(code>=51&&code<=65)return "🌧️";return "—";
  }
  function windChillC(t,v){if(!Number.isFinite(t)||!Number.isFinite(v)||t>10||v<=4.828032)return null;const f=t*1.8+32,p=Math.pow(v/1.609344,.16);return (35.74+.6215*f-35.75*p+.4275*f*p-32)/1.8;}
  function heatIndexC(t,r){if(!Number.isFinite(t)||!Number.isFinite(r)||r<0||r>100||t<26.6666666667)return null;const f=t*1.8+32;const simple=.5*(f+61+(f-68)*1.2+r*.094);if((simple+f)/2<80)return null;let hi=-42.379+2.04901523*f+10.14333127*r-.22475541*f*r-.00683783*f*f-.05481717*r*r+.00122874*f*f*r+.00085282*f*r*r-.00000199*f*f*r*r;if(r<13&&f>=80&&f<=112)hi-=((13-r)/4)*Math.sqrt((17-Math.abs(f-95))/17);if(r>85&&f>=80&&f<=87)hi+=((r-85)/10)*((87-f)/5);return (hi-32)/1.8;}
  function weatherNumber(v,d=1){return Number.isFinite(v)?v.toLocaleString("es-CL",{maximumFractionDigits:d}):"—";}
  function makeWeatherPanel(onChooseHour){
   const overview=waveElement("div","margin:6px 0 12px");overview.dataset.weatherOverview="";
   const hourly=waveElement("section","margin:18px 0");hourly.dataset.weatherHourly="";
   const help=waveElement("section","margin:24px 0;font-size:14px;line-height:1.45");help.dataset.weatherHelp="";
   const get=(k,h)=>forecastValue(k,h);
   const frame=()=>waveElement("section","border:1px solid #8885;border-radius:15px;overflow:hidden;margin:0 0 14px;padding:12px 10px");
   const metric=(value,label)=>{const e=waveElement("div","padding:8px 3px;text-align:center;min-width:0");e.append(waveElement("strong","display:block;font-size:clamp(18px,5.1vw,25px);font-variant-numeric:tabular-nums;overflow-wrap:anywhere",value),waveElement("span","display:block;font-size:11px;opacity:.8;margin-top:4px;line-height:1.25",label));return e;};
   const metrics=(...pairs)=>{const e=waveElement("div","display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1px;border-top:1px solid #8884;border-bottom:1px solid #8884;margin:9px 0");for(const [v,l] of pairs)e.append(metric(v,l));return e;};
   function thermometer(t){
    const svg=waveSvg("0 0 100 100",Number.isFinite(t)?"Temperatura "+weatherNumber(t)+" grados":"Temperatura sin datos");svg.style.maxWidth="100px";svg.style.margin="5px auto";
    waveNode(svg,"circle",{cx:50,cy:50,r:44,stroke:"currentColor","stroke-opacity":.25,fill:"none"});
    waveNode(svg,"path",{d:"M44 57V26a6 6 0 0 1 12 0v31a13 13 0 1 1-12 0Z",stroke:"currentColor","stroke-opacity":.45,fill:"#8882","stroke-width":2});
    if(Number.isFinite(t)){const y=57-31*Math.min(1,Math.max(0,(t+10)/50));waveNode(svg,"line",{x1:50,y1:66,x2:50,y2:y,stroke:t>=25?"#ee9062":"#38cfe6","stroke-width":5,"stroke-linecap":"round"});waveNode(svg,"circle",{cx:50,cy:68,r:8,fill:t>=25?"#ee9062":"#38cfe6"});}return svg;
   }
   function humidityIcon(v){
    const svg=waveSvg("0 0 100 100",Number.isFinite(v)?"Humedad "+weatherNumber(v)+" por ciento":"Humedad sin datos");svg.style.maxWidth="100px";svg.style.margin="5px auto";
    waveNode(svg,"circle",{cx:50,cy:50,r:44,stroke:"currentColor","stroke-opacity":.25,fill:"none"});
    const path="M50 20 C38 35 28 44 28 58 A22 22 0 0 0 72 58 C72 44 62 35 50 20Z";waveNode(svg,"path",{d:path,stroke:"currentColor","stroke-opacity":.45,fill:"#8882","stroke-width":2});
    if(Number.isFinite(v)){const clip=waveNode(svg,"clipPath",{id:"flysea-humidity-fill"});waveNode(clip,"path",{d:path});waveNode(svg,"rect",{x:25,y:80-60*Math.max(0,Math.min(1,v/100)),width:50,height:60,fill:"#9461ef","clip-path":"url(#flysea-humidity-fill)"});}return svg;
   }
   function dailyChart(key,unit,color,h,label){
    const host=waveElement("div","padding:8px 0 4px");host.dataset.weatherChart=key;
    const vals=Array.from({length:24},(_,i)=>get(key,i)),valid=vals.filter(Number.isFinite);
    if(!valid.length){host.append(waveElement("p","font-size:13px;opacity:.8","Sin datos horarios para "+label.toLowerCase()+"."));return host;}
    const min=Math.min(...valid),max=Math.max(...valid),lo=unit==="%"?0:Math.floor(min-1),hi=unit==="%"?100:Math.max(lo+2,Math.ceil(max+1)),span=hi-lo,x=i=>40+i*285/23,y=v=>184-(v-lo)/span*148;
    const {rise,set}=weatherSunTimes();
    const sunLabel=waveElement("div","display:flex;justify-content:space-between;gap:6px;margin:4px 6px 2px;font-size:12px;color:#e8a044");
    sunLabel.append(waveElement("span","","☀ ↑ "+(rise?.label||"—")),waveElement("span","","☀ ↓ "+(set?.label||"—")));host.append(sunLabel);
    const svg=waveSvg("0 0 340 216",label+" · mínimo "+weatherNumber(min)+unit+", máximo "+weatherNumber(max)+unit+" · evolución horaria");
    // Night/day backgrounds reflect astronomy for the selected place and date, not arbitrary clock bands.
    if(rise&&set){const a=x(Math.max(0,Math.min(23,rise.hour))),b=x(Math.max(0,Math.min(23,set.hour)));waveNode(svg,"rect",{x:40,y:36,width:285,height:148,fill:"#64748b",opacity:.14});if(b>a)waveNode(svg,"rect",{x:a,y:36,width:b-a,height:148,fill:"#6e9bc9",opacity:.20});for(const v of [a,b])waveNode(svg,"line",{x1:v,x2:v,y1:36,y2:184,stroke:"#e8a044","stroke-opacity":.75});}
    for(let j=0;j<=4;j++){const yy=36+j*37;waveNode(svg,"line",{x1:40,x2:325,y1:yy,y2:yy,stroke:"currentColor",opacity:.14});waveNode(svg,"text",{x:34,y:yy+4,"text-anchor":"end",fill:"currentColor","font-size":10},weatherNumber(hi-span*j/4));}
    waveNode(svg,"text",{x:9,y:24,fill:"currentColor","font-size":10},unit);
    let d="",prev=false;vals.forEach((v,i)=>{if(!Number.isFinite(v)){prev=false;return;}d+=(prev?" L":" M")+x(i)+" "+y(v);prev=true;});waveNode(svg,"path",{d,fill:"none",stroke:color,"stroke-width":2.8,"stroke-linecap":"round","stroke-linejoin":"round"});
    const minI=vals.indexOf(min),maxI=vals.indexOf(max);
    for(const [i,v,col,txt] of [[minI,min,"#576cff","Mín"],[maxI,max,"#ef486b","Máx"]]){waveNode(svg,"circle",{cx:x(i),cy:y(v),r:4,fill:col,stroke:"white","stroke-width":1});waveNode(svg,"text",{x:Math.max(48,Math.min(314,x(i))),y:Math.max(27,y(v)-9),"text-anchor":"middle",fill:"currentColor","font-size":10},txt);}
    waveNode(svg,"line",{x1:x(h),x2:x(h),y1:30,y2:185,stroke:"#ef8055","stroke-width":1.4,"stroke-dasharray":"4 3"});
    if(Number.isFinite(vals[h])){waveNode(svg,"circle",{cx:x(h),cy:y(vals[h]),r:4,fill:"white",stroke:color,"stroke-width":2});const tx=Math.max(58,Math.min(304,x(h)));waveNode(svg,"text",{x:tx,y:Math.min(178,y(vals[h])+16),fill:"currentColor","text-anchor":"middle","font-size":11,"font-weight":"600"},weatherNumber(vals[h])+unit);}
    for(const i of [0,4,8,12,16,20,23])waveNode(svg,"text",{x:x(i),y:202,"text-anchor":i===0?"start":i===23?"end":"middle",fill:"currentColor","font-size":10},i+" h");host.append(svg);
    svg.addEventListener("click",e=>{const r=svg.getBoundingClientRect();if(r.width>0)onChooseHour(Math.max(0,Math.min(23,Math.round(((e.clientX-r.left)/r.width*340-40)*23/285))));});
    const expand=waveElement("button","display:block;margin:6px 0 6px auto;font:inherit;font-size:13px;padding:7px 10px;background:#8882;color:inherit;border:1px solid #8884;border-radius:8px","⛶ Ampliar");expand.type="button";
    expand.onclick=()=>{const modal=document.createElement("dialog");if(typeof modal.showModal!=="function")return;modal.style.cssText="box-sizing:border-box;width:96%;max-width:920px;max-height:90dvh;background:Canvas;color:CanvasText;border:1px solid #8888;border-radius:12px;padding:12px";modal.setAttribute("aria-label",label);const close=waveElement("button","display:block;margin:6px 0 12px auto;font:inherit;padding:8px","Cerrar ✕");close.type="button";close.onclick=()=>modal.close();modal.addEventListener("close",()=>modal.remove());modal.append(waveTitle(label),close,svg.cloneNode(true));document.body.append(modal);modal.showModal();};host.append(expand);
    host.append(metrics([weatherNumber(min)+" "+unit,"MÍNIMO DEL DÍA"],[weatherNumber(max)+" "+unit,"MÁXIMO DEL DÍA"]));return host;
   }
   const table=waveElement("div","border:1px solid #8885;border-radius:12px;overflow:hidden;font-variant-numeric:tabular-nums");
   const rowStyle="display:grid;grid-template-columns:.7fr .6fr 1.55fr .75fr .85fr .7fr;align-items:center;gap:3px;width:100%;box-sizing:border-box;text-align:center;padding:9px 4px";
   const head=waveElement("div",rowStyle+";font-size:10px;font-weight:700;background:#8882");for(const label of ["HORA","CIELO","TEMP. °C","HUM. %","LLUVIA","PROB. %"])head.append(waveElement("span","min-width:0",label));table.append(head);hourly.append(waveTitle(sea?"Previsión en la costa":"Previsión del lugar"),waveElement("p","font-size:12px;opacity:.8;margin:0 0 9px","Toca una hora para ver el detalle. Lluvia en mm; probabilidad de precipitación en %."),
   table);
   const rows=[];for(let h=0;h<24;h++){const r=waveElement("button",rowStyle+";border:0;border-top:1px solid #8883;border-radius:0;background:transparent;color:inherit;min-height:43px;font:inherit;font-size:clamp(11px,3.6vw,15px)");r.type="button";r.dataset.weatherHour=String(h);r.onclick=()=>onChooseHour(h);rows.push(r);table.append(r);}
   function updateRows(h){
    const temps=Array.from({length:24},(_,i)=>get("temperature_2m",i)).filter(Number.isFinite),lo=temps.length?Math.min(0,...temps):0,max=temps.length?Math.max(lo+1,...temps):1;
    rows.forEach((r,i)=>{const t=get("temperature_2m",i),code=get("weather_code",i),hum=get("relative_humidity_2m",i),rain=get("rain",i),p=get("precipitation_probability",i);r.replaceChildren();r.style.background=i===h?"#9461ef22":"transparent";r.setAttribute("aria-pressed",String(i===h));r.append(waveElement("span","white-space:nowrap",i+" h"),waveElement("span","font-size:clamp(13px,4vw,19px)",weatherGlyph(code,i)));r.setAttribute("aria-label",String(i).padStart(2,"0")+":00 · "+(weatherLabels[code]||"Sin datos")+" · "+weatherNumber(t)+" °C");
     const tv=waveElement("span","display:grid;grid-template-columns:31px minmax(0,1fr);gap:3px;align-items:center;min-width:0;text-align:right");tv.append(waveElement("span","white-space:nowrap",weatherNumber(t)));if(Number.isFinite(t))tv.append(waveElement("span","width:"+Math.max(3,Math.min(100,(t-lo)/(max-lo)*100))+"%;height:16px;border-radius:2px;background:#38cfe6"));r.append(tv,waveElement("span","",weatherNumber(hum)),waveElement("span","",weatherNumber(rain)),waveElement("span","",weatherNumber(p)));});
   }
   help.append(waveTitle("Ayuda"));
   for(const [t,d] of [["Temperatura aparente","El valor de Open-Meteo incorpora la temperatura del aire, humedad, viento y radiación solar; expresa cómo podría sentirse el ambiente."],["Sensación térmica por viento","Índice NWS de enfriamiento por viento, calculado únicamente a 10 °C o menos y con viento superior a 4,83 km/h. Fuera de ese rango se muestra «No aplica»."],["Bochorno · índice de calor","Estimación NOAA/NWS por calor y humedad, solo en condiciones cálidas donde es aplicable la fórmula. No equivale a un aviso oficial de calor."],["Punto de rocío","Temperatura a la que el aire alcanzaría la saturación al enfriarse. Se relaciona con la cantidad de vapor de agua y la formación de rocío."],["Humedad","Proporción de vapor respecto a la saturación. Seco <30%; intermedio 30–60%; húmedo >60%. Clasificación descriptiva, no diagnóstico de confort."],["Previsión del tiempo","Los símbolos se corresponden con los estados WMO disponibles en Open-Meteo. Las fases sol/luna representativas indican día o noche según amanecer y atardecer del lugar."]])help.append(waveElement("h4","margin:14px 0 4px;font-size:15px",t),waveElement("p","margin:4px 0 10px;opacity:.85",d));
   help.append(waveElement("h4","margin:18px 0 8px;font-size:16px","Estados del tiempo · WMO"));
   const legend=waveElement("div","border:1px solid #8885;border-radius:10px;overflow:hidden");for(const [code,label] of Object.entries(weatherLabels)){const c=Number(code),row=waveElement("div","display:grid;grid-template-columns:64px minmax(0,1fr) 22px;gap:6px;align-items:center;padding:9px 8px;border-bottom:1px solid #8883;font-size:13px");const day=weatherGlyph(c,12,false),night=weatherGlyph(c,0,true);row.append(waveElement("span","font-size:17px;line-height:1.2",day===night?day:day+" "+night),waveElement("span","",label),waveElement("small","opacity:.65;text-align:right",code));legend.append(row);}help.append(legend,waveElement("p","font-size:12px;opacity:.8","Fuentes: Open-Meteo, clasificación WMO, NOAA/NWS (índices térmicos). Datos modelados, no observación en tiempo real."));
   function update(h){
    const code=get("weather_code",h),temp=get("temperature_2m",h),ap=get("apparent_temperature",h),hum=get("relative_humidity_2m",h),dew=get("dew_point_2m",h),wd=get("wind_speed_10m",h),wc=windChillC(temp,wd),hi=heatIndexC(temp,hum);
    const state=frame();state.append(waveElement("small","font-size:12px;opacity:.75",calendar.value+" · "+String(h).padStart(2,"0")+":00 · previsto"),waveTitle(sea?"Estado en la costa":"Estado del lugar"));
    const condition=waveElement("div","display:flex;align-items:center;justify-content:center;gap:12px;padding:12px 5px;font-size:clamp(17px,5.3vw,24px);font-weight:650");condition.append(waveElement("span","font-size:44px;line-height:1",weatherGlyph(code,h)),waveElement("span","min-width:0",Number.isFinite(code)?weatherLabels[code]||"Código "+code:"Sin datos"));state.append(condition,metrics([displayForecast("cloud_cover",get("cloud_cover",h),"%"),"NUBOSIDAD"],[displayForecast("visibility",get("visibility",h),"m"),"VISIBILIDAD"]));
    const temperature=frame();temperature.append(waveTitle("Temperatura"),thermometer(temp),metrics([displayForecast("temperature_2m",temp,"°C"),"TEMPERATURA"],[displayForecast("apparent_temperature",ap,"°C"),"TEMPERATURA APARENTE"],[wc===null?"No aplica":weatherNumber(wc)+" °C","SENSACIÓN POR VIENTO"],[hi===null?"No aplica":weatherNumber(hi)+" °C","BOCHORNO (ÍNDICE DE CALOR)"]),dailyChart("temperature_2m","°C","#38cfe6",h,"Temperatura"));
    const humidity=frame();humidity.append(waveTitle("Humedad"),humidityIcon(hum),metrics([displayForecast("relative_humidity_2m",hum,"%"),"HUMEDAD"],[displayForecast("dew_point_2m",dew,"°C"),"PUNTO DE ROCÍO"]));
    const cats=waveElement("div","display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px;text-align:center");const selected=Number.isFinite(hum)?hum<30?0:hum<=60?1:2:-1;
    for(const [i,[label,range,glyph]] of [["Seco","<30%","◔"],["Intermedio","30–60%","☺"],["Húmedo",">60%","●"]].entries()){const cell=waveElement("div","padding:6px 2px;color:"+(i===selected?"#9461ef":"inherit")+";opacity:"+(i===selected?1:.60));cell.append(waveElement("div","font-size:27px;line-height:1.2",glyph),waveElement("strong","display:block;font-size:13px",label),waveElement("small","font-size:11px",range));cats.append(cell);}humidity.append(cats,dailyChart("relative_humidity_2m","%","#9461ef",h,"Humedad"));
    overview.replaceChildren(state,temperature,humidity);updateRows(h);
   }
   return {overview,hourly,help,update};
  }
  const probDisplay=[
   ["prob_clear","Despejado","☀️","Nubosidad igual o inferior al 20%."],
   ["prob_cloud","Cubierto","☁️","Nubosidad igual o superior al 80%."],
   ["prob_rain","Lluvia","🌧️","Lluvia de al menos 0,1 mm durante la hora."],
   ["prob_storm","Tormenta","⛈️","Condición de tormenta según el código meteorológico WMO."],
   ["prob_fog","Niebla","🌫️","Visibilidad estimada inferior a 1 km."],
   ["prob_wind","Viento fuerte","💨","Viento a 10 m de al menos 35 km/h."],
   ["prob_snow","Nieve","🌨️","Nevada de al menos 0,1 cm durante la hora."],
   ["prob_freeze","Helada","❄️","Temperatura del aire de 0 °C o inferior; no confirma hielo en superficie."]
  ];
  function probText(v){return Number.isFinite(v)?Math.round(Math.max(0,Math.min(100,v)))+"%":"—";}
  function makeProbabilityPanel(onChooseHour){
   const overview=waveElement("section","border:1px solid #8885;border-radius:15px;overflow:hidden;margin:6px 0 14px");overview.dataset.probOverview="";
   const css=document.createElement("style");css.textContent="[data-prob-overview] progress{appearance:none;-webkit-appearance:none;border:0;border-radius:5px;background:#8883;overflow:hidden}[data-prob-overview] progress::-webkit-progress-bar{background:#8883;border-radius:5px}[data-prob-overview] progress::-webkit-progress-value{background:linear-gradient(90deg,#a88af5,#7446d9);border-radius:5px}[data-prob-overview] progress::-moz-progress-bar{background:#9461ef;border-radius:5px}[data-prob-overview] progress[aria-label=\"Probabilidad de precipitación del modelo\"]::-webkit-progress-value{background:#38cfe6}";overview.append(css);
   const header=waveElement("div","padding:12px 10px 3px");
   const time=waveElement("small","display:block;font-size:12px;opacity:.75");header.append(time,waveTitle("Probabilidad prevista"));overview.append(header);
   const cells=waveElement("div","display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1px;background:#8884;border-top:1px solid #8884;border-bottom:1px solid #8884");overview.append(cells);
   const values=[];
   for(const [key,title,icon,explain] of probDisplay){const c=waveElement("div","background:Canvas;color:CanvasText;padding:11px 10px;min-width:0;text-align:center");c.dataset.probIndicator=key;
    const symbol=waveElement("span","display:block;font-size:28px;line-height:1.35",icon);symbol.setAttribute("aria-hidden","true");
    const meter=document.createElement("progress");meter.max=100;meter.value=0;meter.setAttribute("aria-label",title);meter.style.cssText="display:block;width:100%;height:13px;accent-color:#9461ef;margin:8px auto";
    const val=waveElement("strong","display:block;font-size:clamp(21px,6vw,29px);line-height:1.1;font-variant-numeric:tabular-nums","—");c.append(symbol,meter,val,waveElement("span","display:block;font-size:12px;line-height:1.2;margin-top:4px;opacity:.84",title.toUpperCase()));cells.append(c);values.push({key,title,meter,val});}
   const separate=waveElement("div","padding:10px 12px;text-align:center");const sepValue=waveElement("strong","display:block;font-size:20px","—");const sepMeter=document.createElement("progress");sepMeter.max=100;sepMeter.value=0;sepMeter.style.cssText="width:100%;accent-color:#38cfe6;height:10px";sepMeter.setAttribute("aria-label","Probabilidad de precipitación del modelo");
   separate.append(waveElement("span","font-size:12px;opacity:.85","PRECIPITACIÓN · PRONÓSTICO DEL MODELO"),sepMeter,sepValue);overview.append(separate);
   overview.append(waveElement("p","margin:0;padding:7px 12px 12px;text-align:center;font-size:11px;opacity:.75","Porcentaje de miembros válidos del ensamble GFS. Eventos independientes; no suman 100%. — = sin datos; 0% = ningún miembro cumple el criterio."));
   const hours=waveElement("section","margin:18px 0");hours.dataset.probHourly="";hours.append(waveTitle("Probabilidad a cada hora"),waveElement("p","font-size:12px;opacity:.8;margin:0 0 8px","Valores en %. Toca una hora para actualizar los indicadores."));
   const table=waveElement("div","border:1px solid #8885;border-radius:12px;overflow:hidden;font-variant-numeric:tabular-nums");hours.append(table);
   const rowCSS="display:grid;grid-template-columns:.95fr repeat(8,minmax(0,1fr));align-items:stretch;width:100%;box-sizing:border-box;gap:1px;text-align:center;padding:0";
   const headerRow=waveElement("div",rowCSS+";background:#8882;font-size:11px;font-weight:700");headerRow.append(waveElement("span","padding:10px 0","HORA"));
   for(const [key,name,icon] of probDisplay){const c=waveElement("span","display:flex;align-items:center;justify-content:center;font-size:clamp(12px,4vw,20px);padding:8px 0",icon);c.title=name;c.setAttribute("aria-label",name);headerRow.append(c);}table.append(headerRow);
   const rows=Array.from({length:24},(_,h)=>{const r=waveElement("button",rowCSS+";border:0;border-top:1px solid #8883;border-radius:0;background:transparent;color:inherit;min-height:38px;font:inherit;font-size:clamp(11px,3.7vw,15px)");r.type="button";r.dataset.probHour=String(h);r.onclick=()=>onChooseHour(h);table.append(r);return r;});
   const help=waveElement("section","margin:24px 0;font-size:14px;line-height:1.45");help.dataset.probHelp="";help.append(waveTitle("Ayuda"),waveElement("p","font-size:13px;opacity:.85;margin:0 0 12px","Probabilidad (%): se calcula la proporción de miembros disponibles del ensamble GFS que cumplen cada criterio para la hora seleccionada; mínimo 10 miembros válidos por variable. El resultado no es certeza ni probabilidad de captura."));
   const legend=waveElement("div","border:1px solid #8885;border-radius:12px;overflow:hidden");
   for(const [,name,icon,desc] of probDisplay){const r=waveElement("div","display:grid;grid-template-columns:34px minmax(0,1fr);gap:8px;padding:10px 8px;border-bottom:1px solid #8883;align-items:center");r.append(waveElement("span","font-size:24px;text-align:center",icon));const d=waveElement("div","min-width:0");d.append(waveElement("strong","display:block;font-size:14px",name),waveElement("span","display:block;font-size:12px;opacity:.8",desc));r.append(d);legend.append(r);}help.append(legend,waveElement("p","font-size:12px;opacity:.8","La tarjeta de precipitación proviene del pronóstico horario de Open-Meteo y puede diferir de la proporción de lluvia del ensamble. Los avisos oficiales deben consultarse aparte."));
   function update(h){
    time.textContent=calendar.value+" · "+String(h).padStart(2,"0")+":00";
    for(const {key,title,meter,val} of values){const v=forecastValue(key,h);val.textContent=probText(v);meter.value=Number.isFinite(v)?Math.max(0,Math.min(100,v)):0;meter.style.opacity=Number.isFinite(v)?1:.35;meter.setAttribute("aria-valuetext",Number.isFinite(v)?probText(v):"Sin datos");}
    const p=forecastValue("precipitation_probability",h);sepValue.textContent=probText(p);sepMeter.value=Number.isFinite(p)?Math.max(0,Math.min(100,p)):0;sepMeter.style.opacity=Number.isFinite(p)?1:.35;sepMeter.setAttribute("aria-valuetext",Number.isFinite(p)?probText(p):"Sin datos");
    for(const [i,r] of rows.entries()){r.replaceChildren(waveElement("span","display:flex;align-items:center;justify-content:center;padding:6px 0;white-space:nowrap",i+" h"));r.style.background=i===h?"#9461ef22":"transparent";r.setAttribute("aria-pressed",String(i===h));const labels=[];for(const [j,[key,name]] of probDisplay.entries()){const v=forecastValue(key,i);r.append(waveElement("span","display:flex;align-items:center;justify-content:center;min-width:0;white-space:nowrap;padding:6px 0;background:"+(i!==h&&j%2===0?"#8881":"transparent"),Number.isFinite(v)?String(Math.round(v)):"—"));labels.push(name+" "+probText(v));}r.setAttribute("aria-label",i+" horas · "+labels.join(", "));}
   }
   return {overview,hours,help,update};
  }
  // U.S. AQI subindices supplied by CAMS/Open-Meteo, not inferred from a single concentration.
  const airPollutants=[
   ["ozone","O₃","Ozono troposférico","Gas secundario producido mediante reacciones fotoquímicas; puede irritar las vías respiratorias.","60 · temporada pico; 100 · 8 h"],
   ["carbon_monoxide","CO","Monóxido de carbono","Gas de combustión incompleta; reduce el transporte de oxígeno en el organismo.","4.000 · 24 h"],
   ["nitrogen_dioxide","NO₂","Dióxido de nitrógeno","Gas asociado principalmente a combustión y tráfico; puede irritar el aparato respiratorio.","10 · anual; 25 · 24 h"],
   ["sulphur_dioxide","SO₂","Dióxido de azufre","Gas que puede emitirse al quemar combustibles con azufre; afecta las vías respiratorias.","40 · 24 h"],
   ["pm2_5","PM2,5","Partículas finas ≤2,5 µm","Partículas pequeñas capaces de penetrar profundamente en los pulmones.","5 · anual; 15 · 24 h"],
   ["pm10","PM10","Partículas ≤10 µm","Material particulado inhalable, incluido polvo y partículas generadas por combustión.","15 · anual; 45 · 24 h"]
  ];
  const aqiBands=[
   [0,50,"Buena","#49c95e","Riesgo generalmente bajo."],
   [51,100,"Moderada","#edc949","Puede afectar a personas especialmente sensibles."],
   [101,150,"Poco saludable para grupos sensibles","#f1973a","Las personas sensibles pueden presentar efectos; el resto suele estar menos afectado."],
   [151,200,"Poco saludable","#e84253","Aumenta la posibilidad de efectos para la población general."],
   [201,300,"Muy poco saludable","#9861d9","El riesgo de efectos aumenta para todos."],
   [301,500,"Peligrosa","#ad555e","Riesgo elevado para toda la población."]
  ];
  function airBand(v){if(!Number.isFinite(v)||v<0)return -1;const n=Math.round(v);return n>300?5:n>200?4:n>150?3:n>100?2:n>50?1:0;}
  function airFace(v,size=30){
   const b=airBand(v),svg=waveSvg("0 0 40 40",b<0?"Sin datos":aqiBands[b][2]);svg.style.cssText="display:inline-block;width:"+size+"px;height:"+size+"px;flex-shrink:0;vertical-align:middle";
   waveNode(svg,"circle",{cx:20,cy:20,r:19,fill:b<0?"#8886":aqiBands[b][3]});
   if(b<0)waveNode(svg,"text",{x:20,y:26,"text-anchor":"middle","font-size":18,fill:"currentColor"},"—");else{
    for(const x of [14,26])waveNode(svg,"circle",{cx:x,cy:14,r:2.3,fill:"#1b2330"});
    waveNode(svg,"path",{d:b<=1?"M12 23 Q20 32 28 23":b===2?"M13 24 H27":"M12 28 Q20 18 28 28",fill:"none",stroke:"#1b2330","stroke-width":2.6,"stroke-linecap":"round"});
   }return svg;
  }
  function airGauge(aqi,abbr){
   const b=airBand(aqi),svg=waveSvg("0 0 120 120",abbr+" · "+(b<0?"subíndice no disponible":"subíndice AQI "+Math.round(aqi)+" · "+aqiBands[b][2]));
   const point=(t,r)=>{const a=(-135+t*270)*Math.PI/180;return[60+r*Math.sin(a),60-r*Math.cos(a)];};
   const arc=(f,t)=>{const a=point(f,44),z=point(t,44);return "M"+a.join(" ")+" A44 44 0 0 1 "+z.join(" ");};
   for(let i=0;i<6;i++){const a=i/6+.006,z=(i+1)/6-.006;waveNode(svg,"path",{d:arc(a,z),fill:"none",stroke:"currentColor","stroke-opacity":.17,"stroke-width":10,"stroke-linecap":"butt"});if(i===b)waveNode(svg,"path",{d:arc(a,z),fill:"none",stroke:aqiBands[i][3],"stroke-width":10});}
   waveNode(svg,"circle",{cx:60,cy:60,r:54,stroke:"currentColor","stroke-opacity":.15,fill:"none"});
   waveNode(svg,"text",{x:60,y:58,fill:"currentColor","font-weight":650,"font-size":20,"text-anchor":"middle"},abbr);
   waveNode(svg,"text",{x:60,y:75,fill:"currentColor","font-size":11,"text-anchor":"middle"},b<0?"AQI —":"AQI "+Math.round(aqi));return svg;
  }
  function makeAirPanel(onChooseHour){
   const overview=waveElement("section","border:1px solid #8885;border-radius:15px;overflow:hidden;margin:6px 0 14px");overview.dataset.airOverview="";
   const summary=waveElement("div","padding:12px 12px 10px");
   const sensors=waveElement("div","display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1px;background:#8884;border-top:1px solid #8884");overview.append(summary,sensors);
   const hourly=waveElement("section","margin:18px 0");hourly.dataset.airHourly="";
   hourly.append(waveTitle("Previsión hora a hora"),waveElement("p","font-size:12px;opacity:.8;margin:0 0 8px","Concentraciones en µg/m³ · última columna: AQI de EE. UU. Toca una hora para actualizar los indicadores."));
   const table=waveElement("div","border:1px solid #8885;border-radius:12px;overflow:hidden;font-variant-numeric:tabular-nums");
   const rowCSS="display:grid;grid-template-columns:.75fr .85fr 1.1fr .85fr .85fr .95fr .85fr 1fr;align-items:stretch;width:100%;box-sizing:border-box;gap:1px;text-align:center;padding:0";
   const head=waveElement("div",rowCSS+";background:#8882;font-size:clamp(10px,3vw,12px);font-weight:700");
   for(const t of ["HORA",...airPollutants.map(k=>k[1]),"AQI"])head.append(waveElement("span","display:flex;align-items:center;justify-content:center;padding:9px 1px;min-width:0",t));table.append(head);
   const rows=Array.from({length:24},(_,h)=>{const r=waveElement("button",rowCSS+";border:0;border-top:1px solid #8883;border-radius:0;background:transparent;color:inherit;min-height:42px;font:inherit;font-size:clamp(10px,3.2vw,14px)");r.type="button";r.dataset.airHour=String(h);r.onclick=()=>onChooseHour(h);table.append(r);return r;});hourly.append(table);
   const help=waveElement("section","margin:24px 0;font-size:14px;line-height:1.45");help.dataset.airHelp="";
   help.append(waveTitle("Ayuda"),waveElement("p","font-size:13px;opacity:.85;margin:0 0 12px","AQI de EE. UU.: escala de seis categorías de la EPA, calculada por el proveedor a partir del pronóstico CAMS Global (~45 km). No equivale al ICAP chileno ni a una medición de estación. No representa una garantía de aire seguro."));
   for(const [lo,hi,name,color,desc] of aqiBands){const row=waveElement("div","border-bottom:1px solid #8883;padding:9px 0");const t=waveElement("div","display:flex;align-items:center;gap:8px");t.append(airFace(lo,27),waveElement("strong","font-size:14px",name+" · "+(lo===301?"≥301":lo+"–"+hi)));row.append(t,waveElement("p","font-size:13px;opacity:.85;margin:6px 0 4px",desc));help.append(row);}
   help.append(waveElement("h4","font-size:16px;margin:18px 0 8px","Directrices OMS 2021 · concentraciones recomendadas"),waveElement("p","font-size:12px;opacity:.85","Los valores tienen diferentes períodos de promedio. No deben usarse para etiquetar como «buena» o «mala» una concentración de una sola hora. Todos se expresan en µg/m³ (CO: 4 mg/m³ = 4.000 µg/m³)."));
   const who=waveElement("div","border:1px solid #8885;border-radius:10px;overflow:hidden");for(const [,abbr,, ,limits] of airPollutants){const row=waveElement("div","display:grid;grid-template-columns:58px minmax(0,1fr);gap:6px;padding:9px 8px;border-bottom:1px solid #8883;font-size:13px");row.append(waveElement("strong","",abbr),waveElement("span","",limits));who.append(row);}help.append(who);
   help.append(waveElement("p","font-size:12px;opacity:.8","Para O₃, temporada pico corresponde a la media de máximos diarios de 8 horas durante los seis meses consecutivos de mayor concentración. Las guías son recomendaciones sanitarias, no límites de alerta de Chile."));
   help.append(waveTitle("Contaminantes del aire"));for(const [,abbr,name,desc] of airPollutants){help.append(waveElement("h4","font-size:14px;margin:12px 0 4px",abbr+" · "+name),waveElement("p","font-size:13px;opacity:.85;margin:4px 0",desc));}
   const sources=waveElement("p","font-size:12px;opacity:.8;line-height:1.55","Fuentes: ");for(const [name,url] of [["CAMS / Open-Meteo","https://open-meteo.com/en/docs/air-quality-api"],["EPA / AirNow (AQI)","https://espanol.airnow.gov/aqi/aqi-basics/"],["OMS (directrices)","https://www.who.int/es/news-room/questions-and-answers/item/who-global-air-quality-guidelines"],["SINCA Chile (datos oficiales)","https://sinca.mma.gob.cl/"]]){const link=waveElement("a","color:inherit;text-decoration:underline;margin-right:8px",name);link.href=url;link.target="_blank";link.rel="noopener noreferrer";sources.append(link);}help.append(sources);
   const fmt=v=>Number.isFinite(v)&&v>=0?v.toLocaleString("es-CL",{maximumFractionDigits:v>=100?0:1}):"—";
   function update(h){
    const q=forecastValue("us_aqi",h),b=airBand(q);summary.replaceChildren(waveElement("small","font-size:12px;opacity:.75",calendar.value+" · "+String(h).padStart(2,"0")+":00 · estimación"),waveTitle("Estado previsto"));
    const row=waveElement("div","display:flex;align-items:center;gap:12px;padding:6px 0 10px");row.append(airFace(q,42));const label=waveElement("div","min-width:0");label.append(waveElement("strong","display:block;font-size:clamp(18px,5vw,24px);line-height:1.2",b<0?"Sin datos de calidad":aqiBands[b][2]),waveElement("span","font-size:12px;opacity:.82",b<0?"AQI · no disponible":"AQI "+Math.round(q)+" · EE. UU."));row.append(label);summary.append(row);
    const band=waveElement("div","display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:3px;margin:6px 0");aqiBands.forEach((a,i)=>{const seg=waveElement("span","display:block;height:10px;background:"+a[3]+";border-radius:3px;opacity:"+(b===i?1:.30));seg.title=a[2];band.append(seg);});summary.append(band,waveElement("p","font-size:11px;opacity:.75;margin:8px 0 4px","CAMS Global · AQI modelado, no ICAP chileno."));
    sensors.replaceChildren();
    for(const [key,abbr,name] of airPollutants){const value=forecastValue(key,h),idx=forecastValue("us_aqi_"+key,h);const c=waveElement("div","background:Canvas;text-align:center;min-width:0;padding:10px 6px;color:CanvasText");c.dataset.airPollutant=key;const dial=waveElement("div","max-width:118px;margin:auto");dial.append(airGauge(idx,abbr));c.append(dial,waveElement("strong","display:block;font-size:clamp(19px,5.4vw,24px);margin:6px 0 3px;font-variant-numeric:tabular-nums",fmt(value)),waveElement("span","display:block;font-size:11px;opacity:.8","µg/m³"),waveElement("span","display:block;font-size:12px;opacity:.9;line-height:1.25;margin-top:5px",name));sensors.append(c);}
    rows.forEach((r,i)=>{const q=forecastValue("us_aqi",i);r.replaceChildren(waveElement("span","display:flex;align-items:center;justify-content:center;white-space:nowrap;padding:7px 0",i+" h"));r.style.background=i===h?"#9461ef22":"transparent";r.setAttribute("aria-pressed",String(i===h));const desc=[];
     for(const [j,[key,abbr]] of airPollutants.entries()){const v=forecastValue(key,i);r.append(waveElement("span","display:flex;align-items:center;justify-content:center;overflow-wrap:anywhere;min-width:0;padding:6px 1px;background:"+(i!==h&&j%2===0?"#8881":"transparent"),fmt(v)));desc.push(abbr+" "+fmt(v)+" µg/m³");}
     const cat=waveElement("span","display:flex;gap:2px;justify-content:center;align-items:center;font-size:10px;min-width:0");cat.append(airFace(q,14),waveElement("span","",Number.isFinite(q)&&q>=0?String(Math.round(q)):"—"));r.append(cat);r.setAttribute("aria-label",i+" horas · "+desc.join(", ")+" · AQI "+(airBand(q)<0?"sin datos":Math.round(q)+" "+aqiBands[airBand(q)][2]));});
   }
   return {overview,hourly,help,update};
  }
  function renderAdditionalForecast(name){
   ensureForecastDetails(name);
   const graphFirst=["Tiempo","Mar","Agua dulce","Probabilidad","Aire"].includes(name);
   const specs=name==="Viento"&&sea?[...forecastSpecs[name],["sea_wind_speed_10m","Viento en mar · velocidad","km/h"],["sea_wind_gusts_10m","Ráfagas en mar","km/h"],["sea_wind_direction_10m","Viento en mar desde","°"]]:forecastSpecs[name],panel=document.createElement("section");panel.className="extra-forecast";panel.style.cssText="box-sizing:border-box;width:100%;max-width:720px;margin:0 auto;padding:8px 6px 24px";
   const title=document.createElement("h2");title.textContent=name==="Aire"?"Calidad del aire":name==="Probabilidad"?"Probabilidad meteorológica":name==="Agua dulce"?"Agua dulce":name;title.style.cssText="margin:0 0 6px;font-size:22px";panel.append(title);
   const source=document.createElement("p");source.style.cssText="font-size:13px;opacity:.85;margin:0 0 8px;line-height:1.35";source.textContent=name==="Probabilidad"?"Ensambles GFS · proporción de modelos, no certeza":name==="Aire"?"CAMS Global · AQI de EE. UU. (no ICAP chileno)":name==="Mar"||name==="Oleaje"?"Open-Meteo · referencia marina: "+marineReferenceLabel:name==="Agua dulce"||name==="Caudal"?"GloFAS · caudal diario modelado":"Open-Meteo · pronóstico horario";if(!graphFirst&&name!=="Oleaje"&&name!=="Viento")panel.append(source);
   const status=document.createElement("p");status.setAttribute("role","status");status.style.cssText="margin:6px 0;font-size:14px;opacity:.85";const state=name==="Aire"?detailStatus.air:name==="Probabilidad"?detailStatus.probability:null;status.textContent=state==="loading"?"Consultando pronóstico…":state==="error"?"Fuente temporalmente no disponible; se muestran solo los datos confirmados.":"";if(status.textContent&&!graphFirst)panel.append(status);
   const time=document.createElement("div");time.style.cssText="display:flex;align-items:center;gap:8px;margin:12px 0";const timeLabel=document.createElement("strong");timeLabel.style.cssText="white-space:nowrap;font-variant-numeric:tabular-nums";const slider=document.createElement("input");slider.type="range";slider.min="0";slider.max="23";slider.step="1";slider.value=String(summaryHour);slider.setAttribute("aria-label","Hora de previsión");slider.style.cssText="min-width:0;flex:1;accent-color:#9461ef;margin:0";time.append(timeLabel,slider);
   const wave=name==="Oleaje"?makeWavePanel(h=>{slider.value=String(h);update();drawChart();}):null;
   const wind=name==="Viento"?makeWindPanel(h=>{slider.value=String(h);update();drawChart();}):null;
   const weather=name==="Tiempo"?makeWeatherPanel(h=>{slider.value=String(h);update();drawChart();}):null;
   const probability=name==="Probabilidad"?makeProbabilityPanel(h=>{slider.value=String(h);update();drawChart();}):null;
   const air=name==="Aire"?makeAirPanel(h=>{slider.value=String(h);update();drawChart();}):null;
   if(wave){panel.append(wave.overview,time,source);}else if(wind){panel.append(wind.overview,time,source);}else if(weather)panel.append(weather.overview);else if(probability)panel.append(probability.overview,probability.hours,waveTitle("Evolución por condición"));else if(air)panel.append(air.overview,air.hourly,waveTitle("Evolución por contaminante"));else if(!graphFirst)panel.append(time);
   const grid=document.createElement("div");grid.style.cssText="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1px;background:rgba(128,128,128,.24);border:1px solid #8884;border-radius:12px;overflow:hidden";
   const cards=specs.map(([key,label,unit])=>{const card=document.createElement("div");card.style.cssText="background:Canvas;color:CanvasText;min-width:0;min-height:84px;padding:12px 8px;display:flex;flex-direction:column;justify-content:center;text-align:center;gap:5px";const value=document.createElement("strong");value.style.cssText="font-size:clamp(16px,5.8vw,24px);font-variant-numeric:tabular-nums;overflow-wrap:anywhere";const title=document.createElement("span");title.textContent=label;title.style.cssText="font-size:13px;opacity:.85;overflow-wrap:anywhere";card.append(value,title);let meter=null;if(unit==="%"&&name==="Probabilidad"){meter=document.createElement("progress");meter.max=100;meter.style.cssText="width:100%;accent-color:#9461ef;height:8px;margin-top:5px";meter.hidden=true;card.append(meter);}grid.append(card);return{key,unit,value,meter};});if(specs.length%2)grid.lastElementChild.style.gridColumn="1 / -1";
   const label=document.createElement("label");label.textContent="Detalle de previsión";label.style.cssText="display:block;margin:22px 0 8px;font-weight:600";const select=document.createElement("select");select.style.cssText="display:block;width:100%;margin:8px 0";select.setAttribute("aria-label","Seleccionar variable del gráfico");for(const [key,labelText] of specs)select.add(new Option(labelText,key));if(specs.some(x=>x[0]===forecastVariable[name]))select.value=forecastVariable[name];else{const available=specs.find(([key])=>(menuReadings[key]||[]).some(Number.isFinite));if(available)select.value=available[0];}label.append(select);if(!graphFirst)panel.append(label);
   const chart=document.createElement("div");chart.dataset.forecastChart="";chart.style.cssText="width:100%;min-width:0;margin-bottom:14px";panel.append(chart);if(graphFirst){panel.append(label,time,source);if(status.textContent)panel.append(status);}if(wave)panel.append(wave.hours);if(wind)panel.append(wind.hourly);if(weather)panel.append(weather.hourly);if(!probability&&!air)panel.append(grid);const tableHost=document.createElement("div");tableHost.style.cssText="margin-top:14px";tableHost.dataset.forecastTable="";panel.append(tableHost);
   function drawChart(){
    chart.replaceChildren();tableHost.replaceChildren();
    const [key,title,unit]=specs.find(x=>x[0]===select.value)||specs[0],series=key==="river_discharge"&&riverSeries?riverSeries:{values:menuReadings[key]||[],times:menuFieldTimes[key]||[]},values=series.values,times=series.times,valid=values.filter(Number.isFinite),daily=times.length>0&&times.every(t=>!String(t).includes("T"));
    const timeText=i=>daily?String(times[i]||"").slice(8,10)+"/"+String(times[i]||"").slice(5,7):String(times[i]||"").slice(11,16)||"—";
    if(!valid.length){chart.textContent=graphFirst&&state==="loading"?"Consultando pronóstico…":"Sin datos disponibles para esta variable y fecha.";return;}
    const ns="http://www.w3.org/2000/svg",svg=document.createElementNS(ns,"svg");
    svg.setAttribute("role","img");svg.setAttribute("aria-label",title+(daily?" · evolución diaria":" · evolución horaria"));svg.style.cssText="width:100%;display:block;height:auto";
    const node=(tag,attrs,txt)=>{const e=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);if(txt!==undefined)e.textContent=txt;svg.append(e);return e;};
    if(unit==="WMO"||unit==="°"){
      // Categorical timelines, not an artificial numerical trend between weather codes
      // or a misleading line across the 360°/0° compass boundary.
      const cols=6,cell=340/cols,rowH=47,rows=Math.ceil(values.length/cols),height=rows*rowH+22;
      svg.setAttribute("viewBox","0 0 340 "+height);
      const glyph=v=>v===0?"☀":v===1?"🌤":v===2?"⛅":v===3?"☁":v===45||v===48?"≋":v>=95?"ϟ":v>=71&&v<=77||v>=85&&v<=86?"❄":"☂";
      values.forEach((v,i)=>{
        const x=(i%cols+.5)*cell,y=Math.floor(i/cols)*rowH+4,chosen=!daily&&String(times[i]||"").slice(11,13)===String(summaryHour).padStart(2,"0");
        node("rect",{x:x-cell/2+2,y,width:cell-4,height:rowH-4,rx:5,fill:chosen?"#9461ef33":"#8881",stroke:chosen?"#9461ef":"#8883"});
        if(Number.isFinite(v)&&unit==="°"){
          const rad=v*Math.PI/180,cx=x,cy=y+17;
          const x1=cx-8*Math.sin(rad),y1=cy+8*Math.cos(rad),x2=cx+9*Math.sin(rad),y2=cy-9*Math.cos(rad);
          node("line",{x1,y1,x2,y2,stroke:"#219cde","stroke-width":2.4,"stroke-linecap":"round"});
          node("path",{d:"M "+(x2-5*Math.sin(rad-.65))+" "+(y2+5*Math.cos(rad-.65))+" L "+x2+" "+y2+" L "+(x2-5*Math.sin(rad+.65))+" "+(y2+5*Math.cos(rad+.65)),fill:"none",stroke:"#219cde","stroke-width":2.4,"stroke-linecap":"round","stroke-linejoin":"round"});
        }else if(Number.isFinite(v)){node("text",{x,y:y+24,"text-anchor":"middle",fill:"currentColor","font-size":22},glyph(v));}
        else node("text",{x,y:y+21,"text-anchor":"middle",fill:"#999","font-size":15},"—");
        node("text",{x,y:y+38,"text-anchor":"middle",fill:"currentColor","font-size":10},timeText(i));
      });
      node("text",{x:170,y:height-4,"text-anchor":"middle",fill:"currentColor","font-size":10},unit==="°"?(key==="ocean_current_direction"?"Flecha: rumbo hacia donde fluye":"Flecha: rumbo de origen")+" · hora local":"Condición prevista cada hora · símbolos WMO");
    }else{
      svg.setAttribute("viewBox","0 0 340 178");
      let lo=unit==="%"?0:Math.min(...valid),hi=unit==="%"?100:Math.max(...valid);
      if(lo===hi){const pad=Math.max(.1,Math.abs(lo)*.04);lo=lo>=0?Math.max(0,lo-pad):lo-pad;hi+=pad;}
      const span=hi-lo||1,x=i=>values.length===1?186:44+i*284/(values.length-1),y=v=>132-(v-lo)/span*108;
      for(let j=0;j<=3;j++){const yy=24+j*36;node("line",{x1:44,x2:328,y1:yy,y2:yy,stroke:"currentColor",opacity:.15});node("text",{x:39,y:yy+4,"text-anchor":"end",fill:"currentColor","font-size":10},(hi-(hi-lo)*j/3).toLocaleString("es-CL",{maximumFractionDigits:2}));}
      const highlight=values.findIndex((_,i)=>daily?times[i]===calendar.value:String(times[i]||"").slice(11,13)===String(summaryHour).padStart(2,"0"));
      if(highlight>=0)node("line",{x1:x(highlight),x2:x(highlight),y1:20,y2:132,stroke:"#9461ef","stroke-width":1.5,"stroke-dasharray":"4 3"});
      let d="",prev=false;
      values.forEach((v,i)=>{if(!Number.isFinite(v)){prev=false;return;}d+=(prev?" L":" M")+x(i)+" "+y(v);prev=true;});
      node("path",{d,fill:"none",stroke:"#1d9cdd","stroke-width":2.5,"stroke-linecap":"round","stroke-linejoin":"round"});
      values.forEach((v,i)=>{if(Number.isFinite(v))node("circle",{cx:x(i),cy:y(v),r:i===highlight?4:daily||valid.length===1?3:1.6,fill:i===highlight?"#9461ef":"#1d9cdd"});});
      for(let i of [...new Set([0,Math.floor((values.length-1)/2),values.length-1])])node("text",{x:x(i),y:147,"font-size":10,fill:"currentColor","text-anchor":values.length===1?"middle":i===0?"start":i===values.length-1?"end":"middle"},timeText(i));
      node("text",{x:170,y:170,"text-anchor":"middle","font-size":11,fill:"currentColor"},(daily?"Caudal diario · GloFAS":unit||title)+(valid.length===1?" · única lectura":""));
    }
    chart.append(svg);
    const table=document.createElement("div");table.style.cssText="max-height:340px;overflow:auto;border:1px solid #8885;border-radius:8px";table.setAttribute("aria-label",title+(daily?" · valores diarios":" · valores por hora"));
    values.forEach((v,i)=>{const row=document.createElement("div");row.style.cssText="display:flex;justify-content:space-between;gap:12px;padding:8px 12px;border-bottom:1px solid #8883;font-variant-numeric:tabular-nums";const t=document.createElement("span");t.textContent=timeText(i);const vLabel=document.createElement("strong");vLabel.textContent=displayForecast(key,v,unit);row.append(t,vLabel);table.append(row);});tableHost.append(table);
   }
   function update(){summaryHour=Number(slider.value);timeLabel.textContent="Hora "+String(summaryHour).padStart(2,"0")+":00";if(wave)wave.update(summaryHour);if(wind)wind.update(summaryHour);if(weather)weather.update(summaryHour);if(probability)probability.update(summaryHour);if(air)air.update(summaryHour);for(const c of cards){const v=forecastValue(c.key,summaryHour);c.value.textContent=displayForecast(c.key,v,c.unit)+(c.key==="us_aqi"&&Number.isFinite(v)?" · "+aqLabel(v):"");if(c.meter){c.meter.hidden=!Number.isFinite(v);if(Number.isFinite(v))c.meter.value=Math.max(0,Math.min(100,v));}}}
   slider.oninput=update;slider.onchange=drawChart;select.onchange=()=>{forecastVariable[name]=select.value;drawChart();};update();drawChart();
   const note=document.createElement("p");note.style.cssText="font-size:13px;line-height:1.5;opacity:.85;margin:16px 0";note.textContent=forecastNotes(name);panel.append(note);if(wave)panel.append(wave.help);if(wind)panel.append(wind.help);if(weather)panel.append(weather.help);if(probability)panel.append(probability.help);if(air)panel.append(air.help);tabDialog.append(panel);
  }
  const tabDialog=document.createElement("div");
  tabDialog.setAttribute("role","region");tabDialog.setAttribute("aria-label","Información de pesca");
  tabDialog.style.cssText="position:fixed;inset:0;margin:0;width:100%;height:100%;height:100dvh;max-width:100%;overflow:auto;box-sizing:border-box;padding:env(safe-area-inset-top,0px) max(4px,env(safe-area-inset-right,0px)) max(16px,env(safe-area-inset-bottom,0px)) max(4px,env(safe-area-inset-left,0px));border:0;border-radius:0;background:Canvas;color:CanvasText;font:17px system-ui;overscroll-behavior:contain";
  document.body.append(tabDialog);
  tabDialog.style.display="none";tabDialog.style.zIndex="2147483647";tabDialog.style.boxShadow="none";
  tabDialog.close=()=>{closeSideMenu(false);tabDialog.open=false;tabDialog.style.display="none";historyTabs.length=0;};
  let activeTab="";
  function tabContent(){
    tabDialog.replaceChildren();
    tabDialog.style.removeProperty("padding-inline");
    tabDialog.append(makeForecastBar(activeTab,true));
    const context=document.createElement("p");context.style.cssText="margin:5px 4px;font-size:14px;line-height:1.2";context.textContent=(sites[+place.value]?.[0]||"")+" · "+calendar.value+(sea&&marineReference&&marineReference!==sites[+place.value]&&["Resumen","Oleaje","Mar"].includes(activeTab)?" · Mar: "+marineReferenceLabel:"");tabDialog.append(context);
    if(activeTab==="Resumen"){
      const wrap=document.createElement("div");wrap.style.cssText="width:100%;max-width:680px;min-width:0;margin:auto;text-align:center";
      const ns="http://www.w3.org/2000/svg",dial=document.createElementNS(ns,"svg");dial.setAttribute("viewBox","0 0 360 360");dial.setAttribute("role","img");dial.setAttribute("aria-label","Resumen horario");dial.style.cssText="display:block;width:100%;max-width:460px;height:auto;margin:0 auto;color:CanvasText";
      const slider=document.createElement("input");slider.type="range";slider.min=0;slider.max=23;slider.value=String(summaryHour);slider.setAttribute("aria-label","Hora del pronóstico");slider.style.cssText="width:98%;margin:6px auto;accent-color:#9461ef";
      function drawSummary(){summaryHour=Number(slider.value);dial.replaceChildren();const i=summaryHour;
      const get=(k,j=i)=>{const a=menuReadings[k]||[];return a.length===1?a[0]:a[j];},fmt=(k,u="",j=i)=>{const v=get(k,j);return Number.isFinite(v)?Number(v.toFixed(1))+u:"—";};
      function n(tag,attrs,t){const e=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);if(t!==undefined)e.textContent=t;dial.append(e);return e;}
      const txt=(x,y,t,size=12,color="currentColor")=>{const node=n("text",{x,y,fill:color,"font-size":size,"text-anchor":"middle","font-family":"system-ui"},t);const maxWidth=y===128?(x===103?48:x===187?39:x===252?43:15):y===181?80:y===226?(x<180?105:92):y>=239&&y<=283?Math.min(248,2*Math.sqrt(Math.max(0,155*155-(y-180)*(y-180)))):y===79?69:y===69?61:240;const w=node.getComputedTextLength();if(w>maxWidth){node.setAttribute("textLength",maxWidth);node.setAttribute("lengthAdjust","spacingAndGlyphs");}return node;};
      const path=(d,color)=>n("path",{d,fill:"none",stroke:color,"stroke-width":2.4,"stroke-linecap":"round","stroke-linejoin":"round"});
      n("circle",{cx:180,cy:180,r:172,fill:"none",stroke:"#7775","stroke-width":1});n("circle",{cx:180,cy:180,r:164,fill:"none",stroke:"#d5d5da","stroke-width":7});n("circle",{cx:180,cy:180,r:164,fill:"none",stroke:"#ed1681","stroke-width":7,"stroke-dasharray":(i/24*1030.44)+" 1030.44",transform:"rotate(-90 180 180)"});n("circle",{cx:180+164*Math.sin(i*Math.PI/12),cy:180-164*Math.cos(i*Math.PI/12),r:5,fill:"#a579ff",stroke:"white","stroke-width":1});
      n("path",{d:"M175 15l5-8 5 8Z M175 345l5 8 5-8Z",fill:"currentColor"});
      const wc=get("weather_code");if(Number.isFinite(wc)){if(wc<=1){n("circle",{cx:106,cy:72,r:12,fill:"#f4cc53"});path("M106 53v5m0 28v5m-19-19h5m28 0h5","#f4cc53");}else{n("path",{d:"M82 82Q72 70 89 66Q99 48 113 66Q132 62 132 82Z",fill:"#aab4c0"});if(wc>=51)path("M92 85l-3 7m17-7l-3 7m17-7l-3 7","#59d5eb");}}
      txt(180,79,fmt("temperature_2m","°"),28);txt(250,69,fmt("apparent_temperature","°"),16);txt(250,83,"Sensación",10);
      txt(180,101,"Lluvia "+fmt("rain"," mm")+" · Prob. "+fmt("precipitation_probability","%"),12,"#59cbe4");
      n("circle",{cx:62,cy:123,r:10,fill:"#55cfe5"});path("M56 127a7 7 0 1 1 12 0M62 123l3-5","white");txt(103,128,fmt("surface_pressure"),13);const pr=get("surface_pressure"),prev=get("surface_pressure",Math.max(0,i-1));if(Number.isFinite(pr)&&Number.isFinite(prev))txt(134,128,pr>prev?"↑":pr<prev?"↓":"=",13,"#a579ff");
      n("path",{d:"M155 111q-10 15 0 21q10-6 0-21",fill:"#a579ff"});txt(187,128,fmt("relative_humidity_2m","%"),13);n("circle",{cx:224,cy:123,r:6,fill:"#f5d344"});txt(252,128,"UV "+fmt("uv_index"),11);
      let moon=null;if(solarDay){const angle=Astronomy.MoonPhase(new Date(solarDay.start+i*3600000));moon=Math.round((1-Math.cos(angle*Math.PI/180))*50);n("circle",{cx:295,cy:123,r:10,fill:"#555"});n("ellipse",{cx:290,cy:123,rx:Math.max(1,moon/10),ry:10,fill:"#c7b5ff"});}
      for(const [x,k] of [[43,"wind_speed_10m"],[249,"wind_gusts_10m"]])for(let j=0;j<12;j++)n("rect",{x:x+j*6,y:150,width:4.8,height:15,rx:1,fill:Number.isFinite(get(k))&&j<Math.ceil(get(k)/5)?"#71df7c":"#7775"});
      n("rect",{x:132,y:145,width:96,height:40,rx:8,fill:"#59d5eb"});txt(180,173,String(i).padStart(2,"0")+":00",24,"#163e48");
      const dir=get("wind_direction_10m"),card=Number.isFinite(dir)?["N","NE","E","SE","S","SO","O","NO"][Math.round(dir/45)%8]:"—";txt(82,181,fmt("wind_speed_10m"," km/h")+" "+card,10,"#71df7c");txt(284,181,fmt("wind_gusts_10m"," km/h"),11,"#71df7c");txt(82,194,"Viento",10);txt(284,194,"Ráfagas",10);
      path("M49 205H311","#b8b8c0");const water=get("sea_level_height_msl"),lastWater=get("sea_level_height_msl",Math.max(0,i-1));if(sea&&Number.isFinite(water)&&Number.isFinite(lastWater)){path("M49 205H"+(49+262*i/23),"#4589ff");txt(180,215,water>lastWater?"↑":water<lastWater?"↓":"=",10,"#a579ff");}path("M49 218q6-6 12 0t12 0m-24 7q6-6 12 0t12 0","#59d5eb");
      if(sea){txt(132,226,"Nivel "+fmt("sea_level_height_msl"," m"),11);txt(245,226,"Ola "+fmt("wave_height"," m"),11);txt(180,239,"Periodo "+fmt("wave_period"," s")+" · Dirección "+fmt("wave_direction","°"),11);txt(180,253,"Agua "+fmt("sea_surface_temperature","°C")+" · Corriente "+fmt("ocean_current_velocity"," km/h"),10);}else{txt(137,226,"Caudal "+fmt("river_discharge"," m³/s"),11);txt(253,226,"Nivel —",11);txt(180,239,"Temperatura del agua —",11);txt(180,253,"Caudal diario · si está disponible",10);}
      txt(180,269,"Vis. "+fmt("visibility"," m")+" · Rad. "+fmt("shortwave_radiation"," W/m²"),10);txt(180,283,"Luna "+(moon===null?"—":moon+"%")+" · Actividad de peces",11);
      const score=solarDay?.score?.(solarDay.start+i*3600000);const count=Number.isFinite(score)?[0,60,70,80].filter(v=>score>=v).length:0;for(let j=0;j<4;j++){const x=111+j*36;n("path",{d:"M"+x+" 299q12-14 24 0l9-7v14l-9-7q-12 14-24 0Z",fill:"none",stroke:j<count?"#71df7c":"#7775","stroke-width":2,"stroke-linejoin":"round"});}txt(180,318,Number.isFinite(score)?"Índice orientativo":"Actividad sin datos",10);
      }
      slider.oninput=drawSummary;const heading=document.createElement("div");heading.style.cssText="text-align:left;padding:12px 12px 8px";const dateLabel=document.createElement("small");dateLabel.textContent=solarDay?new Intl.DateTimeFormat("es-CL",{dateStyle:"full"}).format(new Date(solarDay.start)):"";const state=document.createElement("div");state.textContent="Estado actual";state.style.cssText="font-size:clamp(22px,6vw,30px);font-weight:700;margin-top:8px";heading.append(dateLabel,state);const dialRow=document.createElement("div");dialRow.style.cssText="position:relative;width:100%";dialRow.append(dial);for(const [delta,side] of [[-1,"left"],[1,"right"]]){const arrow=document.createElement("button");arrow.type="button";arrow.textContent=delta<0?"‹":"›";arrow.setAttribute("aria-label",delta<0?"Hora anterior":"Hora siguiente");arrow.style.cssText="position:absolute;bottom:0;"+side+":0;width:44px;min-height:44px;padding:0;background:transparent;border:0;color:#168cff;font-size:28px";arrow.onclick=()=>{slider.value=String(Math.max(0,Math.min(23,Number(slider.value)+delta)));drawSummary();};dialRow.append(arrow);}wrap.append(heading,dialRow,slider);const ticks=document.createElement("div");ticks.style.cssText="display:flex;justify-content:space-between;font-size:11px";for(const t of ["00 h","06 h","12 h","18 h","23 h"]){const s=document.createElement("span");s.textContent=t;ticks.append(s);}wrap.insertBefore(ticks,slider);const strip=document.createElement("div");strip.style.cssText="display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:3px;margin:5px 0;width:100%";Array.from(day.options).slice(0,7).forEach((opt,j)=>{const btn=document.createElement("button");btn.type="button";const selected=day.value===opt.value;btn.style.setProperty("display","flex","important");btn.style.cssText+=";flex-direction:column;align-items:center;justify-content:center;gap:2px;min-width:0;width:100%;margin:0;padding:2px 0;border:0;background:transparent;color:CanvasText";const date=opt.text.split(" · ")[0],parts=date.split("/"),d=new Date(parts.reverse().join("-")+"T12:00:00");const label=document.createElement("small");label.textContent=Number.isFinite(+d)?new Intl.DateTimeFormat("es-CL",{weekday:"short"}).format(d):"";label.style.cssText="font-size:11px";const badge=document.createElement("span");const level=opt.text.split(" · ")[1]||"";badge.textContent=level;badge.style.cssText="font-size:10px;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;border-radius:4px;padding:2px;color:#111;background:"+(/muy alta|excelente/i.test(level)?"#72ed78":/alta|buena/i.test(level)?"#a6df70":/media|moderada/i.test(level)?"#f4d66b":"#aeb8c7");const num=document.createElement("span");num.textContent=date.split("/")[0];num.style.cssText="display:grid;place-items:center;width:min(100%,36px);aspect-ratio:1;border:1px solid #59d5eb;border-radius:50%;font-size:13px;background:"+(selected?"#59d5eb":"transparent")+";color:"+(selected?"#163e48":"CanvasText");btn.setAttribute("aria-pressed",String(selected));btn.append(badge,num,label);btn.onclick=()=>{day.value=opt.value;day.onchange();tabContent();};strip.append(btn);});wrap.append(strip);const note=document.createElement("p");note.style.cssText="font-size:10px;margin:4px 0";note.textContent="Pronóstico modelado · — sin datos disponibles";wrap.append(note);const locationRow=document.createElement("div");locationRow.style.cssText="display:flex;gap:8px;align-items:center;width:100%;padding:8px 4px;box-sizing:border-box";const locationButton=document.createElement("button");locationButton.type="button";locationButton.style.cssText="flex:1;min-width:0;white-space:normal;text-align:left;font-size:15px";locationButton.textContent=(sites[+place.value]?.[0]||"Elegir lugar")+" ▾";locationButton.onclick=()=>place.click();const gpsButton=document.createElement("button");gpsButton.type="button";gpsButton.textContent="GPS";gpsButton.style.cssText="width:auto;min-width:64px";gpsButton.onclick=gps;locationRow.append(locationButton,gpsButton);wrap.append(locationRow);tabDialog.append(wrap);drawSummary();
    }else if(activeTab==="Luna"){renderMoonPanel();
    }else if(activeTab==="Mareas"){
const panel=document.createElement("section");panel.style.cssText="width:100%;max-width:none;margin:0;padding:0;box-sizing:border-box";tabDialog.append(panel);panel.className="tideProfessional";const style=document.createElement("style");style.textContent=`.tideProfessional{font-variant-numeric:tabular-nums;line-height:1.45}.tideProfessional h2{font-weight:650;letter-spacing:-.025em;border-bottom:1px solid #8884;padding-bottom:9px}.tideProfessional p{font-size:clamp(13px,3.6vw,16px);line-height:1.55;margin:8px 0;color:inherit}.tideProfessional svg{border-radius:0;background:rgba(128,128,128,.07);margin:10px 0 16px}.tideProfessional button{border-radius:10px;padding:9px 14px;font-size:13px}.tideProfessional strong{font-weight:650}.tideProfessional>div{align-items:center}`;panel.append(style);
const heading=t=>{const h=document.createElement("h2");h.textContent=t;h.style.cssText="font-size:clamp(18px,5vw,26px);margin:0;padding:12px;background:#202022;color:white";panel.append(h);};

const line=t=>{const p=document.createElement("p");p.textContent=t;panel.append(p);};
let a=menuReadings.sea_level_height_msl||[],valid=a.map((v,i)=>({v,i})).filter(r=>Number.isFinite(r.v));const port=tidePort?.[0], requestedDay=calendar.value;
const batch=getTideBatch(port,()=>{
  if(tabDialog.open&&activeTab==="Mareas"&&tidePort?.[0]===port&&calendar.value===requestedDay)tabContent();
});
const tideZone=["Aysén","Magallanes"].includes(tidePort?.[3])?"America/Punta_Arenas":"America/Santiago";
const predicted=tideDay(batch,requestedDay,tideZone);
const strength=predicted.length?tideStrength(batch,requestedDay,tideZone):null;
const useEstimate=strength && valid.length<24 && strength.hours.filter(Boolean).length>=23;
if(useEstimate){
  a=strength.hours.map(h=>h?.height??null);
  valid=a.map((v,i)=>({v,i})).filter(r=>Number.isFinite(r.v));
}
if(predicted.length){
  const st=batch.station;
  line("tides.watch · "+(st.type==="global tide model"?"Modelo global "+st.source:"Predicción basada en "+st.name)+" · "+st.distance_km+" km · hora local");
  line("Alturas de pleamar y bajamar en metros sobre "+(batch.datum.startsWith("MSL")?"el nivel medio del mar":batch.datum)+".");
  line("Solo orientativo. No usar para navegación ni seguridad. No incluye oleaje, marejadas ni crecidas."+(port==="Corral"?" Menor precisión en el estuario.":""));
  const credit=document.createElement("small");
  credit.style.cssText="display:block;overflow-wrap:anywhere;padding:6px;font-size:12px";
  credit.textContent=batch.attribution;
  panel.append(credit);
  if(!valid.length){
    heading("Pleamares y bajamares");
    for(const e of predicted)line((e.high?"Pleamar":"Bajamar")+" · "+String(Math.floor(e.i)).padStart(2,"0")+":"+String(Math.round(e.i*60)%60).padStart(2,"0")+" · "+e.v.toFixed(2)+" m");
    return;
  }
  if(useEstimate)line("Alturas horarias aproximadas por interpolación entre mareas de tides.watch. Referencia: "+batch.datum);
  else line("Nivel y curva horaria de Open-Meteo sobre el nivel medio del mar. Las marcas indican la hora de cada marea.");
}
if(!valid.length){line("Nivel marino no disponible para este lugar y fecha. Consulta las tablas oficiales del SHOA.");return;}
const hour=Math.max(0,Math.min(23,summaryHour)),current=a[hour],delta=Number.isFinite(a[hour+1])&&Number.isFinite(current)?a[hour+1]-current:null;
const events=predicted.slice();if(!events.length)for(let i=1;i<a.length-1;i++){if(![a[i-1],a[i],a[i+1]].every(Number.isFinite))continue;const high=a[i]>a[i-1]&&a[i]>=a[i+1],low=a[i]<a[i-1]&&a[i]<=a[i+1];if(high||low){const den=a[i-1]-2*a[i]+a[i+1],offset=den?Math.max(-.5,Math.min(.5,(a[i-1]-a[i+1])/(2*den))):0;events.push({i:i+offset,v:a[i]-.25*(a[i-1]-a[i+1])*offset,high});}}
const ns="http://www.w3.org/2000/svg";const svg=(w,h)=>{const e=document.createElementNS(ns,"svg");e.setAttribute("viewBox","0 0 "+w+" "+h);e.style.cssText="width:100%;height:auto;display:block";return e;};const n=(s,t,attrs,txt)=>{const e=document.createElementNS(ns,t);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);if(txt!==undefined)e.textContent=txt;s.append(e);return e;};const label=(s,x,y,t,size=13,fill="currentColor")=>n(s,"text",{x,y,"text-anchor":"middle","font-size":size,fill},t);
const clock=i=>{const m=Math.round(i*60);return String(Math.floor(m/60)%24).padStart(2,"0")+":"+String(m%60).padStart(2,"0");};const prev=events.filter(e=>e.i<=hour).pop(),next=events.find(e=>e.i>hour);const g=svg(340,140);label(g,170,19,delta===null?"Sin tendencia":delta>0?"Subiendo":delta<0?"Bajando":"Estable",16);label(g,170,39,Number.isFinite(current)?current.toFixed(2)+" m":"—",18);n(g,"path",{d:"M115 110 A55 55 0 0 1 170 55 L170 110Z",fill:"#4925ed"});n(g,"path",{d:"M170 55 A55 55 0 0 1 225 110 L170 110Z",fill:"#ff0066"});const ang=prev&&next?Math.PI*(1-(hour-prev.i)/(next.i-prev.i)):Math.PI/2;n(g,"line",{x1:170,y1:110,x2:170+53*Math.cos(ang),y2:110-53*Math.sin(ang),stroke:"white","stroke-width":3});n(g,"circle",{cx:170,cy:110,r:5,fill:"#111"});for(const [e,x] of [[prev,60],[next,280]]){label(g,x,80,e?clock(e.i):"—",18);label(g,x,98,e?(e.high?"PLEAMAR":"BAJAMAR"):"Sin datos",11,e?.high?"#8971ff":"#ff0066");label(g,x,128,e?Math.abs(hour-e.i).toFixed(1)+" h":"—",13);}const hero=document.createElement("div");hero.style.cssText="background:#000;color:#fff;padding:12px 4px;margin:0;border-bottom:1px solid #444";const eyebrow=document.createElement("div");eyebrow.style.cssText="font-size:11px;letter-spacing:2px;color:#9bb8d9";eyebrow.textContent="NIVEL MARINO · "+(tidePort?.[0]||"").toUpperCase();const big=document.createElement("div");big.style.cssText="font-size:42px;font-weight:650;letter-spacing:-2px;line-height:1.2";big.textContent=Number.isFinite(current)?current.toFixed(2)+" m":"—";g.style.background="transparent";hero.append(eyebrow,g);panel.append(hero);
const graph=svg(360,310),lo=Math.floor((Math.min(...valid.map(r=>r.v))-.25)*2)/2,hi=Math.ceil((Math.max(...valid.map(r=>r.v))+.65)*2)/2,x=i=>43+i*12.5,y=v=>245-(v-lo)/(hi-lo)*190;
const defs=n(graph,"defs",{}),grad=n(defs,"linearGradient",{id:"tideGradient",x1:"0",y1:"0",x2:"0",y2:"1"});n(grad,"stop",{offset:"0%","stop-color":"#55d5e8"});n(grad,"stop",{offset:"70%","stop-color":"#55d5e8"});n(grad,"stop",{offset:"100%","stop-color":"#8874ee"});
n(graph,"rect",{x:43,y:55,width:300,height:190,rx:0,fill:"#181818"});const sunEvents=(solarDay?.sun||[]).map(e=>({h:(+e.t-+solarDay.start)/3600000})).filter(e=>Number.isFinite(e.h)&&e.h>=0&&e.h<=24).sort((a,b)=>a.h-b.h);if(sunEvents.length>=2){const l=x(sunEvents[0].h),rr=x(sunEvents[1].h);n(graph,"rect",{x:l,y:55,width:rr-l,height:190,fill:"#465365"});}
let segment=[];const flush=()=>{if(segment.length>1){let d="M"+x(segment[0].i)+","+y(segment[0].v);for(let j=1;j<segment.length;j++){const p=segment[j-1],q=segment[j],mid=(x(p.i)+x(q.i))/2;d+=" C"+mid+","+y(p.v)+" "+mid+","+y(q.v)+" "+x(q.i)+","+y(q.v);}n(graph,"path",{d:d+" L"+x(segment.at(-1).i)+",245 L"+x(segment[0].i)+",245 Z",fill:"url(#tideGradient)","fill-opacity":"1"});}segment=[];};a.slice(0,25).forEach((v,i)=>{if(Number.isFinite(v))segment.push({v,i});else flush();});flush();
for(const e of sunEvents){const xx=x(e.h);n(graph,"line",{x1:xx,x2:xx,y1:55,y2:245,stroke:"#ffc16a","stroke-width":1});const lx=Math.max(70,Math.min(310,xx));n(graph,"path",{d:"M"+(lx-8)+" 26 a8 8 0 0 1 16 0 Z",fill:"#ff9b19"});label(graph,lx,43,clock(e.h)+" h",16,"#ddd");}
for(const e of events){const col=e.high?"#4925ed":"#ff0066",xx=x(e.i),yy=y(predicted.length?(a[Math.round(e.i)]??a[Math.floor(e.i)]??valid[0].v):e.v),lx=Math.max(75,Math.min(310,xx)),ly=Math.max(56,Math.min(221,yy+(e.high?-29:10)));n(graph,"circle",{cx:xx,cy:yy,r:4.5,fill:col});n(graph,"rect",{x:lx-36,y:ly,width:72,height:23,rx:3,fill:col});label(graph,lx,ly+17,clock(e.i),16,"white");}
for(let i=0;i<=24;i+=4){n(graph,"line",{x1:x(i),x2:x(i),y1:245,y2:251,stroke:"currentColor"});label(graph,x(i),269,(i===24?0:i)+" h",13);}for(let j=0;j<=4;j++){const v=lo+(hi-lo)*j/4;label(graph,22,y(v)+4,v.toFixed(1),11);}label(graph,22,47,"m",12);n(graph,"line",{x1:x(hour),x2:x(hour),y1:55,y2:245,stroke:"#ff4362","stroke-width":1});n(graph,"path",{d:"M"+(x(hour)-5)+" 253 L"+x(hour)+" 245 L"+(x(hour)+5)+" 253 Z",fill:"#ff4362"});const chartCard=document.createElement("div");chartCard.style.cssText="background:#000;color:#fff;padding:0;margin:0;overflow:hidden";graph.style.background="transparent";chartCard.append(graph);graph.setAttribute("aria-label","Pleamares y bajamares · "+(port||"Puerto de referencia"));
const expand=document.createElement("button");expand.textContent="Ampliar gráfico";expand.style.cssText="display:block;margin:0 0 12px auto";expand.onclick=()=>{const o=document.createElement("div");o.style.cssText="position:fixed;inset:0;z-index:2147483647;background:Canvas;display:flex;flex-direction:column;justify-content:center;padding:12px";const close=document.createElement("button");close.textContent="Volver";close.onclick=()=>o.remove();o.append(close,graph.cloneNode(true));tabDialog.append(o);};panel.prepend(chartCard,expand,hero);
for(const e of events){const row=document.createElement("div");row.style.cssText="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));text-align:center;padding:12px 0;border:1px solid #444;background:#000;color:#fff";for(const [value,desc] of [[(e.high?"▲ ":"▼ ")+clock(e.i),e.high?"PLEAMAR":"BAJAMAR"],[e.v.toFixed(2)+" m","ALTURA"],[strength?.byTime.get(e.stamp)??"—","COEF. EST."]]){const d=document.createElement("div");d.style.cssText="min-width:0;border-right:1px solid #444";const v=document.createElement("div");v.style.cssText="font-size:clamp(17px,5vw,28px);font-weight:650";v.textContent=value;const l=document.createElement("div");l.style.cssText="font-size:clamp(10px,3vw,15px);color:#bbb";l.textContent=desc;d.append(v,l);row.append(d);}panel.append(row);}heading("Coeficiente local estimado");
const coef=svg(360,240);
const avg=strength?.series[7].value;
if(avg!=null){
  const color=tideColor(avg);
  label(coef,180,27,avg+" / 120 · "+(avg<50?"Bajo":avg<70?"Medio":avg<90?"Alto":"Muy alto"),21,color);
  label(coef,180,48,"Promedio del día · FLYSEA",13,"#ccc");
  for(const v of [0,50,70,90,120]){
    const yy=199-v*1.12;
    n(coef,"line",{x1:33,x2:353,y1:yy,y2:yy,stroke:"#45454a"});
    label(coef,16,yy+4,v,11,"#ddd");
  }
  strength.series.forEach(({key,value},i)=>{
    const xx=44+i*21;
    if(i===7)n(coef,"rect",{x:xx-10,y:60,width:20,height:162,rx:5,fill:"#ffffff25",stroke:"#eee"});
    if(value!=null){
      const bar=n(coef,"rect",{x:xx-6,y:199-value*1.12,width:12,height:value*1.12,rx:3,fill:tideColor(value)});
      n(bar,"title",{},key+" · "+value);
      label(coef,xx,194-value*1.12,value,10,"white");
    }
    label(coef,xx,215,key.slice(-2),11,i===7?"white":"#ccc");
  });
  label(coef,180,236,"Día del mes · fecha seleccionada en el centro",11,"#ccc");
}else{
  coef.setAttribute("viewBox","0 0 360 50");
  label(coef,180,30,"Sin serie suficiente para estimar el coeficiente",13,"#ddd");
}
coef.style.cssText="width:100%;height:auto;background:#000;color:white;display:block";
panel.append(coef);
if(avg!=null && strength.series.some(d=>d.value==null))line("Los días sin barra no tienen datos suficientes.");
if(avg!=null)line("Cada coeficiente corresponde al tramo hasta la siguiente pleamar o bajamar. El gráfico muestra promedios diarios. Índice orientativo de FLYSEA.");
heading("Nivel del mar");const table=document.createElement("div");table.style.cssText="background:#000;color:white;width:100%;font-variant-numeric:tabular-nums";const row=(values,head=false)=>{const r=document.createElement("div");r.style.cssText="display:grid;grid-template-columns:1fr 1fr 1fr;gap:4px;text-align:center;padding:10px 2px;border-bottom:1px solid #333;font-size:clamp(13px,4vw,18px)";for(const v of values){const cell=document.createElement(head?"strong":"span");cell.textContent=v;r.append(cell);}table.append(r);};row(["HORA","ALTURA","COEF. EST."],true);
for(let i=0;i<24;i++)row([clock(i),Number.isFinite(a[i])?a[i].toFixed(2)+" m":"—",strength?.hours[i]?.value??"—"]);
panel.append(table);const source=document.createElement("a");source.href="https://www.shoa.cl/";source.target="_blank";source.rel="noopener noreferrer";source.textContent="Consultar tablas oficiales de mareas · SHOA";source.style.cssText="display:block;padding:14px;color:#168cff";panel.append(source);heading("Ayuda");const help=document.createElement("div");help.style.cssText="background:#1c1c1e;color:#bbb;padding:16px;line-height:1.5;font-size:clamp(15px,4.5vw,20px)";const h=document.createElement("strong");h.textContent="COEFICIENTE DE MAREAS";help.append(h);const desc=document.createElement("p");desc.textContent=strength?"FLYSEA divide la diferencia de altura entre dos mareas consecutivas por la diferencia media de la serie de "+(batch.days||7)+" días ("+strength.mean.toFixed(2)+" m), multiplica por 70 y redondea con un máximo de 120. Un valor de 70 equivale al promedio local. Es una estimación propia, sin carácter oficial.":"El cálculo requiere una serie de pleamares y bajamares del mismo lugar.";help.append(desc);for(const [range,name,color] of [["< 50","Coeficiente bajo","#78ff58"],["50–69","Coeficiente medio","#ffff00"],["70–89","Coeficiente alto","#ff8900"],["≥ 90","Coeficiente muy alto","#ff0060"]]){const row=document.createElement("div");row.style.cssText="display:grid;grid-template-columns:16px 1fr 68px;gap:12px;align-items:center;padding:10px 0";const dot=document.createElement("span");dot.style.cssText="width:14px;height:14px;background:"+color+";border-radius:2px;border:1px solid #aaa";const title=document.createElement("span");title.textContent=name;const val=document.createElement("span");val.textContent=range;row.append(dot,title,val);help.append(row);}const met=document.createElement("strong");met.style.cssText="display:block;margin-top:24px";met.textContent="EFECTOS METEOROLÓGICOS EN LAS MAREAS";const mp=document.createElement("p");mp.textContent="El viento y la presión atmosférica pueden modificar el nivel observado respecto a la predicción astronómica.";help.append(met,mp);panel.append(help);if(!predicted.length)line("Estimaciones horarias de nivel marino respecto al nivel medio del mar (Open-Meteo). Los horarios se interpolan entre muestras horarias; son aproximados y no equivalen a predicciones oficiales al minuto. No utilizar para navegación.");
}else if(activeTab==="Barómetro"){
      const valid=pressureRows.filter(r=>Number.isFinite(r.value));
      if(!valid.length){tabDialog.append("Presión atmosférica no disponible para esta fecha.");return;}
      const panel=document.createElement("section");panel.style.cssText="width:100%;max-width:760px;margin:auto;box-sizing:border-box;padding:8px 12px;color:CanvasText";
      const heading=t=>{const h=document.createElement("h2");h.textContent=t;h.style.cssText="font-size:clamp(22px,5.8vw,30px);margin:24px 0 12px;border-top:1px solid #8885;padding-top:12px";panel.append(h);};
      const hour=summaryHour,idx=Math.max(0,valid.findIndex(r=>Number(r.time.slice(0,2))===hour)),v=valid[idx].value;
      const trend=i=>{const d=valid[i].value-valid[Math.max(0,i-1)].value;return i===0?["—","#999","Sin comparación"]:d>0.15?["↑","#8971ff","En ascenso"]:d<-.15?["↓","#ff0066","En descenso"]:["→","#61ce62","Estable"];};
      const [arrow,color,status]=trend(idx);
      const ns="http://www.w3.org/2000/svg";function svg(w,h){const e=document.createElementNS(ns,"svg");e.setAttribute("viewBox","0 0 "+w+" "+h);e.style.cssText="display:block;width:100%;height:auto";return e;}
      function node(parent,tag,attrs,t){const e=document.createElementNS(ns,tag);for(const [k,x] of Object.entries(attrs))e.setAttribute(k,x);if(t!==undefined)e.textContent=t;parent.append(e);return e;}
      function label(parent,x,y,t,size=12,fill="currentColor"){node(parent,"text",{x,y,fill,"font-size":size,"text-anchor":"middle","font-family":"system-ui"},t);}
      heading("Estado actual");const gauge=svg(340,310);const pt=(r,a)=>[170+r*Math.cos(a*Math.PI/180),160+r*Math.sin(a*Math.PI/180)];const arc=(r,a,b)=>"M"+pt(r,a).join(",")+" A"+r+","+r+" 0 0 1 "+pt(r,b).join(",");
      node(gauge,"circle",{cx:170,cy:160,r:133,fill:"#303033",stroke:"#555"});for(const [l,h,col] of [[990,1010,"#777"],[1010,1015,"#8651ef"],[1015,1030,"#59d5eb"],[1030,1045,"#8651ef"],[1045,1050,"#777"]])node(gauge,"path",{d:arc(119,180+(l-990)*3,180+(h-990)*3),fill:"none",stroke:col,"stroke-width":40});
      for(let k=990;k<=1050;k++){const a=180+(k-990)*3,p=pt(101,a),q=pt(k%10===0?112:106,a);node(gauge,"line",{x1:p[0],y1:p[1],x2:q[0],y2:q[1],stroke:"white","stroke-width":k%10===0?1.8:0.8});if(k%10===0){const t=pt(126,a);label(gauge,t[0],t[1]+4,k,12,"white");}}
      const ang=180+(Math.max(990,Math.min(1050,v))-990)*3,tip=pt(136,ang),tail=pt(23,ang+180);node(gauge,"path",{d:"M"+tip.join(",")+" L"+(tail[0]-4)+","+tail[1]+" L"+(tail[0]+4)+","+tail[1]+" Z",fill:color});node(gauge,"circle",{cx:170,cy:160,r:10,fill:"#111"});label(gauge,170,222,status.toUpperCase(),19,color);label(gauge,170,258,arrow,30,color);panel.append(gauge);
      const stats=document.createElement("div");stats.style.cssText="display:grid;grid-template-columns:1fr 1fr;text-align:center;border-block:1px solid #8885;padding:12px 0;gap:8px";for(const [val,desc] of [[v.toFixed(1)+" hPa","Presión"],[valid[idx].time,"Hora consultada"]]){const d=document.createElement("div"),strong=document.createElement("strong"),small=document.createElement("div");strong.textContent=val;strong.style.fontSize="24px";small.textContent=desc;d.append(strong,small);stats.append(d);}panel.append(stats);
      heading("Gráfico de presión");const graph=svg(340,220),lo=Math.floor(Math.min(...valid.map(r=>r.value)))-1,hi=Math.ceil(Math.max(...valid.map(r=>r.value)))+1;const x=h=>38+h*12.1,y=p=>185-(p-lo)/(hi-lo)*150;
      node(graph,"rect",{x:38,y:35,width:290,height:150,fill:"#7772",rx:4});if(solarDay){for(const ev of solarDay.sun||[]){const h=(ev.t-solarDay.start)/3600000;if(h<0||h>24)continue;const xx=x(h);node(graph,"line",{x1:xx,y1:35,x2:xx,y2:185,stroke:"#ffb04a","stroke-width":1.4});label(graph,Math.max(48,Math.min(308,xx)),18,new Date(ev.t).toLocaleTimeString("es-CL",{hour:"2-digit",minute:"2-digit"}),12,"#ff9c27");}}
      for(const row of valid){const h=Number(row.time.slice(0,2));node(graph,"rect",{x:x(h),y:y(row.value),width:11.2,height:185-y(row.value),fill:"#55cfe5"});}
      for(let h=0;h<=24;h+=4)label(graph,x(h),204,h+" h",10);for(const val of [lo,hi])label(graph,19,y(val)+4,val,10);label(graph,18,25,"hPa",10);node(graph,"line",{x1:x(hour)+5,y1:35,x2:x(hour)+5,y2:190,stroke:"#ff4362","stroke-width":1.5});panel.append(graph);
      heading("Previsión de presión");const table=document.createElement("div");table.style.cssText="display:grid;grid-template-columns:55px 76px minmax(0,1fr) 72px;gap:8px;align-items:center;font-size:clamp(15px,4.2vw,20px)";for(const t of ["Hora","hPa","","Tendencia"]){const d=document.createElement("strong");d.textContent=t;d.style.fontSize="12px";table.append(d);}valid.forEach((r,i)=>{const [a,col]=trend(i);for(const t of [r.time,r.value.toFixed(1)]){const d=document.createElement("span");d.textContent=t;table.append(d);}const bar=document.createElement("div");bar.style.cssText="height:24px;background:#55cfe5;width:"+(15+85*(r.value-lo)/(hi-lo))+"%";const tr=document.createElement("span");tr.textContent=a;tr.style.cssText="text-align:center;color:"+col+";font-size:28px";table.append(bar,tr);});panel.append(table);
      heading("Ayuda");for(const [a,col,t,desc] of [["↓","#ff0066","En descenso","La presión está disminuyendo."],["→","#61ce62","Estable","Variación inferior a 0,15 hPa por hora."],["↑","#8971ff","En ascenso","La presión está aumentando."]]){const row=document.createElement("div");row.style.cssText="display:grid;grid-template-columns:32px 1fr;gap:10px;padding:12px 0;border-bottom:1px solid #8885";const icon=document.createElement("strong");icon.textContent=a;icon.style.cssText="color:"+col+";font-size:28px";const text=document.createElement("div");text.textContent=t+" · "+desc;row.append(icon,text);panel.append(row);}const note=document.createElement("p");note.textContent="Presión en superficie modelada por Open-Meteo. Los colores del dial son referencias visuales, no una predicción validada de capturas. La presión por sí sola no determina la actividad de los peces.";note.style.cssText="font-size:13px;opacity:.8";panel.append(note);tabDialog.append(panel);
    }else if(activeTab!=="Ayuda"){
      const fields={"Mareas":[["sea_level_height_msl","Nivel marino modelado (no tabla oficial)","m"]],"Nivel del agua":[["river_discharge","Caudal modelado (no altura del agua)","m³/s"]],"Caudal":[["river_discharge","Caudal modelado","m³/s"]],"Oleaje":[["wave_height","Altura de ola","m"],["wave_period","Periodo","s"],["wave_direction","Dirección","°"]],"Viento":[["wind_speed_10m","Viento","km/h"],["wind_gusts_10m","Ráfagas","km/h"],["wind_direction_10m","Dirección","°"]],"Tiempo":[["temperature_2m","Temperatura","°C"],["rain","Lluvia","mm"],["visibility","Visibilidad (indicador de niebla)","m"],["relative_humidity_2m","Humedad","%"],["cloud_cover","Nubosidad","%"],["dew_point_2m","Punto de rocío","°C"],["apparent_temperature","Sensación térmica","°C"],["precipitation_probability","Probabilidad de precipitación","%"]],"Mar":[["wave_height","Oleaje","m"],["sea_level_height_msl","Nivel marino","m"]],"Agua dulce":[["river_discharge","Caudal","m³/s"],["temperature_2m","Temperatura del aire","°C"]],"Aire":[["temperature_2m","Temperatura","°C"],["surface_pressure","Presión","hPa"]],"Resumen":[["temperature_2m","Aire","°C"],["wind_speed_10m","Viento","km/h"],["surface_pressure","Presión","hPa"]]};
      if(activeTab==="Actividad"){const panel=document.createElement("div");panel.className="sol";tabDialog.style.setProperty("padding-inline","0","important");panel.style.cssText="box-sizing:border-box;width:100%;min-width:0;max-width:none;margin:0;text-align:center;align-self:stretch";for(const child of box.children){if(!child.matches(".today,.heading,.focus,.cells,.plot,.periodList,.help"))continue;const copy=child.cloneNode(true);if(copy.matches(".plot")){copy.style.marginTop="12px";const zoom=copy.querySelector(".zoom");if(zoom)zoom.onclick=()=>{const chart=copy.querySelector("svg");if(chart){const expanded=chart.style.maxHeight==="70dvh";chart.style.maxHeight=expanded?"53vh":"70dvh";zoom.textContent=expanded?"⛶":"Cerrar";}};}for(const fish of copy.querySelectorAll(".fishMark"))fish.style.cssText="display:inline-block;width:clamp(20px,6.1vw,30px);max-width:calc((100% - 6px)/3);flex:0 0 auto;min-width:0;height:auto;vertical-align:middle;margin:0 1px;color:CanvasText";for(const group of copy.querySelectorAll(".cells [aria-label],.legend>div")){if(group.querySelector(".fishMark")){group.style.setProperty("display","flex","important");group.style.setProperty("justify-content","center","important");group.style.setProperty("align-items","center","important");group.style.setProperty("min-width","0","important");group.style.setProperty("gap","3px","important");group.style.setProperty("flex-wrap","nowrap","important");group.style.setProperty("width","100%","important");}}const rules=copy.querySelector("[data-rules]");if(rules)rules.onclick=()=>box.querySelector("[data-rules]")?.click();if(copy.matches(".cells,.periodList")){copy.style.setProperty("width","100%","important");copy.style.setProperty("max-width","none","important");}for(const cells of [ ...(copy.matches(".cells")?[copy]:[]),...copy.querySelectorAll(".cells")]){const count=cells.children.length;cells.style.cssText="display:grid!important;grid-template-columns:repeat("+count+",minmax(0,1fr))!important;grid-auto-flow:row!important;width:100%!important;max-width:none!important;min-height:58px;align-items:stretch;gap:0!important;margin:0!important;border-bottom:1px solid #8886;box-sizing:border-box";for(const cell of cells.children){cell.style.cssText="min-width:0!important;width:100%!important;max-width:none!important;box-sizing:border-box;display:flex!important;flex-direction:column;align-items:center;justify-content:center;padding:9px 3px!important;font-size:clamp(14px,4.5vw,22px);overflow-wrap:break-word;text-align:center";for(const small of cell.querySelectorAll("small"))small.style.cssText="display:block;font-size:clamp(10px,3vw,14px);margin-top:5px;text-transform:uppercase";}}for(const row of copy.querySelectorAll(".periodTitle"))row.style.cssText="width:100%;box-sizing:border-box;text-align:center;padding:10px 0;border-bottom:1px solid #8886";if(copy.matches(".help")){copy.style.cssText="width:100%;max-width:none;box-sizing:border-box;margin:12px 0 0;padding:0 0 12px;text-align:center";for(const row of copy.querySelectorAll(".legend")){row.style.cssText="display:grid!important;grid-template-columns:minmax(0,1fr) minmax(0,1fr)!important;align-items:center;gap:0;width:100%;box-sizing:border-box;padding:10px 3px!important;min-height:48px;border-bottom:1px solid #8886;font-size:clamp(13px,4vw,19px);overflow-wrap:anywhere";}for(const h of copy.querySelectorAll(".helpTitle"))h.style.cssText="width:100%;box-sizing:border-box;padding:10px 4px;text-align:center;border-bottom:1px solid #8886";}panel.append(copy);}tabDialog.append(panel);}
      else if(activeTab==="Sol"){renderSolarPanel();}
      else if(extraForecastTabs.has(activeTab)){renderAdditionalForecast(activeTab);}
      else for(const [key,label,unit] of fields[activeTab]||[]){const h=document.createElement("h3");h.textContent=label;tabDialog.append(h);const rows=menuReadings[key]||[];if(!rows.some(Number.isFinite)){tabDialog.append("Sin datos disponibles para este lugar y fecha.");continue;}if(rows.filter(Number.isFinite).length>1){
 const ns="http://www.w3.org/2000/svg",svg=document.createElementNS(ns,"svg");svg.setAttribute("viewBox","0 0 340 160");svg.setAttribute("role","img");svg.setAttribute("aria-label",label+" · evolución horaria");svg.style.cssText="display:block;width:100%;height:auto;margin:8px 0 12px";
 const valid=rows.filter(Number.isFinite),lo=Math.min(...valid),hi=Math.max(...valid),span=hi-lo||1;
 const x=i=>48+i*278/Math.max(1,rows.length-1),y=v=>hi===lo?65:116-(v-lo)*102/span;
 function node(tag,attrs,txt){const n=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);if(txt!==undefined)n.textContent=txt;svg.append(n);return n;}
 for(let j=0;j<3;j++){const yy=14+j*51;node("line",{x1:48,x2:326,y1:yy,y2:yy,stroke:"currentColor",opacity:".15"});node("text",{x:43,y:yy+4,"text-anchor":"end",fill:"currentColor","font-size":10},(hi-(hi-lo)*j/2).toFixed(1));}
 let path="",prev=false;rows.forEach((v,i)=>{if(!Number.isFinite(v)){prev=false;return;}path+=(prev?" L":" M")+x(i)+" "+y(v);prev=true;});node("path",{d:path,fill:"none",stroke:"#229aff","stroke-width":2.5,"stroke-linejoin":"round","stroke-linecap":"round"});
 for(const i of [...new Set([0,Math.floor((rows.length-1)/2),rows.length-1])])node("text",{x:x(i),y:137,"text-anchor":i===0?"start":i===rows.length-1?"end":"middle",fill:"currentColor","font-size":11},menuTimes[i]||String(i).padStart(2,"0")+":00");node("text",{x:48,y:155,fill:"currentColor","font-size":10},unit+" · Open-Meteo");tabDialog.append(svg);
 }rows.forEach((v,i)=>{if(!Number.isFinite(v))return;const row=document.createElement("p");row.style.cssText="margin:4px 0;padding:5px;border-bottom:1px solid #7774";row.textContent=(rows.length===1?"Diario":menuTimes[i]||String(i).padStart(2,"0")+":00")+" · "+v+" "+unit;tabDialog.append(row);});}
    }else{
      const help=box.querySelector(".help");if(help){const copy=help.cloneNode(true);copy.querySelector("[data-rules]")?.addEventListener("click",()=>{tabDialog.close();help.querySelector("[data-rules]")?.click();});tabDialog.append(copy);}
      const info=el.querySelector(".solContext");if(info){const copy=info.cloneNode(true);copy.open=true;tabDialog.append(copy);}
    }
  }
  const historyTabs=[];let goingBack=false;
  let sideMenu=null,sideTrigger=null;
  const forecastTabs=[["Resumen","Resumen","list"],[sea?"Mareas":"Nivel del agua",sea?"Mareas":"Agua","water"],["Sol","Sol","sun"],["Luna","Luna","moon"],["Actividad","Actividad","fish"],["Barómetro","Barómetro","gauge"],[sea?"Oleaje":"Caudal",sea?"Oleaje":"Caudal","wave"],["Viento","Viento","wind"],["Tiempo","Tiempo","cloud"],[sea?"Mar":"Agua dulce",sea?"Mar":"Agua dulce","water"],["Probabilidad","Probabilidad","bars"],["Aire","Aire","air"]];
  function forecastStep(delta){
    if(sideMenu)return false;
    const index=forecastTabs.findIndex(([name])=>name===(tabDialog.open?activeTab:"Actividad"));
    if(index<0||!forecastTabs[index+delta])return false;
    openTab(forecastTabs[index+delta][0]);return true;
  }
  // Horizontal gestures move exactly one section; never interfere with forms, the
  // hour slider, vertical scrolling, zoomed graphs or the options button.
  function bindForecastSwipe(host){
    let start=null;
    function skip(target){const bar=target.closest(".forecast-bar");if(bar)return !target.closest("[data-forecast-strip]");return !!target.closest("input,select,textarea,button,a,[contenteditable], [role=slider],.expanded,[data-side-menu]");}
    function begin(e){if(sideMenu||e.touches.length!==1||skip(e.target)){start=null;return;}start={x:e.touches[0].clientX,y:e.touches[0].clientY};}
    function finish(e){if(!start)return;const p=e.changedTouches[0],dx=p.clientX-start.x,dy=p.clientY-start.y;start=null;if(Math.abs(dx)<52||Math.abs(dx)<1.45*Math.abs(dy))return;if(forecastStep(dx<0?1:-1)){if(e.cancelable)e.preventDefault();}}
    host.addEventListener("touchstart",begin,{passive:true});host.addEventListener("touchend",finish,{passive:false});host.addEventListener("touchcancel",()=>{start=null;},{passive:true});
  }
  function syncMenuButtons(){
    for(const host of [el,tabDialog])for(const b of host.querySelectorAll("[data-forecast-options]"))b.setAttribute("aria-expanded",String(!!sideMenu));
  }
  function closeSideMenu(restoreFocus=true){
    if(!sideMenu)return;
    const trigger=sideTrigger;sideMenu.remove();sideMenu=null;sideTrigger=null;syncMenuButtons();
    if(restoreFocus){const b=trigger?.isConnected?trigger:(tabDialog.open?tabDialog:el).querySelector("[data-forecast-options]");b?.focus({preventScroll:true});}
  }
  // Three adjacent sections, selected in the middle except at the two ends.
  function makeForecastBar(selected,withBack){
    const bar=document.createElement("div");bar.className="forecast-bar";bar.setAttribute("role","navigation");bar.setAttribute("aria-label","Pestañas de previsión");
    bar.style.cssText="display:flex!important;align-items:stretch!important;gap:0!important;width:100%!important;max-width:720px!important;min-width:0!important;height:48px!important;min-height:48px!important;box-sizing:border-box;margin:0 auto!important;position:sticky;top:0;z-index:30;background:var(--chrome,Canvas);border-bottom:1px solid var(--line,#8885);overflow:hidden;\u002dwebkit-text-size-adjust:100%";
    const button=(label,name,kind)=>{
      const b=document.createElement("button");b.type="button";b.textContent=label;b.setAttribute("aria-label",name);
      b.style.cssText="display:flex!important;align-items:center!important;justify-content:center!important;flex-shrink:0!important;width:auto!important;min-width:0!important;max-width:none!important;height:48px!important;min-height:48px!important;margin:0!important;padding:0 9px!important;box-sizing:border-box!important;font:600 16px/1.15 system-ui!important;white-space:nowrap!important;background:transparent!important;color:var(--blue,#168cff)!important;border:0!important;border-bottom:3px solid transparent!important;border-radius:0!important;box-shadow:none!important;letter-spacing:normal!important";
      if(kind){b.style.setProperty("flex","0 0 44px","important");b.style.setProperty("width","44px","important");b.style.setProperty("padding","0","important");b.style.setProperty("font-size",kind==="options"?"23px":"25px","important");}
      if(name===selected){b.setAttribute("aria-current","page");b.style.setProperty("color","var(--ink,CanvasText)","important");b.style.setProperty("border-bottom-color","var(--violet,#a579ff)","important");}
      return b;
    };
    const back=button("‹","Volver","back");back.onclick=backAction;bar.append(back);
    const strip=document.createElement("div");strip.dataset.forecastStrip="";strip.style.cssText="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));flex:1 1 auto;min-width:0;overflow:hidden;touch-action:pan-y";
    const idx=Math.max(0,forecastTabs.findIndex(([name])=>name===selected)),start=Math.min(forecastTabs.length-3,Math.max(0,idx-1));
    for(const [name,label] of forecastTabs.slice(start,start+3)){
      const b=button(label,name);b.dataset.forecastTab=name;b.style.setProperty("width","100%","important");b.style.setProperty("padding","0 3px","important");
      const text=document.createElement("span");text.textContent=label;text.style.cssText="display:block;min-width:0;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap";b.replaceChildren(text);
      b.onclick=()=>{if(name==="Actividad"&&!withBack){closeSideMenu(false);el.scrollTop=0;el.onscroll();}else if(name!==selected)openTab(name);};strip.append(b);
    }
    bar.append(strip);
    const more=button("•••","Opciones","options");more.dataset.forecastOptions="";more.setAttribute("aria-haspopup","dialog");more.setAttribute("aria-expanded",String(!!sideMenu));more.style.setProperty("align-self","center","important");more.style.setProperty("height","30px","important");more.style.setProperty("min-height","30px","important");more.style.setProperty("background","#7774","important");more.style.setProperty("border-radius","22px","important");more.style.setProperty("border-bottom","0","important");more.onclick=()=>openSideMenu(more);bar.append(more);
    let lastWheel=0;
    strip.addEventListener("wheel",e=>{if(Math.abs(e.deltaX)<Math.max(18,Math.abs(e.deltaY)))return;e.preventDefault();const now=Date.now();if(now-lastWheel<350)return;lastWheel=now;forecastStep(e.deltaX>0?1:-1);},{passive:false});
    bar.addEventListener("keydown",e=>{if(e.key!=="ArrowLeft"&&e.key!=="ArrowRight")return;if(forecastStep(e.key==="ArrowLeft"?-1:1)){e.preventDefault();requestAnimationFrame(()=>{(tabDialog.open?tabDialog:el).querySelector(".forecast-bar [aria-current=page]")?.focus({preventScroll:true});});}});
    return bar;
  }
  function openSideMenu(trigger){
    if(sideMenu){closeSideMenu();return;}
    const overlay=document.createElement("div");sideMenu=overlay;sideTrigger=trigger;overlay.dataset.sideMenu="";
    overlay.style.cssText="position:fixed;inset:calc(env(safe-area-inset-top,0px) + 48px) 0 0;z-index:2147483647;background:#0009;display:flex;justify-content:flex-end";
    const drawer=document.createElement("div");drawer.setAttribute("role","dialog");drawer.setAttribute("aria-label","Menú de previsión");drawer.style.cssText="width:min(82vw,480px);height:100%;overflow:auto;background:Canvas;box-shadow:-8px 0 20px #0004";
    overlay.onclick=e=>{if(e.target===overlay)closeSideMenu();};overlay.append(drawer);
    const grid=document.createElement("div");grid.style.cssText="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1px;background:#7775";
      const entries=forecastTabs.map(([name,,key])=>[name,key]);
      const paths={list:"M5 3h14v18H5z M8 8h8 M8 12h8 M8 16h5",water:"M2 8q5-5 10 0t10 0 M2 15q5-5 10 0t10 0",sun:"M12 2v3 M12 19v3 M2 12h3 M19 12h3 M5 5l2 2 M17 17l2 2 M5 19l2-2 M17 7l2-2 M12 6a6 6 0 1 0 0 12a6 6 0 1 0 0-12",moon:"M20 15A9 9 0 0 1 9 3a9 9 0 1 0 11 12",fish:"M2 12q8-12 16-3l4-4v14l-4-4Q10 24 2 12z",gauge:"M3 18a10 10 0 1 1 18 0 M12 15l5-7",wave:"M2 20Q4 2 18 5Q8 8 14 15Q18 20 22 16",wind:"M2 8h14q6 0 3-5 M2 12h18 M2 16h12q6 0 3 5",cloud:"M5 18a5 5 0 0 1 0-10q5-8 11 0a5 5 0 1 1 2 10z",bars:"M4 20V9h3v11z M10 20V3h3v17z M16 20V13h3v7z",air:"M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20 M7 9h1 M15 7h1 M13 16h1"};
      for(const [name,key] of entries){const b=document.createElement("button");b.type="button";b.style.cssText="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;min-height:92px;margin:0;border-radius:0;background:Canvas;color:CanvasText;width:100%;font-size:clamp(14px,4vw,20px)";b.innerHTML='<svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[key]+'"/></svg>';b.append(document.createTextNode(name));b.onclick=()=>{closeSideMenu(false);openTab(name);};grid.append(b);}drawer.append(grid);
    grid.style.cssText+=";min-height:100%;grid-template-rows:repeat(6,minmax(92px,1fr))";document.body.append(overlay);syncMenuButtons();}
function openTab(name){closeSideMenu(false);if(name==="Opciones")return;if(!goingBack&&tabDialog.open&&activeTab!==name)historyTabs.push(activeTab);if(activeTab!==name)tabDialog.scrollTop=0;activeTab=name;tabDialog.open=true;tabDialog.style.display="block";const renderTab=()=>{if(!tabDialog.open||activeTab!==name)return;try{tabContent();}catch(error){const message=document.createElement("p");message.textContent="No se pudo cargar esta información. Intenta nuevamente.";tabDialog.append(message);console.error(error);}};if(name==="Actividad"){requestAnimationFrame(()=>requestAnimationFrame(renderTab));}else renderTab();}
  tabDialog.style.zIndex="2147483646";tabDialog.style.boxSizing="border-box";tabDialog.style.maxWidth="100vw";tabDialog.style.overflowX="hidden";
  function astroCurve(body,d){const ns="http://www.w3.org/2000/svg",s=document.createElementNS(ns,"svg");s.setAttribute("viewBox","0 0 340 155");s.style.cssText="width:100%;height:auto";const o=new Astronomy.Observer(d.lat,d.lon,0);function n(tag,a,t){const e=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(a))e.setAttribute(k,v);if(t)e.textContent=t;s.append(e);}n("text",{x:10,y:12,fill:"currentColor","font-size":12},"Altura sobre el horizonte");n("line",{x1:20,x2:320,y1:75,y2:75,stroke:"currentColor",opacity:.5});const pts=[];for(let i=0;i<=48;i++){const t=new Date(d.start+(d.end-d.start)*i/48),q=Astronomy.Equator(body,t,o,true,true),h=Astronomy.Horizon(t,o,q.ra,q.dec,"normal").altitude;pts.push([20+i*300/48,75-h*.65]);}n("polyline",{points:pts.map(p=>p.join(",")).join(" "),fill:"none",stroke:body==="Moon"?"#a9b9ed":"#f4b942","stroke-width":3});for(let i=0;i<=4;i++)n("text",{x:20+i*75,y:150,fill:"currentColor","font-size":10,"text-anchor":"middle"},String(i*6).padStart(2,"0")+":00");tabDialog.append(s);}
  el.addEventListener("flysea-summary-open",()=>openTab("Resumen"));
  function backAction(){if(sideMenu){closeSideMenu();return;}if(tabDialog.open){if(historyTabs.length){goingBack=true;openTab(historyTabs.pop());goingBack=false;}else tabDialog.close();}else el.querySelector("[data-menu]")?.click();}
  el.querySelector(".solHead").style.zIndex="30";
  el.querySelector("[data-forecast-bar]").replaceChildren(makeForecastBar("Actividad",false));
  bindForecastSwipe(el);bindForecastSwipe(tabDialog);
  document.addEventListener("keydown",e=>{if(e.key==="Escape"&&sideMenu){e.preventDefault();closeSideMenu();}});

  el.querySelector("[data-env]").onclick=()=>jump(".solContext");

  el.querySelector("[data-start]").onclick=()=>{el.scrollTop=0;el.onscroll();};
  el.querySelector("[data-map]").onclick=()=>jump(".solLocation");
  el.querySelector("[data-week]").onclick=()=>jump(".solWeekly");
  el.querySelector("[data-menu]").onclick=()=>Array.from(document.querySelectorAll("header button")).find(b=>b.textContent==="‹ Menú")?.click();
  const caption=el.querySelector(".caption");
  el.onscroll=()=>{
    const plot=box.querySelector(".plot");
    if(!plot)return;
    const y=el.querySelector(".solHead").offsetHeight+1;
    caption.textContent=el.scrollTop<5?"ACTIVIDAD DE LOS PECES":box.querySelector(".help").getBoundingClientRect().top<=y?"Ayuda":
      plot.getBoundingClientRect().top<=y?"Períodos de actividad":el.scrollTop>40?"Estado actual":"ACTIVIDAD DE LOS PECES";
  };
  box.onclick=e=>{
    if(e.target.closest("[data-rules]")){
      const field=selector=>document.getElementById(selector);
      field("regDate").value=calendar.value;
      const [name,,,region,type]=sites[+place.value]||[];
      field("regRegion").value=type?"":region||"";
      field("regWater").value=sea?"Mar":"Agua dulce";
      field("regWater").dispatchEvent(new Event("change"));
      const sector=field("regSector");
      if(Array.from(sector.options).some(opt=>opt.value===name))sector.value=name;
      else sector.value="";
      field("regSpecies").value="";
      sector.dispatchEvent(new Event("change"));
      document.dispatchEvent(new Event("regulations"));
    }
    if(e.target.closest(".zoom")){
      el.classList.toggle("expanded");
      e.target.textContent=el.classList.contains("expanded")?"Cerrar":"⛶";
    }
  };
  let selectedDate="";
  calendar.onchange=()=>{selectedDate=calendar.value||"";render();log();};
  function shiftDay(n){const d=new Date((calendar.value||new Date().toISOString().slice(0,10))+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+n);selectedDate=d.toISOString().slice(0,10);render();log();}
  el.querySelector("[data-prev]").onclick=()=>shiftDay(-1);
  el.querySelector("[data-next]").onclick=()=>shiftDay(1);
  let gpsCoords=null;
  function options(keep) {
    const fold = (t) =>
      t
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
    const q = fold(search.value),
      list = [];
    const distance=([,a,b])=>gpsCoords?111*Math.hypot(a-gpsCoords.latitude,(b-gpsCoords.longitude)*Math.cos(gpsCoords.latitude*Math.PI/180)):0;
    const ranked=sites.map((s,i)=>({s,i})).sort((a,b)=>distance(a.s)-distance(b.s));
    ranked.forEach(({s:[n,a,b],i}) => {
      if (i === keep || (fold(n).includes(q)))
        list.push(
          new Option(n + (gpsCoords?" · "+Math.round(distance(sites[i]))+" km":""), i),
        );
    });
    place.replaceChildren(...list);
    if (keep !== undefined) place.value = keep;
  }
  options(0);
  placeSearchPanel(place,sites,sea);
  search.oninput = async () => {
    await extra;
    serial++;
    options();
    if (place.options.length) place.onchange();
    else
      note.textContent = "Sin coincidencias. Se mantiene el gráfico anterior.";
  };
  extra.then(() => options(+place.value));

  let serial = 0,
    opened = false,
    timer;
  const labels = ["Baja", "Media", "Alta", "Muy alta"];
  // Only retain the last few weeks in this panel. Weather stays live.
  const recentDays = new Map();
  function dayData(lat, lon, start, end) {
    const key = [lat, lon, +start, +end].join(':');
    if (recentDays.has(key)) return recentDays.get(key);
    const result = solunar(lat, lon, start, end);
    if (recentDays.size >= 24) recentDays.delete(recentDays.keys().next().value);
    recentDays.set(key, result);
    return result;
  }
  function render() {
    if (place.selectedIndex < 0) return;
    pressureRows=[];menuReadings={};menuTimes=[];menuFieldTimes={};riverSeries=null;windSeaGrid=null;windLandGrid=null;detailLoaders={};detailStatus={probability:"idle",air:"idle",windSea:"idle"};
    const id = ++serial,
      [name, lat, lon, region, type] = sites[+place.value],
      zone = ["Aysén", "Magallanes"].includes(region)
        ? "America/Punta_Arenas"
        : "America/Santiago";
    const river = /^(Río|Estero)\b/i.test(type || name);
    const distance=s=>{const rad=Math.PI/180;return Math.sin((s[1]-lat)*rad/2)**2+Math.cos(lat*rad)*Math.cos(s[1]*rad)*Math.sin((s[2]-lon)*rad/2)**2;};tidePort=sea?tidePorts.reduce((best,s)=>!best||distance(s)<distance(best)?s:best,null):null;
    marineReference=sea?(type==="GPS"&&tidePort?tidePort:sites[+place.value]):null;marineReferenceLabel=marineReference?marineReference[0]+(marineReference!==sites[+place.value]?" · referencia costera a "+Math.round(12742*Math.asin(Math.sqrt(distance(marineReference))))+" km":""):"sin referencia marina";
    const iso = new Intl.DateTimeFormat("sv-SE", { timeZone: zone }).format;
    const clock = new Intl.DateTimeFormat("es-CL", {
        timeZone: zone,
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      }).format;
    const today=iso(new Date());
    const chosen=selectedDate||today;
    const offset=Math.round((Date.parse(chosen)-Date.parse(today))/86400000);
    const base = Date.parse(today + "T12:00Z")+Math.floor(offset/7)*7*86400000;
    const midnight = (date) => {
      let lo = Date.parse(date) - 43200000,
        hi = lo + 86400000;
      while (hi - lo > 1) {
        let mid = Math.floor((lo + hi) / 2);
        if (iso(mid) < date) lo = mid;
        else hi = mid;
      }
      return hi;
    };
    const dates = Array.from({ length: 8 }, (_, i) => iso(base + i * 86400000));
    const bounds = dates.map(midnight);
    const week = dates
      .slice(0, 7)
      .map((d, i) => dayData(lat, lon, bounds[i], bounds[i + 1]));
    const index = Math.max(0,dates.indexOf(chosen));
    calendar.value=dates[index];
    day.replaceChildren(
      ...week.map(
        (w, i) =>
          new Option(
            dates[i].split("-").reverse().join("/") + " · " + labels[w.level],
            i,
          ),
      ),
    );
    day.value = index;
    let overview=el.querySelector(".solWeek");
    if(!overview){overview=document.createElement("div");overview.className="solWeek";overview.style.cssText="display:grid;grid-template-columns:repeat(auto-fit,minmax(105px,1fr));gap:8px;margin:12px 0";const weekly=document.createElement("details");weekly.className="solWeekly";const summary=document.createElement("summary");summary.textContent="Ver actividad de los 7 días";weekly.append(summary,overview);box.after(weekly);}
    overview.replaceChildren();
    week.forEach((w,i)=>{const b=document.createElement("button");b.type="button";b.style.cssText="padding:10px 5px;margin:0;min-width:0;border:1px solid currentColor;"+(i===index?"outline:2px solid #55a99b;":"");const d=document.createElement("small");d.textContent=new Intl.DateTimeFormat("es-CL",{weekday:"short",day:"numeric",month:"numeric",timeZone:zone}).format(bounds[i]+43200000);const level=document.createElement("strong");level.textContent=labels[w.level];level.style.display="block";b.append(d,level);b.setAttribute("aria-pressed",String(i===index));b.onclick=()=>{day.value=i;day.onchange();};overview.append(b);});

    const start = bounds[index],
      end = bounds[index + 1],
      { sun, events, bars, level } = week[index];
    const fmt = (t) =>
      clock(t) + (t < start ? " (−1 día)" : t >= end ? " (+1 día)" : "");
    const periods = events.map(e=>({...e,a:e.t-e.r*3600000,b:e.t+e.r*3600000}));
    const following = chosen===today ? (week[index+1] || dayData(lat,lon,end,midnight(iso(end+36*3600000)))) : null;
    const upcoming = periods.concat((following?.events || []).map(e=>({...e,a:e.t-e.r*3600000,b:e.t+e.r*3600000})).filter(e=>e.a>=end));
    const kind=e=>e.r===1?'Mayor':'Menor';
    const eventName=e=>e.name==='Salida'?'Salida de la luna':e.name==='Puesta'?'Puesta de la luna':e.name;
    const x=t=>45+288*(t-start)/(end-start);
    solarDay={start,end,lat,lon,zone,sun,score:week[index].score};
    const rise=sun.find(e=>e.name==='Amanecer'),set=sun.find(e=>e.name==='Atardecer');
    const duration=(t,elapsed=false)=>{const m=(elapsed?Math.floor:Math.ceil)(t/60000);return Math.floor(m/60)+' h '+m%60+' min'};
    const score=week[index].score;
    const longDate=new Intl.DateTimeFormat('es-CL',{timeZone:zone,dateStyle:'full'}).format(start);
    datePick.querySelector("span").textContent=new Intl.DateTimeFormat('es-CL',{timeZone:zone,day:'numeric',month:'short',year:'numeric'}).format(start);
    const yesterday=chosen===today?dayData(lat,lon,start-86400000,start).events
      .map(e=>({b:e.t+e.r*3600000})).filter(e=>e.b<=start).at(-1):null;
    function draw() {
      const now=Date.now(), current=now>=start && now<end;
      const active=current && periods.find(e=>e.a<=now && now<e.b);
      const next=current && upcoming.find(e=>e.a>now);
      const fish=n=>n?Array.from({length:n},()=>'<svg class="fishMark" viewBox="0 0 48 36" aria-hidden="true"><path d="M3 18 Q10 10 18 8 Q25 1 34 7 L28 10 Q34 13 37 16 L45 12 L45 24 L37 20 Q32 25 27 27 L30 32 Q22 33 17 27 Q8 25 3 18Z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/><circle cx="12" cy="16" r="1.6" fill="currentColor"/></svg>').join(''):'—';
      const focus=active||next||periods.find(e=>e.a>=start)||periods[0];
      const previous=periods.filter(e=>e.b<=now).at(-1)||yesterday;
      const periodLevel=e=>[60,70,80].filter(n=>score(e.t)>=n).length;
      const number=e=>periods.filter(p=>p.a>=start&&p.a<=e.a).length;
      const item=(v,k)=>`<div>${v}<small>${k}</small></div>`;
      const time=t=>`<b>${clock(t)}</b> h`;
      const activity=e=>`<div aria-label="${labels[periodLevel(e)]}">${fish(periodLevel(e))}</div>`;
      const periodName=e=>e.a<start?'PERÍODO DEL DÍA ANTERIOR':e.a>=end?'Mañana':'Período '+number(e);
      const solar=e=>{
        const pos=x(e.t);
        return `<path d="M${pos} 48v178" stroke="#ffdaaf"/>
          <g transform="translate(${Math.max(48,Math.min(pos,325))},17)" fill="#ff9200">
           <path d="M-16 0h20M-12 0a6 6 0 0 1 12 0M-6 -8v-3M-12 -6l-2 -2M0 -6l2 -2" stroke="#ff9200" stroke-width="1.5"/>
           <path d="${e===rise?'M9 0h8l-4 -6Z':'M9 -6h8l-4 6Z'}"/>
           <text y="23" text-anchor="middle" fill="var(--secondary)" font-size="16">${clock(e.t)} h</text>
          </g>`;
      };
      el.querySelector(".emblem").innerHTML=fish(1);
      box.innerHTML=`
        <div class="today">${current?'Hoy, ':''}${longDate}</div>
        <div class="heading">${current?'Estado actual':'Previsión del día'}</div>
        ${focus?`<div class="focus">${active?'En curso':next?'Siguiente':'Primer período'}<br>
          <b>${focus.a>=end?'Mañana · ':focus.a<start?'Ayer · ':number(focus)+'. '}Período ${kind(focus).toLowerCase()}</b></div>
          <div class="cells">${item(time(focus.a),'Inicio')}${activity(focus)}${item(time(focus.b),'Fin')}</div>`:''}
        ${current?`<div class="cells">
          ${active?item('<b>'+duration(active.b-now)+'</b>','Para finalizar'):item(previous?'<b>'+duration(now-previous.b,true)+'</b>':'—','Período anterior')}
          ${item(next?'<b>'+duration(next.a-now)+'</b>':'—',active?'Próximo inicio':'Para inicio')}
        </div>`:''}
        <div class="plot">
         <div class="heading">Períodos de actividad</div>
         <svg class="solChart" viewBox="0 0 360 260" role="img" aria-label="Actividad cada media hora. Amanecer ${rise?clock(rise.t):'sin dato'}. Atardecer ${set?clock(set.t):'sin dato'}">
          <defs><linearGradient id="solBars" x1="0" y1="1" x2="0" y2="0"><stop stop-color="#66c7ed"/><stop offset="1" stop-color="#8980f5"/></linearGradient></defs>
          <rect x="45" y="48" width="288" height="178" fill="var(--chrome)"/>
          ${rise||set?`<rect x="${rise?x(rise.t):45}" y="48" width="${(set?x(set.t):333)-(rise?x(rise.t):45)}" height="178" fill="#8bb1dc" opacity=".4"/>`:''}
          ${sun.map(solar).join('')}
          <g fill="var(--secondary)" font-size="10"><text x="15" y="85">máx –</text><text x="17" y="209">mín –</text></g>
          ${bars.map((v,i)=>`<rect x="${45+i*6}" y="${226-v*1.48}" width="5.35" height="${v*1.48}" rx="2.5" fill="url(#solBars)"><title>${clock(start+i*(end-start)/48)} · ${v}/100</title></rect>`).join('')}
          ${Array.from({length:13},(_,i)=>`<path d="M${45+i*24} 228v5" stroke="var(--secondary)"/>${i%2?'':`<text x="${45+i*24}" y="252" text-anchor="middle" fill="var(--secondary)" font-size="12">${+clock(start+i*(end-start)/12).split(':')[0]} h</text>`}`).join('')}
          ${current?`<path d="M${x(now)} 48v178" stroke="#ff5148" opacity=".65"/><path d="M${x(now)} 227l5 7h-10Z" fill="#ff5148"/>`:''}
         </svg>
         <button class="zoom" aria-label="Alternar gráfico ampliado">${el.classList.contains('expanded')?'Cerrar':'⛶'}</button>
        </div>
        <div class="periodList">
         <div class="cells">${item(labels[level].toLowerCase(),'Actividad del día')}</div>
         ${periods.map(e=>`<div class="periodTitle">${periodName(e)}</div>
          <div class="cells">${item(time(e.a),'Inicio')}${item(time(e.b),'Fin')}${item(activity(e),'Actividad')}</div>
          <div class="cells">${item('Período '+kind(e).toLowerCase(),'Tipo')}${item(eventName(e),'Evento')}</div>`).join('')}
        </div>
        <div class="help">
         <div class="heading">Ayuda</div>
         <div class="helpTitle">ⓘ　 ACTIVIDAD DE LOS PECES</div>
         ${labels.map((l,i)=>`<div class="legend"><div>${fish(i)}</div>Actividad ${l.toLowerCase()}</div>`).join('')}
         <button type="button" data-rules>Ver temporadas y vedas para esta fecha ↗</button>
         <div class="helpTitle lunar">ⓘ　 EVENTOS LUNARES</div>
         ${events.map(e=>`<div class="legend"><div>${fmt(e.t)}</div>${eventName(e)}</div>`).join('')}
        </div>`;
    }
    draw();
    if(!search.matches(":focus"))el.scrollTop=0;
    el.onscroll();
    clearInterval(timer);
    timer = setInterval(() => {
      if (!el.hidden)
        iso(Date.now()) !== today ? render() : draw();
    }, 60000);
    const fields = [
      ["temperature_2m", "Aire"],
      ["wind_speed_10m", "Viento"],
      ["surface_pressure", "Presión"],
      ...(sea
        ? [
            ["wave_height", "Oleaje"],
            [
              "sea_level_height_msl",
              "Nivel del mar (incluye marea, no oficial)",
            ],
          ]
        : [
            ["shortwave_radiation", "Radiación solar"],
            ...(river ? [["river_discharge", "Caudal modelado de la cuenca"]] : []),
          ]),
    ];
    if (!sea) {
      env.closest("details").open=true;
      let advice=el.querySelector(".flyAdvice");
      if(!advice){
        advice=document.createElement("p");
        advice.className="flyAdvice";
        env.before(advice);
      }
      advice.textContent="Temperatura del agua sin medición verificada. "+(river
        ? "Río o estero · Prueba una ninfa en deriva natural junto a los cambios de corriente. Comprueba el nivel local antes de vadear."
        : "Agua dulce · En lagos y lagunas, explora los bordes de vegetación con un streamer y varía la profundidad.");
    }
    const values = {}, readings=[];
    el.querySelector(".activityRisk")?.remove();
    const warning=document.createElement("div");
    warning.className="activityRisk";
    warning.textContent="Avisos sin verificar. Consulta las autoridades locales.";
    env.before(warning);
    function show() {
      if (serial === id)
        env.textContent =
          "Rangos diarios · " +
          fields
            .map(([k, n]) => n + ": " + (values[k] || "sin datos"))
            .join(" · ");
    }
    show();
    async function fetchModel(host, path, keys, step = "hourly") {
      try {
        const q = new URLSearchParams({
          latitude: host==="marine-api"?(keys==="sea_level_height_msl"&&tidePort?tidePort[1]:marineReference?.[1]??lat):lat,
          longitude: host==="marine-api"?(keys==="sea_level_height_msl"&&tidePort?tidePort[2]:marineReference?.[2]??lon):lon,
          timezone: zone,
          start_date: dates[index],
          end_date: dates[index],
          [step]: keys,
        });
        if(host==="marine-api")q.set("cell_selection","sea");
        if(host==="flood-api"&&step==="daily")q.set("end_date",new Date(Date.parse(dates[index])+6*86400000).toISOString().slice(0,10));
        const data = await (
          await fetch(
            "https://" + host + ".open-meteo.com/v1/" + path + "?" + q,
          )
        ).json();
        if(!data[step]||data.error)return;
        if(serial===id&&host==="api"&&keys.includes("wind_speed_10m"))windLandGrid={lat:data.latitude,lon:data.longitude};
        if(step==="hourly" && serial===id){
          if(Array.isArray(data.hourly?.surface_pressure)){pressureRows=data.hourly.surface_pressure.map((value,i)=>({value,time:String(data.hourly.time[i]||"").slice(11,16)}));if(tabDialog.open&&activeTab==="Barómetro")tabContent();}
          for(const [key,series] of Object.entries(data.hourly))
            if(Array.isArray(series))series.forEach((v,i)=>{(readings[i]??={})[key]=v});
          warning.replaceChildren();
          try{window.showRisk?.(warning,readings);}catch{}
        }
        if(serial===id){for(const key of keys.split(",")){const series=data[step]?.[key]||[],times=data[step]?.time||[];if(key==="river_discharge"&&step==="daily"){riverSeries={values:series,times};const j=times.indexOf(dates[index]);menuReadings[key]=j>=0?[series[j]]:[];menuFieldTimes[key]=j>=0?[times[j]]:[];}else{menuReadings[key]=series;menuFieldTimes[key]=times;}}if(step==="hourly"&&data[step]?.time)menuTimes=data[step].time.map(t=>t.slice(11,16));if(tabDialog.open&&!["Opciones","Luna","Barómetro","Actividad"].includes(activeTab))tabContent();}
        for (const key of keys.split(",")) {
          const a = (key==="river_discharge"&&step==="daily"?[data[step][key]?.[data[step].time?.indexOf(dates[index])]]:data[step][key]||[]).filter(Number.isFinite);
          if (a?.length)
            values[key] =
              (a.length === 1
                ? a[0]
                : Math.min(...a) + " a " + Math.max(...a)) +
              " " +
              data[step + "_units"][key];
        }
        show();
      } catch {}
    }
    fetchModel(
      "api",
      "forecast",
      "temperature_2m,wind_speed_10m,surface_pressure,rain,snowfall,weather_code,visibility,relative_humidity_2m,precipitation_probability,shortwave_radiation,cloud_cover,dew_point_2m,apparent_temperature,wind_gusts_10m,wind_direction_10m",
    );
    fetchModel("api","forecast","uv_index");
    if (sea){
      fetchModel("marine-api","marine","wave_height,wave_period,wave_direction,wind_wave_height,wind_wave_period,wind_wave_direction,swell_wave_height,swell_wave_period,swell_wave_direction,secondary_swell_wave_height,secondary_swell_wave_period,secondary_swell_wave_direction");
      fetchModel("marine-api","marine","sea_surface_temperature,ocean_current_velocity,ocean_current_direction");
      fetchModel("marine-api","marine","sea_level_height_msl");
    }else if(river || type==="GPS") fetchModel("flood-api", "flood", "river_discharge", "daily");
    // Expensive additional models are loaded only when their corresponding tab is opened.
    async function loadExtra(kind,host,path,keys,additional){
      if(detailStatus[kind]!=="idle"||serial!==id)return;
      detailStatus[kind]="loading";
      try{
        const q=new URLSearchParams({latitude:lat,longitude:lon,timezone:zone,start_date:dates[index],end_date:dates[index],hourly:keys,...additional});
        const response=await fetch("https://"+host+".open-meteo.com/v1/"+path+"?"+q,{signal:typeof AbortSignal.timeout==="function"?AbortSignal.timeout(10000):undefined});
        if(response.ok===false)throw Error("Datos no disponibles");
        const d=await response.json(),h=d.hourly;if(serial!==id)return;if(!h||!Array.isArray(h.time)||d.error)throw Error("Datos no disponibles");
        if(kind==="air"){for(const k of keys.split(",")){menuReadings[k]=Array.isArray(h[k])?h[k]:[];menuFieldTimes[k]=h.time;}}
        else{
          const criteria=[["prob_clear","cloud_cover",v=>v<=20],["prob_cloud","cloud_cover",v=>v>=80],["prob_rain","rain",v=>v>=.1],["prob_storm","weather_code",v=>[95,96,97,99].includes(v)],["prob_fog","visibility",v=>v<1000],["prob_wind","wind_speed_10m",v=>v>=35],["prob_snow","snowfall",v=>v>=.1],["prob_freeze","temperature_2m",v=>v<=0]];
          for(const [dest,variable,predicate] of criteria){const members=Object.keys(h).filter(k=>k===variable||new RegExp("^"+variable+"_member[0-9]+$").test(k)).map(k=>h[k]).filter(Array.isArray);menuReadings[dest]=h.time.map((_,i)=>{const valid=members.map(a=>a[i]).filter(Number.isFinite);return valid.length>=10?Math.round(100*valid.filter(predicate).length/valid.length):null;});menuFieldTimes[dest]=h.time;}
        }
        detailStatus[kind]="ready";
      }catch{if(serial===id)detailStatus[kind]="error";}
      if(serial===id&&tabDialog.open&&activeTab===(kind==="air"?"Aire":"Probabilidad"))tabContent();
    }
    if(sea)detailLoaders.windSea=async()=>{
     if(detailStatus.windSea!=="idle"||serial!==id)return;
     detailStatus.windSea="loading";
     try{const keys="wind_speed_10m,wind_gusts_10m,wind_direction_10m",q=new URLSearchParams({latitude:marineReference?.[1]??lat,longitude:marineReference?.[2]??lon,timezone:zone,start_date:dates[index],end_date:dates[index],hourly:keys,cell_selection:"sea",elevation:"nan",wind_speed_unit:"kmh"});
      const response=await fetch("https://api.open-meteo.com/v1/forecast?"+q,{signal:typeof AbortSignal.timeout==="function"?AbortSignal.timeout(10000):undefined});
      if(response.ok===false)throw Error("Datos no disponibles");const data=await response.json(),h=data.hourly;
      if(serial!==id)return;if(data.error||!Array.isArray(h?.time)||data.hourly_units?.wind_speed_10m!=="km/h"||data.hourly_units?.wind_gusts_10m!=="km/h")throw Error("Datos no disponibles");
      for(const k of keys.split(",")){menuReadings["sea_"+k]=Array.isArray(h[k])?h[k]:[];menuFieldTimes["sea_"+k]=h.time;}
      windSeaGrid={lat:data.latitude,lon:data.longitude};detailStatus.windSea="ready";
     }catch{if(serial===id)detailStatus.windSea="error";}
     if(serial===id&&tabDialog.open&&activeTab==="Viento")tabContent();
    };
    detailLoaders.air=()=>void loadExtra("air","air-quality-api","air-quality","us_aqi,ozone,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,pm10,pm2_5,us_aqi_ozone,us_aqi_carbon_monoxide,us_aqi_nitrogen_dioxide,us_aqi_sulphur_dioxide,us_aqi_pm2_5,us_aqi_pm10",{domains:"cams_global"});
    detailLoaders.probability=()=>void loadExtra("probability","ensemble-api","ensemble","weather_code,cloud_cover,rain,snowfall,wind_speed_10m,temperature_2m,visibility",{models:"gfs025"});
    if(tabDialog.open)ensureForecastDetails(activeTab);
  }
  place.onchange = () => {
    note.textContent = "Selección manual";
    render();
    if(tabDialog.open)tabContent();
    log();
  };
  day.onchange = () => {
    const label=day.selectedOptions[0]?.text.split(" · ")[0];
    if(label)selectedDate=label.split("/").reverse().join("-");
    render();
    log();
  };
  function log() {
    try {
      Account.query({
        name: "Actividad de los peces",
        site: sites[+place.value][0],
        mode: sea ? "sea" : "fly",
        date: new Date().toISOString(),
        forecast: day.selectedOptions[0].text,
      });
    } catch {
      note.textContent = "No se pudo guardar la consulta";
    }
  }
  async function gps() {
    const id=serial;
    note.textContent="Localizando tu posición…";
    const fail=()=>{if(id===serial){note.textContent="GPS no disponible. Selecciona el lugar manualmente.";if(tabDialog.open&&activeTab==="Resumen")tabContent();}};
    if(!navigator.geolocation)return fail();
    navigator.geolocation.getCurrentPosition(async ({coords:c})=>{
      if(id!==serial)return;
      gpsCoords=c;search.value="";
      const fallback="Ubicación actual ("+c.latitude.toFixed(4)+", "+c.longitude.toFixed(4)+")";
      let idx=sites.findIndex(s=>s[4]==="GPS");
      const entry=[fallback,c.latitude,c.longitude,"","GPS"];
      if(idx<0){idx=sites.length;sites.push(entry);}else sites[idx]=entry;
      options(idx);render();if(tabDialog.open)tabContent();
      const current=serial;
      try{
        const q=new URLSearchParams({lat:c.latitude,lon:c.longitude,format:"jsonv2",zoom:"14",addressdetails:"1","accept-language":"es"});
        const response=await fetch("https://nominatim.openstreetmap.org/reverse?"+q,{signal:AbortSignal.timeout(6000)});
        if(!response.ok)return;
        const data=await response.json(),ad=data.address||{};
        const name=ad.village||ad.town||ad.city||ad.hamlet||ad.suburb||ad.municipality||data.name;
        if(name&&serial===current&&Number(place.value)===idx){entry[0]=name;entry[3]=ad.state||"";options(idx);if(tabDialog.open)tabContent();}
      }catch{}
      note.textContent="GPS · coordenadas actuales";
    },fail,{enableHighAccuracy:true,timeout:12000,maximumAge:30000});
  }
  el.querySelector(".solLocation button").onclick = gps;
  return () => {
    if (!opened) {opened=true; render(); gps();} else render();
  };
}
