// Integrated laboratory evidence review. Never a release or runtime authorization.
import {importRegistryEntry,evaluateRegistryCapture} from './profile-registry.mjs';
import {screenReferenceDrift} from './reference-drift.mjs';
import {propagateIndependentDistributions} from './monte-carlo-uncertainty.mjs';

export function reviewMeasurementQualification(input){
 const report={schema:'thc-light-qualification-review@1',status:'evidence-incomplete',
  profileId:null,basis:null,checks:[],experimentalEstimate:null,conditionalInterval:null,
  physicalSetupVerified:false,referenceTraceabilityVerified:false,physicalAccuracyVerified:false,
  runtimeActivationPermitted:false,publicReleaseApproved:false};
 const stop=(stage,reason)=>({...report,checks:[...report.checks,{stage,passed:false,reason}]});
 if(input?.schema!=='thc-light-qualification-study@1')return stop('input','invalid-schema');
 const {corpus,entry,driftStudy,measurement,uncertainty}=input;
 const profile=importRegistryEntry(corpus,entry);
 if(!profile?.screeningPassed)return stop('profile','profile-unavailable');
 report.profileId=profile.profileId;
 report.basis=profile.context.basis;
 report.checks.push({stage:'profile',passed:true,corpusSha256:profile.corpusSha256});
 const drift=screenReferenceDrift(corpus,profile,driftStudy);
 if(!drift.screeningPassed)return stop('drift',drift.reason||drift.status);
 report.checks.push({stage:'drift',passed:true,studySha256:drift.studySha256});
 const capture=measurement?.capture;
 const outcome=evaluateRegistryCapture(corpus,profile,measurement?.setup,capture);
 if(!Number.isFinite(outcome.value)||outcome.value<=0)return stop('capture',outcome.reason||'nonpositive-estimate');
 const checks=driftStudy.sessions.flatMap(s=>s.checks.map(c=>c.capture));
 const ids=new Set([...corpus.captures,...checks].map(c=>c.captureId));
 if(typeof capture.captureId!=='string'||!capture.captureId.trim()||ids.has(capture.captureId)||
    typeof capture.session!=='string'||!capture.session.trim()||
    [...corpus.captures,...checks].some(c=>c.session===capture.session)||
    BigInt(capture.series.frames[0].timestampNs)<=BigInt(checks.at(-1).series.frames.at(-1).timestampNs))
  return stop('capture','reused-or-not-after-drift-review');
 report.experimentalEstimate=outcome.value;
 report.checks.push({stage:'capture',passed:true,captureId:capture.captureId});
 // The caller must supply a budget explicitly tied to this specific capture,
 // profile and drift study. These identity links do not authenticate evidence.
 if(uncertainty?.contextId!==profile.profileId||uncertainty.basis!==report.basis||
    uncertainty.value!==outcome.value||uncertainty.captureId!==capture.captureId||
    uncertainty.driftStudySha256!==drift.studySha256)
  return stop('uncertainty','budget-context-mismatch');
 const propagated=propagateIndependentDistributions(uncertainty);
 if(propagated.status!=='conditional-simulation-not-certified'||!propagated.interval)
  return stop('uncertainty',propagated.reason||propagated.status);
 report.checks.push({stage:'uncertainty',passed:true,inputSha256:propagated.inputSha256});
 report.conditionalInterval=propagated.interval;
 report.status='laboratory-review-complete-not-certified';
 return report;
}
