import SwiftUI
import AVFoundation
import CoreVideo
import ImageIO
import THCSignal
import Darwin

/// Independent one-shot photo session. No processed-photo fallback or image retention.
private final class BayerPhotoCapture: NSObject, ObservableObject, AVCapturePhotoCaptureDelegate {
    @Published private(set) var busy = false
    @Published private(set) var report: String?
    @Published private(set) var status = "Ready for experimental Bayer RAW diagnostics."
    private let queue = DispatchQueue(label:"thc.lightlab.bayer")
    private var session: AVCaptureSession?
    private var output: AVCapturePhotoOutput?
    private var generation = UUID() // main queue only
    private var workerToken = UUID() // worker queue only
    private var captureID: Int64?
    private var requested: Exposure?
    private var selectedFormat: OSType = 0
    private var pending: String?

    func start(seconds: Double, iso: Double) {
        guard !busy, seconds.isFinite, seconds > 0, seconds <= 0.25,
              iso.isFinite, iso > 0, iso <= 100000 else { return }
        let token = UUID()
        generation = token; busy = true; report = nil; status = "Requesting camera…"
        AVCaptureDevice.requestAccess(for:.video) { [weak self] granted in
            DispatchQueue.main.async {
                guard let self = self, self.generation == token, self.busy else { return }
                guard granted else { self.busy=false;self.status="Camera permission denied.";return }
                self.queue.async { self.configure(token, exposure:.init(seconds:seconds,iso:iso)) }
            }
        }
    }
    func stop() {
        generation = UUID(); busy = false; report = nil; status = "Capture cancelled."
        queue.async { self.cleanup() }
    }
    private func cleanup() {
        workerToken = UUID();captureID=nil;requested=nil;pending=nil;selectedFormat=0
        if let session = session, session.isRunning { session.stopRunning() }
        output=nil;session=nil
    }
    private func finish(_ message: String, result: String? = nil) {
        let token=workerToken
        cleanup()
        DispatchQueue.main.async {
            guard self.generation==token else{return}
            self.busy=false;self.report=result;self.status=message
        }
    }
    private func configure(_ token: UUID, exposure: Exposure) {
        cleanup();workerToken=token
        guard let device=AVCaptureDevice.default(.builtInWideAngleCamera,for:.video,position:.back),
              device.isExposureModeSupported(.custom) else {finish("Rear camera manual exposure unavailable.");return}
        let s=AVCaptureSession(),out=AVCapturePhotoOutput()
        session=s;output=out
        do {
            let input=try AVCaptureDeviceInput(device:device)
            s.beginConfiguration()
            if s.canSetSessionPreset(.photo){s.sessionPreset = .photo}
            guard s.canAddInput(input) else{s.commitConfiguration();finish("Camera input unavailable.");return}
            s.addInput(input)
            guard s.canAddOutput(out) else{s.commitConfiguration();finish("Photo output unavailable.");return}
            s.addOutput(out);s.commitConfiguration();s.startRunning()
            guard s.isRunning else{finish("Camera did not start.");return}
            // Apple documents these as little-endian Bayer formats. Other layouts fail closed.
            let allowed: [OSType] = [kCVPixelFormatType_14Bayer_RGGB,kCVPixelFormatType_14Bayer_BGGR,
                                     kCVPixelFormatType_14Bayer_GRBG,kCVPixelFormatType_14Bayer_GBRG]
            guard let raw=out.availableRawPhotoPixelFormatTypes.first(where:{allowed.contains($0) && AVCapturePhotoOutput.isBayerRAWPixelFormat($0)})
            else {finish("Supported 14-bit Bayer RAW unavailable; no ProRAW or processed fallback.");return}
            let format=device.activeFormat
            guard exposure.seconds>=format.minExposureDuration.seconds,exposure.seconds<=format.maxExposureDuration.seconds,
                  exposure.iso>=Double(format.minISO),exposure.iso<=Double(format.maxISO) else{finish("Exposure outside camera limits.");return}
            requested=exposure;selectedFormat=raw
            try device.lockForConfiguration()
            device.setExposureModeCustom(duration:CMTime(seconds:exposure.seconds,preferredTimescale:1_000_000_000),iso:Float(exposure.iso)){ _ in
                self.queue.async {
                    guard self.workerToken==token, let output=self.output else{return}
                    let settings=AVCapturePhotoSettings(rawPixelFormatType:raw)
                    settings.flashMode = .off
                    self.captureID=settings.uniqueID
                    output.capturePhoto(with:settings,delegate:self)
                }
            }
            device.unlockForConfiguration()
            queue.asyncAfter(deadline:.now()+20){
                if self.workerToken==token {self.finish("RAW capture timed out.")}
            }
        }catch{finish("RAW setup failed: "+error.localizedDescription)}
    }
    func photoOutput(_ output: AVCapturePhotoOutput,didFinishProcessingPhoto photo: AVCapturePhoto,error: Error?) {
        // Summarize the buffer synchronously during its delegate lifetime; publish only after final callback.
        queue.async {
            guard self.output===output,self.captureID==photo.resolvedSettings.uniqueID else{return}
            guard error==nil,photo.isRawPhoto,let request=self.requested,let buffer=photo.pixelBuffer,
                  !CVPixelBufferIsPlanar(buffer),CVPixelBufferGetPixelFormatType(buffer)==self.selectedFormat,
                  let exif=photo.metadata[kCGImagePropertyExifDictionary as String] as? [String:Any],
                  let seconds=(exif[kCGImagePropertyExifExposureTime as String] as? NSNumber)?.doubleValue,
                  let iso=(exif[kCGImagePropertyExifISOSpeedRatings as String] as? [NSNumber])?.first?.doubleValue,
                  exposureMatches(requested:request,reported:.init(seconds:seconds,iso:iso),tolerance:0.02),
                  CVPixelBufferLockBaseAddress(buffer,.readOnly)==kCVReturnSuccess else{return}
            defer{CVPixelBufferUnlockBaseAddress(buffer,.readOnly)}
            let w=CVPixelBufferGetWidth(buffer),h=CVPixelBufferGetHeight(buffer),stride=CVPixelBufferGetBytesPerRow(buffer)
            let size=CVPixelBufferGetDataSize(buffer)
            guard size>0,size<=160_000_000,let base=CVPixelBufferGetBaseAddress(buffer),
                  let stats=BayerStorageDiagnostics.summarize(UnsafeRawBufferPointer(start:base,count:size),width:w,height:h,stride:stride) else{return}
            let evidence=Evidence(pixelFormat:self.selectedFormat,width:w,height:h,bytesPerRow:stride,exposureSeconds:seconds,iso:iso,storageWordStatistics:stats)
            let encoder=JSONEncoder();encoder.outputFormatting=[.prettyPrinted,.sortedKeys]
            self.pending=(try? encoder.encode(evidence)).flatMap{String(data:$0,encoding:.utf8)}
        }
    }
    func photoOutput(_ output: AVCapturePhotoOutput,didFinishCaptureFor resolvedSettings: AVCaptureResolvedPhotoSettings,error: Error?) {
        queue.async {
            guard self.output===output,self.captureID==resolvedSettings.uniqueID else{return}
            if error==nil,let json=self.pending {self.finish("Bayer RAW diagnostic captured. Stored words only.",result:json)}
            else{self.finish("No valid matching RAW evidence. Check exposure and camera support.")}
        }
    }
    private static func hardwareModel()->String {
        var size=0
        guard sysctlbyname("hw.machine",nil,&size,nil,0)==0,size>0,size<=256 else{return "unknown"}
        var buffer=[CChar](repeating:0,count:size)
        guard sysctlbyname("hw.machine",&buffer,&size,nil,0)==0 else{return "unknown"}
        return String(cString:buffer)
    }
    private struct Evidence: Encodable {
        let schema="thc-light-ios-bayer-storage@1"
        let status="uncalibrated-storage-word-diagnostic"
        let camera="rear-wide"
        let os=ProcessInfo.processInfo.operatingSystemVersionString
        let hardware=BayerPhotoCapture.hardwareModel()
        let captureID=UUID()
        let monotonicSeconds=ProcessInfo.processInfo.systemUptime
        let pixelFormat:UInt32
        let width:Int
        let height:Int
        let bytesPerRow:Int
        let exposureSeconds:Double
        let iso:Double
        let storageWordStatistics:[BayerWordStats]
        let physicalUnitsPermitted=false
        let physicalDeviceValidated=false
    }
}

struct IOSBayerDiagnosticView: View {
    @StateObject private var capture = BayerPhotoCapture()
    @Environment(\.scenePhase) private var phase
    @State private var seconds = "0.01"
    @State private var iso = "100"
    @State private var longer = "0.02"
    @State private var setupConfirmed = false
    @State private var series: BayerCharacterization?
    @State private var seriesNotice = ""

    var body: some View {
        Form {
            singleCaptureSection
            studySection
        }
        .navigationTitle("Bayer RAW")
        .onChange(of: capture.report) { _, value in acceptReport(value) }
        .onDisappear { discard() }
        .onChange(of: phase) { _, value in
            if value != .active {
                discard()
                seriesNotice = "Interrupted study discarded."
            }
        }
    }

    private var singleCaptureDisabled: Bool {
        series != nil || (!capture.busy && (Double(seconds) == nil || Double(iso) == nil))
    }

    private var singleCaptureSection: some View {
        Section("Experimental rear-camera Bayer capture") {
            Text("Requires compatible Bayer RAW hardware. Stored-word statistics are not calibrated light measurements. No images are saved or uploaded.")
            TextField("Exposure seconds (short for study)", text: $seconds)
                .keyboardType(.decimalPad).disabled(capture.busy || series != nil)
            TextField("ISO", text: $iso)
                .keyboardType(.decimalPad).disabled(capture.busy || series != nil)
            Button(capture.busy ? "Cancel" : "Capture one RAW diagnostic", action: singleCapture)
                .disabled(singleCaptureDisabled)
            Text(capture.status).font(.footnote)
            if series == nil, let report = capture.report {
                ShareLink(item: report) { Label("Share diagnostic JSON", systemImage: "square.and.arrow.up") }
            }
        }
    }

    private var studySection: some View {
        Section("Guided shutter response study") {
            Text("Keep the same phone, lens, diffuser, position, light spectrum and temperature. Cover the lens for dark captures; uncover for illuminated captures. This study does not establish linearity over the full range.")
            if let draft = series {
                activeStudy(draft)
            } else {
                studySetup
            }
            if !seriesNotice.isEmpty { Text(seriesNotice).font(.footnote) }
        }
    }

    private var studySetup: some View {
        Group {
            TextField("Long exposure seconds", text: $longer)
                .keyboardType(.decimalPad).disabled(capture.busy)
            Toggle("Same setup and stable illumination confirmed", isOn: $setupConfirmed)
                .disabled(capture.busy)
            Button("Start 12-capture study", action: beginStudy)
                .disabled(capture.busy || !setupConfirmed)
        }
    }

    private func activeStudy(_ draft: BayerCharacterization) -> some View {
        Group {
            Text(draft.nextInstruction).font(.headline)
            ProgressView(value: Double(draft.frames.count), total: 12.0)
            if !draft.complete {
                Button(capture.busy ? "Cancel attempt" : "Confirm condition and capture") {
                    if capture.busy { capture.stop() }
                    else { capture.start(seconds: draft.nextSeconds, iso: draft.requestedISO) }
                }
            }
            if let report = draft.report() {
                studyResult(report)
            }
            Button("Discard series", role: .destructive, action: discard)
        }
    }

    private func studyResult(_ report: BayerCharacterization.Report) -> some View {
        Group {
            Text("Stored-word response ratios only; no calibration profile produced.")
            ForEach(0..<report.parities.count, id: \.self) { index in
                Text(parityLabel(report.parities[index]))
            }
            if let data = try? JSONEncoder().encode(report),
               let json = String(data: data, encoding: .utf8) {
                ShareLink(item: json) { Label("Share complete evidence", systemImage: "square.and.arrow.up") }
            }
        }
    }

    private func parityLabel(_ p: BayerCharacterization.Parity) -> String {
        let ratio = p.observedRatio?.formatted(.number.precision(.fractionLength(3))) ?? "unavailable"
        return "Parity \(p.rowParity),\(p.columnParity): \(ratio)"
    }

    private func singleCapture() {
        if capture.busy { capture.stop() }
        else if let t = Double(seconds), let i = Double(iso) { capture.start(seconds: t, iso: i) }
    }

    private func beginStudy() {
        guard let a = Double(seconds), let b = Double(longer), let i = Double(iso),
              let draft = BayerCharacterization(shortSeconds: a, longSeconds: b, iso: i, sameSetupConfirmed: setupConfirmed)
        else { seriesNotice = "Use two valid shutter settings, at least 1.5× apart."; return }
        series = draft
        seriesNotice = "Capture the first dark frame."
    }

    private func acceptReport(_ value: String?) {
        guard let value = value, var draft = series, !draft.complete else { return }
        guard let data = value.data(using: .utf8),
              let frame = try? JSONDecoder().decode(BayerCharacterizationFrame.self, from: data),
              draft.append(frame)
        else { seriesNotice = "Capture rejected: incompatible evidence. Retry the same condition."; return }
        series = draft
        seriesNotice = draft.complete ? "Study complete; inspect and share evidence." : "Capture accepted."
    }

    private func discard() {
        capture.stop()
        series = nil
        setupConfirmed = false
        seriesNotice = ""
    }
}
