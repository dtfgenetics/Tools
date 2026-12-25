import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildPanelModel, REPRESENTATION_LABELS } from '../site/public-route-patch/atlas/atlas-learning-panel-v1.mjs';
import { evidenceIdForHotspot } from '../site/public-route-patch/atlas/atlas-specimen-controller-v1.js';
const root=new URL('../site/public-route-patch/atlas/',import.meta.url);
const hot=JSON.parse(readFileSync(new URL('data/hotspots-v4.json',root),'utf8')).hotspots;
const ana=JSON.parse(readFileSync(new URL('data/anatomy-registry-v1.json',root),'utf8')).structures;
const ev=JSON.parse(readFileSync(new URL('data/evidence-registry-v1.json',root),'utf8')).structures;
const man=JSON.parse(readFileSync(new URL('assets/atlas-visual-manifest-v1.json',root),'utf8'));
const ctx={hotspots:hot,anatomy:ana,evidenceById:new Map(ev.map(e=>[e.structureId,e])),evidenceIdFor:evidenceIdForHotspot,manifest:man};
assert.equal(hot.length,32);
let withPlate=0;
for(const h of hot){const m=buildPanelModel(h.id,ctx);assert.ok(m&&m.label&&m.copy,h.id);assert.ok(m.representationLabel,h.id);if(m.plate)withPlate++;}
assert.equal(buildPanelModel('nope',ctx),null);
assert.ok(REPRESENTATION_LABELS['semantic-3d-anchor'].includes('Marker'));
console.log(`learning panel: 32 structures, ${withPlate} with approved plate`);
