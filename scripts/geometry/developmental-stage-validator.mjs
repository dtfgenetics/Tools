export const VERSION='1.0.2';
const name=/^[a-z][a-z0-9_-]*$/;
const semantic=/^[a-z][a-z0-9_]*$/;
const classes=['measured','supported','illustrative'];
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
export function validateStageRecord(stage,options={}){
 const errors=[],warnings=[],fail=(code,message)=>errors.push({code,message});
 const report=()=>({ok:!errors.length,errors,warnings,version:VERSION});
 if(!obj(stage)){fail('INVALID_RECORD','object required');return report();}
 if(typeof stage.stageName!=='string'||!stage.stageName)fail('MISSING_STAGE_NAME','name required');
 else if(!name.test(stage.stageName))fail('INVALID_STAGE_NAME','invalid name');
 if(!Number.isSafeInteger(stage.order)||stage.order<0)fail('INVALID_ORDER','nonnegative integer required');
 if(stage.ageRange!=null){
 const a=stage.ageRange;
 if(!obj(a)||!Number.isFinite(a.minDays)||!Number.isFinite(a.maxDays)||a.minDays<0)fail('INVALID_AGE_RANGE','nonnegative finite ages required');
 else if(a.minDays>=a.maxDays)fail('AGE_RANGE_NOT_ASCENDING','ascending ages required');
 }
 const known=options.knownStructures==null?null:new Set(options.knownStructures),seen=new Map();
 if(!Array.isArray(stage.structures))fail('MISSING_STRUCTURES','array required');
 else {
 if(!stage.structures.length)warnings.push({code:'NO_STRUCTURES',message:'no structures'});
 for(const s of stage.structures){
 if(!obj(s)){fail('INVALID_STRUCTURE','object required');continue;}
 if(typeof s.semanticName!=='string'||!semantic.test(s.semanticName))fail('MISSING_STRUCTURE_NAME','valid semantic name required');
 else {if(known&&!known.has(s.semanticName))fail('UNKNOWN_STRUCTURE',s.semanticName);if(seen.has(s.semanticName)){fail('DUPLICATE_STRUCTURE',s.semanticName);if(seen.get(s.semanticName)!==s.presence)fail('CONTRADICTORY_PRESENCE',s.semanticName);}else seen.set(s.semanticName,s.presence);}
 if(!['present','absent','emerging'].includes(s.presence))fail('INVALID_PRESENCE','invalid presence');
 if(!classes.includes(s.evidenceClass)||!(options.allowedEvidenceClasses??classes).includes(s.evidenceClass))fail('INVALID_EVIDENCE_CLASS','invalid evidence class');
 }}
 if(stage.transitions!=null){
 if(!Array.isArray(stage.transitions))fail('INVALID_TRANSITIONS','array required');
 else {const targets=new Set();for(const t of stage.transitions){if(typeof t!=='string'||!name.test(t))fail('INVALID_TRANSITION','invalid target');else {if(t===stage.stageName)fail('SELF_TRANSITION',t);if(targets.has(t))fail('DUPLICATE_TRANSITION',t);targets.add(t);}}}
 }
 return report();
}
export function validateDevelopmentalStages(stages,options={}){
 const errors=[],warnings=[],stageReports=[],names=new Map(),orders=new Set();
 const fail=(code,message,stage)=>errors.push({code,message,stage});
 const report=()=>({ok:!errors.length,errors,warnings,stageReports,version:VERSION});
 if(!Array.isArray(stages)||!stages.length){fail('EMPTY_STAGES','nonempty array required');return report();}
 for(let index=0;index<stages.length;index++){
 const s=stages[index],stageName=s?.stageName??null,r=validateStageRecord(s,options);
 stageReports.push({index,stageName,...r});errors.push(...r.errors.map(e=>({stage:stageName??index,...e})));warnings.push(...r.warnings.map(e=>({stage:stageName??index,...e})));
 if(typeof stageName==='string'){if(names.has(stageName))fail('DUPLICATE_STAGE_NAME',stageName,stageName);names.set(stageName,s);}
 if(Number.isSafeInteger(s?.order)&&s.order>=0){if(orders.has(s.order))fail('DUPLICATE_ORDER',String(s.order),stageName);orders.add(s.order);}
 }
 const sorted=[...orders].sort((a,b)=>a-b);
 if(sorted.length&&![0,1].includes(sorted[0]))fail('ORDER_START_INVALID','start at zero or one');
 for(let i=1;i<sorted.length;i++)if(sorted[i]!==sorted[i-1]+1)fail('ORDER_NOT_CONTIGUOUS','gap in stage order');
 const ages=stages.filter(s=>Number.isSafeInteger(s?.order)&&Number.isFinite(s?.ageRange?.minDays)&&Number.isFinite(s?.ageRange?.maxDays)&&s.ageRange.minDays>=0&&s.ageRange.maxDays>s.ageRange.minDays).sort((a,b)=>a.order-b.order);
 let max=-Infinity;
 for(const s of ages){if(s.ageRange.minDays<max){const issue={stage:s.stageName,code:'OVERLAPPING_AGE_RANGES',message:'age windows overlap or are out of order'};(options.allowAgeOverlap?warnings:errors).push(issue);}max=Math.max(max,s.ageRange.maxDays);}
 for(const s of stages)if(Array.isArray(s?.transitions))for(const t of s.transitions){
 if(typeof t!=='string')continue;
 if(!names.has(t))fail('UNKNOWN_TRANSITION_TARGET',t,s.stageName);
 else if(names.get(t).order<=s.order){fail(t===s.stageName?'SELF_TRANSITION':'BACKWARD_TRANSITION',t,s.stageName);if(options.forwardOnly===true)fail('NON_FORWARD_TRANSITION',t,s.stageName);}
 }
 return report();
}
