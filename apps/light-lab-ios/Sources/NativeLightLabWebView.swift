import SwiftUI
import WebKit
import THCSignal

struct NativeLightLabWebView: UIViewRepresentable {
    let packet: NativeCameraPacket?
    func makeCoordinator() -> Coordinator { Coordinator() }
    func makeUIView(context: Context) -> WKWebView {
        let view = WKWebView()
        view.navigationDelegate = context.coordinator
        view.load(URLRequest(url: URL(string: "https://dtfseeds.com/ppfd-chart/#meter")!))
        return view
    }
    func updateUIView(_ view: WKWebView, context: Context) {
        guard context.coordinator.ready, let packet, context.coordinator.lastID != packet.id else { return }
        context.coordinator.lastID = packet.id
        Task { @MainActor in
            do { try await NativeLightLabDelivery.deliver(packet, to: view) }
            catch { /* A stale or failed delivery never creates a replacement reading. */ }
        }
    }
    static func dismantleUIView(_ view: WKWebView, coordinator: Coordinator) {
        view.stopLoading()
        view.navigationDelegate = nil
    }
    @MainActor final class Coordinator: NSObject, WKNavigationDelegate {
        var ready = false
        var lastID: String?
        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) { ready = true }
        func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                     decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            guard let url = action.request.url, url.scheme == "https", url.host == "dtfseeds.com",
                  url.port == nil || url.port == 443,
                  url.path == "/ppfd-chart/" || url.path == "/ppfd-chart" else {
                decisionHandler(.cancel); return
            }
            // Fragment navigation switches Light Lab views without loading a
            // new document; there may be no didFinish callback to re-arm us.
            var destination = URLComponents(url: url, resolvingAgainstBaseURL: false)
            var current = webView.url.flatMap { URLComponents(url: $0, resolvingAgainstBaseURL: false) }
            destination?.fragment = nil
            current?.fragment = nil
            if destination?.url != current?.url { ready = false }
            decisionHandler(.allow)
        }
    }
}
