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
    @Published var status = "Ready"
    @Published private(set) var running = false
    @Published private(set) var report: String?
    private let worker = CameraWorker()
    private var generation = UUID()

    func start(front: Bool, seconds: Double, iso: Double, continuous: Bool = true) {
        guard !running, seconds.isFinite, seconds > 0, seconds <= 0.25,
              iso.isFinite, iso > 0, iso <= Double(Float.greatestFiniteMagnitude) else { status = "Invalid diagnostic exposure or ISO."; return }
        let token = UUID()
        generation = token; running = true; report = nil; status = "Requesting camera…"
        AVCaptureDevice.requestAccess(for: .video) { [weak self] granted in
            DispatchQueue.main.async {
                guard let self = self, self.generation == token, self.running else { return }
                guard granted else { self.status = "Camera permission denied. Enable access in Settings."; self.running = false; return }
                self.worker.start(front: front, exposure: Exposure(seconds: seconds, iso: iso), continuous: continuous) { [weak self] message, result, finished in
                    DispatchQueue.main.async {
                        guard let self = self, self.generation == token else { return }
                        self.status = message
                        if let result = result { self.report = result }
                        if finished { self.running = false }
                    }
                }
            }
        }
    }
    func stop() {
        guard running else { return }
        generation = UUID(); running = false; status = "Capture stopped; incomplete series discarded."
        worker.stop()
    }
}

private final class CameraWorker: NSObject, AVCaptureVideoDataOutputSampleBufferDelegate {
    typealias Update = (String, String?, Bool) -> Void
    private let queue = DispatchQueue(label: "com.dtfgenetics.lightlab.camera")
    private var session: AVCaptureSession?
    private var output: AVCaptureVideoDataOutput?
    private var device: AVCaptureDevice?
    private var series: CaptureSeries?
    private var update: Update?
    private var token = UUID()
    private var ready = false
    private var continuous = false
    private var startedAt = DispatchTime.now()
    private var lastWindowAt = DispatchTime.now()
    private var lastTimestamp = -1.0
    private var frameLayout: (width: Int, height: Int, stride: Int)?

    func start(front: Bool, exposure: Exposure, continuous: Bool, update: @escaping Update) {
        queue.async {
            self.cleanup()
            self.token = UUID()
            let current = self.token
            self.update = update
            self.continuous = continuous
            self.startedAt = .now()
            self.lastWindowAt = self.startedAt
            guard let series = CaptureSeries(requested: exposure),
                  let device = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: front ? .front : .back),
                  device.isExposureModeSupported(.custom) else {
                self.finish("Selected camera does not support manual exposure."); return
            }
            self.series = series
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
                guard exposure.seconds >= format.minExposureDuration.seconds,
                      exposure.seconds <= format.maxExposureDuration.seconds,
                      exposure.iso >= Double(format.minISO), exposure.iso <= Double(format.maxISO) else {
                    self.finish("Requested exposure or ISO outside active camera format."); return
                }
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
                device.setExposureModeCustom(duration: CMTime(seconds: exposure.seconds, preferredTimescale: 1_000_000_000),
                                             iso: Float(exposure.iso)) { _ in
                    self.queue.async { if self.token == current { self.ready = true } }
                }
                device.unlockForConfiguration()
                self.update?("Collecting matching frames…", nil, false)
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
                self.finish("No fresh matching frames. Check the camera and lighting.")
            } else if now - self.startedAt.uptimeNanoseconds >= 300_000_000_000 {
                self.finish("Diagnostic session ended. Start again to continue.")
            } else {
                self.watchdog(current)
            }
        }
    }

    func stop() { queue.async { self.cleanup() } }

    private func cleanup() {
        token = UUID(); ready = false; frameLayout = nil; lastTimestamp = -1
        output?.setSampleBufferDelegate(nil, queue: nil)
        if let session = session, session.isRunning { session.stopRunning() }
        output = nil; session = nil; device = nil; series = nil; update = nil
    }
    private func finish(_ message: String, result: String? = nil) {
        let callback = update
        cleanup()
        callback?(message, result, true)
    }

    func captureOutput(_ output: AVCaptureOutput, didOutput sampleBuffer: CMSampleBuffer, from connection: AVCaptureConnection) {
        guard ready, self.output === output, var series = series, let device = device,
              let buffer = CMSampleBufferGetImageBuffer(sampleBuffer),
              CVPixelBufferGetPixelFormatType(buffer) == kCVPixelFormatType_32BGRA,
              let attachments = CMCopyDictionaryOfAttachments(allocator: nil, target: sampleBuffer,
                   attachmentMode: kCMAttachmentMode_ShouldPropagate) as? [String: Any],
              let exif = attachments[kCGImagePropertyExifDictionary as String] as? [String: Any],
              let seconds = (exif[kCGImagePropertyExifExposureTime as String] as? NSNumber)?.doubleValue,
              let iso = (exif[kCGImagePropertyExifISOSpeedRatings as String] as? [NSNumber])?.first?.doubleValue
        else { return }
        let timestamp = CMSampleBufferGetPresentationTimeStamp(sampleBuffer).seconds
        guard timestamp.isFinite, timestamp > lastTimestamp,
              exposureMatches(requested: series.requested, reported: Exposure(seconds: seconds, iso: iso), tolerance: 0.02),
              CVPixelBufferLockBaseAddress(buffer, .readOnly) == kCVReturnSuccess else { return }
        let width = CVPixelBufferGetWidth(buffer), height = CVPixelBufferGetHeight(buffer), stride = CVPixelBufferGetBytesPerRow(buffer)
        let result: DiagnosticSignal? = {
            defer { CVPixelBufferUnlockBaseAddress(buffer, .readOnly) }
            guard height > 0, stride > 0, height <= 16_000_000 / stride,
                  let base = CVPixelBufferGetBaseAddress(buffer) else { return nil }
            if let layout = frameLayout, layout.width != width || layout.height != height || layout.stride != stride { return nil }
            let bytes = Array(UnsafeRawBufferPointer(start: base, count: height * stride))
            return SignalDiagnostics.analyze(bgra: bytes, width: width, height: height, bytesPerRow: stride,
                                             exposure: Exposure(seconds: seconds, iso: iso))
        }()
        guard let result = result,
              series.append(CaptureSample(timestampSeconds: timestamp, exposureSeconds: seconds, iso: iso,
                                          relativeSignal: result.relativeSignal)) else { return }
        self.series = series
        lastTimestamp = timestamp
        frameLayout = (width, height, stride)
        if !series.complete {
            if !continuous { update?("Accepted " + String(series.samples.count) + " of " + String(series.target) + " frames", nil, false) }
            return
        }
        let envelope = Export(schema: "thc-light-ios-bgra-series@1", status: "uncalibrated", hardware: Self.hardwareModel(),
                              os: ProcessInfo.processInfo.operatingSystemVersionString,
                              camera: device.position == .front ? "front" : "back", width: width, height: height,
                              samples: series.samples)
        let encoder = JSONEncoder(); encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
        let json = (try? encoder.encode(envelope)).flatMap { String(data: $0, encoding: .utf8) }
        if continuous, let json = json, let next = CaptureSeries(target: series.target, requested: series.requested) {
            self.series = next
            lastWindowAt = .now()
            update?("Live relative signal · not calibrated", json, false)
            return
        }
        // End capture only after returning from the sample-buffer delegate.
        // stopRunning is synchronous and must not block an active delivery callback.
        ready = false
        let current = token
        queue.async {
            guard self.token == current else { return }
            if let json = json { self.finish("Ten matching diagnostic frames captured. Relative signal only.", result: json) }
            else { self.finish("Diagnostic export failed.") }
        }
    }

    private struct Export: Encodable {
        let schema: String, status: String, hardware: String, os: String, camera: String
        let width: Int, height: Int
        let samples: [CaptureSample]
    }
    private static func hardwareModel() -> String {
        var size = 0
        guard sysctlbyname("hw.machine", nil, &size, nil, 0) == 0, size > 0, size <= 256 else { return "unknown" }
        var buffer = [CChar](repeating: 0, count: size)
        guard sysctlbyname("hw.machine", &buffer, &size, nil, 0) == 0 else { return "unknown" }
        return String(cString: buffer)
    }
}
