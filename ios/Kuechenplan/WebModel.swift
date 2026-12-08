//
//  WebModel.swift
//  Küchenplan
//
//  Hält den WKWebView mit der Web-App und beantwortet deren Nachrichten
//  (window.webkit.messageHandlers.kueche.postMessage({ type: … })):
//    timers – Liste laufender Timer → lokale Mitteilungen (klingeln auch gesperrt)
//    wake   – Display an/aus
//    haptic – kurzes Antippen spürbar (iPhone; das iPad hat keinen Vibrationsmotor)
//    share  – Text oder Datei (Sicherung, plan.json, Einrichtungs-Link) teilen/sichern
//

import SwiftUI
import WebKit
import UserNotifications
import UIKit

/// Adresse der Web-App (GitHub Pages). Updates im Repo kommen sofort an.
let kuecheURL = URL(string: "https://wileyflip.github.io/kuechenplan/")!

@MainActor
final class WebModel: NSObject, ObservableObject {
    @Published var failed = false
    let webView: WKWebView

    private var wakeOn = true
    private var triedCache = false
    private let cream = UIColor(red: 250 / 255, green: 248 / 255, blue: 245 / 255, alpha: 1)

    override init() {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()   // Termine, Einkauf usw. bleiben auf dem Gerät gespeichert
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.applicationNameForUserAgent = "KuechenplanApp/1.0"
        let content = WKUserContentController()
        config.userContentController = content
        webView = WKWebView(frame: .zero, configuration: config)
        super.init()

        content.add(WeakMessageHandler(self), name: "kueche")
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.isOpaque = false
        webView.backgroundColor = cream
        webView.scrollView.backgroundColor = cream
        // Die Seite regelt die Abstände selbst (env(safe-area-inset-*)), z. B. für die iPhone-Kamera-Aussparung
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.allowsBackForwardNavigationGestures = false
        if #available(iOS 16.4, *) { webView.isInspectable = true }   // Mac: Safari → Entwickler → iPad

        UIApplication.shared.isIdleTimerDisabled = true
        NotificationCenter.default.addObserver(self, selector: #selector(appBecameActive),
                                               name: UIApplication.didBecomeActiveNotification, object: nil)
        load()
    }

    func load() {
        failed = false
        webView.load(URLRequest(url: kuecheURL, cachePolicy: .useProtocolCachePolicy, timeoutInterval: 20))
    }

    func retry() {
        triedCache = false
        load()
    }

    @objc private func appBecameActive() {
        UIApplication.shared.isIdleTimerDisabled = wakeOn
        if failed { retry() }
    }

    // MARK: Teilen / Sichern

    fileprivate func share(text: String, fileName: String?) {
        var item: Any = text
        if let name = fileName, !name.isEmpty {
            let url = FileManager.default.temporaryDirectory.appendingPathComponent(name)
            if (try? Data(text.utf8).write(to: url)) != nil { item = url }
        }
        let sheet = UIActivityViewController(activityItems: [item], applicationActivities: nil)
        if let pop = sheet.popoverPresentationController {   // iPad: Blase oben rechts
            pop.sourceView = webView
            pop.sourceRect = CGRect(x: webView.bounds.maxX - 60, y: 60, width: 1, height: 1)
        }
        topViewController()?.present(sheet, animated: true)
    }

    private func topViewController() -> UIViewController? {
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        var top = scenes.flatMap { $0.windows }.first { $0.isKeyWindow }?.rootViewController
        while let presented = top?.presentedViewController { top = presented }
        return top
    }

    // MARK: Fehler beim Laden

    fileprivate func handleLoadError(_ error: Error) {
        let ns = error as NSError
        if ns.domain == NSURLErrorDomain && ns.code == NSURLErrorCancelled { return }
        if ns.domain == "WebKitErrorDomain" && ns.code == 102 { return }   // Link wurde extern geöffnet
        if !triedCache {
            // ohne Netz: die zuletzt geladene Fassung aus dem Zwischenspeicher versuchen
            triedCache = true
            webView.load(URLRequest(url: kuecheURL, cachePolicy: .returnCacheDataDontLoad, timeoutInterval: 10))
            return
        }
        failed = true
    }
}

// MARK: - Nachrichten aus der Web-App

extension WebModel: WKScriptMessageHandler {
    func userContentController(_ userContentController: WKUserContentController,
                               didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any], let type = body["type"] as? String else { return }
        switch type {
        case "timers":
            TimerAlarms.schedule(body["list"] as? [[String: Any]] ?? [])
        case "wake":
            wakeOn = (body["on"] as? Bool) ?? true
            UIApplication.shared.isIdleTimerDisabled = wakeOn
        case "haptic":
            let style: UIImpactFeedbackGenerator.FeedbackStyle = (body["style"] as? String) == "medium" ? .medium : .light
            UIImpactFeedbackGenerator(style: style).impactOccurred()
        case "share":
            share(text: body["text"] as? String ?? "", fileName: body["name"] as? String)
        default:
            break
        }
    }
}

// MARK: - Navigation: App-Seiten bleiben drin, alles andere öffnet Safari

extension WebModel: WKNavigationDelegate {
    func webView(_ webView: WKWebView,
                 decidePolicyFor navigationAction: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = navigationAction.request.url else { decisionHandler(.allow); return }
        let scheme = (url.scheme ?? "").lowercased()
        let isMainFrame = navigationAction.targetFrame?.isMainFrame ?? true
        let isApp = url.host == kuecheURL.host && url.path.hasPrefix(kuecheURL.path)
        if isMainFrame && !isApp && !["about", "blob", "data"].contains(scheme) {
            UIApplication.shared.open(url)
            decisionHandler(.cancel)
            return
        }
        decisionHandler(.allow)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        failed = false
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        handleLoadError(error)
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        handleLoadError(error)
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        webView.reload()
    }
}

// MARK: - Neue Fenster (target="_blank", window.open) → Safari

extension WebModel: WKUIDelegate {
    func webView(_ webView: WKWebView,
                 createWebViewWith configuration: WKWebViewConfiguration,
                 for navigationAction: WKNavigationAction,
                 windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = navigationAction.request.url { UIApplication.shared.open(url) }
        return nil
    }
}

// MARK: - Timer-Alarm als lokale Mitteilung

enum TimerAlarms {
    static func schedule(_ list: [[String: Any]]) {
        let now = Date().timeIntervalSince1970
        let items: [(id: String, label: String, seconds: TimeInterval)] = list.compactMap { t in
            guard let id = t["id"] as? String, let endAt = t["endAt"] as? Double else { return nil }
            let seconds = endAt / 1000 - now
            guard seconds > 1 else { return nil }
            return (id: id, label: (t["label"] as? String) ?? "Küchen-Timer", seconds: seconds)
        }
        let center = UNUserNotificationCenter.current()
        center.getPendingNotificationRequests { pending in
            let old = pending.map { $0.identifier }.filter { $0.hasPrefix("timer-") }
            center.removePendingNotificationRequests(withIdentifiers: old)
            guard !items.isEmpty else { return }
            center.requestAuthorization(options: [.alert, .sound]) { granted, _ in
                guard granted else { return }
                for item in items {
                    let content = UNMutableNotificationContent()
                    content.title = "⏰ Zeit ist um!"
                    content.body = item.label
                    content.sound = .default
                    let trigger = UNTimeIntervalNotificationTrigger(timeInterval: item.seconds, repeats: false)
                    center.add(UNNotificationRequest(identifier: "timer-" + item.id, content: content, trigger: trigger))
                }
            }
        }
    }
}

// MARK: - Hilfsklasse: WKUserContentController hält seinen Handler sonst für immer fest

@MainActor
final class WeakMessageHandler: NSObject, WKScriptMessageHandler {
    weak var target: WKScriptMessageHandler?
    init(_ target: WKScriptMessageHandler) { self.target = target }
    func userContentController(_ userContentController: WKUserContentController,
                               didReceive message: WKScriptMessage) {
        target?.userContentController(userContentController, didReceive: message)
    }
}
