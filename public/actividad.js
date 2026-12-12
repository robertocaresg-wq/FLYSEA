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
  const bars = Array.from({ length: 24 }, (_, i) =>
    score(+start + ((i + 0.5) * (end - start)) / 24),
  );
  const peak = Math.max(...bars);
  return {
    bars,
    sun,
    events: events
      .filter((e) => e.t >= start && e.t < end)
      .sort((a, b) => a.t - b.t),
    level: [60, 70, 80].filter((n) => peak >= n).length,
  };
}
function actividad(el, sites, sea) {
  sites = sites.slice();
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
        sites.push([name, lat, lon, lat < -43.8 ? "Aysén" : ""]);
      }
    })
    .catch(() => {});
  el.innerHTML = `<style>
 .sol{background:#102a36;color:white;border-radius:18px;padding:16px;margin:12px 0;font:14px/1.55 system-ui}
 .sol.full{position:fixed;inset:0;z-index:10000;overflow:auto;margin:0;border-radius:0}
 .sol header{display:flex;justify-content:space-between;align-items:center;background:none;padding:0;position:static}
 .sol strong{color:#65efda;font-size:19px}
 .sol button{width:auto;padding:9px;margin:0}
 .sol svg{width:100%;display:block;max-height:60vh}
 .sol p{color:white}
 </style><h2>Actividad de los peces</h2>
 <label>Buscar sector<input type="search" placeholder="Nombre del lugar"></label><label>Lugar<select></select></label><button>Usar GPS</button><small></small>
 <label>Pronóstico · 7 días<select></select></label><div class="sol"></div>
 <p>Estimación orientativa solunar, sin garantía científica de captura. El nivel diario resume el pico horario estimado según fase y pasos lunares, amanecer y atardecer. Los factores ambientales se muestran como contexto y no modifican el índice.</p>
 <p class="env"></p><a href="https://open-meteo.com/" target="_blank" rel="noopener">Modelos Open-Meteo</a>`;
  const [place, day] = el.querySelectorAll("select"),
    box = el.querySelector(".sol"),
    note = el.querySelector("small"),
    env = el.querySelector(".env");
  const search = el.querySelector("input");
  function options(keep) {
    const fold = (t) =>
      t
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
    const q = fold(search.value),
      list = [];
    sites.forEach(([n, a, b], i) => {
      if (i === keep || (list.length < 100 && fold(n).includes(q)))
        list.push(
          new Option(n + " · " + a.toFixed(3) + ", " + b.toFixed(3), i),
        );
    });
    place.replaceChildren(...list);
    if (keep !== undefined) place.value = keep;
  }
  options(0);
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
  const labels = ["Baja", "Moderada", "Alta", "Muy alta"];
  function render() {
    if (place.selectedIndex < 0) return;
    const id = ++serial,
      [name, lat, lon, region] = sites[+place.value],
      zone = ["Aysén", "Magallanes"].includes(region)
        ? "America/Punta_Arenas"
        : "America/Santiago";
    const iso = (d) =>
      new Intl.DateTimeFormat("sv-SE", { timeZone: zone }).format(d);
    const clock = (t) =>
      new Intl.DateTimeFormat("es-CL", {
        timeZone: zone,
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      }).format(t);
    const base = Date.parse(iso(new Date()) + "T12:00Z");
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
      .map((d, i) => solunar(lat, lon, bounds[i], bounds[i + 1]));
    const index = +day.value || 0;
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
    const start = bounds[index],
      end = bounds[index + 1],
      { sun, events, bars, level } = week[index];
    const fmt = (t) =>
      clock(t) + (t < start ? " (−1 día)" : t >= end ? " (+1 día)" : "");
    function draw() {
      const now = Date.now(),
        current = now >= start && now < end;
      box.innerHTML = `<header><strong>${labels[level]} ${"🐟".repeat(level + 1)}</strong><button>${box.classList.contains("full") ? "Cerrar" : "⛶ Ampliar"}</button></header>
 ${name.replaceAll("&", "&amp;").replaceAll("<", "&lt;")} · ${dates[index]} · ${zone}
 <svg viewBox="0 0 360 196" role="img" aria-label="Índice orientativo de actividad por hora">
 <defs><linearGradient id="fishGradient" x2="0" y2="1"><stop stop-color="#b28bff"/><stop offset="1" stop-color="#23e4d1"/></linearGradient></defs>
 ${[0, 25, 50, 75, 100].map((n) => `<path d="M0 ${166 - n * 1.48}h360" stroke="#ffffff24"/>`).join("")}
 ${bars.map((v, i) => `<rect x="${i * 15 + 2}" y="${166 - v * 1.48}" width="11" height="${v * 1.48}" rx="4" fill="url(#fishGradient)"><title>${clock(start + (i * (end - start)) / 24)} · ${v}/100</title></rect>${i % 3 ? "" : `<text x="${i * 15}" y="185" fill="white" font-size="12">${clock(start + (i * (end - start)) / 24).slice(0, 2)}</text>`}`).join("")}
 ${[...sun, ...(current ? [{ t: now }] : [])].map((e) => `<path d="M${(360 * (e.t - start)) / (end - start)} 10v157" stroke="${e.name ? "#ffcf68" : "white"}" stroke-width="2" stroke-dasharray="5 3"/>`).join("")}</svg>
 <span style="color:#ffcf68">${sun.map((e) => e.name + " " + clock(e.t)).join(" · ")}</span> ${current ? " · Ahora " + clock(now) : ""}
 ${events.map((e) => `<p>${e.name} · ${clock(e.t)}<br><b>${e.r === 1 ? "Mayor" : "Menor"}</b> · ${fmt(e.t - e.r * 3600000)} – ${fmt(e.t + e.r * 3600000)}</p>`).join("")}
 <small>24 intervalos del día local. Se omiten los eventos que no ocurren este día.</small>`;
      box.querySelector("button").onclick = () => {
        box.classList.toggle("full");
        draw();
      };
    }
    draw();
    clearInterval(timer);
    timer = setInterval(() => {
      if (!el.hidden && !box.classList.contains("full"))
        iso(Date.now()) !== dates[0] ? render() : draw();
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
            ["river_discharge", "Caudal modelado de la cuenca"],
          ]),
    ];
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
          latitude: lat,
          longitude: lon,
          timezone: zone,
          start_date: dates[index],
          end_date: dates[index],
          [step]: keys,
        });
        const data = await (
          await fetch(
            "https://" + host + ".open-meteo.com/v1/" + path + "?" + q,
          )
        ).json();
        if(step==="hourly" && serial===id){
          for(const [key,series] of Object.entries(data.hourly))
            series.forEach((v,i)=>{(readings[i]??={})[key]=v});
          warning.replaceChildren();
          window.showRisk?.(warning,readings);
        }
        for (const key of keys.split(",")) {
          const a = data[step][key]?.filter(Number.isFinite);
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
      "temperature_2m,wind_speed_10m,surface_pressure,rain,snowfall,weather_code" +
        (sea ? "" : ",shortwave_radiation"),
    );
    if (sea)
      fetchModel("marine-api", "marine", "wave_height,sea_level_height_msl");
    else fetchModel("flood-api", "flood", "river_discharge", "daily");
  }
  place.onchange = () => {
    note.textContent = "Selección manual";
    render();
    log();
  };
  day.onchange = () => {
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
    await extra;
    const id = serial;
    note.textContent = "Buscando el sector más cercano…";
    const fail = () => {
      if (id === serial)
        note.textContent =
          "GPS no disponible. Selecciona el sector manualmente.";
    };
    if (!navigator.geolocation) return fail();
    navigator.geolocation.getCurrentPosition(
      ({ coords: c }) => {
        if (id !== serial) return;
        const distances = sites.map(
          ([, a, b]) =>
            111 *
            Math.hypot(
              a - c.latitude,
              (b - c.longitude) * Math.cos((c.latitude * Math.PI) / 180),
            ),
        );
        search.value = "";
        options(distances.indexOf(Math.min(...distances)));
        note.textContent =
          "Sector del catálogo más cercano · aprox. " +
          Math.round(Math.min(...distances)) +
          " km";
        render();
        log();
      },
      fail,
      { timeout: 9000 },
    );
  }
  el.querySelector("button").onclick = gps;
  return () => {
    render();
    if (!opened) gps();
    opened = true;
  };
}
