# iOS V2 laboratory qualification review

This offline adapter reuses the production site's synchronized iOS V2 corpus/capture
replay and the existing conditional independent-distribution Monte Carlo module. It does
not import Android RAW coefficients or substitute processed BGRA for RAW sensor data.
No third-party dependency or coefficient table is added.

Input schema: thc-light-ios-qualification-study@1, with original V2 corpus,
driftStudy, measurement and uncertainty. The review's profile ID is the Node SHA-256 of
JSON.stringify(corpus), not an interoperable canonical-JSON digest or the native saved
profile checksum. A study identifies this exact reviewed representation.

The driftStudy schema is thc-light-ios-reference-drift-study@1. It supplies that
profileId, the identical referenceInstrument and referenceCalibration, geometryId,
thermalConditionId, sameGeometryConfirmed, sameThermalStateConfirmed,
independentSessionsConfirmed and referenceStabilityConfirmed. Provide 3–10 separated
reference levels and two distinct sessions (baseline and followup), each with 3–10
checks per level. Each check has a fresh id, levelIndex, actual paired reference,
sameSetupConfirmed and original capture. Reference readings must be within 2% of the
declared level. Recompute each estimate using the existing fit and holdout bounds.
Compare per-level mean response ratios and maximum individual absolute reference error.
The provisional limits of 3% response change and 10% absolute error mirror the RAW
research screen; they are engineering choices, not metrological standards.

Completion wall time orders nonoverlapping capture windows across native sessions.
Within each native captureSessionID, monotonic timestamps must advance. Require distinct
native sessions across corpus, baseline, followup and final measurement. A new session
may reset its monotonic clock; it may not reuse old wall-clock evidence. This is internal
consistency checking, not authenticated time or proof of physical independence.

measurement contains a fresh id, a distinct laboratory session, sameSetupConfirmed and
the original locked capture after the final drift window. The uncertainty budget must
match its computed value, ppfd basis, profile digest, measurement ID and SHA-256 of
JSON.stringify(driftStudy). All component evidence remains unverified. No interval is
provided if any required review fails. The experimental estimate and conditional interval
never authorize runtime calibration, certify coverage, or approve distribution.

Run node scripts/test-ios-locked-profile.mjs, which extends the shared Swift/browser
synthetic fixture. Physical optical evidence remains required.

## Public upstream acquisition options

- https://github.com/android/camera-samples — official Camera2 RAW acquisition example;
  use for Android capture integration only, not optical coefficients.
- https://github.com/apple/swift-crypto — portable SHA-256 implementation; existing
  native/system hashing remains sufficient for this offline adapter.
- https://github.com/ajv-validator/ajv — standalone schema validator generation candidate
  for future interoperable evidence contracts; semantic capture checks remain required.
- https://github.com/monocle-h2020/camera_calibration — SPECTACLE scientific characterization
  reference; review exact source files, licenses, dependencies and matching physical method
  before any acquisition.

No upstream code is copied by this change. Any future acquisition must pin its exact
revision, verify licensing and checksums, record attribution, and pass independent tests.
