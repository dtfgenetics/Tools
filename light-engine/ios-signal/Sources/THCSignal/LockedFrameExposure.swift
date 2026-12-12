import Foundation

/// Relative diagnostics using a synchronized, acknowledged custom device lock.
/// Legacy EXIF ISO is retained as evidence, not assumed to equal sensor gain.
/// This basis must never be used with an EXIF-based calibration corpus.
public enum LockedFrameExposure {
    public static func resolve(requested: Exposure, locked: Exposure, frame: Exposure,
                               timestamp: Double, appliedAt: Double, custom: Bool) -> Exposure? {
        guard [requested, locked].allSatisfy({ $0.seconds.isFinite && $0.seconds > 0 && $0.seconds <= 0.25 && $0.iso.isFinite && $0.iso > 0 }),
              custom, timestamp.isFinite, appliedAt.isFinite, appliedAt >= 0,
              timestamp >= appliedAt,
              frame.seconds.isFinite, frame.seconds > 0,
              frame.iso.isFinite, frame.iso > 0,
              exposureMatches(requested: requested, reported: locked, tolerance: 0.02),
              exposureMatches(requested: locked,
                  reported: Exposure(seconds: frame.seconds, iso: locked.iso), tolerance: 0.02)
        else { return nil }
        return locked
    }
}
