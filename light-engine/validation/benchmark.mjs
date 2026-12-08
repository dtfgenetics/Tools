// Independent experimental benchmark, never a phone calibration profile.
export const CHANNELS=Object.freeze([410,435,460,485,510,535,560,585,610,645,680]);
export const HOLDOUT=Object.freeze([3,6,9,12,15,18,21,24]);
const finite=x=>typeof x==="number"&&Number.isFinite(x);
const mean=a=>a.reduce((s,v)=>s+v/a.length,0);
const median=a=>{const x=[...a].sort((a,b)=>a-b),m=Math.floor(x.length/2);return x.length%2?x[m]:(x[m-1]+x[m])/2};
function reject(message){throw new Error(message)}
export function benchmark(rows){
 if(!Array.isArray(rows)||rows.length!==3600)reject("Expected 3600 observations");
 const cycles=new Map();
 for(const r of rows){
  if(!r||!Number.isInteger(r.cycle)||r.cycle<1||r.cycle>25||!Number.isInteger(r.elapsedSeconds)||r.elapsedSeconds<0||
    typeof r.lampOn!=="boolean"||!finite(r.referencePPFD)||r.referencePPFD<0||r.referencePPFD>1e6||
    !Array.isArray(r.channels)||r.channels.length!==11||Array.from(r.channels).some(x=>!finite(x)||Math.abs(x)>1e12))reject("Invalid observation");
  if(!cycles.has(r.cycle))cycles.set(r.cycle,[]);
  cycles.get(r.cycle).push(r);
 }
 if(cycles.size!==25)reject("Expected 25 cycles");
 const eligible=new Set();
 for(const [day,records] of cycles){
  records.sort((a,b)=>a.elapsedSeconds-b.elapsedSeconds);
  if(records.length!==144||records.some((r,i)=>r.elapsedSeconds!==i*600))reject("Incomplete or irregular cycle "+day);
  const on=records.filter(r=>r.lampOn);
  if(on.length<5||on.length===records.length)reject("Missing light-on or dark observations");
  for(const r of on.slice(2,-2))eligible.add(r);
 }
 const development=rows.filter(r=>!HOLDOUT.includes(r.cycle)),held=rows.filter(r=>HOLDOUT.includes(r.cycle));
 const dark=development.filter(r=>!r.lampOn);
 if(!dark.length)reject("No development dark records");
 const offsets=CHANNELS.map((_,i)=>median(dark.map(r=>r.channels[i])));
 const index=r=>r.channels.reduce((s,v,i)=>s+Math.max(0,v-offsets[i])*CHANNELS[i]*25,0);
 const fit=development.filter(r=>eligible.has(r)),test=held.filter(r=>eligible.has(r));
 const xs=fit.map(index),ys=fit.map(r=>r.referencePPFD),mx=mean(xs),my=mean(ys);
 const variance=xs.reduce((s,x)=>s+(x-mx)**2,0);
 if(!finite(variance)||variance<=0)reject("Degenerate development index");
 const slope=xs.reduce((s,x,i)=>s+(x-mx)*(ys[i]-my),0)/variance,intercept=my-slope*mx;
 if(!finite(slope)||slope<=0||!finite(intercept))reject("Invalid affine fit");
 const predict=r=>intercept+slope*index(r);
 const errors=test.map(r=>predict(r)-r.referencePPFD);
 if(errors.some(x=>!finite(x)))reject("Nonfinite prediction");
 const integrate=(records,fn)=>records.slice(1).reduce((s,r,i)=>s+(fn(r)+fn(records[i]))/2*(r.elapsedSeconds-records[i].elapsedSeconds)/1e6,0);
 const dli=HOLDOUT.map(cycle=>{
  const records=cycles.get(cycle),reference=integrate(records,r=>r.referencePPFD),estimated=integrate(records,r=>Math.max(0,predict(r)));
  return {cycle,reference,estimated,error:estimated-reference,percentError:reference>0?100*(estimated-reference)/reference:null,observedSpanSeconds:records.at(-1).elapsedSeconds-records[0].elapsedSeconds};
 });
 return {status:"experimental-dataset-benchmark-not-device-calibration",sourceId:"ugm-ppfd-dli-v1",
  developmentCycles:17,holdoutCycles:8,developmentEligible:fit.length,holdoutEligible:test.length,
  model:{channelsNm:[...CHANNELS],darkOffsets:offsets,slope,intercept},holdout:{mae:mean(errors.map(Math.abs)),rmse:Math.sqrt(mean(errors.map(x=>x*x))),bias:mean(errors)},
  dli,unobservedBoundarySeconds:600,physicalDeviceValidated:false};
}
