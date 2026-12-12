# DTF Genetics Pedigree Studio — production foundation

This is the staged standalone card generator, not an additional public route. The canonical breeder-pedigree editor retains its route and graph, with an ordered-parent conflict fix in this draft. Do not publish this studio or private breeder data until an authenticated integration and migration plan are approved. The included registry comprises the previously documented line-level chart records, not private plant IDs.

## Development sequence and acceptance

1. **Baseline and provenance** — retain Version 18 behavior; Version 19 gates reviewed-only charts on exact bundled breeder-confirmed records or previously reviewed historical crosses. Local/imported confirmation claims must remain drafts. Run `node pedigree-studio/provenance.test.mjs`. Browser and print acceptance are still pending.
2. **Registry and migration** — stable opaque record IDs, alias lookup (including Blue Glue / Blue Cali Glue), separate line/plant/edition identities, evidence scoped to exact cross and parent roles. Reconcile every documented DTF line; no invented ancestors or inferred plant identities. Migrate legacy backups transactionally and preserve originals. Implement explicit authorized review of newly confirmed records.
3. **Card artwork** — one locked 250-degree fan; split center, 4/8/16/32 rings; pure black linework on white; professional botanical outlines outside ancestry cells; radial type fitted to real font bounds. Approve Blue Mango F1 and a dense F4 before batch release. Never use image generation for pedigree text.
4. **Engineering and persistence** — extract registry, ancestry, geometry, typography, renderer, validator, print/export, and storage modules incrementally. Maintain the standalone build. Add versioned IndexedDB or authorized server storage, access control, backups and restore drills. No sales functionality.
5. **Acceptance** — all 21 current editions and new records; reject mutated names, wrong parent orientation, cycles, missing labels, boundary violations and unreviewed claims. Exercise actual Chromium/Firefox mobile/desktop reload, PNG/SVG exports, 300 DPI metadata, 3300 × 2550 Letter sheets, 5.25 × 4 inch cards, 0.25 inch margins, no internal gutters. Physical print check at 100% and minimum 7-point type target. Unknown historical ancestry stays blank; coverage is not genetic composition.
6. **Integration and release** — bridge existing canonical breeder-pedigree records without silent overwrites; keep research data private; add authenticated studio access through approved hosting and synchronize through existing Tools-to-Thc release process. Verify exact commit CI, live route, backup/rollback and seed purchasing remains disabled. Only distribute approved card revisions.

The current source is deliberately outside site/public-route-patch. A subsequent integration PR must establish access controls, storage and release packaging before it is exposed. Do not merge or deploy based solely on the focused Node checks.

## Registry migration and privacy increment

- `registry/identity-registry.mjs` migrates legacy names to caller-provided permanent IDs, preserves ordered parents and repeated ancestors, rejects conflicting aliases/cycles, and stages Builder rows without granting evidence trust. The migration is not yet connected to browser storage or the renderer; do not treat the new registry as authoritative until transactional persistence, evidence migration, and UI integration pass.
- Existing Builder A/B records keep seed/pollen order; conflicting legacy rows remain visible for correction. Deletion and clearing now require successful storage writes.
- Selected artwork archives exclude full project backups, private notes and unselected cultivar names. Keep private backups separate; the selected ancestry itself is still disclosed in the artwork manifest.
- Run `node pedigree-studio/integration.test.mjs` and `node pedigree-studio/registry/identity-registry.test.mjs` in addition to the provenance test. Native browser and physical-print qualification are still required.
