// swift-tools-version: 5.9
import PackageDescription
let package = Package(
    name: "THCSignal",
    platforms: [.macOS(.v10_15), .iOS(.v13)],
    products: [.library(name: "THCSignal", targets: ["THCSignal"])],
    targets: [
        .target(name: "THCSignal"),
        .testTarget(name: "THCSignalTests", dependencies: ["THCSignal"], resources: [.copy("Fixtures")])
    ]
)
