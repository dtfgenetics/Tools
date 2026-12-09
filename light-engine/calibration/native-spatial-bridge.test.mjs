import assert from 'node:assert/strict';
import {nativeSpatialCapture} from './native-spatial-bridge.mjs';
const native={schema:'thc-light-native-spatial-raw@1',status:'uncalibrated-spatial-diagnostic',fullArrayParityAligned:true,
 context:{manufacturer:'test',deviceModel:'test',firmwareFingerprint:'test',cameraId:'0',width:12,height:12,rowStride:28,cfa:0,whiteLevel:1023,actualIso:100,actualExposureNs:10000000,tiles:3},
 requestedIso:100,requestedExposureNs:10000000,capturedAtEpochMs:1760000000000,timestampNs:'100',rawSha256:'a'.repeat(64),black:[64,65,66,67],counts:Array(9).fill(4),means:Array.from({length:9},()=>[100,110,120,130])};
const lab={physicalUnitId:'phone',diffuserId:'none',spectrumId:'white',geometryId:'fixed',referenceInstrument:'lab',referenceCalibrationId:'trace',captureId:'c1',session:'fit1',phase:'fit',sameSetupConfirmed:true,referenceIrradianceWm2:10};
const c=nativeSpatialCapture(native,lab);assert.ok(c);assert.equal(c.frame.schema,'thc-light-flat-tiles@1');assert.equal(c.frame.context.physicalUnitId,'phone');assert.equal(c.frame.context.actualIso,100);
assert.equal(c.referenceIrradianceWm2,10);assert.equal(c.frame.rawSha256,native.rawSha256);
assert.equal(nativeSpatialCapture(native,{...lab,sameSetupConfirmed:false}),null);
assert.equal(nativeSpatialCapture(native,{...lab,referenceIrradianceWm2:0}),null);
assert.equal(nativeSpatialCapture({...native,counts:Array(9).fill(3)},lab),null);
assert.equal(nativeSpatialCapture({...native,requestedIso:200},lab),null);
assert.equal(nativeSpatialCapture({...native,requestedExposureNs:20000000},lab),null);
assert.equal(nativeSpatialCapture({...native,fullArrayParityAligned:false},lab),null);
assert.equal(nativeSpatialCapture({...native,means:Array.from({length:9},()=>[0,110,120,130])},lab),null);
assert.equal(nativeSpatialCapture({...native,timestampNs:'01'},lab),null);
assert.equal(nativeSpatialCapture({...native,rawSha256:'false'},lab),null);
console.log('15 native spatial bridge assertions passed');
