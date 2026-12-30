import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {leafVpd,dewPoint,dliFromPpfd} from '../site/public-route-patch/assets/thc-cultivation-math-v1.mjs';
const path='site/public-route-patch/environment-control/index.html';
const source=readFileSync(path,'utf8');
const required=['et','erh','leaf','ppfd','photo','root'];
const fixture={et:26,erh:60,leaf:24,ppfd:0,photo:0,root:0,co2:'',vpdLow:0,vpdHigh:1.6,rhHigh:75,dewMargin:0};
const fields={...fixture};
let snippet='';
for(const name of ['manualNumber','values','normalizeGuardrails','guardrails','normalizeGuardrailProfile','normalizeEnvironmentRecord','alertMessages']){
  const start=source.indexOf('\nfunction '+name+'(');
  if(start<0)continue;
  const end=source.slice(start+1).search(/\n(?:function |let history=)/);
  snippet+=source.slice(start, end<0?undefined:start+end+1);
}
const env=runInNewContext(snippet+';({values,guardrails,normalizeEnvironmentRecord,normalizeGuardrailProfile})',{$:id=>({value:String(fields[id]??'')}),leafVpd,dewPoint,dliFromPpfd});

test('manual readings start empty and deleting any required value cannot save an invented zero',()=>{
 for(const id of required){
  assert.doesNotMatch(new RegExp('<input[^>]+id="'+id+'"[^>]*>').exec(source)[0],/\bvalue=/);
  fields[id]='';
  assert.equal(env.values().valid,false,id);
  fields[id]=fixture[id];
 }
 assert.equal(env.values().valid,true);
 assert.equal(env.values().dli,0);
 assert.equal(env.values().co2,null);
});

test('guardrails distinguish missing numbers from entered zero',()=>{
 fields.vpdLow='';
 assert.equal(env.guardrails().valid,false);
 fields.vpdLow=0;
 assert.equal(env.guardrails().valid,true);
 assert.equal(env.normalizeGuardrailProfile({...fixture,vpdLow:null}),null);
 assert.equal(env.normalizeGuardrailProfile({...fixture,dewMargin:' ' }),null);
});

test('saved readings reject missing or invalid fields without losing valid zero values',()=>{
 const reading={at:'2026-12-20T00:00:00Z',period:'day',t:26,rh:60,l:24,p:0,ph:0,root:0,co2:null,guardrails:fixture};
 for(const [field,value] of [['p',''],['root',null],['ph',false],['co2',true]])assert.equal(env.normalizeEnvironmentRecord({...reading,[field]:value}),null);
 assert.equal(env.normalizeEnvironmentRecord(reading).dli,0);
 assert.equal(env.normalizeEnvironmentRecord(reading).co2,null);
 assert.equal(env.normalizeEnvironmentRecord({...reading,co2:0}).co2,0);
});
