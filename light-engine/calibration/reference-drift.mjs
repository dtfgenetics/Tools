// Paired reference checks for a previously screened experimental RAW profile.
import {createHash} from 'node:crypto';
import {importRegistryEntry,evaluateRegistryCapture} from './profile-registry.mjs';

const label=v=>typeof v==='string'&&v.trim().length>0&&v.length<=200;
const positive=v=>typeof v==='number'&&Number.isFinite(v)&&v>0&&v<=1e9;
const reject=reason=>({schema:'thc-light-reference-drift-result@1',status:'unavailable',reason,
 screeningPassed:false,runtimeActivationPermitted:false,physicalSetupVerified:false});
const mean=a=>a.reduce((s,x)=>s+x/a.length,0);

// Fixed provisional engineering screen; not a calibration validity period or standard.
const MAX_DRIFT=3,MAX_ABSOLUTE_ERROR=10,REFERENCE_MATCH=0.02;

export function screenReferenceDrift(corpus,claimed,study){
 const entry=importRegistryEntry(corpus,claimed);
 if(!entry?.screeningPassed)return reject('profile-unavailable');
 if(study?.schema!=='thc-light-reference-drift-study@1'||study.profileId!==entry.profileId||
    study.referenceInstrument!==corpus.referenceInstrument||study.referenceCalibrationId!==corpus.referenceCalibrationId||
    !label(study.geometryId)||!label(study.thermalConditionId)||
    study.sameGeometryConfirmed!==true||study.sameThermalStateConfirmed!==true||
    study.independentSessionsConfirmed!==true||study.referenceStabilityConfirmed!==true||
    !Array.isArray(study.levels)||study.levels.length<3||study.levels.length>10||
    !Array.isArray(study.sessions)||study.sessions.length!==2)
  return reject('incomplete-or-incompatible-study');
 const levels=study.levels;
 if(levels.some((x,i)=>!positive(x)||(i>0&&(x<=levels[i-1]||x*(1-REFERENCE_MATCH)<=levels[i-1]*(1+REFERENCE_MATCH)))))
  return reject('ambiguous-reference-levels');
 const ids=new Set(corpus.captures.map(c=>c.captureId));
 const sessions=new Set(corpus.captures.map(c=>c.session));
 let end=BigInt(corpus.captures.at(-1).series.frames.at(-1).timestampNs);
 const setup={physicalUnitId:corpus.physicalUnitId,diffuserId:corpus.diffuserId,
  spectrumId:corpus.spectrumId,referenceBasis:corpus.referenceBasis};
 const results=[];
 for(let j=0;j<2;j++){
  const session=study.sessions[j];
  if(!session||session.phase!==(j===0?'baseline':'followup')||!label(session.id)||sessions.has(session.id)||
     !Array.isArray(session.checks)||session.checks.length<levels.length*3||session.checks.length>levels.length*10)
   return reject('invalid-or-reused-session');
  sessions.add(session.id);
  const groups=levels.map(()=>[]);
  for(const check of session.checks){
   const capture=check?.capture;
   if(!check||!Number.isInteger(check.levelIndex)||check.levelIndex<0||check.levelIndex>=levels.length||
      !positive(check.reference)||Math.abs(check.reference/levels[check.levelIndex]-1)>REFERENCE_MATCH||
      !capture||!label(capture.captureId)||ids.has(capture.captureId)||capture.session!==session.id)
    return reject('invalid-reference-or-reused-capture');
   const outcome=evaluateRegistryCapture(corpus,entry,setup,capture);
   if(!positive(outcome.value))return reject(outcome.reason||'capture-rejected');
   const frames=capture.series.frames,start=BigInt(frames[0].timestampNs);
   if(start<=end)return reject('overlapping-or-reordered-capture');
   end=BigInt(frames.at(-1).timestampNs);ids.add(capture.captureId);
   groups[check.levelIndex].push({id:capture.captureId,reference:check.reference,estimate:outcome.value,
    ratio:outcome.value/check.reference,absoluteErrorPercent:Math.abs(outcome.value/check.reference-1)*100});
  }
  if(groups.some(g=>g.length<3||g.length>10))return reject('insufficient-level-replicates');
  results.push(groups);
 }
 const byLevel=levels.map((reference,i)=>{
  const baseline=results[0][i],followup=results[1][i];
  const a=mean(baseline.map(r=>r.ratio)),b=mean(followup.map(r=>r.ratio));
  const change=(b/a-1)*100,maxError=Math.max(...baseline.concat(followup).map(r=>r.absoluteErrorPercent));
  return {referenceLevel:reference,baselineCount:baseline.length,followupCount:followup.length,
   baselineMeanResponseRatio:a,followupMeanResponseRatio:b,relativeResponseChangePercent:change,
   maximumAbsoluteReferenceErrorPercent:maxError,screeningPassed:Math.abs(change)<=MAX_DRIFT&&maxError<=MAX_ABSOLUTE_ERROR};
 });
 if(byLevel.some(r=>!Number.isFinite(r.relativeResponseChangePercent)))return reject('nonfinite-response');
 const passed=byLevel.every(r=>r.screeningPassed);
 return {schema:'thc-light-reference-drift-result@1',status:passed?'provisional-reference-screen-passed':'reference-recheck-required',
  profileId:entry.profileId,basis:entry.context.basis,byLevel,screeningPassed:passed,
  thresholds:{maximumRelativeResponseChangePercent:MAX_DRIFT,maximumAbsoluteReferenceErrorPercent:MAX_ABSOLUTE_ERROR,
   referenceMatchRelativeTolerance:REFERENCE_MATCH},
  calibrationAdjustment:null,driftStandardUncertainty:null,physicalSetupVerified:false,
  independenceVerified:false,referenceTraceabilityVerified:false,runtimeActivationPermitted:false,
  studySha256:createHash('sha256').update(JSON.stringify(study)).digest('hex')};
}
