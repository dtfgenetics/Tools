// Per-site flat normalization/division adapted from astropy/ccdproc flat_correct,
// commit 8420ed6a906fc5ef6990dddb7d4e59b56607c8ad (BSD-3-Clause).
// Copyright (c) 2011-2025, Astropy-ccdproc Developers. See LICENSE.ccdproc.
// Modified: explicit RAW Bayer tile geometry, no clamping or masked pixel substitution.
import {createHash} from 'node:crypto';
const finite=x=>typeof x==='number'&&Number.isFinite(x);
const label=x=>typeof x==='string'&&x.trim().length>0&&x.length<=512;
const integer=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const keys=['physicalUnitId','manufacturer','deviceModel','firmwareFingerprint','cameraId','diffuserId','spectrumId','geometryId','referenceInstrument','referenceCalibrationId','width','height','rowStride','cfa','whiteLevel','actualIso','actualExposureNs','tiles'];
const same=(a,b)=>keys.every(k=>a[k]===b[k]);
const mean=a=>a.reduce((s,v)=>s+v/a.length,0);
const cv=a=>{const m=mean(a);return Math.sqrt(a.reduce((s,v)=>s+(v-m)**2,0)/(a.length-1))/m*100;};
const rmse=a=>Math.sqrt(mean(a.map(v=>(v-1)**2)))*100;
function contextValid(c){
 return c&&keys.slice(0,10).every(k=>label(c[k]))&&integer(c.width,6,10000)&&integer(c.height,6,10000)&&c.width*c.height<=30_000_000&&
  c.width%2===0&&c.height%2===0&&integer(c.rowStride,c.width*2,c.width*2+4096)&&c.rowStride%2===0&&
  integer(c.cfa,0,3)&&integer(c.whiteLevel,1,65535)&&integer(c.actualIso,1,100000)&&integer(c.actualExposureNs,1,500_000_000)&&[3,5].includes(c.tiles)&&c.width>=2*c.tiles&&c.height>=2*c.tiles;
}
/** Exact little-endian RAW16, full even array, two-byte pixel stride. No demosaicing. */
export function extractFlatFrame(raw,c){
 if(!contextValid(c)||!Buffer.isBuffer(raw)||raw.length!==(c.height-1)*c.rowStride+c.width*2||
   !Array.isArray(c.dynamicBlackLevelReported)||c.dynamicBlackLevelReported.length!==4||c.dynamicBlackLevelReported.some(v=>!finite(v)||v<0||v>=c.whiteLevel))return null;
 const N=c.tiles,cols=c.width/2,rows=c.height/2;
 const tiles=Array.from({length:N*N},()=>({count:0,sum:[0,0,0,0],clipped:[0,0,0,0]}));
 // Iterate Bayer cells; deterministic equal-width cell partitions; never mix parity sites.
 for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
  const t=tiles[Math.floor(y*N/rows)*N+Math.floor(x*N/cols)];t.count++;
  for(let site=0;site<4;site++){
   const p=(2*y+(site>>1))*c.rowStride+(2*x+(site&1))*2,v=raw.readUInt16LE(p);
   if(v>=c.whiteLevel)t.clipped[site]++;
   t.sum[site]+=v-c.dynamicBlackLevelReported[site];
  }
 }
 if(tiles.some(t=>t.count===0||t.clipped.some(v=>v>0)))return null;
 const means=tiles.map(t=>t.sum.map(v=>v/t.count));
 if(means.some(t=>t.some((v,i)=>!finite(v)||v<.01*(c.whiteLevel-c.dynamicBlackLevelReported[i])||v>.8*(c.whiteLevel-c.dynamicBlackLevelReported[i]))))return null;
 return {schema:'thc-light-flat-tiles@1',context:Object.fromEntries(keys.map(k=>[k,c[k]])),black:[...c.dynamicBlackLevelReported],counts:tiles.map(t=>t.count),means,
 rawSha256:createHash('sha256').update(raw).digest('hex')};
}
function expectedCounts(c){
 const rows=c.height/2,cols=c.width/2,N=c.tiles,counts=[];
 for(let y=0;y<N;y++)for(let x=0;x<N;x++)
  counts.push((Math.ceil((y+1)*rows/N)-Math.ceil(y*rows/N))*(Math.ceil((x+1)*cols/N)-Math.ceil(x*cols/N)));
 return counts;
}
function validFrame(f,c){
 if(!f||f.schema!=='thc-light-flat-tiles@1'||!f.context||!same(f.context,c)||typeof f.rawSha256!=='string'||!/^[0-9a-f]{64}$/.test(f.rawSha256)||
  !Array.isArray(f.black)||f.black.length!==4||f.black.some(v=>!finite(v)||v<0||v>=c.whiteLevel)||
  !Array.isArray(f.counts)||f.counts.length!==c.tiles*c.tiles||!f.counts.every((n,i)=>n===expectedCounts(c)[i])||
  !Array.isArray(f.means)||f.means.length!==f.counts.length)return false;
 return f.means.every(t=>Array.isArray(t)&&t.length===4&&t.every((v,i)=>finite(v)&&v>=.01*(c.whiteLevel-f.black[i])&&v<=.8*(c.whiteLevel-f.black[i])));
}
/** Per-site relative normalization. Equal tile weights, not a global pixel-weighted calibration. */
export function relativeTileResponse(values){
 if(!Array.isArray(values)||values.length<2||values.some(v=>!finite(v)||v<=0))return null;
 const m=mean(values),result=values.map(v=>v/m);
 return result.every(v=>finite(v)&&v>=.5&&v<=2)?result:null;
}
export function buildFlatField(corpus){
 if(!corpus||corpus.schema!=='thc-light-flat-field-corpus@1'||corpus.uniformPlaneConfirmed!==true||corpus.fixedOpticsConfirmed!==true||corpus.sameThermalStateConfirmed!==true||
  !contextValid(corpus.context)||!Array.isArray(corpus.captures)||corpus.captures.length<6||corpus.captures.length>30)return null;
 const c=corpus.context,N=c.tiles*c.tiles,ids=new Set(),digests=new Set(),fit=[],holdout=[];let previous=-1n,seenHoldout=false;
 for(const x of corpus.captures){
  if(!x||!label(x.captureId)||ids.has(x.captureId)||!label(x.session)||!['fit','holdout'].includes(x.phase)||x.sameSetupConfirmed!==true||
   !finite(x.referenceIrradianceWm2)||x.referenceIrradianceWm2<=0||!validFrame(x.frame,c)||digests.has(x.frame.rawSha256)||
   typeof x.timestampNs!=='string'||!/^(0|[1-9][0-9]{0,18})$/.test(x.timestampNs)||BigInt(x.timestampNs)<=previous||
   BigInt(x.timestampNs)>9223372036854775807n||(seenHoldout&&x.phase==='fit'))return null;
  const rows=Array.from({length:4},(_,i)=>relativeTileResponse(x.frame.means.map(t=>t[i]/x.referenceIrradianceWm2)));
  if(rows.some(v=>v===null))return null;
  previous=BigInt(x.timestampNs);ids.add(x.captureId);digests.add(x.frame.rawSha256);seenHoldout||=x.phase==='holdout';
  (x.phase==='fit'?fit:holdout).push({session:x.session,rows,reference:x.referenceIrradianceWm2});
 }
 if(fit.length<3||holdout.length<3||new Set(fit.map(x=>x.session)).size!==1||new Set(holdout.map(x=>x.session)).size!==1||fit[0].session===holdout[0].session)return null;
 const refs=[...fit,...holdout].map(x=>x.reference);
 // Study one stable source level, no extrapolation across intensity.
 if(Math.max(...refs)/Math.min(...refs)>1.02)return null;
 const perSite=Array.from({length:4},(_,site)=>{
  const response=Array.from({length:N},(_,i)=>mean(fit.map(x=>x.rows[site][i])));
  const correction=response.map(v=>1/v);
  const fitCV=response.map((_,i)=>cv(fit.map(x=>x.rows[site][i])));
  const validation=holdout.map(x=>{
   const raw=x.rows[site],corrected=raw.map((v,i)=>v*correction[i]),m=mean(corrected),normalized=corrected.map(v=>v/m);
   return {beforeRmsePercent:rmse(raw),afterRmsePercent:rmse(normalized),maxResidualPercent:Math.max(...normalized.map(v=>Math.abs(v-1)*100))};
  });
  return {site,response,correction,fitCV,validation,passed:fitCV.every(v=>finite(v)&&v<=3)&&validation.every(v=>v.afterRmsePercent<=3&&v.maxResidualPercent<=5&&v.afterRmsePercent<=v.beforeRmsePercent+1e-9)};
 });
 return {schema:'thc-light-flat-field-report@1',status:'experimental-spatial-response-not-calibration',
  context:c,corpusSha256:createHash('sha256').update(JSON.stringify(corpus)).digest('hex'),
  fitCount:fit.length,holdoutCount:holdout.length,perSite,screeningPassed:perSite.every(x=>x.passed),
  physicalUniformityVerified:false,calibrationActivated:false,uncertainty:null};
}
/** Rebuild from original spatial evidence. Only relative per-tile output; never correct global averages. */
export function correctFlatFrame(corpus,claimed,frame){
 const report=buildFlatField(corpus);
 if(!report?.screeningPassed||JSON.stringify(claimed)!==JSON.stringify(report)||!validFrame(frame,report.context))return null;
 if(corpus.captures.some(x=>x.frame.rawSha256===frame.rawSha256))return null;
 return {status:'experimental-relative-flat-corrected-not-calibrated',tiles:frame.means.map((t,i)=>t.map((v,j)=>v*report.perSite[j].correction[i])),
  sourceRawSha256:frame.rawSha256,corpusSha256:report.corpusSha256,physicalSetupVerified:false};
}
