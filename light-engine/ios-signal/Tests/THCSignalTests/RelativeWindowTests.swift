import XCTest
@testable import THCSignal

final class RelativeWindowTests: XCTestCase {
    func testSummary() throws {
        let result = try XCTUnwrap(RelativeWindow([2, 4, 6]))
        XCTAssertEqual(result.mean, 4)
        XCTAssertEqual(result.minimum, 2)
        XCTAssertEqual(result.maximum, 6)
        XCTAssertEqual(result.count, 3)
    }
    func testInvalidWindows() {
        XCTAssertNil(RelativeWindow([]))
        XCTAssertNil(RelativeWindow([1]))
        XCTAssertNil(RelativeWindow([1, .nan]))
        XCTAssertNil(RelativeWindow([1, .infinity]))
        XCTAssertNil(RelativeWindow([0, 1]))
        XCTAssertNil(RelativeWindow([-1, 1]))
        XCTAssertNil(RelativeWindow(Array(repeating: 1, count: 31)))
        XCTAssertEqual(RelativeWindow(Array(repeating: 2, count: 30))?.mean ?? 0, 2, accuracy: 0.000001)
    }
}
