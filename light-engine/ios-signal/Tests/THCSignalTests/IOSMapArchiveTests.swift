import XCTest
@testable import THCSignal

final class IOSMapArchiveTests: XCTestCase {
    private func evidence() -> IOSCalibrationCorpus {
        let observations = [1.0,2,3,1.1,1.5,2,2.5,2.9].enumerated().map { index, signal in
            IOSCalibrationCorpus.Observation(id:String(index),session:index<3 ? "fit" : "holdout",
                phase:index<3 ? .fit : .holdout,reference:signal*100,sameSetupConfirmed:true,
                capture:.init(schema:"thc-light-ios-bgra-series@1",status:"uncalibrated",
                    hardware:"test-phone",os:"test-os",camera:"back",width:1280,height:720,
                    samples:(0..<10).map { .init(timestampSeconds:Double(index+1)+Double($0)*0.01,
                        exposureSeconds:0.01,iso:100,relativeSignal:signal) }))
        }
        return .init(physicalUnit:"phone",diffuser:"diffuser",spectrum:"lamp",referenceInstrument:"meter",
                     referenceCalibration:"record",basis:.ppfd,observations:observations)
    }
    func testPartialArchiveAndInvalidPayloads() throws {
        var grid = try XCTUnwrap(IOSMeasuredGrid(size:3,basis:.ppfd))
        XCTAssertNil(IOSMapArchive(id:UUID(),created:Date(),grid:grid,evidence:evidence()))
        XCTAssertTrue(grid.arm(0))
        XCTAssertTrue(grid.record(value:100,start:9,end:10))
        XCTAssertTrue(grid.arm(4))
        XCTAssertTrue(grid.record(value:200,start:11,end:12))
        let archive = try XCTUnwrap(IOSMapArchive(id:UUID(),created:Date(),grid:grid,evidence:evidence()))
        let data = try XCTUnwrap(archive.encoded())
        let restored = try XCTUnwrap(IOSMapArchive.decode(data))
        XCTAssertEqual(restored.id,archive.id)
        XCTAssertEqual(restored.measuredCount,2)
        XCTAssertNil(restored.cells[1])
        XCTAssertEqual(restored.mean,150)
        XCTAssertNil(restored.uniformity)
        XCTAssertNil(IOSMapArchive.decode(Data()))
        XCTAssertNil(IOSMapArchive.decode(Data(repeating:0,count:IOSMapArchive.maximumBytes+1)))
        var object = try XCTUnwrap(JSONSerialization.jsonObject(with:data) as? [String:Any])
        object["measuredCount"] = 9
        XCTAssertNil(IOSMapArchive.decode(try JSONSerialization.data(withJSONObject:object)))
        object["measuredCount"] = 2
        object["unit"] = "lx"
        XCTAssertNil(IOSMapArchive.decode(try JSONSerialization.data(withJSONObject:object)))
    }
}
