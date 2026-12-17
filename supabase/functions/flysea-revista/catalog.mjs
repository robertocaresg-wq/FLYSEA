export const folder='1IpEs0B4nBtxzA-ctKAsguqnnUqQyiC9Q';
export function catalog(files,today=new Date().toISOString().slice(0,10)){
 const editions=new Map();
 for(const file of files){
  const match=/^FLYSEA\s*-\s*Volumen\s+(\d{3,6})\s*-\s*(\d{4}-\d\d-\d\d)\.pdf$/i.exec(file.name);
  if(!match||!/^[-\w]{10,200}$/.test(file.id))continue;
  const [,number,date]=match,volume=Number(number);
  if(!volume||date>today||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)continue;
  if(volume===2&&date!=='2026-12-17')continue;
  if(!editions.has(volume)||file.id<editions.get(volume).file_id)
    editions.set(volume,{volume,published:date,file_id:file.id});
 }
 return [...editions.values()].sort((a,b)=>b.published.localeCompare(a.published)||b.volume-a.volume);
}

// La vista anónima de Drive solo incluye archivos públicos de la carpeta.
export function publicFiles(html){
 const files=[];
 for(const [,id,body] of html.matchAll(/<a href="https:\/\/drive\.google\.com\/file\/d\/([\w-]+)\/view[^"]*"[^>]*>([\s\S]*?)<\/a>/g)){
  const name=body.match(/class="flip-entry-title">([^<]+)</)?.[1];
  if(name&&body.includes("application/pdf"))files.push({id,name});
 }
 return files;
}
