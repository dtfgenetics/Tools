import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../site/public-route-patch/fertigation-lab/index.html',import.meta.url),'utf8');
for(const token of [
  '/assets/thc-workflow-core-v1.mjs',
  'Guided mix workflow',
  'Build / restart mix workflow',
  'thc-fertigation-mix-workflow-v1',
  'recipeMixSteps(currentMixProducts())',
  'function currentMixProducts()',
  'function buildMixWorkflow()',
  'function restoreMixWorkflow(',
  'data-mix-workflow-step',
  'progress(mixWorkflow)'
])assert.ok(html.includes(token),'Fertigation guided mix missing '+token);
console.log('Fertigation guided mix integration ok');

const {runInNewContext}=await import('node:vm');
const core=await import('../site/public-route-patch/assets/thc-workflow-core-v1.mjs');
const fields=new Map();
const $=id=>{if(!fields.has(id))fields.set(id,{value:id==='rp1n'?'Test product':id==='rp1g'?'10':''});return fields.get(id)};
const region=()=>({innerHTML:'',addEventListener(_,fn){this.change=fn}});
const seed={volumeL:100, sourceWater:{N:0}, targets:{N:10}};
let saved=null;
const ctx={...core,$,recipeNutrients:['N'],mixWorkflow:null,mixWorkflowKey:'mix',mixWorkflowSteps:region(),mixWorkflowProgress:region(),
  startMixWorkflow:{},resetMixWorkflow:{},esc:String,
  THC:{num:id=>Number($(id).value),load:()=>saved,save:(_,value)=>{saved=value;return true}},
  normalizeFertigationRecipe:x=>x,
  currentRecipe:()=>({...seed,products:[{name:$('rp1n').value,g:Number($('rp1g').value),N:10}]})};
runInNewContext(html.slice(html.indexOf('function currentMixProducts()'),html.indexOf('function currentMixRecord()')),ctx);
ctx.buildMixWorkflow();
const toggle={target:{closest:()=>({dataset:{mixWorkflowStep:'add-1'},checked:true})}};
ctx.mixWorkflowSteps.change(toggle);
assert.deepEqual([...saved.completedIds],['add-1']);
$('rp1g').value='20';
ctx.renderMixWorkflow();
assert.equal(ctx.mixWorkflowSteps.innerHTML,'','editing the dose must hide old completion controls');
assert.match(ctx.mixWorkflowProgress.innerHTML,/does not match/);
ctx.restoreMixWorkflow();
assert.equal(ctx.mixWorkflowSteps.innerHTML,'','reload must not reattach old progress to changed dose');
$('rp1g').value='10';
ctx.restoreMixWorkflow();
assert.match(ctx.mixWorkflowSteps.innerHTML,/data-mix-workflow-step="add-1" checked/,'matching recipe resumes');
seed.volumeL=200;
ctx.renderMixWorkflow();
assert.equal(ctx.mixWorkflowSteps.innerHTML,'','new batch volume also suspends old progress');
ctx.buildMixWorkflow();
assert.deepEqual([...saved.completedIds],[],'explicit restart never inherits checkmarks');
delete saved.recipeKey;
ctx.restoreMixWorkflow();
assert.equal(ctx.mixWorkflowSteps.innerHTML,'','legacy workflow with unknown recipe stays inactive');
