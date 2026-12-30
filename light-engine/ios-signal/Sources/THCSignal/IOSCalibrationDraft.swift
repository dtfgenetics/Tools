import Foundation

/// In-memory, same-clock evidence collection; no preinstalled calibration constants.
public struct IOSCalibrationDraft: Sendable {
    public let physicalUnit: String, diffuser: String, spectrum: String
    public let referenceInstrument: String, referenceCalibration: String
    public let basis: IOSCalibrationCorpus.Basis
    public let requested: Exposure
    public let front: Bool
    public let usesDeviceLock: Bool
    public private(set) var observations: [IOSCalibrationCorpus.Observation] = []
    public private(set) var phase: IOSCalibrationCorpus.Phase = .fit
    private let fitSession = UUID().uuidString
    private let validationSession = UUID().uuidString

    public init?(physicalUnit: String, diffuser: String, spectrum: String, referenceInstrument: String,
                 referenceCalibration: String, basis: IOSCalibrationCorpus.Basis, requested: Exposure, front: Bool,
                 usesDeviceLock: Bool = false) {
        guard [physicalUnit,diffuser,spectrum,referenceInstrument,referenceCalibration].allSatisfy({
            !$0.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty && $0.count <= 200
        }), requested.seconds.isFinite, requested.seconds > 0, requested.seconds <= 0.25,
        requested.iso.isFinite, requested.iso > 0, requested.iso <= Double(Float.greatestFiniteMagnitude) else { return nil }
        self.physicalUnit=physicalUnit; self.diffuser=diffuser; self.spectrum=spectrum
        self.referenceInstrument=referenceInstrument; self.referenceCalibration=referenceCalibration
        guard !usesDeviceLock || UUID(uuidString:physicalUnit) != nil else { return nil }
        self.basis=basis; self.requested=requested; self.front=front; self.usesDeviceLock=usesDeviceLock
    }
    public var fitCount: Int { observations.filter { $0.phase == .fit }.count }
    public var holdoutCount: Int { observations.filter { $0.phase == .holdout }.count }

    public mutating func append(capture: IOSReferenceCapture, reference: Double, confirmed: Bool) -> Bool {
        guard observations.count < 100, phase != .fit || fitCount < 95,
              reference.isFinite, reference > 0, confirmed, let accepted=corpus.accepted(capture),
              accepted.identity.camera == (front ? "front" : "back"),
              exposureMatches(requested: requested, reported: Exposure(seconds: accepted.identity.exposureSeconds, iso: accepted.identity.iso), tolerance: 0.02)
        else { return false }
        if let previous=observations.last {
            guard let old=corpus.accepted(previous.capture), old.identity == accepted.identity,
                  let before=corpus.chronology(previous.capture), let after=corpus.chronology(capture), before.end < after.start else { return false }
        }
        if phase == .fit {
            guard observations.allSatisfy({ old in
                guard let signal=corpus.accepted(old.capture)?.signal else { return false }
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
              referenceCalibration:referenceCalibration,basis:basis,observations:observations,
              schema:usesDeviceLock ? "thc-light-ios-calibration-corpus@2" : nil)
    }

    /// Explicit activation of rebuilt same-phone evidence, never a saved score.
    public init?(profile: IOSPhoneProfile) {
        guard profile.isValid, let model=profile.corpus.rebuild() else { return nil }
        let c=profile.corpus
        self.physicalUnit=c.physicalUnit;self.diffuser=c.diffuser;self.spectrum=c.spectrum
        self.referenceInstrument=c.referenceInstrument;self.referenceCalibration=c.referenceCalibration
        self.basis=c.basis;self.requested=Exposure(seconds:model.identity.exposureSeconds,iso:model.identity.iso)
        self.front=model.identity.camera == "front";self.usesDeviceLock=true
        self.observations=c.observations;self.phase = .holdout
    }
}
