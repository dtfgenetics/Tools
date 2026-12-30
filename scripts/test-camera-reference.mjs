import assert from 'node:assert/strict';
import {cameraSettingsKey,createCameraReferenceSession} from '../site/public-route-patch/assets/thc-light-lab-optical-v1.mjs';
const settings={deviceId:'camera-a',exposureMode:'manual',whiteBalanceMode:'manual',exposureTime:100,iso:100,colorTemperature:5000,width:640,height:480};
const key=cameraSettingsKey(settings),setup={diffuser:'fixed',spectrum:'white LED',geometry:'level',reference:'quantum meter calibration 1'};
assert.ok(key);assert.equal(cameraSettingsKey({...settings,iso:undefined}),null);assert.equal(cameraSettingsKey({...settings,whiteBalanceMode:'continuous'}),null);
const session=createCameraReferenceSession(key,setup);let time=0;
function window(mean){const start=time;time+=3000;return Array.from({length:5},(_,i)=>({timeMs:start+i*300,mean,nearWhiteFraction:0,nearBlackFraction:0,channelNearLimitFraction:0,status:'processed-image-diagnostic-not-physical-measurement'}))}
const capture=(x,ref)=>{const f=window(x);return session.capture(f,key,f.at(-1).timeMs,ref)};
assert.equal(session.measure(window(100),key,time),null);
assert.equal(session.beginValidation(),false);
for(const x of [50,100,150])assert.equal(capture(x,x*5).ok,true);
assert.equal(capture(100,500).ok,false);
assert.equal(session.beginValidation(),true);
for(const x of [60,75,90,110,140])assert.equal(capture(x,x*5).ok,true);
assert.equal(session.validate(),true);assert.deepEqual(session.state().score,{mape:0,p95:0});
assert.deepEqual(session.state().checkedRange,{min:60,max:140});
assert.ok(Object.isFrozen(session.state().checkedRange));
for(const x of [50,55,59.99,140.01,145,150]){
 const f=window(x),at=f.at(-1).timeMs;
 assert.equal(session.measure(f,key,at),null,'fit alone cannot authorize '+x);
 assert.equal(session.evaluate(f,key,at).reason,'outside-validation-range');
 assert.equal(session.evaluate(f,key,at+1501).reason,'invalid-window');
}
for(const x of [60,100.25,140]){
 const f=window(x),at=f.at(-1).timeMs;
 assert.equal(session.measure(f,key,at).value,x*5);
}
const frames=window(100),now=frames.at(-1).timeMs;
assert.equal(session.measure(frames,key,now).value,500);
assert.equal(session.measure(frames,key,now+1501),null);
assert.equal(session.measure(frames,key+'changed',now),null);
assert.equal(session.measure(window(200),key,time),null);
assert.equal(session.matches(key,{...setup,spectrum:'red'}),false);
assert.equal(session.measure(frames.map((f,i)=>({...f,mean:i===2?200:100})),key,now),null);
assert.equal(session.measure(frames.map(f=>({...f,channelNearLimitFraction:.2})),key,now),null);
const rejected=createCameraReferenceSession(key,setup);let last;
for(const x of [50,100,150]){last=window(x);assert.ok(rejected.capture(last,key,last.at(-1).timeMs,x*5).ok)}
assert.equal(rejected.capture(last,key,last.at(-1).timeMs,750).ok,false,'cannot reuse a reference window');
rejected.beginValidation();for(const x of [60,75,90,110,140]){const f=window(x);rejected.capture(f,key,f.at(-1).timeMs,x*8)}
assert.equal(rejected.validate(),false);assert.equal(rejected.state().checkedRange,null);assert.equal(rejected.measure(window(100),key,time),null);
console.log('Camera reference checks passed: fitting, held-out screening, freshness, identity, range, quality and rejected calibration.');
