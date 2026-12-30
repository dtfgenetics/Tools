import Foundation

/// Historical maps retain source captures, not a trusted list of measured numbers.
public struct IOSMapArchive: Codable, Sendable, Identifiable {
    public let schema: String
    public let id: UUID
    public let created: Date
    public let size: Int
    public let corpus: IOSCalibrationCorpus
    public let captures: [IOSReferenceCapture?]

    public init(id: UUID, created: Date, size: Int, corpus: IOSCalibrationCorpus, captures: [IOSReferenceCapture?]) {
        schema="thc-light-ios-map-archive@1";self.id=id;self.created=created;self.size=size;self.corpus=corpus;self.captures=captures
    }

    /// Rebuild historical results from evidence. This never activates a live calibration.
    public func rebuild() -> IOSMeasuredGrid? {
        guard schema=="thc-light-ios-map-archive@1", created.timeIntervalSinceReferenceDate.isFinite,
              var grid=IOSMeasuredGrid(size:size,basis:corpus.basis), captures.count==grid.cells.count,
              let model=corpus.rebuild(),model.fit.screened else{return nil}
        var points=[(index:Int,value:Double,start:Double,end:Double)]()
        for (index,capture) in captures.enumerated(){
            guard let capture else{continue}
            guard let window=corpus.accepted(capture),
                  let value=corpus.estimate(capture:capture,physicalUnit:corpus.physicalUnit,diffuser:corpus.diffuser,spectrum:corpus.spectrum,sameSetupConfirmed:true) else{return nil}
            points.append((index,value,window.start,window.end))
        }
        guard !points.isEmpty else{return nil}
        for p in points.sorted(by:{$0.start<$1.start}){
            guard grid.arm(p.index),grid.record(value:p.value,start:p.start,end:p.end) else{return nil}
        }
        return grid
    }
}
