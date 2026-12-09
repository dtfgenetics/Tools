import assert from 'node:assert/strict';
import {validateAngularProfile} from './angular-holdout.mjs';
const ctx=Object.fromEntries(["physicalUnitId","cameraId","firmwareFingerprint","diffuserId","spectrumId","geometryId","referenceInstrument","referenceCalibrationId"].map(k=>[k,"synthetic-"+k]));
const point=(angle,signal,prefix)=>({angleDeg:angle,replicates:Array.from({length:3},(_,i)=>({captureId:prefix+"-"+angle+"-"+i,signal,normalReference:100}))});
const fit={schema:"thc-light-angular-characterization@1",...ctx,azimuthDeg:0,collimatedStableSourceConfirmed:true,
 points:[point(0,100,"fit"),point(30,75,"fit"),point(60,30,"fit")]};
const input={schema:"thc-light-angular-holdout@1",samePhysicalSetupConfirmed:true,independentCaptureSessionConfirmed:true,
 fitSessionId:"fit",holdoutSessionId:"held",characterization:fit,
 holdoutPoints:[point(0,100,"held"),point(15,87.5,"held"),point(45,52.5,"held")]};
const result=validateAngularProfile(input);
assert.equal(result.screenPassed,true);
assert.equal(result.points.length,2);
assert.ok(result.correctedRMSEPercent<1e-10);
assert.ok(result.uncorrectedRMSEPercent>10);
assert.equal(result.runtimeActivationPermitted,false);
assert.equal(result.physicalDeviceValidated,false);
const change=fn=>{const x=JSON.parse(JSON.stringify(input));fn(x);return x};
assert.equal(validateAngularProfile(change(x=>x.holdoutPoints[0].replicates=x.holdoutPoints[0].replicates.map(r=>({...r,signal:104})))).screenPassed,false);
assert.equal(validateAngularProfile(change(x=>x.holdoutPoints[2]=point(45,70,"held"))).screenPassed,false);
assert.equal(validateAngularProfile(change(x=>x.holdoutPoints[1].angleDeg=30)),null);
assert.equal(validateAngularProfile(change(x=>x.holdoutPoints[2].angleDeg=61)),null);
assert.equal(validateAngularProfile(change(x=>x.holdoutPoints[0].replicates[0].captureId=fit.points[0].replicates[0].captureId)),null);
assert.equal(validateAngularProfile(change(x=>x.holdoutPoints[1].replicates[0].signal=200)),null);
assert.equal(validateAngularProfile(change(x=>x.holdoutSessionId=x.fitSessionId)),null);
assert.equal(validateAngularProfile(change(x=>x.independentCaptureSessionConfirmed=false)),null);
assert.equal(validateAngularProfile(change(x=>x.samePhysicalSetupConfirmed=false)),null);
assert.equal(validateAngularProfile(change(x=>x.holdoutPoints=x.holdoutPoints.slice(0,2))),null);
assert.equal(validateAngularProfile(change(x=>x.characterization.points[1].replicates[0].signal=0)),null);
assert.equal(validateAngularProfile(change(x=>x.holdoutPoints[2].replicates[0].normalReference=0)),null);
console.log("18 angular holdout assertions passed");
