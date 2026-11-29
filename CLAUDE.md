# Bilanz. – Projektwissen

Nebenprojekt des Nutzers: Finanzübersicht für ein Familienmitglied (selbstständig mit Praxis, vermietete Immobilien, mehrere Konten und Depots). Er mag es einfach, übersichtlich, unkompliziert; alles wird von Hand eingetragen. Das Gedächtnis des Nutzers liegt im privaten Repo `aiwarrior666/Obsidian`. Zu Beginn einbinden, dessen `CLAUDE.md` befolgen und `projects/bilanz/project.md` lesen (dort Privates: Wünsche, Rückmeldungen, Entscheidungen). Technik und Regeln stehen hier. Am Ende beides aktualisieren (dort Stand, Log und `projects/_index.md`) und beide Repos pushen.

## Regeln (immer)
- **Dieses Repository ist öffentlich.** Nie Daten, Zahlen, Namen, Adressen, Objekte oder Bildschirmfotos der Nutzer hierher, auch nicht in Tests, Kommentare oder Commit-Nachrichten. Nur Unkritisches: Code, erfundene Beispieldaten, allgemeine Regeln. Bilder aus dem Test-Browser nur in den Arbeitsordner der Sitzung, nie ins Repo.
- Sprache: Deutsch, einfache Worte, kurz. Oberfläche und Code-Kommentare auf Deutsch.
- Nach jedem Arbeitsschritt committen und nach `main` pushen (Veröffentlichen ist erlaubt, auch wenn die Sitzung einen eigenen Zweig vorgibt: dann beide); `main` ist die Webseite.
- Ehrlich sagen, was am iPhone nicht getestet werden konnte; vor neuen Funktionen eher fragen.

## Was die App ist (Stand: Version 4, 29.11.2026)
- Gewünscht: „große Gesamtübersicht Vermögen und Cashflow“. Vermögen aus Immobilien, Praxis, Depots/ETF, Konten gegen die Kredite; Cashflow: Einnahmen (Mieten, Praxis) gegen laufende Kosten der Objekte, Zinsen und Tilgung. **Keine Lebenshaltungskosten, keine kleinen Ausgaben** (bewusst entfernt in Version 2: nicht wieder einbauen). Kosten gibt es nur mit Objekt (Hausgeld, Grundsteuer, Instandhaltung, Versicherung).
- Vier Bereiche: Übersicht (Hinweise: Sicherung, Zinsbindung endet in ≤ 24 Monaten, Monatsabschluss fehlt; Nettovermögen mit Eigenkapitalquote und Verlauf, Vermögen nach Art mit Krediten und Eigenkapital, Cashflow des Monats, schuldenfrei), Cashflow (Monat mit Einnahmen, Kosten, Zinsen, Tilgung; je Objekt; Einnahmen; laufende Kosten; Kreditraten; Jahr als Balken mit Summen; künftige Monate „geplant“), Vermögen (Monatsabschluss; Positionen je Art mit Ständen; Rendite je Immobilie), Kredite (Monatsabschluss; Restschuld heute geschätzt, Zinsen/Tilgung im Monat, getilgt in %, Zinsbindung mit Restschuld dann, schuldenfrei und Zinsen bis dahin).
- Monatsabschluss (`blattAbschluss`): ein Blatt mit allen Konten, Depots, Krediten, Immobilien, Praxis; Datum „Ende Vormonat“ (bis zum 19.) oder „Heute“; leere Felder bleiben; Enter springt ins nächste Feld. Hinweis, wenn ein Konto, Depot oder offener Kredit keinen Stand seit Ende Vormonat hat (`abschlussFehlt`).
- Rendite (`rendite`): nächste 12 Monate ab heute. Mietrendite = Miete ÷ Wert; aufs Eigenkapital = (Miete − Kosten − Zinsen) ÷ (Wert − Restschuld), Tilgung zählt nicht.
- Plus oben rechts legt neu an (Cashflow: Einnahme oder Kosten, umschaltbar; Vermögen: Position; Kredite: Kredit); auf der Übersicht steht dort das Zahnrad.
- Einstellungen wie in iOS (erste Seite, Unterseiten mit „‹ Einstellungen“): Sicherung; Darstellung (Automatisch/Hell/Dunkel, Akzentfarbe, Licht, Cent, Beträge verbergen); Bereiche (an/aus, Start); Übersicht (Teile an/aus inkl. Hinweise `zHinw`, Zeitraum); Cashflow (Tilgung abziehen, je Objekt, Jahr); Kredite (Restschuld schätzen, Sortierung). Zustand in `D.e` (`E_STD`, `E_WAHL`, `normE`), angewandt von `anwenden()`.
- Sicherung: Eine Web-App vom Home-Bildschirm darf auf dem iPhone nicht von selbst in iCloud schreiben, nur über das Teilen-Menü mit einem Tipp („In Dateien sichern“). Deshalb: nach jeder Änderung Hinweis „Gespeichert · In iCloud sichern“, auf der Übersicht „nicht gesichert“ bis zur Sicherung (Erinnern wählbar); bei jeder Änderung eine Kopie auf dem Gerät (`bilanz.versionen`, 30, innerhalb von 10 Minuten zusammengefasst, Wiederherstellen; bleiben bei „Alle Daten löschen“); `navigator.storage.persist()`. Ganz ohne Tipp ginge nur eine eigene iPhone-App oder ein Server: bewusst nicht gebaut.

## Technik
- Eine Datei `index.html` (HTML, CSS, JS ohne Build, keine Abhängigkeiten, lädt nichts nach), `sw.js` (Cache `bilanz-vN`, offline), `manifest.webmanifest`, `icon-*.png` (dasselbe Zeichen wie Track., erzeugt mit `node tests/symbol.js`), `.nojekyll`. Auslieferung über GitHub Pages aus `main`.
- Bei jeder Änderung an `index.html`: `VERSION` im Script (steht unten in den Einstellungen) und den Cache-Namen in `sw.js` gemeinsam hochzählen.
- Speicher: `localStorage` `bilanz.v1`; Sicherung als JSON mit `app: 'bilanz'` (Einlesen ergänzt, gleiche Einträge werden ersetzt; Einstellungen nur auf einem leeren Gerät übernommen).
- Datenmodell: `posten` wiederkehrend `{ kat, name, rh (1, 3, 12), ab, bis, obj, kost, hist [{ ab, b }] }` (neuer Betrag gilt ab dem gezeigten Monat, frühere bleiben); `buch` einmalig `{ kat, name, b, d, obj, kost }`; `kost: 1` = laufende Kosten statt Einnahme (Pflicht: `obj`); `werte` `{ name, typ (Immobilie, Praxis, Depot, Konto, Sonstiges), st [{ d, v }] }`; `kredite` `{ name, rate, zins, summe?, obj?, bind? ('JJJJ-MM', letzter Monat der Zinsbindung), st [{ d, v }] }`; `e` Einstellungen; `gAm`, `sAm`, `offen` Zeitpunkte der Änderung und Sicherung. Geld in Cent, Tage `JJJJ-MM-TT`. Neue Felder in `NORM`/`normE` eintragen, sonst gehen sie beim Laden verloren.
- `obj` = Kennung einer Immobilie oder der Praxis (`OBJ_TYPEN`); fällt weg, wenn die Position gelöscht oder eine andere Art wird.
- Rechnen: Restschuld an einem Tag = letzter Stand davor, je voller Monat Zinsen dazu und Rate ab (`kAm`); Rate zählt im Cashflow ab dem Monat des ersten Stands (`kMonat`); `kPlan` schuldenfrei ab heute. Verlauf und „seit Ende Vormonat“ erst, wenn alle Positionen des Bereichs einen Stand haben (`ersterStand`).
- Prozent aus Cent rechnen; Nutzertexte immer durch `esc()`; Fokus ins erste Feld sofort setzen (sonst keine Tastatur am iPhone).

## Design (wie Track.)
- Schwarz trägt, neutrales Grau gliedert, ein Akzentblau für Aktionen; Grün besser, Rot schlechter (bei Krediten ist fallen gut). Licht hinter der Seite in der Farbe des Bereichs.
- Flächen `--surface` mit `--rand` (Karte) bzw. `--rand-s` (Bedienteil), keine eigenen Schatten; Karten 20 px, Blätter 32 px rund, schwebend aus Glas mit Griff; Leiste unten als Glas-Kapsel mit gleitender Linse.
- Kompakt: Text 14, Listen 13,5, Nebentext 12, Titel 28, große Zahl 34; Eingabefelder 16 px (sonst zoomt iOS). Tippflächen ab 40 px. Hell, dunkel und 320 px Breite müssen gehen.
- Verläufe als Klappzeile mit Anzahl; jede Angabe nur einmal je Ansicht.

## Testen
- `node tests/test.js`: 86 Prüfungen mit fester Uhr (15.11.2026) und von Hand nachgerechneten Werten (Rechenwege stehen dabei); muss vor jedem Push „Alle … Prüfungen stimmen“ melden. Zu jeder neuen Funktion eine Prüfung ergänzen.

## Offen
- Adresse `https://aiwarrior666.github.io/Bilanz./` läuft (GitHub Pages aus `main`, ein bis zwei Minuten nach dem Push). Am iPhone noch nicht getestet.
- Sondertilgungen: bewusst nicht gebaut (Nutzer wollte es nicht, 29.11.2026).
