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
const saved = new Map();
function read(key) {
  try {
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
    if (saved.size !== 3) throw Error();
    const updates = Object.entries(changes).map(([name, list]) => [
      "flysea-" + name,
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
$("entry").onsubmit = (e) => {
  e.preventDefault();
  if (!selected) return msg("Selecciona primero una ubicación");
  points.push({
    ...selected,
    mode,
    name: $("name").value.trim(),
    type: $("type").value,
    date: $("date").value,
    species: $("species").value,
    water: $("water").value,
    bait: $("bait").value,
    length: $("length").value,
    outcome: $("outcome").value,
    tech: $("tech").value,
    notes: $("notes").value,
    flyId: mode === "fly" ? $("flySelect").value : "",
  });
  if (!persist({ points })) {
    points.pop();
    return;
  }
  msg("Registro guardado");
  render();
  $("name").value = "";
  $("notes").value = "";
};
function button(a, t, f) {
  let b = document.createElement("button");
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
    button(a, "Compartir punto", () => share(p));
    button(a, "Eliminar", () => {
      if (confirm("¿Eliminar registro?")) {
        const next = points.filter((_, j) => j !== i);
        if (persist({ points: next })) {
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
$("backup").onclick = () => {
  let u = URL.createObjectURL(
    new Blob([JSON.stringify({ points, routes, flies }, null, 2)], {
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
        incoming.filter((item) => !seen.has(JSON.stringify(item))),
      );
    }
    const next = {
      points: merge(points, d.points),
      routes: merge(routes, d.routes),
      flies: merged,
    };
    if (!persist(next)) return;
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
  "Merluza",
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
  "Pejerrey de agua dulce",
  "Otra especie",
];
function catalog() {
  let a = $("water").value;
  let list = mode === "sea" && a !== "Estuario"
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
  $("regSpecies").replaceChildren(...list.map((x) => new Option(x, x)));
  regResult();
}
function regResult() {
  let a = $("regResult");
  a.replaceChildren();
  text(
    a,
    $("regSpecies").value +
      " · " +
      $("regRegion").value +
      " · " +
      ($("regSector").value || "Sector no indicado") +
      " · " +
      $("regDate").value,
  );
  text(a, "Estado: normativa no verificada para esta fecha y sector.");
  for (let x of [
    "Inicio de temporada",
    "Término de temporada",
    "Veda",
    "Talla mínima",
    "Límite de captura",
    "Restricciones territoriales",
    "Devolución obligatoria",
    "Aparejos autorizados",
    "Licencia requerida",
  ])
    text(a, x + ": pendiente de verificación oficial");
  text(
    a,
    "No utilizar esta ficha como autorización de pesca. Consulta la normativa oficial antes de salir.",
  );
}
$("regDate").value = today();
$("water").onchange = catalog;
$("regWater").onchange = regCatalog;
for (let id of ["regSpecies", "regRegion", "regSector", "regDate"])
  $(id).onchange = regResult;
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
    "Guardar lugar o captura": "Registrar lugar o captura",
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
    a.style.cssText =
      "display:block;padding:24px;margin:12px 0;border-radius:12px;background:linear-gradient(#102a3677,#102a36dd),url(./land-" +
      img +
      ".jpg) center/cover;color:white;font-weight:bold";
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

  const chart = (values, kind) => {
    const good = values.filter(Number.isFinite);
    if (!good.length) return "<p>Sin datos disponibles</p>";
    const lo = kind === "activity" ? 0 : Math.floor(Math.min(...good) * 2) / 2,
      hi = kind === "activity" ? 100 : Math.ceil(Math.max(...good) * 2) / 2;
    const x = (i) => 36 + (i * 286) / Math.max(1, values.length - 1),
      y = (v) => 150 - (112 * (v - lo)) / (hi - lo || 1);
    let svg =
      '<svg role="img" aria-label="' +
      kind +
      '" viewBox="0 0 340 185" width="100%" style="background:#102a36;border-radius:14px;color:#d9edf4"><defs><linearGradient id="water" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#48b9ef" stop-opacity=".5"/><stop offset="100%" stop-color="#48b9ef" stop-opacity=".03"/></linearGradient></defs>';
    for (let k = 0; k <= 4; k++) {
      const v = lo + ((hi - lo) * k) / 4;
      svg +=
        '<line x1="36" x2="322" y1="' +
        y(v) +
        '" y2="' +
        y(v) +
        '" stroke="#7396a8" stroke-opacity=".35" stroke-dasharray="3 4"/><text x="3" y="' +
        (y(v) + 3) +
        '" fill="currentColor" font-size="9">' +
        v.toFixed(kind === "activity" ? 0 : 1) +
        "</text>";
    }
    if (kind === "activity") {
      values.forEach((v, i) => {
        svg +=
          '<rect x="' +
          (x(i) - 4) +
          '" y="' +
          y(v) +
          '" width="8" height="' +
          (150 - y(v)) +
          '" rx="2" fill="' +
          (v >= 70 ? "#42b68c" : v >= 40 ? "#d8a23a" : "#748d9b") +
          '"/>';
      });
    } else {
      const pts = values.map((v, i) => [x(i), y(v)]);
      let d = "M" + pts[0].join(",");
      for (let i = 1; i < pts.length; i++) {
        const mid = (pts[i - 1][0] + pts[i][0]) / 2;
        d +=
          " C" +
          mid +
          "," +
          pts[i - 1][1] +
          " " +
          mid +
          "," +
          pts[i][1] +
          " " +
          pts[i].join(",");
      }
      svg +=
        '<path d="' +
        d +
        ' L322,150 L36,150 Z" fill="url(#water)"/><path d="' +
        d +
        '" fill="none" stroke="#48b9ef" stroke-width="2.5"/>';
      values.forEach((v, i) => {
        if (
          i > 0 &&
          i < values.length - 1 &&
          ((v > values[i - 1] && v >= values[i + 1]) ||
            (v < values[i - 1] && v <= values[i + 1]))
        ) {
          svg +=
            '<circle cx="' +
            x(i) +
            '" cy="' +
            y(v) +
            '" r="3" fill="#fff"/><text x="' +
            x(i) +
            '" y="' +
            (y(v) - 8) +
            '" text-anchor="middle" fill="currentColor" font-size="9">' +
            v.toFixed(2) +
            " m</text>";
        }
      });
    }
    for (const h of [0, 6, 12, 18, 23])
      svg +=
        '<text x="' +
        x((h * (values.length - 1)) / 23) +
        '" y="171" text-anchor="middle" font-size="9" fill="currentColor">' +
        String(h).padStart(2, "0") +
        ":00</text>";
    return svg + "</svg>";
  };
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
        ["Corral", -39.89, -73.43],
        ["Curiñanco", -39.7, -73.41],
        ["Calfuco", -39.78, -73.4],
        ["Mehuín", -39.43, -73.22],
        ["Niebla", -39.87, -73.4],
        ["Puerto Saavedra", -38.79, -73.4, "La Araucanía"],
        ["Queule", -39.38, -73.22, "La Araucanía"],
        ["Bahía Mansa", -40.58, -73.74, "Los Lagos"],
        ["Ancud", -41.87, -73.83, "Los Lagos"],
        ["Puerto Montt", -42.38, -72.95, "Los Lagos"],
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
        ["Lago Maihue", -40.25, -72.35],
        ["Río San Pedro", -39.83, -72.55],
        ["Lago Ranco", -40.25, -72.4],
      ];
  for (const name of toolsList) {
    const el = document.createElement("div");
    section.append(el);
    const local = name === "Condiciones de pesca";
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
        navigator.geolocation.getCurrentPosition(
          (p) => {
            if (request) return;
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
            render();
          },
          () => {
            if (request) return;
            render();
            status.textContent +=
              " · GPS no disponible. Puedes cambiar el sector.";
          },
          { timeout: 8000 },
        );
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
    const status = document.createElement("p");
    el.insertBefore(status, out);
    sites.forEach((s, i) => sel.add(new Option(s[0], i)));
    date.value = new Intl.DateTimeFormat("en-CA", {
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
      const [, lat, lon] = sites[+sel.value];
      const day = date.value;
      status.textContent =
        "Sector: " +
        sites[+sel.value][0] +
        (sea ? " · " + (sites[+sel.value][3] || "Los Ríos") : "");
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
          "&hourly=cloud_cover,wind_speed_10m,surface_pressure&daily=sunrise,sunset&timezone=America%2FSantiago&forecast_days=7";
        const r = await fetch(url);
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
        if (name === "Condiciones de pesca" && sea) {
          const m = await fetch(
            "https://marine-api.open-meteo.com/v1/marine?latitude=" +
              lat +
              "&longitude=" +
              lon +
              "&hourly=wave_height,wave_period,sea_surface_temperature,sea_level_height_msl&timezone=America%2FSantiago&forecast_days=7",
          );
          if (!m.ok) throw Error();
          const j = await m.json();
          if (id !== request) return;
          const a = j.hourly.time
              .map((t, i) => (t.startsWith(day) ? i : -1))
              .filter((i) => i >= 0),
            vals = a.map((i) => j.hourly.sea_level_height_msl?.[i]);
          out.innerHTML =
            "<p>Modelo marino Open-Meteo. Nivel respecto al nivel medio del mar; no equivale a tabla oficial de mareas SHOA.</p>";
          if (vals.every(Number.isFinite) && vals.length > 1) {
            const lo = Math.min(...vals),
              hi = Math.max(...vals),
              pts = vals
                .map(
                  (v, i) =>
                    20 +
                    (i * 280) / (vals.length - 1) +
                    "," +
                    (130 - (100 * (v - lo)) / (hi - lo || 1)),
                )
                .join(" ");
            out.innerHTML +=
              chart(vals, "tide") +
              "<p>Máximo horario: " +
              hi.toFixed(2) +
              " m · " +
              (a[vals.indexOf(hi)] % 24) +
              " h. Mínimo: " +
              lo.toFixed(2) +
              " m · " +
              (a[vals.indexOf(lo)] % 24) +
              " h.</p>";
          } else out.innerHTML += "<p>Sin datos de nivel disponibles.</p>";
          out.innerHTML +=
            "<h3>Pronóstico horario</h3>" +
            a
              .map(
                (i) =>
                  "<p>" +
                  j.hourly.time[i].slice(11) +
                  " · Olas " +
                  (j.hourly.wave_height[i] ?? "—") +
                  " m · Período " +
                  (j.hourly.wave_period[i] ?? "—") +
                  " s · Agua " +
                  (j.hourly.sea_surface_temperature[i] ?? "—") +
                  " °C</p>",
              )
              .join("");
          return;
        }
        if (name === "Condiciones de pesca") {
          out.innerHTML =
            "<h3>Pronóstico de agua dulce</h3><p>Amanecer " +
            w.daily.sunrise[d].slice(11) +
            " · Atardecer " +
            w.daily.sunset[d].slice(11) +
            "</p><p>Viento (km/h)</p>" +
            chart(
              hours.map((i) => w.hourly.wind_speed_10m[i]),
              "wind",
            ) +
            "<p>Caudal y temperatura del agua: sin datos verificados.</p>" +
            hours
              .map(
                (i) =>
                  "<p>" +
                  w.hourly.time[i].slice(11) +
                  " · Viento " +
                  w.hourly.wind_speed_10m[i] +
                  " km/h · Nubosidad " +
                  w.hourly.cloud_cover[i] +
                  "% · Presión " +
                  w.hourly.surface_pressure[i] +
                  " hPa</p>",
              )
              .join("");
          return;
        }
        if (name.startsWith("Horas")) {
          const scores = hours.map((i) => {
            const h = +w.hourly.time[i].slice(11, 13);
            return Math.max(
              10,
              Math.round(
                90 -
                  18 * Math.min(Math.abs(h - rise), Math.abs(h - set)) -
                  Math.max(0, w.hourly.wind_speed_10m[i] - 15),
              ),
            );
          });
          out.innerHTML =
            "<p>Índice orientativo basado en amanecer, atardecer y viento. No es una probabilidad de captura ni incorpora caudal o mareas.</p>" +
            chart(scores, "activity") +
            "<p>Horas favorables: " +
            hours
              .filter((i, k) => scores[k] >= 70)
              .map((i) => w.hourly.time[i].slice(11))
              .join(", ") +
            "</p>";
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
        out.textContent =
          "Datos no disponibles. Intenta nuevamente con conexión a internet.";
      }
    }
    sel.onchange = date.onchange = render;
    const btn = document.createElement("button");
    btn.textContent = "Consultar";
    btn.onclick = render;
    el.insertBefore(btn, out);
  }

  const menu = document.createElement("nav");
  menu.style.cssText =
    "display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;padding:18px;max-width:850px;margin:auto";
  const back = document.createElement("button");
  back.textContent = "Volver al menú";
  back.hidden = true;
  header.append(back);
  document.addEventListener("openmap", () => show(mapGroup));
  function show(g) {
    $("status").hidden = !g;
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
    b.textContent = g.name;
    b.style.cssText =
      "min-height:110px;margin:0;background:linear-gradient(#102a3644,#102a36ee),url(./land-" +
      (groups.indexOf(g) % 8) +
      ".jpg) center/cover #254d60;color:white;text-shadow:0 2px 4px black;border-radius:14px";
    b.onclick = () => show(g);
    menu.append(b);
  }
  entryNavigation();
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
