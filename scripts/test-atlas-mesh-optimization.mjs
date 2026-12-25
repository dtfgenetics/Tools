import test from 'node:test';
import assert from 'node:assert/strict';
import {compressGeometry,simplifyGeometry} from './geometry/mesh-optimization.mjs';
const positions=new Float32Array([0,0,0,1,0,0,1,1,0,0,1,0]);
const indices=new Uint32Array([0,1,2,0,2,3]);
test('lossless position and triangle index encoding',async()=>{
 const r=await compressGeometry(positions,indices);
 assert.equal(r.vertexCount,4);assert.equal(r.indexCount,6);assert.equal(r.rawBytes,72);
 assert.ok(r.encodedBytes>0);assert.equal(r.encodedBytes,r.vertex.length+r.index.length);
});
test('open section boundaries retained under simplification',async()=>{
 const r=await simplifyGeometry(positions,indices,{targetIndexCount:3});
 assert.equal(r.indices.length,6);assert.equal(r.targetReached,false);assert.ok(r.error<=.01);
 assert.deepEqual(indices,new Uint32Array([0,1,2,0,2,3]));
});
test('invalid indices and simplification target rejected',async()=>{
 await assert.rejects(compressGeometry(positions,new Uint32Array([0,1,4])),TypeError);
 await assert.rejects(simplifyGeometry(positions,indices,{targetIndexCount:4}),RangeError);
});

import {validateBotanicalGeometry} from './geometry/mesh-optimization.mjs';
test('botanical mesh reports bounds and valid triangle count',()=>{
 const r=validateBotanicalGeometry(positions,indices);
 assert.equal(r.ok,true);
 assert.equal(r.triangleCount,2);
 assert.deepEqual(r.bounds,{min:[0,0,0],max:[1,1,0]});
});
test('degenerate triangles cannot qualify an empty surface',()=>{
 assert.equal(validateBotanicalGeometry(positions,new Uint32Array([0,0,1]),{maxDegenerateRatio:1}).ok,false);
 assert.throws(()=>validateBotanicalGeometry(positions,new Uint32Array()));
});
test('invalid geometry thresholds and nonfinite coordinates rejected',()=>{
 assert.throws(()=>validateBotanicalGeometry(positions,indices,{areaEpsilon:NaN}));
 assert.throws(()=>validateBotanicalGeometry(positions,indices,{maxDegenerateRatio:2}));
 assert.throws(()=>validateBotanicalGeometry(new Float32Array([NaN,0,0]),new Uint32Array([0,0,0])));
});


test('fractional and nonfinite triangle indices cannot enter geometry analysis',()=>{
 for(const invalid of [new Float32Array([0,1.5,2]),new Float32Array([0,NaN,2]),new Uint32Array([0,1,99])]){
  assert.throws(()=>validateBotanicalGeometry(positions,invalid),TypeError);
 }
});
test('botanical mesh rejects collinear and repeated vertices',()=>{
 const line=new Float32Array([0,0,0,1,0,0,2,0,0]);
 assert.equal(validateBotanicalGeometry(line,new Uint32Array([0,1,2])).ok,false);
 assert.equal(validateBotanicalGeometry(positions,new Uint32Array([0,1,1])).ok,false);
});
