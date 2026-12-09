import assert from 'node:assert/strict';
import {createGuidedSurvey} from '../site/public-route-patch/assets/thc-light-lab-guided-map-v1.mjs';
function checks(assert,create){
 const s=create(3,3,'quantum','setup');assert(!!s);assert(s.state().next.index===0);
 const take=(index,value,extra={})=>s.capture({index,value,source:'quantum',setup:'setup',confirmed:true,...extra});
 assert(take(1,500)===null);assert(take(0,'500')===null);assert(take(0,NaN)===null);assert(take(0,3001)===null);assert(take(0,500,{confirmed:false})===null);assert(take(0,500,{source:'estimate'})===null);assert(take(0,500,{setup:'changed'})===null);
 for(const index of [0,1,2,5,4,3,6,7,8]){assert(s.state().next.index===index);assert(!!take(index,index===0?0:400+index))}
 assert(s.state().complete);assert(s.state().values[0]===0);assert(s.state().values[5]===405);assert(take(8,500)===null);
 const copy=s.state();copy.values[0]=100;assert(s.state().values[0]===0);
 assert(s.undo().next.index===8);assert(s.state().values[8]===null);assert(!!take(8,600));
 assert(create(2,3,'quantum','x')===null);assert(create(3,10,'quantum','x')===null);assert(create(3,3,'epar','x')===null);assert(create(3,3,'quantum','')===null);
}
let n=0;checks(x=>{assert.ok(x,'guided assertion '+(n+1));n++},createGuidedSurvey);console.log(n+' guided map assertions passed');
