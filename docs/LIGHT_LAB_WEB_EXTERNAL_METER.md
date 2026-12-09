# Browser external meter adapter

Implements the existing THC external meter v1 read-only BLE contract; see apps/light-lab-android/EXTERNAL_METER_PROTOCOL.md. The standard GATT connection and characteristic-read sequence is informed by GoogleChrome/samples (Apache-2.0), revision 228e6e56581105bb55cab0d9ff6212d408ccc7dd. This is original application code, not a vendored upstream file.

Requires a compatible secure browser, a user gesture and explicitly selected compatible peripheral. No automatic pairing, device writes, proprietary protocol support, or conversion between lux and photon units. Stop on view dismissal, document visibility loss, competing phone acquisition or user request. Bind only one active controller; display only the onReading value, clear immediately on null. Label all readings instrument-reported and unverified. UI wiring is a separate integration step; hardware/browser support and reference instrument accuracy require physical verification.

Run node scripts/test-web-external-meter.mjs. Simulated GATT tests exercise packet limits, basis, sequence, read timing, expiry and cancellation; they do not establish physical accuracy.
