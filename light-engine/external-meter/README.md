# THC external-meter reference encoder

Portable C99 implementation of the documented THC BLE v1 packet, for future compatible instruments. No sensor driver, GATT server, calibration coefficients, sample generator or proprietary vendor protocol is included.

Initialize one basis for the connection. Call thc_meter_sample only when a real sensor measurement arrives, using integer thousandths and the same monotonic millisecond clock used by thc_meter_read. Serialize access from the sensor and BLE tasks. Expose the resulting 16 bytes through the existing READ characteristic a1892c20-5f10-4c12-ae9d-8e24c4200011 under service a1892c20-5f10-4c12-ae9d-8e24c4200010. Reconnect before resetting the sequence counter; the reference encoder rejects counter wrap. Invalid readings, saturation, missing samples, non-increasing timestamps and stale/future sample ages do not emit valid values.

Build the host conformance test:
```sh
cc -std=c99 -Wall -Wextra -Werror -pedantic thc_meter.c test_thc_meter.c -o /tmp/thc-meter-test
/tmp/thc-meter-test
```

The test checks the exact documented 800.000 PPFD packet bytes as well as age, basis, sequence, limits and fault behavior. This provides an implementation foundation, not a validated BLE instrument. A real sensor and physical interoperability test are still required. See apps/light-lab-android/EXTERNAL_METER_PROTOCOL.md for the complete transport contract.
