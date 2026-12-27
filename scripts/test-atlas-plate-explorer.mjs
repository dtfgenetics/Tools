// Run: node scripts/test-atlas-plate-explorer.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PLATE_HOTSPOTS, PLATE_SLOT_ID } from '../site/public-route-patch/atlas/atlas-plate-explorer-v1.mjs';
import { structureInfo } from '../site/public-route-patch/atlas/atlas-structure-info-v1.mjs';
import { getApprovedVisuals } from '../site/public-route-patch/atlas/atlas-visual-assets-v1.mjs';
const atlas = new URL('../site/public-route-patch/atlas/', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('assets/atlas-visual-manifest-v1.json', atlas), 'utf8'));
const hotspots = JSON.parse(readFileSync(new URL('data/hotspots-v4.json', atlas), 'utf8')).hotspots;
const ids = new Set(hotspots.map((h) => h.id));
assert.ok(PLATE_HOTSPOTS.length >= 15, 'major structures clickable');
assert.equal(new Set(PLATE_HOTSPOTS.map((h) => h.id)).size, PLATE_HOTSPOTS.length, 'unique pins');
for (const h of PLATE_HOTSPOTS) {
  assert.ok(ids.has(h.id), `pin ${h.id} is a real structure`);
  assert.ok(structureInfo(h.id)?.summary && structureInfo(h.id)?.overview, `pin ${h.id} has plain copy`);
  assert.ok(h.x >= 3 && h.x <= 97 && h.y >= 3 && h.y <= 97, `pin ${h.id} on plate`);
  assert.ok(h.label.length > 2);
}
for (const need of ['flower-anatomy','leaf-module','stem-vascular','nodes-branching','root-system','bract','stigma','root-crown'])
  assert.ok(PLATE_HOTSPOTS.some((h) => h.id === need), `major part ${need} clickable`);
const slot = getApprovedVisuals(manifest).find((s) => s.slotId === PLATE_SLOT_ID);
assert.ok(slot, 'glass plate slot approved+enabled');
assert.equal(slot.medium, 'photorealistic-generated-imagery');
assert.equal(slot.isPhotograph, false);
const index = readFileSync(new URL('index.html', atlas), 'utf8');
for (const marker of ['data-plate-explorer', 'data-view-toggle', 'mountPlateExplorer', 'mountViewToggle', 'atlas-plate-explorer-v1.css'])
  assert.ok(index.includes(marker), `index wires ${marker}`);
const css = readFileSync(new URL('atlas-plate-explorer-v1.css', atlas), 'utf8');
assert.ok(css.includes('.plate-region{'), 'wire-map region targets');
assert.ok(css.includes('min-height:44px'), '44px mode targets');
assert.ok(css.includes('@media (max-width:820px)'), 'mobile layout');
console.log(`atlas plate explorer: ${PLATE_HOTSPOTS.length} clickable markers verified`);
