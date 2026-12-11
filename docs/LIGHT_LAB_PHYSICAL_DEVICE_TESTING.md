# Physical-device execution

Firebase Test Lab is the selected shared Android/iOS execution service. Building the bundles below does not run them. An authenticated Firebase/Google Cloud project is required. iOS additionally needs valid device signing for the app/test host. CI currently has neither a device-lab identity nor Apple signing credentials; its build artifacts are explicitly not physical results.

## Android

The diagnostics workflow builds the actual app and an AndroidJUnitRunner test APK. `PhysicalWebsiteMeterTest` rejects emulator identities, requires a real TYPE_LIGHT sensor, opens the production WebsiteMeterActivity, selects the light type and starts acquisition without supplying lux or PPFD. It checks that actual accepted observations update Meter and DLI, stop clears the reading, a new acquisition succeeds, and background/resume clears the active reading. Missing hardware, no nonzero stable illumination, network failure or a rejected observation fails the test rather than returning a fake reading.

Upload the exact app/test APK pair from one revision to a Firebase **physical** device matrix, initially one supported Pixel and one Samsung handset. Use English locale and a short run. Inspect provider quotas and costs before execution; selecting this service does not authorize adding billing or accepting terms. Preserve the run URL, exact source SHA, both APK hashes, test XML, logcat and `light_lab_evidence` instrumentation output. That output identifies device/sensor, actual observed values and acquisition status and explicitly marks PPFD accuracy unverified. It contains no account information or serial number.

Example after authentication and explicit project/device selection:

    gcloud firebase test android models list --project PROJECT_ID
    gcloud firebase test android run --project PROJECT_ID --type instrumentation --app APP.apk --test TEST.apk --device model=DEVICE_ID,version=OS_VERSION,locale=en,orientation=portrait --timeout 2m

Do not replace the sensor with injected values or treat an emulator run as physical evidence.

## iPhone

The iOS workflow compiles an unsigned device XCTest bundle and `.xctestrun`. It does not sign, install or execute on a physical iPhone. After valid signing, run the `PhysicalCaptureTests` suite through the provider's XCTest flow. The test rejects the simulator, requests camera permission, uses the production CameraDiagnostics pipeline, and requires a ten-frame hardware/metadata-matched window. The `.xcresult` contains the actual uncalibrated JSON capture as an attachment. Camera injection is not permitted for an optical acquisition result.

A successful test proves that this iPhone can supply accepted camera data; it does **not** create a PPFD calibration or establish website PPFD transfer. That requires a calibration corpus matched to the device, camera, processing algorithm, diffuser, spectrum, settings and paired reference measurements, followed by independent holdout verification and the existing native delivery path. A generic camera response curve or an unrelated app's calibration cannot satisfy that gate.

## Optical accuracy

Device-farm rooms/racks have no declared reference PPFD or diffuser setup. Device execution alone cannot certify absolute light measurement. Preserve raw evidence and compare against a traceable PAR reference at several intensities and with held-out observations before approving a supported model/setup. Keep acquisition, PPFD accuracy and DLI calculation results separate.

References: [Firebase Test Lab](https://firebase.google.com/docs/test-lab/), [iOS XCTest preparation](https://firebase.google.com/docs/test-lab/ios/run-xctest), [quotas and pricing](https://firebase.google.com/docs/test-lab/usage-quotas-pricing).
