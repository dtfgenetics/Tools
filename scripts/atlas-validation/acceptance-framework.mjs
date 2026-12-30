// acceptance-framework.mjs v1.0.0 (Batch 005) — zero dependencies.
// Machine-readable scientific acceptance framework. Every criterion result
// is exactly one of: passed | failed | not_run | not_applicable.
// runAcceptance(checks) executes check functions returning
// {status, evidence} (or throwing -> failed with message). Checks that need
// a browser/device/human must return not_run with the reason — never fake
// a pass. Output is JSON-serializable for PR/QA records.
export const VERSION = '1.0.0';
export const STATUSES = ['passed', 'failed', 'not_run', 'not_applicable'];
export const CATEGORIES = [
  'anatomical-accuracy', 'scientific-evidence-coverage', 'developmental-accuracy',
  'geometry-integrity', 'microscopy-accuracy', 'annotation-accuracy',
  'rendering-reliability', 'mobile-usability', 'accessibility', 'performance',
  'asset-licensing',
];
export function validateAcceptanceReport(report) {
  const errors = [];
  if (!Array.isArray(report?.results)) return { valid: false, errors: ['report.results array required'] };
  const seen = new Set();
  for (const r of report.results) {
    if (!r.id || seen.has(r.id)) errors.push(`duplicate/missing criterion id: ${r.id}`);
    seen.add(r.id);
    if (!CATEGORIES.includes(r.category)) errors.push(`${r.id}: unknown category ${r.category}`);
    if (!STATUSES.includes(r.status)) errors.push(`${r.id}: status must be one of ${STATUSES.join(', ')}`);
    if (!r.evidence) errors.push(`${r.id}: evidence required for every status`);
  }
  return { valid: errors.length === 0, errors };
}
export async function runAcceptance(checks, meta = {}) {
  const results = [];
  for (const check of checks) {
    let outcome;
    try { outcome = await check.run(); }
    catch (err) { outcome = { status: 'failed', evidence: `threw: ${err.message}` }; }
    results.push({ id: check.id, category: check.category, criterion: check.criterion,
      status: outcome.status, evidence: outcome.evidence });
  }
  const summary = Object.fromEntries(STATUSES.map((s) => [s, results.filter((r) => r.status === s).length]));
  const report = { version: VERSION, generatedAt: new Date().toISOString(), ...meta, summary, results };
  const v = validateAcceptanceReport(report);
  if (!v.valid) throw new Error(`invalid acceptance report: ${v.errors.join('; ')}`);
  return report;
}
export const pass = (evidence) => ({ status: 'passed', evidence });
export const fail = (evidence) => ({ status: 'failed', evidence });
export const notRun = (evidence) => ({ status: 'not_run', evidence });
export const notApplicable = (evidence) => ({ status: 'not_applicable', evidence });
