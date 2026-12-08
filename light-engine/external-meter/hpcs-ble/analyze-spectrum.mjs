import {spectralPhotonFlux} from '../../calibration/core.mjs';
export function analyzeBleSpectrum(x){
 if(!x||x.schema!=='thc-light-ble-spectrum@1'||x.status!=='instrument-reported-not-certified'||x.source!=='hpcs-ble-result-frame'||x.units!=='W/m2/nm'||typeof x.frameSha256!=='string'||!/^[0-9a-f]{64}$/.test(x.frameSha256)||!Array.isArray(x.samples)||x.samples.length<2||x.samples.length>671)return null;
 if(x.instrument!==undefined&&!['HPCS310P','HPCS330P'].includes(x.instrument))return null;
 if(x.samples.some((s,i)=>!s||!Number.isInteger(s.nm)||s.nm<200||s.nm>1100||(i>0&&s.nm!==x.samples[i-1].nm+1)||!Number.isFinite(s.wattsPerM2PerNm)||s.wattsPerM2PerNm<0))return null;
 return {schema:'thc-light-external-spectrum-analysis@1',status:'computed-from-instrument-reported-spectrum-not-certified',source:x.source,frameSha256:x.frameSha256,instrument:x.instrument??null,ppfd:spectralPhotonFlux(x.samples,'ppfd'),eppfd:spectralPhotonFlux(x.samples,'eppfd'),calibrationVerified:false,cct:null,cctReason:'CIE observer validation is a separate calibrated spectral path.'};
}
