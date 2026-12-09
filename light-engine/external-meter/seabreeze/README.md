# Ocean Optics / SeaBreeze laboratory acquisition

Uses the MIT-licensed upstream library pinned to 3de4fdd6bbb533a701309c746c94cac2ffc05be0. Original license retained; no upstream implementation files copied. Optional isolated desktop environment: install requirements-live.txt (build requirements and transitive dependencies are not locked; installation and libusb/udev may require platform-specific setup). The upstream pyseabreeze backend uses USB. Run:

```sh
python light-engine/external-meter/seabreeze/test_capture.py
python light-engine/external-meter/seabreeze/capture.py --live-usb --model USB2000 --integration-us 20000 --frames 5 --reference-setup-id LAB-SETUP > evidence.json
```

Connect exactly one supported instrument, select the exact reported model, manually cover the optical input and then expose it to the reference light without changing integration or geometry. One throwaway read at each transition; 3–10 retained scans per condition. Both medians and original samples retained, negative differences not clipped. Rejects near-reported-maximum readings as a conservative proxy, NOT a verified saturation threshold. Does not apply device electrical dark or nonlinearity corrections. Wavelengths must be increasing, unchanged and within a broad 100–2500 nm gate. No actual serial exported, no automatic calibration, no sensor identification beyond selected model and operator setup ID, no claim of timing synchronization. The driver returns arbitrary units, not W/m²/nm. No PPFD/ePPFD or phone profile can be computed from this output. Physical calibration, spectral irradiance responsivity, optical bandwidth and actual device tests remain necessary. Live acquisition is not tested in CI; upstream dependencies may require platform-specific build support. Fake-instrument tests cover acquisition contract and resource cleanup.
