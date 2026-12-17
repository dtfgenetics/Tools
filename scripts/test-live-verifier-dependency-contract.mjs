#!/usr/bin/env node
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL(`../${path}`, import.meta.url), 'utf8');
const verifier = await read('scripts/verify-cultivation-reference-tools-live.mjs');
const manifest = JSON.parse(await read('migration/manifest.json'));
const vpd = await read('site/public-route-patch/vpd-chart/index.html');
const dataUi = await read('site/public-route-patch/assets/thc-cultivation-data-ui-v1.mjs');
const math = await read('site/public-route-patch/assets/thc-cultivation-math-v1.mjs');
const measurement = await read('site/public-route-patch/assets/thc-measurement-core-v1.mjs');

for (const fragment of [
  "from '/assets/thc-cultivation-data-ui-v1.mjs'",
  "from '/assets/thc-cultivation-math-v1.mjs'",
  "from '/assets/thc-measurement-core-v1.mjs'",
  'syncRangesFromNumbers();render();',
  "/assets/thc-cultivation-data-ui-v1.mjs",
  "/assets/thc-measurement-core-v1.mjs",
  'export function relativeHumidityForLeafVpd',
]) {
  assert.ok(verifier.includes(fragment), `missing verifier fragment: ${fragment}`);
}
assert.match(vpd,/syncRangesFromNumbers\(\);render\(\);/);
assert.match(dataUi,/export function collectManualCultivationMeasurement/);
assert.match(math,/export function relativeHumidityForLeafVpd/);
assert.match(measurement,/export function evaluateBandSeries/);
assert.match(measurement,/export function normalizeHeader/);

const routeBlock = verifier.match(/const routes = \[([\s\S]*?)\n\];/)?.[1] || '';
const verifierRoutes = [...routeBlock.matchAll(/path:\s*'([^']+)'/g)].map(match => match[1]).sort();
const canonicalRoutes = [...(manifest.publicRoutes || [])].sort();
assert.deepEqual(
  verifierRoutes,
  canonicalRoutes,
  'live cultivation verifier route inventory must exactly match migration/manifest.json publicRoutes',
);

// A live fingerprint must exist in the canonical source before publication.
// This catches stale markers without removing positive release verification.
const routeContext=vm.createContext({});
const routeContracts=vm.runInContext('['+routeBlock+']',routeContext);
for(const {path,markers} of routeContracts){
 const source=await read('site/public-route-patch'+path+'index.html');
 for(const marker of markers)assert.ok(source.includes(marker),`${path}: live marker absent from canonical source: ${marker}`);
}

// Keep the PPFD production fingerprint tied to actual data-integrity fixes.
// A previous public Light Lab without these fixes must not pass as current.
const ppfdContract=routeContracts.find(route=>route.path==='/ppfd-chart/');
assert.ok(ppfdContract,'PPFD route must be checked');
const ppfdSource=await read('site/public-route-patch/ppfd-chart/index.html');
for(const critical of [
  "const raw=String(el.value??'').trim()",
  "typeof raw==='boolean'",
  "!Number.isFinite(Date.parse(x.at))",
  "THC.esc(x.note||'')",
  'Camera permission request timed out',
  'Camera preview did not start',
  'No valid sensor readings for 10 seconds',
  'Manual lux spectrum estimate:'
]){
  assert.ok(ppfdContract.markers.includes(critical),
    'PPFD current release fingerprint must include '+critical);
  assert.ok(ppfdSource.includes(critical),
    'canonical PPFD source must still implement '+critical);
}

const calibrationBlock=verifier.match(/const calibrationAssets = ([\s\S]*?)\nconst assets = /)?.[1];
assert.ok(calibrationBlock && verifier.includes('...calibrationAssets'));
const calibrationSources=vm.runInNewContext(calibrationBlock,{
 execFileSync:(command,args)=>{assert.equal(command,'git');assert.equal(args[0],'show');return args[1]},
 canonicalRoot:'.'
});
assert.deepEqual(Array.from(calibrationSources,a=>a.path),[
 '/assets/thc-light-lab-calibration-ui-v1.mjs',
 '/assets/thc-light-lab-calibration-session-v1.mjs',
 '/assets/thc-light-lab-browser-calibration-v1.mjs',
]);
for(const asset of calibrationSources)assert.equal(asset.exactBytes,'HEAD:site/public-route-patch'+asset.path);

const opticalModule = await read('site/public-route-patch/assets/thc-light-lab-optical-v1.mjs');
const opticalVersion = createHash('sha256').update(opticalModule.replace(/\r\n/g,'\n')).digest('hex').slice(0,16);
assert.ok(ppfdSource.includes("from '/assets/thc-light-lab-optical-v1.mjs?v="+opticalVersion+"'"));
for (const fragment of ["HEAD:' + opticalPath", 'path: opticalUrl', 'exactBytes: expectedOptical', 'expected current versioned camera import']) {
 assert.ok(verifier.includes(fragment),'missing camera release check: '+fragment);
}

const readingModule = await read('site/public-route-patch/assets/thc-light-lab-reading-v1.mjs');
const version = createHash('sha256').update(readingModule.replace(/\r\n/g,'\n')).digest('hex').slice(0,16);
assert.ok(ppfdSource.includes("from '/assets/thc-light-lab-reading-v1.mjs?v="+version+"'"));
for (const fragment of ["HEAD:' + lightReadingPath", 'path: lightReadingUrl', 'exactBytes: expectedLightReading', 'asset.exactBytes ??', 'if (!asset.exactBytes)', 'expected current versioned measurement import']) {
 assert.ok(verifier.includes(fragment),'missing exact-version release check: '+fragment);
}
console.log('live cultivation verifier dependency contract passed for '+canonicalRoutes.length+' canonical routes');
