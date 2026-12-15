import XCTest
import AVFoundation
import UIKit
@testable import THCLightLabDiagnostics

/// This suite must execute on an actual iPhone. Building it is not a device result.
@MainActor final class PhysicalCaptureTests: XCTestCase {
    func testActualFrontCameraCaptureEvidence() async throws {
        #if targetEnvironment(simulator)
        XCTFail("Physical acquisition tests cannot pass on the iOS simulator.")
        return
        #else
        let permission = expectation(description: "Camera permission response")
        AVCaptureDevice.requestAccess(for: .video) { _ in permission.fulfill() }
        await fulfillment(of: [permission], timeout: 15)
        guard AVCaptureDevice.authorizationStatus(for: .video) == .authorized else {
            XCTFail("Camera permission unresolved or denied. Use the physical UI suite to handle consent."); return
        }
        guard AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: .front) != nil else {
            XCTFail("No physical front camera available."); return
        }
        let camera = CameraDiagnostics()
        defer { camera.stop() }
        camera.start(front: true, seconds: 0.002, iso: 100, continuous: false, automatic: true)
        let deadline = Date().addingTimeInterval(30)
        while camera.report == nil && Date() < deadline {
            try await Task.sleep(nanoseconds: 200_000_000)
            if !camera.running { break }
        }
        guard let report = camera.report, let data = report.data(using: .utf8),
              let packet = try JSONSerialization.jsonObject(with: data) as? [String: Any] else {
            XCTFail("No accepted real camera window: \(camera.status). Check actual illumination, metadata and camera support.")
            return
        }
        XCTAssertEqual(packet["schema"] as? String, "thc-light-ios-locked-bgra-series@1")
        XCTAssertEqual(packet["exposureBasis"] as? String, "synchronized-device-lock@1")
        XCTAssertEqual(packet["status"] as? String, "uncalibrated")
        XCTAssertEqual((packet["samples"] as? [Any])?.count, 10)
        XCTAssertTrue((packet["hardware"] as? String)?.hasPrefix("iPhone") == true, "An actual iPhone model identifier is required.")
        let capture = XCTAttachment(data: data, uniformTypeIdentifier: "public.json")
        capture.name = "actual-iphone-camera-capture-uncalibrated"; capture.lifetime = .keepAlways; add(capture)
        let scope = XCTAttachment(string: "Actual camera acquisition only. No injected frames. No absolute PPFD accuracy or calibration established. Device: \(UIDevice.current.model), iOS \(UIDevice.current.systemVersion).")
        scope.lifetime = .keepAlways; add(scope)
        #endif
    }
}
