import XCTest
@testable import THCSignal
final class IOSGridProjectionTests:XCTestCase {
    func testProjection()throws{
        XCTAssertNil(IOSGridProjection(azimuth:.nan))
        let p=try XCTUnwrap(IOSGridProjection(azimuth:0))
        let point=p.point(x:1,z:2,height:0.5)
        XCTAssertEqual(point.x,1,accuracy:1e-12)
        XCTAssertEqual(point.y,0.4,accuracy:1e-12)
        XCTAssertEqual(point.depth,2,accuracy:1e-12)
        let q=try XCTUnwrap(IOSGridProjection(azimuth:90))
        XCTAssertEqual(q.point(x:1,z:2,height:0).x,-2,accuracy:1e-12)
        XCTAssertEqual(p.drawOrder(size:3),Array(0..<9))
        XCTAssertEqual(Set(q.drawOrder(size:5)).count,25)
        XCTAssertTrue(p.drawOrder(size:4).isEmpty)
        XCTAssertEqual(try XCTUnwrap(p.height(value:50,scale:100)),0.575,accuracy:1e-12)
        XCTAssertEqual(p.height(value:0,scale:100),0)
        XCTAssertNil(p.height(value:101,scale:100))
        XCTAssertNil(p.height(value:1,scale:0))
        XCTAssertNil(p.height(value:-1,scale:100))
        XCTAssertNil(p.height(value:.infinity,scale:100))
    }
}
