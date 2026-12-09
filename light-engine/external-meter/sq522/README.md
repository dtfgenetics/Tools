# SQ-522 reference observations

This read-only bench utility collects the Apogee SQ-522's calibrated-output PPFD over an already configured serial connection. It uses function 3 and the documented zero-based, big-endian float registers. Device status must report ready before and after the PPFD read. The utility emits one JSON record only when the transactions finish within one second and the value is within the chosen 0–4000 µmol/m²/s study band. That band follows the upper limit used in the vendor's repeatability and non-linearity specifications.

Use a virtual environment with Python 3.11 or newer. The following uses the factory 19200 baud, 8E1 settings and address 1. Pass `--address` for a meter configured with a different address.

```sh
python -m pip install -r requirements.txt
python capture.py COM4 --reference-id bench-meter-01 --calibration-id cert-2026-07 >> references.jsonl
python -m unittest -v test_capture
```

Record the actual meter and calibration identifiers. The UTC start and monotonic duration bound the host read, while the sensor's acquisition timestamp remains unknown. Pair observations with camera captures using a stable illumination interval and the experiment's timing criteria. Records are bench evidence and require review before use in a calibration corpus. The utility never writes sensor registers or publishes metered data to the live app.

Protocol and operating details are in the [Apogee SQ-522 manual](https://www.apogeeinstruments.com/content/SQ-522-manual.pdf). [MinimalModbus](https://github.com/pyhys/minimalmodbus) and [pySerial](https://github.com/pyserial/pyserial) are installed dependencies. Only mocked transactions have been tested here.
