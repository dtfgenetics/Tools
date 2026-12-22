import fs from 'node:fs';
import vm from 'node:vm';
import {reportDeviceObservation} from '../site/public-route-patch/assets/thc-light-lab-device-policy-v1.mjs';
import assert from 'node:assert/strict';
import {calculateStableLight,formatLightReadout} from '../site/public-route-patch/assets/thc-light-lab-math-v1.mjs';

const html=fs.readFileSync('site/public-route-patch/ppfd-chart/index.html','utf8');
const sourceLinks=html.match(/<nav class="lightlab-source-links"[^>]*>([\s\S]*?)<\/nav>/)?.[1];
assert.ok(sourceLinks,'Meter source links are missing');
assert.deepEqual([...sourceLinks.matchAll(/href="#([^"]+)"/g)].map(match=>match[1]),[
  'ppfd','externalMeterPanel','phone-light-meter'
]);
const diagnostics=html.indexOf('<details id="phoneCameraDiagnostics"');
assert.ok(diagnostics>html.indexOf('id="phoneLux"'),'Lux inputs must precede camera diagnostics');
assert.ok(diagnostics<html.indexOf('id="startPhoneCamera"'),'Camera controls must follow the diagnostics disclosure');
assert.equal(calculateStableLight({ppfd:500,hours:12}).dli.toFixed(1),'21.6');
const start=html.indexOf('function estimatePhoneLight(');
const end=html.indexOf('const LIGHT_LOG_KEY=',start);
assert.ok(start>=0&&end>start,'phone meter implementation missing');
const nodes=new Map();
class Element {
  value=''; textContent=''; disabled=false; readOnly=false; handlers={}; field={hidden:false};
  closest(){return this.field}
  addEventListener(name,fn){this.handlers[name]=fn}
  dispatchEvent(e){e.target??=this;this.handlers[e.type]?.(e)}
  fire(name){this.dispatchEvent({type:name})}
}
const $=id=>{
  assert.ok(html.includes('id="'+id+'"'),'Missing UI element '+id);
  if(!nodes.has(id))nodes.set(id,new Element());
  return nodes.get(id);
};
const hours=$('hours'),ppfd=$('ppfd'),method=$('method'),logMeasurementType=$('logMeasurementType'),sensorModel=$('sensorModel');
hours.value='12';$('phoneLightSource').value='manual';
let now=100,active=null,stopped=false;
let interval=null;
class Sensor {
  handlers={};
  addEventListener(name,fn){this.handlers[name]=fn}
  start(){active=this}
  stop(){stopped=true}
  read(value,timestamp=now){this.timestamp=timestamp;this.illuminance=value;this.handlers.reading()}
}
const doc=new Element(),win=new Element();
doc.defaultView={CustomEvent:class {constructor(type,options){this.type=type;this.detail=options?.detail}}};
const qualityStates=[];
doc.addEventListener('lightlab:source-quality',e=>{assert.equal(e.detail.id,'hardware-lux');qualityStates.push(e.detail.state)});
win.isSecureContext=true;
const context=vm.createContext({$,hours,ppfd,method,logMeasurementType,sensorModel,calculateStableLight,formatLightReadout,
  reportDeviceObservation,window:win,document:doc,performance:{now:()=>now},setInterval:fn=>{interval=fn;return 1},clearInterval:()=>{interval=null},
  CustomEvent:class {constructor(type,options){this.type=type;this.detail=options?.detail}},
  Event:class {constructor(type){this.type=type}}});
vm.runInContext(html.slice(start,end),context);
const estimate=(...args)=>context.estimatePhoneLight(...args);
for(const [l,r,p,h,expected,range,dli] of [
 [10000,10000,200,12,200,true,8.64],[5000,10000,200,12,100,true,4.32],
 [20000,10000,200,18,400,true,25.92],[30000,10000,200,12,600,false,25.92],
 [0,10000,200,12,0,false,0],[10000,0,200,12,null],[10000,10000,0,12,null],
 [null,10000,200,12,null],[NaN,10000,200,12,null],[100000,10000,1000,12,null],
 [10000,10000,200,25,200,true,null],[10000,10000,200,0,200,true,null],[-1,10000,200,12,null]
]){
 const result=estimate(l,r,p,h);
 if(expected===null){assert.equal(result,null);continue}
 assert.ok(Math.abs(result.ppfd-expected)<1e-8);assert.equal(result.withinRange,range);
 if(dli===null)assert.equal(result.dli,null);else assert.ok(Math.abs(result.dli-dli)<1e-8);
}
const set=(id,value)=>{$(id).value=value;$(id).fire('input')};
const reference=()=>{$('phoneLightType').value='reference';$('phoneLightType').fire('change');set('phoneReferenceLux','10000');set('phoneReferencePpfd','200');set('phoneReferenceContext','same meter and spectrum')};
assert.equal($('applyPhoneLux').disabled,true);
assert.match($('phoneLightStatus').textContent,/Choose your light type/);
for(const id of ['phoneReferenceLux','phoneReferencePpfd','phoneReferenceContext'])assert.equal($(id).field.hidden,true);
set('phoneLux','10000');set('phoneReferenceLux','10000');set('phoneReferencePpfd','200');
assert.equal($('phonePpfdOut').textContent,'—','no conversion without a selected light type');
assert.equal($('applyPhoneLux').disabled,true);
assert.match($('phoneCapabilityStatus').textContent,/Manual lux recommended/);
win.isSecureContext=false;context.renderPhoneLight();assert.match($('phoneCapabilityStatus').textContent,/HTTPS/);
win.isSecureContext=true;context.renderPhoneLight();
reference();assert.equal($('phoneReferenceLux').field.hidden,false);set('phoneLux','15000');
assert.equal($('applyPhoneLux').disabled,false);
$('applyPhoneLux').fire('click');
assert.equal(ppfd.value,'300');assert.equal(method.value,'estimate');assert.equal(logMeasurementType.value,'ppfd');
set('phoneLux','25000');assert.equal($('applyPhoneLux').disabled,true);
$('phoneLightSource').value='sensor';$('phoneLightSource').fire('change');
assert.equal($('phoneReferenceLux').value,'');assert.equal($('phoneLux').readOnly,true);
$('startPhoneLux').fire('click');assert.match($('phoneLightStatus').textContent,/does not expose/);
win.AmbientLightSensor=Sensor;context.renderPhoneLight();assert.match($('phoneCapabilityStatus').textContent,/not yet verified/);
$('startPhoneLux').fire('click');assert.match($('phoneCapabilityStatus').textContent,/sensor started/);
reference();active.read(12000);
assert.equal($('applyPhoneLux').disabled,true);
assert.match($('phoneStabilityStatus').textContent,/1 \/ 5/);
const readings=(values,gap=500)=>{for(const value of values){now+=gap;active.read(value)}};
readings([11900,12000,12100,12000]);
assert.equal($('applyPhoneLux').disabled,false);
assert.match($('phoneStabilityStatus').textContent,/Stable window/);
$('applyPhoneLux').fire('click');assert.equal(ppfd.value,'240');assert.equal(method.value,'phone');
now+=1600;context.renderPhoneLight();assert.equal($('applyPhoneLux').disabled,true);
active.read(10000);assert.equal($('applyPhoneLux').disabled,true);
readings([9000,11000,8000,12000]);assert.equal($('applyPhoneLux').disabled,true);
readings([10000,10000,10000,10000,10000]);assert.equal($('applyPhoneLux').disabled,false);
active.read(NaN);assert.equal($('applyPhoneLux').disabled,true);
readings([10000,10000,10000,10000,10000]);assert.equal($('applyPhoneLux').disabled,false);
doc.hidden=true;doc.fire('visibilitychange');assert.ok(stopped);assert.equal($('applyPhoneLux').disabled,true);
console.log('Phone light meter: 13 numerical cases plus manual transfer, unsupported sensor, live sensor, stale reading and visibility lifecycle passed.');

let published=[];
doc.addEventListener('lightlab:lux-reading',event=>published.push(event.detail.lux));
doc.hidden=false;
$('startPhoneLux').fire('click');
active.read(12000);
const initialStamp=now;
now+=500;
// Delivery time alone cannot turn duplicate or unusable events into evidence.
for(const stamp of [initialStamp,initialStamp-1,now-1500,now+1,NaN,null]){
 active.read(11900,stamp);
}
active.read(NaN);
assert.deepEqual(published,[12000]);
assert.equal($('applyPhoneLux').disabled,true);
active.read(10000);
stopped=false;
$('phoneOptions').open=false;
$('phoneOptions').fire('toggle');
assert.ok(stopped);
active.read(12000);
assert.deepEqual(published,[12000,10000]);
assert.equal($('applyPhoneLux').disabled,true);
console.log('Invalid readings, closing phone options, and late sensor events passed.');
$('startPhoneLux').fire('click');reference();
readings([10000,10000,10000,10000,10000],100);assert.equal($('applyPhoneLux').disabled,true,'insufficient elapsed time');
readings([10000,10000,10000,10000,10000]);assert.equal($('applyPhoneLux').disabled,false);
now+=1501;$('applyPhoneLux').fire('click');assert.equal($('applyPhoneLux').disabled,true,'stale click rechecked');
readings([10000,10000,10000,10000,10000]);assert.equal($('applyPhoneLux').disabled,false);
$('stopPhoneLux').fire('click');assert.equal($('phoneReferenceLux').value,'');assert.equal($('phoneReferencePpfd').value,'');assert.equal($('phoneReferenceContext').value,'');
$('startPhoneLux').fire('click');active.read(10000);assert.equal($('applyPhoneLux').disabled,true,'restart cannot reuse samples');
readings([10000,10000,10000,10000,10000]);assert.equal($('applyPhoneLux').disabled,true,'restart cannot reuse reference');
reference();assert.equal($('applyPhoneLux').disabled,false);
console.log('Fresh stable sensor window, unstable readings, expiry and restart regression checks passed.');
const spectrumTransfers=[];
doc.addEventListener('lightlab:measurement-transfer',e=>spectrumTransfers.push(e.detail));
$('phoneReferenceLux').value='';$('phoneReferencePpfd').value='';$('phoneReferenceContext').value='';
$('phoneLightType').value='led-neutral';$('phoneLightType').fire('change');
readings([10000,10000,10000,10000,10000]);
assert.ok(spectrumTransfers.length>0,'stable sensor events automatically transfer without reference or reading entry');
const spectrumPacket=spectrumTransfers.at(-1);
assert.equal(spectrumPacket.model,'spectrum');
assert.ok(Math.abs(spectrumPacket.value-143.34661309605815)<1e-9);
assert.equal($('phoneDliOut').textContent,'6.2');
const sent=spectrumTransfers.length;context.renderPhoneLight();assert.equal(spectrumTransfers.length,sent,'timer cannot duplicate a sample');
active.read(0);
assert.match($('phoneLightStatus').textContent,/reports 0 lux.*Uncover the light sensor/);
assert.equal($('phonePpfdOut').textContent,'—');assert.equal($('phoneDliOut').textContent,'—');
assert.equal(spectrumTransfers.length,sent,'zero sensor state must not publish an inferred PPFD');
now+=1600;context.renderPhoneLight();assert.equal($('phonePpfdOut').textContent,'—');
$('phoneLightType').value='red-blue';$('phoneLightType').fire('change');
readings([10000,10000,10000,10000,10000]);assert.equal(spectrumTransfers.length,sent,'unsupported red/blue mix cannot invent a coefficient');
console.log('Automatic spectrum sensor transfer and DLI passed without entered readings; stale/unsupported sources rejected.');
$('stopPhoneLux').fire('click');win.AmbientLightSensor=undefined;
$('phoneLightType').value='led-neutral';$('phoneLightType').fire('change');
$('startPhoneLux').fire('click');
assert.match($('phoneLightStatus').textContent,/does not expose an ambient-light sensor/,'spectrum mode must preserve the actionable sensor error');

// No valid readings (including a silently stalled API) must recover Start and clear estimates.
win.AmbientLightSensor=Sensor;stopped=false;
$('startPhoneLux').fire('click');
const stalledSensor=active,stalledTick=interval;
now+=9999;interval();assert.equal($('startPhoneLux').disabled,true);
active.read(NaN);now+=1;interval();
assert.ok(stopped);assert.equal(interval,null);assert.equal($('startPhoneLux').disabled,false);
assert.equal($('stopPhoneLux').disabled,true);assert.equal($('phonePpfdOut').textContent,'—');
assert.match($('phoneLightStatus').textContent,/No valid sensor readings for 10 seconds/);
$('startPhoneLux').fire('click');stopped=false;
const recoveredSensor=active;
stalledSensor.read(10000);stalledTick();assert.equal(active,recoveredSensor);assert.equal(stopped,false);
readings([10000,10000,10000,10000,10000]);assert.notEqual($('phonePpfdOut').textContent,'—');
now+=9999;interval();assert.equal(stopped,false);
now+=1;interval();assert.ok(stopped);assert.equal($('phonePpfdOut').textContent,'—');
assert.equal($('startPhoneLux').disabled,false);assert.match($('phoneLightStatus').textContent,/Retry or switch to manual lux/);
$('phoneLightSource').value='manual';$('phoneLightSource').fire('change');
assert.doesNotMatch($('phoneLightStatus').textContent,/No valid sensor readings/);
console.log('Ambient sensor startup and mid-stream stall recovery passed, including retry and late events.');

// Manual lux is a real fallback: explicit transfer, never automatic.
const manualStart=spectrumTransfers.length;
$('phoneLightType').value='led-neutral';$('phoneLightType').fire('change');
assert.equal($('applyPhoneLux').disabled,true);
assert.match($('phoneLightStatus').textContent,/Enter a valid measured lux/);
set('phoneLux','10000');assert.equal($('applyPhoneLux').disabled,false);
assert.equal(spectrumTransfers.length,manualStart);
assert.match($('phoneLightStatus').textContent,/transfer to Meter and DLI/);
$('applyPhoneLux').fire('click');
const manualPacket=spectrumTransfers.at(-1);
assert.equal(spectrumTransfers.length,manualStart+1);assert.equal(manualPacket.source,'manual-lux');assert.equal(manualPacket.model,'spectrum');
assert.ok(Math.abs(manualPacket.value-143.34661309605815)<1e-9);
set('phoneLux','999999');assert.equal($('applyPhoneLux').disabled,true);$('applyPhoneLux').fire('click');assert.equal(spectrumTransfers.length,manualStart+1);
$('phoneLightType').value='red-blue';$('phoneLightType').fire('change');set('phoneLux','10000');assert.equal($('applyPhoneLux').disabled,true);$('applyPhoneLux').fire('click');assert.equal(spectrumTransfers.length,manualStart+1);
console.log('Manual spectrum transfer passed; unsupported spectra and out-of-range values rejected.');

// Capability detection chooses a source, but never starts hardware or invents lux.
for(const capability of ['none','AmbientLightSensor','LightLabNativeAmbientSensor','insecure']){
 const initialNodes=new Map();
 const initial$=id=>{if(!initialNodes.has(id))initialNodes.set(id,new Element());return initialNodes.get(id)};
 initial$('phoneLightSource').value='manual';initial$('hours').value='12';
 let starts=0;
 class AvailableSensor {start(){starts++}}
 const initialWindow=new Element();initialWindow.isSecureContext=capability!=='insecure';
 if(capability!=='none')initialWindow[capability==='insecure'?'AmbientLightSensor':capability]=AvailableSensor;
 const initialContext=vm.createContext({$:initial$,hours:initial$('hours'),ppfd:initial$('ppfd'),
  calculateStableLight,formatLightReadout,reportDeviceObservation,window:initialWindow,document:new Element(),performance:{now:()=>100}});
 vm.runInContext(html.slice(start,end),initialContext);
 const supported=['AmbientLightSensor','LightLabNativeAmbientSensor'].includes(capability);
 assert.equal(initial$('phoneLightSource').value,supported?'sensor':'manual');
 assert.equal(initial$('phoneLux').readOnly,supported);
 assert.equal(initial$('startPhoneLux').disabled,!supported);
 assert.equal(initial$('phonePpfdOut').textContent,'—');assert.equal(initial$('phoneDliOut').textContent,'—');
 assert.equal(starts,0,'page load must not request sensor access');
 assert.equal(initial$('phoneReferenceLux').field.hidden,true);
}
// Reproduce the actual dim physical-device reading without claiming calibration.
$('phoneLightSource').value='sensor';$('phoneLightSource').fire('change');
$('phoneLightType').value='led-neutral';$('phoneLightType').fire('change');
win.AmbientLightSensor=Sensor;$('startPhoneLux').fire('click');
readings([27.111249923706055,27.111249923706055,27.111249923706055,27.111249923706055,27.111249923706055]);
assert.equal($('phonePpfdOut').textContent,'0.39 est.');assert.equal($('phoneDliOut').textContent,'0.017');
const paused=active;paused.handlers.error({error:{name:'AbortError'}});
assert.equal($('phonePpfdOut').textContent,'—');assert.equal($('phoneDliOut').textContent,'—');
assert.equal($('startPhoneLux').disabled,false);assert.match($('phoneLightStatus').textContent,/paused.*Start sensor/);
assert.doesNotMatch($('phoneLightStatus').textContent,/denied/);
$('startPhoneLux').fire('click');active.handlers.error({error:{name:'NotAllowedError'}});
assert.match($('phoneLightStatus').textContent,/denied/,'real permission errors retain their fallback');
for(const state of ['starting','screened','unstable','stopped','failed'])assert.ok(qualityStates.includes(state),'missing quality event '+state);
console.log('Phone onboarding and dim-light/pause regressions passed. These are simulated events, not physical calibration.');
