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

export function summarizeNormalizedSeries(series,analyzeSeriesFn=analyzeSeries){
 if(typeof analyzeSeriesFn!=="function"||!analyzeSeriesFn(series))return null;
 const rows=series.frames.map(normalizeFrame);if(rows.some(x=>!x))return null;
 const stats=Array.from({length:4},(_,i)=>{
  const x=rows.map(r=>r.countsPerSecond[i]),mean=x.reduce((a,b)=>a+b,0)/x.length;
  const cv=Math.sqrt(x.reduce((a,b)=>a+(b-mean)**2,0)/(x.length-1))/mean*100;
  return {site:i,countsPerSecond:mean,cvPercent:cv};
 });
 return {iso:rows[0].iso,perSite:stats,stableWithinProvisional2Percent:stats.every(x=>x.cvPercent<=2),status:"relative-fixed-iso-diagnostic"};
}

export function compareExposureSeries(a,b,analyzeSeriesFn=analyzeSeries){
 const aa=summarizeNormalizedSeries(a,analyzeSeriesFn),bb=summarizeNormalizedSeries(b,analyzeSeriesFn);
 if(!aa||!bb||!aa.stableWithinProvisional2Percent||!bb.stableWithinProvisional2Percent||aa.iso!==bb.iso)return null;
 const x=a.frames[0],y=b.frames[0];
 const keys=["manufacturer","deviceModel","buildId","cameraId","width","height","cfa","whiteLevel"];
 if(!keys.every(k=>x[k]===y[k])||x.actualExposureNs===y.actualExposureNs)return null;
 if(BigInt(a.frames[a.frames.length-1].timestampNs)>=BigInt(b.frames[0].timestampNs))return null;
 const errors=aa.perSite.map((v,i)=>Math.abs(bb.perSite[i].countsPerSecond-v.countsPerSecond)/v.countsPerSecond*100);
 return {iso:aa.iso,exposureRatio:y.actualExposureNs/x.actualExposureNs,perSiteDeviationPercent:errors,withinProvisional5Percent:errors.every(v=>v<=5),status:"exposure-linearity-diagnostic-not-calibration"};
}
