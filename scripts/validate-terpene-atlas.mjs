#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import {loadAtlasDatasets} from '../site/public-route-patch/terpene-atlas/terpene-data-loader-v1.mjs';
import {validateProfile,populationComparisonAllowed,resolveProfileMeasurement,analyteComparisonAllowed} from '../site/public-route-patch/terpene-atlas/terpene-profile-v1.mjs';
import {normalizeTerpeneQuery,buildTerpeneSearchIndex,searchTerpenes} from '../site/public-route-patch/terpene-atlas/terpene-search-v1.mjs';

import {runTerpeneV2Cases} from './terpene-data-v2-cases.mjs';

const root = process.cwd();
const sourceRoot = path.join(root, 'site/public-route-patch/terpene-atlas');
const dataRoot = path.join(sourceRoot, 'data');
const errors = [];

const requiredFiles = [
  'index.html',
  'terpene-atlas-v1.css',
  'terpene-atlas-v1.js',
  'terpene-search-v1.mjs',
  'terpene-profile-v1.mjs',
  'terpene-data-loader-v1.mjs',
  'terpene-model-viewer-v1.mjs',
  'data/terpene-models-v1.json',
  'data/terpene-schema-v1.json',
  'data/sources-v1.json',
  'data/terpene-catalog-v1.json',
  'data/sample-profile-schema-v1.json',
  'data/population-summary-v1.json',
  'data/sample-profiles-v1.json',
  'data/profile-factors-v1.json',
  'data/evidence-claims-v1.json',
  'data/identity-audit-v1.json',
  'data/analyte-normalization-v1.json',
];

for (const relative of requiredFiles) {
  const source = path.join(sourceRoot, relative);
  if (!fs.existsSync(source)) errors.push(`Missing canonical Terpene Atlas file: ${relative}`);
}

const readJSON = (name) => {
  try { return JSON.parse(fs.readFileSync(path.join(dataRoot, name), 'utf8')); }
  catch (error) { errors.push(`${name}: ${error.message}`); return null; }
};

const sources = readJSON('sources-v1.json');
const catalog = readJSON('terpene-catalog-v1.json');
const sampleSchema = readJSON('sample-profile-schema-v1.json');
const population = readJSON('population-summary-v1.json');
const profiles = readJSON('sample-profiles-v1.json');
const factors = readJSON('profile-factors-v1.json');
const evidenceClaims = readJSON('evidence-claims-v1.json');
const schema = readJSON('terpene-schema-v1.json');
const identityAudit = readJSON('identity-audit-v1.json');
const normalization = readJSON('analyte-normalization-v1.json');

if (schema?.schemaVersion !== 2) errors.push('terpene-schema-v1.json must use schemaVersion 2');
if (catalog?.schemaVersion !== 1) errors.push('terpene-catalog-v1.json must use schemaVersion 1');
if (sampleSchema?.schemaVersion !== 1) errors.push('sample-profile-schema-v1.json must use schemaVersion 1');

const sourceIds = new Set((sources?.sources || []).map((s) => s.id));
if (sourceIds.size < 6) errors.push('Terpene Atlas source registry is unexpectedly small');

const seen = new Set();
for (const item of catalog?.compounds || []) {
  if (!item.id || !item.canonicalName) errors.push('Every terpene requires id and canonicalName');
  if (seen.has(item.id)) errors.push(`Duplicate terpene id: ${item.id}`);
  seen.add(item.id);
  if (!/^[a-z0-9-]+$/.test(item.id || '')) errors.push(`Invalid stable id: ${item.id}`);
  if (!['monoterpene','sesquiterpene','diterpene','triterpene','other-terpene','terpenoid'].includes(item.class)) errors.push(`Invalid class for ${item.id}`);
  if (!['cannabis-reported','global-terpene','both'].includes(item.scope)) errors.push(`Invalid scope for ${item.id}`);
  if (!['reported','not-yet-verified','conflicting'].includes(item.cannabisOccurrence)) errors.push(`Invalid Cannabis occurrence state for ${item.id}`);
  if (!Array.isArray(item.evidence) || item.evidence.length === 0) errors.push(`Missing evidence for ${item.id}`);
  for (const sourceId of item.evidence || []) if (!sourceIds.has(sourceId)) errors.push(`Unknown source ${sourceId} for ${item.id}`);
  if (!Array.isArray(item.aliases)) errors.push(`aliases must be an array for ${item.id}`);
  if (!Array.isArray(item.aromaDescriptors)) errors.push(`aromaDescriptors must be an array for ${item.id}`);
  if (!item.formula) errors.push(`Missing molecular formula for ${item.id}`);
}

if ((catalog?.compounds || []).length < 120) errors.push('Terpene Atlas curated ontology must contain at least 120 evidence-backed named compounds');
if (catalog?.status !== 'production-cannabis-core-expandable') errors.push('Catalog status must remain production-cannabis-core-expandable until a broader global ontology is completed');
if (catalog?.coverage?.completenessClaim !== false) errors.push('Terpene Atlas must not claim complete global/Cannabis terpene coverage yet');
if (!String(catalog?.coverage?.referenceInventoryNote || '').includes('120 Cannabis terpenes')) errors.push('Terpene Atlas coverage must document the 120-terpene review reference without claiming exact one-to-one equivalence');
if (catalog?.coverage?.currentCuratedCompounds !== catalog?.compounds?.length) errors.push('Terpene Atlas coverage count must equal the actual compound count');
if (!String(catalog?.coverage?.catalogState || '').includes('production Cannabis core')) errors.push('Terpene Atlas coverage must identify the current dataset as a production Cannabis core');

if (identityAudit?.schemaVersion !== 1) errors.push('identity-audit-v1.json must use schemaVersion 1');
if (identityAudit?.counts?.compounds !== catalog?.compounds?.length) errors.push('Identity audit compound count must match the catalog');
if (identityAudit?.counts?.formulasVerified !== (catalog?.compounds || []).filter((x) => x.formula).length) errors.push('Identity audit formula coverage is stale');
if (identityAudit?.counts?.pubchemCidResolved !== (catalog?.compounds || []).filter((x) => x.pubchemCid).length) errors.push('Identity audit PubChem CID coverage is stale');

if (normalization?.schemaVersion !== 1) errors.push('analyte-normalization-v1.json must use schemaVersion 1');
if (!Array.isArray(normalization?.aliases) || normalization.aliases.length < 20) errors.push('Analyte normalization registry is unexpectedly small');
if (!Array.isArray(normalization?.authorities) || normalization.authorities.length < 10) errors.push('Analyte normalization authority registry is unexpectedly small');
const authorityIds = new Set();
const authoritiesById = new Map();
for (const authority of normalization?.authorities || []) {
  if (!authority.id || authorityIds.has(authority.id)) errors.push(`Duplicate or missing normalization authority id: ${authority?.id || '(missing)'}`);
  authorityIds.add(authority.id);
  authoritiesById.set(authority.id, authority);
  if (!Number.isInteger(authority.cid) || authority.cid <= 0) errors.push(`Invalid PubChem CID for normalization authority ${authority.id}`);
  if (!/^[A-Z]{14}-[A-Z]{10}-[A-Z]$/.test(authority.inchikey || '')) errors.push(`Invalid InChIKey for normalization authority ${authority.id}`);
  if (!/^https:\/\/pubchem\.ncbi\.nlm\.nih\.gov\//.test(authority.url || '')) errors.push(`Normalization authority ${authority.id} must use an official PubChem URL`);
}
const aliasKeys = new Map();
for (const row of normalization?.aliases || []) {
  const key = String(row.reported || '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (!key) { errors.push('Analyte normalization row is missing reported label'); continue; }
  if (aliasKeys.has(key)) errors.push(`Duplicate normalized analyte alias: ${row.reported}`);
  aliasKeys.set(key, row.normalized);
  if (!seen.has(row.normalized)) errors.push(`Analyte normalization target is not present in catalog: ${row.reported} -> ${row.normalized}`);
  if (!['resolved','partial','unresolved'].includes(row.identityResolution)) errors.push(`Invalid identityResolution for ${row.reported}`);
  if (row.identityResolution === 'resolved' && (!Number.isInteger(row.pubchemCid) || !row.inchikey)) errors.push(`Resolved normalization ${row.reported} requires PubChem CID and InChIKey`);
  if (row.inchikey && !/^[A-Z]{14}-[A-Z]{10}-[A-Z]$/.test(row.inchikey)) errors.push(`Invalid analyte InChIKey for ${row.reported}`);
  if (Number.isInteger(row.pubchemCid) && row.inchikey) {
    if (!row.authorityId) {
      errors.push(`Normalization alias with complete PubChem identity must link authorityId: ${row.reported}`);
    } else {
      const authority = authoritiesById.get(row.authorityId);
      if (!authority) errors.push(`Unknown authorityId for normalization alias ${row.reported}: ${row.authorityId}`);
      else {
        if (authority.cid !== row.pubchemCid) errors.push(`Authority CID mismatch for normalization alias ${row.reported}`);
        if (authority.inchikey !== row.inchikey) errors.push(`Authority InChIKey mismatch for normalization alias ${row.reported}`);
      }
    }
  } else if (row.authorityId) {
    errors.push(`Normalization alias cannot claim authorityId without CID and InChIKey: ${row.reported}`);
  }
}


if (population?.schemaVersion !== 1) errors.push('population-summary-v1.json must use schemaVersion 1');
if (population?.sampleCount !== 79) errors.push('Population summary must preserve the published n=79 inflorescence context');
if (population?.unit !== 'ppm') errors.push('Population summary must preserve ppm units');
if (!Array.isArray(population?.analytes) || population.analytes.length < 40) errors.push('Population summary must contain at least 40 mapped analytes');
for (const row of population?.analytes || []) {
  if (!seen.has(row.compoundId)) errors.push(`Population analyte is not present in ontology: ${row.compoundId}`);
  for (const field of ['minPpm','meanPpm','sdPpm','cvPercent']) if (!Number.isFinite(row[field])) errors.push(`Population analyte ${row.compoundId} missing numeric ${field}`);
}
const catalogById = new Map((catalog?.compounds || []).map((x) => [x.id, x]));
const measuredWithoutCid = (population?.analytes || []).filter((row) => !catalogById.get(row.compoundId)?.pubchemCid);
for (const row of measuredWithoutCid) {
  const explicit = (normalization?.aliases || []).find((x) => String(x.reported || '').trim().toLowerCase() === String(row.reportedName || '').trim().toLowerCase());
  if (!explicit || explicit.normalized !== row.compoundId || explicit.identityResolution !== 'unresolved') {
    errors.push(`Measured analyte without PubChem identity must have an explicit unresolved normalization record: ${row.compoundId}`);
  }
}
if (measuredWithoutCid.length > 1) errors.push(`Measured population identity coverage regressed: ${measuredWithoutCid.length} analytes lack PubChem IDs (expected at most the explicitly unresolved Germacrene B record)`);
if (measuredWithoutCid.length === 1 && measuredWithoutCid[0].compoundId !== 'germacrene-b') errors.push('The sole allowed measured-analyte identity exception must remain germacrene-b until its source resolves a geometric isomer.');
if (identityAudit?.measuredPopulation?.withoutPubchemCid !== measuredWithoutCid.length) errors.push('Identity audit measured-population coverage is stale');

if (profiles?.schemaVersion !== 1 || !Array.isArray(profiles?.profiles)) errors.push('sample-profiles-v1.json must provide a versioned profiles array');
if ((profiles?.profiles || []).length === 0 && profiles?.status !== 'ready-for-verified-sample-ingestion') errors.push('Empty sample profile registry must explicitly remain ready-for-verified-sample-ingestion');
if (factors?.schemaVersion !== 1 || !Array.isArray(factors?.factors) || factors.factors.length < 8) errors.push('profile-factors-v1.json must provide at least eight interpretation factors');
if (evidenceClaims?.schemaVersion !== 1) errors.push('evidence-claims-v1.json must use schemaVersion 1');
if (!Array.isArray(evidenceClaims?.compoundEvidence) || evidenceClaims.compoundEvidence.length < 3) errors.push('Evidence claims need compound-specific records');
if (!Array.isArray(evidenceClaims?.safety) || evidenceClaims.safety.length < 3) errors.push('Evidence claims need safety/context records');
for (const claim of evidenceClaims?.compoundEvidence || []) {
  if (!seen.has(claim.compoundId)) errors.push(`Evidence claim maps to unknown compound: ${claim.compoundId}`);
  if (!Array.isArray(claim.evidenceModels) || claim.evidenceModels.length < 1) errors.push(`Evidence claim ${claim.compoundId} missing evidence model`);
  if (!claim.humanEvidenceStatus || !claim.limitations) errors.push(`Evidence claim ${claim.compoundId} must state human evidence and limitations`);
  for (const sourceId of claim.sources || []) if (!sourceIds.has(sourceId)) errors.push(`Unknown evidence source ${sourceId} for ${claim.compoundId}`);
}
for (const item of evidenceClaims?.generalEvidence || []) {
  if (!Array.isArray(item.sources) || !item.sources.length) errors.push(`General evidence ${item.id} requires sources`);
  for (const sourceId of item.sources || []) if (!sourceIds.has(sourceId)) errors.push(`Unknown general evidence source ${sourceId} for ${item.id}`);
}
for (const item of evidenceClaims?.safety || []) for (const sourceId of item.sources || []) if (!sourceIds.has(sourceId)) errors.push(`Unknown safety source ${sourceId} for ${item.id}`);
for (const factor of factors?.factors || []) {
  if (!factor.id || !factor.title || !factor.category || !factor.summary || !factor.caution) errors.push(`Incomplete profile factor: ${factor?.id || '(unknown)'}`);
  if (!Array.isArray(factor.whatToRecord) || factor.whatToRecord.length < 3) errors.push(`Profile factor ${factor.id} needs recording guidance`);
  if (!Array.isArray(factor.evidence) || factor.evidence.length < 1) errors.push(`Profile factor ${factor.id} needs evidence`);
  for (const sourceId of factor.evidence || []) if (!sourceIds.has(sourceId)) errors.push(`Unknown factor source ${sourceId} for ${factor.id}`);
}

const index = fs.existsSync(path.join(sourceRoot,'index.html')) ? fs.readFileSync(path.join(sourceRoot,'index.html'),'utf8') : '';
for (const token of ['/terpene-atlas/terpene-atlas-v1.css','/terpene-atlas/terpene-atlas-v1.js','class="skip-link"','id="main-content"','data-wheel-family','data-search','data-class-filter','data-scope-filter','data-population-body','data-profile-count-label','Individual-profile boundary:','data-profile-file','data-compound-dialog','aria-modal="true"','aria-live="polite"','data-factor-grid','data-factor-category','data-general-evidence','data-safety-grid','data-source-grid','data-compare-a','data-compare-b','data-copy-compare','data-compare-status','/atlas/trichomes-resin/']) {
  if (!index.includes(token)) errors.push(`Terpene Atlas index missing UI contract: ${token}`);
}

const runtime = fs.existsSync(path.join(sourceRoot,'terpene-atlas-v1.js')) ? fs.readFileSync(path.join(sourceRoot,'terpene-atlas-v1.js'),'utf8') : '';
for (const token of ['terpene-catalog-v1.json','sources-v1.json','population-summary-v1.json','sample-profiles-v1.json','row-level profiles unavailable in current source','renderWheel','renderFactors','renderEvidenceSafety','renderPopulation','renderImportedProfile','showCompound','catalogState','scopeBoundary',"URLSearchParams(location.search).get('compound')",'history.replaceState','renderSources','renderCompare','syncCompareUrl','Formula-derived molar mass','Formula-derived DBE','formulaDerivedProperties','calculated from molecular formula','Measured population','No PubChem CID assigned','identity resolution and occurrence evidence','Atlas population context','Population context is descriptive','never converts laboratory units','canComparePopulation',"params.get('compareA')","params.get('compareB')",'data-copy-compare','data-result-count','downloadableCompoundRecord','downloadCompoundRecord','data-download-compound','bindMolecularViewer','data-model-viewer','Structure & identifiers','No structure authority resolved.','rest/pug/compound/cid/','PubChem CID','InChIKey','cache:\'no-store\'']) {
  if (!runtime.includes(token)) errors.push(`Terpene Atlas runtime missing contract: ${token}`);
}


// Search regressions are run by the existing canonical Atlas validation gate.
if (catalog?.compounds) {
  const idx=buildTerpeneSearchIndex(catalog.compounds);
  const tests=[
    ["Greek prefix",()=>searchTerpenes(idx,{query:"α‑pinene"})[0]?.id==="alpha-pinene"],
    ["ASCII prefix",()=>searchTerpenes(idx,{query:"beta pinene"})[0]?.id==="beta-pinene"],
    ["Formula subscript",()=>searchTerpenes(idx,{query:"C₁₀H₁₆"}).length>0&&searchTerpenes(idx,{query:"C₁₀H₁₆"}).every(x=>x.formula==="C10H16")],
    ["CID",()=>searchTerpenes(idx,{query:"PubChem CID 31253"})[0]?.id==="beta-myrcene"],
    ["InChIKey",()=>searchTerpenes(idx,{query:"XMGQYMWWDOXHJM-JTQLQIEISA-N"})[0]?.id==="d-limonene"],
    ["Multiple fields",()=>searchTerpenes(idx,{query:"pine monoterpene"}).some(x=>x.id==="alpha-pinene")],
    ["No cross-isomer inference",()=>!searchTerpenes(idx,{query:"alpha pinene"}).some(x=>x.id==="beta-pinene")],
    ["Reported includes both scope",()=>searchTerpenes(idx,{scope:"cannabis-reported"}).some(x=>x.scope==="both")&&searchTerpenes(idx,{scope:"cannabis-reported"}).every(x=>x.cannabisOccurrence==="reported")],
    ["Combined filter",()=>searchTerpenes(idx,{query:"pine",family:"sesquiterpene"}).every(x=>x.class==="sesquiterpene")],
    ["Empty query",()=>searchTerpenes(idx).length===idx.length],
    ["No results",()=>searchTerpenes(idx,{query:"zzzzunmatched"}).length===0],
    ["Accent fold",()=>normalizeTerpeneQuery("LÍNALÔÔL")==="linalool"],
    ["CID exactness",()=>searchTerpenes(idx,{query:"3125"}).every(x=>x.pubchemCid===3125)]
  ];
  for (const [name,check] of tests) if(!check()) errors.push(`Terpene search regression: ${name}`);
}

const fixture={"sampleId":"test","displayName":"test","source":"test source","matrix":"inflorescence","method":"GC-MS","unit":"ppm","basis":"dry mass","measurements":[{"compoundId":"beta-myrcene","value":0}]};
const limoneneBare=resolveProfileMeasurement({compoundId:'d-limonene',reportedName:'limonene'},catalogById,normalization);
const limoneneExplicit=resolveProfileMeasurement({reportedName:'(+)-limonene'},catalogById,normalization);
const profileChecks=[
['bare limonene stays partial',()=>limoneneBare.identityResolution==='partial'],
['conflicting labels blocked',()=>resolveProfileMeasurement({compoundId:'d-limonene',reportedName:'linalool'},catalogById,normalization).mode==='conflicting-identity'],
['unknown reported label not resolved',()=>resolveProfileMeasurement({compoundId:'d-limonene',reportedName:'unknown lab name'},catalogById,normalization).identityResolution==='unresolved'],
['explicit limonene resolved',()=>limoneneExplicit.identityResolution==='resolved'],
['bare comparison blocked',()=>!analyteComparisonAllowed(limoneneBare,{compoundId:'d-limonene',reportedName:'(+)-limonene'},catalogById,normalization)],
['ambiguous population blocked',()=>!analyteComparisonAllowed(limoneneExplicit,{compoundId:'d-limonene',reportedName:'limonene'},catalogById,normalization)],
['compatible resolved comparison',()=>analyteComparisonAllowed(limoneneExplicit,{compoundId:'d-limonene',reportedName:'(R)-limonene'},catalogById,normalization)],
['missing population label blocked',()=>!analyteComparisonAllowed(limoneneExplicit,{compoundId:'d-limonene'},catalogById,normalization)],
["measured zero",()=>validateProfile(fixture).length===0],
["non-object",()=>validateProfile(null).length>0],
["non-array",()=>validateProfile({...fixture,measurements:{}}).length>0],
["null row",()=>validateProfile({...fixture,measurements:[null]}).length>0],
["negative",()=>validateProfile({...fixture,measurements:[{compoundId:'x',value:-1}]}).length>0],
["numeric string",()=>validateProfile({...fixture,measurements:[{compoundId:'x',value:'1'}]}).length>0],
["infinity",()=>validateProfile({...fixture,measurements:[{compoundId:'x',value:Infinity}]}).length>0],
["below LOD",()=>validateProfile({...fixture,measurements:[{compoundId:'x',qualifier:'below-LOD',lod:1}]}).length===0],
["censored zero",()=>validateProfile({...fixture,measurements:[{compoundId:'x',qualifier:'not-tested',value:0}]}).length>0],
["invalid limit ordering",()=>validateProfile({...fixture,measurements:[{compoundId:'x',value:1,lod:3,loq:2}]}).length>0],
["duplicate",()=>validateProfile({...fixture,measurements:[{compoundId:'x',value:1},{compoundId:'x',value:2}]}).length>0],
["percent bound",()=>validateProfile({...fixture,unit:'percent-w-w',measurements:[{compoundId:'x',value:101}]}).length>0],
["missing source",()=>validateProfile({...fixture,source:{}}).length>0],
["matching population metadata",()=>populationComparisonAllowed(fixture,fixture)],
["matrix mismatch",()=>!populationComparisonAllowed(fixture,{...fixture,matrix:'extract'})],
["method unknown",()=>!populationComparisonAllowed(fixture,{...fixture,method:undefined})],
["basis unknown",()=>!populationComparisonAllowed(fixture,{...fixture,basis:undefined})]
];
for(const [name,check] of profileChecks)if(!check())errors.push('Sample profile regression: '+name);
for(const profile of profiles?.profiles||[])for(const error of validateProfile(profile))errors.push('Stored profile: '+error);
// Dataset isolation regressions run in the canonical gate.
const loaderSpec={core:{path:'core',valid:x=>Array.isArray(x.items)},optional:{path:'optional',valid:x=>Array.isArray(x.items)}};
const loaderGood={items:[1]},loaderEmpty={items:[]};
const loaderCases=[
  ['successful datasets',async()=>{const r=await loadAtlasDatasets(loaderSpec,async()=>loaderGood);return r.data.core===loaderGood&&r.data.optional===loaderGood&&Object.keys(r.failures).length===0;}],
  ['optional HTTP failure',async()=>{const r=await loadAtlasDatasets(loaderSpec,async p=>{if(p==='optional')throw Error('HTTP 503');return loaderGood;});return r.data.core===loaderGood&&!r.data.optional&&r.failures.optional==='HTTP 503';}],
  ['invalid optional shape',async()=>{const r=await loadAtlasDatasets(loaderSpec,async p=>p==='optional'?{}:loaderGood);return !!r.data.core&&!r.data.optional&&!!r.failures.optional;}],
  ['empty valid data distinct from failure',async()=>{const r=await loadAtlasDatasets(loaderSpec,async()=>loaderEmpty);return r.data.optional.items.length===0&&!r.failures.optional;}],
  ['required data failure retained',async()=>{const r=await loadAtlasDatasets(loaderSpec,async p=>{if(p==='core')throw Error('offline');return loaderGood;});return !r.data.core&&!!r.data.optional&&r.failures.core==='offline';}],
  ['malformed null data',async()=>{const r=await loadAtlasDatasets(loaderSpec,async()=>null);return Object.keys(r.data).length===0&&Object.keys(r.failures).length===2;}]
];
for(const [name,check] of loaderCases)if(!await check())errors.push('Terpene data loading regression: '+name);

for(const result of runTerpeneV2Cases())if(!result.pass)errors.push('V2 scientific contract: '+result.name+(result.error?' — '+result.error:''));

if (errors.length) {
  console.error(`Terpene Atlas validation failed with ${errors.length} issue(s):`);
  for (const error of errors) console.error(` - ${error}`);
  process.exit(1);
}
console.log(`Terpene Atlas valid: ${catalog.compounds.length} evidence-backed named compounds, 120-record minimum locked, ${population.analytes.length} measured population analytes across n=${population.sampleCount}, ${sourceIds.size} registered sources, interactive family wheel, searchable explorer, comparisons, canonical Tools ownership, and verified-sample ingestion contract.`);
