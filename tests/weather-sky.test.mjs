import test from "node:test";
import assert from "node:assert/strict";
import { weatherSkyState, weatherDaylight } from "../public/tiempo.mjs";

const cases=[[0,"clear"],[1,"partly"],[2,"partly"],[3,"cloud"],[45,"fog"],[48,"fog"],[51,"rain"],[53,"rain"],[55,"rain"],[56,"rain"],[57,"rain"],[61,"rain"],[63,"rain"],[65,"rain"],[66,"rain"],[67,"rain"],[71,"snow"],[73,"snow"],[75,"snow"],[77,"snow"],[80,"rain"],[81,"rain"],[82,"rain"],[85,"snow"],[86,"snow"],[95,"storm"],[96,"storm"],[99,"storm"],[null,"cloud"]];
for (const [weather_code,sky] of cases) {
  for (const is_day of [0,1]) test(`WMO ${weather_code}, is_day ${is_day}`,()=> {
    assert.deepEqual(weatherSkyState({weather_code,is_day}),{sky,night:is_day===0});
  });
}

const sunrise="2026-12-30T06:00",sunset="2026-12-30T21:20";
test("daylight follows the local forecast clock without inventing sunrise",()=>{
 const at=(time,is_day=1)=>weatherDaylight({time:"2026-12-30T"+time,is_day},sunrise,sunset);
 assert.equal(at("05:00",0).phase,"night");
 assert.equal(at("06:30").phase,"dawn");
 assert.equal(at("12:00").phase,"day");
 assert.equal(at("20:30").phase,"dusk");
 assert.equal(at("22:00",0).phase,"night");
 assert.ok(at("06:30").x<at("12:00").x);
 assert.ok(at("12:00").x<at("20:30").x);
 assert.ok(at("12:00").y<at("06:30").y);
 assert.deepEqual(weatherDaylight({is_day:1,time:"bad"},null,null),{phase:"day",x:76,y:16});
 assert.equal(weatherDaylight({is_day:1,time:"2026-12-30T12:00"},sunset,sunrise).phase,"day");
});
