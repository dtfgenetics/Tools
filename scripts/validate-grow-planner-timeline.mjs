import fs from 'node:fs';

const html=fs.readFileSync('site/public-route-patch/grow-planner/index.html','utf8');

function ok(value,message){ if(!value) throw new Error(message); }

for(const marker of [
  'id="growTimeline"',
  'Cycle timeline',
  'function renderTimeline(p)',
  'grow-timeline-track',
  'grow-stage',
  'grow-today',
  'total planned span',
  'Today falls inside this plan.',
  'Create GrowLens stage tasks'
]) ok(html.includes(marker),`Grow Planner timeline missing: ${marker}`);

ok(html.includes('overflow-x:auto'),'Grow Planner timeline must preserve mobile horizontal scrolling');
ok(html.includes('const visible=p.filter(x=>x.days>0)'),'zero-day stages must not consume visual timeline width');
ok(html.includes('offset/total'),'today marker must be positioned relative to the planned span');

console.log('Grow Planner timeline contract passed.');

const {runInNewContext}=await import('node:vm');
const source=html.slice(html.indexOf('function addDays('),html.indexOf('function plannerInputsValid('));
const baselineTZ=process.env.TZ;
try{
  for(const timezone of ['UTC','Pacific/Kiritimati','Pacific/Pago_Pago','America/Chicago']){
    process.env.TZ=timezone;
    const {buildPlanStages}=runInNewContext(source+'\n({buildPlanStages})');
    const stages=buildPlanStages('2028-02-28',[1,0,1,2,0,1]);
    ok(stages?.[0].start==='2028-02-28'&&stages[0].end==='2028-02-29',timezone+': date-only math must preserve the selected date and leap day');
    ok(stages[1].start===stages[1].end&&stages[2].end==='2028-03-01',timezone+': a skipped stage must not consume a day');
    ok(buildPlanStages('2027-02-29',[1,0,1,2,0,1])===null,timezone+': impossible restored dates must not roll over');
    ok(buildPlanStages('9999-12-31',[1,0,0,0,0,0])===null,timezone+': date range overflow must be rejected');
    const dst=buildPlanStages('2026-03-07',[1,1,1,0,0,0]);
    ok(dst?.[2].end==='2026-03-10',timezone+': three calendar days must span daylight saving changes');
  }
} finally {
  if(baselineTZ===undefined)delete process.env.TZ;
  else process.env.TZ=baselineTZ;
}

const assert=(await import('node:assert/strict')).default;
const handlers=html.match(/^(?:savePlan|clearPlans)\.onclick=.*$/gm);
assert.equal(handlers?.length,2,'Planner persistence handlers must be present');
const rows=Array.from({length:200},(_,i)=>({name:'Plan '+i}));
const candidate={name:'New plan',start:'2028-02-29',stages:[]};
let allow=false, saved, redraws=0, handoffs=0;
const fixture={key:'fixture',backupVersion:1,savedPlans:rows.slice(),savePlan:{},clearPlans:{},backupPlans:{},planStatus:{},
  confirm:()=>true,plannerInputsValid:()=>true,currentPlan:()=>candidate,renderPlanRows:()=>{redraws++},
  collectCultivationToolResult:()=>{handoffs++},
  THC:{save:(_,data)=>{saved=Array.from(data);return allow},context:{get:()=>({})}}};
runInNewContext(handlers.join('\n'),fixture);
fixture.savePlan.onclick();
assert.deepEqual(fixture.savedPlans,rows,'A refused capped save must preserve all existing plans');
assert.equal(saved.length,200);
assert.equal(saved.at(-1),candidate);
assert.equal(redraws,0);
assert.equal(handoffs,0);
fixture.clearPlans.onclick();
assert.deepEqual(fixture.savedPlans,rows,'A refused clear must preserve all existing plans');
assert.match(fixture.planStatus.innerHTML,/could not be cleared/i);
assert.equal(redraws,0);
allow=true;
fixture.savePlan.onclick();
assert.deepEqual(Array.from(fixture.savedPlans),[...rows.slice(1),candidate]);
assert.equal(handoffs,1);
fixture.clearPlans.onclick();
assert.equal(fixture.savedPlans.length,0);
assert.equal(redraws,2);
