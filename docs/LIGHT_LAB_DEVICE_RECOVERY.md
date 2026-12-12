# Physical capture recovery — December 11, 2026

The Spark Firebase project remains on the free plan. No billing was enabled.

## Android measurement

Galaxy S24 / API 36 matrix `matrix-38tj9tbzdwxfi` (8228718661065499419), execution `bs.c7fa8805fd25746e`, completed and failed after 22 seconds. The actual website state was:

```json
{"ready":true,"ppfd":"","dli":"—","lux":"0","status":"Waiting for a fresh, stable sensor reading. No PPFD is inferred.","source":"Manual entry · no connected reading selected."}
```

This matches the earlier Pixel 8 zero-lux result. It demonstrates that a native sensor state reached the website; it does not demonstrate a positive light measurement or establish why the rack device reports zero. No injected reading or relaxed acceptance condition is justified. The website now gives an actionable zero-light message while continuing to withhold an estimate.

## iPhone capture

iPhone SE 3 / iOS 26.3 matrix `matrix-2vp5qwunjnfrs` (8898203568678569681), execution `bs.c430b728d23011c1`, failed to produce an accepted camera window within 35 seconds. Firebase logs show AVFoundation camera configuration, but do not identify the application's final frame-rejection reason. Cloud Storage currently requests a separate Google Cloud terms agreement before exposing the failure attachment.

The camera watchdog now retains the last rejected-frame reason: exposure settling, missing per-frame exposure metadata, mismatched exposure, invalid timestamps/layout, insufficient light, or an incomplete accepted window. The UI test includes that actual status directly in its assertion error, and verifies that the front-camera setting is on before starting. This is diagnostic instrumentation, not a claim that capture or calibration has passed.

### Recovered physical action sequence

After the separately authorized Cloud terms were accepted, the saved run's app state was recovered from its syslog. It reached “Collecting matching frames” and then the generic no-matching-frames watchdog. The Xcode log records a Front camera switch tap at 4.73 seconds, but the saved switch state stayed 0 and AVFoundation configured the rear camera. The test had tapped SwiftUI's accessible row wrapper rather than actuating the nested native switch.

The physical harness now targets the nested switch, with a trailing-control coordinate fallback when no nested switch is exposed, and waits for actual state 1 before starting capture. No setting or frame is injected. This follows the public [XCTest firstMatch API](https://developer.apple.com/documentation/xcuiautomation/xcuielementtypequeryprovider/firstmatch) and the documented [SwiftUI nested-switch behavior](https://stackoverflow.com/questions/76062670/swiftui-toggle-not-being-toggled-in-ui-test/76063451). The per-frame diagnostic build still needs a physical execution after camera selection succeeds; the older generic watchdog alone does not identify the rejected frame guard.

## Required physical acceptance

An illuminated Android must produce fresh stable sensor states that automatically update estimated PPFD and DLI. An iPhone must first produce accepted real frames, then use a compatible reference calibration before absolute camera PPFD is enabled. Device-farm execution cannot establish optical accuracy without paired traceable PAR measurements. Existing guards and calibration requirements remain in place.
