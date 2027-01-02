#!/usr/bin/env node
import process from 'node:process';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildLightLabReleaseChecks } from './light-lab-release-checks.mjs';
import { canonicalRouteInventoryErrors, isCompleteHtmlDocument, hasShopNavigation, liveAssetResponseErrors, mediaType } from './live-verifier-response.mjs';

const baseUrl = String(process.env.DTF_SITE_URL || 'https://dtfseeds.com').replace(/\/$/, '');
const tag = process.env.GITHUB_RUN_ID || Date.now().toString();
const lightOnly = process.argv.includes('--light-lab-only');

// Compare deployment bytes with the committed candidate, not platform-dependent
// checkout line endings or a fingerprint supplied by the remote server.
const measurementPath = 'site/public-route-patch/assets/thc-measurement-core-v1.mjs';
const canonicalRoot = fileURLToPath(new URL('../', import.meta.url));
const expectedMeasurement = execFileSync('git', ['show', 'HEAD:' + measurementPath], { cwd: canonicalRoot });
const checkoutMeasurement = fs.readFileSync(new URL('../' + measurementPath, import.meta.url), 'utf8');
if (checkoutMeasurement.replace(/\r\n/g, '\n') !== expectedMeasurement.toString('utf8').replace(/\r\n/g, '\n')) {
  throw new Error('Measurement module differs from the committed canonical candidate; commit or restore before live verification');
}

// Verify the exact URL imported by Light Lab, not merely an independently cache-busted copy.
const lightReadingPath = 'site/public-route-patch/assets/thc-light-lab-reading-v1.mjs';
const expectedLightReading = execFileSync('git', ['show', 'HEAD:' + lightReadingPath], { cwd: canonicalRoot });
const lightReadingVersion = createHash('sha256').update(expectedLightReading).digest('hex').slice(0, 16);
const lightReadingUrl = '/assets/thc-light-lab-reading-v1.mjs?v=' + lightReadingVersion;
const expectedLightPage = execFileSync('git', ['show', 'HEAD:site/public-route-patch/ppfd-chart/index.html'], { cwd: canonicalRoot }).toString('utf8');
if (!expectedLightPage.includes("from '" + lightReadingUrl + "'")) throw new Error('Canonical Light Lab import does not match its committed module hash');

const opticalPath = 'site/public-route-patch/assets/thc-light-lab-optical-v1.mjs';
const expectedOptical = execFileSync('git', ['show', 'HEAD:' + opticalPath], { cwd: canonicalRoot });
const opticalVersion = createHash('sha256').update(expectedOptical).digest('hex').slice(0, 16);
const opticalUrl = '/assets/thc-light-lab-optical-v1.mjs?v=' + opticalVersion;
if (!expectedLightPage.includes("from '" + opticalUrl + "'")) throw new Error('Light Lab camera import does not match its committed module hash');

const routes = [
  { path: '/tools/', markers: ['Cultivation reference tools', 'Plant Atlas', 'Terpene Atlas', 'pH Meter', 'TDS / EC Meter', 'VPD Chart', 'PPFD / DLI', 'Tool count updates automatically'] },
  { path: '/science-labs/', markers: ['THC Interactive Science Labs', '<h1>Explore the science of a living plant.</h1>', 'thc:lab-change', 'science-deep-dive.js', 'quantitative-labs.js', 'diagnostic-lab.js', 'Scientific interpretation', 'Evidence boundaries'] },
  { path: '/atlas/', markers: ['THC Living Plant Atlas', 'All Tools', 'vascular-transport-reference.svg', 'mineral-nutrition-process-reference.svg', 'hormones-signaling-process-reference.svg', 'stress-defense-process-reference.svg'] },
  { path: '/terpene-atlas/', markers: ['THC Terpene Atlas', 'All Tools'] },
  { path: '/ph-meter/', markers: ['pH Meter', 'All Tools', 'This page does not measure pH by itself', 'expectedSamplePh', 'renderCalibrationPair', 'Do not pour used buffer back into the stock bottle'] },
  { path: '/tds-meter/', markers: ['TDS / EC Meter', 'All Tools', '500 convention', '640 approximation', '650 meter convention', '700 convention', 'previousEcUnit', 'not proof of the meter setting', 'laboratory gravimetric measurement of total dissolved solids'] },
  { path: '/vpd-chart/', markers: ['VPD Chart', 'All Tools', 'Leaf offset', 'Low-demand reference', 'Moderate reference', 'Higher-demand reference', 'Dew-boundary rows', 'normalizeVpdProfile', "from '/assets/thc-cultivation-data-ui-v1.mjs'", "from '/assets/thc-cultivation-math-v1.mjs'", "from '/assets/thc-measurement-core-v1.mjs'", 'syncRangesFromNumbers();render();', 'function loadTrendChart()', 'lastTrendRows===requestedRows', 'tt===air&&hh===h', 'Math.min(100,h-20+i*5)'] },
  { path: '/ppfd-chart/', markers: ['THC Light Lab', 'All Tools', 'Canopy mapper', 'Survey record', 'Variable-light DLI schedule', 'Import full survey', 'Measurement protocol', 'Metric (m / cm)', 'Sensor calibration / check date', 'Setup differs in', 'Direct comparison caution:', 'Skip to Light Lab', 'THC Light Lab — Survey Report', 'Delta vs baseline', 'paired readings', 'Within ±10% of average', 'Perimeter ÷ center average', 'Approx. point spacing', 'not universal target bands', 'DLI is withheld until the time blocks fit within one day.', 'normalizeImportedSurvey', "return{x:w/(c-1),y:d/(r-1)", 'CSV grid must be between 3×3 and 9×9.', "const raw=String(el.value??'').trim()", "appendStoredLightLog(state,row)", "inspectLightLog(THC.readRaw(LIGHT_LOG_KEY))", "THC.esc(x.note||'')", 'Camera permission request timed out', 'Camera preview did not start', 'No valid sensor readings for 10 seconds', 'Manual lux spectrum estimate:'] },
  { path: '/unit-converter/', markers: ['THC Cultivation Unit Converter', 'All Tools', 'Conductivity', 'normalizeSnapshot', 'Non-temperature measurements cannot be negative.', 'Backup contains no valid conversion snapshots.'] },
  { path: '/dilution-calculator/', markers: ['THC Solution Dilution Calculator', 'All Tools', 'Serial dilution steps', 'normalizePlan', 'No dilution amount is reported until the inputs are valid.', 'Backup contains no valid dilution plans.'] },
  { path: '/root-zone-temperature/', markers: ['THC Root-Zone Temperature Reference', 'All Tools', 'Root-zone trend', 'Backup JSON', 'normalizeRootRecord', 'Backup contains no valid root-zone readings.', 'recalculated from canonical measurements', 'cannot be below absolute zero', "timings=['Lights on','Lights off','Before irrigation','After irrigation']", 'id="rootOut" aria-live="polite"'] },
  { path: '/plant-growth-tracker/', markers: ['THC Plant Growth Tracker', 'All Tools', 'Filtered growth summary', 'Growth trend', 'growthLineChart', 'normalizeGrowthRecord', 'Backup contains no valid plant-growth intervals.', 'growth rates recalculated from canonical measurements', 'safePhotoLink(x.photoRef)', 'id="growthOut" aria-live="polite"'] },
  { path: '/photoperiod-planner/', markers: ['THC Photoperiod & Lighting Schedule', 'All Tools', 'Compare saved schedules', 'Backup JSON', 'normalizeSchedule', 'Backup contains no valid photoperiod schedules.', 'effective hours and DLI recalculated from canonical inputs'] },
  { path: '/co2-ventilation/', markers: ['THC Ventilation & CO₂ Reference', 'All Tools', 'target ACH', 'normalizeVentPlan', 'Backup contains no valid ventilation plans.', 'recalculated from canonical inputs', 'ACH is a room-air exchange calculation, not a CO₂ exposure or enrichment target'] },
  { path: '/breeder-pedigree/', markers: ['DTF Breeding & Pedigree Builder', 'Backup JSON', 'Interactive lineage network', 'normalizeBreederRecord', 'normalizePedigreeCollection', 'Backup contains no structurally valid pedigree records.', 'graph-integrity validation'] },
  { path: '/grow-planner/', markers: ['THC Grow Cycle Planner', 'Backup JSON', 'Cycle timeline', 'normalizeGrowPlan', 'buildPlanStages', 'Backup contains no valid grow plans.', 'Stage dates were recalculated from each saved start date and canonical stage durations.'] },
  { path: '/ipm-scout/', markers: ['THC IPM Scout', 'Backup JSON', 'Selected route trend', 'normalizeScoutRecord', 'Backup contains no valid IPM scouting records.', 'date, route, area, severity, count and threshold validation'] },
  { path: '/substrate-calculator/', markers: ['THC Substrate & Container Calculator', 'All Tools', 'Purchase overage', 'Enter your container count and size to see how much media to buy.', 'wholeBagCount(bags)', 'normalizePlan', 'Backup contains no valid substrate plans.'] },
  { path: '/dry-cure-lab/', markers: ['THC Dry & Cure Lab', 'All Tools', 'Save harvest to GrowLens', 'Backup JSON', 'normalizeDryCheckpoint', 'normalizeDryProgram', 'Backup contains no valid dry/cure checkpoints or programs.', 'weight-loss, dew-point, and program deltas recalculated from canonical measurements'] },
  { path: '/environment-control/', markers: ['THC Environmental Control Center', 'All Tools', 'Environment history trend', 'vpdChart', 'Latest history', 'Backup JSON', 'normalizeEnvironmentRecord', 'normalizeGuardrailProfile', 'Backup contains no valid environment readings.', 'VPD, dew point, DLI, and alerts recalculated from canonical measurements.', 'Optional telemetry dashboard failed to mount.', 'Optional telemetry alert board failed to mount.', 'Optional live environment adapter failed to mount.'] },
  { path: '/dew-point/', markers: ['THC Dew Point & Condensation Lab', 'All Tools', 'dew point', 'normalizeDewRecord', 'Backup contains no valid dew-point checks.', 'recalculated from stored air, RH and surface temperature'] },
  { path: '/dryback-lab/', markers: ['THC Irrigation & Dryback Lab', 'All Tools', 'History filter & summary', 'Irrigation / dryback history trend', 'drybackChart', 'Backup JSON', 'normalizeDrybackEvent', "raw={low:readMeasurement('dry'),wet:readMeasurement('wet'),current:readMeasurement('current'),hours:readMeasurement('hours')", 'raw-input events were recalculated from canonical measurements.'] },
  { path: '/fertigation-lab/', markers: ['THC Fertigation Lab', 'All Tools', 'Target vs achieved recipe worksheet', 'Source-water N (mg/L)', 'Saved recipe library', 'normalizeFertigationRecipe', 'normalizeMixRecord', 'Backup contains no valid fertigation workspace records.', 'final pH must be 0–14 when entered'] },
  { path: '/water-quality-lab/', markers: ['THC Water Quality Lab', 'All Tools', 'Change from prior report', 'Backup JSON', 'normalizeSavedWaterReport', 'Backup contains no valid water-quality reports.', 'full chemistry, date, pH, EC and temperature validation'] },
];

// Additional editorial routes are verified separately: the canonical tool route
// inventory above must stay identical to migration/manifest.json publicRoutes.
const atlasLessonRoutes = [
  { path: '/atlas/anatomy-explorer/', markers: ['Interactive Cannabis Anatomy Explorer', 'Root system', 'Glandular trichomes', 'aria-pressed'] },
  { path: '/atlas/stem-vascular/', markers: ['Vascular', 'vascular-transport-reference.svg'] },
  { path: '/atlas/mineral-nutrition/', markers: ['Mineral Nutrition', 'mineral-nutrition-process-reference.svg'] },
  { path: '/atlas/hormones-signaling/', markers: ['Plant Signaling', 'hormones-signaling-process-reference.svg'] },
  { path: '/atlas/stress-defense/', markers: ['Stress', 'stress-defense-process-reference.svg'] },
];

const manifest = JSON.parse(fs.readFileSync(new URL('../migration/manifest.json', import.meta.url), 'utf8'));
const errors = canonicalRouteInventoryErrors(manifest.publicRoutes, routes.map(route => route.path));
if (errors.length) {
  console.error('Canonical live route inventory mismatch:');
  for (const error of errors) console.error(' - ' + error);
  process.exit(1);
}

// Follow the actual versioned calibration imports, including nested dependencies.
const calibrationAssets = [
  '/assets/thc-light-lab-calibration-ui-v1.mjs',
  '/assets/thc-light-lab-calibration-session-v1.mjs',
  '/assets/thc-light-lab-browser-calibration-v1.mjs',
].map(path => {
  const exactBytes = execFileSync('git', ['show', 'HEAD:site/public-route-patch' + path], { cwd: canonicalRoot });
  const version = createHash('sha256').update(exactBytes).digest('hex').slice(0, 16);
  return { path: path + '?v=' + version, markers: [], exactBytes };
});
const calibrationEntry = 'src="' + calibrationAssets[0].path + '"';
if (!expectedLightPage.includes(calibrationEntry)) throw new Error('Light Lab calibration UI import is stale');
for (let i = 1; i < calibrationAssets.length; i++) {
  const relative = calibrationAssets[i].path.replace('/assets/', './');
  if (!calibrationAssets[i - 1].exactBytes.includes("from '" + relative + "'")) throw new Error('Stale calibration import ' + relative);
}
const lightRelease = buildLightLabReleaseChecks(path => execFileSync('git', ['show', 'HEAD:site/public-route-patch' + (path === '/ppfd-chart/' ? path + 'index.html' : path)], { cwd: canonicalRoot }));
const assets = [
  ...calibrationAssets,
  { path: '/science-labs/science-deep-dive.js', markers: ['THC Science Labs:', 'thc:lab-change'] },
  { path: '/science-labs/quantitative-labs.js', markers: ['THC quantitative science exercises', 'thc:lab-change'] },
  { path: '/science-labs/diagnostic-lab.js', markers: ['THC differential reasoning practicum', 'thc:lab-change'] },
  { path: '/atlas/assets/vascular-transport-reference.svg', markers: ['<svg', '<title', '<desc', 'XYLEM', 'PHLOEM'] },
  { path: '/atlas/assets/mineral-nutrition-process-reference.svg', markers: ['<svg', '<title', '<desc', 'Mineral nutrition'] },
  { path: '/atlas/assets/hormones-signaling-process-reference.svg', markers: ['<svg', '<title', '<desc', 'Plant hormone'] },
  { path: '/atlas/assets/stress-defense-process-reference.svg', markers: ['<svg', '<title', '<desc', 'Stress perception'] },
  { path: '/assets/thc-tool-suite-v1.js', markers: ['thc-cultivation-context-v1', 'addEnvironmentReading', 'addIrrigationRecord', 'backupJson', 'restoreJson'] },
  { path: '/assets/thc-tool-suite-v1.css', markers: ['.top', '.shell', '.fields'] },
  { path: '/assets/thc-measurement-journal-v1.js', markers: ['THCMeasurementJournal', 'create'] },
  { path: '/assets/thc-cultivation-data-ui-v1.mjs', markers: ['export function collectManualCultivationMeasurement'] },
  { path: '/assets/thc-cultivation-math-v1.mjs', markers: ['export function dliFromPpfd', 'export function serialDilution', 'export function deliveredCfmForAirChanges', 'export function relativeHumidityForLeafVpd'] },
  { path: '/assets/thc-measurement-core-v1.mjs', markers: ['export function evaluateBandSeries', 'export function normalizeHeader'] },
  { path: '/assets/thc-light-lab-math-v1.mjs', markers: ['calculateStableLight', 'calculateVariableLight', 'dliRangeForMap'] },
  { path: opticalUrl, markers: ['createCameraReferenceSession', 'outside-validation-range'], exactBytes: expectedOptical },
  { path: lightReadingUrl, markers: ['normalizeLightReading', 'spectrum-estimate-unverified'], exactBytes: expectedLightReading },
  { path: '/assets/vendor/papaparse-5.7.0.min.js', markers: ['Papa'] },
  { path: '/assets/vendor/uplot-1.6.32.min.js', markers: ['uPlot'] },
  { path: '/assets/vendor/uplot-1.6.32.min.css', markers: ['.uplot'] },
  { path: '/assets/breeder-pedigree-graph-v1.js', markers: ['THCBreederGraph', 'cytoscape'] },
  { path: '/assets/vendor/cytoscape-3.34.3.min.js', markers: ['cytoscape'] },
];

for (const expected of lightRelease.assets) {
  const existing = assets.find(asset => asset.path === expected.path);
  if (existing) existing.exactBytes = expected.exactBytes;
  else assets.push(expected);
}

const lightRoute = routes.find(route => route.path === '/ppfd-chart/');
const pageChecks = lightOnly ? [lightRoute, {...lightRoute,cacheBust:false}] : [...routes, ...atlasLessonRoutes, {...lightRoute,cacheBust:false}];
for (const route of pageChecks) {
  const url = new URL(route.path, baseUrl);
  if(route.cacheBust!==false)url.searchParams.set('dtf_cultivation_tools_verify', tag);
  let response;
  let body = '';
  try {
    response = await fetch(url, {
      redirect: 'manual',
      headers: {
        'Cache-Control': 'no-cache, no-store, max-age=0',
        Pragma: 'no-cache',
        'User-Agent': 'DTFSeeds-Cultivation-Reference-Verification/1.0',
      },
      signal: AbortSignal.timeout(20000),
    });
    body = await response.text();
  } catch (error) {
    errors.push(`${route.path}: request failed: ${error.message}`);
    continue;
  }

  if (response.status !== 200) {
    errors.push(`${route.path}: expected HTTP 200, received ${response.status}`);
    continue;
  }
  if (response.headers.get('location')) {
    errors.push(`${route.path}: unexpected redirect to ${response.headers.get('location')}`);
  }
  const pageMime = mediaType(response.headers.get('content-type'));
  if (pageMime !== 'text/html') {
    errors.push(`${route.path}: wrong page content-type ${pageMime || '(missing)'}; expected text/html`);
  }
  if (!isCompleteHtmlDocument(body)) {
    errors.push(`${route.path}: response is not a complete HTML document`);
  }
  if (body.length < 500) {
    errors.push(`${route.path}: response is suspiciously small (${body.length} bytes)`);
  }
  // Tools pages may remain educationally visible, but purchasing navigation
  // must not return while seed sales are on hold. Check canonical and editorial routes.
  if (hasShopNavigation(body, url)) {
    errors.push(`${route.path}: published Shop navigation violates the seed-sales hold`);
  }
  if (route.path === '/ppfd-chart/' && !body.includes("from '" + lightReadingUrl + "'")) {
    errors.push(`${route.path}: expected current versioned measurement import ${lightReadingUrl}`);
  }
  if (route.path === '/ppfd-chart/' && !body.includes("from '" + opticalUrl + "'")) {
    errors.push(`${route.path}: expected current versioned camera import ${opticalUrl}`);
  }
  if (route.path === '/ppfd-chart/') {
    for (const spec of lightRelease.entrySpecs) {
      if (!body.includes(spec)) errors.push(`${route.path}: missing canonical Light Lab dependency reference ${spec}`);
    }
  }
  if (route.path === '/ppfd-chart/' && !body.includes(calibrationEntry)) {
    errors.push(`${route.path}: expected current calibration import ${calibrationEntry}`);
  }
  for (const marker of route.markers) {
    if (!body.toLowerCase().includes(marker.toLowerCase())) {
      errors.push(`${route.path}: missing live marker: ${marker}`);
    }
  }
}

// Continue through asset checks even when a page fails, so one run reports
// all known deployment regressions instead of requiring repeated CI runs.
for (const asset of (lightOnly ? lightRelease.assets : assets)) {
  const url = new URL(asset.path, baseUrl);
  if (!asset.exactBytes) url.searchParams.set('dtf_cultivation_assets_verify', tag);
  try {
    const response = await fetch(url, {
      redirect: 'manual',
      headers: {
        'Cache-Control': 'no-cache, no-store, max-age=0',
        Pragma: 'no-cache',
        'User-Agent': 'DTFSeeds-Cultivation-Asset-Verification/1.0',
      },
      signal: AbortSignal.timeout(20000),
    });
    errors.push(...await liveAssetResponseErrors(response, asset,
      asset.exactBytes ?? (asset.path === '/assets/thc-measurement-core-v1.mjs' ? expectedMeasurement : undefined)));
  } catch (error) {
    errors.push(`${asset.path}: asset request failed: ${error.message}`);
  }
}

if (errors.length) {
  console.error(`Cultivation shared-asset live verification failed with ${errors.length} issue(s):`);
  for (const error of errors) console.error(' - ' + error);
  process.exit(1);
}

console.log(lightOnly?'Light Lab live verification passed for both page variants and all exact static dependencies.':'Cultivation reference live verification passed for the tools hub, atlases, and the complete canonical cultivation tool suite plus shared runtime assets.');
