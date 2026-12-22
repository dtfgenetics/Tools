import assert from 'node:assert/strict';
import {propagateIndependentDistributions as propagate} from './monte-carlo-uncertainty.mjs';

const categories=['repeatability','reference-instrument','spectral-mismatch','angular-response','response-model','environmental-drift'];
const fixture=(kind='normal')=>({schema:'thc-light-independent-distributions@1',
 basis:'ppfd',value:500,contextId:'synthetic-only',nonoverlapConfirmed:true,
 independenceConfirmed:true,independenceEvidence:'synthetic independent draws',modelEvidence:'synthetic additive model',
 components:categories.map((category,i)=>({category,evidenceId:'fixture-'+i,relativeStandardPercent:i===0?5:0,
 method:'synthetic test',distribution:kind,distributionEvidence:'synthetic test distribution'}))});
const normal=propagate(fixture());
assert.equal(normal.status,'conditional-simulation-not-certified');
assert.equal(normal.analyticStandardUncertainty,25);
assert.ok(Math.abs(normal.interval.lower-(500-1.959964*25))<1);
assert.ok(Math.abs(normal.interval.upper-(500+1.959964*25))<1);
assert.deepEqual(propagate(fixture()),normal);
assert.equal(normal.coverageProbability,null);
assert.equal(normal.runtimeActivationPermitted,false);
assert.equal(normal.evidenceVerified,false);
assert.equal(normal.calibrationActivated,false);
for(const [kind,halfwidth] of [['rectangular',.95*Math.sqrt(3)*25],['triangular',(1-Math.sqrt(.05))*Math.sqrt(6)*25]]){
 const result=propagate(fixture(kind));
 assert.equal(result.status,'conditional-simulation-not-certified');
 assert.ok(Math.abs(result.interval.lower-(500-halfwidth))<1,kind+' lower quantile');
 assert.ok(Math.abs(result.interval.upper-(500+halfwidth))<1,kind+' upper quantile');
}
const mixed=fixture();mixed.components[1].distribution='rectangular';mixed.components[1].relativeStandardPercent=3;
assert.ok(Math.abs(propagate(mixed).analyticStandardUncertainty-5*Math.hypot(5,3))<1e-12);
for(const mutate of [
 x=>x.independenceConfirmed=false,x=>x.nonoverlapConfirmed=false,x=>x.independenceEvidence='',
 x=>x.components.pop(),x=>x.components[0].distribution='unknown',
 x=>x.components[0].distributionEvidence='',x=>x.components[0].relativeStandardPercent=-1,
 x=>x.components[1].evidenceId=x.components[0].evidenceId,
 x=>x.components[0].relativeStandardPercent=0,x=>x.value=Infinity
]){
 const input=fixture();mutate(input);
 const r=propagate(input);assert.equal(r.status,'unavailable');assert.equal(r.interval,null);
}
const broad=fixture();broad.components[0].relativeStandardPercent=100;
const rejected=propagate(broad);
assert.equal(rejected.status,'physical-domain-violation');
assert.ok(rejected.negativeDraws>0);
assert.equal(rejected.interval,null);
assert.equal(rejected.coverageProbability,null);
console.log('Monte Carlo conditional uncertainty: analytic normal/rectangular/triangular quantiles, mixed budget, reproducibility, incomplete evidence and physical-domain refusal passed.');
