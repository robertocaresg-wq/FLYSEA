(()=>{
"use strict";
const A=window.Astronomy,button=document.getElementById("homeMoon"),sheet=document.getElementById("moonSheet");
if(!A||!sheet||!button)return;
const get=q=>sheet.querySelector(q),place=document.getElementById("localPlace"),weather=document.getElementById("localWeather");
const hour=3600000,clock=t=>new Date(t).toLocaleTimeString("es-CL",{hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
const fmt=(t,opts)=>new Date(t).toLocaleDateString("es-CL",opts);
const dayLabel=t=>fmt(t,{day:"numeric",month:"short"});
const names=["Luna nueva","Luna creciente","Cuarto creciente","Gibosa creciente","Luna llena","Gibosa menguante","Cuarto menguante","Luna menguante"];
const same=(a,b)=>a.toDateString()===b.toDateString();
function phase(date){
 const angle=A.MoonPhase(date),quarter=Math.round(angle/90),near=Math.abs(angle-quarter*90)<6;
 const name=names[near?(quarter*2)%8:Math.floor(angle/90)*2+1];
 const light=A.Illumination("Moon",date).phase_fraction;
 return {angle,light,name,text:name+" · "+Math.round(light*100)+" %"};
}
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

const texture=new Image();
texture.onload=()=>{refresh();if(sheet.open)render()};
texture.src="./luna.webp";
function draw(canvas,p){
 const ctx=canvas.getContext("2d"),r=canvas.width/2;
 ctx.save();ctx.clearRect(0,0,r*2,r*2);ctx.translate(r,r);
 ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.clip();
 ctx.fillStyle="#e6ddcc";ctx.fillRect(-r,-r,2*r,2*r);
 if(texture.naturalWidth)ctx.drawImage(texture,4,4,181,181,-r,-r,2*r,2*r);
 // The waxing limb faces left in the southern hemisphere.
 if((p.angle>180)!==(Number(weather.dataset.lat)>0))ctx.scale(-1,1);
 ctx.beginPath();ctx.arc(0,0,r,-Math.PI/2,Math.PI/2);
 for(let y=r;y>=-r;y--)ctx.lineTo((2*p.light-1)*Math.sqrt(r*r-y*y),y);
 ctx.closePath();ctx.fillStyle="rgba(4,17,34,.90)";ctx.fill();ctx.restore();
}
function fit(){
 const label=button.querySelector("span");
 const gap=parseFloat(getComputedStyle(weather.parentNode).rowGap)||0;
 const available=weather.clientHeight+Math.max(0,gap*2-6)-label.offsetHeight-2;
 button.style.setProperty("--disc",Math.max(22,Math.min(58,available))+"px");
}
function refresh(){
 const p=phase(new Date());
 button.querySelector("span").textContent=p.text;
 button.setAttribute("aria-label",p.text+". Abrir calendario lunar");
 draw(button.querySelector("canvas"),p);button.hidden=false;fit();
}
let date=new Date();
function localDay(offset){return new Date(date.getFullYear(),date.getMonth(),date.getDate()+offset)}
function details(){
 const start=localDay(0),end=localDay(1),now=new Date(),p=phase(same(date,now)?now:new Date((+start + +end)/2));
 get("[data-selected]").textContent=dayLabel(date)+" · "+p.text;
 const box=get("[data-events]");box.replaceChildren();
 const line=(label,value)=>{const row=document.createElement("div"),b=document.createElement("b");b.textContent=label+" ";row.append(b,value);box.append(row)};
 const lat=Number(weather.dataset.lat),lon=Number(weather.dataset.lon);
 if(Number.isFinite(lat)&&Number.isFinite(lon)){
  const data=solunar(lat,lon,start,end),within=data.events.filter(e=>e.t>=+start&&e.t<+end);
  line("Actividad estimada",["Baja","Media","Alta","Muy alta"][data.level]);
  line("Ubicación",place.textContent);
  for(const name of ["Salida","Puesta"])line(name+" de luna",within.filter(e=>e.name===name).map(e=>clock(e.t)).join(", ")||"Sin evento este día");
  for(const r of [1,.5]){
   const intervals=data.events.filter(e=>e.r===r).map(e=>clock(Math.max(+start,e.t-r*hour))+"–"+(e.t+r*hour>=+end?"24:00":clock(e.t+r*hour)));
   line(r===1?"Períodos mayores":"Períodos menores",intervals.join(" · ")||"Sin período este día");
  }
 }else line("Horarios y actividad","Se necesita la ubicación del tiempo para calcularlos.");
 const upcoming=get("[data-upcoming]");upcoming.replaceChildren();
 for(const e of [0,180].map(a=>({name:a?"luna llena":"luna nueva",at:A.SearchMoonPhase(a,now,32).date})).sort((a,b)=>a.at-b.at)){
 const row=document.createElement("div");row.textContent="Próxima "+e.name+" · "+dayLabel(e.at)+" · "+clock(e.at);upcoming.append(row);
 }
}
function render(){
 const grid=get(".moonGrid"),year=date.getFullYear(),month=date.getMonth(),today=new Date();
 grid.replaceChildren();get("[data-month]").textContent=fmt(date,{month:"long",year:"numeric"});
 for(const text of ["Lu","Ma","Mi","Ju","Vi","Sá","Do"]){const s=document.createElement("span");s.textContent=text;grid.append(s)}
 for(let i=1;i<=new Date(year,month+1,0).getDate();i++){
  const current=new Date(year,month,i,12),b=document.createElement("button"),icon=document.createElement("canvas"),p=phase(current);
  icon.width=icon.height=48;draw(icon,p);b.type="button";b.append(icon,String(i));
  if(i===1)b.style.gridColumnStart=String(1+(current.getDay()+6)%7);
  b.setAttribute("aria-label",dayLabel(current)+" · "+p.text);
  b.setAttribute("aria-pressed",String(same(current,date)));
  if(same(current,today))b.setAttribute("aria-current","date");
  b.onclick=()=>{date=current;grid.querySelector('[aria-pressed=true]')?.setAttribute("aria-pressed","false");b.setAttribute("aria-pressed","true");details()};
  grid.append(b);
 }
 details();
}
button.onclick=()=>{date=new Date();render();sheet.showModal();sheet.scrollTop=0};
get("[data-close]").onclick=()=>sheet.close();
get("[data-today]").onclick=()=>{date=new Date();render()};
for(const [selector,delta] of [["[data-prev]",-1],["[data-next]",1]])get(selector).onclick=()=>{date=new Date(date.getFullYear(),date.getMonth()+delta,1,12);render()};
sheet.onclick=e=>{if(e.target!==sheet)return;const b=sheet.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)sheet.close()};
function sync(){if(!document.hidden){refresh();if(sheet.open)render()}}
refresh();new ResizeObserver(fit).observe(weather);
new MutationObserver(sync).observe(weather,{attributes:true,attributeFilter:["data-lat","data-lon"]});
new MutationObserver(()=>{if(sheet.open)details()}).observe(place,{childList:true});
document.addEventListener("visibilitychange",sync);window.addEventListener("pageshow",sync);setInterval(()=>{if(!document.hidden){refresh();if(sheet.open)details()}},60000);
})();