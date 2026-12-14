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

## Wochenplan und Familienänderungen

Für die Übersicht und die Bearbeitung gilt `state.weekOffset`. `renderWeekPage` rendert beide Ansichten. Ein Wisch wechselt den Tab in der sichtbaren Reihenfolge, die Pfeile wechseln die Woche. Tauschen und Verschieben erfolgen über die Rezeptauswahl innerhalb der angezeigten Woche.

`effectiveWeek` ermittelt für jede Mahlzeit einzeln den ersten vorhandenen Wert aus dieser Liste.

1. Eigene Wahl in `LS.plans` als `lunch` oder `dinner`. Ein explizites `null` hält die Mahlzeit frei.
2. Grundwert aus dem App-Import in `LS.plans` als `baseLunch` oder `baseDinner`.
3. Grundwert aus `plan.json`.

Bei alten Daten lässt sich die Herkunft der ersten beiden Felder nicht erkennen. Sie gelten als manuelle Auswahl. „Originalplan“ entfernt die manuelle Auswahl für die ganze Woche, „Original wiederherstellen“ für eine einzelne Mahlzeit. Die zusätzliche Rückgängig-Funktion merkt sich den letzten lokalen Planungsschritt bis zum Neuladen und prüft vor der Rücknahme den Stand der betroffenen Woche. Ein normaler Export enthält den aktiven Plan. Für die getrennten Fassungen die Komplett-Sicherung verwenden.

Der Geräteabgleich überträgt die optionalen Grundwerte mit den bestehenden Planfeldern. Damit alle Geräte diese Werte anzeigen, die neue App-Version auf jedem Gerät laden.

## Tests

`bash tests/run_all.sh` prüft Browser-Untergrenze, Dateiliste des Service Workers, alle Ansichten
auf sechs Bildschirmgrößen (Tag und Nacht), das gespeicherte Datenformat, den Geräte-Sync mit einem
nachgebauten Supabase (`tests/mock_supabase.py`) sowie sicheren Start und Offline-Start.
Auf GitHub laufen sie automatisch bei jedem Pull Request (`.github/workflows/tests.yml`).

Die zusätzlichen Tests prüfen Wochenwechsel, Tauschen, Rücknahme, erneute und unvollständige Importe, Restegerichte über den Wochenwechsel und Touch-Eingaben im Browser. Auf dem iPad ergänzend Hoch- und Querformat, schnelle Wischfolgen, Abbruch, Scrollen und langes Drücken ausprobieren.
