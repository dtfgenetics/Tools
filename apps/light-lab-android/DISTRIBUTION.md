# Android experimental testing package

The same diagnostics build also exports an AndroidJUnitRunner test APK for the real sensor-to-website path. Build success does not run that test. See [physical device execution](../../docs/LIGHT_LAB_PHYSICAL_DEVICE_TESTING.md) for the exact artifact pair, provider execution and evidence requirements.

The diagnostic APK is not a certified light meter or production-signed application.
No paid features or account are needed to run the app.

1. Relevant changes merged to main automatically trigger **Light Lab Android diagnostics**. PR builds also generate explicitly experimental test artifacts; use the intended main revision for release testing.
2. After the build, JVM tests, signature and manifest checks succeed, download `thc-light-lab-experimental-android-<full SHA>` from that run.
3. Unzip it and check SHA256SUMS before installing on a test device.

For an already successful manually dispatched main build, the separate **Light Lab Android diagnostic distribution** workflow remains available as a fallback.

The packaging workflow accepts only a successful same-repository, main-branch,
manually dispatched diagnostics run at the exact packaging commit. It verifies
the APK signature, application ID, debuggable flag, and version read from the APK,
then packages the original tested bytes with a SHA-256 manifest. It does not
publish a public release, request production signing secrets, bypass CI, or
rebuild a different APK after testing.

Debug signatures are not stable across hosted runner builds; an update may require
uninstalling an older diagnostic build, which can delete its local evidence.
Export important records first. Release signing, physical reference-instrument
validation, supported-device testing and store/public distribution remain separate gates.
