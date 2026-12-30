import assert from 'node:assert/strict';
import {compareModels,PENALTIES} from './compare-models.mjs';
import {CHANNELS,HOLDOUT} from './benchmark.mjs';
const fixture=()=>Array.from({length:3600},(_,i)=>{
 const cycle=Math.floor(i/144)+1,t=i%144,on=t>=24&&t<96;
 const a=on?1+(t-24)/72:0,b=on?0.5+cycle/25:0;
 const channels=CHANNELS.map((_,j)=>10+(j%2?a:b));
 return {cycle,elapsedSeconds:t*600,lampOn:on,referencePPFD:80*a+20*b,channels};
});
const rows=fixture(),r=compareModels(rows);
assert.equal(r.developmentCycles.length,17);
assert.equal(r.holdoutCycles.length,8);
assert.equal(r.ridge.holdout.count,544);
assert.equal(r.selection.length,PENALTIES.length);
assert.ok(PENALTIES.includes(r.selectedModel.lambda));
assert.ok(r.ridge.holdout.rmse<r.baseline.holdout.rmse);
assert.equal(r.dli,undefined);
assert.equal(r.ridge.dli.length,8);
assert.ok(r.ridge.dli.every(d=>d.observedSpanSeconds===85800));
assert.equal(r.physicalDeviceValidated,false);
const changed=rows.map(x=>HOLDOUT.includes(x.cycle)?{...x,referencePPFD:x.referencePPFD*2,channels:x.channels.map(v=>v+20)}:x);
const q=compareModels(changed);
assert.deepEqual(q.selectedModel,r.selectedModel);
assert.deepEqual(q.selection,r.selection);
assert.ok(q.ridge.holdout.rmse>r.ridge.holdout.rmse);
const constant=fixture().map(x=>({...x,channels:x.channels.map(()=>10)}));
assert.throws(()=>compareModels(constant),/Degenerate/);
assert.throws(()=>compareModels(rows.slice(1)),/3600/);
console.log("15 model comparison assertions passed");

// PLS uses only development cycles for preprocessing and component selection.
assert.equal(r.pls.status,"research-only");
assert.ok(r.pls.selectedModel.components>=1&&r.pls.selectedModel.components<=2);
assert.ok(r.pls.holdout.rmse<1e-7);
assert.equal(r.pls.holdout.count,544);
assert.equal(r.pls.dli.length,8);
assert.ok(r.pls.dli.every(d=>d.observedSpanSeconds===85800));
assert.deepEqual(q.pls.selectedModel,r.pls.selectedModel);
assert.deepEqual(q.pls.selection,r.pls.selection);
assert.ok(q.pls.holdout.rmse>r.pls.holdout.rmse);
const rankOne=rows.map(x=>({...x,channels:CHANNELS.map((_,i)=>10+(i+1)*x.referencePPFD)}));
const rankOneResult=compareModels(rankOne);
assert.equal(rankOneResult.pls.selectedModel.components,1);
assert.ok(rankOneResult.pls.holdout.rmse<1e-7);
assert.equal(rankOneResult.pls.selection.length,1);
assert.ok(r.pls.selectedModel.standardizedCoefficients.every(Number.isFinite));
// Predict an independent full-rank synthetic relationship, not just collinear channels.
const fullRank=rows.map(x=>{
 const t=x.elapsedSeconds/600;
 const values=CHANNELS.map((_,j)=>x.lampOn?2+Math.sin((t+1)*(j+1)*0.13+x.cycle*0.41):0);
 return {...x,channels:values.map(v=>10+v),referencePPFD:values.reduce((sum,v,j)=>sum+v*(j+1),0)};
});
const full=compareModels(fullRank);
assert.equal(full.pls.selection.length,5);
assert.ok(full.pls.holdout.rmse<full.baseline.holdout.rmse);
assert.ok(full.pls.holdout.rmse<1);
console.log("16 PLS comparison assertions passed");
