import assert from 'node:assert/strict';
import {analyzeTemporalLight} from './temporal-light.mjs';
const makeTemporal=(n=100,hz=5,amp=.12,overrides={},time=i=>i*20000000)=>({
 schema:'thc-light-raw-series@1',status:'uncalibrated',frameCount:n,frames:Array.from({length:n},(_,i)=>{
 const t=time(i),v=200*(1+amp*Math.sin(2*Math.PI*hz*t/1e9));
 return {schema:'thc-light-raw-diagnostic@1',status:'uncalibrated',basis:'relative-raw-parity-counts',
 manufacturer:'synthetic',deviceModel:'fixture',buildId:'test',cameraId:'0',width:4,height:4,cfa:0,
 actualIso:100,actualExposureNs:1000000,whiteLevel:1023,sequence:i+1,timestampNs:String(t),
 parityMean:Array(4).fill(64+v),dynamicBlackLevelReported:[64,64,64,64],parityClippedFraction:[0,0,0,0],
 paritySampleCount:[4,4,4,4],fullArrayParityAligned:true,...overrides};
 })});
const periodic=analyzeTemporalLight(makeTemporal());
assert.ok(Math.abs(periodic.frequencyCandidate.hz-5)<.2);
assert.ok(periodic.frequencyCandidate.fitR2>.95);
assert.equal(periodic.sourceFrequencyVerified,false);
assert.equal(periodic.aliasingCannotBeExcluded,true);
assert.ok(Math.abs(periodic.medianSampleRateHz-50)<1e-9);
assert.ok(periodic.perSite[0].observedModulationPercent>10);
assert.equal(analyzeTemporalLight(makeTemporal(10)).frequencyReason,'insufficient-samples');
assert.equal(analyzeTemporalLight(makeTemporal(9)),null);
assert.equal(analyzeTemporalLight(makeTemporal(100,5,0)).frequencyReason,'low-observed-variation');
assert.equal(analyzeTemporalLight(makeTemporal(100,5,.12,{},i=>i*20000000+(i%2)*3000000)).frequencyReason,'irregular-cadence');
assert.equal(analyzeTemporalLight(makeTemporal(100,5,.12,{actualExposureNs:200000000})).frequencyReason,'insufficient-resolvable-band');
assert.equal(analyzeTemporalLight(makeTemporal(100,5,.12,{fullArrayParityAligned:false})),null);
assert.equal(analyzeTemporalLight(makeTemporal(100,5,.12,{parityClippedFraction:[0,0,0,.1]})),null);
assert.equal(analyzeTemporalLight(makeTemporal(100,5,.12,{},i=>i*1000000000)),null);
const alias=analyzeTemporalLight(makeTemporal(100,45));
assert.ok(Math.abs(alias.frequencyCandidate.hz-5)<.2);
assert.equal(alias.aliasingCannotBeExcluded,true);
console.log('16 temporal light regression assertions passed');
