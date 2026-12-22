# Phone inventory and measurement compatibility

This adds an explicit native Android action, **Share device and sensor specifications**,
which reads manufacturer/model/device/product/build information, SDK/OS release,
the default TYPE_LIGHT sensor's name/vendor/range/resolution/reporting mode, BLE
hardware availability, and Camera2 camera ID, facing, RAW/manual capability,
ISO and exposure ranges, RAW sizes, full-array dimensions, CFA, white level,
and timestamp source. The export does not collect serial numbers, IMEI, Android
ID, user accounts, image bytes, location or sensor readings. It is an operator
share action, not automatic telemetry. No device coefficient is inferred.

`device-compatibility.mjs` independently recomputes the existing Android native
MeasurementCapabilities policy from exported metadata and rejects disagreements.
It distinguishes relative RAW, hardware lux, RAW diagnostics, external BLE
candidates and unavailable devices. It cannot turn a hardware lux estimate into
a calibrated PPFD result. Experimental RAW PPFD requires the original admitted
registry corpus, matching exact device/camera/firmware/layout/settings, same
setup and a fresh capture inside independent holdout bounds. All existing
physical qualification requirements still apply.

For iOS, the same offline review reads the real hardware identifier from the
existing locked BGRA capture, maps it to a commercial name when known, and
uses the current production V2 evidence replay for an experimental estimate.
Unknown names do not get a nearest-model fallback. A matching name is not a
matching physical unit, lens, OS, acquisition pipeline or optical calibration.

The catalog contains 60 iPhone hardware identifiers extracted from DeviceKit
at revision fab82bd988405367c915143e293479f481e93ba0, source
https://github.com/devicekit/DeviceKit/blob/fab82bd988405367c915143e293479f481e93ba0/Source/Device.swift.gyb .
The original MIT notice and source blob are retained in
`fixtures/ios-device-identities.json`; scope is the explicitly selected hardware
major identifiers through 18, not an exhaustive catalog of future devices.
These are identity records and specification links, not sensor sensitivities.

Official metadata references:
- https://developer.android.com/reference/android/hardware/camera2/CameraCharacteristics
- https://support.google.com/googleplay/android-developer/answer/9859371
- https://developer.apple.com/documentation/avfoundation/avcapturedevice

Google's catalog is useful for marketing/model metadata, but cannot supply
actual optical response, camera endpoint layout or calibration. Use actual
native capability evidence for routing. Existing Android native and iOS
capture/measurement implementations remain the runtime authority; this new
offline reviewer now includes the capability-only measurement plan also used
by the website's **Check my device** disclosure. Native iOS and Android
runtime reporting remains separate. No default coefficient or runtime
authorization is added.

The web disclosure detects exposed APIs without requesting permission. A
candidate may fail when started; ambient sensor and camera quality states
come from the existing live paths and expire when observations stop. Image
quality screening is not radiometric validation, Bluetooth availability
does not establish a connected instrument, and reported lux is not verified
PPFD. Manual entry is the fallback; it is not a sensor measurement. The
plan does not infer hardware from browser names or activate profiles.

Run the existing profile-registry and iOS locked-profile test suites. Fixtures
are synthetic; native build qualification and actual phone metadata exports
must be verified separately. A model-wide calibration requires between-unit
physical evidence rather than identity matching.
