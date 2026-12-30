// Offline iOS V2 evidence review. Reuse production replay and existing uncertainty math.
import {createHash} from 'node:crypto';
import {evaluateNativeCameraCapture} from '../../site/public-route-patch/assets/thc-native-light-import-v1.mjs';
import {propagateIndependentDistributions} from './monte-carlo-uncertainty.mjs';

const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const label=x=>typeof x==='string'&&x.trim().length>0&&x.length<=200;
const positive=x=>typeof x==='number'&&Number.isFinite(x)&&x>0&&x<=3000;
const mean=xs=>xs.reduce((a,v)=>a+v/xs.length,0);

export function reviewIosQualification(input){
 const report={schema:'thc-light-ios-qualification-review@1',status:'evidence-incomplete',
  basis:'ppfd',platform:'ios-locked-bgra',profileId:null,checks:[],experimentalEstimate:null,conditionalInterval:null,
  physicalSetupVerified:false,referenceTraceabilityVerified:false,physicalAccuracyVerified:false,
  runtimeActivationPermitted:false,publicReleaseApproved:false};
 const reject=(stage,reason)=>({...report,checks:[...report.checks,{stage,passed:false,reason}]});
 if(input?.schema!=='thc-light-ios-qualification-study@1'||input.corpus?.schema!=='thc-light-ios-calibration-corpus@2')
  return reject('input','locked-v2-corpus-required');
 const {corpus,driftStudy:study,measurement,uncertainty}=input;
 const estimate=evaluateNativeCameraCapture(corpus,measurement?.capture);
 if(!estimate||!positive(estimate.value))return reject('profile-capture','locked-profile-replay-rejected');
 const profileId=hash(corpus);report.profileId=profileId;
 report.checks.push({stage:'profile-capture',passed:true,corpusSha256:profileId});
 if(study?.schema!=='thc-light-ios-reference-drift-study@1'||study.profileId!==profileId||
    study.referenceInstrument!==corpus.referenceInstrument||study.referenceCalibration!==corpus.referenceCalibration||
    !label(study.geometryId)||!label(study.thermalConditionId)||study.sameGeometryConfirmed!==true||
    study.sameThermalStateConfirmed!==true||study.independentSessionsConfirmed!==true||study.referenceStabilityConfirmed!==true||
    !Array.isArray(study.levels)||study.levels.length<3||study.levels.length>10||
    !Array.isArray(study.sessions)||study.sessions.length!==2)
  return reject('drift','incomplete-reference-study');
 const levels=study.levels;
 if(levels.some((v,i)=>!positive(v)||(i>0&&v*.98<=levels[i-1]*1.02)))return reject('drift','ambiguous-reference-levels');
 const ids=new Set(corpus.observations.map(o=>o.id)),labSessions=new Set(corpus.observations.map(o=>o.session));
 const clocks=new Map();
 // Wall time orders windows across reboot; monotonic timestamps are compared only in one native session.
 let wallEnd=corpus.observations.at(-1).capture.completedAtEpochMs;
 for(const observation of corpus.observations){
  const c=observation.capture;
  clocks.set(c.captureSessionID,{end:c.samples.at(-1).timestampSeconds,phase:'corpus'});
 }
 function admit(capture,id,phase){
  if(!label(id)||ids.has(id))return null;
  const outcome=evaluateNativeCameraCapture(corpus,capture);
  if(!outcome||!positive(outcome.value))return null;
  const first=outcome.start,last=outcome.end,end=capture.completedAtEpochMs,start=end-(last-first)*1000;
  const prior=clocks.get(capture.captureSessionID);
  if(start<=wallEnd||(prior&&(prior.phase!==phase||first<=prior.end)))return null;
  ids.add(id);wallEnd=end;clocks.set(capture.captureSessionID,{end:last,phase});
  return outcome.value;
 }
 const groups=[];
 for(let i=0;i<2;i++){
  const s=study.sessions[i],phase=i?'followup':'baseline';
  if(!s||s.phase!==phase||!label(s.id)||labSessions.has(s.id)||!Array.isArray(s.checks)||
     s.checks.length<3*levels.length||s.checks.length>10*levels.length)return reject('drift','invalid-or-reused-session');
  labSessions.add(s.id);
  const rows=levels.map(()=>[]);
  for(const c of s.checks){
   if(!Number.isInteger(c?.levelIndex)||c.levelIndex<0||c.levelIndex>=levels.length||
      c.sameSetupConfirmed!==true||!positive(c.reference)||Math.abs(c.reference/levels[c.levelIndex]-1)>.02)return reject('drift','reference-level-mismatch');
   const value=admit(c.capture,c.id,phase);
   if(value===null)return reject('drift','capture-replay-or-chronology-rejected');
   rows[c.levelIndex].push(value/c.reference);
  }
  if(rows.some(g=>g.length<3||g.length>10))return reject('drift','insufficient-level-replicates');
  groups.push(rows);
 }
 const byLevel=levels.map((reference,i)=>{
  const a=groups[0][i],b=groups[1][i],change=(mean(b)/mean(a)-1)*100;
  const maxError=Math.max(...a.concat(b).map(r=>Math.abs(r-1)*100));
  return {reference,relativeResponseChangePercent:change,maximumAbsoluteErrorPercent:maxError,
   passed:Number.isFinite(change)&&Math.abs(change)<=3&&maxError<=10};
 });
 report.driftLevels=byLevel;
 if(!byLevel.every(r=>r.passed))return reject('drift','reference-recheck-required');
 const driftSha256=hash(study);
 report.checks.push({stage:'drift',passed:true,studySha256:driftSha256});
 if(!label(measurement?.session)||labSessions.has(measurement.session)||
    measurement.sameSetupConfirmed!==true)return reject('capture','fresh-confirmed-session-required');
 const value=admit(measurement.capture,measurement.id,'measurement');
 if(value===null)return reject('capture','capture-replay-or-chronology-rejected');
 report.experimentalEstimate=value;
 report.checks.push({stage:'capture',passed:true,captureId:measurement.id});
 if(uncertainty?.contextId!==profileId||uncertainty.basis!=='ppfd'||uncertainty.value!==value||
    uncertainty.captureId!==measurement.id||uncertainty.driftStudySha256!==driftSha256)
  return reject('uncertainty','budget-context-mismatch');
 const propagated=propagateIndependentDistributions(uncertainty);
 if(propagated.status!=='conditional-simulation-not-certified'||!propagated.interval)
  return reject('uncertainty',propagated.reason||propagated.status);
 report.checks.push({stage:'uncertainty',passed:true,inputSha256:propagated.inputSha256});
 report.conditionalInterval=propagated.interval;
 report.status='laboratory-review-complete-not-certified';
 return report;
}
