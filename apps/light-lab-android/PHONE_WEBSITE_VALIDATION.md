# Physical phone / website validation

The companion opens the production Light Lab in a restricted WebView and supplies Android TYPE_LIGHT hardware reports through AndroidX's origin-scoped WebMessageListener. It does not infer lux from camera pixels or enter PPFD for the user. Only the main frame at https://dtfseeds.com/ppfd-chart/ may start acquisition. No bridge is exposed to other origins. Navigation, backgrounding, stop and a hardware timeout end acquisition.

Android light sensors report on change. If another Android service already monitors the sensor, Android supplies its current state with the original (possibly old) event timestamp. The website activity makes a new listener request every 500 ms and sends only that request's actual OS callback. The packet identifies a state observation and preserves the original hardware timestamp and age. It does not claim five independent physical samples or relabel the original sensor event as fresh. Each callback is bounded by a 2-second watchdog and isolated by listener identity; missing callbacks, regressing hardware timestamps, saturation, navigation and backgrounding stop acquisition. The web receiver separately rejects delayed/duplicate transport and requires stable state observations.

References: [AOSP SensorService current-state delivery](https://android.googlesource.com/platform/frameworks/native/+/60654180367230390b00f98d99c9e221e05c95e4/services/sensorservice/SensorService.cpp), [Android reporting modes](https://source.android.com/docs/core/interaction/sensors/report-modes).

## Run on a physical Android phone

1. Download the successful exact-main **Light Lab Android diagnostics** experimental artifact, verify SHA256SUMS, and install its APK on a consenting test phone. This remains a debug-signed test package, not a store release.
2. Open **Open website with phone sensor**. Open **Use your phone**, select **Phone ambient-light sensor**, select the light type, then **Start phone sensor**. No lux or PPFD entry is needed.
3. Hold the phone's front ambient sensor uncovered at canopy height. Confirm five stable current-state observations produce PPFD and DLI in the main Meter. At 12 hours, displayed DLI must equal PPFD × 0.0432 (rounding allowed).
4. Change intensity, return to steady light for at least 30 seconds, and confirm readings continue without the old two-second blanking. Cover the sensor, test saturation at a safe light level, stop, background, return, rotate and reload. Stopped/backgrounded/invalid acquisition must not preserve a connected reading as fresh.
5. Record phone model, Android/WebView versions, sensor model/range, fixture spectrum, geometry and any diffuser. Repeat at multiple intensities against a traceable quantum PAR meter at the same plane, with independent holdout readings. Report actual errors; do not claim a calibrated device profile from a spectrum choice or a successful software test.

No physical phone or reference instrument has been validated by CI. Emulator reports and fake bridge messages do not satisfy these acceptance checks. iPhone Safari does not gain native capture from this Android companion; the existing iOS companion needs installation and matching measured calibration evidence.

## Standalone on-change acceptance (separate from the website)

The standalone meter repair in Tools #547 now has its own physical instrumentation case:
`com.dtfgenetics.lightlab.PhysicalStandaloneMeterTest#physicalStandaloneStateAndLifecycle`.
It uses the actual MainActivity controls and real OS TYPE_LIGHT callbacks, never enters lux/PPFD,
never injects a sensor reading, and refuses emulators. Choose a consenting handset with stable,
nonzero, nonsaturated illumination. The test selects the neutral white LED estimate and 12-hour
schedule, checks displayed PPFD/DLI arithmetic and the accuracy warning, then samples for 12 seconds.
It requires at least eight new OS observations and evidence of an unchanged hardware timestamp
more than two seconds old. This distinguishes the repaired on-change case from a continuously
changing light field. It also checks unsupported spectrum rejection, pause clearing and a fresh
post-resume observation. Missing positive illumination or the unchanged-event condition is a
failed/inconclusive acceptance test, not a reason to weaken the gate.

Collect `light_lab_standalone_evidence` and `LightLabPhysical` log output with the exact app/test APK
hashes, source revision and physical execution URL. The evidence separately records acquisition,
steady-state and lifecycle outcomes and always reports optical accuracy unverified.
Build the app and test APKs together with the existing Android diagnostics workflow. An APK build
or a JVM pass does not run this test. Do not repeat unchanged dark-rack runs, enable billing or
bypass free device-lab quota; wait for a genuinely suitable illumination setup and authorized
physical execution. No new device execution is claimed by adding this test.
