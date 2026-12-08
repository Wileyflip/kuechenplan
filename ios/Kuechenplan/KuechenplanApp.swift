//
//  KuechenplanApp.swift
//  Küchenplan – App-Hülle für https://wileyflip.github.io/kuechenplan/
//
//  Die App lädt die Web-App aus dem GitHub-Repo. Updates dort kommen also
//  wie bisher sofort an. Die Hülle ergänzt, was eine Web-App nicht darf:
//  keine Statusleiste, Display bleibt an, Timer-Alarm bei gesperrtem Gerät,
//  Haptik am iPhone, Dateien teilen.
//

import SwiftUI
import UserNotifications

@main
struct KuechenplanApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) private var appDelegate

    var body: some Scene {
        WindowGroup {
            ContentView()
        }
    }
}

final class AppDelegate: NSObject, UIApplicationDelegate, UNUserNotificationCenterDelegate {
    func application(_ application: UIApplication,
                     didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        UNUserNotificationCenter.current().delegate = self
        return true
    }

    // Ist die App offen, klingelt die Web-App selbst – keine doppelte Mitteilung.
    func userNotificationCenter(_ center: UNUserNotificationCenter,
                                willPresent notification: UNNotification,
                                withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void) {
        completionHandler([])
    }

    // Tipp auf die Mitteilung öffnet einfach die App.
    func userNotificationCenter(_ center: UNUserNotificationCenter,
                                didReceive response: UNNotificationResponse,
                                withCompletionHandler completionHandler: @escaping () -> Void) {
        completionHandler()
    }
}
