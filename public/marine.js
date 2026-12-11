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
  const region = (s) => s[3] || "Los Ríos";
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
  let version = 0,
    controller,
    manual = false;
  function locate() {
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
        port.value = String(distances.indexOf(best));
        load(
          "GPS · Referencia más cercana a " + Math.round(best / 1000) + " km",
        );
      },
      fallback,
      { timeout: 6500, maximumAge: 60000, enableHighAccuracy: true },
    );
  }
  async function load(note = "Selección manual") {
    const id = ++version,
      s = sites[Number(port.value)];
    controller?.abort();
    const active = (controller = new AbortController());
    const today = dayAt(s);
    date.min = today;
    date.max = move(today, 6);
    if (!date.value || !date.validity.valid) date.value = today;
    const day = date.value;
    get("h2").textContent = s[0] + " · " + region(s);
    info.textContent = note;
    hours.replaceChildren();
    result.textContent = "Consultando condiciones…";
    const query = new URLSearchParams({
      latitude: s[1],
      longitude: s[2],
      timezone: zone(s),
      start_date: day,
      end_date: day,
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
        "hourly=wind_speed_10m,surface_pressure&daily=sunrise,sunset",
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
        if (!time.startsWith(day + "T") || !/^\d\d:\d\d$/.test(time.slice(11)))
          return;
        const row = rows.get(time) || { time: time.slice(11) };
        for (const key of Object.keys(h))
          if (Number.isFinite(h[key]?.[i])) row[key] = h[key][i];
        rows.set(time, row);
      });
    }
    const list = [...rows.values()].sort((a, b) =>
      a.time.localeCompare(b.time),
    );
    if (!list.some((r) => Object.keys(r).length > 1)) {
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
    const peaks = [];
    // Un extremo plano solo permite informar una franja, sin inventar el minuto.
    for (let i = 1; i < list.length - 1; i++) {
      const first = i,
        height = list[i][level];
      if (!Number.isFinite(height)) continue;
      while (i + 1 < list.length && list[i + 1][level] === height) i++;
      const a = list[first - 1],
        b = list[i + 1];
      if (
        !b ||
        Number(b.time.slice(0, 2)) - Number(a.time.slice(0, 2)) !==
          i - first + 2
      )
        continue;
      const mark =
        height > a[level] && height > b[level]
          ? "▲"
          : height < a[level] && height < b[level]
            ? "▼"
            : "";
      if (!mark) continue;
      list[first].mark = list[i].mark = mark;
      peaks.push(
        mark + " " + list[first].time + (first === i ? "" : "–" + list[i].time),
      );
    }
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
   <div class="snapshot">${current ? "Ahora · " + current.time : day.split("-").reverse().join("/") + " · " + list[0].time} · ${[0, 1, 3].map((i) => columns[i][2] + " " + fmt(current || list[0], columns[i]) + "&nbsp;" + columns[i][3]).join(" · ")}</div>
   <div class="plots"></div><div class="curve"></div>
   <div class="extremes">${peaks.join("　") || "Sin extremos horarios confirmables"}</div>
   <small>▲ Pleamar y ▼ bajamar estimadas por el modelo horario. Nivel en metros sobre el nivel medio del mar. Sin tabla oficial integrada.</small>
   <details><summary>Mayor actividad estimada · ${best.join(" · ") || (available("score") ? "Sin franjas destacadas" : "Sin datos")}</summary>Índice orientativo de 0 a 100 según cercanía al amanecer y atardecer, con penalización por viento sobre 15 km/h. Se destacan valores desde 70. Sin comprobación de capturas.</details>`;
    const plots = [
      [level, "Nivel", "#60d8ff"],
      ["wave_height", "Olas", "#89dec0"],
      ["wind_speed_10m", "Viento", "#abbeff"],
      ["score", "Pique", "#ffcf7b"],
    ];
    for (const [key, title, color] of plots) {
      if (!available(key)) continue;
      const b = document.createElement("button");
      b.textContent = title;
      b.onclick = () => {
        for (const other of get(".plots").children)
          other.setAttribute("aria-pressed", String(other === b));
        get(".curve").innerHTML = marineChart(
          list,
          key,
          color,
          title + " " + (columns.find((c) => c[0] === key)?.[3] || "/100"),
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

function marineChart(rows, key, color, title) {
  const values = rows.map((r) => r[key]).filter(Number.isFinite);
  const low = key === "score" ? 0 : Math.floor(Math.min(...values) * 10) / 10;
  const high =
    key === "score"
      ? 100
      : Math.max(low + 0.2, Math.ceil(Math.max(...values) * 10) / 10);
  const x = (i) => 42 + (282 * i) / Math.max(1, rows.length - 1),
    y = (v) => 105 - (78 * (v - low)) / (high - low);
  let svg = `<svg viewBox="0 0 344 128" role="img" aria-label="${title}"><text x="42" y="14" fill="${color}">${title}</text>`;
  for (let i = 0; i <= 3; i++) {
    const v = low + ((high - low) * i) / 3;
    svg += `<path d="M42 ${y(v)}h282" stroke="#385965"/><text x="37" y="${y(v) + 4}" text-anchor="end">${v.toFixed(high - low < 1 ? 2 : 1)}</text>`;
  }
  let previous,
    path = "";
  rows.forEach((r, i) => {
    if (i % 6 === 0 || (i === rows.length - 1 && i % 6 > 2))
      svg += `<text x="${x(i)}" y="122" text-anchor="middle">${r.time}</text>`;
    if (!Number.isFinite(r[key])) {
      previous = null;
      return;
    }
    const a = x(i),
      b = y(r[key]);
    if (previous && +r.time.slice(0, 2) === previous.hour + 1) {
      const mid = (a + previous.a) / 2;
      path += `C${mid} ${previous.b} ${mid} ${b} ${a} ${b}`;
    } else path += `M${a} ${b}`;
    previous = { a, b, hour: +r.time.slice(0, 2) };
    if (key === "sea_level_height_msl" && r.mark)
      svg += `<circle cx="${a}" cy="${b}" r="4" fill="#ffcf7b"/>`;
  });
  return (
    svg +
    `<path d="${path}" fill="none" stroke="${color}" stroke-width="2.4" stroke-linecap="round"/></svg>`
  );
}
