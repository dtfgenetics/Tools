import assert from 'node:assert/strict';
import {buildRegistryEntry,importRegistryEntry,estimateWithRegistry,evaluateRegistryCapture,autoEvaluateRegistryCapture} from './profile-registry.mjs';
const capture=(n,level,phase='fit',changes={})=>({captureId:'id-'+n,session:phase+'-session',phase,reference:level*10,sameSetupConfirmed:true,series:{schema:'thc-light-raw-series@1',status:'uncalibrated',frameCount:10,frames:Array.from({length:10},(_,i)=>({schema:'thc-light-raw-diagnostic@1',status:'uncalibrated',basis:'relative-raw-parity-counts',manufacturer:'synthetic',deviceModel:'fixture',buildId:'test',firmwareFingerprint:'synthetic-build-fingerprint',cameraId:'0',width:4,height:4,cfa:0,requestedIso:100,requestedExposureNs:10000000,actualIso:100,actualExposureNs:10000000,whiteLevel:1023,sequence:i+1,timestampNs:String(n*1000000000+i*10000000),parityMean:Array(4).fill(64+level*10),dynamicBlackLevelReported:[64,64,64,64],parityClippedFraction:[0,0,0,0],paritySampleCount:[4,4,4,4],fullArrayParityAligned:true,...changes}))}});
const corpus={schema:'thc-light-calibration-corpus@1',physicalUnitId:'synthetic-unit',diffuserId:'test',spectrumId:'test',referenceInstrument:'synthetic',referenceCalibrationId:'test',referenceBasis:'ppfd',captures:[capture(1,10),capture(2,30),capture(3,60),...[15,20,35,45,50].map((v,i)=>capture(i+4,v,'holdout'))]};
const p=buildRegistryEntry(corpus);
assert.ok(p);
assert.equal(p.status,'experimental-reference-fit-not-certified');
assert.equal(p.screeningPassed,true);
assert.ok(p.holdout.mape<1e-10);
assert.equal(p.profileId.length,64);
assert.deepEqual(importRegistryEntry(corpus,p),p);
assert.equal(importRegistryEntry(corpus,{...p,screeningPassed:false}),null);
const measurement={context:p.context,signal:25000,quality:'accepted'};
assert.equal(estimateWithRegistry(corpus,p,measurement).value,250);
assert.equal(estimateWithRegistry(corpus,p,{...measurement,context:{...p.context,physicalUnitId:'other'}}),null);
assert.equal(estimateWithRegistry(corpus,p,{...measurement,context:{...p.context,actualIso:200}}),null);
assert.equal(estimateWithRegistry(corpus,p,{...measurement,signal:1}),null);
assert.equal(estimateWithRegistry(corpus,p,{...measurement,quality:'clipped'}),null);
const change=(i,c)=>({...corpus,captures:corpus.captures.map((v,n)=>n===i?c:v)});
assert.equal(buildRegistryEntry(change(3,capture(4,15,'holdout',{fullArrayParityAligned:false}))),null);
assert.equal(buildRegistryEntry(change(3,capture(4,15,'holdout',{actualExposureNs:20000000}))),null);
assert.equal(buildRegistryEntry(change(3,{...corpus.captures[3],session:'fit-session'})),null);
assert.equal(buildRegistryEntry(change(3,{...corpus.captures[3],captureId:'id-1'})),null);
assert.equal(buildRegistryEntry({...corpus,captures:corpus.captures.slice(0,-1)}),null);
assert.equal(buildRegistryEntry(change(3,{...corpus.captures[3],sameSetupConfirmed:false})),null);
assert.equal(buildRegistryEntry(change(3,{...corpus.captures[3],phase:'fit'})),null);
const failed=change(3,{...corpus.captures[3],reference:300});
const failedEntry=buildRegistryEntry(failed);
assert.equal(failedEntry.screeningPassed,false);
assert.equal(estimateWithRegistry(failed,failedEntry,measurement),null);
console.log('21 profile registry regression assertions passed');

const setup={physicalUnitId:corpus.physicalUnitId,diffuserId:corpus.diffuserId,spectrumId:corpus.spectrumId,referenceBasis:corpus.referenceBasis};
const fresh=capture(9,25);
const outcome=evaluateRegistryCapture(corpus,p,setup,fresh);
const bundle={corpus,entry:p};
assert.equal(autoEvaluateRegistryCapture([bundle],setup,fresh).value,250);
assert.equal(autoEvaluateRegistryCapture([bundle,bundle],setup,fresh).value,250);
assert.equal(autoEvaluateRegistryCapture([],setup,fresh).reason,'matching-calibration-required');
assert.equal(autoEvaluateRegistryCapture([bundle],{...setup,physicalUnitId:'other'},fresh).value,null);
assert.equal(autoEvaluateRegistryCapture([{corpus,entry:{...p,profileId:'forged'}}],setup,fresh).value,null);
const alternative={...corpus,referenceCalibrationId:'second-reference'};
assert.equal(autoEvaluateRegistryCapture([bundle,{corpus:alternative,entry:buildRegistryEntry(alternative)}],setup,fresh).reason,'ambiguous-calibration');
assert.equal(autoEvaluateRegistryCapture([bundle],setup,capture(9,70)).reason,'outside-calibrated-range');
assert.equal(autoEvaluateRegistryCapture(null,setup,fresh).reason,'invalid-profile-catalog');
assert.equal(outcome.value,250);
assert.equal(outcome.quality,'accepted');
assert.equal(outcome.physicalSetupVerified,false);
assert.equal(evaluateRegistryCapture(corpus,p,setup,{...fresh,signal:999999,quality:'accepted'}).value,250);
assert.equal(evaluateRegistryCapture(corpus,p,setup,{...fresh,series:null,signal:25000,quality:'accepted'}).reason,'invalid-frame-data');
assert.equal(evaluateRegistryCapture(corpus,p,{...setup,physicalUnitId:'other'},fresh).reason,'profile-context-mismatch');
assert.equal(evaluateRegistryCapture(corpus,p,setup,capture(9,25,'fit',{actualIso:200,requestedIso:200})).reason,'profile-context-mismatch');
assert.equal(evaluateRegistryCapture(corpus,p,setup,capture(9,25,'fit',{parityClippedFraction:[0,0,0,.1]})).value,null);
assert.equal(evaluateRegistryCapture(corpus,p,setup,capture(9,25,'fit',{fullArrayParityAligned:false})).reason,'unaligned-sensor-layout');
assert.equal(evaluateRegistryCapture(corpus,p,setup,{...fresh,sameSetupConfirmed:false}).reason,'setup-unconfirmed');
assert.equal(evaluateRegistryCapture(corpus,p,setup,capture(9,70)).reason,'outside-calibrated-range');
assert.equal(evaluateRegistryCapture(corpus,p,setup,corpus.captures[7]).reason,'capture-not-after-validation');
assert.equal(evaluateRegistryCapture(corpus,{...p,screeningPassed:false},setup,fresh).reason,'profile-unavailable');
assert.equal(evaluateRegistryCapture(corpus,p,setup,{...fresh,series:{...fresh.series,frameCount:9,frames:fresh.series.frames.slice(0,9)}}).reason,'incomplete-capture');
const unstable={...fresh,series:{...fresh.series,frames:fresh.series.frames.map((f,i)=>i===0?{...f,parityMean:[100,100,100,100]}:f)}};
assert.equal(evaluateRegistryCapture(corpus,p,setup,unstable).reason,'unstable-signal');
console.log('15 capture-derived estimate regressions passed');

assert.equal(buildRegistryEntry(change(3,capture(4,15,'holdout',{firmwareFingerprint:'other'}))),null);
assert.equal(buildRegistryEntry(change(3,capture(4,15,'holdout',{firmwareFingerprint:undefined}))),null);
assert.equal(buildRegistryEntry(change(3,capture(4,15,'holdout',{requestedIso:99}))),null);
assert.equal(buildRegistryEntry(change(3,capture(4,15,'holdout',{requestedExposureNs:20000000}))),null);
assert.equal(buildRegistryEntry(change(3,capture(4,15,'holdout',{paritySampleCount:[3,3,3,3]}))),null);
assert.equal(evaluateRegistryCapture(corpus,p,setup,capture(9,25,'fit',{firmwareFingerprint:'other'})).reason,'profile-context-mismatch');
assert.equal(evaluateRegistryCapture(corpus,p,setup,capture(9,25,'fit',{requestedIso:99})).reason,'native-setting-mismatch');
assert.equal(evaluateRegistryCapture(corpus,p,setup,capture(9,25,'fit',{paritySampleCount:[3,3,3,3]})).reason,'native-layout-mismatch');
assert.equal(evaluateRegistryCapture(corpus,p,setup,{...fresh,series:{...fresh.series,frames:fresh.series.frames.map((f,i)=>i===0?{...f,firmwareFingerprint:'other'}:f)}}).reason,'native-setting-mismatch');
assert.equal(evaluateRegistryCapture(corpus,p,setup,{...fresh,series:{...fresh.series,frames:fresh.series.frames.map(f=>({...f,timestampNs:'0'+f.timestampNs}))}}).reason,'native-timestamp-mismatch');
assert.equal(estimateWithRegistry(corpus,p,{...measurement,context:{...p.context,firmwareFingerprint:'other'}}),null);
assert.equal(importRegistryEntry(corpus,{...p,context:{...p.context,firmwareFingerprint:undefined}}),null);
console.log('12 native context parity regressions passed');

// Independent holdout coverage bounds the experimental estimate even when the
// fitted interpolation curve covers a wider range. Synthetic fixtures only.
assert.equal(estimateWithRegistry(corpus,p,{...measurement,signal:12000}),null);
assert.equal(estimateWithRegistry(corpus,p,{...measurement,signal:55000}),null);
assert.equal(estimateWithRegistry(corpus,p,{...measurement,signal:15000}).value,150);
assert.equal(estimateWithRegistry(corpus,p,{...measurement,signal:50000}).value,500);
assert.equal(evaluateRegistryCapture(corpus,p,setup,capture(9,12)).reason,'outside-holdout-range');
assert.equal(evaluateRegistryCapture(corpus,p,setup,capture(9,55)).reason,'outside-holdout-range');
assert.equal(evaluateRegistryCapture(corpus,p,setup,capture(9,15)).value,150);
assert.equal(evaluateRegistryCapture(corpus,p,setup,capture(9,50)).value,500);
assert.equal(autoEvaluateRegistryCapture([bundle],setup,capture(9,55)).reason,'outside-holdout-range');
assert.equal(autoEvaluateRegistryCapture([bundle],setup,capture(9,70)).reason,'outside-calibrated-range');
const narrow={...corpus,captures:[...corpus.captures.slice(0,3),...[25,26,27,28,29].map((v,i)=>capture(i+4,v,'holdout'))]};
const narrowEntry=buildRegistryEntry(narrow);
assert.equal(narrowEntry.screeningPassed,true);
assert.equal(estimateWithRegistry(narrow,narrowEntry,{...measurement,signal:20000}),null);
assert.equal(estimateWithRegistry(narrow,narrowEntry,{...measurement,signal:27000}).value,270);
assert.equal(evaluateRegistryCapture(narrow,narrowEntry,setup,capture(9,40)).reason,'outside-holdout-range');
console.log('14 independent holdout coverage regressions passed');


// Reference drift screening: two fresh sessions, three matched reference levels,
// three nonoverlapping capture windows per level. Synthetic fixtures only.
import {screenReferenceDrift} from './reference-drift.mjs';
function driftStudy(factor=1){
 let n=9;
 return {schema:'thc-light-reference-drift-study@1',profileId:p.profileId,
  referenceInstrument:corpus.referenceInstrument,referenceCalibrationId:corpus.referenceCalibrationId,
  geometryId:'synthetic fixed plane',thermalConditionId:'synthetic fixed temperature',
  sameGeometryConfirmed:true,sameThermalStateConfirmed:true,independentSessionsConfirmed:true,referenceStabilityConfirmed:true,
  levels:[200,300,400],sessions:['baseline','followup'].map((phase,j)=>({
   id:'drift-'+phase,phase,checks:[20,30,40].flatMap((level,levelIndex)=>Array.from({length:3},()=>({
    levelIndex,reference:level*10,capture:{...capture(n++,level*(j?factor:1)),session:'drift-'+phase}
   })))
  }))};
}
const stableDrift=screenReferenceDrift(corpus,p,driftStudy(1.01));
assert.equal(stableDrift.screeningPassed,true);
assert.ok(stableDrift.byLevel.every(r=>Math.abs(r.relativeResponseChangePercent-1)<1e-9));
assert.equal(stableDrift.runtimeActivationPermitted,false);
assert.equal(stableDrift.driftStandardUncertainty,null);
assert.equal(stableDrift.calibrationAdjustment,null);
const shifted=screenReferenceDrift(corpus,p,driftStudy(1.05));
assert.equal(shifted.status,'reference-recheck-required');
assert.equal(shifted.screeningPassed,false);
assert.ok(shifted.byLevel.every(r=>Math.abs(r.relativeResponseChangePercent-5)<1e-9));
for(const mutate of [
 s=>s.profileId='wrong',
 s=>s.referenceCalibrationId='changed',
 s=>s.sameThermalStateConfirmed=false,
 s=>s.levels=[200,201,400],
 s=>s.sessions[0].id='fit-session',
 s=>s.sessions[1].checks[0].reference=300,
 s=>s.sessions[1].checks[0].capture.captureId=s.sessions[0].checks[0].capture.captureId,
 s=>s.sessions[1].checks[0].capture.series=s.sessions[0].checks[0].capture.series,
 s=>s.sessions[0].checks.pop(),
 s=>s.sessions[1].checks[0].capture.sameSetupConfirmed=false
]){
 const study=driftStudy();mutate(study);
 const result=screenReferenceDrift(corpus,p,study);
 assert.equal(result.status,'unavailable');assert.equal(result.runtimeActivationPermitted,false);
}
console.log('Reference drift: fresh paired sessions, matched reference levels, drift screen and fail-closed evidence checks passed.');


import {reviewMeasurementQualification} from './qualification-review.mjs';
function qualificationFixture(){
 const drift=driftStudy(1.01);
 const categories=['repeatability','reference-instrument','spectral-mismatch','angular-response','response-model','environmental-drift'];
 return {schema:'thc-light-qualification-study@1',corpus:structuredClone(corpus),entry:structuredClone(p),driftStudy:drift,
  measurement:{setup:structuredClone(setup),capture:{...capture(27,25),session:'fresh-qualification'}},
  uncertainty:{schema:'thc-light-independent-distributions@1',contextId:p.profileId,basis:'ppfd',value:250,
   captureId:'id-27',driftStudySha256:screenReferenceDrift(corpus,p,drift).studySha256,
   nonoverlapConfirmed:true,independenceConfirmed:true,independenceEvidence:'synthetic only',modelEvidence:'synthetic only',
   components:categories.map((category,i)=>({category,evidenceId:'qualification-fixture-'+i,
    relativeStandardPercent:1,method:'synthetic only',distribution:'rectangular',distributionEvidence:'synthetic only'}))}};
}
const review=reviewMeasurementQualification(qualificationFixture());
assert.equal(review.status,'laboratory-review-complete-not-certified');
assert.equal(review.experimentalEstimate,250);
assert.equal(review.checks.length,4);
assert.ok(review.conditionalInterval.lower<250&&review.conditionalInterval.upper>250);
for(const flag of ['physicalSetupVerified','referenceTraceabilityVerified','physicalAccuracyVerified','runtimeActivationPermitted','publicReleaseApproved'])assert.equal(review[flag],false);
for(const [stage,mutate] of [
 ['profile',x=>x.entry.profileId='forged'],
 ['drift',x=>x.driftStudy=driftStudy(1.05)],
 ['capture',x=>x.measurement.capture=x.driftStudy.sessions[1].checks.at(-1).capture],
 ['capture',x=>x.measurement.capture.session='drift-followup'],
 ['capture',x=>x.measurement.capture=capture(28,55)],
 ['uncertainty',x=>x.uncertainty.value=251],
 ['uncertainty',x=>x.uncertainty.basis='lux'],
 ['uncertainty',x=>x.uncertainty.captureId='another'],
 ['uncertainty',x=>x.uncertainty.driftStudySha256='another'],
 ['uncertainty',x=>x.uncertainty.components.pop()],
 ['uncertainty',x=>x.uncertainty.independenceConfirmed=false]
]){
 const input=qualificationFixture();mutate(input);const result=reviewMeasurementQualification(input);
 assert.equal(result.status,'evidence-incomplete');
 assert.equal(result.checks.at(-1).stage,stage);
 assert.equal(result.conditionalInterval,null);
 assert.equal(result.runtimeActivationPermitted,false);
}
console.log('Integrated qualification review: rebuilt source evidence, same-profile drift and uncertainty, fresh capture and fail-closed release status passed.');

// Rebuild the qualification review before fingerprinting; do not accept supplied pass flags.
import {reviewPortableQualification} from './portable-qualification.mjs';
const portableStudy=qualificationFixture();
const portableResult=reviewPortableQualification(portableStudy);
assert.equal(portableResult.review.status,'laboratory-review-complete-not-certified');
assert.match(portableResult.studySha256,/^[0-9a-f]{64}$/);
assert.match(portableResult.reviewSha256,/^[0-9a-f]{64}$/);
assert.equal(portableResult.authenticityVerified,false);
assert.equal(portableResult.runtimeActivationPermitted,false);
assert.equal(portableResult.publicReleaseApproved,false);
assert.deepEqual(reviewPortableQualification(portableStudy),portableResult);
portableStudy.uncertainty.components.pop();
const incompletePortable=reviewPortableQualification(portableStudy);
assert.equal(incompletePortable.review.status,'evidence-incomplete');
assert.equal(incompletePortable.review.conditionalInterval,null);
assert.notEqual(incompletePortable.studySha256,portableResult.studySha256);
console.log('Android portable qualification envelope regression passed.');


// Device metadata must agree with the existing capture and holdout model.
// This fixture is synthetic and does not establish real phone accuracy.
import {inspectAndroidInventory,reviewAndroidDeviceMeasurement} from './device-compatibility.mjs';
const inventory={schema:'thc-light-android-device-inventory@1',metadataOnly:true,physicalAccuracyVerified:false,
 manufacturer:p.context.manufacturer,model:p.context.deviceModel,deviceCode:'synthetic',product:'synthetic',
 firmwareFingerprint:p.context.firmwareFingerprint,sdk:35,osRelease:'synthetic',bleHardware:true,ambientSensor:null,
 cameras:[{cameraId:p.context.cameraId,raw:true,manualSensor:true,minIso:50,maxIso:400,
  minExposureNs:1000,maxExposureNs:100000000,fullArrayWidth:p.context.width,fullArrayHeight:p.context.height,
  rawSizes:[[p.context.width,p.context.height]],fullArrayAdvertised:true,cfa:p.context.cfa,whiteLevel:p.context.whiteLevel,
  timestampSource:1,diagnosticCandidate:true,liveRawCandidate:true,stationaryDoseCandidate:true}]};
assert.equal(inspectAndroidInventory(inventory).recommendedMode,'relative-raw');
assert.equal(inspectAndroidInventory(inventory).ppfd,null);
const deviceEstimate=reviewAndroidDeviceMeasurement(inventory,corpus,p,setup,capture(9,25));
assert.equal(deviceEstimate.status,'experimental-reference-estimate');
assert.equal(deviceEstimate.ppfd,250);
assert.equal(deviceEstimate.physicalAccuracyVerified,false);
assert.equal(deviceEstimate.runtimeActivationPermitted,false);
assert.equal(reviewAndroidDeviceMeasurement(inventory,corpus,p,setup,capture(9,55)).ppfd,null);
for(const mutate of [x=>x.model='other',x=>x.firmwareFingerprint='other',x=>x.cameras[0].cfa=1,
 x=>x.cameras[0].minIso=200]){
 const input=structuredClone(inventory);mutate(input);
 const result=reviewAndroidDeviceMeasurement(input,corpus,p,setup,capture(9,25));
 assert.equal(result.ppfd,null);assert.equal(result.reason,'profile-hardware-mismatch');
}
for(const mutate of [x=>x.cameras.push(x.cameras[0]),x=>x.cameras[0].liveRawCandidate=false,
 x=>x.cameras[0].rawSizes=[],x=>x.physicalAccuracyVerified=true,x=>x.cameras[0].minIso='50']){
 const input=structuredClone(inventory);mutate(input);
 assert.equal(inspectAndroidInventory(input).status,'unavailable');
}
const ambientOnly={...inventory,cameras:[],ambientSensor:{name:'fixture ALS',vendor:'fixture',version:1,
 maximumLux:10000,resolutionLux:1,reportingMode:1,minimumDelayUs:0}};
assert.equal(inspectAndroidInventory(ambientOnly).recommendedMode,'hardware-lux');
assert.equal(inspectAndroidInventory(ambientOnly).ppfd,null);
console.log('Android device compatibility: exact hardware, recomputed capability policy and existing reference replay passed (synthetic only).');
