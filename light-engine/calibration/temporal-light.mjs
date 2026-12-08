import {analyzeSeries} from './raw-series.mjs';
import {normalizeFrame} from './radiometry.mjs';

const mean=a=>a.reduce((s,v)=>s+v/a.length,0);
const cv=a=>Math.sqrt(a.reduce((s,v)=>s+(v-1)**2,0)/(a.length-1))*100;

// Frame-averaged RAW signals are not photodiode samples. Aliasing and exposure
// integration remain possible even when a sampled periodic component is resolved.
export function analyzeTemporalLight(series){
 if(!analyzeSeries(series)||series.frames.length<10)return null;
 const frames=series.frames;
 if(frames.some(f=>f.fullArrayParityAligned!==true))return null;
 const signals=frames.map(normalizeFrame);
 if(signals.some(v=>!v))return null;
 const zero=BigInt(frames[0].timestampNs);
 const t=frames.map(f=>Number(BigInt(f.timestampNs)-zero)/1e9);
 const duration=t.at(-1);
 if(!Number.isFinite(duration)||duration<=0||duration>60)return null;
 const dt=t.slice(1).map((v,i)=>v-t[i]);
 const sorted=[...dt].sort((a,b)=>a-b),middle=Math.floor(sorted.length/2);
 const interval=sorted.length%2?sorted[middle]:(sorted[middle-1]+sorted[middle])/2;
 if(!Number.isFinite(interval)||interval<=0||dt.some(v=>v<=0))return null;
 const jitter=Math.max(...dt.map(v=>Math.abs(v/interval-1)));
 const perSite=Array.from({length:4},(_,i)=>{
  const x=signals.map(s=>s.countsPerSecond[i]),m=mean(x),relative=x.map(v=>v/m);
  const lo=Math.min(...relative),hi=Math.max(...relative);
  return {site:i,relative,cvPercent:cv(relative),observedModulationPercent:100*(hi-lo)/(hi+lo)};
 });
 const y=t.map((_,i)=>mean(perSite.map(s=>s.relative[i])));
 const combinedMean=mean(y),centered=y.map(v=>v-combinedMean);
 const energy=centered.reduce((s,v)=>s+v*v,0);
 const lower=3/duration,upper=Math.min(.4/interval,.25/(frames[0].actualExposureNs/1e9));
 const result={status:'sampled-temporal-diagnostic-not-flicker-certification',frameCount:t.length,
  durationSeconds:duration,medianSampleRateHz:1/interval,maxIntervalDeviationPercent:jitter*100,
  perSite:perSite.map(({relative,...rest})=>rest),combinedCvPercent:cv(y),
  frequencyCandidate:null,sourceFrequencyVerified:false,aliasingCannotBeExcluded:true};
 const unavailable=reason=>({...result,frequencyReason:reason});
 if(t.length<32)return unavailable('insufficient-samples');
 if(jitter>.05)return unavailable('irregular-cadence');
 if(lower>=upper)return unavailable('insufficient-resolvable-band');
 if(result.combinedCvPercent<2||energy<=0)return unavailable('low-observed-variation');
 let best=null;
 // Least-squares sinusoid, with fitted offset; use actual capture times.
 const step=1/(4*duration);
 for(let k=0;k<=Math.floor((upper-lower)/step);k++){
  const f=lower+k*step;
  const cs=t.map(v=>Math.cos(2*Math.PI*f*v)),ss=t.map(v=>Math.sin(2*Math.PI*f*v));
  const cm=mean(cs),sm=mean(ss);
  let cc=0,sc=0,s2=0,cy=0,sy=0;
  for(let i=0;i<t.length;i++){
   const c=cs[i]-cm,s=ss[i]-sm;
   cc+=c*c;sc+=c*s;s2+=s*s;cy+=c*centered[i];sy+=s*centered[i];
  }
  const det=cc*s2-sc*sc;
  if(det<=1e-10)continue;
  const a=(cy*s2-sy*sc)/det,b=(sy*cc-cy*sc)/det;
  const r2=Math.min(1,Math.max(0,(a*cy+b*sy)/energy));
  if(!best||r2>best.fitR2)best={hz:f,fitR2:r2,fittedRelativeAmplitude:Math.hypot(a,b)};
 }
 if(!best||best.fitR2<.8)return unavailable('no-strong-sampled-periodicity');
 if(best.hz<=lower+step||best.hz>=upper-step)return unavailable('candidate-near-band-edge');
 return {...result,frequencyCandidate:{...best,resolutionHz:1/duration,searchMinHz:lower,searchMaxHz:upper},
  frequencyReason:'sampled-periodicity-only'};
}
