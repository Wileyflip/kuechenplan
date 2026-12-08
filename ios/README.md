# Küchenplan als iPad/iPhone-App

Die App ist eine schlanke Hülle um die Web-App von
<https://wileyflip.github.io/kuechenplan/>. Alles, was im Repo geändert wird,
kommt wie bisher sofort in der App an. Die Hülle ergänzt:

- **keine Statusleiste** (Uhrzeit/Akku) – volle Fläche, auch im Ruhemodus
- **Display bleibt an** (Einstellung „Display bleibt an“ steuert es)
- **Timer-Alarm auch bei gesperrtem Gerät** als Mitteilung mit Ton
- **spürbares Feedback** am iPhone (das iPad hat keinen Vibrationsmotor)
- **Sicherung, plan.json und Einrichtungs-Link** über das Teilen-Menü

Dateien in diesem Ordner:

| Datei | Zweck |
| --- | --- |
| `Kuechenplan/KuechenplanApp.swift` | Start der App, Mitteilungen |
| `Kuechenplan/ContentView.swift` | Vollbild ohne Statusleiste, Offline-Hinweis |
| `Kuechenplan/WebModel.swift` | Web-Ansicht und Brücke zur Web-App |
| `Kuechenplan/AppIcon-1024.png` | App-Symbol |

## Einmalig einrichten (Mac mit Xcode)

1. **Xcode** aus dem Mac App Store installieren und öffnen. Fragt Xcode nach
   zusätzlichen Komponenten, **iOS** mit auswählen.
2. **Apple-ID eintragen:** Xcode → Einstellungen (⌘,) → Accounts → **+** →
   Apple ID. Es entsteht ein „Personal Team“.
3. **Projekt anlegen:** File → New → Project → **iOS → App** → Next
   - Product Name: `Kuechenplan`
   - Team: euer Personal Team
   - Organization Identifier: z. B. `de.wileyflip` (muss eindeutig sein)
   - Interface: **SwiftUI**, Language: **Swift**, Testing System: None, Storage: None
   - Speichern, z. B. in „Dokumente“.
4. **Dateien tauschen:** Links im Projekt die vorhandenen Dateien
   `ContentView.swift` und `KuechenplanApp.swift` löschen (Move to Trash).
   Dann die drei `.swift`-Dateien aus diesem Ordner in den gelben Ordner
   `Kuechenplan` ziehen – „Copy items if needed“ anhaken.
5. **App-Symbol:** `Assets` öffnen → `AppIcon` → `AppIcon-1024.png` auf das
   große Feld ziehen.
6. **Einstellungen des Ziels:** blaues Projektsymbol → Target `Kuechenplan` →
   **General**
   - Display Name: `Küchenplan`
   - Minimum Deployments: **iOS 17.0**
   - iPad Orientation: alle vier anhaken
   - falls vorhanden: **Requires full screen** anhaken
7. **iPad verbinden:** per USB-C anstecken, am iPad „Vertrauen“ tippen. Oben in
   Xcode das iPad als Ziel wählen und **⌘R** drücken.
8. **Beim ersten Mal am iPad:**
   - Einstellungen → Datenschutz & Sicherheit → **Entwicklermodus** → an,
     iPad startet neu, bestätigen. Danach in Xcode nochmal ⌘R.
   - Meldet das iPad „Nicht vertrauenswürdiger Entwickler“: Einstellungen →
     Allgemein → **VPN & Geräteverwaltung** → eure Apple-ID → Vertrauen.
9. **In der App:** ⚙ → Geräte-Sync → den **Einrichtungs-Link einfügen** (die App
   hat ihren eigenen Speicher). Beim ersten Timer **Mitteilungen erlauben**.

## Danach

- **Ohne Kabel:** Xcode → Window → Devices and Simulators → iPad →
  „Connect via network“. Danach reicht WLAN für ⌘R.
- **Kostenloses Apple-Konto:** Die App läuft 7 Tage, dann einfach das Projekt
  öffnen und ⌘R drücken. Die Daten bleiben erhalten. Mit dem kostenpflichtigen
  Apple Developer Program hält sie ein Jahr.
- **iPhone:** genauso – iPhone als Ziel wählen, ⌘R.
- **Updates:** Änderungen an der Web-App kommen automatisch. Nur wenn sich
  Dateien in diesem `ios`-Ordner ändern, die Dateien in Xcode ersetzen und ⌘R.
