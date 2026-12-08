import assert from 'node:assert/strict';
import {extractFlatFrame,relativeTileResponse,buildFlatField,correctFlatFrame} from './flat-field.mjs';
const c={physicalUnitId:'lab-phone',manufacturer:'fixture',deviceModel:'synthetic',firmwareFingerprint:'fixture1',cameraId:'0',diffuserId:'none',spectrumId:'lab-white',geometryId:'flat',referenceInstrument:'reference',referenceCalibrationId:'trace',width:12,height:12,rowStride:28,cfa:0,whiteLevel:1023,actualIso:100,actualExposureNs:10000000,tiles:3,dynamicBlackLevelReported:[64,65,66,67]};
const responses=[.8,.9,1,.9,1,1.1,1,1.1,1.2];
function frame(seed,pattern=responses){
 const b=Buffer.alloc((c.height-1)*c.rowStride+c.width*2);
 for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++){
  const site=(y%2)*2+x%2,t=Math.floor(y/4)*3+Math.floor(x/4);
  b.writeUInt16LE(c.dynamicBlackLevelReported[site]+Math.round((200+seed+20*site)*pattern[t]),y*c.rowStride+x*2);
 }
 return b;
}
const f=extractFlatFrame(frame(0),c);
assert.deepEqual(f.counts,Array(9).fill(4));assert.equal(f.means[0][0],160);assert.equal(f.means[8][3],312);
assert.equal(extractFlatFrame(frame(0).subarray(1),c),null);
assert.equal(extractFlatFrame(frame(0),{...c,width:11}),null);
const clipped=frame(0);clipped.writeUInt16LE(1023,0);assert.equal(extractFlatFrame(clipped,c),null);
assert.equal(relativeTileResponse([0,1]),null);assert.equal(relativeTileResponse([.1,1]),null);
const capture=(i,phase,pattern=responses)=>({captureId:'c'+i,phase,session:phase,sameSetupConfirmed:true,referenceIrradianceWm2:10,timestampNs:String(i+1),frame:extractFlatFrame(frame(i,pattern),c)});
const corpus={schema:'thc-light-flat-field-corpus@1',context:f.context,uniformPlaneConfirmed:true,fixedOpticsConfirmed:true,sameThermalStateConfirmed:true,captures:[...Array.from({length:3},(_,i)=>capture(i,'fit')),...Array.from({length:3},(_,i)=>capture(i+3,'holdout'))]};
const r=buildFlatField(corpus);assert.ok(r);assert.equal(r.screeningPassed,true);assert.equal(r.calibrationActivated,false);
assert.ok(r.perSite[0].validation.every(v=>v.afterRmsePercent<v.beforeRmsePercent));
assert.ok(Math.abs(r.perSite[0].correction[0]-1.25)<.01);
const fresh=extractFlatFrame(frame(20),c);assert.ok(correctFlatFrame(corpus,r,fresh));
assert.equal(correctFlatFrame(corpus,{...r,screeningPassed:false},fresh),null);assert.equal(correctFlatFrame(corpus,r,corpus.captures[0].frame),null);
assert.equal(correctFlatFrame(corpus,r,{...fresh,context:{...fresh.context,diffuserId:'other'}}),null);
assert.equal(buildFlatField({...corpus,uniformPlaneConfirmed:false}),null);
assert.equal(buildFlatField({...corpus,captures:[...corpus.captures.slice(0,5),corpus.captures[0]]}),null);
const altered=structuredClone(corpus);altered.captures[5].referenceIrradianceWm2=11;assert.equal(buildFlatField(altered),null);
const failed={...corpus,captures:[...corpus.captures.slice(0,3),...Array.from({length:3},(_,i)=>capture(i+3,'holdout',responses.slice().reverse()))]};
assert.equal(buildFlatField(failed).screeningPassed,false);
assert.equal(correctFlatFrame(failed,buildFlatField(failed),fresh),null);
console.log('22 flat-field and RAW geometry regression assertions passed');
