import SwiftUI
import THCSignal

/// The reference laboratory is separate from the simple meter. Evidence stays in memory.
struct IOSCalibrationLab: View {
    @Environment(\.dismiss) private var dismiss
    @Environment(\.scenePhase) private var scene
    @StateObject private var camera=CameraDiagnostics()
    @Binding var draft: IOSCalibrationDraft?
    let activate: (IOSCalibrationDraft) -> Void
    @State private var phone=""
    @State private var diffuser=""
    @State private var spectrum=""
    @State private var instrument=""
    @State private var calibration=""
    @State private var basis: IOSCalibrationCorpus.Basis = .ppfd
    @State private var front=false
    @State private var exposure="0.01"
    @State private var iso="100"
    @State private var reference=""
    @State private var confirmed=false
    @State private var pending: Double?
    @State private var notice=""
    @State private var freezeConfirmation=false
    @State private var resetConfirmation=false

    var body: some View {
        NavigationStack {
            Form {
                if let d=draft {
                    Section("Fixed setup") {
                        Text("\(d.physicalUnit) · \(d.diffuser) · \(d.spectrum)")
                        Text("\(d.referenceInstrument) · \(d.basis.rawValue.uppercased())")
                        Text("ISO \(d.requested.iso.formatted()) · \(d.requested.seconds.formatted()) s")
                        Text("Fit \(d.fitCount)/3 minimum · Holdout \(d.holdoutCount)/5 minimum")
                        Button("Replace setup",role:.destructive){resetConfirmation=true}.disabled(camera.running)
                    }
                    Section(d.phase == .fit ? "1. Collect fit points" : "2. Independent validation") {
                        Text("Keep the same phone, camera, diffuser, spectrum, orientation and fixed settings. Use a calibrated reference instrument at the same measurement plane.")
                        TextField("Reference reading (\(d.basis.rawValue))",text:$reference).keyboardType(.decimalPad)
                        Toggle("Same setup and reference reading confirmed",isOn:$confirmed)
                        Button("Capture ten frames") {
                            guard let v=Double(reference),v.isFinite,v>0,confirmed else {notice="Enter a positive reference reading and confirm the setup.";return}
                            pending=v; notice="Collecting reference capture…"
                            camera.start(front:d.front,seconds:d.requested.seconds,iso:d.requested.iso,continuous:false,automatic:false)
                        }.disabled(camera.running || !confirmed)
                        if camera.running { Button("Cancel capture",role:.cancel){pending=nil;camera.stop();notice="Capture cancelled."} }
                        if d.phase == .fit {
                            Button("Freeze fit and begin holdout"){freezeConfirmation=true}.disabled(camera.running || d.fitCount<3)
                        }
                        Text(camera.status).font(.footnote)
                    }
                    Section("Validation and export") {
                        if let model=d.corpus.rebuild() {
                            Text("Holdout MAPE: \(model.fit.mape.formatted(.number.precision(.fractionLength(2))))%")
                            Text("Holdout P95: \(model.fit.p95.formatted(.number.precision(.fractionLength(2))))%")
                            Text(model.fit.screened ? "Experimental screen passed. Not certified." : "Validation failed. No physical-unit estimate.")
                            Button("Use experimental profile") {activate(d);dismiss()}.disabled(camera.running || !model.fit.screened)
                        } else { Text("A valid fit and five independent holdout captures are required.") }
                        if let data=try? JSONEncoder().encode(d.corpus),let json=String(data:data,encoding:.utf8) {
                            ShareLink(item:json){Label("Export reference evidence",systemImage:"square.and.arrow.up")}.disabled(camera.running)
                        }
                    }
                } else {
                    Section("Reference setup") {
                        TextField("Phone label (not serial number)",text:$phone)
                        TextField("Diffuser ID",text:$diffuser)
                        TextField("Lamp / spectrum ID",text:$spectrum)
                        TextField("Reference instrument",text:$instrument)
                        TextField("Reference calibration record",text:$calibration)
                        Picker("Reference units",selection:$basis){Text("PPFD").tag(IOSCalibrationCorpus.Basis.ppfd);Text("ePPFD").tag(IOSCalibrationCorpus.Basis.eppfd);Text("Lux").tag(IOSCalibrationCorpus.Basis.lux)}
                        Toggle("Front camera",isOn:$front)
                        TextField("Fixed ISO",text:$iso).keyboardType(.decimalPad)
                        TextField("Fixed exposure (s)",text:$exposure).keyboardType(.decimalPad)
                        Button("Create calibration setup"){
                            guard let i=Double(iso),let t=Double(exposure),let next=IOSCalibrationDraft(physicalUnit:phone,diffuser:diffuser,spectrum:spectrum,referenceInstrument:instrument,referenceCalibration:calibration,basis:basis,requested:Exposure(seconds:t,iso:i),front:front) else {notice="Complete all setup fields and enter valid fixed settings.";return}
                            draft=next;notice="Setup created."
                        }
                    }
                }
                if !notice.isEmpty {Text(notice).font(.footnote)}
                Text("Experimental processed-camera calibration, not a certified meter. Keep this app open for the same-clock experiment; export before quitting. No photos are stored.").font(.footnote)
            }.navigationTitle("Reference calibration")
                .toolbar{ToolbarItem(placement:.cancellationAction){Button("Done"){pending=nil;camera.stop();dismiss()}}}
                .confirmationDialog("Freeze fit points?",isPresented:$freezeConfirmation,titleVisibility:.visible){
                    Button("Begin independent holdout"){if draft?.beginHoldout() == true {confirmed=false;notice="Fit frozen. Begin a separate reference validation session."}}
                } message:{Text("Use a separately scheduled validation session. Fit points cannot be changed after this.")}
                .confirmationDialog("Replace calibration evidence?",isPresented:$resetConfirmation,titleVisibility:.visible){
                    Button("Replace",role:.destructive){draft=nil;confirmed=false;notice="Setup cleared."}
                } message:{Text("Export the current evidence first if you want to retain it.")}
                .onChange(of:camera.running){_,running in
                    guard !running,let value=pending else{return}
                    pending=nil;confirmed=false;reference=""
                    guard let report=camera.report,let data=report.data(using:.utf8),
                          let capture=try? JSONDecoder().decode(IOSReferenceCapture.self,from:data),
                          draft?.append(capture:capture,reference:value,confirmed:true) == true else {
                        notice="Capture rejected or incomplete: check stability, settings, chronology and fit.";return
                    }
                    notice="Reference pair recorded."
                }
                .onChange(of:scene){_,value in if value != .active {pending=nil;camera.stop();confirmed=false}}
                .onDisappear{pending=nil;camera.stop()}
        }
    }
}
