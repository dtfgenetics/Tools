import Foundation

/// Processed BGRA diagnostics only, not physical units.
public struct CaptureSample: Codable, Sendable {
    public let timestampSeconds: Double
    public let exposureSeconds: Double
    public let iso: Double
    public let relativeSignal: Double
    public init(timestampSeconds: Double, exposureSeconds: Double, iso: Double, relativeSignal: Double) {
        self.timestampSeconds = timestampSeconds
        self.exposureSeconds = exposureSeconds
        self.iso = iso
        self.relativeSignal = relativeSignal
    }
}

public struct CaptureSeries: Sendable {
    public let target: Int
    public let requested: Exposure
    public private(set) var samples: [CaptureSample] = []
    public init?(target: Int = 10, requested: Exposure) {
        guard ((2...30).contains(target) || target == 64), requested.seconds.isFinite, requested.seconds > 0,
              requested.iso.isFinite, requested.iso > 0 else { return nil }
        self.target = target
        self.requested = requested
    }
    public var complete: Bool { samples.count == target }
    @discardableResult public mutating func append(_ sample: CaptureSample) -> Bool {
        guard !complete, sample.timestampSeconds.isFinite, sample.timestampSeconds >= 0,
              sample.exposureSeconds.isFinite, sample.exposureSeconds > 0,
              sample.iso.isFinite, sample.iso > 0,
              sample.relativeSignal.isFinite, sample.relativeSignal > 0,
              samples.last.map({sample.timestampSeconds > $0.timestampSeconds}) ?? true,
              exposureMatches(requested: requested,
                              reported: Exposure(seconds: sample.exposureSeconds, iso: sample.iso),
                              tolerance: 0.02) else { return false }
        samples.append(sample)
        return true
    }
}
