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

const operations=[
  ['addEnvironmentReading','readings',{temperatureC:22,humidity:55}],
  ['addIrrigationRecord','irrigationRecords',{volumeAppliedMl:90}],
  ['addObservation','observations',{notes:'Fixture observation'}],
  ['addDiaryEntry','diary',{title:'Fixture diary note',notes:'Fixture text'}],
  ['addFeedingRecord','feedingRecords',{waterVolumeMl:50}],
  ['addReservoirRecord','reservoirRecords',{name:'Fixture sample'}],
  ['addHarvestRecord','harvestRecords',{lotId:'Fixture lot'}],
  ['addCycle','cycles',{name:'New fixture cycle',startDate:'2026-12-19'}],
  ['addTasks','tasks',[{title:'Fixture task',dueDate:'2026-12-20'}]]
];
for(const [method,collection,input] of operations){
  const key='thc-growlens-state-v1';
  const entry={id:'existing-1'};
  const original={
    spaces:[{id:'space-1',name:'Fixture room'}],
    plants:[{id:'plant-1',name:'Fixture plant'}],
    cycles:[{id:'cycle-1',spaceId:'space-1',name:'Fixture cycle',status:'active'}],
    ...(collection==='cycles'?{}:{[collection]:[entry]})
  };
  const initialJson=JSON.stringify(original);
  const map=new Map([[key,initialJson],['thc-cultivation-context-v1',JSON.stringify({room:'Fixture room',plant:'Fixture plant',grow:'Fixture cycle'})]]);
  const events=[];
  let allowWrite=false;
  const window={dispatchEvent:event=>events.push({type:event.type,atDispatch:map.get(key)})};
  const fixture={
    document:{querySelector:()=>null,querySelectorAll:()=>[]},
    localStorage:{getItem:k=>map.get(k)??null,setItem:(k,value)=>{
      if(k===key&&!allowWrite)throw new Error('Fixture storage write rejected');
      map.set(k,value);
    }},
    window,CustomEvent:class{constructor(type,{detail}){this.type=type;this.detail=detail}},
  };
  vm.runInNewContext(shared,fixture,{filename:'thc-tool-suite-v1.js'});
  const bridge=window.THC.growlens;
  const rejected=bridge[method](input);
  assert.equal(rejected.ok,false,method+' must not report an unsaved write as success');
  assert.match(rejected.reason,/storage is unavailable/i);
  if(method==='addTasks')assert.equal(rejected.created,0);
  assert.equal(map.get(key),initialJson,method+' must leave saved state intact');
  assert.equal(events.length,0,method+' must not notify listeners about an unsaved write');
  allowWrite=true;
  const success=bridge[method](input);
  assert.equal(success.ok,true,method+' retry should succeed');
  if(method==='addTasks')assert.equal(success.created,1);
  const persisted=JSON.parse(map.get(key));
  assert.equal(persisted[collection].length,original[collection].length+1);
  assert.deepEqual(persisted[collection].slice(0,-1),original[collection]);
  assert.equal(events.length,1);
  assert.equal(events[0].type,'growlens:state-saved');
  assert.equal(events[0].atDispatch,map.get(key),method+' must persist before dispatching');
}
console.log('All nine GrowLens write bridges preserve saved entries, report rejected writes, and notify only after persistence.');
