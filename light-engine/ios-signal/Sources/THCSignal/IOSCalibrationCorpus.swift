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
    public let exposureBasis: String?
    public let processingVersion: String?
    public let physicalUnitID: String?
    public let captureSessionID: String?
    public let completedAtEpochMs: Int64?
    public let appliedAtSeconds: Double?
    public let requestedExposure: Exposure?
    public let exifEvidence: [FrameExposureEvidence]?

    public init(schema: String, status: String, hardware: String, os: String, camera: String,
                width: Int, height: Int, samples: [CaptureSample], exposureBasis: String? = nil,
                processingVersion: String? = nil, physicalUnitID: String? = nil, captureSessionID: String? = nil,
                completedAtEpochMs: Int64? = nil, appliedAtSeconds: Double? = nil,
                requestedExposure: Exposure? = nil, exifEvidence: [FrameExposureEvidence]? = nil) {
        self.schema=schema; self.status=status; self.hardware=hardware; self.os=os; self.camera=camera
        self.width=width; self.height=height; self.samples=samples; self.exposureBasis=exposureBasis
        self.processingVersion=processingVersion; self.physicalUnitID=physicalUnitID
        self.captureSessionID=captureSessionID; self.completedAtEpochMs=completedAtEpochMs
        self.appliedAtSeconds=appliedAtSeconds; self.requestedExposure=requestedExposure; self.exifEvidence=exifEvidence
    }

    public struct Identity: Equatable, Sendable {
        public let hardware: String, os: String, camera: String
        public let width: Int, height: Int
        public let exposureSeconds: Double, iso: Double
        public let schema: String, processingVersion: String?
    }

    /// Require an entire stable ten-frame window with a single reported setting.
    public func accepted() -> (identity: Identity, signal: Double, start: Double, end: Double)? {
        acceptedWindow(locked: false)
    }

    /// Separate acceptance: legacy evidence cannot be renamed into a locked calibration.
    public func acceptedLocked() -> (identity: Identity, signal: Double, start: Double, end: Double)? {
        acceptedWindow(locked: true)
    }

    private func acceptedWindow(locked: Bool) -> (identity: Identity, signal: Double, start: Double, end: Double)? {
        guard schema == (locked ? "thc-light-ios-locked-bgra-series@1" : "thc-light-ios-bgra-series@1"), status == "uncalibrated",
              !hardware.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty, hardware != "unknown",
              !os.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
              ["front", "back"].contains(camera), width > 0, height > 0,
              samples.count == 10, let first = samples.first, let last = samples.last,
              first.exposureSeconds.isFinite, first.exposureSeconds > 0, first.exposureSeconds <= 0.25,
              first.iso.isFinite, first.iso > 0 else { return nil }
        if locked {
            guard exposureBasis == "synchronized-device-lock@1", processingVersion == "ios-bgra-linear-luma@1",
                  let unit=physicalUnitID, UUID(uuidString:unit) != nil,
                  let session=captureSessionID, UUID(uuidString:session) != nil,
                  let epoch=completedAtEpochMs, epoch > 0, epoch < 8_640_000_000_000_000,
                  let applied=appliedAtSeconds, applied.isFinite, applied >= 0, applied <= first.timestampSeconds,
                  let requested=requestedExposure,
                  requested.seconds.isFinite,requested.seconds > 0,requested.seconds <= 0.25,
                  requested.iso.isFinite,requested.iso > 0,
                  exposureMatches(requested:requested, reported:Exposure(seconds:first.exposureSeconds,iso:first.iso),tolerance:0.02),
                  let exif=exifEvidence, exif.count == samples.count,
                  zip(exif,samples).allSatisfy({ e,s in e.timestampSeconds == s.timestampSeconds && e.exifSeconds.isFinite && e.exifSeconds > 0 && e.exifISO.isFinite && e.exifISO > 0 })
            else { return nil }
        } else if exposureBasis != nil && exposureBasis != "frame-exif@1" { return nil }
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
                                exposureSeconds: first.exposureSeconds, iso: first.iso,
                                schema:schema,processingVersion:locked ? processingVersion : nil)
        return (identity, mean, first.timestampSeconds, last.timestampSeconds)
    }
}

/// Local calibration evidence. Same-device/diffuser/source attestation remains a user responsibility.
public struct IOSCalibrationCorpus: Codable, Sendable {
    /// nil is the original same-clock/frame-EXIF corpus. V2 is locked capture only.
    public let schema: String?
    public var usesDeviceLock: Bool { schema == "thc-light-ios-calibration-corpus@2" }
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

    public init(physicalUnit: String, diffuser: String, spectrum: String, referenceInstrument: String, referenceCalibration: String, basis: Basis, observations: [Observation], schema: String? = nil) {
        self.schema=schema
        self.physicalUnit=physicalUnit; self.diffuser=diffuser; self.spectrum=spectrum
        self.referenceInstrument=referenceInstrument; self.referenceCalibration=referenceCalibration
        self.basis=basis; self.observations=observations
    }

    private static func label(_ value: String) -> Bool {
        !value.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty && value.count <= 200
    }

    public func rebuild() -> (identity: IOSReferenceCapture.Identity, fit: ReferenceFit)? {
        guard (schema == nil || usesDeviceLock),
              (!usesDeviceLock || UUID(uuidString:physicalUnit) != nil),
              [physicalUnit, diffuser, spectrum, referenceInstrument, referenceCalibration].allSatisfy(Self.label),
              (8...100).contains(observations.count) else { return nil }
        var identity: IOSReferenceCapture.Identity?
        var ids = Set<String>(), prior = -1.0, fitSession: String?
        var sessionEnds=[String:Double]()
        var fit = [ReferencePoint](), holdout = [ReferencePoint]()
        for observation in observations {
            guard Self.label(observation.id), Self.label(observation.session),
                  ids.insert(observation.id).inserted, observation.sameSetupConfirmed,
                  observation.reference.isFinite, observation.reference > 0,
                  let capture = accepted(observation.capture), let time=chronology(observation.capture), time.start > prior,
                  identity == nil || identity == capture.identity else { return nil }
            if usesDeviceLock,let session=observation.capture.captureSessionID {
                guard capture.start > (sessionEnds[session] ?? -1) else { return nil }
                sessionEnds[session]=capture.end
            }
            identity = capture.identity
            prior = time.end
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
              spectrum == self.spectrum, let model = rebuild(), let window = accepted(capture),
              model.identity == window.identity,
              let time=chronology(capture), let last=observations.last.flatMap({chronology($0.capture)}), time.start > last.end
        else { return nil }
        if usesDeviceLock {
            for old in observations where old.capture.captureSessionID == capture.captureSessionID {
                guard window.start > (accepted(old.capture)?.end ?? .infinity) else { return nil }
            }
            let low=observations.filter{$0.phase == .holdout}.compactMap{accepted($0.capture)?.signal}.min() ?? .infinity
            let high=observations.filter{$0.phase == .holdout}.compactMap{accepted($0.capture)?.signal}.max() ?? -.infinity
            guard window.signal >= low, window.signal <= high else { return nil }
        }
        return model.fit.estimate(signal: window.signal)
    }

    public func accepted(_ capture: IOSReferenceCapture) -> (identity: IOSReferenceCapture.Identity, signal: Double, start: Double, end: Double)? {
        if usesDeviceLock {
            guard capture.physicalUnitID == physicalUnit else { return nil }
            return capture.acceptedLocked()
        }
        guard schema == nil else { return nil }
        return capture.accepted()
    }

    /// V2 evidence uses window wall time across capture sessions/reboots. Local
    /// monotonic PTS is checked inside each window and never compared across boots.
    public func chronology(_ capture: IOSReferenceCapture) -> (start: Double,end: Double)? {
        guard let window=accepted(capture) else { return nil }
        if usesDeviceLock {
            guard let epoch=capture.completedAtEpochMs else { return nil }
            let end=Double(epoch), start=end-(window.end-window.start)*1000
            guard start.isFinite, start > 0 else { return nil }
            return (start,end)
        }
        return (window.start,window.end)
    }
}

public struct FrameExposureEvidence: Codable, Sendable {
    public let timestampSeconds: Double, exifSeconds: Double, exifISO: Double
    public init(timestampSeconds:Double,exifSeconds:Double,exifISO:Double) {
        self.timestampSeconds=timestampSeconds;self.exifSeconds=exifSeconds;self.exifISO=exifISO
    }
}
