import {summarizeNormalizedSeries} from './radiometry.mjs';

// Characterize relative gain from measured, reference-bracketed fixed-exposure series.
// No assumption that reported ISO is proportional to physical gain. No physical-unit output.
export function characterizeGainSweep(input) {
  const label=v=>typeof v==='string'&&v.trim().length>0&&v.length<=200;
  if(!input||input.schema!=='thc-light-gain-sweep@1'||!label(input.physicalUnitId)||
     !label(input.diffuserId)||!label(input.spectrumId)||!label(input.referenceInstrument)||
     !['lux','ppfd','eppfd'].includes(input.referenceBasis)||
     input.sameSetupConfirmed!==true||!Array.isArray(input.captures)||
     input.captures.length<4||input.captures.length>100)return null;
  const rows=[],ids=new Set();
  let previous=-1n,first=null;
  const identity=['manufacturer','deviceModel','buildId','cameraId','width','height','cfa','whiteLevel','actualExposureNs'];
  for(const capture of input.captures){
    if(!capture||!label(capture.captureId)||ids.has(capture.captureId)||
       !Number.isFinite(capture.reference)||capture.reference<=0)return null;
    const summary=summarizeNormalizedSeries(capture.series);
    if(!summary||!summary.stableWithinProvisional2Percent||capture.series.frames.length<5)return null;
    const frame=capture.series.frames[0],last=capture.series.frames.at(-1);
    if(BigInt(frame.timestampNs)<=previous)return null;
    previous=BigInt(last.timestampNs);
    if(first===null)first=frame;
    if(!identity.every(k=>frame[k]===first[k])||
       !frame.paritySampleCount.every((n,i)=>n===first.paritySampleCount[i]))return null;
    ids.add(capture.captureId);
    rows.push({iso:summary.iso,reference:capture.reference,values:summary.perSite.map(s=>s.countsPerSecond/capture.reference)});
  }
  const baseline=rows[0].iso;
  if(rows.at(-1).iso!==baseline)return null; // physically bracket the sweep at baseline.
  const refMean=rows.reduce((a,r)=>a+r.reference/rows.length,0);
  if(!Number.isFinite(refMean)||refMean<=0||rows.some(r=>Math.abs(r.reference-refMean)/refMean>0.02))return null;
  const groups=new Map();
  for(const r of rows){if(!groups.has(r.iso))groups.set(r.iso,[]);groups.get(r.iso).push(r);}
  if(groups.size<2)return null;
  const gainRows=[];
  for(const [iso,items] of [...groups].sort((a,b)=>a[0]-b[0])){
    if(items.length<2)return null;
    const mean=Array.from({length:4},(_,i)=>items.reduce((a,r)=>a+r.values[i]/items.length,0));
    if(mean.some(v=>!Number.isFinite(v)||v<=0))return null;
    const maxDeviation=mean.map((v,i)=>Math.max(...items.map(r=>Math.abs(r.values[i]-v)/v*100)));
    if(maxDeviation.some(v=>v>3))return null;
    gainRows.push({iso,replicates:items.length,mean,maxDeviation});
  }
  const base=gainRows.find(r=>r.iso===baseline);
  const entries=gainRows.map(r=>({iso:r.iso,replicates:r.replicates,relativeGainPerSite:r.mean.map((v,i)=>v/base.mean[i]),maxReplicateDeviationPercent:r.maxDeviation}));
  if(entries.some(r=>r.relativeGainPerSite.some(v=>!Number.isFinite(v)||v<=0)))return null;
  return {schema:'thc-light-gain-characterization@1',status:'diagnostic-not-certified',physicalUnitId:input.physicalUnitId,
    diffuserId:input.diffuserId,spectrumId:input.spectrumId,referenceInstrument:input.referenceInstrument,referenceBasis:input.referenceBasis,
    context:Object.fromEntries(identity.map(k=>[k,first[k]])),baselineIso:baseline,entries,
    captureIds:[...ids],referenceMaxDeviationPercent:Math.max(...rows.map(r=>Math.abs(r.reference-refMean)/refMean*100))};
}
