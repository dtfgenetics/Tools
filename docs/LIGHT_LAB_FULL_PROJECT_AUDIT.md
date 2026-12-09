# Full Light Lab code inventory and acquisition register

Goal: all supported functions free, no premium feature lock, reference-meter validated parity before claims. Canonical source Tools, deployment mirror Thc.

| Area | Current source | Remaining work |
|---|---|---|
| Web calculator, maps, history, fixture calibration | site/public-route-patch/ppfd-chart | Verify deployed mirror, accessible meter-first UI, offline service worker strategy |
| Android | apps/light-lab-android | Live fixed-ISO RAW windows, adjustable shutter, experimental local reference fit, canopy maps and export are implemented. Physical camera tests, preview fallback and instrument accuracy remain open. |
| iOS | apps/light-lab-ios and light-engine/ios-signal | Processed BGRA windows, fixed or automatic shutter and per-frame EXIF checks are implemented. Bayer RAW acquisition, signed-device capture and reference testing remain open. |
| Radiometry | light-engine/calibration/radiometry.mjs | Native Bayer spatial capture and laboratory flat-field/ISO correction with paired holdout screening exist. Residual dark-current correction, flicker characterization and a live correction path still need evidence. |
| Calibration | light-engine/calibration/core.mjs | The device profile registry and angular uncertainty model exist. The combined holdout still lacks machine-checked gain-session separation. Independent physical-unit trials and a complete uncertainty budget remain open. |
| Spectral | core.mjs spectralPhotonFlux | Checksum-bound CIE photometric and CCT reference calculations and spectral integration exist. Physical cross-instrument validation and application integration remain open. |
| Native persistence/maps | Existing web functionality, Canopy upstream | Native storage schema and strict provenance, local export, safe CSV text handling, mapping UI |
| External hardware | Existing provider gateway on web | The portable v1 packet encoder and Android readable-characteristic client exist. Browser transport handles reads and push-only notifications or indications. HPCS-330 USB and HPCS BLE desktop laboratory adapters exist. The custom accessory still needs a real sensor and GATT server. Direct mobile spectral acquisition and physical accessory calibration remain open. |
| Distribution | Android APK CI artifact | Android release signing, iOS provisioning, native license notices, accessibility, privacy and offline acceptance |
| Physical validation | Public AS7341 sweeps and a separate AS7265x reference benchmark | Reference instrument, phone units, diffuser and controlled light sources; mandatory |

## Additional source candidates (metadata-verified revisions, not imported)
| Repository | Pinned revision | Repository license | Application |
|---|---|---|---|
| [nordicsemi/Android-BLE-Library](https://github.com/nordicsemi/Android-BLE-Library/tree/da698f297c75784ca3932bc19777cde93ec7c975) | da698f297c75784ca3932bc19777cde93ec7c975 | BSD-3-Clause | external-meter BLE transport |
| [android/platform-samples](https://github.com/android/platform-samples/tree/2a01001118c8ac66363bb4d38cf5b4155b2e3d24) | 2a01001118c8ac66363bb4d38cf5b4155b2e3d24 | Apache-2.0 | BLE, device sensors, storage patterns |
| [android/nowinandroid](https://github.com/android/nowinandroid/tree/2982e63cb691ad49cd009aab43dc206fee6699c2) | 2982e63cb691ad49cd009aab43dc206fee6699c2 | Apache-2.0 | Compose architecture, offline-first Room pattern |
| [apple/swift-collections](https://github.com/apple/swift-collections/tree/1fafba0208bc3daf47ecd707fc41d2f40c4337e7) | 1fafba0208bc3daf47ecd707fc41d2f40c4337e7 | Apache-2.0 | bounded sample buffers if needed |
| [colour-science/colour](https://github.com/colour-science/colour/tree/4e0015060374ef9001a539d62f68a7f442b94780) | 4e0015060374ef9001a539d62f68a7f442b94780 | BSD-3-Clause | reference spectral and CCT calculations; dataset licensing separate |
| [ryan-ext/PAR-Light-Sensor](https://github.com/ryan-ext/PAR-Light-Sensor/tree/bcde37dd28ab48119c0ba3ea21122bd8ff97fbc9) | bcde37dd28ab48119c0ba3ea21122bd8ff97fbc9 | BSD-2-Clause | external multispectral hardware calibration prototype |
| [harbik/spectral-io](https://github.com/harbik/spectral-io/tree/602dc1c977e0fbfafef3bab6ec6c58ec45d16265) | 602dc1c977e0fbfafef3bab6ec6c58ec45d16265 | unverified | spectral file interchange; do not import before license check |

Repository license labels do not establish every file's license. Review dependency and dataset notices before redistribution. GPL tools SPECTACLE and LuxPy remain separate laboratory references. Avoid duplicating existing web tools in native code without a shared contract. CIE official photopic (https://doi.org/10.25039/CIE.DS.dktna2s3, published MD5 f389958555461a7d9a7562145e8ca9c0) and XYZ (https://doi.org/10.25039/CIE.DS.xvudnb9b, published MD5 17cca777db64b17170f06f67ce9d3ab7) data should be acquired with their dataset metadata/terms; do not assume a repository software license covers them. No coefficients or physical measurements fabricated.

## Sources checked for the remaining acquisition work

- [Chrome Web Bluetooth notifications sample](https://googlechrome.github.io/samples/web-bluetooth/notifications.html) informed the browser subscription lifecycle. The existing Light Lab v1 decoder remains the input contract.
- [Adafruit AS7341 driver](https://github.com/adafruit/Adafruit_AS7341) provides channel acquisition and gain/integration controls under its BSD license. It is a candidate for a real accessory using the portable encoder in `light-engine/external-meter`. Calibration still needs a diffuser, measured reference pairs and physical tests on the actual sensor and fixture.
- [Apple’s RAW capture guide](https://developer.apple.com/documentation/avfoundation/capturing-photos-in-raw-and-apple-proraw-formats) describes checking the attached photo output for supported Bayer RAW types before enabling RAW on a device. The current iOS diagnostic path receives processed video frames.
- [Public validation](../light-engine/validation/README.md) contains the existing AS7341 response transfer diagnostic and AS7265x held-out PPFD benchmark. Both use specific instruments and setups and supply no phone profile.

## Acquisition targets from the code review

| Gap | Source to evaluate | Integration check |
|---|---|---|
| Time-bounded reference PPFD readings | [Apogee SQ-522 register map](https://www.apogeeinstruments.com/content/SQ-522-manual.pdf) and [MinimalModbus](https://github.com/pyhys/minimalmodbus) | [The SQ-522 bench reader](../light-engine/external-meter/sq522/README.md) uses the built-in calibrated output. Pair its host read window with stable reference lighting and test on an actual instrument. |
| DIY accessory advertising, GATT READ and NOTIFY | [NimBLE-Arduino](https://github.com/h2zero/NimBLE-Arduino) and the existing [Adafruit AS7341 driver](https://github.com/adafruit/Adafruit_AS7341) candidate | Reuse the v1 C encoder and both delivery modes. Verify fault flags, age and reconnect behavior with Android and a supported phone browser. Fit PPFD coefficients from that accessory's measured data. |
| iOS Bayer RAW evidence | [AVFoundation Bayer RAW example](https://developer.apple.com/documentation/avfoundation/capturing-photos-in-raw-and-apple-proraw-formats) and [AVCam](https://developer.apple.com/documentation/avfoundation/avcam-building-a-camera-app) | Probe Bayer output on a signed phone; collect fixed-setting RAW and test black/white levels and plane layout before designing repeated capture. |
| Android RAW plus preview fallback | [CameraDevice guaranteed stream combinations](https://developer.android.com/reference/android/hardware/camera2/CameraDevice) and the [Camera2 samples](https://github.com/android/camera-samples) | Test the chosen RAW + preview combination on a phone that fails RAW-only capture. Keep frame/metadata timestamp matching and bounded RAW ownership. |
| Residual dark current and repeatability | [EMVA 1288 reference implementation](https://github.com/EMVA1288/emva1288) and [standard](https://www.emva.org/wp-content/uploads/EMVA1288General_4.0Release.pdf) | Run as a separate bench comparator. Collect dark frames across shutter/temperature settings, preserve session IDs, and validate on held-out captures before propagating corrections. |

## Acceptance
Builds and synthetic tests are not physical accuracy evidence. Test each device/camera/diffuser/firmware/spectrum combination and reject unknown or out-of-range profiles. Compare fixed exposure and gain, clipping and dark noise, repeatability, angular response, and independent reference holdouts. No Photone proprietary code or calibration data imported. No seed sales or deployment changes.
