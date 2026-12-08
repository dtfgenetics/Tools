import Foundation

/// Measured cells only. A grid is tied to one confirmed setup and capture session.
public struct IOSMeasuredGrid: Sendable {
    public struct Cell: Codable, Sendable {
        public let value: Double
        public let timestamp: Double
    }
    public let size: Int
    public let basis: IOSCalibrationCorpus.Basis
    public private(set) var cells: [Cell?]
    public private(set) var armed: Int?
    private var lastTimestamp = -1.0

    public init?(size: Int,basis: IOSCalibrationCorpus.Basis) {
        guard size == 3 || size == 5 else {return nil}
        self.size=size; self.basis=basis; cells=Array(repeating:nil,count:size*size)
    }
    public mutating func arm(_ index:Int)->Bool {
        guard cells.indices.contains(index),armed == nil else{return false}
        armed=index;return true
    }
    public mutating func cancel(){armed=nil}
    public mutating func record(value:Double,start:Double,end:Double)->Bool {
        guard let index=armed,value.isFinite,value>=0,value<=1e9,
              start.isFinite,end.isFinite,start>=0,end>start,start>lastTimestamp else{return false}
        cells[index]=Cell(value:value,timestamp:end);lastTimestamp=end;armed=nil;return true
    }
    public var count:Int {cells.compactMap{$0}.count}
    public var minimum:Double? {cells.compactMap{$0?.value}.min()}
    public var maximum:Double? {cells.compactMap{$0?.value}.max()}
    public var mean:Double? {
        let values=cells.compactMap{$0?.value}
        return values.isEmpty ? nil : values.reduce(0,+)/Double(values.count)
    }
    public var uniformity:Double? {
        guard count==cells.count,let minimum,let mean,mean>0 else{return nil}
        return minimum/mean
    }
}
