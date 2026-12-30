import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const atlas = new URL('../site/public-route-patch/atlas/', import.meta.url);
const source = readFileSync(new URL('atlas-anatomy-index-v1.js', atlas), 'utf8');
const data = name => JSON.parse(readFileSync(new URL('data/' + name, atlas), 'utf8'));

async function mount(path = '/atlas/', { fail = false } = {}) {
  let location = new URL(path, 'https://atlas.example');
  let active;
  const state = { page: 'atlas' };
  const history = { state, replaceState(value, _, url) {
    this.state = value;
    location = new URL(url, location);
  } };
  class Node extends EventTarget {
    attributes = new Map();
    setAttribute(name, value) { this.attributes.set(name, value); }
    removeAttribute(name) { this.attributes.delete(name); }
    focus() { active = this; }
    click() { this.dispatchEvent(new Event('click')); }
  }
  const controls = Object.fromEntries(['search', 'scale', 'representation', 'count', 'grid', 'inspector']
    .map(key => [key, new Node()]));
  const { search, scale, representation, count, grid, inspector } = controls;
  grid.setAttribute('aria-live', 'polite');
  search.value = '';
  for (const [control, values] of [
    [scale, ['all', 'whole-plant', 'organ-tissue', 'microscopic']],
    [representation, ['all', 'direct-3d', 'semantic-3d-anchor', 'micro-reference']],
  ]) {
    control.value = 'all';
    control.options = values.map(value => ({ value }));
  }
  let html;
  let rendered;
  Object.defineProperty(grid, 'innerHTML', {
    get: () => html,
    set: (value) => {
      html = value;
      rendered = Object.fromEntries(['structure', 'related', 'focus'].map(key => [
        key, [...html.matchAll(new RegExp('data-' + key + '-id="([^"]+)"', 'g'))].map(([, id]) =>
          Object.assign(new Node(), { dataset: { [key + 'Id']: id } })),
      ]));
    },
  });
  grid.querySelectorAll = selector => rendered[selector.slice(6, -4)];
  grid.querySelector = selector => grid.querySelectorAll(selector)?.[0];
  const parent = { querySelector: selector => controls[selector.slice(14, -1)] };
  const window = new EventTarget();
  const focused = [];
  window.addEventListener('plant-atlas:focus', event => focused.push(event.detail.id));
  vm.runInNewContext(source, {
    document: { querySelector: selector => selector === '[data-anatomy-index]' ? parent :
      selector === '[data-inspector-title]' ? inspector : null },
    window, URL, URLSearchParams, history,
    get location() { return location; },
    CustomEvent: class extends Event {
      constructor(type, { detail }) { super(type); this.detail = detail; }
    },
    fetch: async url => ({ ok: !fail, status: 503, json: async () => data(url.split('/').at(-1)) }),
  });
  await new Promise(resolve => setImmediate(resolve));
  return { ...controls, window, focused, history, state, active: () => active, url: () => location,
    rendered: () => rendered,
    navigate: path => { location = new URL(path, location); window.dispatchEvent(new Event('popstate')); } };
}

test('related navigation selects the exact root structure, focuses its card, and shares a stable URL', async () => {
  const page = await mount('/atlas/?anatomy=root-system&atlas3d=1#anatomy-index');
  const relatedId = page.rendered().related[0].dataset.relatedId;
  page.rendered().related[0].click();
  assert.deepEqual(page.rendered().structure.map(node => node.dataset.structureId), [relatedId]);
  assert.equal(page.active(), page.rendered().structure[0]);
  assert.equal(page.url().searchParams.get('anatomy'), relatedId);
  assert.equal(page.url().searchParams.get('atlas3d'), '1');
  assert.equal(page.url().hash, '#anatomy-index');
  assert.equal(page.history.state, page.state);
  const reload = await mount(page.url().href);
  assert.deepEqual(reload.rendered().structure.map(node => node.dataset.structureId), [relatedId]);
  assert.equal(reload.active(), undefined);
});

test('back navigation restores absent filters and safely discards unsupported filter values', async () => {
  const page = await mount('/atlas/?anatomy=stigma&scale=microscopic&representation=micro-reference');
  assert.equal(page.search.value, 'Stigmas');
  page.navigate('/atlas/?scale=invalid#anatomy-index');
  assert.equal(page.search.value, '');
  assert.equal(page.scale.value, 'all');
  assert.equal(page.representation.value, 'all');
  assert.equal(page.count.textContent, '32 of 32 structures');
});

test('free-text search replaces the exact selection and empty results give actionable feedback', async () => {
  const page = await mount('/atlas/?anatomy=root-system');
  page.search.value = 'not-a-structure';
  page.search.dispatchEvent(new Event('input'));
  assert.equal(page.count.textContent, '0 of 32 structures');
  assert.match(page.grid.innerHTML, /plain word like roots/);
  assert.equal(page.count.attributes.get('role'), 'status');
  assert.equal(page.grid.attributes.has('aria-live'), false);
  page.search.value = 'trichome';
  page.search.dispatchEvent(new Event('input'));
  assert.ok(page.rendered().structure.length > 1);
  assert.equal(page.url().searchParams.get('anatomy'), 'trichome');
});

test('Inspect structure passes the exact ID and moves keyboard focus to the inspector', async () => {
  for (const id of ['root-system', 'root-crown']) {
    const page = await mount('/atlas/?anatomy=' + id);
    page.rendered().focus[0].click();
    assert.deepEqual(page.focused, [id]);
    assert.equal(page.active(), page.inspector);
    assert.equal(page.inspector.tabIndex, -1);
  }
});

test('data errors replace the loading status while leaving the system library available', async () => {
  const page = await mount('/atlas/', { fail: true });
  assert.equal(page.count.textContent, 'Anatomy index unavailable');
  assert.match(page.grid.innerHTML, /system library remain available/);
});
