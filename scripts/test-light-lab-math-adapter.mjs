import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {calculateStableLight,calculateVariableLight,dliRangeForMap,calculateSurveyLight,parseLightValue,formatLightReadout} from '../site/public-route-patch/assets/thc-light-lab-math-v1.mjs';

const near=(a,b,t=1e-9)=>assert.ok(Math.abs(a-b)<=t,`${a} != ${b}`);
const moduleUrl=new URL('../site/public-route-patch/assets/thc-light-lab-math-v1.mjs',import.meta.url);
const version=createHash('sha256').update(readFileSync(moduleUrl)).digest('hex').slice(0,16);
assert.ok(readFileSync(new URL('../site/public-route-patch/ppfd-chart/index.html',import.meta.url),'utf8').includes('/assets/thc-light-lab-math-v1.mjs?v='+version),'New page must not load an older cached math module');
const stable=calculateStableLight({ppfd:700,hours:12,targetDli:30.24});
near(stable.dli,30.24);near(stable.requiredPpfd,700);
const variable=calculateVariableLight([{ppfd:300,hours:1},{ppfd:700,hours:10},{ppfd:300,hours:1}]);
near(variable.dli,27.36);near(variable.hours,12);assert.equal(variable.segments.length,3);
assert.equal(variable.validDay,true);
const impossible=calculateVariableLight([{ppfd:700,hours:12},{ppfd:700,hours:13}]);
assert.equal(impossible.hours,25);
assert.equal(impossible.validDay,false);
assert.equal(impossible.dli,null);
const range=dliRangeForMap([500,700,900],12);near(range.min,21.6);near(range.max,38.88);
assert.equal(dliRangeForMap([],12),null);
for(const value of ['', ' ', null, undefined, true, false, [], {}, NaN, Infinity, -1, 3001]){
 assert.equal(parseLightValue(value,0,3000),null);
 assert.equal(calculateSurveyLight({ppfd:value,hours:12}).dli,null);
}
for(const hours of ['',null,true,[],25])assert.equal(calculateSurveyLight({ppfd:500,hours}).dli,null);
near(calculateSurveyLight({ppfd:500,hours:0}).dli,0);
near(calculateSurveyLight({ppfd:0,hours:12}).dli,0);
near(calculateSurveyLight({ppfd:'500',hours:'12'}).dli,21.6);
const selected=calculateSurveyLight({ppfd:700,hours:24,lightPattern:'variable',schedule:[{ppfd:300,hours:1},{ppfd:700,hours:10},{ppfd:300,hours:1}]});
near(selected.dli,27.36);near(selected.scheduledHours,12);
assert.equal(calculateSurveyLight({lightPattern:'variable',schedule:[{ppfd:500,hours:12},{ppfd:'',hours:2}]}).dli,null);
assert.equal(calculateSurveyLight({lightPattern:'variable',schedule:[]}).dli,null);
const partialMap=dliRangeForMap(['',null,false,3001,-1,500,700],12);
near(partialMap.min,21.6);near(partialMap.max,30.24);
assert.equal(dliRangeForMap(['',null,false],12),null);
assert.equal(dliRangeForMap([500],''),null);

// A blank or malformed block must not disappear and leave a plausible partial DLI.
for(const blocks of [
 [{ppfd:700,hours:12},{ppfd:'',hours:2}],
 [{ppfd:700,hours:12},{ppfd:100,hours:''}],
 [{ppfd:700,hours:12},{ppfd:3500,hours:2}],
 [{ppfd:700,hours:12},{ppfd:'not a number',hours:2}],
 [{ppfd:700,hours:12},null],
 [{ppfd:700,hours:12},{ppfd:true,hours:2}],
 [{ppfd:700,hours:12},{ppfd:100,hours:[]}]
]){
 const result=calculateVariableLight(blocks);
 assert.equal(result.validDay,false,'invalid block must invalidate the schedule');
 assert.equal(result.dli,null,'invalid block must withhold integrated DLI');
 assert.equal(result.invalidSegments,1,'invalid block must be counted');
}
assert.equal(calculateVariableLight([{ppfd:'0',hours:'0'}]).validDay,true,'explicit numeric zero is allowed');
assert.equal(calculateVariableLight([{ppfd:'',hours:''}]).validDay,false,'initial blank schedule must not be valid');

// Regression from actual Pixel Fold output: positive PPFD/DLI must not look zero.
assert.equal(formatLightReadout(0.389,0),'0.39');
assert.equal(formatLightReadout(0.389*12*.0036),'0.017');
assert.equal(formatLightReadout(21.6),'21.6');
assert.equal(formatLightReadout(500,0),'500');
assert.equal(formatLightReadout(0),'0.0');
for(const missing of [null,undefined,'',false,NaN,-1,Infinity])assert.equal(formatLightReadout(missing),'—');
assert.ok(Number(formatLightReadout(1e-9))>0,'very small positive values stay positive');
console.log('Light Lab math adapter passed.');
