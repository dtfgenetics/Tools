import Foundation

/// Bounded camera-setting negotiation, never a light calibration or relaxed
/// measurement tolerance. A correction must be applied to the hardware before
/// a new CaptureSeries can accept frames against it.
public struct ExposureLockNegotiator: Sendable {
    private let minimum: Exposure
    private let maximum: Exposure
    public private(set) var corrections = 0

    public init?(minimum: Exposure, maximum: Exposure) {
        guard minimum.seconds.isFinite, maximum.seconds.isFinite,
              minimum.iso.isFinite, maximum.iso.isFinite,
              minimum.seconds > 0, minimum.iso > 0,
              maximum.seconds >= minimum.seconds, maximum.seconds <= 0.25,
              maximum.iso >= minimum.iso else { return nil }
        self.minimum = minimum; self.maximum = maximum
    }

    public mutating func correction(requested: Exposure, reported: Exposure) -> Exposure? {
        func supported(_ value: Exposure) -> Bool {
            value.seconds.isFinite && value.iso.isFinite &&
            value.seconds >= minimum.seconds && value.seconds <= maximum.seconds &&
            value.iso >= minimum.iso && value.iso <= maximum.iso
        }
        guard corrections < 2, supported(requested), supported(reported),
              !exposureMatches(requested: requested, reported: reported, tolerance: 0.02) else { return nil }
        corrections += 1
        return reported
    }
}
