import test from 'node:test';
import assert from 'node:assert/strict';
import {regionContains,measureMicrometers} from './geometry/microscopy-geometry.mjs';
const region={x:.1,y:.2,width:.3,height:.4};
test('image region contains inside and edge, rejects outside',()=>{
 assert.equal(regionContains(region,{x:.2,y:.3},2000,1000),true);
 assert.equal(regionContains(region,{x:.1,y:.2},2000,1000),true);
 assert.equal(regionContains(region,{x:.8,y:.3},2000,1000),false);
});
test('anisotropic calibrated distance',()=>{
 assert.equal(measureMicrometers({x:0,y:0},{x:.3,y:.4},{width:100,height:100,umPerPixelX:.1,umPerPixelY:.1}),5);
 assert.equal(measureMicrometers({x:0,y:0},{x:.3,y:.4},{width:100,height:100,umPerPixelX:.2,umPerPixelY:.2}),10);
 assert.equal(measureMicrometers({x:0,y:0},{x:.3,y:.4},{width:100,height:100,umPerPixelX:.1,umPerPixelY:.2}),Math.sqrt(73));
});
test('reject missing calibration, off-image coordinates and invalid regions',()=>{
 assert.throws(()=>measureMicrometers({x:0,y:0},{x:1,y:1},{width:100,height:100}),TypeError);
 assert.throws(()=>regionContains({...region,width:1},{x:.2,y:.3},2000,1000),RangeError);
 assert.throws(()=>regionContains(region,{x:-.2,y:.3},2000,1000),RangeError);
 assert.throws(()=>measureMicrometers({x:0,y:0},{x:1,y:1},{width:100,height:100,umPerPixelX:0,umPerPixelY:1}),RangeError);
});
