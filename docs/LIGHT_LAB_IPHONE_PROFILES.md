# iPhone synchronized capture and reusable profiles

The native reference laboratory and connected website support a separate
synchronized-device-lock calibration contract. This implements plumbing, not
an absolute calibration. No usable phone coefficient or measured reference
dataset is bundled. Android's spectrum-estimate path is unchanged.

## Capture and reference evidence

- Capture schema: `thc-light-ios-locked-bgra-series@1`, with
  `exposureBasis: synchronized-device-lock@1` and processing version
  `ios-bgra-linear-luma@1`.
- Ten stable frames retain synchronized device exposure and ISO, the requested
  controls, the exposure application timestamp and the original rounded EXIF
  values. The exposure application acknowledgment precedes all accepted frames.
- Calibration holds exposure and ISO fixed using the synchronized capture
  path. It does not use automatic shutter/ISO adjustment or assume that gain
  normalization establishes cross-ISO accuracy. Uncalibrated relative mode
  retains automatic adjustment.
- New captures include a local installation UUID, capture-session UUID and
  window completion wall time. No image, location or device serial is stored.
- Corpus schema: `thc-light-ios-calibration-corpus@2`. All observations must
  have the same phone installation, hardware, OS/build, camera, dimensions,
  processing and actual fixed exposure/ISO. Setup labels preserve diffuser,
  spectrum, reference instrument and calibration record.
- At least three monotonic fit points and five independent holdouts spanning
  at least three intensities remain required. Numerical screens are provisional
  10% MAPE and 15% P95, not instrument certification. V2 estimation is restricted
  to the independently exercised holdout range as well as the fitted range.
- Wall-clock window order supports later capture sessions after app restart
  or device reboot. Monotonic timestamps remain strictly increasing within
  windows and when a capture session is reused. Clock rollback/overlap rejects
  a reading instead of rewriting its time.

Legacy frame-EXIF calibration remains isolated. A locked capture cannot enter
a legacy corpus; changing the schema string does not supply missing evidence.
Old locked diagnostic exports lacking the new identity/timing/evidence fields
cannot become calibration observations.

## Saved phone profiles

`thc-light-ios-phone-profile@1` contains the original screened V2 corpus and a
SHA-256 content checksum. Loading rebuilds the evidence and verifies the
checksum; a claimed score is never accepted. The checksum detects altered
content, not authenticity or instrument accuracy.

More → Saved phone profiles supports save, selection, export, import and
deletion. The last selected compatible profile is restored on launch, with a
fresh setup confirmation before acquisition. Files and installation identity
are local and excluded from backup. Import checks file size and exact phone
installation/hardware/OS; a copied profile is not a default for another phone.
Missing, changed, corrupt or ambiguous profiles cannot automatically produce
PPFD. A model-wide catalog requires separate between-unit validation.

The original evidence archive remains review-only. Saving a new reusable
profile requires a screened synchronized corpus; legacy archives are not
silently promoted.

## Connected website

`thc-native-camera-reading@2` sends the original V2 corpus and capture to the
owned HTTPS Light Lab. Swift and browser code independently replay the fit.
The packet uses the window's original completion time and expires after 1.5
seconds; delayed delivery cannot re-stamp an old window. The website retains
its explicit snapshot terminology and calculates stable-light DLI from PPFD
and selected lighting hours. Backgrounding, invalidation or failed transport
clears the connected camera snapshot; later manual readings are preserved.

The native view queues the newest packet while the website loads and coalesces
updates during delivery. Only the owned `/ppfd-chart/` destination is allowed.

## Verification limits

The shared `Tests/THCSignalTests/Fixtures/locked-profile.json` is deliberately
synthetic and used by Swift tests and `scripts/test-ios-locked-profile.mjs`.
It exercises consistent PPFD/DLI replay, rounded-EXIF separation, reboot
chronology, corrupt profiles, wrong setups, range rejection and website event
delivery/clearing. The existing connected-reading Chrome suite also exercises
V2 packet transfer through the actual page, calculated DLI and pause clearing
with synthetic data. It is not a production calibration or physical accuracy
result. Existing acquisition-only iPhone results do not validate this new
fixed-setting calibration path or calibrated website delivery.

Before enabling a real phone profile, obtain matching physical reference
observations and independent holdouts, test actual native-to-website delivery
and lifecycle behavior, and report supported setup/range and observed errors.
Use existing free tools and quota only; no paid resources or equipment loan is
required by this implementation, and none was arranged.

The free Intel macOS app-build job uses the maintainer's MIT XcodeGen 2.49.1
universal artifact rather than an unbounded Homebrew source installation.
The archive's pinned SHA-256 is checked before extraction/execution; its
manifest lists both x86_64 and arm64. The native app and device-test compilation
gates remain intact, and native artifact uploads remain disabled by default.
Upstream: https://github.com/yonaskolb/XcodeGen/releases/tag/2.49.1 .
