import Foundation
import CryptoKit

/// Reusable, exact-unit calibration. A checksum detects changed files; it is
/// not an instrument certificate or authorization to transfer between phones.
public struct IOSPhoneProfile: Codable, Sendable, Identifiable {
    public static let maximumBytes = 2_000_000
    public let schema: String
    public let id: String
    public let name: String
    public let savedAt: Date
    public let corpus: IOSCalibrationCorpus

    private static func digest(_ corpus: IOSCalibrationCorpus) -> String? {
        let encoder=JSONEncoder();encoder.outputFormatting=[.sortedKeys]
        guard let data=try? encoder.encode(corpus),data.count <= maximumBytes else { return nil }
        return SHA256.hash(data:data).map{String(format:"%02x",$0)}.joined()
    }
    public init?(name:String,corpus:IOSCalibrationCorpus,savedAt:Date=Date()) {
        guard corpus.usesDeviceLock,corpus.rebuild()?.fit.screened == true,
              let id=Self.digest(corpus),!name.trimmingCharacters(in:.whitespacesAndNewlines).isEmpty,name.count <= 160,
              savedAt.timeIntervalSince1970.isFinite else { return nil }
        self.schema="thc-light-ios-phone-profile@1";self.id=id;self.name=name;self.savedAt=savedAt;self.corpus=corpus
    }
    public var isValid:Bool {
        schema == "thc-light-ios-phone-profile@1" && corpus.usesDeviceLock &&
        !name.trimmingCharacters(in:.whitespacesAndNewlines).isEmpty && name.count <= 160 &&
        savedAt.timeIntervalSince1970.isFinite && Self.digest(corpus) == id && corpus.rebuild()?.fit.screened == true
    }
    public func matches(physicalUnit:String,hardware:String,os:String) -> Bool {
        guard isValid,corpus.physicalUnit == physicalUnit,let identity=corpus.rebuild()?.identity else { return false }
        return identity.hardware == hardware && identity.os == os
    }
    public func encoded() -> Data? {
        guard isValid,let data=try? JSONEncoder().encode(self),data.count <= Self.maximumBytes else { return nil }
        return data
    }
    public static func decode(_ data:Data) -> Self? {
        guard !data.isEmpty,data.count <= maximumBytes,
              let value=try? JSONDecoder().decode(Self.self,from:data),value.isValid else { return nil }
        return value
    }
    /// Select only one exact matching setup; ambiguity never selects arbitrarily.
    public static func select(_ profiles:[Self],physicalUnit:String,hardware:String,os:String,
                              diffuser:String,spectrum:String,front:Bool) -> Self? {
        guard profiles.count <= 100 else { return nil }
        let candidates=profiles.filter {
            $0.matches(physicalUnit:physicalUnit,hardware:hardware,os:os) &&
            $0.corpus.diffuser == diffuser && $0.corpus.spectrum == spectrum &&
            $0.corpus.rebuild()?.identity.camera == (front ? "front" : "back")
        }
        let ids=Set(candidates.map(\.id))
        return ids.count == 1 ? candidates.first : nil
    }
}
