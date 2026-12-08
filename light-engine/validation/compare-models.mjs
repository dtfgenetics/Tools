import {benchmark,CHANNELS,HOLDOUT} from './benchmark.mjs';
// Prespecified regularization grid. Model selection sees development cycles only.
export const PENALTIES=Object.freeze([0.001,0.01,0.1,1,10]);
const average=a=>a.reduce((s,v)=>s+v/a.length,0);
const med=a=>{const b=[...a].sort((x,y)=>x-y),i=Math.floor(b.length/2);return b.length%2?b[i]:(b[i-1]+b[i])/2};
function fitRidge(records,lambda){
 const dark=records.filter(r=>!r.lampOn),light=eligible(records);
 if(!dark.length||light.length<12)throw Error("Insufficient development observations");
 const offsets=CHANNELS.map((_,i)=>med(dark.map(r=>r.channels[i])));
 const feature=r=>r.channels.map((v,i)=>Math.max(0,v-offsets[i]));
 const x=light.map(feature),y=light.map(r=>r.referencePPFD),ym=average(y);
 const centers=CHANNELS.map((_,i)=>average(x.map(r=>r[i])));
 const scales=centers.map((m,i)=>Math.sqrt(average(x.map(r=>(r[i]-m)**2)))||1);
 const z=x.map(r=>r.map((v,i)=>(v-centers[i])/scales[i]));
 const n=z.length,p=CHANNELS.length;
 const a=Array.from({length:p},(_,i)=>Array.from({length:p},(_,j)=>z.reduce((s,r)=>s+r[i]*r[j]/n,0)+(i===j?lambda:0)));
 const rhs=Array.from({length:p},(_,i)=>z.reduce((s,r,k)=>s+r[i]*(y[k]-ym)/n,0));
 // Positive-definite ridge system solved with Cholesky, never invert the matrix.
 const l=Array.from({length:p},()=>Array(p).fill(0));
 for(let i=0;i<p;i++)for(let j=0;j<=i;j++){
  let v=a[i][j];for(let k=0;k<j;k++)v-=l[i][k]*l[j][k];
  if(i===j){if(!(v>0)||!Number.isFinite(v))throw Error("Invalid ridge system");l[i][j]=Math.sqrt(v)}
  else l[i][j]=v/l[j][j];
 }
 const u=Array(p).fill(0),beta=Array(p).fill(0);
 for(let i=0;i<p;i++){let v=rhs[i];for(let j=0;j<i;j++)v-=l[i][j]*u[j];u[i]=v/l[i][i]}
 for(let i=p-1;i>=0;i--){let v=u[i];for(let j=i+1;j<p;j++)v-=l[j][i]*beta[j];beta[i]=v/l[i][i]}
 if(beta.some(v=>!Number.isFinite(v)))throw Error("Nonfinite ridge coefficients");
 const predict=r=>ym+feature(r).reduce((s,v,i)=>s+(v-centers[i])/scales[i]*beta[i],0);
 return {model:{lambda,offsets,centers,scales,intercept:ym,standardizedCoefficients:beta},predict};
}
function eligible(rows){
 const days=new Map();
 for(const r of rows){if(!days.has(r.cycle))days.set(r.cycle,[]);if(r.lampOn)days.get(r.cycle).push(r)}
 return [...days.values()].flatMap(day=>day.sort((a,b)=>a.elapsedSeconds-b.elapsedSeconds).slice(2,-2));
}
function metrics(rows,predict){
 const e=rows.map(r=>predict(r)-r.referencePPFD);
 if(!e.length||e.some(v=>!Number.isFinite(v)))throw Error("Invalid validation errors");
 return {count:e.length,mae:average(e.map(Math.abs)),rmse:Math.sqrt(average(e.map(v=>v*v))),bias:average(e)};
}
export function compareModels(rows){
 // The existing baseline also enforces the complete 25-cycle data contract.
 const baseline=benchmark(rows);
 const dev=rows.filter(r=>!HOLDOUT.includes(r.cycle)),held=rows.filter(r=>HOLDOUT.includes(r.cycle));
 const cycles=[...new Set(dev.map(r=>r.cycle))].sort((a,b)=>a-b);
 const selection=PENALTIES.map(lambda=>{
  const folds=cycles.map(cycle=>{
   const train=dev.filter(r=>r.cycle!==cycle),validation=eligible(dev.filter(r=>r.cycle===cycle));
   return metrics(validation,fitRidge(train,lambda).predict);
  });
  return {lambda,meanCycleRMSE:average(folds.map(f=>f.rmse))};
 });
 const best=selection.reduce((a,b)=>b.meanCycleRMSE<a.meanCycleRMSE?b:a);
 const final=fitRidge(dev,best.lambda),test=eligible(held);
 const dose=(records,fn)=>records.slice(1).reduce((s,r,i)=>s+(fn(r)+fn(records[i]))/2*(r.elapsedSeconds-records[i].elapsedSeconds)/1e6,0);
 const dli=HOLDOUT.map(cycle=>{
  const records=held.filter(r=>r.cycle===cycle).sort((a,b)=>a.elapsedSeconds-b.elapsedSeconds);
  const reference=dose(records,r=>r.referencePPFD),estimated=dose(records,r=>Math.max(0,final.predict(r)));
  return {cycle,reference,estimated,percentError:reference>0?100*(estimated-reference)/reference:null,observedSpanSeconds:85800};
 });
 return {status:"research-model-comparison-not-device-calibration",sourceId:baseline.sourceId,
  developmentCycles:cycles,holdoutCycles:[...HOLDOUT],selectionMethod:"leave-one-development-cycle-out; mean cycle RMSE",
  selection,selectedModel:final.model,
  baseline:{holdout:baseline.holdout,dli:baseline.dli},
  ridge:{holdout:metrics(test,final.predict),dli},physicalDeviceValidated:false};
}
