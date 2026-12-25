#!/usr/bin/env node
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { buildLeafletSurface, leafletSurfaceZ, sampleLeafletSurface } from '../site/public-route-patch/atlas/atlas-leaf-geometry.mjs';

import { buildBractSurface } from '../site/public-route-patch/atlas/atlas-flower-geometry.mjs';
import { validateEvidenceRegistry } from '../site/public-route-patch/atlas/atlas-specimen-controller-v1.js';

const root = process.cwd();
const atlasRoot = path.join(root, 'site/public-route-patch/atlas');
const errors = [];
const ok = (condition, message) => { if (!condition) errors.push(message); };
const read = (relative) => {
  const file = path.join(atlasRoot, relative);
  try { return fs.readFileSync(file, 'utf8'); }
  catch (error) { errors.push(`Cannot read ${path.relative(root, file)}: ${error.message}`); return ''; }
};

for (const relative of [
  'index.html',
  '.htaccess',
  'atlas-3d-v4.js',
  'atlas-leaf-geometry.mjs',
  'atlas-flower-geometry.mjs',
  'atlas-3d-bootstrap.js',
  'atlas-v5.css',
  'atlas-module-v1.css',
  'atlas-anatomy-index-v1.js',
  'atlas-guided-tour-v1.js',
  'atlas-study-progress-v1.js',
  'atlas-evidence-v1.mjs',
  'study/index.html',
  'study/study.js',
  'data/study-paths-v1.json',
  'notebook/index.html',
  'notebook/notebook.js',
  'notebook/compare/index.html',
  'notebook/compare/compare.js',
  'module.js',
  'data/systems.json',
  'data/hotspots-v4.json',
  'data/anatomy-registry-v1.json',
  'data/evidence-registry-v1.json',
  'atlas-specimen-controller-v1.js',
  'atlas-sectioning-v1.js',
  'atlas-annotation-v1.js',
  'atlas-material-library-v1.js',
  'atlas-microscopy-v1.js',
  'atlas-context-recovery-v1.js',
  'atlas-specimen-ui-v1.js',
  'atlas-glb-loader-v1.js',
  'atlas-perf-monitor-v1.js',
  'data/evidence-map-v1.json',
  'models/model-manifest-v4.json',
  'models/README.md'
]) {
  ok(fs.existsSync(path.join(atlasRoot, relative)), `Missing canonical Atlas file: ${relative}`);
}

// Atlas modules are served from their own directory, not /assets/.
// Strict module loading must not receive the hosting default text/plain.
const mimePolicy=read('.htaccess');
ok(/^\s*AddType\s+application\/javascript\s+\.js\s+\.mjs\s*$/m.test(mimePolicy), 'Atlas requires scoped JavaScript MIME for .mjs imports');
ok(/^\s*Header set X-Content-Type-Options "nosniff"\s*$/m.test(mimePolicy), 'Atlas MIME policy must preserve nosniff');

const moduleStyles = read('atlas-module-v1.css');
ok(moduleStyles.includes('THC Living Plant Atlas — Shared Module Design System'), 'Shared Atlas module stylesheet missing release marker');
ok(moduleStyles.includes('var(--dtf-global-header-height, var(--site-header-fallback))'), 'Shared Atlas module stylesheet must respect the global header height contract');
ok(moduleStyles.includes('--accent:   #9fe870'), 'Shared Atlas module stylesheet missing V5 lime accent token');

for (const moduleRoute of [
  'diagnostics',
  'root-system',
  'leaf-module',
  'photosynthesis-carbon',
  'water-relations',
  'mineral-nutrition',
  'flower-anatomy',
  'stress-defense',
  'hormones-signaling',
  'reproductive-biology',
  'genetics-phenotype',
  'nodes-branching',
  'stem-vascular',
  'trichomes-resin',
  'seed-germination',
  'environmental-physiology',
  'flowers'
]) {
  const modulePage = read(`${moduleRoute}/index.html`);
  ok(modulePage.includes('href="/atlas/atlas-module-v1.css"'), `Atlas module ${moduleRoute} must load the shared V5 module stylesheet`);
  ok(/<meta name="viewport"[^>]*width=device-width/i.test(modulePage), `Atlas module ${moduleRoute} missing responsive viewport metadata`);
  ok(/<h1(?:\s|>)/i.test(modulePage), `Atlas module ${moduleRoute} missing primary H1`);
  ok(modulePage.includes('class="topbar"'), `Atlas module ${moduleRoute} missing shared topbar shell`);
  ok(!modulePage.toLowerCase().includes('#f5f3e9'), `Atlas module ${moduleRoute} regressed to retired cream theme`);
}

const diagnosticIntakeHtml = read('diagnostics/evidence-intake/index.html');
const diagnosticIntakeDemo = read('diagnostics/evidence-intake/observation-demo.mjs');
const diagnosticIntakeValidation = read('diagnostics/evidence-intake/observation-validation.mjs');
let diagnosticIntakeSchema;
try { diagnosticIntakeSchema = JSON.parse(read('diagnostics/evidence-intake/root-zone-observation-template.json')); }
catch (error) { errors.push('Invalid diagnostics evidence-intake schema: ' + error.message); }
ok(read('diagnostics/index.html').includes('/atlas/diagnostics/evidence-intake/'), 'Diagnostics hub missing evidence-intake route link');
ok(diagnosticIntakeHtml.includes('<form id="intake"'), 'Evidence-intake route missing intake form');
ok(diagnosticIntakeHtml.includes('role="alert"') && diagnosticIntakeHtml.includes('aria-live="polite"'), 'Evidence-intake route missing accessible status regions');
ok(diagnosticIntakeDemo.includes('validateObservation') && diagnosticIntakeDemo.includes('root-zone-observation-template.json'), 'Evidence-intake demo missing validation/schema wiring');
ok(diagnosticIntakeValidation.includes('export function validateObservation'), 'Evidence-intake validation module missing validateObservation export');
if (diagnosticIntakeSchema) {
  ok(diagnosticIntakeSchema.schemaVersion === 1, 'Evidence-intake schema must use schemaVersion 1');
  ok(Array.isArray(diagnosticIntakeSchema.fields) && diagnosticIntakeSchema.fields.length === 13, 'Evidence-intake schema must define exactly 13 observation fields');
  ok(Array.isArray(diagnosticIntakeSchema.measurementMetadata) && diagnosticIntakeSchema.measurementMetadata.includes('method') && diagnosticIntakeSchema.measurementMetadata.includes('sampleLocation'), 'Evidence-intake schema missing measurement method/location metadata');
}

const index = read('index.html');
const scriptSources = [...index.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/gi)].map(match => match[1]);
for (const file of ['atlas-anatomy-index-v1.js', 'atlas-v3.js']) {
  const url = '/atlas/' + file;
  const digest = createHash('sha256').update(read(file)).digest('hex').slice(0, 16);
  const sources = scriptSources.filter(src => src === url || src.startsWith(url + '?'));
  ok(sources.length === 1 && sources[0] === url + '?v=' + digest,
    `The Atlas script ${file} must load exactly once with its current content version (?v=${digest}).`);
}
for (const token of [
  '/atlas/atlas-v5.css',
  '/atlas/atlas-3d-bootstrap.js',
  'data-anatomy-index',
  'data-atlas-tour',
  '/atlas/atlas-guided-tour-v1.js',
  'id="system-tree"',
  'data-system-tree',
  'data-tree-expand',
  'data-tree-collapse',
  'id="accessible-anatomy"',
  'aria-label="Plant Atlas system navigation"',
  'atlas-tree-group',
  'id="scientific-media"',
  'atlas-media-grid',
  'All four previously identified scientific-visual gaps now have dedicated conceptual references.',
  'id="compare-systems"',
  'data-compare-system-a',
  'data-compare-system-b',
  'data-system-compare',
  '/atlas/study/',
  '/atlas/notebook/',
  '/terpene-atlas/'
]) ok(index.includes(token), `Atlas index missing current wiring: ${token}`);


// Every newly published reference plate must be linked from its lesson and the hub.
for (const slug of ['mineral-nutrition', 'hormones-signaling', 'stress-defense']) {
  const asset = `assets/${slug}-process-reference.svg`;
  const svg = read(asset);
  const lesson = read(`${slug}/index.html`);
  ok(svg.includes('<title id="title">') && svg.includes('<desc id="desc">'), `Atlas visual missing accessible SVG labels: ${asset}`);
  ok(index.includes(`/atlas/${asset}`), `Atlas hub missing diagram link: ${asset}`);
  ok(lesson.includes(`/atlas/${asset}`), `Atlas lesson missing diagram: ${slug}`);
}

const notebookHtml = read('notebook/index.html');
for (const token of [
  'Atlas Observation Notebook',
  'data-form',
  'data-entries',
  'data-export',
  'data-import',
  '/atlas/diagnostics/',
  '/growlens/',
  '/atlas/notebook/notebook.js',
  '/atlas/notebook/compare/',
  'Optional plant-growth measurements',
  'name="heightCm"',
  'name="widthCm"',
  'name="stemDiameterMm"',
  'name="leafCount"',
  'name="nodeCount"',
  'name="internodeLengthCm"',
  'name="branchCount"',
  'name="flowerDays"',
  'data-clear-all'
]) ok(notebookHtml.includes(token), `Atlas notebook HTML missing contract: ${token}`);

const notebookRuntime = read('notebook/notebook.js');
for (const token of [
  'dtf.atlas.observation-notebook.v1',
  'localStorage',
  'MAX=250',
  'workingDifferential',
  'nextCheck',
  '[data-export]',
  '[data-import]',
  '[data-clear-all]',
  'growthMetrics',
  "type:'plant-observation'",
  "type:'plant-growth'",
  "toolId:'plant-atlas'",
  'possibleCauses',
  'measuredGrowth',
  'All Atlas observations cleared.'
]) ok(notebookRuntime.includes(token), `Atlas notebook runtime missing contract: ${token}`);


const compareHtml = read('notebook/compare/index.html');
for (const token of [
  'Compare Atlas Observations',
  'data-app',
  '/atlas/notebook/',
  '/atlas/notebook/compare/compare.js'
]) ok(compareHtml.includes(token), `Atlas observation comparison HTML missing contract: ${token}`);

const compareRuntime = read('notebook/compare/compare.js');
for (const token of [
  'dtf.atlas.observation-notebook.v1',
  'localStorage',
  'baselineId',
  'followupId',
  'Working differential',
  'Next discriminating check'
]) ok(compareRuntime.includes(token), `Atlas observation comparison runtime missing contract: ${token}`);


const studyRuntime = read('atlas-study-progress-v1.js');
for (const token of [
  'dtf.atlas.study-progress.v1',
  'visited',
  'completed',
  'Mark system complete',
  '/atlas/study/',
  'localStorage'
]) ok(studyRuntime.includes(token), `Atlas study progress runtime missing contract: ${token}`);

const studyHtml = read('study/index.html');
for (const token of [
  'Atlas Study Dashboard',
  'data-visited',
  'data-completed',
  'data-paths',
  'data-paths-root',
  '/atlas/study/study.js',
  'Progress is not a credential'
]) ok(studyHtml.includes(token), `Atlas study dashboard HTML missing contract: ${token}`);

const studyJs = read('study/study.js');
for (const token of [
  'dtf.atlas.study-progress.v1',
  '/atlas/data/systems.json',
  '/atlas/data/study-paths-v1.json',
  '[data-export]',
  '[data-reset]'
]) ok(studyJs.includes(token), `Atlas study dashboard runtime missing contract: ${token}`);

let studyPaths;
try { studyPaths = JSON.parse(read('data/study-paths-v1.json')); }
catch (error) { errors.push(`Invalid study-paths-v1.json: ${error.message}`); }

const tourRuntime = read('atlas-guided-tour-v1.js');
for (const token of ['root-system','stem-vascular','nodes-branching','leaf-module','flower-anatomy','trichomes-resin','plant-atlas:focus','data-tour-answer','Correct.']) ok(tourRuntime.includes(token), `Atlas guided tour missing contract: ${token}`);

const atlasRuntime = read('atlas-v3.js');
for (const token of ['renderSystemTree','atlas-tree-category','atlas-tree-item','data-tree-expand','data-tree-collapse','populateCompare','renderCompare','compareCard','compareA','compareB','compareA','compareB','systemLabel']) ok(atlasRuntime.includes(token), `Atlas system comparison runtime missing contract: ${token}`);

const atlasCss = read('atlas-v5.css');
for (const legacyStylesheet of [
  '/atlas/atlas-v3.css',
  '/atlas/atlas-v4.css',
  '/atlas/atlas-core-v4.css',
  '/atlas/atlas-site-shell-v5.css',
  '/atlas/atlas-anatomy-index-v1.css'
]) ok(!index.includes(legacyStylesheet), `Atlas index must not load legacy stylesheet: ${legacyStylesheet}`);
ok(index.includes('/atlas/atlas-v5.css'), 'Atlas index must load the V5 single-source stylesheet');
const stylesheetVersion = createHash('sha256').update(atlasCss).digest('hex').slice(0, 16);
ok(index.includes('/atlas/atlas-v5.css?v=' + stylesheetVersion + '"'), 'Atlas stylesheet must use its content version');
ok(/\.topbar,\.atlas-shell\{color:var\(--atlas-text\)\}/.test(atlasCss), 'Atlas dark surfaces must not inherit sitewide light-theme ink');
const fallbackRenderer = read('atlas-3d.js');
const fallbackVersion = createHash('sha256').update(fallbackRenderer).digest('hex').slice(0, 16);
const imports = JSON.parse(index.match(/<script type="importmap">([\s\S]*?)<\/script>/)?.[1] ?? '{}').imports ?? {};
ok(imports['/atlas/atlas-3d.js'] === '/atlas/atlas-3d.js?v=' + fallbackVersion,
   'Fallback renderer import must use its content version');
ok(/renderState = 'ready';\s*if \(modelStatus\) \{\s*modelStatus\.dataset\.state = 'fallback';\s*modelStatus\.textContent = 'Simplified 3D specimen';/.test(fallbackRenderer),
   'Ready fallback renderer must replace the loading badge without claiming V4');
ok(atlasCss.includes('THC Living Plant Atlas V5'), 'Atlas V5 stylesheet missing release marker');
ok(atlasCss.includes('--atlas-accent'), 'Atlas V5 stylesheet missing canonical design tokens');
ok(atlasCss.includes('@media(max-width:820px)'), 'Atlas V5 stylesheet missing mobile layout contract');
for (const token of ['atlas-system-tree','atlas-tree-category','atlas-tree-item','atlas-tree-columns','atlas-compare-controls','atlas-compare-grid','atlas-compare-card','atlas-guided-tour','atlas-tour-controls']) ok(atlasCss.includes(token), `Atlas comparison CSS missing contract: ${token}`);

const bootstrap = read('atlas-3d-bootstrap.js');
for (const token of [
  "import('/atlas/atlas-3d-v4.js?v=",
  'bootPlantAtlasV4',
  "import('/atlas/atlas-3d.js')",
  'shouldUseStaticAuditMode'
]) ok(bootstrap.includes(token), `Atlas bootstrap missing contract: ${token}`);

const renderer = read('atlas-3d-v4.js');
const rendererVersion = renderer.match(/PLANT_ATLAS_V4_VERSION = '([^']+)'/)?.[1];
ok(Boolean(rendererVersion) && bootstrap.includes("import('/atlas/atlas-3d-v4.js?v="+rendererVersion+"')") && index.includes('/atlas/atlas-3d-bootstrap.js?v='+rendererVersion+'"'), 'Whole-plant renderer and bootstrap versions must agree');
for (const [length,width,teeth] of [[1.16,.225,12],[.43,.082,7],[.5,.1,2]]) {
  const {positions:p,uvs,indices} = buildLeafletSurface(length,width,teeth);
  ok(p.length/3 === teeth*6+2 && uvs.length === p.length/3*2 && indices.length/3 === teeth*8, 'Leaflet topology budget');
  ok(p.every(Number.isFinite) && uvs.every(v => Number.isFinite(v) && v>=0 && v<=1), 'Leaflet finite geometry and normalized UVs');
  ok(indices.every(v => Number.isInteger(v) && v>=0 && v<p.length/3), 'Leaflet index bounds');
  for(let j=0;j<indices.length;j+=3){
    const [a,b,c]=indices.slice(j,j+3).map(v=>p.slice(v*3,v*3+3));
    ok((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])>0, 'Leaflet triangle winding and area');
  }
  ok(leafletSurfaceZ(length,.5,0)>leafletSurfaceZ(length,.5,1) && p.at(-1)<0 && p[2]===0, 'Leaflet camber, droop and attachment');
}
// Vein samples must lie on the actual triangulated blade, including the serrated perimeter.
for(const [length,width,teeth] of [[1.16,.225,12],[.43,.082,7],[.5,.1,2]]){
  const surface=buildLeafletSurface(length,width,teeth),p=surface.positions;
  for(let i=0;i<=100;i++){
    const t=i/100;
    for(const u of [-1,-.75,-.36,0,.36,.75,1]){
      const point=sampleLeafletSurface(surface,t,u);
      ok(point.every(Number.isFinite)&&Math.abs(point[1]-length*t)<1e-9,'Finite leaflet sample at requested longitudinal position');
      let onMesh=false;
      for(let k=0;k<surface.indices.length;k+=3){
        const [a,b,c]=surface.indices.slice(k,k+3).map(j=>p.slice(j*3,j*3+3));
        const e=b.map((x,j)=>x-a[j]),f=c.map((x,j)=>x-a[j]),q=point.map((x,j)=>x-a[j]);
        const dot=(x,y)=>x.reduce((sum,z,j)=>sum+z*y[j],0);
        const ee=dot(e,e),ef=dot(e,f),ff=dot(f,f),qe=dot(q,e),qf=dot(q,f),det=ee*ff-ef*ef;
        const v=(qe*ff-qf*ef)/det,w=(qf*ee-qe*ef)/det;
        const residual=q.map((x,j)=>x-v*e[j]-w*f[j]);
        if(v>=-1e-8&&w>=-1e-8&&v+w<=1+1e-8&&Math.hypot(...residual)<1e-8){onMesh=true;break;}
      }
      ok(onMesh,'Leaflet sample conforms to an actual mesh triangle');
    }
  }
}
for(const [t,u] of [[-.1,0],[1.1,0],[.5,1.1],[NaN,0]]){
  let rejected=false;try{sampleLeafletSurface(buildLeafletSurface(1,.2,12),t,u);}catch(error){rejected=error instanceof RangeError;}
  ok(rejected,'Reject invalid vein sampling coordinates');
}
ok(renderer.includes('sampleLeafletSurface(surface, t, u)')&&renderer.includes('veinPathCache'),'Renderer uses cached surface-conforming vein paths');
// Closed, consistently oriented bract meshes: each edge is shared twice.
for(const [rings,sides] of [[6,8],[9,12],[4,6]]){
  const {positions:p,uvs,indices,tip}=buildBractSurface(rings,sides);
  const n=p.length/3, edges=new Map();
  ok(n===(rings-1)*sides+2 && tip===n-1 && indices.length/3===2*sides*(rings-1),'Bract topology and tessellation budget');
  ok(p.every(Number.isFinite) && uvs.length===n*2 && uvs.every(v=>Number.isFinite(v)&&v>=0&&v<=1),'Bract finite coordinates and UV bounds');
  ok(p[1]===-.17 && p[tip*3+1]===.17 && p[tip*3+2]===.035,'Bract base and apical stigma attachment');
  let signedVolume=0;
  for(let i=0;i<indices.length;i+=3){
    const ids=indices.slice(i,i+3);
    ok(ids.every(v=>Number.isInteger(v)&&v>=0&&v<n)&&new Set(ids).size===3,'Bract triangle indices');
    const [a,b,c]=ids.map(v=>p.slice(v*3,v*3+3));
    const u=b.map((v,j)=>v-a[j]),v=c.map((v,j)=>v-a[j]);
    const cross=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
    ok(Math.hypot(...cross)>1e-8,'Bract nondegenerate triangle');
    signedVolume+=a.reduce((sum,x,j)=>sum+x*cross[j],0)/6;
    for(let j=0;j<3;j++){
      const x=ids[j],y=ids[(j+1)%3],key=[Math.min(x,y),Math.max(x,y)].join(':');
      const e=edges.get(key)||[0,0];e[0]++;e[1]+=x<y?1:-1;edges.set(key,e);
    }
  }
  ok([...edges.values()].every(([count,balance])=>count===2&&balance===0)&&signedVolume>0,'Bract closed manifold with outward winding');
}
let invalidBractRejected=false;
try{buildBractSurface(3,8);}catch(error){invalidBractRejected=error instanceof RangeError;}
ok(invalidBractRejected,'Reject invalid bract tessellation');
for(const token of ['buildBractSurface(bractRings, bractSides)','bractSurface.tip * 3','getNormalMatrix(bract.matrix)','addScaledVector(normal, 0.024)','setFromUnitVectors(up, normal)'])ok(renderer.includes(token),'Missing floral attachment wiring: '+token);
let invalidLeafRejected=false;
try{buildLeafletSurface(1,0,12);}catch(error){invalidLeafRejected=error instanceof RangeError;}
ok(invalidLeafRejected,'Reject invalid leaflet dimensions');

for (const token of [
  'GLTFLoader',
  'RoomEnvironment',
  'MODEL_MANIFEST_URL',
  'buildProceduralSpecimen',
  'new THREE.LineSegments',
  'bladeGeometries',
  'specimenVeinSegments',
  'stemPointAtHeight',
  'curve: branch.geometry.parameters.path',
  'specimenMaxAttachmentGap',
  'specimenAzimuthSectors',
  'ThirdOrderRoot',
  'specimenRootAttachmentGap',
  'createReliefTexture',
  'THREE.NoColorSpace',
  'specimenReliefTexels',
  'disposedTexture',
  'proceduralAnchors',
  'specimenLeafletVariety',
  'plant-atlas:selection',
  'contextualAnchors',
  'specimenAnchorCoordinatesFinite',
  'Location context · detail in module',
  'procedural-pbr',
  'IntersectionObserver',
  'ResizeObserver',
  'plant-atlas:focus'
]) ok(renderer.includes(token), `Atlas V4 renderer missing contract: ${token}`);


const moduleRuntime = read('module.js');
for (const token of [
  '/atlas/atlas-study-progress-v1.js',
  'data-atlas-study-runtime',
  "import('/atlas/atlas-evidence-v1.mjs')",
  "evidenceCard.dataset.atlasEvidence=''"
]) ok(moduleRuntime.includes(token), `Atlas module runtime missing study-progress wiring: ${token}`);

for (const customHub of ['root-system/index.html','leaf-module/index.html']) {
  ok(read(customHub).includes('/atlas/atlas-study-progress-v1.js'), `Custom Atlas hub missing study-progress runtime: ${customHub}`);
}

let hotspots;
try { hotspots = JSON.parse(read('data/hotspots-v4.json')); }
catch (error) { errors.push(`Invalid hotspots-v4.json: ${error.message}`); }

if (hotspots) {
  ok(hotspots.schemaVersion === 4, 'hotspots-v4.json must use schemaVersion 4');
  const entries = Array.isArray(hotspots.hotspots) ? hotspots.hotspots : [];
  ok(entries.length >= 32, `Expected at least 32 hotspots; found ${entries.length}`);
  const ids = new Set();
  for (const item of entries) {
    ok(typeof item.id === 'string' && item.id.length > 0, 'Every hotspot needs an id');
    ok(!ids.has(item.id), `Duplicate hotspot id: ${item.id}`);
    ids.add(item.id);
    ok(typeof item.route === 'string' && item.route.startsWith('/atlas/'), `Hotspot ${item.id} needs a canonical Atlas route`);
    ok(Array.isArray(item.anchors) && item.anchors.length > 0, `Hotspot ${item.id} needs at least one anchor`);
  }
}

let toolManifest;
try { toolManifest = JSON.parse(fs.readFileSync(path.join(root, 'migration/manifest.json'), 'utf8')); }
catch (error) { errors.push(`Invalid migration/manifest.json: ${error.message}`); }
const canonicalToolRoutes = new Set(toolManifest?.publicRoutes || []);

let systems;
try { systems = JSON.parse(read('data/systems.json')); }
catch (error) { errors.push(`Invalid systems.json: ${error.message}`); }

if (systems) {
  ok(systems.schemaVersion === 4, 'systems.json must use schemaVersion 4');
  const entries = Array.isArray(systems.systems) ? systems.systems : [];
  ok(entries.length === 16, `Expected exactly 16 Atlas systems; found ${entries.length}`);
  for (const system of entries) {
    ok(typeof system.id === 'string' && system.id.length > 0, 'Every Atlas system needs an id');
    ok(/^\/atlas\/.+\/$/.test(system.route || ''), `System ${system.id} needs a canonical Atlas route`);
    for (const field of ['concepts','measurements','evidenceQuestions','cautions','related']) ok(Array.isArray(system[field]) && system[field].length > 0, `System ${system.id} comparison field ${field} must be populated`);
    ok(Array.isArray(system.connectedTools) && system.connectedTools.length > 0, `System ${system.id} needs at least one connected canonical tool`);
    ok(read('index.html').includes(system.route), `Atlas text navigator missing system route: ${system.route}`);
    for (const visual of system.referenceVisuals || []) ok(read('index.html').includes(visual.src), `Atlas media library missing referenced visual: ${visual.src}`);
    for (const tool of system.connectedTools || []) {
      ok(typeof tool.label === 'string' && tool.label.length > 0, `System ${system.id} connected tool needs a label`);
      ok(canonicalToolRoutes.has(tool.route), `System ${system.id} connected tool route is not canonical in Tools: ${tool.route}`);
      ok(typeof tool.note === 'string' && tool.note.length > 20, `System ${system.id} connected tool needs contextual guidance: ${tool.route}`);
    }
    const relative = (system.route || '').replace(/^\/atlas\//, '').replace(/\/$/, '');
    ok(fs.existsSync(path.join(atlasRoot, relative, 'index.html')), `Missing Atlas system page: ${system.route}`);
  }

  if (studyPaths) {
    ok(studyPaths.schemaVersion === 1, 'study paths must use schemaVersion 1');
    ok(studyPaths.storageKey === 'dtf.atlas.study-progress.v1', 'study paths storage key mismatch');
    const paths = Array.isArray(studyPaths.paths) ? studyPaths.paths : [];
    ok(paths.length === 6, `Expected exactly 6 Atlas guided study paths; found ${paths.length}`);
    const systemIds = new Set(entries.map((system) => system.id));
    const pathIds = new Set();
    for (const studyPath of paths) {
      ok(typeof studyPath.id === 'string' && studyPath.id.length > 0, 'Every study path needs an id');
      ok(!pathIds.has(studyPath.id), `Duplicate study path id: ${studyPath.id}`);
      pathIds.add(studyPath.id);
      ok(Array.isArray(studyPath.systems) && studyPath.systems.length >= 5, `Study path ${studyPath.id} needs at least 5 canonical systems`);
      for (const id of studyPath.systems || []) ok(systemIds.has(id), `Study path ${studyPath.id} references unknown system: ${id}`);
      ok(typeof studyPath.outcome === 'string' && studyPath.outcome.length > 30, `Study path ${studyPath.id} needs a meaningful outcome`);
    }
  }
}

let registry;
try { registry = JSON.parse(read('data/anatomy-registry-v1.json')); }
catch (error) { errors.push(`Invalid anatomy-registry-v1.json: ${error.message}`); }

if (registry) {
  ok(registry.schemaVersion === 1, 'anatomy registry must use schemaVersion 1');
  const entries = Array.isArray(registry.structures) ? registry.structures : [];
  ok(entries.length === 32, `Expected exactly 32 anatomy structures; found ${entries.length}`);
}

let evidenceRegistry;
try { evidenceRegistry = JSON.parse(read('data/evidence-registry-v1.json')); }
catch (error) { errors.push(`Invalid evidence-registry-v1.json: ${error.message}`); }
if (evidenceRegistry) {
  const { errors: evidenceErrors, warnings: evidenceWarnings } = validateEvidenceRegistry(evidenceRegistry);
  for (const message of evidenceErrors) errors.push(`Evidence registry: ${message}`);
  // Placeholder citations are allowed but always flagged as warnings.
  // Donald human-approved all 16 entries on 2026-12-24 (reviewedBy/reviewedAt
  // recorded); approval covers the entries/tiers, not the placeholder
  // citations, which still need real sources and are never presented as verified.
  for (const message of evidenceWarnings) console.warn(`Evidence registry warning: ${message}`);
  const entries = Array.isArray(evidenceRegistry.structures) ? evidenceRegistry.structures : [];
  ok(entries.length === 16, `Expected exactly 16 evidence structures; found ${entries.length}`);
  ok(entries.every((entry) => entry.reviewStatus !== 'approved' || (entry.reviewedBy && /^\d{4}-\d{2}-\d{2}$/.test(entry.reviewedAt || ''))),
    'Approved evidence entries must record reviewedBy and reviewedAt');
  // Context-loss handling lives in the context-recovery module since v4.4.0.
  const contextRecovery = read('atlas-context-recovery-v1.js');
  for (const token of ['webglcontextlost', 'webglcontextrestored', 'preventDefault']) {
    ok(contextRecovery.includes(token), `Atlas context recovery missing contract: ${token}`);
  }
  ok(renderer.includes('atlas-context-recovery-v1.js'), 'Atlas V4 renderer must wire the context-recovery module');
  ok(renderer.includes('loadValidatedGlb'), 'Atlas V4 renderer must load any GLB through the validated gates');
  ok(renderer.includes('perfRequested'), 'Atlas V4 renderer must gate the perf monitor behind ?perf=1');
  const glbLoader = read('atlas-glb-loader-v1.js');
  for (const token of ['validateGlbManifest', 'inspectGlbHeader', 'sha256', 'reviewedBy']) {
    ok(glbLoader.includes(token), `Atlas GLB loader missing gate contract: ${token}`);
  }
  const perfMonitor = read('atlas-perf-monitor-v1.js');
  for (const token of ['CALIBRATED_BUDGETS', 'SPEC_DEFAULT_BUDGETS', 'BUDGET_GAP_NOTE']) {
    ok(perfMonitor.includes(token), `Atlas perf monitor missing budget contract: ${token}`);
  }
}

let manifest;
try { manifest = JSON.parse(read('models/model-manifest-v4.json')); }
catch (error) { errors.push(`Invalid model-manifest-v4.json: ${error.message}`); }

if (manifest) {
  ok(manifest.schemaVersion === 1, 'model manifest must use schemaVersion 1');
  ok(manifest?.fallback?.mode === 'procedural-pbr', 'Atlas fallback must remain procedural-pbr');
  ok(manifest?.fallback?.requiresExternalAsset === false, 'Atlas fallback must not require an external model');
  const preferred = manifest?.preferredModel || {};
  if (preferred.enabled === true) {
    const model = path.join(atlasRoot, 'models/cannabis-specimen-v1.glb');
    ok(preferred.license && preferred.license !== 'pending-approved-asset', 'Enabled GLB needs an approved license');
    ok(fs.existsSync(model), 'Enabled GLB is missing from canonical Tools');
  }
}

if (errors.length) {
  console.error(`Canonical Plant Atlas validation failed with ${errors.length} issue${errors.length === 1 ? '' : 's'}:`);
  for (const error of errors) console.error(' - ' + error);
  process.exit(1);
}

console.log('Canonical Plant Atlas valid: route/data/runtime contracts are internally consistent in dtfgenetics/Tools.');
