import XCTest
@testable import THCSignal

final class ReferenceFitTests: XCTestCase {
    func testFitAndRejection() throws {
        func p(_ x: Double, _ y: Double) -> ReferencePoint { .init(signal: x, reference: y) }
        let fit = [p(1,100),p(2,200),p(3,300)]
        let hold = [p(1.1,110),p(1.5,150),p(2,200),p(2.5,250),p(2.9,290)]
        let model = try XCTUnwrap(ReferenceFit(fit: fit, holdout: hold))
        XCTAssertTrue(model.screened)
        XCTAssertLessThan(model.mape, 1e-10)
        XCTAssertEqual(model.estimate(signal: 1), 100)
        XCTAssertEqual(model.estimate(signal: 3), 300)
        XCTAssertEqual(model.estimate(signal: 2.25), 225)
        XCTAssertNil(model.estimate(signal: 0.9))
        XCTAssertNil(model.estimate(signal: 3.1))
        XCTAssertNil(model.estimate(signal: .nan))
        XCTAssertNil(ReferenceFit(fit: Array(fit.prefix(2)), holdout: hold))
        XCTAssertNil(ReferenceFit(fit: fit, holdout: Array(hold.prefix(4))))
        XCTAssertNil(ReferenceFit(fit: [p(1,100),p(1,150),p(3,300)], holdout: hold))
        XCTAssertNil(ReferenceFit(fit: [p(1,100),p(2,90),p(3,300)], holdout: hold))
        XCTAssertNil(ReferenceFit(fit: fit, holdout: Array(repeating: p(2,200), count: 5)))
        XCTAssertNil(ReferenceFit(fit: fit, holdout: hold + [p(4,400)]))
        XCTAssertNil(ReferenceFit(fit: fit, holdout: hold + [p(2,.infinity)]))
        let failed = try XCTUnwrap(ReferenceFit(fit: fit, holdout: hold.map { p($0.signal, $0.reference * 2) }))
        XCTAssertFalse(failed.screened)
        XCTAssertNil(failed.estimate(signal: 2))
    }
}
