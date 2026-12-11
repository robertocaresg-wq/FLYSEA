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
assert.match(rules(fly).state, /abierta/);
assert.match(rules({ ...fly, date: "2027-04-01" }).state, /sin verificar/);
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
console.log("12 comprobaciones normativas OK");
