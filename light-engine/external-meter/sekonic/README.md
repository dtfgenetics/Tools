# Sekonic reference adapter (laboratory, experimental)

Uses three exact MIT upstream files (license, measurement decoder and conversion utilities) from https://github.com/akares/skreader-py/tree/ef7c62e342c978be2c07c3a9114f671a76c6c3f3. The local namespace initializer is original. Offline decoding uses Python standard library only. Optional desktop acquisition installs the upstream driver at the pinned revision, plus libusb. No SDK binaries are bundled.

```sh
python3 light-engine/external-meter/sekonic/verify_vendor.py
python3 light-engine/external-meter/sekonic/test_capture.py
python3 light-engine/external-meter/sekonic/capture.py --frame reading.bin --model C-7000 --reference-calibration-id lab-reference
```

For actual hardware, install the optional requirements into a virtual environment; connect exactly one supported USB instrument; invoke capture.py --live-usb --model C-7000 --reference-calibration-id YOUR_RECORD. This calls the upstream driver's ambient measurement sequence (temporary remote mode and configuration, then cleanup). No fake-data option is exposed. The upstream library reports support for C-700, C-800, C-800-U and C-7000; THC has not tested any physical instrument. Check instrument configuration and remote state after any failure; upstream cleanup may not confirm remote-mode restoration. The live dependency revision is pinned but transitive dependencies are not locked. Optional live path is not executed in CI.

PPFD, lux, CCT and Duv are instrument-reported, not calculated from an unverified spectrum. Spectrum values have no confirmed radiometric unit and are forbidden from canonical photon integration. The instrument calibration ID is operator-supplied and not independently authenticated. Offline model labels are also operator supplied; the frame does not prove its origin. Only synthetic frames have been tested. No native activation, automatic calibration, device certification or deployment.
