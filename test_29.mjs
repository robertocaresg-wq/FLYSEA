import assert from 'node:assert/strict';
import {licenseStatus} from './integracion/licencias.mjs';
import {forecastRisk,summarizeAlerts} from './integracion/alertas.mjs';
for(const [expiry,status] of [[null,'no registrada'],['2026-02-29','fecha no verificable'],['2026-01-01','vencida'],['2026-01-02','próxima a vencer'],['2026-02-01','próxima a vencer'],['2026-02-02','vigente']]){
 assert.equal(licenseStatus({expiry,today:'2026-01-02'}).status,status);
}
const now=Date.now(),checkedAt=new Date(now).toISOString();
const alert={issuer:'DMC',area:'Prueba',severity:'test',source:'https://www.meteochile.gob.cl/',issuedAt:checkedAt,validUntil:new Date(now+10000).toISOString()};
const check=changes=>summarizeAlerts({now,checkedAt,alerts:[{...alert,...changes}]}).active.length;
assert.equal(check({}),1);
assert.equal(check({source:'https://www.meteochile.gob.cl.example.com/'}),0);
assert.equal(check({validUntil:checkedAt}),0);
assert.equal(summarizeAlerts({alerts:[alert]}).active.length,0);
assert.match(forecastRisk([]),/Información parcial/);
for(const hazard of ['tormenta','Viento','Oleaje','Lluvia','Nevada','helada'])
 assert.ok(forecastRisk([{wind_speed_10m:41,weather_code:95,wave_height:2,rain:10,snowfall:1,temperature_2m:-1}]).includes(hazard));
console.log('Licencias, fuentes, caducidad y riesgos OK');

import {suggestsBothWaters} from './integracion/licencias.mjs';
for(const label of ["Mar y aguas continentales","Aguas continentales y marítimas","MAR / RÍOS Y LAGOS","Aguas marinas y continentales"])assert(suggestsBothWaters(label));
for(const label of ["Mar","Aguas continentales","No válida para mar y aguas continentales","Mar o aguas continentales",""])assert(!suggestsBothWaters(label));
