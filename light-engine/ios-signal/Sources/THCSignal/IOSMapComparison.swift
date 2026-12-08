import Foundation

/// Paired historical measurements only; no interpolation or comparison across calibration corpora.
public struct IOSMapComparison: Sendable {
    public struct Pair: Sendable {
        public let index:Int
        public let before:Double
        public let after:Double
        public var change:Double {after-before}
        public var percentChange:Double? {before>0 ? change/before*100:nil}
    }
    public let size:Int
    public let basis:IOSCalibrationCorpus.Basis
    public let pairs:[Pair]
    public let commonMaximum:Double
    public let beforeMean:Double
    public let afterMean:Double
    public var pairedMeanChange:Double {afterMean-beforeMean}
    public var pairedMeanPercentChange:Double? {beforeMean>0 ? pairedMeanChange/beforeMean*100:nil}
    public var coverage:Double {Double(pairs.count)/Double(size*size)}

    public init?(before:IOSMapArchive,after:IOSMapArchive,sameGeometryConfirmed:Bool){
        guard sameGeometryConfirmed,before.id != after.id,before.created<after.created,
              before.size==after.size,before.corpus.basis==after.corpus.basis,
              let a=before.rebuild(),let b=after.rebuild() else{return nil}
        let encoder=JSONEncoder();encoder.outputFormatting=[.sortedKeys]
        guard let x=try? encoder.encode(before.corpus),let y=try? encoder.encode(after.corpus),x==y else{return nil}
        // Both archives must use the same uninterrupted clock, with disjoint ordered captures.
        let earlier=before.captures.compactMap{$0?.accepted()?.end}
        let later=after.captures.compactMap{$0?.accepted()?.start}
        guard let end=earlier.max(),let start=later.min(),end<start else{return nil}
        var result=[Pair]()
        for i in a.cells.indices{
            if let old=a.cells[i]?.value,let new=b.cells[i]?.value{
                result.append(.init(index:i,before:old,after:new))
            }
        }
        guard !result.isEmpty,let oldMax=a.maximum,let newMax=b.maximum else{return nil}
        size=a.size;basis=a.basis;pairs=result;commonMaximum=max(oldMax,newMax)
        beforeMean=result.reduce(0){$0+$1.before/Double(result.count)}
        afterMean=result.reduce(0){$0+$1.after/Double(result.count)}
    }
}
