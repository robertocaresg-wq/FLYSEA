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
    regional: "https://www.subpesca.cl/portal/615/articles-122844_documento.pdf",
    calc: "https://www.subpesca.cl/portal/615/articles-131189_documento.pdf",
    basins: "https://www.subpesca.cl/portal/615/articles-131010_documento.pdf",
    aysen: "https://www.subpesca.cl/portal/615/articles-128480_documento.pdf",
    current: "https://www.subpesca.cl/portal/normativa/Actividades-Reguladas/Pesca-recreativa/",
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
  // Sernapesca, compendio 2026–27, anexo pp. 12–13. No deducir un taxón
  // protegido a partir de nombres ambiguos como «pejerrey» o «tollo».
  const nativeTaxa = [
    ["Bagre", "Diplomystes camposensis"],
    ["Bagrecito", "Bullockia maldonadoi"],
    ["Bagrecito", "Trichomycterus aerolatus"],
    ["Bagrecito", "Trichomycterus chiltoni"],
    ["Bagrecito", "Trichomycterus rivulatus"],
    ["Bagrecito", "Trichomycterus chungaraensis"],
    ["Bagrecito", "Trichomycterus laucaensis"],
    ["Bagre grande", "Nematogenys inermis"],
    ["Carmelita", "Percilia gillissi"],
    ["Carmelita de Concepción", "Percilia irwini"],
    ["Cauque del Maule", "Odontesthes mauleanum"],
    ["Cauque del norte", "Odontesthes brevianalis"],
    ["Karachi", "Orestias agassi"],
    ["Karachi", "Orestias ascotanensis"],
    ["Karachi", "Orestias chungarensis"],
    ["Karachi", "Orestias laucaensis"],
    ["Karachi", "Orestias parinacotensis"],
    ["Lamprea de agua dulce", "Mordacia lapicida"],
    ["Pejerrey", "Basilichthys semotilus"],
    ["Pejerrey del norte", "Basilichthys microlepidotus"],
    ["Peladilla", "Aplochiton taeniatus"],
    ["Peladilla", "Aplochiton zebra"],
    ["Pocha", "Cheirodon pisciculus"],
    ["Pocha de Los Lagos", "Cheirodon galusdae"],
    ["Pocha del sur", "Cheirodon australe"],
    ["Pochita", "Cheirodon kiliana"],
    ["Puye chico", "Galaxias globiceps"],
    ["Tollo", "Diplomystes chilensis"],
    ["Tollo de agua dulce", "Diplomystes nahuelbutaensis"],
    ["Trucha negra", "Percichthys melanops"]
  ];
  const license = "Porta licencia vigente para el ambiente. Exención para chilenos o extranjeros residentes menores de 12 años, mayores de 65 o inscritos en el Registro Nacional de la Discapacidad. Acredita tu condición.";
  const north = ["arica y parinacota","tarapaca","antofagasta","atacama","coquimbo"];
  const central = [...north,"valparaiso","metropolitana","o'higgins","maule"];
  const south = ["nuble","biobio","la araucania","los rios","los lagos"];
  const aliases = new Map([
    ["pejegallo","peje gallo"],["trucha de arroyo","trucha fontinalis"],
    ["trucha cafe","trucha fario"],["trucha arco iris","trucha arcoiris"],
    ["lenguado comun","lenguado"],["trucha marron","trucha fario"],
    ["paralichthys microps","lenguado de ojo chico"],["hippoglossina macrops","lenguado de ojo grande"],
    ["odontesthes bonariensis","pejerrey argentino"],["percichthys trucha","percatrucha"]
  ]);
  function evaluateRules(p) {
    const raw=norm(taxon(p.species)?.[0] || p.species);
    const s=aliases.get(raw)||raw;
    const region=norm(p.region).replace(/^region (de |del )?/,"").replace("’","'")
      .replace(/^magallanes .*/,"magallanes").replace(/^aysen .*/,"aysen");
    const site=norm(p.site||p.sector).split(" · ")[0].replace(/^(rio|lago|laguna) /,"");
    const law={state:"Veda local sin verificar",days:"Plazos sin verificar",details:[],links:[],fields:{}};
    const f=law.fields, add=t=>law.details.push(t);
    const date=p.date;
    if(!p.chile || !s || !/^\d{4}-\d\d-\d\d$/.test(date) ||
       !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0,10)!==date) return law;
    if(!p.water || /estuario|desembocadura al mar/i.test(p.water)){
      add("Confirma la delimitación marítima o continental y la resolución de la desembocadura. No se extrapolan las reglas de mar o río.");
      return law;
    }
    const md=date.slice(5), year=+date.slice(0,4);
    const days=until=>Math.round((Date.parse(until)-Date.parse(date))/86400000);
    const countdown=(n,label)=>n+(n===1?" día ":" días ")+label;
    const season=(start,end,quota,gear)=>{
      const closed=date<start||date>end;
      Object.assign(f,{start,end,quota,gear});
      law.state=closed?"Fuera de temporada":"Período de referencia · verificar tramo y restricciones";
      if(!closed)law.days=countdown(days(end)+1,"hasta el cierre");
      else if(date<start)law.days=countdown(days(start),"hasta el inicio");
    };
    const release=()=>{
      f.release="Obligatoria";f.quota="0 retenidos";
      if(law.state!=="Fuera de temporada")law.state="Devolución obligatoria";
    };
    const fishWater=p.mode==="fly";
    if(fishWater && date>="2026-10-06" && date<="2046-10-05"){
      const match=nativeTaxa.find(([name,latin])=>norm(latin)===s||(!["pejerrey","tollo","bagre"].includes(s)&&norm(name)===s));
      if(match){
        law.state="En veda · pesca prohibida incluso con devolución";
        f.veda="06/10/2026 al 05/10/2046";
        add("DEXE202600181 · "+match[0]+" · todas las aguas terrestres de Chile. Consulta el anexo por nombre científico.");
        return law;
      }
      add("DEXE202600181 · 30 especies nativas protegidas hasta el 05/10/2046. Confirma el nombre científico en el anexo antes de pescar.");
    }
    if(p.water==="Desembocadura en lago o río"){
      add("Revisa los radios de protección, horarios y límites de la desembocadura.");
      return law;
    }
    if(date<"2026-01-01"||date>"2027-12-31"){
      add("Fecha fuera del período revisado. Consulta las normas aplicables a esa fecha.");
      return law;
    }
    if(p.mode==="sea"){
      if(Object.hasOwn(limits,s)){
        law.links.push("sub");
        add("Res. Ex. 443/2025 · Aguas marinas. Máximo conjunto de 10 ejemplares por jornada de 24 horas para las especies de la resolución. Libera los excedentes.");
        f.quota=limits[s]+" por jornada";
        f.gear="Aparejos de uso personal";
        if(!limits[s])release();
      }
      if(s==="corvina"){
        Object.assign(f,{start:"1 de diciembre",end:"30 de septiembre",veda:"1 de octubre al 30 de noviembre",size:"Sin mínimo según el compendio"});
        add("D.E. 599 y 758 de 2015 · área marítima de Arica y Parinacota a Magallanes.");
        if(md>="10-01"&&md<="11-30"){
          law.state="En veda · corvina";
          law.days=countdown(days(year+"-12-01"),"hasta fin de veda");
        }
      }
      if(s==="lenguado"){
        f.size="40 cm de longitud total · lenguado común (Paralichthys sp.)";
        add("Confirma la especie. Hay medidas específicas para lenguados de ojo chico y ojo grande.");
        if(+p.length>0 && +p.length<40)law.state="Bajo talla para lenguado común · devolver";
      }
      if(s==="lenguado de ojo chico"){
        add("Paralichthys microps · el compendio indica 30 cm (Res. 1447/2010) y 40 cm para Paralichthys sp. (Res. 443/2025). Confirma el criterio con Sernapesca antes de retener.");
        law.links.push("sub");
      }
      if(s==="lenguado de ojo grande")add("Hippoglossina macrops · Res. 3044/2019 dejó sin efecto la talla de la Res. 1447/2010. Comprueba medidas posteriores.");
      if(s==="jurel" && [...central,...south].includes(region)){
        f.size="26 cm de longitud de horquilla";
        add("Arica y Parinacota a Los Lagos · Res. 1665/2012. Mide hasta la horquilla de la cola.");
      }
      if(s==="cojinoba del norte" && north.includes(region)){
        f.veda="1 al 31 de agosto · D. 116/1998";
        if(["atacama","coquimbo"].includes(region))f.size="30 cm";
        if(md.startsWith("08"))law.state="En veda · cojinoba del norte";
      }
      if(s==="merluza comun"){
        const closed=md.startsWith("09");
        f.veda="1 al 30 de septiembre · D.E. 464/2016, hasta 2027";
        law.state=closed?"En veda · extracción prohibida":"Fuera de la veda de septiembre · verificar medidas locales";
        const next=md<"09-01"?year:year+1;
        if(closed)law.days=countdown(days(year+"-10-01"),"hasta fin de veda");
        else if(next<=2027)law.days=countdown(days(next+"-09-01"),"hasta inicio de veda");
        law.links.push("hake");
      }
      return law;
    }
    if(!fishWater)return law;
    if(s==="puye"){
      f.veda="Enero y febrero · D. 390/1981";
      add("Galaxias y Brachigalaxias. El puye chico tiene protección especial. Verifica el taxón.");
      if(md<"03-01")law.state="En veda · extracción prohibida";
    }
    if(["pejerrey chileno","pejerrey de agua dulce","pejerrey argentino"].includes(s)){
      const arg=s==="pejerrey argentino";
      const flowing=[...central,"nuble","biobio"].includes(region);
      if(arg && !((flowing && ["Río","Estero"].includes(p.water)) ||
         ["la araucania","los rios","los lagos","aysen","magallanes"].includes(region))){
        if(flowing&&["Lago","Laguna"].includes(p.water)){
          f.quota="73 por jornada";add("D. 211/1984 · pejerrey argentino en aguas calmadas, Arica y Parinacota a Biobío. Todo el año según esta medida.");
        }else add("D. 211/1984 · confirma región y tipo de agua para aplicar la excepción de aguas calmadas.");
      }else if(s==="pejerrey de agua dulce"){
        add("Identifica la especie. Hay pejerreyes protegidos y el argentino tiene excepciones según la región y el tipo de agua.");
      }else{
        f.veda="16 de agosto al 15 de diciembre · D. 211/1984";
        f.quota=(arg?73:15)+" por jornada fuera de veda";
        if(md>="08-16"&&md<="12-15")law.state="En veda · pejerrey";
      }
    }
    if(date<"2026-09-01" || date>"2027-08-31"){
      add("Para otras temporadas continentales consulta la resolución del lugar y año.");
      return law;
    }
    if(region==="los rios"){
      law.links.push("regional");
      add("Los Ríos · Res. 04/2024. Prohibida la pesca entre las 22:00 y las 06:00. Comprueba excepciones por tramo.");
      if(p.time && (p.time>="22:00"||p.time<"06:00"))law.night=true;
    }
    if(region==="la araucania")law.links.push("basins");
    if(region==="la araucania")add("Res. 2011/2026 · prohibida la pesca continental desde una hora después de la puesta del sol hasta una hora antes de su salida.");
    const salmonid=/^(trucha (arcoiris|fario|fontinalis)|salmon (chinook|coho|atlantico))$/.test(s);
    const gear="Una caña, señuelo artificial, un anzuelo simple o triple y plomada de hasta 100 g";
    const quota="3 ejemplares o 15 kg, lo primero que ocurra";
    const chinook=s==="salmon chinook";
    if(s==="percatrucha"){
      f.start="1 de enero";f.end="15 de abril";f.quota=quota;f.gear=gear;
      if(md>"04-15")law.state="Fuera de temporada";
      add("D.S. 320/1981 · Percichthys trucha. Verifica zonas de devolución y restricciones nocturnas.");
    }
    if(!salmonid)return law;
    if(central.includes(region)||["nuble","biobio"].includes(region)){
      const early=["nuble","biobio"].includes(region);
      season(early?"2026-10-16":"2026-11-13","2027-05-02",quota,gear);
      add("D.S. 320/1981 y medidas regionales · prohibida la pesca desde embarcaciones de 21:00 a 06:00 a menos de 500 m de desembocaduras de ríos y esteros y desagües de lagos, lagunas y tranques.");
    }
    if(region==="la araucania"&&chinook&&p.water==="Río"&&["tolten","imperial"].includes(site)){
      season("2026-09-15","2027-03-31","1 ejemplar sin límite de peso","Aparejos autorizados de uso personal");
      law.links.push("rivers");
      add("En la fiscalización, máximo un chinook en posesión o transporte aunque hayas pescado varios días. Solo chinguillo para el izamiento. Confirma que no haya lesiones dorsales, ventrales o laterales.");
      f.area=site==="tolten"?"Cuenca del Toltén. Prohibido todo el año en el Allipén desde el puente Medina hacia el este de la cuenca.":"Cuenca del Imperial. Solo cauces principales y tramos definidos por la Res. 2011/2026. Verifica los límites de Cajón y del puente camino a Cunco.";
    }
    if(region==="los rios"){
      if(!["calcurrupe","huishue","gris","conaripe"].includes(site))add("Referencia regional para salmónidos · 09/10/2026 al 30/05/2027. Hay fechas, cupos y devoluciones especiales por río, lago y tramo. Ver páginas 6 y 7.");
      if(site==="calcurrupe"&&p.water==="Río"&&date>="2026-10-05"){
        const trout=["trucha arcoiris","trucha fario"].includes(s);
        season("2026-11-13","2027-05-02",chinook?"3 ejemplares sin límite de peso":quota,trout?"Señuelo simple y anzuelo sin rebarba":gear);
        law.links.push("calc");
        f.area="Res. 2256/2026 · río Calcurrupe y afluentes, incluidos radios de 1.000 m hacia el interior de los lagos Maihue y Ranco en su nacimiento y desembocadura.";
        if(trout){release();add("Devuelve cada trucha de inmediato, viva y en buenas condiciones al mismo lugar. Incluso en caso de mortalidad, devuelve el ejemplar al lugar de extracción.");}
      }
      if(site==="conaripe"&&p.water==="Río"&&s!=="trucha fontinalis"){
        season("2026-11-13","2027-05-02","1 salmón entre coho, atlántico y chinook","Solo mosca con señuelo simple sin rebarba");
        if(s.startsWith("trucha "))release();
        add("Res. 02/2020 · río Coñaripe y afluentes. Revisa los límites hacia Pellaifa y Calafquén.");
      }
      if(["san pedro","llanquihue","manio"].includes(site)&&p.water==="Río"){
        add("Res. 02/2020 · en tramos especiales rigen fechas, aparejos y devolución específicos. Verifica los límites en la página 7. La Res. 2387/2026 solo se aplicó al evento del 08/10/2026.");
      }
      if(["huishue","gris"].includes(site)&&p.water==="Lago"){
        season("2026-11-13","2027-05-02",null,"Solo mosca con señuelo simple sin rebarba");
        release();add("Res. 01/2025 · comuna de Lago Ranco. Verifica el cuerpo de agua y la desinfección del equipo.");
      }
    }
    const specialLake=p.water==="Lago" && ["llanquihue","rupanco","puyehue"].includes(site);
    const specialRiver=p.water==="Río" && ["puelo","rahue","maullin","pilmaiquen"].includes(site);
    if(region==="los lagos" && (specialLake || specialRiver)){
      const end=["puelo","rahue"].includes(site)?"2027-05-31":"2027-05-02";
      const early=date<"2026-11-13";
      season("2026-09-04",end,null,"Señuelo artificial con máximo un anzuelo simple sin rebarba");
      add("Hasta el 12/11/2026 rige devolución obligatoria en los tramos de apertura anticipada. Verifica delimitaciones, chinguillo, desinfección y prohibiciones en puentes.");
      if(early)release();
      if(site==="llanquihue")add("D. 224/1985 · las desembocaduras de Pescado y Sur tienen reglas específicas en un radio de 1.000 m. Comprueba la página 9.");
      add("Res. 2075/2025 y modificaciones · verifica tramo y afluentes. En Puyehue, revisa la prohibición de Las Compuertas y sus coordenadas antes de salir.");
      if(date>="2026-09-04"&&date<=end){
        add("Prohibida la pesca nocturna de 22:00 a 06:00.");
        if(early||s.startsWith("trucha "))release();
        else f.quota="1 salmón en conjunto entre atlántico, coho y chinook";
        if(p.time && (p.time>="22:00"||p.time<"06:00"))law.night=true;
      }
    }
    if(region==="los lagos" && !specialLake && !specialRiver){
      add("Consulta las páginas 8 y 9. Palena, Petrohué, Todos Los Santos y la cuenca del Puelo tienen reglas especiales. La prórroga de Petrohué de mayo de 2026 no acredita una extensión para 2027.");
    }
    if(region==="aysen"){
      law.links.push("aysen");
      add("Aysén · hay áreas de desove cerradas incluso con devolución. Confirma las coordenadas de protección y modificaciones de la Res. 3004/2024, páginas 9 a 11.");
      if(chinook){
        season("2026-10-12","2027-01-15","2 ejemplares sin límite de peso");
        f.veda="16 de enero al 11 de octubre";
        if(site==="paloma")release();
      }else if(["Río","Laguna","Lago"].includes(p.water)){
        season("2026-10-12","2027-05-06",quota);
        f.veda="7 de mayo al 11 de octubre";
        const river=p.water==="Río";
        if(site==="paloma" || (river ? date<"2026-12-01" || date>"2027-02-28" : date<"2026-11-10" || date>"2027-04-01"))release();
      }
    }
    if(region==="magallanes"){
      law.links.push("mag");
      if(["parrillar","el parrillar"].includes(site)&&p.water==="Laguna"&&s==="trucha fontinalis"){
        season("2026-10-16","2027-02-28",null,"Lanzamiento o mosca, un anzuelo sin rebarba");
        f.veda="1 de marzo al 15 de octubre, 2025–2028";
        release();
        if(md>="03-01"&&md<="10-15")law.state="En veda · Laguna Parrillar";
        add("Prohibida la pesca de 21:00 a 06:00.");
        if(p.time && (p.time>="21:00"||p.time<"06:00"))law.night=true;
      }else if(site==="fagnano"&&p.water==="Lago"){
        add("Lago Fagnano, sector chileno · todo el año según D.S. 320/1981. Verifica otras restricciones.");
        f.gear=gear;f.quota=quota;
      }else if(norm(p.commune)==="timaukel"&&((p.water==="Lago"&&["deseado","despreciado"].includes(site))||(p.water==="Río"&&["grande","blanco","garcia"].includes(site)))){
        season("2026-10-16","2027-04-14",null,"Señuelo simple y anzuelo sin rebarba");
        release();
      }else add("Magallanes · período general 16/10/2026 a 14/04/2027. Consulta las excepciones por cuerpo de agua antes de pescar.");
    }
    return law;
  }
  function rules(p){
    const law=evaluateRules(p);
    // La temporada no anula una prohibición. Nunca indicar un cupo positivo durante el cierre.
    if(/^(En veda|Fuera de temporada)/.test(law.state) || law.night){
      delete law.fields.quota;
      delete law.fields.gear;
    }
    if(law.night && !/En veda|Fuera de temporada/.test(law.state))law.state="Pesca prohibida en el horario indicado";
    if((law.fields.release || /^Bajo talla/.test(law.state)) && p.outcome==="Retención")law.details.unshift("La retención registrada contradice la obligación de devolución.");
    return law;
  }

  function showRules(host,p,law=rules(p)){
    if(!p.chile){
      text(host,"Ubicación en Chile sin confirmar. No se aplican reglas territoriales.");
      return;
    }
    const title=document.createElement("strong");
    title.textContent=law.state;
    host.append(title);
    if(law.days!=="Plazos sin verificar")text(host,law.days);
    if(p.chile){
      const grid=document.createElement("dl");
      grid.style.cssText="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,135px),1fr));gap:8px;margin:12px 0";
      for(const [key,label] of Object.entries({start:"Inicio de temporada",end:"Fin de temporada",veda:"Veda",size:"Talla mínima",quota:"Límite de captura",area:"Restricciones territoriales",release:"Devolución obligatoria",gear:"Aparejos autorizados"})){
        const value=law.fields[key];
        if(!value)continue;
        const cell=document.createElement("div"),dt=document.createElement("dt"),dd=document.createElement("dd");
        cell.style.cssText=(key==="area"||key==="gear"?"grid-column:1/-1;":"")+"border:1px solid #8886;border-radius:10px;padding:10px";
        dt.textContent=label;dt.style.fontWeight="600";
        dd.textContent=/^\d{4}-\d{2}-\d{2}$/.test(value)?value.split("-").reverse().join("/"):value;dd.style.margin="4px 0 0";
        cell.append(dt,dd);grid.append(cell);
      }
      if(grid.children.length)host.append(grid);
      if(law.fields.quota && !law.fields.release)text(host,"Cupo por pescador y jornada, sujeto a vedas y condiciones locales.");
      for(const line of law.details)text(host,line);
      if(p.mode==="fly"){
        const annex=document.createElement("details");
        annex.innerHTML="<summary>30 especies protegidas · anexo 2026–2046</summary>";
        for(const [common,latin] of nativeTaxa)text(annex,common+" · "+latin);
        host.append(annex);
      }
      const more=document.createElement("details");
      more.innerHTML="<summary>Licencia y medidas pendientes</summary>";
      text(more,license);
      text(more,"Las fechas, tallas, cupos, artes y zonas sin datos quedan sin verificar. Revisa áreas protegidas, cierres locales y cambios posteriores.");
      host.append(more);
    }
    text(host,"Chile · revisión documental del 13/12/2026. Cobertura parcial, sin actualización en vivo. Esta ficha no autoriza la pesca.");
    const labels={regional:"Los Ríos · Res. 04/2024",calc:"Calcurrupe · Res. 2256/2026",basins:"La Araucanía · Res. 2011/2026",aysen:"Aysén · modificación 75/2026",guide:"Sernapesca · medidas 2026–27 (PDF)",sub:"Subpesca · Res. 443/2025",mag:"Sernapesca · Magallanes",rivers:"Sernapesca · Toltén e Imperial",hake:"Sernapesca · merluza común",current:"Subpesca · consultar resoluciones"};
    for(const id of [...law.links,"guide","current"]){
      const link=document.createElement("a");
      link.href=sources[id];link.target="_blank";link.rel="noopener noreferrer";
      link.style.cssText="display:block;padding:7px 0;text-decoration:underline";
      link.textContent=labels[id]+" ↗";host.append(link);
    }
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
      "Referencia parcial · revisión 13/12/2026 · no autoriza la pesca",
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
      showRules(law,p,p.law);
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
  return { init, store, mediaUI, rules, showRules, nativeNames:nativeTaxa.map(t=>t[1]) };
})();
