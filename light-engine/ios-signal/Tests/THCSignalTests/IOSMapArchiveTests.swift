import XCTest
@testable import THCSignal
final class IOSMapArchiveTests:XCTestCase {
    func testEvidence()throws{
        func capture(_ signal:Double,_ time:Double)->IOSReferenceCapture{
            .init(schema:"thc-light-ios-bgra-series@1",status:"uncalibrated",hardware:"test",os:"test",camera:"back",width:1280,height:720,samples:(0..<10).map{.init(timestampSeconds:time+Double($0)*0.01,exposureSeconds:0.01,iso:100,relativeSignal:signal)})
        }
        var observations: [IOSCalibrationCorpus.Observation] = []
        for index in 1...3 {
            let signal = Double(index)
            let point = IOSCalibrationCorpus.Observation(id:"f\(index)",session:"fit",phase:.fit,
                reference:signal*100,sameSetupConfirmed:true,capture:capture(signal,signal))
            observations.append(point)
        }
        let holdoutSignals: [Double] = [1.1,1.5,2.0,2.5,2.9]
        for (index,signal) in holdoutSignals.enumerated() {
            let time = Double(index+4)
            let point = IOSCalibrationCorpus.Observation(id:"h\(index)",session:"holdout",phase:.holdout,
                reference:signal*100,sameSetupConfirmed:true,capture:capture(signal,time))
            observations.append(point)
        }
        let corpus=IOSCalibrationCorpus(physicalUnit:"phone",diffuser:"d",spectrum:"s",referenceInstrument:"meter",referenceCalibration:"record",basis:.ppfd,observations:observations)
        let id=UUID(),date=Date()
        func archive(_ points:[IOSReferenceCapture?],size:Int=3)->IOSMapArchive{.init(id:id,created:date,size:size,corpus:corpus,captures:points)}
        var points=[IOSReferenceCapture?](repeating:nil,count:9)
        points[0]=capture(2.5,10);points[8]=capture(1.5,9)
        let item=archive(points),grid=try XCTUnwrap(item.rebuild())
        XCTAssertEqual(grid.count,2)
        XCTAssertEqual(try XCTUnwrap(grid.cells[0]?.value),250,accuracy:1e-8)
        XCTAssertEqual(try XCTUnwrap(grid.mean),200,accuracy:1e-8)
        XCTAssertNil(grid.uniformity)
        XCTAssertNil(grid.cells[1])
        let restored=try JSONDecoder().decode(IOSMapArchive.self,from:JSONEncoder().encode(item))
        XCTAssertEqual(restored.id,id)
        XCTAssertEqual(restored.rebuild()?.count,2)
        XCTAssertNil(archive(points,size:4).rebuild())
        XCTAssertNil(archive(Array(repeating:nil,count:9)).rebuild())
        points[1]=capture(2.0,9);XCTAssertNil(archive(points).rebuild())
        points[1]=capture(4.0,11);XCTAssertNil(archive(points).rebuild())
        points[1]=capture(2.0,7);XCTAssertNil(archive(points).rebuild())
    }
}
