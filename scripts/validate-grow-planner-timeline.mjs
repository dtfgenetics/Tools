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
