import Foundation
import AVFoundation
import ImageIO
import CoreVideo
import THCSignal
import Darwin
import Combine

/// EXIF extraction follows the public MIT Canopy CameraFormat.exif pattern;
/// Copyright (c) 2026 Waleed Rizwan; see light-engine/ios-signal/LICENSE.canopy.
/// Independently implemented capture/session state machine, without a proprietary meter.
final class CameraDiagnostics: ObservableObject {
    static func hardwareModel() -> String { CameraWorker.hardwareModel() }
    @Published var status = "Ready"
    @Published private(set) var running = false
    @Published private(set) var awaitingPermission = false
    @Published private(set) var report: String?
    @Published private(set) var captureEvidence: String?
    private let worker = CameraWorker()
    private var generation = UUID()

    func start(front: Bool, seconds: Double, iso: Double, continuous: Bool = true, automatic: Bool = true, temporal: Bool = false, synchronized: Bool = false) {
        guard !running, (!temporal || (!continuous && !automatic && !synchronized)), seconds.isFinite, seconds > 0, seconds <= 0.25,
              iso.isFinite, iso > 0, iso <= Double(Float.greatestFiniteMagnitude) else { status = "Invalid diagnostic exposure or ISO."; return }
        let token = UUID()
        generation = token; awaitingPermission = AVCaptureDevice.authorizationStatus(for: .video) == .notDetermined
        running = true; report = nil; captureEvidence = nil; status = "Requesting camera…"
        AVCaptureDevice.requestAccess(for: .video) { [weak self] granted in
            DispatchQueue.main.async {
                guard let self = self, self.generation == token, self.running else { return }
                self.awaitingPermission = false
                guard granted else { self.status = "Camera permission denied. Enable access in Settings."; self.running = false; return }
                self.worker.start(front: front, exposure: Exposure(seconds: seconds, iso: iso), continuous: continuous, automatic: automatic, temporal: temporal, synchronized: synchronized) { [weak self] message, result, finished, evidence in
                    DispatchQueue.main.async {
                        guard let self = self, self.generation == token else { return }
                        self.status = message
                        self.captureEvidence = evidence
                        if let result = result { self.report = result }
                        else if !finished { self.report = nil }
                        if finished { self.running = false }
                    }
                }
            }
        }
    }
    func stop() {
        guard running else { return }
        generation = UUID(); awaitingPermission = false; running = false; status = "Capture stopped; incomplete series discarded."
        worker.stop()
    }
}

private final class CameraWorker: NSObject, AVCaptureVideoDataOutputSampleBufferDelegate {
    typealias Update = (String, String?, Bool, String?) -> Void
    private let queue = DispatchQueue(label: "com.dtfgenetics.lightlab.camera")
    private var session: AVCaptureSession?
    private var output: AVCaptureVideoDataOutput?
    private var device: AVCaptureDevice?
    private var series: CaptureSeries?
    private var update: Update?
    private var token = UUID()
    private var ready = false
    private var continuous = false
    private var temporal = false
    private var usesDeviceLock = false
    private var shutter: AutomaticShutter?
    private var durationRetries = 0
    private var acknowledgmentRetries = 0
    private var exposureSyncTime: CMTime?
    private var exifEvidence: [FrameExposureEvidence] = []
    private var startedAt = DispatchTime.now()
    private var lastWindowAt = DispatchTime.now()
    private var lastTimestamp = -1.0
    private var frameLayout: (width: Int, height: Int, stride: Int)?
    private var lastFrameIssue = "No video frames received."
    private var audit: CaptureAudit?

    private func emit(_ message: String, _ result: String?, _ finished: Bool) {
        audit?.issue(lastFrameIssue)
        update?(message, result, finished, audit?.json())
    }

    private func rejectFrame(_ reason: String) {
        // Keep the reason in the final watchdog error, without logging image data.
        lastFrameIssue = reason
    }

    func start(front: Bool, exposure: Exposure, continuous: Bool, automatic: Bool, temporal: Bool, synchronized: Bool, update: @escaping Update) {
        queue.async {
            self.cleanup()
            self.token = UUID()
            let current = self.token
            self.update = update
            self.audit = CaptureAudit(hardware: Self.hardwareModel(), front: front)
            self.continuous = continuous
            self.temporal = temporal
            self.usesDeviceLock = automatic || synchronized
            self.startedAt = .now()
            self.lastWindowAt = self.startedAt
            self.lastFrameIssue = "No video frames received."
            guard let device = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: front ? .front : .back),
                  device.isExposureModeSupported(.custom) else {
                self.finish("Selected camera does not support manual exposure."); return
            }
            self.device = device
            let s = AVCaptureSession()
            let out = AVCaptureVideoDataOutput()
            self.session = s; self.output = out
            do {
                let input = try AVCaptureDeviceInput(device: device)
                s.beginConfiguration()
                if s.canSetSessionPreset(.hd1280x720) { s.sessionPreset = .hd1280x720 }
                guard s.canAddInput(input) else {
                    s.commitConfiguration(); self.finish("Camera input unsupported."); return
                }
                s.addInput(input)
                guard s.canAddOutput(out) else {
                    s.commitConfiguration(); self.finish("Camera video output unsupported."); return
                }
                out.videoSettings = [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA]
                out.alwaysDiscardsLateVideoFrames = true
                out.setSampleBufferDelegate(self, queue: self.queue)
                s.addOutput(out)
                if let c = out.connection(with: .video), c.isVideoStabilizationSupported { c.preferredVideoStabilizationMode = .off }
                s.commitConfiguration()
                s.startRunning()
                guard s.isRunning else { self.finish("Camera session did not start."); return }
                let format = device.activeFormat
                var selected = exposure
                if automatic {
                    let slowestFrame = format.videoSupportedFrameRateRanges.map { $0.maxFrameDuration.seconds }
                        .filter { $0.isFinite && $0 > 0 }.max() ?? 0
                    guard let maximum = AutomaticShutter.captureMaximum(formatMaximum: format.maxExposureDuration.seconds,
                                                                         slowestFrameDuration: slowestFrame),
                          let controller = AutomaticShutter(minimum: format.minExposureDuration.seconds, maximum: maximum) else {
                        self.finish("Automatic exposure unavailable on this camera."); return
                    }
                    self.shutter = controller
                    selected.seconds = min(controller.maximum, max(controller.minimum, exposure.seconds))
                    selected.iso = Double(format.minISO)
                }
                // Shutter decisions use the bounded requested value rather than noisy EXIF values.
                guard selected.seconds >= format.minExposureDuration.seconds,
                      selected.seconds <= format.maxExposureDuration.seconds,
                      selected.iso >= Double(format.minISO), selected.iso <= Double(format.maxISO),
                      let initial = CaptureSeries(target: temporal ? 64 : 10, requested: selected) else {
                    self.finish("Requested exposure or ISO outside active camera format."); return
                }
                self.series = initial
                self.audit?.requested(selected)
                try device.lockForConfiguration()
                if format.isVideoHDRSupported {
                    device.automaticallyAdjustsVideoHDREnabled = false
                    device.isVideoHDREnabled = false
                }
                if device.isLowLightBoostSupported { device.automaticallyEnablesLowLightBoostWhenAvailable = false }
                // Fixed gains when supported; otherwise reject rather than mix variable color processing.
                guard device.isWhiteBalanceModeSupported(.locked) else {
                    device.unlockForConfiguration(); self.finish("Locked white balance unavailable."); return
                }
                device.setWhiteBalanceModeLocked(with: .init(redGain: 1, greenGain: 1, blueGain: 1), completionHandler: nil)
                device.setExposureModeCustom(duration: CMTime(seconds: selected.seconds, preferredTimescale: 1_000_000_000),
                                             iso: Float(selected.iso)) { syncTime in
                    self.queue.async { self.exposureApplied(syncTime, token: current) }
                }
                device.unlockForConfiguration()
                self.emit("Collecting matching frames…", nil, false)
                self.watchdog(current)
            } catch { self.finish("Camera setup failed: " + error.localizedDescription) }
        }
    }

    // Bounded diagnostic session and no indefinitely stale live readings.
    private func watchdog(_ current: UUID) {
        queue.asyncAfter(deadline: .now() + 1) {
            guard self.token == current, self.session != nil else { return }
            let now = DispatchTime.now().uptimeNanoseconds
            if now - self.lastWindowAt.uptimeNanoseconds >= 15_000_000_000 {
                self.finish("No fresh matching frames. " + self.lastFrameIssue)
            } else if now - self.startedAt.uptimeNanoseconds >= 300_000_000_000 {
                self.finish("Diagnostic session ended. Start again to continue.")
            } else {
                self.watchdog(current)
            }
        }
    }

    func stop() { queue.async { self.cleanup() } }

    private func cleanup() {
        token = UUID(); ready = false; frameLayout = nil; lastTimestamp = -1; shutter = nil
        exposureSyncTime = nil; durationRetries = 0; acknowledgmentRetries = 0
        exifEvidence = []
        output?.setSampleBufferDelegate(nil, queue: nil)
        if let session = session, session.isRunning { session.stopRunning() }
        output = nil; session = nil; device = nil; series = nil; update = nil; audit = nil
    }
    private func finish(_ message: String, result: String? = nil) {
        let callback = update
        audit?.issue(message)
        let evidence = audit?.json()
        cleanup()
        callback?(message, result, true, evidence)
    }

    func captureOutput(_ output: AVCaptureOutput, didOutput sampleBuffer: CMSampleBuffer, from connection: AVCaptureConnection) {
        guard self.output === output else { return }
        audit?.frameReceived()
        guard ready else { rejectFrame("Waiting for the camera exposure to settle."); return }
        guard var series = series, let device = device,
              let buffer = CMSampleBufferGetImageBuffer(sampleBuffer),
              CVPixelBufferGetPixelFormatType(buffer) == kCVPixelFormatType_32BGRA else {
            rejectFrame("Camera did not provide the required BGRA video format."); return
        }
        // The completion timestamp is on the input device clock; video PTS is
        // on the session clock. Never negotiate from an older in-flight frame.
        let presentation = CMSampleBufferGetPresentationTimeStamp(sampleBuffer)
        guard let applied = exposureSyncTime, let inputClock = connection.inputPorts.first?.clock,
              let sessionClock = session?.synchronizationClock else {
            rejectFrame("Camera exposure synchronization unavailable."); return
        }
        let synchronized = CMSyncConvertTime(applied, from: inputClock, to: sessionClock)
        guard synchronized.seconds.isFinite, presentation.seconds.isFinite,
              CMTimeCompare(presentation, synchronized) >= 0 else {
            rejectFrame("Waiting for a frame with the applied exposure."); return
        }
        guard
              let attachments = CMCopyDictionaryOfAttachments(allocator: nil, target: sampleBuffer,
                   attachmentMode: kCMAttachmentMode_ShouldPropagate) as? [String: Any],
              let exif = attachments[kCGImagePropertyExifDictionary as String] as? [String: Any],
              let seconds = (exif[kCGImagePropertyExifExposureTime as String] as? NSNumber)?.doubleValue,
              let iso = (exif[kCGImagePropertyExifISOSpeedRatings as String] as? [NSNumber])?.first?.doubleValue
        else { rejectFrame("Per-frame exposure time or ISO metadata unavailable."); return }
        let timestamp = presentation.seconds
        guard timestamp.isFinite, timestamp > lastTimestamp else {
            rejectFrame("Camera frame timestamp is invalid or repeated."); return
        }
        let frameExposure = Exposure(seconds: seconds, iso: iso)
        let resolved = !usesDeviceLock ? frameExposure : LockedFrameExposure.resolve(
            requested: series.requested, locked: Exposure(seconds: device.exposureDuration.seconds, iso: Double(device.iso)),
            frame: frameExposure, timestamp: timestamp, appliedAt: synchronized.seconds,
            custom: device.exposureMode == .custom)
        guard let measuredExposure = resolved,
              exposureMatches(requested: series.requested, reported: measuredExposure, tolerance: 0.02) else {
            if let retry = shutter?.retryLockedDuration(requested: series.requested,
                locked: Exposure(seconds: device.exposureDuration.seconds, iso: Double(device.iso)),
                frame: frameExposure, timestamp: timestamp, appliedAt: synchronized.seconds,
                custom: device.exposureMode == .custom, attempt: durationRetries) {
                durationRetries += 1
                ready = false; exposureSyncTime = nil
                lastFrameIssue = "Waiting for the supported camera duration to settle."
                emit("Adjusting to supported camera exposure…", nil, false)
                let current = token
                queue.async { self.changeExposure(retry, token: current, durationRetry: true) }
                return
            }
            // Inspect only allowlisted numeric sensitivity tags. Never include the
            // full EXIF dictionary, which can contain unrelated/private metadata.
            let sensitivity = [kCGImagePropertyExifSensitivityType, kCGImagePropertyExifISOSpeed,
                               kCGImagePropertyExifStandardOutputSensitivity,
                               kCGImagePropertyExifRecommendedExposureIndex, kCGImagePropertyExifExposureIndex]
                .map { key -> String in
                    let name = key as String
                    guard let value = exif[name] as? NSNumber, value.doubleValue.isFinite else { return name + "=missing" }
                    return name + "=" + String(value.doubleValue)
                }.joined(separator: ", ")
            rejectFrame("Exposure mismatch: requested \(series.requested.seconds)s / ISO \(series.requested.iso), frame \(seconds)s / ISO \(iso), device \(device.exposureDuration.seconds)s / ISO \(device.iso). Sensitivity metadata: \(sensitivity)."); return
        }
        guard CVPixelBufferLockBaseAddress(buffer, .readOnly) == kCVReturnSuccess else {
            rejectFrame("Camera frame could not be read."); return
        }
        let width = CVPixelBufferGetWidth(buffer), height = CVPixelBufferGetHeight(buffer), stride = CVPixelBufferGetBytesPerRow(buffer)
        let stats: FrameStats? = {
            defer { CVPixelBufferUnlockBaseAddress(buffer, .readOnly) }
            guard height > 0, stride > 0, height <= 16_000_000 / stride,
                  let base = CVPixelBufferGetBaseAddress(buffer) else { return nil }
            if let layout = frameLayout, layout.width != width || layout.height != height || layout.stride != stride { return nil }
            let bytes = Array(UnsafeRawBufferPointer(start: base, count: height * stride))
            return SignalDiagnostics.frameStats(bgra: bytes, width: width, height: height, bytesPerRow: stride)
        }()
        guard let stats = stats, stats.sampleCount > 0 else {
            rejectFrame("Camera frame layout is invalid or changed during capture."); return
        }
        lastTimestamp = timestamp
        frameLayout = (width, height, stride)
        audit?.pixels(stats: stats, requested: series.requested,
            locked: Exposure(seconds: device.exposureDuration.seconds, iso: Double(device.iso)), frameExif: frameExposure)
        if let shutter = shutter {
            switch shutter.decide(seconds: series.requested.seconds, luma: stats.meanLinearLuma,
                                  clipped: stats.saturatedFraction > 0) {
            case .adjust(let next):
                ready = false
                lastFrameIssue = "Waiting for automatic exposure adjustment."
                emit("Adjusting exposure…", nil, false)
                let requested = Exposure(seconds: next, iso: series.requested.iso)
                let current = token
                queue.async { self.changeExposure(requested, token: current) }
                return
            case .tooDark, .tooBright, .invalid:
                let decision = shutter.decide(seconds: series.requested.seconds, luma: stats.meanLinearLuma,
                                              clipped: stats.saturatedFraction > 0)
                // Adjust real sensor gain only after exhausting the shutter range.
                // Fixed-reference mode has no shutter controller and never enters here.
                if decision == .tooDark || decision == .tooBright,
                   let nextISO = AutomaticShutter.nextISO(current: series.requested.iso,
                       minimum: Double(device.activeFormat.minISO), maximum: Double(device.activeFormat.maxISO),
                       increase: decision == .tooDark) {
                    ready = false; exposureSyncTime = nil
                    lastFrameIssue = "Waiting for automatic sensitivity adjustment."
                    emit("Adjusting camera sensitivity…", nil, false)
                    let requested = Exposure(seconds: series.requested.seconds, iso: nextISO)
                    let current = token
                    queue.async { self.changeExposure(requested, token: current) }
                    return
                }
                // Invalidate incomplete and previously displayed windows at an unusable setting.
                self.series = CaptureSeries(target: series.target, requested: series.requested)
                lastFrameIssue = decision == .tooDark ? "Not enough light. Uncover the camera and point it toward the light." : decision == .tooBright ? "Too much light for this exposure range." : "Invalid camera signal."
                emit(lastFrameIssue, nil, false)
                return
            case .stay: break
            }
        }
        guard let result = SignalDiagnostics.signal(stats: stats, exposure: measuredExposure),
              series.append(CaptureSample(timestampSeconds: timestamp, exposureSeconds: measuredExposure.seconds, iso: measuredExposure.iso,
                                          relativeSignal: result.relativeSignal)) else {
            // Fixed-setting reference mode must not retain a previous estimate through an invalid frame.
            self.series = CaptureSeries(target: series.target, requested: series.requested)
            lastFrameIssue = "Invalid or out-of-range camera signal."
            emit("Invalid or out-of-range camera signal. Collecting a fresh window…", nil, false)
            return
        }
        self.series = series
        audit?.accepted()
        if usesDeviceLock {
            if series.samples.count == 1 { exifEvidence = [] }
            exifEvidence.append(FrameExposureEvidence(timestampSeconds: timestamp, exifSeconds: seconds, exifISO: iso))
        }
        lastFrameIssue = series.complete ? "" : "Incomplete matching frame window: \(series.samples.count) of \(series.target)."
        lastTimestamp = timestamp
        frameLayout = (width, height, stride)
        if !series.complete {
            if !continuous { emit("Accepted " + String(series.samples.count) + " of " + String(series.target) + " frames", nil, false) }
            return
        }
        audit?.completed()
        let envelope = Export(schema: temporal ? "thc-light-ios-temporal-series@1" : usesDeviceLock ? "thc-light-ios-locked-bgra-series@1" : "thc-light-ios-bgra-series@1", status: "uncalibrated", hardware: Self.hardwareModel(),
                              os: ProcessInfo.processInfo.operatingSystemVersionString,
                              camera: device.position == .front ? "front" : "back", width: width, height: height,
                              samples: series.samples, exposureBasis: usesDeviceLock ? "synchronized-device-lock@1" : "frame-exif@1",
                              exifEvidence: usesDeviceLock ? exifEvidence : [],
                              processingVersion: usesDeviceLock ? "ios-bgra-linear-luma@1" : nil,
                              physicalUnitID: usesDeviceLock ? LocalPhoneIdentity.id : nil,
                              captureSessionID: usesDeviceLock ? token.uuidString : nil,
                              completedAtEpochMs: usesDeviceLock ? Int64(Date().timeIntervalSince1970 * 1000) : nil,
                              appliedAtSeconds: usesDeviceLock ? synchronized.seconds : nil,
                              requestedExposure: usesDeviceLock ? series.requested : nil)
        let encoder = JSONEncoder(); encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
        let json = (try? encoder.encode(envelope)).flatMap { String(data: $0, encoding: .utf8) }
        if continuous, let json = json, let next = CaptureSeries(target: series.target, requested: series.requested) {
            self.series = next
            lastWindowAt = .now()
            emit("Live relative signal · not calibrated", json, false)
            return
        }
        // End capture only after returning from the sample-buffer delegate.
        // stopRunning is synchronous and must not block an active delivery callback.
        ready = false
        let current = token
        queue.async {
            guard self.token == current else { return }
            if let json = json { self.finish(self.temporal ? "64 matching frames captured. Sampled temporal diagnostics only." : "Ten matching diagnostic frames captured. Relative signal only.", result: json) }
            else { self.finish("Diagnostic export failed.") }
        }
    }

    private func changeExposure(_ exposure: Exposure, token current: UUID, durationRetry: Bool = false,
                                acknowledgmentRetry: Bool = false) {
        guard token == current, let device = device, let previous = series,
              let next = CaptureSeries(target: previous.target, requested: exposure) else { return }
        do {
            try device.lockForConfiguration()
            if !durationRetry && !acknowledgmentRetry { durationRetries = 0 }
            if !acknowledgmentRetry { acknowledgmentRetries = 0 }
            series = next
            audit?.requested(exposure)
            exifEvidence = []
            device.setExposureModeCustom(duration: CMTime(seconds: exposure.seconds, preferredTimescale: 1_000_000_000),
                                         iso: Float(exposure.iso)) { syncTime in
                self.queue.async {
                    self.exposureApplied(syncTime, token: current)
                }
            }
            device.unlockForConfiguration()
        } catch { finish("Unable to adjust exposure: " + error.localizedDescription) }
    }

    private func exposureApplied(_ time: CMTime, token current: UUID) {
        guard token == current else { return }
        audit?.acknowledgment(valid: time.seconds.isFinite)
        guard time.seconds.isFinite else {
            // Some physical devices return an unusable acknowledgment. Retry the
            // real API twice, without inventing a buffer timestamp or accepting frames.
            if usesDeviceLock, acknowledgmentRetries < 2, let requested = series?.requested {
                acknowledgmentRetries += 1
                ready = false; exposureSyncTime = nil
                lastFrameIssue = "Waiting for a valid camera exposure acknowledgment."
                emit("Retrying camera exposure…", nil, false)
                queue.asyncAfter(deadline: .now() + 0.1) {
                    self.changeExposure(requested, token: current, acknowledgmentRetry: true)
                }
                return
            }
            finish("Camera did not report an exposure synchronization time after bounded retries."); return
        }
        exposureSyncTime = time; ready = true
    }

    private struct Export: Encodable {
        let schema: String, status: String, hardware: String, os: String, camera: String
        let width: Int, height: Int
        let samples: [CaptureSample]
        let exposureBasis: String
        let exifEvidence: [FrameExposureEvidence]
        let processingVersion: String?, physicalUnitID: String?, captureSessionID: String?
        let completedAtEpochMs: Int64?
        let appliedAtSeconds: Double?
        let requestedExposure: Exposure?
    }
    static func hardwareModel() -> String {
        var size = 0
        guard sysctlbyname("hw.machine", nil, &size, nil, 0) == 0, size > 0, size <= 256 else { return "unknown" }
        var buffer = [CChar](repeating: 0, count: size)
        guard sysctlbyname("hw.machine", &buffer, &size, nil, 0) == 0 else { return "unknown" }
        return String(cString: buffer)
    }
}
