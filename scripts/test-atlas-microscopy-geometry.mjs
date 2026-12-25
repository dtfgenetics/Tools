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

import {validateMicroscopyScale,validateMicroscopyScaleBatch} from './geometry/microscopy-geometry.mjs';
const scaleRecord=()=>({id:'ms-001',magnification:400,pixelSizeUm:.5,imagePixels:{width:1024,height:768},fieldOfViewUm:{width:512,height:384},scaleBar:{pixels:200,labelUm:100}});
test('Batch 001 consistent scale record',()=>{const r=validateMicroscopyScale(scaleRecord());assert.equal(r.ok,true);assert.equal(r.physicalCalibrationVerified,false);});
test('Batch 001 empty record not applicable',()=>assert.equal(validateMicroscopyScale({}).applicable,false));
for(const [patch,code] of [[{pixelSizeUm:0},'INVALID_PIXEL_SIZE'],[{magnification:-50},'INVALID_MAGNIFICATION'],[{imagePixels:{width:1024.5,height:768}},'INVALID_IMAGE_PIXELS'],[{fieldOfViewUm:{width:600,height:384}},'FIELD_OF_VIEW_MISMATCH'],[{scaleBar:{pixels:200,labelUm:250}},'SCALE_BAR_MISMATCH'],[{scaleBar:{pixels:0,labelUm:-1}},'INVALID_SCALE_BAR'],[{pixelSizeUm:Number.MAX_VALUE},'INVALID_SCALE_ARITHMETIC']]){
 test('Batch 001 '+code,()=>assert.ok(validateMicroscopyScale({...scaleRecord(),...patch}).errors.some(e=>e.code===code)));
}
test('Batch 001 scale tolerance',()=>assert.equal(validateMicroscopyScale({...scaleRecord(),scaleBar:{pixels:200,labelUm:100.5}}).ok,true));
test('Batch 001 invalid tolerance rejected',()=>assert.equal(validateMicroscopyScale(scaleRecord(),{relativeTolerance:NaN}).ok,false));
test('Batch 001 batch aggregation',()=>{const r=validateMicroscopyScaleBatch([scaleRecord(),{pixelSizeUm:-1}]);assert.equal(r.ok,false);assert.equal(r.reports.length,2);assert.ok(r.errors.some(e=>e.index===1&&e.code==='INVALID_PIXEL_SIZE'));});
test('Batch 001 malformed batch rejected',()=>{assert.equal(validateMicroscopyScaleBatch('nope').ok,false);assert.equal(validateMicroscopyScaleBatch(new Array(2)).ok,false);});
test('Batch 001 centimeters supported',()=>assert.ok(Math.abs(convertLength(1,'cm','um')-10000)<1e-9));
