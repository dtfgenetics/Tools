import {createHash} from 'node:crypto';
import {summarizeNormalizedSeries} from './radiometry.mjs';
import {validateProfile,estimate,scoreHoldout} from './core.mjs';

const text=v=>typeof v==='string'&&v.trim().length>0&&v.length<=200;
const bases=new Set(['ppfd','eppfd','lux']);
const physicalKeys=['physicalUnitId','manufacturer','deviceModel','firmware','firmwareFingerprint','cameraId','method','diffuserId','spectrumId','signalVersion','basis','requestedIso','requestedExposureNs','actualIso','actualExposureNs','whiteLevel','width','height','cfa'];
const same=(a,b)=>!!a&&!!b&&physicalKeys.every(k=>a[k]===b[k])&&Array.isArray(a.paritySampleCount)&&Array.isArray(b.paritySampleCount)&&a.paritySampleCount.length===4&&a.paritySampleCount.every((v,i)=>v===b.paritySampleCount[i]);
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');

// Derive signal and quality from actual frame data, not caller-supplied values.
function deriveCapture(setup,capture){
 if(!setup||!['physicalUnitId','diffuserId','spectrumId'].every(k=>text(setup[k]))||
    !bases.has(setup.referenceBasis)||!capture||capture.sameSetupConfirmed!==true)return {reason:'setup-unconfirmed'};
 const series=capture.series, summary=summarizeNormalizedSeries(series);
 if(!summary)return {reason:'invalid-frame-data'};
 if(series.frames.length!==10)return {reason:'incomplete-capture'};
 if(!summary.stableWithinProvisional2Percent)return {reason:'unstable-signal'};
 const f=series.frames[0],last=series.frames.at(-1);
 // Match the native Android import guard rather than trusting claimed frame settings.
 const firmwareValid=v=>typeof v==='string'&&v.trim().length>0&&v.length<=512;
 if(!firmwareValid(f.firmwareFingerprint)||!Number.isSafeInteger(f.requestedIso)||f.requestedIso!==f.actualIso||
    !Number.isSafeInteger(f.requestedExposureNs)||f.requestedExposureNs<=0||f.requestedExposureNs>500000000||
    f.requestedExposureNs%1000!==0||Math.abs(f.actualExposureNs-f.requestedExposureNs)>.02*f.requestedExposureNs||
    series.frames.some(x=>x.firmwareFingerprint!==f.firmwareFingerprint||x.requestedIso!==f.requestedIso||x.requestedExposureNs!==f.requestedExposureNs))
  return {reason:'native-setting-mismatch'};
 if(f.width<2||f.height<2||f.width*f.height>30000000)return {reason:'native-layout-mismatch'};
 const step=Math.max(2,(Math.floor(Math.max(f.width,f.height)/100)+1)&~1);
 const x0=Math.floor(f.width/10)&~1,y0=Math.floor(f.height/10)&~1;
 const nx=f.width-2*x0<2?0:1+Math.floor((f.width-2*x0-2)/step);
 const ny=f.height-2*y0<2?0:1+Math.floor((f.height-2*y0-2)/step);
 if(nx*ny<=0||f.paritySampleCount.some(v=>v!==nx*ny))return {reason:'native-layout-mismatch'};
 if(series.frames.some(x=>!/^0$|^[1-9][0-9]{0,18}$/.test(x.timestampNs)||BigInt(x.timestampNs)>9223372036854775807n))
  return {reason:'native-timestamp-mismatch'};
 if(series.frames.some(x=>x.fullArrayParityAligned!==true))return {reason:'unaligned-sensor-layout'};
 const context={physicalUnitId:setup.physicalUnitId,manufacturer:f.manufacturer,deviceModel:f.deviceModel,firmware:f.buildId,firmwareFingerprint:f.firmwareFingerprint,cameraId:f.cameraId,
 method:'android-raw-fixed-iso',diffuserId:setup.diffuserId,spectrumId:setup.spectrumId,signalVersion:'parity-mean-counts-per-second@1',basis:setup.referenceBasis,
 requestedIso:f.requestedIso,requestedExposureNs:f.requestedExposureNs,actualIso:f.actualIso,actualExposureNs:f.actualExposureNs,whiteLevel:f.whiteLevel,width:f.width,height:f.height,cfa:f.cfa,paritySampleCount:[...f.paritySampleCount]};
 const signal=summary.perSite.reduce((a,r)=>a+r.countsPerSecond/4,0);
 if(!Number.isFinite(signal)||signal<=0)return {reason:'invalid-signal'};
 return {context,signal,quality:'accepted',start:BigInt(f.timestampNs),end:BigInt(last.timestampNs)};
}

function readObservation(setup,capture){
 if(!capture||!text(capture.captureId)||!text(capture.session)||!['fit','holdout'].includes(capture.phase)||
    !Number.isFinite(capture.reference)||capture.reference<=0)return null;
 const result=deriveCapture(setup,capture);
 return result.reason?null:{...result,captureId:capture.captureId,session:capture.session,phase:capture.phase,reference:capture.reference};
}

/** Rebuild from the original capture corpus, never from an imported claimed score. */
export function buildRegistryEntry(manifest){
 if(!manifest||manifest.schema!=='thc-light-calibration-corpus@1'||!['physicalUnitId','diffuserId','spectrumId','referenceInstrument','referenceCalibrationId'].every(k=>text(manifest[k]))||
    !bases.has(manifest.referenceBasis)||!Array.isArray(manifest.captures)||manifest.captures.length<8||manifest.captures.length>100)return null;
 const rows=[],ids=new Set();let prior=-1n,seenHoldout=false,context=null;
 for(const c of manifest.captures){
  const r=readObservation(manifest,c);
  if(!r||ids.has(r.captureId)||r.start<=prior||(context&&!same(context,r.context))||(seenHoldout&&r.phase==='fit'))return null;
  if(r.phase==='holdout')seenHoldout=true;
  prior=r.end;context=r.context;ids.add(r.captureId);rows.push(r);
 }
 const fit=rows.filter(r=>r.phase==='fit'),holdout=rows.filter(r=>r.phase==='holdout');
 if(fit.length<3||holdout.length<5||new Set(fit.map(r=>r.session)).size!==1||holdout.some(r=>r.session===fit[0].session))return null;
 const points=fit.map(({captureId,signal,reference})=>({captureId,signal,reference})).sort((a,b)=>a.signal-b.signal);
 const profile={schema:'thc-light-calibration@1',context,referenceInstrument:manifest.referenceInstrument,calibrationSession:fit[0].session,points};
 if(!validateProfile(profile))return null;
 const score=scoreHoldout(profile,holdout);
 if(!score||![score.mape,score.p95,score.max].every(Number.isFinite))return null;
 const holdoutSignals=new Set(holdout.map(r=>r.signal));
 if(holdoutSignals.size<3)return null;
 const entry={schema:'thc-light-profile-registry-entry@1',status:'experimental-reference-fit-not-certified',
 referenceCalibrationId:manifest.referenceCalibrationId,context,profile,holdout:score,
 screeningPassed:score.mape<=10&&score.p95<=15,sourceCaptureIds:[...ids],corpusSha256:digest(manifest)};
 return {...entry,profileId:digest(entry)};
}

/** The original corpus is the authority; rebuild on import. No self-attested score can unlock a profile. */
export function importRegistryEntry(corpus,claimed){
 const rebuilt=buildRegistryEntry(corpus);
 if(!rebuilt||!claimed||JSON.stringify(claimed)!==JSON.stringify(rebuilt))return null;
 return rebuilt;
}

// Do not extend a fitted curve beyond the signal range independently exercised
// by holdout captures. Recompute from the revalidated corpus rather than
// changing persisted registry entries or trusting a claimed range.
function withinHoldoutRange(corpus,signal){
 if(!Number.isFinite(signal))return false;
 const rows=corpus.captures.filter(c=>c.phase==='holdout').map(c=>deriveCapture(corpus,c));
 return rows.length>=5&&rows.every(r=>!r.reason&&Number.isFinite(r.signal))&&
  signal>=Math.min(...rows.map(r=>r.signal))&&signal<=Math.max(...rows.map(r=>r.signal));
}

/** Experimental lookup requires original evidence and exact setup, never a device-model-only match. */
export function estimateWithRegistry(corpus,claimed,measurement){
 const entry=importRegistryEntry(corpus,claimed);
 if(!entry||!entry.screeningPassed||!measurement||!same(entry.context,measurement.context))return null;
 const e=estimate(entry.profile,measurement);
 return e&&Number.isFinite(e.value)&&withinHoldoutRange(corpus,measurement.signal)?{...e,status:'experimental-reference-estimate-not-certified',profileId:entry.profileId}:null;
}

// Use this entry point for imported native diagnostic captures. Do not accept a
// caller-asserted signal/quality, or silently convert a gain-normalized signal.
export function evaluateRegistryCapture(corpus,claimed,setup,capture){
 const reject=reason=>({status:'unavailable',reason,value:null});
 const entry=importRegistryEntry(corpus,claimed);
 if(!entry||!entry.screeningPassed)return reject('profile-unavailable');
 const derived=deriveCapture(setup,capture);
 if(derived.reason)return reject(derived.reason);
 if(!same(entry.context,derived.context))return reject('profile-context-mismatch');
 if(derived.start<=BigInt(corpus.captures.at(-1).series.frames.at(-1).timestampNs))
  return reject('capture-not-after-validation');
 const result=estimate(entry.profile,derived);
 if(!result||!Number.isFinite(result.value))return reject('outside-calibrated-range');
 if(!withinHoldoutRange(corpus,derived.signal))return reject('outside-holdout-range');
 return {...result,status:'experimental-reference-estimate-not-certified',profileId:entry.profileId,
  quality:'accepted',physicalSetupVerified:false};
}

/** Select from locally trusted evidence bundles using capture-derived context.
 * Device names alone never authorize a profile. Ambiguity fails closed.
 */
export function autoEvaluateRegistryCapture(bundles,setup,capture){
 const reject=reason=>({status:'unavailable',reason,value:null});
 if(!Array.isArray(bundles)||bundles.length>100)return reject('invalid-profile-catalog');
 const derived=deriveCapture(setup,capture);
 if(derived.reason)return reject(derived.reason);
 const matches=new Map();
 for(const bundle of bundles){
  const entry=importRegistryEntry(bundle?.corpus,bundle?.entry);
  if(entry?.screeningPassed&&same(entry.context,derived.context))
   matches.set(entry.profileId,bundle);
 }
 if(!matches.size)return reject('matching-calibration-required');
 if(matches.size!==1)return reject('ambiguous-calibration');
 const bundle=matches.values().next().value;
 return evaluateRegistryCapture(bundle.corpus,bundle.entry,setup,capture);
}
