import assert from 'node:assert/strict';
import {SERVICE,READING,decodeExternalMeterPacket,createExternalMeterStream,createWebExternalMeter} from '../site/public-route-patch/assets/thc-light-lab-external-meter-v1.mjs';

function packet(seq=1,type=1,value=800000,age=100,flags=1){
 const d=new DataView(new ArrayBuffer(16));d.setUint8(0,1);d.setUint8(1,type);d.setUint8(2,flags);
 d.setUint32(4,seq,true);d.setUint32(8,value,true);d.setUint32(12,age,true);return d;
}
assert.equal(decodeExternalMeterPacket(packet()).value,800);
assert.equal(decodeExternalMeterPacket(packet(1,2)).basis,'eppfd');
assert.equal(decodeExternalMeterPacket(packet(1,3,200000000)).value,200000);
assert.equal(decodeExternalMeterPacket(packet(1,1,20000001)),null);
assert.equal(decodeExternalMeterPacket(packet(1,3,200000001)),null);
assert.equal(decodeExternalMeterPacket(packet(1,4)),null);
assert.equal(decodeExternalMeterPacket(packet(1,1,0,1501)),null);
assert.equal(decodeExternalMeterPacket(packet(1,1,0,1,0)),null);
assert.equal(decodeExternalMeterPacket(new DataView(new ArrayBuffer(15))),null);
const stream=createExternalMeterStream();
assert.equal(stream.accept(packet()).sequence,1);
assert.equal(stream.accept(packet()),null);
assert.equal(stream.accept(packet(2,2)),null);
assert.equal(stream.accept(packet(2)).sequence,2);

let clock=0,serial=0,reads=0,disconnects=0;
const tasks=new Map(),readings=[],statuses=[],events=new Map();
const schedule=(fn,ms)=>{tasks.set(++serial,{fn,at:clock+ms});return serial};
const cancel=id=>tasks.delete(id);
async function advance(ms){const end=clock+ms;while(true){
 const next=[...tasks].sort((a,b)=>a[1].at-b[1].at)[0];
 if(!next||next[1].at>end)break;
 clock=next[1].at;tasks.delete(next[0]);next[1].fn();await Promise.resolve();await Promise.resolve();
 }clock=end;}
const characteristic={properties:{read:true},readValue:async()=>packet(++reads)};
const gatt={connected:false,async connect(){this.connected=true;return this},async getPrimaryService(id){assert.equal(id,SERVICE);return {async getCharacteristic(id){assert.equal(id,READING);return characteristic}}},disconnect(){this.connected=false;disconnects++}};
const device={gatt,addEventListener:(k,v)=>events.set(k,v),removeEventListener:(k)=>events.delete(k)};
const bt={async requestDevice(options){assert.equal(options.filters[0].services[0],SERVICE);return device}};
const config={schedule,cancel,now:()=>clock,onReading:r=>readings.push(r),onStatus:s=>statuses.push(s)};
const meter=createWebExternalMeter({...config,bluetooth:bt});
assert.equal(await meter.connect(),true);
await Promise.resolve();
assert.equal(readings.at(-1).value,800);
assert.equal(meter.connected,true);
assert.equal(await meter.connect(),false);
await advance(1000);
assert.equal(reads,2);
assert.equal(readings.at(-1).sequence,2);
characteristic.readValue=()=>new Promise(()=>{});
await advance(1400);
assert.equal(readings.at(-1),null);
assert.equal(statuses.at(-1),'reading-expired');
await advance(3000);
assert.equal(statuses.at(-1),'read-timeout');
assert.equal(meter.connected,false);
assert.equal(disconnects,1);
assert.equal(tasks.size,0);
let resolveSelection;
const pending=createWebExternalMeter({...config,bluetooth:{requestDevice:()=>new Promise(r=>resolveSelection=r)}});
const connection=pending.connect();pending.stop();resolveSelection(device);
assert.equal(await connection,false);
assert.equal(pending.connected,false);
assert.equal(tasks.size,0);
assert.equal(await createWebExternalMeter(config).connect(),false);
console.log('Web external meter protocol and lifecycle assertions passed');
