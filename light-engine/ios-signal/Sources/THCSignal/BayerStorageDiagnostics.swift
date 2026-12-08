import Foundation

public struct BayerWordStats: Codable, Equatable, Sendable {
    public let rowParity: Int
    public let columnParity: Int
    public let count: Int
    public let meanStoredWord: Double
    public let minimumStoredWord: UInt16
    public let maximumStoredWord: UInt16
}

/// Storage-word diagnostics, not linearized sensor values. Never infer physical units.
public enum BayerStorageDiagnostics {
    public static func summarize(_ bytes: UnsafeRawBufferPointer, width: Int, height: Int, stride: Int) -> [BayerWordStats]? {
        guard width >= 2, height >= 2, width <= 16384, height <= 16384,
              stride >= width * 2, stride <= 131072, height <= bytes.count / stride else { return nil }
        // Sample both parities at a fixed spacing; padding is never sampled.
        let step = 16
        var result: [BayerWordStats] = []
        for row in 0...1 {
            for col in 0...1 {
                var count = 0
                var sum: UInt64 = 0
                var lo = UInt16.max
                var hi: UInt16 = 0
                for y in Swift.stride(from: row, to: height, by: step) {
                    for x in Swift.stride(from: col, to: width, by: step) {
                        let i = y * stride + x * 2
                        let value = UInt16(bytes[i]) | (UInt16(bytes[i+1]) << 8)
                        count += 1; sum += UInt64(value)
                        lo = min(lo,value); hi = max(hi,value)
                    }
                }
                guard count > 0 else { return nil }
                result.append(.init(rowParity:row,columnParity:col,count:count,
                                    meanStoredWord:Double(sum)/Double(count),minimumStoredWord:lo,maximumStoredWord:hi))
            }
        }
        return result
    }
}
