import XCTest

/// Drive the real app and its system permission prompt; never insert frames/readings.
@MainActor final class PhysicalCameraUITests: XCTestCase {
    func testActualFrontCameraThroughUserControls() { capture(frontCamera: true) }
    func testActualBackCameraThroughUserControls() { capture(frontCamera: false) }
    func testActualFixedSynchronizedRearCamera() { capture(frontCamera:false,freeze:true) }

    private func capture(frontCamera: Bool,freeze:Bool=false) {
        #if targetEnvironment(simulator)
        XCTFail("This optical acquisition test requires a physical iPhone.")
        return
        #else
        continueAfterFailure = false
        let app = XCUIApplication()
        app.launch()
        app.tabBars.buttons["More"].tap()
        let front = app.switches["Front camera"]
        XCTAssertTrue(front.waitForExistence(timeout: 5))
        // SwiftUI may expose the entire Form row as a switch wrapper. Its
        // center tap hits the label, not the nested native switch (observed
        // in the physical run). Operate the actual switch and verify state.
        let nested = front.switches.firstMatch
        let control = nested.exists ? nested : front
        let expected = frontCamera ? "1" : "0"
        if String(describing: control.value ?? "") != expected {
            XCTAssertTrue(control.isHittable, "Front camera control is not ready for interaction.")
            if nested.exists { control.tap() }
            else { front.coordinate(withNormalizedOffset: CGVector(dx: 0.92, dy: 0.5)).tap() }
        }
        let selected = XCTNSPredicateExpectation(predicate: NSPredicate { _, _ in
            String(describing: control.value ?? "") == expected
        }, object: nil)
        XCTAssertEqual(XCTWaiter.wait(for: [selected], timeout: 5), .completed,
                       "Requested camera was not selected. Actual switch: \(front.debugDescription)")
        app.tabBars.buttons["Meter"].tap()
        let start = app.buttons["Start measurement"]
        XCTAssertTrue(start.waitForExistence(timeout: 15))
        start.tap()
        // Handle only the app's camera consent alert, without granting unrelated access.
        let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")
        let alert = springboard.alerts.firstMatch
        if alert.waitForExistence(timeout: 8) {
            let text = alert.staticTexts.allElementsBoundByIndex.map(\.label).joined(separator: " ").lowercased()
            XCTAssertTrue(text.contains("camera"), "Unexpected system alert: \(text)")
            let allow = alert.buttons["Allow"]
            let ok = alert.buttons["OK"]
            if allow.exists { allow.tap() }
            else if ok.exists { ok.tap() }
            else { XCTFail("Camera permission alert has no recognized allow action."); return }
        }
        let signal = app.staticTexts["Relative signal"]
        XCTAssertTrue(signal.waitForExistence(timeout: 5))
        let acquired = XCTNSPredicateExpectation(predicate: NSPredicate { _, _ in
            guard let value = signal.value as? String else { return false }
            return !value.isEmpty && value != "Unavailable"
        }, object: nil)
        var outcome = XCTWaiter.wait(for: [acquired], timeout: 35)
        if freeze && outcome == .completed {
            app.tabBars.buttons["More"].tap()
            let freezeButton=app.buttons["freezeObservedExposure"]
            XCTAssertTrue(freezeButton.waitForExistence(timeout:5))
            for _ in 0..<4 where !freezeButton.isHittable { app.scrollViews.firstMatch.swipeUp() }
            XCTAssertTrue(freezeButton.isEnabled,"No accepted synchronized window was available to freeze.")
            freezeButton.tap()
            app.tabBars.buttons["Meter"].tap()
            XCTAssertTrue(app.staticTexts["diagnosticExposureMode"].waitForExistence(timeout:5))
            XCTAssertTrue(start.waitForExistence(timeout:5))
            XCTAssertEqual(signal.value as? String,"Unavailable","Freezing must invalidate the prior window.")
            start.tap()
            let fixed=XCTNSPredicateExpectation(predicate:NSPredicate { _,_ in
                guard let value=signal.value as? String else { return false }
                return !value.isEmpty && value != "Unavailable"
            },object:nil)
            outcome=XCTWaiter.wait(for:[fixed],timeout:35)
        }
        if outcome != .completed {
            let failure = XCTAttachment(string: app.debugDescription)
            failure.name = "actual-camera-ui-at-failure"; failure.lifetime = .keepAlways; add(failure)
        }
        let status = app.staticTexts["cameraCaptureStatus"].label
        // Preserve real numeric evidence even when no complete window is accepted.
        var auditSummary = "Unavailable: capture diagnostics control was not found."
        let disclosure = app.buttons["captureDiagnosticsToggle"]
        if freeze { XCTAssertTrue(disclosure.exists,"Fixed capture requires readable synchronized evidence.") }
        if disclosure.exists {
            auditSummary = "Unavailable: capture diagnostics could not be read."
            for _ in 0..<2 where !disclosure.isHittable { app.scrollViews.firstMatch.swipeUp() }
            if disclosure.isHittable { disclosure.tap() }
            let audit = app.staticTexts["cameraCaptureEvidence"]
            if audit.waitForExistence(timeout: 3) {
                auditSummary = String(audit.label.prefix(12_000))
                let attachment = XCTAttachment(string: auditSummary)
                attachment.name = frontCamera ? "actual-front-camera-audit" : "actual-back-camera-audit"
                attachment.lifetime = .keepAlways; add(attachment)
            }
            if freeze {
                let validation=app.staticTexts["cameraReferenceEvidenceStatus"]
                XCTAssertTrue(validation.waitForExistence(timeout:3))
                XCTAssertEqual(validation.label,"Synchronized capture evidence complete")
                print("LIGHT_LAB_FIXED_CAPTURE_EVIDENCE \(validation.label). Actual camera controls only; no PPFD reference, calibration or injected frames.")
            }
            if disclosure.isHittable { disclosure.tap() }
        }
        // Cloud test consoles expose assertion messages even when downloading
        // the xcresult attachment is unavailable. This is the same bounded,
        // numeric-only audit, not a substitute measurement or an accepted frame.
        print("LIGHT_LAB_CAPTURE_AUDIT \(auditSummary)")
        XCTAssertEqual(outcome, .completed, "No accepted actual camera window. Actual camera status: \(status). Capture audit: \(auditSummary)")
        let evidence = XCTAttachment(string: "Actual UI camera acquisition. Relative signal: \(signal.value ?? "unavailable"). No injected frames. Absolute PPFD accuracy and calibrated website transfer unverified.")
        evidence.lifetime = .keepAlways; add(evidence)
        let screen = XCTAttachment(screenshot: app.screenshot())
        screen.lifetime = .keepAlways; add(screen)
        if !app.buttons["Stop"].isHittable { app.scrollViews.firstMatch.swipeDown() }
        app.buttons["Stop"].tap()
        XCTAssertTrue(start.waitForExistence(timeout: 5))
        XCTAssertEqual(signal.value as? String, "Unavailable", "Stop must clear the connected signal.")
        #endif
    }
}
