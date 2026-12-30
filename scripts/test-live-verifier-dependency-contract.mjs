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
  "appendStoredLightLog(state,row)",
  "inspectLightLog(THC.readRaw(LIGHT_LOG_KEY))",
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

// Verify each parent imports the exact content version of its child.
let parentSource=ppfdSource;
for(const name of ['calibration-ui','calibration-session','browser-calibration']){
 const path='/assets/thc-light-lab-'+name+'-v1.mjs';
 const source=await read('site/public-route-patch'+path);
 const digest=createHash('sha256').update(source.replace(/\r\n/g,'\n')).digest('hex').slice(0,16);
 const url=path+'?v='+digest;
 const reference=name==='calibration-ui'?'src="'+url+'"':"from '"+url.replace('/assets/','./')+"'";
 assert.ok(parentSource.includes(reference),'stale calibration reference: '+reference);
 assert.ok(verifier.includes("'"+path+"'"),'missing calibration byte check: '+path);
 parentSource=source;
}
assert.ok(verifier.includes('...calibrationAssets') && verifier.includes('expected current calibration import'));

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

// Device policy and every nested static asset must be verified at the actual request URL.
const {buildLightLabReleaseChecks}=await import('./light-lab-release-checks.mjs');
const {readFileSync}=await import('node:fs');
const release=buildLightLabReleaseChecks(path=>readFileSync(new URL('../site/public-route-patch'+(path==='/ppfd-chart/'?path+'index.html':path),import.meta.url)));
const policy=release.assets.find(x=>x.path.startsWith('/assets/thc-light-lab-device-policy-v1.mjs?v='));
assert.ok(policy&&policy.exactBytes.length);
assert.ok(release.entrySpecs.includes(policy.path));
assert.ok(release.assets.some(x=>x.path.startsWith('/assets/thc-light-lab-browser-calibration-v1.mjs?v=')));
assert.ok(release.assets.some(x=>x.path==='/assets/thc-tool-suite-v1.js'));
assert.ok(release.assets.length>=33);
assert.throws(()=>buildLightLabReleaseChecks(path=>path==='/ppfd-chart/'?Buffer.from('<script type="module" src="/assets/thc-light-lab-device-policy-v1.mjs?v=0000000000000000"></script>'):Buffer.from('export {};')),/Stale Light Lab content version/);
console.log('Light Lab complete static release dependency checks passed: '+release.assets.length+' exact browser URLs');
