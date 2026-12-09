import assert from 'node:assert/strict';
import {mountExternalMeterUI} from '../site/public-route-patch/assets/thc-light-lab-external-meter-ui-v1.mjs';

function eventTarget(){
 const events=new Map();
 return {addEventListener:(k,v)=>events.set(k,v),removeEventListener:(k,v)=>{if(events.get(k)===v)events.delete(k)},emit:(k,event={})=>events.get(k)?.(event),events};
}
function fixture(supported=true){
 const win={...eventTarget(),isSecureContext:supported},doc={...eventTarget(),hidden:false,defaultView:win};
 const nodes=Object.fromEntries(['connect','stop','value','unit','status'].map(k=>[k,{...eventTarget(),disabled:false,textContent:''}]));
 const disclosure={...eventTarget(),open:true};
 const root={ownerDocument:doc,querySelector:key=>nodes[key.slice(10,-1)],closest:()=>disclosure};
 let options,stops=0,calls=0;
 const fake={connected:false,async connect(){calls++;this.connected=true;options.onStatus('connected');options.onReading({basis:'ppfd',unit:'µmol/m²/s',value:800});options.onStatus('instrument-reported');return true},stop(key='disconnected'){stops++;this.connected=false;options.onReading(null);options.onStatus(key)}};
 const ui=mountExternalMeterUI(root,{doc,win,bluetooth:{requestDevice(){}},createMeter:o=>{options=o;return fake}});
 return {win,doc,nodes,disclosure,ui,fake,get stops(){return stops},get calls(){return calls},report:(r,k)=>{options.onReading(r);options.onStatus(k)}};
}
const f=fixture();
assert.equal(f.nodes.connect.disabled,false);
assert.equal(f.nodes.stop.disabled,true);
assert.equal(f.nodes.value.textContent,'—');
await f.nodes.connect.emit('click');
assert.equal(f.calls,1);
assert.equal(f.nodes.connect.disabled,true);
assert.equal(f.nodes.stop.disabled,false);
assert.equal(f.nodes.value.textContent,'800');
assert.match(f.nodes.unit.textContent,/PPFD/);
assert.match(f.nodes.status.textContent,/not independently verified/);
f.report(null,'reading-expired');
assert.equal(f.nodes.value.textContent,'—');
assert.match(f.nodes.status.textContent,/expired/);
f.doc.emit('lightlab:viewchange',{detail:{view:'meter'}});
assert.equal(f.fake.connected,false);
assert.equal(f.nodes.connect.disabled,false);
assert.equal(f.nodes.stop.disabled,true);
await f.nodes.connect.emit('click');
f.disclosure.open=false;f.disclosure.emit('toggle');
assert.equal(f.fake.connected,false);
await f.nodes.connect.emit('click');
f.doc.hidden=true;f.doc.emit('visibilitychange');
assert.equal(f.fake.connected,false);
await f.nodes.connect.emit('click');
f.win.emit('pagehide');
assert.equal(f.fake.connected,false);
f.ui.dispose();
assert.equal(f.nodes.connect.disabled,true);
assert.equal(f.nodes.stop.disabled,true);
assert.equal(f.doc.events.size,0);
assert.equal(f.win.events.size,0);
assert.equal(f.disclosure.events.size,0);
const g=fixture(false);
assert.equal(g.nodes.connect.disabled,true);
assert.match(g.nodes.status.textContent,/unavailable/);
g.doc.emit('lightlab:viewchange',{detail:{view:'meter'}});
assert.match(g.nodes.status.textContent,/unavailable/);
await g.nodes.connect.emit('click');
assert.equal(g.calls,0);
console.log('External meter UI lifecycle assertions passed');
