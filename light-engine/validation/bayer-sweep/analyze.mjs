// Offline stored-word diagnostics; never a physical calibration.
const finite=(x,lo,hi)=>typeof x==="number"&&Number.isFinite(x)&&x>=lo&&x<=hi;
const mean=a=>a.reduce((s,v)=>s+v/a.length,0);
const med=a=>{const b=[...a].sort((x,y)=>x-y),i=Math.floor(b.length/2);return b.length%2?b[i]:(b[i-1]+b[i])/2};
const sd=a=>Math.sqrt(a.reduce((s,v)=>s+(v-mean(a))**2,0)/(a.length-1));
const near=(x,y)=>Math.abs(x-y)<=0.02*y;
const idPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function valid(f){
 return f&&f.schema==="thc-light-ios-bayer-storage@1"&&f.status==="uncalibrated-storage-word-diagnostic"&&f.camera==="rear-wide"&&
 typeof f.hardware==="string"&&f.hardware.length>0&&f.hardware!=="unknown"&&typeof f.os==="string"&&f.os.length>0&&
 typeof f.captureID==="string"&&idPattern.test(f.captureID)&&finite(f.monotonicSeconds,Number.MIN_VALUE,1e10)&&
 Number.isInteger(f.pixelFormat)&&finite(f.pixelFormat,1,4294967295)&&
 Number.isInteger(f.width)&&finite(f.width,2,16384)&&Number.isInteger(f.height)&&finite(f.height,2,16384)&&
 Number.isInteger(f.bytesPerRow)&&finite(f.bytesPerRow,f.width*2,131072)&&f.height*f.bytesPerRow<=160000000&&
 finite(f.exposureSeconds,0.00000098,0.255)&&finite(f.iso,Number.MIN_VALUE,102000)&&
 f.physicalUnitsPermitted===false&&f.physicalDeviceValidated===false&&
 Array.isArray(f.storageWordStatistics)&&f.storageWordStatistics.length===4&&Array.from(f.storageWordStatistics).every((p,i)=>
 p&&p.rowParity===Math.floor(i/2)&&p.columnParity===i%2&&
 p.count===(Math.floor((f.height-1-Math.floor(i/2))/16)+1)*(Math.floor((f.width-1-i%2)/16)+1)&&
 Number.isInteger(p.minimumStoredWord)&&Number.isInteger(p.maximumStoredWord)&&
 finite(p.minimumStoredWord,0,65535)&&finite(p.maximumStoredWord,p.minimumStoredWord,65535)&&
 finite(p.meanStoredWord,p.minimumStoredWord,p.maximumStoredWord));
}
const context=f=>JSON.stringify([f.hardware,f.os,f.camera,f.pixelFormat,f.width,f.height,f.bytesPerRow]);
function fit(points,axis,parity){
 const x=points.map(p=>p[axis]),y=points.map(p=>p.parities[parity].difference);
 if(x.length<3||y.some(v=>!(v>0)))return null;
 const mx=mean(x),my=mean(y),den=x.reduce((s,v)=>s+(v-mx)**2,0);
 if(!(den>0))return null;
 const slope=x.reduce((s,v,i)=>s+(v-mx)*(y[i]-my),0)/den,intercept=my-slope*mx;
 if(!(slope>0)||!Number.isFinite(slope)||!Number.isFinite(intercept))return null;
 const errors=x.map((v,i)=>intercept+slope*v-y[i]);
 const report={slope,intercept,rmseStoredWords:Math.sqrt(mean(errors.map(v=>v*v))),
 maxAbsoluteResidualPercentOfSignal:Math.max(...errors.map((v,i)=>100*Math.abs(v)/y[i])),
 observedEndRatio:y.at(-1)/y[0],expectedSettingRatio:x.at(-1)/x[0],pointCount:x.length};
 return Object.values(report).every(Number.isFinite)?report:null;
}
export function analyzeSweep(plan){
 if(!plan||plan.schema!=="thc-light-ios-bayer-sweep-input@1"||plan.samePhysicalSetupAndUninterruptedClockConfirmed!==true||
 !Array.isArray(plan.studies)||plan.studies.length<2||plan.studies.length>12)throw Error("Confirmed setup and 2–12 studies required");
 const groups=[],ids=new Set();let identity=null,last=-1,first=0;
 for(const s of plan.studies){
  if(!s||s.schema!=="thc-light-ios-bayer-characterization@1"||s.status!=="storage-word-diagnostic-not-calibration"||
  s.sameSetupOperatorConfirmed!==true||s.physicalUnitsPermitted!==false||s.physicalDeviceValidated!==false||
  !Array.isArray(s.frames)||s.frames.length!==12)throw Error("Invalid completed study");
  for(const f of s.frames){
   if(!valid(f))throw Error("Invalid frame");
   if(ids.has(f.captureID.toLowerCase())||f.monotonicSeconds<=last)throw Error("Duplicate or out-of-order capture");
   if(identity===null){identity=context(f);first=f.monotonicSeconds}
   if(context(f)!==identity||f.monotonicSeconds-first>3600)throw Error("Incompatible context or study duration");
   ids.add(f.captureID.toLowerCase());last=f.monotonicSeconds;
  }
  const iso=med(s.frames.map(f=>f.iso));
  if(s.frames.some(f=>!near(f.iso,iso)))throw Error("ISO drift within study");
  const durations=[0,6].map(i=>med(s.frames.slice(i,i+6).map(f=>f.exposureSeconds)));
  if(durations[1]<1.44*durations[0])throw Error("Insufficient shutter separation");
  for(const [g,start] of [[0,0],[1,6]]){
   const frames=s.frames.slice(start,start+6);
   if(frames.some(f=>!near(f.exposureSeconds,durations[g])))throw Error("Exposure drift within group");
   const parities=Array.from({length:4},(_,i)=>{
    const d=frames.slice(0,3).map(f=>f.storageWordStatistics[i].meanStoredWord),l=frames.slice(3,6).map(f=>f.storageWordStatistics[i].meanStoredWord);
    return {rowParity:Math.floor(i/2),columnParity:i%2,darkMedian:med(d),lightMedian:med(l),
     difference:med(l)-med(d),darkFrameMeanSD:sd(d),lightFrameMeanSD:sd(l)};
   });
   groups.push({exposureSeconds:med(frames.slice(3).map(f=>f.exposureSeconds)),iso:med(frames.slice(3).map(f=>f.iso)),parities});
  }
 }
 function curves(fixed,axis){
  const clusters=[];
  for(const p of [...groups].sort((a,b)=>a[fixed]-b[fixed])){
   const g=clusters.find(g=>near(p[fixed],g.anchor));
   if(g)g.points.push(p);else clusters.push({anchor:p[fixed],points:[p]});
  }
  return clusters.flatMap(g=>{
   const sorted=[...g.points].sort((a,b)=>a[axis]-b[axis]);
   if(sorted.length<3||!sorted.every((p,i)=>i===0||p[axis]>sorted[i-1][axis]*1.05))return [];
   return [{fixedSetting:g.anchor,levels:sorted.map(p=>p[axis]),parities:Array.from({length:4},(_,i)=>fit(sorted,axis,i))}];
  });
 }
 return {schema:"thc-light-ios-bayer-sweep-analysis@1",status:"stored-word-response-diagnostic",studies:plan.studies.length,frames:ids.size,
 groups,shutterCurves:curves("iso","exposureSeconds"),isoCurves:curves("exposureSeconds","iso"),physicalUnitsPermitted:false,physicalDeviceValidated:false,
 limitations:["Frame-mean variation is not pixel read noise or photon-transfer gain.","Fits are descriptive, not held-out calibration or verified sensor linearity.","ISO is a reported setting, not measured analog gain.","Setup and uninterrupted clock are operator-confirmed, not authenticated."]};
}
