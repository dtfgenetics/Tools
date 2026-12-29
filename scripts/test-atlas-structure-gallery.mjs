// Run: node scripts/test-atlas-structure-gallery.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { galleryForStructure } from '../site/public-route-patch/atlas/atlas-structure-gallery-v1.mjs';
const atlas = new URL('../site/public-route-patch/atlas/', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('assets/atlas-visual-manifest-v1.json', atlas), 'utf8'));
const content = JSON.parse(readFileSync(new URL('data/atlas-plate-content-v1.json', atlas), 'utf8'));
const hotspots = JSON.parse(readFileSync(new URL('data/hotspots-v4.json', atlas), 'utf8')).hotspots;
assert.equal(hotspots.length, 32, '32 anatomical structures');
let total = 0;
for (const h of hotspots) {
  const gallery = galleryForStructure(manifest, h.id);
  assert.ok(gallery.length >= 1, `${h.id} has at least one approved close-up`);
  assert.equal(new Set(gallery.map((s) => s.slotId)).size, gallery.length, `${h.id} no duplicate pictures`);
  for (const slot of gallery) {
    assert.equal(slot.approvalStatus, 'approved', `${slot.slotId} approved`);
    assert.equal(slot.enabled, true, `${slot.slotId} enabled`);
    assert.ok(slot.structureIds.includes(h.id), `${slot.slotId} shows ${h.id}`);
    assert.ok(content.plates[slot.slotId]?.copy, `${slot.slotId} has its own explanation`);
    assert.ok(slot.alt, `${slot.slotId} has alt text`);
  }
  total += gallery.length;
}
// License-held / unapproved / disabled / superseded material can never enter.
const held = { slots: [
  { slotId: 'HOLD-1', approvalStatus: 'pending_review', enabled: true, fileName: 'x.webp', structureIds: ['bract'] },
  { slotId: 'HOLD-2', approvalStatus: 'approved', enabled: false, fileName: 'y.webp', structureIds: ['bract'] },
  { slotId: 'ANA-999', approvalStatus: 'approved', enabled: true, fileName: 'z.webp', structureIds: ['bract'] },
  { slotId: 'ATLAS-REF-999', approvalStatus: 'approved', enabled: true, fileName: 'w.webp', structureIds: ['bract'] },
] };
assert.deepEqual(galleryForStructure(held, 'bract').map((s) => s.slotId), ['ANA-999', 'ATLAS-REF-999'],
  'only approved+enabled, close-ups before whole-plant plates');
assert.deepEqual(galleryForStructure(manifest, 'no-such-part'), [], 'unknown part: honest empty gallery');
for (const file of ['atlas-learning-panel-v1.mjs', 'atlas-plate-explorer-v1.mjs']) {
  const src = readFileSync(new URL(file, atlas), 'utf8');
  assert.ok(src.includes('renderStructureGallery'), `${file} shows the gallery`);
}
const index = readFileSync(new URL('index.html', atlas), 'utf8');
assert.ok(index.includes('atlas-structure-gallery-v1.css'), 'index loads gallery styles');
const css = readFileSync(new URL('atlas-structure-gallery-v1.css', atlas), 'utf8');
assert.ok(css.includes('min-height:44px'), '44px gallery targets');
console.log(`atlas structure gallery: 32 structures, ${total} approved picture placements verified`);
