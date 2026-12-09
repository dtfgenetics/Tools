import {createHash} from 'node:crypto';
import {runRadiometricPipeline,resolveGainContext} from './radiometric-pipeline.mjs';
import {nativeSpatialCapture} from './native-spatial-bridge.mjs';
import {buildFlatField} from './flat-field.mjs';
const mean=a=>a.reduce((s,v)=>s+v/a.length,0);
const positive=v=>Number.isFinite(v)&&v>0;
const label=v=>typeof v==='string'&&v.trim().length>0&&v.length<=512;
const deviation=(a,b)=>Math.abs(a/b-1)*100;
const uniformity=a=>{const m=mean(a);return Math.sqrt(mean(a.map(v=>(v/m-1)**2)))*100;};
const keys=['physicalUnitId','manufacturer','deviceModel','firmwareFingerprint','cameraId','diffuserId','spectrumId','geometryId','referenceInstrument','referenceCalibrationId','width','height','rowStride','cfa','whiteLevel','actualExposureNs','tiles'];
const rejected=reason=>({status:'unavailable',reason,screeningPassed:false,physicalSetupVerified:false,calibrationActivated:false});

// Independent paired spatial captures, one at baseline ISO and one at tested ISO.
// All outputs are relative diagnostic screening metrics, not physical calibration.
export function validateCombinedHoldout(input){
 if(!input||input.schema!=='thc-light-combined-holdout@1'||input.uniformPlaneConfirmed!==true||
    input.sameThermalStateConfirmed!==true||input.fixedOpticsConfirmed!==true||
    !Array.isArray(input.pairs)||input.pairs.length<3||input.pairs.length>30)return rejected('invalid-study');
 const {baselineFlat,targetFlat,gainCorpus,stages}=input;
 const a=buildFlatField(baselineFlat?.corpus),b=buildFlatField(targetFlat?.corpus);
 if(!a?.screeningPassed||!b?.screeningPassed)return rejected('invalid-flat-evidence');
 if(!keys.every(k=>a.context[k]===b.context[k])||a.context.actualIso===b.context.actualIso)
    return rejected('incompatible-flat-context');
 const gain=resolveGainContext(gainCorpus,b.context);
 if(!gain||gain.baselineIso!==a.context.actualIso||!resolveGainContext(gainCorpus,a.context))
    return rejected('invalid-baseline-gain');
 const ids=new Set(),hashes=new Set(),sessions=new Set(),holdoutSessions=new Set();
 for(const c of [...baselineFlat.corpus.captures,...targetFlat.corpus.captures]){
  if(ids.has(c.captureId)||hashes.has(c.frame.rawSha256))return rejected('reused-training-evidence');
  ids.add(c.captureId);hashes.add(c.frame.rawSha256);sessions.add(c.session);
 }
 for(const c of gainCorpus.captures){
  if(ids.has(c.captureId))return rejected('reused-training-evidence');
  ids.add(c.captureId);if(label(c.session))sessions.add(c.session);
 }
 const rows=[];
 const referenceLevels=[...baselineFlat.corpus.captures,...targetFlat.corpus.captures].map(c=>c.referenceIrradianceWm2);
 for(const pair of input.pairs){
  if(!pair||!label(pair.session)||sessions.has(pair.session))return rejected('non-independent-session');
  const captures=[pair.baseline,pair.target].map(x=>x?.lab?.session===pair.session?nativeSpatialCapture(x.native,x.lab):null);
  if(captures.some(x=>!x))return rejected('invalid-paired-capture');
  const [x,y]=captures;
  if(x.capturedAtEpochMs>y.capturedAtEpochMs||BigInt(x.timestampNs)>=BigInt(y.timestampNs))
    return rejected('invalid-pair-order');
  for(const c of captures){
   if(ids.has(c.captureId)||hashes.has(c.frame.rawSha256))return rejected('reused-holdout-evidence');
   ids.add(c.captureId);hashes.add(c.frame.rawSha256);referenceLevels.push(c.referenceIrradianceWm2);
  }
  const results=[pair.baseline,pair.target].map((p,i)=>{
   const f=i===0?baselineFlat:targetFlat;
   return runRadiometricPipeline({native:p.native,lab:p.lab,flatCorpus:f.corpus,claimedFlat:f.report,gainCorpus,stages});
  });
  if(results.some(v=>v.status!=='experimental-combined-relative-signal-not-calibrated'||v.baselineIso!==gain.baselineIso))
    return rejected('correction-chain-rejected');
  const raw=captures.map(c=>c.frame.means.map(t=>t.map(v=>v/(c.frame.context.actualExposureNs/1e9)/c.referenceIrradianceWm2)));
  const corrected=results.map((r,i)=>r.tiles.map(t=>t.map(v=>v/captures[i].referenceIrradianceWm2)));
  if([...raw,...corrected].some(matrix=>matrix.some(t=>t.some(v=>!positive(v)))))return rejected('invalid-normalized-signal');
  const site=Array.from({length:4},(_,j)=>{
   const before=raw.map(m=>m.map(t=>t[j])),after=corrected.map(m=>m.map(t=>t[j]));
   const beforeIsoMax=Math.max(...before[1].map((v,i)=>deviation(v,before[0][i])));
   const afterIsoMax=Math.max(...after[1].map((v,i)=>deviation(v,after[0][i])));
   const spatialBefore=before.map(uniformity),spatialAfter=after.map(uniformity);
   return {site:j,beforeIsoMax,afterIsoMax,spatialBefore,spatialAfter,referenceNormalizedMeans:after.map(mean),
    passed:afterIsoMax<=5&&afterIsoMax<=beforeIsoMax+1e-9&&spatialAfter.every((v,i)=>v<=3&&v<=spatialBefore[i]+1e-9)};
  });
  if(site.some(s=>![s.beforeIsoMax,s.afterIsoMax,...s.spatialBefore,...s.spatialAfter,...s.referenceNormalizedMeans].every(Number.isFinite)))return rejected('nonfinite-metrics');
  holdoutSessions.add(pair.session);
  rows.push({session:pair.session,sourceDigests:captures.map(c=>c.frame.rawSha256),site});
 }
 if(holdoutSessions.size<2)return rejected('insufficient-independent-sessions');
 if(Math.max(...referenceLevels)/Math.min(...referenceLevels)>1.02)return rejected('reference-level-drift');
 const repeatability=Array.from({length:4},(_,j)=>[0,1].map(i=>{
  const values=rows.map(r=>r.site[j].referenceNormalizedMeans[i]),m=mean(values);
  return Math.max(...values.map(v=>deviation(v,m)));
 }));
 const screeningPassed=rows.every(r=>r.site.every(s=>s.passed))&&repeatability.every(r=>r.every(v=>Number.isFinite(v)&&v<=3));
 return {schema:'thc-light-combined-holdout-report@1',status:'experimental-relative-screening-not-calibration',
  studySha256:createHash('sha256').update(JSON.stringify(input)).digest('hex'),baselineIso:a.context.actualIso,targetIso:b.context.actualIso,
  pairCount:rows.length,sessionCount:holdoutSessions.size,rows,repeatabilityMaxDeviationPercent:repeatability,screeningPassed,
  physicalSetupVerified:false,calibrationActivated:false,uncertainty:null,physicalUnits:null,
  residualDarkCorrectionApplied:false};
}
