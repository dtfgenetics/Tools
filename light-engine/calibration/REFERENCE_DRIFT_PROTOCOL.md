# Reference drift screening

This additive laboratory screen checks a previously screened, exact-context Android RAW
profile against new reference observations. It does not approve the profile for runtime,
estimate total uncertainty, adjust a coefficient, or establish a recalibration interval.

Provide the original corpus and registry entry, plus a
`thc-light-reference-drift-study@1` study. Use the same documented reference instrument and
calibration ID, fixed geometry and thermal condition IDs, and explicitly confirm stable
reference, comparable geometry/thermal conditions, and independent capture sessions.
These are operator attestations, not authenticated physical evidence.

Choose at least three separated positive reference levels within the fitted and independently
held-out range. Record at least three fresh, separately acquired ten-frame RAW windows per
level in each of two sessions (baseline and followup). The sessions and capture IDs must not
reuse those from the original corpus. Native monotonic timestamps must be strictly ordered
and nonoverlapping, including relative to the corpus; this version intentionally does not
support timestamp resets after reboot. Each paired reference reading must be within 2% of
its declared reference level. Never substitute a target setpoint for a reference reading.

For each level, compare the arithmetic mean of estimate/reference ratios from the two
sessions. Report percentage change relative to the baseline and the largest absolute
reference error across both sessions. The provisional engineering screen requires at most
3% relative response change and 10% absolute reference error at every level. These fixed
thresholds are proposed research decisions, not metrological standards; a result near a
threshold needs additional physical evidence, including the reference's uncertainty.
A failed screen recommends rechecking the profile; a passing screen does not prove absence
of drift or authenticate the setup. No automatic correction or uncertainty contribution is
generated, and no existing registry or physical acceptance threshold is relaxed.

Run `node light-engine/calibration/profile-registry.test.mjs`. Synthetic examples exercise
1% and 5% response change and reject incompatible or reused evidence. Actual physical
qualification requires traceable same-plane reference data and independent validation.
