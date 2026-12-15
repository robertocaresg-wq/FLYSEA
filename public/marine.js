// Referencias horarias del modelo. Nunca se interpolan horas ausentes.
function marinePanel(el, sites) {
  el.className = "marine";
  el.innerHTML = `
 <div class="coast"><div><small>CONDICIONES DE PESCA</small><h2></h2><span></span></div><button type="button" aria-label="Localizar puerto por GPS">◎ GPS</button></div>
 <div class="result" aria-live="polite"></div>
 <div class="filters"><label>Otros puertos y sectores<select></select></label><label>Fecha<input type="date"></label></div>
 <div class="source">Hora local del sector · <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a> · <a href="https://www.shoa.cl/" target="_blank" rel="noopener">Mareas oficiales SHOA</a></div>
 <div class="hours"></div>`;
  const get = (q) => el.querySelector(q),
    port = get("select"),
    date = get("input"),
    result = get(".result"),
    hours = get(".hours"),
    info = get(".coast span");
  const region = (s) => s[3] || "Región sin identificar";
  const zone = (s) =>
    region(s) === "Magallanes"
      ? "America/Punta_Arenas"
      : region(s) === "Aysén"
        ? "America/Punta_Arenas" /* Aysén comparte UTC−3 desde marzo de 2025 */
        : "America/Santiago";
  const dayAt = (s) =>
    new Intl.DateTimeFormat("sv-SE", { timeZone: zone(s) }).format(new Date());
  const move = (day, n) =>
    new Date(Date.parse(day) + 86400000 * n).toISOString().slice(0, 10);
  sites
    .map((s, i) => [s, i])
    .sort(([a], [b]) => b[1] - a[1])
    .forEach(([s, i]) => port.add(new Option(s[0], i)));
  port.value = "0";
  const picker=fishingPicker(port,sites,true);
  let version = 0,
    controller,
    manual = false;
  async function locate() {
    picker.reset();
    await picker.ready;
    const id = ++version;
    controller?.abort();
    manual = false;
    get("h2").textContent = "Buscando puerto…";
    result.textContent = hours.textContent = info.textContent = "";
    function fallback() {
      if (id === version) load("GPS no disponible · Selecciona un sector");
    }
    if (!navigator.geolocation) return fallback();
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (id !== version) return;
        const distances = sites.map((s) =>
          dist(
            { lat: coords.latitude, lng: coords.longitude },
            { lat: s[1], lng: s[2] },
          ),
        );
        const best = Math.min(...distances);
        port.value = String(distances.indexOf(best));picker.sync();
        load(
          "GPS · Referencia más cercana a " + Math.round(best / 1000) + " km",
        );
      },
      fallback,
      { timeout: 6500, maximumAge: 60000, enableHighAccuracy: true },
    );
  }
  async function load(note = "Selección manual") {
    if(port.value===""){result.textContent="Selecciona un lugar de pesca.";return;}
    const id = ++version,
      s = sites[Number(port.value)];
    controller?.abort();
    const active = (controller = new AbortController());
    const today = dayAt(s);
    date.min = today;
    date.max = move(today, 6);
    if (!date.value || !date.validity.valid) date.value = today;
    const day = date.value;
    try {
      Account.query({
        name: "Condiciones de pesca",
        site: s[0],
        forecast: day,
        date: new Date().toISOString(),
        mode: "sea",
      });
    } catch {}
    get("h2").textContent = s[0] + " · " + region(s);
    info.textContent = note;
    hours.replaceChildren();
    result.textContent = "Consultando condiciones…";
    const query = new URLSearchParams({
      latitude: s[1],
      longitude: s[2],
      timezone: zone(s),
      start_date: move(day, -1),
      end_date: day === today ? move(day, 1) : day,
    });
    async function source(url, fields) {
      try {
        const res = await fetch(url + "?" + query + "&" + fields, {
          signal: active.signal,
        });
        if (res.ok) return await res.json();
      } catch {}
      return null;
    }
    const timer = setTimeout(() => active.abort(), 12000);
    const [weather, sea] = await Promise.all([
      source(
        "https://api.open-meteo.com/v1/forecast",
        "hourly=wind_speed_10m,surface_pressure,temperature_2m,rain,snowfall,weather_code&daily=sunrise,sunset",
      ),
      source(
        "https://marine-api.open-meteo.com/v1/marine",
        "hourly=wave_height,wave_period,sea_surface_temperature,sea_level_height_msl",
      ),
    ]);
    clearTimeout(timer);
    if (id !== version) return;
    const rows = new Map();
    for (const data of [weather, sea]) {
      const h = data?.hourly;
      h?.time?.forEach((time, i) => {
        if (!/^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):00$/.test(time)) return;
        const row = rows.get(time) || {
          time: time.slice(11),
          day: time.slice(0, 10),
          stamp: Date.parse(time + "Z"),
        };
        for (const key of Object.keys(h))
          if (Number.isFinite(h[key]?.[i])) row[key] = h[key][i];
        rows.set(time, row);
      });
    }
    const timeline = [...rows.values()].sort((a, b) => a.stamp - b.stamp);
    const list = timeline.filter((r) => r.day === day);
    if (
      !list.some((r) => Object.values(r).filter(Number.isFinite).length > 1)
    ) {
      result.innerHTML =
        "Sin datos para este sector y fecha. <button>Reintentar</button>";
      get(".result button").onclick = () => load(note);
      return;
    }
    const daily = weather?.daily,
      d = daily?.time?.indexOf(day);
    const minutes = (t) =>
      Number(t?.slice(11, 13)) * 60 + Number(t?.slice(14, 16));
    const light = [minutes(daily?.sunrise?.[d]), minutes(daily?.sunset?.[d])];
    for (const r of list) {
      const delta = Math.min(
        ...light.map((m) => Math.abs(m - Number(r.time.slice(0, 2)) * 60)),
      );
      if (Number.isFinite(delta) && Number.isFinite(r.wind_speed_10m))
        r.score = Math.max(
          10,
          Math.round(
            90 - (18 * delta) / 60 - Math.max(0, r.wind_speed_10m - 15),
          ),
        );
    }
    const columns = [
      ["wind_speed_10m", "↝", "Viento", "km/h", 0],
      ["wave_height", "≋", "Olas", "m", 1],
      ["wave_period", "↔", "Per.", "s", 1],
      ["sea_surface_temperature", "♨", "Agua", "°C", 1],
      ["surface_pressure", "◴", "Pres.", "hPa", 0],
      ["sea_level_height_msl", "↕", "Nivel", "m", 2],
    ];
    const available = (k) => list.some((r) => Number.isFinite(r[k]));
    const level = columns[5][0];
    const events = tideEvents(timeline, level);
    const peaks = events.filter((e) => e.day === day);
    const best = list.filter((r) => r.score >= 70).map((r) => r.time);
    const now = new Intl.DateTimeFormat("en-GB", {
      timeZone: zone(s),
      hour: "2-digit",
      hourCycle: "h23",
    }).format(new Date());
    const current = list.find((r) => r.time === now + ":00" && day === today);
    const fmt = (row, [key, , , , precision]) =>
      row[key]?.toFixed(precision) ?? "—";
    result.innerHTML = `
   <div class="tide-state"></div><div class="snapshot">${current ? "Ahora · " + current.time : day.split("-").reverse().join("/") + " · " + list[0].time} · ${[0, 1, 3].map((i) => columns[i][2] + " " + fmt(current || list[0], columns[i]) + "&nbsp;" + columns[i][3]).join(" · ")}</div>
   <div class="plots"></div><div class="curve"></div>
   <div class="extremes">${peaks.length ? "<table><caption>Mareas estimadas · hora local</caption><tbody>" + peaks.map((e) => '<tr><th class="' + (e.up ? "high" : "low") + '">' + e.mark + " " + e.label + "</th><td>" + e.range + "</td><td>" + e.height.toFixed(2) + " m</td></tr>").join("") + "</tbody></table>" : "Sin extremos horarios disponibles"}</div>
   <small>▲ Pleamar y ▼ bajamar estimadas por el modelo horario. Nivel en metros sobre el nivel medio del mar. Sin tabla oficial integrada.</small>
   <details><summary>Mayor actividad estimada · ${best.join(" · ") || (available("score") ? "Sin franjas destacadas" : "Sin datos")}</summary>Índice orientativo de 0 a 100 según cercanía al amanecer y atardecer, con penalización por viento sobre 15 km/h. Se destacan valores desde 70. Sin comprobación de capturas.</details>`;
    window.showRisk?.(result,list);
    if (day === today)
      tideGauge(get(".tide-state"), timeline, events, day, zone(s), level);
    get(".tide-state").refreshSnapshot = () => {
      const c = coastClock(zone(s));
      const sample = list.find((r) => r.time === padHour(Math.floor(c.hour)));
      if (c.day !== day || !sample) return;
      get(".snapshot").textContent =
        "Ahora · " +
        sample.time +
        " · " +
        [0, 1, 3]
          .map(
            (i) =>
              columns[i][2] +
              " " +
              fmt(sample, columns[i]) +
              " " +
              columns[i][3],
          )
          .join(" · ");
      get(".hours")
        .querySelectorAll("tbody tr")
        .forEach((tr, i) => tr.classList.toggle("now", list[i] === sample));
    };
    const plots = [
      [level, "Nivel"],
      ["wave_height", "Olas"],
      ["wind_speed_10m", "Viento"],
      ["surface_pressure", "Presión"],
      ["sea_surface_temperature", "Agua"],
      ["wave_period", "Período"],
      ["score", "Pique"],
    ];
    for (const [key, title] of plots) {
      if (!available(key)) continue;
      const b = document.createElement("button");
      b.textContent = title;
      b.onclick = () => {
        for (const other of get(".plots").children)
          other.setAttribute("aria-pressed", String(other === b));
        forecastChart(
          get(".curve"),
          list,
          key,
          key === "score" ? "Pique estimado" : title,
          columns.find((c) => c[0] === key)?.[3] || "/100",
          day,
          light,
          zone(s),
        );
      };
      get(".plots").append(b);
    }
    get(".plots button")?.click();
    if (!sea || !weather)
      result.insertAdjacentHTML(
        "beforeend",
        "<p>Pronóstico parcial · faltan datos " +
          (!sea ? "marinos" : "atmosféricos") +
          ".</p>",
      );
    hours.innerHTML = `<table><caption>Pronóstico horario · — sin dato</caption><thead><tr><th scope="col">◷<br>Hora</th>${columns.map(([, icon, title, unit]) => '<th scope="col"><i>' + icon + "</i>" + title + "<br>" + unit + "</th>").join("")}</tr></thead>
   <tbody>${list.map((r) => '<tr class="' + (r === current ? "now" : "") + '"><th scope="row">' + r.time + "</th>" + columns.map((c) => "<td>" + fmt(r, c) + "</td>").join("") + "</tr>").join("")}</tbody></table>`;
  }
  get("button").onclick = locate;
  port.onchange = date.onchange = () => {
    manual = true;
    load();
  };
  return () => (manual ? load() : locate());
}

function tideEvents(rows, key) {
  const events = [];
  for (let i = 1; i < rows.length - 1; i++) {
    const first = rows[i],
      height = first[key];
    if (!Number.isFinite(height)) continue;
    const a = rows[i - 1];
    while (
      i + 1 < rows.length &&
      rows[i + 1][key] === height &&
      rows[i + 1].stamp - rows[i].stamp === 3600000
    )
      i++;
    const last = rows[i],
      b = rows[i + 1];
    if (
      !b ||
      first.stamp - a.stamp !== 3600000 ||
      b.stamp - last.stamp !== 3600000
    )
      continue;
    const up = height > a[key] && height > b[key];
    if (!up && !(height < a[key] && height < b[key])) continue;
    const mark = up ? "▲" : "▼";
    first.mark = mark;
    events.push({
      ...first,
      up,
      height,
      label: up ? "Pleamar" : "Bajamar",
      range: first.time + (last === first ? "" : "–" + last.time),
    });
  }
  return events;
}
function tideGauge(host, rows, events, day, zone, key) {
  const gradientId = "tide" + ++plotSerial;
  const levels = rows
    .filter((r) => r.day === day)
    .map((r) => r[key])
    .filter(Number.isFinite);
  const lo = Math.min(...levels),
    hi = Math.max(...levels);
  function update() {
    const now = coastClock(zone);
    if (now.day !== day) {
      host.textContent = "Fecha anterior · vuelve a consultar para actualizar";
      return;
    }
    const stamp = Date.parse(day + "T00:00Z") + Math.floor(now.hour) * 3600000;
    const row = rows.find((r) => r.stamp === stamp),
      v = row?.[key];
    const next = rows.find((r) => r.stamp === stamp + 3600000)?.[key];
    if (!Number.isFinite(v)) {
      host.textContent = "Nivel actual no disponible";
      return;
    }
    const trend = !Number.isFinite(next)
      ? "Tendencia sin datos"
      : next > v
        ? "↗ Subiendo"
        : next < v
          ? "↘ Bajando"
          : "→ Estable";
    const percent = hi > lo ? ((v - lo) * 100) / (hi - lo) : 0;
    const event = events.find((e) => e.stamp > stamp);
    let countdown = "Sin próximo extremo disponible";
    if (event) {
      const delta = (event.stamp - stamp) / 3600000;
      const continuous =
        rows.filter(
          (r) =>
            r.stamp >= stamp &&
            r.stamp <= event.stamp &&
            Number.isFinite(r[key]),
        ).length ===
        delta + 1;
      const minutes = Math.ceil((delta - (now.hour % 1)) * 60);
      const target = coastClock(
        zone,
        new Date(Date.now() + Math.round((delta - (now.hour % 1)) * 3600000)),
      );
      if (
        continuous &&
        target.day === event.day &&
        Math.floor(target.hour) === Number(event.time.slice(0, 2))
      ) {
        countdown = `<span class="${event.up ? "high" : "low"}">${event.mark} ${event.label} ${event.day === day ? "" : "mañana"} ${event.range}</span><strong>en ${Math.floor(minutes / 60)} h ${minutes % 60} min</strong>`;
      }
    }
    host.innerHTML = `<div class="dial"><svg viewBox="0 0 150 85" aria-hidden="true">
      <defs><linearGradient id="${gradientId}">
        <stop stop-color="var(--chart-water)"/><stop offset="1" stop-color="var(--chart-peak)"/>
      </linearGradient></defs>
      <path d="M10 76A65 65 0 0 1 140 76" stroke="var(--chart-track)"/><path d="M10 76A65 65 0 0 1 140 76" stroke="url(#${gradientId})" pathLength="100" stroke-dasharray="${percent} 100"/></svg><b>${v.toFixed(2)} m</b><small>${trend}</small></div><div class="next"><small>Estimación · ${row.time}</small>${countdown}</div>`;
  }
  host.tick = update;
  update();
}
setInterval(
  () =>
    document.querySelectorAll(".tide-state").forEach((h) => {
      if (h.offsetWidth) {
        h.tick?.();
        h.refreshSnapshot?.();
      }
    }),
  15000,
);
