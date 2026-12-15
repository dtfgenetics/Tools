import assert from 'node:assert/strict';
import fs from 'node:fs';
import {loadAtlasEvidence,renderAtlasEvidencePanel,hasAtlasSystemAttribution} from '../site/public-route-patch/atlas/atlas-evidence-v1.mjs';
const root = new URL('../site/public-route-patch/atlas/data/',import.meta.url);
const read = name => JSON.parse(fs.readFileSync(new URL(name,root),'utf8'));
const map=read('evidence-map-v1.json');
const systems=read('systems.json').systems;
assert.deepEqual(Object.keys(map.systems).sort(),systems.map(x=>x.id).sort());
assert.equal(map.attributionPolicy,'explicit-system-id-only');
for(const sys of systems){
 const cfg=map.systems[sys.id];
 assert.ok(cfg.structuredKinds.length&&cfg.reviewedScopeTerms.length&&cfg.questions.length);
}
const claim=(id,scope)=>({claim_sha256:id.repeat(64),source_id:'study',claim:'Fixture '+id,citation_locator:'figure 1',scope});
const reviewed={schema_version:'grow-doc-rag-claims-published-v1',publication_policy:{reviewed_claims_only:true,weight_training_eligible:false},claims:[
 claim('a',{atlasSystemIds:['leaf-module']}),
 claim('b',{systemId:'root-system'}),
 claim('c',{topic:'leaf-module'}),
 claim('d',{systemId:'leaf-module-extra'})
]};
const row=(id,scope,kind='plant-trait')=>({recordId:id,sourceId:'study',kind,identifiers:{id},facts:{},scope});
const dataset={schema:'thc-research-evidence-dataset',version:1,datasetId:'fixture',generatedAt:'2026-01-01T00:00:00Z',sources:[{sourceId:'study',provider:'fixture',retrievedAt:'2026-01-01T00:00:00Z',identifiers:{id:'study'}}],records:[
 row('correct',{systemId:'leaf-module'}),
 row('wrong-system',{systemId:'root-system'}),
 row('keyword-only',{topic:'leaf-module'}),
 row('unattributed',undefined),
 row('wrong-kind',{systemId:'leaf-module'},'genomics-run')
]};
const ok=data=>({ok:true,json:async()=>data});
const fail={ok:false,status:503};
const makeFetch=({mapping=map,claims=reviewed,records=dataset}={})=>async url=>{
 if(url.endsWith('evidence-map-v1.json'))return mapping===null?fail:ok(mapping);
 if(url.endsWith('rag_claims_v1.json'))return claims===null?fail:ok(claims);
 if(url.endsWith('/latest.json'))return records===null?fail:ok(records);
 throw new Error('unexpected fixture URL '+url);
};
assert.equal(hasAtlasSystemAttribution({scope:{topic:'leaf-module'}},'leaf-module'),false);
assert.equal(hasAtlasSystemAttribution({scope:{atlasSystemIds:['root-system','leaf-module']}},'leaf-module'),true);
const leaf=await loadAtlasEvidence({systemId:'leaf-module',fetchImpl:makeFetch()});
assert.deepEqual(leaf.reviewed.map(x=>x.claim),['Fixture a']);
assert.deepEqual(leaf.structured.map(x=>x.recordId),['correct']);
const unknown=await loadAtlasEvidence({systemId:'unknown',fetchImpl:makeFetch()});
assert.equal(unknown.status.map,'unmapped');
assert.deepEqual(unknown.structured,[]);
const noMap=await loadAtlasEvidence({systemId:'leaf-module',fetchImpl:makeFetch({mapping:null})});
assert.equal(noMap.status.map,'unavailable');
const noData=await loadAtlasEvidence({systemId:'leaf-module',fetchImpl:makeFetch({claims:null,records:null})});
assert.equal(noData.status.reviewed,'rejected');
assert.equal(noData.status.structured,'rejected');
const empty=await loadAtlasEvidence({systemId:'stem-vascular',fetchImpl:makeFetch()});
assert.equal(empty.status.structured,'fulfilled');
assert.deepEqual(empty.structured,[]);
const target={innerHTML:''};
renderAtlasEvidencePanel(target,noData);
assert.match(target.innerHTML,/Structured evidence unavailable/);
renderAtlasEvidencePanel(target,empty);
assert.match(target.innerHTML,/No explicitly attributed structured records/);
renderAtlasEvidencePanel(target,leaf);
assert.match(target.innerHTML,/Scientific review is separate/);
console.log('Atlas evidence adapter behavior and full coverage: PASS');
