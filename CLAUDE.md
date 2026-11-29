# Bilanz. – Projektwissen

Nebenprojekt des Nutzers: Finanzübersicht für ein Familienmitglied (selbstständig mit Praxis, vermietete Immobilien, mehrere Konten und Depots). Er mag es einfach, übersichtlich, unkompliziert; alles wird von Hand eingetragen. Das Gedächtnis des Nutzers liegt im privaten Repo `aiwarrior666/Obsidian`: Bilanz. steht dort nur als Zeile unter „Nebenprojekte“ in `projects/_index.md` (kein eigener Projektordner). Am Ende einer Sitzung diese Datei und die Zeile dort aktualisieren und beide pushen.

## Regeln (immer)
- **Dieses Repository ist öffentlich.** Nie Daten, Zahlen, Namen, Adressen, Objekte oder Bildschirmfotos der Nutzer hierher, auch nicht in Tests, Kommentare oder Commit-Nachrichten. Nur Unkritisches: Code, erfundene Beispieldaten, allgemeine Regeln. Bilder aus dem Test-Browser nur in den Arbeitsordner der Sitzung, nie ins Repo.
- Sprache: Deutsch, einfache Worte, kurz. Oberfläche und Code-Kommentare auf Deutsch.
- Nach jedem Arbeitsschritt committen und nach `main` pushen (Veröffentlichen ist erlaubt); `main` ist die Webseite.
- Ehrlich sagen, was am iPhone nicht getestet werden konnte; vor neuen Funktionen eher fragen.

## Was die App ist (Stand: Version 3, 29.11.2026)
- Gewünscht: „große Gesamtübersicht Vermögen und Cashflow“. Vermögen aus Immobilien, Praxis, Depots/ETF, Konten gegen die Kredite; Cashflow nur Einnahmen (Mieten, Praxis) gegen Zinsen und Tilgung. **Keine Lebenshaltungskosten, keine kleinen Ausgaben** (bewusst entfernt in Version 2: nicht wieder einbauen).
- Vier Bereiche: Übersicht (Nettovermögen mit Eigenkapitalquote und Verlauf, Vermögen nach Art mit Krediten und Eigenkapital, Cashflow des Monats, schuldenfrei), Cashflow (Monat mit Einnahmen, Zinsen, Tilgung; je Objekt; Einnahmen; Kreditraten; Jahr als Balken mit Summen; künftige Monate „geplant“), Vermögen (Positionen je Art mit Ständen), Kredite (Restschuld heute geschätzt, Zinsen/Tilgung im Monat, getilgt in %, schuldenfrei und Zinsen bis dahin).
- Plus oben rechts legt neu an (Cashflow: Einnahme, Vermögen: Position, Kredite: Kredit); auf der Übersicht steht dort das Zahnrad.
- Einstellungen wie in iOS (erste Seite, Unterseiten mit „‹ Einstellungen“): Sicherung; Darstellung (Automatisch/Hell/Dunkel, Akzentfarbe, Licht, Cent, Beträge verbergen); Bereiche (an/aus, Start); Übersicht (Teile an/aus, Zeitraum); Cashflow (Tilgung abziehen, je Objekt, Jahr); Kredite (Restschuld schätzen, Sortierung). Zustand in `D.e` (`E_STD`, `E_WAHL`, `normE`), angewandt von `anwenden()`.
- Sicherung: Eine Web-App vom Home-Bildschirm darf auf dem iPhone nicht von selbst in iCloud schreiben, nur über das Teilen-Menü mit einem Tipp („In Dateien sichern“). Deshalb: nach jeder Änderung Hinweis „Gespeichert · In iCloud sichern“, auf der Übersicht „nicht gesichert“ bis zur Sicherung (Erinnern wählbar); bei jeder Änderung eine Kopie auf dem Gerät (`bilanz.versionen`, 30, innerhalb von 10 Minuten zusammengefasst, Wiederherstellen; bleiben bei „Alle Daten löschen“); `navigator.storage.persist()`. Ganz ohne Tipp ginge nur eine eigene iPhone-App oder ein Server: bewusst nicht gebaut.

## Technik
- Eine Datei `index.html` (HTML, CSS, JS ohne Build, keine Abhängigkeiten, lädt nichts nach), `sw.js` (Cache `bilanz-vN`, offline), `manifest.webmanifest`, `icon-*.png` (dasselbe Zeichen wie Track., erzeugt mit `node tests/symbol.js`), `.nojekyll`. Auslieferung über GitHub Pages aus `main`.
- Bei jeder Änderung an `index.html`: `VERSION` im Script (steht unten in den Einstellungen) und den Cache-Namen in `sw.js` gemeinsam hochzählen.
- Speicher: `localStorage` `bilanz.v1`; Sicherung als JSON mit `app: 'bilanz'` (Einlesen ergänzt, gleiche Einträge werden ersetzt; Einstellungen nur auf einem leeren Gerät übernommen).
- Datenmodell: `posten` wiederkehrende Einnahme `{ kat, name, rh (1, 3, 12), ab, bis, obj, hist [{ ab, b }] }` (neuer Betrag gilt ab dem gezeigten Monat, frühere bleiben); `buch` einmalige Einnahme `{ kat, name, b, d, obj }`; `werte` `{ name, typ (Immobilie, Praxis, Depot, Konto, Sonstiges), st [{ d, v }] }`; `kredite` `{ name, rate, zins, summe?, obj?, st [{ d, v }] }`; `e` Einstellungen; `gAm`, `sAm`, `offen` Zeitpunkte der Änderung und Sicherung. Geld in Cent, Tage `JJJJ-MM-TT`. Neue Felder in `NORM`/`normE` eintragen, sonst gehen sie beim Laden verloren.
- `obj` = Kennung einer Immobilie oder der Praxis (`OBJ_TYPEN`); fällt weg, wenn die Position gelöscht oder eine andere Art wird.
- Rechnen: Restschuld an einem Tag = letzter Stand davor, je voller Monat Zinsen dazu und Rate ab (`kAm`); Rate zählt im Cashflow ab dem Monat des ersten Stands (`kMonat`); `kPlan` schuldenfrei ab heute. Verlauf und „seit Ende Vormonat“ erst, wenn alle Positionen des Bereichs einen Stand haben (`ersterStand`).
- Prozent aus Cent rechnen; Nutzertexte immer durch `esc()`; Fokus ins erste Feld sofort setzen (sonst keine Tastatur am iPhone).

## Design (wie Track.)
- Schwarz trägt, neutrales Grau gliedert, ein Akzentblau für Aktionen; Grün besser, Rot schlechter (bei Krediten ist fallen gut). Licht hinter der Seite in der Farbe des Bereichs.
- Flächen `--surface` mit `--rand` (Karte) bzw. `--rand-s` (Bedienteil), keine eigenen Schatten; Karten 20 px, Blätter 32 px rund, schwebend aus Glas mit Griff; Leiste unten als Glas-Kapsel mit gleitender Linse.
- Kompakt: Text 14, Listen 13,5, Nebentext 12, Titel 28, große Zahl 34; Eingabefelder 16 px (sonst zoomt iOS). Tippflächen ab 40 px. Hell, dunkel und 320 px Breite müssen gehen.
- Verläufe als Klappzeile mit Anzahl; jede Angabe nur einmal je Ansicht.

## Testen
- `node tests/test.js`: 66 Prüfungen mit fester Uhr (15.11.2026) und von Hand nachgerechneten Werten (Rechenwege stehen dabei); muss vor jedem Push „Alle … Prüfungen stimmen“ melden. Zu jeder neuen Funktion eine Prüfung ergänzen.

## Offen
- Adresse: GitHub → Settings → Pages → Branch `main`, `/ (root)` muss eingeschaltet sein; dann `https://aiwarrior666.github.io/Bilanz./`. Am iPhone noch nicht getestet.
- Vorschläge (nur auf Zuruf): Monatsabschluss (alle Stände in einem Blatt), Ende der Zinsbindung je Kredit mit Hinweis, laufende Kosten je Objekt (Hausgeld, Grundsteuer, Instandhaltung; keine Lebenshaltung), Rendite je Immobilie, Sondertilgungen.
