// Nombre común, taxón, rasgos de contraste y etiqueta visual de CLIP.
const Capture = (() => {
  const catalog = [
    [
      "Corvina",
      "Cilus gilberti",
      "Cuerpo plateado y alargado, boca oblicua y dorsal larga.",
      "Chilean corvina drum",
    ],
    [
      "Róbalo",
      "Eleginops maclovinus",
      "Dorso oscuro, cuerpo robusto y dos aletas dorsales.",
      "Patagonian blenny robalo",
    ],
    [
      "Lenguado",
      "Paralichthys sp.",
      "Pez plano con ambos ojos en el mismo lado y piel moteada.",
      "flat spotted flounder",
    ],
    [
      "Merluza común",
      "Merluccius gayi gayi",
      "Cuerpo gris plateado, ojos grandes y mandíbula prominente.",
      "Chilean hake",
    ],
    [
      "Sierra",
      "Thyrsites atun",
      "Perfil muy alargado, dientes visibles y pequeñas aletas antes de la cola.",
      "long silver snoek fish",
    ],
    [
      "Jurel",
      "Trachurus murphyi",
      "Línea lateral con escudetes y cola bifurcada.",
      "Chilean jack mackerel",
    ],
    [
      "Lisa",
      "Mugil cephalus",
      "Cabeza ancha, boca pequeña y franjas longitudinales.",
      "flathead grey mullet",
    ],
    [
      "Pejerrey de mar",
      "Odontesthes regia",
      "Cuerpo fino y banda plateada lateral.",
      "Chilean silverside fish",
    ],
    [
      "Tollo común",
      "Mustelus whitneyi",
      "Tiburón gris de hocico alargado y dos dorsales.",
      "smoothhound shark",
    ],
    [
      "Peje gallo",
      "Callorhinchus callorynchus",
      "Apéndice flexible sobre el hocico y grandes aletas pectorales.",
      "elephant fish chimaera",
    ],
    [
      "Trucha arcoíris",
      "Oncorhynchus mykiss",
      "Banda lateral rosada y manchas negras sobre la cola.",
      "rainbow trout with pink stripe",
    ],
    [
      "Trucha fario",
      "Salmo trutta",
      "Fondo dorado con puntos oscuros y rojos, a menudo con halo.",
      "brown trout with red spots",
    ],
    [
      "Trucha fontinalis",
      "Salvelinus fontinalis",
      "Dorso vermiculado y bordes blancos en aletas inferiores.",
      "brook trout char",
    ],
    [
      "Salmón chinook",
      "Oncorhynchus tshawytscha",
      "Encías oscuras y manchas negras en ambos lóbulos de la cola.",
      "chinook king salmon",
    ],
    [
      "Salmón coho",
      "Oncorhynchus kisutch",
      "Encías claras y puntos oscuros en el lóbulo superior de la cola.",
      "coho silver salmon",
    ],
    [
      "Salmón atlántico",
      "Salmo salar",
      "Manchas en X sobre los flancos y pocas manchas en la cola.",
      "Atlantic salmon",
    ],
    [
      "Pejerrey chileno",
      "Basilichthys australis",
      "Banda lateral brillante y cuerpo fusiforme.",
      "freshwater silverside fish",
    ],
  ];
  const norm = (s) =>
    String(s || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim();
  const taxon = (s) =>
    catalog.find((c) => c.slice(0, 2).some((t) => norm(t) === norm(s)));
  const sources = {
    guide: "https://www.sernapesca.cl/app/uploads/2026/11/medidas_de_administracion_de_pesca_recreativa_en_chile_2026-2027_v20261104.pdf",
    sub: "https://www.subpesca.cl/portal/615/articles-124805_documento.pdf",
    mag: "https://www.sernapesca.cl/noticias/anuncian-el-inicio-de-una-nueva-temporada-de-pesca-recreativa-para-la-region-de-magallanes/",
    rivers:
      "https://www.sernapesca.cl/noticias/araucania-sernapesca-informa-el-inicio-de-temporada-de-pesca-recreativa-del-chinook-en-los-rios-tolten-e-imperial/",
    hake: "https://www.sernapesca.cl/noticias/positivo-balance-dejo-la-veda-de-la-merluza-comun-durante-septiembre/",
  };
  const limits = {
    bonito: 6,
    sierra: 6,
    baunco: 5,
    pintacha: 5,
    bilagay: 5,
    rollizo: 5,
    roncacho: 5,
    lorna: 5,
    sargo: 5,
    toremo: 4,
    vidriola: 4,
    corvina: 3,
    lenguado: 3,
    acha: 1,
    pejeperro: 1,
    "salmon chinook": 1,
    "vieja negra": 1,
    mulata: 1,
    "tollo comun": 0,
    "peje gallo": 0,
  };
  function rules(p) {
    const s = norm(taxon(p.species)?.[0] || p.species),
      region = norm(p.region),
      site = norm(p.site).replace(/^(rio|lago|laguna) /, "");
    const law = {
      state: "Veda local sin verificar",
      days: "Plazos sin verificar",
      details: [],
      links: [],
    };
    if (!p.date || !s || !p.chile) return law;
    const year = Number(p.date.slice(0, 4));
    const days = (until) =>
      Math.round((Date.parse(until) - Date.parse(p.date)) / 86400000);
    if (
      p.mode === "sea" &&
      !["Estuario", "Desembocadura al mar"].includes(p.water) &&
      p.date >= "2026-01-01" &&
      p.date < "2028-01-01"
    ) {
      law.links.push("sub");
      law.details.push(
        "Subpesca · Res. 443/2025. Mar territorial e insular chileno hasta 200 millas. Máximo total de 10 ejemplares por jornada de 24 h. Liberar excedentes. Rigen restricciones locales y de áreas protegidas.",
      );
      if (Object.hasOwn(limits, s)) {
        law.details.push(
          limits[s]
            ? "Máximo de la especie por jornada: " + limits[s] + "."
            : "Devolución obligatoria.",
        );
        if (!limits[s]) law.state = "Devolución obligatoria";
      }
      if (s === "lenguado") {
        law.details.push(
          "Paralichthys sp. · talla mínima 40 cm. Devolver ejemplares bajo talla.",
        );
        if (p.length && +p.length < 40) law.state = "Bajo talla · devolver";
      }
      if (s === "merluza comun") {
        const start = year + "-09-01",
          end = year + "-10-01",
          closed = p.date >= start && p.date < end;
        law.state = closed
          ? "En veda · extracción prohibida"
          : "Fuera de la veda de septiembre";
        law.days = closed
          ? days(end) + " días hasta fin de veda"
          : days((p.date < start ? year : year + 1) + "-09-01") +
            " días hasta inicio de veda";
        law.details.push(
          "Veda biológica nacional del 1 al 30 de septiembre de cada año. Prohibida la extracción. Confirmar otras medidas del sector.",
        );
        law.links.push("hake");
      }
    }
    if (p.mode === "fly") {
      if(p.date>="2026-10-06"&&p.date<="2046-10-05")
        law.details.push("Nativas de aguas terrestres protegidas: prohibida toda pesca de las especies del anexo del DEXE202600181 hasta el 05-10-2046. Revisa el listado oficial.");
      function season(start, end, detail, link) {
        if (p.date < start || p.date > end) return;
        law.state = "Temporada abierta con condiciones";
        law.days = days(end) + 1 + " días hasta el cierre";
        law.details.push(
          "Temporada " + start + " a " + end + " inclusive. " + detail,
        );
        law.links.push(link);
      }
      if (
        region.includes("araucania") &&
        ["tolten", "imperial"].includes(site) &&
        s === "salmon chinook" &&
        p.water === "Río"
      )
        season(
          "2026-09-15",
          "2027-03-31",
          "Cuencas Toltén e Imperial. Un ejemplar por pescador y jornada, sin límite de peso. Licencia y aparejos autorizados. Prohibido desde una hora después del ocaso hasta una hora antes del amanecer.",
          "rivers",
        );
      if (region.includes("magallanes")) {
        if (["parrillar","el parrillar"].includes(site) && p.water==="Laguna" &&
            s==="trucha fontinalis" && p.date>="2025-01-01" && p.date<"2029-01-01" &&
            p.date.slice(5)>="03-01" && p.date.slice(5)<="10-15"){
          law.state="En veda · Laguna Parrillar";
          law.days=days(year+"-10-16")+" días hasta fin de veda";
          law.details.push("Trucha de arroyo · veda biológica del 1 de marzo al 15 de octubre, 2025–2028.");
        }
        if (
          ["parrillar", "el parrillar"].includes(site) &&
          p.water === "Laguna" &&
          s === "trucha fontinalis"
        )
          season(
            "2026-10-16",
            "2027-02-28",
            "Laguna Parrillar. Devolución obligatoria, lanzamiento o mosca. Usar un solo anzuelo sin rebarba. Prohibida la pesca de 21:00 a 06:00.",
            "mag",
          );
        if (
          site === "fagnano" &&
          p.water === "Lago" &&
          /^(trucha |salmon )/.test(s)
        ) {
          season(
            "2026-10-16",
            "2027-04-14",
            "Lago Fagnano, sector chileno. Todo el año, 3 salmónidos o 15 kg, lo primero que ocurra. Señuelo artificial con un anzuelo simple o triple.",
            "mag",
          );
          if (law.links.length) law.days = "Sin cierre estacional informado";
        }
        if (
          norm(p.commune) === "timaukel" &&
          ((p.water === "Lago" && ["deseado", "despreciado"].includes(site)) ||
            (p.water === "Río" &&
              ["grande", "blanco", "garcia"].includes(site))) &&
          /^(trucha |salmon )/.test(s)
        )
          season(
            "2026-10-16",
            "2027-04-14",
            "Timaukel. Devolución obligatoria, señuelo simple y anzuelo sin rebarba.",
            "mag",
          );
        if (law.details.some((t) => t.includes("Devolución obligatoria")))
          law.state = "Solo con devolución obligatoria";
      }
    }
    law.days = law.days.replace(/^1 días /, "1 día ");
    return law;
  }
  // Los binarios no compiten con la cuota de localStorage de la bitácora.
  let db;
  async function store(id, value, legacy = false) {
    if (!legacy && window.flyConfig && Account.uid) id = [Account.uid, id];
    db ??= new Promise((resolve, reject) => {
      const r = indexedDB.open("flysea-media", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("captures");
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    // WebKit en navegación privada puede rechazar Blob y File en IndexedDB.
    if (value)
      value = {
        bytes: await value.original.arrayBuffer(),
        type: value.original.type,
        name: value.original.name,
        modified: value.original.lastModified,
        copy: await value.card.arrayBuffer(),
      };
    const database = await db;
    return new Promise((resolve, reject) => {
      const tx = database.transaction(
          "captures",
          value === undefined ? "readonly" : "readwrite",
        ),
        table = tx.objectStore("captures");
      const r =
        value === undefined
          ? table.get(id)
          : value === null
            ? table.delete(id)
            : table.put(value, id);
      tx.oncomplete = () => {
        const data = r.result;
        if (data?.bytes)
          return resolve({
            original: new File([data.bytes], data.name, {
              type: data.type,
              lastModified: data.modified,
            }),
            card: new Blob([data.copy], { type: "image/jpeg" }),
          });
        resolve(data);
      };
      tx.onabort = () => reject(tx.error);
    });
  }
  function download(blob, name) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
  async function decode(file) {
    const img = new Image(),
      url = URL.createObjectURL(file);
    try {
      img.src = url;
      await img.decode();
      return img;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  async function card(file, p, exact) {
    const img = await decode(file);
    const c = document.createElement("canvas"),
      ctx = c.getContext("2d");
    const w = 1200,
      h = Math.min(1800, Math.round((w * img.height) / img.width)),
      width = Math.min(w, (h * img.width) / img.height);
    const lines = [
      p.species || p.name,
      p.scientific || "Identificación manual",
      p.date + " · " + p.time + "   /   " + p.water,
      [
        ...new Set([p.site, p.sector, p.commune, p.region].filter(Boolean)),
      ].join(" · ") || "Sector sin identificar",
      p.law.state + " · " + p.law.days,
      Number.isFinite(p.temp)
        ? "Agua superficial · " +
          p.temp.toFixed(1) +
          " °C estimada · Open-Meteo"
        : "Temperatura del agua sin datos",
    ];
    if (exact) lines.push(p.lat.toFixed(6) + ", " + p.lng.toFixed(6));
    c.width = w;
    c.height = h + 142 + lines.length * 58;
    ctx.fillStyle = "#092331";
    ctx.fillRect(0, 0, w, c.height);
    ctx.drawImage(img, (w - width) / 2, 0, width, h);
    ctx.fillStyle = "#52e1ca";
    ctx.fillRect(0, h, w, 7);
    ctx.font = "bold 36px system-ui";
    ctx.fillText("F L Y S E A     /     BITÁCORA", 48, h + 65);
    lines.forEach((line, i) => {
      ctx.fillStyle = i === 4 ? "#ffda9b" : i < 2 ? "white" : "#d1e7ec";
      ctx.font =
        i === 0
          ? "bold 50px system-ui"
          : i === 1
            ? "italic 34px system-ui"
            : "34px system-ui";
      ctx.fillText(line, 48, h + 137 + i * 58, w - 96);
    });
    return new Promise((resolve, reject) =>
      c.toBlob((b) => (b ? resolve(b) : reject(Error())), "image/jpeg", 0.92),
    );
  }
  async function mediaUI(host, p) {
    const item = await store(p.photoId).catch(() => null);
    if (!item) {
      text(host, "Fotografía no disponible en este dispositivo.");
      return;
    }
    const box = document.createElement("div");
    box.className = "catch-result";
    host.append(box);
    const preview = new Image();
    preview.alt = "Ficha fotográfica de " + p.species;
    box.append(preview);
    const label = document.createElement("label");
    label.innerHTML =
      '<input type="checkbox" checked> Ocultar coordenadas en la ficha';
    box.append(label);
    const privacy = label.firstChild;
    let output = item.card,
      revision = 0;
    function display() {
      const url = URL.createObjectURL(output);
      preview.onload = () => URL.revokeObjectURL(url);
      preview.src = url;
    }
    display();
    privacy.onchange = async () => {
      const job = ++revision;
      output = null;
      preview.removeAttribute("src");
      try {
        const copy = privacy.checked
          ? item.card
          : await card(item.original, p, true);
        if (job === revision) {
          output = copy;
          display();
        }
      } catch {
        text(box, "No se pudo generar la ficha.");
      }
    };
    const name = "FLYSEA-" + p.date + ".jpg";
    button(box, "Descargar ficha", () => {
      if (output) download(output, name);
    });
    button(box, "Compartir ficha", async () => {
      if (!output) return;
      const files = [new File([output], name, { type: "image/jpeg" })];
      try {
        if (navigator.canShare?.({ files })) await navigator.share({ files });
        else {
          download(output, name);
          text(box, "Comparte el archivo descargado desde tu galería.");
        }
      } catch (e) {
        if (e.name !== "AbortError")
          text(box, "No se pudo compartir. Descarga la ficha.");
      }
    });
    button(box, "Descargar original", () =>
      download(item.original, item.original.name || "original"),
    );
    text(
      box,
      "La ficha conserva el nombre del lugar. El original puede contener GPS en sus metadatos.",
    );
  }
  async function lookup(url, ms = 10000) {
    const c = new AbortController(),
      timeout = setTimeout(() => c.abort(), ms);
    try {
      const r = await fetch(url, { signal: c.signal });
      return r.ok ? await r.json() : null;
    } catch {
      return null;
    } finally {
      clearTimeout(timeout);
    }
  }
  // GeoNames Chile CC BY 4.0. Puntos de referencia, no polígonos ni deslindes.
  let waters;
  async function closest(lat, lng) {
    waters ??= await lookup("./aguas.json");
    let match,
      best = 10000;
    for (const [name, type, y, x] of waters || []) {
      if (Math.abs(y - lat) > 0.1) continue;
      const meters = dist({ lat, lng }, { lat: y, lng: x });
      if (meters < best) {
        best = meters;
        match = { name, type, meters: Math.round(meters) };
      }
    }
    return match;
  }
  let pipelinePromise;
  async function classify(file, progress) {
    if (!pipelinePromise)
      pipelinePromise = (async () => {
        const { pipeline, env } =
          await import("https://cdn.jsdelivr.net/npm/@xenova/transformers@2.17.2/dist/transformers.min.js");
        env.allowLocalModels = false;
        env.backends.onnx.wasm.numThreads = 1;
        return pipeline(
          "zero-shot-image-classification",
          "Xenova/clip-vit-base-patch32",
          {
            revision: "6b7c523703ae26e39be4b03774966f8571c7f523",
            progress_callback: (e) => {
              if (
                e.status === "progress" &&
                e.file?.endsWith(".onnx") &&
                Number.isFinite(e.progress)
              )
                progress(Math.round(e.progress));
            },
          },
        );
      })().catch((e) => {
        pipelinePromise = null;
        throw e;
      });
    const model = await pipelinePromise;
    const pool = catalog.filter((c, i) =>
      mode === "sea" ? i < 10 || i === 13 : i >= 10 || i === 1,
    );
    const labels = pool
      .map((c) => c[3])
      .concat("another unknown species of fish", "a scene without a fish");
    const url = URL.createObjectURL(file);
    try {
      const result = await model(url, labels);
      return result.slice(0, 3).map(({ score, label }) => ({
        item: pool[labels.indexOf(label)],
        score,
      }));
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  function init() {
    const form = $("entry"),
      sea = mode === "sea";
    const wrap = document.createElement("div");
    wrap.id = "catchFields";
    wrap.append(...form.children);
    form.append(wrap);
    const $v = (id) => $(id).value.trim();
    const move = (id, parent) => $(parent).append($(id).closest("label"));
    const submit = wrap.querySelector("button:not([type])"),
      mapButton = wrap.querySelector("button[type=button]");
    form.insertAdjacentHTML(
      "afterbegin",
      `
 <div id="photoStart">
 <button type="button" id="takePhoto"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 6h4l2-3h6l2 3h4v15H3Z"/><circle cx="12" cy="13" r="4"/></svg>Tomar fotografía</button>
 <input hidden id="catchCamera" type="file" accept="image/*" capture="environment">
 <input hidden id="catchGallery" type="file" accept="image/*">
 <button type="button" id="pickPhoto">Elegir de la galería</button>
 <button type="button" id="noPhoto">Registrar un lugar o continuar sin foto</button>
 <small>La foto se conserva en este dispositivo. Con GPS se consultan coordenadas aproximadas en OpenStreetMap y, en mar, Open-Meteo.</small>
 </div><div role="status" id="catchNotice"></div><div id="catchSaved"></div>`,
    );
    wrap.insertAdjacentHTML(
      "afterbegin",
      `
 <div id="metadata"></div><img id="catchPreview" alt="Foto de la captura" hidden>
 <div class="catchBox" id="ident"><h3>01　Especie</h3>
 <div id="aiBox"><button type="button" id="analyse">Analizar fotografía</button>
 <small>CLIP · Descarga inicial de unos 165 MB. Usa Wi-Fi. El análisis se realiza en tu dispositivo.</small><div id="aiStatus" role="status"></div></div>
 <div id="speciesHere"></div><div id="bio"></div>
 </div>
 <div class="catchBox"><h3>02　Fecha y lugar</h3>
 <div id="when" class="pair"><label>Hora local<input id="caughtTime" type="time" required></label></div>
 <p id="locationStatus" role="status"></p>
 <div id="located"><button type="button" id="locateCatch">Usar GPS</button></div>
 <div class="pair"><label>Latitud<input id="catchLat" type="number" required step="any" min="-90" max="90"></label><label>Longitud<input id="catchLng" type="number" required step="any" min="-180" max="180"></label></div>
 <button type="button" id="resolveCatch">Consultar coordenadas</button>
 <div class="pair"><label>Región<input id="region" maxlength="65"></label><label>Comuna<input id="commune" maxlength="60"></label></div>
 <label>Sector<input id="sector" maxlength="65"></label>
 <div id="environment"><label>Agua cercana<input id="site" maxlength="75" placeholder="Nombre del río, lago o playa"></label></div>
 <small id="nearStatus"></small><small id="waterTemp"></small>
 <label class="check"><input type="checkbox" id="chile"> Ubicación en Chile</label>
 <small>Aguas de Chile · <a href="https://www.geonames.org/" target="_blank" rel="noopener">GeoNames</a> (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>) · © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> · Revisa y corrige las sugerencias. Se usa la posición actual, también para fotos de galería.</small>
 </div>
 <div class="catchBox"><h3>03　Normativa</h3><div id="catchLaw"></div>
 <small>Cobertura parcial · revisión 11/12/2026. Sin verificación adicional de talla, cupos, devolución o restricciones locales salvo lo indicado. Comprueba antes de retener.</small>
 <a href="https://www.sernapesca.cl/area-trabajo/pesca-recreativa/" target="_blank" rel="noopener">Sernapesca ↗</a>　<a href="https://www.subpesca.cl/portal/normativa/Regulaciones-de-pesca-recreativa/" target="_blank" rel="noopener">Subpesca ↗</a></div>
 <div class="catchBox" id="detail"><h3>04　Bitácora</h3><div class="pair" id="metrics"><label>Peso (kg)<input id="weight" type="number" min="0" step="0.001"></label></div></div>`,
    );
    $("located").append(mapButton);
    move("species", "speciesHere");
    move("date", "when");
    $("when").prepend($("date").parentElement);
    move("water", "environment");
    move("length", "metrics");
    for (const id of [
      "name",
      "type",
      "outcome",
      "tech",
      "flySelect",
      "bait",
      "notes",
    ])
      move(id, "detail");
    $("detail")
      .querySelector("h3")
      .after($("name").parentElement, $("type").parentElement);
    $("name").placeholder = "Opcional · se usará la especie";
    $("outcome").parentElement.firstChild.textContent =
      "¿Devolviste la captura?";
    $("outcome").options[1].value = "Devolución";
    $("outcome").options[1].text = "Sí, devuelta al agua";
    $("outcome").options[2].value = "Retención";
    $("outcome").options[2].text = "No, retenida";
    $("type").addEventListener("change", () => {
      $("species").required = !!original && $("type").value === "Captura";
    });

    $("species").maxLength = 72;
    const list = document.createElement("datalist");
    list.id = "catchCatalog";
    form.append(list);
    for (const name of new Set([
      ...catalog.map((c) => c[0]),
      ...(sea ? marine : fresh),
    ]))
      list.append(new Option(name, name));
    $("species").setAttribute("list", list.id);
    submit.id = "confirmCatch";
    submit.textContent = "Confirmar y guardar captura";
    wrap.append(submit);
    wrap.hidden = true;
    const notice = (t) => {
      $("catchNotice").textContent = t;
      if (t && !wrap.hidden)
        $("catchNotice").scrollIntoView({ block: "center" });
    };
    let original,
      previewURL,
      job = 0,
      gpsJob = 0,
      tempJob = 0,
      temp = null,
      waitingMap = false,
      identification = null;
    function data() {
      const species = $v("species"),
        science = taxon(species)?.[1] || "";
      const p = {
        mode,
        species,
        scientific: science,
        name: $v("name") || species || $v("site") || $v("type"),
        lat: +$v("catchLat"),
        lng: +$v("catchLng"),
        time: $v("caughtTime"),
        chile: $("chile").checked,
        temp,
        identification,
      };
      for (const id of [
        "type",
        "date",
        "water",
        "region",
        "commune",
        "sector",
        "site",
        "weight",
        "length",
        "tech",
        "outcome",
        "bait",
        "notes",
      ])
        p[id] = $v(id);
      p.flyId = sea ? "" : $v("flySelect");
      p.law = rules(p);
      return p;
    }
    function refresh() {
      const p = data(),
        bio = $("bio"),
        law = $("catchLaw"),
        fish = taxon(p.species);
      bio.replaceChildren();
      law.replaceChildren();
      if (fish) {
        text(bio, fish[1]);
        text(bio, fish[2]);
        if(sea){
          const guide=document.createElement("a");
          guide.href="https://www.sernapesca.cl/sites/default/files/librillo_peces_litorales_de_chile_edicion_2020.pdf"+(fish[0]==="Róbalo"?"#page=15":"#page=5");
          guide.target="_blank";guide.rel="noopener";
          guide.textContent="Guía ilustrada de peces litorales · TNC 2020 (PDF) ↗";
          bio.append(guide);
        }
      } else if (p.species) text(bio, "Sin ficha científica para este nombre.");
      text(law,"Referencia local sin actualización oficial en vivo. Confirma la resolución vigente antes de pescar.");
      text(law, p.law.state + " · " + p.law.days);
      for (const t of p.law.details) text(law, t);
      for (const id of ["guide",...p.law.links]) {
        const a = document.createElement("a");
        a.href = sources[id];
        a.target = "_blank";
        a.rel = "noopener";
        a.textContent =
          id === "guide" ? "SERNAPESCA · Medidas 2026–27 (PDF) ↗" : id === "sub"
            ? "Resolución 443/2025 ↗"
            : "Aviso oficial de Sernapesca ↗";
        law.append(a);
      }
    }
    form.addEventListener("input", refresh);
    // Un GPS o catálogo que responde tarde no debe pisar una corrección manual.
    let editingLocation = false,
      manualWater = false;
    for (const key of ["region", "commune", "sector", "site", "water", "chile"])
      $(key).addEventListener("input", () => {
        editingLocation = true;
        if (key === "water") manualWater = true;
      });
    function coords() {
      return (
        $v("catchLat") &&
        $v("catchLng") &&
        $("catchLat").validity.valid &&
        $("catchLng").validity.valid
      );
    }
    async function temperature() {
      const id = ++tempJob;
      temp = null;
      const p = data(),
        line = $("waterTemp");
      line.textContent = "Temperatura del agua sin datos verificados.";
      if (!sea || !coords() || !p.date || !p.time) return;
      const q = new URLSearchParams({
        latitude: p.lat.toFixed(3),
        longitude: p.lng.toFixed(3),
        timezone: "auto",
        hourly: "sea_surface_temperature",
        start_date: p.date,
        end_date: p.date,
      });
      const m = await lookup(
        "https://marine-api.open-meteo.com/v1/marine?" + q,
      );
      if (id !== tempJob) return;
      const hour = p.date + "T" + p.time.slice(0, 2) + ":00",
        index = m?.hourly?.time?.indexOf(hour);
      const value = m?.hourly?.sea_surface_temperature?.[index];
      if (Number.isFinite(value)) {
        temp = value;
        line.textContent =
          "Agua superficial estimada · " + value + " °C · Open-Meteo";
      }
    }
    function clearLocation() {
      editingLocation = false;
      manualWater = false;
      ++gpsJob;
      ++tempJob;
      temp = null;
      for (const id of ["site", "sector", "region", "commune"])
        $(id).value = "";
      $("chile").checked = false;
      delete $("chile").dataset.manual;
      $("nearStatus").textContent = $("waterTemp").textContent = "";
      $("locationStatus").textContent =
        "Coordenadas manuales. Puedes consultar o completar el lugar.";
      refresh();
    }
    async function resolve() {
      if (!coords())
        return ($("locationStatus").textContent =
          "Indica latitud y longitud válidas.");
      clearLocation();
      const id = gpsJob,
        lat = Number($v("catchLat")).toFixed(3),
        lng = Number($v("catchLng")).toFixed(3);
      $("locationStatus").textContent = "Buscando sector…";
      $("nearStatus").textContent =
        "Buscando aguas cercanas en un radio de 10 km…";
      temperature();
      closest(+$v("catchLat"), +$v("catchLng")).then((place) => {
        if (id !== gpsJob) return;
        $("nearStatus").textContent = place
          ? place.type +
            " · " +
            place.name +
            " · punto de referencia a unos " +
            place.meters +
            " m. Verifica la orilla y el ambiente."
          : "Sin referencia cercana verificada. Completa el nombre.";
        if (!place || $v("site") || place.meters > 3000) return;
        const type =
          place.type === "Desembocadura"
            ? sea
              ? "Desembocadura al mar"
              : "Desembocadura en lago o río"
            : place.type;
        if (
          (manualWater && $v("water") !== type) ||
          !Array.from($("water").options).some((o) => o.value === type)
        ) {
          $("nearStatus").textContent +=
            " Solo referencia. Indica el lugar de captura.";
          return;
        }
        $("site").value = place.name;
        if (!manualWater) {
          $("water").value = type;
          $("water").dispatchEvent(new Event("change"));
        }
        refresh();
      });
      const response = await lookup(
        "https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&accept-language=es&lat=" +
          lat +
          "&lon=" +
          lng,
      );
      if (id !== gpsJob) return;
      const a = response?.address;
      $("locationStatus").textContent = a
        ? "Lugar sugerido · verifica los datos."
        : "Sin dirección verificada. Completa los campos manualmente.";
      if (!a) return;
      $("region").value ||= a.state || a.region || "";
      $("commune").value ||= a.municipality || a.city || a.town || "";
      $("sector").value ||=
        a.neighbourhood ||
        a.suburb ||
        a.hamlet ||
        a.village ||
        a.town ||
        a.city ||
        a.locality ||
        "";
      if (!$("chile").dataset.manual)
        $("chile").checked = a.country_code === "cl";
      refresh();
    }
    function locate() {
      const id = ++gpsJob;
      editingLocation = false;
      $("locationStatus").textContent = "Obteniendo GPS…";
      const fail = () => {
        if (id === gpsJob)
          $("locationStatus").textContent =
            "GPS no disponible. Elige en el mapa o introduce coordenadas.";
      };
      if (!navigator.geolocation) return fail();
      navigator.geolocation.getCurrentPosition(
        ({ coords: c }) => {
          if (id !== gpsJob) return;
          if (editingLocation) {
            $("locationStatus").textContent =
              "GPS obtenido. Se conservan tus correcciones.";
            $("catchLat").value = c.latitude.toFixed(6);
            $("catchLng").value = c.longitude.toFixed(6);
            temperature();
            return;
          }
          $("catchLat").value = c.latitude.toFixed(6);
          $("catchLng").value = c.longitude.toFixed(6);
          resolve();
        },
        fail,
        { timeout: 12000, enableHighAccuracy: true },
      );
    }
    for (const id of ["catchLat", "catchLng"]) $(id).oninput = clearLocation;
    for (const id of ["caughtTime", "date"])
      $(id).addEventListener("change", temperature);
    $("chile").onchange = () => {
      $("chile").dataset.manual = "yes";
    };
    $("locateCatch").onclick = locate;
    $("resolveCatch").onclick = resolve;
    mapButton.addEventListener("click", () => {
      ++gpsJob;
      waitingMap = true;
    });
    document.addEventListener("capture-open", () => {
      if (waitingMap && selected) {
        $("catchLat").value = selected.lat.toFixed(6);
        $("catchLng").value = selected.lng.toFixed(6);
        resolve();
      }
      waitingMap = false;
    });
    function open(file) {
      ++job;
      ++gpsJob;
      ++tempJob;
      temp = null;
      identification = null;
      original = file;
      $("metadata").replaceChildren();
      if(file && window.exifr){
        const token=job;
        exifr.parse(file,{pick:["DateTimeOriginal","GPSLatitude","GPSLongitude","GPSLatitudeRef","GPSLongitudeRef"]}).then(info=>{
          if(!info||token!==job||file!==original)return;
          const date=info.DateTimeOriginal,lat=info.latitude,lng=info.longitude;
          if(date instanceof Date && Number.isFinite(+date)){
            button($("metadata"),"Usar fecha y hora de la foto · "+date.toLocaleString("es-CL"),()=>{
              $("date").value=date.getFullYear()+"-"+String(date.getMonth()+1).padStart(2,"0")+"-"+String(date.getDate()).padStart(2,"0");
              $("caughtTime").value=date.toTimeString().slice(0,5);
              refresh();
            });
          }
          if(Number.isFinite(lat)&&Number.isFinite(lng)&&Math.abs(lat)<=90&&Math.abs(lng)<=180){
            button($("metadata"),"Usar GPS de la foto y consultar sector · "+lat.toFixed(3)+", "+lng.toFixed(3),()=>{
              ++gpsJob;
              $("catchLat").value=lat.toFixed(6);
              $("catchLng").value=lng.toFixed(6);
              resolve();
            });
          }
        }).catch(()=>{});
      }
      notice("");
      $("catchSaved").replaceChildren();
      wrap.hidden = false;
      $("aiBox").hidden = $("catchPreview").hidden = !file;
      $("analyse").disabled = false;
      $("aiStatus").replaceChildren();
      if(file && !$("referenceList")){
        const reference=document.createElement("details");
        reference.id="referenceList";
        reference.innerHTML="<summary>Especies de referencia · borrador sin validar</summary>";
        $("aiBox").append(reference);
        fetch("./catalogo-especies-borrador.json").then(r=>r.json()).then(data=>{
          for(const fish of data.species)
            if(["ambos",sea?"marítima":"continental"].includes(fish.environment))
              text(reference,fish.commonName+" · "+fish.scientificName);
        }).catch(()=>text(reference,"Catálogo no disponible"));
      }
      if (previewURL) URL.revokeObjectURL(previewURL);
      if (file) {
        previewURL = URL.createObjectURL(file);
        $("catchPreview").src = previewURL;
      }
      if (file) {
        $("species").value = "";
        $("catchLat").value = $("catchLng").value = "";
        clearLocation();
      }
      $("name").required = !file;
      $("species").required = !!file;
      $("type").value = file ? "Captura" : "Pesca";
      $("name").placeholder = file
        ? "Opcional · se usará la especie"
        : "Nombre del lugar";
      submit.textContent = file
        ? "Confirmar y guardar captura"
        : "Guardar registro";
      const now = new Date();
      $("date").value = today();
      $("caughtTime").value = now.toTimeString().slice(0, 5);
      $("noPhoto").hidden = true;
      if (!file && selected) {
        $("catchLat").value = selected.lat.toFixed(6);
        $("catchLng").value = selected.lng.toFixed(6);
        resolve();
      } else locate();
      refresh();
    }
    $("noPhoto").onclick = () => open(null);
    for (const [btn, id] of [
      ["takePhoto", "catchCamera"],
      ["pickPhoto", "catchGallery"],
    ]) {
      $(btn).onclick = () => $(id).click();
      $(id).onchange = async () => {
        const f = $(id).files[0];
        $(id).value = "";
        if (!f) return;
        const current = ++job;
        try {
          if (!/^image\/(jpeg|png|webp|heic|heif|avif)$/i.test(f.type))
            throw Error();
          await decode(f);
          if (job === current) open(f);
        } catch {
          notice(
            "No se pudo leer la imagen. Elige una foto compatible, por ejemplo JPEG.",
          );
        }
      };
    }
    $("analyse").onclick = async () => {
      const current = job,
        out = $("aiStatus");
      $("analyse").disabled = true;
      out.textContent = "Preparando análisis local…";
      try {
        const result = await classify(original, (n) => {
          if (job === current)
            out.textContent = "Descargando modelo · " + n + " %";
        });
        if (job !== current) return;
        out.textContent =
          "Confianza relativa entre opciones del catálogo. Puede confundir especies similares. Elige una sugerencia para contrastar sus rasgos o corrige el nombre.";
        if (!result[0]?.item || !Number.isFinite(result[0].score) || result[0].score < 0.35)
          text(out, "Imagen no concluyente. Identifica manualmente.");
        if(result[0]?.item)
          for (const { item, score } of result) {
            if (!item || !Number.isFinite(score) || score<0.05) continue;
            const b = document.createElement("button");
            b.type = "button";
            b.textContent = item[0] + " · " + (score * 100).toFixed(1) + " %";
            const detail = document.createElement("small");
            detail.textContent = item[1] + " · " + item[2];
            b.append(detail);
            b.onclick = () => {
              $("species").value = item[0];
              identification = { species: item[0], score, model: "CLIP" };
              refresh();
            };
            out.append(b);
          }
      } catch {
        if (job === current)
          out.textContent =
            "No se pudo analizar. Revisa conexión o memoria, o escribe la especie.";
      } finally {
        if (job === current) $("analyse").disabled = false;
      }
    };
    $("species").addEventListener("input", () => (identification = null));
    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.textContent = "Cancelar ficha";
    wrap.append(cancel);
    function reset() {
      ++job;
      ++gpsJob;
      ++tempJob;
      waitingMap = false;
      original = null;
      if (previewURL) URL.revokeObjectURL(previewURL);
      form.reset();
      wrap.hidden = true;
      $("noPhoto").hidden = false;
      $("date").value = today();
      $("catchPreview").removeAttribute("src");
      $("waterTemp").textContent = $("nearStatus").textContent = "";
      $("region").value =
        $("site").value =
        $("sector").value =
        $("commune").value =
          "";
    }
    cancel.onclick = () => {
      reset();
      notice("");
    };
    form.onsubmit = async (e) => {
      e.preventDefault();
      if (submit.disabled || wrap.hidden) return;
      if (!coords()) return notice("Comprueba las coordenadas.");
      const p = data();
      if (original && p.type === "Captura" && !p.species)
        return notice("Confirma o corrige la especie.");
      submit.disabled = true;
      const file = original;
      const controls = [
        ...form.querySelectorAll("button,input,select,textarea"),
      ].filter((el) => !el.disabled);
      controls.forEach((el) => (el.disabled = true));
      try {
        if (file) {
          p.photoId = crypto.randomUUID();
          await store(p.photoId, {
            original: file,
            card: await card(file, p, false),
          });
        }
        const next = points.concat(p);
        if (!persist({ points: next })) {
          if (p.photoId) await store(p.photoId, null);
          notice(
            "No se pudo guardar. Revisa el espacio o los cambios en otra pestaña.",
          );
          return;
        }
        points = next;
        render();
        reset();
        notice(
          file ? "Captura guardada en Mis registros." : "Registro guardado",
        );
        if (file) await mediaUI($("catchSaved"), p);
        $("photoStart").scrollIntoView({ block: "start" });
      } catch {
        notice(
          "No se pudo completar el guardado. Revisa espacio, permisos y formato de foto.",
        );
      } finally {
        controls.forEach((el) => (el.disabled = false));
        submit.disabled = false;
      }
    };
  }
  return { init, store, mediaUI, rules };
})();
