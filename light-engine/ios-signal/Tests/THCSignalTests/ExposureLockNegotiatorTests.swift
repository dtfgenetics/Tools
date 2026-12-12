import XCTest
@testable import THCSignal

final class ExposureLockNegotiatorTests: XCTestCase {
    private func negotiator() throws -> ExposureLockNegotiator {
        try XCTUnwrap(ExposureLockNegotiator(minimum: Exposure(seconds: 0.00002, iso: 19),
                                            maximum: Exposure(seconds: 1.0 / 30, iso: 1800)))
    }

    func testCorrectionRequiresNewStrictlyMatchingSeries() throws {
        // Synthetic contract case, not measured device data or calibration.
        let requested = Exposure(seconds: 0.01, iso: 19)
        let reported = Exposure(seconds: 0.01, iso: 20)
        var old = try XCTUnwrap(CaptureSeries(target: 2, requested: requested))
        let frame = CaptureSample(timestampSeconds: 1, exposureSeconds: 0.01, iso: 20, relativeSignal: 5)
        XCTAssertFalse(old.append(frame), "The existing 2% guard must remain strict.")
        var lock = try negotiator()
        let correction = try XCTUnwrap(lock.correction(requested: requested, reported: reported))
        XCTAssertEqual(correction.iso, 20)
        XCTAssertEqual(lock.corrections, 1)
        var fresh = try XCTUnwrap(CaptureSeries(target: 2, requested: correction))
        XCTAssertTrue(fresh.append(frame))
        XCTAssertNil(lock.correction(requested: correction, reported: reported))
        XCTAssertEqual(lock.corrections, 1, "Matching frames do not consume a correction.")
    }

    func testBoundsAndRetryBudget() throws {
        var lock = try negotiator()
        let initial = Exposure(seconds: 0.01, iso: 19)
        for invalid in [Exposure(seconds: .nan, iso: 20), Exposure(seconds: 0.01, iso: .infinity),
                        Exposure(seconds: 0, iso: 20), Exposure(seconds: 0.1, iso: 20),
                        Exposure(seconds: 0.01, iso: 18), Exposure(seconds: 0.01, iso: 1801)] {
            XCTAssertNil(lock.correction(requested: initial, reported: invalid))
        }
        XCTAssertEqual(lock.corrections, 0)
        XCTAssertNotNil(lock.correction(requested: initial, reported: Exposure(seconds: 0.01, iso: 20)))
        XCTAssertNotNil(lock.correction(requested: Exposure(seconds: 0.01, iso: 20), reported: Exposure(seconds: 0.01, iso: 21)))
        XCTAssertNil(lock.correction(requested: Exposure(seconds: 0.01, iso: 21), reported: Exposure(seconds: 0.01, iso: 22)))
        XCTAssertNil(ExposureLockNegotiator(minimum: initial, maximum: Exposure(seconds: 0.5, iso: 1800)))
    }
}
