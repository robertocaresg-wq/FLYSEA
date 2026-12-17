import assert from 'node:assert/strict';
import {catalog,publicFiles} from './supabase/functions/flysea-revista/catalog.mjs';
const pdf=(id,volume,date)=>({name:'FLYSEA - Volumen '+volume+' - '+date+'.pdf',id});
const two=pdf('1234567890','002','2026-12-17');
const files=[pdf('1234567891','001','2026-12-10'),two,{...two,id:'2345678901'},
 pdf('1234567893','003','2026-12-18'),pdf('1234567894','004','2026-02-30'),
 {...pdf('1234567895','005','2026-12-17'),name:'Borrador.pdf'}];
assert.deepEqual(catalog(files,'2026-12-17').map(i=>i.volume),[2,1]);
assert.deepEqual(catalog(files,'2026-12-18').map(i=>i.volume),[3,2,1]);
assert.deepEqual(catalog(files,'2026-12-17'),catalog(files.reverse(),'2026-12-17'));
assert.deepEqual(catalog([{...two,name:'FLYSEA - Volumen 002 - 2026-12-16.pdf'}]),[]);
assert.deepEqual(publicFiles('<a href="https://drive.google.com/file/d/1234567890/view"><img src="application/pdf"><div class="flip-entry-title">'+two.name+'</div></a>'),[two]);
