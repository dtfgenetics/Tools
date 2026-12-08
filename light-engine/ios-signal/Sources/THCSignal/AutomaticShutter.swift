import Foundation

/// Fixed-ISO diagnostic shutter controller. Thresholds are provisional, not calibration.
public struct AutomaticShutter: Sendable {
    public let minimum: Double
    public let maximum: Double
    public init?(minimum: Double, maximum: Double) {
        guard minimum.isFinite, maximum.isFinite, minimum > 0,
              maximum >= minimum, maximum <= 0.25 else { return nil }
        self.minimum = minimum
        self.maximum = maximum
    }
    public enum Decision: Equatable, Sendable {
        case stay, adjust(Double), tooDark, tooBright, invalid
    }
    public func decide(seconds: Double, luma: Double, clipped: Bool) -> Decision {
        guard seconds.isFinite, seconds >= minimum, seconds <= maximum,
              luma.isFinite, luma >= 0, luma <= 1 else { return .invalid }
        if clipped || luma > 0.65 {
            let next = max(minimum, seconds / 2)
            return next < seconds ? .adjust(next) : .tooBright
        }
        if luma < 0.025 {
            let next = min(maximum, seconds * 2)
            return next > seconds ? .adjust(next) : .tooDark
        }
        return .stay
    }
}
