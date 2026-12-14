import Foundation

/// Wire envelope consumed by the website's nativeCameraReading adapter.
/// Values are recomputed from evidence on both sides; no claimed PPFD is sent.
public struct NativeCameraPacket: Encodable, Sendable {
    public let schema: String
    public let id: String
    public let capturedAtEpochMs: Int64
    public let calibrationEvidence: IOSCalibrationCorpus
    public let capture: IOSReferenceCapture

    /// `capturedAt` must be recorded when the frame window completes, never
    /// replaced with delivery time when an archived report is forwarded.
    public init?(id: String = UUID().uuidString, capturedAt: Date,
                 now: Date = Date(), corpus: IOSCalibrationCorpus,
                 capture: IOSReferenceCapture, physicalUnit: String,
                 diffuser: String, spectrum: String, sameSetupConfirmed: Bool) {
        let age = now.timeIntervalSince(capturedAt)
        let epoch = capturedAt.timeIntervalSince1970 * 1000
        guard !id.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
              id.count <= 160, age.isFinite, age >= 0, age < 1.5,
              epoch.isFinite, epoch > 0, epoch < 8_640_000_000_000_000,
              corpus.basis == .ppfd, corpus.rebuild()?.fit.screened == true,
              let value = corpus.estimate(capture: capture, physicalUnit: physicalUnit,
                  diffuser: diffuser, spectrum: spectrum, sameSetupConfirmed: sameSetupConfirmed),
              value.isFinite, value >= 0, value <= 3000 else { return nil }
        if corpus.usesDeviceLock {
            guard let completed=capture.completedAtEpochMs,abs(Double(completed)-epoch) < 0.5 else { return nil }
        }
        self.schema=corpus.usesDeviceLock ? "thc-native-camera-reading@2" : "thc-native-camera-reading@1"
        self.id = id
        self.capturedAtEpochMs = corpus.usesDeviceLock ? capture.completedAtEpochMs! : Int64(epoch.rounded(.down))
        self.calibrationEvidence = corpus
        self.capture = capture
    }

    public func jsonData() throws -> Data { try JSONEncoder().encode(self) }
}
