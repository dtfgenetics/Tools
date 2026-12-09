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
const out=runRadiometricPipeline(input);
assert.equal(out.status,'experimental-combined-relative-signal-not-calibrated');
assert.equal(out.baselineIso,100);
assert.ok(out.tiles.every(t=>t.every((v,i)=>Math.abs(v-[10000,11000,12000,13000][i])<1e-8)));
assert.equal(out.physicalUnits,null);
assert.equal(out.combinedHoldoutVerified,false);
assert.equal(out.calibrationActivated,false);
assert.equal(out.residualDarkCorrectionApplied,false);
assert.equal(validateCorrectionChain([...stages,'relative-flat']),false);
assert.equal(validateCorrectionChain(stages.slice().reverse()),false);
assert.equal(runRadiometricPipeline({...input,native:out}).reason,'native-evidence-invalid');
assert.equal(runRadiometricPipeline({...input,native:nativeAt(1)}).reason,'flat-context-or-evidence-mismatch');
assert.equal(runRadiometricPipeline({...input,lab:{...lab,session:'fit'}}).reason,'capture-not-independent');
assert.equal(runRadiometricPipeline({...input,lab:{...lab,referenceIrradianceWm2:11}}).reason,'outside-flat-reference-level');
assert.equal(runRadiometricPipeline({...input,claimedFlat:{...claimedFlat,screeningPassed:false}}).reason,'flat-context-or-evidence-mismatch');
assert.equal(runRadiometricPipeline({...input,gainCorpus:{...gainCorpus,geometryId:'other'}}).reason,'gain-context-or-evidence-mismatch');
assert.equal(runRadiometricPipeline({...input,gainCorpus:{...gainCorpus,referenceCalibrationId:'other'}}).reason,'gain-context-or-evidence-mismatch');
const bad=structuredClone(gainCorpus);bad.captures[1].series.frames[0].fullArrayParityAligned=false;
assert.equal(runRadiometricPipeline({...input,gainCorpus:bad}).reason,'gain-context-or-evidence-mismatch');
assert.equal(runRadiometricPipeline({...input,lab:{...lab,sameThermalStateConfirmed:false}}).reason,'setup-unconfirmed');
console.log('19 radiometric chain regression assertions passed');
