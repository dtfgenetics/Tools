import test from 'node:test';
import assert from 'node:assert/strict';
import {createAnnotationRegion} from '../site/public-route-patch/atlas/anatomy-explorer/annotation-region.mjs';
import {pickLeafRegion,leafRegions} from '../site/public-route-patch/atlas/anatomy-explorer/leaf-regions.mjs';
const outer=[[0,0],[1,0],[1,1],[0,1]],hole=[[.25,.25],[.25,.75],[.75,.75],[.75,.25]];
test('polygon selection, holes, boundaries and physical calibration',()=>{const r=createAnnotationRegion([outer,hole]);assert.equal(r.normalizedArea,.75);assert.equal(r.contains(0,.5),true);assert.equal(r.contains(.5,.5),false);assert.equal(r.contains(.25,.5),false);assert.equal(r.contains(.1,.1),true);assert.equal(r.areaMicrometersSquared({width:100,height:200,umPerPixelX:.5,umPerPixelY:.2}),1500);assert.throws(()=>r.areaMicrometersSquared(),RangeError);});
test('invalid geometry and overlapping holes rejected',()=>{assert.throws(()=>createAnnotationRegion([[[0,0],[1,1],[0,1],[1,0]]]),RangeError);assert.throws(()=>createAnnotationRegion([outer,hole,hole]),RangeError);assert.throws(()=>createAnnotationRegion([outer,[[.1,.1],[.2,.1],[.2,1],[.1,1]]]),RangeError);});
test('six schematic regions map to correct tissue and exclude empty margin',()=>{assert.equal(leafRegions.length,6);for(const [x,y,id] of [[100,25,'cuticle'],[100,40,'upper-epidermis'],[100,80,'palisade'],[100,130,'spongy'],[100,185,'lower-epidermis'],[226,185,'stoma']])assert.equal(pickLeafRegion(x/440,y/210)?.id,id);assert.equal(pickLeafRegion(0,0),null);});

import {readFile} from 'node:fs/promises';
import {makeLeafSectionGeometry,serializeLeafSectionGeometry} from './geometry/build-leaf-section-geometry.mjs';
import generatedLeaf from '../site/public-route-patch/atlas/anatomy-explorer/leaf-section-geometry.mjs';
test('browser leaf geometry is exactly reproducible from the same six annotation regions',async()=>{
 assert.deepEqual(generatedLeaf,makeLeafSectionGeometry());
 assert.equal(await readFile(new URL('../site/public-route-patch/atlas/anatomy-explorer/leaf-section-geometry.mjs',import.meta.url),'utf8'),serializeLeafSectionGeometry());
 assert.deepEqual(generatedLeaf.sections.map(s=>s.id),leafRegions.map(r=>r.id));
 const lower=generatedLeaf.sections.find(s=>s.id==='lower-epidermis');
 assert.ok(lower.indices.length>6,'stoma hole must be triangulated');
 for(const s of generatedLeaf.sections){assert.ok(s.positions.every(Number.isFinite));assert.ok(s.indices.every(i=>Number.isInteger(i)&&i>=0&&i<s.positions.length/3));}
});

import {stemRegions,pickStemRegion} from '../site/public-route-patch/atlas/anatomy-explorer/stem-regions.mjs';
import stemGeometry from '../site/public-route-patch/atlas/anatomy-explorer/stem-section-geometry.mjs';
import {makeStemSectionGeometry,serializeStemSectionGeometry} from './geometry/build-stem-section-geometry.mjs';
test('stem tissue groups reproduce geometry and radial vascular order',async()=>{
 assert.deepEqual(stemGeometry,makeStemSectionGeometry());assert.equal(await readFile(new URL('../site/public-route-patch/atlas/anatomy-explorer/stem-section-geometry.mjs',import.meta.url),'utf8'),serializeStemSectionGeometry());
 assert.equal(stemRegions.length,7);assert.equal(stemGeometry.sections.length,27);
 for(const [x,y,id] of [[.5,.5,'pith'],[.72,.5,'xylem'],[.758,.5,'cambium'],[.79,.5,'phloem'],[.5,.77,'ground'],[.87,.5,'cortex'],[.945,.5,'epidermis']]) assert.equal(pickStemRegion(x,y)?.id,id);
 assert.equal(pickStemRegion(0,0),null);
 for(const p of stemGeometry.sections){assert.ok(p.indices.every(i=>Number.isInteger(i)&&i>=0&&i<p.positions.length/3));}
});
