import test from "node:test";
import assert from "node:assert/strict";
import { weatherSkyState } from "../public/tiempo.mjs";

const cases=[[0,"clear"],[1,"partly"],[2,"partly"],[3,"cloud"],[45,"fog"],[48,"fog"],[51,"rain"],[53,"rain"],[55,"rain"],[56,"rain"],[57,"rain"],[61,"rain"],[63,"rain"],[65,"rain"],[66,"rain"],[67,"rain"],[71,"snow"],[73,"snow"],[75,"snow"],[77,"snow"],[80,"rain"],[81,"rain"],[82,"rain"],[85,"snow"],[86,"snow"],[95,"storm"],[96,"storm"],[99,"storm"],[null,"cloud"]];
for (const [weather_code,sky] of cases) {
  for (const is_day of [0,1]) test(`WMO ${weather_code}, is_day ${is_day}`,()=> {
    assert.deepEqual(weatherSkyState({weather_code,is_day}),{sky,night:is_day===0});
  });
}
