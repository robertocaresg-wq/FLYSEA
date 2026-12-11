// Series sintéticas para probar límites horarios, sin red ni datos personales.
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
class TestDate extends Date {
  static now() {
    return Date.parse("2026-12-12T02:30:00Z");
  }
  constructor(ms = TestDate.now()) {
    super(ms);
  }
}
const context = vm.createContext({ Date: TestDate, setInterval: () => {} });
for (const file of ["charts", "marine"])
  vm.runInContext(fs.readFileSync("public/" + file + ".js", "utf8"), context);
const heights = [0.2, 0.4, 0.6, 0.6, 0.3, 0.2, 0.4];
const rows = heights.map((level, i) => {
  const stamp = Date.parse("2026-12-11T22:00Z") + i * 3600000;
  const t = new Date(stamp).toISOString();
  return { level, stamp, time: t.slice(11, 16), day: t.slice(0, 10) };
});
const events = context.tideEvents(rows, "level");
assert.equal(events.length, 2);
assert.equal(events[0].range, "00:00–01:00");
assert.equal(events[1].label, "Bajamar");
const host = {};
context.tideGauge(
  host,
  rows,
  events,
  "2026-12-11",
  "America/Santiago",
  "level",
);
assert.match(host.innerHTML, /Subiendo/);
assert.match(host.innerHTML, /mañana 00:00–01:00/);
assert.match(host.innerHTML, /en 0 h 30 min/);
assert.equal(
  context.tideEvents(
    rows.filter((_, i) => i !== 2),
    "level",
  ).length,
  1,
);
assert.equal(
  context.tideEvents(
    rows.map((r) => ({ ...r, level: null })),
    "level",
  ).length,
  0,
);
assert.equal(
  context.tideEvents(
    rows.map((r) => ({ ...r, level: 1 })),
    "level",
  ).length,
  0,
);
console.log(
  "Cambio de día, cuenta regresiva, mínimos, mesetas y datos ausentes OK",
);
