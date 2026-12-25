// developmental-stage-validator.mjs v1.0.1 — zero dependencies.
// Validates stage availability against the canonical Plant Atlas stage list
// (atlas-specimen-controller-v1.js STAGES). Input: evidence-registry-like doc
// { structures: [{ structureId, stageAvailability: string[] }] } or a single entry.
// Output: { valid, errors, warnings, byStage: {stage: structureId[]} }
// Limitations: checks declared availability consistency, not biological truth of
// when a structure actually appears; that requires human scientific review.
export const VERSION = '1.0.1';
export const STAGES = ['seed', 'germination', 'seedling', 'vegetative', 'pre_flower', 'flowering', 'senescence'];
const order = new Map(STAGES.map((s, i) => [s, i]));

export function validateStageTransitions(transitions) {
  const errors = [], warnings = [];
  if (!Array.isArray(transitions)) return { valid: false, errors: ['transitions must be an array of {from,to}'], warnings };
  for (const t of transitions) {
    if (!order.has(t?.from) || !order.has(t?.to)) { errors.push(`transition ${t?.from}->${t?.to}: unknown stage`); continue; }
    if (t.from === t.to) errors.push(`transition ${t.from}->${t.to}: self-transition rejected`);
    else if (order.get(t.to) < order.get(t.from)) errors.push(`transition ${t.from}->${t.to}: backward transition rejected`);
  }
  return { valid: errors.length === 0, errors, warnings };
}

export function validateStageAvailability(entry) {
  const errors = [], warnings = [];
  const id = entry?.structureId ?? '(missing structureId)';
  const stages = entry?.stageAvailability;
  if (!Array.isArray(stages) || stages.length === 0) {
    return { valid: false, errors: [`${id}: stageAvailability must be a non-empty array`], warnings };
  }
  const absent = entry?.absentStages ?? [];
  if (Array.isArray(absent)) for (const s of absent) {
    if (!order.has(s)) errors.push(`${id}: unknown absent stage "${s}"`);
    if (stages.includes(s)) errors.push(`${id}: contradictory presence — stage "${s}" declared both available and absent`);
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

export function validateDevelopmentalStages(doc, transitions) {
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
  if (transitions != null) { const tr = validateStageTransitions(transitions); errors.push(...tr.errors); warnings.push(...tr.warnings); }
  return { valid: errors.length === 0, errors, warnings, byStage };
}
export default validateDevelopmentalStages;
