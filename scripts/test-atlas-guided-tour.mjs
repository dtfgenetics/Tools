import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const atlas = new URL('../site/public-route-patch/atlas/', import.meta.url);
const source = readFileSync(new URL('atlas-guided-tour-v1.js', atlas), 'utf8');

function createTour({ missing } = {}) {
  let activeElement;
  const focusEvents = [];
  const window = new EventTarget();
  window.addEventListener('plant-atlas:focus', event => focusEvents.push(event.detail.id));
  class Element extends EventTarget {
    textContent = '';
    hidden = false;
    dataset = {};
    attributes = new Map();
    children = [];
    style = {};
    className = '';
    after() {}
    set innerHTML(value) { this.children = value ? [new Element()] : []; }
    get innerHTML() { return ''; }
    get firstElementChild() { return this.children[0] ?? null; }
    setAttribute(key, value) { this.attributes.set(key, value); }
    getAttribute(key) { return this.attributes.get(key) ?? null; }
    removeAttribute(key) { this.attributes.delete(key); }
    replaceChildren(...children) { this.children = children; }
    focus() { activeElement = this; }
    click() { if (!this.disabled && !this.hidden) this.dispatchEvent(new Event('click')); }
  }

  const names = ['copy', 'step', 'title', 'description', 'question', 'options', 'feedback', 'progress',
    'start', 'prev', 'next', 'end'];
  const nodes = Object.fromEntries(names.map(name => [name, new Element()]));
  nodes.copy.textContent = 'Follow a short route from roots to glandular trichomes.';
  const root = {
    querySelector(selector) {
      const name = selector.slice('[data-tour-'.length, -1);
      return name === missing ? null : nodes[name];
    }
  };
  vm.runInNewContext(source, {
    document: {
      querySelector: selector => selector === '[data-atlas-tour]' ? root : null,
      createElement: tag => {
        assert.ok(['button', 'div'].includes(tag), tag);
        return new Element();
      },
    },
    CustomEvent: class extends Event {
      constructor(type, { detail }) { super(type); this.detail = detail; }
    },
    window,
  });
  return { ...nodes, focusEvents, active: () => activeElement };
}

test('starting and navigating the tour focuses each new heading without stealing initial page focus', () => {
  const t = createTour();
  assert.equal(t.active(), undefined);
  assert.equal(t.step.hidden, true);
  assert.equal(t.progress.textContent, '6 stops');
  t.start.click();
  assert.equal(t.active(), t.title);
  assert.equal(t.title.tabIndex, -1);
  assert.equal(t.title.getAttribute('role'), 'heading');
  assert.equal(t.prev.disabled, true);
  assert.deepEqual(t.focusEvents, ['root-system']);
  t.next.click();
  assert.equal(t.active(), t.title);
  assert.equal(t.progress.textContent, 'Stop 2 of 6');
  assert.equal(t.prev.disabled, false);
  t.prev.click();
  assert.equal(t.active(), t.title);
  assert.deepEqual(t.focusEvents, ['root-system', 'stem-vascular', 'root-system']);
});

test('checkpoint choices retain feedback on backtracking and reset for a new tour', () => {
  const t = createTour();
  t.start.click();
  t.options.children[1].click();
  assert.equal(t.options.children[1].getAttribute('aria-pressed'), 'true');
  assert.equal(t.options.children[1].dataset.state, 'incorrect');
  assert.match(t.feedback.textContent, /Not quite/);
  t.next.click();
  assert.equal(t.feedback.textContent, '');
  t.prev.click();
  assert.equal(t.options.children[1].getAttribute('aria-pressed'), 'true');
  assert.match(t.feedback.textContent, /Not quite/);
  t.options.children[0].click();
  assert.equal(t.options.children[1].getAttribute('aria-pressed'), 'false');
  assert.equal(t.options.children[0].getAttribute('aria-pressed'), 'true');
  assert.match(t.feedback.textContent, /^Correct\./);
  t.end.click();
  t.start.click();
  assert.equal(t.options.children[0].getAttribute('aria-pressed'), 'false');
  assert.equal(t.feedback.textContent, '');
});

test('ending or finishing returns focus to Start, announces completion, and clears stale answers', () => {
  const t = createTour();
  t.start.click();
  t.end.click();
  assert.equal(t.active(), t.start);
  assert.equal(t.step.hidden, true);
  assert.match(t.copy.textContent, /^Follow/);
  t.start.click();
  for (let i = 0; i < 5; i++) t.next.click();
  assert.equal(t.next.textContent, 'Finish');
  t.next.click();
  assert.equal(t.active(), t.start);
  assert.equal(t.options.children.length, 0);
  assert.match(t.copy.textContent, /^Tour complete/);
  assert.equal(t.start.getAttribute('aria-label'), 'Start tour again (tour complete)');
  assert.equal(t.focusEvents.at(-1), 'trichomes-resin');
});

test('partial tour markup is ignored and does not throw or capture focus', () => {
  const t = createTour({ missing: 'progress' });
  t.start.click();
  assert.equal(t.active(), undefined);
  assert.deepEqual(t.focusEvents, []);
});
