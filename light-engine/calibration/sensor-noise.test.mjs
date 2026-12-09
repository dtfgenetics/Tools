import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {summarizeDarkSpatialVariability,analyzeDarkPair} from './sensor-noise.mjs';
const context={manufacturer:'fixture',deviceModel:'fixture',firmwareFingerprint:'v1',cameraId:'0',width:12,height:12,rowStride:28,cfa:0,whiteLevel:1023,actualIso:100,actualExposureNs:10000000,tiles:3};
function make(i,pattern,shift=0){
 const raw=Buffer.alloc(11*28+24);
 for(let y=0;y<12;y++)for(let x=0;x<12;x++){
  const cell=(Math.floor(y/2)%2)*2+Math.floor(x/2)%2;
  raw.writeUInt16LE(64+pattern[cell]+shift,y*28+2*x);
 }
 const avg=pattern.reduce((a,b)=>a+b,0)/4+shift,variance=pattern.reduce((a,b)=>a+(b+shift-avg)**2,0)/3;
 return {raw,native:{schema:'thc-light-native-dark-raw@1',status:'uncalibrated-dark-diagnostic',fullArrayParityAligned:true,lensCoveredOperatorConfirmed:true,context,
 requestedIso:100,requestedExposureNs:10000000,capturedAtEpochMs:1000+i,timestampNs:String(i),rawSha256:createHash('sha256').update(raw).digest('hex'),
 black:[64,64,64,64],counts:Array(9).fill(4),means:Array.from({length:9},()=>Array(4).fill(avg)),
 pixelSampleVarianceCounts2:Array.from({length:9},()=>Array(4).fill(variance))}};
}
const a=make(1,[-2,-2,2,2]),b=make(2,[-1,-3,3,1],1);
const spatial=summarizeDarkSpatialVariability(a.native);
assert.ok(Math.abs(spatial.pixelSampleSdCounts[0][0]-Math.sqrt(16/3))<1e-12);
assert.equal(spatial.readNoiseCounts,null);
assert.equal(summarizeDarkSpatialVariability({...a.native,pixelSampleVarianceCounts2:null}),null);
assert.equal(summarizeDarkSpatialVariability({...a.native,pixelSampleVarianceCounts2:Array.from({length:9},()=>[-1,0,0,0])}),null);
assert.equal(summarizeDarkSpatialVariability({...a.native,pixelSampleVarianceCounts2:Array.from({length:9},()=>[1e20,0,0,0])}),null);
const input={a,b,physicalUnitId:'unit',thermalStateId:'room',sameThermalStateConfirmed:true,independentFramesConfirmed:true};
const report=analyzeDarkPair(input);
assert.equal(report.tiles[0][0].frameMeanShiftCounts,1);
assert.ok(Math.abs(report.tiles[0][0].temporalPairSdCounts-Math.sqrt(2/3))<1e-12);
assert.equal(report.readNoiseCounts,null);assert.equal(report.calibrationActivated,false);
assert.equal(analyzeDarkPair({...input,b:a}),null);
assert.equal(analyzeDarkPair({...input,a:b,b:a}),null);
assert.equal(analyzeDarkPair({...input,independentFramesConfirmed:false}),null);
assert.equal(analyzeDarkPair({...input,b:{...b,raw:Buffer.alloc(b.raw.length)}}),null);
assert.equal(analyzeDarkPair({...input,b:{...b,native:{...b.native,means:Array.from({length:9},()=>[0,0,0,0])}}}),null);
assert.equal(analyzeDarkPair({...input,b:{...b,native:{...b.native,context:{...context,actualIso:200},requestedIso:200}}}),null);
assert.equal(analyzeDarkPair({...input,b:{...b,raw:b.raw.subarray(1)}}),null);
console.log('16 spatial and paired temporal noise regression assertions passed');
