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
// Regression guard (PR #633 calculators CI): the panel must stay in-flow in
// the inspector column. A sticky/fixed bottom sheet pinned over the anatomy
// focus buttons intercepts the click that switches structures on mobile.
const indexHtml=readFileSync(new URL('index.html',root),'utf8');
const panelAt=indexHtml.indexOf('data-learning-panel');
assert.ok(panelAt>indexHtml.indexOf('data-plant-inspector')&&panelAt<indexHtml.indexOf('atlas-guided-tour'),'panel section must sit in-flow after the inspector, before the guided tour');
const css=readFileSync(new URL('atlas-v5.css',root),'utf8');
const panelCss=css.slice(css.indexOf('/* Learning panel'));
assert.ok(panelCss.includes('.atlas-learning-panel{position:relative'),'panel must be position:relative');
assert.ok(!/\.atlas-learning-panel\{[^}]*position:(sticky|fixed)/.test(panelCss),'panel must not be sticky/fixed overlay');
const panelSrc=readFileSync(new URL('atlas-learning-panel-v1.mjs',root),'utf8');
assert.ok(!panelSrc.includes('payloadFile:null'),'panel plate must keep payloadFile so .png.b64 plates decode instead of 404ing');
assert.ok(panelSrc.includes("e.detail.id === 'whole'"),'panel must hide on whole-plant reset');
console.log('learning panel: in-flow placement, no overlay, payload plate guards passed');
// Phase A SpecimenContext: defaults, aliases, invalid fallback, URL round-trip.
import { normalizeContext, contextFromSearch, contextToSearch, createSpecimenContext, DEFAULT_CONTEXT } from '../site/public-route-patch/atlas/atlas-specimen-context-v1.mjs';
assert.deepEqual(normalizeContext({}), DEFAULT_CONTEXT);
assert.equal(normalizeContext({stage:'mid_flower'}).stage,'flowering');
assert.equal(normalizeContext({stage:'bogus',sex:'x',type:'y'}).stage,'flowering');
assert.equal(normalizeContext({type:'indica'}).morphotype,'indica_leaning');
const parsed=contextFromSearch('?focus=leaf-module&stage=seedling&sex=male&type=sativa&junk=1');
assert.equal(parsed.focus,'leaf-module'); assert.equal(parsed.context.stage,'seedling'); assert.equal(parsed.context.sex,'male');
assert.ok(contextToSearch(parsed.context,'leaf-module').includes('focus=leaf-module'));
assert.equal(contextFromSearch('?stage=%').context.stage,'flowering');
const sc=createSpecimenContext({}); let seen=null; sc.subscribe(c=>seen=c); sc.set({stage:'vegetative'}); assert.equal(seen.stage,'vegetative');
// Panel required fields + stageNote uses context; evidence empty honest.
for(const h of hot){const m=buildPanelModel(h.id,{...ctx,context:parsed.context});assert.ok(m.structureId&&m.title&&m.stageNote.includes('Seedling')&&m.definition&&m.function&&m.representationLabel,h.id);assert.ok('evidence' in m && 'lessonLink' in m,h.id);}
const noEv=buildPanelModel(hot[0].id,{...ctx,evidenceById:new Map()}); assert.equal(noEv.evidenceEmpty,true); assert.equal(noEv.evidence,null);
console.log('specimen context + panel contract: defaults/aliases/URL/fields/empty-evidence passed');
