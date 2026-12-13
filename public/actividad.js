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
 .sol p{color:inherit}\n .sol{background:var(--fs-bg,#101010)!important;color:var(--fs-fg,#fff)!important;padding:14px;border:1px solid var(--fs-border,#444)}\n .sol strong{color:inherit!important}.sol h3{font-size:21px;margin:22px 0 12px}.solDate{font-size:13px}.solState,.solPeriod{padding:15px 0;border-block:1px solid var(--fs-border,#444);text-align:center}.solMetrics{display:flex;justify-content:space-around;align-items:center;gap:8px;text-align:center}.solMetrics b{font-size:clamp(16px,5vw,25px);font-variant-numeric:tabular-nums}.sol small{display:block;color:var(--fs-muted,#aaa)}.sol .fishGroup{display:flex;justify-content:center;align-items:center;gap:3px}.sol svg.fishMark{width:40px;height:32px;display:inline-block;flex:none;max-width:100%;filter:none!important}.solLegend{display:grid;grid-template-columns:110px 1fr;align-items:center;padding:9px 0}.sol details{margin-top:18px;padding:12px}.sol .solChart{margin:12px 0}
 .solLocation,.solWeekly,.solContext{margin:10px 0;padding:10px 0;border-bottom:1px solid var(--fs-border,#444)} .solLocation summary,.solWeekly summary,.solContext summary{cursor:pointer;font-size:14px} .solNav button{width:auto!important;padding:9px!important;margin:0!important} .sol h3{font-size:17px;margin:16px 0 8px}.solState{padding:10px 0}.solChart{max-height:230px}.solNav input{margin:0!important} .activity-open .sol{padding:10px!important;margin:8px 0!important}.activity-open .sol header{min-height:0!important;height:auto!important;padding:0!important;margin:0!important;background:none!important;position:static!important}.activity-open .sol header strong{font-size:15px!important}.activity-open .sol header button{font-size:12px!important;padding:6px!important}.activity-open .solPlace{margin:4px 0!important}.activity-open .solLocation{margin:3px 0!important;padding:4px 0!important}.activity-open .solNav button{font-size:24px!important;min-width:38px!important}.activity-open .solDate{margin:5px 0!important}.activity-open .sol h3{margin:10px 0 5px!important}.activity-open .solState{padding:7px 0!important} .activity-open body>header,.activity-open>header{padding:8px 16px!important;min-height:0!important;position:static!important}.activity-open>header h1,.activity-open>header h2,.activity-open>header p,.activity-open>header a{display:none!important}.activity-open>header button{margin:0!important;padding:6px 12px!important;font-size:14px!important}.activity-open #panel{padding:0!important;margin:8px 0!important}.activity-open #panel details{padding:8px!important;margin:0!important;border-radius:8px!important}.activity-open #panel summary{font-size:12px!important}.activity-open .sol header{display:none!important}.activity-open .solDate{font-size:12px!important} </style><h2 style="font-size:21px;margin:8px 0 12px">Actividad de los peces</h2>
 <label class="solPlace"><select aria-label="Lugar de pesca"></select></label><details class="solLocation"><summary>Buscar otro lugar · GPS</summary><label>Buscar sector<input type="search" placeholder="Nombre del lugar"></label><button type="button">Usar GPS</button></details><small></small>
 <label hidden>Fecha de actividad<select></select></label><div class="solNav" style="display:flex;gap:8px;align-items:center"><button type="button" data-prev aria-label="Día anterior">‹</button><input type="date" aria-label="Elegir día completo" style="flex:1;min-width:0"><button type="button" data-next aria-label="Día siguiente">›</button></div><div class="sol"></div>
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
  box.after(locationLabel,locationDetails,note);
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
    function draw() {
      const now = Date.now(),
        current = now >= start && now < end;
      const fish=n=>n?Array.from({length:n},()=>'<svg class="fishMark" viewBox="0 0 48 36" aria-hidden="true"><path d="M3 18 Q10 10 18 8 Q25 1 34 7 L28 10 Q34 13 37 16 L45 12 L45 24 L37 20 Q32 25 27 27 L30 32 Q22 33 17 27 Q8 25 3 18Z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/><circle cx="12" cy="16" r="1.6" fill="currentColor"/></svg>').join(''):'—';
      const periods=events.map(e=>({...e,a:e.t-e.r*3600000,b:e.t+e.r*3600000})).sort((a,b)=>a.a-b.a);
      const active=current?periods.find(e=>e.a<=now&&e.b>now):null;
      const next=current?periods.find(e=>e.a>now):null;
      const focus=active||next;
      const duration=t=>{const m=Math.max(0,Math.ceil(t/60000));return Math.floor(m/60)+' h '+m%60+' min'};
      const eventName=e=>e.name==='Salida'?'Salida de la luna':e.name==='Puesta'?'Puesta de la luna':e.name;
      const x=t=>32+320*(t-start)/(end-start);
      const rise=sun.find(e=>e.name==='Amanecer'),set=sun.find(e=>e.name==='Atardecer');
      box.innerHTML = `<header><strong>Resumen diario</strong><button>${box.classList.contains("full")?"Cerrar":"Ampliar"}</button></header>
      <p class="solDate">${name.replaceAll("&","&amp;").replaceAll("<","&lt;")} · ${new Intl.DateTimeFormat('es-CL',{dateStyle:'full',timeZone:zone}).format(start)}</p>
      <svg class="solChart" viewBox="0 0 368 210" role="img" aria-label="Índice solunar estimado en intervalos de media hora">
      <rect x="32" y="10" width="320" height="160" rx="5" fill="currentColor" opacity=".06"/>
      ${rise&&set?`<rect x="${x(rise.t)}" y="10" width="${x(set.t)-x(rise.t)}" height="160" fill="currentColor" opacity=".12"/>`:''}
      ${[0,25,50,75,100].map(n=>`<path d="M32 ${170-n*1.6}h320" stroke="currentColor" opacity=".15"/>`).join('')}
      ${bars.map((v,i)=>`<rect x="${32+i*320/bars.length}" y="${170-v*1.6}" width="${320/bars.length-1.2}" height="${v*1.6}" rx="2" fill="currentColor" opacity=".78"><title>${clock(start+i*(end-start)/bars.length)} · ${v}/100</title></rect>`).join('')}
      ${[0,4,8,12,16,20,24].map(h=>`<text x="${32+h*320/24}" y="190" text-anchor="middle" fill="currentColor" font-size="10">${h===24?'24':clock(start+h*(end-start)/24).slice(0,2)} h</text>`).join('')}
      <text x="2" y="18" fill="currentColor" font-size="9">máx.</text><text x="2" y="170" fill="currentColor" font-size="9">mín.</text>
      ${current?`<path d="M${x(now)} 8v164" stroke="currentColor" stroke-width="2" stroke-dasharray="3 2"/><path d="M${x(now)-4} 177h8l-4 -6Z" fill="currentColor"/>`:''}</svg>
      <div class="solDateSlot"></div>
      <h3>${current?'Estado actual':'Previsión del día'}</h3>
      <div class="solState">${focus?`<small>${active?'En curso':'Siguiente período'} · ${focus.r===1?'Mayor':'Menor'}</small><div class="solMetrics"><div><b>${fmt(focus.a)}</b><small>Inicio</small></div><div class="fishGroup">${fish(focus.r===1?2:1)}</div><div><b>${fmt(focus.b)}</b><small>Fin</small></div></div><p>${eventName(focus)} · ${duration((active?focus.b:focus.a)-now)} ${active?'para finalizar':'para comenzar'}</p>`:'<p>Consulta los períodos del día en el detalle inferior.</p>'}</div>
      <h3>Actividad del día</h3><div class="solMetrics"><div><b>${rise?clock(rise.t):'—'}</b><small>Amanecer</small></div><div><b>${set?clock(set.t):'—'}</b><small>Atardecer</small></div></div>

      <div class="solState"><div class="fishGroup">${fish(level)}</div><b>${labels[level]}</b><small>Actividad estimada del día</small></div>
      <details><summary>Horarios de todos los períodos</summary>${periods.map((e,i)=>`<div class="solPeriod"><small>${e.t<start?'Período del día anterior':'Período '+(i+1)}</small><div class="solMetrics"><div><b>${fmt(e.a)}</b><small>Inicio</small></div><div><b>${fmt(e.b)}</b><small>Fin</small></div><div class="fishGroup">${fish(e.r===1?2:1)}</div></div><p>Período ${e.r===1?'mayor':'menor'} · ${eventName(e)}</p></div>`).join('')}</details>
      <details><summary>Ayuda · escala de actividad</summary>${labels.map((l,i)=>`<div class="solLegend"><span class="fishGroup">${fish(i)}</span><span>${l}</span></div>`).join('')}<p>La teoría solunar estima ventanas de actividad a partir de eventos lunares y solares. No mide peces ni garantiza capturas.</p></details>`;
      box.querySelector(".solDateSlot").append(nav);
      box.querySelector("button").onclick = () => {
        box.classList.toggle("full");
        draw();
      };
    }
    draw();
    clearInterval(timer);
    timer = setInterval(() => {
      if (!el.hidden)
        !selectedDate && iso(Date.now()) !== dates[0] ? render() : draw();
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
