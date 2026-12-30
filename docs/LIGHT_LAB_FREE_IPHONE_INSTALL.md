# Free iPhone personal testing

Light Lab's iPhone app is an experimental development build. It has no bundled
absolute calibration and does not yet provide verified iPhone PPFD. A camera
window is not a reference measurement. Never use its relative signal as PPFD.

## Available routes

Apple permits personal device development through a free Apple account in
Xcode. Its personal provisioning expires after seven days and must be renewed.
Public App Store/TestFlight distribution requires program membership. A fee
waiver requires an eligible nonprofit, accredited educational institution or
government entity; offering a free app alone does not establish eligibility.

Primary references:

- https://developer.apple.com/help/account/basics/about-your-developer-account/
- https://developer.apple.com/help/account/membership/fee-waivers/

For personal installation, AltStore Classic and SideStore document using the
phone owner's Apple account to provision apps. These are third-party tools,
not an App Store release. Their free-account installations also expire after
seven days and have app-count limits. The owner performs their own setup and
authentication; do not give credentials to Light Lab or share certificates.

- Windows/AltServer: https://faq.altstore.io/altstore-classic/how-to-install-altstore-windows
- Refresh and limits: https://faq.altstore.io/altstore-classic/your-altstore
- SideStore: https://docs.sidestore.io/docs/faq

This document does not claim an ordinary public iPhone distribution channel or
waive Apple's requirements. No fee waiver, membership or signing identity has
been obtained by the project. Review the providers' current requirements before
using them; the source/Xcode personal-development route remains available.

## Download verification and personal build

A development prerelease may contain:

- `thc-light-lab-ios-<source>-personal-development.ipa`: an arm64 device app
  requiring the phone owner's signing/provisioning; an integrity signature is
  not an Apple distribution certificate.
- `manifest.json` and `SHA256SUMS`: source revision and exact file hashes.
- `light-lab-ios-fixed-capture.zip`: the separate XCTest candidate. This is for
  the existing device lab, not an app to install through AltStore.

Download from the project's own `dtfgenetics/Tools` GitHub release, verify its
source revision, compare the SHA-256 against the manifest, then use the owner's
chosen personal development method. No paid trial, shared certificate service
or jailbreak is needed by this project. The prerelease is not a calibration.

Alternatively, check out the exact reviewed source on a Mac with Xcode and
XcodeGen, generate `apps/light-lab-ios/project.yml`, select the owner's Personal
Team in Xcode, and build the app to the owner's connected phone. The GitHub
workflow builds device binaries for the project without an Apple account;
that build does not provision a personal device.

## Actual acquisition check

1. Open Meter and start a rear-camera diagnostic capture; allow camera access.
2. Wait for a stable relative window. If the scene is too dark or clipped, no
   valid window is produced.
3. In More, choose **Use latest camera settings**. This freezes controls read
   from the actual accepted capture; it does not create calibration values.
4. Return to Meter and start again. The mode is **Synchronized fixed capture**.
5. Capture diagnostics must report complete synchronized evidence. Stop must
   clear the visible signal.

The new cloud test performs this same sequence without injected frames or
entered reference readings. It tests the acquisition path needed by reference
calibration. PPFD accuracy still needs compatible paired optical reference
measurements and independent holdouts before a reusable profile can be enabled.
