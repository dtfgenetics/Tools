import XCTest
@testable import THCSignal

final class IOSTemporalAnalysisTests: XCTestCase {
    func testTemporalDiagnostics() throws {
        func samples(_ count:Int=64,_ frequency:Double=4,_ amplitude:Double=0.2,_ irregular:Bool=false)->[CaptureSample] {
            (0..<count).map { i in
                let t=Double(i)/30+(irregular && i>=20 ? 0.02 : 0)
                return CaptureSample(timestampSeconds:t,exposureSeconds:0.005,iso:100,
                                     relativeSignal:1+amplitude*sin(2*Double.pi*frequency*t))
            }
        }
        let result=try XCTUnwrap(IOSTemporalAnalysis.analyze(samples()))
        XCTAssertEqual(result.frameCount,64)
        XCTAssertEqual(result.medianSampleRateHz,30,accuracy:1e-8)
        XCTAssertEqual(try XCTUnwrap(result.sampledFrequencyHz),4,accuracy:0.2)
        XCTAssertGreaterThan(result.observedModulationPercent,19)
        XCTAssertGreaterThan(try XCTUnwrap(result.fitR2),0.8)
        XCTAssertEqual(IOSTemporalAnalysis.analyze(samples(10))?.frequencyReason,"insufficient-samples")
        XCTAssertEqual(IOSTemporalAnalysis.analyze(samples(64,4,0))?.frequencyReason,"low-observed-variation")
        XCTAssertEqual(IOSTemporalAnalysis.analyze(samples(64,4,0.2,true))?.frequencyReason,"irregular-cadence")
        XCTAssertNil(IOSTemporalAnalysis.analyze(samples(9)))
        XCTAssertNil(IOSTemporalAnalysis.analyze(samples(65)))
        var invalid=samples()
        invalid[5]=invalid[4]
        XCTAssertNil(IOSTemporalAnalysis.analyze(invalid))
        invalid=samples()
        invalid[5] = .init(timestampSeconds:invalid[5].timestampSeconds,exposureSeconds:0.01,iso:100,relativeSignal:1)
        XCTAssertNil(IOSTemporalAnalysis.analyze(invalid))
    }
}
