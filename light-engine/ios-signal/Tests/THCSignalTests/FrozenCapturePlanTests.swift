import XCTest
@testable import THCSignal

final class FrozenCapturePlanTests:XCTestCase {
    private struct Fixture:Decodable { let capture:IOSReferenceCapture }
    func testOnlyMatchedObservedControlsCanBeFrozen() throws {
        let url=try XCTUnwrap(Bundle.module.url(forResource:"locked-profile",withExtension:"json",subdirectory:"Fixtures"))
        let capture=try JSONDecoder().decode(Fixture.self,from:Data(contentsOf:url)).capture
        let plan=try XCTUnwrap(FrozenCapturePlan(capture:capture,physicalUnit:capture.physicalUnitID!,hardware:capture.hardware,os:capture.os))
        XCTAssertEqual(plan.requested,Exposure(seconds:0.01,iso:100))
        XCTAssertFalse(plan.front)
        XCTAssertNil(FrozenCapturePlan(capture:capture,physicalUnit:UUID().uuidString,hardware:capture.hardware,os:capture.os))
        XCTAssertNil(FrozenCapturePlan(capture:capture,physicalUnit:capture.physicalUnitID!,hardware:"other",os:capture.os))
        XCTAssertNil(FrozenCapturePlan(capture:capture,physicalUnit:capture.physicalUnitID!,hardware:capture.hardware,os:"other"))
        let legacy=IOSReferenceCapture(schema:"thc-light-ios-bgra-series@1",status:"uncalibrated",hardware:capture.hardware,
            os:capture.os,camera:capture.camera,width:capture.width,height:capture.height,samples:capture.samples)
        XCTAssertNil(FrozenCapturePlan(capture:legacy,physicalUnit:capture.physicalUnitID!,hardware:capture.hardware,os:capture.os))
    }
}
