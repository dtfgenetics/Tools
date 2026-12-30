import Foundation
import WebKit
import THCSignal

/// Deliver only to the owned Light Lab page. The host must call this immediately
/// after a real capture completes and retain the original capture time.
@MainActor enum NativeLightLabDelivery {
    static func clear(_ webView:WKWebView) async throws {
        guard let url=webView.url,url.scheme == "https",url.host == "dtfseeds.com",
              url.port == nil || url.port == 443,
              url.path == "/ppfd-chart/" || url.path == "/ppfd-chart" else { return }
        _ = try await webView.callAsyncJavaScript(
            "document.dispatchEvent(new CustomEvent('lightlab:native-camera-state', {detail: {state: 'paused'}}));",
            arguments:[:],in:nil,contentWorld:.page)
    }
    static func deliver(_ packet: NativeCameraPacket, to webView: WKWebView) async throws {
        guard let url = webView.url, url.scheme == "https", url.host == "dtfseeds.com",
              url.port == nil || url.port == 443,
              url.path == "/ppfd-chart/" || url.path == "/ppfd-chart" else {
            throw NSError(domain: "LightLabBridge", code: 1,
                          userInfo: [NSLocalizedDescriptionKey: "Open the trusted Light Lab page before delivery."])
        }
        let data = try packet.jsonData()
        let payload = try JSONSerialization.jsonObject(with: data)
        _ = try await webView.callAsyncJavaScript(
            "if (location.origin !== 'https://dtfseeds.com' || !/^\\/ppfd-chart\\/?$/.test(location.pathname)) throw new Error('Untrusted destination'); document.dispatchEvent(new CustomEvent('lightlab:native-camera-capture', {detail: packet}));",
            arguments: ["packet": payload], in: nil, contentWorld: .page)
    }
}
