import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validateScientificEvidence as evidence,validateScientificEvidenceList as list,validateAnatomicalReferenceSet as anatomy} from './geometry/scientific-evidence-validator.mjs';
import {validateStageRecord as stage,validateDevelopmentalStages as stages} from './geometry/developmental-stage-validator.mjs';
const measured=()=>({id:'claim-001',claim:'Synthetic observation',evidenceClass:'measured',source:'session-observation-log',dimensions:[{name:'length',value:12.5,unit:'um',basis:'measured'}]});
const supported=()=>({id:'claim-002',claim:'Synthetic reference',evidenceClass:'supported',source:'reference-asset',basis:'representation'});
const illustrative=()=>({id:'claim-003',claim:'Approximation',evidenceClass:'illustrative',limitations:['Not measured']});
for(const [label,make] of [['measured',measured],['supported',supported],['illustrative',illustrative]])test(label+' structural record',()=>assert.equal(evidence(make()).ok,true));
for(const [label,make,patch,code] of [
 ['missing source',measured,{source:null},'MEASURED_REQUIRES_SOURCE'],
 ['missing basis',supported,{source:null,basis:null},'SUPPORTED_REQUIRES_BASIS'],
 ['missing limitations',illustrative,{limitations:[]},'ILLUSTRATIVE_REQUIRES_LIMITATIONS'],
 ['unknown class',measured,{evidenceClass:'canonical'},'INVALID_EVIDENCE_CLASS'],
 ['confidence',measured,{confidence:'very-high'},'INVALID_CONFIDENCE'],
 ['invalid value',measured,{dimensions:[{name:'length',value:'twelve',basis:'measured'}]},'INVALID_DIMENSION_VALUE'],
 ['missing unit',measured,{dimensions:[{name:'length',value:12,basis:'measured'}]},'MISSING_DIMENSION_UNIT'],
 ['illustrative measured',illustrative,{dimensions:measured().dimensions},'ILLUSTRATIVE_MEASURED_DIMENSION']
])test(label,()=>assert.ok(evidence({...make(),...patch}).errors.some(e=>e.code===code)));
test('duplicate evidence IDs',()=>assert.ok(list([measured(),measured()]).errors.some(e=>e.code==='DUPLICATE_ID')));
test('invalid evidence lists',()=>{assert.equal(list('no').ok,false);assert.equal(list(new Array(2)).ok,false);});
test('fixture isolation',()=>{const r={...supported(),_fixture:true,source:'fixture-only-no-external-citation'};assert.equal(evidence(r,{mode:'fixture'}).ok,true);assert.equal(evidence(r,{mode:'production'}).ok,false);});
test('invalid measurements',()=>{for(const value of [NaN,Infinity,-1])assert.equal(evidence({...measured(),dimensions:[{...measured().dimensions[0],value}]}).ok,false);});
const makeStage=(stageName,order,extra={})=>({stageName,order,ageRange:{minDays:order*10,maxDays:order*10+10},structures:[{semanticName:'stem',presence:'present',evidenceClass:'supported'}],...extra});
test('valid developmental sequence',()=>assert.equal(stages([makeStage('seedling',0,{transitions:['vegetative']}),makeStage('vegetative',1)],{knownStructures:['stem']}).ok,true));
for(const [label,patch,code] of [
 ['missing name',{stageName:''},'MISSING_STAGE_NAME'],['invalid name',{stageName:'Seedling Stage'},'INVALID_STAGE_NAME'],['negative order',{order:-1},'INVALID_ORDER'],['reversed ages',{ageRange:{minDays:20,maxDays:10}},'AGE_RANGE_NOT_ASCENDING'],['negative ages',{ageRange:{minDays:-1,maxDays:10}},'INVALID_AGE_RANGE'],['self transition',{transitions:['seedling']},'SELF_TRANSITION'],['duplicate structures',{structures:[...makeStage('seedling',0).structures,...makeStage('seedling',0).structures]},'DUPLICATE_STRUCTURE']
])test(label,()=>assert.ok(stage(makeStage('seedling',0,patch)).errors.some(e=>e.code===code)));
test('unknown structure',()=>assert.equal(stage(makeStage('seedling',0),{knownStructures:['root']}).ok,false));
test('invalid stage sequences',()=>{for(const input of [[],new Array(2),[makeStage('a',0),makeStage('a',1)],[makeStage('a',0),makeStage('b',2)],[makeStage('a',0),makeStage('b',0)],[makeStage('a',0,{transitions:['missing']})]])assert.equal(stages(input).ok,false);});
test('age overlap policy',()=>{const input=[makeStage('a',0,{ageRange:{minDays:0,maxDays:15}}),makeStage('b',1)];assert.equal(stages(input).ok,false);assert.equal(stages(input,{allowAgeOverlap:true}).ok,true);});
test('forward transition policy',()=>assert.equal(stages([makeStage('a',0),makeStage('b',1,{transitions:['a']})],{forwardOnly:true}).ok,false));

import {readFileSync} from 'node:fs';
const fixtureData=JSON.parse(readFileSync(new URL('./geometry/anatomical-reference-fixtures.json',import.meta.url),'utf8'));
test('all sixteen anatomical fixtures carry valid fixture evidence',()=>{
 assert.equal(fixtureData.records.length,16);
 const records=fixtureData.records.flatMap(f=>f.evidence.map((e,i)=>({...e,_fixture:f._fixture,id:'fixture-'+f.semanticName+'-'+i,claim:f.description,limitations:f.limitations})));
 assert.equal(list(records,{mode:'fixture'}).ok,true);
 assert.equal(list(records,{mode:'production'}).ok,false);
});
test('anatomical fixture names and limitations',()=>{
 const names=new Set();
 for(const f of fixtureData.records){assert.match(f.semanticName,/^[a-z][a-z0-9_]*$/);assert.ok(!names.has(f.semanticName));names.add(f.semanticName);assert.ok(f.limitations.length);assert.ok(f.evidence.length);}
});
test('missing evidence ID and claim',()=>{const r=evidence({evidenceClass:'illustrative',limitations:['fixture']});for(const code of ['MISSING_ID','MISSING_CLAIM'])assert.ok(r.errors.some(e=>e.code===code));});
test('invalid stage presence and evidence',()=>{const r=stage(makeStage('seedling',0,{structures:[{semanticName:'stem',presence:'maybe'}]}));for(const code of ['INVALID_PRESENCE','INVALID_EVIDENCE_CLASS'])assert.ok(r.errors.some(e=>e.code===code));});
test('stage sequence may start at one',()=>assert.equal(stages([makeStage('seedling',1),makeStage('vegetative',2)]).ok,true));

test('fixture relationship targets resolve',()=>{const names=new Set(fixtureData.records.map(f=>f.semanticName));for(const f of fixtureData.records){assert.equal(f._fixture,true);assert.equal(f.licensingStatus,'fixture');for(const r of f.relationships??[])assert.ok(r.external||names.has(r.target));}});

test('anatomical reference validator isolates all fixtures',()=>{assert.equal(anatomy(fixtureData.records,{mode:'fixture'}).ok,true);assert.equal(anatomy(fixtureData.records,{mode:'production'}).ok,false);});
test('explicit fixture marker cannot bypass production',()=>assert.equal(evidence({...measured(),_fixture:true},{mode:'production'}).ok,false));
test('invalid modes fail closed',()=>{assert.equal(evidence(measured(),{mode:'prodution'}).ok,false);assert.equal(anatomy(fixtureData.records,{mode:'prodution'}).ok,false);});
test('placeholder supported evidence cannot bypass production with basis',()=>{for(const source of ['TODO','FIXTURE_LICENSE_PENDING','to be supplied'])assert.equal(evidence({...supported(),source},{mode:'production'}).ok,false);});
test('anatomical nested evidence and licensing are enforced',()=>{const f=structuredClone(fixtureData.records[0]);delete f.licensing;f.evidence=[{evidenceClass:'measured',basis:'test'}];const r=anatomy([f],{mode:'fixture'});for(const code of ['MISSING_LICENSE','MEASURED_REQUIRES_SOURCE','UNRESOLVED_RELATIONSHIP'])assert.ok(r.errors.some(e=>e.code===code));});
