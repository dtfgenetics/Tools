import assert from 'node:assert/strict';
import {buildGainProfile,normalizeWithGainCorpus} from './gain-profile.mjs';
const setup={physicalUnitId:'synthetic-unit',diffuserId:'d',spectrumId:'s',geometryId:'g',thermalStateId:'t'};
const capture=(value,iso,t,extra={})=>({schema:'thc-light-raw-series@1',status:'uncalibrated',frameCount:3,
 frames:[0,1,2].map(i=>({schema:'thc-light-raw-diagnostic@1',status:'uncalibrated',basis:'relative-raw-parity-counts',
 manufacturer:'synthetic',deviceModel:'test',buildId:'test',cameraId:'0',width:4,height:4,cfa:0,actualIso:iso,
 actualExposureNs:10000000,whiteLevel:1023,sequence:i+1,timestampNs:String(t+i),parityMean:Array(4).fill(64+value),
 dynamicBlackLevelReported:[64,64,64,64],parityClippedFraction:[0,0,0,0],paritySampleCount:[4,4,4,4],fullArrayParityAligned:true,...extra}))});
const experiment=(id,n,t,phase='fit',gain=1.5)=>({id,phase,session:phase,sameSetupConfirmed:true,
 before:capture(n,100,t),target:capture(n*gain,200,t+3),after:capture(n,100,t+6)});
const corpus={schema:'thc-light-gain-corpus@1',...setup,experiments:[experiment('a',100,1),experiment('b',200,10),experiment('c',150,19,'holdout')]};
const p=buildGainProfile(corpus),obs={...setup,sameSetupConfirmed:true,series:capture(225,200,30)};
assert.equal(p.perSite[0].gain,1.5);
assert.equal(p.perSite[0].maxHoldoutErrorPercent,0);
assert.equal(p.physicalSetupVerified,false);
assert.equal(normalizeWithGainCorpus(corpus,obs).countsPerSecond[0],15000);
assert.equal(normalizeWithGainCorpus(corpus,{...obs,physicalUnitId:'other'}),null);
assert.equal(normalizeWithGainCorpus(corpus,{...obs,thermalStateId:'other'}),null);
assert.equal(normalizeWithGainCorpus(corpus,{...obs,series:capture(225,400,30)}),null);
assert.equal(normalizeWithGainCorpus(corpus,{...obs,series:capture(400,200,30)}),null);
assert.equal(normalizeWithGainCorpus(corpus,{...obs,series:capture(225,200,30,{cameraId:'1'})}),null);
assert.equal(normalizeWithGainCorpus(corpus,{...obs,series:capture(225,200,30,{fullArrayParityAligned:false})}),null);
const change=(i,e)=>({...corpus,experiments:corpus.experiments.map((v,j)=>i===j?e:v)});
assert.equal(buildGainProfile(change(2,experiment('c',150,19,'holdout',1.7))),null);
assert.equal(buildGainProfile(change(1,experiment('b',105,10))),null);
assert.equal(buildGainProfile(change(1,experiment('b',200,10,'fit',1.7))),null);
assert.equal(buildGainProfile(change(2,{...corpus.experiments[2],session:'fit'})),null);
assert.equal(buildGainProfile(change(2,{...corpus.experiments[2],after:capture(160,100,25)})),null);
assert.equal(buildGainProfile(change(2,{...corpus.experiments[2],id:'a'})),null);
assert.equal(buildGainProfile(change(2,experiment('c',250,19,'holdout'))),null);
assert.equal(buildGainProfile({...corpus,experiments:corpus.experiments.slice(0,2)}),null);
console.log('18 gain normalization regression assertions passed');
