import Foundation
import THCSignal

enum LocalMapArchive {
    private static let maximumBytes=2_000_000
    private static func directory() throws -> URL {
        let root=try FileManager.default.url(for:.applicationSupportDirectory,in:.userDomainMask,appropriateFor:nil,create:true)
        var dir=root.appendingPathComponent("LightLabMaps",isDirectory:true)
        try FileManager.default.createDirectory(at:dir,withIntermediateDirectories:true)
        var values=URLResourceValues();values.isExcludedFromBackup=true;try dir.setResourceValues(values)
        return dir
    }
    static func save(_ item:IOSMapArchive) throws {
        guard item.rebuild() != nil else{throw CocoaError(.fileWriteInvalidFileName)}
        let data=try JSONEncoder().encode(item)
        guard data.count<=maximumBytes else{throw CocoaError(.fileWriteOutOfSpace)}
        try data.write(to:directory().appendingPathComponent(item.id.uuidString+".json"),options:.atomic)
    }
    static func load() throws -> (items:[IOSMapArchive],skipped:Int) {
        let files=try FileManager.default.contentsOfDirectory(at:directory(),includingPropertiesForKeys:[.fileSizeKey,.isRegularFileKey,.isSymbolicLinkKey],options:[.skipsHiddenFiles])
        var items=[IOSMapArchive](),skipped=0
        for file in files where file.pathExtension=="json" {
            do {
                let meta=try file.resourceValues(forKeys:[.fileSizeKey,.isRegularFileKey,.isSymbolicLinkKey])
                guard meta.isRegularFile==true,meta.isSymbolicLink==false,let size=meta.fileSize,size>0,size<=maximumBytes else{skipped+=1;continue}
                let data=try Data(contentsOf:file)
                guard data.count<=maximumBytes else{skipped+=1;continue}
                let item=try JSONDecoder().decode(IOSMapArchive.self,from:data)
                guard file.deletingPathExtension().lastPathComponent==item.id.uuidString,item.rebuild() != nil else{skipped+=1;continue}
                items.append(item)
            }catch{skipped+=1}
        }
        return (items.sorted{$0.created>$1.created},skipped)
    }
    static func remove(_ item:IOSMapArchive)throws{
        try FileManager.default.removeItem(at:directory().appendingPathComponent(item.id.uuidString+".json"))
    }
}
