function parseSurvey(s){
 const text=v=>typeof v==="string"&&v.trim().length>0&&v.length<=4096;
 const pos=v=>Number.isSafeInteger(v)&&v>0;
 if(!s||s.schema!=="thc-light-measured-grid@1"||s.status!=="experimental-not-certified"||![3,5].includes(s.rows)||s.columns!==s.rows||
    !["ppfd","eppfd","lux"].includes(s.basis)||s.unit!==(s.basis==="lux"?"lx":"µmol/m²/s")||
    !["gridId","setup","firmwareFingerprint","cameraId"].every(k=>text(s[k]))||!pos(s.actualIso)||!pos(s.actualExposureNs)||
    !pos(s.sessionStartedEpochMs)||!pos(s.savedAtEpochMs)||s.savedAtEpochMs<s.sessionStartedEpochMs||
    !Number.isFinite(s.holdoutMapePercent)||s.holdoutMapePercent<0||s.holdoutMapePercent>10||
    !Array.isArray(s.cells)||s.cells.length!==s.rows*s.columns)return null;
 const cells=Array(s.cells.length).fill(null),seen=new Set(),timestamps=new Set();let count=0;
 for(const c of s.cells){
  if(!c||!Number.isInteger(c.row)||!Number.isInteger(c.column)||c.row<0||c.row>=s.rows||c.column<0||c.column>=s.columns)return null;
  const i=c.row*s.columns+c.column;if(seen.has(i))return null;seen.add(i);
  if(c.value===null&&c.sensorTimestampNs===null)continue;
  if(!Number.isFinite(c.value)||c.value<0||c.value>1e9||typeof c.sensorTimestampNs!=="string"||!/^(0|[1-9][0-9]{0,18})$/.test(c.sensorTimestampNs)||BigInt(c.sensorTimestampNs)>9223372036854775807n||timestamps.has(c.sensorTimestampNs))return null;
  timestamps.add(c.sensorTimestampNs);cells[i]=c.value;count++;
 }
 if(count===0||s.measuredCount!==count)return null;
 return {cells,count};
}

export function compareMeasuredSurveys(before,after,attestation){
 const a=parseSurvey(before),b=parseSurvey(after);
 const keys=["rows","columns","basis","unit","setup","firmwareFingerprint","cameraId","actualIso","actualExposureNs"];
 if(!a||!b||before.gridId===after.gridId||after.sessionStartedEpochMs<=before.savedAtEpochMs||
    !keys.every(k=>before[k]===after[k])||!attestation||
    attestation.samePhysicalUnitAndCalibrationConfirmed!==true||attestation.sameGridPositionsAndPlaneConfirmed!==true||
    attestation.sameDiffuserSpectrumAndOrientationConfirmed!==true||typeof attestation.changeDescription!=="string"||
    !attestation.changeDescription.trim()||attestation.changeDescription.length>1000)return null;
 const pairs=[];
 for(let i=0;i<a.cells.length;i++){
  if(a.cells[i]===null||b.cells[i]===null)continue;
  const first=a.cells[i],second=b.cells[i],difference=second-first;
  pairs.push({row:Math.floor(i/before.columns),column:i%before.columns,before:first,after:second,difference,percentChange:first>0?difference/first*100:null});
 }
 if(!pairs.length)return null;
 const summarize=values=>{const mean=values.reduce((x,y)=>x+y,0)/values.length;return {min:Math.min(...values),max:Math.max(...values),mean,uniformity:mean>0?Math.min(...values)/mean:null};};
 const left=summarize(pairs.map(p=>p.before)),right=summarize(pairs.map(p=>p.after)),complete=pairs.length===before.rows*before.columns;
 const rawDelta=right.mean-left.mean;
 const percent=left.mean>0?rawDelta/left.mean*100:null;
 if(pairs.some(p=>p.percentChange!==null&&!Number.isFinite(p.percentChange))||(percent!==null&&!Number.isFinite(percent)))return null;
 return {schema:"thc-light-survey-comparison@1",status:"experimental-paired-measurements-not-certified",basis:before.basis,unit:before.unit,
  gridIds:{before:before.gridId,after:after.gridId},changeDescription:attestation.changeDescription.trim(),totalPositions:before.rows*before.columns,
  pairedCount:pairs.length,complete,pairedMeans:{before:left.mean,after:right.mean,difference:rawDelta,percentChange:percent},
  completeGridStatistics:complete?{before:left,after:right,uniformityChangePercentagePoints:left.uniformity!==null&&right.uniformity!==null?(right.uniformity-left.uniformity)*100:null}:null,
  pairs,interpretation:"Descriptive comparison only; no measurement uncertainty or statistical significance established."};
}
