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

The iOS workflow compiles a device XCTest bundle and `.xctestrun`; it does not execute on a physical iPhone. Its optional cloud candidate has an ad-hoc integrity signature and requires the device provider to re-sign it before installation. The default device suite is `PhysicalCameraUITests`: separate front- and rear-camera tests operate the real app controls and camera permission prompt and require an accepted window from the production CameraDiagnostics pipeline. The optional in-process `PhysicalCaptureTests` host is not the default provider suite. Camera injection is not permitted for an optical acquisition result.

The UI tests preserve the bounded, numeric-only capture audit as an XCTest attachment. They also print `LIGHT_LAB_CAPTURE_AUDIT` and include that same audit in an acquisition failure message so a cloud console can expose evidence without downloading the `.xcresult`. Missing or inaccessible diagnostics are reported explicitly; they do not pass the acquisition assertion. No images, full EXIF dictionaries, serial numbers, locations or invented readings are added to this report.

A successful test proves that this iPhone can supply accepted camera data; it does **not** create a PPFD calibration or establish website PPFD transfer. That requires a calibration corpus matched to the device, camera, processing algorithm, diffuser, spectrum, settings and paired reference measurements, followed by independent holdout verification and the existing native delivery path. A generic camera response curve or an unrelated app's calibration cannot satisfy that gate.

## Optical accuracy

Device-farm rooms/racks have no declared reference PPFD or diffuser setup. Device execution alone cannot certify absolute light measurement. Preserve raw evidence and compare against a traceable PAR reference at several intensities and with held-out observations before approving a supported model/setup. Keep acquisition, PPFD accuracy and DLI calculation results separate.

References: [Firebase Test Lab](https://firebase.google.com/docs/test-lab/), [iOS XCTest preparation](https://firebase.google.com/docs/test-lab/ios/run-xctest), [quotas and pricing](https://firebase.google.com/docs/test-lab/usage-quotas-pricing).

## Physical results: December 13, 2026

Two new executions ran on the existing Spark project with billing disabled:

- [iPhone 16 Pro, iOS 18.3](https://console.firebase.google.com/project/dtf-light-lab-device-tests/testlab/histories/bh.dea2a977d5ede5b/matrices/6925157066342612137/executions/bs.595166274e9b463a): candidate `87fcb65`, both actual front/rear camera cases failed in a 1m50s execution. The rear case reported insufficient light and no fresh matching frames. The result listing was accessible, but the browser download transport did not retrieve the numeric attachment; its contents remain unverified. This motivated the direct assertion/log audit path above, which still needs a physical rerun.
- [Galaxy S24 Ultra, Android 16](https://console.firebase.google.com/project/dtf-light-lab-device-tests/testlab/histories/bh.dea2a977d5ede5b/matrices/5591221814690085191/executions/bs.c96345a083665404/logs): candidate `8a1bac2`, model SM-S928U1, STK33F11/Sensortek ambient light sensor. The independent hardware listener observed seven valid events, all 0 lux, with accuracy code 3. The website's native receiver connected and correctly withheld PPFD/DLI. The acquisition test failed after 21s; no positive light was injected.

### Follow-up: actual rear-camera acquisition passed

[Matrix-qb3caqetxmgza](https://console.firebase.google.com/project/dtf-light-lab-device-tests/testlab/histories/bh.dea2a977d5ede5b/matrices/7867899240074460881/executions/bs.408e698b6e87061) executed candidate `e4255e4` on the same iPhone 16 Pro/iOS18.3. Its rear-camera test passed, including stop/clear behavior; its front-camera test failed for insufficient light. Overall result: one passed, one failed, 1m37s execution. The revised assertion reporting exposed the front audit directly in Firebase.

The original `xcodebuild_output.log` was retrieved through user-authorized free Cloud Shell. A read-only billing query returned `False` for `billingEnabled`; no billing upgrade was made. The log's `LIGHT_LAB_CAPTURE_AUDIT` records show:

- Rear: model iPhone17,1, 107 actual callbacks, 30 checked pixel frames, 20 accepted frames and two completed windows. Last encoded/linear luma: 0.33682673236651023 / 0.10680710676136652, clipping fraction 0. Requested ISO1728/0.25s, locked ISO1728/0.249895s, rounded frame EXIF ISO1600/0.25s.
- Front: 102 actual callbacks, 14 checked pixel frames, zero accepted frames/windows. Last encoded/linear luma: 0.00035434887322985105 / 0.000027426383376923176, clipping fraction 0. Requested ISO1920/0.25s, locked ISO1920/0.249849s, frame EXIF ISO2000/0.25s. The camera remained dark at the supported automatic range; no usable signal was invented.

The rear audit also exposed a reporting defect: a complete ten-frame window was labeled “Incomplete matching frame window: 10 of 10.” Completed windows now clear that stale issue. Frame acceptance and calibration gates are unchanged.

This proves real automatic **relative camera acquisition**, not absolute PPFD, calibration, or calibrated website transfer. Both audit records explicitly remain uncalibrated. Do not repeat the same dark-rack test without a new diagnostic question or a change in actual illumination. A compatible reference calibration and independent holdout observations remain required before claiming automatic camera PPFD.
### Follow-up: Android website integration passed on a physical Pixel Fold

[Pixel Fold (Camera-enabled), API33](https://console.firebase.google.com/project/dtf-light-lab-device-tests/testlab/histories/bh.dea2a977d5ede5b/matrices/7760437994100865853/executions/bs.2c808c93abdf3756/logs) executed the unchanged `8a1bac2` APK pair, one device/shard, en_US/portrait, two-minute limit. The test passed in 7s without supplying sensor values: acquisition, stop/clear, restart and background/clear all passed against the production website.

Android exposed a Google sensor named `Virtual Ambient Light`. The independent listener recorded one valid positive event at 27.111249923706055 lux (accuracy code 3). The website displayed 27.1 lux, estimated PPFD 0.389 and DLI 0.0 at 12h; the latter is the one-decimal rendering of approximately 0.0168 mol/m²/day. Exported flags were `physicalAcquisitionObserved=true`, `lifecycleChecksPassed=true`, `ppfdAccuracyVerified=false`, `injectedReadings=false`. These observations establish device-API/website integration, not independent optical response, sensor calibration or PPFD accuracy. The dark Samsung result remains a failure.

### Build infrastructure

The `3bd859c` iOS app workflow failed twice before any compilation because GitHub could not assign a hosted arm64 macOS runner; its annotation cited capacity constraints. The native app and Swift signal workflows now use the standard `macos-15-intel` runner. [GitHub documents this runner as free for public repositories](https://docs.github.com/en/actions/reference/runners/github-hosted-runners). Exact-source checks, Swift tests, simulator compilation, physical arm64 device compilation and default-disabled artifact uploads remain intact. Host compilation is not a physical-device result.

# Free-only operation

The project owner requires completely free tools. This is a hard constraint for
Light Lab development, validation and measurement integrations:

- Keep Firebase on Spark with billing disabled. Do not activate Google Cloud
  free trials, add payment details, upgrade to Blaze, or migrate tests to a paid
  device platform. A billing signup page is not required for this workflow.
- Use only the existing Spark no-cost physical-test quota. If unavailable or
  exhausted, stop submissions and wait for reset; do not create replacement
  projects/accounts to evade limits. Preserve pending and failed run evidence.
- Prefer local Node/Python/Swift tests and existing Android/iOS developer tools.
  Software may be free while physical phones, a Mac, app-store distribution or
  reference instruments are not; do not describe these as free acquisitions.
- Standard GitHub-hosted runners are free for this public repository. Larger
  runners and artifact/cache overages are excluded. Verify remaining no-cost
  storage before generating additional cloud artifacts; free compute does not
  establish free storage. Retain already downloaded test candidates locally.
- No paid SDKs, measurement APIs, subscriptions, paid device labs or purchased
  calibration profiles. Preserve open-source licenses and provenance.
- Never label simulation, darkness/noise, unpaired published measurements, or
  uncalibrated camera signals as verified absolute PPFD. DLI calculation does
  not validate its PPFD input. Use existing compatible reference data only when
  its acquisition setup and reuse license actually match.

Verified December 12, 2026: `dtfgenetics/Tools` is public. Firebase documents
five physical and ten virtual test runs per day on Spark. Platform allowances
may change; recheck the official terms before relying on a quota.

Sources: [Firebase no-cost quotas](https://firebase.google.com/docs/test-lab/usage-quotas-pricing)
and [GitHub Actions compute and storage billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions).
