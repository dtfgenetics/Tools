import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {getApprovedVisuals} from '../site/public-route-patch/atlas/atlas-visual-assets-v1.mjs';
const manifest=JSON.parse(readFileSync(new URL('../site/public-route-patch/atlas/assets/atlas-visual-manifest-v1.json',import.meta.url),'utf8'));
const ready=()=>{
 const m=structuredClone(manifest),s=m.slots[3];
 Object.assign(s,{enabled:true,approvalStatus:'approved',source:'synthetic test source',license:'synthetic test license',approval:Object.fromEntries(Object.keys(s.approval).map(k=>[k,true]))});
 return m;
};
test('four exact slots and placement links',()=>{
 assert.deepEqual(manifest.slots.map(s=>s.slotId),['ATLAS-REF-001','ATLAS-REF-002','ATLAS-REF-003','ATLAS-REF-004']);
 assert.deepEqual(manifest.slots.map(s=>s.placementId),['plant-biology-01','plant-biology-02','plant-biology-03','plant-biology-04']);
});
test('all production candidates disabled',()=>assert.deepEqual(getApprovedVisuals(manifest),[]));
test('approved fixture filters by structure',()=>{
 assert.equal(getApprovedVisuals(ready(),'capitate-stalked-trichome')[0].slotId,'ATLAS-REF-004');
 assert.deepEqual(getApprovedVisuals(ready(),'root-system'),[]);
});
test('malformed manifests fail closed',()=>{for(const m of [null,{},[],{schemaVersion:'2',slots:ready().slots},{schemaVersion:'1.0.0',slots:[null]}])assert.deepEqual(getApprovedVisuals(m),[]);});
test('duplicate slots and filenames fail closed',()=>{for(const k of ['slotId','fileName']){const m=ready();m.slots[0][k]=m.slots[3][k];assert.deepEqual(getApprovedVisuals(m),[]);}});
test('unsafe filenames fail closed',()=>{for(const fileName of ['../x.png','https://example.org/x.png','ATLAS-REF-X-V01.png?x=1','/x.png','ATLAS-REF-X-V01.svg']){const m=ready();m.slots[3].fileName=fileName;assert.deepEqual(getApprovedVisuals(m),[]);}});
test('every approval check is required',()=>{for(const k of Object.keys(ready().slots[3].approval)){const m=ready();m.slots[3].approval[k]=false;assert.deepEqual(getApprovedVisuals(m),[]);}});
test('required metadata cannot be blank',()=>{for(const k of ['title','alt','attribution','source','license']){const m=ready();m.slots[3][k]=' ';assert.deepEqual(getApprovedVisuals(m),[]);}});
test('disabled or unapproved records never pass',()=>{for(const patch of [{enabled:false},{enabled:1},{approvalStatus:'pending_review'},{evidenceTier:'unknown'},{structureIds:[]}]){const m=ready();Object.assign(m.slots[3],patch);assert.deepEqual(getApprovedVisuals(m),[]);}});
