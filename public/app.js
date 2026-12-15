
function fishingSheet(sel,sites,filters,sea,gpsAction){
 const d=document.createElement("dialog");d.style.cssText="position:fixed;inset:auto 0 0;margin:0;width:100%;max-width:none;max-height:80dvh;box-sizing:border-box;border:1px solid #7775;border-radius:20px 20px 0 0;padding:18px;background:var(--chrome,var(--paper,Canvas));color:var(--ink,CanvasText);overflow:auto;z-index:99999";
 const title=document.createElement("h2");title.textContent="Mis lugares";
 const close=document.createElement("button");close.type="button";close.textContent="Cerrar";close.onclick=()=>d.close();
 const fav=document.createElement("div"), actions=document.createElement("div"), mapBox=document.createElement("div");actions.style.cssText="display:flex;gap:8px;flex-wrap:wrap";mapBox.style.cssText="height:280px;display:none";
 const label=document.createElement("button");label.type="button";label.style.cssText="width:100%;text-align:left;min-height:44px";sel.style.display="none";sel.parentElement.append(label);
 const remembered=new Set();let mapView;
 const sync=()=>{const s=sites[Number(sel.value)];label.textContent=(sel.value!==""&&s?s[0]:"Elegir lugar")+" ▴";};
 const choose=i=>{sel.value=String(i);if(sel.value==="")return;remembered.add(i);sel.dispatchEvent(new Event("change"));sync();d.close();};
 const showFav=()=>{fav.replaceChildren();if(sel.value!=="")remembered.add(Number(sel.value));for(const i of remembered){if(!sites[i])continue;const b=document.createElement("button");b.type="button";b.style.cssText="display:block;width:100%;text-align:left";b.textContent=sites[i][0]+(sites[i][3]?" · "+sites[i][3]:"");b.onclick=()=>choose(i);fav.append(b);}};
 const button=(name,fn)=>{const b=document.createElement("button");b.type="button";b.textContent=name;b.onclick=fn;actions.append(b);};
 button("GPS",()=>{if(gpsAction){gpsAction();return;}if(!navigator.geolocation)return; navigator.geolocation.getCurrentPosition(({coords})=>{let best=Infinity,idx=0;sites.forEach((s,i)=>{const v=(s[1]-coords.latitude)**2+((s[2]-coords.longitude)*Math.cos(coords.latitude*Math.PI/180))**2;if(v<best){best=v;idx=i;}});choose(idx);},()=>{title.textContent="GPS no disponible";});});
 button("Mapa",()=>{filters.style.display="none";mapBox.style.display="block";if(!window.L){mapBox.textContent="Mapa no disponible. Usa Lista.";return;}if(!mapView){const s=sites[Number(sel.value)]||sites[0];mapView=L.map(mapBox).setView([s[1],s[2]],8);L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{attribution:"© OpenStreetMap"}).addTo(mapView);mapView.on("click",e=>{let best=Infinity,idx=0;sites.forEach((s,i)=>{const v=(s[1]-e.latlng.lat)**2+((s[2]-e.latlng.lng)*Math.cos(e.latlng.lat*Math.PI/180))**2;if(v<best){best=v;idx=i;}});L.popup().setLatLng([sites[idx][1],sites[idx][2]]).setContent((()=>{const b=document.createElement("button");b.textContent="Elegir "+sites[idx][0];b.onclick=()=>choose(idx);return b;})()).openOn(mapView);});}requestAnimationFrame(()=>mapView.invalidateSize());});
 button("Lista",()=>{mapBox.style.display="none";filters.style.display="block";if(filters.tagName==="DETAILS")filters.open=true;});
 d.append(title,close,fav,actions,mapBox,filters);document.body.append(d);
 label.onclick=()=>{showFav();filters.style.display="none";mapBox.style.display="none";d.showModal();};
 sel.addEventListener("change",()=>{sync();if(d.open)d.close();});sync();
 return {sync,open:()=>label.click(),close:()=>d.close(),choose};
}

// Catálogo compartido de lugares, sin asignar regiones no verificadas.
const fishingRegions=["Arica y Parinacota","Tarapacá","Antofagasta","Atacama","Coquimbo","Valparaíso","Metropolitana","O’Higgins","Maule","Ñuble","Biobío","La Araucanía","Los Ríos","Los Lagos","Aysén","Magallanes"];
const fishingFold=t=>String(t||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[’‘]/g,"'");
let fishingCatalogPromise;
function fishingCatalog(sites,sea){
  fishingCatalogPromise ||= fetch("./aguas.json").then(r=>{if(!r.ok)throw Error("catálogo");return r.json()}).catch(()=>[]);
  return fishingCatalogPromise.then(rows=>{
    const known=new Map(sites.filter(s=>s[3]).map(s=>[fishingFold(s[0]),s[3]]));
    const keys=new Set(sites.map(s=>[fishingFold(s[0]),s[1],s[2]].join("|")));
    for(const [n,t,a,b] of rows){
      if(!(sea?["Playa","Desembocadura"]:["Río","Estero","Lago","Laguna"]).includes(t)||!Number.isFinite(a)||!Number.isFinite(b)||b< -80)continue;
      const k=[fishingFold(n),a,b].join("|");if(keys.has(k))continue;keys.add(k);
      sites.push([n,a,b,known.get(fishingFold(n))||"",t]);
    }
    return sites;
  });
}
function fishingPicker(sel,sites,sea){
  const region=document.createElement("select"), search=document.createElement("input"), locality=document.createElement("input"), status=document.createElement("small");
  const wrap=document.createElement("div");wrap.style.cssText="display:grid;gap:6px;width:100%";
  region.setAttribute("aria-label","Región");region.replaceChildren(new Option("Todas las regiones",""),...fishingRegions.map(n=>new Option(n,n)),new Option("Región sin identificar","unknown"));
  search.type="search";search.placeholder="Buscar lugar o sector";search.setAttribute("aria-label","Buscar lugar de pesca");
  locality.type="search";locality.placeholder="Buscar localidad";locality.setAttribute("aria-label","Localidad");
  const field=(name,control)=>{const label=document.createElement("label");label.append(name,control);return label;};
  status.setAttribute("aria-live","polite");wrap.append(field("Región",region),field("Localidad",locality),field("Lugar o sector",search),status);sel.parentElement.before(wrap);
  const fill=()=>{
    const old=sel.value,q=fishingFold(search.value),loc=fishingFold(locality.value),reg=region.value;
    const rows=sites.map((s,i)=>({s,i})).filter(({s})=>(!reg||(reg==="unknown"?!s[3]:fishingFold(s[3])===fishingFold(reg)))&&fishingFold(s[0]+" "+(s[3]||"")+" "+(s[4]||"")).includes(q)&&fishingFold(s[0]+" "+(s[5]||"")).includes(loc)).sort((a,b)=>a.s[0].localeCompare(b.s[0],"es"));
    sel.replaceChildren(new Option("Selecciona un lugar",""),...rows.map(({s,i})=>new Option(s[0]+(s[3]?" · "+s[3]:""),i)));
    if(rows.some(x=>String(x.i)===old))sel.value=old;
    list.replaceChildren(new Option("Selecciona un lugar",""),...rows.map(({s,i})=>new Option(s[0]+(s[3]?" · "+s[3]:""),i)));sheet.sync();
    status.textContent=rows.length+" lugares encontrados";
  };
  region.onchange=search.oninput=locality.oninput=fill;
  for(const s of sites)if(!s[3]&&["Curiñanco","Calfuco","Mehuín","Niebla","Río San Pedro","Lago Ranco"].includes(s[0]))s[3]="Los Ríos";
  const list=document.createElement("select");list.setAttribute("aria-label","Resultados de búsqueda");wrap.append(list);list.onchange=()=>{if(list.value!=="")sheet.choose(Number(list.value));};
  const sheet=fishingSheet(sel,sites,wrap,sea);
  fill();const ready=fishingCatalog(sites,sea).then(fill);
  return {ready,sync:sheet.sync,reset(){region.value=search.value=locality.value="";fill();}};
}
const $ = (id) => document.getElementById(id),
  msg = (s) => ($("status").textContent = s);
let mode = "sea",
  points = [],
  routes = [],
  selected = null,
  map,
  marker,
  layer,
  line,
  watch = null,
  track = [],
  meters = 0;
if (Account.uid) {
  const link = document.createElement("a");
  link.href = "./perfil.html";
  link.textContent = "Mi perfil · Sincronizar registros";
  link.style.color = "inherit";
  document.querySelector("header").append(link);
}
const saved = new Map();
function read(key) {
  try {
    Account.guard();
    key = Account.prefix + key.slice(7);
    const raw = localStorage.getItem(key);
    const data = JSON.parse(raw ?? "[]");
    if (!Array.isArray(data)) throw Error();
    saved.set(key, raw);
    return data;
  } catch {
    msg(
      "No se pudo leer la bitácora. Se bloqueó la escritura para proteger los datos.",
    );
    return [];
  }
}
points = read("flysea-points");
routes = read("flysea-routes");
let flies = read("flysea-flies");
const today = () => {
  let d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
$("date").value = today();
function persist(changes) {
  const written = [];
  try {
    Account.guard();
    if (saved.size !== 3) throw Error();
    const updates = Object.entries(changes).map(([name, list]) => [
      Account.prefix + name,
      JSON.stringify(list),
    ]);
    for (const [key] of updates)
      if (localStorage.getItem(key) !== saved.get(key)) {
        msg("La bitácora cambió en otra pestaña. Recarga antes de guardar.");
        return false;
      }
    for (const [key, value] of updates) {
      localStorage.setItem(key, value);
      written.push(key);
    }
    for (const [key, value] of updates) saved.set(key, value);
    return true;
  } catch {
    try {
      for (const key of written.reverse()) {
        const old = saved.get(key);
        if (old === null) localStorage.removeItem(key);
        else localStorage.setItem(key, old);
      }
    } catch {
      saved.clear();
    }
    msg("No se pudo guardar. Revisa el espacio y los permisos del navegador.");
    return false;
  }
}
function choose(lat, lng) {
  selected = { lat, lng };
  if (map) {
    if (marker) marker.remove();
    marker = L.marker([lat, lng]).addTo(map);
  }
  msg(`${lat.toFixed(6)}, ${lng.toFixed(6)}`);
}
function gpsError(e) {
  msg("GPS no disponible: revisa permisos, conexión segura HTTPS y señal.");
}
function position(p) {
  choose(p.coords.latitude, p.coords.longitude);
  if (map) map.setView([selected.lat, selected.lng], 16);
  msg(
    $("status").textContent +
      " | Precisión: " +
      Math.round(p.coords.accuracy) +
      " m",
  );
}
function geo() {
  if (!navigator.geolocation) {
    msg("GPS no disponible");
    return false;
  }
  return true;
}
$("gps").onclick = () => {
  if (geo())
    navigator.geolocation.getCurrentPosition(position, gpsError, {
      enableHighAccuracy: true,
      timeout: 20000,
    });
};
function dist(a, b) {
  const r = Math.PI / 180,
    x =
      Math.sin(((b.lat - a.lat) * r) / 2) ** 2 +
      Math.cos(a.lat * r) *
        Math.cos(b.lat * r) *
        Math.sin(((b.lng - a.lng) * r) / 2) ** 2;
  return 6371000 * 2 * Math.asin(Math.min(1, Math.sqrt(x)));
}
$("start").onclick = () => {
  if (!geo() || watch !== null) return;
  track = [];
  meters = 0;
  $("distance").textContent = "Recorrido: 0 m";
  if (line) line.remove();
  if (map) line = L.polyline([], { color: "#e58b30" }).addTo(map);
  watch = navigator.geolocation.watchPosition(
    (p) => {
      position(p);
      if (p.coords.accuracy > 50) return;
      let q = { ...selected };
      if (track.length) {
        let d = dist(track.at(-1), q);
        if (d < 5) return;
        meters += d;
      }
      track.push(q);
      if (line) line.addLatLng([q.lat, q.lng]);
      $("distance").textContent =
        "Recorrido: " + Math.round(meters) + " m (estimado)";
    },
    gpsError,
    { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 },
  );
  $("start").disabled = true;
  $("stop").disabled = false;
  $("seaMode").disabled = true;
  $("flyMode").disabled = true;
};
$("stop").onclick = () => {
  if (watch === null) return;
  navigator.geolocation.clearWatch(watch);
  watch = null;
  $("start").disabled = false;
  $("stop").disabled = true;
  $("seaMode").disabled = false;
  $("flyMode").disabled = false;
  if (track.length > 1) {
    routes.push({
      mode,
      date: new Date().toISOString(),
      meters,
      track: [...track],
    });
    if (!persist({ routes })) {
      routes.pop();
      return;
    }
    render();
  } else msg("Recorrido sin suficientes posiciones GPS.");
};
function button(a, t, f) {
  let b = document.createElement("button");
  b.type = "button";
  b.textContent = t;
  b.onclick = f;
  a.append(b);
}
function text(a, s) {
  let d = document.createElement("div");
  d.textContent = s;
  a.append(d);
}
async function share(p) {
  let s = `FLYSEA: ${p.name}\n${p.lat}, ${p.lng}\nhttps://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lng}#map=16/${p.lat}/${p.lng}`;
  try {
    if (navigator.share) await navigator.share({ text: s });
    else if (navigator.clipboard) {
      await navigator.clipboard.writeText(s);
      msg("Coordenadas copiadas");
    } else prompt("Copia las coordenadas", s);
  } catch (e) {
    msg("No se completó el envío");
  }
}
function render() {
  $("places").replaceChildren();
  $("routes").replaceChildren();
  if (layer) layer.clearLayers();
  points.forEach((p, i) => {
    if (pointMode(p) !== mode) return;
    let a = document.createElement("article");
    text(a, `${p.name} · ${p.type} · ${p.date || ""}`);
    text(
      a,
      [
        p.time,
        p.region,
        p.commune,
        p.sector,
        p.site,
        p.scientific,
        p.weight ? p.weight + " kg" : "",
        p.law && "Ficha original · normativa histórica",
        p.water,
        p.species,
        p.tech,
        p.bait,
        p.length ? p.length + " cm" : "",
        p.outcome,
        p.notes,
      ]
        .filter(Boolean)
        .join(" · "),
    );
    let f = flies.find((f) => f.id === p.flyId);
    if (f) {
      text(a, "Mosca: " + f.name);
      photo(a, f.photo);
    }
    text(a, `${p.lat.toFixed(6)}, ${p.lng.toFixed(6)}`);
    if (layer) {
      let m = L.circleMarker([p.lat, p.lng], {
        radius: 7,
        color: "#126c61",
        fillOpacity: 0.8,
      }).addTo(layer);
      let n = document.createElement("span");
      n.textContent = p.name;
      m.bindPopup(n);
    }
    button(a, "Ver mapa", () => {
      document.dispatchEvent(new Event("openmap"));
      choose(p.lat, p.lng);
      if (map) map.setView([p.lat, p.lng], 16);
    });
    if(p.species && p.chile){
      const legal=document.createElement("details");
      legal.innerHTML="<summary>Normativa para la fecha de la captura</summary>";
      legal.ontoggle=()=>{
        if(legal.open && legal.children.length===1)Capture.showRules(legal,{...p,mode:pointMode(p)});
      };
      a.append(legal);
    }
    if (p.photoId) {
      const preview = new Image();
      preview.className="thumb";
      preview.alt="Abrir ficha de "+(p.species||p.name);
      preview.loading="lazy";
      const opener=document.createElement("button");
      opener.hidden=true;
      opener.append(preview);
      a.prepend(opener);
      Capture.store(p.photoId).then(item=>{
        if(!item||!a.isConnected)return;
        const url=URL.createObjectURL(item.card);
        preview.onload=preview.onerror=()=>URL.revokeObjectURL(url);
        preview.src=url;
        opener.hidden=false;
      }).catch(()=>{});
      button(a, "Ver fotografía y ficha", async (e) => {
        e.currentTarget.hidden = true;
        opener.remove();
        await Capture.mediaUI(a, p);
      });
      const detail=a.lastElementChild;
      opener.onclick=()=>detail.click();
    }
    button(
      a,
      p.photoId ? "Compartir coordenadas exactas" : "Compartir punto",
      () => {
        if (
          !p.photoId ||
          confirm("¿Compartir las coordenadas exactas de esta captura?")
        )
          share(p);
      },
    );
    button(a, "Eliminar", () => {
      if (confirm("¿Eliminar registro?")) {
        const next = points.filter((_, j) => j !== i);
        if (persist({ points: next })) {
          if (p.photoId && !next.some((x) => x.photoId === p.photoId))
            Capture.store(p.photoId, null).catch(() =>
              msg("No se pudo borrar la foto local."),
            );
          points = next;
          render();
        }
      }
    });
    $("places").append(a);
  });
  routes.forEach((r, i) => {
    if (r.mode && r.mode !== mode) return;
    let a = document.createElement("article");
    text(
      a,
      `${new Date(r.date).toLocaleString("es-CL")} · ${Math.round(r.meters)} m${r.mode ? "" : " · Sin modalidad anterior"}`,
    );
    button(a, "Ver recorrido", () => {
      if (!map || watch !== null) return;
      document.dispatchEvent(new Event("openmap"));
      if (line) line.remove();
      line = L.polyline(
        r.track.map((p) => [p.lat, p.lng]),
        { color: "#e58b30" },
      ).addTo(map);
      map.fitBounds(line.getBounds());
    });
    button(a, "Eliminar", () => {
      if (confirm("¿Eliminar recorrido?")) {
        const next = routes.filter((_, j) => j !== i);
        if (persist({ routes: next })) {
          routes = next;
          render();
        }
      }
    });
    $("routes").append(a);
  });
}
$("backup").onclick = async () => {
  let photos = [];
  try {
    for (const point of points.filter((p) => p.photoId)) {
      const pair = await Capture.store(point.photoId);
      if (!pair) {
        msg("Respaldo incompleto: falta una fotografía en el dispositivo.");
        continue;
      }
      const encode = (file) =>
        new Promise((resolve, reject) => {
          const r = new FileReader();
          r.onload = () => resolve(r.result);
          r.onerror = reject;
          r.readAsDataURL(file);
        });
      photos.push({
        id: point.photoId,
        original: await encode(pair.original),
        card: await encode(pair.card),
        name: pair.original.name,
      });
    }
  } catch {
    msg("No se pudieron respaldar las fotografías.");
    return;
  }
  let u = URL.createObjectURL(
    new Blob([JSON.stringify({ points, routes, flies, photos }, null, 2)], {
      type: "application/json",
    }),
  );
  let a = document.createElement("a");
  a.href = u;
  a.download = "flysea-respaldo.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(u), 1000);
};
const valid = (p) =>
  p &&
  Number.isFinite(p.lat) &&
  Math.abs(p.lat) <= 90 &&
  Number.isFinite(p.lng) &&
  Math.abs(p.lng) <= 180;
$("import").onchange = async (e) => {
  try {
    let d = JSON.parse(await e.target.files[0].text());
    if (
      !Array.isArray(d.points) ||
      !Array.isArray(d.routes) ||
      !d.points.every((p) => valid(p) && typeof p.name === "string") ||
      !d.routes.every(
        (r) =>
          Array.isArray(r.track) &&
          r.track.length > 1 &&
          r.track.every(valid) &&
          Number.isFinite(r.meters),
      )
    )
      throw Error();
    if (
      d.flies !== undefined &&
      (!Array.isArray(d.flies) || !d.flies.every(validFly))
    )
      throw Error();
    let merged = [
      ...flies,
      ...(d.flies || []).filter((f) => !flies.some((x) => x.id === f.id)),
    ];
    function merge(existing, incoming) {
      const seen = new Set(existing.map((item) => JSON.stringify(item)));
      return existing.concat(
        incoming.filter((item) => {
          const key = JSON.stringify(item);
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        }),
      );
    }
    const next = {
      points: merge(points, d.points),
      routes: merge(routes, d.routes),
      flies: merged,
    };
    if (d.photos !== undefined && !Array.isArray(d.photos)) throw Error();
    const added = [];
    try {
      for (const photo of d.photos || []) {
        if (
          typeof photo.id !== "string" ||
          !d.points.some((p) => p.photoId === photo.id)
        )
          throw Error();
        if (await Capture.store(photo.id)) continue;
        const decode = (data, name) => {
          const match =
            /^data:(image\/(?:jpeg|png|webp|heic|heif|avif));base64,([A-Za-z0-9+/=]+)$/i.exec(
              data,
            );
          if (!match) throw Error();
          return new File(
            [Uint8Array.from(atob(match[2]), (v) => v.charCodeAt(0))],
            name,
            { type: match[1] },
          );
        };
        const original = decode(photo.original, photo.name || "original");
        const jpg = decode(photo.card, "ficha.jpg");
        if (jpg.type !== "image/jpeg") throw Error();
        await Capture.store(photo.id, { original, card: jpg });
        added.push(photo.id);
      }
      if (!persist(next)) throw Error();
    } catch (e) {
      for (const id of added) await Capture.store(id, null);
      throw e;
    }
    ({ points, routes, flies } = next);
    renderFlies();
    render();
    msg("Respaldo importado");
  } catch (e) {
    msg("Archivo de respaldo inválido");
  } finally {
    $("import").value = "";
  }
};
let flyPhoto = "",
  flyLoc = null,
  photoTime = null,
  photoJob = 0;
const fs = (s) => ($("flyStatus").textContent = s);
function validFly(f) {
  return (
    f &&
    typeof f.id === "string" &&
    typeof f.name === "string" &&
    (!f.loc || valid(f.loc)) &&
    typeof f.photo === "string" &&
    /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(f.photo)
  );
}
function photo(a, src) {
  if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(src || "")) return;
  let im = document.createElement("img");
  im.src = src;
  im.alt = "Mosca utilizada";
  im.loading = "lazy";
  im.style.cssText =
    "display:block;max-width:100%;max-height:180px;border-radius:8px;margin:8px 0";
  a.append(im);
}
function renderFlies() {
  let sel = $("flySelect"),
    old = sel.value;
  sel.replaceChildren(new Option("Sin mosca registrada", ""));
  $("flies").replaceChildren();
  flies.forEach((f) => {
    sel.add(new Option(f.name, f.id));
    let a = document.createElement("article");
    text(a, f.name + " · " + f.type);
    photo(a, f.photo);
    text(a, [f.hook, f.materials, f.notes].filter(Boolean).join(" · "));
    text(a, new Date(f.date).toLocaleString("es-CL"));
    if (valid(f.loc))
      text(a, "GPS: " + f.loc.lat.toFixed(6) + ", " + f.loc.lng.toFixed(6));
    $("flies").append(a);
  });
  sel.value = flies.some((f) => f.id === old) ? old : "";
}
$("flyCamera").onchange = async (e) => {
  let job = ++photoJob;
  flyPhoto = "";
  flyLoc = null;
  $("flyPreview").hidden = true;
  let file = e.target.files[0];
  if (!file) return;
  $("flySave").disabled = true;
  let url = URL.createObjectURL(file);
  try {
    let im = new Image();
    im.src = url;
    await im.decode();
    let c = document.createElement("canvas"),
      scale = Math.min(1, 900 / Math.max(im.width, im.height));
    c.width = Math.max(1, Math.round(im.width * scale));
    c.height = Math.max(1, Math.round(im.height * scale));
    c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
    if (job !== photoJob) return;
    flyPhoto = c.toDataURL("image/jpeg", 0.72);
    photoTime = new Date().toISOString();
    $("flyPreview").src = flyPhoto;
    $("flyPreview").hidden = false;
    fs("Foto preparada. Puedes añadir GPS.");
  } catch (e) {
    if (job === photoJob) fs("No se pudo leer la foto. Intenta otra vez.");
  } finally {
    URL.revokeObjectURL(url);
    if (job === photoJob) $("flySave").disabled = false;
  }
};
$("flyGPS").onclick = () => {
  if (!navigator.geolocation) return fs("GPS no disponible");
  let job = photoJob;
  fs("Buscando ubicación…");
  navigator.geolocation.getCurrentPosition(
    (p) => {
      if (job !== photoJob) return;
      flyLoc = { lat: p.coords.latitude, lng: p.coords.longitude };
      fs("GPS añadido");
    },
    () => fs("No se pudo obtener GPS"),
    { enableHighAccuracy: true, timeout: 20000 },
  );
};
$("flyForm").onsubmit = (e) => {
  e.preventDefault();
  if (!flyPhoto) return fs("Fotografía primero la mosca");
  let f = {
    id: crypto.randomUUID
      ? crypto.randomUUID()
      : Date.now() + "-" + Math.random(),
    name: $("flyName").value.trim(),
    type: $("flyType").value,
    hook: $("flyHook").value,
    materials: $("flyMaterials").value,
    notes: $("flyNotes").value,
    photo: flyPhoto,
    date: photoTime,
    loc: flyLoc,
  };
  if (!f.name) return fs("Ingresa un nombre");
  if (!persist({ flies: [...flies, f] })) {
    return fs("Almacenamiento lleno o no disponible. Exporta un respaldo.");
  }
  flies.push(f);
  renderFlies();
  $("flySelect").value = f.id;
  $("flyForm").reset();
  $("flyPreview").hidden = true;
  flyPhoto = "";
  flyLoc = null;
  photoJob++;
  fs("Mosca guardada y seleccionada para tu próximo registro.");
};
const marine = [
  "Corvina",
  "Róbalo",
  "Lenguado",
  "Pejerrey de mar",
  "Jurel",
  "Sierra",
  "Cabrilla",
  "Congrio",
  "Merluza", "Merluza común", "Lenguado de ojo chico", "Lenguado de ojo grande",
  "Acha", "Baunco", "Bonito", "Cojinoba del norte", "Peje gallo", "Pejeperro",
  "Bilagay", "Rollizo", "Lorna", "Salmón chinook", "Sargo", "Tollo común",
  "Vidriola", "Vieja negra",
  "Lisa",
  "Otra especie",
];
const fresh = [
  "Trucha arcoíris",
  "Trucha fario",
  "Trucha fontinalis",
  "Salmón chinook",
  "Salmón coho",
  "Salmón atlántico",
  "Pejerrey de agua dulce", "Pejerrey argentino", "Pejerrey chileno", "Percatrucha", "Puye",
  ...Capture.nativeNames,
  "Otra especie",
];
function catalog() {
  let a = $("water").value;
  let list =
    mode === "sea" && a !== "Estuario"
      ? marine
      : a === "Estuario"
        ? [...new Set([...marine, ...fresh])]
        : fresh;
  $("speciesList").replaceChildren(
    ...list.map((x) => {
      let o = document.createElement("option");
      o.value = x;
      return o;
    }),
  );
}
function regCatalog() {
  let a = $("regWater").value;
  let list =
    a === "Mar"
      ? marine
      : a === "Agua dulce"
        ? fresh
        : [...new Set([...marine, ...fresh])];
  $("regSpecies").replaceChildren(new Option("Selecciona una especie",""),...list.map((x) => new Option(x, x)));
  regResult();
}
let regPosition=null, regNearest=null, regSearch=null, regRows=[];
fishingCatalogPromise ||= fetch("./aguas.json").then(r=>r.json()).catch(()=>[]);
fishingCatalogPromise.then(rows=>{regRows=rows;if(document.getElementById("regSector"))regPlaces();});
function regPlaces(){
 const water=$("regWater").value, region=$("regRegion").value, previous=$("regSector").value;
   const sites = water === 'Mar' || water === 'Estuario'
    ? [
        ["Corral", -39.89, -73.43, "Los Ríos"],
        ["San Vicente", -36.73, -73.15, "Biobío"],
        ["Tocopilla", -22.09, -70.2, "Antofagasta"],
        ["Mejillones", -23.1, -70.45, "Antofagasta"],
        ["Chañaral", -26.35, -70.63, "Atacama"],
        ["Huasco", -28.47, -71.22, "Atacama"],
        ["Los Vilos", -31.91, -71.51, "Coquimbo"],
        ["Quintero", -32.78, -71.53, "Valparaíso"],
        ["Constitución", -35.33, -72.42, "Maule"],
        ["Buchupureo", -36.13, -72.8, "Ñuble"],
        ["Pichilemu", -34.38, -72.01, "O’Higgins"],
        ["Chacao", -41.83, -73.53, "Los Lagos"],
        ["Castro", -42.48, -73.76, "Los Lagos"],
        ["Quellón", -43.12, -73.61, "Los Lagos"],
        ["Chaitén", -42.92, -72.71, "Los Lagos"],
        ["Puerto Chacabuco", -45.46, -72.82, "Aysén"],
        ["Puerto Natales", -51.73, -72.51, "Magallanes"],
        ["Puerto Williams", -54.93, -67.61, "Magallanes"],
        ["Curiñanco", -39.7, -73.41],
        ["Calfuco", -39.78, -73.4],
        ["Mehuín", -39.43, -73.22],
        ["Niebla", -39.87, -73.4],
        ["Puerto Saavedra", -38.79, -73.4, "La Araucanía"],
        ["Queule", -39.38, -73.22, "La Araucanía"],
        ["Bahía Mansa", -40.58, -73.74, "Los Lagos"],
        ["Ancud", -41.87, -73.83, "Los Lagos"],
        ["Puerto Montt", -41.48, -72.95, "Los Lagos"],
        ["Talcahuano", -36.71, -73.11, "Biobío"],
        ["Valparaíso", -33.03, -71.63, "Valparaíso"],
        ["San Antonio", -33.58, -71.62, "Valparaíso"],
        ["Coquimbo", -29.95, -71.34, "Coquimbo"],
        ["Caldera", -27.07, -70.83, "Atacama"],
        ["Antofagasta", -23.65, -70.4, "Antofagasta"],
        ["Iquique", -20.21, -70.15, "Tarapacá"],
        ["Arica", -18.47, -70.32, "Arica y Parinacota"],
        ["Punta Arenas", -53.16, -70.91, "Magallanes"],
      ]
    : [
        ["Lago Maihue", -40.25, -72.35, "Los Ríos"],
["Lago Maihue · Los Llolles",-40.25,-72.35,"Los Ríos"],
["Río Fuy · Puerto Fuy",-39.87,-71.89,"Los Ríos"],
["Río Enco · Choshuenco",-39.84,-72.13,"Los Ríos"],
["Río Llancahue",-39.55,-71.95,"Los Ríos"],
["Lago Calafquén · Coñaripe",-39.57,-72,"Los Ríos"],
["Lago Pellaifa",-39.59,-71.99,"Los Ríos"],
["Lago Ranco · Futrono",-40.13,-72.4,"Los Ríos"],
["Lago Ranco · Llifén",-40.19,-72.26,"Los Ríos"],
["Río Bueno · salida del Ranco",-40.32,-72.5,"Los Ríos"],
["Río Cruces · Loncoche",-39.37,-72.63,"La Araucanía"],
["Río Calle-Calle · Antilhue",-39.8,-72.86,"Los Ríos"],
["Río Pilmaiquén",-40.67,-72.6,"Los Lagos"],
["Río Rahue · Osorno",-40.57,-73.15,"Los Lagos"],
["Lago Todos los Santos · Petrohué",-41.14,-72.4,"Los Lagos"],
["Río Maullín · Llanquihue",-41.26,-73,"Los Lagos"],
["Río Puelo · sector bajo",-41.65,-72.3,"Los Lagos"],
["Lago Yelcho",-43.3,-72.2,"Los Lagos"],
["Río Palena · La Junta",-43.97,-72.4,"Aysén"],
["Río Cisnes",-44.73,-72,"Aysén"],
["Río Baker · Puerto Bertrand",-47.06,-72.8,"Aysén"],
["Lago General Carrera · Puerto Río Tranquilo",-46.62,-72.67,"Aysén"],
["Río Ñirehuao",-45.25,-71.75,"Aysén"],
["Río Cautín · Curacautín",-38.44,-71.88,"La Araucanía"],
["Río Allipén",-39.02,-72.32,"La Araucanía"],
["Lago Colico",-39.09,-72.05,"La Araucanía"],
        ["Río Calcurrupe", -40.22, -72.36, "Los Ríos"],
        ["Lago Riñihue", -39.85, -72.35, "Los Ríos"],
        ["Lago Panguipulli", -39.72, -72.20, "Los Ríos"],
        ["Lago Neltume", -39.81, -71.94, "Los Ríos"],
        ["Lago Pirihueico", -40.00, -71.72, "Los Ríos"],
        ["Lago Puyehue", -40.68, -72.42, "Los Lagos"],
        ["Lago Rupanco", -40.83, -72.45, "Los Lagos"],
        ["Río Petrohué", -41.18, -72.43, "Los Lagos"],
        ["Lago Llanquihue", -41.13, -72.80, "Los Lagos"],
        ["Río Futaleufú", -43.20, -71.85, "Los Lagos"],
        ["Lago Villarrica", -39.27, -72.12, "La Araucanía"],
        ["Río Trancura", -39.36, -71.87, "La Araucanía"],
        ["Río Simpson", -45.60, -72.20, "Aysén"],
        ["Lago Maihue · sector Los Llolles",-40.25,-72.35,"Los Ríos"],
        ["Lago Ranco · sector Futrono",-40.13,-72.4,"Los Ríos"],
        ["Lago Ranco · sector Llifén",-40.2,-72.26,"Los Ríos"],
        ["Río Bueno · sector Puerto Nuevo",-40.32,-72.48,"Los Ríos"],
        ["Río Fuy · sector Puerto Fuy",-39.87,-71.89,"Los Ríos"],
        ["Río Enco · sector Choshuenco",-39.84,-72.1,"Los Ríos"],
        ["Río Calle-Calle · sector Antilhue",-39.8,-72.97,"Los Ríos"],
        ["Río Cruces · sector Loncoche",-39.37,-72.63,"La Araucanía"],
        ["Lago Panguipulli · sector Choshuenco",-39.84,-72.1,"Los Ríos"],
        ["Lago Calafquén · sector Lican Ray",-39.49,-72.16,"La Araucanía"],
        ["Lago Pellaifa",-39.55,-71.99,"Los Ríos"],
        ["Lago Pullinque",-39.59,-72.15,"Los Ríos"],
        ["Lago Huishue",-40.37,-72.05,"Los Ríos"],
        ["Río Pilmaiquén",-40.57,-72.62,"Los Lagos"],
        ["Río Rahue · sector Osorno",-40.57,-73.15,"Los Lagos"],
        ["Río Maullín · sector Llanquihue",-41.26,-73.01,"Los Lagos"],
        ["Río Puelo · sector Puelo",-41.65,-72.3,"Los Lagos"],
        ["Río Petrohué · sector Ensenada",-41.2,-72.53,"Los Lagos"],
        ["Lago Todos los Santos · sector Petrohué",-41.14,-72.4,"Los Lagos"],
        ["Lago Yelcho",-43.22,-72.4,"Los Lagos"],
        ["Río Palena",-43.62,-71.81,"Los Lagos"],
        ["Río Ñirehuao",-45.25,-71.75,"Aysén"],
        ["Río Baker · sector Puerto Bertrand",-47.06,-72.8,"Aysén"],
        ["Lago General Carrera · sector Puerto Río Tranquilo",-46.63,-72.67,"Aysén"],
        ["Río Cochrane",-47.25,-72.57,"Aysén"],
        ["Río Cisnes",-44.73,-72.65,"Aysén"],
        ["Río Toltén · sector Pitrufquén",-38.98,-72.64,"La Araucanía"],
        ["Río Allipén",-38.98,-72.35,"La Araucanía"],
        ["Lago Caburgua",-39.15,-71.8,"La Araucanía"],
        ["Río San Pedro", -39.83, -72.55],
        ["Lago Ranco", -40.25, -72.4],
      ];
 const local=new Set(["Curiñanco","Calfuco","Mehuín","Niebla"]);
 const extra={"Los Ríos":{"Mar":["Los Molinos","San Ignacio","Pilolcura","Chaihuín","Huiro","Colún","Mississippi","Pichicuyín","Bonifacio"],"Agua dulce":["Lago Panguipulli","Lago Neltume","Lago Pirihueico","Lago Pullinque","Lago Huishue","Lago Gris","Lago Ranco","Río San Pedro","Río Leufucade","Río Cruces","Río Futa","Río Collileufu","Río Iñaque","Río Quinchilca","Río Nilahue","Río Caunahue","Río Huahum"],"Estuario":["Estuario río Valdivia","Desembocadura río Chaihuín","Desembocadura río Lingue","Desembocadura río Colún"]},"Los Lagos":{"Mar":["Maullín","Carelmapu","Pucatrihue","Tril Tril","Estaquilla","Caleta Cóndor","Cucao","Dalcahue","Chonchi","Calbuco"],"Agua dulce":["Lago Llanquihue","Lago Puyehue","Lago Rupanco","Lago Chapo","Lago Tagua Tagua","Río Petrohué","Río Pescado","Río Chamiza","Río Futaleufú","Río Yelcho"],"Estuario":["Estuario de Reloncaví","Desembocadura río Maullín"]},"La Araucanía":{"Mar":["Moncul","Budi","Nehuentúe","Toltén"],"Agua dulce":["Lago Villarrica","Lago Caburgua","Lago Huilipilún","Lago Icalma","Lago Galletué","Río Toltén","Río Trancura","Río Liucura"],"Estuario":["Desembocadura río Imperial","Desembocadura río Toltén"]},"Aysén":{"Agua dulce":["Río Simpson","Río Mañihuales","Río Aysén","Río Cochrane","Lago Cochrane","Lago Elizalde","Lago Atravesado"],"Mar":["Puerto Cisnes","Melinka","Puerto Aguirre"],"Estuario":["Fiordo Aysén"]}};
 const names=sites.filter(s=>region&&(s[3]||(local.has(s[0])?"Los Ríos":""))===region).map(s=>s[0]);
 if(water==="Estuario")names.length=0;
 names.push(...(extra[region]?.[water]||[]));
 if(water==="Agua dulce"){
   const covered={"Los Ríos":["Río Coñaripe","Río Llanquihue"],"Aysén":["Río Paloma"],"La Araucanía":["Río Imperial","Río Toltén"],Magallanes:["Laguna Parrillar","Lago Fagnano"],"Los Lagos":["Lago Llanquihue","Lago Rupanco","Lago Puyehue"]};
   names.push(...(covered[region]||[]));
 }
 const distance=s=>{const rad=Math.PI/180,lat=regPosition.latitude*rad,dlat=(s[1]-regPosition.latitude)*rad,dlon=(s[2]-regPosition.longitude)*rad;return 6371*2*Math.asin(Math.sqrt(Math.min(1,Math.sin(dlat/2)**2+Math.cos(lat)*Math.cos(s[1]*rad)*Math.sin(dlon/2)**2)));};
 const ranked=regPosition?sites.filter(s=>names.includes(s[0])&&Number.isFinite(s[1])&&Number.isFinite(s[2])).sort((a,b)=>distance(a)-distance(b)):[];
 regNearest=ranked[0]?.[0]||null;
 const q=fishingFold(regSearch?.value);
 if(!region){names.push(...sites.map(s=>s[0]));names.push(...regRows.filter(r=>water==="Mar"?r[1]==="Playa":water==="Estuario"?r[1]==="Desembocadura":["Río","Estero","Lago","Laguna"].includes(r[1])).map(r=>r[0]));}
 const ordered=Array.from(new Set(names)).filter(n=>fishingFold(n).includes(q)).sort((a,b)=>a.localeCompare(b,"es"));
 if(regNearest&&ordered.includes(regNearest)){ordered.splice(ordered.indexOf(regNearest),1);ordered.unshift(regNearest);}
 $("regSector").replaceChildren(new Option("Selecciona un sector",""),...ordered.map(n=>new Option(n===regNearest?n+" · Más cercano ("+Math.round(distance(ranked[0]))+" km en línea recta)":n,n)),new Option("Otro sector (no catalogado)","__other"));
 $("regSector").value=names.includes(previous)?previous:"";
}
function regResult(){
 const a=$("regResult");a.replaceChildren();
 const heading=document.createElement("h3");heading.textContent=$("regSpecies").value||"Selecciona una especie";a.append(heading);
 text(a,[$("regRegion").value,$("regSector").value==="__other"?"Otro sector (no catalogado)":$("regSector").value||"Selecciona un sector",$("regDate").value].filter(Boolean).join(" · "));
 const env=$("regWater").value,site=$("regSector").value;
 const water=env==="Agua dulce" ? /^(Río|Lago|Laguna|Estero) /.exec(site)?.[1]||env : env;
 Capture.showRules(a,{chile:true,mode:env==="Mar"?"sea":"fly",water,site,
   region:$("regRegion").value,date:$("regDate").value,species:$("regSpecies").value});
}
const regions=["Arica y Parinacota","Tarapacá","Antofagasta","Atacama","Coquimbo","Valparaíso","Metropolitana","O’Higgins","Maule","Ñuble","Biobío","La Araucanía","Los Ríos","Los Lagos","Aysén","Magallanes"];
for(const id of ["regRegion","regSector"]){const old=$(id),select=document.createElement("select");select.id=id;old.replaceWith(select);}
$("regRegion").replaceChildren(new Option("Todas las regiones",""),...regions.map(n=>new Option(n,n)));
$("regDate").value=today();
$("water").onchange=catalog;
$("regWater").onchange=()=>{regPlaces();regCatalog();};
regSearch=document.createElement("input");regSearch.type="search";regSearch.placeholder="Buscar sector de pesca";regSearch.setAttribute("aria-label","Buscar sector");$("regSector").parentElement.before(regSearch);regSearch.oninput=()=>regPlaces();
$("regRegion").onchange=()=>{regPlaces();regResult();};
for(const id of ["regSpecies","regSector","regDate"])$(id).onchange=regResult;
regPlaces();
if(navigator.geolocation)navigator.geolocation.getCurrentPosition(({coords})=>{regPosition=coords;regPlaces();regResult();},()=>{}, {timeout:7000,maximumAge:300000});
function pointMode(p) {
  return p.mode || (String(p.water || "").startsWith("Mar") ? "sea" : "fly");
}
function setMode(next) {
  if (watch !== null) return;
  mode = next;
  document.body.dataset.mode = mode;
  let sea = mode === "sea";
  $("seaMode").setAttribute("aria-pressed", String(sea));
  $("flyMode").setAttribute("aria-pressed", String(!sea));
  $("modeTitle").textContent = sea ? "Pesca de mar" : "Pesca con mosca";
  $("flyPanel").hidden = sea;
  $("flySelect").parentElement.hidden = sea;
  $("bait").parentElement.firstChild.textContent = sea
    ? "Señuelo o carnada"
    : "Mosca o patrón (texto)";
  $("water").replaceChildren(
    ...(sea
      ? ["Mar - costa", "Mar - embarcación", "Estuario"]
      : ["Río", "Lago", "Laguna", "Estuario"]
    ).map((x) => new Option(x)),
  );
  $("tech").replaceChildren(
    ...(sea
      ? ["Surfcasting", "Spinning", "Pesca de fondo", "Trolling", "Otra"]
      : ["Pesca con mosca"]
    ).map((x) => new Option(x)),
  );
  $("regWater").replaceChildren(
    ...(sea ? ["Mar", "Estuario"] : ["Agua dulce", "Estuario"]).map(
      (x) => new Option(x),
    ),
  );
  $("species").value = "";
  $("bait").value = "";
  $("regSector").value = "";
  catalog();
  regPlaces();
  regCatalog();
  let a = $("conditions");
  a.replaceChildren();
  text(
    a,
    sea
      ? "Mareas, oleaje, viento costero: consulta externa; sin datos en vivo integrados."
      : "Caudales, niveles, viento y temperatura del agua: consulta externa; sin datos en vivo integrados.",
  );
  for (let [label, url] of sea
    ? [
        ["Mareas y condiciones marítimas — SHOA", "https://www.shoa.cl/"],
        ["Avisos marítimos — DIRECTEMAR", "https://www.directemar.cl/"],
      ]
    : [["Caudales y niveles — DGA", "https://dga.mop.gob.cl/"]]) {
    let l = document.createElement("a");
    l.href = url;
    l.textContent = label;
    l.target = "_blank";
    l.rel = "noopener";
    a.append(l);
  }
  render();
}
$("seaMode").onclick = () => setMode("sea");
$("flyMode").onclick = () => setMode("fly");
catalog();
regCatalog();
renderFlies();
if (window.L) {
  map = L.map("map").setView([-40.07, -72.87], 9);
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: "© OpenStreetMap contributors",
  }).addTo(map);
  layer = L.layerGroup().addTo(map);
  map.on("click", (e) => choose(e.latlng.lat, e.latlng.lng));
} else msg("Mapa no disponible: requiere internet.");
setMode(document.body.dataset.page === "sea" ? "sea" : "fly");
let fishURL;
for (const id of ["fishCamera", "fishGallery"]) {
  $(id).onchange = () => {
    const f = $(id).files[0];
    if (!f) return;
    if (fishURL) URL.revokeObjectURL(fishURL);
    fishURL = URL.createObjectURL(f);
    $("fishPreview").src = fishURL;
    $("fishPreview").hidden = false;
    $("fishManual").value = "";
    $("fishStatus").textContent =
      "Fotografía cargada. Confirma la especie manualmente o consulta el servicio externo. No se ha enviado la foto.";
  };
}
$("fishApply").onclick = () => {
  const v = $("fishManual").value.trim();
  if (!v) {
    $("fishStatus").textContent = "Indica primero la especie confirmada.";
    return;
  }
  $("species").value = v;
  $("regWater").value=$("water").value==="Estuario"?"Estuario":mode==="sea"?"Mar":"Agua dulce";
  $("regDate").value=$("date").value;
  $("regRegion").value="";
  regPlaces();regCatalog();
  const sel = $("regSpecies");
  if (!Array.from(sel.options).some((o) => o.value === v))
    sel.add(new Option(v, v));
  sel.value = v;
  regResult();
  document.dispatchEvent(new Event("regulations"));
  $("regResult").scrollIntoView({ behavior: "smooth" });
};
if ("serviceWorker" in navigator && location.protocol === "https:") {
  navigator.serviceWorker
    .register("./sw.js", { updateViaCache: "none" })
    .then((reg) => {
      const check = () => reg.update().catch(() => {});
      check();
      window.addEventListener("online", check);
      document.addEventListener("visibilitychange", () => {
        if (!document.hidden) check();
      });
    })
    .catch(console.warn);
}
let installEvent;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  installEvent = e;
});
const ib = document.getElementById("installApp"),
  ih = document.getElementById("installHelp");
if (matchMedia("(display-mode: standalone)").matches || navigator.standalone)
  ib.hidden = true;
ib.onclick = async () => {
  if (installEvent) {
    await installEvent.prompt();
    installEvent = null;
  } else {
    ih.hidden = false;
    ih.textContent = /iPhone|iPad|iPod/.test(navigator.userAgent)
      ? "En Safari, toca Compartir y Añadir a pantalla de inicio."
      : "En Chrome, abre el menú y selecciona Instalar aplicación o Añadir a pantalla de inicio.";
  }
};
window.addEventListener("appinstalled", () => (ib.hidden = true));

(() => {
  const section = document.querySelector("section"),
    map = document.getElementById("map"),
    header = document.querySelector("header");
  const mapGroup = { name: "Mapa y GPS", nodes: [map] };
  const groups = [mapGroup];
  let current = mapGroup;
  header.after($("status"));
  $("status").hidden = true;
  const names = {
    "Registrar captura": "Registrar lugar o captura",
    "Condiciones de pesca": "Condiciones de pesca",
    "Identificador de especies": "Identificar especies",
    "Temporadas y vedas de Chile": "Temporadas y vedas",
    "Mis registros": "Mis registros",
    "Mis recorridos": "Mis recorridos",
  };
  for (const el of Array.from(section.children)) {
    if (el.id === "flyPanel") {
      current = { name: "Mi caja de moscas", nodes: [el], fly: true };
      groups.push(current);
      continue;
    }
    if (el.tagName === "H2") {
      current = { name: names[el.textContent] || el.textContent, nodes: [] };
      groups.push(current);
    }
    if (el.id === "backup") {
      current = { name: "Respaldo e importación", nodes: [] };
      groups.push(current);
    }
    current.nodes.push(el);
  }
function menuIcon(label){
 const paths=[[/actividad|pique|especies/i,'<path d="M3 12c5-7 12-7 16 0l3-4v8l-3-4c-4 7-11 7-16 0Z"/><circle cx="8" cy="11" r=".6"/>'],[/mapa|lugares|ubicaci/i,'<path d="M12 22s7-7 7-13a7 7 0 0 0-14 0c0 6 7 13 7 13Z"/><circle cx="12" cy="9" r="2.5"/>'],[/registrar captura/i,'<rect x="3" y="6" width="18" height="15" rx="3"/><path d="M8 6l2-3h4l2 3"/><circle cx="12" cy="13" r="4"/>'],[/condiciones/i,'<path d="M3 16h16a3 3 0 0 0 0-6 6 6 0 0 0-11-2 4 4 0 0 0-5 8Z"/><path d="M7 19l-1 2m6-2-1 2m6-2-1 2"/>'],[/vedas/i,'<rect x="4" y="5" width="16" height="16" rx="2"/><path d="M8 3v4m8-4v4M4 10h16m-11 5 2 2 4-4"/>'],[/moscas|señuelos/i,'<path d="M4 4l13 9v4a5 5 0 0 1-10 0v-2l3 2M4 9l13 4M8 4v6"/><circle cx="19" cy="12" r="2"/>'],[/recorridos/i,'<circle cx="5" cy="5" r="2"/><circle cx="19" cy="19" r="2"/><path d="M7 5h8a4 4 0 0 1 0 8H9a3 3 0 0 0 0 6h8"/>'],[/respaldo/i,'<path d="M5 16v5h14v-5M12 3v13m-5-5 5 5 5-5"/>'],[/costa|ríos|lagos|lagunas|afluentes|desembocaduras/i,'<path d="M2 9q5-6 10 0t10 0M2 15q5-6 10 0t10 0M2 21q5-6 10 0t10 0"/>']];
 const p=paths.find(([re])=>re.test(label))?.[1]||'<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6m-6 4h6m-6 4h4"/>';
 return '<svg aria-hidden="true" width="42" height="42" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" style="flex:none">'+p+'</svg>';
 }
   const places = document.createElement("div");
  places.innerHTML = "<h2>Lugares de pesca</h2><p>Explora por ambiente.</p>";
  for (const [label, q, img] of document.body.dataset.page === "sea"
    ? [
        ["Costa y mar", "costa Región de Los Ríos Chile", 0],
        [
          "Desembocaduras al mar",
          "desembocadura río océano Región de Los Ríos Chile",
          3,
        ],
      ]
    : [
        ["Ríos", "ríos Región de Los Ríos Chile", 1],
        ["Lagos", "lagos Región de Los Ríos Chile", 2],
        ["Lagunas", "lagunas Región de Los Ríos Chile", 6],
        ["Afluentes y esteros", "esteros Región de Los Ríos Chile", 4],
      ]) {
    const a = document.createElement("a");
    a.textContent = label;
    a.href =
      "https://www.openstreetmap.org/search?query=" + encodeURIComponent(q);
    a.target = "_blank";
    a.rel = "noopener";
    a.style.cssText = "display:flex;align-items:center;gap:16px;padding:18px;margin:12px 0;border-radius:12px;background:"+(document.body.dataset.page==="sea"?"#163e58":"#43553e")+";color:white;font-weight:bold;text-decoration:none";a.insertAdjacentHTML("afterbegin",menuIcon(label));
    places.append(a);
  }
  section.append(places);
  groups.splice(1, 0, { name: "Lugares de pesca", nodes: [places] });
  const sea = document.body.dataset.page === "sea";
  const envSelect = Array.from(document.querySelectorAll("select")).find(
    (e) =>
      /ambiente|environment|habitat/i.test(e.id + " " + e.name) ||
      /ambiente/i.test(e.previousElementSibling?.textContent || "") ||
      /ambiente/i.test(e.closest("label")?.textContent || ""),
  );
  if (envSelect) {
    const previous = envSelect.value;
    envSelect.replaceChildren();
    for (const label of sea
      ? [
          "Costa",
          "Mar abierto",
          "Playa",
          "Rocas y acantilados",
          "Desembocadura al mar",
          "Estuario",
          "Bahía",
        ]
      : [
          "Río",
          "Lago",
          "Laguna",
          "Afluente",
          "Estero",
          "Arroyo",
          "Desembocadura en lago o río",
          "Manantial",
        ])
      envSelect.add(new Option(label, label));
    if (Array.from(envSelect.options).some((o) => o.value === previous))
      envSelect.value = previous;
    envSelect.dispatchEvent(new Event("change"));
  }

  const oldConditions = groups.filter((g) =>
    /condiciones|pron.stico|mareas/i.test(g.name),
  );
  for (const g of oldConditions) {
    for (const node of g.nodes) node?.remove();
    groups.splice(groups.indexOf(g), 1);
  }
  const toolsList = sea
    ? ["Condiciones de pesca", "Horas de mayor pique", "Colores y señuelos"]
    : ["Condiciones de pesca", "Horas de mayor pique", "Colores y moscas"];
  const sites = sea
    ? [
        ["Corral", -39.89, -73.43, "Los Ríos"],
        ["San Vicente", -36.73, -73.15, "Biobío"],
        ["Tocopilla", -22.09, -70.2, "Antofagasta"],
        ["Mejillones", -23.1, -70.45, "Antofagasta"],
        ["Chañaral", -26.35, -70.63, "Atacama"],
        ["Huasco", -28.47, -71.22, "Atacama"],
        ["Los Vilos", -31.91, -71.51, "Coquimbo"],
        ["Quintero", -32.78, -71.53, "Valparaíso"],
        ["Constitución", -35.33, -72.42, "Maule"],
        ["Buchupureo", -36.13, -72.8, "Ñuble"],
        ["Pichilemu", -34.38, -72.01, "O’Higgins"],
        ["Chacao", -41.83, -73.53, "Los Lagos"],
        ["Castro", -42.48, -73.76, "Los Lagos"],
        ["Quellón", -43.12, -73.61, "Los Lagos"],
        ["Chaitén", -42.92, -72.71, "Los Lagos"],
        ["Puerto Chacabuco", -45.46, -72.82, "Aysén"],
        ["Puerto Natales", -51.73, -72.51, "Magallanes"],
        ["Puerto Williams", -54.93, -67.61, "Magallanes"],
        ["Curiñanco", -39.7, -73.41],
        ["Calfuco", -39.78, -73.4],
        ["Mehuín", -39.43, -73.22],
        ["Niebla", -39.87, -73.4],
        ["Puerto Saavedra", -38.79, -73.4, "La Araucanía"],
        ["Queule", -39.38, -73.22, "La Araucanía"],
        ["Bahía Mansa", -40.58, -73.74, "Los Lagos"],
        ["Ancud", -41.87, -73.83, "Los Lagos"],
        ["Puerto Montt", -41.48, -72.95, "Los Lagos"],
        ["Talcahuano", -36.71, -73.11, "Biobío"],
        ["Valparaíso", -33.03, -71.63, "Valparaíso"],
        ["San Antonio", -33.58, -71.62, "Valparaíso"],
        ["Coquimbo", -29.95, -71.34, "Coquimbo"],
        ["Caldera", -27.07, -70.83, "Atacama"],
        ["Antofagasta", -23.65, -70.4, "Antofagasta"],
        ["Iquique", -20.21, -70.15, "Tarapacá"],
        ["Arica", -18.47, -70.32, "Arica y Parinacota"],
        ["Punta Arenas", -53.16, -70.91, "Magallanes"],
      ]
    : [
        ["Lago Maihue", -40.25, -72.35, "Los Ríos"],
["Lago Maihue · Los Llolles",-40.25,-72.35,"Los Ríos"],
["Río Fuy · Puerto Fuy",-39.87,-71.89,"Los Ríos"],
["Río Enco · Choshuenco",-39.84,-72.13,"Los Ríos"],
["Río Llancahue",-39.55,-71.95,"Los Ríos"],
["Lago Calafquén · Coñaripe",-39.57,-72,"Los Ríos"],
["Lago Pellaifa",-39.59,-71.99,"Los Ríos"],
["Lago Ranco · Futrono",-40.13,-72.4,"Los Ríos"],
["Lago Ranco · Llifén",-40.19,-72.26,"Los Ríos"],
["Río Bueno · salida del Ranco",-40.32,-72.5,"Los Ríos"],
["Río Cruces · Loncoche",-39.37,-72.63,"La Araucanía"],
["Río Calle-Calle · Antilhue",-39.8,-72.86,"Los Ríos"],
["Río Pilmaiquén",-40.67,-72.6,"Los Lagos"],
["Río Rahue · Osorno",-40.57,-73.15,"Los Lagos"],
["Lago Todos los Santos · Petrohué",-41.14,-72.4,"Los Lagos"],
["Río Maullín · Llanquihue",-41.26,-73,"Los Lagos"],
["Río Puelo · sector bajo",-41.65,-72.3,"Los Lagos"],
["Lago Yelcho",-43.3,-72.2,"Los Lagos"],
["Río Palena · La Junta",-43.97,-72.4,"Aysén"],
["Río Cisnes",-44.73,-72,"Aysén"],
["Río Baker · Puerto Bertrand",-47.06,-72.8,"Aysén"],
["Lago General Carrera · Puerto Río Tranquilo",-46.62,-72.67,"Aysén"],
["Río Ñirehuao",-45.25,-71.75,"Aysén"],
["Río Cautín · Curacautín",-38.44,-71.88,"La Araucanía"],
["Río Allipén",-39.02,-72.32,"La Araucanía"],
["Lago Colico",-39.09,-72.05,"La Araucanía"],
        ["Río Calcurrupe", -40.22, -72.36, "Los Ríos"],
        ["Lago Riñihue", -39.85, -72.35, "Los Ríos"],
        ["Lago Panguipulli", -39.72, -72.20, "Los Ríos"],
        ["Lago Neltume", -39.81, -71.94, "Los Ríos"],
        ["Lago Pirihueico", -40.00, -71.72, "Los Ríos"],
        ["Lago Puyehue", -40.68, -72.42, "Los Lagos"],
        ["Lago Rupanco", -40.83, -72.45, "Los Lagos"],
        ["Río Petrohué", -41.18, -72.43, "Los Lagos"],
        ["Lago Llanquihue", -41.13, -72.80, "Los Lagos"],
        ["Río Futaleufú", -43.20, -71.85, "Los Lagos"],
        ["Lago Villarrica", -39.27, -72.12, "La Araucanía"],
        ["Río Trancura", -39.36, -71.87, "La Araucanía"],
        ["Río Simpson", -45.60, -72.20, "Aysén"],
        ["Lago Maihue · sector Los Llolles",-40.25,-72.35,"Los Ríos"],
        ["Lago Ranco · sector Futrono",-40.13,-72.4,"Los Ríos"],
        ["Lago Ranco · sector Llifén",-40.2,-72.26,"Los Ríos"],
        ["Río Bueno · sector Puerto Nuevo",-40.32,-72.48,"Los Ríos"],
        ["Río Fuy · sector Puerto Fuy",-39.87,-71.89,"Los Ríos"],
        ["Río Enco · sector Choshuenco",-39.84,-72.1,"Los Ríos"],
        ["Río Calle-Calle · sector Antilhue",-39.8,-72.97,"Los Ríos"],
        ["Río Cruces · sector Loncoche",-39.37,-72.63,"La Araucanía"],
        ["Lago Panguipulli · sector Choshuenco",-39.84,-72.1,"Los Ríos"],
        ["Lago Calafquén · sector Lican Ray",-39.49,-72.16,"La Araucanía"],
        ["Lago Pellaifa",-39.55,-71.99,"Los Ríos"],
        ["Lago Pullinque",-39.59,-72.15,"Los Ríos"],
        ["Lago Huishue",-40.37,-72.05,"Los Ríos"],
        ["Río Pilmaiquén",-40.57,-72.62,"Los Lagos"],
        ["Río Rahue · sector Osorno",-40.57,-73.15,"Los Lagos"],
        ["Río Maullín · sector Llanquihue",-41.26,-73.01,"Los Lagos"],
        ["Río Puelo · sector Puelo",-41.65,-72.3,"Los Lagos"],
        ["Río Petrohué · sector Ensenada",-41.2,-72.53,"Los Lagos"],
        ["Lago Todos los Santos · sector Petrohué",-41.14,-72.4,"Los Lagos"],
        ["Lago Yelcho",-43.22,-72.4,"Los Lagos"],
        ["Río Palena",-43.62,-71.81,"Los Lagos"],
        ["Río Ñirehuao",-45.25,-71.75,"Aysén"],
        ["Río Baker · sector Puerto Bertrand",-47.06,-72.8,"Aysén"],
        ["Lago General Carrera · sector Puerto Río Tranquilo",-46.63,-72.67,"Aysén"],
        ["Río Cochrane",-47.25,-72.57,"Aysén"],
        ["Río Cisnes",-44.73,-72.65,"Aysén"],
        ["Río Toltén · sector Pitrufquén",-38.98,-72.64,"La Araucanía"],
        ["Río Allipén",-38.98,-72.35,"La Araucanía"],
        ["Lago Caburgua",-39.15,-71.8,"La Araucanía"],
        ["Río San Pedro", -39.83, -72.55],
        ["Lago Ranco", -40.25, -72.4],
      ];
  for (const name of toolsList) {
    const el = document.createElement("div");
    section.append(el);
    const local = name === "Condiciones de pesca";
    if (sea && local) {
      groups.unshift({ name, nodes: [el], open: marinePanel(el, sites) });
      continue;
    }
    let located = false;
    const group = {
      name,
      nodes: [el],
      open: () => {
        if (!local || located) {
          render();
          return;
        }
        located = true;
        out.textContent = "Buscando sector cercano…";
        if (!navigator.geolocation) {
          render();
          return;
        }
        const gpsRequest=request;
        picker.ready.then(()=>navigator.geolocation.getCurrentPosition(
          (p) => {
            if (request!==gpsRequest) return;
            const a = p.coords.latitude,
              b = p.coords.longitude;
            let best = Infinity;
            sites.forEach((s, i) => {
              const d =
                (s[1] - a) ** 2 +
                ((s[2] - b) * Math.cos((a * Math.PI) / 180)) ** 2;
              if (d < best) {
                best = d;
                sel.value = i;
              }
            });
            picker.sync();render();
          },
          () => {
            if (request!==gpsRequest) return;
            render();
            status.textContent +=
              " · GPS no disponible. Puedes cambiar el sector.";
          },
          { timeout: 8000 },
        ));
      },
    };
    if (local) groups.unshift(group);
    else groups.push(group);
    el.innerHTML =
      "<h2>" +
      name +
      '</h2><label>Sector <select></select></label><label> Fecha <input type="date"></label><div class="result" aria-live="polite"></div>';
    const sel = el.querySelector("select"),
      date = el.querySelector("input"),
      out = el.querySelector(".result");
    el.classList.add("forecast");
    const filters = document.createElement("div");
    filters.className = "filters";
    filters.append(...el.querySelectorAll("label"));
    el.append(filters);
    const status = document.createElement("p");
    el.insertBefore(status, out);
    const warning=document.createElement("div");
    el.insertBefore(warning,out);
    sites.forEach((s, i) => sel.add(new Option(s[0], i)));
    if(local&&!sea){
      const heading=document.createElement("div");heading.className="coast";
      heading.innerHTML='<div><small>CONDICIONES DE PESCA</small><h2></h2><span>Agua dulce · ubicación referencial, no indica acceso autorizado</span></div><button type="button">GPS</button>';
      el.querySelector("h2").replaceWith(heading);
      heading.querySelector("button").onclick=()=>{picker.reset();located=false;group.open()};

    }
    const picker=fishingPicker(sel,sites,sea);
    date.value = new Intl.DateTimeFormat("sv-SE", {
      timeZone: "America/Santiago",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
    date.min = date.value;
    const max = new Date(date.value);
    max.setUTCDate(max.getUTCDate() + 6);
    date.max = max.toISOString().slice(0, 10);
    let request = 0;
    async function render() {
      const id = ++request;
      if(sel.selectedIndex<0||sel.value===""){out.textContent="No se encontraron lugares. Cambia la búsqueda.";return;}
      const [, lat, lon] = sites[+sel.value];
      if(local&&!sea)el.querySelector(".coast h2").textContent=sites[+sel.value][0];
      const day = date.value;
      if (day && date.validity.valid)
        try {
          Account.query({
            name,
            site: sites[+sel.value][0],
            forecast: day,
            date: new Date().toISOString(),
            mode: sea ? "sea" : "fly",
          });
        } catch {}
      status.textContent =
        "Sector: " +
        sites[+sel.value][0] +
        (sea ? " · " + (sites[+sel.value][3] || "Los Ríos") : "");
      warning.textContent="Sin avisos verificados. Consulta fuentes oficiales antes de salir.";
      out.textContent = "Consultando datos…";
      try {
        if (!day || !date.validity.valid) {
          out.textContent =
            "Elige una fecha dentro de los próximos siete días.";
          return;
        }
        const url =
          "https://api.open-meteo.com/v1/forecast?latitude=" +
          lat +
          "&longitude=" +
          lon +
          "&hourly=temperature_2m,cloud_cover,wind_speed_10m,surface_pressure,rain,snowfall,weather_code&daily=sunrise,sunset&timezone=America%2FSantiago&forecast_days=7";
        const r = await fetch(url,{signal:typeof AbortSignal.timeout==='function'?AbortSignal.timeout(12000):undefined});
        if (!r.ok) throw Error();
        const w = await r.json();
        if (id !== request) return;
        const d = w.daily.time.indexOf(day);
        if (d < 0) throw Error();
        const rise = +w.daily.sunrise[d].slice(11, 13),
          set = +w.daily.sunset[d].slice(11, 13);
        const hours = w.hourly.time
          .map((t, i) => (t.startsWith(day) ? i : -1))
          .filter((i) => i >= 0);
        warning.replaceChildren();
        window.showRisk?.(warning,hours.map(i=>Object.fromEntries(Object.entries(w.hourly).map(([k,v])=>[k,v[i]]))));
        const sun = [w.daily.sunrise[d], w.daily.sunset[d]].map(
          (t) => +t.slice(11, 13) * 60 + Number(t.slice(14, 16)),
        );
        const draw = (values, key, title, unit) =>
          forecastChart(
            out.querySelector(".curve"),
            hours.map((i, j) => ({
              time: w.hourly.time[i].slice(11),
              [key]: values[j],
            })),
            key,
            title,
            unit,
            day,
            sun,
          );
        if (name === "Condiciones de pesca") {
          out.innerHTML =
            '<div class="plots"></div><div class="curve"></div>' +
            "<small>Temperatura del aire a 2 m. Caudal y temperatura del agua sin datos verificados.</small>" +
            '<div class="hours"><table><caption>Agua dulce · hora local</caption><thead><tr><th>Hora</th><th>Viento<br>km/h</th><th>Aire<br>°C</th><th>Nubes<br>%</th><th>Presión<br>hPa</th></tr></thead><tbody>' +
            hours
              .map(
                (i) =>
                  '<tr><th scope="row">' +
                  w.hourly.time[i].slice(11) +
                  "</th>" +
                  [
                    "wind_speed_10m",
                    "temperature_2m",
                    "cloud_cover",
                    "surface_pressure",
                  ]
                    .map((k) => "<td>" + (w.hourly[k]?.[i] ?? "—") + "</td>")
                    .join("") +
                  "</tr>",
              )
              .join("") +
            "</tbody></table></div>";
          for (const [key, title, unit] of [
            ["wind_speed_10m", "Viento", "km/h"],
            ["surface_pressure", "Presión", "hPa"],
            ["temperature_2m", "Aire", "°C"],
          ]) {
            const button = document.createElement("button");
            button.textContent = title;
            button.onclick = () => {
              out
                .querySelectorAll(".plots button")
                .forEach((b) =>
                  b.setAttribute("aria-pressed", String(b === button)),
                );
              draw(
                hours.map((i) => w.hourly[key]?.[i]),
                key,
                title,
                unit,
              );
            };
            out.querySelector(".plots").append(button);
          }
          out.querySelector(".plots button").click();
          return;
        }
        if (name.startsWith("Horas")) {
          const scores = hours.map((i) => {
            if (!Number.isFinite(w.hourly.wind_speed_10m[i])) return null;
            const h = +w.hourly.time[i].slice(11, 13);
            const dawn = rise + Number(w.daily.sunrise[d].slice(14, 16)) / 60;
            const dusk = set + Number(w.daily.sunset[d].slice(14, 16)) / 60;
            return Math.max(
              10,
              Math.round(
                90 -
                  18 * Math.min(Math.abs(h - dawn), Math.abs(h - dusk)) -
                  Math.max(0, w.hourly.wind_speed_10m[i] - 15),
              ),
            );
          });
          out.innerHTML =
            "<p>Índice orientativo basado en amanecer, atardecer y viento. No es una probabilidad de captura ni incorpora caudal o mareas.</p>" +
            '<div class="curve"></div>' +
            "<p>Horas favorables: " +
            hours
              .filter((i, k) => scores[k] >= 70)
              .map((i) => w.hourly.time[i].slice(11))
              .join(", ") +
            "</p>";
          draw(scores, "score", "Pique estimado", "/100");
          return;
        }
        out.innerHTML =
          "<p>Consejos orientativos según luz y nubosidad. Ajustar a profundidad y claridad del agua.</p>" +
          hours
            .map((i) => {
              const h = +w.hourly.time[i].slice(11, 13),
                dark = h < rise || h >= set,
                low =
                  dark ||
                  Math.abs(h - rise) < 2 ||
                  Math.abs(h - set) < 2 ||
                  w.hourly.cloud_cover[i] > 75;
              const tip = sea
                ? dark
                  ? "Chispa oscura o fosforescente"
                  : low
                    ? "Chispa brillante o fluorescente"
                    : "Chispa opaca, azul o plateado natural"
                : dark
                  ? "Streamer negro, silueta marcada"
                  : low
                    ? "Streamer oliva oscuro o blanco"
                    : "Puye oliva, café o gris natural; poco brillo";
              return (
                "<p><strong>" +
                w.hourly.time[i].slice(11) +
                "</strong> · " +
                tip +
                "</p>"
              );
            })
            .join("");
      } catch (e) {
        if (id !== request) return;
        out.textContent = 'No se pudo consultar el pronóstico de este sector.';const retry=document.createElement('button');retry.textContent='Reintentar';retry.onclick=render;out.append(retry);
      }
    }
    sel.onchange = date.onchange = render;
    const btn = document.createElement("button");
    btn.textContent = "Consultar";
    btn.onclick = render;
    filters.append(btn);
  }

  const activity = document.createElement("div");
  section.append(activity);
  groups.splice(1, 0, {
    name: "Actividad de los peces",
    nodes: [activity],
    open: actividad(activity, sites, sea),
  });
  const menu = document.createElement("nav");
  menu.style.cssText =
    "display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;padding:18px;max-width:850px;margin:auto";
  const back = document.createElement("button");
  back.textContent = "Volver al menú";
  back.hidden = true;
  header.append(back);
  document.addEventListener("openmap", () => show(mapGroup));
  function show(g) {
    const marineOpen =
      g?.nodes.some((n) => n.matches(".marine,.forecast")) || false;
    document.body.classList.toggle("marine-open", marineOpen);
    const capture = !!g?.nodes.includes($("entry"));
    $("status").hidden = g !== mapGroup;
    $("status").style.display = g === mapGroup ? "" : "none";
    const activityOpen=g?.nodes.includes(activity)||false;
    document.body.classList.toggle("activity-open",activityOpen);
    const panel=$("panel");
    if(panel){if(!panel._originalParent){panel._originalParent=panel.parentNode;panel._originalNext=panel.nextSibling;}if(activityOpen){activity.append(panel);}else if(panel._originalNext?.parentNode===panel._originalParent){panel._originalParent.insertBefore(panel,panel._originalNext);}else panel._originalParent.append(panel);}
    if(activityOpen)back.textContent="‹ Menú";else back.textContent="Volver al menú";
    document.body.classList.toggle("catch-open", capture);
    if (capture) document.dispatchEvent(new Event("capture-open"));
    for (const item of groups)
      for (const el of item.nodes) el.hidden = item !== g;
    menu.style.display = g ? "none" : "grid";
    back.hidden = !g;
    section.hidden = !g;
    window.scrollTo(0, 0);
    if (g?.open) g.open();
    if (g === mapGroup && window.L && typeof map !== "undefined") {
      setTimeout(() => window.dispatchEvent(new Event("resize")), 100);
    }
  }
  for (const g of groups) {
    if (g.fly && sea) continue;
    const b = document.createElement("button");
    b.textContent = g.nodes.includes($("entry")) ? "Registrar captura" : g.name;
    b.style.cssText = "min-height:110px;margin:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;background:"+(sea?"#163e58":"#43553e")+";color:white;border-radius:14px;border:1px solid #ffffff25;text-shadow:none";b.insertAdjacentHTML("afterbegin",menuIcon(b.textContent));
    b.onclick = () => show(g);
    menu.append(b);
  }
  entryNavigation();
  Capture.init();
  function entryNavigation() {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = "Elegir ubicación en el mapa";
    b.onclick = () => show(mapGroup);
    $("entry").prepend(b);
    const go = document.createElement("button");
    go.textContent = "Registrar lugar o captura";
    go.onclick = () => show(groups.find((g) => g.nodes.includes($("entry"))));
    $("distance").after(go);
    mapGroup.nodes.push(go);
  }
  document.addEventListener("regulations", () =>
    show(groups.find((g) => g.name === "Temporadas y vedas")),
  );
  header.after(menu);
  back.onclick = () => show(null);
  show(null);
})();
