// scientific-evidence-validator.mjs v1.0.1 — zero dependencies.
// Validates evidence-registry records (evidence-registry-v1.json shape) and
// enforces the tier vocabulary. Canonical registry tiers:
//   measured | supported_representation | illustrative_approximation
// Assignment/Batch-001 naming maps explicitly (no silent fork):
//   measured-observation        -> measured
//   supported-representation    -> supported_representation
//   illustrative-approximation  -> illustrative_approximation
// Input: { structures: [entry] } ; entry: { structureId, displayName,
//   evidenceTier|representationType, reviewStatus, stageAvailability,
//   measurements?, sources: [{citation, supports[]}], microscopyMedia?,
//   reviewedBy?, reviewedAt? }
// Output: { valid, errors, warnings, tierCounts }
// Rules: measured tier requires at least one measurement with unit + source;
// approved requires reviewedBy/reviewedAt; placeholder citations are errors
// when reviewStatus is approved, warnings otherwise. Never invents data.
// Limitations: checks record integrity, not whether a citation actually
// supports the claim — that is human scientific review.
export const VERSION = '1.0.1';
export const EVIDENCE_TIERS = ['measured', 'supported_representation', 'illustrative_approximation'];
export const REPRESENTATION_TYPE_TO_TIER = {
  'measured-observation': 'measured',
  'supported-representation': 'supported_representation',
  'illustrative-approximation': 'illustrative_approximation',
};
export const TIER_TO_REPRESENTATION_TYPE = Object.fromEntries(
  Object.entries(REPRESENTATION_TYPE_TO_TIER).map(([k, v]) => [v, k]));
export const REVIEW_STATUSES = ['unreviewed', 'in_review', 'approved'];
const PLACEHOLDER = /placeholder|replace with|tbd|todo|lorem|example\.com|xxx|pending citation|citation[- ]required/i;
export const isPlaceholderCitation = (c) => typeof c !== 'string' || !c.trim() || PLACEHOLDER.test(c);

export function normalizeTier(entry) {
  if (EVIDENCE_TIERS.includes(entry?.evidenceTier)) return entry.evidenceTier;
  return REPRESENTATION_TYPE_TO_TIER[entry?.representationType] ?? null;
}

export function validateEvidenceEntry(entry, options = {}) {
  const mode = options.mode ?? 'any'; // production | fixture | any
  const errors = [], warnings = [];
  const id = entry?.structureId ?? '(missing structureId)';
  if (!entry?.structureId) errors.push('every entry needs structureId');
  if (!entry?.displayName) errors.push(`${id}: displayName required`);
  const tier = normalizeTier(entry);
  if (!tier) errors.push(`${id}: evidenceTier/representationType must map to one of ${EVIDENCE_TIERS.join(', ')}`);
  if (entry?.evidenceTier && entry?.representationType &&
      REPRESENTATION_TYPE_TO_TIER[entry.representationType] !== entry.evidenceTier) {
    errors.push(`${id}: evidenceTier and representationType disagree`);
  }
  if (!REVIEW_STATUSES.includes(entry?.reviewStatus)) errors.push(`${id}: reviewStatus must be one of ${REVIEW_STATUSES.join(', ')}`);
  if (entry?.reviewStatus === 'approved') {
    if (!entry.reviewedBy || !/^\d{4}-\d{2}-\d{2}$/.test(entry.reviewedAt ?? '')) {
      errors.push(`${id}: approved entries need reviewedBy and reviewedAt (YYYY-MM-DD)`);
    }
  }
  const sources = entry?.sources;
  if (!Array.isArray(sources) || sources.length === 0) errors.push(`${id}: at least one source required`);
  else for (const [i, s] of sources.entries()) {
    if (!s?.citation || typeof s.citation !== 'string') errors.push(`${id}: source ${i} missing citation`);
    else if (isPlaceholderCitation(s.citation)) {
      const msg = `${id}: source ${i} citation is a placeholder`;
      if (entry.reviewStatus === 'approved' || mode === 'production') errors.push(msg); else warnings.push(msg);
    }
    if (!Array.isArray(s?.supports) || s.supports.length === 0) warnings.push(`${id}: source ${i} declares no supported claims`);
  }
  const measurements = entry?.measurements ?? {};
  for (const [name, m] of Object.entries(measurements)) {
    if (m == null) continue; // explicit null = not measured; allowed, never invented
    if (![m.min, m.max, m.typical].every(Number.isFinite)) errors.push(`${id}: measurement ${name} needs finite min/max/typical`);
    else if (!(m.min <= m.typical && m.typical <= m.max)) errors.push(`${id}: measurement ${name} typical outside [min, max]`);
    if (!m.unit) errors.push(`${id}: measurement ${name} missing unit`);
  }
  if (tier === 'measured') {
    const real = Object.values(measurements).filter((m) => m != null);
    if (real.length === 0) errors.push(`${id}: measured tier requires at least one non-null measurement`);
  }
  if (mode === 'production' && entry?._fixture === true) errors.push(`${id}: fixture record not allowed in production mode`);
  if (mode === 'fixture' && entry?._fixture !== true) warnings.push(`${id}: record not marked _fixture in fixture mode`);
  if (entry?.licensingStatus != null && !['cleared','pending','restricted','not-applicable'].includes(entry.licensingStatus)) {
    errors.push(`${id}: licensingStatus must be cleared|pending|restricted|not-applicable`);
  }
  if (mode === 'production' && entry?.licensingStatus === 'restricted') errors.push(`${id}: restricted licensing not allowed in production mode`);
  if (entry?.microscopyMedia != null && !Array.isArray(entry.microscopyMedia)) {
    errors.push(`${id}: microscopyMedia must be an array`);
  }
  return { valid: errors.length === 0, errors, warnings, tier };
}

export function validateScientificEvidence(doc, options = {}) {
  const errors = [], warnings = [];
  const entries = Array.isArray(doc?.structures) ? doc.structures : null;
  if (!entries) return { valid: false, errors: ['doc.structures array required'], warnings, tierCounts: {} };
  const ids = new Set(), tierCounts = Object.fromEntries(EVIDENCE_TIERS.map((t) => [t, 0]));
  for (const entry of entries) {
    if (ids.has(entry?.structureId)) errors.push(`duplicate structureId: ${entry.structureId}`);
    ids.add(entry?.structureId);
    const r = validateEvidenceEntry(entry, options);
    errors.push(...r.errors); warnings.push(...r.warnings);
    if (r.tier) tierCounts[r.tier]++;
  }
  for (const required of options.requiredIds ?? []) {
    if (!ids.has(required)) errors.push(`missing required evidence entry: ${required}`);
  }
  return { valid: errors.length === 0, errors, warnings, tierCounts };
}
export function validateAnatomicalReferenceSet(records, options = {}) {
  const errors = [], warnings = [];
  if (!Array.isArray(records)) return { valid: false, errors: ['records array required'], warnings };
  const names = new Set(records.map((r) => r?.semanticName).filter(Boolean));
  for (const r of records) {
    const id = r?.semanticName ?? '(missing semanticName)';
    if (options.mode === 'production' && r?._fixture === true) errors.push(`${id}: fixture record not allowed in production mode`);
    if (r?.licensingStatus != null && !['cleared','pending','restricted','not-applicable'].includes(r.licensingStatus)) errors.push(`${id}: invalid licensingStatus`);
    const rel = r?.relationships ?? {};
    for (const target of [rel.parentSemanticName, ...(rel.childSemanticNames ?? [])].filter(Boolean)) {
      if (!names.has(target)) errors.push(`${id}: relationship target "${target}" does not resolve (add stub record)`);
    }
    for (const src of r?.evidenceSources ?? []) {
      if (isPlaceholderCitation(src?.citation)) {
        const msg = `${id}: placeholder citation`;
        if (options.mode === 'production') errors.push(msg); else warnings.push(msg);
      }
    }
  }
  return { valid: errors.length === 0, errors, warnings };
}
export default validateScientificEvidence;
