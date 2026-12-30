import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const js=readFileSync(new URL('../site/public-route-patch/terpene-atlas/terpene-atlas-v1.js',import.meta.url),'utf8');
const section=js.slice(js.indexOf('function buildCompareOptions()'),js.indexOf('function compareCard('));
const eventHandlers=js.slice(js.indexOf("$('[data-compare-a]').addEventListener"),js.indexOf("load().catch("));
const selects=[{value:''},{value:''}];
const callbacks={};
const makeControl=(name,node)=>Object.assign(node,{addEventListener:(type,handler)=>{callbacks[name+type]=handler;}});
const nodes={
  '[data-compare-a]':makeControl('a',selects[0]),
  '[data-compare-b]':makeControl('b',selects[1]),
  '[data-copy-compare]':makeControl('copy',{disabled:true}),
  '[data-compare-status]':{textContent:''},
};
let rendered,copied;
const ids=['alpha','beta','gamma'];
const context={
  $:s=>nodes[s], esc:String, state:{catalog:{compounds:ids.map(id=>({id,canonicalName:id}))}},
  URL,URLSearchParams,location:new URL('https://example.test/terpene-atlas/?keep=1&compareA=beta&compareB=beta#compare'),
  renderCompare:()=>{rendered=selects.map(x=>x.value);},
  navigator:{clipboard:{writeText:async value=>{copied=value;}}},
};
context.history={replaceState:(_state,_title,path)=>{context.location=new URL(path,context.location);}};
const sync=js.slice(js.indexOf('function syncCompareUrl()'),js.indexOf('function renderCompare()'));
const compare=runInNewContext(section+sync+eventHandlers+'\n({buildCompareOptions})',context);
compare.buildCompareOptions();
assert.deepEqual(selects.map(x=>x.value),['beta','alpha']);
selects[0].value='alpha';
callbacks.achange();
assert.deepEqual(rendered,['alpha','beta'],'Selecting the other compound must swap the pair, not render and bookmark duplicates');
selects[1].value='gamma';
callbacks.bchange();
assert.deepEqual(rendered,['alpha','gamma']);
context.location=new URL(context.location);
compare.buildCompareOptions();
assert.deepEqual(selects.map(x=>x.value),['alpha','gamma'],'Refreshing the bookmark must preserve the displayed pair');
context.location.searchParams.set('compound','beta');
context.location.hash='#explorer';
await callbacks.copyclick();
const shared=new URL(copied);
assert.equal(shared.hash,'#compare');
assert.equal(shared.searchParams.get('compound'),null);
assert.equal(shared.searchParams.get('keep'),'1');
assert.equal(shared.searchParams.get('compareA'),'alpha');
assert.equal(shared.searchParams.get('compareB'),'gamma');
console.log('Terpene Atlas comparison passed: distinct pair, swap, bookmark replay and comparison-only share link.');
