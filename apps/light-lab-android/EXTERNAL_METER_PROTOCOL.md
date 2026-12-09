# THC external light meter BLE protocol v1 (experimental)

This is a NEW open interoperability contract for future compatible firmware, not a discovered commercial instrument protocol. No supported physical meter has been validated. Android 12+ only for this adapter; no location permission. Discovery filters the advertised service UUID a1892c20-5f10-4c12-ae9d-8e24c4200010. Explicit device selection is required; advertisement and name do not authenticate a device. Reading characteristic a1892c20-5f10-4c12-ae9d-8e24c4200011 must expose GATT READ, NOTIFY, or INDICATE. No measurement writes, automatic pairing, connection persistence or network permissions. One outstanding read; polling every second; close on timeout, disconnect, app pause or camera capture.

On Android and browsers with Web Bluetooth, Light Lab prefers GATT READ when available and accepts GATT NOTIFY or INDICATE on push-only instruments. A notification or indication carries the same complete 16-byte packet. The peripheral should send a packet per new sample, recalculate its age immediately before sending. Android enables push updates through the Client Characteristic Configuration descriptor and disconnects when the app pauses. Both clients expire displayed samples.

Exactly 16 bytes, unsigned little-endian:
- byte 0: version 1
- byte 1: measurement basis (1 PPFD 400–700 nm, 2 ePPFD 400–750 nm, 3 lux)
- byte 2: status flags; exactly 1 means device reports valid reading; all other values rejected
- byte 3: reserved, zero
- bytes 4–7: strictly increasing sample sequence, reset/reconnect before wrap
- bytes 8–11: value in thousandths of µmol/m²/s or lx
- bytes 12–15: sample age in ms at time of GATT read or send (max 1500 ms)

Photon readings capped at 20000 and lux at 200000 as sanity limits, not guaranteed instrument range. A peripheral must return fresh actual measurements, increment sequence on new samples only, report invalid status during saturation/fault and calculate age from its own monotonic clock. No inference from lux, no combining external values into phone calibration or daily dose. The packet lacks authenticated identity, traceable calibration evidence and independently verified timing; values remain instrument-reported only. Future vendor adapters must use documented protocol, license-compatible code and physical verification.

Synthetic test example: 01 01 01 00 01 00 00 00 00 35 0c 00 64 00 00 00 (800.000 PPFD, sequence 1, age 100 ms). The JVM decoder tests check boundaries, flags, basis, sequence and stale packets. Android GATT lifecycle and interoperability require physical-device testing.
