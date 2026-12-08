import Foundation

/// Summary of a completed diagnostic window; never an absolute light measurement.
public struct RelativeWindow: Sendable {
    public let mean: Double
    public let minimum: Double
    public let maximum: Double
    public let count: Int

    public init?(_ values: [Double]) {
        guard (2...30).contains(values.count), values.allSatisfy({ $0.isFinite && $0 > 0 }),
              let minimum = values.min(), let maximum = values.max() else { return nil }
        let mean = values.reduce(0.0) { $0 + ($1 / Double(values.count)) }
        guard mean.isFinite, mean > 0 else { return nil }
        self.mean = mean
        self.minimum = minimum
        self.maximum = maximum
        self.count = values.count
    }
}
