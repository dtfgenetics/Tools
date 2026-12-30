import {validateProfile} from '../site/public-route-patch/terpene-atlas/terpene-profile-v1.mjs';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync,mkdtempSync,renameSync,rmSync,existsSync,realpathSync} from 'node:fs';
import {resolve,relative,isAbsolute,dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
const source={
  "repository": "https://github.com/cjsmith015/phytochemical-diversity-cannabis",
  "revision": "e71c838e6bacdb3302c9410c595f09f3aea9984f",
  "path": "data/preproc_lab_data_pub_20220218_nl.csv",
  "gitBlobSha1": "740bc4e9ccdbae6bf6152eba3efb5a95b51ae680",
  "doi": "10.1371/journal.pone.0267498",
  "license": "CC0-1.0",
  "unit": "percent by weight, study-reported",
  "matrix": "commercial cannabis flower",
  "method": null,
  "basis": null
};
const standardSource={...source,path:"data/preproc_lab_data_pub_20220218.csv",gitBlobSha1:"193aa3101edbb47b3e63770ec2c130fb74d5a1c6"};
const columns=["tot_ocimene","camphene","g_terpinene","tot_nerolidol_ct","humulene","caryophyllene","limonene","linalool","myrcene","bisabolol","b_pinene","a_terpinene","terpinolene","a_pinene"];
export function parseStudyCsv(text){
 const rows=[];let row=[],field="",quoted=false,afterQuote=false;
 for(let i=0;i<text.length;i++){let c=text[i];
  if(quoted){if(c==='"'){if(text[i+1]==='"'){field+='"';i++}else{quoted=false;afterQuote=true}}else field+=c;continue}
  if(c==='"'){if(field!==""||afterQuote)throw Error("Invalid CSV quote");quoted=true;continue}
  if(c===','||c==='\n'||c==='\r'){row.push(field);field="";afterQuote=false;if(c!==','){if(c==='\r'&&text[i+1]==='\n')i++;rows.push(row);row=[]}continue}
  if(afterQuote)throw Error("Invalid CSV after quote");field+=c;
 }
 if(quoted)throw Error("Unclosed CSV quote");if(field!==""||row.length||afterQuote){row.push(field);rows.push(row)}return rows;
}
export function auditStudyCsv(csv,studySource=source){
 const [header,...rows]=parseStudyCsv(csv.replace(/^\uFEFF/,""));
 if(!header||new Set(header).size!==header.length||["u_id","strain_slug","product_category","has_terps",...columns].some(k=>!header.includes(k)))throw Error("Unexpected study schema");
 const ix=Object.fromEntries(header.map((k,i)=>[k,i]));
 const counts={rows:0,eligible:0,excluded:0,invalid:0,duplicateIds:0,withCultivarLabel:0,measurements:0,zeroValues:0,missingValues:0,combinedMeasurements:0};
 const seen=new Set(),candidateRows=[],firstRows=new Map(),conflictingIds=new Set();
 for(const row of rows){if(row.length!==header.length)continue;const id=row[ix.u_id];if(!/^\d+$/.test(id))continue;const signature=JSON.stringify(row);if(firstRows.has(id)&&firstRows.get(id)!==signature)conflictingIds.add(id);else if(!firstRows.has(id))firstRows.set(id,signature);}
 counts.conflictingRows=0;counts.conflictingIds=conflictingIds.size;
 for(const row of rows){
  if(row.length===1&&row[0]==="")continue;counts.rows++;
  if(row.length!==header.length){counts.invalid++;continue}
  const id=row[ix.u_id];if(conflictingIds.has(id)){counts.conflictingRows++;continue}
  if(row[ix.has_terps].toUpperCase()!=="TRUE"||row[ix.product_category]!=="FLOWER"){counts.excluded++;continue}
  if(!/^\d+$/.test(id)){counts.invalid++;continue}
  if(seen.has(id)){counts.duplicateIds++;continue}
  const measurements=[];let missing=0,zero=0,combined=0,invalid=false;
  for(const col of columns){const raw=row[ix[col]].trim();if(raw===""){missing++;continue}
   if(!/^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(raw)){invalid=true;break}
   const value=Number(raw);if(!Number.isFinite(value)||value<0||value>100){invalid=true;break}
   const isCombined=col==="tot_ocimene"||col==="tot_nerolidol_ct";
   measurements.push({reportedColumn:col,value,kind:isCombined?"study-combined-analyte":"study-reported-analyte"});if(value===0)zero++;if(isCombined)combined++;
  }
  if(invalid||!measurements.length){counts.invalid++;continue}
  seen.add(id);const label=row[ix.strain_slug].trim();
  counts.eligible++;counts.measurements+=measurements.length;counts.zeroValues+=zero;counts.missingValues+=missing;counts.combinedMeasurements+=combined;if(label)counts.withCultivarLabel++;
  candidateRows.push({sourceRowId:id,reportedCultivarLabel:label||null,laboratory:ix.lab_id===undefined?null:row[ix.lab_id]||null,region:ix.region===undefined?null:row[ix.region]||null,measurements});
 }
 return {status:"review-only",source:studySource,counts,candidateRows,limitations:["Source values are preprocessed study values, not original certificates of analysis.","Exact per-sample laboratory method and measurement basis are not supplied in this anonymous release.","Combined ocimene and nerolidol values are not individual stereoisomer measurements.","Zero values are study-reported zeros and are not evidence of detection or absence.","Cultivar labels are reported commercial names, not verified genetic identities."]};
}
export function buildStudyProfiles(review){
 const labels={tot_ocimene:"combined ocimene",camphene:"camphene",g_terpinene:"gamma-terpinene",tot_nerolidol_ct:"combined cis/trans-nerolidol",humulene:"humulene",caryophyllene:"caryophyllene",limonene:"limonene",linalool:"linalool",myrcene:"myrcene",bisabolol:"bisabolol",b_pinene:"beta-pinene",a_terpinene:"alpha-terpinene",terpinolene:"terpinolene",a_pinene:"alpha-pinene"};
 const seen=new Set();
 return review.candidateRows.map(row=>{
  const sampleId="smith-2022-"+row.sourceRowId;
  if(!/^smith-2022-\d+$/.test(sampleId)||seen.has(sampleId))throw Error("Invalid or duplicate sample ID");
  seen.add(sampleId);
  const profile={sampleId,displayName:row.reportedCultivarLabel||"Study sample "+row.sourceRowId,cultivarName:row.reportedCultivarLabel,source:{...review.source,sourceRowId:row.sourceRowId},matrix:"flower",method:"not reported per sample",unit:"percent-w-w",laboratory:row.laboratory??null,location:row.region??null,measurements:row.measurements.map(m=>{if(!Object.hasOwn(labels,m.reportedColumn))throw Error("Unknown study column");return {reportedName:labels[m.reportedColumn],sourceColumn:m.reportedColumn,value:m.value};}),notes:review.limitations.join(" ")};
  const errors=validateProfile(profile);if(errors.length)throw Error(sampleId+": "+errors.join("; "));
  return profile;
 });
}
export function summarizeStudyProfiles(profiles){
 const groups=new Map(),seen=new Set();
 for(const p of profiles){
  if(validateProfile(p).length||seen.has(p.sampleId))throw Error("Invalid or duplicate profile");
  seen.add(p.sampleId);
  if(!p.cultivarName?.trim())continue;
  const key=p.cultivarName.trim().toLowerCase();
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(p);
 }
 const quantile=(a,q)=>{const pos=(a.length-1)*q,i=Math.floor(pos);return a[i]+(a[Math.min(i+1,a.length-1)]-a[i])*(pos-i);};
 return [...groups].sort(([a],[b])=>a<b?-1:a>b?1:0).map(([cultivar,rows])=>{
  const analytes=new Map(),first=rows[0];
  for(const p of rows){
   if(p.unit!==first.unit||p.matrix!==first.matrix||p.source?.gitBlobSha1!==first.source?.gitBlobSha1||!first.source?.gitBlobSha1)throw Error("Mixed study provenance or units");
   const labels=new Set();
   for(const m of p.measurements){
    if(!columns.includes(m.sourceColumn)||labels.has(m.sourceColumn))throw Error("Invalid study column");
    labels.add(m.sourceColumn);
    if(!analytes.has(m.sourceColumn))analytes.set(m.sourceColumn,{values:[],reported:0});
    const entry=analytes.get(m.sourceColumn);entry.reported++;
    if(typeof m.value==="number"&&!m.qualifier)entry.values.push(m.value);
   }
  }
  const dominant={eligible:0,incomplete:0,allZero:0,tied:0,counts:Object.fromEntries(columns.map(c=>[c,0]))};
  for(const p of rows){
   const values=new Map(p.measurements.filter(m=>typeof m.value==="number"&&!m.qualifier).map(m=>[m.sourceColumn,m.value]));
   if(!columns.every(c=>values.has(c))){dominant.incomplete++;continue;}
   const maximum=Math.max(...columns.map(c=>values.get(c)));
   if(maximum===0){dominant.allZero++;continue;}
   dominant.eligible++;
   const winners=columns.filter(c=>values.get(c)===maximum);
   if(winners.length!==1){dominant.tied++;continue;}
   dominant.counts[winners[0]]++;
  }
  const metadataCounts=field=>{
   const counts=new Map();let unknown=0;
   for(const p of rows){const label=typeof p[field]==="string"?p[field].trim():"";if(!label){unknown++;continue;}counts.set(label,(counts.get(label)||0)+1);}
   return {unknown,groups:[...counts].sort(([a],[b])=>a<b?-1:a>b?1:0).map(([label,count])=>({label,count}))};
  };
  return {cultivar,sampleCount:rows.length,unit:first.unit,sourceBlob:first.source.gitBlobSha1,mode:"descriptive-study-only",dominant,metadata:{region:metadataCounts("location"),laboratory:metadataCounts("laboratory")},analytes:columns.map(column=>{
   const entry=analytes.get(column)||{values:[],reported:0},a=entry.values.sort((x,y)=>x-y);
   return {column,quantified:a.length,reported:entry.reported,missing:rows.length-entry.reported,coverage:a.length/rows.length,median:a.length?quantile(a,.5):null,q1:a.length?quantile(a,.25):null,q3:a.length?quantile(a,.75):null,min:a.length?a[0]:null,max:a.length?a[a.length-1]:null};
  })};
 });
}
export function partitionStudyProfiles(profiles,size=400){
 if(!Number.isSafeInteger(size)||size<1||size>1000)throw Error("Invalid partition size");
 const ordered=[...profiles].sort((a,b)=>a.sampleId<b.sampleId?-1:a.sampleId>b.sampleId?1:0);
 const sampleIndex=Object.create(null),cultivarIndex=Object.create(null),partitions=[];
 for(let i=0;i<ordered.length;i+=size){
  const chunk=ordered.slice(i,i+size),id="p-"+String(partitions.length).padStart(4,"0");
  for(const profile of chunk){
   if(validateProfile(profile).length||Object.hasOwn(sampleIndex,profile.sampleId))throw Error("Invalid or duplicate profile");
   sampleIndex[profile.sampleId]=id;
   if(profile.cultivarName){const key=profile.cultivarName.trim().toLowerCase();if(key)(cultivarIndex[key]??=[]).push(profile.sampleId);}
  }
  const content=JSON.stringify({schemaVersion:1,partitionId:id,profiles:chunk})+"\n";
  partitions.push({id,count:chunk.length,sha256:createHash("sha256").update(content).digest("hex"),content});
 }
 return {schemaVersion:1,totalProfiles:ordered.length,sampleIndex,cultivarIndex,partitions};
}
export function writeStudyBundle(bundle,output,studySource,summaries=null){
 const target=resolve(output),parent=realpathSync(dirname(target)),publicRoot=realpathSync(fileURLToPath(new URL('../site/',import.meta.url)));
 const rel=relative(publicRoot,join(parent,target.split(/[\\/]/).pop()));
 if(rel===""||(!rel.startsWith(".."+(process.platform==="win32"?"\\":"/"))&&rel!==".."&&!isAbsolute(rel)))throw Error("Review bundle must not be inside public site");
 if(existsSync(target))throw Error("Output already exists");
 const staging=mkdtempSync(join(parent,".smith-review-"));
 try{
  const partitions=bundle.partitions.map(({content,...meta})=>{
   if(!/^p-\d{4,}$/.test(meta.id)||createHash("sha256").update(content).digest("hex")!==meta.sha256)throw Error("Invalid partition integrity");
   writeFileSync(join(staging,meta.id+".json"),content,{flag:"wx"});
   return meta;
  });
  const manifest={schemaVersion:bundle.schemaVersion,status:"review-only",source:studySource,totalProfiles:bundle.totalProfiles,sampleIndex:bundle.sampleIndex,cultivarIndex:bundle.cultivarIndex,partitions};
  if(summaries!==null){
   const content=JSON.stringify({schemaVersion:1,mode:"descriptive-study-only",cultivars:summaries})+"\n";
   writeFileSync(join(staging,"cultivar-statistics.json"),content,{flag:"wx"});
   manifest.statistics={path:"cultivar-statistics.json",sha256:createHash("sha256").update(content).digest("hex"),count:summaries.length};
  }
  writeFileSync(join(staging,"manifest.json"),JSON.stringify(manifest)+"\n",{flag:"wx"});
  if(existsSync(target))throw Error("Output already exists");
  renameSync(staging,target);
 }finally{rmSync(staging,{recursive:true,force:true});}
}
export function verifyStudyBlob(buffer,studySource=source){return createHash('sha1').update('blob '+buffer.length+'\0').update(buffer).digest('hex')===studySource.gitBlobSha1;}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [input,output,mode]=process.argv.slice(2);if(mode&&mode!=='--bundle')throw Error('Unknown output mode');if(!input||!output)throw Error('Usage: node scripts/terpene-smith-review.mjs INPUT.csv OUTPUT.json');
 const bytes=readFileSync(input);const studySource=[source,standardSource].find(candidate=>verifyStudyBlob(bytes,candidate));if(bytes.length>100*1024*1024||!studySource)throw Error('Pinned source file failed verification');
 const publicRoot=resolve(fileURLToPath(new URL('../site/',import.meta.url))),out=resolve(output),rel=relative(publicRoot,out);
 if(rel===''||(!rel.startsWith('..')&&!isAbsolute(rel)))throw Error('Review output must not be inside public site');
 const result=auditStudyCsv(bytes.toString('utf8'),studySource);if(mode==='--bundle'){const profiles=buildStudyProfiles(result);writeStudyBundle(partitionStudyProfiles(profiles),out,studySource,summarizeStudyProfiles(profiles));}else writeFileSync(out,JSON.stringify(result,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify(result.counts));
}
