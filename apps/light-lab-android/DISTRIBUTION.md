# Android experimental testing package

The diagnostic APK is not a certified light meter or production-signed application.
No paid features or account are needed to run the app.

1. On current main, manually run the existing **Light Lab Android diagnostics** workflow.
2. After it completes successfully, run **Light Lab Android diagnostic distribution** on the same main commit with the successful run ID.
3. Download the resulting Actions artifact, unzip it, and check SHA256SUMS before installing on a test device.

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
