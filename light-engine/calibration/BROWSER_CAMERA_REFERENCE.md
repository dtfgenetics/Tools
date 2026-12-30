# Browser camera reference estimates

The public Light Lab page can fit processed camera brightness to manually paired
PAR reference measurements within a single uninterrupted camera session. It does
not infer lux, spectrum or absolute PPFD from uncalibrated RGB. It does not apply
RAW normalization to processed pixels.

## Capture and screening

- Require reported physical camera device ID, dimensions, manual exposure time,
  ISO, manual white balance and color temperature. Verify the requested values.
- Record operator-attested diffuser, spectrum, geometry and reference meter /
  calibration record. These labels do not prove physical identity or traceability.
- Use the existing central-square 64 × 64 optical diagnostics: at least five fresh
  frames spanning at least one second, at most 1.5 seconds between frames, 3% CV,
  signal, black-pixel and channel headroom checks.
- Fit at least three strictly monotonic signal/reference pairs spanning 1.5×
  signal. Interpolate empirically; never extrapolate beyond fit endpoints.
- Collect at least five subsequent nonoverlapping validation windows at three
  distinct signals. The operator must collect a separate reference test sequence.
  Software cannot establish experimental independence from button presses.
- Screen at provisional MAPE ≤10% and P95 ≤15%. This is not certification or a
  promise of physical accuracy. No universal or bundled camera coefficients exist.
- Reset on settings, setup, device, camera lifetime, page visibility or navigation
  changes. Estimates expire after 1.5 seconds without fresh frames. Calibration is
  not restored after reload. A transferred result is explicitly a historical snapshot.

Manual white balance and exposure cannot guarantee a fixed image processing
pipeline. The empirical response must be tested on each supported physical phone,
browser version, diffuser and light spectrum before public measurement claims.
Unsupported browsers produce no camera PPFD result. No images are stored/uploaded.

## Sources reviewed

- WebRTC samples, BSD-3-Clause, revision
  `6bd116932df29815b39ebcbba3415366a6202662`,
  `src/content/getusermedia/exposure/js/main.js`: browser capability/settings and
  applyConstraints patterns. No new upstream source copied in this change.
- Canopy, MIT, revision `a6a76c87ceb9bc958130f87dceebc43d6aa7b316`,
  `Core/Sources/CanopyCore/Calibration.swift` and `UserCalibration.swift`:
  reference-specific calibration and unsupported/not-calibrated states.
  Existing THCSignal attribution remains unchanged.
- W3C MediaStream Image Capture:
  https://github.com/w3c/mediacapture-image/blob/main/explainer.md

## Validation

`node scripts/test-camera-reference.mjs` tests numerical and rejection behavior.
`scripts/test-camera-reference-browser.mjs` runs the actual page with explicitly
simulated frames/settings, fits and screens a reference profile, transfers 500 PPFD
to 21.6 DLI at 12 hours, saves the reading, and checks settings invalidation and
camera-stop cleanup. It does not establish hardware support or accuracy.

Physical acceptance still requires paired quantum-meter tests across the intended
range, repeated sessions, light spectra, angular response, diffuser repeatability,
and browser/device restart and permission recovery. No production activation or
supported-device claim is implied by these software tests.
