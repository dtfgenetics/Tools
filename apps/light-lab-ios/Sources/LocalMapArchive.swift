import Foundation
import THCSignal

/// Local read-only measured map storage; archived sessions cannot resume acquisition.
enum LocalMapArchive {
    struct Listing {
        let records: [IOSMapArchive]
        let rejected: Int
    }
    private static func directory() throws -> URL {
        let root = try FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask,
                                               appropriateFor: nil, create: true)
        var dir = root.appendingPathComponent("LightLabMeasuredMaps", isDirectory: true)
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
        var records = [IOSMapArchive](), rejected = 0
        for url in urls where url.pathExtension == "json" {
            guard let metadata = try? url.resourceValues(forKeys:[.fileSizeKey,.isRegularFileKey,.isSymbolicLinkKey]),
                  metadata.isRegularFile == true, metadata.isSymbolicLink == false,
                  let size = metadata.fileSize, size > 0, size <= IOSMapArchive.maximumBytes,
                  let data = try? Data(contentsOf:url),
                  let record = IOSMapArchive.decode(data),
                  url.deletingPathExtension().lastPathComponent == record.id.uuidString
            else { rejected += 1; continue }
            records.append(record)
        }
        return Listing(records:records.sorted { $0.created > $1.created },rejected:rejected)
    }
    static func save(_ record: IOSMapArchive) throws {
        guard let data = record.encoded() else { throw CocoaError(.fileWriteUnknown) }
        let url = try directory().appendingPathComponent(record.id.uuidString).appendingPathExtension("json")
        try data.write(to:url,options:.atomic)
    }
    static func remove(_ record: IOSMapArchive) throws {
        try FileManager.default.removeItem(at:directory().appendingPathComponent(record.id.uuidString).appendingPathExtension("json"))
    }
}
