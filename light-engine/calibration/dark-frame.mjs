import {analyzeSeries} from './raw-series.mjs';

// Relative parity-mean diagnostics only. Dark captures must be manually shielded,
// from the same physical device, uninterrupted monotonic clock and thermal state.
// Those physical conditions cannot be established from this file format.
export function correctBracketedDarkSeries(before, illuminated, after){
 const series=[before,illuminated,after];
 const keys=["manufacturer","deviceModel","buildId","cameraId","width","height","cfa","whiteLevel","actualExposureNs","actualIso"];
 const rows=[];
 for(const s of series){
  const summary=analyzeSeries(s);
  if(!summary||summary.clippingDetected||s.frames.length<3)return null;
  const first=s.frames[0],previous=rows.at(-1);
  if(previous&&(!keys.every(k=>first[k]===previous.first[k])||
    !first.paritySampleCount.every((n,i)=>n===previous.first.paritySampleCount[i])||
    BigInt(first.timestampNs)<=previous.end))return null;
  const residuals=[];
  for(const f of s.frames){
   const b=f.dynamicBlackLevelReported,w=f.whiteLevel;
   if(!Array.isArray(b)||b.length!==4||!b.every(v=>Number.isFinite(v)&&v>=0&&v<w))return null;
   if(f.parityMean.some((v,i)=>v>=w||(s!==illuminated&&Math.abs(v-b[i])>(w-b[i])*.05)))return null;
   if(s===illuminated&&f.parityMean.some((v,i)=>(v-b[i])/(w-b[i])<.01||(v-b[i])/(w-b[i])>.8))return null;
   residuals.push(f.parityMean.map((v,i)=>v-b[i]));
  }
  const start=BigInt(first.timestampNs),end=BigInt(s.frames.at(-1).timestampNs);
  rows.push({first,start,end,residuals,mid:start+(end-start)/2n});
 }
 const [a,l,z]=rows;
 // Provisional acquisition window, not a verified thermal-stability specification.
 if(z.end-a.start>60000000000n)return null;
 const mean=x=>x.reduce((a,b)=>a+b,0)/x.length;
 const sd=x=>{const m=mean(x);return Math.sqrt(x.reduce((a,b)=>a+(b-m)**2,0)/(x.length-1));};
 const perSite=[];
 for(let i=0;i<4;i++){
  const pre=a.residuals.map(x=>x[i]),post=z.residuals.map(x=>x[i]);
  const m0=mean(pre),m1=mean(post),s0=sd(pre),s1=sd(post);
  const corrected=l.residuals.map((x,j)=>{
   const t=BigInt(illuminated.frames[j].timestampNs);
   const fraction=Number(t-a.mid)/Number(z.mid-a.mid);
   return x[i]-(m0+(m1-m0)*fraction);
  });
  if(corrected.some((v,j)=>!Number.isFinite(v)||v<=0||v>=l.first.whiteLevel-illuminated.frames[j].dynamicBlackLevelReported[i]))return null;
  const exposure=l.first.actualExposureNs/1e9;
  perSite.push({site:i,darkResidualBeforeCounts:m0,darkResidualAfterCounts:m1,
   darkDriftCounts:m1-m0,darkBeforeTemporalSdCounts:s0,darkAfterTemporalSdCounts:s1,
   correctedCountsPerSecond:mean(corrected)/exposure,
   correctedTemporalSdCountsPerSecond:sd(corrected)/exposure,
   correctedTemporalCvPercent:sd(corrected)/mean(corrected)*100});
 }
 return {status:"bracketed-dark-relative-diagnostic-not-calibration",iso:l.first.actualIso,
  exposureNs:l.first.actualExposureNs,physicalDarknessVerified:false,thermalStabilityVerified:false,perSite};
}
