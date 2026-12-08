# Küchenplan – Ideen & offene Punkte

Stand: 8. Dezember 2026. Diese Liste liegt im Repo, damit sie bei jeder
späteren Sitzung wieder auffindbar ist.

## Für später: iOS-App (`ios/`)

Voraussetzung: Die App-Hülle läuft einmal auf dem iPad (siehe `ios/README.md`).

- [ ] **iCloud-Kalender im Kalender-Reiter** – Termine aus den iCloud-Kalendern
      der Familie anzeigen (EventKit, Lese-Zugriff); auswählbar, welche Kalender.
      Gewünscht: „super, top“.
- [ ] **Timer auf dem Sperrbildschirm** – laufende Küchen-Timer als
      Live-Aktivität mit Countdown (ActivityKit + Widget-Erweiterung).
- [ ] **„Hey Siri“** – z. B. „Setz Milch auf die Einkaufsliste“, „Was gibt es
      heute zu essen?“, „Starte einen Timer für 10 Minuten“ (App Intents).
- [ ] Widget für den Home-Bildschirm mit dem Essen des Tages (optional).

## Offen bei der Familie

- [ ] Familien-Schlüssel auf einem Gerät anlegen, die anderen per
      Einrichtungs-Link verbinden.
- [ ] Gemini-Einkaufslisten schicken → ins Einkaufs-Archiv importieren
      (`shopArchive`).
- [ ] iOS-App mit Xcode auf das iPad bringen (Claude kann Xcode über die
      Claude-Desktop-App auf dem MacBook bedienen).

## Vielleicht

- [ ] Wöchentliche automatische Sicherung (geplante Aufgabe).
- [ ] Ruhemodus-Bilder für Frühling, Sommer und Herbst
      (`plan.json → content.ambientPhotos`).
- [ ] Rezepte und Familien-Inhalte in eigene Supabase-Tabellen, falls die
      Datenmenge wächst.
