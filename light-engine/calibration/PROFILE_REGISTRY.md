# Experimental device-profile registry
Roadmap system 3. Build from actual Android calibration corpus using node light-engine/calibration/build-profile.mjs corpus.json. The profile is keyed to a physical phone label, manufacturer, model, firmware, camera, diffuser, spectrum, measurement basis, exact actual ISO/exposure, frame layout, white level and signal algorithm version. Do not share a profile across units. The scalar is the mean of four black-corrected Bayer parity counts per second at the same fixed ISO/exposure. It is an empirical signal for a single spectrum, not a spectrometer or universal photometric response.

At least three strictly monotonic fit points and five subsequent holdout captures (at least three distinct signals) are required; all ten-frame observations must meet provisional 2% CV, valid metadata, full-array Bayer alignment and headroom criteria. Fit session IDs and capture IDs cannot be reused for holdout. Use a different independently scheduled reference test session, not just new labels; software cannot prove independence, physical setup, reference traceability, spectrum or diffuser identity. Collect fit and holdout points across the usable intensity range. ReferenceInstrument and referenceCalibrationId identify the actual calibrated meter and calibration record. Fit targets and holdouts are entered manually, not automatically verified.

The profile ID and corpus SHA-256 are integrity checks, not signatures or authority. Import recomputes the entire entry from the source corpus; an edited score does not unlock a profile. Screening MAPE <=10% and P95 <=15% are provisional. Even a passing result is an experimental reference estimate, NOT certified. No native meter outputs are enabled by this module. Retain evidence locally and do not upload personal identifiers. Full independent physical validation and uncertainty analysis are still required.

For imported diagnostic series, use `evaluateRegistryCapture(corpus, entry, setup, capture)`. This derives signal, quality and camera configuration from the frames; caller-supplied signal/quality cannot unlock an estimate. Captures must follow validation on the same uninterrupted monotonic clock. Unavailable results have null value and a reason. Physical identity and setup remain operator attestations; this does not activate native output or cross-ISO calibration. The older scalar estimator remains for trusted internal callers.

## Native context parity
The registry now requires native firmwareFingerprint, matching requested ISO and actual ISO, requested shutter in 1000 ns increments through 500 ms, actual shutter within 2%, exact requested settings across all ten frames and captures, native central-even-grid sample counts, and canonical signed 64-bit monotonic timestamps. This matches the native Android import guard. Older records lacking requested settings or fingerprint are rejected, not silently upgraded. Existing records with complete raw evidence must rebuild their profile entry; old claimed IDs no longer match. No cross-device transfer, certification or new runtime activation.
# Automatic capture selection

`autoEvaluateRegistryCapture(bundles, setup, capture)` accepts a catalog of
`{corpus, entry}` evidence bundles. It derives the configuration from native
frames, rebuilds each candidate from original evidence, and selects one exact
matching profile. Missing or ambiguous matches return no measurement. Duplicate
copies of the same profile are deduplicated. Existing range and quality checks
still apply. This does not promote unit-specific calibration to model-wide support.

Run an exported capture locally with:

```sh
node light-engine/calibration/auto-capture-cli.mjs catalog.json capture.json
```

The capture file contains `{setup, capture}` using the existing registry contract.
Exit codes: 0 for an estimate, 2 for unavailable calibration/measurement, 1 for
invalid input files. No profiles are downloaded or invented. This offline bridge
is not yet a live phone camera connection or a website deployment.

## Browser native camera adapter
The Light Lab document accepts `lightlab:native-camera-capture` as a same-document CustomEvent. This is an in-process companion API, not a network endpoint or cross-origin postMessage listener. Only trusted host code should deliver events.

Packet fields: schema `thc-native-camera-reading@1`, unique id (maximum 160 characters), capturedAtEpochMs, calibrationEvidence, capture. Evidence and capture use the existing iOS BGRA reference corpus and ten-frame series contracts. Only PPFD basis is accepted. The browser rebuilds the fit, checks holdouts, camera identity, fixed settings, stability, range and timestamps. Packet capture time must be within 1500 ms of the browser wall clock. Native and browser wall clocks must agree; monotonic native timestamps are never compared with browser performance.now(). A same-camera repeated or older series is rejected.

Accepted events use the existing measurement-transfer listener to update Meter PPFD and calculated stable-light DLI, retain experimental provenance, and support explicit snapshot saving. This adapter does not authenticate physical reference readings or enable generic model-wide calibration. Android RAW series are not iOS BGRA and are not accepted by this lane. A native host emitter and physical device validation are still required.
