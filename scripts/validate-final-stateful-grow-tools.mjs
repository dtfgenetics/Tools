import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import strict from 'node:assert/strict';

const root=process.cwd();
const errors=[];
const assert=(ok,msg)=>{if(!ok)errors.push(msg)};
const read=route=>fs.readFileSync(path.join(root,'site/public-route-patch',route,'index.html'),'utf8');

const vpd=read('vpd-chart');
for(const signal of [
  'Clear all profiles','Print / Save report','clearVpdProfiles','printVpdReport',
  'All saved VPD profiles cleared.','Backup JSON','Restore JSON','Save current to GrowLens'
]) assert(vpd.includes(signal),'vpd-chart: missing '+signal);

const breeder=read('breeder-pedigree');
for(const signal of [
  'Clear all records','clearPedigree','Clear all saved breeder/pedigree records on this device?',
  'All breeder/pedigree records cleared.','Backup JSON','Restore JSON','Print / Save report',
  'Save focused line to GrowLens'
]) assert(breeder.includes(signal),'breeder-pedigree: missing '+signal);
for(const signal of ['normalizeBreederRecord','normalizePedigreeCollection','Backup contains no structurally valid pedigree records.','graph-integrity validation','Browser storage is unavailable. Export or print the pedigree instead.'])
  assert(breeder.includes(signal),'breeder-pedigree: missing '+signal);
assert(breeder.includes("breederGenerations=['F1','F2','F3','F4','F5','BX1','BX2','S1','IBL','Other']"),'breeder-pedigree: persisted generation values must be constrained');
assert(breeder.includes('Number.isInteger(population)&&population<0')===false,'breeder-pedigree: invalid population predicate detected');
assert(breeder.includes('!Number.isInteger(population)||population<0'),'breeder-pedigree: population must be a non-negative whole number');
assert(breeder.includes('issues.selfRefs.length||issues.cycles.length||issues.conflicts.length'),'breeder-pedigree: restored graph must fail structural lineage issues');
assert(breeder.includes('Use a distinct line/accession name or correct the existing record before saving.'),'breeder-pedigree: conflicting parentage must fail closed');

const photo=read('photoperiod-planner');
for(const signal of [
  'Clear schedules','scheduleValid','Correct the schedule before saving.',
  'Correct the schedule before saving to GrowLens.',
  'Correct the schedule before sending it to Light Lab.',
  'Saved photoperiod schedules cleared.','Backup JSON','Restore JSON',
  'Print / Save report','Export CSV'
]) assert(photo.includes(signal),'photoperiod-planner: missing '+signal);
assert(photo.includes('Number(x.h)>=0&&Number(x.h)<=24'),'photoperiod-planner: restore must reject invalid clock hours');
assert(photo.includes('Number(x.p)>=0'),'photoperiod-planner: restore must reject negative PPFD');
assert(photo.includes('saveSchedule.disabled=!valid'),'photoperiod-planner: invalid schedules must disable local save');

if(errors.length){
  console.error('Final stateful grow-tool release gate failed:');
  for(const error of errors)console.error(' - '+error);
  process.exit(1);
}
// Execute the shipped browser handlers with deterministic storage failures.
let allowWrite=false,draws=0,collected=0;
const writes=[];
const handlers = vm.createContext({
  schedules: Array.from({length:200},(_,i)=>({id:'plan-'+i})),
  key:'history', handoffKey:'handoff',
  saveSchedule:{}, useInLightLab:{}, clearScheduleControl:{},
  $:()=>handlers.clearScheduleControl, confirm:()=>true,
  photoOut:{insertAdjacentHTML(_,message){this.message=message}},
  photoWarning:{innerHTML:''}, window:{location:{href:'/photoperiod-planner/'}},
  values:()=>({id:'new-plan',name:'Test schedule'}),
  scheduleValid:()=>true, normalizeSchedule:x=>x,
  draw:()=>{draws++}, collectCultivationToolResult:()=>{collected++},
  THC:{context:{get:()=>({})},save:(key,value)=>{
    if(!allowWrite)return false;
    writes.push({key,value:structuredClone(value)});
    return true;
  }}
});
for(const [start,end] of [
  ['function commitSchedules(', '\ndocument.querySelectorAll'],
  ['saveSchedule.onclick=', '\nsaveScheduleGrowLens.onclick'],
  ['useInLightLab.onclick=', '\ncompareScheduleA.addEventListener'],
  ["$('clearSchedules').onclick=", '\nbackupSchedules.onclick']
]){
  const at=photo.indexOf(start);
  const stop=photo.indexOf(end,at);
  strict.ok(at>=0 && stop>at, 'Missing shipped photoperiod handler: '+start);
  vm.runInContext(photo.slice(at,stop),handlers);
}
handlers.useInLightLab.onclick();
strict.equal(handlers.window.location.href,'/photoperiod-planner/','Rejected handoff must stay on the planner');
strict.match(handlers.photoWarning.innerHTML,/Schedule not sent.*Browser storage is unavailable/);
handlers.saveSchedule.onclick();
strict.equal(handlers.schedules.length,200,'Rejected save must not evict the oldest plan');
strict.equal(handlers.schedules[0].id,'plan-0');
strict.equal(handlers.schedules.at(-1).id,'plan-199');
strict.equal(collected,0);
handlers.clearScheduleControl.onclick();
strict.equal(handlers.schedules.length,200);
strict.match(handlers.photoOut.message,/Schedules not cleared/);
strict.equal(draws,0);
strict.equal(writes.length,0);
allowWrite=true;
handlers.useInLightLab.onclick();
strict.equal(writes[0].key,'handoff');
strict.equal(writes[0].value.version,1);
strict.equal(writes[0].value.schedule.id,'new-plan');
strict.equal(handlers.window.location.href,'/ppfd-chart/');
handlers.saveSchedule.onclick();
strict.equal(writes[1].value.length,200);
strict.equal(writes[1].value[0].id,'plan-1');
strict.equal(writes[1].value.at(-1).id,'new-plan');
strict.equal(collected,1);
handlers.clearScheduleControl.onclick();
strict.deepEqual(writes[2].value,[]);
strict.equal(draws,2);
console.log('Final stateful grow-tool release gate passed: vpd-chart, breeder-pedigree, photoperiod-planner.');
