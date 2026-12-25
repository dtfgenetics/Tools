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

import {convertLength,validateMicroscopyCalibration} from './geometry/microscopy-geometry.mjs';
const calibration={pixelWidth:1000,pixelHeight:800,fieldWidth:500,fieldUnit:'um',barLength:100,barUnit:'um',barPixels:200};
test('synthetic scale bar agrees with field width without claiming physical verification',()=>{
 const result=validateMicroscopyCalibration(calibration);
 assert.equal(result.ok,true);
 assert.equal(result.umPerPixel,.5);
 assert.equal(result.expectedBarPixels,200);
 assert.equal(result.physicalCalibrationVerified,false);
});
test('scale bar mismatch and overflow rejected',()=>{
 assert.equal(validateMicroscopyCalibration({...calibration,barPixels:260}).ok,false);
 assert.equal(validateMicroscopyCalibration({...calibration,barLength:600,barPixels:1200}).ok,false);
});
test('invalid tolerance, units and dimensions rejected',()=>{
 assert.throws(()=>validateMicroscopyCalibration(calibration,{relativeTolerance:NaN}));
 assert.throws(()=>validateMicroscopyCalibration({...calibration,pixelWidth:1.5}));
 assert.throws(()=>convertLength(1,'constructor','um'));
 assert.throws(()=>convertLength(Number.MAX_VALUE,'m','nm'));
});
test('resizing preserves physical scale when bar and image resize together',()=>{
 assert.equal(validateMicroscopyCalibration({...calibration,pixelWidth:500,pixelHeight:400,barPixels:100}).ok,true);
 assert.ok(Math.abs(convertLength(1,'mm','um')-1000)<1e-9);
});
