//
//  ContentView.swift
//  Küchenplan
//

import SwiftUI
import WebKit

struct ContentView: View {
    @StateObject private var model = WebModel()

    // Hintergrund wie die App (#FAF8F5), damit beim Start nichts weiß aufblitzt
    private let cream = Color(red: 250 / 255, green: 248 / 255, blue: 245 / 255)

    var body: some View {
        ZStack {
            cream.ignoresSafeArea()
            WebView(webView: model.webView)
                .ignoresSafeArea()
            if model.failed {
                OfflineView(retry: model.retry)
            }
        }
        .statusBarHidden(true)               // keine Uhrzeit/Akku-Leiste
        .persistentSystemOverlays(.hidden)   // Home-Balken blendet sich aus
    }
}

struct WebView: UIViewRepresentable {
    let webView: WKWebView
    func makeUIView(context: Context) -> WKWebView { webView }
    func updateUIView(_ uiView: WKWebView, context: Context) {}
}

struct OfflineView: View {
    let retry: () -> Void
    var body: some View {
        VStack(spacing: 18) {
            Image(systemName: "wifi.slash")
                .font(.system(size: 44, weight: .light))
                .foregroundStyle(Color(red: 0.29, green: 0.49, blue: 0.35))
            Text("Keine Verbindung")
                .font(.title2.weight(.bold))
            Text("Die Küchen-App braucht beim Start einmal WLAN.\nEure Daten sind sicher auf dem Gerät gespeichert.")
                .multilineTextAlignment(.center)
                .foregroundStyle(.secondary)
            Button(action: retry) {
                Label("Nochmal versuchen", systemImage: "arrow.clockwise")
                    .font(.headline)
                    .padding(.horizontal, 22).padding(.vertical, 12)
            }
            .buttonStyle(.borderedProminent)
            .tint(Color(red: 0.29, green: 0.49, blue: 0.35))
        }
        .padding(40)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Color(red: 250 / 255, green: 248 / 255, blue: 245 / 255).ignoresSafeArea())
    }
}
