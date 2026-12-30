import Foundation
import THCSignal

/// Installation identity and profiles are local and excluded from backup. A
/// restored/copied installation cannot silently claim another phone's profile.
enum LocalPhoneIdentity {
    static func directory() throws -> URL {
        let root=try FileManager.default.url(for:.applicationSupportDirectory,in:.userDomainMask,
                                             appropriateFor:nil,create:true)
        var dir=root.appendingPathComponent("LightLabPhoneProfiles",isDirectory:true)
        try FileManager.default.createDirectory(at:dir,withIntermediateDirectories:true)
        var values=URLResourceValues();values.isExcludedFromBackup=true
        try dir.setResourceValues(values)
        return dir
    }
    static let id:String = {
        do {
            let file=try directory().appendingPathComponent("installation-id")
            if FileManager.default.fileExists(atPath:file.path) {
                let value=try String(contentsOf:file,encoding:.utf8)
                return UUID(uuidString:value) == nil ? "" : value
            }
            let value=UUID().uuidString
            try Data(value.utf8).write(to:file,options:.atomic)
            return value
        } catch { return "" } // Calibration fails closed when durable identity is unavailable.
    }()
}

enum LocalPhoneProfiles {
    struct Listing { let profiles:[IOSPhoneProfile];let rejected:Int }
    static func list() throws -> Listing {
        let dir=try LocalPhoneIdentity.directory()
        let files=try FileManager.default.contentsOfDirectory(at:dir,
            includingPropertiesForKeys:[.fileSizeKey,.isRegularFileKey,.isSymbolicLinkKey],options:[.skipsHiddenFiles])
            .filter{$0.pathExtension == "json"}
        guard files.count <= 100 else { throw CocoaError(.fileReadTooLarge) }
        var profiles=[IOSPhoneProfile](),rejected=0
        for file in files {
            guard let meta=try? file.resourceValues(forKeys:[.fileSizeKey,.isRegularFileKey,.isSymbolicLinkKey]),
                  meta.isRegularFile == true,meta.isSymbolicLink == false,
                  let size=meta.fileSize,size > 0,size <= IOSPhoneProfile.maximumBytes,
                  let data=try? Data(contentsOf:file),let profile=IOSPhoneProfile.decode(data),
                  file.deletingPathExtension().lastPathComponent == profile.id,
                  profile.matches(physicalUnit:LocalPhoneIdentity.id,hardware:CameraDiagnostics.hardwareModel(),
                                  os:ProcessInfo.processInfo.operatingSystemVersionString)
            else { rejected += 1;continue }
            profiles.append(profile)
        }
        return Listing(profiles:profiles.sorted{$0.savedAt > $1.savedAt},rejected:rejected)
    }
    static func save(_ profile:IOSPhoneProfile) throws {
        guard profile.matches(physicalUnit:LocalPhoneIdentity.id,hardware:CameraDiagnostics.hardwareModel(),
                              os:ProcessInfo.processInfo.operatingSystemVersionString),
              let data=profile.encoded() else { throw CocoaError(.fileWriteInvalidFileName) }
        let file=try LocalPhoneIdentity.directory().appendingPathComponent(profile.id).appendingPathExtension("json")
        let count=try FileManager.default.contentsOfDirectory(atPath:file.deletingLastPathComponent().path)
            .filter{$0.hasSuffix(".json")}.count
        guard count < 100 || FileManager.default.fileExists(atPath:file.path) else { throw CocoaError(.fileWriteOutOfSpace) }
        try data.write(to:file,options:.atomic)
    }
    static func remove(_ profile:IOSPhoneProfile) throws {
        guard profile.isValid else { throw CocoaError(.fileReadCorruptFile) }
        try FileManager.default.removeItem(at:LocalPhoneIdentity.directory().appendingPathComponent(profile.id).appendingPathExtension("json"))
    }
}
