import {createHash} from 'node:crypto';
import {integrateObserverSpectrum,loadOfficialTable,CIE_TABLES} from './spectral-reference.mjs';
import {spectralPhotonFlux} from './core.mjs';

export const LED_DATA_SHA256='2a065526e1502f138d5b96aa8c9b337320e08667aac028ab5ad428bf1179a4b7';
export function buildCieLedPresets(ledBytes,photopicBytes){
 if(!(ledBytes instanceof Uint8Array)||createHash('sha256').update(ledBytes).digest('hex')!==LED_DATA_SHA256)return null;
 const observer=loadOfficialTable('photopic',photopicBytes);if(!observer)return null;
 const rows=Buffer.from(ledBytes).toString().trim().split(/\r?\n/).map(r=>r.split(',').map(Number));
 if(rows.length!==401||rows.some((r,i)=>r.length!==10||r[0]!==380+i||r.some(v=>!Number.isFinite(v)||v<0)))return null;
 const names=['LED-B1','LED-B2','LED-B3','LED-B4','LED-B5','LED-BH1','LED-RGB1','LED-V1','LED-V2'];
 const profiles=names.map((id,index)=>({id,ppfdPerLux:spectralLuxRatio(Array.from({length:471},(_,i)=>({nm:360+i,
  relativePower:i<20||i>420?0:rows[i-20][index+1]})),observer)}));
 if(profiles.some(p=>p.ppfdPerLux===null))return null;
 return {schema:'thc-cie-led-presets@1',status:'representative-spectrum-estimates-not-phone-calibration',
  doi:'10.25039/CIE.DS.dhcw57sd',license:'CC-BY-SA-4.0',
  attribution:'CIE 2018, International Commission on Illumination, Vienna, AT',
  extrapolation:'zero, as specified by dataset metadata',profiles};
}

// A ratio of integrals is independent of SPD amplitude. Relative spectral power
// can establish a conversion model, never absolute irradiance or phone accuracy.
export function spectralLuxRatio(samples,observer){
 if(!Array.isArray(samples)||samples.some(s=>!s||!Number.isFinite(s.relativePower)||s.relativePower<0))return null;
 const spectrum=samples.map(s=>({nm:s.nm,wattsPerM2PerNm:s.relativePower}));
 const light=integrateObserverSpectrum(spectrum,observer),photons=spectralPhotonFlux(spectrum,'ppfd');
 const lux=light?.[0]*683;
 return Number.isFinite(lux)&&lux>0&&Number.isFinite(photons)&&photons>0?photons/lux:null;
}

export function buildLedSpectrumProfile(input,photopicBytes){
 if(input?.schema!=='thc-relative-led-spectrum@1'||input.kind!=='relative-spectral-power'||
    !['fixture','spectrumSetting','sourceUrl'].every(k=>typeof input[k]==='string'&&input[k].trim()&&input[k].length<=500))return null;
 const observer=loadOfficialTable('photopic',photopicBytes);
 if(!observer)return null;
 const coefficient=spectralLuxRatio(input.samples,observer);
 if(coefficient===null)return null;
 return {schema:'thc-led-lux-conversion@1',status:'source-spectrum-model-not-sensor-calibration',
  fixture:input.fixture,spectrumSetting:input.spectrumSetting,sourceUrl:input.sourceUrl,
  ppfdPerLux:coefficient,basis:'ppfd',bandNm:[400,700],
  spectrumSha256:createHash('sha256').update(JSON.stringify(input)).digest('hex'),
  photopicDoi:CIE_TABLES.photopic.doi,sensorAccuracyVerified:false};
}
