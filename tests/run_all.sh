#!/usr/bin/env bash
# Alle Tests der Küchen-App. Aufruf: bash tests/run_all.sh  (aus dem Repository-Ordner)
set -u
cd "$(dirname "$0")/.."
fail=0
run() {  # Name, erwartete Ausgabe, Befehl …
  local name="$1" expect="$2"; shift 2
  local out; out="$("$@" 2>&1)"; local code=$?
  if [ $code -eq 0 ] && grep -q -- "$expect" <<<"$out" && ! grep -q "Traceback" <<<"$out"; then echo "✅ $name"
  else echo "❌ $name"; echo "$out" | tail -25; fail=1; fi
}
run "Browser-Untergrenze"    "läuft ab Safari 16.4"  node tests/check_baseline.js .
run "Dateiliste Service Worker" "vollständig"       python3 tests/check_files.py .
run "Rauchtest (alle Ansichten, Geräte, Tag/Nacht)" "FEHLER: keine" python3 tests/smoke.py
run "Datenformat unverändert" "FORMAT gleich"       python3 tests/format.py x .
run "Geräte-Sync (3 Geräte)"  "FEHLER: keine"       python3 tests/sync_test.py
run "Sicherer Start & Offline" "Safe-Start OK: True" python3 tests/safe2.py .
run "Wochenplan und Einkauf" "FEHLER: keine" python3 tests/week.py
run "Wischen und Scrollen" "FEHLER: keine" python3 tests/swipe.py
run "Import und eigene Änderungen" "FEHLER: keine" python3 tests/imports.py
run "Restegerichte und Wocheneinkauf" "FEHLER: keine" python3 tests/leftovers.py
run "Tageskarten und Rezeptbilder" "FEHLER: keine" python3 tests/design.py
run "Kochmodus auf Handy und Tablet" "FEHLER: keine" python3 tests/cook_layout.py
run "Tagesauswahl und Kalender" "FEHLER: keine" python3 tests/shop_calendar.py
run "Rezeptbilder und Meal-Prep-Varianten" "FEHLER: keine" python3 tests/recipe_photos.py
exit $fail
