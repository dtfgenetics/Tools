import test from 'node:test';
import assert from 'node:assert/strict';
import {surfaceRadius,deformSurface} from '../site/public-route-patch/atlas/anatomy-explorer/cell-surface.mjs';
test('surface variation deterministic and bounded',()=>{
 const values=[];for(let i=0;i<256;i++){const p=[Math.sin(i),Math.cos(i),Math.sin(i*.37)];const r=surfaceRadius(...p);assert.equal(r,surfaceRadius(...p));assert.ok(r>=.965&&r<=1.035);values.push(r);}
 assert.ok(new Set(values).size>200);assert.equal(surfaceRadius(1,0,0,{amplitude:0}),1);
 assert.throws(()=>surfaceRadius(NaN,0,0),RangeError);assert.throws(()=>surfaceRadius(1,0,0,{amplitude:.5}),RangeError);
});
test('geometry adapter updates positions and derived data',()=>{
 const v=[[1,0,0],[0,1,0],[-1,0,0]],calls=[];
 const p={itemSize:3,count:3,getX:i=>v[i][0],getY:i=>v[i][1],getZ:i=>v[i][2],setXYZ:(i,...a)=>v[i]=a};
 const g={getAttribute:()=>p,computeVertexNormals:()=>calls.push('normals'),computeBoundingBox:()=>calls.push('box'),computeBoundingSphere:()=>calls.push('sphere')};
 assert.equal(deformSurface(g),g);assert.equal(p.needsUpdate,true);assert.deepEqual(calls,['normals','box','sphere']);assert.equal(v[0][0],surfaceRadius(1,0,0));assert.throws(()=>deformSurface({getAttribute:()=>null}),TypeError);
});
