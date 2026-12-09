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

import {validateNativeDarkPair,summarizeCombinedRepeatability,evaluateUncertaintyBudget} from './uncertainty.mjs';
const repeat=summarizeCombinedRepeatability(study);
assert.equal(repeat.status,'experimental-repeatability-not-total-uncertainty');
assert.equal(repeat.bySite[0][0].sessionCount,2);
assert.equal(repeat.bySite[0][0].withinDegreesOfFreedom,1);
assert.ok(repeat.bySite[0][0].pooledWithinSessionRelativeSdPercent<1e-9);
assert.equal(repeat.standardUncertainty,null);
const damaged=structuredClone(study);damaged.pairs[0].target.native.means[0][0]*=1.2;
assert.equal(summarizeCombinedRepeatability(damaged).reason,'combined-study-not-screened');
const dark=(i,offset)=>({...nativeAt(i),schema:'thc-light-native-dark-raw@1',status:'uncalibrated-dark-diagnostic',lensCoveredOperatorConfirmed:true,
 means:Array.from({length:9},()=>Array(4).fill(offset)),pixelSampleVarianceCounts2:Array.from({length:9},()=>Array(4).fill(4))});
const pair={schema:'thc-light-native-dark-pair@1',status:'experimental-paired-temporal-variability-not-certified-read-noise',
 first:dark(70,0),second:dark(71,1),tiles:Array.from({length:9},()=>Array.from({length:4},()=>({samples:4,frameMeanShiftCounts:1,temporalPairSdCounts:2}))),
 physicalDarknessVerified:false,sensorTemperatureVerified:false,readNoiseCounts:null,calibrationActivated:false};
assert.equal(validateNativeDarkPair(pair).rawBytesVerified,false);
const edit=fn=>{const p=structuredClone(pair);fn(p);return validateNativeDarkPair(p);};
assert.equal(edit(p=>p.tiles[0][0].temporalPairSdCounts=3),null);
assert.equal(edit(p=>p.tiles[0][0].frameMeanShiftCounts=0),null);
assert.equal(edit(p=>p.second.rawSha256=p.first.rawSha256),null);
assert.equal(edit(p=>p.second.context.actualIso=100),null);
assert.equal(edit(p=>p.first.pixelSampleVarianceCounts2=null),null);
assert.equal(edit(p=>p.readNoiseCounts=2),null);
const categories=['repeatability','reference-instrument','spectral-mismatch','angular-response','response-model','environmental-drift'];
const budget={schema:'thc-light-uncertainty-budget@1',basis:'ppfd',value:500,contextId:'fixture',nonoverlapConfirmed:true,
 components:categories.map((category,i)=>({category,evidenceId:'e'+i,relativeStandardPercent:i===0?3:i===1?4:0,method:'synthetic'}))};
const bounded=evaluateUncertaintyBudget(budget);
assert.equal(bounded.standardUncertainty,null);
assert.ok(Math.abs(bounded.standardUncertaintyUpperBound-35)<1e-12);
const rss=evaluateUncertaintyBudget({...budget,zeroCovarianceAssumed:true});
assert.equal(rss.standardUncertainty,25);assert.equal(rss.expandedUncertainty,null);assert.equal(rss.evidenceVerified,false);
assert.deepEqual(evaluateUncertaintyBudget({...budget,components:budget.components.slice(0,5)}).missing,['environmental-drift']);
assert.equal(evaluateUncertaintyBudget({...budget,nonoverlapConfirmed:false}).reason,'overlapping-effects-not-excluded');
const duplicate=structuredClone(budget);duplicate.components[1].evidenceId=duplicate.components[0].evidenceId;
assert.equal(evaluateUncertaintyBudget(duplicate).reason,'invalid-or-duplicate-component');
assert.equal(evaluateUncertaintyBudget({...budget,value:Infinity}).reason,'invalid-budget');
console.log('Native pair, repeatability and uncertainty budget regression checks passed');
