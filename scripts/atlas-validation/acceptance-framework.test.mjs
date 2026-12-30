// Run: node --test scripts/atlas-validation/acceptance-framework.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { runAcceptance, validateAcceptanceReport, CATEGORIES, STATUSES } from './acceptance-framework.mjs';
import { atlasAcceptanceChecks } from './acceptance-checks.mjs';

test('framework covers all 11 categories, 4 statuses', () => {
  assert.equal(CATEGORIES.length, 11);
  assert.deepEqual(STATUSES, ['passed', 'failed', 'not_run', 'not_applicable']);
});
test('real Atlas acceptance run: code checks pass, human/browser not_run', async () => {
  const report = await runAcceptance(atlasAcceptanceChecks(), { project: 'THC Living Plant Atlas' });
  assert.equal(validateAcceptanceReport(report).valid, true);
  const byId = Object.fromEntries(report.results.map((r) => [r.id, r.status]));
  assert.equal(byId['anat-registry-parity'], 'passed');
  assert.equal(byId['evidence-coverage'], 'passed');
  assert.equal(byId['geometry-integrity'], 'passed');
  assert.equal(byId['microscopy-scale'], 'passed');
  assert.equal(byId['asset-licensing'], 'passed');
  assert.equal(byId['mobile-usability'], 'not_run');
  assert.equal(report.summary.failed, 0, JSON.stringify(report.results.filter((r) => r.status === 'failed')));
  console.log('acceptance summary:', JSON.stringify(report.summary));
});
test('throwing check becomes failed, invalid report rejected', async () => {
  const report = await runAcceptance([{ id: 'x', category: 'performance', criterion: 'c',
    run: () => { throw new Error('boom'); } }]);
  assert.equal(report.results[0].status, 'failed');
  assert.equal(validateAcceptanceReport({ results: [{ id: 'x', category: 'nope', status: 'maybe', evidence: '' }] }).valid, false);
});
