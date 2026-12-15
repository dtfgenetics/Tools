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
