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
