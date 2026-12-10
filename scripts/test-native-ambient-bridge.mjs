import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const source=fs.readFileSync('site/public-route-patch/assets/thc-light-lab-native-ambient-v1.js','utf8');
const sent=[];let now=1000,wall=100000;
const bridge={postMessage:value=>sent.push(JSON.parse(value))};
const window={LightLabAmbient:bridge,addEventListener(){}};
vm.runInNewContext(source,{window,EventTarget,Event,crypto,performance:{now:()=>now},Date:{now:()=>wall}});
const first=new window.LightLabNativeAmbientSensor();let count=0,errors=0;
first.addEventListener('reading',()=>count++);first.addEventListener('error',()=>errors++);first.start();
const packet={type:'reading',session:sent[0].session,sequence:1,lux:10000,maximumRange:100000,ageMs:20,sentAtEpochMs:wall-10};
const receive=p=>bridge.onmessage({data:JSON.stringify(p)});
receive(packet);assert.equal(count,1);assert.equal(first.illuminance,10000);assert.equal(first.timestamp,970);
receive(packet);assert.equal(count,1,'duplicate hardware packets must not create samples');
for(const change of [{session:'other'},{lux:99000},{ageMs:1500},{sentAtEpochMs:wall-1500},{sentAtEpochMs:wall+1},{lux:-1},{maximumRange:0}]){
 receive({...packet,sequence:2,...change});assert.equal(count,1);
}
receive({...packet,sequence:2,lux:9000});assert.equal(count,2);
first.stop();receive({...packet,sequence:3});assert.equal(count,2);
first.start();const newSession=sent.at(-1).session;assert.notEqual(newSession,packet.session);
receive({...packet,sequence:4});assert.equal(count,2,'previous acquisition session is invalid after restart');
receive({...packet,session:newSession,sequence:1});assert.equal(count,3);
receive({type:'error',session:newSession});assert.equal(errors,1);
const second=new window.LightLabNativeAmbientSensor();second.start();assert.equal(first.session,null);
assert.equal(sent.at(-2).command,'stop');assert.equal(sent.at(-1).command,'start');
console.log('Native hardware bridge: bounds, latency, replay, stop and acquisition-session isolation passed. Physical accuracy not tested.');
