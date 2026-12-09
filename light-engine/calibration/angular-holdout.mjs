import {buildAngularProfile,correctDirectionalEstimate} from './optical-uncertainty.mjs';
const label=x=>typeof x==="string"&&x.trim().length>0&&x.length<=200;
const positive=x=>typeof x==="number"&&Number.isFinite(x)&&x>0;
const mean=a=>a.reduce((s,v)=>s+v/a.length,0);
const thresholds=Object.freeze({maxAbsoluteCorrectedErrorPercent:10,rmseCorrectedErrorPercent:5,maxNormalDriftPercent:3});
/** Independent captures at withheld angles, not a field or product qualification. */
export function validateAngularProfile(input){
 if(!input||input.schema!=="thc-light-angular-holdout@1"||input.samePhysicalSetupConfirmed!==true||
    input.independentCaptureSessionConfirmed!==true||!label(input.fitSessionId)||!label(input.holdoutSessionId)||
    input.fitSessionId===input.holdoutSessionId)return null;
 const fit=input.characterization,p=buildAngularProfile(fit);
 if(!p||p.curve.length<3||!Array.isArray(input.holdoutPoints)||input.holdoutPoints.length<3||input.holdoutPoints.length>30)return null;
 const ids=new Set(fit.points.flatMap(q=>q.replicates.map(r=>r.captureId)));
 const fitAngles=new Set(p.curve.map(q=>q.angleDeg));
 const observations=[];
 for(const q of input.holdoutPoints){
  if(!q||typeof q.angleDeg!=="number"||!Number.isFinite(q.angleDeg)||q.angleDeg<0||
     q.angleDeg>p.curve.at(-1).angleDeg||(observations.length===0?q.angleDeg!==0:q.angleDeg<=observations.at(-1).angleDeg)||
     (q.angleDeg!==0&&fitAngles.has(q.angleDeg))||
     !Array.isArray(q.replicates)||q.replicates.length<3||q.replicates.length>30)return null;
  const values=[];
  for(const r of q.replicates){
   if(!r||!label(r.captureId)||ids.has(r.captureId)||!positive(r.signal)||!positive(r.normalReference))return null;
   ids.add(r.captureId);values.push(r.signal/r.normalReference);
  }
  const avg=mean(values);
  if(!positive(avg))return null;
  const cv=Math.sqrt(values.reduce((s,v)=>s+((v-avg)/avg)**2,0)/(values.length-1));
  if(!Number.isFinite(cv)||cv>0.03)return null;
  observations.push({angleDeg:q.angleDeg,mean:avg,repeatabilityCv:cv,replicates:values.length});
 }
 const fitNormal=mean(fit.points[0].replicates.map(r=>r.signal/r.normalReference));
 const heldNormal=observations[0].mean;
 const normalDriftPercent=100*(heldNormal/fitNormal-1);
 if(!Number.isFinite(normalDriftPercent))return null;
 const points=[];
 for(const q of observations.slice(1)){
  // Preserve the fit-session on-axis scale, so a holdout baseline shift cannot be hidden.
  const measured=q.mean/fitNormal;
  const expected=Math.cos(q.angleDeg*Math.PI/180);
  const corrected=correctDirectionalEstimate(fit,{status:"experimental-reference-estimate-not-certified",value:measured,
   context:p.context,angleDeg:q.angleDeg,azimuthDeg:p.azimuthDeg,directionalSourceConfirmed:true,
   onAxisCalibrationSameDiffuser:true,alreadyAngularCorrected:false});
  if(!corrected)return null;
  const uncorrectedErrorPercent=100*(measured/expected-1);
  const correctedErrorPercent=100*(corrected.value/expected-1);
  if(!Number.isFinite(uncorrectedErrorPercent)||!Number.isFinite(correctedErrorPercent))return null;
  points.push({angleDeg:q.angleDeg,replicates:q.replicates,repeatabilityCv:q.repeatabilityCv,
    measuredRelative:measured,expectedRelative:expected,correctedRelative:corrected.value,
    correctionFactor:corrected.factor,uncorrectedErrorPercent,correctedErrorPercent});
 }
 const rms=key=>Math.sqrt(mean(points.map(q=>q[key]**2)));
 const correctedRMSE=rms("correctedErrorPercent"),uncorrectedRMSE=rms("uncorrectedErrorPercent");
 const maxAbsoluteCorrectedErrorPercent=Math.max(...points.map(q=>Math.abs(q.correctedErrorPercent)));
 const screenPassed=Math.abs(normalDriftPercent)<=thresholds.maxNormalDriftPercent&&
    correctedRMSE<=thresholds.rmseCorrectedErrorPercent&&maxAbsoluteCorrectedErrorPercent<=thresholds.maxAbsoluteCorrectedErrorPercent&&
    correctedRMSE<=uncorrectedRMSE+1e-10;
 return {schema:"thc-light-angular-holdout-report@1",status:"laboratory-screen-not-field-validation",
  context:p.context,azimuthDeg:p.azimuthDeg,fitSessionId:input.fitSessionId,holdoutSessionId:input.holdoutSessionId,
  normalDriftPercent,points,uncorrectedRMSEPercent:uncorrectedRMSE,correctedRMSEPercent:correctedRMSE,
  maxAbsoluteCorrectedErrorPercent,thresholds:{...thresholds},screenPassed,
  physicalDeviceValidated:false,runtimeActivationPermitted:false};
}
