import XCTest
@testable import THCSignal

final class SignalTests: XCTestCase {
    private func frame(_ value: UInt8) -> [UInt8] {
        Array(repeating: [value, value, value, 255], count: 16).flatMap { $0 }
    }
    private func analyze(_ bytes: [UInt8], exposure: Exposure = .init(seconds: 0.01, iso: 100),
                         width: Int = 4, height: Int = 4, stride: Int = 16, step: Int = 1) -> DiagnosticSignal? {
        SignalDiagnostics.analyze(bgra: bytes, width: width, height: height,
                                  bytesPerRow: stride, exposure: exposure, border: 0, step: step)
    }
    func testFrameSignalAndExposureRatio() throws {
        let a = try XCTUnwrap(analyze(frame(100)))
        let b = try XCTUnwrap(analyze(frame(100), exposure: .init(seconds: 0.02, iso: 100)))
        XCTAssertEqual(a.stats.sampleCount, 16)
        XCTAssertEqual(a.stats.meanLinearR, FrameAnalyzer.linearLUT[100], accuracy: 1e-12)
        XCTAssertEqual(a.relativeSignal / b.relativeSignal, 2, accuracy: 1e-12)
    }
    func testRejectsInvalidAndClippedInputs() {
        XCTAssertNil(analyze(frame(255)))
        XCTAssertNil(analyze(frame(0)))
        XCTAssertNil(analyze([]))
        XCTAssertNil(analyze(frame(100), width: -1))
        XCTAssertNil(analyze(frame(100), stride: 15))
        XCTAssertNil(analyze(frame(100), step: 0))
        XCTAssertNil(analyze(frame(100), exposure: .init(seconds: 0, iso: 100)))
        XCTAssertNil(analyze(frame(100), exposure: .init(seconds: .nan, iso: 100)))
    }
    func testExposureLadderAndWindow() {
        let ladder = ExposureLadder(minSeconds: 1.0/8000, maxSeconds: 1.0/30, minISO: 50, maxISO: 1600, stepStops: 1)
        for (a,b) in zip(ladder.steps, ladder.steps.dropFirst()) {
            XCTAssertEqual(a.normalized / b.normalized, 2, accuracy: 1e-9)
        }
        var stats = RollingStats(capacity: 3)
        for _ in 0..<5 { stats.add(42) }
        XCTAssertEqual(stats.mean, 42)
        XCTAssertEqual(stats.coefficientOfVariation, 0)
        XCTAssertTrue(stats.isFull)
        XCTAssertFalse(exposureMatches(requested: .init(seconds: 0.01, iso: 100),
                                       reported: .init(seconds: 0.02, iso: 100), tolerance: 0.1))
    }
}
