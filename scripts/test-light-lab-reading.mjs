import assert from 'node:assert/strict';
import {normalizeLightReading,snapshotLogFields} from '../site/public-route-patch/assets/thc-light-lab-reading-v1.mjs';
const input={id:'sample-1',source:'bluetooth',basis:'ppfd',value:500,label:'Meter 1',capturedAt:'2026-12-09T00:00:00.000Z',receivedAt:100,expiresAt:1000};
const reading=normalizeLightReading(input,200);assert.equal(reading.value,500);assert.ok(Object.isFrozen(reading));
assert.equal(reading.verification,'instrument-reported-unverified');assert.equal(snapshotLogFields(reading).at,input.capturedAt);
assert.equal(snapshotLogFields(reading).readingId,input.id);
for(const patch of [{basis:'lux'},{basis:'eppfd'},{value:NaN},{value:3001},{value:-1},{source:'unknown'},{receivedAt:300},{receivedAt:-1},{expiresAt:200},{expiresAt:6000},{capturedAt:'bad'},{id:''},{label:'x'.repeat(161)}])assert.equal(normalizeLightReading({...input,...patch},200),null);
assert.equal(normalizeLightReading({...input,value:0},200).value,0);
for(const source of ['camera','ambient-lux','manual-lux'])assert.equal(normalizeLightReading({...input,source},200).verification,'experimental-reference-estimate');
console.log('Reading transfer contract passed: freshness, bounds, provenance, immutable copies and spectral-basis rejection.');


// Exercise the actual inline grid resize handler: no spatial reinterpretation.
{
 const {readFileSync}=await import('node:fs');
 const {runInNewContext}=await import('node:vm');
 const page=readFileSync(new URL('../site/public-route-patch/ppfd-chart/index.html',import.meta.url),'utf8');
 const resize=page.match(/function resizeMap\(\)\{[\s\S]*?\n\}(?=\nrows\.addEventListener)/)?.[0];
 assert.ok(resize,'Grid resize handler must be present');
 const rows={value:'3'},cols={value:'4'},sessionStatus={textContent:''};
 const readings=['100','200','300','','','','','',''];
 const calls=[],attributes=[];
 const context={rows,cols,sessionStatus,builtRows:3,builtCols:3,values:readings,mapView:'delta',confirm:()=>false,buildGrid:preserve=>calls.push(preserve),$:id=>({setAttribute:(name,value)=>attributes.push([id,name,value])})};
 runInNewContext(resize+'\nresizeMap()',context);
 assert.equal(cols.value,'3');assert.equal(rows.value,'3');assert.deepEqual(calls,[]);
 assert.deepEqual(readings,['100','200','300','','','','','','']);
 assert.match(sessionStatus.textContent,/readings preserved/);
 cols.value='4';context.confirm=()=>true;
 runInNewContext('resizeMap()',context);
 assert.deepEqual(calls,[false]);assert.equal(context.mapView,'current');
 assert.match(sessionStatus.textContent,/new sampling locations/);
 assert.deepEqual(attributes,[['showCurrentMap','aria-pressed','true'],['showDeltaMap','aria-pressed','false']]);
 cols.value='10';runInNewContext('resizeMap()',context);
 assert.equal(cols.value,'3');assert.deepEqual(calls,[false]);
}
console.log('Canopy resize contract passed: cancel preserves readings, confirmed resize starts a new grid, and invalid dimensions are rejected.');
