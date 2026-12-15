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
        context.coordinator.packet=packet
        context.coordinator.flush(view)
    }
    static func dismantleUIView(_ view: WKWebView, coordinator: Coordinator) {
        view.stopLoading()
        view.navigationDelegate = nil
    }
    @MainActor final class Coordinator: NSObject, WKNavigationDelegate {
        var ready = false
        var lastID: String?
        var packet:NativeCameraPacket?
        private var delivering=false
        func flush(_ view:WKWebView) {
            guard ready,!delivering else { return }
            let next=packet
            guard next?.id != lastID else { return }
            delivering=true
            Task { @MainActor in
                do {
                    if let next { try await NativeLightLabDelivery.deliver(next,to:view) }
                    else { try await NativeLightLabDelivery.clear(view) }
                    lastID=next?.id
                } catch {
                    // Failed transport must clear the last connected camera
                    // reading. A later fresh packet can retry after navigation.
                    try? await NativeLightLabDelivery.clear(view)
                }
                delivering=false
                // Coalesce changes during delivery; never replay a failed id.
                if packet?.id != next?.id { flush(view) }
            }
        }
        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            ready=true;lastID=nil;flush(webView)
        }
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
