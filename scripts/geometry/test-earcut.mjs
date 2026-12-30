import assert from 'node:assert/strict';
import test from 'node:test';
import earcut, {deviation} from './vendor/earcut/earcut.mjs';

test('concave anatomy cross-section preserves area',()=>{
 const p=[0,0,4,0,4,4,2,2,0,4]; const t=earcut(p);
 assert.equal(t.length,9); assert.ok(t.every(i=>Number.isInteger(i)&&i>=0&&i<5)); assert.ok(deviation(p,null,2,t)<1e-10);
});
test('vascular lumen remains open',()=>{
 const p=[0,0,6,0,6,6,0,6,2,2,2,4,4,4,4,2]; const t=earcut(p,[4]);
 assert.equal(t.length,24); assert.ok(deviation(p,[4],2,t)<1e-10);
 for(let i=0;i<t.length;i+=3){const ids=t.slice(i,i+3); const x=ids.reduce((a,j)=>a+p[j*2],0)/3;const y=ids.reduce((a,j)=>a+p[j*2+1],0)/3;assert.ok(!(x>2&&x<4&&y>2&&y<4));}
});
