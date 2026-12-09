import Foundation

public struct BayerCharacterizationFrame: Codable, Equatable, Sendable {
    public let schema: String, status: String, camera: String, os: String, hardware: String
    public let captureID: UUID
    public let monotonicSeconds: Double
    public let pixelFormat: UInt32
    public let width: Int, height: Int, bytesPerRow: Int
    public let exposureSeconds: Double, iso: Double
    public let storageWordStatistics: [BayerWordStats]
    public let physicalUnitsPermitted: Bool, physicalDeviceValidated: Bool

    fileprivate var valid: Bool {
        guard schema == "thc-light-ios-bayer-storage@1", status == "uncalibrated-storage-word-diagnostic",
              camera == "rear-wide", !os.isEmpty, !hardware.isEmpty, hardware != "unknown",
              monotonicSeconds.isFinite, monotonicSeconds > 0, pixelFormat != 0,
              width >= 2, width <= 16384, height >= 2, height <= 16384,
              bytesPerRow >= width*2, bytesPerRow <= 131072,
              exposureSeconds.isFinite, exposureSeconds > 0, exposureSeconds <= 0.255,
              iso.isFinite, iso > 0, iso <= 102000,
              !physicalUnitsPermitted, !physicalDeviceValidated, storageWordStatistics.count == 4 else { return false }
        return storageWordStatistics.enumerated().allSatisfy { i, s in
            let row=i/2, col=i%2
            let expected=((height-1-row)/16+1)*((width-1-col)/16+1)
            return s.rowParity==row && s.columnParity==col && s.count==expected &&
                s.meanStoredWord.isFinite && s.minimumStoredWord<=s.maximumStoredWord &&
                s.meanStoredWord>=Double(s.minimumStoredWord) && s.meanStoredWord<=Double(s.maximumStoredWord)
        }
    }

    fileprivate func compatible(_ other: Self) -> Bool {
        hardware==other.hardware && os==other.os && camera==other.camera &&
        pixelFormat==other.pixelFormat && width==other.width && height==other.height &&
        bytesPerRow==other.bytesPerRow &&
        storageWordStatistics.map(\.count)==other.storageWordStatistics.map(\.count)
    }
}

public struct BayerCharacterization: Sendable {
    public let shortSeconds: Double, longSeconds: Double, requestedISO: Double
    public private(set) var frames: [BayerCharacterizationFrame] = []
    public init?(shortSeconds:Double,longSeconds:Double,iso:Double,sameSetupConfirmed:Bool) {
        guard sameSetupConfirmed, shortSeconds.isFinite, longSeconds.isFinite, iso.isFinite,
              shortSeconds>=0.000001, longSeconds<=0.25, longSeconds>=1.5*shortSeconds,
              iso>0, iso<=100000 else{return nil}
        self.shortSeconds=shortSeconds;self.longSeconds=longSeconds;self.requestedISO=iso
    }
    public var complete: Bool {frames.count==12}
    public var nextSeconds: Double {frames.count<6 ? shortSeconds:longSeconds}
    public var nextDark: Bool {frames.count%6<3}
    public var nextInstruction: String {
        if complete {return "Series complete"}
        return (nextDark ? "Cover lens completely" : "Expose to unchanged light") +
            " · " + (frames.count<6 ? "short":"long") + " shutter · capture " + String(frames.count%3+1) + " of 3"
    }
    @discardableResult public mutating func append(_ frame:BayerCharacterizationFrame)->Bool {
        guard !complete, frame.valid,
              abs(frame.exposureSeconds-nextSeconds)<=nextSeconds*0.02,
              abs(frame.iso-requestedISO)<=requestedISO*0.02,
              !frames.contains(where:{$0.captureID==frame.captureID}) else{return false}
        if let first=frames.first, !first.compatible(frame){return false}
        if let last=frames.last, frame.monotonicSeconds<=last.monotonicSeconds{return false}
        frames.append(frame);return true
    }
    public struct Parity: Codable, Sendable {
        public let rowParity:Int, columnParity:Int
        public let shortDarkMedian:Double, longDarkMedian:Double
        public let shortDifference:Double, longDifference:Double
        public let observedRatio:Double?, expectedExposureRatio:Double
        public let relativeRatioDeviationPercent:Double?
        public let shortLightRange:Double, longLightRange:Double
    }
    public struct Report: Encodable, Sendable {
        public let schema="thc-light-ios-bayer-characterization@1"
        public let status="storage-word-diagnostic-not-calibration"
        public let sameSetupOperatorConfirmed=true
        public let physicalUnitsPermitted=false
        public let physicalDeviceValidated=false
        public let frames:[BayerCharacterizationFrame]
        public let parities:[Parity]
    }
    public func report()->Report? {
        guard complete else{return nil}
        func med(_ a:[Double])->Double {a.sorted()[a.count/2]}
        func values(_ group:Int,_ parity:Int)->[Double] {
            frames[(group*3)..<(group*3+3)].map{$0.storageWordStatistics[parity].meanStoredWord}
        }
        let ratio=med(frames[9..<12].map(\.exposureSeconds))/med(frames[3..<6].map(\.exposureSeconds))
        var results:[Parity]=[]
        for i in 0..<4 {
            let d1=med(values(0,i)),d2=med(values(2,i))
            let light1=values(1,i),light2=values(3,i)
            let s1=med(light1)-d1,s2=med(light2)-d2
            let observed:Double?=(s1>0 && s2>0) ? s2/s1:nil
            results.append(.init(rowParity:i/2,columnParity:i%2,shortDarkMedian:d1,longDarkMedian:d2,
                shortDifference:s1,longDifference:s2,observedRatio:observed,expectedExposureRatio:ratio,
                relativeRatioDeviationPercent:observed.map{100*($0/ratio-1)},
                shortLightRange:light1.max()!-light1.min()!,longLightRange:light2.max()!-light2.min()!))
        }
        return .init(frames:frames,parities:results)
    }
}
