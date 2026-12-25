export const VERSION='1.0.2';
const classes=['measured','supported','illustrative'];
const nonempty=v=>typeof v==='string'&&v.trim().length>0;
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const placeholder=v=>/^fixture(?:[-_:]|$)|placeholder|to[_ -]be[_ -]supplied|^(?:todo|tbd|tba|unknown|none|null|n\/a)(?:$|[-_: ])/i.test(v.trim());
export function validateScientificEvidence(record,options={}){
 const errors=[],warnings=[];
 const fail=(code,message)=>errors.push({code,message});
 const report=()=>({ok:!errors.length,errors,warnings,version:VERSION});
 if(!object(record)){fail('INVALID_RECORD','record must be an object');return report();}
 const mode=options.mode??'structural';
 if(!['any','structural','fixture','production'].includes(mode)){fail('INVALID_MODE','invalid validation mode');return report();}
 if(mode==='production'&&record._fixture===true)fail('FIXTURE_IN_PRODUCTION','fixture evidence prohibited');
 if(mode==='fixture'&&record._fixture!==true)fail('NON_FIXTURE_IN_FIXTURE_MODE','fixture marker required');
 if(!nonempty(record.id))fail('MISSING_ID','id required');
 else if(!/^[A-Za-z0-9][A-Za-z0-9._:-]*$/.test(record.id))fail('INVALID_ID','invalid id');
 if(!nonempty(record.claim))fail('MISSING_CLAIM','claim required');
 const c=record.evidenceClass;
 if(!classes.includes(c)||!(options.allowedEvidenceClasses??classes).includes(c))fail('INVALID_EVIDENCE_CLASS','invalid evidence class');
 const sources=[record.source,record.citation].filter(nonempty);
 if(c==='measured'&&!sources.length)fail('MEASURED_REQUIRES_SOURCE','provenance required');
 if(c==='supported'&&!nonempty(record.source)&&!nonempty(record.basis))fail('SUPPORTED_REQUIRES_BASIS','source or basis required');
 if(c==='illustrative'&&!(Array.isArray(record.limitations)&&record.limitations.some(nonempty))&&!nonempty(record.approximationNote))fail('ILLUSTRATIVE_REQUIRES_LIMITATIONS','limitations required');
 if(mode==='production'&&c!=='illustrative'&&!sources.some(s=>!placeholder(s)))fail('UNVERIFIED_PROVENANCE','non-placeholder provenance required');
 if(mode==='production'&&(/^fixture[-:]/i.test(record.id??'')||sources.some(placeholder)))fail('FIXTURE_IN_PRODUCTION','fixture evidence prohibited');
 if(record.dimensions!=null){
 if(!Array.isArray(record.dimensions))fail('INVALID_DIMENSIONS','array required');
 else for(const d of record.dimensions){
 if(!object(d)){fail('INVALID_DIMENSION','object required');continue;}
 if(!nonempty(d.name))fail('MISSING_DIMENSION_NAME','name required');
 if(d.value!=null&&!Number.isFinite(d.value))fail('INVALID_DIMENSION_VALUE','finite value required');
 if(d.value!=null&&!nonempty(d.unit))fail('MISSING_DIMENSION_UNIT','unit required');
 if(!classes.includes(d.basis)||!(options.allowedBasisValues??classes).includes(d.basis))fail('INVALID_DIMENSION_BASIS','invalid basis');
 if(c==='illustrative'&&d.basis==='measured')fail('ILLUSTRATIVE_MEASURED_DIMENSION','measured basis prohibited');
 if(/^(length|width|height|diameter|radius|thickness)$/i.test(d.name??'')&&d.value!=null){
 if(!['nm','um','mm','cm','m'].includes(d.unit))fail('INVALID_LENGTH_UNIT','invalid length unit');
 if(d.value<0)fail('NEGATIVE_LENGTH','negative length');
 }
 }}
 if(record.confidence!=null&&!['low','medium','high'].includes(record.confidence))fail('INVALID_CONFIDENCE','invalid confidence');
 return report();
}
export function validateScientificEvidenceList(records,options={}){
 const errors=[],warnings=[],reports=[],ids=new Set();
 if(!Array.isArray(records))return {ok:false,errors:[{code:'INVALID_INPUT',message:'array required'}],warnings,reports,version:VERSION};
 for(let index=0;index<records.length;index++){
 const record=records[index],id=record?.id??null,r=validateScientificEvidence(record,options);
 reports.push({index,id,...r});errors.push(...r.errors.map(e=>({index,id,...e})));warnings.push(...r.warnings.map(e=>({index,id,...e})));
 if(typeof id==='string'){if(ids.has(id))errors.push({index,id,code:'DUPLICATE_ID',message:'duplicate id'});ids.add(id);}
 }
 return {ok:!errors.length,errors,warnings,reports,version:VERSION};
}

export function validateAnatomicalReferenceSet(records,options={}){
 const errors=[],warnings=[],names=new Set();
 const mode=options.mode??'any';
 const fail=(code,message,semanticName)=>errors.push({code,message,semanticName});
 const report=()=>({ok:!errors.length,errors,warnings,version:VERSION});
 if(!['any','structural','fixture','production'].includes(mode)){fail('INVALID_MODE','invalid validation mode');return report();}
 if(!Array.isArray(records)){fail('INVALID_INPUT','array required');return report();}
 for(const r of records){
 if(!object(r)){fail('INVALID_RECORD','object required');continue;}
 const n=r.semanticName;
 if(!nonempty(n)||!/^[a-z][a-z0-9_]*$/.test(n))fail('INVALID_SEMANTIC_NAME','invalid semantic name',n);
 if(names.has(n))fail('DUPLICATE_SEMANTIC_NAME','duplicate semantic name',n);
 names.add(n);
 if(mode==='production'&&(r._fixture===true||r.licensingStatus==='fixture'))fail('FIXTURE_IN_PRODUCTION','fixture prohibited',n);
 if(mode==='fixture'&&r._fixture!==true)fail('NON_FIXTURE_IN_FIXTURE_MODE','fixture marker required',n);
 if(!nonempty(r.licensing?.license))fail('MISSING_LICENSE','license required',n);
 else if(placeholder(r.licensing.license)&&(mode==='production'||(r._fixture!==true&&!options.allowPlaceholderLicense)))fail('PLACEHOLDER_LICENSE','concrete license required',n);
 if(mode==='production'&&r.licensingStatus==='pending')fail('UNRESOLVED_LICENSING','license pending',n);
 if(!Array.isArray(r.limitations)||!r.limitations.length||!Array.from(r.limitations).every(nonempty))fail('MISSING_LIMITATIONS','limitations required',n);
 if(!Array.isArray(r.evidence)||!r.evidence.length)fail('MISSING_EVIDENCE','evidence required',n);
 else for(const [i,e] of r.evidence.entries()){
 if(!object(e)){fail('INVALID_RECORD','invalid evidence',n);continue;}
 const result=validateScientificEvidence({...e,id:'anatomy:'+n+':'+i,claim:e.basis,limitations:r.limitations,_fixture:r._fixture},{...options,mode});
 errors.push(...result.errors.map(error=>({...error,semanticName:n,evidenceIndex:i})));
 }
 }
 for(const r of records){
 if(!object(r))continue;
 if(r.relationships==null)continue;
 if(!Array.isArray(r.relationships)){fail('INVALID_RELATIONSHIP','array required',r.semanticName);continue;}
 for(const rel of r.relationships){
 if(!object(rel)||!nonempty(rel.target)||!['parent','child','attached_to','contains','contained_by','adjacent_to'].includes(rel.type)){fail('INVALID_RELATIONSHIP','invalid relationship',r.semanticName);continue;}
 if(rel.external!==true&&!names.has(rel.target))fail('UNRESOLVED_RELATIONSHIP','unknown target '+rel.target,r.semanticName);
 }
 }
 return report();
}
