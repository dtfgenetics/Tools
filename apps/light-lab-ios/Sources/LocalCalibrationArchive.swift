import Foundation
import THCSignal

/// Separate from measurement history; archive files cannot activate a calibration.
enum LocalCalibrationArchive {
    struct Listing {
        let records: [IOSCalibrationArchive]
        let rejected: Int
    }
    private static func directory() throws -> URL {
        let root = try FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask,
                                               appropriateFor: nil, create: true)
        var dir = root.appendingPathComponent("LightLabCalibrationEvidence", isDirectory: true)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        try dir.setResourceValues(values)
        return dir
    }
    static func list() throws -> Listing {
        let urls = try FileManager.default.contentsOfDirectory(at: directory(),
            includingPropertiesForKeys: [.fileSizeKey,.isRegularFileKey,.isSymbolicLinkKey],
            options: [.skipsHiddenFiles])
        var records = [IOSCalibrationArchive](), rejected = 0
        for url in urls where url.pathExtension == "json" {
            guard let metadata = try? url.resourceValues(forKeys:[.fileSizeKey,.isRegularFileKey,.isSymbolicLinkKey]),
                  metadata.isRegularFile == true, metadata.isSymbolicLink == false,
                  let size = metadata.fileSize, size > 0, size <= IOSCalibrationArchive.maximumBytes,
                  let data = try? Data(contentsOf:url),
                  let record = IOSCalibrationArchive.decode(data),
                  url.deletingPathExtension().lastPathComponent == record.id.uuidString
            else { rejected += 1; continue }
            records.append(record)
        }
        return Listing(records:records.sorted { $0.savedAt > $1.savedAt },rejected:rejected)
    }
    static func save(_ record: IOSCalibrationArchive) throws {
        guard let data = record.encoded() else { throw CocoaError(.fileWriteUnknown) }
        let url = try directory().appendingPathComponent(record.id.uuidString).appendingPathExtension("json")
        try data.write(to:url,options:.atomic)
    }
    static func remove(_ record: IOSCalibrationArchive) throws {
        try FileManager.default.removeItem(at:directory().appendingPathComponent(record.id.uuidString).appendingPathExtension("json"))
    }
}
