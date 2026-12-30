import fs from 'node:fs';
import path from 'node:path';

const root=process.cwd();
const errors=[];
const assert=(ok,msg)=>{if(!ok)errors.push(msg)};
const read=route=>fs.readFileSync(path.join(root,'site/public-route-patch',route,'index.html'),'utf8');

const water=read('water-quality-lab');
for(const signal of [
  'THC Water Quality','Clear history','Enter a valid dated water report',
  'Use in Fertigation Lab','Save to GrowLens','Export CSV','Import CSV',
  'Print / Save report','Backup JSON','Restore JSON',
  'validReport','requireValidReport','collectManualCultivationMeasurement'
]) assert(water.includes(signal),'water-quality-lab: missing '+signal);
assert(water.includes('pH must be 0–14'),'water-quality-lab: missing pH validation');
assert(water.includes('reported chemistry values cannot be negative'),'water-quality-lab: missing chemistry non-negative validation');
for(const signal of ['normalizeSavedWaterReport','Backup contains no valid water-quality reports.','full chemistry, date, pH, EC and temperature validation','Browser storage is unavailable. Export or print the report instead.'])
  assert(water.includes(signal),'water-quality-lab: missing '+signal);
assert(water.includes('Number(r.temp)>=-273.15'),'water-quality-lab: sample temperature must reject values below absolute zero');
assert(water.includes('.map(normalizeSavedWaterReport).filter(Boolean)'),'water-quality-lab: persisted history must be normalized on load/restore');
assert(water.includes('normalizeSavedWaterReport(requireValidReport())'),'water-quality-lab: local save and downstream workflows must use canonical report normalization');

const planner=read('grow-planner');
for(const signal of [
  'THC Grow Cycle Planner','Clear saved plans','plannerInputsValid',
  'Enter a valid start date and stage durations',
  'Create GrowLens cycle','Create GrowLens stage tasks',
  'Print / Save report','Export CSV','Backup JSON','Restore JSON',
  'collectCultivationToolResult'
]) assert(planner.includes(signal),'grow-planner: missing '+signal);
assert(planner.includes('Stage durations must be zero or greater'),'grow-planner: missing duration validation');
assert(planner.includes('Correct the plan inputs before saving'),'grow-planner: invalid plan save must be blocked');
for(const signal of ['normalizeGrowPlan','buildPlanStages','Backup contains no valid grow plans.','Stage dates were recalculated from each saved start date and canonical stage durations.','Browser storage is unavailable.'])
  assert(planner.includes(signal),'grow-planner: missing '+signal);
assert(planner.includes("canonicalStageNames=['Seedling','Vegetative','Transition','Flowering','Drying','Initial cure']"),'grow-planner: canonical stage order missing');
assert(planner.includes('.map(normalizeGrowPlan).filter(Boolean)'),'grow-planner: persisted plans must be normalized on load/restore');
assert(planner.includes('return buildPlanStages(start.value'),'grow-planner: interactive calendar must use the same canonical stage builder as restored plans');

if(errors.length){
  console.error('Fourth-tier grow tool release gate failed:');
  for(const error of errors)console.error(' - '+error);
  process.exit(1);
}

// Exercise the shipped worksheet, including the distinction between missing and zero.
const {runInNewContext}=await import('node:vm');
const {normalizeWaterReport,ionBalanceScreening,alkalinityContext}=await import('../site/public-route-patch/assets/thc-solution-irrigation-core-v1.mjs');
const nodes={};
const field=id=>nodes[id]??=Object.assign({value:'',textContent:'',style:{},setAttribute(){}},nodes[id]);
const context=new Proxy({Object,Number,Date,NaN,Infinity,Math,String,undefined,document:{getElementById:field},THC:{num:id=>Number(field(id).value),fmt:(v,d)=>Number.isFinite(v)?v.toFixed(d):'—',esc:String,context:{get:()=>({})}},normalizeWaterReport,ionBalanceScreening,alkalinityContext},{get:(o,k)=>k in o?o[k]:field(k)});
for(const id of ['wph','wec','alk','hard','ca','mg','na','cl','sampleDate']) {
  assert(!new RegExp('<input id="'+id+'"[^>]*\\b(?:value=|data-now)').test(water),'Water Lab must not prefill sample data: '+id);
}
runInNewContext(water.slice(water.indexOf('const optionalNum='),water.indexOf('function normalizeImportedReport(')),context);
context.render();
assert(field('hardnessCheck').textContent.includes('Enter calcium and magnesium'),'Missing Ca/Mg must not produce a hardness estimate');
assert(!/0\.00 meq\/L/.test(field('cationBarValue').textContent),'No reported cations must not display a zero total');
field('sampleDate').value='2026-12-19';
field('wph').value='7';
assert(context.requireValidReport()===null,'Missing EC must block save and handoffs');
field('wec').value='0';field('ca').value='0';field('mg').value='12';field('alk').value='90';
const reported=context.normalizeSavedWaterReport(context.requireValidReport());
assert(reported?.ec===0 && reported.ca===0 && reported.na===null,'Measured zero and missing ions must survive normalization');
context.render();
assert(field('alkMeq').textContent==='1.80','90 mg/L CaCO3 must give 1.80 meq/L');
assert(field('chargeError').textContent==='—','Partial ion screen must not display charge imbalance as a complete result');
assert(field('hardnessCheck').innerHTML.includes('49 mg/L'),'0 Ca and 12 Mg must compute derived hardness');
field('mg').value='-1';
assert(context.requireValidReport()===null,'A negative reported ion may not silently become missing in the manual workflow');
if(errors.length)throw new Error(errors.join('\n'));
console.log('Fourth-tier grow tool release gate passed: water-quality-lab, grow-planner.');
