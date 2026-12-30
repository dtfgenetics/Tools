import './test-root-zone-inputs.mjs';
import fs from 'node:fs';
import vm from 'node:vm';
import strict from 'node:assert/strict';
import path from 'node:path';

const root=process.cwd();
const errors=[];
const assert=(ok,msg)=>{if(!ok)errors.push(msg)};
const read=route=>fs.readFileSync(path.join(root,'site/public-route-patch',route,'index.html'),'utf8');

const rootZone=read('root-zone-temperature');
for(const signal of [
  'Root-zone temperature','Sensor / probe / plant position','Root-zone trend',
  'Multi-sensor / position comparison','Save to GrowLens','Export CSV','Backup JSON','Restore JSON',
  'Clear history','Enter valid measurements','universal root-zone target',
  'thc-timeseries-chart-v1.mjs','collectManualCultivationMeasurement'
]) assert(rootZone.includes(signal),'root-zone-temperature: missing '+signal);
assert(/aria-live=/i.test(rootZone),'root-zone-temperature: missing live feedback');
assert(/id="rootOut"[^>]*aria-live="polite"/i.test(rootZone),'root-zone-temperature: primary calculation result must announce updates');
assert(/min="0"[^>]*step="\.01"/i.test(rootZone),'root-zone-temperature: optional EC inputs must remain non-negative');
for(const signal of ['normalizeRootRecord','Backup contains no valid root-zone readings.','recalculated from canonical measurements','Reading not saved. Browser storage is unavailable.','Readings not cleared. Browser storage is unavailable.'])
  assert(rootZone.includes(signal),'root-zone-temperature: missing '+signal);
assert(rootZone.includes('root<-273.15||air<-273.15||solution<-273.15'),'root-zone-temperature: persisted temperatures must reject values below absolute zero');
assert(rootZone.includes('root>=-273.15')&&rootZone.includes('air>=-273.15')&&rootZone.includes('solution>=-273.15'),'root-zone-temperature: live inputs must reject temperatures below absolute zero');
assert(rootZone.includes("timings=['Lights on','Lights off','Before irrigation','After irrigation']"),'root-zone-temperature: persisted timing values must be constrained to supported choices');
assert(rootZone.includes('const record=normalizeRootRecord({...x'),'root-zone-temperature: local saves must pass through canonical record normalization');

const growth=read('plant-growth-tracker');
for(const signal of [
  'Plant Growth Tracker','Growth interval','Filtered growth summary','Growth trend',
  'Save to GrowLens','Export CSV','Backup JSON','Restore JSON','Print / Save report',
  'Clear history','Enter a valid growth interval','non-negative whole numbers',
  'renderTimeSeriesChart','collectManualCultivationMeasurement'
]) assert(growth.includes(signal),'plant-growth-tracker: missing '+signal);
assert(/aria-live=/i.test(growth),'plant-growth-tracker: missing live feedback');
assert(/id="growthOut"[^>]*aria-live="polite"/i.test(growth),'plant-growth-tracker: primary calculation result must announce updates');
for(const signal of ['normalizeGrowthRecord','Backup contains no valid plant-growth intervals.','growth rates recalculated from canonical measurements','Interval not saved. Browser storage is unavailable.','Intervals not cleared. Browser storage is unavailable.','Photo measurement backup not restored.','safePhotoLink(x.photoRef)'])
  assert(growth.includes(signal),'plant-growth-tracker: missing '+signal);
assert(growth.includes("heightRate:(b-a)/d")&&growth.includes("nodeRate:(n2-n1)/d"),'plant-growth-tracker: restored derived rates must be recomputed from canonical measurements');
assert(growth.includes("u=x.u==='in'?'in':x.u==='cm'?'cm':null"),'plant-growth-tracker: restore must validate height units');

const vent=read('co2-ventilation');
for(const signal of [
  'Air-change calculator','Delivered airflow factor','User target ACH',
  'This tool does not calculate CO₂ injection rates','Save to GrowLens','Export CSV',
  'Backup JSON','Restore JSON','Clear all plans','Enter valid room and airflow values',
  'ACH is a room-air exchange calculation, not a CO₂ exposure or enrichment target',
  'airChangesPerHour','deliveredCfmForAirChanges'
]) assert(vent.includes(signal),'co2-ventilation: missing '+signal);
assert((vent.match(/aria-live=/gi)||[]).length>=2,'co2-ventilation: expected live calculation feedback regions');
for(const signal of ['normalizeVentPlan','Backup contains no valid ventilation plans.','recalculated from canonical inputs','Plan not saved. Browser storage is unavailable.','Plan not deleted. Browser storage is unavailable.','Plans not cleared. Browser storage is unavailable.','Backup not restored. Browser storage is unavailable.'])
  assert(vent.includes(signal),'co2-ventilation: missing '+signal);
assert(vent.includes("unit=x.airUnit==='m3h'?'m3h':x.airUnit==='cfm'?'cfm':null"),'co2-ventilation: restore must validate airflow units');
assert(vent.includes('volumeFt3=lengthFt*widthFt*heightFt')&&vent.includes('airChangesPerHour(deliveredCfm,volumeFt3)'), 'co2-ventilation: restored volume and ACH must be recomputed from canonical inputs');

if(errors.length){
  console.error('Second-tier grow tool release gate failed:');
  for(const error of errors)console.error(' - '+error);
  process.exit(1);
}
// Run the shipped click handlers against full device history with storage denied.
for (const [label,html,cap,saveButton,clearButton,pickCurrent,nextButton,normalize] of [
  ['root',rootZone,500,'saveRoot','clearRoot','values','saveRootGrowLens','normalizeRootRecord'],
  ['growth',growth,1000,'saveGrowth','clearGrowth','current','saveGrowthGrowLens','normalizeGrowthRecord']
]){
 let allowWrite=false,draws=0,emitted=0,writes=[];
 const message={textContent:'',insertAdjacentHTML(_position,text){this.textContent=text}};
 const fixture={history:Array.from({length:cap},(_,i)=>({id:'old-'+i})),key:'fixture-history',
  rootZone:{value:'Fixture zone'},rootSensor:{value:'Fixture sensor'},rtime:{value:'Lights on'},
  rootOut:message,growthStatus:message,draw:()=>{draws++},confirm:()=>true,
  collectManualCultivationMeasurement:()=>{emitted++},
  [pickCurrent]:()=>({valid:true}),[normalize]:value=>({...value,id:'new-reading',u:'cm'}),
  [saveButton]:{},[clearButton]:{},THC:{context:{get:()=>({})},
    save:(key,value)=>{strict.equal(key,'fixture-history');if(!allowWrite)return false;writes.push(structuredClone(value));return true;}},
 };
 const evaluate=(begin,end,required=true)=>{
   const start=html.indexOf(begin),stop=html.indexOf(end,start);
   if(!required&&start===-1)return;
   strict.ok(start>=0&&stop>start,label+' handler not found: '+begin);
   vm.runInNewContext(html.slice(start,stop),fixture);
 };
 evaluate('function commitMeasurementHistory(', '\n'+saveButton+'.onclick=',false);
 evaluate(saveButton+'.onclick=', '\n'+nextButton+'.onclick=');
 if(label==='root')evaluate('clearRoot.onclick=', '\nbackupRoot.onclick');
 else{
  const start=html.indexOf('clearGrowth.onclick='),stop=html.indexOf('restoreGrowth.addEventListener',start);
  vm.runInNewContext(html.slice(start,stop),fixture);
 }
 fixture[saveButton].onclick();
 strict.equal(fixture.history.length,cap,label+' rejected save must not evict an old entry');
 strict.equal(fixture.history[0].id,'old-0');
 strict.match(message.textContent,/not saved.*storage is unavailable/i);
 fixture[clearButton].onclick();
 strict.equal(fixture.history.length,cap,label+' rejected clear must not mutate history');
 strict.match(message.textContent,/not cleared.*storage is unavailable/i);
 strict.equal(draws,0);
 strict.equal(emitted,0);
 allowWrite=true;
 fixture[saveButton].onclick();
 strict.equal(writes[0][0].id,'old-1');
 strict.equal(writes[0].at(-1).id,'new-reading');
 fixture[clearButton].onclick();
 strict.deepEqual(writes[1],[]);
 strict.equal(draws,2);
 strict.equal(emitted,1);
}

// Photo metadata follows the same write-first rule; its files are never uploaded here.
{
 const controls=Object.fromEntries(['savePhotoMeasurement','restorePhotoMeasurements','backupPhotoMeasurements','exportPhotoMeasurements','clearPhotoMeasurements','photoRef','plantId','growthStage','photoMeasureLabel'].map(id=>[id,{value:'',addEventListener(name,fn){this[name]=fn}}]));
 const messages={textContent:'',innerHTML:'',insertAdjacentHTML(_,value){this.innerHTML=value}};
 const records=[{id:'saved-photo-measurement'}];
 let allowWrite=false, redraws=0;
 const writes=[];
 const context={measurements:records, currentMeasurement:{unit:'cm',distance:2,points:[]},calibration:{points:[],knownDistance:1},fileInput:{files:[]},crypto:{randomUUID:()=> 'fixture-id'},
  photoKey:'photo-fixture',status:messages,confirm:()=>true,renderHistory:()=>{redraws++},e:x=>String(x),validSavedMeasurement:()=>true,
  $p:id=>controls[id],THC2:{context:{get:()=>({})},restoreJson:async()=>[{id:'restored-photo-measurement'}],save:(key,value)=>{strict.equal(key,'photo-fixture');if(!allowWrite)return false;writes.push(structuredClone(value));return true;}}};
 const start=growth.indexOf('function commitPhotoMeasurements(');
 const end=growth.indexOf("\nwindow.addEventListener('pagehide'",start);
 strict.ok(start>=0&&end>start,'Photo history handlers must be present');
 vm.runInNewContext(growth.slice(start,end),context);
 controls.savePhotoMeasurement.onclick();
 strict.match(messages.textContent,/Photo measurement not saved/);
 controls.clearPhotoMeasurements.onclick();
 strict.match(messages.textContent,/Photo measurements not cleared/);
 await controls.restorePhotoMeasurements.change({target:{files:[{}],value:'fixture.json'}});
 strict.match(messages.innerHTML,/Photo measurement backup not restored/);
 strict.equal(context.measurements,records);
 strict.equal(redraws,0);
 allowWrite=true;
 await controls.restorePhotoMeasurements.change({target:{files:[{}],value:'fixture.json'}});
 strict.deepEqual(writes[0],[{id:'restored-photo-measurement'}]);
 strict.equal(redraws,1);
}
console.log('Second-tier grow tool release gate passed: root-zone-temperature, plant-growth-tracker, co2-ventilation.');
