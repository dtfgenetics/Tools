import Foundation

/// THC BLE meter v1. Instrument-reported values, not independently calibrated.
public struct ExternalMeterPacket: Equatable, Sendable {
    public static let service = "a1892c20-5f10-4c12-ae9d-8e24c4200010"
    public static let reading = "a1892c20-5f10-4c12-ae9d-8e24c4200011"
    public enum Basis: String, Sendable { case ppfd, eppfd, lux }
    public let basis: Basis
    public let sequence: UInt32
    public let ageMillis: UInt32
    public let value: Double
    public var unit: String { basis == .lux ? "lx" : "µmol/m²/s" }

    public static func decode(_ data: Data) -> Self? {
        let b = Array(data)
        guard b.count == 16,b[0] == 1,b[2] == 1,b[3] == 0 else{return nil}
        let basis: Basis
        switch b[1] {
        case 1: basis = .ppfd
        case 2: basis = .eppfd
        case 3: basis = .lux
        default: return nil
        }
        func word(_ i:Int)->UInt32 {
            UInt32(b[i]) | (UInt32(b[i+1]) << 8) | (UInt32(b[i+2]) << 16) | (UInt32(b[i+3]) << 24)
        }
        let age=word(12),value=word(8)
        guard age<=1500,value <= (basis == .lux ? 200_000_000:20_000_000) else{return nil}
        return .init(basis:basis,sequence:word(4),ageMillis:age,value:Double(value)/1000)
    }

    public struct Stream: Sendable {
        private var last: ExternalMeterPacket?
        public init(){}
        public mutating func accept(_ data:Data)->ExternalMeterPacket? {
            guard let next=ExternalMeterPacket.decode(data) else{return nil}
            if let last, next.sequence<=last.sequence || next.basis != last.basis {return nil}
            last=next;return next
        }
    }
}
