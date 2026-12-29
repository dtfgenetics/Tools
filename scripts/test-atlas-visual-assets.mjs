// Run: node scripts/test-atlas-visual-assets.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { getApprovedVisuals, renderVisualSlotCard } from '../site/public-route-patch/atlas/atlas-visual-assets-v1.mjs';
const dir = new URL('../site/public-route-patch/atlas/assets/', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('atlas-visual-manifest-v1.json', dir), 'utf8'));
const approved = getApprovedVisuals(manifest);
assert.equal(approved.length, 102, '54 prior + 47 Gemini crops = 102 approved+enabled');
assert.equal(new Set(approved.map(s=>s.slotId)).size,102);
for (const s of approved) {
  assert.match(s.fileName, /^(ATLAS-REF|ANA|DEV|PHY|DIA|MIC)(-\d{3})?-[A-Z0-9-]+-V0[123]\.webp$/);
  assert.match(s.payloadFile, /\.webp\.b64$/); assert.equal(s.encoding, 'webp-q88');
  assert.match(s.pngSha256, /^[0-9a-f]{64}$/, `${s.slotId} PNG provenance hash`);
  assert.ok(s.alt.length > 20); assert.ok(s.widthPx >= 300 && s.heightPx >= 250, `${s.slotId} plate dimensions`);
  const buf = Buffer.from(readFileSync(new URL(s.payloadFile, dir), 'utf8'), 'base64');
  assert.equal(createHash('sha256').update(buf).digest('hex'), s.sha256, `${s.slotId} payload hash`);
  assert.equal(buf.length, s.bytes, `${s.slotId} payload bytes`);
  assert.equal(buf.toString('ascii',0,4), 'RIFF', `${s.slotId} RIFF signature`);
  assert.equal(buf.toString('ascii',8,12), 'WEBP', `${s.slotId} WebP signature`);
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
// Photoreal root plate carries no scale overlay / no scale claim (generated imagery)
const ref003 = approved.find(s=>s.slotId==='ATLAS-REF-003');
assert.equal(ref003.scaleOverlay, undefined, 'ATLAS-REF-003 scaleOverlay removed');
assert.equal(ref003.scaleClaim, 'none');
// Superseded alternates are recorded outside slots[] and never enabled
assert.ok(Array.isArray(manifest.supersededAlternates) && manifest.supersededAlternates.length > 0);
for (const a of manifest.supersededAlternates) {
  assert.equal(a.approvalStatus, 'superseded', `${a.slotId} alternate status`);
  assert.equal(a.enabled, false, `${a.slotId} alternate disabled`);
}
// Honest photoreal labels preserved on photoreal primaries
for (const s of approved.filter(s=>s.medium==='photorealistic-generated-imagery')) {
  assert.equal(s.isPhotograph, false, `${s.slotId} not a photograph`);
  assert.equal(s.isCalibratedMicroscopy, false, `${s.slotId} not calibrated microscopy`);
  assert.equal(s.scaleClaim, 'none', `${s.slotId} no scale claim`);
}
console.log('atlas visual assets: 102 approved, hashes/WebP/IDs verified');
// Plate content + structure filtering + href (wiring round)
import { plateHrefForStructure } from '../site/public-route-patch/atlas/atlas-visual-assets-v1.mjs';
const content = JSON.parse(readFileSync(new URL('../site/public-route-patch/atlas/data/atlas-plate-content-v1.json', import.meta.url),'utf8'));
assert.equal(Object.keys(content.plates).length, 102, '102 content plates');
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

// Gemini plate crops: honest generated/simulated labels, tags wired
import { getApprovedVisualsByTag } from '../site/public-route-patch/atlas/atlas-visual-assets-v1.mjs';
const gemini = approved.filter(s=>s.fileName.includes('GEMINI'));
assert.equal(gemini.length, 47, '47 Gemini sub-panel crops');
for (const s of gemini) {
  assert.equal(s.isPhotograph, false); assert.equal(s.isCalibratedMicroscopy, false);
  assert.equal(s.scaleClaim, 'none'); assert.match(s.alt, /Not a photograph/);
  assert.ok(s.tags && Object.keys(s.tags).length, `${s.slotId} tags`);
}
assert.equal(getApprovedVisualsByTag(manifest,'timelapseFrame',1).length,2);
assert.ok(getApprovedVisualsByTag(manifest,'morphotypes','indica').length>=5);
assert.ok(getApprovedVisualsByTag(manifest,'morphotypes','sativa').length>=5);
assert.ok(getApprovedVisualsByTag(manifest,'sexes','male').length>=4);
assert.ok(getApprovedVisualsByTag(manifest,'concepts','genetics-environment').length>=8);
assert.ok(approved.filter(s=>s.slotId.startsWith('MIC-')).every(s=>s.medium.includes('simulated')||s.slotId<'MIC-004'));
console.log('gemini crops: honest labels + timelapse/type/sex/concept tags verified');
