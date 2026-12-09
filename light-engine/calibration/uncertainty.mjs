import {createHash} from 'node:crypto';
import {validateDarkCapture} from './dark-current-model.mjs';
import {summarizeDarkSpatialVariability} from './sensor-noise.mjs';
import {validateCombinedHoldout} from './combined-holdout.mjs';

const keys=['manufacturer','deviceModel','firmwareFingerprint','cameraId','width','height','rowStride','cfa','whiteLevel','actualIso','actualExposureNs','tiles'];
const label=v=>typeof v==='string'&&v.trim().length>0&&v.length<=512;
const nonnegative=v=>Number.isFinite(v)&&v>=0;
const mean=a=>a.reduce((s,v)=>s+v/a.length,0);
const digest=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const unavailable=reason=>({status:'unavailable',reason,standardUncertainty:null,expandedUncertainty:null,calibrationActivated:false});

// Structural and arithmetic reconciliation only. Native statistics do not authenticate raw bytes.
export function validateNativeDarkPair(report){
 if(report?.schema!=='thc-light-native-dark-pair@1'||report.status!=='experimental-paired-temporal-variability-not-certified-read-noise'||
    report.physicalDarknessVerified!==false||report.sensorTemperatureVerified!==false||report.readNoiseCounts!==null||report.calibrationActivated!==false)return null;
 const {first:a,second:b,tiles}=report;
 if(!validateDarkCapture(a)||!validateDarkCapture(b)||!keys.every(k=>a.context[k]===b.context[k])||
    a.rawSha256===b.rawSha256||BigInt(a.timestampNs)>=BigInt(b.timestampNs)||a.capturedAtEpochMs>b.capturedAtEpochMs)return null;
 const av=summarizeDarkSpatialVariability(a),bv=summarizeDarkSpatialVariability(b);
 if(!av||!bv||!Array.isArray(tiles)||tiles.length!==a.counts.length)return null;
 for(let i=0;i<tiles.length;i++){
  if(!Array.isArray(tiles[i])||tiles[i].length!==4)return null;
  for(let s=0;s<4;s++){
   const t=tiles[i][s],n=a.counts[i];
   if(!t||t.samples!==n||!Number.isFinite(t.frameMeanShiftCounts)||Math.abs(t.frameMeanShiftCounts-(b.means[i][s]-a.means[i][s]))>1e-7)return null;
   if(n===1){if(t.temporalPairSdCounts!==null)return null;continue;}
   const x=av.pixelSampleSdCounts[i][s],y=bv.pixelSampleSdCounts[i][s],z=t.temporalPairSdCounts;
   // Triangle bounds on sample SD of the centered difference.
   if(!nonnegative(z)||z+1e-7<Math.abs(x-y)/Math.SQRT2||z>(x+y)/Math.SQRT2+1e-7)return null;
  }
 }
 return {schema:'thc-light-native-dark-pair-validation@1',status:'arithmetic-consistency-only',
 reportSha256:digest(report),context:Object.fromEntries(keys.map(k=>[k,a.context[k]])),sourceRawSha256:[a.rawSha256,b.rawSha256],
 rawBytesVerified:false,physicalSetupVerified:false,readNoiseCounts:null,calibrationActivated:false};
}

// Rebuild the original study rather than accept a claimed screening result.
// Keep pooled within-session and session-mean variability separate; no independence claim.
export function summarizeCombinedRepeatability(study){
 const report=validateCombinedHoldout(study);
 if(!report.screeningPassed)return unavailable('combined-study-not-screened');
 const sessions=[...new Set(report.rows.map(r=>r.session))];
 const bySite=Array.from({length:4},(_,site)=>[0,1].map(iso=>{
  const groups=sessions.map(session=>report.rows.filter(r=>r.session===session).map(r=>r.site[site].referenceNormalizedMeans[iso]));
  const means=groups.map(mean),center=mean(means);
  const df=groups.reduce((s,g)=>s+g.length-1,0);
  const within=df>0?Math.sqrt(groups.reduce((s,g,i)=>s+g.reduce((a,v)=>a+(v-means[i])**2,0),0)/df):null;
  const between=Math.sqrt(means.reduce((s,v)=>s+(v-center)**2,0)/(means.length-1));
  return {iso:iso===0?report.baselineIso:report.targetIso,sessionCount:groups.length,
   withinDegreesOfFreedom:df,pooledWithinSessionRelativeSdPercent:within===null?null:within/center*100,
   sessionMeansRelativeSdPercent:between/center*100};
 }));
 if(bySite.some(s=>s.some(v=>!nonnegative(v.sessionMeansRelativeSdPercent)||(v.pooledWithinSessionRelativeSdPercent!==null&&!nonnegative(v.pooledWithinSessionRelativeSdPercent)))))return unavailable('nonfinite-repeatability');
 return {schema:'thc-light-relative-repeatability@1',status:'experimental-repeatability-not-total-uncertainty',
 studySha256:report.studySha256,bySite,standardUncertainty:null,expandedUncertainty:null,physicalSetupVerified:false,calibrationActivated:false};
}

const required=['repeatability','reference-instrument','spectral-mismatch','angular-response','response-model','environmental-drift'];
// Manual laboratory budget for a specified measurand, never a calibration authorization.
// Inputs are already sensitivity-weighted relative standard uncertainties (percent).
export function evaluateUncertaintyBudget(input){
 if(input?.schema!=='thc-light-uncertainty-budget@1'||!['lux','ppfd','eppfd'].includes(input.basis)||
    !Number.isFinite(input.value)||input.value<=0||!label(input.contextId)||!Array.isArray(input.components)||input.components.length>required.length)return unavailable('invalid-budget');
 const used=new Set(),evidence=new Set(),values=[];
 for(const c of input.components){
  if(!c||!required.includes(c.category)||used.has(c.category)||!label(c.evidenceId)||evidence.has(c.evidenceId)||
     !nonnegative(c.relativeStandardPercent)||c.relativeStandardPercent>100||!label(c.method))return unavailable('invalid-or-duplicate-component');
  used.add(c.category);evidence.add(c.evidenceId);values.push(c.relativeStandardPercent);
 }
 const missing=required.filter(k=>!used.has(k));
 if(missing.length)return {...unavailable('incomplete-budget'),missing};
 if(input.nonoverlapConfirmed!==true)return unavailable('overlapping-effects-not-excluded');
 const upperRelativePercent=values.reduce((s,v)=>s+v,0);
 // Only compute RSS under an explicit zero-covariance assumption; otherwise
 // report the triangle-inequality upper bound, not an estimated combined SD.
 const independent=input.zeroCovarianceAssumed===true;
 const rss=independent?Math.hypot(...values):null;
 const standard=rss===null?null:input.value*(rss/100);
 const upper=input.value*(upperRelativePercent/100);
 if(!Number.isFinite(upper)||(standard!==null&&!Number.isFinite(standard)))return unavailable('nonfinite-budget');
 return {schema:'thc-light-uncertainty-budget-result@1',status:'manual-laboratory-budget-not-verified',
 basis:input.basis,contextId:input.contextId,value:input.value,standardUncertainty:standard,
 relativeStandardPercent:rss,standardUncertaintyUpperBound:upper,upperRelativePercent,
 expandedUncertainty:null,coverageProbability:null,zeroCovarianceAssumed:independent,
 evidenceVerified:false,calibrationActivated:false,budgetSha256:digest(input)};
}
