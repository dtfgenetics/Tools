import SwiftUI
import THCSignal

/// Each cell starts a new one-shot, fixed-setting ten-frame reference capture.
struct IOSCanopyMap: View {
    let draft: IOSCalibrationDraft
    @Environment(\.scenePhase) private var scene
    @StateObject private var camera=CameraDiagnostics()
    @State private var grid: IOSMeasuredGrid?
    @State private var confirmed=false
    @State private var notice=""
    @State private var replace=false
    @State private var gridID=UUID()
    @State private var created=Date()
    @State private var nextSize=3
    @State private var captures:[IOSReferenceCapture?]=[]

    private var unit:String {draft.basis == .lux ? "lx" : "µmol/m²/s"}
    var body: some View {
        ScrollView {
            VStack(alignment:.leading,spacing:16) {
                Text("Measured canopy grid").font(.headline)
                Text("Experimental reference estimates · \(draft.basis.rawValue.uppercased()) · \(unit)").font(.subheadline)
                Text("Keep the same phone, diffuser, spectrum, measurement plane and orientation. Move to a cell, settle, then tap it to capture ten fresh frames.").font(.footnote)
                Toggle("Same reference setup confirmed",isOn:$confirmed).disabled(camera.running)
                HStack {
                    Button("3 × 3"){select(3)}
                    Button("5 × 5"){select(5)}
                }.buttonStyle(.bordered).disabled(camera.running)
                if let g=grid {
                    LazyVGrid(columns:Array(repeating:GridItem(.flexible(),spacing:4),count:g.size),spacing:4) {
                        ForEach(0..<g.cells.count,id:\.self){i in
                            let v=g.cells[i]?.value
                            let ratio=(v ?? 0)/max(g.maximum ?? 1,1e-12)
                            Button {capture(i)} label:{
                                Text(g.armed==i ? "…" : v.map{$0.formatted(.number.precision(.fractionLength(0)))} ?? "—")
                                    .font(.caption.monospacedDigit()).minimumScaleFactor(0.5)
                                    .frame(maxWidth:.infinity,minHeight:48)
                                    .background(v == nil ? Color.secondary.opacity(0.12) : Color.green.opacity(0.15+0.65*min(1,ratio)),in:RoundedRectangle(cornerRadius:6))
                            }.buttonStyle(.plain)
                             .accessibilityLabel("Row \(i/g.size+1), column \(i%g.size+1), "+(v.map{$0.formatted()+" "+unit} ?? "unmeasured"))
                             .disabled(camera.running || !confirmed)
                        }
                    }
                    Text("\(g.count) / \(g.cells.count) measured")
                    if let low=g.minimum,let high=g.maximum,let mean=g.mean {
                        Text("Min \(low.formatted(.number.precision(.fractionLength(1)))) · Mean \(mean.formatted(.number.precision(.fractionLength(1)))) · Max \(high.formatted(.number.precision(.fractionLength(1))))").font(.footnote)
                    }
                    if let u=g.uniformity {Text("Complete-grid min/mean uniformity: \(u.formatted(.percent.precision(.fractionLength(1))))")}
                    if g.count>0 {DisclosureGroup("3D intensity chart"){IOSGridColumnChart(grid:g)}}
                    if camera.running {Button("Cancel point",role:.cancel){grid?.cancel();camera.stop();notice="Point cancelled."}}
                    if let json=export(g),g.count>0 {
                        ShareLink(item:json){Label("Export measured map JSON",systemImage:"square.and.arrow.up")}.disabled(camera.running)
                    }
                }
                if !notice.isEmpty {Text(notice).font(.footnote)}
                Text("Only measured cells are shown. No interpolation or certification. Accepted points are saved locally when storage is available.").font(.footnote).foregroundStyle(.secondary)
            }.padding()
        }
        .confirmationDialog("Replace current map?",isPresented:$replace,titleVisibility:.visible){
            Button("Replace map",role:.destructive){create(nextSize)}
        } message:{Text("Saved snapshots remain in history. Export first if local saving failed.")}
        .onChange(of:camera.running){_,running in
            guard !running,let index=grid?.armed else{return}
            guard confirmed,let report=camera.report,let data=report.data(using:.utf8),
                  let capture=try? JSONDecoder().decode(IOSReferenceCapture.self,from:data),
                  let window=draft.corpus.accepted(capture),
                  let estimate=draft.corpus.estimate(capture:capture,physicalUnit:draft.physicalUnit,diffuser:draft.diffuser,spectrum:draft.spectrum,sameSetupConfirmed:confirmed),
                  grid?.record(value:estimate,start:window.start,end:window.end)==true else {
                grid?.cancel();notice="Point rejected: unstable, incomplete or outside reference profile.";return
            }
            captures[index]=capture
            if let g=grid {
                do{try LocalMapArchive.save(archive(g));notice="Measured point saved locally."}
                catch{notice="Point recorded, but local save failed. Export the map to retain it."}
            }
        }
        .onChange(of:scene){_,value in if value != .active {stop()}}
        .onDisappear{stop()}
    }
    private func select(_ n:Int){if (grid?.count ?? 0)>0 {nextSize=n;replace=true}else{create(n)}}
    private func create(_ n:Int){grid=IOSMeasuredGrid(size:n,basis:draft.basis);captures=Array(repeating:nil,count:n*n);gridID=UUID();created=Date();notice="Select a cell to measure."}
    private func capture(_ index:Int){
        guard confirmed,!camera.running,grid?.arm(index)==true else{return}
        notice="Collecting fresh point…"
        camera.start(front:draft.front,seconds:draft.requested.seconds,iso:draft.requested.iso,continuous:false,automatic:false,synchronized:draft.usesDeviceLock)
        if !camera.running {grid?.cancel();notice=camera.status}
    }
    private func stop(){grid?.cancel();camera.stop();confirmed=false}
    private func archive(_ g:IOSMeasuredGrid)->IOSMapArchive {
        .init(id:gridID,created:created,size:g.size,corpus:draft.corpus,captures:captures)
    }
    private struct Snapshot: Encodable {
        let schema="thc-light-ios-measured-grid@1"
        let status="experimental-not-certified"
        let id:UUID
        let created:Date
        let rows:Int,columns:Int
        let basis:String,unit:String
        let cells:[IOSMeasuredGrid.Cell?]
        let measuredCount:Int
        let uniformityMinOverMean:Double?
        let calibrationEvidence:IOSCalibrationCorpus
        let pointCaptures:[IOSReferenceCapture?]
    }
    private func export(_ g:IOSMeasuredGrid)->String? {
        let snapshot=Snapshot(id:gridID,created:created,rows:g.size,columns:g.size,basis:g.basis.rawValue,unit:unit,cells:g.cells,measuredCount:g.count,uniformityMinOverMean:g.uniformity,calibrationEvidence:draft.corpus,pointCaptures:captures)
        return (try? JSONEncoder().encode(snapshot)).flatMap{String(data:$0,encoding:.utf8)}
    }
}
