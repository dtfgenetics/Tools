// Run: node scripts/test-atlas-visual-assets.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { getApprovedVisuals, renderVisualSlotCard } from '../site/public-route-patch/atlas/atlas-visual-assets-v1.mjs';
const dir = new URL('../site/public-route-patch/atlas/assets/', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('atlas-visual-manifest-v1.json', dir), 'utf8'));
const approved = getApprovedVisuals(manifest);
assert.equal(approved.length, 8, 'REF 001-004 + ANA 001-004 approved+enabled');
assert.deepEqual(approved.map(s=>s.slotId), ['ATLAS-REF-001','ATLAS-REF-002','ATLAS-REF-003','ATLAS-REF-004','ANA-001','ANA-002','ANA-003','ANA-004']);
for (const s of approved) {
  assert.match(s.fileName, /^(ATLAS-REF|ANA-\d{3})-[A-Z-]+-V01\.png$/);
  assert.ok(s.alt.length > 20); assert.equal(s.widthPx, 1536); assert.equal(s.heightPx, 2048);
  const buf = Buffer.from(readFileSync(new URL(s.payloadFile, dir), 'utf8'), 'base64');
  assert.equal(createHash('sha256').update(buf).digest('hex'), s.sha256, `${s.slotId} payload hash`);
  assert.deepEqual([...buf.subarray(0,8)], [0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a], 'PNG signature');
}
// Loader refuses unapproved/disabled
assert.equal(getApprovedVisuals({slots:[{approvalStatus:'pending_review',enabled:false},{approvalStatus:'approved',enabled:false}]}).length, 0);
assert.equal(renderVisualSlotCard({approvalStatus:'pending_review',enabled:true}), null);
// Canonical IDs exist
const anatomy = JSON.parse(readFileSync(new URL('../site/public-route-patch/atlas/data/anatomy-registry-v1.json', import.meta.url),'utf8'));
const anatomyIds = new Set((anatomy.structures??[]).map(x=>x.structureId??x.id));
const evidence = JSON.parse(readFileSync(new URL('../site/public-route-patch/atlas/data/evidence-registry-v1.json', import.meta.url),'utf8'));
const evidenceIds = new Set((evidence.structures??evidence.entries??[]).map(x=>x.structureId??x.id));
for (const s of approved) {
  for (const id of s.structureIds) assert.ok(anatomyIds.has(id), `anatomy id ${id}`);
  for (const id of s.evidenceIds) assert.ok(evidenceIds.has(id), `evidence id ${id}`);
}
assert.ok(approved[2].scaleOverlay, 'root plate scale overlay spec');
console.log('atlas visual assets: 8 approved (REF 4 + ANA 4), hashes/PNG/IDs verified');
// Plate content + structure filtering + href (wiring round)
import { plateHrefForStructure } from '../site/public-route-patch/atlas/atlas-visual-assets-v1.mjs';
const content = JSON.parse(readFileSync(new URL('../site/public-route-patch/atlas/data/atlas-plate-content-v1.json', import.meta.url),'utf8'));
for (const s of approved) {
  const c = content.plates[s.slotId];
  assert.ok(c?.copy?.length > 40 && c.labels.length >= 4 && c.limits, `${s.slotId} content`);
  assert.ok(['supported_representation','illustrative_approximation'].includes(c.tier));
}
assert.ok(getApprovedVisuals(manifest, 'root-system').length >= 1);
assert.equal(getApprovedVisuals(manifest, 'no-such-structure').length, 0);
assert.match(plateHrefForStructure(manifest, 'leaf-module'), /^#plate-/);
const index = readFileSync(new URL('../site/public-route-patch/atlas/index.html', import.meta.url),'utf8');
assert.ok(index.includes('data-plate-gallery') && index.includes('mountPlateGallery'));
console.log('plate content/wiring verified');
