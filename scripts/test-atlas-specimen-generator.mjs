// Run: node scripts/test-atlas-specimen-generator.mjs
// Pure-logic + registry coverage; mesh contract runs when three is resolvable
// (ATLAS_THREE_PATH=/path/to/three.module.js), otherwise reported NOT RUN.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  STRUCTURE_IDS, DISCLAIMER, mulberry32, organWeights, stageAt, STAGE_T,
  morphotypeFactors, normalizeSpecimenParams, specimenParamsFromContext,
  createSpecimen, getSelectableMeshes, countDrawCalls,
} from '../site/public-route-patch/atlas/atlas-specimen-generator-v1.mjs';
import { STRUCTURE_INFO, structureInfo } from '../site/public-route-patch/atlas/atlas-structure-info-v1.mjs';

const hotspots = JSON.parse(readFileSync(new URL('../site/public-route-patch/atlas/data/hotspots-v4.json', import.meta.url))).hotspots;
assert.deepEqual([...STRUCTURE_IDS], hotspots.map((h) => h.id), 'STRUCTURE_IDS match registry order');
assert.equal(Object.keys(STRUCTURE_INFO).length, 32);
for (const id of STRUCTURE_IDS) {
  const info = structureInfo(id);
  assert.ok(info?.title && info?.summary && info?.overview && info?.whenYouSeeIt, `plain copy for ${id}`);
}
assert.match(DISCLAIMER, /illustrative/i);
const r1 = mulberry32(42), r2 = mulberry32(42);
assert.deepEqual([r1(), r1(), r1()], [r2(), r2(), r2()], 'mulberry32 deterministic');
assert.equal(stageAt(0), 'seed'); assert.equal(stageAt(STAGE_T.flowering), 'flowering');
assert.equal(stageAt(1), 'senescence');
assert.ok(organWeights(0).seed > 0.9 && organWeights(1).senescence === 1);
assert.ok(organWeights(0.5).flower < organWeights(0.83).flower, 'flower weight grows');
assert.ok(morphotypeFactors(0).leafletWidth > morphotypeFactors(1).leafletWidth, 'indica broader leaflets');
assert.ok(morphotypeFactors(0).stature < morphotypeFactors(1).stature, 'sativa taller');
assert.deepEqual(normalizeSpecimenParams({ t: 9, sex: 'x', morphotype: -1, lod: 9 }),
  { t: 1, sex: 'female', morphotype: 0, seed: 42042, lod: 1 });
const fromCtx = specimenParamsFromContext({ stage: 'vegetative', sex: 'male', morphotype: 'sativa_leaning' });
assert.equal(fromCtx.sex, 'male'); assert.ok(fromCtx.morphotype > 0.8);
assert.ok(Math.abs(fromCtx.t - STAGE_T.vegetative) < 1e-9);

let meshNote = 'mesh contract NOT RUN (three not resolvable; set ATLAS_THREE_PATH)';
try {
  const THREE = await import(process.env.ATLAS_THREE_PATH || 'three');
  for (const t of [0, 0.33, 0.83, 1]) for (const sex of ['female', 'male', 'hermaphrodite']) for (const lod of [0, 1, 2]) {
    const s = createSpecimen(THREE, { t, sex, morphotype: 0.5, seed: 42042, lod });
    const ids = new Set(getSelectableMeshes(s).map((m) => m.userData.structureId));
    assert.equal(ids.size, 32, `32 selectable ids t=${t} ${sex} lod=${lod}`);
    assert.ok(countDrawCalls(s) <= 400, `draw calls <=400 t=${t} ${sex} lod=${lod}: ${countDrawCalls(s)}`);
    assert.match(s.userData.specimen.disclaimer, /illustrative/i);
  }
  meshNote = 'mesh contract PASS (three resolved)';
} catch (e) { if (!/Cannot find|ERR_MODULE_NOT_FOUND/.test(String(e))) throw e; }
console.log(`atlas specimen generator: PASS (32 ids, plain copy, params; ${meshNote})`);
