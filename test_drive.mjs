import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
let handler,enabled=false,shared=false;
const statuses=[],calls=[];
const reply=data=>Response.json(data);
const folder={id:'folder',ownedByMe:true,shared:false,trashed:false,mimeType:'application/vnd.google-apps.folder'};
const sample=JSON.stringify({points:[],files:[]});
const hash=Buffer.from(await webcrypto.subtle.digest('SHA-256',Buffer.from(sample))).toString('hex');
const ctx={Response,URL,URLSearchParams,AbortSignal,Blob,crypto:webcrypto,
  Deno:{serve:fn=>handler=fn,env:{get:k=>'mock-'+k}},
  fetch:async(url,opts)=>{
    calls.push(url);
    if(url.endsWith('/fs_backup'))return reply({enabled,owner:'user',changed:'now'});
    if(url.endsWith('/fs_backup_report')){
      assert.equal(opts.headers.Authorization,'Bearer mock-SUPABASE_SERVICE_ROLE_KEY');
      statuses.push(JSON.parse(opts.body).outcome);
      return reply(true);
    }
    if(url.includes('oauth2.googleapis.com'))return reply({access_token:'mock'});
    assert.equal(opts.headers.Authorization,'Bearer mock');
    if(url.includes('upload/'))return reply({...folder,id:'copy',parents:['folder'],sha256Checksum:hash});
    if(url.includes('files?fields=')){
      const query=new URL(url).searchParams.get('q');
      return reply({files:query.includes("name='user'")?[{...folder,parents:[query.split("'")[1]]}]:[]});
    }
    return reply({...folder,shared});
  }};
vm.runInNewContext(readFileSync('supabase/functions/central-backup/index.js','utf8'),ctx);
const run=()=>handler(new Request('https://example.test/?kind=journal',{method:'POST',headers:{authorization:'Bearer mock-user'},body:sample}));
assert.equal((await run()).status,403);
assert.equal(calls.length,1);
enabled=shared=true;
assert.equal((await run()).status,503);
assert(!calls.some(x=>x.includes('upload/')));
shared=false;
assert.equal((await run()).status,200);
assert.equal(statuses.at(-1),'Verificado');
assert.equal(calls.filter(x=>x.includes('upload/')).length,1);
console.log('Consentimiento, privacidad, renovación simulada y verificación correctos');
