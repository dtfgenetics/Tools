import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const atlas = new URL('../site/public-route-patch/atlas/', import.meta.url);
const source = readFileSync(new URL('atlas-3d-bootstrap.js', atlas), 'utf8');
const hotspots = JSON.parse(readFileSync(new URL('data/hotspots-v4.json', atlas), 'utf8'));
function fixture() {
  const stub = () => Object.assign(new EventTarget(), { dataset: {}, classList: { add() {} }, textContent: '' });
  const host = stub(), fallback = stub(), root = stub(), leaf = stub(), title = stub(), copy = stub(), kicker = stub(), link = stub();
  root.dataset.plantFocus = 'root-system';
  leaf.dataset.plantFocus = 'leaf-module';
  fallback.querySelector = () => null;
  const selectors = {
    '[data-plant-3d]': host, '[data-plant-fallback]': fallback,
    '[data-inspector-title]': title, '[data-inspector-copy]': copy,
    '[data-inspector-kicker]': kicker, '[data-inspector-link]': link
  };
  const window = new EventTarget();
  let requests = 0;
  vm.runInNewContext(source, {
    document: { querySelector: selector => selectors[selector] ?? null, querySelectorAll: () => [root, leaf] },
    navigator: { userAgent: 'HeadlessChrome', webdriver: true },
    window,
    URLSearchParams,
    fetch: async url => {
      assert.equal(url, '/atlas/data/hotspots-v4.json');
      requests++;
      return { ok: true, json: async () => hotspots };
    }
  });
  return { host, fallback, root, leaf, title, copy, link, window, requests: () => requests };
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
  const canvas = { addEventListener: (name, handler) => listeners.set(name, handler) };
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
  const context = { canvas, controls, camera, cameraGoal:{},targetGoal:{},pointerDown:null, resetView(){},hitTest(){throw new Error('cancelled gesture must not select');} };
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
  listeners.get('pointercancel')(pointer);
  listeners.get('pointerup')(pointer);
  assert.equal(context.pointerDown,null);
  listeners.get('pointerdown')(pointer);
  listeners.get('pointerup')({...pointer,pointerId:2});
  assert.equal(context.pointerDown.id,1);
  listeners.get('pointerdown')({...pointer,isPrimary:false,pointerId:2});
  assert.equal(context.pointerDown,null);
});


test('Atlas graphics loss pauses rendering and restores controls only after a successful frame', () => {
  const rendererSource = readFileSync(new URL('atlas-3d-v4.js', atlas), 'utf8');
  const start = rendererSource.indexOf('  let contextLost = false;');
  const end = rendererSource.indexOf('  renderer.setAnimationLoop(', start);
  assert.ok(start >= 0 && end > start);
  const listeners = new Map();
  const status = [];
  let fail = true, renders = 0;
  const ctx = {
    canvas: { addEventListener: (name, handler) => listeners.set(name, handler) },
    host: { dataset: { controlsReady: 'true', renderState: 'ready' } },
    controls: { enabled: true }, fallback: { hidden: true },
    pointerDown: {}, cameraGoal: {}, targetGoal: {}, disposed: false,
    renderer: { render() { renders++; if (fail) throw Error('simulated graphics failure'); } },
    scene: {}, camera: {}, specimen: { label: 'Specimen' },
    console: { warn() {} }, setStatus: (...args) => status.push(args)
  };
  vm.runInNewContext(rendererSource.slice(start, end), ctx);
  let prevented = false;
  listeners.get('webglcontextlost')({ preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(ctx.controls.enabled, false);
  assert.equal(ctx.fallback.hidden, false);
  assert.equal(ctx.host.dataset.controlsReady, 'false');
  assert.equal(ctx.pointerDown, null);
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
