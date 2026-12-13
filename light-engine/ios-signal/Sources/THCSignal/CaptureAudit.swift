import Foundation

/// Bounded acquisition evidence, including failed captures. Never a light measurement.
/// No images, full EXIF dictionaries, serial numbers, or location are retained.
public struct CaptureAudit: Encodable, Sendable {
    public let schema = "thc-light-ios-capture-audit@1"
    public let status = "uncalibrated"
    public let hardware: String
    public let camera: String
    public private(set) var frameCallbacks = 0
    public private(set) var pixelFrames = 0
    public private(set) var acceptedFrames = 0
    public private(set) var completedWindows = 0
    public private(set) var exposureRequests = 0
    public private(set) var validAcknowledgments = 0
    public private(set) var invalidAcknowledgments = 0
    public private(set) var lastIssue: String?
    public private(set) var exposureTrail: [Exposure] = []
    public private(set) var lastFrame: Observation?

    public struct Observation: Encodable, Sendable {
        public let requested: Exposure
        public let locked: Exposure
        public let frameExif: Exposure
        public let encodedLuma: Double
        public let linearLuma: Double
        public let saturatedFraction: Double
        public let sampleCount: Int
    }
    public init(hardware: String, front: Bool) {
        self.hardware = String(hardware.prefix(128))
        self.camera = front ? "front" : "back"
    }
    private static func valid(_ value: Exposure) -> Bool {
        value.seconds.isFinite && value.seconds > 0 && value.iso.isFinite && value.iso > 0
    }
    public mutating func frameReceived() { frameCallbacks += 1 }
    public mutating func accepted() { acceptedFrames += 1 }
    public mutating func completed() { completedWindows += 1 }
    public mutating func issue(_ message: String) { lastIssue = message.isEmpty ? nil : String(message.prefix(512)) }
    public mutating func acknowledgment(valid: Bool) {
        if valid { validAcknowledgments += 1 } else { invalidAcknowledgments += 1 }
    }
    public mutating func requested(_ value: Exposure) {
        guard Self.valid(value) else { return }
        exposureRequests += 1
        exposureTrail.append(value)
        if exposureTrail.count > 16 { exposureTrail.removeFirst(exposureTrail.count - 16) }
    }
    /// Record only checked numeric summaries; invalid data cannot poison JSON export.
    @discardableResult public mutating func pixels(stats: FrameStats, requested: Exposure,
                                                  locked: Exposure, frameExif: Exposure) -> Bool {
        guard Self.valid(requested), Self.valid(locked), Self.valid(frameExif), stats.sampleCount > 0,
              [stats.meanEncodedLuma, stats.meanLinearR, stats.meanLinearG, stats.meanLinearB,
               stats.meanLinearLuma, stats.saturatedFraction].allSatisfy({ $0.isFinite && $0 >= 0 && $0 <= 1 })
        else { return false }
        pixelFrames += 1
        lastFrame = Observation(requested: requested, locked: locked, frameExif: frameExif,
            encodedLuma: stats.meanEncodedLuma, linearLuma: stats.meanLinearLuma,
            saturatedFraction: stats.saturatedFraction, sampleCount: stats.sampleCount)
        return true
    }
    public func json() -> String? {
        let encoder = JSONEncoder(); encoder.outputFormatting = [.sortedKeys]
        return (try? encoder.encode(self)).flatMap { String(data: $0, encoding: .utf8) }
    }
}
