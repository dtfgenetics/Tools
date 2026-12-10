# Physical phone / website validation

The companion opens the production Light Lab in a restricted WebView and supplies Android TYPE_LIGHT hardware reports through AndroidX's origin-scoped WebMessageListener. It does not infer lux from camera pixels or enter PPFD for the user. Only the main frame at https://dtfseeds.com/ppfd-chart/ may start acquisition. No bridge is exposed to other origins. Navigation, backgrounding, stop and a hardware timeout end acquisition.

Android light sensors report on change. The website activity reactivates acquisition after each accepted report to obtain an initial hardware event under steady light. Reports predating that request are rejected; a timer never labels cached lux as a new measurement. Devices that do not supply fresh reports fail closed and require investigation on that device.

## Run on a physical Android phone

1. Download the successful exact-main **Light Lab Android diagnostics** experimental artifact, verify SHA256SUMS, and install its APK on a consenting test phone. This remains a debug-signed test package, not a store release.
2. Open **Open website with phone sensor**. Open **Use your phone**, select **Phone ambient-light sensor**, select the light type, then **Start phone sensor**. No lux or PPFD entry is needed.
3. Hold the phone's front ambient sensor uncovered at canopy height. Confirm five fresh stable reports produce PPFD and DLI in the main Meter. At 12 hours, displayed DLI must equal PPFD × 0.0432 (rounding allowed).
4. Change intensity, return to steady light for at least 30 seconds, and confirm readings continue without the old two-second blanking. Cover the sensor, test saturation at a safe light level, stop, background, return, rotate and reload. Stopped/backgrounded/invalid acquisition must not preserve a connected reading as fresh.
5. Record phone model, Android/WebView versions, sensor model/range, fixture spectrum, geometry and any diffuser. Repeat at multiple intensities against a traceable quantum PAR meter at the same plane, with independent holdout readings. Report actual errors; do not claim a calibrated device profile from a spectrum choice or a successful software test.

No physical phone or reference instrument has been validated by CI. Emulator reports and fake bridge messages do not satisfy these acceptance checks. iPhone Safari does not gain native capture from this Android companion; the existing iOS companion needs installation and matching measured calibration evidence.
