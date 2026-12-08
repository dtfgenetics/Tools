// Diagnostic raw counts only; not a calibrated or black-corrected signal.
export function analyzeSeries(series){
 if(!series||series.schema!=="thc-light-raw-series@1"||series.status!=="uncalibrated"||!Array.isArray(series.frames)||series.frameCount!==series.frames.length||series.frames.length<2||series.frames.length>100)return null;
 const keys=["deviceModel","manufacturer","buildId","cameraId","width","height","actualIso","actualExposureNs","whiteLevel","cfa"];
 const first=series.frames[0];if(!first)return null;
 const vec=(a,p)=>Array.isArray(a)&&a.length===4&&a.every(p);
 const finite=x=>typeof x==="number"&&Number.isFinite(x);
 let prior=-1n;
 for(let i=0;i<series.frames.length;i++){
  const f=series.frames[i];
  if(!f||f.schema!=="thc-light-raw-diagnostic@1"||f.status!=="uncalibrated"||f.basis!=="relative-raw-parity-counts"||f.sequence!==i+1||!keys.every(k=>f[k]===first[k])||!keys.slice(0,4).every(k=>typeof f[k]==="string"&&f[k].trim().length>0)||!keys.slice(4,9).every(k=>Number.isSafeInteger(f[k])&&f[k]>0)||!Number.isInteger(f.cfa)||f.cfa<0||f.cfa>3||f.whiteLevel>65535||!vec(f.parityMean,v=>finite(v)&&v>=0&&v<=65535)||!vec(f.parityClippedFraction,v=>finite(v)&&v>=0&&v<=1)||!vec(f.paritySampleCount,v=>Number.isSafeInteger(v)&&v>0)||!f.paritySampleCount.every((v,j)=>v===first.paritySampleCount[j])||typeof f.timestampNs!=="string"||!/^\d{1,20}$/.test(f.timestampNs))return null;
  const t=BigInt(f.timestampNs);if(t<=prior)return null;prior=t;
 }
 const perSite=Array.from({length:4},(_,i)=>{
  const values=series.frames.map(f=>f.parityMean[i]);
  const mean=values.reduce((a,b)=>a+b,0)/values.length;
  const sd=Math.sqrt(values.reduce((a,b)=>a+(b-mean)**2,0)/(values.length-1));
  return {site:i,meanCounts:mean,standardDeviationCounts:sd,rawCountCvPercent:mean>0?sd/mean*100:null,maxClippedFraction:Math.max(...series.frames.map(f=>f.parityClippedFraction[i]))};
 });
 return {frameCount:series.frames.length,durationSeconds:Number(prior-BigInt(first.timestampNs))/1e9,perSite,status:"uncalibrated-diagnostics-only",clippingDetected:perSite.some(x=>x.maxClippedFraction>0)};
}
