import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {evaluateNativeCameraCapture,nativeCameraReading} from '../site/public-route-patch/assets/thc-native-light-import-v1.mjs';
import {calculateStableLight} from '../site/public-route-patch/assets/thc-light-lab-math-v1.mjs';

// This same fixture is replayed by Swift. No invented fixture is a phone test
// or a production calibration. There are no bundled usable phone constants.
const fixture=JSON.parse(readFileSync(new URL('../light-engine/ios-signal/Tests/THCSignalTests/Fixtures/locked-profile.json',import.meta.url),'utf8'));
const {corpus,capture,expectedPpfd,expectedDliAt12Hours}=fixture;
const clone=x=>structuredClone(x),replay=(c=corpus,p=capture)=>evaluateNativeCameraCapture(c,p);
assert.ok(Math.abs(replay().value-expectedPpfd)<1e-8);
assert.ok(Math.abs(calculateStableLight({ppfd:replay().value,hours:12}).dli-expectedDliAt12Hours)<1e-8);
const packet={schema:'thc-native-camera-reading@2',id:'locked-test',capturedAtEpochMs:capture.completedAtEpochMs,calibrationEvidence:corpus,capture};
const options={wallNow:capture.completedAtEpochMs+100,now:1000};
assert.ok(Math.abs(nativeCameraReading(packet,options).value-225)<1e-8);
assert.equal(nativeCameraReading(packet,{...options,wallNow:capture.completedAtEpochMs+1500}),null);
assert.equal(nativeCameraReading({...packet,capturedAtEpochMs:packet.capturedAtEpochMs+1},options),null,'Cannot re-stamp a previously captured window.');
assert.equal(nativeCameraReading({...packet,schema:'thc-native-camera-reading@1'},options),null);
for(const key of ['processingVersion','physicalUnitID','captureSessionID','completedAtEpochMs','appliedAtSeconds','requestedExposure','exifEvidence','exposureBasis']){
 const bad=clone(capture);delete bad[key];assert.equal(replay(corpus,bad),null,key);
}
for(const [key,value] of Object.entries({schema:'thc-light-ios-bgra-series@1',processingVersion:'other',physicalUnitID:'other',camera:'front',hardware:'other',os:'other'})){
 assert.equal(replay(corpus,{...capture,[key]:value}),null,key);
}
assert.equal(replay({...corpus,schema:undefined}),null,'Locked evidence cannot enter the original corpus.');
assert.equal(replay({...corpus,schema:'unknown'}),null);
assert.equal(replay(corpus,{...capture,completedAtEpochMs:corpus.observations.at(-1).capture.completedAtEpochMs}),null);
assert.equal(replay(corpus,{...capture,captureSessionID:corpus.observations[0].capture.captureSessionID}),null,'Reused session cannot make a backwards monotonic clock valid.');
for(const alter of [
 p=>p.samples[0].relativeSignal*=2,
 p=>p.samples[1].timestampSeconds=p.samples[0].timestampSeconds,
 p=>p.samples.forEach(s=>s.iso=200),
 p=>p.appliedAtSeconds=p.samples[0].timestampSeconds+1,
 p=>p.requestedExposure.iso=200,
 p=>p.exifEvidence[0].timestampSeconds++,
 p=>p.samples.forEach(s=>s.relativeSignal=3), // Fit range is not held-out validated range.
 p=>p.exifEvidence[0].exifISO=0,
]){const bad=clone(capture);alter(bad);assert.equal(replay(corpus,bad),null);}
for(const alter of [
 c=>c.observations[4].session='fit',
 c=>c.observations[4].sameSetupConfirmed=false,
 c=>c.observations[4].reference*=2,
 c=>c.observations[4].capture.processingVersion='other',
 c=>c.observations[4].capture.completedAtEpochMs=c.observations[3].capture.completedAtEpochMs,
 c=>c.observations[4].id=c.observations[3].id,
 c=>c.observations.pop(),
]){const bad=clone(corpus);alter(bad);assert.equal(replay(bad),null);}
assert.ok(capture.samples[0].timestampSeconds<corpus.observations[0].capture.samples[0].timestampSeconds,'Fixture covers a fresh capture after reboot.');

// Execute the actual receiver and transfer handlers in their separate module
// scopes. This catches accidental cross-module state references, duplicate
// packet replay and pause handling without claiming a real camera run.
const html=readFileSync(new URL('../site/public-route-patch/ppfd-chart/index.html',import.meta.url),'utf8');
const modules=[...html.matchAll(/<script type="module">([\s\S]*?)<\/script>/g)].map(m=>m[1]);
const transferModule=modules.find(m=>m.includes('let activeSnapshot=')),nativeModule=modules.find(m=>m.includes('let lastNativeEnd='));
assert.ok(transferModule&&nativeModule);
assert.ok(transferModule.includes("document.addEventListener('lightlab:native-camera-state'"));
const handlers=new Map(),elements=new Map();
const element=id=>{if(!elements.has(id))elements.set(id,{value:'',textContent:'',disabled:false,click(){},dispatchEvent(){}});return elements.get(id)};
const doc={addEventListener(name,fn){if(!handlers.has(name))handlers.set(name,[]);handlers.get(name).push(fn)},
 dispatchEvent(e){for(const fn of handlers.get(e.type)??[])fn(e)},getElementById:element};
class TestEvent {constructor(type,options={}){this.type=type;this.detail=options.detail}}
const globals={document:doc,CustomEvent:TestEvent,Event:TestEvent,performance:{now:()=>1000},
 normalizeLightReading:reading=>reading,$:element,ppfd:element('ppfd'),method:element('method'),
 logMeasurementType:element('logMeasurementType'),sensorModel:element('sensorModel'),logNote:element('logNote'),
 loggerBasis:reading=>reading.basis,renderLightLog(){},clearInterval(){}};
const transferSource=transferModule.slice(transferModule.indexOf("document.addEventListener('lightlab:measurement-transfer'"),transferModule.indexOf("$('meterSaveReading').addEventListener"));
const transferContext=vm.createContext(globals);
vm.runInContext('let activeSnapshot=null,applyingSnapshot=false,lightAutoTimer=null;'+transferSource,transferContext);
const nativeSource=nativeModule.slice(nativeModule.indexOf('let lastNativeEnd='),nativeModule.indexOf('const file=document.getElementById'));
const nativeContext=vm.createContext({...globals,nativeCameraReading:p=>nativeCameraReading(p,options)});
vm.runInContext(nativeSource,nativeContext);
doc.dispatchEvent(new TestEvent('lightlab:native-camera-capture',{detail:packet}));
assert.equal(element('ppfd').value,'225');
doc.dispatchEvent(new TestEvent('lightlab:native-camera-capture',{detail:packet}));
assert.match(element('readingSourceStatus').textContent,/rejected/);
const nextSession=clone(packet);
nextSession.id='new-capture-session';nextSession.capturedAtEpochMs+=10;
nextSession.capture.completedAtEpochMs+=10;
nextSession.capture.captureSessionID='22222222-2222-2222-2222-222222222222';
doc.dispatchEvent(new TestEvent('lightlab:native-camera-capture',{detail:nextSession}));
assert.match(element('readingSourceStatus').textContent,/Native camera reference/);
doc.dispatchEvent(new TestEvent('lightlab:native-camera-capture',{detail:packet}));
assert.match(element('readingSourceStatus').textContent,/rejected/,'An old capture must not become new again after changing sessions.');
doc.dispatchEvent(new TestEvent('lightlab:native-camera-state',{detail:{state:'paused'}}));
assert.equal(element('ppfd').value,'');
assert.match(element('readingSourceStatus').textContent,/paused/);
element('ppfd').value='400';
doc.dispatchEvent(new TestEvent('lightlab:native-camera-state',{detail:{state:'paused'}}));
assert.equal(element('ppfd').value,'400','A phone pause must not erase a later manual reading.');
console.log('Locked iPhone profile replay, PPFD/DLI, exposure binding, clock sessions and rejection cases passed (synthetic evidence only).');


// Cross-platform laboratory qualification. The iOS replay stays identical to
// the website decoder, and resets monotonic clocks only across native sessions.
import {createHash} from 'node:crypto';
import {reviewIosQualification} from '../light-engine/calibration/ios-qualification-review.mjs';
const evidenceHash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
function iosQualificationFixture(factor=1.01){
 const source=clone(corpus),profileId=evidenceHash(source);
 const last=source.observations.at(-1).capture.completedAtEpochMs;
 let n=0;
 function next(signal,phase){
  const c=clone(capture),i=++n;
  c.completedAtEpochMs=last+i*2000;
  c.captureSessionID='33333333-3333-3333-3333-'+String(phase).padStart(12,'0');
  const delta=((i-1)%9)*2;
  c.appliedAtSeconds+=delta;
  c.samples.forEach(s=>{s.relativeSignal=signal;s.timestampSeconds+=delta});
  c.exifEvidence.forEach(e=>e.timestampSeconds+=delta);
  return c;
 }
 const levels=[150,200,250];
 const driftStudy={schema:'thc-light-ios-reference-drift-study@1',profileId,
  referenceInstrument:source.referenceInstrument,referenceCalibration:source.referenceCalibration,
  geometryId:'synthetic plane',thermalConditionId:'synthetic thermal state',sameGeometryConfirmed:true,
  sameThermalStateConfirmed:true,independentSessionsConfirmed:true,referenceStabilityConfirmed:true,levels,
  sessions:['baseline','followup'].map((phase,j)=>({id:'ios-drift-'+phase,phase,
   checks:levels.flatMap((reference,levelIndex)=>Array.from({length:3},()=>{
    const c=next(reference/100*(j?factor:1),j+1);
    return {id:'ios-check-'+n,levelIndex,reference,sameSetupConfirmed:true,capture:c};
   }))}))};
 const measurement={id:'ios-final',session:'fresh-ios-review',sameSetupConfirmed:true,capture:next(2.25,3)};
 const value=evaluateNativeCameraCapture(source,measurement.capture).value;
 const categories=['repeatability','reference-instrument','spectral-mismatch','angular-response','response-model','environmental-drift'];
 return {schema:'thc-light-ios-qualification-study@1',corpus:source,driftStudy,measurement,
  uncertainty:{schema:'thc-light-independent-distributions@1',contextId:profileId,basis:'ppfd',value,
   captureId:measurement.id,driftStudySha256:evidenceHash(driftStudy),
   nonoverlapConfirmed:true,independenceConfirmed:true,independenceEvidence:'synthetic only',modelEvidence:'synthetic only',
   components:categories.map((category,i)=>({category,evidenceId:'ios-fixture-'+i,method:'synthetic only',
    relativeStandardPercent:1,distribution:'rectangular',distributionEvidence:'synthetic only'}))}};
}
const iosReview=reviewIosQualification(iosQualificationFixture());
assert.equal(iosReview.status,'laboratory-review-complete-not-certified');
assert.ok(Math.abs(iosReview.experimentalEstimate-225)<1e-8);
assert.ok(iosReview.driftLevels.every(r=>Math.abs(r.relativeResponseChangePercent-1)<1e-8));
assert.ok(iosReview.conditionalInterval.lower<225&&iosReview.conditionalInterval.upper>225);
for(const flag of ['physicalSetupVerified','referenceTraceabilityVerified','physicalAccuracyVerified','runtimeActivationPermitted','publicReleaseApproved'])assert.equal(iosReview[flag],false);
assert.equal(reviewIosQualification(iosQualificationFixture(1.05)).checks.at(-1).reason,'reference-recheck-required');
for(const [stage,mutate] of [
 ['input',x=>x.corpus.schema=undefined],
 ['profile-capture',x=>x.measurement.capture.physicalUnitID='different'],
 ['drift',x=>x.driftStudy.referenceCalibration='wrong'],
 ['drift',x=>x.driftStudy.sessions[0].checks[0].sameSetupConfirmed=false],
 ['drift',x=>x.driftStudy.sessions[0].checks[1].id=x.driftStudy.sessions[0].checks[0].id],
 ['drift',x=>x.driftStudy.sessions[1].checks[0].capture.captureSessionID=x.driftStudy.sessions[0].checks[0].capture.captureSessionID],
 ['drift',x=>x.driftStudy.sessions[0].checks[1].capture.samples.forEach((s,i)=>{s.timestampSeconds=x.driftStudy.sessions[0].checks[0].capture.samples[i].timestampSeconds})],
 ['capture',x=>x.measurement.session='ios-drift-followup'],
 ['capture',x=>x.measurement.id=x.driftStudy.sessions[1].checks.at(-1).id],
 ['capture',x=>x.measurement.capture=clone(x.driftStudy.sessions[1].checks.at(-1).capture)],
 ['uncertainty',x=>x.uncertainty.driftStudySha256='wrong'],
 ['uncertainty',x=>x.uncertainty.value+=1],
 ['uncertainty',x=>x.uncertainty.components.pop()]
]){
 const input=iosQualificationFixture();mutate(input);
 const outcome=reviewIosQualification(input);
 assert.equal(outcome.status,'evidence-incomplete');
 assert.equal(outcome.checks.at(-1).stage,stage);
 assert.equal(outcome.conditionalInterval,null);
 assert.equal(outcome.runtimeActivationPermitted,false);
}
console.log('iOS V2 integrated qualification: reference drift, reboot-safe chronology, evidence-bound uncertainty and rejection cases passed (synthetic only).');

// Rebuild the qualification review before fingerprinting; do not accept supplied pass flags.
import {reviewPortableQualification} from '../light-engine/calibration/portable-qualification.mjs';
const portableStudy=iosQualificationFixture();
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
console.log('iOS portable qualification envelope regression passed.');


import {reviewIosDeviceMeasurement} from '../light-engine/calibration/device-compatibility.mjs';
const identityOnly=reviewIosDeviceMeasurement({...capture,hardware:'iPhone17,1'});
assert.equal(identityOnly.identity.model,'iPhone 16 Pro');
assert.equal(identityOnly.ppfd,null);
assert.equal(identityOnly.physicalAccuracyVerified,false);
assert.equal(reviewIosDeviceMeasurement({...capture,hardware:'iPhone16,2'}).identity.model,'iPhone 15 Pro Max');
assert.equal(reviewIosDeviceMeasurement({...capture,hardware:'iPhone999,1'}).identity.model,null);
const compatibleIos=reviewIosDeviceMeasurement(capture,corpus);
assert.equal(compatibleIos.status,'experimental-reference-estimate');
assert.ok(Math.abs(compatibleIos.ppfd-225)<1e-8);
assert.equal(compatibleIos.runtimeActivationPermitted,false);
assert.equal(reviewIosDeviceMeasurement({...capture,hardware:'iPhone17,1'},corpus).ppfd,null);
assert.equal(reviewIosDeviceMeasurement({...capture,physicalUnitID:'other'},corpus).ppfd,null);
assert.equal(reviewIosDeviceMeasurement({...capture,schema:'thc-light-ios-bgra-series@1'},corpus).ppfd,null);
console.log('iOS device compatibility: pinned identity mapping and same-device V2 replay passed (synthetic only).');
