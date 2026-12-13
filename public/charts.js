// All times on the axis are local civil hours for the selected sector.
const coastClock = (zone, instant = new Date()) => {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hourCycle: "h23",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })
      .formatToParts(instant)
      .map((p) => [p.type, p.value]),
  );
  return {
    day: parts.year + "-" + parts.month + "-" + parts.day,
    hour: +parts.hour + parts.minute / 60 + parts.second / 3600,
  };
};
const padHour = (h) => String(h).padStart(2, "0") + ":00";
const solarTime = (m) =>
  Number.isFinite(m)
    ? padHour(Math.floor(m / 60)).slice(0, 3) + String(m % 60).padStart(2, "0")
    : "—";
let plotSerial = 0;
function forecastChart(
  host,
  rows,
  key,
  title,
  unit,
  day,
  light,
  zone = "America/Santiago",
) {
  const series = Array.from({ length: 24 }, (_, i) =>
    rows.find((r) => r.time === padHour(i)),
  );
  const values = series.map((r) => r?.[key]),
    good = values.filter(Number.isFinite);
  if (!good.length) {
    host.textContent = "Sin datos disponibles";
    return;
  }
  const tide = key === "sea_level_height_msl",
    score = key === "score";
  const precision = tide ? 2 : score ? 0 : 1;
  const fmt = (v) => (Number.isFinite(v) ? v.toFixed(precision) : "—");
  const base = score ? 0 : Math.min(...good),
    top = score ? 100 : Math.max(...good);
  const step = Math.max((top - base) / 4, 10 ** -precision);
  const lo = (top + base) / 2 - 2 * step,
    hi = lo + 4 * step;
  const x = (h) => 38 + 36 * h,
    y = (v) => 166 - ((v - lo) * 112) / (hi - lo);
  const id = "aqua" + ++plotSerial;
  const [rise, set] = light;
  const daylight = rise >= 0 && set > rise && set <= 1440;
  const clock = () => {
    const c = coastClock(zone);
    return c.day === day ? c.hour : null;
  };
  const current = clock();
  let svg = `<svg role="img" aria-label="${title} · ${unit}" viewBox="0 0 940 226" width="940" height="226">
    <defs>
      <linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="197" x2="0" y2="54">
        <stop stop-color="var(--chart-water)" stop-opacity=".28"/>
        <stop offset="1" stop-color="var(--chart-peak)" stop-opacity=".84"/>
      </linearGradient>
      <linearGradient id="${id}-line" gradientUnits="userSpaceOnUse" x1="0" y1="166" x2="0" y2="54">
        <stop stop-color="var(--chart-cyan)"/>
        <stop offset="1" stop-color="var(--chart-violet)"/>
      </linearGradient>
    </defs>`;
  if (daylight) {
    svg += `<rect x="${x(rise / 60)}" width="${(set - rise) * 0.6}" height="197" fill="var(--chart-day)"/>`;
    for (const m of light)
      svg += `<path d="M${x(m / 60)} 0V197" stroke="var(--chart-sun)" opacity=".7" stroke-dasharray="3 4"/>`;
  }
  let ticks = "";
  for (let i = 0; i < 5; i++) {
    const v = lo + i * step;
    svg += `<path d="M0 ${y(v)}H940" stroke="var(--fs-fg)" opacity=".17" stroke-dasharray="3 4"/>`;
    ticks += `<span style="top:${y(v) / 2.26}%">${Number(v.toFixed(step < 0.1 || tide ? 2 : 1))}</span>`;
  }
  for (let i = 0; i <= 24; i += 2)
    svg += `<text data-center="${x(i)}" x="${x(i)}" y="217">${padHour(i)}</text>`;
  let path = "",
    start = 0,
    prev;
  function finish() {
    if (!path) return;
    svg += `<path fill="url(#${id})" d="${path}L${prev} 197H${start}Z"/><path fill="none" stroke="url(#${id}-line)" stroke-width="3" d="${path}"/>`;
    path = "";
  }
  values.forEach((v, i) => {
    if (!Number.isFinite(v)) {
      finish();
      return;
    }
    const a = x(i),
      b = y(v);
    if (!path) {
      start = a;
      path = "M" + a + " " + b;
    } else {
      // Bounded slopes keep the curve between the two samples.
      const slope = (j) => {
        const l = values[j] - values[j - 1],
          r = values[j + 1] - values[j];
        return l * r > 0 ? (2 * l * r) / (l + r) : 0;
      };
      path += `C${prev + 12} ${y(values[i - 1] + slope(i - 1) / 3)} ${a - 12} ${y(v - slope(i) / 3)} ${a} ${b}`;
    }
    prev = a;
  });
  finish();
  const tags = [];
  values.forEach((v, i) => {
    if (!Number.isFinite(v)) return;
    const mark = tide
      ? series[i].mark
      : top !== base && i === values.indexOf(top)
        ? "▲"
        : top !== base && i === values.indexOf(base)
          ? "▼"
          : "";
    const a = x(i),
      b = y(v),
      up = mark === "▲",
      color = up ? "var(--chart-violet)" : "var(--chart-cyan)";
    svg += `<circle class="sample" cx="${a}" cy="${b}" r="${mark ? 4 : 2.7}" fill="${mark ? color : "url(#"+id+"-line)"}"/>`;
    if (!mark) return;
    const ty = up ? 5 : 170;
    tags.push(
      `<g data-center="${a}"><path d="M${a} ${b}V${up ? 43 : ty}" stroke="${color}" stroke-dasharray="2 3"/><rect x="${a - 34}" y="${ty}" width="68" height="35" rx="8" fill="var(--chart-night)" stroke="${color}"/><text x="${a}" y="${ty + 14}" style="fill:${color};font-weight:700">${mark} ${padHour(i)}</text><text x="${a}" y="${ty + 29}">${fmt(v)}</text></g>`,
    );
  });
  svg +=
    '<path class="now-line" stroke-width="2"/><path class="probe" stroke-width="1.5"/>' +
    tags.join("") +
    "</svg>";
  host.innerHTML = `<div class="plotbox"><div class="plothead"><div><b>${title} · ${unit}</b><output></output></div><button type="button" aria-label="Ampliar gráfico">⛶ Ampliar</button></div>
 <div class="sunline"><span>☀ ↑ ${solarTime(rise)}　↓ ${solarTime(set)}</span><span class="live"></span></div>
 <div class="canvas"><div class="scale">${ticks}</div><div class="rail" tabindex="0" aria-label="Desliza para explorar las 24 horas">${svg}</div></div>
 <div class="hint">↔ Desliza o toca para consultar cada hora</div></div>`;
  const find = (q) => host.querySelector(q),
    rail = find(".rail"),
    box = find(".plotbox"),
    button = find("button");
  function tick() {
    const h = clock();
    find(".live").textContent =
      h === null ? day : "┊ Ahora " + solarTime(Math.floor(h * 60));
    find(".now-line").setAttribute("d", h === null ? "" : `M${x(h)} 0V197`);
  }
  tick();
  box.updateTime = tick;
  let selected;
  function inspect(h) {
    selected = Math.max(0, Math.min(23, Math.round(h)));
    find("output").textContent =
      padHour(selected) + " · " + fmt(values[selected]) + " " + unit;
    find(".probe").setAttribute("d", `M${x(selected)} 45V168`);
  }
  const factor = () => find("svg").getBoundingClientRect().width / 940 || 1;
  function fitLabels() {
    const zoom = factor();
    rail.querySelectorAll("[data-center]").forEach((label) => {
      const margin = (label.tagName.toLowerCase() === "g" ? 35 : 19) * zoom;
      const pos = Number(label.dataset.center) * zoom - rail.scrollLeft;
      label.style.visibility =
        pos >= margin && pos <= rail.clientWidth - margin
          ? "visible"
          : "hidden";
    });
  }
  const observer = new ResizeObserver(fitLabels);
  observer.observe(rail);
  let autoPosition = -1;
  function center(h) {
    rail.scrollLeft = x(h) * factor() - rail.clientWidth / 2;
    autoPosition = rail.scrollLeft;
    fitLabels();
  }
  function point(e) {
    inspect(
      ((e.clientX - find("svg").getBoundingClientRect().left) / factor() - 38) /
        36,
    );
  }
  rail.onpointerdown = point;
  rail.onpointermove = (e) => {
    if (e.buttons) point(e);
  };
  rail.onscroll = () => {
    fitLabels();
    if (rail.scrollLeft !== autoPosition)
      inspect(((rail.scrollLeft + rail.clientWidth / 2) / factor() - 38) / 36);
    autoPosition = -1;
  };
  rail.onkeydown = (e) => {
    if (["ArrowRight", "ArrowLeft"].includes(e.key)) {
      e.preventDefault();
      inspect(selected + (e.key === "ArrowRight" ? 1 : -1));
      center(selected);
    }
  };
  const initial =
    current === null ? values.findIndex(Number.isFinite) : Math.floor(current);
  center(initial);
  inspect(initial);
  button.onclick = () => {
    const open = box.classList.toggle("enlarged");
    button.textContent = open ? "✕ Cerrar" : "⛶ Ampliar";
    button.setAttribute(
      "aria-label",
      open ? "Cerrar gráfico" : "Ampliar gráfico",
    );
    if (open && document.fullscreenEnabled && box.requestFullscreen)
      box.requestFullscreen()?.catch(() => {});
    if (!open && document.fullscreenElement === box)
      document.exitFullscreen().catch(() => {});
    requestAnimationFrame(() => center(selected));
  };
  box.onfullscreenchange = () => {
    if (!document.fullscreenElement && box.classList.contains("enlarged"))
      button.click();
  };
  box.onkeydown = (e) => {
    if (e.key === "Escape" && box.classList.contains("enlarged"))
      button.click();
  };
}
setInterval(
  () => document.querySelectorAll(".plotbox").forEach((b) => b.updateTime?.()),
  15000,
);
