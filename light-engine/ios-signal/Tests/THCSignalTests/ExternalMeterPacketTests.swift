import XCTest
@testable import THCSignal
final class ExternalMeterPacketTests:XCTestCase {
    func packet(_ type:UInt8=1,_ seq:UInt32=1,_ value:UInt32=800_000,_ age:UInt32=100)->Data {
        var bytes:[UInt8]=[1,type,1,0]
        for word in [seq,value,age]{for shift in [0,8,16,24]{bytes.append(UInt8(truncatingIfNeeded:word >> shift))}}
        return Data(bytes)
    }
    func testDecodeAndStream()throws{
        let valid=try XCTUnwrap(ExternalMeterPacket.decode(packet()))
        XCTAssertEqual(valid.basis,.ppfd);XCTAssertEqual(valid.value,800);XCTAssertEqual(valid.ageMillis,100)
        XCTAssertEqual(ExternalMeterPacket.decode(packet(2))?.basis,.eppfd)
        XCTAssertEqual(ExternalMeterPacket.decode(packet(3,1,200_000_000,1500))?.unit,"lx")
        XCTAssertNil(ExternalMeterPacket.decode(packet(3,1,200_000_001)))
        XCTAssertNil(ExternalMeterPacket.decode(packet(1,1,20_000_001)))
        XCTAssertNil(ExternalMeterPacket.decode(packet(1,1,100,1501)))
        XCTAssertNil(ExternalMeterPacket.decode(packet(9)))
        XCTAssertNil(ExternalMeterPacket.decode(Data(packet().dropLast())))
        for i in [0,2,3]{var bad=packet();bad[i]=2;XCTAssertNil(ExternalMeterPacket.decode(bad))}
        var stream=ExternalMeterPacket.Stream()
        XCTAssertNotNil(stream.accept(packet()))
        XCTAssertNil(stream.accept(packet()))
        XCTAssertNil(stream.accept(packet(1,0)))
        XCTAssertNil(stream.accept(packet(2,2)))
        XCTAssertNotNil(stream.accept(packet(1,2)))
    }
}
