import XCTest
@testable import THCSignal

final class IOSCalibrationCorpusTests: XCTestCase {
    func testEvidenceBinding() throws {
        func capture(_ signal: Double, _ time: Double, camera: String = "back", exposure: Double = 0.01, noisy: Bool = false) -> IOSReferenceCapture {
            .init(schema:"thc-light-ios-bgra-series@1",status:"uncalibrated",hardware:"test-phone",os:"test-os",camera:camera,width:1280,height:720,samples:(0..<10).map { .init(timestampSeconds:time+Double($0)*0.01, exposureSeconds:exposure,iso:100,relativeSignal:signal*(noisy && $0==0 ? 2 : 1)) })
        }
        func observation(_ index: Int, _ signal: Double, _ phase: IOSCalibrationCorpus.Phase, session: String? = nil, camera: String = "back", confirmed: Bool = true) -> IOSCalibrationCorpus.Observation {
            .init(id:String(index),session:session ?? (phase == .fit ? "fit" : "validation"),phase:phase,reference:signal*100,sameSetupConfirmed:confirmed,capture:capture(signal,Double(index),camera:camera))
        }
        let points = [observation(1,1,.fit),observation(2,2,.fit),observation(3,3,.fit),observation(4,1.1,.holdout),observation(5,1.5,.holdout),observation(6,2,.holdout),observation(7,2.5,.holdout),observation(8,2.9,.holdout)]
        func corpus(_ points: [IOSCalibrationCorpus.Observation]) -> IOSCalibrationCorpus { .init(physicalUnit:"phone A",diffuser:"diffuser A",spectrum:"lamp A",referenceInstrument:"meter A",referenceCalibration:"cert A",basis:.ppfd,observations:points) }
        let c=corpus(points)
        let clock = Date(timeIntervalSince1970: 1_800_000_000)
        func packet(age: Double = 0, confirmed: Bool = true) -> NativeCameraPacket? {
            NativeCameraPacket(capturedAt: clock.addingTimeInterval(-age), now: clock,
                corpus: c, capture: capture(2.25,9), physicalUnit: "phone A",
                diffuser: "diffuser A", spectrum: "lamp A", sameSetupConfirmed: confirmed)
        }
        let encoded = try XCTUnwrap(packet()).jsonData()
        let wire = try XCTUnwrap(JSONSerialization.jsonObject(with: encoded) as? [String: Any])
        XCTAssertEqual(wire["schema"] as? String, "thc-native-camera-reading@1")
        XCTAssertNotNil(wire["calibrationEvidence"])
        XCTAssertNil(wire["value"])
        XCTAssertNil(packet(age: 1.5))
        XCTAssertNil(packet(age: -0.1))
        XCTAssertNil(packet(confirmed: false))
        func estimate(_ capture: IOSReferenceCapture, diffuser: String = "diffuser A", confirmed: Bool = true) -> Double? { c.estimate(capture:capture,physicalUnit:"phone A",diffuser:diffuser,spectrum:"lamp A",sameSetupConfirmed:confirmed) }
        XCTAssertTrue(c.rebuild()?.fit.screened == true)
        XCTAssertEqual(try XCTUnwrap(estimate(capture(2.25,9))),225,accuracy:1e-8)
        XCTAssertNil(estimate(capture(4,9)))
        XCTAssertNil(estimate(capture(2,9,camera:"front")))
        XCTAssertNil(estimate(capture(2,9,exposure:0.02)))
        XCTAssertNil(estimate(capture(2,9,noisy:true)))
        XCTAssertNil(estimate(capture(2,9),diffuser:"wrong"))
        XCTAssertNil(estimate(capture(2,9),confirmed:false))
        XCTAssertNil(estimate(capture(2,8)))
        XCTAssertNil(corpus(Array(points.dropLast())+[observation(8,2.9,.holdout,session:"fit")]).rebuild())
        XCTAssertNil(corpus(Array(points.dropLast())+[observation(8,2.9,.holdout,camera:"front")]).rebuild())
        XCTAssertNil(corpus(Array(points.dropLast())+[observation(8,2.9,.holdout,confirmed:false)]).rebuild())
        XCTAssertNil(corpus(Array(points.dropLast())+[points[6]]).rebuild())
        XCTAssertNil(corpus(Array(points.dropLast())+[observation(9,2.9,.fit)]).rebuild())
    }
}
