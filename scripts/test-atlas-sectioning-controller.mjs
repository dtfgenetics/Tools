import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

import {
  createSpecimenController, validateEvidenceRegistry, explodedOffset, frameSphere,
  encodeHashState, decodeHashState, sectionOrganForHotspot, REQUIRED_EVIDENCE_IDS,
} from '../site/public-route-patch/atlas/atlas-specimen-controller-v1.js';
import { checkWatertight, CAP_SHADERS, SECTION_ORGANS } from '../site/public-route-patch/atlas/atlas-sectioning-v1.js';
import { createMaterialLibrary, PRESET_NAMES } from '../site/public-route-patch/atlas/atlas-material-library-v1.js';
import { chooseScaleBar, pxPerUm, MICRO_SPECIMENS, createDisposalLedger, resolvePerfHook } from '../site/public-route-patch/atlas/atlas-microscopy-v1.js';
import { ndcToScreen, tierBadge, createAnnotationEngine } from '../site/public-route-patch/atlas/atlas-annotation-v1.js';

const evidence = JSON.parse(fs.readFileSync(
  new URL('../site/public-route-patch/atlas/data/evidence-registry-v1.json', import.meta.url), 'utf8'));

test('evidence registry: coverage and scientific approval integrity', () => {
  const { errors, warnings } = validateEvidenceRegistry(evidence);
  assert.deepEqual(errors, []);
  assert.equal(evidence.structures.length, 16);
  assert.deepEqual(evidence.structures.map((e) => e.structureId).sort(), [...REQUIRED_EVIDENCE_IDS].sort());
  const placeholders = evidence.structures.filter(e => e.sources.some(s => /placeholder/i.test(s.citation)));
  assert.ok(placeholders.every(e => e.reviewStatus !== 'approved'));
  assert.ok(placeholders.every(e => warnings.some(w => w.includes(e.structureId + ': placeholder citation'))));
  const tampered = structuredClone(evidence);
  const entry = tampered.structures[0];
  entry.reviewStatus = 'approved';
  entry.reviewedBy = 'Test reviewer';
  entry.reviewedAt = '2026-12-24';
  entry.sources = [{ citation: 'placeholder', supports: ['geometry'] }];
  assert.ok(validateEvidenceRegistry(tampered).errors.some(e => e.includes('approved evidence cannot contain placeholder')));
  delete entry.reviewedBy;
  assert.ok(validateEvidenceRegistry(tampered).errors.some(e => e.includes('reviewedBy')));
  entry.stageAvailability = ['bogus'];
  assert.ok(validateEvidenceRegistry(tampered).errors.some(e => e.includes('unknown stage')));
});

test('controller: stage visibility rules and safe sectioning handoff', () => {
  const events = [];
  const controller = createSpecimenController({ evidence: evidence.structures, onChange: (s, r) => events.push(r) });
  assert.equal(controller.state.stage, 'flowering');
  assert.equal(controller.isHotspotAvailable('flower-anatomy'), true);
  controller.setStage('seed');
  assert.equal(controller.isHotspotAvailable('flower-anatomy'), false);
  assert.equal(controller.isHotspotAvailable('seeds'), true);
  assert.equal(controller.setSectioning(true, 'flower_female'), false, 'ineligible organ refused at seed stage');
  assert.equal(controller.setSectioning(true, 'seeds'), true);
  controller.setStage('vegetative');
  assert.equal(controller.state.sectioningActive, false, 'cutaway handed off when organ leaves the stage');
  controller.setActiveStructure('leaf-module');
  assert.equal(sectionOrganForHotspot('leaf-module'), 'leaves');
  assert.equal(controller.setSectioning(true), true);
  assert.equal(controller.state.sectionOrgan, 'leaves');
  controller.setActiveStructure('root-system');
  assert.equal(controller.state.sectioningActive, false, 'selection change to ineligible organ closes cutaway');
  controller.setMode('exploded');
  assert.equal(controller.state.mode, 'exploded');
  assert.ok(events.includes('stage') && events.includes('sectioning'));
});

test('exploded vectors are deterministic; framing and hash round-trip', () => {
  assert.deepEqual(explodedOffset('leaves', 1), explodedOffset('leaves', 1));
  assert.notDeepEqual(explodedOffset('leaves', 1), explodedOffset('seeds', 1));
  const framed = frameSphere([0, 1, 0], 2, [0, 0, 1], 40, 1.5);
  assert.ok(framed.distance > 2 && framed.position[2] > framed.distance * 0.99);
  const hash = encodeHashState({ stage: 'seedling', mode: 'isolated', activeStructureId: 'leaf-module', sectioningActive: true, microscope: 'stomata' });
  assert.deepEqual(decodeHashState(hash), {
    stage: 'seedling', mode: 'isolated', activeStructureId: 'leaf-module', sectioningActive: true, microscope: 'stomata',
  });
  assert.deepEqual(decodeHashState('#stage=bogus&mode=nope'), {});
});

test('watertight check: closed tetrahedron passes, open surface fails', () => {
  const positions = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1]);
  const geometry = {
    attributes: { position: { count: 4, getX: (i) => positions[i * 3], getY: (i) => positions[i * 3 + 1], getZ: (i) => positions[i * 3 + 2] } },
    index: { count: 12, getX: (i) => [0, 2, 1, 0, 1, 3, 0, 3, 2, 1, 2, 3][i] },
  };
  assert.equal(checkWatertight(geometry).closed, true);
  const open = { ...geometry, index: { count: 3, getX: (i) => i } };
  assert.equal(checkWatertight(open).closed, false);
  assert.deepEqual(Object.keys(SECTION_ORGANS).map((k) => SECTION_ORGANS[k].renderOrderBase), [10, 10, 20, 30, 40]);
  assert.equal(CAP_SHADERS.stem.seed, 3.7);
  assert.match(CAP_SHADERS.stem.fragment, /angle \* 14\.0/);
  assert.match(CAP_SHADERS.leaf.fragment, /uVeinX/);
  assert.equal(CAP_SHADERS.flower.seed, 5.1);
  assert.equal(CAP_SHADERS.seed.seed, 7.4);
});

test('material library: 10 presets, tier classes, senescence, disposal', () => {
  class FakeColor { constructor(hex) { this.hex = hex; } copy(c) { this.hex = c.hex; return this; } lerp(c, t) { this.hex = t > 0.5 ? c.hex : this.hex; return this; } }
  class FakeMaterial { constructor(params) { Object.assign(this, params); this.color = new FakeColor(params.color); } dispose() { this.disposed = true; } }
  const THREE = {
    MeshPhysicalMaterial: class extends FakeMaterial {},
    MeshStandardMaterial: class extends FakeMaterial {},
    Color: FakeColor, Vector2: class { constructor(x, y) { this.x = x; this.y = y; } },
    DoubleSide: 2,
  };
  assert.equal(PRESET_NAMES.length, 10);
  const desktop = createMaterialLibrary(THREE, { tier: 'desktop', textures: { leaf: { isTexture: true } }, reducedMotion: true });
  const leaf = desktop.get('leaf_blade');
  assert.ok(leaf instanceof THREE.MeshPhysicalMaterial);
  assert.equal(leaf.map.isTexture, true, 'procedural texture merged, not replaced');
  desktop.setSenescenceFactor(1);
  assert.equal(desktop.senescenceFactor, 1);
  assert.equal(desktop.setTier('mobile'), true);
  assert.ok(desktop.get('leaf_blade') instanceof THREE.MeshStandardMaterial);
  desktop.dispose();
  assert.equal(desktop.size, 0);
});

test('microscopy: scale bar nice steps, specimen scales, disposal counts, perf stub', () => {
  assert.equal(MICRO_SPECIMENS.stomata.umPerUnit, 10);
  assert.deepEqual(MICRO_SPECIMENS.trichome_capitate.sizeUm, [150, 500]);
  assert.deepEqual(MICRO_SPECIMENS.pollen.sizeUm, [20, 35]);
  assert.deepEqual(MICRO_SPECIMENS.root_hair.sizeUm, [80, 1500]);
  const bar = chooseScaleBar(0.5);
  assert.ok(bar.px >= 60 && bar.px <= 140, `bar ${bar.px}px in range`);
  assert.equal(chooseScaleBar(0.001).label, '1 mm');
  assert.equal(pxPerUm({ distance: 5, fovDeg: 90, viewportHeightPx: 1000, umPerUnit: 100 }).toFixed(8), '1.00000000');
  assert.equal(pxPerUm({ distance: 5, fovDeg: 90, viewportHeightPx: 1000, umPerUnit: 10 }).toFixed(8), '10.00000000');
  assert.equal(pxPerUm({ distance: 0, viewportHeightPx: 600 }), 0);
  assert.equal(pxPerUm({ distance: 6, viewportHeightPx: 0 }), 0);
  assert.equal(pxPerUm({ distance: 6, viewportHeightPx: 600, umPerUnit: -1 }), 0);
  assert.equal(pxPerUm({ distance: 6, viewportHeightPx: 600, fovDeg: 180 }), 0);
  const base = pxPerUm({ distance: 6, viewportHeightPx: 600, fovDeg: 40 });
  const zoomed = pxPerUm({ distance: 6, viewportHeightPx: 600, fovDeg: 20 });
  assert.ok(zoomed > base);
  assert.equal(chooseScaleBar(0), null);
  assert.doesNotThrow(() => resolvePerfHook({}).tick('micro'));
  let ticked = '';
  resolvePerfHook({ plantAtlasPerf: { tick: (mode) => { ticked = mode; } } }).tick('macro');
  assert.equal(ticked, 'macro');
  const ledger = createDisposalLedger();
  const geometry = { dispose() { this.disposed = true; } };
  const material = { map: { isTexture: true, dispose() {} }, dispose() {} };
  const root = { traverse(fn) { fn({ geometry, material }); fn({ geometry, material }); } };
  const counts = ledger.disposeObject(root);
  assert.deepEqual(counts, { geometries: 1, materials: 1, textures: 1, objects: 2 });
});

test('annotation helpers: NDC culling and tier badges', () => {
  assert.deepEqual(ndcToScreen({ x: 0, y: 0, z: 0 }, 800, 600), { x: 400, y: 300 });
  assert.equal(ndcToScreen({ x: 0, y: 0, z: 2 }, 800, 600), null);
  assert.equal(tierBadge({ evidenceTier: 'measured' }).label, 'Measured');
  assert.equal(tierBadge({ evidenceTier: 'supported_representation' }).label, 'Supported');
  assert.equal(tierBadge({}).label, 'Illustrative');
});

// Minimal DOM stub to verify the keyboard-only annotation flow (spec 15):
// pin is focusable with aria-expanded, activation opens the dialog and
// focuses its close button, Escape closes and restores focus to the pin,
// Tab cycles inside the popover, dispose removes the keydown listener.
test('annotation keyboard flow: open, focus close, Tab trap, Escape restores pin focus', () => {
  class El {
    constructor(tag) {
      this.tagName = tag; this.children = []; this.dataset = {}; this.style = { setProperty() {} };
      this.classList = { toggle() {}, add() {} }; this.attributes = new Map(); this.listeners = new Map();
      this.hidden = false; this._innerHTML = '';
    }
    setAttribute(k, v) { this.attributes.set(k, v); }
    getAttribute(k) { return this.attributes.get(k); }
    appendChild(child) { this.children.push(child); child.parent = this; return child; }
    append(...kids) { kids.forEach((k) => this.appendChild(k)); }
    replaceChildren() { this.children = []; }
    remove() { this.removed = true; }
    addEventListener(name, fn) { this.listeners.set(name, fn); }
    removeEventListener(name) { this.listeners.delete(name); }
    dispatch(name, event = {}) { this.listeners.get(name)?.({ preventDefault() {}, ...event }); }
    focus() { document.activeElement = this; }
    getBoundingClientRect() { return { width: 800, height: 600 }; }
    set innerHTML(value) {
      this._innerHTML = value;
      this.children = [];
      for (const match of value.matchAll(/class="([^"]+)"/g)) {
        const el = new El('button');
        el.className = match[1];
        this.children.push(el);
      }
    }
    get innerHTML() { return this._innerHTML; }
    querySelector(selector) {
      const cls = selector.replace('.', '');
      return this.children.find((c) => (c.className || '').includes(cls)) || null;
    }
    querySelectorAll() { return this.children.filter((c) => c.tagName === 'button'); }
  }
  globalThis.document = {
    activeElement: null,
    createElement: (tag) => new El(tag),
    querySelector: () => null,
    head: new El('head'),
  };
  class V3 {
    constructor(x = 0, y = 0, z = 0) { Object.assign(this, { x, y, z }); }
    clone() { return new V3(this.x, this.y, this.z); }
    copy(v) { Object.assign(this, v); return this; }
    add(v) { this.x += v.x; this.y += v.y; this.z += v.z; return this; }
    applyMatrix4() { this.z = -2; return this; }
    project() { this.x = 0; this.y = 0; this.z = 0; return this; }
  }
  const THREE = { Vector3: V3 };
  const host = new El('div');
  const evidenceById = new Map(evidence.structures.map((e) => [e.structureId, e]));
  const engine = createAnnotationEngine(THREE, {
    host, camera: { matrixWorldInverse: {} }, evidenceById, onSelect() {}, requestRender() {},
  });
  const layer = host.children[0];
  const popover = host.children[1];
  assert.equal(layer.getAttribute('role'), 'region');
  assert.ok(layer.getAttribute('aria-label'));
  assert.equal(popover.getAttribute('role'), 'dialog');
  assert.equal(popover.getAttribute('aria-modal'), 'false');
  assert.equal(popover.getAttribute('aria-live'), 'polite');
  assert.equal(popover.getAttribute('aria-labelledby'), 'atlas-annotation-title');
  engine.setAnnotations([{ structureId: 'leaf-module', label: 'Fan leaves', anchor: new V3(0, 1, 0) }]);
  const pin = layer.children[0];
  assert.equal(pin.getAttribute('aria-expanded'), 'false');
  assert.match(pin.getAttribute('aria-label'), /Fan leaves annotation pin/);
  assert.equal(pin.style.touchAction, 'manipulation');
  pin.focus();
  pin.dispatch('click'); // keyboard Enter/Space activate a button as click
  assert.equal(pin.getAttribute('aria-expanded'), 'true');
  assert.equal(popover.hidden, false);
  assert.match(popover.innerHTML, /id="atlas-annotation-title"/);
  const close = popover.querySelector('.atlas-annotation-close');
  assert.equal(document.activeElement, close, 'close button focused on open');
  const focusable = popover.querySelectorAll('button');
  focusable.at(-1).focus();
  popover.dispatch('keydown', { key: 'Tab', shiftKey: false });
  assert.equal(document.activeElement, focusable[0], 'Tab wraps to first control');
  popover.dispatch('keydown', { key: 'Escape' });
  assert.equal(popover.hidden, true);
  assert.equal(pin.getAttribute('aria-expanded'), 'false');
  assert.equal(document.activeElement, pin, 'Escape restores focus to the triggering pin');
  engine.dispose();
  assert.equal(popover.listeners.has('keydown'), false, 'dispose removes keydown listener');
  delete globalThis.document;
});

// Spec 16 e2e (annotation a11y), DOM-level: browser e2e + perf budgets are
// handled in the separate perf track; this covers the same assertions
// against the real annotation engine and injected UI stylesheet.
test('spec16 annotation a11y e2e (DOM-level): region, 44px pins, Tab order, Enter/Escape', () => {
  const uiSource = fs.readFileSync(new URL(
    '../site/public-route-patch/atlas/atlas-specimen-ui-v1.js', import.meta.url), 'utf8');
  assert.match(uiSource, /\.atlas-annotation-marker\{[^}]*width:44px;height:44px;min-width:44px;min-height:44px/);
  assert.match(uiSource, /\.atlas-annotation-marker:focus-visible\{outline:3px/);
  class El {
    constructor(tag) {
      this.tagName = tag; this.children = []; this.dataset = {}; this.style = { setProperty() {} };
      this.classList = { toggle() {} }; this.attributes = new Map(); this.listeners = new Map(); this.hidden = false;
    }
    setAttribute(k, v) { this.attributes.set(k, v); }
    getAttribute(k) { return this.attributes.get(k); }
    appendChild(c) { this.children.push(c); return c; }
    append(...kids) { kids.forEach((k) => this.appendChild(k)); }
    replaceChildren() { this.children = []; }
    remove() {}
    addEventListener(n, fn) { this.listeners.set(n, fn); }
    removeEventListener(n) { this.listeners.delete(n); }
    dispatch(n, e = {}) { this.listeners.get(n)?.({ preventDefault() {}, ...e }); }
    focus() { document.activeElement = this; }
    getBoundingClientRect() { return { width: 800, height: 600 }; }
    set innerHTML(v) {
      this._html = v; this.children = [];
      for (const m of v.matchAll(/class="([^"]+)"/g)) { const el = new El('button'); el.className = m[1]; this.children.push(el); }
    }
    get innerHTML() { return this._html; }
    querySelector(sel) { return this.children.find((c) => (c.className || '').includes(sel.replace('.', ''))) || null; }
    querySelectorAll() { return this.children.filter((c) => c.tagName === 'button'); }
  }
  globalThis.document = { activeElement: null, createElement: (t) => new El(t), querySelector: () => null, head: new El('head') };
  class V3 {
    constructor(x = 0, y = 0, z = 0) { Object.assign(this, { x, y, z }); }
    clone() { return new V3(this.x, this.y, this.z); }
    copy(v) { Object.assign(this, v); return this; }
    add(v) { this.x += v.x; this.y += v.y; this.z += v.z; return this; }
    applyMatrix4() { this.z = -2; return this; }
    project() { this.x = 0; this.y = 0; this.z = 0; return this; }
  }
  const host = new El('div');
  const engine = createAnnotationEngine({ Vector3: V3 }, {
    host, camera: { matrixWorldInverse: {} },
    evidenceById: new Map(evidence.structures.map((e) => [e.structureId, e])),
    onSelect() {}, requestRender() {},
  });
  const [layer, popover] = host.children;
  assert.equal(layer.getAttribute('role'), 'region');
  assert.equal(layer.getAttribute('aria-label'), 'Plant structure annotations');
  engine.setAnnotations([
    { structureId: 'root-system', label: 'Root system', anchor: new V3() },
    { structureId: 'leaf-module', label: 'Fan leaves', anchor: new V3() },
    { structureId: 'flower-anatomy', label: 'Flowers', anchor: new V3() },
  ]);
  const pins = layer.children.filter((c) => c.tagName === 'button' && !c.hidden);
  assert.equal(pins.length, 3, 'visible pins present');
  for (const pin of pins) {
    assert.ok(pin.getAttribute('aria-label')?.includes('annotation pin'));
    assert.equal(pin.getAttribute('aria-expanded'), 'false');
    assert.notEqual(pin.getAttribute('tabindex'), '-1', 'pin is in Tab order');
  }
  // Tab across pins follows DOM order (native button tabbability).
  pins[0].focus();
  assert.equal(document.activeElement, pins[0]);
  pins[1].focus();
  assert.equal(document.activeElement, pins[1]);
  // Enter on a focused button fires click in browsers.
  pins[1].dispatch('click');
  assert.equal(pins[1].getAttribute('aria-expanded'), 'true');
  assert.equal(pins[0].getAttribute('aria-expanded'), 'false');
  assert.equal(popover.hidden, false);
  assert.equal(document.activeElement, popover.querySelector('.atlas-annotation-close'));
  popover.dispatch('keydown', { key: 'Escape' });
  assert.equal(popover.hidden, true);
  assert.equal(pins[1].getAttribute('aria-expanded'), 'false');
  assert.equal(document.activeElement, pins[1], 'focus restored to pin after Escape');
  engine.dispose();
  delete globalThis.document;
});
