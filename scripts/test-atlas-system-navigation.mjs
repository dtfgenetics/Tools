import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const dir = new URL('../site/public-route-patch/atlas/', import.meta.url);
const runtime = readFileSync(new URL('atlas-v3.js', dir), 'utf8');
const data = JSON.parse(readFileSync(new URL('data/systems.json', dir)));
class Element extends EventTarget {
  value = '';
  innerHTML = '';
  style = {};
  dataset = {};
  attributes = new Map();
  classList = { toggle: (_, active) => { this.active = active; } };
  setAttribute(key, value) { this.attributes.set(key, value); }
}
async function mount(location = '/atlas/', { compare = true } = {}) {
  let url = new URL(location, 'https://atlas.example');
  const controls = Object.fromEntries([
    'system-grid', 'empty', 'atlas-search', 'result-count',
    ...(compare ? ['compare-system-a', 'compare-system-b', 'system-compare'] : []),
  ].map(key => [key, new Element()]));
  const filters = Object.fromEntries(['All', 'Anatomy', 'Physiology'].map(key => [key, new Element()]));
  Object.entries(filters).forEach(([category, el]) => { el.dataset.category = category; });
  const historyState = { origin: 'fixture' };
  const history = { state: historyState, replaceState(value, _, next) {
    this.state = value;
    url = new URL(next, url);
  } };
  const window = new EventTarget();
  const errors = [];
  vm.runInNewContext(runtime, {
    document: {
      querySelector: selector => controls[selector.slice(6, -1)] ?? null,
      querySelectorAll: selector => selector === '[data-category]' ? Object.values(filters) : [],
    },
    get location() { return url; },
    window, URL, URLSearchParams, history,
    console: { error: error => errors.push(error.message) },
    fetch: async () => ({ ok: true, json: async () => data }),
  });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(errors, []);
  return {
    search: controls['atlas-search'], left: controls['compare-system-a'],
    right: controls['compare-system-b'], comparison: controls['system-compare'],
    filters, history, historyState, url: () => url,
    navigate: path => { url = new URL(path, url); window.dispatchEvent(new Event('popstate')); },
  };
}
const event = type => new Event(type);

test('system search and category filters preserve anatomy, viewer, anchor, and history state', async () => {
  const app = await mount('/atlas/?anatomy=root-crown&scale=whole-plant&representation=direct-3d&atlas3d=1#anatomy-index');
  app.search.value = 'roots';
  app.search.dispatchEvent(event('input'));
  app.filters.Anatomy.dispatchEvent(event('click'));
  const url = app.url();
  assert.equal(url.searchParams.get('q'), 'roots');
  assert.equal(url.searchParams.get('category'), 'Anatomy');
  assert.equal(url.searchParams.get('anatomy'), 'root-crown');
  assert.equal(url.searchParams.get('scale'), 'whole-plant');
  assert.equal(url.searchParams.get('representation'), 'direct-3d');
  assert.equal(url.searchParams.get('atlas3d'), '1');
  assert.equal(url.hash, '#anatomy-index');
  assert.equal(app.history.state, app.historyState);
  assert.equal(app.filters.Anatomy.attributes.get('aria-pressed'), 'true');
  assert.equal(app.filters.All.attributes.get('aria-pressed'), 'false');
});

test('selecting the other comparison system swaps the two distinct cards and survives reload', async () => {
  const app = await mount('/atlas/#compare-systems');
  app.left.value = 'leaf-module';
  app.left.dispatchEvent(event('change'));
  assert.deepEqual([app.left.value, app.right.value], ['leaf-module', 'root-system']);
  const reload = await mount(app.url().href);
  assert.deepEqual([reload.left.value, reload.right.value], ['leaf-module', 'root-system']);
  assert.match(reload.comparison.innerHTML, /Leaf System[\s\S]*Root System/);
  assert.equal(reload.url().hash, '#compare-systems');
  reload.right.value = 'leaf-module';
  reload.right.dispatchEvent(event('change'));
  assert.deepEqual([reload.left.value, reload.right.value], ['root-system', 'leaf-module']);
  assert.equal(reload.url().search, '');
});

test('back navigation restores search, pressed category, and both comparison controls', async () => {
  const app = await mount('/atlas/?q=resin&category=Anatomy&compareA=flower-anatomy&compareB=trichomes-resin');
  assert.equal(app.search.value, 'resin');
  assert.equal(app.filters.Anatomy.attributes.get('aria-pressed'), 'true');
  assert.equal(app.right.value, 'trichomes-resin');
  app.navigate('/atlas/?category=unknown&compareA=unknown#systems');
  assert.equal(app.search.value, '');
  assert.equal(app.filters.All.attributes.get('aria-pressed'), 'true');
  assert.deepEqual([app.left.value, app.right.value], ['root-system', 'leaf-module']);
});

test('partial pages do not delete comparison parameters when the selector pair is absent', async () => {
  const app = await mount('/atlas/?compareA=flower-anatomy&compareB=trichomes-resin', { compare: false });
  app.search.value = 'resin';
  app.search.dispatchEvent(event('input'));
  assert.equal(app.url().searchParams.get('compareA'), 'flower-anatomy');
  assert.equal(app.url().searchParams.get('compareB'), 'trichomes-resin');
});
