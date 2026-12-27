// Run: node scripts/test-atlas-wire-map.mjs
// Wire-map regions, view modes, scientific panel fields, gallery pop-ups.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  PLATE_REGIONS, WIRE_MAP_MODES, regionsForMode, regionBounds, regionCentroid, polygonPoints,
} from '../site/public-route-patch/atlas/atlas-wire-map-v1.mjs';
import { STRUCTURE_SCIENCE, structureScience } from '../site/public-route-patch/atlas/atlas-structure-science-v1.mjs';
import { buildPanelModel, renderScienceSections } from '../site/public-route-patch/atlas/atlas-learning-panel-v1.mjs';

const atlas = new URL('../site/public-route-patch/atlas/', import.meta.url);
const hotspots = JSON.parse(readFileSync(new URL('data/hotspots-v4.json', atlas), 'utf8')).hotspots;
const ids = new Set(hotspots.map((h) => h.id));

// Regions: real structures, unique, valid polygons on the plate.
assert.ok(PLATE_REGIONS.length >= 24, 'wire-map covers surface + internal parts');
assert.equal(new Set(PLATE_REGIONS.map((r) => r.id)).size, PLATE_REGIONS.length, 'unique regions');
for (const r of PLATE_REGIONS) {
  assert.ok(ids.has(r.id), `region ${r.id} is a real structure`);
  assert.ok(r.points.length >= 4, `region ${r.id} is a polygon, not a pin`);
  const b = regionBounds(r);
  assert.ok(b.minX >= 0 && b.maxX <= 100 && b.minY >= 0 && b.maxY <= 100, `region ${r.id} on plate`);
  assert.ok(b.maxX - b.minX >= 1.2 && b.maxY - b.minY >= 1.2, `region ${r.id} has clickable area`);
  const c = regionCentroid(r);
  assert.ok(c.x >= b.minX && c.x <= b.maxX && c.y >= b.minY && c.y <= b.maxY, `region ${r.id} label inside bounds`);
  assert.equal(polygonPoints(r).split(' ').length, r.points.length);
  assert.ok(structureScience(r.id), `region ${r.id} has scientific panel copy`);
}
// Small regions paint last so they win overlapping clicks.
const order = PLATE_REGIONS.map((r) => r.id);
assert.ok(order.indexOf('root-tip') > order.indexOf('root-system'), 'root tip above root system');
assert.ok(order.indexOf('nodes-branching') > order.indexOf('stem-vascular'), 'node above stem');
assert.ok(order.indexOf('ovary-ovule') > order.indexOf('inflorescence-axis'), 'ovary above axis');

// Modes: internal anatomy is never a surface click target.
assert.deepEqual(WIRE_MAP_MODES.map((m) => m.id), ['wire', 'transparent', 'internal', 'exploded']);
const wire = regionsForMode('wire');
assert.ok(wire.every((r) => r.layer === 'surface'), 'wire mode: surface only');
for (const mode of ['transparent', 'internal', 'exploded']) {
  const rs = regionsForMode(mode);
  for (const need of ['xylem-pathway', 'phloem-pathway', 'ovary-ovule', 'inflorescence-axis', 'apical-meristem'])
    assert.ok(rs.some((r) => r.id === need), `${mode} mode exposes ${need}`);
}
// Exploded offsets actually separate the groups.
for (const r of PLATE_REGIONS.filter((x) => x.group === 'flower'))
  assert.ok(r.explode.dy < 0, `flower region ${r.id} explodes upward`);
for (const r of PLATE_REGIONS.filter((x) => x.group === 'root'))
  assert.ok(r.explode.dy > 0, `root region ${r.id} explodes downward`);
assert.notEqual(
  PLATE_REGIONS.find((r) => r.id === 'xylem-pathway').explode.dx,
  PLATE_REGIONS.find((r) => r.id === 'phloem-pathway').explode.dx,
  'xylem/phloem separate when exploded');

// Scientific copy covers all 32 structures with every panel field.
assert.equal(Object.keys(STRUCTURE_SCIENCE).length, 32, 'science for all 32 structures');
for (const h of hotspots) {
  const s = structureScience(h.id);
  assert.ok(s, `${h.id} science present`);
  for (const field of ['terminology', 'location', 'development', 'mistakes'])
    assert.ok(s[field]?.length > 40, `${h.id} ${field} is substantive`);
}
// No invented citations/measurements smuggled into teaching copy.
const scienceSrc = readFileSync(new URL('atlas-structure-science-v1.mjs', atlas), 'utf8');
assert.ok(!/doi\.org|10\.\d{4}\//i.test(scienceSrc), 'no invented DOIs in science copy');

// Panel model carries science + registry evidence/sources unchanged.
const evidence = JSON.parse(readFileSync(new URL('data/evidence-registry-v1.json', atlas), 'utf8'));
const anatomy = JSON.parse(readFileSync(new URL('data/anatomy-registry-v1.json', atlas), 'utf8')).structures;
const model = buildPanelModel('bract', {
  hotspots, anatomy,
  evidenceById: new Map(evidence.structures.map((e) => [e.structureId, e])),
  evidenceIdFor: (id) => ({ bract: 'flower_female' })[id] ?? id,
});
assert.ok(model.science.terminology.includes('Bract'), 'model carries terminology');
assert.ok(model.citations.length >= 1, 'model carries registry sources');
assert.equal(model.reviewStatus, 'unreviewed', 'review status not upgraded');
assert.equal(typeof renderScienceSections, 'function');

// Wiring: explorer uses polygons (no pin buttons), modes, science sections;
// gallery thumbnails open a dialog with topic click-through.
const explorer = readFileSync(new URL('atlas-plate-explorer-v1.mjs', atlas), 'utf8');
for (const marker of ['createElementNS', "'polygon'", 'plate-region', 'WIRE_MAP_MODES', 'renderScienceSections', 'onTopic', 'atlasMode', 'atlasPart'])
  assert.ok(explorer.includes(marker), `explorer wires ${marker}`);
assert.ok(!explorer.includes("el('button', 'plate-pin')"), 'pins replaced by regions');
const gallery = readFileSync(new URL('atlas-structure-gallery-v1.mjs', atlas), 'utf8');
for (const marker of ['atlas-gallery-dialog', 'showModal', 'Also in this picture', 'onTopic(id)'])
  assert.ok(gallery.includes(marker), `gallery wires ${marker}`);
const css = readFileSync(new URL('atlas-plate-explorer-v1.css', atlas), 'utf8');
for (const marker of ['.plate-region{', '[data-mode="transparent"]', '[data-mode="internal"]', '[data-mode="exploded"]', 'min-height:44px'])
  assert.ok(css.includes(marker), `css wires ${marker}`);
const galleryCss = readFileSync(new URL('atlas-structure-gallery-v1.css', atlas), 'utf8');
assert.ok(galleryCss.includes('.atlas-gallery-dialog{'), 'dialog styles');
assert.ok(galleryCss.includes('.atlas-gallery-topic{'), 'topic chip styles');
console.log(`atlas wire-map: ${PLATE_REGIONS.length} regions (${wire.length} surface, ${PLATE_REGIONS.length - wire.length} internal), 4 modes, 32 science entries verified`);
