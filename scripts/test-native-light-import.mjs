import assert from 'node:assert/strict';
import {normalizeNativeLightExport,nativeLightCultivationRecord,importNativeLightExport,nativeLightDiarySummary} from '../site/public-route-patch/assets/thc-native-light-import-v1.mjs';
import {validateCultivationRecord} from '../site/public-route-patch/assets/thc-cultivation-data-core-v1.mjs';
const id='12345678-1234-1234-1234-123456789abc';
const grid={schema:'thc-light-measured-grid@1',status:'experimental-not-certified',gridId:id,rows:3,columns:3,basis:'ppfd',unit:'µmol/m²/s',savedAtEpochMs:1760000000000,sessionStartedEpochMs:1759999990000,setup:'test',cameraId:'0',firmwareFingerprint:'test',actualIso:100,actualExposureNs:10000000,holdoutMapePercent:2,measuredCount:2,cells:Array.from({length:9},(_,i)=>({row:Math.floor(i/3),column:i%3,value:i<2?i*400:null,sensorTimestampNs:i<2?String(i+1):null}))};
const s=normalizeNativeLightExport(grid);assert.equal(s.mean,200);assert.equal(s.uniformity,null);assert.equal(s.cells[0],'0:0');assert.equal(s.cells[2],'2:missing');assert.equal(s.cellTimestamps[0],'0:1');
assert.throws(()=>normalizeNativeLightExport({...grid,measuredCount:9}));
assert.throws(()=>normalizeNativeLightExport({...grid,unit:'lx'}));
assert.throws(()=>normalizeNativeLightExport({...grid,cells:[...grid.cells.slice(0,8),grid.cells[0]]}));
assert.throws(()=>normalizeNativeLightExport({...grid,status:'certified'}));
const ios={schema:'thc-light-ios-measured-grid@1',status:'experimental-not-certified',id,created:800000000,rows:3,columns:3,basis:'lux',unit:'lx',measuredCount:1,cells:[{value:100,timestamp:1},...Array(8).fill(null)],calibrationEvidence:{basis:'lux',referenceInstrument:'test',referenceCalibration:'test',observations:Array(8).fill({})}};
assert.equal(normalizeNativeLightExport(ios).platform,'ios');assert.throws(()=>normalizeNativeLightExport({...ios,created:'bad',savedAtEpochMs:1760000000000}));
assert.throws(()=>normalizeNativeLightExport({...ios,pointCaptures:Array(9).fill(null)}));
const start=Date.parse('2026-12-08T12:00:00Z');
const dose={schema:'thc-light-stationary-dose@1',status:'experimental-covered-dose-not-certified',runId:id,station:'test',basis:'eppfd',zone:'UTC',setup:'test',corpusSha256:'a'.repeat(64),finalized:false,slices:[{date:'2026-12-08',firstMs:start,lastMs:start+1000,coveredMs:1000,doseMolPerM2:.001}]};
assert.equal(normalizeNativeLightExport(dose).dose,.001);assert.equal(normalizeNativeLightExport(dose).finalized,false);
assert.throws(()=>normalizeNativeLightExport({...dose,basis:'lux'}));assert.throws(()=>normalizeNativeLightExport({...dose,slices:[{...dose.slices[0],coveredMs:1001}]}));
assert.throws(()=>normalizeNativeLightExport({...dose,slices:[{...dose.slices[0],date:'2026-12-07'}]}));
const r=nativeLightCultivationRecord(grid);assert.deepEqual(validateCultivationRecord(r),[]);assert.deepEqual(r.metrics,{});assert.equal(r.provenance.estimated,true);
assert.equal(r.values.geometryKnown,false);assert.match(nativeLightDiarySummary(r).notes,/EXPERIMENTAL/);
const mem=new Map(),storage={getItem:k=>mem.get(k)??null,setItem:(k,v)=>mem.set(k,v)};
assert.equal(importNativeLightExport(grid,{}, {storage}).duplicate,false);
assert.equal(importNativeLightExport(grid,{}, {storage}).duplicate,true);
assert.throws(()=>importNativeLightExport(grid,{plantId:'other'}, {storage}));
assert.throws(()=>importNativeLightExport({...grid,savedAtEpochMs:grid.savedAtEpochMs+1000}, {}, {storage}));
assert.equal(importNativeLightExport(ios,{}, {storage}).duplicate,false);
assert.equal(importNativeLightExport(dose,{}, {storage}).record.values.dose,.001);

// Full iOS evidence: legacy summaries remain explicitly unverified, while
// per-point captures must reproduce the supplied values and timing.
const capture=(signal,t)=>({schema:'thc-light-ios-bgra-series@1',status:'uncalibrated',hardware:'phone',os:'test-os',camera:'back',width:1280,height:720,samples:Array.from({length:10},(_,i)=>({timestampSeconds:t+i*.01,exposureSeconds:.01,iso:100,relativeSignal:signal}))});
const corpus={physicalUnit:'phone A',diffuser:'diffuser A',spectrum:'source A',referenceInstrument:'meter A',referenceCalibration:'record A',basis:'lux',observations:[1,2,3,1.1,1.5,2,2.5,2.9].map((signal,i)=>({id:String(i),session:i<3?'fit':'holdout',phase:i<3?'fit':'holdout',reference:signal*100,sameSetupConfirmed:true,capture:capture(signal,i+1)}))};
const point=capture(2,10);
const completeEvidence={...ios,calibrationEvidence:corpus,cells:[{value:200,timestamp:point.samples.at(-1).timestampSeconds},...Array(8).fill(null)],pointCaptures:[point,...Array(8).fill(null)]};
assert.equal(normalizeNativeLightExport(ios).evidenceRecomputed,false);
assert.equal(normalizeNativeLightExport(completeEvidence).evidenceRecomputed,true);
assert.ok(Math.abs(normalizeNativeLightExport(completeEvidence).mean-200)<1e-9);
assert.throws(()=>normalizeNativeLightExport({...completeEvidence,cells:[{...completeEvidence.cells[0],value:300},...Array(8).fill(null)]}));
assert.throws(()=>normalizeNativeLightExport({...completeEvidence,cells:[{...completeEvidence.cells[0],timestamp:11},...Array(8).fill(null)]}));
assert.throws(()=>normalizeNativeLightExport({...completeEvidence,pointCaptures:[capture(4,10),...Array(8).fill(null)]}));
assert.throws(()=>normalizeNativeLightExport({...completeEvidence,pointCaptures:[{...point,camera:'front'},...Array(8).fill(null)]}));
assert.throws(()=>normalizeNativeLightExport({...completeEvidence,pointCaptures:[capture(2,7),...Array(8).fill(null)]}));
assert.throws(()=>normalizeNativeLightExport({...completeEvidence,calibrationEvidence:{...corpus,observations:corpus.observations.map((o,i)=>i<3?o:{...o,reference:o.reference*2})}}));
const overlapping=capture(2,10.05);
assert.throws(()=>normalizeNativeLightExport({...completeEvidence,measuredCount:2,cells:[completeEvidence.cells[0],{value:200,timestamp:overlapping.samples.at(-1).timestampSeconds},...Array(7).fill(null)],pointCaptures:[point,overlapping,...Array(7).fill(null)]}));

console.log('Native Light Lab import regression assertions passed');
