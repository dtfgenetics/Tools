import XCTest
@testable import THCSignal

final class IOSPhoneProfileTests:XCTestCase {
    private struct Fixture:Decodable {
        let corpus:IOSCalibrationCorpus
        let capture:IOSReferenceCapture
        let expectedPpfd:Double
    }
    private func fixture() throws -> Fixture {
        let url=try XCTUnwrap(Bundle.module.url(forResource:"locked-profile",withExtension:"json",subdirectory:"Fixtures"))
        return try JSONDecoder().decode(Fixture.self,from:Data(contentsOf:url))
    }
    private func changed<T:Decodable & Encodable>(_ object:T,_ modify:(inout [String:Any])->Void) throws -> T {
        var json=try XCTUnwrap(JSONSerialization.jsonObject(with:JSONEncoder().encode(object)) as? [String:Any])
        modify(&json)
        return try JSONDecoder().decode(T.self,from:JSONSerialization.data(withJSONObject:json))
    }
    func testLockedEvidenceAndReusableProfileAfterReboot() throws {
        let f=try fixture(),c=f.corpus
        XCTAssertNil(f.capture.accepted(),"Locked data must still fail legacy acceptance.")
        XCTAssertNotNil(f.capture.acceptedLocked())
        XCTAssertTrue(c.rebuild()?.fit.screened == true)
        let value=c.estimate(capture:f.capture,physicalUnit:c.physicalUnit,diffuser:c.diffuser,spectrum:c.spectrum,sameSetupConfirmed:true)
        XCTAssertEqual(try XCTUnwrap(value),f.expectedPpfd,accuracy:1e-8)
        // Live monotonic PTS is deliberately lower after reboot; wall time and
        // a new capture session establish chronology without changing evidence.
        XCTAssertLessThan(f.capture.samples[0].timestampSeconds,c.observations[0].capture.samples[0].timestampSeconds)
        let profile=try XCTUnwrap(IOSPhoneProfile(name:"Test setup",corpus:c))
        let restored=try XCTUnwrap(IOSPhoneProfile.decode(try XCTUnwrap(profile.encoded())))
        XCTAssertEqual(restored.id,profile.id)
        let draft=try XCTUnwrap(IOSCalibrationDraft(profile:restored))
        XCTAssertTrue(draft.usesDeviceLock)
        XCTAssertEqual(draft.holdoutCount,5)
        XCTAssertTrue(restored.matches(physicalUnit:c.physicalUnit,hardware:"synthetic-phone",os:"test-os"))
        XCTAssertFalse(restored.matches(physicalUnit:UUID().uuidString,hardware:"synthetic-phone",os:"test-os"))
        XCTAssertFalse(restored.matches(physicalUnit:c.physicalUnit,hardware:"different",os:"test-os"))
        XCTAssertFalse(restored.matches(physicalUnit:c.physicalUnit,hardware:"synthetic-phone",os:"updated-os"))
        XCTAssertNotNil(IOSPhoneProfile.select([restored],physicalUnit:c.physicalUnit,hardware:"synthetic-phone",os:"test-os",diffuser:c.diffuser,spectrum:c.spectrum,front:false))
        XCTAssertNil(IOSPhoneProfile.select([restored],physicalUnit:c.physicalUnit,hardware:"synthetic-phone",os:"test-os",diffuser:"other",spectrum:c.spectrum,front:false))
        let other=try XCTUnwrap(IOSPhoneProfile(name:"Other evidence",corpus:try changed(c){$0["referenceCalibration"]="different-record"}))
        XCTAssertNil(IOSPhoneProfile.select([restored,other],physicalUnit:c.physicalUnit,hardware:"synthetic-phone",os:"test-os",diffuser:c.diffuser,spectrum:c.spectrum,front:false))
        let stamp=Date(timeIntervalSince1970:Double(try XCTUnwrap(f.capture.completedAtEpochMs))/1000)
        let packet=try XCTUnwrap(NativeCameraPacket(capturedAt:stamp,now:stamp,corpus:c,capture:f.capture,
            physicalUnit:c.physicalUnit,diffuser:c.diffuser,spectrum:c.spectrum,sameSetupConfirmed:true))
        XCTAssertEqual(packet.schema,"thc-native-camera-reading@2")
        XCTAssertEqual(packet.capturedAtEpochMs,f.capture.completedAtEpochMs)
        XCTAssertNil(NativeCameraPacket(capturedAt:stamp.addingTimeInterval(1),now:stamp.addingTimeInterval(1),corpus:c,capture:f.capture,
            physicalUnit:c.physicalUnit,diffuser:c.diffuser,spectrum:c.spectrum,sameSetupConfirmed:true),"Never re-stamp a capture to make it fresh.")
    }
    func testChangedOrIncompleteEvidenceFailsClosed() throws {
        let f=try fixture(),c=f.corpus
        for key in ["processingVersion","physicalUnitID","captureSessionID","completedAtEpochMs","appliedAtSeconds","requestedExposure","exifEvidence","exposureBasis"] {
            let bad:IOSReferenceCapture=try changed(f.capture){$0.removeValue(forKey:key)}
            XCTAssertNil(bad.acceptedLocked(),key)
        }
        for (key,value) in [("camera","front"),("os","other"),("hardware","other"),("schema","thc-light-ios-bgra-series@1"),("processingVersion","other"),("physicalUnitID",UUID().uuidString)] {
            let bad:IOSReferenceCapture=try changed(f.capture){$0[key]=value}
            XCTAssertNil(c.estimate(capture:bad,physicalUnit:c.physicalUnit,diffuser:c.diffuser,spectrum:c.spectrum,sameSetupConfirmed:true),key)
        }
        let overlap:IOSReferenceCapture=try changed(f.capture){$0["completedAtEpochMs"]=c.observations.last!.capture.completedAtEpochMs}
        XCTAssertNil(c.estimate(capture:overlap,physicalUnit:c.physicalUnit,diffuser:c.diffuser,spectrum:c.spectrum,sameSetupConfirmed:true))
        let reusedSession:IOSReferenceCapture=try changed(f.capture){$0["captureSessionID"]=c.observations[0].capture.captureSessionID}
        XCTAssertNil(c.estimate(capture:reusedSession,physicalUnit:c.physicalUnit,diffuser:c.diffuser,spectrum:c.spectrum,sameSetupConfirmed:true))
        let unknown:IOSCalibrationCorpus=try changed(c){$0["schema"]="unknown"}
        XCTAssertNil(unknown.rebuild())
        let profile=try XCTUnwrap(IOSPhoneProfile(name:"Test",corpus:c))
        let corrupt:IOSPhoneProfile=try changed(profile){$0["id"]=String(repeating:"0",count:64)}
        XCTAssertFalse(corrupt.isValid)
        XCTAssertNil(IOSPhoneProfile.decode(try JSONEncoder().encode(corrupt)))
        XCTAssertNil(IOSPhoneProfile.decode(Data(repeating:0,count:IOSPhoneProfile.maximumBytes+1)))
    }
    func testDraftUsesLockedFixedSettings() throws {
        let f=try fixture(),c=f.corpus
        var d=try XCTUnwrap(IOSCalibrationDraft(physicalUnit:c.physicalUnit,diffuser:c.diffuser,spectrum:c.spectrum,
            referenceInstrument:c.referenceInstrument,referenceCalibration:c.referenceCalibration,basis:.ppfd,
            requested:Exposure(seconds:0.01,iso:100),front:false,usesDeviceLock:true))
        for o in c.observations {
            if o.phase == .holdout && d.phase == .fit { XCTAssertTrue(d.beginHoldout()) }
            XCTAssertTrue(d.append(capture:o.capture,reference:o.reference,confirmed:true))
        }
        XCTAssertTrue(d.corpus.rebuild()?.fit.screened == true)
        let changedGain:IOSReferenceCapture=try changed(f.capture){json in
            var samples=json["samples"] as! [[String:Any]]
            for i in samples.indices {samples[i]["iso"]=200}
            json["samples"]=samples
        }
        XCTAssertFalse(d.append(capture:changedGain,reference:225,confirmed:true))
    }
}
