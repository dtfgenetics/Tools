import vm from 'node:vm';
import nodeAssert from 'node:assert/strict';
import {dewPoint,celsiusToFahrenheit,fahrenheitToCelsius} from '../site/public-route-patch/assets/thc-cultivation-math-v1.mjs';
import fs from 'node:fs';
import path from 'node:path';

const root=process.cwd();
const routes=['dew-point','unit-converter','dilution-calculator','substrate-calculator','photoperiod-planner'];
const errors=[];
const assert=(ok,msg)=>{if(!ok)errors.push(msg)};

for(const route of routes){
  const file=path.join(root,'site/public-route-patch',route,'index.html');
  assert(fs.existsSync(file),route+': index.html missing');
  if(!fs.existsSync(file))continue;
  const html=fs.readFileSync(file,'utf8');
  assert(/<html[^>]+lang=["']en["']/i.test(html),route+': missing html lang');
  assert(/<meta[^>]+name=["']viewport["']/i.test(html),route+': missing viewport');
  assert(/<meta[^>]+name=["']description["']/i.test(html),route+': missing description');
  assert(/<link[^>]+rel=["']canonical["']/i.test(html),route+': missing canonical');
  assert(/<h1\b/i.test(html)&&/<main\b/i.test(html),route+': missing primary document structure');
  assert(/thc-tool-suite-v1\.css/i.test(html),route+': missing shared tool CSS');
  assert(/thc-cultivation-math-v1\.mjs/i.test(html),route+': missing shared cultivation math');
  assert(/Teaching Healthy Cultivation/i.test(html),route+': missing educational brand layer');
  assert(/GrowLens/i.test(html),route+': missing GrowLens bridge');
  assert(/Export CSV/i.test(html),route+': missing CSV export');
  assert(/Backup JSON/i.test(html)&&/Restore JSON/i.test(html),route+': missing backup/restore');
  assert(/Print \/ Save report/i.test(html),route+': missing printable report workflow');
  assert(/aria-live=/i.test(html),route+': missing live feedback region');
}

const dew=fs.readFileSync(path.join(root,'site/public-route-patch/dew-point/index.html'),'utf8');
for(const signal of [
  'Temperature unit','fahrenheitToCelsius','celsiusToFahrenheit',
  'How to read the condensation margin','Condensation physically possible now',
  'Clear history','humidity must be between 1% and 100%',
  'Canonical stored values remain in °C','not a disease diagnosis'
]) assert(dew.includes(signal),'dew-point: missing '+signal);
for(const signal of ['normalizeDewRecord','Backup contains no valid dew-point checks.','recalculated from stored air, RH and surface temperature','Browser storage is unavailable. Export or print the check instead.'])
  assert(dew.includes(signal),'dew-point: missing '+signal);
assert(dew.includes('t<-273.15')&&dew.includes('s<-273.15'),'dew-point: persisted records must reject temperatures below absolute zero');

const unit=fs.readFileSync(path.join(root,'site/public-route-patch/unit-converter/index.html'),'utf8');
for(const signal of ['Temperature','Volume','Length','Area','Mass','Conductivity','Airflow','Copy summary'])
  assert(unit.includes(signal),'unit-converter: missing '+signal);
for(const signal of ['normalizeSnapshot','Non-temperature measurements cannot be negative.','Backup contains no valid conversion snapshots.','Browser storage is unavailable. Use Copy summary or Print / Save report instead.','Try an example','Save &amp; export','thc-unit-converter-snapshots-v1','thc-unit-converter-snapshots-v2'])
  assert(unit.includes(signal),'unit-converter: missing '+signal);
for(const signal of ['Enter a value to convert.','Temperature cannot be below absolute zero.','Enter a valid non-negative measurement.','source.validity.badInput','converted.toPrecision(12)','Measurement guide','Conductivity conversion changes display units only','units-diagram-title','units-diagram-description'])
  assert(unit.includes(signal),'unit-converter: missing input-integrity or education contract '+signal);
// Test persisted-value validation and canonical recomputation directly, not old variable names.
await import('./test-unit-converter-snapshots.mjs');

const dilution=fs.readFileSync(path.join(root,'site/public-route-patch/dilution-calculator/index.html'),'utf8');
assert(dilution.includes('C₁V₁ = C₂V₂'),'dilution-calculator: missing mass-balance model');
for(const signal of ["const numberField=id=>","raw===''?NaN:Number(raw)","const required=['c1','c2','v2','steps']","typeof x[k]==='boolean'","dilution-diagram-title","A zero target is a pure-diluent limit"])
  assert(dilution.includes(signal),'dilution-calculator: missing input integrity or educational visual '+signal);
assert(/final|target/i.test(dilution)&&/concentration/i.test(dilution),'dilution-calculator: missing target concentration workflow');
for(const signal of ['normalizePlan','Backup contains no valid dilution plans.','No dilution amount is reported until the inputs are valid.','Stock concentration must be greater than zero','saveDilution.disabled=true','saveDilutionGrowLens.disabled=true'])
  assert(dilution.includes(signal),'dilution-calculator: missing '+signal);
assert(dilution.includes('b>a'),'dilution-calculator: target concentration must not exceed stock concentration');
assert(dilution.includes("['L','mL','gal'].includes"),'dilution-calculator: saved/restored volume unit validation missing');

const substrate=fs.readFileSync(path.join(root,'site/public-route-patch/substrate-calculator/index.html'),'utf8');
assert(/substrate/i.test(substrate)&&/volume/i.test(substrate),'substrate-calculator: missing substrate volume workflow');
for(const signal of ['normalizePlan','Enter your container count and size to see how much media to buy.', 'wholeBagCount(bags)','Backup contains no valid substrate plans.','Browser storage is unavailable. Export or print the plan instead.'])
  assert(substrate.includes(signal),'substrate-calculator: missing '+signal);
assert(substrate.includes('Math.abs(sum-100)<1e-9'),'substrate-calculator: component percentages must total exactly 100%');
assert(substrate.includes('saveSubstrate.disabled=!x.valid')&&substrate.includes('saveSubstrateGrowLens.disabled=!x.valid'),'substrate-calculator: invalid plans must disable save actions');

const photo=fs.readFileSync(path.join(root,'site/public-route-patch/photoperiod-planner/index.html'),'utf8');
for(const signal of ['DLI','PPFD','dawn ramp','dusk ramp','Use in Light Lab','Compare saved schedules'])
  assert(photo.includes(signal),'photoperiod-planner: missing '+signal);
for(const signal of ['normalizeSchedule','Backup contains no valid photoperiod schedules.','effective hours and DLI recalculated from canonical inputs','Browser storage is unavailable.'])
  assert(photo.includes(signal),'photoperiod-planner: missing '+signal);
assert(photo.includes('/^(?:[01]\\d|2[0-3]):[0-5]\\d$/'),'photoperiod-planner: saved/restored clock time validation missing');
assert(photo.includes('dli=dliFromPpfd(p,effectiveHours)'),'photoperiod-planner: restored DLI must be recomputed from canonical PPFD and effective hours');

if(errors.length){
  console.error('Quick-win grow tool release gate failed:');
  for(const error of errors)console.error(' - '+error);
  process.exit(1);
}
console.log('Quick-win grow tool release gate passed for '+routes.length+' tools.');

const field=value=>({value,dataset:{},addEventListener(_,fn){this.change=fn}});
const state={air:field('20'),rh:field('100'),surface:field(''),surfaceName:field('Wall'),tempUnit:field('c'),airUnitLabel:{},surfaceUnitLabel:{},loadEnv:{},dewOut:{insertAdjacentHTML(_,s){this.notice=s}}, saveDew:{},saveDewGrowLens:{},dewPoint,celsiusToFahrenheit,fahrenheitToCelsius};
let latest;
state.THC={load:()=>[latest],fmt:(x,n)=>x.toFixed(n),esc:String};
const start=dew.indexOf('const toC='),end=dew.indexOf('\nsaveDew.onclick=',start);
nodeAssert.ok(start>=0&&end>start);
vm.runInNewContext(dew.slice(start,end),state);
state.render();
nodeAssert.equal(state.saveDew.disabled,true,'A blank surface is not a zero-degree reading');
nodeAssert.equal(state.saveDewGrowLens.disabled,true);
state.tempUnit.value='f';
state.tempUnit.change();
nodeAssert.equal(state.surface.value,'');
nodeAssert.equal(Number(state.air.value),68);
state.tempUnit.value='c';
state.tempUnit.change();
state.surface.value='0';
nodeAssert.equal(state.values().valid,true,'Measured zero stays valid');
state.surface.value='-300';
nodeAssert.equal(state.values().valid,false);
latest={t:20,rh:100,l:null};
state.loadEnv.onclick();
nodeAssert.equal(state.surface.value,'');
nodeAssert.equal(state.saveDew.disabled,true);
latest={t:'20',rh:100,l:18};
state.loadEnv.onclick();
nodeAssert.equal(state.saveDew.disabled,false);
nodeAssert.ok(Math.abs(state.values().margin+2)<1e-9);
latest={t:null,rh:100,l:15};
state.loadEnv.onclick();
nodeAssert.equal(Number(state.surface.value),18,'Invalid imports leave existing inputs intact');
