// swift-tools-version: 5.9
import PackageDescription
let package = Package(
    name: "THCSignal",
    products: [.library(name: "THCSignal", targets: ["THCSignal"])],
    targets: [
        .target(name: "THCSignal"),
        .testTarget(name: "THCSignalTests", dependencies: ["THCSignal"])
    ]
)
