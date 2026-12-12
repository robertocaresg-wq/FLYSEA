// Fechas civiles de Chile, sin afirmar verificación oficial.
function validDate(s){if(typeof s!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;const d=new Date(s+"T00:00:00Z");return Number.isFinite(+d)&&d.toISOString().slice(0,10)===s;}
export function licenseStatus({expiry=null,today,warningDays=30}={}){
 const base={verification:"no verificada oficialmente",officialPortal:"https://www.sernapesca.cl/"};
 if(!expiry)return {...base,status:"no registrada"};
 if(!validDate(expiry)||!validDate(today))return {...base,status:"fecha no verificable"};
 const days=Math.round((Date.parse(expiry)-Date.parse(today))/86400000);
 return {...base,days,status:days<0?"vencida":days<=warningDays?"por vencer":"vigente según fecha registrada"};
}
export function legalStatus({rules=[],coverageVerified=false,sourceFresh=false}={}){
 if(!coverageVerified||!sourceFresh)return {status:"no verificado",message:"Consultar normativa oficial vigente antes de pescar."};
 if(rules.some(r=>r.applicable===true&&r.prohibited===true))return {status:"restricción registrada",message:"Revisar resolución oficial aplicable."};
 return {status:"consultar normativa",message:"No se certifica autorización de pesca mediante este módulo."};
}
