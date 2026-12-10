import test from 'node:test';
import assert from 'node:assert/strict';
import {createAnnotationRegion} from '../site/public-route-patch/atlas/anatomy-explorer/annotation-region.mjs';
import {pickLeafRegion,leafRegions} from '../site/public-route-patch/atlas/anatomy-explorer/leaf-regions.mjs';
const outer=[[0,0],[1,0],[1,1],[0,1]],hole=[[.25,.25],[.25,.75],[.75,.75],[.75,.25]];
test('polygon selection, holes, boundaries and physical calibration',()=>{const r=createAnnotationRegion([outer,hole]);assert.equal(r.normalizedArea,.75);assert.equal(r.contains(0,.5),true);assert.equal(r.contains(.5,.5),false);assert.equal(r.contains(.25,.5),false);assert.equal(r.contains(.1,.1),true);assert.equal(r.areaMicrometersSquared({width:100,height:200,umPerPixelX:.5,umPerPixelY:.2}),1500);assert.throws(()=>r.areaMicrometersSquared(),RangeError);});
test('invalid geometry and overlapping holes rejected',()=>{assert.throws(()=>createAnnotationRegion([[[0,0],[1,1],[0,1],[1,0]]]),RangeError);assert.throws(()=>createAnnotationRegion([outer,hole,hole]),RangeError);assert.throws(()=>createAnnotationRegion([outer,[[.1,.1],[.2,.1],[.2,1],[.1,1]]]),RangeError);});
test('six schematic regions map to correct tissue and exclude empty margin',()=>{assert.equal(leafRegions.length,6);for(const [x,y,id] of [[100,25,'cuticle'],[100,40,'upper-epidermis'],[100,80,'palisade'],[100,130,'spongy'],[100,185,'lower-epidermis'],[226,185,'stoma']])assert.equal(pickLeafRegion(x/440,y/210)?.id,id);assert.equal(pickLeafRegion(0,0),null);});
