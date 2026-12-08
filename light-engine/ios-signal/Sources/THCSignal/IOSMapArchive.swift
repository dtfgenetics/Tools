import Foundation

/// Read-only measured map archive. Never resumes a historical capture session.
public struct IOSMapArchive: Codable, Sendable, Identifiable {
    public static let maximumBytes = 2_000_000
    public let schema: String
    public let status: String
    public let id: UUID
    public let created: Date
    public let rows: Int, columns: Int
    public let basis: String, unit: String
    public let cells: [IOSMeasuredGrid.Cell?]
    public let measuredCount: Int
    public let uniformityMinOverMean: Double?
    public let calibrationEvidence: IOSCalibrationCorpus

    public init?(id: UUID, created: Date, grid: IOSMeasuredGrid, evidence: IOSCalibrationCorpus) {
        schema = "thc-light-ios-measured-grid@1"
        status = "experimental-not-certified"
        self.id = id; self.created = created
        rows = grid.size; columns = grid.size
        basis = grid.basis.rawValue; unit = grid.basis == .lux ? "lx" : "µmol/m²/s"
        cells = grid.cells; measuredCount = grid.count
        uniformityMinOverMean = grid.uniformity
        calibrationEvidence = evidence
        guard isValid else { return nil }
    }
    public var values: [Double] { cells.compactMap { $0?.value } }
    public var mean: Double? {
        let v = values
        return v.isEmpty ? nil : v.reduce(0,+) / Double(v.count)
    }
    public var minimum: Double? { values.min() }
    public var maximum: Double? { values.max() }
    public var uniformity: Double? {
        guard values.count == cells.count, let low = minimum, let avg = mean, avg > 0 else { return nil }
        return low / avg
    }
    public var isValid: Bool {
        guard schema == "thc-light-ios-measured-grid@1", status == "experimental-not-certified",
              created.timeIntervalSinceReferenceDate.isFinite, rows == 3 || rows == 5,
              columns == rows, cells.count == rows * columns,
              let b = IOSCalibrationCorpus.Basis(rawValue:basis), b == calibrationEvidence.basis,
              unit == (b == .lux ? "lx" : "µmol/m²/s"),
              calibrationEvidence.rebuild()?.fit.screened == true,
              measuredCount == values.count, measuredCount > 0,
              let end = calibrationEvidence.observations.last?.capture.samples.last?.timestampSeconds
        else { return false }
        var timestamps = Set<Double>()
        for cell in cells.compactMap({$0}) {
            guard cell.value.isFinite, cell.value >= 0, cell.value <= 1e9,
                  cell.timestamp.isFinite, cell.timestamp > end,
                  timestamps.insert(cell.timestamp).inserted else { return false }
        }
        // Cached statistics are consistency checks only, never authoritative.
        switch (uniformity,uniformityMinOverMean) {
        case (nil,nil): return true
        case let (a?,b?): return b.isFinite && abs(a-b) <= 1e-12
        default: return false
        }
    }
    public func encoded() -> Data? {
        guard isValid, let data = try? JSONEncoder().encode(self), data.count <= Self.maximumBytes else { return nil }
        return data
    }
    public static func decode(_ data: Data) -> Self? {
        guard !data.isEmpty, data.count <= maximumBytes,
              let result = try? JSONDecoder().decode(Self.self,from:data), result.isValid else { return nil }
        return result
    }
}
