import test from 'node:test';
import assert from 'node:assert/strict';
import {buildRegionIndex} from './geometry/region-index.mjs';
test('partitioned anatomy regions match brute force including boundaries',()=>{
 const regions=Array.from({length:64},(_,i)=>({id:'region-'+i,min:[i,i%4,-1],max:[i+2,i%4+2,1]}));
 const index=buildRegionIndex(regions,{leafSize:2});
 for(let x=-1;x<67;x+=.5)for(let y=0;y<6;y++){
 const p=[x,y,0];assert.deepEqual(index.queryPoint(p),regions.filter(r=>p.every((v,j)=>v>=r.min[j]&&v<=r.max[j])).map(r=>r.id));}
});
test('empty, coincident, inclusive and immutable input',()=>{
 assert.deepEqual(buildRegionIndex([]).queryPoint([0,0,0]),[]);
 const a={id:'a',min:[0,0,0],max:[1,1,1]},b={...a,id:'b'};const index=buildRegionIndex([a,b],{leafSize:1});a.min[0]=99;
 assert.deepEqual(index.queryPoint([0,1,1]),['a','b']);assert.deepEqual(index.queryPoint([2,1,1]),[]);
});
test('reject malformed region and point',()=>{
 assert.throws(()=>buildRegionIndex([{id:'a',min:[2,0,0],max:[1,1,1]}]),TypeError);
 assert.throws(()=>buildRegionIndex([{id:'a',min:[0,0,0],max:[1,1,1]},{id:'a',min:[0,0,0],max:[1,1,1]}]),TypeError);
 assert.throws(()=>buildRegionIndex([]).queryPoint([NaN,0,0]),TypeError);
});
