# Küchenplan

Aufbau, Browser-Untergrenze und Testablauf stehen in [ARCHITEKTUR.md](ARCHITEKTUR.md).

## Einen vorbereiteten Wochenplan übernehmen

- Bestehende Rezept-IDs beibehalten. Neue Gerichte bekommen eigene IDs. Prüfen, ob jede geplante ID in den Rezepten vorkommt.
- In `plan.json` möglichst `weeks` mit expliziter ISO-Woche verwenden, zum Beispiel `2026-W51`. Bestehende Wochen und übrige Inhalte erhalten. Das ältere Feld `weekPlan` gehört in der Datei zur Woche von `updated`. Beim App-Import wird es ohne explizite Woche der angezeigten Woche zugeordnet.
- Beim Wechsel vom alten Format die bisherige Woche vor Änderung von `updated` unter ihrer bisherigen Kalenderwoche in `weeks` übernehmen. Veraltetes `weekPlan` anschließend entfernen, damit es nicht einer neuen Woche zugeordnet wird.
- Im App-Import lassen ausgelassene Felder den bisherigen Grundwert stehen. Ein ausdrückliches `null` leert den Grundwert. Eigene Anpassungen bleiben vorrangig. Die App speichert eigene Anpassungen getrennt. Für dieselbe Mahlzeit hat der Grundwert des App-Imports Vorrang vor späteren Dateiänderungen.
- Bei Restegerichten kann `leftoverFrom` auf die Rezept-ID des Ausgangsgerichts am Vortag verweisen. Den betreffenden Wochentag bei Bedarf im Zutatenhinweis nennen, etwa „vom Mittwoch“. Bereits gekochte Reste mit `shop: false` kennzeichnen. Frische Zutaten für das Folgegericht bleiben auf der Einkaufsliste.
- Keine Familienschlüssel, privaten Termine, Gerätesicherungen oder Zugangsdaten ins öffentliche Repository übernehmen.

## Änderungen an der App

Bei Gesten auch vertikales Scrollen, horizontal scrollbare Bereiche, langes Drücken und das Abbrechen prüfen. Die Tab-Reihenfolge ist auf dem Handy anders als auf dem Tablet. Bei Änderungen an der Speicherung sowohl den Import als auch die Synchronisation testen. Die Tests laufen mit `bash tests/run_all.sh`.
