import fs from 'node:fs';
import path from 'node:path';

const root=process.cwd();
const errors=[];
const assert=(ok,msg)=>{if(!ok)errors.push(msg)};
const read=route=>fs.readFileSync(path.join(root,'site/public-route-patch',route,'index.html'),'utf8');

const dryCure=read('dry-cure-lab');
for(const signal of [
  'THC Dry & Cure Lab','Enter a valid drying checkpoint','Clear workspace',
  'Save checkpoint','Save harvest to GrowLens','Export CSV','Print / Save report',
  'Backup JSON','Restore JSON','water activity must be 0–1',
  'collectManualCultivationMeasurement','renderTimeSeriesChart','mountLiveToolAdapter'
]) assert(dryCure.includes(signal),'dry-cure-lab: missing '+signal);
assert(/current weight must be between zero and starting weight/i.test(dryCure),'dry-cure-lab: missing impossible-weight validation');
for(const signal of ['normalizeDryCheckpoint','normalizeDryProgram','Backup contains no valid dry/cure checkpoints or programs.','weight-loss, dew-point, and program deltas recalculated from canonical measurements','Browser storage is unavailable. Export or print the checkpoint instead.'])
  assert(dryCure.includes(signal),'dry-cure-lab: missing '+signal);
assert(dryCure.includes('loss=(s-cur)/s*100')&&dryCure.includes('day=loss/(hrs/24)'), 'dry-cure-lab: restored weight-loss metrics must be recomputed');
assert(dryCure.includes('dewPointC=dewPoint(t,rh)'), 'dry-cure-lab: restored dew point must be recomputed');
assert(dryCure.includes('dewPointC>tempC'), 'dry-cure-lab: staged programs must reject dew point above stage temperature');

const dryback=read('dryback-lab');
for(const signal of [
  'THC Irrigation & Dryback Lab','Enter a valid dryback event','Clear workspace',
  'Save event','Save to GrowLens','Export CSV','Print / Save report',
  'Backup JSON','Restore JSON','target low cannot exceed target high',
  'collectManualCultivationMeasurement','renderTimeSeriesChart','mountLiveToolAdapter'
]) assert(dryback.includes(signal),'dryback-lab: missing '+signal);
assert(dryback.includes('if(!x.savable)return'),'dryback-lab: invalid event save must be blocked');
for(const signal of ['normalizeDrybackEvent','Backup contains no valid dryback events, profiles, or steering templates.','raw-input events were recalculated from canonical measurements.','Browser storage is unavailable. Export or print the event instead.'])
  assert(dryback.includes(signal),'dryback-lab: missing '+signal);
assert(dryback.includes('raw=x.raw'), 'dryback-lab: saved events must preserve raw dryback inputs');
assert(dryback.includes('pct=drybackPercent(wet,low,current)')&&dryback.includes('rate=ratePerHour(pct,hours)'), 'dryback-lab: raw-input restore must recompute dryback percent and rate');
for(const signal of ['normalizeDrybackProfile','normalizeSteeringTemplate','derivationStatus','recomputed-from-raw','legacy-derived'])
  assert(dryback.includes(signal),'dryback-lab: missing '+signal);
assert(dryback.includes('.map(normalizeDrybackProfile).filter(Boolean)'),'dryback-lab: reference profiles must be normalized on load/restore');
assert(dryback.includes('.map(normalizeSteeringTemplate).filter(Boolean)'),'dryback-lab: steering templates must be normalized on load/restore');
assert(dryback.includes("'derivation_status'"),'dryback-lab: exports must disclose whether event metrics were recomputed or legacy-derived');

const env=read('environment-control');
for(const signal of [
  'THC Environmental Control Center','CO₂ (ppm, optional)',
  'Enter valid environment and guardrail values','Clear history',
  'Save to GrowLens','Export CSV','Print / Save report','Backup JSON','Restore JSON',
  'co2_ppm','co2Ppm:x.co2','collectManualCultivationMeasurement',
  'renderTimeSeriesChart','mountLiveToolAdapter'
]) assert(env.includes(signal),'environment-control: missing '+signal);
assert(env.includes('vpd high guardrail cannot be below the low guardrail')||env.includes('VPD high guardrail cannot be below the low guardrail'),'environment-control: missing guardrail-order validation');
assert(env.includes("co2Value=$('co2').value"),'environment-control: CO2 input must be read explicitly');
for(const signal of ['normalizeEnvironmentRecord','normalizeGuardrailProfile','Backup contains no valid environment readings.','VPD, dew point, DLI, and alerts recalculated from canonical measurements.','Browser storage is unavailable. Export or print the reading instead.'])
  assert(env.includes(signal),'environment-control: missing '+signal);
assert(env.includes('v=Math.max(0,leafVpd(t,rh,l))')&&env.includes('dew=dewPoint(t,rh)')&&env.includes('dli=dliFromPpfd(p,ph)'), 'environment-control: restored derived metrics must be recomputed');
assert(env.includes('t<-273.15')&&env.includes('l<-273.15')&&env.includes('root<-273.15'),'environment-control: persisted temperatures must reject values below absolute zero');
assert(env.includes('t>=-273.15')&&env.includes('l>=-273.15')&&env.includes('rootValue>=-273.15'),'environment-control: live temperatures must reject values below absolute zero');
assert(env.includes('normalizeEnvironmentRecord(record)'),'environment-control: saved readings must pass canonical normalization');
assert(env.includes('history=(Array.isArray(THC.load(key,[]))')&&env.includes('.map(normalizeEnvironmentRecord).filter(Boolean)'),'environment-control: persisted history must be normalized on load');
assert(env.includes('profiles=(Array.isArray(THC.load(profileKey,[]))')&&env.includes('.map(normalizeGuardrailProfile).filter(Boolean)'),'environment-control: saved guardrail profiles must be normalized on load');
for(const signal of ['Optional telemetry dashboard failed to mount.','Optional telemetry alert board failed to mount.','Optional live environment adapter failed to mount.'])
  assert(env.includes(signal),'environment-control: optional runtime boundary missing '+signal);
assert(env.includes("let telemetryDashboard={getPackets:()=>[]}")&&env.includes('try{telemetryDashboard=mountTelemetryDashboard'), 'environment-control: telemetry dashboard must fail safe to an empty packet source');
assert(env.includes('try{mountTelemetryAlertBoard')&&env.includes('try{mountLiveToolAdapter'), 'environment-control: optional alert/live adapters must not block core calculator initialization');

if(errors.length){
  console.error('Third-tier grow tool release gate failed:');
  for(const error of errors)console.error(' - '+error);
  process.exit(1);
}


const {runInNewContext}=await import('node:vm');
const {drybackPercent,ratePerHour}=await import('../site/public-route-patch/assets/thc-cultivation-math-v1.mjs');
const {irrigationMetrics,ecComparison}=await import('../site/public-route-patch/assets/thc-solution-irrigation-core-v1.mjs');
const inputs={dry:{value:'2'},wet:{value:'5'},current:{value:'4.1'},hours:{value:'8'},targetDryLow:{value:'10'},targetDryHigh:{value:'40'},inputVol:{value:'1000'},runoff:{value:'150'},mediaVol:{value:'4000'},feedEc:{value:''},rootEc:{value:''}};
const node=id=>inputs[id]??={value:''};
const context={THC:{num:id=>Number(node(id).value),fmt:(n,d)=>Number.isFinite(n)?n.toFixed(d):'—'},$:node,mode:{value:'weight'},steeringPhase:{value:'P0'},dryOut:{},saveDry:{},saveDryGrowLens:{},drybackPercent,ratePerHour,irrigationMetrics,ecComparison};
const readStart=dryback.indexOf('function readMeasurement(');
runInNewContext(dryback.slice(readStart===-1?dryback.indexOf('function values()'):readStart,dryback.indexOf('const localNow=')),context);
context.render();
assert(Math.abs(context.values().pct-30)<1e-8 && context.values().drain===15,'dryback: known input must give 30% dryback and 15% drainage');
assert(!context.saveDry.disabled && !context.saveDryGrowLens.disabled,'dryback: valid event must be savable');
for(const [id,value] of [['dry',''],['current',''],['current','5.1'],['current','1.9'],['targetDryLow',''],['targetDryHigh','101'],['runoff',''],['runoff','-1'],['mediaVol','0']]){
  const original=inputs[id].value;inputs[id].value=value;context.render();
  assert(context.saveDry.disabled&&context.saveDryGrowLens.disabled,'dryback: invalid '+id+'='+value+' must block both destinations');
  inputs[id].value=original;
}
inputs.runoff.value='';
context.render();
assert(context.values().drain===null && context.dryOut.innerHTML.includes('30.0%'),'dryback: incomplete volumes must not hide valid dryback or invent drainage');
inputs.runoff.value='0';
context.render();
assert(context.values().drain===0&&!context.saveDry.disabled,'dryback: measured zero runoff must remain valid');
if(errors.length)throw new Error(errors.join('\n'));
console.log('Third-tier grow tool release gate passed: dry-cure-lab, dryback-lab, environment-control.');

const strict=(await import('node:assert/strict')).default;
const {runInNewContext}=await import('node:vm');
const stateSource=dryCure.slice(dryCure.indexOf("const key='thc-dry-cure-checkpoints-v1'"),dryCure.indexOf('function values('));
const restoreSource=dryCure.match(/^restoreDryCure\.addEventListener.*$/m)?.[0];
const clearSource=dryCure.match(/clearDryCure\.onclick=.*?;backupDryCure\.onclick/s)?.[0]?.split(';backupDryCure.onclick')[0];
strict(restoreSource&&clearSource,'Expected the actual Dry & Cure workspace handlers');
const oldCheckpoint={lot:'Original lot'},oldProgram={id:'original-program'},newCheckpoint={lot:'Restored lot'},newProgram={id:'restored-program'};
const legacyCheckpointKey='thc-dry-cure-checkpoints-v1',legacyProgramKey='thc-dry-cure-programs-v1';
const persisted=new Map([[legacyCheckpointKey,[oldCheckpoint]],[legacyProgramKey,[oldProgram]]]);
const stateKey='thc-dry-cure-workspace-state-v1';
let refused=true, approveRestore=true, writes=[], restoreHandler, message='', confirmations=0;
const clearDryCure={};
const context={normalizeDryCheckpoint:x=>x?.lot?x:null,normalizeDryProgram:x=>x?.id?x:null,confirm:()=>{confirmations++;return approveRestore},
 restoreDryCure:{addEventListener:(_,callback)=>{restoreHandler=callback}},clearDryCure,
 dryCureOut:{insertAdjacentHTML:(_,html)=>{message=html}},
 refreshPrograms:()=>{},renderProgram:()=>{},render:()=>{},draw:()=>{},mountLiveToolAdapter:()=>{},
 document:{getElementById:()=>null},THC:{esc:String,load:(key,defaultValue)=>persisted.get(key)??defaultValue,
 save:(key,value)=>{writes.push(key);if(refused&&key!==legacyCheckpointKey)return false;persisted.set(key,value);return true}}};
runInNewContext(stateSource+'\n'+restoreSource+'\n'+clearSource,context);
const input=()=>({target:{value:'test.json',files:[{text:async()=>JSON.stringify({schema:'thc-dry-cure-workspace',version:2,records:[{checkpoints:[newCheckpoint],programs:[newProgram]}]})}]}});
const malformedBackups=[
 {schema:'thc-dry-cure-workspace',version:2,records:[{checkpoints:[newCheckpoint]}]},
 {schema:'thc-dry-cure-workspace',version:2,records:[{checkpoints:[newCheckpoint,null],programs:[newProgram]}]},
 {schema:'thc-dry-cure-workspace',version:2,records:[{checkpoints:[newCheckpoint],programs:[newProgram,{}]}]},
 {schema:'thc-dry-cure-workspace',version:2,records:[{checkpoints:[],programs:[newProgram]},{}]},
 {schema:'thc-dry-cure-workspace',version:2,records:[{checkpoints:Array(501).fill(newCheckpoint),programs:[newProgram]}]},
 {schema:'thc-dry-cure-checkpoints',version:1,records:[newCheckpoint,null]},
];
for(const backup of malformedBackups){
 const event={target:{value:'test.json',files:[{text:async()=>JSON.stringify(backup)}]}};
 await restoreHandler(event);
 strict(writes.length===0&&confirmations===0,'Invalid backup must be rejected before confirmation or storage');
 strict(message.includes('Backup')&&event.target.value==='','Invalid backup must describe the error and allow reselection');
}
await restoreHandler(input());
strict(persisted.get(legacyCheckpointKey)[0]===oldCheckpoint,'Refused restore must not overwrite even one legacy list');
strict(persisted.get(legacyProgramKey)[0]===oldProgram,'Refused restore must keep legacy programs');
strict(message.includes('storage is unavailable'),'Refused restore must be reported honestly');
strict(writes.length===1&&writes[0]===stateKey,'A workspace restore must attempt exactly one write');
clearDryCure.onclick();
strict(!persisted.has(stateKey)&&message.includes('could not be cleared'),'Refused clear must preserve both lists');
refused=false;writes=[];
await restoreHandler(input());
strict(writes.length===1&&persisted.get(stateKey)?.checkpoints[0]?.lot===newCheckpoint.lot&&persisted.get(stateKey)?.programs[0]?.id===newProgram.id,'Successful restore commits both lists as one workspace');
approveRestore=false;writes=[];
const declined=input();
await restoreHandler(declined);
strict(writes.length===0&&declined.target.value==='','Declining must not write and must permit selecting the same file again');
approveRestore=true;
await restoreHandler({target:{value:'legacy.json',files:[{text:async()=>JSON.stringify({schema:'thc-dry-cure-checkpoints',version:1,records:[oldCheckpoint]})}]}});
strict(writes.length===1&&persisted.get(stateKey)?.checkpoints[0]?.lot===oldCheckpoint.lot&&persisted.get(stateKey)?.programs[0]?.id===newProgram.id,'Legacy backup restores checkpoints without dropping programs');
clearDryCure.onclick();
const afterReload=runInNewContext(stateSource+'\n({checkpoints,programs})',{THC:context.THC,normalizeDryCheckpoint:context.normalizeDryCheckpoint,normalizeDryProgram:context.normalizeDryProgram});
strict(afterReload.checkpoints.length===0&&afterReload.programs.length===0,'Cleared workspace must not resurrect legacy data on reload');

strict((dryCure.match(/THC\.load\((?:key|programKey),/g)||[]).length===2, 'Legacy lists must only be read inside the workspace fallback');

console.log('Dry & Cure restore validation and atomic workspace checks passed.');
