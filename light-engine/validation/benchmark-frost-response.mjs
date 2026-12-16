// Research-only AS7265x forward response, using FROST manufacturer-derived curves.
// No absolute sensor gain, no smartphone model, no measured PPFD claim.
import {spectralPhotonFlux} from '../calibration/core.mjs';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';

const SHA='c37885752c2f7105a542313ab6f775ad01f615d5c70bca0643e89d0bc749c25b';
const K=1e-3/(6.62607015e-34*299792458*6.02214076e23);
const valid=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0;

// Independent analytical integral of lambda times piecewise-linear irradiance.
export function photonOracle(samples,lo=400,hi=700){
 if(!Array.isArray(samples)||samples.length<2||samples.some((p,i)=>!Number.isFinite(p.nm)||!valid(p.wattsPerM2PerNm)||(i>0&&p.nm<=samples[i-1].nm))||
    samples[0].nm>lo||samples.at(-1).nm<hi)return null;
 let area=0;
 for(let i=1;i<samples.length;i++){
  const a=samples[i-1],b=samples[i],l=Math.max(lo,a.nm),r=Math.min(hi,b.nm);
  if(r<=l)continue;
  if(b.nm-a.nm>5)return null;
  const slope=(b.wattsPerM2PerNm-a.wattsPerM2PerNm)/(b.nm-a.nm);
  const yl=a.wattsPerM2PerNm+slope*(l-a.nm),d=r-l;
  area+=l*yl*d+(yl+l*slope)*d*d/2+slope*d*d*d/3;
 }
 return area*K;
}
function comparePhoton(samples,basis='ppfd'){
 const actual=spectralPhotonFlux(samples,basis),oracle=photonOracle(samples,400,basis==='ppfd'?700:750);
 if(actual===null||oracle===null)return {status:'spectrum-rejected',value:null,oracle:null};
 const error=Math.abs(actual-oracle);
 if(error>1e-9*Math.max(1,oracle))throw Error('Independent photon integration disagreement');
 return {status:'numerical-agreement',value:actual,oracle,absoluteDifference:error};
}
function validateResponse(table){
 if(table?.origin!=='manufacturer-derived'||table.sourceValueUnit!=='normalized-response'||
    table.channelNames.length!==18||new Set(table.channelNames).size!==18||table.rows.length!==751||
    table.rows.some((r,i)=>r.wavelengthNm!==350+i||r.values.length!==18||r.values.some(v=>!valid(v))))
  throw Error('Invalid manufacturer response grid');
 return table;
}
// Integrate the product of linear interpolants exactly over each 1 nm cell.
function modeledIntegral(table,spectrum,index,lo,hi){
 let sum=0;
 for(let n=lo;n<hi;n++){
  const j=n-350,a=table.rows[j].values[index],b=table.rows[j+1].values[index];
  const x=spectrum[j],y=spectrum[j+1];
  sum+=(2*a*x+a*y+b*x+2*b*y)/6;
 }
 return sum;
}
export function compareResponse(table){
 validateResponse(table);
 const flat=Array(751).fill(1);
 // Deliberately synthetic stress case; visible spectrum unchanged at all PAR wavelengths.
 const visible=flat.map((_,i)=>i+350>=400&&i+350<=700?1:0);
 const contaminated=visible.map((v,i)=>i+350>=750?v+1:v);
 const asSamples=values=>values.map((v,i)=>({nm:i+350,wattsPerM2PerNm:v}));
 const ppfd=comparePhoton(asSamples(visible)),ppfdNir=comparePhoton(asSamples(contaminated));
 if(ppfd.status!=='numerical-agreement'||ppfdNir.status!=='numerical-agreement'||ppfd.value!==ppfdNir.value)
  throw Error('NIR must not change modeled PPFD');
 const channels=table.channelNames.map((name,i)=>{
  const center=Number(name.replace('nm',''));
  if(!Number.isInteger(center)||center<380||center>1070)throw Error('Invalid nominal channel');
  const total=modeledIntegral(table,flat,i,350,1100);
  if(!(total>0))throw Error('Zero channel response');
  const par=modeledIntegral(table,flat,i,400,700);
  const before=modeledIntegral(table,visible,i,350,1100);
  const after=modeledIntegral(table,contaminated,i,350,1100);
  return {name,centerNm:center,flatResponseOutsideParFraction:1-par/total,
   flatResponseAboveCenterPlus30Fraction:modeledIntegral(table,flat,i,center+30,1100)/total,
   flatResponseBelowCenterMinus30Fraction:modeledIntegral(table,flat,i,350,center-30)/total,
   syntheticNirRelativeSignalChangePercent:before>0?100*(after-before)/before:null};
 });
 return {syntheticParValue:ppfd.value,syntheticParWithNirValue:ppfdNir.value,channels};
}
function measuredSpectrum(table,index){
 if(table?.sourceValueUnit!=='W/m2/nm'||table.origin!=='measured-ASD-FieldSpec')throw Error('Invalid measured spectrum provenance');
 // Preserve source order and missing/signed values: only evaluate complete valid
 // spectra within the required band, never interpolate over missing observations.
 const rows=table.rows.filter(r=>r.wavelengthNm>=400&&r.wavelengthNm<=750);
 const samples=rows.map(r=>({nm:r.wavelengthNm,wattsPerM2PerNm:r.values[index]}));
 const par=samples.filter(s=>s.nm<=700);
 return {observation:table.channelNames[index],parRows:par.length,eparRows:samples.length,
  ppfd:comparePhoton(par),eppfd:comparePhoton(samples,'eppfd')};
}
export function benchmark(source){
 if(source?.schema!=='thc-frost-optical-curves@1'||source.archiveSha256!==SHA||source.deviceProfileEligible!==false)
  throw Error('Wrong research artifact');
 return {schema:'thc-frost-optical-response-benchmark@1',sourceDoi:source.doi,archiveSha256:SHA,
  model:compareResponse(source.tables.manufacturerResponse),
  measuredSpectra:source.tables.fieldSpecIrradiance.channelNames.map((_,i)=>measuredSpectrum(source.tables.fieldSpecIrradiance,i)),
  status:'research-numerical-comparison-not-physical-validation',
  deviceProfileEligible:false,physicalAccuracyVerified:false,runtimeActivationPermitted:false};
}
function selfTest(){
 const s=Array.from({length:71},(_,i)=>({nm:400+5*i,wattsPerM2PerNm:1}));
 assert.ok(Math.abs(photonOracle(s)-K*(700**2-400**2)/2)<1e-9);
 assert.equal(comparePhoton(s).status,'numerical-agreement');
 const linear=s.map(r=>({...r,wattsPerM2PerNm:r.nm/700}));
 assert.ok(Math.abs(photonOracle(linear)-K*(700**3-400**3)/(3*700))<1e-9);
 assert.equal(comparePhoton(linear).status,'numerical-agreement');
 for(const bad of [s.slice(1),s.filter((_,i)=>i!==30),s.map((r,i)=>i===20?{...r,wattsPerM2PerNm:null}:r)])
  assert.equal(comparePhoton(bad).status,'spectrum-rejected');
 const table={origin:'manufacturer-derived',sourceValueUnit:'normalized-response',
  channelNames:Array.from({length:18},(_,i)=>(400+i*20)+'nm'),
  rows:Array.from({length:751},(_,i)=>({wavelengthNm:350+i,values:Array(18).fill(1)}))};
 const r=compareResponse(table);
 assert.equal(r.syntheticParValue,r.syntheticParWithNirValue);
 assert.ok(r.channels.every(c=>Math.abs(c.flatResponseOutsideParFraction-.6)<1e-12));
 assert.ok(r.channels.every(c=>c.syntheticNirRelativeSignalChangePercent>0));
 console.log('Optical benchmark: analytical integral, spectral-gap rejection, flat response and NIR isolation passed (synthetic).');
}
if(process.argv[2]==='--self-test')selfTest();
else if(process.argv.length===3)console.log(JSON.stringify(benchmark(JSON.parse(readFileSync(process.argv[2],'utf8')))));
else throw Error('Specify research artifact or --self-test');
