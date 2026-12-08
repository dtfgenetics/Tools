import XCTest
@testable import THCSignal

final class AutomaticShutterTests: XCTestCase {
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
