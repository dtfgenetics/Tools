export function buildAngularProfile(input){
 const label=x=>typeof x==="string"&&x.trim().length>0&&x.length<=200;
 const positive=x=>Number.isFinite(x)&&x>0;
 const keys=["physicalUnitId","cameraId","firmwareFingerprint","diffuserId","spectrumId","geometryId","referenceInstrument","referenceCalibrationId"];
 if(!input||input.schema!=="thc-light-angular-characterization@1"||!keys.every(k=>label(input[k]))||
    !Number.isFinite(input.azimuthDeg)||input.azimuthDeg<0||input.azimuthDeg>=360||
    input.collimatedStableSourceConfirmed!==true||!Array.isArray(input.points)||input.points.length<3||input.points.length>30)return null;
 const points=[],ids=new Set();
 for(const p of input.points){
  if(!p||!Number.isFinite(p.angleDeg)||p.angleDeg<0||p.angleDeg>75||
     (points.length===0?p.angleDeg!==0:p.angleDeg<=points.at(-1).angleDeg)||
     !Array.isArray(p.replicates)||p.replicates.length<3||p.replicates.length>30)return null;
  const values=[];
  for(const r of p.replicates){
   if(!r||!label(r.captureId)||ids.has(r.captureId)||!positive(r.signal)||!positive(r.normalReference))return null;
   ids.add(r.captureId);values.push(r.signal/r.normalReference);
  }
  const mean=values.reduce((a,b)=>a+b/values.length,0);
  if(!positive(mean))return null;
  const cv=Math.sqrt(values.reduce((a,v)=>a+((v-mean)/mean)**2,0)/(values.length-1));
  if(!Number.isFinite(cv)||cv>0.03)return null;
  points.push({angleDeg:p.angleDeg,mean,repeatabilityCv:cv});
 }
 const normal=points[0].mean;
 const curve=points.map(p=>{
  const relativeResponse=p.mean/normal,ideal=Math.cos(p.angleDeg*Math.PI/180);
  return {angleDeg:p.angleDeg,relativeResponse,cosineErrorPercent:(relativeResponse/ideal-1)*100,correctionFactor:ideal/relativeResponse,repeatabilityCv:p.repeatabilityCv};
 });
 if(curve.some(p=>!positive(p.correctionFactor)||p.correctionFactor<0.5||p.correctionFactor>2))return null;
 return {schema:"thc-light-angular-profile@1",status:"laboratory-only-not-validated",context:Object.fromEntries(keys.map(k=>[k,input[k]])),azimuthDeg:input.azimuthDeg,curve};
}

export function correctDirectionalEstimate(characterization,reading){
 const p=buildAngularProfile(characterization);
 if(!p||!reading||reading.directionalSourceConfirmed!==true||reading.onAxisCalibrationSameDiffuser!==true||reading.alreadyAngularCorrected!==false||
    reading.status!=="experimental-reference-estimate-not-certified"||!Number.isFinite(reading.value)||reading.value<0||
    !reading.context||!Object.keys(p.context).every(k=>p.context[k]===reading.context[k])||
    reading.azimuthDeg!==p.azimuthDeg||!Number.isFinite(reading.angleDeg)||reading.angleDeg<0||reading.angleDeg>p.curve.at(-1).angleDeg)return null;
 // Interpolate measured normalized response, then calculate ideal cosine at actual angle.
 let response=p.curve[0].relativeResponse;
 for(let i=1;i<p.curve.length;i++){const a=p.curve[i-1],b=p.curve[i];if(reading.angleDeg<=b.angleDeg){response=a.relativeResponse+(b.relativeResponse-a.relativeResponse)*(reading.angleDeg-a.angleDeg)/(b.angleDeg-a.angleDeg);break;}}
 const factor=Math.cos(reading.angleDeg*Math.PI/180)/response,value=reading.value*factor;
 if(!Number.isFinite(value)||!Number.isFinite(factor)||factor<0.5||factor>2)return null;
 return {value,factor,status:"directional-laboratory-estimate-not-certified",alreadyAngularCorrected:true};
}

export function uncertaintyBudget(input){
 const required=["reference","repeatability","fit","spectralMismatch","angularResponse","drift"];
 if(!input||input.schema!=="thc-light-uncertainty-budget@1"||!Number.isFinite(input.value)||input.value<0||
    input.independenceJustified!==true||typeof input.independenceEvidence!=="string"||!input.independenceEvidence.trim()||
    !Number.isFinite(input.coverageFactor)||input.coverageFactor<1||input.coverageFactor>3||
    !Array.isArray(input.components)||input.components.length!==required.length)return null;
 const seen=new Set(),standard=[];
 for(const c of input.components){
  if(!c||!required.includes(c.kind)||seen.has(c.kind)||typeof c.evidence!=="string"||!c.evidence.trim()||
     !Number.isFinite(c.standardRelativeUncertainty)||c.standardRelativeUncertainty<=0||c.standardRelativeUncertainty>1)return null;
  seen.add(c.kind);standard.push(c.standardRelativeUncertainty);
 }
 const combined=Math.hypot(...standard),expanded=combined*input.coverageFactor,absolute=input.value*expanded;
 if(!Number.isFinite(absolute))return null;
 return {status:"conditional-budget-not-certified",combinedStandardRelative:combined,expandedRelative:expanded,expandedAbsolute:absolute,coverageFactor:input.coverageFactor,coverageProbability:null};
}
