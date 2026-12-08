import SwiftUI
import THCSignal

struct IOSTemporalLab: View {
    @Environment(\.scenePhase) private var phase
    @StateObject private var camera=CameraDiagnostics()
    @State private var front=false
    @State private var seconds="0.005"
    @State private var iso="100"
    @State private var notice=""
    private struct Evidence: Decodable {
        let schema:String,status:String
        let samples:[CaptureSample]
    }
    private var result:IOSTemporalResult? {
        guard !camera.running,let report=camera.report,let data=report.data(using:.utf8),
              let evidence=try? JSONDecoder().decode(Evidence.self,from:data),
              evidence.schema=="thc-light-ios-temporal-series@1",evidence.status=="uncalibrated",
              evidence.samples.count==64 else{return nil}
        return IOSTemporalAnalysis.analyze(evidence.samples)
    }
    var body:some View {
        Form {
            Section("Sampled light variation") {
                Text("Hold the phone and lighting setup steady. Collect 64 video frames at fixed ISO and exposure. This is not a certified flicker meter.")
                Button("Measure light variation"){
                    guard let t=Double(seconds),let i=Double(iso),t.isFinite,t>0,t<=0.25,i.isFinite,i>0 else {
                        notice="Enter valid fixed exposure settings.";return
                    }
                    notice="";camera.start(front:front,seconds:t,iso:i,continuous:false,automatic:false,temporal:true)
                }.disabled(camera.running)
                if camera.running {Button("Stop",role:.cancel){camera.stop()}}
                Text(camera.status).font(.footnote)
                if !notice.isEmpty {Text(notice).font(.footnote)}
            }
            Section("Results") {
                if let r=result {
                    LabeledContent("Observed modulation",value:r.observedModulationPercent.formatted(.number.precision(.fractionLength(1)))+"%")
                    LabeledContent("Relative variation (CV)",value:r.coefficientOfVariationPercent.formatted(.number.precision(.fractionLength(1)))+"%")
                    LabeledContent("Median sampling rate",value:r.medianSampleRateHz.formatted(.number.precision(.fractionLength(1)))+" Hz")
                    LabeledContent("Maximum timing deviation",value:r.maxIntervalDeviationPercent.formatted(.number.precision(.fractionLength(1)))+"%")
                    if let f=r.sampledFrequencyHz {
                        LabeledContent("Sampled periodic component",value:f.formatted(.number.precision(.fractionLength(2)))+" Hz")
                    } else {Text("No reliable sampled frequency: "+r.frequencyReason.replacingOccurrences(of:"-",with:" ")).font(.footnote)}
                    Text("Exposure integration and aliasing can hide or misrepresent source flicker. A low result does not establish flicker-free lighting.").font(.footnote)
                } else {Text("No accepted fixed-setting temporal series.").foregroundStyle(.secondary)}
                if !camera.running,let report=camera.report {
                    ShareLink(item:report){Label("Export temporal evidence",systemImage:"square.and.arrow.up")}
                }
            }
            Section {
                DisclosureGroup("Advanced fixed settings"){
                    Toggle("Front camera",isOn:$front)
                    TextField("Exposure (seconds)",text:$seconds).keyboardType(.decimalPad)
                    TextField("ISO",text:$iso).keyboardType(.decimalPad)
                }.disabled(camera.running)
            }
        }.navigationTitle("Light variation")
        .onChange(of:phase){_,value in if value != .active {camera.stop()}}
        .onDisappear{camera.stop()}
    }
}
