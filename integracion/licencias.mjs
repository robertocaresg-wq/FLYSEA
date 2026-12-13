// Fechas civiles de Chile, sin afirmar verificación oficial.
function validDate(s){if(typeof s!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;const d=new Date(s+"T00:00:00Z");return Number.isFinite(+d)&&d.toISOString().slice(0,10)===s;}
export function licenseStatus({expiry=null,start=null,today,warningDays=30}={}){
 const base={verification:"no verificada oficialmente",officialPortal:"https://pescarecreativa.sernapesca.cl/"};
 if(!expiry)return {...base,status:"no registrada"};
 if(!validDate(expiry)||!validDate(today))return {...base,status:"fecha no verificable"};
 if(start&&(!validDate(start)||start>expiry))return {...base,status:"fecha no verificable"};
 if(start&&today<start)return {...base,status:"aún no vigente"};
 const days=Math.round((Date.parse(expiry)-Date.parse(today))/86400000);
 return {...base,days,status:days<0?"vencida":days<=warningDays?"próxima a vencer":"vigente"};
}
export function legalStatus({rules=[],coverageVerified=false,sourceFresh=false}={}){
 if(!coverageVerified||!sourceFresh)return {status:"no verificado",message:"Consultar normativa oficial vigente antes de pescar."};
 if(rules.some(r=>r.applicable===true&&r.prohibited===true))return {status:"restricción registrada",message:"Revisar resolución oficial aplicable."};
 return {status:"consultar normativa",message:"No se certifica autorización de pesca mediante este módulo."};
}

export function extractLicenseDates(text){
 const t=text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ').toLowerCase();
 const date='(\\d{1,2}[./-]\\d{1,2}[./-]\\d{4}|\\d{4}-\\d{2}-\\d{2})';
 const read=label=>{const matches=[...t.matchAll(new RegExp('(?:'+label+')\\s*[:–-]?\\s*'+date,'g'))].map(m=>{const a=m[1].split(/[./-]/);return a[0].length===4?a.join('-'):[a[2],a[1].padStart(2,'0'),a[0].padStart(2,'0')].join('-')}).filter(validDate);const u=[...new Set(matches)];return u.length===1?u[0]:null};
 const ranges=[...t.matchAll(new RegExp('vigencia\\s*[:]?\\s*'+date+'\\s*(?:hasta|al|a)\\s*'+date,'g'))];
 const iso=s=>{const a=s.split(/[./-]/);return a[0].length===4?a.join('-'):[a[2],a[1].padStart(2,'0'),a[0].padStart(2,'0')].join('-')};
 const pairs=[...new Set(ranges.map(m=>iso(m[1])+'|'+iso(m[2])))];
 if(pairs.length===1){const [start,expiry]=pairs[0].split('|');if(validDate(start)&&validDate(expiry)&&start<=expiry)return {start,expiry};}
 if(pairs.length>1)return {start:null,expiry:null};
 const start=read('fecha de inicio(?: de vigencia)?|inicio de vigencia|vigente desde|valida desde|vigencia desde');
 const expiry=read('fecha de vencimiento|fecha de termino(?: de vigencia)?|fecha de expiracion|vigente hasta|valida hasta|vigencia hasta|vencimiento');
 return {start,expiry};
}

// Solo propone la selección. La persona confirma la cobertura al guardar.
export function suggestsBothWaters(text){
 const s=text.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/\s+/g," ");
 const sea="(?:aguas? )?(?:maritimas?|marinas?|mar|de mar)";
 const inland="(?:aguas? )?(?:continentales?|dulces?|rios? y lagos?)";
 const join=" *(?:y|e|/|\\+|,|-) *";
 if(/\b(no valida|excluye|excepto|sin cobertura|solo|unicamente)\b/.test(s))return false;
 return new RegExp("\\b(?:"+sea+join+inland+"|"+inland+join+sea+")\\b").test(s);
}
