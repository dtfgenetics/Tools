import {createHash} from 'node:crypto';
import {validateDarkCapture} from './dark-current-model.mjs';
const keys=['manufacturer','deviceModel','firmwareFingerprint','cameraId','width','height','rowStride','cfa','whiteLevel','actualIso','actualExposureNs','tiles'];
const label=v=>typeof v==='string'&&v.trim().length>0&&v.length<=512;
const sha=b=>createHash('sha256').update(b).digest('hex');

// Single-frame spatial variability is not temporal read noise.
export function summarizeDarkSpatialVariability(native){
 if(!validateDarkCapture(native)||!Array.isArray(native.pixelSampleVarianceCounts2)||native.pixelSampleVarianceCounts2.length!==native.counts.length)return null;
 const rows=[];
 for(let i=0;i<native.counts.length;i++){
  const row=native.pixelSampleVarianceCounts2[i],n=native.counts[i],white=native.context.whiteLevel;
  if(!Array.isArray(row)||row.length!==4)return null;
  const limit=(white-1)**2/4*n/Math.max(1,n-1);
  if(!Array.from(row).every(v=>n===1?v===null:Number.isFinite(v)&&v>=0&&v<=limit+1e-8))return null;
  rows.push(row.map(v=>v===null?null:Math.sqrt(v)));
 }
 return {schema:'thc-light-dark-spatial-variability@1',status:'experimental-spatial-variability-not-read-noise',
 pixelSampleSdCounts:rows,sourceRawSha256:native.rawSha256,physicalDarknessVerified:false,readNoiseCounts:null,calibrationActivated:false};
}

// Paired original RAW bytes acquired separately from the phone's statistics-only export.
// Centered difference variance / 2 assumes equal independent temporal variance.
export function analyzeDarkPair(input){
 if(!input)return null;
 const {a,b,physicalUnitId,thermalStateId,sameThermalStateConfirmed,independentFramesConfirmed}=input;
 if(!label(physicalUnitId)||!label(thermalStateId)||sameThermalStateConfirmed!==true||independentFramesConfirmed!==true||
    !validateDarkCapture(a?.native)||!validateDarkCapture(b?.native)||!Buffer.isBuffer(a.raw)||!Buffer.isBuffer(b.raw))return null;
 const x=a.native,y=b.native,c=x.context;
 if(!keys.every(k=>c[k]===y.context[k])||x.rawSha256===y.rawSha256||x.capturedAtEpochMs>y.capturedAtEpochMs||BigInt(x.timestampNs)>=BigInt(y.timestampNs))return null;
 const length=(c.height-1)*c.rowStride+2*c.width;
 if(a.raw.length!==length||b.raw.length!==length||sha(a.raw)!==x.rawSha256||sha(b.raw)!==y.rawSha256)return null;
 const N=c.tiles,cols=c.width/2,rows=c.height/2;
 const accum=Array.from({length:N*N},()=>Array.from({length:4},()=>({n:0,mean:0,m2:0,sumA:0,sumB:0})));
 for(let cy=0;cy<rows;cy++)for(let cx=0;cx<cols;cx++){
  const tile=Math.floor(cy*N/rows)*N+Math.floor(cx*N/cols);
  for(let s=0;s<4;s++){
   const p=(2*cy+(s>>1))*c.rowStride+2*(2*cx+(s&1));
   const va=a.raw.readUInt16LE(p),vb=b.raw.readUInt16LE(p);
   if(va>=c.whiteLevel||vb>=c.whiteLevel)return null;
   const ra=Math.fround(va-Math.fround(x.black[s])),rb=Math.fround(vb-Math.fround(y.black[s])),d=rb-ra;
   const z=accum[tile][s];z.sumA+=ra;z.sumB+=rb;z.n++;
   const delta=d-z.mean;z.mean+=delta/z.n;z.m2+=delta*(d-z.mean);
  }
 }
 const tiles=[];
 for(let i=0;i<accum.length;i++){
  const row=[];
  for(let s=0;s<4;s++){
   const z=accum[i][s];
   if(z.n!==x.counts[i]||z.n!==y.counts[i]||Math.abs(z.sumA/z.n-x.means[i][s])>1e-7||Math.abs(z.sumB/z.n-y.means[i][s])>1e-7)return null;
   row.push({samples:z.n,frameMeanShiftCounts:z.mean,temporalPairSdCounts:z.n>1?Math.sqrt(Math.max(0,z.m2)/(2*(z.n-1))):null});
  }
  tiles.push(row);
 }
 return {schema:'thc-light-dark-pair-noise@1',status:'experimental-paired-temporal-variability-not-certified-read-noise',
 physicalUnitId,thermalStateId,sourceRawSha256:[x.rawSha256,y.rawSha256],tiles,readNoiseCounts:null,
 assumptions:['equal-independent-temporal-variance','stationary-fixed-pattern'],physicalDarknessVerified:false,sensorTemperatureVerified:false,calibrationActivated:false};
}
