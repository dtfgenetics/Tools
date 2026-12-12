import XCTest
@testable import THCSignal

final class AutomaticShutterTests: XCTestCase {
    func testSupportedSlowCaptureDoesNotStopAtCurrentThirtyFPS() throws {
        let maximum = try XCTUnwrap(AutomaticShutter.captureMaximum(formatMaximum: 0.5, slowestFrameDuration: 0.5))
        XCTAssertEqual(maximum, 0.25)
        let control = try XCTUnwrap(AutomaticShutter(minimum: 0.000013, maximum: maximum))
        XCTAssertEqual(control.decide(seconds: 1.0 / 30, luma: 0.001, clipped: false), .adjust(2.0 / 30))
        XCTAssertEqual(control.decide(seconds: 0.25, luma: 0.001, clipped: false), .tooDark)
        XCTAssertEqual(AutomaticShutter.captureMaximum(formatMaximum: 0.12, slowestFrameDuration: 0.5), 0.12)
        XCTAssertEqual(AutomaticShutter.captureMaximum(formatMaximum: 0.5, slowestFrameDuration: 0.1), 0.1)
        XCTAssertNil(AutomaticShutter.captureMaximum(formatMaximum: .nan, slowestFrameDuration: 0.5))
        XCTAssertNil(AutomaticShutter.captureMaximum(formatMaximum: 0.5, slowestFrameDuration: 0))
    }
    func testSensitivityStepsStopAtHardwareBounds() {
        // Synthetic acquisition contract; no claim about observed light or accuracy.
        XCTAssertEqual(AutomaticShutter.nextISO(current: 20, minimum: 19, maximum: 1824, increase: true), 40)
        XCTAssertEqual(AutomaticShutter.nextISO(current: 1024, minimum: 19, maximum: 1824, increase: true), 1824)
        XCTAssertNil(AutomaticShutter.nextISO(current: 1824, minimum: 19, maximum: 1824, increase: true))
        XCTAssertEqual(AutomaticShutter.nextISO(current: 20, minimum: 19, maximum: 1824, increase: false), 19)
        XCTAssertNil(AutomaticShutter.nextISO(current: 19, minimum: 19, maximum: 1824, increase: false))
        XCTAssertNil(AutomaticShutter.nextISO(current: .nan, minimum: 19, maximum: 1824, increase: true))
        XCTAssertNil(AutomaticShutter.nextISO(current: 20, minimum: 19, maximum: .infinity, increase: true))
        XCTAssertNil(AutomaticShutter.nextISO(current: 18, minimum: 19, maximum: 1824, increase: true))
        XCTAssertNil(AutomaticShutter.nextISO(current: 20, minimum: 30, maximum: 19, increase: true))
    }
    func testBoundsAndDecisions() throws {
        XCTAssertNil(AutomaticShutter(minimum: 0, maximum: 0.1))
        XCTAssertNil(AutomaticShutter(minimum: 0.1, maximum: 0.01))
        XCTAssertNil(AutomaticShutter(minimum: 0.001, maximum: 0.3))
        XCTAssertNil(AutomaticShutter(minimum: .nan, maximum: 0.1))
        let control = try XCTUnwrap(AutomaticShutter(minimum: 0.001, maximum: 0.032))
        XCTAssertEqual(control.decide(seconds: 0.008, luma: 0.1, clipped: false), .stay)
        XCTAssertEqual(control.decide(seconds: 0.008, luma: 0.01, clipped: false), .adjust(0.016))
        XCTAssertEqual(control.decide(seconds: 0.008, luma: 0.1, clipped: true), .adjust(0.004))
        XCTAssertEqual(control.decide(seconds: 0.002, luma: 0.9, clipped: false), .adjust(0.001))
        XCTAssertEqual(control.decide(seconds: 0.001, luma: 0.9, clipped: false), .tooBright)
        XCTAssertEqual(control.decide(seconds: 0.032, luma: 0, clipped: false), .tooDark)
        XCTAssertEqual(control.decide(seconds: 0.1, luma: 0.1, clipped: false), .invalid)
        XCTAssertEqual(control.decide(seconds: 0.008, luma: .nan, clipped: false), .invalid)
        XCTAssertEqual(control.decide(seconds: 0.008, luma: 1.1, clipped: false), .invalid)
    }
}
