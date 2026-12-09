import assert from 'node:assert/strict';
import {analyzeSweep} from './analyze.mjs';
let n=0;
function study(iso,a,b){
 const frames=Array.from({length:12},(_,i)=>{
  const t=i<6?a:b,v=i%6<3?20:20+t*iso*100,k=++n;
  return {schema:"thc-light-ios-bayer-storage@1",status:"uncalibrated-storage-word-diagnostic",camera:"rear-wide",hardware:"iPhone-test",os:"test",captureID:"00000000-0000-4000-8000-"+k.toString(16).padStart(12,"0"),monotonicSeconds:k,pixelFormat:123,width:2,height:2,bytesPerRow:4,exposureSeconds:t,iso,
   storageWordStatistics:Array.from({length:4},(_,j)=>({rowParity:Math.floor(j/2),columnParity:j%2,count:1,meanStoredWord:v,minimumStoredWord:Math.floor(v),maximumStoredWord:Math.ceil(v)})),physicalUnitsPermitted:false,physicalDeviceValidated:false};
 });
 return {schema:"thc-light-ios-bayer-characterization@1",status:"storage-word-diagnostic-not-calibration",sameSetupOperatorConfirmed:true,physicalUnitsPermitted:false,physicalDeviceValidated:false,frames};
}
const plan={schema:"thc-light-ios-bayer-sweep-input@1",samePhysicalSetupAndUninterruptedClockConfirmed:true,studies:[study(100,.01,.02),study(100,.03,.06),study(200,.01,.02),study(400,.01,.02)]};
const r=analyzeSweep(plan);
assert.equal(r.frames,48);
assert.equal(r.groups.length,8);
assert.equal(r.shutterCurves.length,1);
assert.equal(r.isoCurves.length,2);
assert.equal(r.shutterCurves[0].parities[0].pointCount,4);
assert.ok(Math.abs(r.shutterCurves[0].parities[0].slope-10000)<1e-8);
assert.ok(r.shutterCurves[0].parities[0].rmseStoredWords<1e-8);
assert.ok(Math.abs(r.isoCurves[0].parities[0].slope-1)<1e-8);
assert.equal(r.groups[0].parities[0].darkFrameMeanSD,0);
assert.equal(r.physicalUnitsPermitted,false);
assert.throws(()=>analyzeSweep({...plan,samePhysicalSetupAndUninterruptedClockConfirmed:false}),/Confirmed/);
function altered(fn){const p=JSON.parse(JSON.stringify(plan));fn(p);return p}
assert.throws(()=>analyzeSweep(altered(p=>p.studies[0].frames[1].captureID=p.studies[0].frames[0].captureID)),/Duplicate/);
assert.throws(()=>analyzeSweep(altered(p=>p.studies[1].frames[0].hardware="other")),/context/);
assert.throws(()=>analyzeSweep(altered(p=>p.studies[0].frames[1].iso=110)),/ISO drift/);
assert.throws(()=>analyzeSweep(altered(p=>p.studies[0].frames[1].exposureSeconds=.015)),/Exposure drift/);
assert.throws(()=>analyzeSweep(altered(p=>p.studies[0].frames[1].storageWordStatistics[0].count=2)),/Invalid frame/);
assert.throws(()=>analyzeSweep(altered(p=>p.studies.reverse())),/out-of-order/);
assert.throws(()=>analyzeSweep(altered(p=>p.studies[0].frames[1].physicalUnitsPermitted=true)),/Invalid frame/);
console.log("18 Bayer sweep assertions passed");
