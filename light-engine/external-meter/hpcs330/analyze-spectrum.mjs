import {spectralPhotonFlux} from '../../calibration/core.mjs';

export function analyzeExternalSpectrum(x){
 if(!x||x.schema!=='thc-light-external-spectrum@1'||x.status!=='instrument-reported-not-certified'||x.instrument!=='HPCS-330P'||x.source!=='hpcs330-usb-frame'||x.units!=='W/m2/nm'||typeof x.frameSha256!=='string'||!/^[0-9a-f]{64}$/.test(x.frameSha256)||!Number.isFinite(x.integrationMs)||x.integrationMs<=0||!Array.isArray(x.samples)||x.samples.length!==451||x.samples.some((s,i)=>!s||s.nm!==350+i||!Number.isFinite(s.wattsPerM2PerNm)||s.wattsPerM2PerNm<0))return null;
 if(!Number.isFinite(x.reported?.ppfd)||x.reported.ppfd<0||!Number.isFinite(x.reported?.lux)||x.reported.lux<0)return null;
 const ppfd=spectralPhotonFlux(x.samples,'ppfd'),eppfd=spectralPhotonFlux(x.samples,'eppfd');
 if(ppfd===null||eppfd===null)return null;
 return {schema:'thc-light-external-spectrum-analysis@1',status:'computed-from-instrument-reported-spectrum-not-certified',
 instrument:x.instrument,frameSha256:x.frameSha256,ppfd,eppfd,reportedPPFD:x.reported.ppfd,reportedLux:x.reported.lux,
 differencePPFD:ppfd-x.reported.ppfd,cct:null,cctReason:'Spectrum ends at 800 nm; existing CIE engine requires 360–830 nm. No extrapolation.',
 measurementBasis:'instrument-reported spectral irradiance',calibrationVerified:false};
}
