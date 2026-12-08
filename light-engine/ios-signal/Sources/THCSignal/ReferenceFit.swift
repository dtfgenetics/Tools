import Foundation

/// Numerical reference fit only. The caller must establish independent captures and matching setup.
public struct ReferencePoint: Codable, Equatable, Sendable {
    public let signal: Double
    public let reference: Double
    public init(signal: Double, reference: Double) {
        self.signal = signal
        self.reference = reference
    }
    fileprivate var valid: Bool { signal.isFinite && signal > 0 && reference.isFinite && reference > 0 }
}

public struct ReferenceFit: Sendable {
    private let points: [ReferencePoint]
    public let mape: Double
    public let p95: Double
    public let maximumError: Double
    public var screened: Bool { mape <= 10 && p95 <= 15 }

    public init?(fit: [ReferencePoint], holdout: [ReferencePoint]) {
        guard (3...95).contains(fit.count), (5...97).contains(holdout.count),
              fit.count + holdout.count <= 100,
              fit.allSatisfy(\.valid), holdout.allSatisfy(\.valid),
              Set(holdout.map(\.signal)).count >= 3 else { return nil }
        let sorted = fit.sorted { $0.signal < $1.signal }
        guard zip(sorted, sorted.dropFirst()).allSatisfy({ $0.0.signal < $0.1.signal && $0.0.reference < $0.1.reference }) else { return nil }
        var errors: [Double] = []
        for point in holdout {
            guard let estimate = Self.interpolate(sorted, point.signal) else { return nil }
            let error = abs(estimate - point.reference) / point.reference * 100
            guard error.isFinite else { return nil }
            errors.append(error)
        }
        errors.sort()
        let mean = errors.reduce(0.0) { $0 + $1 / Double(errors.count) }
        guard mean.isFinite, let max = errors.last else { return nil }
        self.points = sorted
        self.mape = mean
        self.p95 = errors[Int(ceil(0.95 * Double(errors.count))) - 1]
        self.maximumError = max
    }

    /// Experimental estimates only; never extrapolate or use a failed fit.
    public func estimate(signal: Double) -> Double? {
        screened ? Self.interpolate(points, signal) : nil
    }

    private static func interpolate(_ points: [ReferencePoint], _ x: Double) -> Double? {
        guard x.isFinite, let first = points.first, let last = points.last,
              x >= first.signal, x <= last.signal else { return nil }
        for (a, b) in zip(points, points.dropFirst()) where x <= b.signal {
            let value = a.reference + (b.reference - a.reference) * ((x - a.signal) / (b.signal - a.signal))
            return value.isFinite ? value : nil
        }
        return nil
    }
}
