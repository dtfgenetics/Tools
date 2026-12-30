import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
const src = readFileSync(new URL('../site/public-route-patch/atlas/study/study.js', import.meta.url), 'utf8');
const settle = () => new Promise(resolve => setImmediate(resolve));

async function fixture({ initial, denyRead = false, denyReset = false, denyFetch = false } = {}) {
  const nodes = new Map();
  for (const key of ['paths-root', 'visited', 'completed', 'paths', 'export', 'reset', 'storage-status']) {
    nodes.set('[data-'+key+']', {
      addEventListener(_event, handler) { this.click = handler; },
      querySelector() {return {addEventListener() {}};},
    });
  }
  const node = key => nodes.get('[data-'+key+']');
  let stored = initial;
  const systems = [{id:'roots',title:'Roots',route:'/atlas/roots/'},{id:'stems',title:'Stems',route:'/atlas/stems/'}];
  const paths = [{id:'foundations',title:'Foundations',systems:['roots','stems']}];
  runInNewContext(src,{
    document:{querySelector: key=>nodes.get(key)},
    addEventListener(){}, confirm:()=>true,
    localStorage:{
      getItem(){if(denyRead)throw Error('read blocked');return stored;},
      removeItem(){if(denyReset)throw Error('reset blocked');stored=null;},
    },
    fetch:async url=>({ok:!denyFetch,json:async()=>url.includes('systems')?{systems}:{paths}}),
  });
  await settle();
  return {node, key:()=>stored};
}

test('visited count does not substitute for completion, and next link skips only completed systems', async()=>{
  const {node}=await fixture({initial:'{"visited":["roots","stems"],"completed":["roots"]}'});
  assert.equal(node('visited').textContent,2);
  assert.equal(node('completed').textContent,1);
  assert.match(node('paths-root').innerHTML,/href="\/atlas\/stems\/"[^>]*>Continue: Stems/);
  assert.match(node('paths-root').innerHTML,/aria-label="Foundations progress"/);
});

test('all complete removes the continue link and marks the path finished', async()=>{
  const {node}=await fixture({initial:'{"visited":["roots","stems"],"completed":["roots","stems"]}'});
  assert.equal(node('paths').textContent,1);
  assert.match(node('paths-root').innerHTML,/Path complete/);
  assert.doesNotMatch(node('paths-root').innerHTML,/Continue:/);
});

test('inaccessible or malformed progress is unknown, never a zero result or empty download', async()=>{
  for(const opts of [{denyRead:true},{initial:'{"visited":1,"completed":[]}'},{initial:'not-json'}]){
    const {node}=await fixture(opts);
    assert.equal(node('visited').textContent,'—');
    assert.equal(node('export').disabled,true);
    assert.equal(node('reset').disabled,true);
    assert.match(node('paths-root').innerHTML,/href="\/atlas\/roots\/"/);
    assert.match(node('storage-status').textContent,/could not be read/);
  }
});

test('blocked reset keeps the guides and the previously saved state', async()=>{
  const initial='{"visited":["roots"],"completed":["roots"]}';
  const {node,key}=await fixture({initial,denyReset:true});
  node('reset').click();
  assert.equal(key(),initial);
  assert.match(node('storage-status').textContent,/Could not reset/);
  assert.match(node('paths-root').innerHTML,/href="\/atlas\/stems\/"/);
});
