// Tiempo: datos meteorológicos públicos y visor oficial de Windy, sin cambios en perfiles.
const weatherFields=["is_day","temperature_2m","apparent_temperature","relative_humidity_2m","dew_point_2m","precipitation_probability","precipitation","rain","snowfall","weather_code","cloud_cover","pressure_msl","surface_pressure","wind_speed_10m","wind_gusts_10m","wind_direction_10m","visibility","uv_index"];
const seaFields=["wave_height","wave_period","wave_direction","swell_wave_height","swell_wave_period","swell_wave_direction","wind_wave_height","wind_wave_period","wind_wave_direction","sea_surface_temperature","ocean_current_velocity","ocean_current_direction","sea_level_height_msl"];
const dailyFields=["precipitation_sum","wind_direction_10m_dominant","weather_code","temperature_2m_max","temperature_2m_min","sunrise","sunset","precipitation_probability_max","wind_speed_10m_max","wind_gusts_10m_max","uv_index_max"];
const nf=new Intl.NumberFormat("es-CL",{maximumFractionDigits:1});
const value=(v,u="")=>Number.isFinite(v)?nf.format(v)+(u?" "+u:""):"—";
const bearing=v=>Number.isFinite(v)?["N","NE","E","SE","S","SO","O","NO"][Math.round(v/45)%8]+" · "+Math.round(v)+"°":"—";
const condition=v=>!Number.isFinite(v)?"Sin datos":v===0?"Despejado":v<=2?"Parcialmente nublado":v===3?"Nublado":v<=48?"Niebla":v<=57?"Llovizna":v<=67?"Lluvia":v<=77?"Nieve":v<=82?"Chubascos":v<=86?"Chubascos de nieve":"Tormenta";
const $=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e};
const button=(label,fn)=>{const b=$("button","tw-button",label);b.type="button";b.onclick=fn;return b};
const sym={sun:"M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2 M12 7a5 5 0 1 0 0 10a5 5 0 1 0 0-10",cloud:"M5 17a4 4 0 0 1 0-8 6 6 0 0 1 11-2 5 5 0 1 1 3 10Z",wind:"M3 7h12a3 3 0 1 0-3-3M3 12h17a2 2 0 1 1-2 2M3 17h9a3 3 0 1 1-3 3",rain:"M5 13a4 4 0 0 1 0-8 6 6 0 0 1 11-2 5 5 0 1 1 3 10M8 16l-2 4m7-4-2 4m7-4-2 4",thermo:"M10 5a2 2 0 1 1 4 0v10a4 4 0 1 1-4 0Z M12 8v9",gauge:"M4 18a9 9 0 1 1 16 0M12 13l4-4",water:"M2 7q5-5 10 0t10 0M2 13q5-5 10 0t10 0M2 19q5-5 10 0t10 0",drop:"M12 3q-7 8-7 12a7 7 0 0 0 14 0q0-4-7-12Z",eye:"M2 12q10-12 20 0q-10 12-20 0Z M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6"};
const ns="http://www.w3.org/2000/svg";
function svgEl(tag,attrs={},t){const e=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);if(t!==undefined)e.textContent=t;return e}
function icon(name){const e=svgEl("svg",{viewBox:"0 0 24 24",width:21,height:21,fill:"none",stroke:"currentColor","stroke-width":1.7,"stroke-linecap":"round","stroke-linejoin":"round","aria-hidden":"true"});e.append(svgEl("path",{d:sym[name]||sym.cloud}));return e}

const degrees=n=>Number.isFinite(n)?Math.round(n)+"°":"—";
function symbol(code,night=false,outline=false){
 const svg=svgEl("svg",{viewBox:"0 0 40 36",class:"tw-symbol",width:40,height:36,role:"img","aria-label":condition(code)});
 const path=(d,stroke="none",fill="none",width=2)=>svg.append(svgEl("path",{d,stroke,fill,"stroke-width":width,"stroke-linecap":"round","stroke-linejoin":"round"}));
 if(!Number.isFinite(code)){path("M12 18h16","currentColor");return svg}
 if(code<3){
   const sky=svgEl("g",{transform:code===0?"translate(20 18) scale(1.35)":"translate(26 12)"});
   const color=outline?"white":night?"#cbd8ff":"#ffc449";
   sky.append(svgEl("path",{d:night?"M2 -9A9 9 0 1 0 9 3Q-2 4 2 -9Z":"M-7 0a7 7 0 1 0 14 0a7 7 0 1 0 -14 0",fill:outline?"none":color,stroke:color,"stroke-width":1.6}));
   if(!night)for(let a=0;a<360;a+=45)sky.append(svgEl("path",{transform:"rotate("+a+")",d:"M0 9v2",stroke:color,"stroke-width":1.7}));
   svg.append(sky);
 }
 if(code===0)return svg;
 const snow=(code>=71&&code<=77)||code===85||code===86;
 path("M9 26a7 7 0 0 1-1-14 10 10 0 0 1 19-1 8 8 0 1 1 3 15Z",outline?"white":"#a8b5c8",outline?"#418fbd":code>=51?"#c3cddf":"#edf3fd",outline?2:.8);
 const accent=outline?"white":"#45adff";
 if(code>=95)path("M21 19l-7 10h6l-1 6 9-11h-7l3-5Z","none",outline?"white":"#ffb625");
 else if(code>=51)for(const x of [11,20,29])path("M"+x+" 29"+(snow?"v2":"l-3 5"),snow?"currentColor":accent, "none",3);
 else if(code>=45)path("M6 30h23m-17 4h21","currentColor");
 return svg
}
function windLine(speed,gust,dir,full=false){
 const box=$("div","tw-wind"),info=$("div");
 if(Number.isFinite(dir)){
  const arrow=svgEl("svg",{viewBox:"0 0 32 32","aria-label":bearing(dir),role:"img"});
  arrow.append(svgEl("path",{transform:"rotate("+dir+" 16 16)",d:"M16 3v26m-6-6 6 6 6-6M6 4h10M8 9h8",stroke:"currentColor","stroke-width":2.2,fill:"none"}));box.append(arrow);
  if(full)info.append($("b","",["Norte","Noreste","Este","Sureste","Sur","Suroeste","Oeste","Noroeste"][Math.round(dir/45)%8]));
 }
 const km=n=>Number.isFinite(n)?Math.round(n):"—";
 info.append($("div","",km(speed)+" – "+km(gust)+(full?" km/h":"")));
 if(!full)info.append("km/h");
 box.append(info);box.title="Viento y ráfagas en km/h";return box
}

function sectionTitle(title,subtitle){const e=$("div","tw-section-head");e.append($("h3","",title));if(subtitle)e.append($("small","",subtitle));return e}
function card(name,v,ico,detail){const e=$("div","tw-card");const head=$("div","tw-card-label");head.append(icon(ico),$("span","",name));e.append(head,$("strong","tw-card-val",v));if(detail)e.append($("small","",detail));return e}
function plot(title,unit,series,rows,{bars=false,bounds=null}={}){
 const box=$("div","tw-plot");box.append($("h3","",title));const valid=series.flatMap(s=>rows.map(r=>r[s.key]).filter(Number.isFinite));if(!valid.length){box.append($("small","","Sin datos para este sector"));return box}
 const w=340,h=164,L=44,R=12,T=13,B=25;let lo=bounds?bounds[0]:Math.min(...valid),hi=bounds?bounds[1]:Math.max(...valid);if(bars){lo=0;if(hi===0)hi=1;}if(lo===hi){lo-=1;hi+=1}if(!bounds&&!bars){const padding=(hi-lo)*.12;lo-=padding;hi+=padding}
 const x=i=>L+i*(w-L-R)/Math.max(1,rows.length-1),y=v=>T+(hi-v)/(hi-lo)*(h-T-B);
 const svg=svgEl("svg",{viewBox:"0 0 "+w+" "+h,role:"img","aria-label":title+" · "+unit});
 for(let i=0;i<=3;i++){const v=lo+(hi-lo)*i/3;const yy=y(v);svg.append(svgEl("line",{x1:L,y1:yy,x2:w-R,y2:yy,stroke:"currentColor","stroke-opacity":.13}),svgEl("text",{x:L-5,y:yy+3,"text-anchor":"end",fill:"currentColor","font-size":10},nf.format(v)))}
 for(let i=0;i<rows.length;i++){if(i%6!==0&&i!==rows.length-1)continue;svg.append(svgEl("text",{x:x(i),y:h-6,fill:"currentColor","font-size":10,"text-anchor":i===0?"start":i===rows.length-1?"end":"middle"},rows[i].time.slice(11,16)))}
 for(const s of series){let d="";let active=false;for(let i=0;i<rows.length;i++){const v=rows[i][s.key];if(!Number.isFinite(v)){active=false;continue}if(bars){const bw=Math.max(2,(w-L-R)/Math.max(1,rows.length)*.66);svg.append(svgEl("rect",{x:x(i)-bw/2,y:y(v),width:bw,height:Math.max(0,y(0)-y(v)),rx:1.5,fill:s.color,"fill-opacity":.8}));continue}d+=(active?"L":"M")+x(i).toFixed(1)+" "+y(v).toFixed(1);active=true;}if(d)svg.append(svgEl("path",{d,fill:"none",stroke:s.color,"stroke-width":2.4,"stroke-linejoin":"round","stroke-linecap":"round"}))}
 box.append(svg);const legend=$("div","tw-legend");for(const s of series){const label=$("span");const dot=$("i");dot.style.background=s.color;label.append(dot,document.createTextNode(s.label+" · "+unit));legend.append(label)}box.append(legend);return box
}
const queryCache=new Map();
async function retrieve(url,params,signal){const r=await fetch(url+"?"+new URLSearchParams(params),{signal});if(!r.ok)throw Error("Pronóstico no disponible");const d=await r.json();if(!d.hourly?.time?.length)throw Error("Sin datos");return d}
function cacheKey(s,sea){return [s[1],s[2],sea].join("|")}
function zoneFor(s){return ["Aysén","Magallanes"].includes(s[3])?"America/Punta_Arenas":"America/Santiago"}
function localNow(zone){const d=new Date();const format=(opt)=>new Intl.DateTimeFormat("sv-SE",{timeZone:zone,...opt}).format(d);return {day:format({year:"numeric",month:"2-digit",day:"2-digit"}),hour:Number(format({hour:"2-digit",hourCycle:"h23"}))}}
function rowsFor(hourly,day){const result=[];if(!hourly)return result;hourly.time.forEach((time,i)=>{if(!time.startsWith(day+"T"))return;const r={time};for(const k of Object.keys(hourly))if(k!=="time"&&Number.isFinite(hourly[k]?.[i]))r[k]=hourly[k][i];result.push(r)});return result}
const uvScale=[
  [3,"0–2","Bajo","#69e69a"],[6,"3–5","Moderado","#ffe264"],
  [8,"6–7","Alto","#ffab54"],[11,"8–10","Muy alto","#ff8787"],
  [Infinity,"11+","Extremo","#d1a6ff"]
];
function uvPanel(rows,current){
 const panel=$("section","tw-uv"),head=$("div","tw-uv-head");
 const valid=r=>Number.isFinite(r.uv_index)&&r.uv_index>=0;
 const level=r=>uvScale.find(([limit])=>Math.round(r.uv_index)<limit);
 const hour=r=>r.time.slice(11,16);
 head.append($("span","tw-caption","Índice UV · "+hour(current)));
 const badge=$("strong","tw-uv-badge","Sin datos");
 if(valid(current)){
   const [,,label,color]=level(current);
   badge.textContent=Math.round(current.uv_index)+" · "+label;
   badge.style.backgroundColor=color;
 }
 head.append(badge);
 panel.append(head);
 const samples=rows.filter(valid);
 if(!samples.length)return panel;
 const peak=samples.reduce((a,b)=>b.uv_index>a.uv_index?b:a);
 const partial=samples.length!==rows.length;
 const max=Math.round(peak.uv_index);
 panel.append($("div","tw-uv-note",(partial?"Máximo disponible":"Máximo del día")+" · "+max+(max?" a las "+hour(peak):"")+(partial?" · Datos parciales":"")));
 const graph=$("div","tw-uv-graph");
 graph.setAttribute("aria-hidden","true");
 for(const r of rows){
   const column=$("div","tw-uv-col"),bar=$("span");
   if(valid(r)){
     bar.style.height=Math.max(3,48*r.uv_index/Math.max(11,peak.uv_index))+"px";
     bar.style.backgroundColor=level(r)[3];
   }else bar.textContent="–";
   if(r===current)column.classList.add("tw-uv-selected");
   const h=Number(r.time.slice(11,13));
   column.append(bar,$("small","",h%4===0?hour(r).slice(0,2):""));
   graph.append(column);
 }
 const legend=$("div","tw-uv-legend");
 for(const [,range,label,color] of uvScale){
   const item=$("span","",range);
   item.style.borderColor=color;
   item.append($("div","",label));
   legend.append(item);
 }
 panel.append(graph,legend);
 return panel;
}

// Visual state uses the selected forecast's existing WMO code and is_day.
export function weatherSkyState(row={}){
 const code=row.weather_code;
 const sky=!Number.isFinite(code)?"cloud":code>=95?"storm":[71,73,75,77,85,86].includes(code)?"snow":code>=51?"rain":code>=45?"fog":code===3?"cloud":code>=1?"partly":"clear";
 return {sky,night:row.is_day===0};
}
function atmosphere(host){
 const box=$("div","tw-atmosphere");box.setAttribute("aria-hidden","true");
 const stars=svgEl("svg",{viewBox:"0 0 400 900",preserveAspectRatio:"xMidYMid slice",class:"tw-stars",focusable:"false"});
 let seed=292026;
 const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
 for(let i=0;i<180;i++){
  const x=(rand()*400).toFixed(1),y=(rand()*900).toFixed(1),r=(.23+Math.pow(rand(),2)*1.06).toFixed(2),opacity=(.18+rand()*.76).toFixed(2);
  stars.append(svgEl("circle",{cx:x,cy:y,r,fill:i%9===0?"#cddcff":"#ffffff",opacity}));
 }
 box.append(stars,$("i","tw-daylight"),$("i","tw-cloud-far"),$("i","tw-cloud-layer"),$("i","tw-precip"));
 host.prepend(box);
}

// Decorative daylight phase, calculated from the selected forecast's local sunrise/sunset.
export function weatherDaylight(row={},sunrise,sunset){
 const minutes=t=>{
  const m=typeof t==="string"?t.match(/(?:T|^)([0-9]{2}):([0-9]{2})/):null;
  return m&&+m[1]<24&&+m[2]<60?+m[1]*60+ +m[2]:null;
 };
 if(row.is_day!==1)return {phase:"night",x:76,y:16};
 const at=minutes(row.time),a=minutes(sunrise),b=minutes(sunset);
 if(at===null||a===null||b===null||b<=a)return {phase:"day",x:76,y:16};
 const f=Math.max(0,Math.min(1,(at-a)/(b-a)));
 const phase=at-a<90?"dawn":b-at<90?"dusk":"day";
 return {phase,x:Math.round(14+72*f),y:Math.round(31-23*Math.sin(Math.PI*f))};
}
function applyWeatherSky(host,row,sunrise,sunset){
 const {sky,night}=weatherSkyState(row),{phase,x,y}=weatherDaylight(row,sunrise,sunset);
 host.dataset.twSky=sky;host.dataset.twNight=String(night);host.dataset.twPhase=phase;
 host.style.setProperty("--tw-sun-x",x+"%");host.style.setProperty("--tw-sun-y",y+"%");
}


function style(host){const e=$("style");e.textContent=`
.time-dashboard{max-width:760px;width:100%;margin:auto;color:inherit;font:15px/1.4 system-ui;overflow-wrap:normal;padding:0;box-sizing:border-box}
.time-dashboard *{box-sizing:border-box;min-width:0}.time-dashboard h2{margin:0 0 8px;font-size:24px;line-height:1.2}.time-dashboard h3{margin:0 0 6px;font-size:16px;line-height:1.25}.time-dashboard small{font-size:12px;opacity:.83;color:inherit}
.tw-top{padding:12px;border:1px solid #8899a34d;border-radius:14px;margin:4px 0 14px;background:color-mix(in srgb,currentColor 3%,transparent)}
.tw-location{font-size:16px;font-weight:700;line-height:1.3;margin:0 0 10px;overflow-wrap:anywhere}
.tw-place{display:grid;grid-template-columns:minmax(0,1fr) 62px;gap:8px;align-items:end}.tw-place label{margin:0;font-size:12px;display:block}.tw-place select{margin:4px 0 0;width:100%;max-width:100%;min-height:46px;padding:8px;font-size:15px}.tw-place .tw-button{width:100%;height:46px}
.time-dashboard .tw-button,.time-dashboard .tw-day{font:600 14px system-ui;min-height:44px;margin:0;padding:8px;border:1px solid #8396a04d;border-radius:10px;cursor:pointer;max-width:100%}
.time-dashboard .tw-button[aria-pressed=true],.time-dashboard .tw-day[aria-pressed=true]{outline:2px solid #3198be;outline-offset:-2px}
.tw-status{font-size:12px;min-height:16px;margin:7px 0 0;line-height:1.4;overflow-wrap:anywhere}




.tw-hero,.tw-card,.tw-plot,.tw-windy{border:1px solid #8899a34d;border-radius:12px;padding:12px;background:color-mix(in srgb,currentColor 4%,transparent);overflow:hidden}
.tw-hero{display:grid;grid-template-columns:42px minmax(0,1fr) 84px;gap:10px;align-items:center;margin:0 0 12px;padding:13px 10px}.tw-hero strong{display:block;font-size:clamp(25px,7.8vw,34px);font-weight:720;line-height:1.18;font-variant-numeric:tabular-nums;white-space:nowrap}.tw-hero svg{width:40px;height:40px;color:#efa943;flex:none}.tw-hero .tw-now-label{font-size:12px;line-height:1.25;opacity:.86}.tw-hero .tw-hour-control{width:100%}.tw-hour-control label{font-size:12px;margin:0}.tw-hour-control select{padding:6px 3px;font-size:14px;width:100%;margin:4px 0 0;min-height:44px}
.tw-metric-group{margin:0 0 15px}.tw-group-heading{font-size:15px!important;font-weight:700;margin:0 0 7px!important}
.tw-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;align-items:stretch}.tw-card{padding:10px 9px;display:flex;flex-direction:column;justify-content:flex-start;gap:3px;min-width:0;min-height:86px}
.tw-card-label{display:flex;align-items:center;gap:6px;font-size:12px;line-height:1.25}.tw-card-label svg{width:19px;height:19px;flex:none;color:#5bafd0}.tw-card-val{display:block;font-size:clamp(16px,4.7vw,20px);font-weight:700;font-variant-numeric:tabular-nums;margin:2px 0 0;line-height:1.25;overflow-wrap:anywhere}.tw-card small{display:block;line-height:1.25;font-size:11px;overflow-wrap:anywhere}
.tw-section-head{margin:0 0 9px}.tw-section-head h3{margin:0}.tw-chart-section{margin:19px 0 14px}.tw-chart-section h4{font-size:14px;line-height:1.3;margin:0 0 7px;opacity:.9}
.tw-plots{display:grid;grid-template-columns:minmax(0,1fr);gap:8px}.tw-plot{padding:11px 6px 8px}.tw-plot h3{padding-left:5px;font-size:15px}.tw-plot svg{display:block;width:100%;height:auto;max-height:220px}.tw-legend{display:flex;flex-wrap:wrap;gap:6px 12px;font-size:11px;padding:2px 5px}.tw-legend span{display:flex;align-items:center;gap:4px}.tw-legend i{display:inline-block;width:9px;height:9px;border-radius:50%;flex:none}
.tw-windy{margin:16px 0 20px;padding:12px 8px}.tw-windy .tw-section-head{padding:0 4px}.tw-windy-bar{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;margin:8px 0}.tw-windy-bar button{width:100%;line-height:1.2}.tw-windy select{width:100%;min-height:44px;margin:0 0 7px}.tw-layer-info{margin:10px 0 0}.tw-layer-info[hidden]{display:none!important}.tw-layer-info p{font-size:14px;margin:6px 0;overflow-wrap:anywhere}.tw-windy iframe{border:0;border-radius:8px;display:block;width:100%;height:230px;background:#e3e8ec}.tw-windy a{display:inline-flex;align-items:center;min-height:44px;padding:3px 4px}.tw-windy a,.tw-source a{color:inherit;text-decoration:underline}.tw-source{margin:8px 0;font-size:12px;line-height:1.5;opacity:.85}
.tw-table{margin:12px 0}.tw-table summary{font-weight:650;cursor:pointer;padding:9px 0}.tw-table-wrap{max-width:100%;overflow:auto}.tw-table table{width:100%;border-collapse:collapse;white-space:nowrap;font-size:12px;font-variant-numeric:tabular-nums}.tw-table th,.tw-table td{padding:8px 6px;border-bottom:1px solid #8b99a54d;text-align:right}.tw-table th:first-child,.tw-table td:first-child{text-align:left}
@media(max-width:345px){.tw-top{padding:9px}.tw-days{gap:2px}.time-dashboard .tw-days .tw-day{padding-inline:0}.tw-day .tw-dayname{font-size:9px}.tw-day .tw-max{font-size:11px}.tw-hero{grid-template-columns:32px minmax(0,1fr) 75px;gap:7px}.tw-hero svg{width:32px;height:32px}}
@media(min-width:650px){.tw-days{gap:7px}.tw-day .tw-dayname,.tw-day .tw-daydate{font-size:12px}.tw-grid{grid-template-columns:repeat(4,minmax(0,1fr))}.tw-grid:has(> .tw-card:nth-child(2):last-child){grid-template-columns:repeat(2,minmax(0,1fr))}.tw-plots{grid-template-columns:repeat(2,minmax(0,1fr))}}

.time-dashboard{--tile:#1d1d20;--ink:#fafafa;--sky:#54bafa;--hot:#ffaaa3;--cold:#aecaff;text-align:left}
html.light .time-dashboard{--tile:#eef3f8;--ink:#162433;--sky:#00669e;--hot:#b64541;--cold:#265aa7}
.time-dashboard .tw-top{padding:4px 0;border:none;background:none;margin-bottom:8px}
.time-dashboard .tw-location{font-size:18px}
.tw-saved,.tw-dots{display:flex;align-items:center;justify-content:space-between;gap:4px}
.tw-saved{margin:0 0 5px}
.tw-blue{touch-action:pan-y}
.time-dashboard .tw-saved button{width:auto;min-height:36px;font-size:13px;padding:5px 9px;margin:0;flex:none}
.tw-saved [aria-pressed=true]{color:var(--sky)}
.tw-saved .tw-dots{position:relative;justify-content:flex-start;gap:0;overflow:auto;scrollbar-width:none}
.time-dashboard .tw-dots button{display:grid;place-items:center;padding:0 6px;border:none;background:none;color:var(--ink);opacity:.58}
.time-dashboard .tw-dots button:empty:before{content:"";width:8px;height:8px;border-radius:50%;background:currentColor}
.time-dashboard .tw-dots button[aria-current]{color:var(--sky);opacity:1;transform:scale(1.18)}
.tw-view{container-type:inline-size;color:var(--ink)}
.tw-view .tw-box{background:var(--tile);border-radius:24px;margin-bottom:14px;overflow:hidden;padding:14px}
.tw-view .tw-blue{background:linear-gradient(125deg,#3986b5,#489bc7);color:white;padding:16px 18px;line-height:1.22}
.tw-blue .tw-main,.tw-blue .tw-foot,.tw-wind,.tw-rainline,.tw-caption{display:flex;align-items:center;gap:7px}
.tw-blue .tw-main{gap:16px;margin:15px 0 8px;font-size:clamp(16px,5cqi,22px)}
.tw-view .tw-symbol{height:auto}.tw-main .tw-symbol{width:21%;max-width:88px;flex:none}
.tw-main .tw-temp{font-size:clamp(34px,11cqi,50px);font-weight:750}
.tw-blue .tw-foot,.tw-caption{justify-content:space-between;flex-wrap:wrap;font-size:clamp(13px,4.1cqi,17px)}
.tw-wind{line-height:1.3}
.tw-wind svg{width:28px;flex:none}
.tw-view .tw-caption{color:var(--sky);font-size:17px;font-weight:700}
.tw-view .tw-note{margin:3px 0 10px;line-height:1.3}
.tw-view .tw-strip{display:flex;overflow-x:auto;scroll-snap-type:x proximity;scrollbar-width:thin;gap:2px}
.tw-view button.tw-choice{appearance:none;display:grid;align-items:center;background:transparent;color:inherit;border:0;border-radius:0;margin:0;padding:0;font:600 13px/1.3 system-ui;box-shadow:none;cursor:pointer;text-transform:none;letter-spacing:normal}
.tw-view button.tw-choice:is(:focus-visible,[aria-pressed=true]){background:color-mix(in srgb,var(--sky) 13%,transparent);outline:2px solid var(--sky);outline-offset:-2px;border-radius:12px}
.tw-strip button.tw-choice{justify-items:center;flex:0 0 max(45px,calc((100% - 12px)/7));gap:5px;scroll-snap-align:start;padding:7px 0}
.tw-strip .tw-symbol{width:31px}
.tw-view .tw-list{padding:4px 8px}.tw-view .tw-list:empty{display:none}
.tw-list button.tw-choice{width:100%;grid-template-columns:24% 26% 26% 24%;text-align:left;padding:13px 6px;font-size:clamp(11px,3.75cqi,17px);min-height:78px}
.tw-list button+button{border-top:1px solid #8899a34d}
.tw-list .tw-sub{display:block;font-size:.88em;font-weight:450;margin-top:4px}
.tw-rainline{gap:2px;font-size:.9em}
.tw-rainline svg{width:clamp(21px,8cqi,34px)}
.tw-view .tw-wet,.tw-list .tw-wind svg{color:var(--sky)}
.tw-list .tw-range{text-align:center;font-weight:750}
.tw-list .tw-wind{font-size:.79em;gap:3px;justify-content:center}
.tw-list .tw-wind svg{width:clamp(15px,6cqi,27px)}
@container(max-width:290px){.tw-list .tw-wind,.tw-rainline{flex-direction:column;text-align:center}.tw-wet{text-align:center}.tw-view .tw-blue{padding:13px}.tw-list button.tw-choice{padding-inline:3px}}
.tw-uv{margin-top:12px;border-top:1px solid #849bad55;padding-top:10px}
.tw-uv-head{display:flex;align-items:center;justify-content:space-between;gap:4px;flex-wrap:wrap}
.tw-uv-badge{font-size:14px;padding:3px 9px;border-radius:20px;color:#101827;background:#dde6ee}
.tw-uv-note{font-size:13px;margin-top:3px}
.tw-uv-graph{display:flex;gap:2px;margin:8px 0}
.tw-uv-col{flex:1 1 0;min-width:0;display:flex;align-items:center;justify-content:flex-end;flex-direction:column;height:70px}
.tw-uv-col span{width:100%;border-radius:4px;box-shadow:inset 0 0 0 1px #10223b22}
.tw-uv-col small{height:17px;font:11px/17px system-ui}
.tw-uv-selected{background:#739ebf33;border-radius:4px;outline:1px solid currentColor}
.tw-uv-legend{display:grid;grid-template-columns:repeat(5,1fr);gap:3px;text-align:center;font:600 clamp(10px,3.1cqi,13px)/1.4 system-ui}
.tw-uv-legend span{border-top:4px solid;padding-top:3px;overflow-wrap:anywhere}
.tw-uv-legend div{font-weight:400}

/* Atmospheric backdrop for Tiempo only. Colors follow the selected forecast, not the app theme. */
.time-dashboard[data-tw-sky] {
  --tw-bg-top:#326a9b;--tw-bg-mid:#4987b5;--tw-bg-end:#355c82;
  --tw-cloud:#d9eaff;--tw-glow:rgba(244,240,199,.24);--tw-stars:0;
  --tile:rgba(22,44,76,.53);--ink:#fff;--sky:#bde9ff;--hot:#ffd0b9;--cold:#c1d9f8;
  position:relative;isolation:isolate;border-radius:20px;
  padding:12px clamp(8px,2.5vw,18px) 20px;
  color:var(--ink);background:var(--tw-bg-end);
  background-image:linear-gradient(165deg,var(--tw-bg-top) 0%,var(--tw-bg-mid) 64%,var(--tw-bg-end) 100%);
  background-size:100% min(980px,100vh);background-repeat:no-repeat;
  transition:background-color .5s ease;
}
.time-dashboard[data-tw-sky=partly]{--tw-bg-top:#456d95;--tw-bg-mid:#6d9eb9;--tw-bg-end:#466b88;--tw-glow:rgba(244,240,199,.2)}
.time-dashboard[data-tw-sky=cloud]{--tw-bg-top:#495b76;--tw-bg-mid:#697f99;--tw-bg-end:#435a76;--tw-glow:rgba(205,220,234,.1)}
.time-dashboard[data-tw-sky=fog]{--tw-bg-top:#69798b;--tw-bg-mid:#899bab;--tw-bg-end:#536375;--tw-glow:rgba(235,241,248,.17)}
.time-dashboard[data-tw-sky=rain]{--tw-bg-top:#263c54;--tw-bg-mid:#49647c;--tw-bg-end:#30475d;--tw-glow:rgba(180,215,238,.10)}
.time-dashboard[data-tw-sky=snow]{--tw-bg-top:#607c9b;--tw-bg-mid:#92a9c0;--tw-bg-end:#556e8b;--tw-glow:rgba(226,240,255,.19)}
.time-dashboard[data-tw-sky=storm]{--tw-bg-top:#202637;--tw-bg-mid:#39455b;--tw-bg-end:#263044;--tw-glow:rgba(182,200,242,.06)}
.time-dashboard[data-tw-night=true]{--tw-bg-top:#080e25;--tw-bg-mid:#1a2342;--tw-bg-end:#2e4667;--tw-cloud:#a9b8dd;--tw-glow:rgba(147,165,219,.12)}
.time-dashboard[data-tw-night=true][data-tw-sky=clear]{--tw-stars:1}
.time-dashboard[data-tw-night=true][data-tw-sky=partly]{--tw-stars:.66}
.time-dashboard[data-tw-night=true][data-tw-sky=cloud]{--tw-bg-top:#151b2e;--tw-bg-mid:#293951;--tw-bg-end:#40566e;--tw-stars:.12}
.time-dashboard[data-tw-night=true][data-tw-sky=fog]{--tw-bg-top:#253140;--tw-bg-mid:#566477;--tw-bg-end:#46576d}
.time-dashboard[data-tw-night=true][data-tw-sky=rain]{--tw-bg-top:#0b172a;--tw-bg-mid:#263c55;--tw-bg-end:#334a61}
.time-dashboard[data-tw-night=true][data-tw-sky=snow]{--tw-bg-top:#17273e;--tw-bg-mid:#526c8a;--tw-bg-end:#52677d}
.time-dashboard[data-tw-night=true][data-tw-sky=storm]{--tw-bg-top:#090d1d;--tw-bg-mid:#1a2137;--tw-bg-end:#2d354b}
html.light .time-dashboard[data-tw-sky]{--tile:rgba(22,44,76,.57);--ink:#fff;--sky:#bde9ff;--hot:#ffd0b9;--cold:#c1d9f8}
.time-dashboard:not([data-tw-sky]) .tw-atmosphere{display:none}
.time-dashboard .tw-atmosphere{position:absolute;top:0;left:0;width:100%;height:min(980px,100vh);overflow:hidden;border-radius:inherit;pointer-events:none;z-index:-1;contain:paint}
.tw-atmosphere::before{content:"";position:absolute;inset:0;background:radial-gradient(ellipse at 78% 5%,var(--tw-glow),transparent 50%);pointer-events:none}
.tw-atmosphere .tw-stars{position:absolute;inset:0;width:100%;height:100%;opacity:var(--tw-stars);transition:opacity .4s;mask-image:linear-gradient(#000 0%,#000 50%,transparent 98%);-webkit-mask-image:linear-gradient(#000 0%,#000 50%,transparent 98%)}
.tw-atmosphere .tw-cloud-layer{position:absolute;inset:-15% -35% 20%;opacity:.28;filter:blur(14px);transform:rotate(-12deg);background:radial-gradient(ellipse at 20% 19%,var(--tw-cloud) 0%,transparent 42%),radial-gradient(ellipse at 57% 26%,var(--tw-cloud) 0%,transparent 34%),radial-gradient(ellipse at 90% 39%,var(--tw-cloud) 0%,transparent 47%),radial-gradient(ellipse at 35% 52%,var(--tw-cloud) 0%,transparent 36%);animation:tw-cloud-drift 40s ease-in-out infinite alternate;mask-image:linear-gradient(transparent,#000 20%,#000 55%,transparent 90%);-webkit-mask-image:linear-gradient(transparent,#000 20%,#000 55%,transparent 90%)}
.time-dashboard[data-tw-sky=clear] .tw-cloud-layer{opacity:.11;filter:blur(8px);inset:-25% -40% 43%}
.time-dashboard[data-tw-sky=partly] .tw-cloud-layer{opacity:.30}
.time-dashboard:is([data-tw-sky=cloud],[data-tw-sky=fog],[data-tw-sky=rain],[data-tw-sky=snow],[data-tw-sky=storm]) .tw-cloud-layer{opacity:.40}
.time-dashboard[data-tw-night=true] .tw-cloud-layer{opacity:.15}
.time-dashboard[data-tw-night=true]:is([data-tw-sky=cloud],[data-tw-sky=rain],[data-tw-sky=storm],[data-tw-sky=fog],[data-tw-sky=snow]) .tw-cloud-layer{opacity:.26}
.tw-atmosphere .tw-precip{position:absolute;inset:-15%;opacity:0;pointer-events:none}
.time-dashboard:is([data-tw-sky=rain],[data-tw-sky=storm]) .tw-precip{opacity:.23;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='230' viewBox='0 0 160 230'%3E%3Cg stroke='%23b4d9fa' stroke-width='1.25' stroke-linecap='round'%3E%3Cpath d='M14 4l-5 22M69 38l-7 30M137 5l-5 23M101 107l-4 17M36 155l-6 25M151 172l-7 28M82 199l-5 19'/%3E%3C/g%3E%3C/svg%3E");animation:tw-rain-drift 1.6s linear infinite}
.time-dashboard[data-tw-sky=snow] .tw-precip{opacity:.4;background:radial-gradient(circle at 13% 17%,#fff 1.1px,transparent 2px) 0 0/83px 109px,radial-gradient(circle at 71% 54%,#e9f3ff 1.4px,transparent 2.3px) 0 0/127px 149px;animation:tw-snow-drift 13s linear infinite}
@keyframes tw-cloud-drift{from{transform:translateX(-4%) rotate(-12deg)}to{transform:translateX(9%) rotate(-12deg)}}
@keyframes tw-rain-drift{to{background-position:-46px 230px}}
@keyframes tw-snow-drift{to{background-position:83px 109px,127px 149px}}
.time-dashboard[data-tw-sky] .tw-view .tw-blue{background:transparent;border:none;box-shadow:none;padding:25px 8px 18px;text-shadow:0 1px 5px #10283b66}
.time-dashboard[data-tw-sky] .tw-view .tw-box:not(.tw-blue),.time-dashboard[data-tw-sky] :is(.tw-card,.tw-plot,.tw-windy){background:var(--tile);border:1px solid rgba(225,239,255,.13);box-shadow:0 3px 12px #08192e12;backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);color:var(--ink)}
.time-dashboard[data-tw-sky] .tw-view .tw-caption{color:#e4f4ff}
.time-dashboard[data-tw-sky] .tw-saved button,.time-dashboard[data-tw-sky] .tw-place select,.time-dashboard[data-tw-sky] .tw-place button{color:#fff;background:#1b2c4eaa;border-color:#ffffff2e}
.time-dashboard[data-tw-sky] select option{color:#192d44;background:#f3f7fb}
.time-dashboard[data-tw-sky] .tw-dots button{background:transparent}
.time-dashboard[data-tw-sky] .tw-card-label svg,.time-dashboard[data-tw-sky] .tw-view .tw-wet{color:#bde9ff}

/* Daylight is richer without fetching any imagery or adding a renderer. */
.time-dashboard[data-tw-night=false][data-tw-sky=clear]{--tw-bg-top:#2465ab;--tw-bg-mid:#61a4d4;--tw-bg-end:#457ca4}
.time-dashboard[data-tw-night=false][data-tw-sky=partly]{--tw-bg-top:#397bb6;--tw-bg-mid:#7aafd1;--tw-bg-end:#527d9c}
.time-dashboard[data-tw-night=false][data-tw-phase=dawn]:is([data-tw-sky=clear],[data-tw-sky=partly]){--tw-bg-top:#6176ae;--tw-bg-mid:#a8b4d0;--tw-bg-end:#a48589;--tw-glow:rgba(255,210,147,.50)}
.time-dashboard[data-tw-night=false][data-tw-phase=dusk]:is([data-tw-sky=clear],[data-tw-sky=partly]){--tw-bg-top:#41578e;--tw-bg-mid:#9b88aa;--tw-bg-end:#955e63;--tw-glow:rgba(255,184,115,.46)}
.tw-atmosphere .tw-daylight,.tw-atmosphere .tw-cloud-far{position:absolute;pointer-events:none;opacity:0}
.tw-atmosphere .tw-daylight{inset:0;background:radial-gradient(circle at var(--tw-sun-x,76%) var(--tw-sun-y,16%),#fffcf0 0px,#fffbed 6px,#ffefb9aa 14px,#ffe8a344 36px,transparent 105px);transition:opacity .8s ease}
.time-dashboard[data-tw-night=false][data-tw-sky=clear] .tw-daylight{opacity:.92}
.time-dashboard[data-tw-night=false][data-tw-sky=partly] .tw-daylight{opacity:.5}
.tw-atmosphere .tw-cloud-far{inset:-10% -35% 40%;background:radial-gradient(ellipse at 13% 32%,rgba(239,248,255,.82) 0%,transparent 21%),radial-gradient(ellipse at 30% 27%,rgba(225,239,252,.62) 0%,transparent 23%),radial-gradient(ellipse at 54% 40%,rgba(240,247,255,.76) 0%,transparent 25%),radial-gradient(ellipse at 73% 31%,rgba(224,239,252,.66) 0%,transparent 19%),radial-gradient(ellipse at 93% 47%,rgba(242,248,255,.74) 0%,transparent 24%);filter:blur(9px);transform:rotate(-8deg);animation:tw-far-drift 48s ease-in-out infinite alternate;mask-image:linear-gradient(transparent,#000 20%,#000 60%,transparent);-webkit-mask-image:linear-gradient(transparent,#000 20%,#000 60%,transparent)}
.time-dashboard[data-tw-night=false][data-tw-sky=clear] .tw-cloud-far{opacity:.24;inset:-25% -35% 50%;filter:blur(6px)}
.time-dashboard[data-tw-night=false][data-tw-sky=partly] .tw-cloud-far{opacity:.62}
.time-dashboard[data-tw-night=false]:is([data-tw-sky=cloud],[data-tw-sky=fog],[data-tw-sky=rain],[data-tw-sky=snow],[data-tw-sky=storm]) .tw-cloud-far{opacity:.38}
.time-dashboard[data-tw-night=false][data-tw-sky=partly] .tw-cloud-layer{opacity:.47;animation-duration:30s}
.time-dashboard[data-tw-night=false][data-tw-sky=clear] .tw-cloud-layer{opacity:.18;animation-duration:52s}
@keyframes tw-far-drift{from{transform:translateX(7%) rotate(-8deg)}to{transform:translateX(-11%) rotate(-8deg)}}

@media(prefers-reduced-motion:reduce){.time-dashboard[data-tw-sky],.tw-atmosphere *{animation:none!important;transition:none!important}}

`;host.append(e)}
export function weatherPanel(host,sites,sea,searchPanel){
 if(!sites.length)throw Error("No hay sectores");host.classList.add("time-dashboard");style(host);atmosphere(host);
 const controls=$("div","tw-place"),label=$("label","","Lugar de pesca"),place=$("select");place.setAttribute("aria-label","Lugar de pesca");sites.forEach((s,i)=>place.add(new Option(s[0]+(s[3]?" · "+s[3]:""),i)));label.append(place);
 const coastalSites=sea?sites.slice():[];let marineSite=null;
 let followGPS=true,lastGPS=0,gpsIndex=-1,catalogTask=null,locationRun=0,lastLocalityKey="",controller,loadRun=0,weather=null,marine=null,selectedDay="",selectedHour="",updated=0,activeKey="",windyMode="forecast",chartDay="",chartWeather=null,chartMarine=null;
 const gps=button("GPS",()=>locate());controls.append(label,gps);const locationName=$("div","tw-location","");locationName.setAttribute("aria-live","polite");const status=$("div","tw-status","");status.setAttribute("role","status");
 const days=$("div","tw-box tw-list");const dashboard=$("div"),plots=$("div"),windy=$("section","tw-windy");
 windy.append(sectionTitle("Windy","Pronóstico y mapa del proveedor oficial"));const bar=$("div","tw-windy-bar");const forecast=button("Pronóstico",()=>{windyMode="forecast";updateWindy(true)}),map=button("Mapa Windy",()=>{windyMode="map";updateWindy(true)});bar.append(forecast,map);const layer=$("select");layer.setAttribute("aria-label","Capa del mapa Windy");for(const [name,key] of [["Viento","wind"],["Ráfagas","gust"],["Lluvia","rain"],["Temperatura","temp"],["Nubes","clouds"],["Presión","pressure"],["Humedad","rh"],...(sea?[["Oleaje","waves"],["Mar de fondo","swell"],["Olas de viento","wwaves"]]:[])])layer.add(new Option(name,key));layer.hidden=true;layer.onchange=()=>updateWindy(true);windy.append(layer);const layerInfo=$("div","tw-layer-info");layerInfo.hidden=true;const frame=$("iframe");frame.title="Pronóstico oficial de Windy";frame.loading="lazy";frame.referrerPolicy="no-referrer";frame.setAttribute("sandbox","allow-scripts allow-same-origin");windy.append(bar,frame,layerInfo);
 const source=$("p","tw-source");source.textContent="Gráficos y datos meteorológicos: Open-Meteo · Pronóstico modelado, no garantiza condiciones seguras. Hora local del sector. Windy se muestra por separado.";
 const top=$("div","tw-top");top.append(locationName,controls,status);const lower=$("div"),weekView=$("div","tw-view");weekView.append(days);host.append(dashboard,top,weekView,lower,windy,plots,source);source.textContent+=" · Nombre de ubicación: © OpenStreetMap contributors (openstreetmap.org/copyright).";
 const savedKey="flysea-weather-places:"+Account.uid;
 const same=(a,b)=>a&&b&&a[1]===b[1]&&a[2]===b[2];
 let saved=[];
 try{saved=JSON.parse(localStorage.getItem(savedKey)||"[]").filter(s=>Array.isArray(s)&&typeof s[0]==="string"&&Number.isFinite(s[1])&&Number.isFinite(s[2]))}catch{}
 const rail=$("nav","tw-saved"),dots=$("div","tw-dots");
 rail.setAttribute("aria-label","Lugares guardados");
 const search=button("Buscar",()=>{
  place.click();
  const input=document.querySelector('dialog[open] input[placeholder="Lugar o sector"]');
  if(input){input.focus();input.select()}
 });
 const save=button("Guardar",()=>{
  const s=sites[+place.value],found=saved.some(x=>same(x,s));
  if(found&&!confirm("¿Quitar "+s[0]+" de tus lugares guardados?"))return;
  const next=found?saved.filter(x=>!same(x,s)):[...saved,[s[0],s[1],s[2],s[3]||"",s[4]==="GPS"?"":s[4]||""]];
  try{localStorage.setItem(savedKey,JSON.stringify(next));saved=next;refreshRail()}
  catch{status.textContent="No se pudo guardar en este teléfono."}
 });
 function currentIndex(){return gpsIndex>=0&&+place.value===gpsIndex?0:saved.findIndex(s=>same(s,sites[+place.value]))+1||-1}
 function visit(n){
  if(n===0){locate();return}
  const s=saved[n-1];if(!s)return;
  let i=sites.findIndex((x,j)=>j!==gpsIndex&&same(x,s));
  if(i<0){i=sites.length;sites.push([...s])}
  if(!Array.from(place.options).some(o=>+o.value===i))place.add(new Option(s[0],i));
  place.value=String(i);place.dispatchEvent(new Event("change"));
 }
 function refreshRail(){
  const n=currentIndex(),found=saved.some(x=>same(x,sites[+place.value]));
  save.textContent=found?"Guardado":"Guardar";save.setAttribute("aria-pressed",String(found));
  dots.replaceChildren();
  ["GPS",...saved.map(s=>s[0])].forEach((name,i)=>{
   const b=button(i?"":"GPS",()=>visit(i));b.title=name;b.setAttribute("aria-label",name);
   if(n===i)b.setAttribute("aria-current","true");dots.append(b)
  });
  const a=dots.querySelector("[aria-current]");
  if(a)dots.scrollLeft=a.offsetLeft-dots.clientWidth/2+a.offsetWidth/2;
 }
 rail.append(search,dots,save);host.prepend(rail);
 let start;
 host.addEventListener("touchstart",e=>{
  start=e.touches.length===1&&!e.target.closest(".tw-strip,.tw-dots,.tw-windy,.tw-plot,select,input")?e.touches[0]:null;
 },{passive:true});
 host.addEventListener("touchcancel",()=>start=null);
 host.addEventListener("touchend",e=>{
  const a=start;start=null;if(!a||!saved.length)return;
  const b=e.changedTouches[0],dx=b.clientX-a.clientX;
  if(Math.abs(dx)<50||Math.abs(dx)<1.6*Math.abs(b.clientY-a.clientY))return;
  const n=currentIndex();visit(n<0?(dx<0?1:0):(n+(dx<0?1:saved.length))%(saved.length+1))
 },{passive:true});
 function loadCatalog(){if(catalogTask)return catalogTask;catalogTask=fetch("./aguas.json").then(r=>{if(!r.ok)throw Error("Catálogo no disponible");return r.json()}).then(rows=>{if(!Array.isArray(rows))throw Error("Catálogo no disponible");const keys=new Set(sites.map(s=>[s[0],s[1],s[2]].join("|")));for(const [name,type,lat,lon] of rows){if(typeof name!=="string"||!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180)continue;const k=[name,lat,lon].join("|");if(!keys.has(k)){keys.add(k);sites.push([name,lat,lon,"",type]);}}return sites;}).catch(error=>{catalogTask=null;throw error;});return catalogTask;}
 searchPanel?.(place,sites,sea,{allPlaces:true,loadCatalog,onGPS:locate});
 const waveLayer=()=>["waves","swell","wwaves"].includes(layer.value);
 function updateWindy(force=false){const selected=sites[+place.value]||sites[0],s=windyMode==="map"&&waveLayer()&&marineSite?marineSite:selected,lat=s[1],lon=s[2];const p=new URLSearchParams({type:windyMode,location:"coordinates",detail:windyMode==="forecast"?"true":"",detailLat:lat,detailLon:lon,lat,lon,metricTemp:"°C",metricWind:"km/h",metricRain:"mm"});if(windyMode==="map"){p.set("zoom","8");p.set("overlay",layer.value||"wind");p.set("product",waveLayer()?"ecmwfWaves":"ecmwf");p.set("level","surface");p.set("marker","true");p.set("calendar","now");}const u="https://embed.windy.com/embed2.html?"+p; if(force||frame.getAttribute("src")!==u)frame.src=u;layer.hidden=windyMode!=="map";frame.style.height=windyMode==="map"?"350px":"230px";frame.title=windyMode==="map"?"Mapa oficial de Windy":"Pronóstico oficial de Windy";forecast.setAttribute("aria-pressed",String(windyMode==="forecast"));map.setAttribute("aria-pressed",String(windyMode==="map"));renderLayer();}
 function renderLayer(){layerInfo.hidden=windyMode!=="map";if(layerInfo.hidden)return;const wave=waveLayer(),data=wave?marine:weather,date=selectedDay||data?.hourly?.time?.[0]?.slice(0,10),rows=rowsFor(data?.hourly,date),r=rows.find(x=>x.time===selectedHour)||rows[0]||{},k=layer.value;const spec={wind:["Viento","km/h","wind_speed_10m","wind_gusts_10m","Viento","Ráfagas","wind_direction_10m"],gust:["Ráfagas","km/h","wind_gusts_10m","wind_speed_10m","Ráfagas","Viento","wind_direction_10m"],rain:["Lluvia","mm","precipitation",null,"Lluvia"],temp:["Temperatura","°C","temperature_2m","apparent_temperature","Temperatura","Sensación"],clouds:["Nubosidad","%","cloud_cover",null,"Nubes"],pressure:["Presión","hPa","pressure_msl",null,"Presión"],rh:["Humedad","%","relative_humidity_2m",null,"Humedad"],waves:["Oleaje","m","wave_height","swell_wave_height","Oleaje","Mar de fondo","wave_direction","wave_period"],swell:["Mar de fondo","m","swell_wave_height",null,"Mar de fondo",null,"swell_wave_direction","swell_wave_period"],wwaves:["Olas de viento","m","wind_wave_height",null,"Olas de viento",null,"wind_wave_direction","wind_wave_period"]}[k]||["Viento","km/h","wind_speed_10m",null,"Viento"];const [title,unit,key,key2,label1,label2,dir,period]=spec;const placeName=wave&&marineSite?marineSite[0]:(sites[+place.value]||sites[0])[0];const heading=sectionTitle(title,placeName+" · "+(date||"")+" "+(r.time?.slice(11,16)||"")+" · Open-Meteo");const details=[label1+": "+value(r[key],unit)];if(key2)details.push(label2+": "+value(r[key2],unit));if(dir)details.push("Dirección: "+bearing(r[dir]));if(period)details.push("Período: "+value(r[period],"s"));if(k==="rain")details.push("Probabilidad: "+value(r.precipitation_probability,"%"));const values=$("p","",details.join(" · "));const series=[{key,label:label1,color:"#42a5bc"},...(key2?[{key:key2,label:label2,color:"#e8a14b"}]:[])];layerInfo.replaceChildren(heading,values,plot(title+" por hora",unit,series,rows,{bars:k==="rain",bounds:unit==="%"?[0,100]:null}));if(!rows.some(x=>Number.isFinite(x[key])))layerInfo.append($("small","",wave?"Sin pronóstico marino disponible para el sector. Selecciona un lugar costero.":"Pronóstico no disponible todavía para esta capa."));}
 const localityCache=new Map();
 function displayPlace(){refreshRail();const s=sites[+place.value]||sites[0];locationName.textContent=s[0]+(s[3]?" · "+s[3]:"")+(s[4]==="GPS"?" · GPS":"");}
 async function resolveLocality(s,run){
  // Only a rounded locality cell goes to the geocoder; the weather coordinates remain unchanged.
  const lat=s[1].toFixed(2),lon=s[2].toFixed(2),key=lat+","+lon;
  let pending=localityCache.get(key);
  if(!pending){const task=new AbortController(),timer=setTimeout(()=>task.abort(),5000);
    pending=fetch("https://nominatim.openstreetmap.org/reverse?"+new URLSearchParams({format:"jsonv2",lat,lon,zoom:"10",addressdetails:"1","accept-language":"es"}),{signal:task.signal,referrerPolicy:"strict-origin-when-cross-origin"}).then(r=>{if(!r.ok)throw Error();return r.json()}).then(data=>{const a=data.address||{};const name=a.town||a.village||a.city||a.municipality||a.county||a.hamlet||data.name;return name?{name,region:a.state||""}:null}).catch(()=>null).finally(()=>clearTimeout(timer));
    localityCache.set(key,pending);
  }
  let info=await pending;
  if(!info){try{await loadCatalog();}catch{}let nearest=null,distance=Infinity;for(const site of sites){if(site[4]==="GPS")continue;const d=111*Math.hypot(site[1]-s[1],(site[2]-s[2])*Math.cos(s[1]*Math.PI/180));if(d<distance){distance=d;nearest=site}}if(nearest&&distance<=30)info={name:"Ubicación GPS · cerca de "+nearest[0],region:nearest[3]||""};}
  if(run!==locationRun||Number(place.value)!==gpsIndex||lastLocalityKey!==key)return;
  s[0]=info?.name||"Mi ubicación actual";s[3]=info?.region||"";
  const option=[...place.options].find(o=>o.value===String(gpsIndex));if(option)option.textContent=s[0]+" · GPS";
  displayPlace();
 }
 function locate(){followGPS=true;const run=++locationRun;if(!navigator.geolocation){status.textContent="GPS no disponible. Elige un lugar.";if(!weather)load();return}gps.disabled=true;status.textContent="Ubicando el teléfono…";navigator.geolocation.getCurrentPosition(({coords})=>{if(run!==locationRun)return;gps.disabled=false;lastGPS=Date.now();const lat=Number(coords.latitude.toFixed(4)),lon=Number(coords.longitude.toFixed(4));if(gpsIndex<0){gpsIndex=sites.length;sites.push(["Mi ubicación actual",lat,lon,"","GPS"]);place.add(new Option("Mi ubicación actual · GPS",gpsIndex));}else{sites[gpsIndex][1]=lat;sites[gpsIndex][2]=lon;}place.value=String(gpsIndex);const s=sites[gpsIndex],localityKey=lat.toFixed(2)+","+lon.toFixed(2);if(lastLocalityKey!==localityKey){lastLocalityKey=localityKey;s[0]="Mi ubicación actual";s[3]="";const option=[...place.options].find(o=>o.value===String(gpsIndex));if(option)option.textContent="Mi ubicación actual · GPS";}displayPlace();resolveLocality(s,run);const changed=activeKey!==cacheKey(sites[gpsIndex],sea);if(changed||!weather||Date.now()-updated>300000)load();else status.textContent="Ubicación actual del teléfono · GPS";},()=>{if(run!==locationRun)return;gps.disabled=false;status.textContent="GPS no disponible · Elige un lugar de pesca.";if(!weather)load();},{timeout:6500,maximumAge:60000,enableHighAccuracy:false})}
 function pickDay(d){selectedDay=d;selectedHour="";render()}
 function render(){if(!weather)return;const zone=weather.timezone||zoneFor(sites[+place.value]||sites[0]),now=localNow(zone),d=weather.daily;let available=d?.time||[...new Set(weather.hourly.time.map(t=>t.slice(0,10)))];if(!available.includes(selectedDay))selectedDay=available[0];days.replaceChildren();
 const rows=rowsFor(weather.hourly,selectedDay),waterRows=rowsFor(marine?.hourly,selectedDay);if(!rows.length){lower.replaceChildren();dashboard.textContent="Sin datos para este día.";plots.replaceChildren();return}
 const current=rows.find(r=>r.time===selectedHour)||rows.find(r=>selectedDay===now.day&&Number(r.time.slice(11,13))===now.hour)||rows[0];selectedHour=current.time;
 applyWeatherSky(host,current,d?.sunrise?.[available.indexOf(selectedDay)],d?.sunset?.[available.indexOf(selectedDay)]);
 const water=waterRows.find(r=>r.time===current.time)||{},idx=available.indexOf(selectedDay);

 const dateLabel=(date,options)=>new Date(date+"T12:00Z").toLocaleDateString("es-CL",{...options,timeZone:"UTC"});
 const isNight=r=>r.is_day===0;
 const hero=$("div","tw-box tw-blue"),main=$("div","tw-main"),temp=$("div"),foot=$("div","tw-foot");
 temp.append(condition(current.weather_code),$("div","tw-temp",degrees(current.temperature_2m)));
 main.append(symbol(current.weather_code,isNight(current),true),temp);
 foot.append($("div","","Sensación de "+degrees(current.apparent_temperature)),windLine(current.wind_speed_10m,current.wind_gusts_10m,current.wind_direction_10m,true));
 hero.append(current.time.slice(11,16)+" · "+dateLabel(selectedDay,{weekday:"long",day:"numeric",month:"short"}),main,foot);
 const hours=$("div","tw-box"),strip=$("div","tw-strip"),caption=$("div","tw-caption","Por horas");
 const start=rows.indexOf(current),upcoming=rows.slice(start,start+6);
 const rain=upcoming.find(r=>r.precipitation>0);
 const note=rain?"Precipitaciones previstas a las "+rain.time.slice(11,16):upcoming.every(r=>r.precipitation===0)?"Sin precipitaciones entre las "+current.time.slice(11,16)+" y las "+(Number(upcoming.at(-1).time.slice(11,13))+1)+":00":"Precipitaciones sin datos completos";
 caption.append($("span","tw-sub",selectedDay===now.day?"Hoy":dateLabel(selectedDay,{day:"numeric",month:"short"})));
 hours.append(caption,$("div","tw-note",note),strip,uvPanel(rows,current));
 const choice=active=>{
   const b=$("button","tw-choice");b.type="button";b.setAttribute("aria-pressed",String(active));return b
 };
 rows.forEach((r,j)=>{
   const b=choice(j===start);
   b.append(r.time.slice(11,16),symbol(r.weather_code,isNight(r)),degrees(r.temperature_2m));
   b.onclick=()=>{selectedHour=r.time;render();dashboard.querySelector('.tw-strip [aria-pressed=true]')?.focus({preventScroll:true})};
   strip.append(b);
 });
 available.forEach((date,i)=>{
   const b=choice(date===selectedDay);
   const name=date===now.day?"Hoy":i===1&&available[0]===now.day?"Mañana":dateLabel(date,{weekday:"short"}).replace(/^./,c=>c.toUpperCase());
   const day=$("div","",name),wet=$("div","tw-wet"),line=$("div","tw-rainline"),range=$("div","tw-range");
   day.append($("span","tw-sub",dateLabel(date,{month:"short",day:"numeric"})));
   line.append(symbol(d?.weather_code?.[i]),value(d?.precipitation_probability_max?.[i],"%"));
   wet.append(line,$("span","tw-sub",value(d?.precipitation_sum?.[i],"mm")));
   const high=$("span","",degrees(d?.temperature_2m_max?.[i])),low=$("span","",degrees(d?.temperature_2m_min?.[i]));
   high.style.color="var(--hot)";low.style.color="var(--cold)";range.append(high,"/",low);
   b.append(day,wet,range,windLine(d?.wind_speed_10m_max?.[i],d?.wind_gusts_10m_max?.[i],d?.wind_direction_10m_dominant?.[i]));
   b.onclick=()=>{pickDay(date);dashboard.scrollIntoView({block:"start",behavior:"auto"})};days.append(b)
 });
 const view=$("div","tw-view");view.append(hero,hours);dashboard.replaceChildren(view);
 requestAnimationFrame(()=>{
   const active=strip.children[start];if(active&&strip.firstElementChild)strip.scrollLeft=active.offsetLeft-strip.firstElementChild.offsetLeft-active.offsetWidth;
 });


 const metricGroup=(title,...cards)=>{const group=$("div","tw-metric-group"),grid=$("div","tw-grid");grid.append(...cards);group.append($("h3","tw-group-heading",title),grid);return group};
 const principal=metricGroup("Condiciones principales",card("Viento",value(current.wind_speed_10m,"km/h"),"wind",bearing(current.wind_direction_10m)),card("Ráfagas",value(current.wind_gusts_10m,"km/h"),"wind"),card("Lluvia",value(current.precipitation,"mm"),"rain","Probabilidad "+value(current.precipitation_probability,"%")),card("Presión",value(current.pressure_msl,"hPa"),"gauge"));
 const ambient=[card("Humedad",value(current.relative_humidity_2m,"%"),"drop","Rocío "+value(current.dew_point_2m,"°C")),card("Nubosidad",value(current.cloud_cover,"%"),"cloud"),card("Visibilidad",value(Number.isFinite(current.visibility)?current.visibility/1000:null,"km"),"eye"),card("Índice UV",value(current.uv_index),"sun")];if(current.snowfall>0)ambient.push(card("Nieve",value(current.snowfall,"cm"),"cloud"));
 const sunshine=metricGroup("Luz solar",card("Amanecer",d?.sunrise?.[idx]?.slice(11,16)||"—","sun"),card("Atardecer",d?.sunset?.[idx]?.slice(11,16)||"—","sun"));
 const sections=[principal];
 if(sea)sections.push(metricGroup("Condiciones del mar",card("Oleaje",value(water.wave_height,"m"),"water",value(water.wave_period,"s")+" · "+bearing(water.wave_direction)),card("Mar de fondo",value(water.swell_wave_height,"m"),"water",value(water.swell_wave_period,"s")+" · "+bearing(water.swell_wave_direction)),card("Temperatura del mar",value(water.sea_surface_temperature,"°C"),"thermo"),card("Corriente marina",value(water.ocean_current_velocity,marine?.hourly_units?.ocean_current_velocity||"km/h"),"water",bearing(water.ocean_current_direction))));if(sea&&marineSite)sections.at(-1).append($("small","","Referencia marina: "+marineSite[0]+" · Open-Meteo"));if(sea&&!waterRows.some(r=>Number.isFinite(r.wave_height)))sections.at(-1).append($("small","","Oleaje no disponible para este sector. Elige un lugar costero."));
 sections.push(metricGroup("Ambiente",...ambient),sunshine);lower.replaceChildren(...sections);renderLayer();
 if(chartDay===selectedDay&&chartWeather===weather&&chartMarine===marine&&plots.firstChild)return;chartDay=selectedDay;chartWeather=weather;chartMarine=marine;
 const chartGrid=$("div","tw-plots");const environmentGrid=$("div","tw-plots");const waterGrid=$("div","tw-plots");const S=(key,label,color)=>({key,label,color});
 chartGrid.append(plot("Temperatura y sensación","°C",[S("temperature_2m","Temperatura","#ed9b32"),S("apparent_temperature","Sensación","#59aaca")],rows),plot("Viento y ráfagas","km/h",[S("wind_speed_10m","Viento","#42a5bc"),S("wind_gusts_10m","Ráfagas","#e8a14b")],rows),plot("Precipitación por hora","mm",[S("precipitation","Precipitación","#508ded")],rows,{bars:true}),plot("Probabilidad de lluvia","%",[S("precipitation_probability","Probabilidad","#518bd7")],rows,{bounds:[0,100]}));environmentGrid.append(plot("Presión atmosférica","hPa",[S("pressure_msl","Presión","#aa86df")],rows),plot("Humedad y nubosidad","%",[S("relative_humidity_2m","Humedad","#49b7d0"),S("cloud_cover","Nubosidad","#a98ee0")],rows,{bounds:[0,100]}),plot("Visibilidad","km",[S("visKm","Visibilidad","#5c9fcb")],rows.map(r=>({...r,visKm:Number.isFinite(r.visibility)?r.visibility/1000:null}))),plot("Radiación UV","índice",[S("uv_index","UV","#e6a13d")],rows));
 if(sea){waterGrid.append(plot("Oleaje y mar de fondo","m",[S("wave_height","Oleaje","#479ed8"),S("swell_wave_height","Mar de fondo","#a98be1")],waterRows),plot("Período de olas","s",[S("wave_period","Oleaje","#42a5bc"),S("swell_wave_period","Mar de fondo","#e8a14b")],waterRows),plot("Temperatura del mar","°C",[S("sea_surface_temperature","Temperatura","#ed9b32")],waterRows),plot("Nivel marino modelado","m",[S("sea_level_height_msl","Nivel","#508ded")],waterRows))}
 const details=$("details","tw-table");details.append($("summary","","Ver las 24 horas en tabla"));const tableWrap=$("div","tw-table-wrap"),table=$("table"),head=$("thead"),tr=$("tr");const columns=[["Hora",""],["Temp. °C","temperature_2m"],["Sens. °C","apparent_temperature"],["Viento km/h","wind_speed_10m"],["Ráfagas km/h","wind_gusts_10m"],["Dirección","wind_direction_10m"],["Lluvia mm","precipitation"],["Prob. %","precipitation_probability"],["Presión hPa","pressure_msl"],["Humedad %","relative_humidity_2m"],["Nubes %","cloud_cover"],["UV","uv_index"]];columns.forEach(([name])=>tr.append($("th","",name)));head.append(tr);table.append(head);const body=$("tbody");rows.forEach(r=>{const row=$("tr");columns.forEach(([,k])=>row.append($("td","",!k?r.time.slice(11,16):k==="wind_direction_10m"?bearing(r[k]):value(r[k]))));body.append(row)});table.append(body);tableWrap.append(table);details.append(tableWrap);const chartSection=(title,grid)=>{const section=$("div","tw-chart-section");section.append($("h4","",title),grid);return section};plots.replaceChildren(sectionTitle("Evolución durante el día","Pronóstico horario · Open-Meteo"),chartSection("Temperatura, viento y lluvia",chartGrid),chartSection("Presión, humedad y visibilidad",environmentGrid),...(sea?[chartSection("Mar y oleaje",waterGrid)]:[]),details);
 }
 async function load(){const s=sites[+place.value]||sites[0],key=cacheKey(s,sea),run=++loadRun;controller?.abort();controller=new AbortController();const signal=controller.signal;const timeout=setTimeout(()=>controller?.signal===signal&&controller.abort(),13000);if(activeKey!==key){delete host.dataset.twSky;delete host.dataset.twNight;delete host.dataset.twPhase;weather=marine=null;marineSite=null;selectedDay=selectedHour="";lower.replaceChildren();dashboard.textContent="Consultando tiempo…";plots.replaceChildren();days.replaceChildren()}activeKey=key;displayPlace();updateWindy();status.textContent="Actualizando pronóstico…";const cached=queryCache.get(key);if(cached&&Date.now()-cached.updated<300000){clearTimeout(timeout);weather=cached.weather;marine=cached.marine;marineSite=cached.marineSite||null;updated=cached.updated;updateWindy();render();status.textContent="Pronóstico de "+s[0]+" · datos recientes";return}
 const params={latitude:s[1],longitude:s[2],timezone:"auto",forecast_days:"7"};const marineJob=sea?(async()=>{const request=async site=>{const data=await retrieve("https://marine-api.open-meteo.com/v1/marine",{...params,latitude:site[1],longitude:site[2],cell_selection:"sea",hourly:seaFields.join(",")},signal).catch(()=>null);return data};const distance=(a,b)=>111*Math.hypot(a[1]-b[1],(a[2]-b[2])*Math.cos(a[1]*Math.PI/180));const valid=(data,site)=>data?.hourly?.wave_height?.some(Number.isFinite)&&(!Number.isFinite(data.latitude)||!Number.isFinite(data.longitude)||distance(site,["",data.latitude,data.longitude])<=30);let reference=s,data=await request(s);if(!valid(data,s)&&!signal.aborted){const nearest=coastalSites.reduce((best,site)=>!best||distance(s,site)<distance(s,best)?site:best,null);if(nearest&&distance(s,nearest)>1){const fallback=await request(nearest);if(valid(fallback,nearest)){data=fallback;reference=nearest;}}}return {data:valid(data,reference)?data:null,reference:valid(data,reference)?reference:null};})():Promise.resolve({data:null,reference:null});
 try{const data=await retrieve("https://api.open-meteo.com/v1/forecast",{...params,hourly:weatherFields.join(","),daily:dailyFields.join(","),wind_speed_unit:"kmh"},signal);if(run!==loadRun)return;weather=data;updated=Date.now();render();status.textContent="Pronóstico de "+s[0]+" · actualizado "+new Intl.DateTimeFormat("es-CL",{hour:"2-digit",minute:"2-digit",timeZone:weather.timezone||zoneFor(s)}).format(new Date(updated));const result=await marineJob;if(run!==loadRun)return;marine=result.data;marineSite=result.reference;queryCache.set(key,{weather,marine,marineSite,updated});if(sea){updateWindy();render();}}catch{if(run!==loadRun)return;delete host.dataset.twSky;delete host.dataset.twNight;delete host.dataset.twPhase;status.textContent="No se pudo cargar Open-Meteo. Windy sigue disponible.";lower.replaceChildren();days.replaceChildren();dashboard.replaceChildren(button("Reintentar",load));}finally{clearTimeout(timeout)}
 }
 place.onchange=()=>{locationRun++;gps.disabled=false;followGPS=Number(place.value)===gpsIndex;if(followGPS)locate();else load()};return ()=>{displayPlace();loadCatalog().catch(()=>{});if(followGPS&&(!lastGPS||Date.now()-lastGPS>60000)){locate();}else if(!weather||Date.now()-updated>300000)load()};
}
