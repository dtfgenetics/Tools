import fs from 'node:fs';

const html=fs.readFileSync('site/public-route-patch/ipm-scout/index.html','utf8');
const shared=fs.readFileSync('site/public-route-patch/assets/thc-timeseries-chart-v1.mjs','utf8');

function ok(value,message){ if(!value) throw new Error(message); }

for(const marker of [
  '/assets/vendor/uplot-1.6.32.min.js',
  '/assets/vendor/uplot-1.6.32.min.css',
  '/assets/thc-timeseries-chart-v1.mjs',
  'id="ipmTrendChart"',
  'Observed count',
  'User threshold',
  'function drawTrendChart(rows)',
  'renderTimeSeriesChart(ipmTrendChart',
  "dateKey:r=>r.date+'T12:00:00'",
  'A rising trend is descriptive evidence, not an organism diagnosis.'
]) ok(html.includes(marker),`IPM Scout trend missing: ${marker}`);

ok(html.includes("emptyText:'Save at least two records on this route to draw a trend.'"),'IPM chart must require repeated observations before drawing a trend');
ok(html.includes('fallbackContainer:ipmTrendFallback'),'IPM chart must preserve accessible fallback data');
ok(shared.includes("cursor:{drag:{x:true,y:false,setScale:true}}"),'Shared time-series chart must preserve zoom/cursor interaction');
ok(html.includes("window.addEventListener('resize'"),'IPM chart must resize with the viewport');
ok(!html.includes('new window.uPlot'),'IPM chart must use the shared time-series renderer');
for(const marker of [
  'id="historyRouteFilter"',
  'Review one route / trap',
  'data-edit-index',
  'function editRecord(index)',
  'function formRecord()',
  "historyRouteFilter.addEventListener('change',draw)",
  'id="clearScout"'
]) ok(html.includes(marker),`IPM record-management workflow missing: ${marker}`);
ok(html.includes('THC.backupJson'),'IPM must keep the shared JSON backup helper');
ok(html.includes('THC.restoreJson'),'IPM must keep the shared JSON restore helper');
ok(html.includes('csvTable('),'IPM must keep the shared CSV escaping helper');

console.log('IPM Scout trend-chart contract passed.');

const {runInNewContext}=await import('node:vm');
const assert=(await import('node:assert/strict')).default;
const section=html.slice(html.indexOf('function validScoutRecord('),html.indexOf('function editRecord('));
const box=value=>({value});
const scope={scoutAreas:['Test area'],scoutSeverities:['None'],scoutDate:box('2024-02-29'),zone:box(''),routeId:box('A'),
  area:box('Test area'),finding:box(''),count:box(''),threshold:box('10'),severity:box('None'),notes:box(''),
  THC:{context:{get:()=>({})}}};
const validate=()=>runInNewContext(section+';normalizeScoutRecord(formRecord())',scope);
assert.equal(validate(),null,'Blank count must never be recorded as zero');
scope.count.value='0';
assert.equal(validate().count,0,'Explicit observed zero is valid');
scope.threshold.value='';
assert.equal(validate(),null,'Blank threshold must not become zero');
scope.threshold.value='0';
assert.equal(validate().threshold,0,'Explicit zero threshold is valid');
scope.scoutDate.value='2025-02-29';
assert.equal(validate(),null,'Impossible date must not move to the following month');
scope.scoutDate.value='2024-02-29';
scope.count.value='-1';
assert.equal(validate(),null,'Negative observations must fail');
assert.equal(runInNewContext(section+";validScoutRecord({...formRecord(),count:null})",scope),false,'Null backup count must not become zero');

const clearHandler=html.split("printIpm.onclick=()=>window.print();")[1].split("\n")[0];
const rowHandler=html.match(/^rows\.addEventListener\('click'.*$/m)[0];
const initial=[{date:'2024-02-29',routeId:'First'},{date:'2024-03-01',routeId:'Second'}];
let clickRow, saved, writes=0, renders=0;
const clearHistory={}, effects={out:''};
const editing={
 data:initial.slice(),editingIndex:1,confirm:()=>true,key:'fixture',
 $:()=>clearHistory, rows:{addEventListener:(_,callback)=>{clickRow=callback}},
 scoutOut:{insertAdjacentHTML:(_,message)=>{effects.out=message}},
 THC:{save:(_,rows)=>{saved=Array.from(rows);writes++;return effects.accepted===true}},
 editRecord:()=>{}, draw:()=>{renders++},live:()=>{},
 clearEditor:()=>{editing.editingIndex=null},
};
runInNewContext(clearHandler+'\n'+rowHandler,editing);
const deleteRow=index=>clickRow({target:{closest:selector=>selector==='[data-delete-index]'?{dataset:{deleteIndex:String(index)}}:null}});
deleteRow(0);
assert.deepEqual(editing.data,initial,'Refused delete must preserve working history and exports');
assert.deepEqual(saved,[initial[1]],'Delete must try to save the candidate without changing working history');
assert.equal(editing.editingIndex,1,'Refused delete must not change the editor target');
assert.equal(renders,0);
assert.match(effects.out,/could not be deleted/i);
clearHistory.onclick();
assert.deepEqual(editing.data,initial,'Refused clear must preserve working history');
assert.equal(editing.editingIndex,1);
assert.equal(renders,0);
assert.match(effects.out,/could not be cleared/i);
effects.accepted=true;
deleteRow(0);
assert.deepEqual(Array.from(editing.data),[initial[1]]);
assert.equal(editing.editingIndex,0,'Successful delete adjusts the existing editor target');
clearHistory.onclick();
assert.equal(editing.data.length,0);
assert.equal(editing.editingIndex,null);
assert.equal(writes,4);
