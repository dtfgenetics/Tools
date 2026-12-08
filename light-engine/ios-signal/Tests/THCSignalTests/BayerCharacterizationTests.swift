import XCTest
@testable import THCSignal

final class BayerCharacterizationTests:XCTestCase {
    func frame(_ index:Int,mean:Double,iso:Double=100,width:Int=2,hardware:String="iPhone-test")->BayerCharacterizationFrame {
        let stats=(0..<4).map{ i in
            BayerWordStats(rowParity:i/2,columnParity:i%2,count:1,meanStoredWord:mean,
                           minimumStoredWord:UInt16(mean),maximumStoredWord:UInt16(mean))
        }
        return .init(schema:"thc-light-ios-bayer-storage@1",status:"uncalibrated-storage-word-diagnostic",
            camera:"rear-wide",os:"test",hardware:hardware,captureID:UUID(),monotonicSeconds:Double(index+1),
            pixelFormat:123,width:width,height:2,bytesPerRow:width*2,
            exposureSeconds:index<6 ? 0.01:0.02,iso:iso,storageWordStatistics:stats,
            physicalUnitsPermitted:false,physicalDeviceValidated:false)
    }
    func testSeries() {
        var s=BayerCharacterization(shortSeconds:0.01,longSeconds:0.02,iso:100,sameSetupConfirmed:true)!
        XCTAssertNil(s.report())
        XCTAssertTrue(s.nextDark)
        for i in 0..<12 {
            let m:Double=i<3 ? 20:i<6 ? 120:i<9 ? 30:230
            XCTAssertTrue(s.append(frame(i,mean:m)))
        }
        let r=s.report()
        XCTAssertTrue(s.complete)
        XCTAssertEqual(r?.frames.count,12)
        XCTAssertEqual(r?.parities.count,4)
        XCTAssertEqual(r?.parities.first?.shortDifference,100)
        XCTAssertEqual(r?.parities.first?.longDifference,200)
        XCTAssertEqual(r?.parities.first?.observedRatio,2)
        XCTAssertEqual(r?.parities.first?.relativeRatioDeviationPercent,0)
        XCTAssertFalse(r!.physicalUnitsPermitted)
        XCTAssertFalse(s.append(frame(12,mean:230)))
    }
    func testMismatch() {
        var s=BayerCharacterization(shortSeconds:0.01,longSeconds:0.02,iso:100,sameSetupConfirmed:true)!
        let first=frame(0,mean:20)
        XCTAssertTrue(s.append(first))
        XCTAssertFalse(s.append(first))
        XCTAssertFalse(s.append(frame(1,mean:20,iso:105)))
        XCTAssertFalse(s.append(frame(1,mean:20,width:3)))
        XCTAssertFalse(s.append(frame(1,mean:20,hardware:"other")))
        XCTAssertFalse(s.append(frame(6,mean:20)))
        XCTAssertFalse(s.append(frame(0,mean:20)))
        XCTAssertEqual(s.frames.count,1)
        XCTAssertNil(BayerCharacterization(shortSeconds:0.02,longSeconds:0.02,iso:100,sameSetupConfirmed:true))
        XCTAssertNil(BayerCharacterization(shortSeconds:0.01,longSeconds:0.02,iso:100,sameSetupConfirmed:false))
    }
    func testNonpositiveDifference() {
        var s=BayerCharacterization(shortSeconds:0.01,longSeconds:0.02,iso:100,sameSetupConfirmed:true)!
        for i in 0..<12 { XCTAssertTrue(s.append(frame(i,mean:20))) }
        XCTAssertNil(s.report()?.parities.first?.observedRatio)
    }
}
