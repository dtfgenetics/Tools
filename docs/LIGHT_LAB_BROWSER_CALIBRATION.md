# Browser ambient-lux calibration foundation
Follows the existing native registry's monotonic piecewise interpolation and independent holdout screening contract, but is browser-specific: no Node APIs, no native RAW claims, no camera pixels. Requires at least 3 distinct monotonic fit points, 5 held-out reference captures, >=3 distinct holdout signals, matching local device/browser/sensor/optical geometry/spectrum and reference instrument identifiers, unique captures, distinct fit and holdout sessions and ordered timestamps. Uses provisional 3% sample CV, 1.5x fitted range, 10% MAPE and 15% P95 screens; these do not establish instrument accuracy. No extrapolation beyond either the fit range or the independently exercised holdout signal range. The holdout minimum and maximum are recomputed from original stable reference windows for every estimate; passing fitted endpoints alone never extends the qualified range. New observations use a fresh session and must follow validation on the same timebase. Caller-provided IDs, setup attestations, timestamps and samples are not authenticated; the UI must obtain them from actual sensor events and a consistent clock (not allow arbitrary imported claimed scores). The original corpus is reevaluated for each estimate. No coefficient or profile bundled. No production UI wired in this PR because other active branches own the HTML. Real phone and reference-meter validation required. Scope is ambient sensors only; camera calibration remains a separate research path. No external library copied.


## Acquisition evidence and native on-change sensors

New live calibration sessions preserve the original sensor timestamp and its source type
for each accepted window sample (Android monotonic hardware nanoseconds, or browser
sensor timestamp in milliseconds). The display can continue using timely Android
current-state callbacks with an unchanged older hardware event. Calibration cannot
count those callbacks as new observations: only advancing, recent source events
are forwarded, and the session and corpus rebuild reject duplicate, reversed, mixed
or missing acquisition timestamps across windows. Receipt time is kept separately
for window duration and transport checks. Distinct hardware events do not establish
statistical independence or physical accuracy.

New corpora explicitly mark eventEvidenceRequired. Existing archived evidence without
this marker retains legacy mathematical screening for inspection, not live reuse.
The archive does not automatically activate a calibration on reload. These fields
are local consistency checks, not authenticated hardware attestations. Some steady
on-change sensors may not deliver enough distinct events for a qualifying window;
the wizard must withhold calibration rather than repeat a cached reading. The ordinary
spectrum-estimate display remains available, subject to existing sensor freshness
and saturation checks.

Regression tests exercise browser timestamp reuse, actual JavaScript native bridge
transport with repeated hardware timestamps, fresh native windows, persisted evidence
chronology and independent holdout range protection. Synthetic events do not replace
physical validation.
