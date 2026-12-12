# Physical capture recovery — December 11, 2026

## December 12 physical exposure result

Matrix `8857407992416661208` (`matrix-2hh88yhy9whoo`), execution
`bs.da187a04386e148c`, ran exact candidate `3dcd27a` on iPhone SE 3/iOS 26.3.
After 47 seconds the test failed with `No fresh matching frames. Not enough light.
Uncover the camera and point it toward the light.` This reached the signal check
after exposure matching; it does not establish a measured PPFD or why illumination
was insufficient. Browser access has recovered. Billing remains disabled.

Automatic capture now also steps real ISO within the camera's advertised bounds
when shutter duration alone cannot reach a usable signal. Each step clears the
displayed report and requires hardware acknowledgment and a fresh matching series.
Fixed-reference mode, signal floors and exposure tolerance remain unchanged.
Higher gain can amplify noise; a relative window is not proof of optical accuracy
or permission to enable absolute PPFD without compatible calibration.

The Spark Firebase project remains on the free plan. No billing was enabled.

## Android measurement

Galaxy S24 / API 36 matrix `matrix-38tj9tbzdwxfi` (8228718661065499419), execution `bs.c7fa8805fd25746e`, completed and failed after 22 seconds. The actual website state was:

```json
{"ready":true,"ppfd":"","dli":"—","lux":"0","status":"Waiting for a fresh, stable sensor reading. No PPFD is inferred.","source":"Manual entry · no connected reading selected."}
```

This matches the earlier Pixel 8 zero-lux result. It demonstrates that a native sensor state reached the website; it does not demonstrate a positive light measurement or establish why the rack device reports zero. No injected reading or relaxed acceptance condition is justified. The website now gives an actionable zero-light message while continuing to withhold an estimate.

## iPhone capture

iPhone SE 3 / iOS 26.3 matrix `matrix-2vp5qwunjnfrs` (8898203568678569681), execution `bs.c430b728d23011c1`, failed to produce an accepted camera window within 35 seconds. The original Firebase logs showed AVFoundation camera configuration without the application's final frame-rejection reason. The separate Cloud terms were subsequently accepted with authorization and the attachment was recovered, as described below.

The camera watchdog now retains the last rejected-frame reason: exposure settling, missing per-frame exposure metadata, mismatched exposure, invalid timestamps/layout, insufficient light, or an incomplete accepted window. The UI test includes that actual status directly in its assertion error, and verifies that the front-camera setting is on before starting. This is diagnostic instrumentation, not a claim that capture or calibration has passed.

### Recovered physical action sequence

After the separately authorized Cloud terms were accepted, the saved run's app state was recovered from its syslog. It reached “Collecting matching frames” and then the generic no-matching-frames watchdog. The Xcode log records a Front camera switch tap at 4.73 seconds, but the saved switch state stayed 0 and AVFoundation configured the rear camera. The test had tapped SwiftUI's accessible row wrapper rather than actuating the nested native switch.

The physical harness now targets the nested switch, with a trailing-control coordinate fallback when no nested switch is exposed, and waits for actual state 1 before starting capture. No setting or frame is injected. This follows the public [XCTest firstMatch API](https://developer.apple.com/documentation/xcuiautomation/xcuielementtypequeryprovider/firstmatch) and the documented [SwiftUI nested-switch behavior](https://stackoverflow.com/questions/76062670/swiftui-toggle-not-being-toggled-in-ui-test/76063451). The subsequent physical run confirmed front-camera selection and identified the exposure/ISO guard failure described above.

## Required physical acceptance

An illuminated Android must produce fresh stable sensor states that automatically update estimated PPFD and DLI. An iPhone must first produce accepted real frames, then use a compatible reference calibration before absolute camera PPFD is enabled. Device-farm execution cannot establish optical accuracy without paired traceable PAR measurements. Existing guards and calibration requirements remain in place.
# Physical exposure recovery — December 11, 2026

Physical iPhone SE (3rd generation), iOS 26.3, matrix `7322220372278838311`
ran the candidate from `35d6cffb4b7aab5f98dd156377bd5a2094cc2e4e`.
The front-camera switch assertion passed; capture failed with:
`No fresh matching frames. Frame exposure or ISO does not match the locked setting.`
This is a real-device failure, not a successful PPFD measurement. The recovered
syslog identified the front camera. It did not record numeric requested and
reported exposure values, so hardware quantization remains a hypothesis.

The follow-up capture change uses the exposure-completion timestamp, converts
from the input-port clock to the session synchronization clock, and discards
older frames. In automatic mode only, up to two camera-reported settings may
be requested again from the hardware. Each correction starts a fresh series
after acknowledgment; every accepted frame must still meet the existing 2%
exposure/ISO check. Fixed-reference capture does not negotiate settings.
Invalid metadata and settings outside the active format/video bounds are rejected.
Remaining failures include requested, frame and device settings in the status.

The ISO 19/20 regression case is synthetic and is not an observed device result.
Neither this correction nor a matching relative-signal window supplies absolute
PPFD calibration. Google Cloud terms have been accepted with authorization;
diagnostic attachments are accessible and Firebase billing remains disabled.

Sources: [Apple exposure completion contract](https://developer.apple.com/documentation/avfoundation/avcapturedevice/setexposuremodecustom(duration:iso:completionhandler:))
and [session synchronization clock](https://developer.apple.com/documentation/avfoundation/avcapturesession/synchronizationclock).
