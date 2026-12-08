import {createHash} from 'node:crypto';
import {spectralPhotonFlux} from './core.mjs';

export const CIE_TABLES=Object.freeze({
 photopic:Object.freeze({file:'CIE_sle_photopic.csv',doi:'10.25039/CIE.DS.dktna2s3',sha256:'ee5d5d17922ae645d4af52cacf6a50bdb9385749f9d2181ca312eb2b08febac2',channels:1}),
 xyz:Object.freeze({file:'CIE_xyz_1931_2deg.csv',doi:'10.25039/CIE.DS.xvudnb9b',sha256:'fa663e3535a7e0763a745993a1f0a192eb0275ac46ad2d1befd7626841e713c1',channels:3})
});
export const CIE_BASE='https://files.cie.co.at/Publications-datasets/';
const LO=360,HI=830;

function parseObserver(bytes,channels){
 const lines=Buffer.from(bytes).toString('utf8').replace(/^\uFEFF/,'').trim().split(/\r?\n/);
 if(lines.length!==HI-LO+1)return null;
 const rows=[];
 for(let i=0;i<lines.length;i++){
  const parts=lines[i].split(',');
  if(parts.length!==channels+1||parts.some(x=>!x.trim()))return null;
  const [nm,...values]=parts.map(Number);
  if(nm!==LO+i||values.some(v=>!Number.isFinite(v)||v<0))return null;
  rows.push(values);
 }
 return rows;
}

/** The official data bytes must match CIE's published SHA-256. No silent substitutions. */
export function loadOfficialTable(kind,bytes){
 const spec=Object.hasOwn(CIE_TABLES,kind)?CIE_TABLES[kind]:null;
 if(!spec||!(bytes instanceof Uint8Array)||bytes.length===0||bytes.length>200000)return null;
 if(createHash('sha256').update(bytes).digest('hex')!==spec.sha256)return null;
 return parseObserver(bytes,spec.channels);
}

/** Integrates a calibrated spectrum against a 1 nm tabulated observer response.
 * General numerical helper; supplied response rows alone are not proof of CIE identity.
 * Spectrum must cover 360–830 nm with no gaps greater than 5 nm in that band.
 * Piecewise-linear spectrum and observer product is integrated exactly per subinterval. */
export function integrateObserverSpectrum(samples,rows){
 if(!Array.isArray(samples)||samples.length<2||samples.length>10000||
    !Array.isArray(rows)||rows.length!==HI-LO+1||!Array.isArray(rows[0])||
    ![1,3].includes(rows[0].length))return null;
 const channels=rows[0].length;
 if(rows.some(r=>!Array.isArray(r)||r.length!==channels||r.some(v=>!Number.isFinite(v)||v<0)))return null;
 if(samples.some((s,i)=>!s||!Number.isFinite(s.nm)||!Number.isFinite(s.wattsPerM2PerNm)||s.wattsPerM2PerNm<0||(i&&s.nm<=samples[i-1].nm))||
    samples[0].nm>LO||samples.at(-1).nm<HI)return null;
 const total=Array(channels).fill(0);
 for(let i=1;i<samples.length;i++){
  const a=samples[i-1],b=samples[i];
  const left=Math.max(LO,a.nm),right=Math.min(HI,b.nm);
  if(right<=left)continue;
  if(b.nm-a.nm>5)return null;
  const irradiance=x=>a.wattsPerM2PerNm+(b.wattsPerM2PerNm-a.wattsPerM2PerNm)*(x-a.nm)/(b.nm-a.nm);
  for(let l=left;l<right;){
   const j=Math.floor(l)-LO,r=Math.min(right,Math.floor(l)+1);
   const mid=(l+r)/2;
   const response=(x,c)=>rows[j][c]+(rows[j+1][c]-rows[j][c])*(x-(j+LO));
   for(let c=0;c<channels;c++)total[c]+=(r-l)/6*(irradiance(l)*response(l,c)+4*irradiance(mid)*response(mid,c)+irradiance(r)*response(r,c));
   l=r;
  }
 }
 return total.every(Number.isFinite)?total:null;
}

/** Only calibrated absolute spectral irradiance can enter this path; not camera RGB. */
export function computeCiePhotometry(input,photopicBytes,xyzBytes){
 if(!input||input.schema!=='thc-light-spectral-irradiance@1'||input.units!=='W/m2/nm'||input.kind!=='absolute-spectral-irradiance'||
    typeof input.referenceInstrument!=='string'||!input.referenceInstrument.trim()||typeof input.referenceCalibrationId!=='string'||!input.referenceCalibrationId.trim())return null;
 const photopic=loadOfficialTable('photopic',photopicBytes),xyz=loadOfficialTable('xyz',xyzBytes);
 if(!photopic||!xyz)return null;
 const p=integrateObserverSpectrum(input.samples,photopic),t=integrateObserverSpectrum(input.samples,xyz);
 const ppfd=spectralPhotonFlux(input.samples,'ppfd'),eppfd=spectralPhotonFlux(input.samples,'eppfd');
 if(!p||!t||ppfd===null||eppfd===null)return null;
 const lux=683*p[0],X=683*t[0],Y=683*t[1],Z=683*t[2],sum=X+Y+Z;
 if(![lux,X,Y,Z,sum].every(Number.isFinite))return null;
 return {schema:'thc-light-spectral-result@1',status:'computed-from-supplied-calibrated-spectrum-not-certified',
  lux,footCandles:lux/10.763910416709722,ppfd,eppfd,XYZ:{X,Y,Z},chromaticity:sum>0?{x:X/sum,y:Y/sum}:null,
  referenceInstrument:input.referenceInstrument,referenceCalibrationId:input.referenceCalibrationId,
  observer:'CIE 1931 2 degree',photopicDoi:CIE_TABLES.photopic.doi,xyzDoi:CIE_TABLES.xyz.doi};
}
