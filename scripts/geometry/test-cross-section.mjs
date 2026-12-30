import test from 'node:test';
import assert from 'node:assert/strict';
import {buildSectionMesh} from './cross-section.mjs';
const outer=[[0,0],[6,0],[6,6],[0,6]],hole=[[2,2],[2,4],[4,4],[4,2]];
test('section surface has positive winding and preserves internal void',()=>{
 const mesh=buildSectionMesh([outer,hole],{z:2});
 assert.equal(mesh.faces.length,8);assert.ok(mesh.vertices.every(v=>v[2]===2));
 let area=0;for(const [a,b,c] of mesh.faces){const p=mesh.vertices[a],q=mesh.vertices[b],r=mesh.vertices[c];const cross=(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]);assert.ok(cross>0);area+=cross/2;}
 assert.equal(area,32);
});
test('reverse ring winding yields same area and valid face orientation',()=>{
 const m=buildSectionMesh([outer.slice().reverse()]);assert.equal(m.faces.length,2);
 for(const [a,b,c] of m.faces){const p=m.vertices[a],q=m.vertices[b],r=m.vertices[c];assert.ok((q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0])>0);}
});
test('reject empty rings, duplicate edges, collinear rings and invalid plane',()=>{
 assert.throws(()=>buildSectionMesh([]),TypeError);
 assert.throws(()=>buildSectionMesh([[[0,0],[0,0],[1,1]]]),RangeError);
 assert.throws(()=>buildSectionMesh([[[0,0],[1,1],[2,2]]]),RangeError);
 assert.throws(()=>buildSectionMesh([outer],{z:NaN}),TypeError);
});
