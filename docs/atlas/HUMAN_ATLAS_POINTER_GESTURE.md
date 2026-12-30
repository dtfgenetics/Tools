# Plant Atlas gesture acquisition

The current whole-plant viewer already has botanical geometry, semantic hit
targets, text fallback, camera controls, and the smaller anatomy viewers' tap
tracker. The acquisition does not replace those systems.

## Reviewed upstream reference

- Project: [Human Atlas](https://github.com/ashemag/human-atlas)
- Immutable source: [app/pointer-tap.ts](https://github.com/ashemag/human-atlas/blob/1c38bf35c254a891200d3cedecfd57abebe83d8d/app/pointer-tap.ts)
- Commit: `1c38bf35c254a891200d3cedecfd57abebe83d8d`
- Source blob: `e1c84f673969f449ff8ea1ee179caff235214ecc`
- License: MIT, copyright 2026 ashemag; preserved verbatim in the adapted module.
- License blob: `11d941f1b306e0b093011a4c1399b9ecf535d1b9`

The Human Atlas application dependency tree remains quarantined in the
THC upstream acquisition registry. No upstream package, lockfile, build
script, model, artwork, human anatomy data, or UI was integrated.

## Adaptation and behavior

The existing `anatomy-explorer/atlas-tap-tracker.mjs` now retains pointer
identity and tracks movement over the entire gesture, including coalesced
samples when supported. A multi-pointer sequence, substantial motion,
non-primary/right-button press, or canceled capture cannot select a region.
Only a new single-pointer gesture can recover selection.

Both the V4 whole-plant renderer and the V3 emergency renderer use the same
module with their existing seven-CSS-pixel tolerance. The anatomy-explorer
consumers retain their six-pixel default and existing API. During an active
gesture the whole-plant renderers skip hover picking, reducing needless
raycasts during mouse orbits. Context loss clears V4's pending input.
The V4 version and fallback import-map content hash are updated together.

## Reproduction and verification

Before the fix a pointer could orbit away, return to its starting position,
and release; the old endpoint-only test then called the anatomy hit tester.
The regression in `scripts/test-atlas-text-inspector.mjs` reproduced this
failure. The repaired tests exercise both renderer listener blocks and the
shared tracker: drag/return, pinch, cancellation, lost capture, leave,
blur, non-primary input, coalesced moves, and fresh genuine selection.
Run:

```sh
node --test scripts/test-atlas-text-inspector.mjs
node scripts/validate-plant-atlas-v4.mjs
npm test
npm run audit:experience
```

The existing Atlas browser acceptance workflow is also applicable because
the shared anatomy-explorer module changes. A passing deterministic suite
is not a physical touch-device or production verification.
