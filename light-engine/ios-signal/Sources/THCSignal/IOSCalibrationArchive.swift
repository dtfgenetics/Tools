import Foundation

/// Completed calibration evidence is archived for review only, not live activation.
/// Rebuild numerical evidence after decoding; no cached score is trusted.
public struct IOSCalibrationArchive: Codable, Sendable, Identifiable {
    public static let maximumBytes = 2_000_000
    public let schema: String
    public let id: UUID
    public let savedAt: Date
    public let corpus: IOSCalibrationCorpus

    public init?(corpus: IOSCalibrationCorpus, savedAt: Date = Date(), id: UUID = UUID()) {
        guard savedAt.timeIntervalSinceReferenceDate.isFinite, corpus.rebuild() != nil else { return nil }
        self.schema = "thc-light-ios-calibration-archive@1"
        self.id = id
        self.savedAt = savedAt
        self.corpus = corpus
    }
    public var isValid: Bool {
        schema == "thc-light-ios-calibration-archive@1" &&
        savedAt.timeIntervalSinceReferenceDate.isFinite && corpus.rebuild() != nil
    }
    public func encoded() -> Data? {
        guard isValid, let data = try? JSONEncoder().encode(self), data.count <= Self.maximumBytes else { return nil }
        return data
    }
    public static func decode(_ data: Data) -> Self? {
        guard !data.isEmpty, data.count <= maximumBytes,
              let archive = try? JSONDecoder().decode(Self.self, from: data), archive.isValid else { return nil }
        return archive
    }
}
