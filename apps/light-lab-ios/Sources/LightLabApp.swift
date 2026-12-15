import SwiftUI
import AVFoundation
import THCSignal
import UniformTypeIdentifiers

@main struct LightLabApp: App {
    var body: some Scene { WindowGroup { MeterHome() } }
}

private struct DiagnosticEnvelope: Decodable {
    let schema: String
    let status: String
    let samples: [CaptureSample]
    let exposureBasis: String?
    var window: RelativeWindow? {
        guard status == "uncalibrated",
              schema == "thc-light-ios-bgra-series@1" ||
                (schema == "thc-light-ios-locked-bgra-series@1" && exposureBasis == "synchronized-device-lock@1") else { return nil }
        return RelativeWindow(samples.map(\.relativeSignal))
    }
}

private struct SavedCapture: Codable, Identifiable {
    let id: UUID
    let date: Date
    let report: String
}

private struct PhoneProfileDocument:FileDocument {
    static var readableContentTypes:[UTType] { [.json] }
    var data:Data
    init(data:Data=Data()) { self.data=data }
    init(configuration:ReadConfiguration) throws {
        guard let bytes=configuration.file.regularFileContents,
              bytes.count <= IOSPhoneProfile.maximumBytes else { throw CocoaError(.fileReadCorruptFile) }
        data=bytes
    }
    func fileWrapper(configuration:WriteConfiguration) throws -> FileWrapper { FileWrapper(regularFileWithContents:data) }
}

private enum LocalHistory {
    static func directory() throws -> URL {
        let root = try FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask,
                                               appropriateFor: nil, create: true)
        let dir = root.appendingPathComponent("LightLabDiagnostics", isDirectory: true)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        // Core diagnostics are local only; users can explicitly share a report.
        var local = dir
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        try local.setResourceValues(values)
        return dir
    }
    static func load() throws -> [SavedCapture] {
        let files = try FileManager.default.contentsOfDirectory(at: directory(), includingPropertiesForKeys: nil)
        return try files.filter { $0.pathExtension == "json" }.map {
            try JSONDecoder().decode(SavedCapture.self, from: Data(contentsOf: $0))
        }.sorted { $0.date > $1.date }
    }
    static func save(_ item: SavedCapture) throws {
        let url = try directory().appendingPathComponent(item.id.uuidString + ".json")
        try JSONEncoder().encode(item).write(to: url, options: .atomic)
    }
    static func remove(_ item: SavedCapture) throws {
        try FileManager.default.removeItem(at: directory().appendingPathComponent(item.id.uuidString + ".json"))
    }
}

struct MeterHome: View {
    @StateObject private var camera = CameraDiagnostics()
    @Environment(\.scenePhase) private var phase
    @State private var tab = 0
    @State private var front = false
    @State private var iso = "100"
    @State private var seconds = "0.01"
    @State private var continuous = true
    @State private var automatic = true
    @State private var synchronizedFixed = false
    @State private var held: String?
    @State private var history: [SavedCapture] = []
    @State private var notice = ""
    @State private var calibrationDraft: IOSCalibrationDraft?
    @State private var activeCalibration: IOSCalibrationDraft?
    @State private var calibrationLab = false
    @State private var confirmProfile = false
    @State private var profileSessionConfirmed = false
    @State private var showWebsite = false
    @State private var websitePacket: NativeCameraPacket?
    @State private var captureDiagnosticsExpanded = false
    @State private var phoneProfiles: [IOSPhoneProfile] = []
    @AppStorage("lightLabSelectedPhoneProfile") private var selectedProfileID = ""
    @State private var importPhoneProfile = false
    @State private var exportPhoneProfile = false
    @State private var profileDocument = PhoneProfileDocument()

    private func summary(_ report: String?) -> RelativeWindow? {
        guard let data = report?.data(using: .utf8) else { return nil }
        return (try? JSONDecoder().decode(DiagnosticEnvelope.self, from: data))?.window
    }
    private var shownReport: String? { camera.running ? (held ?? camera.report) : nil }
    private var observedPlan:FrozenCapturePlan? {
        guard let data=camera.report?.data(using:.utf8),
              let capture=try? JSONDecoder().decode(IOSReferenceCapture.self,from:data) else { return nil }
        return FrozenCapturePlan(capture:capture,physicalUnit:LocalPhoneIdentity.id,
            hardware:CameraDiagnostics.hardwareModel(),os:ProcessInfo.processInfo.operatingSystemVersionString)
    }

    private func experimentalValue(_ report: String?) -> Double? {
        guard profileSessionConfirmed,let d=activeCalibration,let data=report?.data(using:.utf8),
              let capture=try? JSONDecoder().decode(IOSReferenceCapture.self,from:data) else{return nil}
        return d.corpus.estimate(capture:capture,physicalUnit:d.physicalUnit,diffuser:d.diffuser,spectrum:d.spectrum,sameSetupConfirmed:true)
    }
    private var valueText: String {
        if activeCalibration != nil {return experimentalValue(shownReport)?.formatted(.number.precision(.significantDigits(4))) ?? "—"}
        return summary(shownReport)?.mean.formatted(.number.precision(.significantDigits(4))) ?? "—"
    }
    var body: some View {
        TabView(selection: $tab) {
            NavigationStack { meter }.tabItem { Label("Meter", systemImage: "gauge.with.dots.needle.50percent") }.tag(0)
            NavigationStack { map }.tabItem { Label("Map", systemImage: "square.grid.3x3") }.tag(1)
            NavigationStack { historyView }.tabItem { Label("History", systemImage: "clock.arrow.circlepath") }.tag(2)
            NavigationStack { more }.tabItem { Label("More", systemImage: "ellipsis") }.tag(3)
        }
        .tint(.green)
        .sheet(isPresented: $showWebsite, onDismiss: { websitePacket = nil; camera.stop() }) {
            NavigationStack {
                NativeLightLabWebView(packet: websitePacket)
                    .navigationTitle("PPFD and DLI")
                    .toolbar { ToolbarItem(placement: .topBarTrailing) { Button("Done") { showWebsite = false } } }
            }
        }
        .sheet(isPresented:$calibrationLab){IOSCalibrationLab(draft:$calibrationDraft){d in activeCalibration=d;profileSessionConfirmed=false;tab=0}}
        .confirmationDialog("Confirm reference setup",isPresented:$confirmProfile,titleVisibility:.visible){
            Button("Confirm and start"){if let d=activeCalibration {held=nil;profileSessionConfirmed=true;camera.start(front:d.front,seconds:d.requested.seconds,iso:d.requested.iso,continuous:true,automatic:false,synchronized:d.usesDeviceLock)}}
        } message:{Text("Confirm the same physical phone, camera, diffuser, spectrum and orientation. Experimental estimates are not certified.")}
        .task {
            do { history = try LocalHistory.load() }
            catch { notice = "Could not load local history: " + error.localizedDescription }
            refreshPhoneProfiles(restoreSelection:true)
        }
        .onChange(of: phase) { _, value in
            // First-use camera consent temporarily makes the app inactive.
            // No frames exist yet; keep that request alive until consent returns.
            // A real background transition must still invalidate the capture.
            if value == .background || (value == .inactive && !camera.awaitingPermission) {
                camera.stop(); held = nil
            }
        }
        .onChange(of: tab) { _, value in if value != 0 { camera.stop(); held = nil } }
        .onChange(of: camera.running) { _, value in if !value { held = nil;profileSessionConfirmed=false;websitePacket=nil } }
        .onChange(of: camera.report) { _, value in
            if value == nil { held = nil; websitePacket = nil }
            guard showWebsite, camera.running, profileSessionConfirmed, held == nil,
                  let draft = activeCalibration, let data = value?.data(using: .utf8),
                  let capture = try? JSONDecoder().decode(IOSReferenceCapture.self, from: data) else { return }
            let capturedAt=capture.completedAtEpochMs.map { Date(timeIntervalSince1970:Double($0)/1000) } ?? Date()
            websitePacket = NativeCameraPacket(capturedAt: capturedAt, corpus: draft.corpus,
                capture: capture, physicalUnit: draft.physicalUnit, diffuser: draft.diffuser,
                spectrum: draft.spectrum, sameSetupConfirmed: true)
        }
        .fileImporter(isPresented:$importPhoneProfile,allowedContentTypes:[.json]) { result in
            do {
                let url=try result.get(),access=url.startAccessingSecurityScopedResource()
                defer { if access { url.stopAccessingSecurityScopedResource() } }
                let metadata=try url.resourceValues(forKeys:[.fileSizeKey,.isRegularFileKey,.isSymbolicLinkKey])
                guard metadata.isRegularFile == true,metadata.isSymbolicLink != true,
                      let size=metadata.fileSize,size > 0,size <= IOSPhoneProfile.maximumBytes,
                      let profile=IOSPhoneProfile.decode(try Data(contentsOf:url)) else { throw CocoaError(.fileReadCorruptFile) }
                try LocalPhoneProfiles.save(profile)
                selectedProfileID=profile.id;refreshPhoneProfiles(restoreSelection:true)
                notice="Profile imported for this phone. Confirm its diffuser and light source before starting."
            } catch { notice="Profile not imported. Its evidence and phone setup must match." }
        }
        .fileExporter(isPresented:$exportPhoneProfile,document:profileDocument,contentType:.json,defaultFilename:"Light-Lab-phone-profile") { result in
            if case .failure = result { notice="Phone profile was not exported." }
        }
        .onDisappear { camera.stop() }
    }

    private var meter: some View {
        ScrollView {
            VStack(spacing: 24) {
                Label(activeCalibration.map { "Experimental " + $0.basis.rawValue.uppercased() } ?? "Relative light signal", systemImage: "sun.max")
                    .font(.headline)
                VStack(spacing: 12) {
                    Text(valueText)
                        .font(.system(size: 54, weight: .semibold, design: .rounded))
                        .monospacedDigit()
                        .minimumScaleFactor(0.5)
                        .accessibilityLabel(activeCalibration == nil ? "Relative signal" : "Experimental reference estimate")
                        .accessibilityValue(valueText == "—" ? "Unavailable" : valueText)
                    Text(activeCalibration.map { (held != nil ? "Held · " : "") + ($0.basis == .lux ? "lx" : "µmol/m²/s") + " · experimental, not certified" } ?? (held != nil ? "Held diagnostic reading" : "Uncalibrated · relative units only"))
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                }
                .frame(maxWidth: .infinity, minHeight: 170)
                .padding()
                .background(.thinMaterial, in: RoundedRectangle(cornerRadius: 24))

                Text(camera.status)
                    .accessibilityIdentifier("cameraCaptureStatus")
                    .font(.callout)
                    .multilineTextAlignment(.center)
                if !automatic && synchronizedFixed && activeCalibration == nil {
                    Text("Synchronized fixed capture").font(.footnote).accessibilityIdentifier("diagnosticExposureMode")
                }

                Button {
                    if camera.running { camera.stop(); held = nil }
                    else if activeCalibration != nil { confirmProfile=true }
                    else if automatic {
                        held = nil
                        camera.start(front: front, seconds: 0.01, iso: 100, continuous: continuous, automatic: true)
                    } else if let i = Double(iso), let t = Double(seconds) {
                        held = nil
                        camera.start(front: front, seconds: t, iso: i, continuous: continuous, automatic: false,synchronized:synchronizedFixed)
                    } else { camera.status = "Enter valid exposure settings in More." }
                } label: {
                    Label(camera.running ? "Stop" : "Start measurement",
                          systemImage: camera.running ? "stop.fill" : "play.fill")
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 7)
                }
                .buttonStyle(.borderedProminent)
                Button("Open connected PPFD and DLI") { websitePacket = nil; showWebsite = true }
                    .disabled(!camera.running || !profileSessionConfirmed || activeCalibration?.basis != .ppfd)

                HStack {
                    Button {
                        if held != nil { held = nil }
                        else { held = shownReport }
                    } label: { Label(held == nil ? "Hold" : "Resume", systemImage: held == nil ? "pause" : "play") }
                    .disabled(activeCalibration == nil ? summary(shownReport) == nil : experimentalValue(shownReport) == nil)
                    Button {
                        if let report = shownReport { save(report) }
                    } label: { Label("Save", systemImage: "bookmark") }
                    .disabled(summary(shownReport) == nil)
                }
                .buttonStyle(.bordered)
                if activeCalibration == nil, let stats = summary(shownReport) {
                    HStack {
                        VStack { Text("Minimum").font(.caption); Text(stats.minimum.formatted(.number.precision(.significantDigits(4)))) }
                        Spacer()
                        VStack { Text("Maximum").font(.caption); Text(stats.maximum.formatted(.number.precision(.significantDigits(4)))) }
                    }
                    .padding(.horizontal)
                }
                if activeCalibration != nil {Button("Use relative meter"){camera.stop();held=nil;profileSessionConfirmed=false;activeCalibration=nil}.buttonStyle(.bordered)}
                if let evidence = camera.captureEvidence {
                    Button(captureDiagnosticsExpanded ? "Hide capture diagnostics" : "Capture diagnostics") {
                        captureDiagnosticsExpanded.toggle()
                    }.accessibilityIdentifier("captureDiagnosticsToggle")
                    if captureDiagnosticsExpanded {
                        Text(evidence).font(.caption.monospaced())
                            .textSelection(.enabled)
                            .accessibilityIdentifier("cameraCaptureEvidence")
                        Text(observedPlan == nil ? "Capture evidence incomplete" : "Synchronized capture evidence complete")
                            .font(.caption).accessibilityIdentifier("cameraReferenceEvidenceStatus")
                    }
                }
                if !notice.isEmpty { Text(notice).font(.footnote) }
                Text("Physical light units require validated calibration. No photos are saved or uploaded.")
                    .font(.footnote).foregroundStyle(.secondary)
            }
            .padding()
        }
        .navigationTitle("THC Light Lab")
    }

    private var map: some View {
        Group {
            if let draft=activeCalibration {
                IOSCanopyMap(draft:draft).id(draft.corpus.observations.last?.id ?? "")
            } else {
                ContentUnavailableView("Reference profile required", systemImage: "square.grid.3x3",
                    description: Text("Activate a screened reference profile in More before collecting experimental map points."))
            }
        }.navigationTitle("Map")
            .toolbar{ToolbarItem(placement:.topBarTrailing){NavigationLink{IOSMapHistory()}label:{Label("Saved maps",systemImage:"clock.arrow.circlepath")}}}
    }

    private var historyView: some View {
        List {
            if !notice.isEmpty { Text(notice).font(.footnote) }
            if let report = camera.report {
                Section("Latest capture") {
                    ShareLink(item: report) { Label("Share diagnostic JSON", systemImage: "square.and.arrow.up") }
                    Button("Save latest completed window") { save(report) }.disabled(summary(report) == nil)
                }
            }
            Section("On this device") {
                if history.isEmpty { Text("No saved readings").foregroundStyle(.secondary) }
                ForEach(history) { item in
                    VStack(alignment: .leading, spacing: 8) {
                        Text(item.date.formatted(date: .abbreviated, time: .shortened))
                        if let value = summary(item.report) {
                            Text("Relative signal: " + value.mean.formatted(.number.precision(.significantDigits(4))))
                                .foregroundStyle(.secondary)
                        }
                        ShareLink(item: item.report) { Label("Share JSON", systemImage: "square.and.arrow.up") }
                    }
                }.onDelete { indices in
                    let items = indices.map { history[$0] }
                    for item in items {
                        do { try LocalHistory.remove(item); history.removeAll { $0.id == item.id } }
                        catch { notice = "Could not delete a reading." }
                    }
                }
            }
        }.navigationTitle("History")
    }

    private func refreshPhoneProfiles(restoreSelection:Bool=false) {
        do {
            let listing=try LocalPhoneProfiles.list();phoneProfiles=listing.profiles
            if listing.rejected > 0 { notice="Some saved profiles no longer match this phone or have invalid evidence." }
            if restoreSelection,!selectedProfileID.isEmpty { activateSelectedProfile(switchTab:false) }
        } catch { phoneProfiles=[];notice="Could not read saved phone profiles." }
    }
    private func activateSelectedProfile(switchTab:Bool=true) {
        guard !camera.running,let profile=phoneProfiles.first(where:{$0.id == selectedProfileID}),
              profile.matches(physicalUnit:LocalPhoneIdentity.id,hardware:CameraDiagnostics.hardwareModel(),
                              os:ProcessInfo.processInfo.operatingSystemVersionString),
              let draft=IOSCalibrationDraft(profile:profile) else {
            selectedProfileID="";activeCalibration=nil;profileSessionConfirmed=false
            notice="No compatible saved profile. Use relative measurements or collect matching reference evidence.";return
        }
        activeCalibration=draft;profileSessionConfirmed=false;held=nil;websitePacket=nil
        notice="Saved profile ready. Confirm the same diffuser and light source when starting."
        if switchTab { tab=0 }
    }
    private func savePhoneProfile() {
        guard !camera.running,let draft=activeCalibration,
              let profile=IOSPhoneProfile(name:String(draft.spectrum.prefix(160)),corpus:draft.corpus) else {
            notice="A screened synchronized reference calibration is required before saving.";return
        }
        do {
            try LocalPhoneProfiles.save(profile);selectedProfileID=profile.id;refreshPhoneProfiles()
            notice="Phone profile saved. It can be reused after restarting this app."
        } catch { notice="Could not save a matching phone profile." }
    }

    private var more: some View {
        Form {
            Section("Saved phone profiles") {
                if phoneProfiles.isEmpty { Text("No screened phone profiles saved yet.") }
                else {
                    Picker("Saved setup",selection:$selectedProfileID) {
                        Text("Choose a profile").tag("")
                        ForEach(phoneProfiles) { p in Text(p.name + " · " + p.corpus.basis.rawValue.uppercased()).tag(p.id) }
                    }.disabled(camera.running)
                    Button("Use saved setup") { activateSelectedProfile() }.disabled(camera.running || selectedProfileID.isEmpty)
                    if let profile=phoneProfiles.first(where:{$0.id == selectedProfileID}),let data=profile.encoded() {
                        Text(profile.corpus.diffuser + " · " + profile.corpus.spectrum).font(.footnote)
                        Button("Export phone profile") { profileDocument=PhoneProfileDocument(data:data);exportPhoneProfile=true }
                        Button("Delete selected profile",role:.destructive) {
                            do {
                                try LocalPhoneProfiles.remove(profile);selectedProfileID=""
                                camera.stop();activeCalibration=nil;profileSessionConfirmed=false
                                refreshPhoneProfiles()
                            } catch { notice="Could not delete the phone profile." }
                        }.disabled(camera.running)
                    }
                }
                Button("Save active reference profile") { savePhoneProfile() }
                    .disabled(camera.running || activeCalibration?.usesDeviceLock != true || activeCalibration?.corpus.rebuild()?.fit.screened != true)
                Button("Import phone profile") { importPhoneProfile=true }.disabled(camera.running)
                Text("Profiles apply to this phone, camera, diffuser and light source. Confirm the setup before each session. Profiles do not certify measurement accuracy.").font(.footnote)
            }
            Section("Measurement setup") {
                Toggle("Front camera", isOn: $front)
                Button("Use latest camera settings") {
                    guard let plan=observedPlan else { return }
                    camera.stop();held=nil;activeCalibration=nil;profileSessionConfirmed=false;websitePacket=nil
                    front=plan.front;seconds=String(plan.requested.seconds);iso=String(plan.requested.iso)
                    automatic=false;synchronizedFixed=true;continuous=true
                    notice="Observed settings selected for fixed diagnostics. No reference calibration is created."
                }.accessibilityIdentifier("freezeObservedExposure").disabled(observedPlan == nil)
                DisclosureGroup("Advanced capture settings") {
                    Toggle("Automatic exposure", isOn: $automatic)
                    if !automatic {
                        TextField("ISO", text: $iso).keyboardType(.decimalPad)
                        TextField("Exposure seconds", text: $seconds).keyboardType(.decimalPad)
                        Toggle("Synchronized fixed diagnostics",isOn:$synchronizedFixed)
                    }
                    Toggle("Continuous diagnostics", isOn: $continuous)
                    Text("Automatic diagnostics adjust shutter time and sensor ISO. Reference profiles keep their measured settings fixed. Sessions stop after five minutes or when fresh frames are unavailable.")
                        .font(.footnote).foregroundStyle(.secondary)
                }
            }
            Section("Calibration") {
                NavigationLink { IOSExternalMeterView() } label: { Label("External Bluetooth meter",systemImage:"antenna.radiowaves.left.and.right") }
                NavigationLink("Experimental Bayer RAW diagnostics"){IOSBayerDiagnosticView()}
                Button("Reference calibration laboratory"){camera.stop();held=nil;calibrationLab=true}
                Text("Reference estimates require matching, screened evidence. Save a screened synchronized profile above to reuse it on this phone.")
            }
            Section("Advanced analysis") {
                NavigationLink("Light variation") { IOSTemporalLab() }
            }
            Section("Privacy and access") {
                Text("Free, offline diagnostics. No account required. Saved readings stay on this device unless shared.")
            }
        }.navigationTitle("More")
    }

    private func save(_ report: String) {
        guard summary(report) != nil else { return }
        let item = SavedCapture(id: UUID(), date: Date(), report: report)
        do { try LocalHistory.save(item); history.insert(item, at: 0); notice = "Reading saved on this device." }
        catch { notice = "Could not save the reading: " + error.localizedDescription }
    }
}
