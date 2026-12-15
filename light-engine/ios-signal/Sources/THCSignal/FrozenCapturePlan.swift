import Foundation

/// Reuse controls actually observed in an accepted window. This is an
/// acquisition diagnostic, not a reference value or a calibration profile.
public struct FrozenCapturePlan: Sendable, Equatable {
    public let requested:Exposure
    public let front:Bool
    public init?(capture:IOSReferenceCapture,physicalUnit:String,hardware:String,os:String) {
        guard capture.physicalUnitID == physicalUnit,capture.hardware == hardware,capture.os == os,
              let window=capture.acceptedLocked() else { return nil }
        requested=Exposure(seconds:window.identity.exposureSeconds,iso:window.identity.iso)
        front=window.identity.camera == "front"
    }
}
