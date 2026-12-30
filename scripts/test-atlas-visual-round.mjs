// Visual/UI round contract: 26-map PBR plan, generator instancing/LOD,
// 32/32 panel content audit, plain-words UI + 44px targets, honest evidence.
// Run: node scripts/test-atlas-visual-round.mjs
// Mesh checks run when three is resolvable (ATLAS_THREE_PATH), else NOT RUN.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TEXTURE_PLAN, PBR_SURFACES, PHOTO_PALETTE, leafVeinField, pbrHeightAt, fbm } from '../site/public-route-patch/atlas/atlas-pbr-textures-v1.mjs';
import { resolveGenes, serratedLeafletGeometry, specimenManifest, createSpecimen, countDrawCalls, getSelectableMeshes } from '../site/public-route-patch/atlas/atlas-specimen-generator-v1.mjs';
import { buildPanelModel, RELATED_STRUCTURES } from '../site/public-route-patch/atlas/atlas-learning-panel-v1.mjs';
import { evidenceIdForHotspot } from '../site/public-route-patch/atlas/atlas-specimen-controller-v1.js';

const root = new URL('../site/public-route-patch/atlas/', import.meta.url);
const read = (f) => readFileSync(new URL(f, root), 'utf8');

// 26-map plan: 8 surfaces x baseColor/normal/roughness + 2 translucency.
assert.equal(TEXTURE_PLAN.length, 26);
// Photo-palette bake: every surface traces to approved manifest slots,
// stops ordered deep<mid<bright, green surfaces actually green-dominant.
{
  const man = JSON.parse(read('assets/atlas-visual-manifest-v1.json'));
  const approved = new Set(man.slots.filter((x) => x.approvalStatus === 'approved' && x.enabled).map((x) => x.slotId));
  const lum = (c) => c[0] + c[1] + c[2];
  for (const surface of PBR_SURFACES) {
    const pal = PHOTO_PALETTE[surface];
    assert.ok(pal && pal.slots.length >= 2, `${surface} palette provenance`);
    for (const slot of pal.slots) assert.ok(approved.has(slot), `${surface} slot ${slot} approved+enabled`);
    assert.ok(lum(pal.deep) < lum(pal.mid) && lum(pal.mid) < lum(pal.bright), `${surface} stops ordered`);
    for (const stop of ['deep', 'mid', 'bright']) {
      assert.ok(pal[stop].every((x) => x >= 0 && x <= 1), `${surface}.${stop} in range`);
    }
  }
  for (const surface of ['leaf_upper', 'stem', 'bract']) {
    assert.ok(PHOTO_PALETTE[surface].mid[1] > PHOTO_PALETTE[surface].mid[0], `${surface} green-dominant`);
  }
  console.log('photo palette: 8 surfaces baked from approved plates, provenance verified');
}
assert.equal(PBR_SURFACES.length, 8);
for (const s of PBR_SURFACES) {
  assert.deepEqual(TEXTURE_PLAN.filter((m) => m.surface === s).map((m) => m.channel).slice(0, 3),
    ['baseColor', 'normal', 'roughness'], s);
}
assert.equal(TEXTURE_PLAN.filter((m) => m.channel === 'translucency').length, 2);
assert.ok(leafVeinField(0.5, 0.5) > leafVeinField(0.15, 0.5), 'midrib vein field peaks at centre');
assert.equal(fbm(0.3, 0.7, 42), fbm(0.3, 0.7, 42), 'fbm deterministic');
assert.ok(pbrHeightAt('stem', 0.1, 0.5) !== pbrHeightAt('stem', 0.16, 0.5), 'stem ridging varies around circumference');

// Gene-vector pure resolve + LOD-by-regeneration traits.
assert.deepEqual(resolveGenes({ seed: 7, lod: 0 }), resolveGenes({ seed: 7, lod: 0 }));
assert.ok(resolveGenes({ lod: 2 }).trichomeDensity > resolveGenes({ lod: 0 }).trichomeDensity);
assert.ok(resolveGenes({ lod: 2 }).textureSize > resolveGenes({ lod: 0 }).textureSize);

// 32/32 content audit: definition/function/when/stageNote/evidence/lesson/
// related/representation for every structure; plate gaps stay honest.
const hot = JSON.parse(read('data/hotspots-v4.json')).hotspots;
const ana = JSON.parse(read('data/anatomy-registry-v1.json')).structures;
const ev = JSON.parse(read('data/evidence-registry-v1.json'));
const man = JSON.parse(read('assets/atlas-visual-manifest-v1.json'));
const ctx = { hotspots: hot, anatomy: ana, evidenceById: new Map(ev.structures.map((e) => [e.structureId, e])), evidenceIdFor: evidenceIdForHotspot, manifest: man };
assert.equal(hot.length, 32);
assert.equal(ev.structures.length, 16, 'evidence registry stays 16 entries (no flip)');
assert.ok(ev.structures.every((e) => e.reviewStatus === 'unreviewed'), 'reviewStatus not flipped');
const noPlate = [];
for (const h of hot) {
  const m = buildPanelModel(h.id, ctx);
  assert.ok(m.definition && m.function && m.whenYouSeeIt, `${h.id} plain copy`);
  assert.ok(m.stageNote && !/procedural representation|registered copy/.test(m.stageNote), `${h.id} plain stageNote`);
  assert.ok(m.evidence && m.citations.length >= 1, `${h.id} evidence + citations`);
  assert.equal(m.reviewLabel, 'not yet checked by a person', `${h.id} honest review label`);
  assert.ok(m.lessonLink?.startsWith('/atlas/'), `${h.id} lesson link`);
  assert.ok(m.representationLabel && m.related.length >= 2, `${h.id} representation + related`);
  assert.ok(RELATED_STRUCTURES[h.id].every((r) => hot.some((x) => x.id === r)), `${h.id} related ids real`);
  if (!m.plate) noPlate.push(h.id);
}
console.log(`panel audit: 32/32 complete; no approved plate yet: ${noPlate.join(', ') || 'none'} (honest empty state)`);

// UI contracts: few clear choices, no false human-reviewed claim, 44px.
const ui = read('atlas-specimen-ui-v1.js');
assert.ok(ui.includes('More views') && ui.includes('data-more-views') === false);
assert.ok(!ui.includes('human-reviewed'), 'HUD must not claim human review');
assert.ok(ui.includes('not yet checked by a person'));
assert.match(ui, /min-height:44px/);
const css = read('atlas-v5.css');
assert.ok(css.includes('.atlas-panel-related-btn{min-height:48px'));
assert.ok(css.includes('.filter,.atlas-tree-actions button{min-height:44px}'));
assert.ok(!/\.atlas-learning-panel\{[^}]*position:(sticky|fixed)/.test(css.slice(css.indexOf('/* Learning panel'))));
const panel = read('atlas-learning-panel-v1.mjs');
for (const heading of ['What it does', 'When you see it', 'How sure are we?', 'Related parts']) {
  assert.ok(panel.includes(heading), `panel heading ${heading}`);
}
const gallery = read('atlas-structure-gallery-v1.mjs');
assert.ok(panel.includes('renderStructureGallery'), 'panel shows close-up gallery');
assert.ok(gallery.includes('Close-up pictures'), 'gallery heading');
assert.ok(gallery.includes('No approved picture for this part yet'), 'honest empty gallery');
const visualAssets = read('atlas-visual-assets-v1.mjs');
assert.ok(visualAssets.indexOf("img.addEventListener('error'") < visualAssets.indexOf('img.src = `${basePath}${slot.fileName}`'),
  'plate payload fallback listener must be attached before img.src (404 race)');
assert.ok(gallery.includes('eager: true'), 'gallery plate loads eagerly, not lazy below the fold');

// Mesh contract when three is available.
let meshNote = 'mesh contract NOT RUN (three not resolvable; set ATLAS_THREE_PATH)';
try {
  const THREE = await import(process.env.ATLAS_THREE_PATH || 'three');
  const { createPbrTextureSet } = await import('../site/public-route-patch/atlas/atlas-pbr-textures-v1.mjs');
  const set = createPbrTextureSet(THREE, { size: 128 });
  assert.equal(set.count, 26);
  assert.equal(set.surfaces.leaf_upper.map.colorSpace, THREE.SRGBColorSpace);
  assert.equal(set.surfaces.leaf_upper.normalMap.colorSpace, THREE.NoColorSpace);
  assert.ok(set.surfaces.leaf_upper.thicknessMap && set.surfaces.bract.thicknessMap);
  const leaf = serratedLeafletGeometry(THREE, 12);
  const xs = leaf.attributes.position.array.filter((_, i) => i % 3 === 0);
  assert.ok(Math.max(...xs) > 0.2 && leaf.attributes.uv.count === leaf.attributes.position.count);
  for (const lod of [0, 1, 2]) {
    const s = createSpecimen(THREE, { t: 0.83, sex: 'hermaphrodite', lod });
    assert.equal(new Set(getSelectableMeshes(s).map((m) => m.userData.structureId)).size, 32);
    assert.ok(countDrawCalls(s) <= 400, `draws lod${lod}: ${countDrawCalls(s)}`);
    assert.equal(s.userData.textureMaps, 26);
  }
  const hi = createSpecimen(THREE, { t: 0.83, sex: 'female', lod: 2 });
  const lo = createSpecimen(THREE, { t: 0.83, sex: 'female', lod: 0 });
  assert.ok(hi.userData.instanceCounts.trichomeHeads > lo.userData.instanceCounts.trichomeHeads * 2,
    'trichome density scales with LOD');
  const manifest = specimenManifest(hi);
  assert.ok(manifest.some((m) => m.instanced && m.structureId === 'bract' && m.count > 100), 'instanced bracts');
  assert.ok(manifest.every((m) => m.extras?.structureId === m.structureId), 'glTF extras on every named node');
  meshNote = `mesh contract PASS (lod2 draws ${countDrawCalls(hi)}, trichome heads ${hi.userData.instanceCounts.trichomeHeads})`;
} catch (e) { if (!/Cannot find|ERR_MODULE_NOT_FOUND/.test(String(e))) throw e; }
console.log(`atlas visual round: PASS (26 maps, audit 32/32, UI contracts; ${meshNote})`);
