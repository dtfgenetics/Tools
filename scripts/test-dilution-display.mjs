import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const html=fs.readFileSync('site/public-route-patch/dilution-calculator/index.html','utf8');
const start=html.indexOf('\nfunction values()');
const end=html.indexOf('\nfunction normalizePlan(');
const runtime=html.slice(start,end);
const esc=String;
function view(overrides={}){
 const record={valid:true,c1:1000,c2:0.1,v2:1,unit:'L',v1:0.0001,diluent:0.9999,ratio:10000,steps:1,serial:[{from:1000,to:0.1,stockVolume:0.0001,diluentVolume:0.9999}],...overrides};
 const context={THC:{esc,fmt:(n,p)=>Number(Number(n).toFixed(p)).toLocaleString('en-US',{maximumFractionDigits:p})},valuesFixture:()=>record,
  dilOut:{},diluentOut:{},serialRows:{},serialStatus:{},dilutionRows:{},saveDilution:{},saveDilutionGrowLens:{},plans:[{...record,at:'2026-12-20T00:00:00Z'}]};
 vm.runInNewContext(runtime+'\nvalues=valuesFixture;render();draw();',context);
 return context;
}

test('small nonzero values stay visible in preview, every serial step and saved history',()=>{
 const viewState=view({c2:0.0002,v1:2e-7,serial:[{from:1000,to:0.0002,stockVolume:2e-7,diluentVolume:1} ]});
 assert.match(viewState.dilOut.innerHTML,/>2e-7 L stock</);
 assert.match(viewState.serialRows.innerHTML,/>0\.0002</);
 assert.match(viewState.serialRows.innerHTML,/>2e-7 L</);
 assert.match(viewState.dilutionRows.innerHTML,/>2e-7 L</);
});

test('true zero is still zero and zero target explains the absence of serial steps',()=>{
 const v=view({c2:0,v1:0,diluent:1,ratio:null,serial:[]});
 assert.match(v.dilOut.innerHTML,/>0 L stock</);
 assert.match(v.serialStatus.textContent,/zero target/i);
 assert.equal(v.serialRows.innerHTML,'');
});

test('equal or invalid inputs do not retain misleading serial messages',()=>{
 const equal=view({c2:1000,v1:1,diluent:0,ratio:1,serial:[]});
 assert.match(equal.serialStatus.textContent,/already matches/i);
 const invalid=view({valid:false,error:'Enter a valid volume.'});
 assert.equal(invalid.serialStatus.textContent,'');
 assert.equal(invalid.saveDilution.disabled,true);
});
