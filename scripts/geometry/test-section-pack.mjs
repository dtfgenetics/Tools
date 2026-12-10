import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {prepareSections,buildSectionPack} from './section-pack.mjs';
const fixture=JSON.parse(await readFile(new URL('./fixtures/conceptual-section.json',import.meta.url),'utf8'));
test('triangulation, hole validation, float32 area and spatial bounds agree',()=>{
 const {sections,index}=prepareSections(fixture);assert.equal(sections.length,2);assert.equal(sections[0].indices.length/3,8);assert.equal(sections[0].area,.75);
 assert.deepEqual(index.queryPoint([.5,.5,0]),['vascular-ring']);assert.deepEqual(index.queryPoint([.5,.5,.25]),['tissue-panel']);
 const bad=structuredClone(fixture);bad.sections[0].id='../escape';assert.throws(()=>prepareSections(bad),TypeError);
 bad.sections[0].id='vascular-ring';bad.sections[0].rings[1]=[[.1,.1],[.2,.1],[.2,1],[.1,1]];assert.throws(()=>prepareSections(bad),RangeError);
});
test('complete pipeline writes GLBs and verifies meshopt round trips without overwrites',async()=>{
 const base=await mkdtemp(join(tmpdir(),'atlas-section-'));const output=join(base,'pack');
 try{const report=await buildSectionPack(fixture,output);
 assert.equal(report.sections.length,2);assert.ok(report.sections.every(s=>s.losslessRoundTrip&&s.meshoptEncodedBytes>0));
 for(const s of report.sections){const b=await readFile(join(output,s.file));assert.equal(b.toString('ascii',0,4),'glTF');assert.equal(b.readUInt32LE(4),2);assert.equal(b.readUInt32LE(8),b.length);const doc=JSON.parse(b.toString('utf8',20,20+b.readUInt32LE(12)));assert.equal(doc.accessors[0].count,s.vertices);assert.equal(doc.accessors[1].count,s.triangles*3);}
 assert.deepEqual(JSON.parse(await readFile(join(output,'manifest.json'),'utf8')),report);
 await assert.rejects(buildSectionPack(fixture,output),{code:'EEXIST'});
 }finally{await rm(base,{recursive:true,force:true});}
});
