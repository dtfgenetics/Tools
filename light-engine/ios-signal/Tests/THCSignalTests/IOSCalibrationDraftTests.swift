import XCTest
@testable import THCSignal
final class IOSCalibrationDraftTests: XCTestCase {
    func testDraft() throws {
        func sample(_ value: Double,_ t: Double,front: Bool=false)->IOSReferenceCapture {
            .init(schema:"thc-light-ios-bgra-series@1",status:"uncalibrated",hardware:"fixture",os:"test",camera:front ? "front":"back",width:1280,height:720,samples:(0..<10).map{.init(timestampSeconds:t+Double($0)*0.01,exposureSeconds:0.01,iso:100,relativeSignal:value)})
        }
        var d=try XCTUnwrap(IOSCalibrationDraft(physicalUnit:"phone",diffuser:"diffuser",spectrum:"lamp",referenceInstrument:"meter",referenceCalibration:"record",basis:.ppfd,requested:Exposure(seconds:0.01,iso:100),front:false))
        XCTAssertFalse(d.beginHoldout())
        XCTAssertFalse(d.append(capture:sample(1,1),reference:100,confirmed:false))
        XCTAssertFalse(d.append(capture:sample(1,1,front:true),reference:100,confirmed:true))
        XCTAssertTrue(d.append(capture:sample(1,1),reference:100,confirmed:true))
        XCTAssertFalse(d.append(capture:sample(1,2),reference:150,confirmed:true))
        XCTAssertFalse(d.append(capture:sample(2,1),reference:200,confirmed:true))
        XCTAssertTrue(d.append(capture:sample(2,2),reference:200,confirmed:true))
        XCTAssertTrue(d.append(capture:sample(3,3),reference:300,confirmed:true))
        XCTAssertTrue(d.beginHoldout())
        XCTAssertFalse(d.beginHoldout())
        for (i,v) in [1.1,1.5,2.0,2.5,2.9].enumerated(){XCTAssertTrue(d.append(capture:sample(v,Double(i+4)),reference:v*100,confirmed:true))}
        XCTAssertEqual(d.fitCount,3)
        XCTAssertEqual(d.holdoutCount,5)
        XCTAssertTrue(d.corpus.rebuild()?.fit.screened == true)
        XCTAssertEqual(try XCTUnwrap(d.corpus.estimate(capture:sample(2.25,9),physicalUnit:"phone",diffuser:"diffuser",spectrum:"lamp",sameSetupConfirmed:true)),225,accuracy:1e-8)
    }
}
