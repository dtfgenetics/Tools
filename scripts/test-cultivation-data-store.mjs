import assert from 'node:assert/strict';
import {createCultivationRecord} from '../site/public-route-patch/assets/thc-cultivation-data-core-v1.mjs';
import {
  collectCultivationRecord,
  exportCultivationData,
  importCultivationData,
  loadCultivationData,
  saveCultivationData,
  clearCultivationData,
  CultivationStorageError
} from '../site/public-route-patch/assets/thc-cultivation-data-store-v1.mjs';
import {
  telemetryPacketToCultivationRecord,
  toolResultToCultivationRecord
} from '../site/public-route-patch/assets/thc-cultivation-data-bridge-v1.mjs';

const memory=()=>{
  const map=new Map();
  return {
    getItem:key=>map.has(key)?map.get(key):null,
    setItem:(key,value)=>map.set(key,String(value)),
    removeItem:key=>map.delete(key)
  };
};
const storage=memory();

const manual=createCultivationRecord({
  id:'manual-1',
  type:'solution',
  sourceType:'meter',
  plantId:'p1',
  observedAt:'2026-09-29T10:00:00Z',
  metrics:{ph:6.1,ecMsCm:1.7}
});
collectCultivationRecord(manual,{storage});
assert.equal(loadCultivationData({storage}).length,1);

const telemetry=telemetryPacketToCultivationRecord({
  sourceId:'pulse',
  deviceId:'sensor-1',
  zone:'tent-a',
  observedAt:'2026-09-29T10:05:00Z',
  metrics:{temperatureC:26,humidity:60,ppfd:700}
},{plantId:'p1',spaceId:'s1'});
assert.equal(telemetry.type,'light');
assert.equal(telemetry.metrics.humidityPercent,60);
collectCultivationRecord(telemetry,{storage});

const result=toolResultToCultivationRecord({
  toolId:'vpd',
  plantId:'p1',
  observedAt:'2026-09-29T10:06:00Z',
  metrics:{vpdKpa:1.2}
});
collectCultivationRecord(result,{storage});
assert.equal(loadCultivationData({storage}).length,3);

const exported=exportCultivationData(loadCultivationData({storage}),{generatedAt:'2026-09-29T11:00:00Z'});
const imported=importCultivationData(exported);
assert.equal(imported.length,3);
assert.equal(imported.find(row=>row.toolId==='vpd').metrics.vpdKpa,1.2);

const bounded=importCultivationData(exported,{limit:2});
assert.equal(bounded.length,2);
const nonFiniteLimit=importCultivationData(exported,{limit:Infinity});
assert.equal(nonFiniteLimit.length,3);
const fractionalLimit=importCultivationData(exported,{limit:2.9});
assert.equal(fractionalLimit.length,2);


// A failed read must never be treated as an empty, writable store.
for(const raw of [
  '{invalid',
  '',
  'null',
  '{"schema":"thc-cultivation-data-store","version":2,"records":[]}',
  '{"schema":"foreign","version":1,"records":[]}',
  '{"schema":"thc-cultivation-data-store","version":1,"records":null}',
  JSON.stringify([manual,{id:'damaged'}])
]){
  const bad=memory();
  const key='thc-cultivation-data-v1';
  bad.setItem(key,raw);
  assert.throws(()=>collectCultivationRecord(result,{storage:bad}),/history|storage/i);
  assert.equal(bad.getItem(key),raw,'unreadable or invalid data must be preserved');
}
const unreadable={getItem(){throw new Error('read denied')},setItem(){assert.fail('must not overwrite unreadable history')}};
assert.throws(()=>collectCultivationRecord(result,{storage:unreadable}),/history|storage/i);

// Explicit replacement is protected too, and valid legacy data upgrades in place.
const corrupt=memory(),key='thc-cultivation-data-v1';
corrupt.setItem(key,'{broken');
assert.throws(()=>saveCultivationData([manual],{storage:corrupt}),CultivationStorageError);
assert.equal(corrupt.getItem(key),'{broken');
for(const legacy of [[manual],{records:[manual]}]){
  const target=memory();
  target.setItem(key,JSON.stringify(legacy));
  assert.deepEqual(loadCultivationData({storage:target}),[manual]);
  collectCultivationRecord(result,{storage:target});
  const saved=JSON.parse(target.getItem(key));
  assert.equal(saved.schema,'thc-cultivation-data-store');
  assert.equal(saved.version,1);
  assert.equal(saved.records.length,2);
}
const invalidWrite=memory();
collectCultivationRecord(manual,{storage:invalidWrite});
const before=invalidWrite.getItem(key);
assert.throws(()=>saveCultivationData([manual,null],{storage:invalidWrite}),CultivationStorageError);
assert.equal(invalidWrite.getItem(key),before);
const quota={getItem:invalidWrite.getItem,setItem(){throw new Error('quota')}};
assert.throws(()=>collectCultivationRecord(result,{storage:quota}),CultivationStorageError);
assert.equal(invalidWrite.getItem(key),before);
assert.throws(()=>clearCultivationData({storage:{removeItem(){throw Error('denied')}}}),CultivationStorageError);

// Shared collection failures announce a distinct accessible warning and return
// a failure receipt instead of aborting the host tool's local save/draw handler.
const {collectManualCultivationMeasurement,collectCultivationToolResult,collectTelemetryCultivationPacket}=
  await import('../site/public-route-patch/assets/thc-cultivation-data-ui-v1.mjs');
let warning;
const document={
  querySelector:()=>({prepend(node){warning=node}}),
  getElementById:id=>warning?.id===id?warning:null,
  createElement:()=>({setAttribute(name,value){this[name]=value}})
};
const input={type:'solution',toolId:'ph-meter',observedAt:'2026-09-29T10:00:00Z',metrics:{ph:6.1}};
const failed=collectManualCultivationMeasurement(input,{storage:corrupt,document});
assert.equal(failed.saved,false);
assert.equal(failed.count,null);
assert.equal(warning.role,'alert');
assert.match(warning.textContent,/Shared history was not saved/);
assert.equal(corrupt.getItem(key),'{broken');
const sameWarning=warning;
assert.equal(collectCultivationToolResult({toolId:'vpd',metrics:{vpdKpa:1.2}},{storage:corrupt,document}).saved,false);
assert.equal(collectTelemetryCultivationPacket({sourceId:'test',metrics:{temperatureC:21}},{},{storage:corrupt,document}).saved,false);
assert.equal(warning,sameWarning);
assert.throws(()=>collectManualCultivationMeasurement(input,{storage:corrupt}),CultivationStorageError);
assert.equal(collectManualCultivationMeasurement(input,{storage:memory(),document}).saved,true);
console.log('Cultivation data store, source bridges, corruption protection and UI failure receipts validated.');
