import { nativeSpatialCapture } from './native-spatial-bridge.mjs';
import { buildFlatField, correctFlatFrame } from './flat-field.mjs';
import { characterizeGainSweep } from './gain-sweep.mjs';
import { createHash } from 'node:crypto';

const finitePositive = n => Number.isFinite(n) && n > 0;
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const unavailable = reason => ({status:'unavailable',reason,tiles:null,physicalUnits:null,calibrationActivated:false});

// The native means already have the reported dynamic black level removed.
// This is not a residual dark-current model. Never subtract black twice.
export function validateCorrectionChain(stages) {
  const allowed = ['reported-black-already-subtracted','relative-flat','exposure-normalization','measured-relative-gain'];
  return Array.isArray(stages) && stages.length === allowed.length &&
    allowed.every((stage,i)=>stages[i]===stage);
}

export function resolveGainContext(corpus, context) {
  if (!corpus || !context || corpus.geometryId!==context.geometryId ||
      corpus.referenceCalibrationId!==context.referenceCalibrationId ||
      corpus.fixedOpticsConfirmed!==true || corpus.sameThermalStateConfirmed!==true ||
      !['physicalUnitId','diffuserId','spectrumId','referenceInstrument'].every(k=>corpus[k]===context[k])) return null;
  const report=characterizeGainSweep(corpus);
  if(!report || !['manufacturer','deviceModel','cameraId','width','height','cfa','actualExposureNs'].every(k=>report.context[k]===context[k]) ||
     report.context.buildId!==context.firmwareFingerprint) return null;
  const count=context.width*context.height/4;
  if(!corpus.captures.every(c=>c.series.frames.every(f=>f.fullArrayParityAligned===true &&
      f.whiteLevel===context.whiteLevel && f.paritySampleCount.every(n=>n===count)))) return null;
  if(!report.entries.every((e,i)=>e.relativeGainPerSite.every((v,j)=>finitePositive(v) &&
      (i===0 || v>report.entries[i-1].relativeGainPerSite[j])))) return null;
  const entry=report.entries.find(e=>e.iso===context.actualIso);
  if(!entry) return null; // No interpolation/extrapolation of ISO response.
  return {entry,baselineIso:report.baselineIso,corpusSha256:digest(corpus)};
}

export function runRadiometricPipeline({native,lab,flatCorpus,claimedFlat,gainCorpus,stages}={}) {
  if(!validateCorrectionChain(stages)) return unavailable('unsupported-correction-chain');
  if(!lab || lab.phase!=='holdout' || lab.fixedOpticsConfirmed!==true || lab.sameThermalStateConfirmed!==true)
    return unavailable('setup-unconfirmed');
  const capture=nativeSpatialCapture(native,lab);
  if(!capture) return unavailable('native-evidence-invalid');
  const flat=buildFlatField(flatCorpus);
  if(!flat?.screeningPassed) return unavailable('flat-screening-failed');
  if(flatCorpus.captures.some(c=>c.captureId===capture.captureId || c.session===capture.session))
    return unavailable('capture-not-independent');
  // Spatial factors have only been screened at one laboratory source level.
  if(flatCorpus.captures.some(c=>Math.abs(c.referenceIrradianceWm2/capture.referenceIrradianceWm2-1)>.02))
    return unavailable('outside-flat-reference-level');
  const corrected=correctFlatFrame(flatCorpus,claimedFlat,capture.frame);
  if(!corrected) return unavailable('flat-context-or-evidence-mismatch');
  const gain=resolveGainContext(gainCorpus,capture.frame.context);
  if(!gain) return unavailable('gain-context-or-evidence-mismatch');
  const seconds=capture.frame.context.actualExposureNs/1e9;
  const tiles=corrected.tiles.map(t=>t.map((v,i)=>v/seconds/gain.entry.relativeGainPerSite[i]));
  if(!tiles.every(t=>t.every(finitePositive))) return unavailable('corrected-signal-invalid');
  return {status:'experimental-combined-relative-signal-not-calibrated',
    units:'relative-counts-per-second-at-baseline-iso',tiles,baselineIso:gain.baselineIso,
    stages:[...stages],sourceRawSha256:capture.frame.rawSha256,flatCorpusSha256:flat.corpusSha256,
    gainCorpusSha256:gain.corpusSha256,physicalUnits:null,uncertainty:null,
    residualDarkCorrectionApplied:false,combinedHoldoutVerified:false,
    physicalSetupVerified:false,calibrationActivated:false};
}
