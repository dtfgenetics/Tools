# Plant Atlas independent validation (Batch 001, v1.0.0)

Zero dependencies. JavaScript ES modules + JSON. Node >= 20 (`node:test`).

## Files
- `botanical-geometry-validator.mjs` — finite coords, indices, degenerate
  triangles, normals, bounds, scale, topological connectivity.
  Input `{positions, indices?, normals?, metadata?}` (Three.js attribute
  arrays accepted) → `{valid, errors, warnings, stats}`.
- `developmental-stage-validator.mjs` — stage availability vs canonical
  stages `seed, germination, seedling, vegetative, pre_flower, flowering,
  senescence` → `{valid, errors, warnings, byStage}`.
- `microscopy-scale-validator.mjs` — `umPerUnit`/`sizeUm` consistency vs
  micro camera (near 0.05, far 50, fov 40) + `scaleBarChoice()` nice-step
  scale-bar math → `{valid, errors, warnings, derived}`.
- `scientific-evidence-validator.mjs` — evidence record integrity, tier
  vocabulary, placeholder-citation and approval rules →
  `{valid, errors, warnings, tierCounts}`.
- `anatomical-reference.schema.json` — JSON Schema for reference records.
- `anatomical-reference-fixtures.json` — 20 semantic reference records mapped
  to canonical anatomy (32) / evidence (16) IDs where they exist.
  Measurements copied only from `evidence-registry-v1.json`; otherwise `null`
  (not measured — never invented). Sources copied from registry.

## Vocabulary mapping (explicit, no silent fork)
| Batch-001 `representationType` | Canonical registry `evidenceTier` |
|---|---|
| measured-observation | measured |
| supported-representation | supported_representation |
| illustrative-approximation | illustrative_approximation |

## Example
```js
import { validateBotanicalGeometry } from './botanical-geometry-validator.mjs';
const r = validateBotanicalGeometry({
  positions: geometry.attributes.position.array,
  indices: geometry.index?.array,
  normals: geometry.attributes.normal?.array,
  metadata: { units: 'mm', expectedComponents: 1 },
});
if (!r.valid) console.error(r.errors);
```

## Tests
`npm run test:atlas-validation` (also chained into `npm test`).
Tests validate against the real registries in
`site/public-route-patch/atlas/data/` and real `MICRO_SPECIMENS` values.

## Limitations
Validators check internal consistency and declared-metadata integrity.
They do not prove botanical truth, citation support, or morphometric
accuracy — that remains human scientific review. Connectivity is
topological (shared indices), not anatomical.

## Integration
Import from `scripts/atlas-validation/` in Node tooling/CI. These are
independent components; they do not modify the renderer, registries, or
deployment mirror. Mirror parity is unaffected (not under
`site/public-route-patch/`).

## Batch 002 — reference geometry
`reference-geometry-generators.mjs`: deterministic procedural generators for
20 structures (root system/hairs/tips, stem, nodes/internodes, branches,
petioles, stipules, compound leaves, leaflets, serration, venation, stomata,
vascular tissues, male/female flowers, bracts, stigmas, trichomes, internal
cross-sections). Unit-normalized illustrative shape, glTF/Three.js-compatible
`{positions, indices, normals, metadata}`; scale from registry measurements
where available. No dimension claimed.

## Batch 003 — rendering validators
`rendering-validators.mjs`: watertight/manifold mesh integrity, geometry and
texture-memory budgets, disposal leak tracking, clipping-plane math,
annotation projection/culling, camera bounds, LOD selection/validation,
deterministic geometry hashing, invalid-asset manifest gating.

## Batch 004 — browser/mobile (Playwright, configurable)
`e2e/playwright.config.mjs` + `e2e/plant-atlas.spec.mjs`: load/WebGL/errors/
missing assets, stage switching, mode/sectioning/microscopy, annotation
keyboard flow, touch/pinch, orientation, context loss. Route/selectors via
env; defaults verified in repo. NOT a required gate (AGENTS.md) and NOT RUN
here (Playwright not a dependency). Required harness remains
`scripts/test-atlas-mobile-perf-browser.mjs` (puppeteer-core).

## Batch 005 — scientific acceptance
`acceptance-framework.mjs` + `acceptance-checks.mjs`: 11 categories,
statuses `passed|failed|not_run|not_applicable`, evidence required for every
result. Code-verifiable criteria run against real registries; browser,
device, and human-review criteria report `not_run` with exact instructions.
