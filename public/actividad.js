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
    bars,
    sun,
    events: events
      .filter((e) => e.t + e.r * hour > start && e.t - e.r * hour < end)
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
        sites.push([name, lat, lon, lat < -43.8 ? "Aysén" : "", type]);
      }
    })
    .catch(() => {});
  el.classList.add("fishActivity");
  el.innerHTML = `<style>
 .fishActivity{padding-bottom:calc(138px + env(safe-area-inset-bottom));--accent:${sea?'#64dafe':'#65e4c1'}}
 .fishActivity .sol,.fishActivity .solNav{background:#101e32!important;color:#eff7ff!important;font:15px/1.45 system-ui;font-variant-numeric:tabular-nums}
 .fishActivity .sol{overflow:hidden;border-radius:14px;margin:10px 0}
 .sol .band,.sol .row,.sol .status{padding:13px 14px;border-bottom:1px solid #30425a}
 .sol .band{background:#1d304a;font-size:13px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--accent)!important}
 .sol .row,.sol .pair,.sol .status{display:flex;align-items:center;justify-content:space-between;gap:8px}
 .sol .pair{justify-content:center;flex-wrap:wrap}
 .sol .status{font-size:20px;font-weight:650}
 .fishActivity .sol svg{filter:none!important}
 html body.activity-open .fishActivity .sol .row small,html body.activity-open .fishActivity .sol .status small{display:block;font:13px/1.5 system-ui;color:#b6c9e0!important}
 .sol .row>div:last-child{text-align:right}
 .sol .fishMark{width:29px;height:24px;display:inline-block;color:var(--accent)!important}
 .sol .solChart{width:100%;display:block}
 .sol .live{color:var(--accent)!important}
 .sol .major{border-left:4px solid #ad91ff}
 .sol .minor{border-left:4px solid #62d9ff}
 .fishActivity .solNav{position:fixed;bottom:0;left:0;right:0;z-index:999;margin:auto;max-width:680px;display:grid;grid-template-columns:44px minmax(0,1fr) 44px;gap:4px;padding:6px 14px calc(8px + env(safe-area-inset-bottom));box-shadow:0 -4px 16px #0003;box-sizing:border-box}
 .fishActivity .solPlace{grid-column:1/-1;margin:0}
 .fishActivity .solNav :is(button,input,select){box-sizing:border-box;margin:0!important;width:100%!important;min-width:0;height:44px;padding:4px 10px!important;font-size:16px!important;color:white!important;background:#203650!important;border:0!important;text-align:center}
 .fishActivity .solNav .solPlace select{-webkit-appearance:none;appearance:none;border-radius:6px;padding-right:36px!important}
 .fishActivity .solNav .solPlace{position:relative}
 .fishActivity .solNav .solPlace::after{content:"▾";position:absolute;right:14px;top:10px;color:#b6c9e0;pointer-events:none}
 .fishActivity .solNav button{font-size:26px!important}
 .solContext,.solWeekly,.solLocation{padding:12px 0;border-bottom:1px solid #8886}
 .activity-open body>header,.activity-open>header{padding:8px 16px!important;min-height:0!important;position:static!important}.activity-open>header h1,.activity-open>header h2,.activity-open>header p,.activity-open>header a{display:none!important}.activity-open>header button{margin:0!important;padding:6px 12px!important;font-size:14px!important}.activity-open #panel{padding:0!important;margin:8px 0!important}.activity-open #panel details{padding:8px!important;margin:0!important;border-radius:8px!important}.activity-open #panel summary{font-size:12px!important}.activity-open .sol header{display:none!important}.activity-open .solDate{font-size:12px!important} </style><h2 style="font-size:21px;margin:8px 0 12px">Actividad de los peces</h2>
 <label class="solPlace"><select aria-label="Lugar de pesca"></select></label><details class="solLocation"><summary>Buscar otro lugar · GPS</summary><label>Buscar sector<input type="search" placeholder="Nombre del lugar"></label><button type="button">Usar GPS</button></details><small></small>
 <label hidden>Fecha de actividad<select></select></label><div class="solNav" ><button type="button" data-prev aria-label="Día anterior">‹</button><input type="date" aria-label="Elegir día completo" style="flex:1;min-width:0"><button type="button" data-next aria-label="Día siguiente">›</button></div><div class="sol"></div>
 <details class="solContext"><summary>Información ambiental y metodología</summary><p>Estimación orientativa solunar, sin garantía científica de captura. El nivel diario resume el pico horario estimado según fase y pasos lunares, amanecer y atardecer. Los factores ambientales se muestran como contexto y no modifican el índice.</p>
 <p class="env"></p><a href="https://open-meteo.com/" target="_blank" rel="noopener">Modelos Open-Meteo</a></details>`;
  const [place, day] = el.querySelectorAll("select"),
    box = el.querySelector(".sol"),
    note = el.querySelector("small"),
    env = el.querySelector(".env");
  const search = el.querySelector("input");
  const calendar=el.querySelector("input[type=date]");
  const nav=el.querySelector(".solNav");
  const locationLabel=el.querySelector(".solPlace"),locationDetails=el.querySelector(".solLocation");
  nav.prepend(locationLabel);
  box.before(locationDetails,note);
  let selectedDate="";
  calendar.onchange=()=>{if(calendar.value){selectedDate=calendar.value;render();log();}};
  function shiftDay(n){const d=new Date((calendar.value||new Date().toISOString().slice(0,10))+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+n);selectedDate=d.toISOString().slice(0,10);render();log();}
  el.querySelector("[data-prev]").onclick=()=>shiftDay(-1);
  el.querySelector("[data-next]").onclick=()=>shiftDay(1);
  let gpsCoords=null;
  function options(keep) {
    const fold = (t) =>
      t
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
    const q = fold(search.value),
      list = [];
    const distance=([,a,b])=>gpsCoords?111*Math.hypot(a-gpsCoords.latitude,(b-gpsCoords.longitude)*Math.cos(gpsCoords.latitude*Math.PI/180)):0;
    const ranked=sites.map((s,i)=>({s,i})).sort((a,b)=>distance(a.s)-distance(b.s));
    ranked.forEach(({s:[n,a,b],i}) => {
      if (i === keep || (list.length < 100 && fold(n).includes(q)))
        list.push(
          new Option(n + (gpsCoords?" · "+Math.round(distance(sites[i]))+" km":""), i),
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
  const labels = ["Baja", "Media", "Alta", "Muy alta"];
  function render() {
    if (place.selectedIndex < 0) return;
    const id = ++serial,
      [name, lat, lon, region, type] = sites[+place.value],
      zone = ["Aysén", "Magallanes"].includes(region)
        ? "America/Punta_Arenas"
        : "America/Santiago";
    const river = /^(Río|Estero)\b/.test(type || name);
    const iso = (d) =>
      new Intl.DateTimeFormat("sv-SE", { timeZone: zone }).format(d);
    const clock = (t) =>
      new Intl.DateTimeFormat("es-CL", {
        timeZone: zone,
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      }).format(t);
    const today=iso(new Date());
    const chosen=selectedDate||today;
    const offset=Math.round((Date.parse(chosen)-Date.parse(today))/86400000);
    const base = Date.parse(today + "T12:00Z")+Math.floor(offset/7)*7*86400000;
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
    const index = Math.max(0,dates.indexOf(chosen));
    calendar.value=dates[index];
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
    let overview=el.querySelector(".solWeek");
    if(!overview){overview=document.createElement("div");overview.className="solWeek";overview.style.cssText="display:grid;grid-template-columns:repeat(auto-fit,minmax(105px,1fr));gap:8px;margin:12px 0";const weekly=document.createElement("details");weekly.className="solWeekly";const summary=document.createElement("summary");summary.textContent="Ver actividad de los 7 días";weekly.append(summary,overview);box.after(weekly);}
    overview.replaceChildren();
    week.forEach((w,i)=>{const b=document.createElement("button");b.type="button";b.style.cssText="padding:10px 5px;margin:0;min-width:0;border:1px solid currentColor;"+(i===index?"outline:2px solid #55a99b;":"");const d=document.createElement("small");d.textContent=new Intl.DateTimeFormat("es-CL",{weekday:"short",day:"numeric",month:"numeric",timeZone:zone}).format(bounds[i]+43200000);const level=document.createElement("strong");level.textContent=labels[w.level];level.style.display="block";b.append(d,level);b.setAttribute("aria-pressed",String(i===index));b.onclick=()=>{day.value=i;day.onchange();};overview.append(b);});

    const start = bounds[index],
      end = bounds[index + 1],
      { sun, events, bars, level } = week[index];
    const fmt = (t) =>
      clock(t) + (t < start ? " (−1 día)" : t >= end ? " (+1 día)" : "");
    const periods = events.map(e=>({...e,a:e.t-e.r*3600000,b:e.t+e.r*3600000}));
    const following = chosen===today ? (week[index+1] || solunar(lat,lon,end,midnight(iso(end+36*3600000)))) : null;
    const upcoming = periods.concat((following?.events || []).map(e=>({...e,a:e.t-e.r*3600000,b:e.t+e.r*3600000})).filter(e=>e.a>=end));
    const kind=e=>e.r===1?'Mayor':'Menor';
    const eventName=e=>e.name==='Salida'?'Salida de la luna':e.name==='Puesta'?'Puesta de la luna':e.name;
    const x=t=>16+328*(t-start)/(end-start);
    const rise=sun.find(e=>e.name==='Amanecer'),set=sun.find(e=>e.name==='Atardecer');
    const duration=t=>{const m=Math.ceil(t/60000);return Math.floor(m/60)+' h '+m%60+' min'};
    function draw() {
      const now=Date.now(), current=now>=start && now<end;
      const active=current && periods.find(e=>e.a<=now && now<e.b);
      const next=current && upcoming.find(e=>e.a>now);
      const rating=current?[60,70,80].filter(n=>bars[Math.floor(48*(now-start)/(end-start))]>=n).length:level;
      const fish=n=>n?Array.from({length:n},()=>'<svg class="fishMark" viewBox="0 0 48 36" aria-hidden="true"><path d="M3 18 Q10 10 18 8 Q25 1 34 7 L28 10 Q34 13 37 16 L45 12 L45 24 L37 20 Q32 25 27 27 L30 32 Q22 33 17 27 Q8 25 3 18Z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/><circle cx="12" cy="16" r="1.6" fill="currentColor"/></svg>').join(''):'—';
      box.innerHTML = `
        <div class="band">${current?'Estado actual · '+clock(now):'Previsión diaria'} · ${sea?'Mar':'Mosca'}</div>
        <div class="status"><div>${labels[rating]}<small>${active?kind(active)+' hasta '+fmt(active.b):current?'Fuera de período':'Máximo estimado'}</small></div><div class="pair">${fish(rating)}</div></div>
        ${next?`<div class="row"><div>Próximo período<small>${kind(next)} · ${fmt(next.a)}</small></div><b class="live">En ${duration(next.a-now)}</b></div>`:''}
        <div class="band">Actividad del día · ${labels[level]}</div>
        <div class="row"><div><small>↑ Amanecer</small>${rise?clock(rise.t):'—'}</div><div><small>↓ Atardecer</small>${set?clock(set.t):'—'}</div></div>
        <svg class="solChart" viewBox="0 0 360 196" role="img" aria-label="Actividad solunar estimada cada media hora, hora local">
          <defs><linearGradient id="solBars" gradientUnits="userSpaceOnUse" x1="0" y1="158" x2="0" y2="30"><stop stop-color="#54dfff"/><stop offset="1" stop-color="#ad70ff"/></linearGradient></defs>
          <rect x="16" y="10" width="328" height="148" fill="#091328"/>
          ${rise||set?`<rect x="${rise?x(rise.t):16}" y="10" width="${(set?x(set.t):344)-(rise?x(rise.t):16)}" height="148" fill="#314963"/>`:''}
          ${sun.map(e=>`<path d="M${x(e.t)} 10v148" stroke="#ffcf77" stroke-dasharray="3 3"/>`).join('')}
          ${[0,1,2,3,4].map(i=>`<path d="M16 ${158-i*37}h328" stroke="#ffffff30"/>`).join('')}
          ${bars.map((v,i)=>`<rect x="${17+i*328/48}" y="${158-v*1.48}" width="5" height="${v*1.48}" rx="2" fill="url(#solBars)"><title>${clock(start+i*(end-start)/48)} · ${v}/100</title></rect>`).join('')}
          ${Array.from({length:9},(_,i)=>`<text x="${16+i*41}" y="180" text-anchor="middle" fill="#c7dbef" font-size="12">${i===8?'24':clock(start+i*(end-start)/8).slice(0,2)}</text>`).join('')}
          ${current?`<path d="M${x(now)} 8v153" stroke="#ff4656" stroke-width="2"/><circle cx="${x(now)}" cy="10" r="4" fill="#ff4656"/>`:''}
        </svg>
        ${[1,.5].map(r=>`<div class="band">Períodos ${r===1?'mayores':'menores'}</div>${periods.filter(e=>e.r===r).map(e=>`<div class="row ${r===1?'major':'minor'} ${active===e?'live':''}"><div><b>${fmt(e.a)} – ${fmt(e.b)}</b><small>${eventName(e)}</small></div><div>${clock(e.t)}<small>${active===e?'En curso':r===1?'2 h':'1 h'}</small></div></div>`).join('')||'<div class="row">Sin períodos</div>'}`).join('')}
        <div class="band">Escala de actividad</div>
        ${labels.map((l,i)=>`<div class="row"><span>${l}</span><div class="pair">${fish(i)}</div></div>`).join('')}`;
    }
    draw();
    clearInterval(timer);
    timer = setInterval(() => {
      if (!el.hidden)
        iso(Date.now()) !== today ? render() : draw();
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
            ...(river ? [["river_discharge", "Caudal modelado de la cuenca"]] : []),
          ]),
    ];
    if (!sea) {
      env.closest("details").open=true;
      let advice=el.querySelector(".flyAdvice");
      if(!advice){
        advice=document.createElement("p");
        advice.className="flyAdvice";
        env.before(advice);
      }
      advice.textContent="Temperatura del agua sin medición verificada. "+(river
        ? "Río o estero · Prueba una ninfa en deriva natural junto a los cambios de corriente. Comprueba el nivel local antes de vadear."
        : "Agua dulce · En lagos y lagunas, explora los bordes de vegetación con un streamer y varía la profundidad.");
    }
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
    else if(river) fetchModel("flood-api", "flood", "river_discharge", "daily");
  }
  place.onchange = () => {
    note.textContent = "Selección manual";
    render();
    log();
  };
  day.onchange = () => {
    const label=day.selectedOptions[0]?.text.split(" · ")[0];
    if(label)selectedDate=label.split("/").reverse().join("-");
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
      if(id===serial)render();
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
        gpsCoords=c;
        search.value = "";
        options(distances.indexOf(Math.min(...distances)));
        note.textContent =
          "GPS · lugar más cercano · " +
          Math.round(Math.min(...distances)) +
          " km";
        render();
        log();
      },
      fail,
      { timeout: 9000 },
    );
  }
  el.querySelector(".solLocation button").onclick = gps;
  return () => {
    if (!opened) {opened=true; gps();} else render();
  };
}
