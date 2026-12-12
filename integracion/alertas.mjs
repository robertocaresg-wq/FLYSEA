export const sources = Object.freeze({
 DMC:"https://www.meteochile.gob.cl/",
 DGA:"https://dga.mop.gob.cl/",
 DIRECTEMAR:"https://www.directemar.cl/",
 SENAPRED:"https://senapred.cl/"
});
export function summarizeAlerts({alerts=[], checkedAt=null, coverageComplete=false, now=Date.now(), maxAgeMs=3600000}={}) {
 const checked=Date.parse(checkedAt);
 const fresh=Number.isFinite(checked)&&checked<=now&&now-checked<=maxAgeMs;
 const active=(fresh && Array.isArray(alerts)?alerts:[]).filter(a=>a && Object.hasOwn(sources,a.issuer)&&typeof a.area==="string"&&a.area.trim()&&typeof a.source==="string"&&a.source.startsWith(sources[a.issuer])&&a.severity?.trim?.()&&Date.parse(a.issuedAt)<=checked&&Number.isFinite(Date.parse(a.issuedAt))&&Date.parse(a.issuedAt)<=now&&Date.parse(a.validUntil)>now).map(a=>({...a,kind:"aviso atribuido a organismo; requiere validación del proveedor"}));
 return {status:!fresh?"desactualizado":active.length?"avisos disponibles":coverageComplete?"sin avisos recibidos":"cobertura incompleta",active,checkedAt,warning:"La ausencia de avisos no garantiza condiciones seguras. Verificar condiciones locales y fuentes oficiales."};
}
export function localRisk({windKmh=null, thunder=false, navigationRestricted=false}={}) {
 const risks=[];
 if(thunder===true) risks.push("Posible tormenta eléctrica");
 if(navigationRestricted===true) risks.push("Restricción de navegación reportada");
 if(Number.isFinite(windKmh)&&windKmh>=40) risks.push("Viento fuerte: umbral preventivo orientativo, no oficial");
 return {kind:"estimación preventiva",risks,windKnown:Number.isFinite(windKmh)&&windKmh>=0};
}

export function forecastRisk(rows) {
 const risks=new Set();
 for(const r of rows){
   for(const risk of localRisk({windKmh:r.wind_speed_10m,thunder:[95,96,99].includes(r.weather_code)}).risks) risks.add(risk);
   if(r.rain>=10) risks.add("Lluvia intensa (≥10 mm/h)");
   if(r.snowfall>0) risks.add("Nevada");
   if(Number.isFinite(r.temperature_2m)&&r.temperature_2m<=0) risks.add("Posible helada");
   if(r.wave_height>=2) risks.add("Oleaje elevado (≥2 m)");
 }
 return "Estimación preventiva · Open-Meteo · consulta "+new Date().toLocaleString("es-CL")+" · "+([...risks].join(" · ")||"Información parcial")+" · Verifica avisos, caudales y cierres oficiales. No se garantiza seguridad.";
}
