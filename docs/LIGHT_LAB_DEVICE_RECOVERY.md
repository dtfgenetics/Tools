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

## Required physical acceptance

An illuminated Android must produce fresh stable sensor states that automatically update estimated PPFD and DLI. An iPhone must first produce accepted real frames, then use a compatible reference calibration before absolute camera PPFD is enabled. Device-farm execution cannot establish optical accuracy without paired traceable PAR measurements. Existing guards and calibration requirements remain in place.
