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
 const months="ene feb mar abr may jun jul ago sep oct nov dic".split(" ");
 let t=text.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase()
   .replace(/\s+/g," ").replace(/[–—]/g,"-")
   .replace(/\b(\d{1,2})[ .\/-]+(?:de )?([a-z]{3,10})[ .\/-]+(?:del? )?(\d{4})\b/g,
     (all,d,m,y)=>months.includes(m.slice(0,3))?d+"/"+(months.indexOf(m.slice(0,3))+1)+"/"+y:all)
   .replace(/(\d)\s*([./-])\s*(?=\d)/g,"$1$2");
 const date="(\\b(?:\\d{1,2}[./-]\\d{1,2}[./-]\\d{4}|\\d{4}[./-]\\d{1,2}[./-]\\d{1,2})\\b)";
 const iso=value=>{
   const parts=value.split(/[./-]/);
   if(parts[0].length!==4)parts.reverse();
   return parts.map(n=>n.padStart(2,"0")).join("-");
 };
 const starts=new Set(),ends=new Set();
 const sep="\\s*[:.-]?\\s*";
 const startLabel="(?:fecha (?:de )?inicio(?: de vigencia)?|inicio (?:de )?vigencia|desde(?: el)?)";
 const endLabel="(?:fecha (?:de )?)?(?:vencimiento|termino|expiracion|fin|hasta(?: el)?)(?: de vigencia)?";
 const read=(label,set)=>{
   for(const m of t.matchAll(new RegExp("\\b"+label+sep+date,"g")))set.add(iso(m[1]));
 };
 t=t.replace(new RegExp("\\b"+startLabel+sep+endLabel+sep+date+"\\s+"+date,"g"),"desde $1 hasta $2");
 read(startLabel,starts);
 read(endLabel,ends);
 const range="(?:vigencia(?: de la licencia)?|vigente|valid[ao]|validez|desde)"+sep+"(?:(?:desde|del?) (?:el )?)?";
 const between="(?:\\s+(?:a|al|hasta)(?: el)?\\s+|\\s*-\\s*)";
 { const pattern=range+date+between+date;
   for(const m of t.matchAll(new RegExp("\\b"+pattern,"g"))){
     starts.add(iso(m[1]));ends.add(iso(m[2]));
   }
 }
 const unique=set=>set.size===1&&validDate([...set][0])?[...set][0]:null;
 const start=unique(starts),expiry=unique(ends);
 if(starts.size>1||ends.size>1||(start&&expiry&&start>expiry))return {start:null,expiry:null};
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
