import SwiftUI
import AVFoundation

@main struct LightLabApp: App {
    var body: some Scene { WindowGroup { DiagnosticView() } }
}
struct DiagnosticView: View {
    @StateObject private var camera = CameraDiagnostics()
    @Environment(\.scenePhase) private var phase
    @State private var front = false
    @State private var iso = "100"
    @State private var seconds = "0.01"
    var body: some View {
        NavigationStack {
            Form {
                Section("Experimental measurement") {
                    Text("Processed camera frames, relative signal only. No calibrated lux, PPFD or ePPFD is inferred. No photographs are stored or uploaded.")
                    Toggle("Front camera", isOn: $front).disabled(camera.running)
                    TextField("ISO", text: $iso).keyboardType(.decimalPad).disabled(camera.running)
                    TextField("Exposure seconds", text: $seconds).keyboardType(.decimalPad).disabled(camera.running)
                    Button("Collect ten frames") {
                        guard let i = Double(iso), let t = Double(seconds) else { camera.status = "Enter numeric exposure and ISO."; return }
                        camera.start(front: front, seconds: t, iso: i)
                    }.disabled(camera.running)
                    Button("Stop capture") { camera.stop() }.disabled(!camera.running)
                }
                Section("Diagnostics") {
                    Text(camera.status).accessibilityLabel(camera.status)
                    if let report = camera.report {
                        ShareLink(item: report) { Label("Share diagnostic JSON", systemImage: "square.and.arrow.up") }
                        Text(report).font(.system(.caption, design: .monospaced)).textSelection(.enabled)
                    }
                }
            }.navigationTitle("THC Light Lab")
        }.onChange(of: phase) { _, value in
            if value != .active { camera.stop() }
        }.onDisappear { camera.stop() }
    }
}
