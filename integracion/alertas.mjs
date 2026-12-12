// Módulo independiente; no conectado aún a proveedores.
export const sources = Object.freeze({
 DMC:"https://www.meteochile.gob.cl/",
 DGA:"https://dga.mop.gob.cl/",
 DIRECTEMAR:"https://www.directemar.cl/",
 SENAPRED:"https://senapred.cl/"
});
export function summarizeAlerts({alerts=[], checkedAt=null, coverageComplete=false, now=Date.now(), maxAgeMs=3600000}={}) {
 const checked=Date.parse(checkedAt);
 const fresh=Number.isFinite(checked)&&checked<=now&&now-checked<=maxAgeMs;
 const active=alerts.filter(a=>a && Object.hasOwn(sources,a.issuer)&&typeof a.area==="string"&&a.area.trim()&&typeof a.source==="string"&&Number.isFinite(Date.parse(a.issuedAt))&&Date.parse(a.issuedAt)<=now&&Date.parse(a.validUntil)>now).map(a=>({...a,kind:"aviso atribuido a organismo; requiere validación del proveedor"}));
 return {status:!fresh?"desactualizado":active.length?"avisos disponibles":coverageComplete?"sin avisos recibidos":"cobertura incompleta",active,checkedAt,warning:"La ausencia de avisos no garantiza condiciones seguras. Verificar condiciones locales y fuentes oficiales."};
}
export function localRisk({windKmh=null, thunder=false, navigationRestricted=false}={}) {
 const risks=[];
 if(thunder===true) risks.push("Tormenta eléctrica reportada");
 if(navigationRestricted===true) risks.push("Restricción de navegación reportada");
 if(Number.isFinite(windKmh)&&windKmh>=40) risks.push("Viento fuerte: umbral preventivo orientativo, no oficial");
 return {kind:"estimación preventiva",risks,windKnown:Number.isFinite(windKmh)&&windKmh>=0};
}
