import './survey-comparison.test.mjs';
import './optical-uncertainty.test.mjs';
import assert from 'node:assert/strict';
import {validateProfile,estimate,scoreHoldout,spectralPhotonFlux} from './core.mjs';
const ctx={"deviceModel":"synthetic","firmware":"test","cameraId":"0","method":"raw","diffuserId":"test","spectrumId":"test","signalVersion":"v1","basis":"ppfd"};
const p={"schema":"thc-light-calibration@1","context":{"deviceModel":"synthetic","firmware":"test","cameraId":"0","method":"raw","diffuserId":"test","spectrumId":"test","signalVersion":"v1","basis":"ppfd"},"referenceInstrument":"synthetic reference","calibrationSession":"fit","points":[{"captureId":"a","signal":1,"reference":100},{"captureId":"b","signal":2,"reference":200},{"captureId":"c","signal":3,"reference":300}]};
const m=(signal,extra={})=>({context:ctx,signal,quality:"accepted",...extra});
const holdout=[1.1,1.5,2.5].map((x,i)=>m(x,{captureId:"test"+i,session:"validation",reference:x*100}));
const samples=Array.from({length:71},(_,i)=>({nm:400+5*i,wattsPerM2PerNm:1}));
const expected=(700**2-400**2)/2*1e-3/(6.62607015e-34*299792458*6.02214076e23);
// profile
// midpoint
// lower bound
// upper bound
// outside
// bad quality
// context mismatch
// duplicate capture
// nonmonotonic
// holdout
// training session
// training capture
// spectral constant
// extended > standard
// missing coverage
// gap
// negative
assert.ok(validateProfile(p));
assert.equal(estimate(p,m(1.5)).value,150);
assert.equal(estimate(p,m(1)).value,100);
assert.equal(estimate(p,m(3)).value,300);
assert.equal(estimate(p,m(4)),null);
assert.equal(estimate(p,m(2,{quality:"clipped"})),null);
assert.equal(estimate(p,m(2,{context:{...ctx,diffuserId:"different"}})),null);
assert.ok(!validateProfile({...p,points:[p.points[0],{...p.points[1],captureId:"a"},p.points[2]]}));
assert.ok(!validateProfile({...p,points:[p.points[0],{...p.points[1],reference:50},p.points[2]]}));
assert.ok(scoreHoldout(p,holdout).mape<1e-10);
assert.equal(scoreHoldout(p,[{...holdout[0],session:"fit"},...holdout.slice(1)]),null);
assert.equal(scoreHoldout(p,[{...holdout[0],captureId:"a"},...holdout.slice(1)]),null);
assert.ok(Math.abs(spectralPhotonFlux(samples)-expected)<1e-10);
assert.ok(spectralPhotonFlux(samples,"eppfd")>spectralPhotonFlux(samples));
assert.equal(spectralPhotonFlux(samples.slice(1)),null);
assert.equal(spectralPhotonFlux(samples.filter((_,i)=>i!==20)),null);
assert.equal(spectralPhotonFlux([{...samples[0],wattsPerM2PerNm:-1},...samples.slice(1)]),null);
console.log('17 synthetic calibration and spectral regression checks passed');
