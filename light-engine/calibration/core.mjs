export function contextMatches(a,b){
 const keys=["deviceModel","firmware","cameraId","method","diffuserId","spectrumId","signalVersion","basis"];
 return !!a&&!!b&&keys.every(k=>typeof a[k]==="string"&&a[k].trim().length>0&&a[k]===b[k])&&["ppfd","eppfd","lux"].includes(a.basis);
}

export function validateProfile(p){
 if(!p||p.schema!=="thc-light-calibration@1"||!contextMatches(p.context,p.context)||typeof p.referenceInstrument!=="string"||!p.referenceInstrument.trim()||typeof p.calibrationSession!=="string"||!p.calibrationSession.trim()||!Array.isArray(p.points)||p.points.length<3)return false;
 const ids=new Set();
 return p.points.every((x,i)=>{
  if(!x||typeof x.captureId!=="string"||!x.captureId.trim()||ids.has(x.captureId)||!Number.isFinite(x.signal)||x.signal<0||!Number.isFinite(x.reference)||x.reference<0)return false;
  ids.add(x.captureId);
  return i===0||(x.signal>p.points[i-1].signal&&x.reference>p.points[i-1].reference);
 });
}

export function estimate(p,measurement){
 if(!validateProfile(p)||!measurement||!contextMatches(p.context,measurement.context)||measurement.quality!=="accepted"||!Number.isFinite(measurement.signal))return null;
 const x=measurement.signal,points=p.points;
 if(x<points[0].signal||x>points[points.length-1].signal)return null;
 for(let i=1;i<points.length;i++){const a=points[i-1],b=points[i];if(x<=b.signal)return {value:a.reference+(b.reference-a.reference)*(x-a.signal)/(b.signal-a.signal),basis:p.context.basis,status:"reference-calibrated-estimate"}}
 return null;
}

export function scoreHoldout(p,rows){
 if(!validateProfile(p)||!Array.isArray(rows)||rows.length<3)return null;
 const seen=new Set(p.points.map(x=>x.captureId)),errors=[];
 for(const r of rows){
  if(!r||typeof r.captureId!=="string"||!r.captureId.trim()||seen.has(r.captureId)||typeof r.session!=="string"||!r.session.trim()||r.session===p.calibrationSession||!Number.isFinite(r.reference)||r.reference<=0)return null;
  const e=estimate(p,r);if(!e)return null;
  seen.add(r.captureId);errors.push(Math.abs(e.value-r.reference)/r.reference*100);
 }
 errors.sort((a,b)=>a-b);
 return {count:errors.length,mape:errors.reduce((a,b)=>a+b,0)/errors.length,p95:errors[Math.ceil(.95*errors.length)-1],max:errors[errors.length-1],status:"holdout-summary-not-certification"};
}

export function spectralPhotonFlux(samples,basis="ppfd"){
 if(!["ppfd","eppfd"].includes(basis)||!Array.isArray(samples)||samples.length<2)return null;
 const lo=400,hi=basis==="ppfd"?700:750;
 if(samples.some((s,i)=>!s||!Number.isFinite(s.nm)||!Number.isFinite(s.wattsPerM2PerNm)||s.wattsPerM2PerNm<0||(i>0&&s.nm<=samples[i-1].nm)))return null;
 if(samples[0].nm>lo||samples[samples.length-1].nm<hi)return null;
 let total=0;
 for(let i=1;i<samples.length;i++){
  const a=samples[i-1],b=samples[i],left=Math.max(lo,a.nm),right=Math.min(hi,b.nm);
  if(right<=left)continue;
  if(b.nm-a.nm>5)return null;
  const intensity=x=>a.wattsPerM2PerNm+(b.wattsPerM2PerNm-a.wattsPerM2PerNm)*(x-a.nm)/(b.nm-a.nm);
  const mid=(left+right)/2;
  total+=(right-left)/6*(left*intensity(left)+4*mid*intensity(mid)+right*intensity(right));
 }
 const value=total*1e-3/(6.62607015e-34*299792458*6.02214076e23);
 return Number.isFinite(value)?value:null;
}
