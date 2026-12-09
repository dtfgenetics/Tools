import {createHash} from 'node:crypto';
import {nativeSpatialCapture} from './native-spatial-bridge.mjs';
const label=v=>typeof v==='string'&&v.trim().length>0&&v.length<=512;
const int=(v,a,b)=>Number.isSafeInteger(v)&&v>=a&&v<=b;
const finite=Number.isFinite;
const mean=a=>a.reduce((s,v)=>s+v/a.length,0);
const rms=a=>Math.sqrt(mean(a.map(v=>v*v)));
const keys=['manufacturer','deviceModel','firmwareFingerprint','cameraId','width','height','rowStride','cfa','whiteLevel','actualIso','actualExposureNs','tiles'];
const same=(a,b)=>a&&b&&keys.every(k=>a[k]===b[k]);
const digest=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const ts=v=>typeof v==='string'&&/^(0|[1-9][0-9]{0,18})$/.test(v)&&BigInt(v)<=9223372036854775807n;

export function validateDarkCapture(n){
 const c=n?.context;
 if(n?.schema!=='thc-light-native-dark-raw@1'||n.status!=='uncalibrated-dark-diagnostic'||n.fullArrayParityAligned!==true||
    n.lensCoveredOperatorConfirmed!==true||!c||!keys.slice(0,4).every(k=>label(c[k]))||![3,5].includes(c.tiles)||
    !int(c.width,c.tiles*2,10000)||!int(c.height,c.tiles*2,10000)||c.width%2||c.height%2||c.width*c.height>30_000_000||
    !int(c.rowStride,c.width*2,c.width*2+4096)||c.rowStride%2||!int(c.cfa,0,3)||!int(c.whiteLevel,1,65535)||
    !int(c.actualIso,1,100000)||!int(c.actualExposureNs,1,500_000_000)||n.requestedIso!==c.actualIso||
    !int(n.requestedExposureNs,1,500_000_000)||Math.abs(n.requestedExposureNs-c.actualExposureNs)>.02*n.requestedExposureNs||
    !int(n.capturedAtEpochMs,1,8640000000000000)||!ts(n.timestampNs)||typeof n.rawSha256!=='string'||!/^[0-9a-f]{64}$/.test(n.rawSha256)||
    !Array.isArray(n.black)||n.black.length!==4||!Array.from(n.black).every(v=>finite(v)&&v>=0&&v<c.whiteLevel)||
    !Array.isArray(n.counts)||!Array.isArray(n.means)||n.counts.length!==c.tiles*c.tiles||n.means.length!==n.counts.length)return false;
 const cols=c.width/2,rows=c.height/2,N=c.tiles;
 for(let i=0;i<N*N;i++){
  const x=i%N,y=Math.floor(i/N),count=(Math.ceil((x+1)*cols/N)-Math.ceil(x*cols/N))*(Math.ceil((y+1)*rows/N)-Math.ceil(y*rows/N));
  if(n.counts[i]!==count||!Array.isArray(n.means[i])||n.means[i].length!==4||!Array.from(n.means[i]).every((v,j)=>finite(v)&&v>=-n.black[j]&&Math.abs(v)<=.01*(c.whiteLevel-n.black[j])))return false;
 }
 return true;
}

// Fixed-setting signed residual offset only; not a temperature/exposure model.
export function buildDarkModel(corpus){
 if(corpus?.schema!=='thc-light-dark-corpus@1'||!label(corpus.physicalUnitId)||!label(corpus.thermalStateId)||
    corpus.sameThermalStateConfirmed!==true||corpus.darkSetupConfirmed!==true||!Array.isArray(corpus.captures)||
    corpus.captures.length<6||corpus.captures.length>30)return null;
 const fit=[],holdout=[],ids=new Set(),hashes=new Set(),sessions=new Set();let context=null,lastEpoch=-1,seenHoldout=false;
 for(const c of corpus.captures){
  if(!c||!label(c.captureId)||ids.has(c.captureId)||!label(c.session)||!['fit','holdout'].includes(c.phase)||
     c.sameThermalStateConfirmed!==true||!validateDarkCapture(c.native)||hashes.has(c.native.rawSha256)||
     (context&&!same(context,c.native.context))||c.native.capturedAtEpochMs<lastEpoch||(seenHoldout&&c.phase==='fit'))return null;
  if(c.phase==='holdout'&&sessions.has(c.session))return null;
  if(c.phase==='fit')sessions.add(c.session);
  seenHoldout||=c.phase==='holdout';context=c.native.context;lastEpoch=c.native.capturedAtEpochMs;
  ids.add(c.captureId);hashes.add(c.native.rawSha256);(c.phase==='fit'?fit:holdout).push(c);
 }
 if(fit.length<3||holdout.length<3||sessions.size!==1||new Set(holdout.map(c=>c.session)).size!==1)return null;
 const offsets=Array.from({length:context.tiles**2},(_,i)=>Array.from({length:4},(_,j)=>mean(fit.map(c=>c.native.means[i][j]))));
 const fitTileMeanSd=offsets.map((t,i)=>t.map((m,j)=>Math.sqrt(fit.reduce((s,c)=>s+(c.native.means[i][j]-m)**2,0)/(fit.length-1))));
 const validation=offsets.map((t,i)=>t.map((m,j)=>{
  const before=holdout.map(c=>c.native.means[i][j]),after=before.map(v=>v-m);
  return {beforeRms:rms(before),afterRms:rms(after),maxAbsoluteResidual:Math.max(...after.map(Math.abs))};
 }));
 const screeningPassed=fitTileMeanSd.every(t=>t.every(v=>v<=2))&&validation.every(t=>t.every(v=>v.maxAbsoluteResidual<=2&&v.afterRms<=v.beforeRms+1e-9));
 return {schema:'thc-light-dark-model@1',status:'experimental-fixed-setting-residual-not-calibration',
 context:Object.fromEntries(keys.map(k=>[k,context[k]])),physicalUnitId:corpus.physicalUnitId,thermalStateId:corpus.thermalStateId,
 offsets,fitTileMeanSd,validation,fitCount:fit.length,holdoutCount:holdout.length,screeningPassed,corpusSha256:digest(corpus),
 physicalDarknessVerified:false,sensorTemperatureVerified:false,calibrationActivated:false,uncertainty:null};
}

export function correctResidualDark(corpus,claimed,native,lab){
 const model=buildDarkModel(corpus);
 if(!model?.screeningPassed||JSON.stringify(model)!==JSON.stringify(claimed)||!lab||
    lab.physicalUnitId!==model.physicalUnitId||lab.thermalStateId!==model.thermalStateId||lab.sameThermalStateConfirmed!==true)return null;
 const c=nativeSpatialCapture(native,lab);
 if(!c||!same(c.frame.context,model.context)||corpus.captures.some(x=>x.captureId===c.captureId||x.session===c.session||
    x.native.rawSha256===c.frame.rawSha256||x.native.capturedAtEpochMs>=c.capturedAtEpochMs))return null;
 const tiles=c.frame.means.map((t,i)=>t.map((v,j)=>v-model.offsets[i][j]));
 if(!tiles.every(t=>t.every((v,j)=>finite(v)&&v>=.01*(model.context.whiteLevel-c.frame.black[j])&&v<=.8*(model.context.whiteLevel-c.frame.black[j]))))return null;
 // Separate schema: deliberately incompatible with uncorrected flat/gain inputs.
 return {schema:'thc-light-dark-corrected-tiles@1',status:'experimental-residual-corrected-not-calibrated',
 tiles,sourceRawSha256:c.frame.rawSha256,darkCorpusSha256:model.corpusSha256,
 reportedBlackAlreadySubtracted:true,residualDarkCorrectionApplied:true,physicalUnits:null,calibrationActivated:false,uncertainty:null};
}
