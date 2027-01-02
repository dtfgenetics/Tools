import assert from 'node:assert/strict';
import {normalizeLightReading,snapshotLogFields,lightLogProvenance,classifyLightLogRow,lightLogQuality} from '../site/public-route-patch/assets/thc-light-lab-reading-v1.mjs';
// Exercise the actual inline grid resize handler: no spatial reinterpretation.
{
 const {readFileSync}=await import('node:fs');
 const {runInNewContext}=await import('node:vm');
 const page=readFileSync(new URL('../site/public-route-patch/ppfd-chart/index.html',import.meta.url),'utf8').replace(/\r\n/g,'\n');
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
for(const source of ['ambient-lux','manual-lux'])assert.equal(normalizeLightReading({...input,source,model:'spectrum'},200).verification,'spectrum-estimate-unverified');
console.log('Reading transfer contract passed: freshness, bounds, provenance, immutable copies and spectral-basis rejection.');


// Exercise the real guided-survey UI module against a deterministic DOM fixture.
{
 const nodes=new Map(),listeners=new Map();
 function element(value=''){
  const handlers=new Map(),attrs=new Map();
  return {value,checked:false,disabled:false,hidden:false,open:true,textContent:'',
   checkValidity:()=>true,addEventListener:(name,fn)=>handlers.set(name,fn),
   fire:name=>handlers.get(name)?.(),dispatchEvent(event){handlers.get(event.type)?.();},
   setAttribute:(name,v)=>attrs.set(name,v),removeAttribute:name=>attrs.delete(name),
   getAttribute:name=>attrs.get(name)};
 }
 for(const id of ['rows','cols','width','depth','unitSystem','fixtureModel','fixtureCount','mountHeight','dimmer','sensorModel','method','guidedMapSource','guidedMapInstrument','guidedMapBegin','guidedMapStop','guidedMapReading','guidedMapConfirm','guidedMapCapture','guidedMapUndo','guidedMapPosition','guidedMapStatus','guidedMapOptions','map','ppfdGrid'])nodes.set(id,element());
 const el=id=>nodes.get(id);
 for(const [id,v] of Object.entries({rows:'3',cols:'3',width:'2',depth:'2',unitSystem:'ft',guidedMapSource:'quantum',guidedMapInstrument:'Reference meter'}))el(id).value=v;
 const cells=Array.from({length:9},()=>element());
 el('ppfdGrid').querySelectorAll=()=>cells;
 const oldDoc=globalThis.document,oldObserver=globalThis.MutationObserver;
 try{
  globalThis.document={getElementById:el,addEventListener:(name,fn)=>listeners.set(name,fn)};
  globalThis.MutationObserver=class{observe(){}};
  await import('../site/public-route-patch/assets/thc-light-lab-guided-map-ui-v1.mjs');
  const enter=value=>{el('guidedMapReading').value=String(value);el('guidedMapConfirm').checked=true;el('guidedMapReading').fire('input');};
  el('guidedMapBegin').fire('click');enter(300);el('guidedMapCapture').fire('click');
  assert.equal(cells[0].value,'300');assert.match(el('guidedMapPosition').textContent,/Point 2 of 9/);
  enter(999);el('map').hidden=true;listeners.get('lightlab:viewchange')();
  assert.equal(el('guidedMapReading').value,'');assert.equal(el('guidedMapConfirm').checked,false);
  assert.equal(el('guidedMapCapture').disabled,true);assert.equal(el('guidedMapUndo').disabled,true);
  assert.match(el('guidedMapPosition').textContent,/paused.*1 of 9/);
  enter(999);el('guidedMapCapture').fire('click');assert.equal(cells[1].value,'');
  el('map').hidden=false;listeners.get('lightlab:viewchange')();
  assert.equal(el('guidedMapReading').value,'');assert.match(el('guidedMapPosition').textContent,/Point 2 of 9/);
  enter(320);el('guidedMapCapture').fire('click');assert.equal(cells[1].value,'320');
  el('guidedMapOptions').open=false;el('guidedMapOptions').fire('toggle');
  assert.match(el('guidedMapPosition').textContent,/paused.*2 of 9/);
  el('guidedMapOptions').open=true;el('guidedMapOptions').fire('toggle');
  assert.match(el('guidedMapPosition').textContent,/Point 3 of 9/);
  el('map').hidden=true;listeners.get('lightlab:viewchange')();
  el('width').value='3';el('width').fire('change');
  assert.match(el('guidedMapStatus').textContent,/Grid or setup changed/);
  el('map').hidden=false;listeners.get('lightlab:viewchange')();
  assert.equal(cells[0].value,'300');assert.equal(cells[1].value,'320');
  assert.equal(el('guidedMapCapture').disabled,true);
 }finally{if(oldDoc===undefined)delete globalThis.document;else globalThis.document=oldDoc;if(oldObserver===undefined)delete globalThis.MutationObserver;else globalThis.MutationObserver=oldObserver;}
}
console.log('Guided survey pause/resume, fresh confirmation, and setup-change protection passed.');

// Exercise production report/save handlers, not another copy of their formulas.
{
 const {readFileSync}=await import('node:fs');
 const {runInNewContext}=await import('node:vm');
 const math=await import('../site/public-route-patch/assets/thc-light-lab-math-v1.mjs');
 const html=readFileSync(new URL('../site/public-route-patch/ppfd-chart/index.html',import.meta.url),'utf8');
 const source=html.slice(html.indexOf('function reportSummary()'),html.indexOf("$('copySummary').addEventListener"));
 const formatter=[...html.matchAll(/function survey(?:Dli|Hours|Ppfd)Text\(x\)\{[^\n]+\}/g)].map(match=>match[0]).join('\n');
 let fixture={name:'Regression survey',ppfd:'',hours:'12',lightPattern:'constant',values:[],stats:null};
 const captured=[],status={textContent:''};let save;
 const context={...math,snapshot:()=>fixture,stage:{selectedIndex:0,options:[{text:'Growth'}]},method:{selectedIndex:0,options:[{text:'Estimate'}]},
  sessionStatus:status,currentNumbers:()=>[],readSessions:()=>[],writeSessions:()=>true,refreshSessionMenus:()=>{},mapPoint:value=>math.parseLightValue(value,0,3000),
  collectManualCultivationMeasurement:x=>captured.push(x),$:()=>({addEventListener:(_,fn)=>{save=fn}})};
 runInNewContext(formatter+'\n'+source,context);
 assert.doesNotMatch(context.reportSummary(),/DLI: 0\.0 /,'blank PPFD must not become a measured zero in reports');
 fixture={...fixture,ppfd:'700',hours:'24',lightPattern:'variable',schedule:[{ppfd:300,hours:1},{ppfd:700,hours:10},{ppfd:300,hours:1}],scheduleStats:{dli:27.36,total:12,validDay:true}};
 const report=context.reportSummary();assert.match(report,/27\.4 mol/);assert.doesNotMatch(report,/30\.2 mol/,'variable schedule must not report steady-light DLI');
 assert.match(report,/Photoperiod: 12 h scheduled/);assert.doesNotMatch(report,/Photoperiod: 24 h/);
 fixture={...fixture,lightPattern:'constant',ppfd:'-1'};assert.doesNotThrow(()=>context.reportSummary(),'invalid inputs must give a useful report status');
 const handler=html.split('\n').find(line=>line.startsWith("$('saveSession').addEventListener"));
 runInNewContext(handler,context);
 fixture={name:'Draft',ppfd:'',hours:'12',values:[],stats:null};save();assert.equal(captured.length,0,'empty survey must not publish zero-valued cultivation data');
 fixture={...fixture,ppfd:'500',hours:''};save();assert.equal(captured.at(-1).metrics.ppfdUmolM2S,500);assert.equal(captured.at(-1).metrics.dliMolM2Day,null,'missing hours must not publish zero DLI');
 fixture={...fixture,ppfd:'0',hours:'12'};save();assert.equal(captured.at(-1).metrics.ppfdUmolM2S,0);assert.equal(captured.at(-1).metrics.dliMolM2Day,0,'explicit measured zero remains valid');
 fixture={...fixture,ppfd:'500',lightPattern:'variable',schedule:[{ppfd:500,hours:12},{ppfd:'',hours:2}]};save();assert.equal(captured.at(-1).metrics.dliMolM2Day,null,'incomplete schedule must not save zero or partial DLI');
 const print=html.slice(html.indexOf('function updatePrintSummary()'),html.indexOf('function reportSummary()'));
 let printed='';context.$=()=>({set innerHTML(value){printed=value}});context.escapeHtml=value=>String(value);
 runInNewContext(print,context);fixture={...fixture,ppfd:'',lightPattern:'constant'};context.updatePrintSummary();assert.match(printed,/unavailable/);assert.doesNotMatch(printed,/0\.0 mol/);
 const normalizer=html.slice(html.indexOf('function normalizeImportedSurvey('),html.indexOf('function applySession('));
 const bounded=html.match(/function boundedValue\(v,min,max,fallback\)\{[^\n]+\}/)[0];
 const helper=html.slice(html.indexOf('function practiceSummary('),html.indexOf('function confirmMapReplacement('));
 const stats=html.match(/function computeStats\(nums\)\{[^\n]+\}/)[0];
 runInNewContext([bounded,helper,stats,normalizer].join('\n'),context);
 const draft={rows:3,cols:3,width:4,depth:4,ppfd:'',hours:'',values:[],lightPattern:'variable',schedule:[{ppfd:'',hours:''}]};
 const restored=context.normalizeImportedSurvey(draft);assert.ok(restored);assert.equal(restored.ppfd,'');assert.equal(restored.hours,'');assert.equal(restored.schedule.length,1,'partial schedule must not disappear on import');
 for(const patch of [{ppfd:true},{ppfd:3001},{hours:25},{schedule:[{ppfd:500,hours:25}]},{schedule:Array.from({length:13},()=>({ppfd:500,hours:1}))},{schedule:'invalid'}])assert.equal(context.normalizeImportedSurvey({...draft,...patch}),null);
 const practiceDraft={...draft,values:['0','0.39',500,'','','','','',''],mapSources:['','repeated','example','','','','','',''],stats:{avg:2900}};
 const clean=context.normalizeImportedSurvey(practiceDraft);
 assert.ok(clean.practice.includes('1 example')&&clean.practice.includes('1 copied'));
 assert.equal(clean.stats.avg,(500+.39)/3,'recalculate imported statistics from the grid');
 assert.equal(clean.values[0],'0');
 for(const invalid of [{values:[3200]},{values:[true]},{values:Array(10).fill(300)},{mapSources:['example']},{mapSources:Array(9).fill('bad')},{mapSources:Array(9).fill('example')}]){
  assert.equal(context.normalizeImportedSurvey({...practiceDraft,...invalid}),null);
 }
 fixture={...clean,name:'Demo',ppfd:'525',hours:'12',practice:clean.practice};
 const countBeforePractice=captured.length;
 save();
 assert.equal(captured.length,countBeforePractice,'practice data must not publish to shared cultivation history');
 assert.match(status.textContent,/Practice survey saved/);
 assert.match(context.reportSummary(),/Practice map/);
 context.updatePrintSummary();assert.match(printed,/Practice map/);
 const csvContext={...context,window:{}};
 const vendor=readFileSync(new URL('../site/public-route-patch/assets/vendor/papaparse-5.7.0.min.js',import.meta.url),'utf8');
 runInNewContext(vendor,csvContext);
 csvContext.window.Papa=csvContext.Papa;
 const csvCode=html.slice(html.indexOf('function mapCsvLines('),html.indexOf("$('exportCsv').addEventListener"))+
  html.slice(html.indexOf('function parseMapCsv('),html.indexOf("csvFile.addEventListener('change'"));
 runInNewContext(csvCode,csvContext);
 const lines=csvContext.mapCsvLines(clean.values,3,clean.mapSources);
 const roundTrip=csvContext.parseMapCsv(lines.join('\r\n'));
 assert.deepEqual(Array.from(roundTrip.values),Array.from(clean.values));
 assert.deepEqual(Array.from(roundTrip.sources),Array.from(clean.mapSources));
 assert.equal(csvContext.mapCsvLines(clean.values,3,[])[0],'row,column,ppfd');
 const legacy='row,column,ppfd\n1,1,0\n3,3,?';
 assert.equal(csvContext.parseMapCsv(legacy).values[0],'0');
 assert.equal(csvContext.parseMapCsv(legacy).values[8],'');
 for(const bad of ['1,1,77','4,1,3001','3,2,true','1,2,0x33','0,1,32','10,1,88','2,2,12,extra']){
  assert.throws(()=>csvContext.parseMapCsv(legacy+'\n'+bad));
 }
 assert.throws(()=>csvContext.parseMapCsv('row,column,ppfd,source\n3,3,25,unknown'));
 assert.throws(()=>csvContext.parseMapCsv('row,column,ppfd,source\n3,3,,example'));
 assert.throws(()=>csvContext.parseMapCsv('row,column,garbage\n3,3,25'));
 assert.ok(html.includes("let schedule=[{ppfd:'',hours:''}]"),'initial schedule must require real inputs, not unlabeled sample readings');
 let diarySave;const entries=[];context.THC={growlens:{addDiaryEntry:entry=>{entries.push(entry);return {ok:true}}}};
 context.$=()=>({addEventListener:(_,fn)=>{diarySave=fn}});
 runInNewContext(html.split('\n').find(line=>line.startsWith("$('saveLightGrowLens').addEventListener")),context);
 diarySave();assert.equal(entries.length,0,'practice surveys must not become GrowLens diary measurements');
 fixture={ppfd:'',hours:'12',values:[]};diarySave();assert.equal(entries.length,0,'empty draft must not create a diary measurement');
 fixture={ppfd:500,hours:'',values:[]};diarySave();assert.match(entries.at(-1).notes,/DLI unavailable/);
}
console.log('Survey report and saved-metric validity passed: missing is not zero, selected schedule is authoritative.');

{
 const manual=(minute,value=500,patch={})=>({at:new Date(Date.UTC(2026,11,15,0,minute)).toISOString(),value,basis:'ppfd',method:'quantum',source:'manual',sourceLabel:'Meter A',provenance:lightLogProvenance('quantum'),...patch});
 const modeled=manual(5,500,{source:'auto',provenance:lightLogProvenance('quantum',null,true)});
 const snapshot=manual(5,500,{readingId:'copy-1',source:'camera',sourceType:'camera',provenance:lightLogProvenance('quantum',reading)});
 const legacy=manual(5,500,{provenance:undefined});
 assert.equal(classifyLightLogRow(modeled),'repeated-display-model');
 assert.equal(classifyLightLogRow(snapshot),'copied-sensor-snapshot');
 assert.equal(classifyLightLogRow(legacy),'legacy-or-unverified-provenance');
 assert.equal(lightLogProvenance('estimate'),'operator-entered-estimate');
 assert.equal(lightLogProvenance('map'),'operator-entered-estimate');
 const dose=lightLogQuality([manual(0),manual(10)]);
 assert.equal(dose.estimatedRecordedSpanDose,.3);
 assert.equal(dose.coveredMs,600000);
 assert.equal(dose.physicalAccuracyVerified,false);
 assert.equal(dose.fullDayDLIVerified,false);
 for(const middle of [modeled,snapshot,legacy,manual(5,500,{method:'estimate',provenance:'operator-entered-estimate'})]){
  assert.equal(lightLogQuality([manual(0),middle,manual(10)]).estimatedRecordedSpanDose,null);
 }
 for(const last of [manual(16),manual(10,500,{sourceLabel:'Meter B'}),manual(10,500,{sourceLabel:''}),manual(10,500,{basis:'epar'}),manual(10,500,{method:'phone'})]){
  assert.equal(lightLogQuality([manual(0),last]).segments,0);
 }
 assert.equal(lightLogQuality([manual(0,0),manual(10,0)]).estimatedRecordedSpanDose,0);
 assert.equal(lightLogQuality([]).estimatedRecordedSpanDose,null);
 const {readFileSync}=await import('node:fs');
 const html=readFileSync(new URL('../site/public-route-patch/ppfd-chart/index.html',import.meta.url),'utf8');
 assert.match(html,/quality=lightLogQuality\(/);
 assert.match(html,/provenance:lightLogProvenance\(method.value,activeSnapshot,source==='auto'\)/);
 assert.match(html,/Repeat displayed estimate \(not live\)/);
 assert.match(html,/'verification','provenance','sensor_source'/);
}
console.log('Light logger provenance and bounded estimated dose: modeled, legacy, copied and incompatible readings cannot create an estimated dose segment.');

// Full, malformed, mixed-basis and duplicate history must remain recoverable.
{
 const {inspectLightLog,appendStoredLightLog,clearStoredLightLogBasis,isStoredLightLogRow}=await import('../site/public-route-patch/assets/thc-light-lab-reading-v1.mjs');
 const row={id:'old',at:'2026-01-01T00:00:00Z',basis:'ppfd',value:0,method:'quantum',source:'manual',provenance:'operator-reported-measurement',sourceLabel:'meter'};
 assert.equal(inspectLightLog(null).ok,true);
 for(const raw of [undefined,'{broken','null','{}','3','"text"']){
  const state=inspectLightLog(raw);assert.equal(state.ok,false);
  assert.equal(appendStoredLightLog(state,row).ok,false);assert.equal(clearStoredLightLogBasis(state,'ppfd').ok,false);
 }
 for(const value of [null,false,true,[],[100],{},' ',Infinity,3001,-1])assert.equal(isStoredLightLogRow({...row,value}),false);
 const state=inspectLightLog(JSON.stringify([row,{...row,id:'bad',value:[]},{...row,id:'epar',basis:'epar',value:500}]));
 assert.equal(state.invalidCount,1);assert.equal(state.readings.length,2);
 const next=appendStoredLightLog(state,{...row,id:'new',value:400});assert.ok(next.ok);assert.deepEqual(next.records.slice(0,3),state.records);
 const clear=clearStoredLightLogBasis(state,'ppfd');assert.deepEqual(clear.records,[state.records[1],state.records[2]]);
 const full=inspectLightLog(JSON.stringify(Array.from({length:2000},(_,i)=>({...row,id:'row-'+i}))));
 assert.equal(appendStoredLightLog(full,row).ok,false);assert.equal(full.records.length,2000);
 const copied=inspectLightLog(JSON.stringify([{...row,readingId:'sample'}]));
 assert.match(appendStoredLightLog(copied,{...row,readingId:'sample'}).reason,/already saved/);
 console.log('Light Lab history recovery: malformed roots, invalid values, capacity, provenance, duplicate and scoped clear passed.');
}
