import {analyzeSeries} from './raw-series.mjs';
export function normalizeFrame(frame){
 if(!frame||frame.schema!=="thc-light-raw-diagnostic@1"||frame.status!=="uncalibrated"||frame.basis!=="relative-raw-parity-counts"||!Number.isInteger(frame.cfa)||frame.cfa<0||frame.cfa>3||!Number.isSafeInteger(frame.actualExposureNs)||frame.actualExposureNs<=0||!Number.isSafeInteger(frame.actualIso)||frame.actualIso<=0||!Number.isSafeInteger(frame.whiteLevel)||frame.whiteLevel<=0||frame.whiteLevel>65535)return null;
 const valid=(v)=>Array.isArray(v)&&v.length===4&&v.every(Number.isFinite);
 const {parityMean:m,dynamicBlackLevelReported:b,parityClippedFraction:c,whiteLevel:w}=frame;
 if(!valid(m)||!valid(b)||!valid(c)||c.some(v=>v!==0))return null;
 const normalized=m.map((v,i)=>{
  if(b[i]<0||b[i]>=w||v<=b[i]||v>=w)return NaN;
  const fraction=(v-b[i])/(w-b[i]);
  // Provisional diagnostic headroom only; not a measured noise or saturation limit.
  return fraction>=0.01&&fraction<=0.8?(v-b[i])/(frame.actualExposureNs/1e9):NaN;
 });
 if(!normalized.every(Number.isFinite))return null;
 return {countsPerSecond:normalized,iso:frame.actualIso,status:"relative-fixed-iso-diagnostic"};
}

export function summarizeNormalizedSeries(series){
 if(!analyzeSeries(series))return null;
 const rows=series.frames.map(normalizeFrame);if(rows.some(x=>!x))return null;
 const stats=Array.from({length:4},(_,i)=>{
  const x=rows.map(r=>r.countsPerSecond[i]),mean=x.reduce((a,b)=>a+b,0)/x.length;
  const cv=Math.sqrt(x.reduce((a,b)=>a+(b-mean)**2,0)/(x.length-1))/mean*100;
  return {site:i,countsPerSecond:mean,cvPercent:cv};
 });
 return {iso:rows[0].iso,perSite:stats,stableWithinProvisional2Percent:stats.every(x=>x.cvPercent<=2),status:"relative-fixed-iso-diagnostic"};
}

export function compareExposureSeries(a,b){
 const aa=summarizeNormalizedSeries(a),bb=summarizeNormalizedSeries(b);
 if(!aa||!bb||!aa.stableWithinProvisional2Percent||!bb.stableWithinProvisional2Percent||aa.iso!==bb.iso)return null;
 const x=a.frames[0],y=b.frames[0];
 const keys=["manufacturer","deviceModel","buildId","cameraId","width","height","cfa","whiteLevel"];
 if(!keys.every(k=>x[k]===y[k])||!x.paritySampleCount.every((n,i)=>n===y.paritySampleCount[i])||x.actualExposureNs===y.actualExposureNs)return null;
 if(BigInt(a.frames[a.frames.length-1].timestampNs)>=BigInt(b.frames[0].timestampNs))return null;
 const errors=aa.perSite.map((v,i)=>Math.abs(bb.perSite[i].countsPerSecond-v.countsPerSecond)/v.countsPerSecond*100);
 return {iso:aa.iso,exposureRatio:y.actualExposureNs/x.actualExposureNs,perSiteDeviationPercent:errors,withinProvisional5Percent:errors.every(v=>v<=5),status:"exposure-linearity-diagnostic-not-calibration"};
}

// Fixed-exposure gain experiment. ISO is a label, not an assumed physical gain.
// Illumination, geometry and diffuser must be independently held constant.
export function analyzeGainSweep(seriesList){
 if(!Array.isArray(seriesList)||seriesList.length<2||seriesList.length>32)return null;
 const keys=["manufacturer","deviceModel","buildId","cameraId","width","height","cfa","whiteLevel","actualExposureNs"];
 let first=null,reference=null,priorIso=0,priorTime=-1n;
 const points=[];
 for(const series of seriesList){
  const summary=summarizeNormalizedSeries(series);
  if(!summary||!summary.stableWithinProvisional2Percent)return null;
  const f=series.frames[0];
  if(summary.iso<=priorIso||BigInt(f.timestampNs)<=priorTime)return null;
  if(first&&(!keys.every(k=>f[k]===first[k])||!f.paritySampleCount.every((n,i)=>n===first.paritySampleCount[i])))return null;
  if(!first){first=f;reference=summary;}
  const nominalIsoRatio=summary.iso/reference.iso;
  const perSite=summary.perSite.map((v,i)=>{
   const measuredResponseRatio=v.countsPerSecond/reference.perSite[i].countsPerSecond;
   return {site:i,measuredResponseRatio,cvPercent:v.cvPercent,nominalIsoDeviationPercent:Math.abs(measuredResponseRatio/nominalIsoRatio-1)*100};
  });
  if(perSite.some(v=>!Number.isFinite(v.measuredResponseRatio)||!Number.isFinite(v.nominalIsoDeviationPercent)))return null;
  points.push({iso:summary.iso,nominalIsoRatio,perSite});
  priorIso=summary.iso;priorTime=BigInt(series.frames[series.frames.length-1].timestampNs);
 }
 return {referenceIso:reference.iso,exposureNs:first.actualExposureNs,points,
  withinProvisional5PercentOfNominalIso:points.every(p=>p.perSite.every(v=>v.nominalIsoDeviationPercent<=5)),
  monotonic:points.every((p,i)=>i===0||p.perSite.every((v,j)=>v.measuredResponseRatio>points[i-1].perSite[j].measuredResponseRatio)),
  constantIlluminationVerified:false,
  status:"relative-gain-experiment-not-calibration"};
}
