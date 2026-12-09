import assert from 'node:assert/strict';
import {validateDarkCapture,buildDarkModel,correctResidualDark} from './dark-current-model.mjs';
const context={manufacturer:'fixture',deviceModel:'fixture',firmwareFingerprint:'v1',cameraId:'0',width:12,height:12,rowStride:24,cfa:0,whiteLevel:1023,actualIso:100,actualExposureNs:10000000,tiles:3};
const n=(i)=>({schema:'thc-light-native-dark-raw@1',status:'uncalibrated-dark-diagnostic',fullArrayParityAligned:true,lensCoveredOperatorConfirmed:true,context,
 requestedIso:100,requestedExposureNs:10000000,capturedAtEpochMs:1000+i,timestampNs:String(i),rawSha256:i.toString(16).padStart(64,'0'),
 black:[64,64,64,64],counts:Array(9).fill(4),means:Array.from({length:9},()=>[-2,-1,0,3])});
const corpus={schema:'thc-light-dark-corpus@1',physicalUnitId:'unit',thermalStateId:'room-session',sameThermalStateConfirmed:true,darkSetupConfirmed:true,
 captures:Array.from({length:6},(_,i)=>({captureId:'d'+i,session:i<3?'fit':'holdout',phase:i<3?'fit':'holdout',sameThermalStateConfirmed:true,native:n(i+1)}))};
const report=buildDarkModel(corpus);
assert.equal(report.screeningPassed,true);assert.deepEqual(report.offsets[0],[-2,-1,0,3]);assert.equal(report.uncertainty,null);
assert.equal(report.calibrationActivated,false);assert.equal(report.physicalDarknessVerified,false);
assert.equal(validateDarkCapture({...n(8),lensCoveredOperatorConfirmed:false}),false);
assert.equal(validateDarkCapture({...n(8),means:Array.from({length:9},()=>[20,0,0,0])}),false);
assert.equal(validateDarkCapture({...n(8),counts:Array(9).fill(3)}),false);
const edit=fn=>{const c=structuredClone(corpus);fn(c);return buildDarkModel(c)};
assert.equal(edit(c=>c.captures[5].native.rawSha256=c.captures[0].native.rawSha256),null);
assert.equal(edit(c=>c.captures[5].session='fit'),null);
assert.equal(edit(c=>c.captures[5].native.context.actualIso=200),null);
assert.equal(edit(c=>c.captures[5].native.means[0][3]=-3).screeningPassed,false);
const light={...n(10),schema:'thc-light-native-spatial-raw@1',status:'uncalibrated-spatial-diagnostic',means:Array.from({length:9},()=>[98,99,100,103])};
const lab={physicalUnitId:'unit',thermalStateId:'room-session',sameThermalStateConfirmed:true,sameSetupConfirmed:true,
 diffuserId:'none',spectrumId:'white',geometryId:'flat',referenceInstrument:'ref',referenceCalibrationId:'trace',captureId:'fresh',session:'third',phase:'holdout',referenceIrradianceWm2:10};
const result=correctResidualDark(corpus,report,light,lab);
assert.deepEqual(result.tiles[0],[100,100,100,100]);assert.equal(result.reportedBlackAlreadySubtracted,true);
assert.equal(correctResidualDark(corpus,report,result,lab),null);
assert.equal(correctResidualDark(corpus,{...report,screeningPassed:false},light,lab),null);
assert.equal(correctResidualDark(corpus,report,light,{...lab,thermalStateId:'different'}),null);
assert.equal(correctResidualDark(corpus,report,light,{...lab,session:'fit'}),null);
assert.equal(correctResidualDark(corpus,report,{...light,capturedAtEpochMs:1001},lab),null);
assert.equal(correctResidualDark(corpus,report,{...light,means:Array.from({length:9},()=>[10,10,10,10])},lab),null);
console.log('20 fixed-setting dark residual assertions passed');
