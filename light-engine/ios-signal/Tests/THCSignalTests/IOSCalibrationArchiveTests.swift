import XCTest
@testable import THCSignal

final class IOSCalibrationArchiveTests: XCTestCase {
    private func corpus(_ multiplier: Double = 1) -> IOSCalibrationCorpus {
        let signals = [1.0,2,3,1.1,1.5,2,2.5,2.9]
        let observations = signals.enumerated().map { index, signal in
            IOSCalibrationCorpus.Observation(id:String(index),session:index<3 ? "fit" : "holdout",
                phase:index<3 ? .fit : .holdout,reference:signal*100*(index<3 ? 1 : multiplier),
                sameSetupConfirmed:true,capture:.init(schema:"thc-light-ios-bgra-series@1",status:"uncalibrated",
                    hardware:"test-phone",os:"test-os",camera:"back",width:1280,height:720,
                    samples:(0..<10).map { .init(timestampSeconds:Double(index+1)+Double($0)*0.01,
                        exposureSeconds:0.01,iso:100,relativeSignal:signal) }))
        }
        return .init(physicalUnit:"phone A",diffuser:"diffuser A",spectrum:"lamp A",referenceInstrument:"meter A",
                     referenceCalibration:"cert A",basis:.ppfd,observations:observations)
    }
    func testArchiveRoundTrip() throws {
        let archived = try XCTUnwrap(IOSCalibrationArchive(corpus:corpus()))
        let data = try XCTUnwrap(archived.encoded())
        let decoded = try XCTUnwrap(IOSCalibrationArchive.decode(data))
        XCTAssertEqual(decoded.id,archived.id)
        XCTAssertEqual(decoded.savedAt,archived.savedAt)
        XCTAssertEqual(decoded.corpus.observations.count,8)
        XCTAssertTrue(decoded.corpus.rebuild()?.fit.screened == true)
        let failed = try XCTUnwrap(IOSCalibrationArchive(corpus:corpus(2)))
        XCTAssertFalse(try XCTUnwrap(IOSCalibrationArchive.decode(try XCTUnwrap(failed.encoded()))).corpus.rebuild()!.fit.screened)
        XCTAssertNil(IOSCalibrationArchive.decode(Data()))
        XCTAssertNil(IOSCalibrationArchive.decode(Data(repeating:0,count:IOSCalibrationArchive.maximumBytes+1)))
        let wrongSchema = String(decoding:data,as:UTF8.self).replacingOccurrences(of:"thc-light-ios-calibration-archive@1",with:"unknown")
        XCTAssertNil(IOSCalibrationArchive.decode(Data(wrongSchema.utf8)))
        var object = try XCTUnwrap(JSONSerialization.jsonObject(with:data) as? [String:Any])
        var payload = try XCTUnwrap(object["corpus"] as? [String:Any])
        payload["observations"] = []
        object["corpus"] = payload
        XCTAssertNil(IOSCalibrationArchive.decode(try JSONSerialization.data(withJSONObject:object)))
    }
}
