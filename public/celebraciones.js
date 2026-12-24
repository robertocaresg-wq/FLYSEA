/* Temas de celebración de FLYSEA. Fecha civil de Chile continental, sin red ni datos personales. */
(function(){
"use strict";
const formatter=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Santiago",year:"numeric",month:"numeric",day:"numeric"});
function chileDate(now=new Date()){
 const parts=Object.fromEntries(formatter.formatToParts(now).map(p=>[p.type,p.value]));
 return {year:Number(parts.year),month:Number(parts.month),day:Number(parts.day)};
}
const dateValue=(y,m,d)=>Date.UTC(y,m-1,d);
const weekday=(y,m,d)=>new Date(dateValue(y,m,d)).getUTCDay();
const sunday=(y,m,n)=>1+(7-weekday(y,m,1))%7+7*(n-1);
// Cómputo gregoriano de Pascua: Viernes Santo a Domingo de Resurrección.
function easter(year){
 const a=year%19,b=Math.floor(year/100),c=year%100,d=Math.floor(b/4),e=b%4,
  f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),h=(19*a+b-d-g+15)%30,
  i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451),
  n=h+l-7*m+114;
 return dateValue(year,Math.floor(n/31),n%31+1);
}
const themes={
 christmas:["Feliz Navidad","christmas"],
 newyear:["Feliz Año Nuevo","newyear"],
 friendship:["Día del Amor y la Amistad","heart"],
 women:["Día de la Mujer","violet"],
 easter:["Semana Santa","calm"],
 workers:["Día del Trabajo","civic"],
 mothers:["Feliz Día de la Madre","heart"],
 navy:["Glorias Navales","navy"],
 fathers:["Feliz Día del Padre","navy"],
 indigenous:["Pueblos originarios","earth"],
 fishing:["Día de la Pesca Artesanal","fishing"],
 children:["Día de la Niñez","children"],
 patria:["¡Felices Fiestas Patrias!","patria"],
 halloween:["Noche de Brujas","halloween"],
 remembrance:["Día de Todos los Santos","calm"]
};
function eventsFor({year:y,month:m,day:d}){
 const ids=[],is=(month,day)=>m===month&&d===day,today=dateValue(y,m,d);
 // Períodos de decoración, no pretenden ser un calendario de feriados.
 if(m===12&&(d===24||d===25))ids.push("christmas");
 if(is(12,31)||is(1,1))ids.push("newyear");
 if(is(2,14))ids.push("friendship");
 if(is(3,8))ids.push("women");
 const pascua=easter(y);
 if(today>=pascua-2*86400000&&today<=pascua)ids.push("easter");
 if(is(5,1))ids.push("workers");
 if(is(5,sunday(y,5,2)))ids.push("mothers");
 if(is(5,21))ids.push("navy");
 if(is(6,sunday(y,6,3)))ids.push("fathers");
 // Días de tradiciones de renovación en torno al solsticio, no fecha única de feriado.
 if(m===6&&d>=20&&d<=24)ids.push("indigenous");
 if(is(6,29))ids.push("fishing");
 // Fecha familiar habitual, susceptible de cambios anuales de la celebración comercial.
 if(is(8,sunday(y,8,2)))ids.push("children");
 const eighteen=weekday(y,9,18);
 if(m===9&&(d===18||d===19||d===17&&(eighteen===2||eighteen===6)||d===20&&eighteen===3))ids.push("patria");
 if(is(10,31))ids.push("halloween");
 if(is(11,1))ids.push("remembrance");
 return ids.map(id=>({id,title:themes[id][0],theme:themes[id][1]}));
}
function eventAt(now=new Date()){return eventsFor(chileDate(now))}
// Calcular sólo el espacio libre; la escena nunca añade altura ni cubre texto o controles.
function fitDecoration(welcomeRect,textRect,headerRect,obstacles,viewport){
 const gap=4;
 const right= Math.min(welcomeRect.right-gap,headerRect.right-gap,viewport.width-gap);
 const available=Math.min(right-Math.max(welcomeRect.left+welcomeRect.width*.46,textRect.right+8,headerRect.left+gap),225,viewport.width*.42);
 if(available<33||welcomeRect.height<=0)return null;
 const left=right-available;
 let top=headerRect.top+gap,bottom=headerRect.bottom-gap;
 for(const r of obstacles){
  if(r.right<=left||r.left>=right||r.width<=0||r.height<=0)continue;
  if(r.bottom<=welcomeRect.top+1)top=Math.max(top,r.bottom+gap);
  else if(r.top>=welcomeRect.bottom-1)bottom=Math.min(bottom,r.top-gap);
  else return null;
 }
 // The art may use empty space on either side of the greeting, but never a control.
 const height=Math.min(bottom-top,available/3,viewport.height*.10,75);
 if(height<11)return null;
 const y=Math.max(top,Math.min(welcomeRect.top+(welcomeRect.height-height)/2,bottom-height));
 return {left:right-height*3,top:y,width:height*3,height,scale:height/100};
}
if(typeof module!=="undefined"&&module.exports)module.exports={chileDate,eventsFor,eventAt,easter,fitDecoration};
if(typeof document==="undefined")return;
const banner=document.getElementById("fsCelebration"),tagline=document.getElementById("fsHomeTagline");
const title=document.getElementById("fsCelebrationTitle"),header=banner?.closest("header");
if(!banner||!tagline||!title||!header)return;
let last="",timer,sceneArea=null,scene=null,frame=0;
const welcome=document.getElementById("welcome");
function artNode(cls,parent=scene){
 const n=document.createElement("span");n.className=cls;parent.append(n);return n;
}
function layoutScene(){
 frame=0;
 if(!sceneArea||!welcome)return;
 const range=document.createRange();range.selectNodeContents(welcome);
 const rect=welcome.getBoundingClientRect(),text=range.getBoundingClientRect(),head=header.getBoundingClientRect();
 const obstacles=Array.from(header.children).filter(node=>node!==welcome&&node!==sceneArea&&node.tagName!=="STYLE"&&node.tagName!=="SCRIPT"&&node.className!=="skyMotion"&&!node.hidden&&getComputedStyle(node).display!=="none").map(node=>node.getBoundingClientRect());
 const fitted=fitDecoration(rect,text,head,obstacles,{width:document.documentElement.clientWidth,height:window.visualViewport?.height||window.innerHeight});
 sceneArea.hidden=!fitted;
 if(!fitted)return;
 sceneArea.style.left=(fitted.left-head.left-header.clientLeft+header.scrollLeft)+"px";
 sceneArea.style.top=(fitted.top-head.top-header.clientTop+header.scrollTop)+"px";
 sceneArea.style.width=fitted.width+"px";
 sceneArea.style.height=fitted.height+"px";
 sceneArea.style.setProperty("--season-scale",String(fitted.scale));
}
function scheduleLayout(){
 if(sceneArea&&!frame)frame=window.requestAnimationFrame(layoutScene);
}
function showScene(event){
 if(!welcome)return;
 if(!sceneArea){
  sceneArea=document.createElement("div");sceneArea.id="fsSeasonArea";
  scene=document.createElement("div");scene.id="fsSeasonScene";scene.setAttribute("aria-hidden","true");
  sceneArea.hidden=true;sceneArea.setAttribute("aria-hidden","true");sceneArea.append(scene);header.append(sceneArea);
 }
 // A scene exists only while a celebration is active; no controls or weather data are covered.
 const kind=event.id==="fathers"?"heart":event.theme;
 scene.dataset.kind=kind;scene.replaceChildren();
 switch(kind){
  case "christmas":{
   artNode("scene-glow");
   for(let i=0;i<5;i++)artNode("scene-light light-"+i);
   const img=document.createElement("img");img.className="fs-santa-sleigh";img.alt="";
   img.decoding="async";img.width=900;img.height=300;img.src="./navidad-trineo.webp?v=1";
   const targetScene=scene;
   img.onerror=()=>{if(scene===targetScene&&img.isConnected){img.hidden=true;targetScene.classList.add("asset-missing")}};
   scene.classList.remove("asset-missing");scene.append(img);break;
  }
  case "newyear":
   for(let i=0;i<4;i++)artNode("season-burst burst-"+i);
   break;
  case "patria":
   artNode("scene-chile-flag");artNode("scene-kite kite-left");artNode("scene-kite kite-right");break;
  case "heart":
   for(let i=0;i<3;i++)artNode("scene-heart heart-"+i);break;
  case "children":
   for(let i=0;i<4;i++)artNode("scene-balloon balloon-"+i);break;
  case "navy":case "fishing":{
   artNode("scene-horizon");artNode("scene-wave wave-back");artNode("scene-wave wave-front");
   const boat=artNode("scene-boat");artNode("boat-body",boat);artNode("boat-cabin",boat);artNode("boat-mast",boat);break;
  }
  case "earth":case "civic":
   artNode("scene-sun");artNode("scene-hill hill-left");artNode("scene-hill hill-right");break;
  case "violet":
   for(let i=0;i<3;i++)artNode("scene-flower flower-"+i);break;
  case "halloween":
   artNode("scene-moon");for(let i=0;i<3;i++)artNode("scene-pumpkin pumpkin-"+i);break;
  default:
   artNode("scene-candle candle-left");artNode("scene-candle candle-right");break;
 }
}
function removeScene(){
 if(!sceneArea)return;
 if(frame)window.cancelAnimationFrame(frame);frame=0;
 sceneArea.remove();sceneArea=scene=null;
}
function paint(){
 let selected=[];
 try{selected=eventAt()}catch{}
 const next=selected.map(e=>e.id).join(",");
 if(next===last&&banner.hidden===!selected.length)return;
 last=next;
 if(!selected.length){
  banner.hidden=true;tagline.hidden=false;title.textContent="";removeScene();
  header.removeAttribute("data-fs-season");
  return;
 }
 // Si dos conmemoraciones coinciden, ambas quedan visibles.
 title.textContent=selected.map(e=>e.title).join(" · ");banner.title=title.textContent;
 header.dataset.fsSeason=selected[0].theme;
 tagline.hidden=true;banner.hidden=false;showScene(selected[0]);scheduleLayout();
}
function tick(){
 clearTimeout(timer);
 paint();
 // Comprobar al inicio de cada minuto; medianoche de Chile también en una sesión abierta.
 timer=setTimeout(tick,60000-Date.now()%60000+40);
}
document.addEventListener("visibilitychange",()=>{if(!document.hidden)tick()});
window.addEventListener("pageshow",tick);
window.addEventListener("focus",()=>{tick();scheduleLayout()});
window.addEventListener("resize",scheduleLayout,{passive:true});
window.visualViewport?.addEventListener("resize",scheduleLayout,{passive:true});
if(typeof ResizeObserver!=="undefined"){
 const observer=new ResizeObserver(scheduleLayout);
 observer.observe(header);
 Array.from(header.children).forEach(node=>{if(node.tagName!=="STYLE"&&node.tagName!=="SCRIPT")observer.observe(node)});
}
if(typeof MutationObserver!=="undefined"&&welcome)new MutationObserver(scheduleLayout).observe(welcome,{childList:true,subtree:true,characterData:true});
document.fonts?.ready.then(scheduleLayout);
tick();
})();

