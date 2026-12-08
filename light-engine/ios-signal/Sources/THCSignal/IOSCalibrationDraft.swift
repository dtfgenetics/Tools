import Foundation

/// In-memory, same-clock evidence collection; no preinstalled calibration constants.
public struct IOSCalibrationDraft: Sendable {
    public let physicalUnit: String, diffuser: String, spectrum: String
    public let referenceInstrument: String, referenceCalibration: String
    public let basis: IOSCalibrationCorpus.Basis
    public let requested: Exposure
    public let front: Bool
    public private(set) var observations: [IOSCalibrationCorpus.Observation] = []
    public private(set) var phase: IOSCalibrationCorpus.Phase = .fit
    private let fitSession = UUID().uuidString
    private let validationSession = UUID().uuidString

    public init?(physicalUnit: String, diffuser: String, spectrum: String, referenceInstrument: String,
                 referenceCalibration: String, basis: IOSCalibrationCorpus.Basis, requested: Exposure, front: Bool) {
        guard [physicalUnit,diffuser,spectrum,referenceInstrument,referenceCalibration].allSatisfy({
            !$0.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty && $0.count <= 200
        }), requested.seconds.isFinite, requested.seconds > 0, requested.seconds <= 0.25,
        requested.iso.isFinite, requested.iso > 0, requested.iso <= Double(Float.greatestFiniteMagnitude) else { return nil }
        self.physicalUnit=physicalUnit; self.diffuser=diffuser; self.spectrum=spectrum
        self.referenceInstrument=referenceInstrument; self.referenceCalibration=referenceCalibration
        self.basis=basis; self.requested=requested; self.front=front
    }
    public var fitCount: Int { observations.filter { $0.phase == .fit }.count }
    public var holdoutCount: Int { observations.filter { $0.phase == .holdout }.count }

    public mutating func append(capture: IOSReferenceCapture, reference: Double, confirmed: Bool) -> Bool {
        guard observations.count < 100, phase != .fit || fitCount < 95,
              reference.isFinite, reference > 0, confirmed, let accepted=capture.accepted(),
              accepted.identity.camera == (front ? "front" : "back"),
              exposureMatches(requested: requested, reported: Exposure(seconds: accepted.identity.exposureSeconds, iso: accepted.identity.iso), tolerance: 0.02)
        else { return false }
        if let previous=observations.last {
            guard let old=previous.capture.accepted(), old.identity == accepted.identity, old.end < accepted.start else { return false }
        }
        if phase == .fit {
            guard observations.allSatisfy({ old in
                guard let signal=old.capture.accepted()?.signal else { return false }
                return (signal < accepted.signal && old.reference < reference) ||
                       (signal > accepted.signal && old.reference > reference)
            }) else { return false }
        }
        observations.append(.init(id:UUID().uuidString,session:phase == .fit ? fitSession : validationSession,
                                  phase:phase,reference:reference,sameSetupConfirmed:confirmed,capture:capture))
        return true
    }
    public mutating func beginHoldout() -> Bool {
        guard phase == .fit, fitCount >= 3 else { return false }
        phase = .holdout
        return true
    }
    public var corpus: IOSCalibrationCorpus {
        .init(physicalUnit:physicalUnit,diffuser:diffuser,spectrum:spectrum,referenceInstrument:referenceInstrument,
              referenceCalibration:referenceCalibration,basis:basis,observations:observations)
    }
}
