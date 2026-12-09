import SwiftUI
import THCSignal

struct IOSExternalMeterView: View {
    @StateObject private var client=IOSExternalMeterClient()
    @Environment(\.scenePhase) private var scene
    var body:some View {
        Form{
            Section("External Bluetooth meter"){
                Text(client.status)
                if let value=client.reading {
                    Text(value.value.formatted(.number.precision(.fractionLength(1)))) .font(.largeTitle.monospacedDigit())
                    Text(value.basis.rawValue.uppercased()+" · "+value.unit)
                }else{Text("—").font(.largeTitle)}
                Text("Instrument-reported only. Not authenticated or independently calibrated.").font(.footnote)
                if client.active {Button("Disconnect / stop scan",role:.cancel){client.stop()}}
                else{Button("Scan for compatible meters"){client.scan()}}
                ForEach(client.devices){device in
                    Button{client.select(device.id)}label:{VStack(alignment:.leading){Text(device.name);Text(device.id.uuidString).font(.caption2).foregroundStyle(.secondary)}}
                }
            }
            Section("Compatibility"){
                Text("THC external light meter BLE protocol v1 only. Commercial meter support has not been verified. Values are not used for phone calibration or daily light dose.")
                    .font(.footnote)
            }
        }.navigationTitle("External meter")
            .onDisappear{client.stop()}
            .onChange(of:scene){_,value in if value != .active{client.stop()}}
    }
}
