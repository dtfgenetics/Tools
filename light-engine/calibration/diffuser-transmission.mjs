// Paired optical transmission evidence, not a runtime calibration.
const number=(x,min,max)=>typeof x==="number"&&Number.isFinite(x)&&x>=min&&x<=max;
const label=x=>typeof x==="string"&&x.trim().length>0&&x.length<=200;
const mean=a=>a.reduce((s,v)=>s+v/a.length,0);
const keys=["diffuserId","referenceInstrument","referenceCalibrationId","geometryId","sourceId"];
function readSpectrum(s,c){
 if(!s||s.schema!=="thc-light-spectral-irradiance@1"||s.units!=="W/m2/nm"||s.kind!=="absolute-spectral-irradiance"||
 s.referenceInstrument!==c.referenceInstrument||s.referenceCalibrationId!==c.referenceCalibrationId||
 !Array.isArray(s.samples)||s.samples.length!==351)return null;
 const a=Array.from(s.samples);
 return a.every((p,i)=>p&&p.nm===400+i&&number(p.wattsPerM2PerNm,0,1e6))?a.map(p=>p.wattsPerM2PerNm):null;
}
const trap=a=>a.reduce((s,v,i)=>s+v*(i===0||i===a.length-1?.5:1),0);
export function characterizeDiffuser(input){
 if(!input||input.schema!=="thc-light-diffuser-transmission@1"||!keys.every(k=>label(input[k]))||
 input.sameReferencePlaneConfirmed!==true||input.stableSourceConfirmed!==true||input.darkCorrectionAndStrayLightReviewed!==true||
 !Array.isArray(input.pairs)||input.pairs.length<3||input.pairs.length>10)return null;
 const ids=new Set(),ratios=[],bare=[],covered=[];
 for(const p of input.pairs){
  if(!p||!label(p.bareCaptureId)||!label(p.coveredCaptureId)||p.bareCaptureId===p.coveredCaptureId||
  ids.has(p.bareCaptureId)||ids.has(p.coveredCaptureId))return null;
  ids.add(p.bareCaptureId);ids.add(p.coveredCaptureId);
  const a=readSpectrum(p.bare,input),b=readSpectrum(p.covered,input);
  if(!a||!b)return null;
  const peak=Math.max(...a);
  if(!(peak>0)||a.some(v=>v<peak*.01||v<=0))return null;
  const r=a.map((v,i)=>b[i]/v);
  if(r.some(v=>!number(v,0,1.05)))return null;
  ratios.push(r);bare.push(a);covered.push(b);
 }
 const curve=Array.from({length:351},(_,i)=>{
  const v=ratios.map(r=>r[i]),m=mean(v);
  const sd=Math.sqrt(v.reduce((s,x)=>s+(x-m)**2,0)/(v.length-1));
  return {nm:400+i,meanTransmission:m,repeatabilityCv:m>0?sd/m:null};
 });
 const band=hi=>{
  const transmission=bare.map((a,j)=>{
   const end=hi-400+1,weight=(v,i)=>v*(400+i);
   return trap(covered[j].slice(0,end).map(weight))/trap(a.slice(0,end).map(weight));
  });
  return {meanPhotonWeightedTransmission:mean(transmission),perPairTransmission:transmission};
 };
 const ppfd=band(700),eppfd=band(750);
 const screenPassed=curve.every(p=>p.meanTransmission>0&&p.meanTransmission<=1&&p.repeatabilityCv!==null&&p.repeatabilityCv<=.03);
 return {schema:"thc-light-diffuser-transmission-report@1",status:"laboratory-transmission-not-device-calibration",
 context:Object.fromEntries(keys.map(k=>[k,input[k]])),pairs:input.pairs.length,curve,ppfd,eppfd,screenPassed,
 runtimeActivationPermitted:false,physicalDeviceValidated:false};
}
