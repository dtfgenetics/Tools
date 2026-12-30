# Integrated laboratory qualification review

The review is additive and does not authorize a device profile or production release.
It joins original RAW corpus evidence, the rebuilt registry entry, a two-session reference
drift study, a subsequent measurement capture and a conditional uncertainty budget.

Use schema `thc-light-qualification-study@1` with fields corpus, entry, driftStudy,
measurement (setup and capture), and uncertainty. Existing registry and drift schemas
and their admission thresholds are unchanged. Rebuild all underlying results from inputs;
a supplied result or pass flag cannot replace the original evidence. Require a new capture
ID and session after the last drift check, on the same supported physical context.
Monotonic timestamps cannot span a reboot in this version.

The independent distribution budget must match the exact profile ID (contextId), basis,
recomputed measurement value, captureId and recomputed driftStudySha256. These links
identify the reviewed evidence but do not authenticate it. A conditional simulated interval
is withheld unless every preceding review passes and the distribution model passes its
numerical and physical-domain screen. The returned experimental estimate, if available,
remains an experimental estimate even when later uncertainty review fails.

No independent reference traceability, physical setup, uncertainty component evidence,
or phone accuracy is verified by this module. All runtime authorization and public release
flags remain false. Correlated or nonlinear uncertainty models are not supported by this
integrated independent-distribution review. Do not treat a complete laboratory review as
a device certification or a substitute for a fresh independent optical validation.

Execute `node light-engine/calibration/profile-registry.test.mjs` in the existing
deterministic suite. Tests use synthetic captures only and exercise profile tampering,
failed drift, repeated captures, holdout-range rejection, mismatched budget identities,
and incomplete uncertainty components.
