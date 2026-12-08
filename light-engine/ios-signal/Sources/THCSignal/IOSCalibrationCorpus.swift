import Foundation

/// The existing processed BGRA diagnostic export. This is not RAW or physical irradiance.
public struct IOSReferenceCapture: Codable, Sendable {
    public let schema: String
    public let status: String
    public let hardware: String
    public let os: String
    public let camera: String
    public let width: Int
    public let height: Int
    public let samples: [CaptureSample]

    public struct Identity: Equatable, Sendable {
        public let hardware: String, os: String, camera: String
        public let width: Int, height: Int
        public let exposureSeconds: Double, iso: Double
    }

    /// Require an entire stable ten-frame window with a single reported setting.
    public func accepted() -> (identity: Identity, signal: Double, start: Double, end: Double)? {
        guard schema == "thc-light-ios-bgra-series@1", status == "uncalibrated",
              !hardware.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty, hardware != "unknown",
              !os.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
              ["front", "back"].contains(camera), width > 0, height > 0,
              samples.count == 10, let first = samples.first, let last = samples.last,
              first.exposureSeconds.isFinite, first.exposureSeconds > 0, first.exposureSeconds <= 0.25,
              first.iso.isFinite, first.iso > 0 else { return nil }
        var prior = -1.0
        for sample in samples {
            guard sample.timestampSeconds.isFinite, sample.timestampSeconds >= 0,
                  sample.timestampSeconds > prior,
                  sample.exposureSeconds == first.exposureSeconds, sample.iso == first.iso,
                  sample.relativeSignal.isFinite, sample.relativeSignal > 0 else { return nil }
            prior = sample.timestampSeconds
        }
        let mean = samples.reduce(0.0) { $0 + $1.relativeSignal / Double(samples.count) }
        guard mean.isFinite, mean > 0 else { return nil }
        let cv = (samples.reduce(0.0) { $0 + pow($1.relativeSignal / mean - 1, 2) } / 9).squareRoot()
        guard cv.isFinite, cv <= 0.02 else { return nil }
        let identity = Identity(hardware: hardware, os: os, camera: camera, width: width, height: height,
                                exposureSeconds: first.exposureSeconds, iso: first.iso)
        return (identity, mean, first.timestampSeconds, last.timestampSeconds)
    }
}

/// Local calibration evidence. Same-device/diffuser/source attestation remains a user responsibility.
public struct IOSCalibrationCorpus: Codable, Sendable {
    public enum Basis: String, Codable, Sendable { case ppfd, eppfd, lux }
    public enum Phase: String, Codable, Sendable { case fit, holdout }
    public struct Observation: Codable, Sendable {
        public let id: String, session: String
        public let phase: Phase
        public let reference: Double
        public let sameSetupConfirmed: Bool
        public let capture: IOSReferenceCapture
        public init(id: String, session: String, phase: Phase, reference: Double, sameSetupConfirmed: Bool, capture: IOSReferenceCapture) {
            self.id=id; self.session=session; self.phase=phase; self.reference=reference
            self.sameSetupConfirmed=sameSetupConfirmed; self.capture=capture
        }
    }
    public let physicalUnit: String, diffuser: String, spectrum: String
    public let referenceInstrument: String, referenceCalibration: String
    public let basis: Basis
    public let observations: [Observation]

    public init(physicalUnit: String, diffuser: String, spectrum: String, referenceInstrument: String, referenceCalibration: String, basis: Basis, observations: [Observation]) {
        self.physicalUnit=physicalUnit; self.diffuser=diffuser; self.spectrum=spectrum
        self.referenceInstrument=referenceInstrument; self.referenceCalibration=referenceCalibration
        self.basis=basis; self.observations=observations
    }

    private static func label(_ value: String) -> Bool {
        !value.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty && value.count <= 200
    }

    public func rebuild() -> (identity: IOSReferenceCapture.Identity, fit: ReferenceFit)? {
        guard [physicalUnit, diffuser, spectrum, referenceInstrument, referenceCalibration].allSatisfy(Self.label),
              (8...100).contains(observations.count) else { return nil }
        var identity: IOSReferenceCapture.Identity?
        var ids = Set<String>(), prior = -1.0, fitSession: String?
        var fit = [ReferencePoint](), holdout = [ReferencePoint]()
        for observation in observations {
            guard Self.label(observation.id), Self.label(observation.session),
                  ids.insert(observation.id).inserted, observation.sameSetupConfirmed,
                  observation.reference.isFinite, observation.reference > 0,
                  let capture = observation.capture.accepted(), capture.start > prior,
                  identity == nil || identity == capture.identity else { return nil }
            identity = capture.identity
            prior = capture.end
            let point = ReferencePoint(signal: capture.signal, reference: observation.reference)
            switch observation.phase {
            case .fit:
                guard holdout.isEmpty, fitSession == nil || fitSession == observation.session else { return nil }
                fitSession = observation.session
                fit.append(point)
            case .holdout:
                guard let fitSession, fitSession != observation.session else { return nil }
                holdout.append(point)
            }
        }
        guard let identity, let model = ReferenceFit(fit: fit, holdout: holdout) else { return nil }
        return (identity, model)
    }

    /// Rebuild evidence each time; never trust an imported score or extrapolate.
    public func estimate(capture: IOSReferenceCapture, physicalUnit: String, diffuser: String,
                         spectrum: String, sameSetupConfirmed: Bool) -> Double? {
        guard sameSetupConfirmed, physicalUnit == self.physicalUnit, diffuser == self.diffuser,
              spectrum == self.spectrum, let model = rebuild(), let window = capture.accepted(),
              model.identity == window.identity, window.start > (observations.last?.capture.samples.last?.timestampSeconds ?? .infinity)
        else { return nil }
        return model.fit.estimate(signal: window.signal)
    }
}
