# Küchen-App – Aufbau

Kein Build-Schritt, kein Framework: Die Dateien laufen direkt so im Browser.
Untergrenze ist **Safari 16.4 / aktuelles Chrome**. Ältere Browser sehen einen Hinweis.

## Dateien

| Datei | Inhalt |
|---|---|
| `index.html` | Grundgerüst, Dialoge, sicherer Start (Inline-Skript im `<head>`) |
| `styles.css` | Alle Styles; Farben als Variablen in `:root` |
| `js/app.js` | Einstieg: Status, Uhr, Rendern, Ereignisse (`data-action`), Start |
| `js/util.js` | Hilfsfunktionen, Datum, Icons, Speicher (`LS`-Schlüssel, `store`), Toast |
| `js/state.js` | Zentraler Zustand, `plan.json` laden, Wochen & Pläne, Favoriten |
| `js/views.js` | Ansichten Heute, Wochenplan, Rezeptbuch, Wochenzitat |
| `js/cook.js` | Mengen & Kochmodus |
| `js/shopping.js` | Einkaufsliste, Archiv, Standard-Einkauf, Kopieren |
| `js/planner.js` | Wochen planen, Rezept-Editor, Import/Export, Verlauf, Papierkorb, Sicherung |
| `js/timers.js` | iOS-App-Brücke, Küchen-Timer, Alarm, Display wach, Vollbild, Service Worker |
| `js/calendar.js` | Kalender & Termin-Editor |
| `js/weather.js` | Wetter (Open-Meteo) |
| `js/sync.js` | Geräte-Sync über Supabase (Dreiwege-Abgleich), Familien-Schlüssel, Einstellungen |
| `js/ambient.js` | Ruhemodus & Weihnachtszeit |
| `sw.js` | Service Worker: Offline-Start, sicherer Start (`?safe=1`) |
| `plan.json` | Rezepte, Grundplan, Standard-Einkauf, Inhalte (Wetter-Ort, Fotos, Zitate, Haushalt) |

## Regeln

- **Neue Datei → in `sw.js` bei `APP_FILES` eintragen** und als `modulepreload` in `index.html`.
  Nur ein vollständiger Satz wird als „letzte gute Fassung“ gemerkt.
- `js/util.js` importiert nichts aus anderen Modulen. Der Speicher meldet Änderungen über
  `storeHooks`, so entstehen beim Laden keine Abhängigkeiten im Kreis.
- `localStorage`-Schlüssel (`LS` in `util.js`) und das Sync-Format nie umbenennen –
  sonst gehen Daten auf den Geräten verloren.
- Keine Zugangsdaten im Repository: Supabase-Adresse, Schlüssel und Familien-Schlüssel
  liegen nur im `localStorage` des jeweiligen Geräts.

## Tests

`bash tests/run_all.sh` prüft Browser-Untergrenze, Dateiliste des Service Workers, alle Ansichten
auf sechs Bildschirmgrößen (Tag und Nacht), das gespeicherte Datenformat, den Geräte-Sync mit einem
nachgebauten Supabase (`tests/mock_supabase.py`) sowie sicheren Start und Offline-Start.
Auf GitHub laufen sie automatisch bei jedem Pull Request (`.github/workflows/tests.yml`).
