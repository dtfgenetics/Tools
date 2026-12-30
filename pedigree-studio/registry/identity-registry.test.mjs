import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {migrateStudioRecords,resolveIdentity,renameIdentity,stageBuilderRow,validateRegistry,withIdentityIds,previewBuilderBackup,buildIdentityGraph,ancestryByIdentity,validateIdentityRecords,canonicalIdentityName} from './identity-registry.mjs';
const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const js=html.split('<script>')[1].split('</script>')[0];
const context=vm.createContext({URL});
vm.runInContext(js.slice(0,js.indexOf('const $=id')),context);
const legacy=JSON.parse(vm.runInContext('JSON.stringify(seed)',context));
let serial=0;const makeId=()=> 'id-'+(++serial);
const registry=migrateStudioRecords(legacy,makeId);
const id=n=>resolveIdentity(registry,n);
assert.equal(registry.records.length,Object.keys(legacy).length);
for(const r of registry.records){
 const old=legacy[r.legacyName];
 assert.deepEqual(r.parents,old.parents.map(n=>n?id(n):null));
 assert.equal(r.roles,old.roles);
 assert.equal(r.status,old.status);
}
assert.equal(id('Blue Glue'),id('Blue Cali Glue F1'));
assert.equal(id('Blueberry Bubblegum F1'),id('Blue Bubblegum F1'));
assert.equal(id("Jack's Cleaner"),id('Jack’s Cleaner'));
const renamed=renameIdentity(registry,id('Blue Mango F1'),'Blue Mango Foundation');
assert.equal(resolveIdentity(renamed,'Blue Mango Foundation'),id('Blue Mango F1'));
assert.equal(resolveIdentity(renamed,'Blue Mango F1'),id('Blue Mango F1'));
assert.deepEqual(renamed.records.find(r=>r.id===id('Blue Mango F2')).parents,[id('Blue Mango F1'),id('Blue Mango F1')]);
assert.throws(()=>renameIdentity(registry,id('Blue Mango F1'),'Blue Bubblegum F1'),/Ambiguous/);
const row={id:'legacy-1',child:'Blue Mango F1',a:'Somango XXL',b:'Blueberry Butcher'};
assert.deepEqual(stageBuilderRow(registry,row).parents,[id('Blueberry Butcher'),id('Somango XXL')]);
assert.equal(stageBuilderRow(registry,row).trust,'unreviewed');
assert.equal(stageBuilderRow(registry,{...row,a:row.b,b:row.a}).disposition,'ordered-parent-conflict');
assert.equal(stageBuilderRow(registry,{...row,b:'Unknown accession'}).disposition,'unresolved-identity');
assert.equal(stageBuilderRow(registry,{...row,b:row.child}).disposition,'self-parenting');
assert.equal(stageBuilderRow(registry,{id:'repeat',child:'Blue Mango F2',a:'Blue Mango F1',b:'Somango XXL'}).disposition,'parent-conflict');
assert.equal(stageBuilderRow(registry,{id:'repeat',child:'Blue Mango F2',a:'Blue Mango F1',b:'Blue Mango F1'}).disposition,'review-required');
assert.throws(()=>migrateStudioRecords({...legacy,'Blue Glue':legacy['Blue Cali Glue F1']},makeId),/Alias conflicts/);
const cyclic=structuredClone(registry);cyclic.records.find(r=>r.id===id('Blue Mango F1')).parents=[id('Blue Mango F2'),id('Somango XXL')];
assert.throws(()=>validateRegistry(cyclic),/Ancestral cycle/);
assert.throws(()=>migrateStudioRecords(legacy,()=> 'duplicate'),/duplicate identity/);
assert.deepEqual(legacy,JSON.parse(vm.runInContext('JSON.stringify(seed)',context)));
console.log('Identity migration verified for '+registry.records.length+' legacy records; aliases, role conflicts, repeated parents, immutable rename and cycles checked.');

const moduleSource=fs.readFileSync(new URL('./identity-registry.mjs',import.meta.url),'utf8');
assert.ok(js.includes('// BEGIN GENERATED IDENTITY REGISTRY\nconst identityEngine=(()=>{\n'+moduleSource.replace(/^export /gm,'')+'\nreturn {withIdentityIds,previewBuilderBackup,buildIdentityGraph,ancestryByIdentity,validateIdentityRecords,canonicalIdentityName};\n})();\n// END GENERATED IDENTITY REGISTRY\n'),'Standalone registry code must match the tested module');
const identified=withIdentityIds(legacy,makeId);
const restored=withIdentityIds(JSON.parse(JSON.stringify(identified.records)),makeId);
for(const n of Object.keys(legacy))assert.equal(restored.records[n].identityId,identified.records[n].identityId);
const backup={schema:'dtf-breeder-pedigree',version:2,records:[
 {child:'New example',a:'Somango XXL',b:'Blue Glue'},
 {child:'Blue Mango F1',a:'Blueberry Butcher',b:'Somango XXL'},
 {child:'Another example',a:'New example',b:'Unknown founder'}
]};
const preview=previewBuilderBackup(identified.records,backup,makeId);
assert.equal(preview.added,2);
assert.equal(preview.conflicts,1);
assert.deepEqual(preview.records['New example'].parents,['Blue Cali Glue F1','Somango XXL']);
assert.equal(preview.records['New example'].status,'reported');
assert.equal(preview.records['Unknown founder'].status,'unknown');
assert.deepEqual(preview.records['Blue Mango F1'],identified.records['Blue Mango F1']);
assert.ok(!Object.hasOwn(identified.records,'New example'));
assert.throws(()=>previewBuilderBackup(identified.records,{...backup,records:[{child:'X',a:'Y',b:'Somango XXL'},{child:'Y',a:'X',b:'Somango XXL'}]},makeId),/Ancestral cycle/);
assert.throws(()=>previewBuilderBackup(identified.records,{...backup,version:3},makeId),/Unsupported/);
assert.ok(js.includes('localStorage.setItem(PROJECT_KEY,JSON.stringify(snapshot));'));
assert.ok(js.includes('db=next.records;clearBuilderPreview();refresh();'));
assert.ok(js.includes('if(initialProjectValid&&!identityError'));
console.log('Persistent IDs, Builder import preview, draft provenance, standalone parity and preservation guards passed.');

const graph=buildIdentityGraph(identified.records);
assert.equal(canonicalIdentityName(graph,'Blue Glue'),'Blue Cali Glue F1');
assert.equal(canonicalIdentityName(graph,'unknown accession'),null);
const trust=(name,r)=>r.status==='confirmed'||r.status==='supported';
for(const r of Object.values(identified.records).filter(r=>r.cultivar)){
 assert.ok(r.identityId);
}
for(const [name,record] of Object.entries(identified.records).filter(([,r])=>r.cultivar)){
 const rings=ancestryByIdentity(graph,name,false,true,trust);
 assert.deepEqual(rings.map(r=>r.length),[2,4,8,16,32]);
 assert.deepEqual(rings[0].map(r=>r.name),record.parents);
 for(const ring of rings)for(const slot of ring)if(slot.name)assert.equal(slot.id,identified.records[slot.name].identityId);
}
const f4=ancestryByIdentity(graph,'Blue Mango F4',false,true,trust);
assert.equal(f4[0][0].id,f4[0][1].id);
assert.notEqual(f4[0][0].branch,f4[0][1].branch);
const corrupt=structuredClone(identified.records);corrupt['Blue Mango F1'].identityId=corrupt['Blue Mango F2'].identityId;
assert.throws(()=>validateIdentityRecords(corrupt),/duplicate identity/);
assert.throws(()=>buildIdentityGraph(corrupt),/duplicate identity/);
assert.equal(validateIdentityRecords(legacy).records.length,Object.keys(legacy).length);
console.log('All card editions now resolve through ID edges; repeated ancestors and invalid identity rejection verified.');
