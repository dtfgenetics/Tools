import XCTest
@testable import THCSignal

final class BayerStorageDiagnosticsTests: XCTestCase {
    func testPaddedLittleEndianParity() {
        let bytes: [UInt8] = [1,2,3,4,255,255,5,6,7,8,255,255]
        let stats = bytes.withUnsafeBytes { BayerStorageDiagnostics.summarize($0,width:2,height:2,stride:6) }
        XCTAssertEqual(stats?.map(\.meanStoredWord),[513,1027,1541,2055])
        XCTAssertEqual(stats?.map(\.count),[1,1,1,1])
        XCTAssertEqual(stats?.map(\.minimumStoredWord),[513,1027,1541,2055])
        XCTAssertNil(bytes.withUnsafeBytes { BayerStorageDiagnostics.summarize($0,width:2,height:3,stride:6) })
        XCTAssertNil(bytes.withUnsafeBytes { BayerStorageDiagnostics.summarize($0,width:2,height:2,stride:3) })
        XCTAssertNil(bytes.withUnsafeBytes { BayerStorageDiagnostics.summarize($0,width:Int.max,height:2,stride:6) })
        XCTAssertNil(bytes.withUnsafeBytes { BayerStorageDiagnostics.summarize($0,width:1,height:2,stride:6) })
    }
}
