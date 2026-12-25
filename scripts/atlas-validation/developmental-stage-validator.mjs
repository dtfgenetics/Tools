// developmental-stage-validator.mjs v1.0.0 — zero dependencies.
// Validates stage availability against the canonical Plant Atlas stage list
// (atlas-specimen-controller-v1.js STAGES). Input: evidence-registry-like doc
// { structures: [{ structureId, stageAvailability: string[] }] } or a single entry.
// Output: { valid, errors, warnings, byStage: {stage: structureId[]} }
// Limitations: checks declared availability consistency, not biological truth of
// when a structure actually appears; that requires human scientific review.
export const VERSION = '1.0.0';
export const STAGES = ['seed', 'germination', 'seedling', 'vegetative', 'pre_flower', 'flowering', 'senescence'];
const order = new Map(STAGES.map((s, i) => [s, i]));

export function validateStageAvailability(entry) {
  const errors = [], warnings = [];
  const id = entry?.structureId ?? '(missing structureId)';
  const stages = entry?.stageAvailability;
  if (!Array.isArray(stages) || stages.length === 0) {
    return { valid: false, errors: [`${id}: stageAvailability must be a non-empty array`], warnings };
  }
  const seen = new Set();
  for (const s of stages) {
    if (!order.has(s)) errors.push(`${id}: unknown stage "${s}" (canonical: ${STAGES.join(', ')})`);
    if (seen.has(s)) errors.push(`${id}: duplicate stage "${s}"`);
    seen.add(s);
  }
  const idx = stages.filter((s) => order.has(s)).map((s) => order.get(s)).sort((a, b) => a - b);
  for (let i = 1; i < idx.length; i++) {
    if (idx[i] - idx[i - 1] > 1) {
      warnings.push(`${id}: non-contiguous stage availability (gap between ${STAGES[idx[i-1]]} and ${STAGES[idx[i]]}); confirm this is intentional`);
    }
  }
  return { valid: errors.length === 0, errors, warnings };
}

export function validateDevelopmentalStages(doc) {
  const errors = [], warnings = [];
  const entries = Array.isArray(doc?.structures) ? doc.structures : null;
  if (!entries) return { valid: false, errors: ['doc.structures array required'], warnings, byStage: {} };
  const byStage = Object.fromEntries(STAGES.map((s) => [s, []]));
  const ids = new Set();
  for (const entry of entries) {
    if (ids.has(entry?.structureId)) errors.push(`duplicate structureId: ${entry.structureId}`);
    ids.add(entry?.structureId);
    const r = validateStageAvailability(entry);
    errors.push(...r.errors); warnings.push(...r.warnings);
    for (const s of entry?.stageAvailability ?? []) if (byStage[s]) byStage[s].push(entry.structureId);
  }
  for (const s of STAGES) if (byStage[s].length === 0) warnings.push(`no structures available at stage "${s}"`);
  return { valid: errors.length === 0, errors, warnings, byStage };
}
export default validateDevelopmentalStages;
