# Light Lab native source register

Goal: free measurement modes and advanced analytics; no claim of Photone parity before independent validation.

## Integrated
- Canopy: MIT, a6a76c87ceb9bc958130f87dceebc43d6aa7b316, FrameStats and Exposure only. Original license and per-file blob hashes in light-engine/ios-signal. This is a diagnostic package, not a complete iOS app.

## Selected for next integration; not imported
- [Android Camera2 RAW controller](https://github.com/android/camera-samples/blob/154c954abc5c80dddf07d264319cf89a3e1ccda9/samples/camera2-rawcapture/src/main/java/com/android/camera2/rawcapture/Camera2RawCaptureController.kt), Apache-2.0: requires shared camera infrastructure. Port frame/result timestamp pairing and capability checks into native spike.
- [LuxMeter ambient sensor manager](https://github.com/gdwrd/LuxMeter/blob/1ef7d759d6dfafe57a1f10f1c1f4fb5ed7e73e59/app/src/main/java/com/example/sensor/LightSensorManager.kt), Apache-2.0: review dependencies and separate manual/held/live readings.
- [Android rotation vector example](https://android.googlesource.com/platform/development/+/master/samples/ApiDemos/src/com/example/android/apis/os/RotationVectorDemo.java), Apache-2.0: orientation and sensor lifecycle; pin before import.
- [rawpy](https://github.com/letmaik/rawpy), MIT wrapper with LibRaw dependency under LGPL-2.1/CDDL terms: laboratory DNG analysis, not a mobile runtime dependency. Verify exact dependency licenses.
- [SciPy robust least squares](https://docs.scipy.org/doc/scipy/reference/generated/scipy.optimize.least_squares.html) and [isotonic regression](https://docs.scipy.org/doc/scipy/reference/generated/scipy.optimize.isotonic_regression.html): calibration fitting in Python, not a phone runtime.
- [Colour Science](https://github.com/colour-science/colour), BSD-3-Clause: spectral reference computations; audit bundled datasets separately.
- [CIE photopic data](https://doi.org/10.25039/CIE.DS.dktna2s3): authoritative V(lambda) dataset; verify redistribution terms and pin checksum before vendoring.
- [luox](https://github.com/luox-app/luox), GPL-3.0 according to current project site: independent numerical reference only; not imported.
- [SPECTACLE](https://github.com/monocle-h2020/camera_calibration), GPL-3.0: research methodology and separate calibration tool, not imported.
- [HPCS-330](https://github.com/markchadwick/hpcs330), MIT: optional USB laboratory reference instrument integration after physical hardware validation.

## Required gates
No fake coefficients. No absolute PPFD, lux, CCT or ePAR output from unvalidated camera signals. Separate calibration and held-out validation by physical device, camera, diffuser, spectrum, operating range, firmware and gain/exposure path. Report low-light, clipping, flicker, angular response, uncertainty and reference traceability. No public route or seed-sale control changes in this import.
