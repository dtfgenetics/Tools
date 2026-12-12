import XCTest
@testable import THCSignal

final class LockedFrameExposureTests: XCTestCase {
    func testObservedNominalISOMismatchDoesNotReplaceLockedGain() throws {
        // Settings from physical run 8972170999887318001; no light calibration.
        let requested = Exposure(seconds: 1.0 / 30, iso: 1824)
        let locked = Exposure(seconds: 0.033328, iso: 1824)
        let frame = Exposure(seconds: 1.0 / 30, iso: 2000)
        let resolved = try XCTUnwrap(LockedFrameExposure.resolve(requested: requested, locked: locked,
            frame: frame, timestamp: 11, appliedAt: 10, custom: true))
        XCTAssertEqual(resolved.iso, 1824)
        XCTAssertEqual(resolved.seconds, 0.033328)
        XCTAssertNil(LockedFrameExposure.resolve(requested: requested, locked: frame,
            frame: frame, timestamp: 11, appliedAt: 10, custom: true))
        XCTAssertNil(LockedFrameExposure.resolve(requested: requested, locked: locked,
            frame: frame, timestamp: 9, appliedAt: 10, custom: true))
        XCTAssertNil(LockedFrameExposure.resolve(requested: requested, locked: locked,
            frame: frame, timestamp: 11, appliedAt: 10, custom: false))
        XCTAssertNil(LockedFrameExposure.resolve(requested: requested, locked: locked,
            frame: Exposure(seconds: .nan, iso: 2000), timestamp: 11, appliedAt: 10, custom: true))
        XCTAssertNil(LockedFrameExposure.resolve(requested: requested, locked: locked,
            frame: Exposure(seconds: 1.0 / 30, iso: .nan), timestamp: 11, appliedAt: 10, custom: true))
        XCTAssertNil(LockedFrameExposure.resolve(requested: requested, locked: Exposure(seconds: .infinity, iso: 1824),
            frame: frame, timestamp: 11, appliedAt: 10, custom: true))
        XCTAssertNil(LockedFrameExposure.resolve(requested: requested, locked: locked,
            frame: frame, timestamp: .infinity, appliedAt: 10, custom: true))
    }

    func testObservedNominalDurationDoesNotReplaceSynchronizedDeviceDuration() throws {
        // Actual physical matrix 6887383336400794243; not a PPFD calibration.
        let requested = Exposure(seconds: 0.153824, iso: 19)
        let locked = Exposure(seconds: 0.153996, iso: 19)
        let nominal = Exposure(seconds: 1.0 / 6, iso: 20)
        let resolved = try XCTUnwrap(LockedFrameExposure.resolve(requested: requested, locked: locked,
            frame: nominal, timestamp: 11, appliedAt: 10, custom: true))
        XCTAssertEqual(resolved, locked)
        XCTAssertNil(LockedFrameExposure.resolve(requested: requested, locked: locked,
            frame: nominal, timestamp: 9, appliedAt: 10, custom: true))
        XCTAssertNil(LockedFrameExposure.resolve(requested: requested, locked: nominal,
            frame: nominal, timestamp: 11, appliedAt: 10, custom: true))
        XCTAssertNil(LockedFrameExposure.resolve(requested: requested, locked: locked,
            frame: Exposure(seconds: 0, iso: 20), timestamp: 11, appliedAt: 10, custom: true))
    }

    func testDeviceLockSeriesCannotEnterLegacyCalibration() {
        let samples = (0..<10).map { CaptureSample(timestampSeconds: Double($0), exposureSeconds: 0.03,
            iso: 1824, relativeSignal: 1) }
        let capture = IOSReferenceCapture(schema: "thc-light-ios-locked-bgra-series@1", status: "uncalibrated",
            hardware: "iPhone14,6", os: "26.3", camera: "front", width: 1280, height: 720, samples: samples)
        XCTAssertNil(capture.accepted(), "A different exposure basis requires separate reference validation.")
    }
}
