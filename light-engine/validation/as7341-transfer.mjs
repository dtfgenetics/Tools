import {inspectSweep} from './inspect-as7341.mjs';
const CHANNELS=['f1','f2','f3','f4','f5','f6','f7','f8','clear','nir'];
const mean=a=>a.reduce((s,v)=>s+v/a.length,0);
const median=a=>{const b=[...a].sort((x,y)=>x-y),i=Math.floor(b.length/2);return b.length%2?b[i]:(b[i-1]+b[i])/2};
const finite=x=>typeof x==='number'&&Number.isFinite(x);
export function sweepResponse(text,expectedRows=925){
 inspectSweep(text,expectedRows);
 const groups=new Map();
 for(const line of text.trimEnd().split(/\r?\n/).slice(1)){
  const [,w,p,...counts]=line.split(','),wave=Number(w),power=Number(p);
  if(!groups.has(wave))groups.set(wave,[]);
  groups.get(wave).push(counts.map(v=>Number(v)/power));
 }
 return [...groups.entries()].sort((a,b)=>a[0]-b[0]).map(([nm,reps])=>{
  if(reps.length!==5||reps.some(r=>r.some(v=>!finite(v)||v<0)))throw Error("Expected five finite replicates per wavelength");
  return {nm,channels:CHANNELS.map((_,i)=>median(reps.map(r=>r[i])))};
 });
}
function nrmse(actual,expected){
 const denominator=Math.sqrt(mean(expected.map(v=>v*v)));
 return denominator>0?100*Math.sqrt(mean(actual.map((v,i)=>(v-expected[i])**2)))/denominator:null;
}
function fitGain(a,b){
 const scale=Math.max(...a,...b);
 if(!(scale>0))return null;
 const x=a.map(v=>v/scale),y=b.map(v=>v/scale),den=x.reduce((s,v)=>s+v*v,0);
 const g=x.reduce((s,v,i)=>s+v*y[i],0)/den;
 return finite(g)&&g>0?g:null;
}
export function compareUnits(units){
 if(!Array.isArray(units)||units.length!==4||new Set(units.map(u=>u.id)).size!==4)throw Error("Expected four distinct sensor units");
 for(const u of units){
  if(typeof u.id!=='string'||!u.id||!Array.isArray(u.response)||u.response.length!==185||
   u.response.some((r,i)=>!Number.isInteger(r.nm)||(i>0&&r.nm<=u.response[i-1].nm)||!Array.isArray(r.channels)||r.channels.length!==10||Array.from(r.channels).some(v=>!finite(v)||v<0||v>1e16)))throw Error("Invalid sensor response");
 }
 const wavelengths=units[0].response.map(r=>r.nm);
 if(wavelengths[0]!==390||wavelengths.at(-1)!==1100||units.some(u=>u.response.some((r,i)=>r.nm!==wavelengths[i])))throw Error("Mismatched wavelength grids");
 const par=wavelengths.map((nm,i)=>({nm,i})).filter(r=>r.nm>=400&&r.nm<=700);
 if(par.length!==101||par[0].nm!==402||par.at(-1).nm!==700)throw Error("Unexpected measured in-band grid");
 const fit=par.filter((_,i)=>i%2===0),held=par.filter((_,i)=>i%2===1);
 const pairs=[];
 for(const source of units)for(const target of units){
  if(source.id===target.id)continue;
  const channels=CHANNELS.map((channel,c)=>{
   const read=(u,group)=>group.map(r=>u.response[r.i].channels[c]);
   const gain=fitGain(read(source,fit),read(target,fit)),actual=read(source,held),expected=read(target,held);
   return {channel,gain,unscaledNRMSEPercent:nrmse(actual,expected),scaledNRMSEPercent:gain===null?null:nrmse(actual.map(v=>v*gain),expected)};
  });
  const evaluated=channels.filter(c=>c.scaledNRMSEPercent!==null);
  pairs.push({source:source.id,target:target.id,channels,evaluatedChannels:evaluated.length,
   medianScaledNRMSEPercent:evaluated.length?median(evaluated.map(c=>c.scaledNRMSEPercent)):null,
   worstScaledNRMSEPercent:evaluated.length?Math.max(...evaluated.map(c=>c.scaledNRMSEPercent)):null});
 }
 return {status:"conditional-recorded-power-response-transfer-diagnostic",sourceId:"hka-as7341",measuredInBandRangeNm:[402,700],
  fitWavelengthsNm:fit.map(r=>r.nm),heldWavelengthsNm:held.map(r=>r.nm),pairs,physicalDeviceValidated:false,profileTransferPermitted:false};
}
