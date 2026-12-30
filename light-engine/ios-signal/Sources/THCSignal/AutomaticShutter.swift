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
    /// The current frame interval is not the slowest supported interval. Custom
    /// exposure may slow video delivery; retain the 250 ms diagnostic ceiling.
    public static func captureMaximum(formatMaximum: Double, slowestFrameDuration: Double) -> Double? {
        guard formatMaximum.isFinite, formatMaximum > 0,
              slowestFrameDuration.isFinite, slowestFrameDuration > 0 else { return nil }
        return min(0.25, formatMaximum, slowestFrameDuration)
    }
    /// Request an acknowledged hardware duration again; this never accepts a frame.
    /// A new acknowledgment and the unchanged matching checks are still required.
    public func retryLockedDuration(requested: Exposure, locked: Exposure, frame: Exposure,
                                    timestamp: Double, appliedAt: Double, custom: Bool, attempt: Int) -> Exposure? {
        guard attempt >= 0, attempt < 2,
              requested.seconds.isFinite, requested.seconds >= minimum, requested.seconds <= maximum,
              locked.seconds.isFinite, locked.seconds >= minimum, locked.seconds <= maximum,
              !exposureMatches(requested: requested, reported: locked, tolerance: 0.02),
              LockedFrameExposure.resolve(requested: Exposure(seconds: locked.seconds, iso: requested.iso),
                  locked: locked, frame: frame, timestamp: timestamp, appliedAt: appliedAt, custom: custom) != nil
        else { return nil }
        return Exposure(seconds: locked.seconds, iso: requested.iso)
    }
    /// Bounded hardware sensitivity step after the shutter reaches its limit.
    /// This changes acquisition, not calibration or the accepted signal floor.
    public static func nextISO(current: Double, minimum: Double, maximum: Double, increase: Bool) -> Double? {
        guard current.isFinite, minimum.isFinite, maximum.isFinite,
              minimum > 0, maximum >= minimum,
              current >= minimum, current <= maximum else { return nil }
        let next = increase ? current + min(current, maximum - current) : max(minimum, current / 2)
        return next != current ? next : nil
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
