import {analyzeGainSweep,summarizeNormalizedSeries} from './radiometry.mjs';

// Experimental fixed-exposure, discrete-ISO correction, not an optical calibration.
// Physical identity and controlled lighting are operator attestations, not authenticated facts.
const setupKeys=['physicalUnitId','diffuserId','spectrumId','geometryId','thermalStateId'];
const keys=['manufacturer','deviceModel','buildId','cameraId','width','height','cfa','whiteLevel','actualExposureNs'];
const text=v=>typeof v==='string'&&v.trim().length>0&&v.length<=200;
const same=(a,b)=>keys.every(k=>a[k]===b[k])&&a.paritySampleCount.every((n,i)=>n===b.paritySampleCount[i]);
const stable=s=>{
 const r=summarizeNormalizedSeries(s);
 return r&&r.stableWithinProvisional2Percent&&s.frames.length>=3&&s.frames.every(f=>f.fullArrayParityAligned===true)?r:null;
};
const start=s=>BigInt(s.frames[0].timestampNs),end=s=>BigInt(s.frames.at(-1).timestampNs);
export function buildGainProfile(corpus){
 if(!corpus||corpus.schema!=='thc-light-gain-corpus@1'||!setupKeys.every(k=>text(corpus[k]))||
 !Array.isArray(corpus.experiments)||corpus.experiments.length<3||corpus.experiments.length>32)return null;
 const rows=[],ids=new Set();let prior=-1n,first=null,seenHoldout=false;
 for(const e of corpus.experiments){
  if(!e||!text(e.id)||ids.has(e.id)||!text(e.session)||!['fit','holdout'].includes(e.phase)||
   e.sameSetupConfirmed!==true||(seenHoldout&&e.phase==='fit'))return null;
  const {before,target,after}=e;
  const a=stable(before),b=stable(target),c=stable(after);
  if(!a||!b||!c||a.iso!==c.iso||b.iso<=a.iso)return null;
  const sweep=analyzeGainSweep([before,target]);
  const f=before.frames[0];
  if(!sweep||!sweep.monotonic||!same(f,after.frames[0])||start(after)<=end(target)||
   start(before)<=prior||end(after)-start(before)>60000000000n)return null;
  if(first&&(!same(f,first.f)||a.iso!==first.baseIso||b.iso!==first.targetIso))return null;
  if(!first)first={f,baseIso:a.iso,targetIso:b.iso};
  const mid=s=>start(s)+(end(s)-start(s))/2n;
  const fraction=Number(mid(target)-mid(before))/Number(mid(after)-mid(before));
  const sites=a.perSite.map((x,i)=>{
   const low=x.countsPerSecond,high=c.perSite[i].countsPerSecond;
   const base=low+(high-low)*fraction,t=b.perSite[i].countsPerSecond;
   return {base,target:t,gain:t/base,drift:Math.abs(high-low)/low};
  });
  if(sites.some(x=>!Number.isFinite(x.gain)||x.gain<=1||x.drift>.02))return null;
  rows.push({phase:e.phase,session:e.session,sites});ids.add(e.id);
  if(e.phase==='holdout')seenHoldout=true;
  prior=end(after);
 }
 const fit=rows.filter(r=>r.phase==='fit'),holdout=rows.filter(r=>r.phase==='holdout');
 if(fit.length<2||holdout.length<1||holdout.some(r=>fit.some(f=>f.session===r.session)))return null;
 const perSite=[];
 for(let i=0;i<4;i++){
  const x=fit.map(r=>r.sites[i]),min=Math.min(...x.map(v=>v.target)),max=Math.max(...x.map(v=>v.target));
  if(max/min<1.2)return null; // provisional intensity-span requirement
  const gain=x.reduce((n,v)=>n+v.gain,0)/x.length;
  if(x.some(v=>Math.abs(v.gain/gain-1)>.02))return null;
  const h=holdout.map(r=>r.sites[i]);
  if(h.some(v=>v.target<min||v.target>max))return null;
  const maxHoldoutErrorPercent=Math.max(...h.map(v=>Math.abs(v.target/gain-v.base)/v.base*100));
  if(maxHoldoutErrorPercent>5)return null;
  perSite.push({site:i,gain,minTargetCountsPerSecond:min,maxTargetCountsPerSecond:max,maxHoldoutErrorPercent});
 }
 const context=Object.fromEntries([...setupKeys.map(k=>[k,corpus[k]]),...keys.map(k=>[k,first.f[k]]),['paritySampleCount',[...first.f.paritySampleCount]]]);
 return {status:'experimental-relative-gain-profile-not-calibration',context,baselineIso:first.baseIso,targetIso:first.targetIso,
  perSite,physicalSetupVerified:false};
}
export function normalizeWithGainCorpus(corpus,observation){
 const p=buildGainProfile(corpus);
 if(!p||!observation||observation.sameSetupConfirmed!==true||
 !setupKeys.every(k=>observation[k]===p.context[k]))return null;
 const s=observation.series,r=stable(s);
 if(!r||r.iso!==p.targetIso||!same(s.frames[0],p.context))return null;
 const result=r.perSite.map((x,i)=>{
  const q=p.perSite[i],v=x.countsPerSecond;
  return v>=q.minTargetCountsPerSecond&&v<=q.maxTargetCountsPerSecond?v/q.gain:NaN;
 });
 return result.every(Number.isFinite)?{status:'experimental-baseline-iso-relative-counts',baselineIso:p.baselineIso,
  countsPerSecond:result,physicalSetupVerified:false}:null;
}
