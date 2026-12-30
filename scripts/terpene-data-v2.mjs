// Offline scientific contract; not a publisher or reviewer authentication system.
import {createHash} from 'node:crypto';
const units={
  "mass-percent": 100,
  "mg/g": 1000,
  "mg/kg": 1000000,
  "ug/g": 1000000,
  "ppm-unspecified": null,
  "relative-area-percent": 100
};
const groups={
  "smith-2022:tot_ocimene": {
    "datasetId": "smith-2022",
    "sourceField": "tot_ocimene",
    "definition": "Study aggregate of ocimene columns, not an individual isomer."
  },
  "smith-2022:tot_nerolidol_ct": {
    "datasetId": "smith-2022",
    "sourceField": "tot_nerolidol_ct",
    "definition": "Study aggregate of nerolidol columns, not an individual isomer."
  }
};
function object(v){return v!==null&&typeof v==="object"&&!Array.isArray(v)}

function textField(v,max=1024){return typeof v==="string"&&v.trim().length>0&&v.length<=max}

function id(v){return typeof v==="string"&&/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/.test(v)}

function https(v){return typeof v==="string"&&v.length<=2048&&/^https:\/\/[a-zA-Z0-9](?:[a-zA-Z0-9.-]*[a-zA-Z0-9])?(?::[0-9]{1,5})?(?:[/?#][^\s\\]*)?$/.test(v)}

function keys(v,allowed){return object(v)&&Object.keys(v).every(k=>allowed.includes(k))}

function number(v){return typeof v==="number"&&Number.isFinite(v)&&v>=0}

export function validateDatasetV2(d){
 const e=[];
 if(!keys(d,["schemaVersion","datasetId","revision","title","sourceKind","sourceUrl","artifact","rights","limitations"]))return ["invalid dataset object"];
 if(d.schemaVersion!==2||!id(d.datasetId)||!id(d.revision)||!textField(d.title))e.push("invalid dataset identity");
 if(!["lab-original","study-preprocessed","study-summary"].includes(d.sourceKind)||!https(d.sourceUrl))e.push("invalid source kind or URL");
 const a=d.artifact;
 if(!keys(a,["path","algorithm","digest"])||!textField(a.path,512)||typeof a.digest!=="string"||!((a.algorithm==="sha256"&&/^[a-f0-9]{64}$/.test(a.digest))||(a.algorithm==="git-blob-sha1"&&/^[a-f0-9]{40}$/.test(a.digest))))e.push("pinned source artifact required");
 const r=d.rights;
 if(!keys(r,["redistribution","licenseId","evidenceUrl"])||!["allowed","restricted","unknown"].includes(r.redistribution)||!(r.licenseId===null||textField(r.licenseId,128))||!(r.evidenceUrl===null||https(r.evidenceUrl))||(r.redistribution==="allowed"&&(!textField(r.licenseId,128)||!https(r.evidenceUrl))))e.push("invalid redistribution evidence");
 if(!Array.isArray(d.limitations)||d.limitations.length>50||!d.limitations.every(v=>textField(v)))e.push("explicit limitations required");
 return e;
}

export function validateSampleV2(s,d,known){
 const e=validateDatasetV2(d).map(x=>"dataset: "+x);
 if(!keys(s,["schemaVersion","sampleId","datasetId","datasetRevision","sourceRowLocator","reportedCultivarLabel","matrix","method","basis","reportingConvention","measurements"]))return [...e,"invalid sample object"];
 if(s.schemaVersion!==2||!id(s.sampleId)||s.datasetId!==d?.datasetId||s.datasetRevision!==d?.revision||!textField(s.sourceRowLocator,512))e.push("sample provenance mismatch");
 if(!(s.reportedCultivarLabel===null||textField(s.reportedCultivarLabel,256)))e.push("reported cultivar label or null required");
 if(!["flower","extract","vapor","headspace","other"].includes(s.matrix))e.push("invalid matrix");
 for(const k of ["method","reportingConvention"]){const v=s[k];if(v!==null&&(!keys(v,["id","reported","sourceLocator"])||!id(v.id)||!textField(v.reported,256)||!textField(v.sourceLocator,512)))e.push("invalid "+k);}
 if(s.basis!==null&&(!keys(s.basis,["id","sourceLocator"])||!["dry-mass","wet-mass","as-received-mass","relative-signal"].includes(s.basis.id)||!textField(s.basis.sourceLocator,512)))e.push("invalid basis");
 if(!Array.isArray(s.measurements)||s.measurements.length<1||s.measurements.length>500)return [...e,"measurement count outside 1–500"];
 const fields=new Set(),targets=new Set();
 for(const [i,m] of s.measurements.entries()){
  const p=`measurement ${i+1}: `;
  if(!keys(m,["sourceField","reportedName","identity","unit","state","value","lod","loq"])){e.push(p+"invalid object");continue}
  if(!textField(m.sourceField,256)||!textField(m.reportedName,256))e.push(p+"source field and reported name required");
  const f=typeof m.sourceField==="string"?m.sourceField.trim().toLowerCase():"";
  if(fields.has(f))e.push(p+"duplicate source field");fields.add(f);
  const v=m.identity;
  if(!keys(v,["kind","id","resolution","evidenceLocator"])||!["compound","combined-analyte","unresolved"].includes(v.kind)||!["resolved","partial","unresolved"].includes(v.resolution))e.push(p+"invalid identity");
  else if(v.kind==="unresolved"){if(v.id!==null||v.resolution!=="unresolved"||v.evidenceLocator!==null)e.push(p+"unresolved cannot assert target")}
  else{
   if(!id(v.id)||!textField(v.evidenceLocator,512))e.push(p+"mapped identity requires evidence");
   if(v.kind==="combined-analyte"){
    const g=Object.hasOwn(groups,v.id)?groups[v.id]:null;
    if(!g||g.datasetId!==s.datasetId||g.sourceField!==m.sourceField||v.resolution!=="partial")e.push(p+"unregistered or incompatible combined analyte");
   }else if(!(known instanceof Map)||!known.has(v.id)||(v.resolution==="resolved"&&known.get(v.id)?.identityStatus!=="verified"))e.push(p+"unverified compound target");
   const t=v.kind+":"+v.id;if(targets.has(t))e.push(p+"duplicate mapped identity");targets.add(t);
  }
  if(!keys(m.unit,["code","reported"])||typeof m.unit.code!=="string"||!Object.hasOwn(units,m.unit.code)||!textField(m.unit.reported,128))e.push(p+"unknown unit");
  const max=Object.hasOwn(units,m.unit?.code)?units[m.unit.code]:null;
  if(["measured","source-reported","estimated","less-than","greater-than"].includes(m.state)){
   if(!number(m.value)||(max!==null&&m.value>max))e.push(p+"invalid numeric value");
  }else if(["below-lod","below-loq","not-detected","not-tested","missing"].includes(m.state)){
   if(m.value!==null)e.push(p+"nonquantified state cannot contain a value");
  }else e.push(p+"unknown result state");
  if(d?.sourceKind==="study-preprocessed"&&m.state==="measured")e.push(p+"preprocessed values must remain source-reported");
  for(const k of ["lod","loq"])if(m[k]!==null&&(!number(m[k])||(max!==null&&m[k]>max)))e.push(p+"invalid "+k);
  if(number(m.lod)&&number(m.loq)&&m.lod>m.loq)e.push(p+"LOD exceeds LOQ");
 }
 return e;
}

export function analyticalComparisonKey(s,m,d,known){
 if(validateSampleV2(s,d,known).length||!s.measurements.includes(m)||!s.method||!s.basis||!s.reportingConvention||d.sourceKind!=="lab-original"||m.identity.kind!=="compound"||m.identity.resolution!=="resolved"||m.state!=="measured"||m.unit.code==="ppm-unspecified"||(m.unit.code==="relative-area-percent")!==(s.basis.id==="relative-signal"))return null;
 return JSON.stringify([d.datasetId,d.revision,s.matrix,s.method.id,s.basis.id,s.reportingConvention.id,m.identity.id,m.unit.code]);
}

export function studyDescriptiveKey(s,m,d,known){
 if(validateSampleV2(s,d,known).length||!s.measurements.includes(m)||d.sourceKind!=="study-preprocessed"||m.state!=="source-reported"||m.unit.code==="ppm-unspecified")return null;
 return JSON.stringify([d.datasetId,d.revision,s.matrix,m.sourceField,m.unit.code]);
}

export function reviewEligibility(s,d,r,known,digest){
 const errors=validateSampleV2(s,d,known);
 if(d?.rights?.redistribution!=="allowed")errors.push("redistribution not established");
 if(!keys(r,["decision","scope","reviewerId","reviewedAt","recordDigest","notes"])||!["approved","rejected"].includes(r.decision)||!["descriptive","analytical"].includes(r.scope)||!id(r.reviewerId)||typeof r.reviewedAt!=="string"||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(r.reviewedAt)||!Number.isFinite(Date.parse(r.reviewedAt))||new Date(r.reviewedAt).toISOString().replace(".000Z","Z")!==r.reviewedAt||!textField(r.notes)||typeof digest!=="string"||!/^[a-f0-9]{64}$/.test(digest)||r.recordDigest!==digest)errors.push("invalid or mismatched review evidence");
 if(r?.decision!=="approved")errors.push("not approved");
 if(r?.scope==="analytical"&&(!Array.isArray(s?.measurements)||!s.measurements.every(m=>analyticalComparisonKey(s,m,d,known)!==null)))errors.push("analytical scope requires documented compatible direct measurements");
 return {eligible:errors.length===0,scope:errors.length?null:r.scope,errors};
}

export function canonicalJson(v){
 if(v===null||typeof v==="string"||typeof v==="boolean"||(typeof v==="number"&&Number.isFinite(v)))return JSON.stringify(v);
 if(Array.isArray(v))return "["+v.map(canonicalJson).join(",")+"]";
 if(object(v))return "{"+Object.keys(v).sort().map(k=>JSON.stringify(k)+":"+canonicalJson(v[k])).join(",")+"}";
 throw Error("Non-JSON value");
}

export function recordDigestV2(sample,dataset){return createHash('sha256').update(canonicalJson({sample,dataset}),'utf8').digest('hex');}
export function evaluateReviewV2(sample,dataset,review,known){let digest=null;try{digest=recordDigestV2(sample,dataset)}catch{}return reviewEligibility(sample,dataset,review,known,digest);}
