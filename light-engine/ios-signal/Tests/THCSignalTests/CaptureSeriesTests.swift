import XCTest
@testable import THCSignal

final class CaptureSeriesTests: XCTestCase {
    func testMetadataAndBounds() throws {
        XCTAssertNil(CaptureSeries(target: 0, requested: Exposure(seconds: 0.01, iso: 100)))
        XCTAssertNotNil(CaptureSeries(target: 64, requested: Exposure(seconds: 0.01, iso: 100)))
        XCTAssertNil(CaptureSeries(target: 65, requested: Exposure(seconds: 0.01, iso: 100)))
        XCTAssertNil(CaptureSeries(requested: Exposure(seconds: .nan, iso: 100)))
        var s = try XCTUnwrap(CaptureSeries(target: 2, requested: Exposure(seconds: 0.01, iso: 100)))
        func frame(_ t: Double, _ iso: Double = 100, _ signal: Double = 5) -> CaptureSample {
            CaptureSample(timestampSeconds: t, exposureSeconds: 0.01, iso: iso, relativeSignal: signal)
        }
        XCTAssertFalse(s.append(frame(1, 200)))
        XCTAssertFalse(s.append(frame(1, 100, .infinity)))
        XCTAssertTrue(s.append(frame(1)))
        XCTAssertFalse(s.append(frame(1)))
        XCTAssertFalse(s.append(frame(0.5)))
        XCTAssertTrue(s.append(frame(2)))
        XCTAssertTrue(s.complete)
        XCTAssertFalse(s.append(frame(3)))
        XCTAssertEqual(s.samples.count, 2)
    }
}
