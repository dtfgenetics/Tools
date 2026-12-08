import XCTest
@testable import THCSignal
final class IOSMeasuredGridTests:XCTestCase {
    func testGrid() throws {
        XCTAssertNil(IOSMeasuredGrid(size:4,basis:.ppfd))
        var g=try XCTUnwrap(IOSMeasuredGrid(size:3,basis:.ppfd))
        XCTAssertEqual(g.count,0)
        XCTAssertNil(g.mean)
        XCTAssertFalse(g.arm(9))
        XCTAssertTrue(g.arm(0))
        XCTAssertFalse(g.arm(1))
        XCTAssertFalse(g.record(value:.nan,start:1,end:2))
        XCTAssertFalse(g.record(value:300,start:2,end:1))
        XCTAssertTrue(g.record(value:300,start:1,end:2))
        XCTAssertFalse(g.record(value:400,start:3,end:4))
        XCTAssertEqual(g.count,1)
        XCTAssertNil(g.cells[1])
        XCTAssertTrue(g.arm(0))
        XCTAssertFalse(g.record(value:400,start:2,end:3))
        XCTAssertTrue(g.record(value:400,start:3,end:4))
        XCTAssertEqual(g.count,1)
        XCTAssertEqual(g.mean,400)
        XCTAssertNil(g.uniformity)
        XCTAssertTrue(g.arm(1));g.cancel()
        XCTAssertFalse(g.record(value:400,start:5,end:6))
        for i in 1..<9 {
            XCTAssertTrue(g.arm(i))
            XCTAssertTrue(g.record(value:400,start:Double(i*3+3),end:Double(i*3+4)))
        }
        XCTAssertEqual(g.uniformity,1)
        XCTAssertEqual(g.count,9)
    }
}
