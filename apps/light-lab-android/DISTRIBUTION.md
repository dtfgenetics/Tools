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

## Owner-signed experimental installation (no paid service)

Use the official [Android command-line build instructions](https://developer.android.com/build/building-cmdline)
and [apksigner](https://developer.android.com/tools/apksigner). The owner retains one long-lived
private key in a secure backed-up keystore outside the repository. Do not create a replacement
key for an existing signed installation, upload a private key, share passwords in chat, or use
a CI fixture key. The diagnostic application ID is deliberately unchanged.

At a reviewed, qualified source revision, from the Android application directory, use JDK 17,
Gradle 8.9 and Android SDK build-tools 34.0.0. Keep the output directory outside tracked source.
For first use only, create an owner-controlled release keystore with Android Studio or
the JDK keytool, following the official instructions. Export its public certificate in DER format
and independently retain its SHA-256 fingerprint. For later versions use that same known key.

```sh
gradle --no-daemon :app:assembleRelease
TOOLS="$ANDROID_HOME/build-tools/34.0.0"
# Use a fresh output directory; substitute the actual unsigned APK path and owner key alias.
"$TOOLS/zipalign" -f 4 app/build/outputs/apk/release/app-release-unsigned.apk /secure/output/aligned.apk
"$TOOLS/apksigner" sign --ks /secure/owner-keystore.p12 --ks-key-alias OWNER_ALIAS --out /secure/output/light-lab.apk /secure/output/aligned.apk
python3 scripts/verify-owner-release.py /secure/output/light-lab.apk --build-tools "$TOOLS" --revision "$(git rev-parse HEAD)" --certificate-sha256 OWNER_PINNED_CERT_SHA256
```

Enter passwords through the signing tool prompt, not command history or committed files.
The verifier checks alignment, APK signature, modern signature scheme, exact application ID,
non-debuggable status, version, pinned single-signer certificate and SHA-256 of the final APK.
The source SHA is an operator claim, not cryptographic build provenance; preserve actual build logs.
Use Python 3.11+. The initial change from a debug key to an owner key may require uninstalling
the debug app; export existing evidence first. For updates, retain the owner key and increment
versionCode as appropriate. Do not publicly distribute until actual signed-device installation,
update and measurement acceptance are verified. This does not certify PPFD accuracy.

CI builds an unsigned release variant and exercises the verifier against a disposable signing
fixture. It never uploads the fixture keystore or APK and never claims the fixture is an owner-signed
release. No signing secrets or account changes are required to run this regression.

## Prebuilt unsigned owner handoff

The Android diagnostics workflow also packages the **aligned, unsigned release APK** on successful
canonical-main builds. Look for `thc-light-lab-unsigned-owner-<full SHA>` in the corresponding
GitHub Actions run. Do not install it directly. No owner secret is available to the workflow.

Only the original unsigned aligned bytes are preserved, not the temporary CI-signed fixture.
The packaging gate rejects a debuggable package, wrong identity, and unexpected signing records;
the workflow signs a separate copy with a disposable test certificate and verifies that the
original aligned bytes did not change. Download only from a successful run of the exact main
revision you intend to qualify, and check the included manifest and SHA256SUMS.

From the extracted artifact, after confirming its provenance:

```sh
sha256sum --check SHA256SUMS
# Inspect manifest.json and confirm the full commit, application ID and version.
TOOLS="$ANDROID_HOME/build-tools/34.0.0"
"$TOOLS/zipalign" -c 4 thc-light-lab-unsigned-SHORT_SHA.apk
"$TOOLS/apksigner" sign --ks /secure/owner-keystore.p12 --ks-key-alias OWNER_ALIAS --out /secure/output/light-lab.apk thc-light-lab-unsigned-SHORT_SHA.apk
python3 /path/to/Tools/apps/light-lab-android/scripts/verify-owner-release.py /secure/output/light-lab.apk --build-tools "$TOOLS" --revision FULL_SHA --certificate-sha256 OWNER_PINNED_CERT_SHA256
```

The owner no longer needs to rebuild the application to sign these exact qualified candidate
bytes. Retain the trusted certificate and signed APK hash. Actual installation, in-place updates,
physical measurements and public distribution remain independent acceptance gates.
