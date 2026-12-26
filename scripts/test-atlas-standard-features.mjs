import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  STAGE_KEYS, STAGE_KEYFRAMES, paramsAt, tForStage, MORPHOTYPES, SEXES,
  CONCEPTS, conceptById, standardState,
} from '../site/public-route-patch/atlas/atlas-standard-features-v1.mjs';

const root = new URL('../site/public-route-patch/atlas/', import.meta.url);
const hotspots = JSON.parse(readFileSync(new URL('data/hotspots-v4.json', root), 'utf8')).hotspots;
const hotspotIds = new Set(hotspots.map((h) => h.id));

// Timelapse: seed -> senescence, keyframes exact, interpolation monotonic-ish.
assert.deepEqual(STAGE_KEYS, STAGE_KEYFRAMES.map((k) => k.stage));
for (const [i, k] of STAGE_KEYFRAMES.entries()) {
  const at = paramsAt(i / 6);
  assert.equal(at.stage, k.stage);
  assert.deepEqual(at.params, k.params);
  assert.ok(k.label && k.copy.length > 40, k.stage);
}
assert.equal(paramsAt(-1).stage, 'seed');
assert.equal(paramsAt(2).stage, 'senescence');
assert.equal(paramsAt(Number.NaN).t, 0);
const mid = paramsAt((tForStage('vegetative') + tForStage('pre_flower')) / 2);
assert.ok(mid.params.shoot > 0.68 && mid.params.shoot < 0.88, 'shoot interpolates');
assert.ok(mid.params.flower > 0 && mid.params.flower < 0.25, 'flower interpolates');
assert.equal(paramsAt(0).params.seed, 1);
assert.equal(paramsAt(1).params.senescence, 1);
assert.ok(paramsAt(tForStage('flowering')).params.flower === 1);
for (let i = 0; i <= 100; i += 1) {
  const p = paramsAt(i / 100).params;
  for (const v of Object.values(p)) assert.ok(v >= 0 && v <= 1, `param in range at ${i}`);
}

// Concepts: every structure is a real hotspot (panel can open it).
assert.ok(CONCEPTS.length >= 6);
for (const c of CONCEPTS) {
  assert.ok(c.label && c.copy.length > 40, c.id);
  assert.ok(c.structures.length >= 3, c.id);
  for (const id of c.structures) assert.ok(hotspotIds.has(id), `${c.id}: unknown structure ${id}`);
}
assert.equal(conceptById('nope'), null);

// Morphotypes: illustrative direction only, honestly labelled.
assert.ok(MORPHOTYPES.indica.leafletWidth > 1 && MORPHOTYPES.indica.internode < 1 && MORPHOTYPES.indica.stature < 1);
assert.ok(MORPHOTYPES.sativa.leafletWidth < 1 && MORPHOTYPES.sativa.internode > 1 && MORPHOTYPES.sativa.stature > 1);
for (const id of ['indica', 'sativa']) assert.match(MORPHOTYPES[id].copy, /illustrative/i);
assert.match(MORPHOTYPES.indica.copy, /hybrids/);

// Sexes: female modelled + marker honesty; male proxy honesty; focus ids real.
assert.ok(hotspotIds.has(SEXES.female.focusId) && hotspotIds.has(SEXES.male.focusId));
assert.match(SEXES.female.copy, /bract/i); assert.match(SEXES.female.copy, /stigma/i);
assert.match(SEXES.female.copy, /marker/i);
assert.match(SEXES.male.copy, /pollen sacs/i); assert.match(SEXES.male.copy, /illustrative proxy/i);

// Combined state + fallbacks.
const s = standardState({ t: 1, morphotype: 'sativa', sex: 'male', concept: 'reproduction' });
assert.equal(s.stage, 'senescence'); assert.equal(s.sex, 'male');
assert.equal(s.params.leafletWidth, MORPHOTYPES.sativa.leafletWidth);
const d = standardState({ morphotype: 'bogus', sex: 'bogus', concept: 'bogus' });
assert.equal(d.morphotype, 'typical'); assert.equal(d.sex, 'female'); assert.equal(d.concept, null);
assert.equal(d.stage, 'flowering');

// Wiring contracts: events, 44px targets, mobile-bottom/desktop-side panel.
const mod = readFileSync(new URL('atlas-standard-features-v1.mjs', root), 'utf8');
for (const ev of ['plant-atlas:standard', 'plant-atlas:highlight', 'plant-atlas:focus', 'plant-atlas:stage']) {
  assert.ok(mod.includes(ev), `module uses ${ev}`);
}
assert.match(mod, /min-height:44px/);
assert.match(mod, /@media\(max-width:820px\)/);
assert.doesNotMatch(mod, /position:(sticky|fixed)/, 'no overlay positioning anywhere');
assert.doesNotMatch(mod, /\.atlas-learning-panel\{[^}]*position:(sticky|fixed)/, 'panel stays in-flow, no overlay');
assert.doesNotMatch(mod, /\b\d+(\.\d+)?\s*(cm|mm|µm|inches?|feet)\b/, 'no invented measurements');
const renderer = readFileSync(new URL('atlas-3d-v4.js', root), 'utf8');
for (const needle of ['plant-atlas:standard', 'plant-atlas:highlight', 'MaleInflorescenceProxy',
  'PollenSacProxy', 'conceptHighlightIds', 'applyStandardState', 'setSenescenceFactor(p.senescence)']) {
  assert.ok(renderer.includes(needle), `renderer wires ${needle}`);
}
const index = readFileSync(new URL('index.html', root), 'utf8');
assert.ok(index.includes('data-standard-features'));
assert.ok(index.includes('atlas-standard-features-v1.mjs'));
assert.ok(index.includes('data-learning-panel'), 'panel host still present');

console.log(`standard features: ${STAGE_KEYS.length} stages, ${CONCEPTS.length} concepts, morphotype+sex toggles OK`);
