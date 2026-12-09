import assert from 'node:assert/strict';
import { buildFlatField } from './flat-field.mjs';
import { nativeSpatialCapture } from './native-spatial-bridge.mjs';
import { runRadiometricPipeline, validateCorrectionChain } from './radiometric-pipeline.mjs';

const context={manufacturer:'fixture',deviceModel:'fixture',firmwareFingerprint:'v1',cameraId:'0',
 width:12,height:12,rowStride:24,cfa:0,whiteLevel:1023,actualIso:200,actualExposureNs:10000000,tiles:3};
const lab={physicalUnitId:'unit',diffuserId:'diffuser',spectrumId:'white',geometryId:'fixed',
 referenceInstrument:'ref',referenceCalibrationId:'trace',sameSetupConfirmed:true,
 fixedOpticsConfirmed:true,sameThermalStateConfirmed:true,referenceIrradianceWm2:10,
 captureId:'fresh',session:'third',phase:'holdout'};
const response=[.8,.9,1,.9,1,1.1,1,1.1,1.2];
const nativeAt=i=>({schema:'thc-light-native-spatial-raw@1',status:'uncalibrated-spatial-diagnostic',
 fullArrayParityAligned:true,context,requestedIso:200,requestedExposureNs:10000000,
 capturedAtEpochMs:1760000000000+i,timestampNs:String(100+i),rawSha256:i.toString(16).padStart(64,'0'),
 black:[64,64,64,64],counts:Array(9).fill(4),
 means:response.map(p=>[200,220,240,260].map(v=>v*p))});
const captures=Array.from({length:6},(_,i)=>nativeSpatialCapture(nativeAt(i+1),
 {...lab,captureId:'flat'+i,session:i<3?'fit':'holdout',phase:i<3?'fit':'holdout'}));
const flatCorpus={schema:'thc-light-flat-field-corpus@1',context:captures[0].frame.context,
 uniformPlaneConfirmed:true,fixedOpticsConfirmed:true,sameThermalStateConfirmed:true,captures};
const claimedFlat=buildFlatField(flatCorpus);
assert.equal(claimedFlat.screeningPassed,true);
const makeGain=(iso,k)=>({captureId:'gain'+k,reference:500,series:{
 schema:'thc-light-raw-series@1',status:'uncalibrated',frameCount:5,frames:Array.from({length:5},(_,i)=>({
 schema:'thc-light-raw-diagnostic@1',status:'uncalibrated',basis:'relative-raw-parity-counts',
 manufacturer:'fixture',deviceModel:'fixture',buildId:'v1',cameraId:'0',width:12,height:12,cfa:0,
 actualIso:iso,actualExposureNs:10000000,whiteLevel:1023,fullArrayParityAligned:true,sequence:i+1,
 timestampNs:String(k*1000000000+i*10000000),parityMean:[100,110,120,130].map(v=>64+v*iso/100),
 dynamicBlackLevelReported:[64,64,64,64],parityClippedFraction:[0,0,0,0],paritySampleCount:[36,36,36,36]
 }))}});
const gainCorpus={schema:'thc-light-gain-sweep@1',physicalUnitId:'unit',diffuserId:'diffuser',
 spectrumId:'white',geometryId:'fixed',referenceInstrument:'ref',referenceCalibrationId:'trace',
 referenceBasis:'lux',sameSetupConfirmed:true,fixedOpticsConfirmed:true,sameThermalStateConfirmed:true,
 captures:[makeGain(100,1),makeGain(200,2),makeGain(200,3),makeGain(100,4)]};
const stages=['reported-black-already-subtracted','relative-flat','exposure-normalization','measured-relative-gain'];
const input={native:nativeAt(7),lab,flatCorpus,claimedFlat,gainCorpus,stages};

import {validateCombinedHoldout} from './combined-holdout.mjs';
const baselineAt=i=>{
 const n=nativeAt(i);return {...n,context:{...n.context,actualIso:100},requestedIso:100,means:n.means.map(t=>t.map(v=>v/2))};
};
const baseCaptures=Array.from({length:6},(_,i)=>nativeSpatialCapture(baselineAt(i+21),
 {...lab,captureId:'base'+i,session:i<3?'base-fit':'base-holdout',phase:i<3?'fit':'holdout'}));
const baseFlat={...flatCorpus,context:baseCaptures[0].frame.context,captures:baseCaptures};
const baseReport=buildFlatField(baseFlat);
assert.equal(baseReport.screeningPassed,true);
const pairs=Array.from({length:3},(_,i)=>{
 const session='combined'+(i%2);
 return {session,baseline:{native:baselineAt(40+2*i),lab:{...lab,session,captureId:'pair-base'+i}},
 target:{native:nativeAt(41+2*i),lab:{...lab,session,captureId:'pair-target'+i}}};
});
const study={schema:'thc-light-combined-holdout@1',uniformPlaneConfirmed:true,fixedOpticsConfirmed:true,sameThermalStateConfirmed:true,
 baselineFlat:{corpus:baseFlat,report:baseReport},targetFlat:{corpus:flatCorpus,report:claimedFlat},gainCorpus,stages,pairs};
const report=validateCombinedHoldout(study);
assert.equal(report.screeningPassed,true);
assert.equal(report.pairCount,3);
assert.equal(report.sessionCount,2);
assert.equal(report.calibrationActivated,false);
assert.equal(report.physicalUnits,null);
assert.equal(report.uncertainty,null);
assert.ok(report.rows.every(r=>r.site.every(s=>s.afterIsoMax<1e-9&&s.beforeIsoMax>99)));
const edit=fn=>{const v=structuredClone(study);fn(v);return validateCombinedHoldout(v);};
assert.equal(edit(s=>s.pairs[1]=s.pairs[0]).reason,'reused-holdout-evidence');
assert.equal(edit(s=>s.pairs[0].target.native=nativeAt(1)).reason,'invalid-pair-order');
assert.equal(edit(s=>{s.pairs[0].session='fit';s.pairs[0].baseline.lab.session='fit';s.pairs[0].target.lab.session='fit';}).reason,'non-independent-session');
assert.equal(edit(s=>s.pairs.forEach(p=>{p.session='same';p.baseline.lab.session='same';p.target.lab.session='same';})).reason,'insufficient-independent-sessions');
assert.equal(edit(s=>s.pairs[0].target.lab.referenceIrradianceWm2=10.19).screeningPassed,true);
assert.equal(edit(s=>{s.pairs[0].target.lab.referenceIrradianceWm2=10.19;s.pairs[0].baseline.lab.referenceIrradianceWm2=9.81;}).reason,'reference-level-drift');
assert.equal(edit(s=>s.targetFlat.report.screeningPassed=false).reason,'correction-chain-rejected');
assert.equal(edit(s=>s.pairs[0].target.native.means=s.pairs[0].target.native.means.map(t=>t.map(v=>v*1.2))).screeningPassed,false);
assert.equal(edit(s=>s.pairs[0].target.native.means[0][0]*=1.2).screeningPassed,false);
assert.equal(edit(s=>s.pairs[0].target.lab.captureId='gain1').reason,'reused-holdout-evidence');
assert.equal(edit(s=>s.pairs[0].target.native.rawSha256=flatCorpus.captures[0].frame.rawSha256).reason,'reused-holdout-evidence');
assert.equal(edit(s=>s.baselineFlat=s.targetFlat).reason,'incompatible-flat-context');
assert.equal(edit(s=>s.sameThermalStateConfirmed=false).reason,'invalid-study');
console.log('Combined holdout synthetic regression assertions passed');
