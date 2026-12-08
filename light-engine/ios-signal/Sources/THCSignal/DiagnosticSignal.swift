import Foundation

/// Relative signal only, from processed BGRA video. Never a lux or PPFD reading.
/// The frame must be paired with actual per-frame exposure metadata by the caller.
public struct DiagnosticSignal: Sendable {
    public let stats: FrameStats
    public let relativeSignal: Double
}

public enum SignalDiagnostics {
    /// Restricts the upstream frame analyzer to checked dimensions and owned memory.
    /// Nil means invalid, clipped or black frame, not zero light.
    public static func analyze(
        bgra: [UInt8], width: Int, height: Int, bytesPerRow: Int,
        exposure: Exposure, border: Double = 0.1, step: Int = 4
    ) -> DiagnosticSignal? {
        guard let stats = frameStats(bgra: bgra, width: width, height: height, bytesPerRow: bytesPerRow, border: border, step: step) else { return nil }
        return signal(stats: stats, exposure: exposure)
    }

    /// Includes clipped and dark frames for exposure feedback, not measurement.
    public static func frameStats(bgra: [UInt8], width: Int, height: Int, bytesPerRow: Int,
                                  border: Double = 0.1, step: Int = 4) -> FrameStats? {
        guard width > 0, height > 0, width <= Int.max / 4,
              bytesPerRow >= width * 4, height <= Int.max / bytesPerRow,
              bgra.count >= height * bytesPerRow,
              border.isFinite, border >= 0, border < 0.5,
              step > 0, step <= max(width, height)
        else { return nil }
        let rect = FrameAnalyzer.cropRect(width: width, height: height, border: border)
        guard rect.x1 > rect.x0, rect.y1 > rect.y0 else { return nil }
        return bgra.withUnsafeBytes {
            FrameAnalyzer.analyzeBGRA(base: $0.baseAddress!, width: width, height: height,
                                     bytesPerRow: bytesPerRow, border: border, step: step)
        }
    }

    public static func signal(stats: FrameStats, exposure: Exposure) -> DiagnosticSignal? {
        guard exposure.seconds.isFinite, exposure.seconds > 0,
              exposure.iso.isFinite, exposure.iso > 0,
              exposure.normalized.isFinite, exposure.normalized > 0 else { return nil }
        // Conservative diagnostic thresholds, not measured sensor limits.
        guard stats.sampleCount > 0, stats.saturatedFraction == 0,
              stats.meanLinearLuma.isFinite, stats.meanLinearLuma > 0
        else { return nil }
        let signal = Signal.methodA(meanLinear: stats.meanLinearLuma, exposure: exposure)
        guard signal.isFinite, signal > 0 else { return nil }
        return DiagnosticSignal(stats: stats, relativeSignal: signal)
    }
}
