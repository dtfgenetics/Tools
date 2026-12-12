import XCTest
@testable import THCSignal

final class AutomaticShutterTests: XCTestCase {
    func testObservedRoundedDurationRequiresAnotherHardwareLock() throws {
        // Physical matrix 8754353382995558048: acquisition evidence, not calibration.
        let control = try XCTUnwrap(AutomaticShutter(minimum: 0.000013, maximum: 0.25))
        let requested = Exposure(seconds: 0.08, iso: 19)
        let locked = Exposure(seconds: 0.076912, iso: 19)
        let frame = Exposure(seconds: 1.0 / 13, iso: 20)
        XCTAssertNil(LockedFrameExposure.resolve(requested: requested, locked: locked,
            frame: frame, timestamp: 11, appliedAt: 10, custom: true))
        let retry = try XCTUnwrap(control.retryLockedDuration(requested: requested, locked: locked,
            frame: frame, timestamp: 11, appliedAt: 10, custom: true, attempt: 0))
        XCTAssertEqual(retry.seconds, 0.076912)
        XCTAssertEqual(retry.iso, 19)
        // A retry is only a request; an older frame must still fail the new lock.
        XCTAssertNil(LockedFrameExposure.resolve(requested: retry, locked: locked,
            frame: frame, timestamp: 11, appliedAt: 12, custom: true))
        XCTAssertNotNil(LockedFrameExposure.resolve(requested: retry, locked: locked,
            frame: frame, timestamp: 13, appliedAt: 12, custom: true))
        for attempt in [-1, 2, 3] {
            XCTAssertNil(control.retryLockedDuration(requested: requested, locked: locked,
                frame: frame, timestamp: 11, appliedAt: 10, custom: true, attempt: attempt))
        }
        XCTAssertNil(control.retryLockedDuration(requested: requested, locked: locked,
            frame: frame, timestamp: 9, appliedAt: 10, custom: true, attempt: 0))
        XCTAssertNil(control.retryLockedDuration(requested: requested, locked: locked,
            frame: frame, timestamp: 11, appliedAt: 10, custom: false, attempt: 0))
        for invalidLock in [Exposure(seconds: .nan, iso: 19), Exposure(seconds: 0.3, iso: 19),
                            Exposure(seconds: 0.076912, iso: 25)] {
            XCTAssertNil(control.retryLockedDuration(requested: requested, locked: invalidLock,
                frame: frame, timestamp: 11, appliedAt: 10, custom: true, attempt: 0))
        }
        for invalidFrame in [Exposure(seconds: .nan, iso: 20), Exposure(seconds: 0.04, iso: 20),
                             Exposure(seconds: 1.0 / 13, iso: .nan)] {
            XCTAssertNil(control.retryLockedDuration(requested: requested, locked: locked,
                frame: invalidFrame, timestamp: 11, appliedAt: 10, custom: true, attempt: 0))
        }
        XCTAssertNil(control.retryLockedDuration(requested: locked, locked: locked,
            frame: frame, timestamp: 11, appliedAt: 10, custom: true, attempt: 0))
    }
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
