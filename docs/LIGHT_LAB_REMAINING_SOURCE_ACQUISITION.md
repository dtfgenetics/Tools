# Light Lab remaining source acquisition — 2026-12-08

Canonical snapshot: 6bc042b873e9a6e2217e9ecc69ec6d32d08f65b8. This is a pinned acquisition register, not imported code, an endorsement of all upstream files, or physical validation.

| Source | Inspected revision | License | Inspected file | Use |
|---|---|---|---|---|
| lmfit/uncertainties | e111390427f829172780701a4e0fff279a68fdcb | BSD-3-Clause | uncertainties/core.py | Independent uncertainty benchmarks, including correlations |
| equinor/uncertaintylib | de7bc3787284b34029414ba1452a1d9e7a815dff | MIT | README.md | Laboratory uncertainty reference; inspect numerical modules before reuse |
| d3/d3-contour | 6e2fa9cd2eaa064ac44a671961d4a375373e5469 | ISC | src/contours.js | Optional contours, never treat interpolated values as measured points |
| mourner/flatbush | cb81564d1e207418bef9a98045bc5b2adf8a5221 | ISC | index.js | Large irregular spatial surveys only; avoid for small fixed grids |
| guybedford/es-module-lexer | 77a284fd77be48f31ea9ebb55998a17a3b818b0b | MIT | README.md | Build-only static module graph; inspect implementation and dependency notices |
| inikulin/parse5 | d3446e588b8a1b52817a90d5eea0823ebf88787a | MIT | packages/parse5/lib/index.ts | Build-only HTML dependency parsing |

## Priorities and acceptance
1. Complete exact-version offline asset closure, including HTML, module imports, CSS dependencies and explicit dynamic resources. Use a route-scoped service worker, never cache authenticated telemetry, WordPress administration or purchasing routes. Confirm offline reload and safe version transitions; do not assume a cached application exposes camera hardware.
2. Use independent numerical references to check the existing uncertainty engine rather than duplicate it. Correlated errors must not be summed as independent; report unknown components explicitly. Calibration screen error alone is not a traceable uncertainty budget.
3. Optional contours should retain original measured cells, distinguish modeled areas, avoid inventing data at missing points and never change measured-only statistics. No GIS mapping framework needed for the existing grid.
4. Keep dependencies build/test-only unless demonstrated necessary. Preserve upstream license/notice terms for any actual copied code and review dependency/dataset licenses separately.

## Direct offline dependency seed inventory
These 17 unique literal /assets/ references were extracted from the canonical Light Lab HTML at the snapshot above. This is not a complete dependency closure or a generated precache manifest; relative/transitive/dynamic resources and CSS URLs still require discovery.

- `/assets/thc-cultivation-data-ui-v1.mjs`
- `/assets/thc-history-core-v1.mjs`
- `/assets/thc-light-lab-external-meter-ui-v1.mjs`
- `/assets/thc-light-lab-math-v1.mjs`
- `/assets/thc-light-lab-navigation-v1.mjs`
- `/assets/thc-light-lab-shell-v1.css`
- `/assets/thc-live-tool-adapter-v1.mjs`
- `/assets/thc-measurement-core-v1.mjs`
- `/assets/thc-native-light-import-v1.mjs`
- `/assets/thc-provider-client-v1.mjs`
- `/assets/thc-timeseries-chart-v1.mjs`
- `/assets/thc-timeseries-core-v1.mjs`
- `/assets/thc-tool-suite-v1.css`
- `/assets/thc-tool-suite-v1.js`
- `/assets/vendor/papaparse-5.7.0.min.js`
- `/assets/vendor/uplot-1.6.32.min.css`
- `/assets/vendor/uplot-1.6.32.min.js`

## Current work to reuse
PR #415 merged meter-first web interface. #422 merged browser external meter transport. #392 merged iOS persistent map history. #428 merged SeaBreeze reference acquisition. #433 merged Android calibration evidence replay. #434 IndexedDB foundation and #435 narrowband response study were open when checked. Do not duplicate these projects. No physical accuracy, new runtime dependency, or production deployment is claimed.
