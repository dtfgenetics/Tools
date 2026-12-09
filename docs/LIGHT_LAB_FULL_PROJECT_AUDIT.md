# Full Light Lab code inventory and acquisition register

Goal: all supported functions free, no premium feature lock, reference-meter validated parity before claims. Canonical source Tools, deployment mirror Thc.

| Area | Current source | Remaining work |
|---|---|---|
| Web calculator, maps, history, fixture calibration | site/public-route-patch/ppfd-chart | Verify deployed mirror, accessible meter-first UI, offline service worker strategy |
| Android | apps/light-lab-android | Live fixed-ISO RAW windows, adjustable shutter, experimental local reference fit, canopy maps and export are implemented. Physical camera tests, preview fallback and instrument accuracy remain open. |
| iOS | apps/light-lab-ios and light-engine/ios-signal | Processed BGRA windows, fixed or automatic shutter and per-frame EXIF checks are implemented. Bayer RAW acquisition, signed-device capture and reference testing remain open. |
| Radiometry | light-engine/calibration/radiometry.mjs | Fixed ISO laboratory diagnostics; gain sweep and validated gain curve, dark frames, CFA alignment, flicker, angular response |
| Calibration | light-engine/calibration/core.mjs | Fit/validation data provenance, physical unit identity, device profile registry, uncertainty, independent blinded trials |
| Spectral | core.mjs spectralPhotonFlux | Calibrated irradiance integration available; official photopic/XYZ data and CCT/reference validation pending |
| Native persistence/maps | Existing web functionality, Canopy upstream | Native storage schema and strict provenance, local export, safe CSV text handling, mapping UI |
| External hardware | Existing provider gateway on web | The portable v1 packet encoder and Android readable-characteristic client exist. Browser transport handles reads and push-only notifications or indications. The physical sensor, GATT server, USB interface and accessory calibration remain open. |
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

## Acceptance
Builds and synthetic tests are not physical accuracy evidence. Test each device/camera/diffuser/firmware/spectrum combination and reject unknown or out-of-range profiles. Compare fixed exposure and gain, clipping and dark noise, repeatability, angular response, and independent reference holdouts. No Photone proprietary code or calibration data imported. No seed sales or deployment changes.
