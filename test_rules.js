const fs = require("node:fs");
const vm = require("node:vm");
const assert = require("node:assert/strict");
const rules = vm.runInNewContext(
  fs.readFileSync("public/capture.js", "utf8") + "\nCapture.rules",
);
const sea = {
  mode: "sea",
  water: "Playa",
  chile: true,
  species: "Merluza común",
  date: "2026-09-01",
};
assert.match(rules(sea).state, /En veda/);
assert.match(rules({ ...sea, date: "2026-08-31" }).days, /^1 día/);
assert.match(rules({ ...sea, date: "2026-09-30" }).days, /^1 día/);
assert.match(rules({ ...sea, date: "2026-10-01" }).state, /Fuera/);
assert.match(rules({ ...sea, chile: false }).state, /sin verificar/);
assert.match(rules({ ...sea, species: "Merluza" }).state, /sin verificar/);
assert.match(
  rules({ ...sea, species: "Lenguado", length: 39 }).state,
  /Bajo talla/,
);
assert.match(rules({ ...sea, species: "Tollo común" }).state, /obligatoria/);
const fly = {
  mode: "fly",
  water: "Río",
  chile: true,
  species: "Salmón chinook",
  site: "Río Toltén",
  region: "La Araucanía",
  date: "2026-12-11",
};
assert.match(rules(fly).state, /Período de referencia/);
assert.match(rules({ ...fly, date: "2027-04-01" }).state, /Fuera de temporada/);
assert.match(rules({ ...fly, region: "Los Lagos" }).state, /sin verificar/);
assert.match(
  rules({
    ...fly,
    water: "Laguna",
    site: "Laguna El Parrillar",
    region: "Magallanes",
    species: "Trucha fontinalis",
  }).state,
  /obligatoria/,
);
const corvina = { ...sea, species:"Corvina" };
for (const [date,closed] of [["2026-09-30",false],["2026-10-01",true],["2026-11-30",true],["2026-12-01",false]]) {
  assert.equal(rules({...corvina,date}).state.startsWith("En veda"),closed);
}
assert.equal(rules(corvina).fields.quota,"3 por jornada");
assert.equal(rules({...corvina,water:"Estuario"}).fields.quota,undefined);
assert.equal(rules({...sea,species:"Jurel",region:"Los Ríos"}).fields.size,"26 cm de longitud de horquilla");
assert.equal(rules({...sea,species:"Jurel",region:"Aysén"}).fields.size,undefined);
assert(!rules({...sea,species:"Jurel"}).links.includes("sub"));
assert.equal(rules({...sea,date:"2027-12-01"}).days,"Plazos sin verificar");
assert.match(rules({...sea,date:"2028-09-01"}).state,/sin verificar/);
const calc={...fly,region:"Los Ríos",site:"Río Calcurrupe",species:"Trucha arcoíris"};
assert.equal(rules(calc).fields.release,"Obligatoria");
assert.match(rules({...calc,time:"22:00"}).state,/horario/);
assert.match(rules({...calc,date:"2027-05-03"}).state,/Fuera/);
assert.equal(rules({...calc,species:"Salmón chinook"}).fields.quota,"3 ejemplares sin límite de peso");
assert.match(rules({...calc,species:"Trucha negra"}).state,/prohibida/);
assert.match(rules({...calc,species:"Basilichthys semotilus"}).state,/prohibida/);
assert.match(rules({...calc,species:"Pejerrey chileno"}).state,/En veda/);
assert.match(rules({...fly,site:"Río Imperial"}).fields.area,/cauces principales/);
assert.match(rules({...fly,site:"Río Toltén · sector Pitrufquén"}).fields.area,/Medina/);
assert.equal(rules({...fly,site:"Lago Fagnano",region:"Magallanes",water:"Lago",date:"2027-06-01"}).fields.end,undefined);
assert.match(rules({...fly,water:"Estuario"}).state,/sin verificar/);
const aysen={...fly,site:"Río Simpson",region:"Aysén",species:"Trucha fario"};
assert.equal(rules({...aysen,date:"2026-11-30"}).fields.release,"Obligatoria");
assert.equal(rules({...aysen,date:"2026-12-01"}).fields.release,undefined);
assert.equal(rules({...aysen,site:"Río Paloma"}).fields.release,"Obligatoria");
assert.equal(rules({...aysen,water:"Lago",site:"Lago General Carrera",date:"2027-04-02"}).fields.release,"Obligatoria");
assert.equal(rules({...corvina,date:"2026-11-30"}).fields.quota,undefined);
assert.equal(rules({...calc,time:"22:00"}).fields.quota,undefined);
const names=vm.runInNewContext(fs.readFileSync("public/capture.js","utf8")+"\nCapture.nativeNames");
assert.equal(new Set(names).size,30);
for(const species of names)assert.match(rules({...fly,species}).state,/pesca prohibida/);
const puelo={...fly,region:"Los Lagos",site:"Río Puelo · sector bajo"};
assert.equal(rules({...puelo,date:"2026-11-12"}).fields.release,"Obligatoria");
assert.match(rules({...puelo,date:"2026-11-13"}).fields.quota,/1 salmón/);
assert.match(rules({...puelo,date:"2027-05-10",site:"Lago Llanquihue",water:"Lago"}).state,/Fuera/);
assert.equal(rules({...puelo,date:"2027-05-10"}).fields.end,"2027-05-31");
console.log("Comprobaciones normativas OK");
