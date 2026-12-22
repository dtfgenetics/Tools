import fs from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';

const shared=fs.readFileSync('site/public-route-patch/assets/thc-tool-suite-v1.js','utf8');
const growth=fs.readFileSync('site/public-route-patch/plant-growth-tracker/index.html','utf8');
const root=fs.readFileSync('site/public-route-patch/root-zone-temperature/index.html','utf8');
const errors=[];
const ok=(v,m)=>{if(!v)errors.push(m)};

for(const token of [
  'addDiaryEntry:(input)=>',
  "type:'note'",
  'plantId:r.plantId',
  'cycleId:r.cycleId',
  "title:title.slice(0,180)",
  "notes:String(input?.notes||'').slice(0,4000)",
  'createdAt:input?.createdAt||new Date().toISOString()'
]) ok(shared.includes(token),'shared GrowLens diary bridge missing: '+token);

for(const [slug,html,tokens] of [
  ['plant-growth-tracker',growth,['id="saveGrowthGrowLens"','THC.growlens.addDiaryEntry','Plant growth measurement','nodes/day']],
  ['root-zone-temperature',root,['id="saveRootGrowLens"','THC.growlens.addDiaryEntry','Root-zone temperature measurement','root-air Δ']]
]){
  for(const token of tokens) ok(html.includes(token),slug+' missing GrowLens diary integration token: '+token);
}

if(errors.length){
  console.error('GrowLens tool diary bridge validation failed:');
  for(const error of errors) console.error(' - '+error);
  process.exit(1);
}
console.log('GrowLens diary bridges validated for Plant Growth and Root-Zone Temperature tools.');

// Execute the actual shared browser script with a rejecting localStorage.
// Every public write API must distinguish a durable save from a failed one.
const stateKey='thc-growlens-state-v1',contextKey='thc-cultivation-context-v1';
const baseline=JSON.stringify({
  spaces:[{id:'s',name:'Room'}],cycles:[{id:'c',name:'Existing',spaceId:'s',status:'active'}],
  plants:[{id:'p',name:'Plant'}],readings:[{id:'old'}]
});
const writeCases=[
  ['addEnvironmentReading',{temperatureC:22,humidity:50},'readings'],
  ['addIrrigationRecord',{volumeAppliedMl:100},'irrigationRecords'],
  ['addObservation',{notes:'Observation'},'observations'],
  ['addDiaryEntry',{title:'Diary note'},'diary'],
  ['addFeedingRecord',{waterVolumeMl:100},'feedingRecords'],
  ['addReservoirRecord',{name:'Water sample'},'reservoirRecords'],
  ['addHarvestRecord',{lotId:'test'},'harvestRecords'],
  ['addCycle',{name:'New cycle',startDate:'2026-12-20',stage:'seedling'},'cycles'],
  ['addTasks',[{title:'Review records',dueDate:'2026-12-20'}],'tasks']
];
for(const [method,input,field] of writeCases){
  let stored=baseline,blocked=true;
  const events=[];
  const window={dispatchEvent(event){events.push(event)}};
  vm.runInNewContext(shared,{
    window,
    document:{querySelector:()=>null,querySelectorAll:()=>[]},
    localStorage:{
      getItem:key=>key===stateKey?stored:key===contextKey?JSON.stringify({room:'Room',grow:'Existing',plant:'Plant'}):null,
      setItem(key,value){
        assert.equal(key,stateKey);
        if(blocked)throw new Error('Quota exceeded');
        stored=value;
      }
    },
    CustomEvent:class{constructor(type,options){this.type=type;this.detail=options.detail}}
  });
  const rejected=window.THC.growlens[method](input);
  assert.equal(rejected.ok,false,method+' falsely confirmed a rejected write');
  assert.match(rejected.reason,/storage|save/i);
  if(method==='addTasks')assert.equal(rejected.created,0);
  assert.equal(stored,baseline,method+' altered saved state');
  assert.equal(events.length,0,method+' emitted a false saved event');
  blocked=false;
  const result=window.THC.growlens[method](input);
  assert.equal(result.ok,true,method+' successful retry must commit');
  assert.equal(JSON.parse(stored)[field].length,(JSON.parse(baseline)[field]?.length??0)+1);
  assert.equal(events.length,1,method+' must emit exactly one success event');
  assert.equal(events[0].type,'growlens:state-saved');
  if(method==='addTasks')assert.equal(result.created,1);
}
console.log('All nine GrowLens write APIs validated against quota rejection, preservation, success and event receipts.');
