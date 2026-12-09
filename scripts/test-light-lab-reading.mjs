import assert from 'node:assert/strict';
import {normalizeLightReading,snapshotLogFields} from '../site/public-route-patch/assets/thc-light-lab-reading-v1.mjs';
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


// Validate the actual inline PPFD parser and its use in map statistics.
{
 const {readFileSync}=await import('node:fs');
 const {runInNewContext}=await import('node:vm');
 const page=readFileSync(new URL('../site/public-route-patch/ppfd-chart/index.html',import.meta.url),'utf8');
 const parser=page.match(/function mapPoint\(v\)\{[^\n]+\}/)?.[0];
 const stats=page.match(/function currentNumbers\(\)\{.*?\}(?=function mappedEntries)/)?.[0];
 const entries=page.match(/function mappedEntries\(\)\{.*?\}(?=function edgeCenterStats)/)?.[0];
 const coverage=page.match(/function comparisonCoverage\(base\)\{[^\n]+\}/)?.[0];
 assert.ok(parser&&stats&&entries&&coverage,'Missing map validation functions');
 const context={values:[0,'600','3000',3001,-1,null,true,' ',NaN,Infinity,'bad'],cols:{value:'3'}};
 runInNewContext([parser,stats,entries,coverage].join('\n'),context);
 assert.deepEqual(Array.from(context.currentNumbers()),[0,600,3000]);
 assert.deepEqual(Array.from(context.mappedEntries(),x=>x.v),[0,600,3000]);
 for(const v of [null,undefined,'', ' ',true,false,[],{},3001,-1,Infinity,NaN])assert.equal(context.mapPoint(v),null);
 assert.equal(context.mapPoint('0'),0);
 assert.equal(context.mapPoint('123.5'),123.5);
 const result=context.comparisonCoverage({values:[0,600,3001,200,0,0,0,0,0,0,0]});
 assert.equal(result.paired,2);
 assert.equal(result.total,11);
}
console.log('Map input validation passed: zero retained, invalid readings excluded from statistics and paired coverage.');

const input={id:'sample-1',source:'bluetooth',basis:'ppfd',value:500,label:'Meter 1',capturedAt:'2026-12-09T00:00:00.000Z',receivedAt:100,expiresAt:1000};
const reading=normalizeLightReading(input,200);assert.equal(reading.value,500);assert.ok(Object.isFrozen(reading));
assert.equal(reading.verification,'instrument-reported-unverified');assert.equal(snapshotLogFields(reading).at,input.capturedAt);
assert.equal(snapshotLogFields(reading).readingId,input.id);
for(const patch of [{basis:'lux'},{basis:'eppfd'},{value:NaN},{value:3001},{value:-1},{source:'unknown'},{receivedAt:300},{receivedAt:-1},{expiresAt:200},{expiresAt:6000},{capturedAt:'bad'},{id:''},{label:'x'.repeat(161)}])assert.equal(normalizeLightReading({...input,...patch},200),null);
assert.equal(normalizeLightReading({...input,value:0},200).value,0);
for(const source of ['camera','ambient-lux','manual-lux'])assert.equal(normalizeLightReading({...input,source},200).verification,'experimental-reference-estimate');
console.log('Reading transfer contract passed: freshness, bounds, provenance, immutable copies and spectral-basis rejection.');
