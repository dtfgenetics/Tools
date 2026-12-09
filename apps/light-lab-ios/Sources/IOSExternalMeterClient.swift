import Foundation
import CoreBluetooth
import Combine
import THCSignal

/// Foreground, user-selected read-only BLE connection. No camera calibration integration.
final class IOSExternalMeterClient: NSObject, ObservableObject, CBCentralManagerDelegate, CBPeripheralDelegate {
    struct Device: Identifiable {
        let id: UUID
        let name: String
    }
    @Published private(set) var devices:[Device]=[]
    @Published private(set) var status="Not connected"
    @Published private(set) var reading:ExternalMeterPacket?
    @Published private(set) var active=false

    private var central:CBCentralManager?
    private var discovered:[UUID:CBPeripheral]=[:]
    private var peripheral:CBPeripheral?
    private var characteristic:CBCharacteristic?
    private var stream=ExternalMeterPacket.Stream()
    private var timer:Timer?
    private var deadline:TimeInterval=0
    private var readStarted:TimeInterval?
    private var expires:TimeInterval=0
    private var nextRead:TimeInterval=0
    private var scanning=false
    private let service=CBUUID(string:ExternalMeterPacket.service)
    private let readingID=CBUUID(string:ExternalMeterPacket.reading)
    private var now:TimeInterval {ProcessInfo.processInfo.systemUptime}

    func scan(){
        stop()
        devices=[];discovered=[:];active=true;scanning=true
        status="Starting Bluetooth…";deadline=now+15
        central=CBCentralManager(delegate:self,queue:.main)
        timer=Timer.scheduledTimer(withTimeInterval:0.2,repeats:true){[weak self] _ in self?.tick()}
    }
    func select(_ id:UUID){
        guard active,scanning,let central,let target=discovered[id],central.state == .poweredOn else{return}
        central.stopScan();scanning=false;peripheral=target
        devices=[];discovered=[:];reading=nil;stream = .init()
        target.delegate=self;deadline=now+10;status="Connecting…"
        central.connect(target)
    }
    func stop(){finish("Not connected")}
    private func finish(_ message:String){
        timer?.invalidate();timer=nil
        let old=peripheral;peripheral=nil;characteristic=nil
        central?.stopScan()
        if let old{old.delegate=nil;central?.cancelPeripheralConnection(old)}
        central?.delegate=nil;central=nil
        devices=[];discovered=[:];reading=nil;readStarted=nil
        scanning=false;active=false;deadline=0;expires=0;nextRead=0;stream = .init()
        status=message
    }
    private func tick(){
        guard active else{return}
        let time=now
        if reading != nil,time>=expires{reading=nil}
        if deadline>0,time>=deadline{finish(scanning ? "Scan ended. Scan again to find devices." : "Connection or discovery timed out.");return}
        if let started=readStarted {
            if time-started>=2{finish("Meter read timed out. Reconnect to continue.")}
            return
        }
        guard let peripheral,let characteristic,time>=nextRead else{return}
        readStarted=time;peripheral.readValue(for:characteristic)
    }
    func centralManagerDidUpdateState(_ central:CBCentralManager){
        guard self.central === central,active else{return}
        switch central.state {
        case .poweredOn:
            if scanning{status="Select a compatible meter";central.scanForPeripherals(withServices:[service],options:nil)}
        case .unknown,.resetting: status="Waiting for Bluetooth…"
        case .unauthorized:finish("Bluetooth permission denied. Check Settings.")
        case .poweredOff:finish("Bluetooth is off.")
        case .unsupported:finish("Bluetooth LE unavailable.")
        @unknown default:finish("Bluetooth unavailable.")
        }
    }
    func centralManager(_ central:CBCentralManager,didDiscover peripheral:CBPeripheral,advertisementData:[String:Any],rssi RSSI:NSNumber){
        guard self.central === central,active,scanning,discovered.count<50,discovered[peripheral.identifier]==nil else{return}
        discovered[peripheral.identifier]=peripheral
        let name=(advertisementData[CBAdvertisementDataLocalNameKey] as? String) ?? peripheral.name ?? "THC-compatible meter"
        devices.append(Device(id:peripheral.identifier,name:String(name.prefix(100))))
    }
    func centralManager(_ central:CBCentralManager,didConnect peripheral:CBPeripheral){
        guard self.central === central,self.peripheral === peripheral,active else{return}
        deadline=now+10;status="Discovering meter service…";peripheral.discoverServices([service])
    }
    func centralManager(_ central:CBCentralManager,didFailToConnect peripheral:CBPeripheral,error:Error?){
        guard self.central === central,self.peripheral === peripheral else{return};finish("Connection failed.")
    }
    func centralManager(_ central:CBCentralManager,didDisconnectPeripheral peripheral:CBPeripheral,error:Error?){
        guard self.central === central,self.peripheral === peripheral else{return};finish("Meter disconnected.")
    }
    func peripheral(_ peripheral:CBPeripheral,didDiscoverServices error:Error?){
        guard self.peripheral === peripheral,active else{return}
        guard error==nil,let target=peripheral.services?.first(where:{$0.uuid==service}) else{finish("Compatible service not found.");return}
        deadline=now+10;peripheral.discoverCharacteristics([readingID],for:target)
    }
    func peripheral(_ peripheral:CBPeripheral,didDiscoverCharacteristicsFor service:CBService,error:Error?){
        guard self.peripheral === peripheral,active,service.uuid==self.service else{return}
        guard error==nil,let target=service.characteristics?.first(where:{$0.uuid==readingID && $0.properties.contains(.read)}) else{finish("Readable measurement characteristic unavailable.");return}
        characteristic=target;deadline=0;nextRead=now;status="Waiting for instrument reading…"
    }
    func peripheral(_ peripheral:CBPeripheral,didUpdateValueFor characteristic:CBCharacteristic,error:Error?){
        guard self.peripheral === peripheral,self.characteristic === characteristic,active,let started=readStarted else{return}
        let time=now;readStarted=nil;nextRead=time+1
        guard error==nil,let data=characteristic.value,let result=stream.accept(data) else{finish("Invalid, stale or incompatible packet. Reconnect to continue.");return}
        // Conservatively charge the complete read round trip against the advertised freshness budget.
        let remaining=1.5-Double(result.ageMillis)/1000-(time-started)
        guard remaining>0 else{finish("Reading exceeded freshness limit.");return}
        reading=result;expires=time+remaining;status="Instrument-reported reading"
    }
}
