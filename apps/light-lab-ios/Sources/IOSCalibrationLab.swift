import SwiftUI
import THCSignal

/// The reference laboratory is separate from the simple meter. Evidence stays in memory.
struct IOSCalibrationLab: View {
    @Environment(\.dismiss) private var dismiss
    @Environment(\.scenePhase) private var scene
    @StateObject private var camera=CameraDiagnostics()
    @Binding var draft: IOSCalibrationDraft?
    let activate: (IOSCalibrationDraft) -> Void
    @State private var phone=LocalPhoneIdentity.id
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
    @State private var archives: [IOSCalibrationArchive] = []
    @State private var rejectedArchives = 0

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
                            camera.start(front:d.front,seconds:d.requested.seconds,iso:d.requested.iso,continuous:false,automatic:false,synchronized:d.usesDeviceLock)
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
                            Button("Save calibration evidence on device") {archive(d)}.disabled(camera.running)
                        } else { Text("A valid fit and five independent holdout captures are required.") }
                        if let data=try? JSONEncoder().encode(d.corpus),let json=String(data:data,encoding:.utf8) {
                            ShareLink(item:json){Label("Export reference evidence",systemImage:"square.and.arrow.up")}.disabled(camera.running)
                        }
                    }
                } else {
                    Section("Reference setup") {
                        Text("This phone · " + CameraDiagnostics.hardwareModel())
                        TextField("Diffuser ID",text:$diffuser)
                        TextField("Lamp / spectrum ID",text:$spectrum)
                        TextField("Reference instrument",text:$instrument)
                        TextField("Reference calibration record",text:$calibration)
                        Picker("Reference units",selection:$basis){Text("PPFD").tag(IOSCalibrationCorpus.Basis.ppfd);Text("ePPFD").tag(IOSCalibrationCorpus.Basis.eppfd);Text("Lux").tag(IOSCalibrationCorpus.Basis.lux)}
                        Toggle("Front camera",isOn:$front)
                        TextField("Fixed ISO",text:$iso).keyboardType(.decimalPad)
                        TextField("Fixed exposure (s)",text:$exposure).keyboardType(.decimalPad)
                        Button("Create calibration setup"){
                            guard let i=Double(iso),let t=Double(exposure),let next=IOSCalibrationDraft(physicalUnit:phone,diffuser:diffuser,spectrum:spectrum,referenceInstrument:instrument,referenceCalibration:calibration,basis:basis,requested:Exposure(seconds:t,iso:i),front:front,usesDeviceLock:true) else {notice="Complete all setup fields and enter valid fixed settings. Local profile storage must be available.";return}
                            draft=next;notice="Setup created."
                        }
                    }
                }
                Section("Saved calibration evidence") {
                    if archives.isEmpty { Text("No completed evidence saved.").foregroundStyle(.secondary) }
                    if rejectedArchives > 0 {
                        Text("\(rejectedArchives) invalid archive file(s) withheld.").font(.footnote)
                    }
                    ForEach(archives) { record in
                        VStack(alignment:.leading,spacing:6) {
                            Text(record.corpus.physicalUnit + " · " + record.corpus.basis.rawValue.uppercased())
                            Text(record.savedAt.formatted(date:.abbreviated,time:.shortened)).font(.caption)
                            if let model=record.corpus.rebuild() {
                                Text(model.fit.screened ? "Experimental screen passed" : "Validation failed").font(.footnote)
                                Text("Holdout MAPE: \(model.fit.mape.formatted(.number.precision(.fractionLength(2))))%").font(.footnote)
                            }
                            if let data=record.encoded(),let json=String(data:data,encoding:.utf8) {
                                ShareLink(item:json){Label("Export archived evidence",systemImage:"square.and.arrow.up")}
                            }
                        }
                    }.onDelete { offsets in
                        for record in offsets.map({archives[$0]}) {
                            do { try LocalCalibrationArchive.remove(record) }
                            catch { notice="Could not delete evidence: " + error.localizedDescription }
                        }
                        refreshArchives()
                    }
                    Text("Archives remain review-only. Screened synchronized captures can be saved as reusable profiles in More.").font(.footnote)
                }.disabled(camera.running)
                if !notice.isEmpty {Text(notice).font(.footnote)}
                Text("Experimental processed-camera calibration, not a certified meter. Keep this app open for the same-clock experiment. Save completed evidence for later review. No photos are stored.").font(.footnote)
            }.navigationTitle("Reference calibration")
                .task { refreshArchives() }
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
    private func refreshArchives() {
        do {
            let listing=try LocalCalibrationArchive.list()
            archives=listing.records;rejectedArchives=listing.rejected
        } catch {notice="Could not read saved evidence: " + error.localizedDescription}
    }

    private func archive(_ draft: IOSCalibrationDraft) {
        guard let record=IOSCalibrationArchive(corpus:draft.corpus) else {
            notice="Complete the reference evidence before saving.";return
        }
        do {
            try LocalCalibrationArchive.save(record)
            notice="Calibration evidence saved on this device."
            refreshArchives()
        } catch {notice="Could not save evidence: " + error.localizedDescription}
    }

}
