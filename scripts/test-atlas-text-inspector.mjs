import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import {createAtlasTapTracker} from '../site/public-route-patch/atlas/anatomy-explorer/atlas-tap-tracker.mjs';
import { attachContextRecovery } from '../site/public-route-patch/atlas/atlas-context-recovery-v1.js';

const atlas = new URL('../site/public-route-patch/atlas/', import.meta.url);
const source = readFileSync(new URL('atlas-3d-bootstrap.js', atlas), 'utf8');
const hotspots = JSON.parse(readFileSync(new URL('data/hotspots-v4.json', atlas), 'utf8'));
function fixture({ search = '', read = async () => ({ ok: true, json: async () => hotspots }) } = {}) {
  const stub = () => Object.assign(new EventTarget(), {
    dataset: {}, classList: { add() {} }, textContent: '',
    getAttribute(name) { return this[name] ?? null; },
    setAttribute(name, value) { this[name] = value; },
    removeAttribute(name) { delete this[name]; }
  });
  const host = stub(), fallback = stub(), root = stub(), leaf = stub(), title = stub(), copy = stub(), kicker = stub(), link = stub();
  const reset = stub();
  title.textContent = 'Select a structure';
  copy.textContent = 'Select a plant structure to inspect it.';
  kicker.textContent = 'Interactive anatomy';
  link.href = '#systems';
  link.textContent = 'Explore all plant systems →';
  root.dataset.plantFocus = 'root-system';
  leaf.dataset.plantFocus = 'leaf-module';
  fallback.querySelector = () => null;
  const selectors = {
    '[data-plant-3d]': host, '[data-plant-fallback]': fallback, '[data-plant-reset]': reset,
    '[data-inspector-title]': title, '[data-inspector-copy]': copy,
    '[data-inspector-kicker]': kicker, '[data-inspector-link]': link
  };
  const window = new EventTarget();
  window.location = { search };
  const selections = [];
  window.addEventListener('plant-atlas:selection', event => selections.push(event.detail.id));
  class CustomEvent extends Event { constructor(type, options = {}) { super(type, options); this.detail = options.detail; } }
  let requests = 0;
  vm.runInNewContext(source, {
    document: { querySelector: selector => selectors[selector] ?? null, querySelectorAll: () => [root, leaf] },
    navigator: { userAgent: 'HeadlessChrome', webdriver: true },
    window,
    URLSearchParams, CustomEvent,
    fetch: async url => {
      assert.equal(url, '/atlas/data/hotspots-v4.json');
      requests++;
      return read();
    }
  });
  return { host, fallback, root, leaf, title, copy, kicker, link, reset, window, selections, requests: () => requests };
}
const flush = () => new Promise(resolve => setImmediate(resolve));

test('anatomy buttons populate the inspector without WebGL or navigation', async () => {
  const f = fixture();
  assert.equal(f.fallback.hidden, false);
  assert.equal(f.requests(), 0, 'do not fetch anatomy until someone uses the inspector');
  f.root.dispatchEvent(new Event('click'));
  await flush();
  assert.equal(f.title.textContent, 'Root system');
  assert.equal(f.link.href, '/atlas/root-system/');
  assert.ok(f.copy.textContent.includes('rhizosphere'));
});

test('tour and fine-structure selections work; rapid changes keep the latest choice', async () => {
  const f = fixture();
  f.root.dispatchEvent(new Event('click'));
  f.window.dispatchEvent(Object.assign(new Event('plant-atlas:focus'), { detail: { id: 'root-tip' } }));
  await flush();
  assert.equal(f.title.textContent, 'Root tips');
  assert.equal(f.link.href, '/atlas/root-system/');
  f.window.dispatchEvent(Object.assign(new Event('plant-atlas:focus'), { detail: { id: 'not-a-structure' } }));
  await flush();
  assert.equal(f.title.textContent, 'Root tips');
  assert.equal(f.requests(), 1);
});

test('never overwrite the active 3D renderer inspector', async () => {
  const f = fixture();
  f.root.dispatchEvent(new Event('click'));
  f.host.dataset.renderState = 'ready';
  f.host.dataset.controlsReady = 'true';
  f.title.textContent = '3D renderer owns the inspector';
  f.leaf.dispatchEvent(new Event('click'));
  await flush();
  assert.equal(f.title.textContent, '3D renderer owns the inspector');
});


test('reset restores the text inspector without requesting new data', async () => {
  const f = fixture();
  f.root.dispatchEvent(new Event('click'));
  await flush();
  assert.equal(f.title.textContent, 'Root system');
  f.reset.dispatchEvent(new Event('click'));
  assert.equal(f.title.textContent, 'Select a structure');
  assert.equal(f.kicker.textContent, 'Interactive anatomy');
  assert.equal(f.copy.textContent, 'Select a plant structure to inspect it.');
  assert.equal(f.link.href, '#systems');
  assert.equal(f.link.textContent, 'Explore all plant systems →');
  assert.equal(f.requests(), 1);
});

test('a pending text selection cannot undo a reset', async () => {
  let finish;
  const f = fixture({ read: () => new Promise(resolve => { finish = resolve; }) });
  f.root.dispatchEvent(new Event('click'));
  f.reset.dispatchEvent(new Event('click'));
  finish({ ok: true, json: async () => hotspots });
  await flush();
  assert.equal(f.title.textContent, 'Select a structure');
  f.leaf.dispatchEvent(new Event('click'));
  await flush();
  assert.equal(f.link.href, '/atlas/leaf-module/');
  assert.equal(f.requests(), 1, 'the reset leaves successfully fetched anatomy data reusable');
});

test('reset clears an error and the next structure can retry the data', async () => {
  let attempts = 0;
  const f = fixture({ read: async () => ++attempts === 1
    ? { ok: false, status: 503 }
    : { ok: true, json: async () => hotspots } });
  f.root.dispatchEvent(new Event('click'));
  await flush();
  assert.equal(f.title.textContent, 'Structure preview unavailable');
  f.reset.dispatchEvent(new Event('click'));
  assert.equal(f.title.textContent, 'Select a structure');
  f.leaf.dispatchEvent(new Event('click'));
  await flush();
  assert.equal(f.link.href, '/atlas/leaf-module/');
  assert.equal(f.requests(), 2);
});

test('reset leaves the active graphics inspector to the renderer', () => {
  const f = fixture();
  f.host.dataset.controlsReady = 'true';
  f.title.textContent = 'Renderer-owned inspector';
  f.reset.dispatchEvent(new Event('click'));
  assert.equal(f.title.textContent, 'Renderer-owned inspector');
  assert.equal(f.requests(), 0);
});

test('explicit browser qualification bypasses only the static audit shortcut', () => {
  const policy = source.slice(0, source.indexOf('function announceTextMode'));
  for (const [userAgent, webdriver, search, expected] of [
    ['HeadlessChrome', true, '', true],
    ['Lighthouse', false, '', true],
    ['Chrome', false, '', false],
    ['Chrome', true, '?atlas3d=1', false],
    ['HeadlessChrome', true, '?atlas3d=0', true],
    ['HeadlessChrome', true, '?other=atlas3d%3D1', true],
    ['HeadlessChrome', true, '?atlas3d=1', false]
  ]) {
    assert.equal(vm.runInNewContext(policy + '\\nshouldUseStaticAuditMode()'.replace('\\n', '\n'), {
      navigator: { userAgent, webdriver }, window: { location: { search } }, URLSearchParams
    }), expected, search + ' / ' + userAgent);
  }
});


test('3D camera input cancels automatic motion and bounds keyboard zoom', () => {
  const renderer = readFileSync(new URL('atlas-3d-v4.js', atlas), 'utf8');
  const listeners = new Map();
  const canvas = { addEventListener: (name, handler) => listeners.set(name, handler), hasPointerCapture: () => false, setAttribute() {} };
  class Vector {
    constructor(x=0,y=0,z=0) { Object.assign(this,{x,y,z}); }
    clone() { return new Vector(this.x,this.y,this.z); }
    sub(v) { this.x-=v.x;this.y-=v.y;this.z-=v.z;return this; }
    add(v) { this.x+=v.x;this.y+=v.y;this.z+=v.z;return this; }
    copy(v) { Object.assign(this,v);return this; }
    length() { return Math.hypot(this.x,this.y,this.z); }
    setLength(n) { const scale=n/this.length();this.x*=scale;this.y*=scale;this.z*=scale;return this; }
  }
  const controls = { target:new Vector(), autoRotate:true,minDistance:2,maxDistance:10,update(){} };
  const camera = { position:new Vector(0,0,3) };
  const taps = createAtlasTapTracker(7);
  const context = { canvas, controls, camera, cameraGoal:{},targetGoal:{},taps, isTouch:true, resetView(){},hitTest(){throw new Error('cancelled gesture must not select');}, pinchPointers:new Map(), pinchMidpoint:null, pinchMid:()=>null, releasePinchPointer(){} };
  const start=renderer.indexOf("  canvas.addEventListener('pointerdown'");
  const end=renderer.indexOf('  focusButtons.forEach((button) => button.addEventListener',start);
  assert.ok(start>=0 && end>start);
  vm.runInNewContext(renderer.slice(start,end),context);
  const key = k => listeners.get('keydown')({key:k,preventDefault(){}});
  key('+');
  assert.equal(controls.autoRotate,false);
  assert.equal(context.cameraGoal,null);
  assert.equal(context.targetGoal,null);
  for(let i=0;i<40;i++)key('+');
  assert.ok(Math.abs(camera.position.length()-2)<1e-9);
  for(let i=0;i<40;i++)key('-');
  assert.ok(Math.abs(camera.position.length()-10)<1e-9);
  const pointer={isPrimary:true,button:0,pointerId:1,clientX:4,clientY:4};
  listeners.get('pointerdown')(pointer);
  listeners.get('pointermove')({...pointer,clientX:60});
  listeners.get('pointermove')(pointer);
  listeners.get('pointerup')(pointer);
  listeners.get('pointerdown')(pointer);
  listeners.get('pointercancel')(pointer);
  listeners.get('pointerup')(pointer);
  assert.equal(taps.active,false);
  listeners.get('pointerdown')(pointer);
  listeners.get('pointerup')({...pointer,pointerId:2});
  assert.equal(taps.active,true);
  listeners.get('pointerdown')({...pointer,isPrimary:false,pointerId:2});
  assert.equal(taps.active,true);
  listeners.get('pointerup')({...pointer,isPrimary:false,pointerId:2});
  listeners.get('pointerup')(pointer);
  assert.equal(taps.active,false);
  listeners.get('pointerdown')(pointer);
  listeners.get('lostpointercapture')(pointer);
  listeners.get('pointerup')(pointer);
  assert.equal(taps.active,false);
});


test('Atlas graphics loss pauses rendering and restores controls only after a successful frame', () => {
  const rendererSource = readFileSync(new URL('atlas-3d-v4.js', atlas), 'utf8');
  const start = rendererSource.indexOf('  let contextLost = false;');
  const end = rendererSource.indexOf('  renderer.setAnimationLoop(', start);
  assert.ok(start >= 0 && end > start);
  const listeners = new Map();
  const status = [];
  let fail = true, renders = 0;
  const taps = createAtlasTapTracker(7);
  taps.down({pointerId:1,clientX:0,clientY:0,isPrimary:true,button:0});
  const ctx = {
    canvas: { addEventListener: (name, handler) => listeners.set(name, handler) },
    host: { dataset: { controlsReady: 'true', renderState: 'ready' } },
    controls: { enabled: true }, fallback: { hidden: true },
    taps, cameraGoal: {}, targetGoal: {}, disposed: false,
    renderer: { render() { renders++; if (fail) throw Error('simulated graphics failure'); } },
    scene: {}, camera: {}, specimen: { label: 'Specimen' },
    attachContextRecovery, requestRender() {}, microscopy: { render() {} },
    console: { warn() {} }, setStatus: (...args) => status.push(args)
  };
  vm.runInNewContext(rendererSource.slice(start, end), ctx);
  let prevented = false;
  listeners.get('webglcontextlost')({ preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(ctx.controls.enabled, false);
  assert.equal(ctx.fallback.hidden, false);
  assert.equal(ctx.host.dataset.controlsReady, 'false');
  assert.equal(taps.active, false);
  assert.equal(ctx.cameraGoal, null);
  assert.equal(ctx.targetGoal, null);
  listeners.get('webglcontextrestored')();
  assert.equal(ctx.host.dataset.renderState, 'context-lost');
  assert.equal(ctx.controls.enabled, false);
  assert.equal(ctx.fallback.hidden, false);
  fail = false;
  listeners.get('webglcontextrestored')();
  assert.equal(ctx.host.dataset.renderState, 'ready');
  assert.equal(ctx.host.dataset.controlsReady, 'true');
  assert.equal(ctx.controls.enabled, true);
  assert.equal(ctx.fallback.hidden, true);
  listeners.get('webglcontextrestored')();
  assert.equal(renders, 2, 'ignore duplicate restoration events');
  assert.ok(rendererSource.includes('if (!active || disposed || contextLost) return;'));
});

test('text mode publishes only resolved selections and reset clears scale navigation', async () => {
  const f=fixture();
  f.leaf.dispatchEvent(new Event('click'));
  await flush();
  assert.deepEqual(f.selections,['leaf-module']);
  f.window.dispatchEvent(Object.assign(new Event('plant-atlas:focus'),{detail:{id:'not-a-structure'}}));
  await flush();
  assert.deepEqual(f.selections,['leaf-module']);
  f.reset.dispatchEvent(new Event('click'));
  assert.deepEqual(f.selections,['leaf-module','whole']);
});
test('return links restore the selected structure without WebGL',async()=>{
  const f=fixture({search:'?focus=leaf-module'});
  await flush();
  assert.equal(f.fallback.hidden,false);
  assert.equal(f.title.textContent,'Fan leaves');
  assert.deepEqual(f.selections,['leaf-module']);
  assert.equal(f.requests(),1);
});


test('shared Atlas tap classifier blocks the entire multi-pointer gesture and recovers on a fresh tap', () => {
  const e = (id=1,x=0,y=0,isPrimary=true,button=0) => ({pointerId:id,clientX:x,clientY:y,isPrimary,button});
  const t = createAtlasTapTracker(7);
  t.down(e()); assert.equal(t.up(e(1,3,4)),true);
  t.down(e()); t.move(e(1,20)); t.move(e()); assert.equal(t.up(e()),false);
  t.down(e()); assert.equal(t.up(e(1,8)),false);
  t.down(e()); t.move({...e(),getCoalescedEvents:()=>[e(1,30),e()]}); assert.equal(t.up(e()),false);
  t.down(e()); t.down(e(2,0,0,false)); assert.equal(t.up(e(2,0,0,false)),false); assert.equal(t.up(e()),false);
  t.down(e()); t.down(e(2,0,0,false)); t.cancel(e(1)); t.down(e(3)); assert.equal(t.up(e(3)),false); assert.equal(t.up(e(2,0,0,false)),false);
  t.down(e()); assert.equal(t.up(e(2)),false); assert.equal(t.active,true); t.cancel(e()); assert.equal(t.up(e()),false);
  t.down(e(1,0,0,true,2)); assert.equal(t.up(e()),false);
  t.down(e()); t.cancel(); assert.equal(t.active,false); assert.equal(t.up(e()),false);
  t.down(e()); assert.equal(t.up(e()),true);
  assert.throws(()=>createAtlasTapTracker(-1),RangeError);
});

test('whole-plant and emergency renderers discriminate genuine selection from drag, pinch, lost capture and right click', () => {
  for (const file of ['atlas-3d-v4.js','atlas-3d.js']) {
    const renderer = readFileSync(new URL(file, atlas),'utf8');
    const listeners = new Map(), selections = [];
    const taps = createAtlasTapTracker(7);
    const canvas = {
      addEventListener(name,handler){listeners.set(name,handler);},
      hasPointerCapture(){return false;}, style:{}
    };
    const context = {
      canvas, taps, controls:{enabled:true}, isTouch:true,
      pinchPointers:new Map(), pinchMidpoint:null, pinchMid:()=>null,
      releasePinchPointer(){},
      cameraGoal:null, targetGoal:null, hovered:null, tooltip:null,
      refreshHighlights(){}, clearHover(){},
      hitTest(){return {userData:{meta:{id:'leaf-module'}}};},
      focusSystem(id){selections.push(id);}
    };
    const start = renderer.indexOf("  canvas.addEventListener('pointerdown'");
    const end = renderer.indexOf(file === 'atlas-3d-v4.js' ? '  canvas.tabIndex' : '  focusButtons.forEach',start);
    assert.ok(start>=0 && end>start,file);
    vm.runInNewContext(renderer.slice(start,end),context);
    const e=(id=1,x=0,y=0,isPrimary=true,button=0)=>({pointerId:id,clientX:x,clientY:y,isPrimary,button});
    const emit=(name,event=e())=>listeners.get(name)(event);
    emit('pointerdown');emit('pointermove',e(1,50));emit('pointermove');emit('pointerup');
    emit('pointerdown');emit('pointerdown',e(2,0,0,false));emit('pointerup',e(2,0,0,false));emit('pointerup');
    emit('pointerdown');emit('pointercancel');emit('pointerup');
    emit('pointerdown');emit('lostpointercapture');emit('pointerup');
    emit('pointerdown');emit('pointerleave');emit('pointerup');
    emit('pointerdown');emit('blur');emit('pointerup');
    emit('pointerdown',e(1,0,0,true,2));emit('pointerup');
    assert.deepEqual(selections,[],file);
    emit('pointerdown');emit('pointerup',e(1,3,4));
    assert.deepEqual(selections,['leaf-module'],file);
  }
});
