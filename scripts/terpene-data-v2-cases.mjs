import {validateDatasetV2,validateSampleV2,analyticalComparisonKey,studyDescriptiveKey,reviewEligibility,canonicalJson,recordDigestV2,evaluateReviewV2} from './terpene-data-v2.mjs';
function cases(api){
 const {validateDatasetV2:vd,validateSampleV2:vs,analyticalComparisonKey:ak,studyDescriptiveKey:sk,reviewEligibility:re,canonicalJson:cj}=api;
 const d={schemaVersion:2,datasetId:"smith-2022",revision:"test-rev",title:"Fixture study",sourceKind:"study-preprocessed",sourceUrl:"https://example.org/study",artifact:{path:"data.csv",algorithm:"sha256",digest:"a".repeat(64)},rights:{redistribution:"allowed",licenseId:"CC0-1.0",evidenceUrl:"https://example.org/license"},limitations:["Method and basis unknown."]};
 const known=new Map([["d-limonene",{identityStatus:"verified"}],["limonene-parent",{identityStatus:"partially-resolved"}]]);
 const m={sourceField:"limonene",reportedName:"limonene",identity:{kind:"unresolved",id:null,resolution:"unresolved",evidenceLocator:null},unit:{code:"mass-percent",reported:"% by weight"},state:"source-reported",value:0,lod:null,loq:null};
 const s={schemaVersion:2,sampleId:"sample-1",datasetId:d.datasetId,datasetRevision:d.revision,sourceRowLocator:"row:1",reportedCultivarLabel:"test",matrix:"flower",method:null,basis:null,reportingConvention:null,measurements:[m]};
 const digest="b".repeat(64),r={decision:"approved",scope:"descriptive",reviewerId:"reviewer-1",reviewedAt:"2026-12-14T00:00:00Z",recordDigest:digest,notes:"Fixture only."};
 const group={...m,sourceField:"tot_ocimene",identity:{kind:"combined-analyte",id:"smith-2022:tot_ocimene",resolution:"partial",evidenceLocator:"notebook:group"}};
 const lab={...d,sourceKind:"lab-original"},lm={...m,state:"measured",identity:{kind:"compound",id:"d-limonene",resolution:"resolved",evidenceLocator:"coa:enantiomer"}},ls={...s,method:{id:"gc-ms-v1",reported:"GC-MS",sourceLocator:"method:1"},basis:{id:"dry-mass",sourceLocator:"method:2"},reportingConvention:{id:"calibrated-v1",reported:"calibrated",sourceLocator:"method:3"},measurements:[lm]};
 const rm=x=>({...s,measurements:[{...m,...x}]});
 return [
 ["valid dataset",()=>vd(d).length===0],
 ["bad hash",()=>vd({...d,artifact:{...d.artifact,digest:"bad"}}).length>0],
 ["unsafe source",()=>vd({...d,sourceUrl:"javascript:alert(1)"}).length>0],
 ["URL credentials rejected",()=>vd({...d,sourceUrl:"https://a:b@example.org"}).length>0],
 ["unknown license blocked",()=>!re(s,{...d,rights:{redistribution:"unknown",licenseId:null,evidenceUrl:null}},r,known,digest).eligible],
 ["unknown method basis explicit",()=>vs(s,d,known).length===0],
 ["reported zero preserved",()=>vs(s,d,known).length===0&&m.value===0],
 ["missing is null",()=>vs(rm({state:"missing",value:null}),d,known).length===0],
 ["missing cannot be zero",()=>vs(rm({state:"missing",value:0}),d,known).length>0],
 ["censored cannot have value",()=>vs(rm({state:"below-loq",value:0}),d,known).length>0],
 ["negative invalid",()=>vs(rm({value:-1}),d,known).length>0],
 ["numeric string invalid",()=>vs(rm({value:"0.2"}),d,known).length>0],
 ["mass percentage bounded",()=>vs(rm({value:101}),d,known).length>0],
 ["unknown unit invalid",()=>vs(rm({unit:{code:"unknown",reported:"?"}}),d,known).length>0],
 ["LOD cannot exceed LOQ",()=>vs(rm({lod:2,loq:1}),d,known).length>0],
 ["unresolved cannot assert target",()=>vs(rm({identity:{...m.identity,id:"d-limonene"}}),d,known).length>0],
 ["combined group accepted",()=>vs({...s,measurements:[group]},d,known).length===0],
 ["wrong group field rejected",()=>vs({...s,measurements:[{...group,sourceField:"limonene"}]},d,known).length>0],
 ["group cannot resolve isomer",()=>vs({...s,measurements:[{...group,identity:{...group.identity,resolution:"resolved"}}]},d,known).length>0],
 ["unknown compound blocked",()=>vs(rm({identity:{kind:"compound",id:"unknown",resolution:"resolved",evidenceLocator:"x"}}),d,known).length>0],
 ["partial identity not resolved",()=>vs(rm({identity:{kind:"compound",id:"limonene-parent",resolution:"resolved",evidenceLocator:"x"}}),d,known).length>0],
 ["duplicate field blocked",()=>vs({...s,measurements:[m,m]},d,known).length>0],
 ["duplicate identity blocked",()=>vs({...ls,measurements:[lm,{...lm,sourceField:"other"}]},lab,known).length>0],
 ["revision mismatch blocked",()=>vs({...s,datasetRevision:"different"},d,known).length>0],
 ["preprocessed not direct measured",()=>vs(rm({state:"measured"}),d,known).length>0],
 ["study not analytical",()=>ak(s,m,d,known)===null],
 ["study descriptive key",()=>sk(s,m,d,known)!==null],
 ["study group distinct",()=>sk(s,m,d,known)!==sk({...s,measurements:[group]},group,d,known)],
 ["complete direct measurement",()=>ak(ls,lm,lab,known)!==null],
 ["missing method blocked",()=>ak({...ls,method:null},lm,lab,known)===null],
 ["missing basis blocked",()=>ak({...ls,basis:null},lm,lab,known)===null],
 ["missing convention blocked",()=>ak({...ls,reportingConvention:null},lm,lab,known)===null],
 ["revisions never pooled",()=>ak(ls,lm,lab,known)!==ak({...ls,datasetRevision:"other"},lm,{...lab,revision:"other"},known)],
 ["review eligible structurally",()=>re(s,d,r,known,digest).eligible],
 ["missing review blocked",()=>!re(s,d,null,known,digest).eligible],
 ["changed digest blocks",()=>!re(s,d,r,known,"c".repeat(64)).eligible],
 ["study analytical review blocked",()=>!re(s,d,{...r,scope:"analytical"},known,digest).eligible],
 ["rejected decision blocked",()=>!re(s,d,{...r,decision:"rejected"},known,digest).eligible],
 ["impossible date rejected",()=>!re(s,d,{...r,reviewedAt:"2026-02-31T00:00:00Z"},known,digest).eligible],
 ["canonical key ordering",()=>cj({b:2,a:1})===cj({a:1,b:2})],
 ["malformed input rejected",()=>vs(null,null,known).length>0]
 ];
}
export function runTerpeneV2Cases(){const tests=cases({validateDatasetV2,validateSampleV2,analyticalComparisonKey,studyDescriptiveKey,reviewEligibility,canonicalJson});tests.push(['sha256 stable and content-sensitive',()=>recordDigestV2({b:2,a:1},{id:1})===recordDigestV2({a:1,b:2},{id:1})&&recordDigestV2({a:1},{id:1})!==recordDigestV2({a:2},{id:1})]);tests.push(['review evaluator fails closed',()=>!evaluateReviewV2(null,null,null,new Map()).eligible]);return tests.map(([name,check])=>{try{return {name,pass:check()===true}}catch(e){return {name,pass:false,error:String(e)}}});}
