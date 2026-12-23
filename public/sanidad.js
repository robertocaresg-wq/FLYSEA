(()=>{
"use strict";
const home=document.querySelector(".forecastNotice"),section=document.querySelector("body>section");
const make=(tag,value)=>{const e=document.createElement(tag);if(value)e.textContent=value;return e};
const css=make("style",`
body .fsHealth.fsHealth{box-sizing:border-box;display:flex!important;align-items:center;gap:9px;width:100%!important;max-width:none;min-height:48px!important;height:auto!important;padding:7px 10px!important;margin:5px 0!important;background:#720f20!important;color:white!important;border:2px solid #ff5765!important;border-radius:12px!important;box-shadow:0 0 0 1px #560916;text-align:left;font:700 14px/1.25 system-ui;white-space:normal;cursor:pointer}
.fsHealth svg{width:24px;height:24px;flex:none;stroke:white;fill:none;stroke-width:2}
.fsHealth span{color:#fff!important;font:inherit!important}.fsHealth span:last-child{margin-left:auto;font-size:22px!important}
html body .forecastNotice:has(.fsHealth){height:auto!important;max-height:none!important;overflow:visible!important;flex-shrink:0!important}
dialog.fsDetail{box-sizing:border-box;width:min(94vw,490px);max-height:86dvh;overflow:auto;overscroll-behavior:contain;background:#101e2a;color:white;border:2px solid #ff5765;border-radius:18px;padding:0 16px 14px;text-align:left;font:15px/1.45 system-ui}
.fsDetail::backdrop{background:#000a}.fsDetail h3{margin:14px 0 4px;color:#ffabb4}.fsDetail div{margin:6px 0}.fsDetail a{color:#93e0ff!important;text-decoration:underline}.fsDetail button{position:sticky;top:0;background:#101e2a!important;color:white!important;width:100%;min-height:46px;text-align:right;border:0;border-bottom:1px solid #667987;border-radius:0;margin:0}
html body .fsReturn.fsReturn:not([hidden]){position:relative;z-index:2;display:block;width:min(92%,480px);margin:12px auto 0;min-height:48px;color:white!important;background:#123b50!important;border:1px solid #88cada;border-radius:12px;font:700 16px system-ui}
html body .fsReturn[hidden]{display:none!important}
body:has(.fsReturn:not([hidden])){padding-bottom:calc(16px + env(safe-area-inset-bottom))!important}
body.weather-open>section{height:auto!important;min-height:0!important;padding-bottom:4px!important}
body.weather-open>footer{min-height:0!important;height:auto!important;padding:8px 14px!important}
`);document.head.append(css);
let feed,loading,last=0;
const official="https://saludresponde.minsal.cl/fragata-portuguesa/";
const clean=s=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
const fold=s=>clean(s.split("(")[0]).replace(/^(playas?|sector) (grande de |chica de |de )?/,"");
function matches([town,areas,region],place){
 const [site,zone]=place.split(" · "),name=fold(site);
 if(!name||/^(lago|rio|laguna|estero) /.test(name))return false;
 if(zone&&region&&/^(Los Ríos|Coquimbo|Biobío|Los Lagos|La Araucanía|Valparaíso|Maule|Ñuble|Atacama|O’Higgins|Arica y Parinacota|Tarapacá|Antofagasta|Aysén|Magallanes)$/i.test(zone)&&clean(zone)!==clean(region))return false;
 return [town,...areas].some(a=>fold(a)===name||name.endsWith(" de "+fold(a)));
}
function show(list){
 const d=make("dialog");d.className="fsDetail";d.setAttribute("aria-label","Alertas sanitarias de Chile");
 const close=make("button","Cerrar ×");close.onclick=()=>d.close();d.append(close);
 d.onclick=e=>{if(e.target===d){const b=d.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)d.close()}};
 d.onclose=()=>d.remove();
 const link=(url,label)=>{if(!/^https:\/\//.test(url))return;const a=make("a",label);a.href=url;a.target="_blank";a.rel="noopener noreferrer";d.append(a)};
 if(!list.length)d.append(make("div","No se pudo verificar el listado. Revisa las indicaciones locales."));
 if(feed&&Date.now()-Date.parse(feed.checked)>3600000)d.append(make("div","Sin actualización reciente. Confirma las restricciones con la autoridad local."));
 for(const item of list){
 d.append(make("h3",item.title+" · "+item.region),make("div",item.date));
 if(item.impact)d.append(make("div",item.impact));
 else d.append(make("div","Prohibición de baño y actividades recreativas con contacto directo con el mar en los sectores indicados."));
 for(const [town,areas,region] of item.groups)d.append(make("div",(region?region+" · ":"")+town+" — "+areas.join(", ")));
 link(item.url,item.source);
 }
 if(list.some(x=>!x.impact)){
 d.append(make("h3","Pesca de corvina y surfcasting"),make("div","Evita vadear, incluso con wader. Para lanzar o recuperar una captura, mantente fuera del agua. No toques ejemplares ni tentáculos, aunque estén varados o en la línea."),make("div","Desde arena o rocas, usa ropa y calzado. Confirma las restricciones de pesca con la autoridad local. La prohibición de baño por sí sola no indica una veda de corvina."));
 }
 d.append(make("div","La ausencia de un sector en la lista no confirma el levantamiento de la medida."));link(official,"Consultar listado y recomendaciones del MINSAL");
 document.body.append(d);d.showModal();
}
function paint(anchor,local){
 const where=anchor.closest(".coast")||anchor;
 const previous=local?where.nextElementSibling:home.querySelector(".fsHealth");
 if(previous?.classList.contains("fsHealth"))previous.remove();
 const list=feed?[...feed.extra,{title:"Fragata portuguesa",region:"Chile",date:feed.stamp,groups:feed.groups||[],source:"MINSAL · Salud Responde",url:official}].map(item=>({...item,groups:item.groups.filter(g=>!local||matches([g[0],g[1],g[2]||item.region],anchor.textContent))})).filter(i=>i.groups.length):[];
 if(!list.length&&(local||feed))return;
 const b=make("button");b.type="button";b.className="fsHealth";
 b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 1 21h22Z" stroke-linejoin="round"/><path d="M12 9v6m0 2v2"/></svg>';
 const title=[...new Set(list.map(i=>i.title))].join(" · ");
 b.append(make("span",!feed?"Avisos sanitarios sin verificar · Consultar":(local?"Alerta sanitaria local":"Alerta sanitaria · Chile")+" — "+title+" · Ver detalles"),make("span","›"));
 b.onclick=()=>show(list);if(local)where.after(b);else home.append(b);
 if(!local&&location.hash==="#sanitaria"&&!document.querySelector(".fsDetail")){history.replaceState(null,"",location.pathname+location.search);show(list)}
}
const watch=new WeakSet();
function draw(force=false){
 if(home&&force)paint(home,false);
 for(const el of document.querySelectorAll(".tw-location,.coast h2")){
 if(!watch.has(el)){watch.add(el);new MutationObserver(()=>paint(el,true)).observe(el,{childList:true,characterData:true,subtree:true})}
 else if(!force)continue;
 paint(el,true);
 }
}
async function refresh(){
 if(loading||Date.now()-last<60000)return;
 loading=true;
 try{const {data,error}=await Account.client.rpc("fs_coast_feed");if(error||!data)throw Error();feed=data;last=Date.now()}catch{}finally{loading=false;draw(true)}
}
if(section&&!home){
 const back=make("button","‹ Volver al menú");back.type="button";back.className="fsReturn";back.hidden=true;
 const foot=document.querySelector("body>footer");
 if(foot&&foot.querySelector('a[href*="commons.wikimedia.org"]')){
 const credits=make("details");credits.append(make("summary","Créditos de imágenes"),...foot.childNodes);foot.append(credits);
 }
 (foot||section).after(back);
 back.onclick=()=>document.querySelector(".fishingBack")?.click();
 function resize(){back.hidden=section.hidden||!(document.body.classList.contains("weather-open")||section.offsetHeight>innerHeight*.85)}
 new ResizeObserver(resize).observe(section);
 new MutationObserver(()=>{resize();draw()}).observe(section,{childList:true,subtree:true,attributes:true,attributeFilter:["hidden"]});
 window.addEventListener("resize",resize);resize()
}
refresh();setInterval(()=>{if(!document.hidden)refresh()},300000);document.addEventListener("visibilitychange",()=>{if(!document.hidden)refresh()});
})();