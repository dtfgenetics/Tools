// FWHM edge interpolation and thresholded centroid adapted from
// Samuel B Powell (2022), s-bear/camera-spectral-calibration,
// scripts/camera_response.py, commit 921c2fad00801debb5aa5f5c33c1e6194db366e2.
// BSD-3-Clause; see LICENSE.spectral-calibration. Modified for bounded,
// single-spectrum validation and explicit edge/multiple-peak rejection.
import {summarizeNormalizedSeries} from './radiometry.mjs';
import {createHash} from 'node:crypto';

const label=x=>typeof x==='string'&&x.trim().length>0&&x.length<=512;
const finite=x=>typeof x==='number'&&Number.isFinite(x);
const trap=(a,b,dx)=>(a/2+b/2)*dx;
const area=(samples,lo,hi)=>{
 let total=0;
 for(let i=1;i<samples.length;i++){
  const a=samples[i-1],b=samples[i],l=Math.max(lo,a.nm),r=Math.min(hi,b.nm);
  if(r<=l)continue;
  const value=x=>a.wattsPerM2PerNm+(b.wattsPerM2PerNm-a.wattsPerM2PerNm)*(x-a.nm)/(b.nm-a.nm);
  total+=trap(value(l),value(r),r-l);
 }
 return total;
};

/** Characterize measured source, not camera output. No inferred missing spectral tails. */
export function characterizeNarrowband(samples,nominalNm){
 if(!finite(nominalNm)||nominalNm<380||nominalNm>780||!Array.isArray(samples)||samples.length<101||samples.length>2000||
    samples.some((s,i)=>!s||!finite(s.nm)||s.nm<300||s.nm>1100||!finite(s.wattsPerM2PerNm)||s.wattsPerM2PerNm<0||
      (i>0&&(s.nm<=samples[i-1].nm||s.nm-samples[i-1].nm>2)))||samples[0].nm>350||samples.at(-1).nm<850)return null;
 const peak=Math.max(...samples.map(s=>s.wattsPerM2PerNm));if(!(peak>0))return null;
 const y=samples.map(s=>s.wattsPerM2PerNm/peak),high=y.map((v,i)=>v>=.5?i:-1).filter(i=>i>=0);
 const a=high[0],b=high.at(-1);
 if(a===0||b===y.length-1||high.length!==b-a+1)return null;
 const cross=(i,j)=>samples[i].nm+(samples[j].nm-samples[i].nm)*(.5-y[i])/(y[j]-y[i]);
 const fwhmNm=cross(b,b+1)-cross(a-1,a);
 const masked=y.map(v=>v>=.75?v:0);
 let numerator=0,denominator=0;
 for(let i=1;i<y.length;i++){
  const x0=samples[i-1].nm,x1=samples[i].nm;
  numerator+=trap(x0*masked[i-1],x1*masked[i],x1-x0);
  denominator+=trap(masked[i-1],masked[i],x1-x0);
 }
 const centroidNm=numerator/denominator,totalWattsPerM2=area(samples,samples[0].nm,samples.at(-1).nm);
 const concentration=area(samples,nominalNm-15,nominalNm+15)/totalWattsPerM2;
 if(![fwhmNm,centroidNm,totalWattsPerM2,concentration].every(finite)||totalWattsPerM2<=0||fwhmNm<=0)return null;
 return {nominalNm,centroidNm,fwhmNm,totalWattsPerM2,measuredBandFraction:concentration,
  measuredRangeNm:[samples[0].nm,samples.at(-1).nm],
  passesProvisionalScreen:Math.abs(centroidNm-nominalNm)<=2&&fwhmNm<=15&&concentration>=.9,
  status:'measured-narrowband-source-diagnostic'};
}

const keys=['manufacturer','deviceModel','buildId','firmwareFingerprint','cameraId','width','height','cfa','whiteLevel','actualIso','actualExposureNs','requestedIso','requestedExposureNs'];
const mean=a=>a.reduce((s,x)=>s+x/a.length,0);
const cv=a=>{const m=mean(a);return Math.sqrt(a.reduce((s,x)=>s+(x-m)**2,0)/(a.length-1))/m*100;};
/** Derive discrete sensitivity observations from paired actual spectra and RAW series.
 * No interpolation, extrapolation or activation of calibration profiles. */
export function characterizeSpectralSweep(corpus){
 if(!corpus||corpus.schema!=='thc-light-narrowband-sweep@1'||
   !['physicalUnitId','diffuserId','geometryId','referenceInstrument','referenceCalibrationId'].every(k=>label(corpus[k]))||
   corpus.fixedOpticsConfirmed!==true||corpus.sameSpectralPlaneConfirmed!==true||
   !Array.isArray(corpus.captures)||corpus.captures.length<6||corpus.captures.length>80)return null;
 const ids=new Set(),groups=new Map();let prior=-1n,first=null;
 for(const c of corpus.captures){
  if(!c||!label(c.captureId)||ids.has(c.captureId)||c.sameSetupConfirmed!==true||c.referenceSpectrum?.schema!=='thc-light-spectral-irradiance@1'||
     c.referenceSpectrum.units!=='W/m2/nm'||c.referenceSpectrum.kind!=='absolute-spectral-irradiance'||
     c.referenceSpectrum.referenceInstrument!==corpus.referenceInstrument||c.referenceSpectrum.referenceCalibrationId!==corpus.referenceCalibrationId)return null;
  ids.add(c.captureId);
  const spectral=characterizeNarrowband(c.referenceSpectrum.samples,c.nominalNm);
  if(!spectral?.passesProvisionalScreen)return null;
  const series=c.series,s=summarizeNormalizedSeries(series);if(!s?.stableWithinProvisional2Percent||series.frames.length!==10)return null;
  const f=series.frames[0];if(!label(f.firmwareFingerprint)||!Number.isSafeInteger(f.requestedIso)||f.requestedIso!==f.actualIso||
    !Number.isSafeInteger(f.requestedExposureNs)||f.requestedExposureNs<=0||Math.abs(f.requestedExposureNs-f.actualExposureNs)>.02*f.requestedExposureNs||
    series.frames.some(x=>x.fullArrayParityAligned!==true||!keys.every(k=>x[k]===f[k])))return null;
  if(first&&(!keys.every(k=>first[k]===f[k])||!f.paritySampleCount.every((v,i)=>v===first.paritySampleCount[i])))return null;
  if(BigInt(f.timestampNs)<=prior)return null;
  prior=BigInt(series.frames.at(-1).timestampNs);first??=f;
  const response=s.perSite.map(p=>p.countsPerSecond/spectral.totalWattsPerM2);
  if(!response.every(v=>finite(v)&&v>0))return null;
  const list=groups.get(c.nominalNm)??[];
  list.push({captureId:c.captureId,spectral,response});groups.set(c.nominalNm,list);
 }
 if(groups.size<3||[...groups.values()].some(g=>g.length<2))return null;
 const points=[...groups.entries()].sort((a,b)=>a[0]-b[0]).map(([nominalNm,group])=>{
  const responses=Array.from({length:4},(_,i)=>group.map(g=>g.response[i]));
  const repeatabilityCvPercent=responses.map(cv);
  return {nominalNm,replicates:group.length,meanCentroidNm:mean(group.map(g=>g.spectral.centroidNm)),
   meanFwhmNm:mean(group.map(g=>g.spectral.fwhmNm)),perSiteCountsPerSecondPerWattM2:responses.map(mean),
   repeatabilityCvPercent,withinProvisional3Percent:repeatabilityCvPercent.every(v=>finite(v)&&v<=3),captureIds:group.map(g=>g.captureId)};
 });
 return {schema:'thc-light-narrowband-response@1',status:'experimental-discrete-response-not-calibration',
  corpusSha256:createHash('sha256').update(JSON.stringify(corpus)).digest('hex'),
  physicalUnitId:corpus.physicalUnitId,diffuserId:corpus.diffuserId,geometryId:corpus.geometryId,
  referenceInstrument:corpus.referenceInstrument,referenceCalibrationId:corpus.referenceCalibrationId,
  context:Object.fromEntries(keys.map(k=>[k,first[k]])),paritySampleCount:[...first.paritySampleCount],
  points,repeatabilityPassed:points.every(p=>p.withinProvisional3Percent),fullSpectralSensitivityVerified:false,
  calibrationActivated:false,uncertainty:null};
}
