import XCTest
@testable import THCSignal

final class CaptureAuditTests: XCTestCase {
    func testDarkFailureRetainsEvidenceWithoutCreatingAMeasurement() throws {
        var audit = CaptureAudit(hardware: "iPhone-test-fixture", front: true)
        let exposure = Exposure(seconds: 0.25, iso: 1800)
        audit.requested(exposure); audit.acknowledgment(valid: false); audit.acknowledgment(valid: true)
        audit.frameReceived()
        let dark = FrameStats(meanEncodedLuma: 0.01, meanLinearR: 0.001, meanLinearG: 0.001,
                              meanLinearB: 0.001, saturatedFraction: 0, sampleCount: 100)
        XCTAssertTrue(audit.pixels(stats: dark, requested: exposure, locked: exposure, frameExif: exposure))
        audit.issue("Not enough light")
        let json = try XCTUnwrap(audit.json())
        let object = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(json.utf8)) as? [String: Any])
        XCTAssertEqual(object["schema"] as? String, "thc-light-ios-capture-audit@1")
        XCTAssertEqual(audit.camera, "front"); XCTAssertEqual(audit.pixelFrames, 1)
        XCTAssertEqual(audit.acceptedFrames, 0); XCTAssertEqual(audit.completedWindows, 0)
        XCTAssertEqual(audit.invalidAcknowledgments, 1); XCTAssertEqual(audit.validAcknowledgments, 1)
        XCTAssertEqual(try XCTUnwrap(audit.lastFrame).linearLuma, 0.001, accuracy: 1e-12)
        XCTAssertNil(object["ppfd"]); XCTAssertNil(object["lux"]); XCTAssertNil(object["dli"])
    }
    func testAuditIsBoundedAndRejectsNonfiniteStatistics() throws {
        var audit = CaptureAudit(hardware: "test", front: false)
        for iso in 1...100 { audit.requested(Exposure(seconds: 0.01, iso: Double(iso))) }
        XCTAssertEqual(audit.exposureRequests, 100); XCTAssertEqual(audit.exposureTrail.count, 16)
        XCTAssertEqual(audit.exposureTrail.first?.iso, 85)
        audit.issue(String(repeating: "x", count: 1000)); XCTAssertEqual(audit.lastIssue?.count, 512)
        let exposure = Exposure(seconds: 0.01, iso: 100)
        for invalid in [Double.nan, .infinity, -0.1, 1.1] {
            let stats = FrameStats(meanEncodedLuma: invalid, meanLinearR: 0.1, meanLinearG: 0.1,
                                   meanLinearB: 0.1, saturatedFraction: 0, sampleCount: 100)
            XCTAssertFalse(audit.pixels(stats: stats, requested: exposure, locked: exposure, frameExif: exposure))
        }
        XCTAssertEqual(audit.pixelFrames, 0); XCTAssertNotNil(audit.json())
        XCTAssertEqual(audit.camera, "back")
    }
}
