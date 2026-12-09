import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {calculateStableLight} from '../site/public-route-patch/assets/thc-light-lab-math-v1.mjs';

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
  value=''; textContent=''; disabled=false; readOnly=false; handlers={};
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
class Sensor {
  handlers={};
  addEventListener(name,fn){this.handlers[name]=fn}
  start(){active=this}
  stop(){stopped=true}
  read(value){this.illuminance=value;this.handlers.reading()}
}
const doc=new Element(),win=new Element();
win.isSecureContext=true;
const context=vm.createContext({$,hours,ppfd,method,logMeasurementType,sensorModel,calculateStableLight,
  window:win,document:doc,performance:{now:()=>now},setInterval:()=>1,clearInterval:()=>{},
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
const reference=()=>{set('phoneReferenceLux','10000');set('phoneReferencePpfd','200');set('phoneReferenceContext','same meter and spectrum')};
assert.equal($('applyPhoneLux').disabled,true);
reference();set('phoneLux','15000');
assert.equal($('applyPhoneLux').disabled,false);
$('applyPhoneLux').fire('click');
assert.equal(ppfd.value,'300');assert.equal(method.value,'estimate');assert.equal(logMeasurementType.value,'ppfd');
set('phoneLux','25000');assert.equal($('applyPhoneLux').disabled,true);
$('phoneLightSource').value='sensor';$('phoneLightSource').fire('change');
assert.equal($('phoneReferenceLux').value,'');assert.equal($('phoneLux').readOnly,true);
$('startPhoneLux').fire('click');assert.match($('phoneLightStatus').textContent,/does not expose/);
win.AmbientLightSensor=Sensor;$('startPhoneLux').fire('click');
reference();active.read(12000);
assert.equal($('applyPhoneLux').disabled,false);
$('applyPhoneLux').fire('click');assert.equal(ppfd.value,'240');assert.equal(method.value,'phone');
now+=6000;context.renderPhoneLight();assert.equal($('applyPhoneLux').disabled,true);
active.read(10000);assert.equal($('applyPhoneLux').disabled,false);
doc.hidden=true;doc.fire('visibilitychange');assert.ok(stopped);assert.equal($('applyPhoneLux').disabled,true);
console.log('Phone light meter: 13 numerical cases plus manual transfer, unsupported sensor, live sensor, stale reading and visibility lifecycle passed.');

let published=[];
doc.addEventListener('lightlab:lux-reading',event=>published.push(event.detail.lux));
doc.hidden=false;
$('startPhoneLux').fire('click');
active.read(12000);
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
