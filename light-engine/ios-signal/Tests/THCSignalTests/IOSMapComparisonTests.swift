import XCTest
@testable import THCSignal
final class IOSMapComparisonTests:XCTestCase {
    func testPairedComparison()throws{
        func capture(_ signal:Double,_ time:Double)->IOSReferenceCapture{
            let samples:[CaptureSample]=(0..<10).map{ i in
                CaptureSample(timestampSeconds:time+Double(i)*0.01,exposureSeconds:0.01,iso:100,relativeSignal:signal)
            }
            return .init(schema:"thc-light-ios-bgra-series@1",status:"uncalibrated",hardware:"test",os:"test",camera:"back",width:1280,height:720,samples:samples)
        }
        var observations:[IOSCalibrationCorpus.Observation]=[]
        let signals:[Double]=[1,2,3,1.1,1.5,2,2.5,2.9]
        for (i,v) in signals.enumerated(){
            let phase:IOSCalibrationCorpus.Phase=i<3 ? .fit:.holdout
            observations.append(.init(id:String(i),session:i<3 ? "fit":"holdout",phase:phase,reference:v*100,sameSetupConfirmed:true,capture:capture(v,Double(i+1))))
        }
        func evidence(_ diffuser:String)->IOSCalibrationCorpus{
            .init(physicalUnit:"phone",diffuser:diffuser,spectrum:"lamp",referenceInstrument:"meter",referenceCalibration:"record",basis:.ppfd,observations:observations)
        }
        let corpus=evidence("d")
        func archive(_ cells:[(Int,Double,Double)],_ date:Double,corpus:IOSCalibrationCorpus,size:Int=3)->IOSMapArchive {
            var points=[IOSReferenceCapture?](repeating:nil,count:size*size)
            for (i,v,t) in cells{points[i]=capture(v,t)}
            return .init(id:UUID(),created:Date(timeIntervalSince1970:date),size:size,corpus:corpus,captures:points)
        }
        let a=archive([(0,1.5,9),(4,2,10),(7,3,11)],100,corpus:corpus)
        let b=archive([(0,2,12),(4,2.5,13),(8,1,14)],200,corpus:corpus)
        let c=try XCTUnwrap(IOSMapComparison(before:a,after:b,sameGeometryConfirmed:true))
        XCTAssertEqual(c.pairs.count,2)
        XCTAssertEqual(c.beforeMean,175,accuracy:1e-8)
        XCTAssertEqual(c.afterMean,225,accuracy:1e-8)
        XCTAssertEqual(c.pairedMeanChange,50,accuracy:1e-8)
        XCTAssertEqual(try XCTUnwrap(c.pairedMeanPercentChange),100*50/175.0,accuracy:1e-8)
        XCTAssertEqual(c.commonMaximum,300,accuracy:1e-8)
        XCTAssertEqual(c.coverage,2.0/9,accuracy:1e-8)
        XCTAssertNil(IOSMapComparison(before:a,after:b,sameGeometryConfirmed:false))
        XCTAssertNil(IOSMapComparison(before:b,after:a,sameGeometryConfirmed:true))
        XCTAssertNil(IOSMapComparison(before:a,after:a,sameGeometryConfirmed:true))
        XCTAssertNil(IOSMapComparison(before:a,after:archive([(0,2,10)],200,corpus:corpus),sameGeometryConfirmed:true))
        XCTAssertNil(IOSMapComparison(before:a,after:archive([(8,2,12)],200,corpus:corpus),sameGeometryConfirmed:true))
        XCTAssertNil(IOSMapComparison(before:a,after:archive([(0,2,12)],200,corpus:evidence("different")),sameGeometryConfirmed:true))
        XCTAssertNil(IOSMapComparison(before:a,after:archive([(0,2,12)],200,corpus:corpus,size:5),sameGeometryConfirmed:true))
    }
}
