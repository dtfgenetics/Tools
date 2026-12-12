import XCTest

/// Drive the real app and its system permission prompt; never insert frames/readings.
@MainActor final class PhysicalCameraUITests: XCTestCase {
    func testActualCameraThroughUserControls() {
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
        if front.value as? String != "1" { front.tap() }
        XCTAssertEqual(front.value as? String, "1", "Physical front-camera run requires the visible setting to be on.")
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
        let outcome = XCTWaiter.wait(for: [acquired], timeout: 35)
        if outcome != .completed {
            let failure = XCTAttachment(string: app.debugDescription)
            failure.name = "actual-camera-ui-at-failure"; failure.lifetime = .keepAlways; add(failure)
        }
        let status = app.staticTexts["cameraCaptureStatus"].label
        XCTAssertEqual(outcome, .completed, "No accepted actual camera window. Actual camera status: \(status)")
        let evidence = XCTAttachment(string: "Actual UI camera acquisition. Relative signal: \(signal.value ?? "unavailable"). No injected frames. Absolute PPFD accuracy and calibrated website transfer unverified.")
        evidence.lifetime = .keepAlways; add(evidence)
        let screen = XCTAttachment(screenshot: app.screenshot())
        screen.lifetime = .keepAlways; add(screen)
        app.buttons["Stop"].tap()
        XCTAssertTrue(start.waitForExistence(timeout: 5))
        XCTAssertEqual(signal.value as? String, "Unavailable", "Stop must clear the connected signal.")
        #endif
    }
}
