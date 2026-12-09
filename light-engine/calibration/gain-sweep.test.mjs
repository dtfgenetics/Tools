import assert from 'node:assert/strict';
import {characterizeGainSweep} from './gain-sweep.mjs';
const make=(iso,sequence,change={})=>{
 const gain=iso/100;
 return {captureId:'capture-'+sequence,reference:500,series:{schema:'thc-light-raw-series@1',status:'uncalibrated',frameCount:5,frames:Array.from({length:5},(_,i)=>({
  schema:'thc-light-raw-diagnostic@1',status:'uncalibrated',basis:'relative-raw-parity-counts',manufacturer:'synthetic',deviceModel:'fixture',buildId:'test',cameraId:'0',width:4,height:4,cfa:0,actualIso:iso,actualExposureNs:10000000,whiteLevel:1023,
  sequence:i+1,timestampNs:String(sequence*1000000000+i*10000000),parityMean:[50,100,150,200].map(v=>64+gain*v),dynamicBlackLevelReported:[64,64,64,64],parityClippedFraction:[0,0,0,0],paritySampleCount:[4,4,4,4],...change
 }))}};
};
const fixture={schema:'thc-light-gain-sweep@1',physicalUnitId:'synthetic-1',diffuserId:'fixture',spectrumId:'fixture',referenceInstrument:'synthetic',referenceBasis:'ppfd',sameSetupConfirmed:true,captures:[make(100,1),make(200,2),make(200,3),make(100,4)]};
const result=characterizeGainSweep(fixture);
assert.equal(result.status,'diagnostic-not-certified');
assert.deepEqual(result.entries[0].relativeGainPerSite,[1,1,1,1]);
assert.deepEqual(result.entries[1].relativeGainPerSite,[2,2,2,2]);
assert.equal(result.entries[1].replicates,2);
assert.equal(characterizeGainSweep({...fixture,physicalUnitId:''}),null);
assert.equal(characterizeGainSweep({...fixture,sameSetupConfirmed:false}),null);
const replace=(index,capture)=>({...fixture,captures:fixture.captures.map((c,i)=>i===index?capture:c)});
assert.equal(characterizeGainSweep(replace(1,{...fixture.captures[1],reference:600})),null);
assert.equal(characterizeGainSweep(replace(1,make(200,2,{actualExposureNs:20000000}))),null);
assert.equal(characterizeGainSweep(replace(1,make(200,2,{cameraId:'other'}))),null);
assert.equal(characterizeGainSweep(replace(1,make(200,2,{parityClippedFraction:[0,0,0,0.01]}))),null);
assert.equal(characterizeGainSweep(replace(1,make(200,2,{parityMean:[200,400,500,600]}))),null);
assert.equal(characterizeGainSweep(replace(3,make(200,4))),null);
assert.equal(characterizeGainSweep(replace(2,make(400,3))),null);
assert.equal(characterizeGainSweep(replace(2,{...fixture.captures[2],captureId:fixture.captures[1].captureId})),null);
assert.equal(characterizeGainSweep({...fixture,captures:[fixture.captures[0],fixture.captures[2],fixture.captures[1],fixture.captures[3]]}),null);
assert.equal(characterizeGainSweep(replace(1,make(200,2,{whiteLevel:2047}))),null);
assert.equal(characterizeGainSweep(replace(1,make(200,2,{paritySampleCount:[5,4,4,4]}))),null);
assert.equal(result.context.whiteLevel,1023);
console.log('18 gain characterization regression assertions passed');
