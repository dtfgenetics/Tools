// Conditional laboratory distribution propagation; no calibration or runtime permission.
import {createHash} from 'node:crypto';
import {evaluateUncertaintyBudget} from './uncertainty.mjs';

const N=65536;
const seeds=[0x739aa49d,0x2b981c6f];
const distributions=new Set(['normal','rectangular','triangular']);
const unavailable=reason=>({schema:'thc-light-monte-carlo-result@1',status:'unavailable',reason,
 interval:null,coverageProbability:null,evidenceVerified:false,calibrationActivated:false});
const label=v=>typeof v==='string'&&v.trim().length>0&&v.length<=512;
function random(seed){
 let state=seed>>>0;
 return ()=>{state^=state<<13;state^=state>>>17;state^=state<<5;return ((state>>>0)+.5)/4294967296};
}
// Standardized centered draws: each distribution has theoretical variance 1.
function draw(kind,rng){
 if(kind==='normal')return Math.sqrt(-2*Math.log(rng()))*Math.cos(2*Math.PI*rng());
 if(kind==='rectangular')return Math.sqrt(3)*(2*rng()-1);
 return Math.sqrt(6)*(rng()-rng());
}
function quantile(sorted,p){
 const x=(sorted.length-1)*p,i=Math.floor(x),f=x-i;
 return sorted[i]+f*(sorted[Math.min(i+1,sorted.length-1)]-sorted[i]);
}
function sample(input,seed){
 const rng=random(seed),values=new Float64Array(N);let negative=0,mean=0,m2=0;
 for(let i=0;i<N;i++){
  let relative=0;
  for(const c of input.components)relative+=draw(c.distribution,rng)*c.relativeStandardPercent/100;
  const value=input.value*(1+relative);
  if(!Number.isFinite(value))return null;
  if(value<0)negative++;
  values[i]=value;
  const delta=value-mean;mean+=delta/(i+1);m2+=delta*(value-mean);
 }
 values.sort();
 return {mean,standardDeviation:Math.sqrt(Math.max(0,m2/(N-1))),negativeDraws:negative,
  lower:quantile(values,.025),upper:quantile(values,.975)};
}

/**
 * Independent additive relative uncertainty model. Explicit independence is stronger
 * than zero covariance. Correlated or nonlinear models require a separate joint model.
 */
export function propagateIndependentDistributions(input){
 if(input?.schema!=='thc-light-independent-distributions@1'||
    input.independenceConfirmed!==true||!label(input.independenceEvidence)||
    !label(input.modelEvidence)||input.nonoverlapConfirmed!==true||
    input.value>1e9||!Array.isArray(input.components)||input.components.length!==6||
    input.components.some(c=>!c||!distributions.has(c.distribution)||!label(c.distributionEvidence)))
  return unavailable('incomplete-distribution-model');
 const budget=evaluateUncertaintyBudget({...input,schema:'thc-light-uncertainty-budget@1',zeroCovarianceAssumed:true});
 if(budget.status!=='manual-laboratory-budget-not-verified')return unavailable(budget.reason||'invalid-budget');
 const analytic=budget.standardUncertainty;
 if(!(analytic>0)||!Number.isFinite(analytic))return unavailable('nonpositive-or-invalid-combined-uncertainty');
 const batches=seeds.map(seed=>sample(input,seed));
 if(batches.some(x=>x===null))return unavailable('nonfinite-simulation');
 const negative=batches.reduce((sum,b)=>sum+b.negativeDraws,0);
 // Never silently truncate a distribution to manufacture physically plausible coverage.
 const stable=batches.every(b=>Math.abs(b.standardDeviation-analytic)<=.03*analytic&&Math.abs(b.mean-input.value)<=.03*analytic)&&
  Math.abs(batches[0].lower-batches[1].lower)<=.06*analytic&&
  Math.abs(batches[0].upper-batches[1].upper)<=.06*analytic;
 return {schema:'thc-light-monte-carlo-result@1',status:negative?'physical-domain-violation':stable?'conditional-simulation-not-certified':'simulation-not-converged',
  basis:input.basis,contextId:input.contextId,value:input.value,
  model:'independent-additive-relative@1',drawsPerBatch:N,batches,
  analyticStandardUncertainty:analytic,nominalSimulatedCoverage:.95,
  interval:stable&&!negative?{lower:(batches[0].lower+batches[1].lower)/2,upper:(batches[0].upper+batches[1].upper)/2}:null,
  coverageProbability:null,negativeDraws:negative,numericalScreenPassed:stable,
  evidenceVerified:false,calibrationActivated:false,runtimeActivationPermitted:false,
  inputSha256:createHash('sha256').update(JSON.stringify(input)).digest('hex')};
}
