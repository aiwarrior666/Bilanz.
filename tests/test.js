// Prüfungen für Bilanz. (Playwright mit Chromium, Uhr fest auf So, 15.11.2026). Aufruf: node tests/test.js
// Rechenwege stehen an den Prüfungen. Gehört nicht zur App.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs'), os = require('os');
// Die App kommt von einem kleinen Webserver, nicht als Datei: Bei file:// verliert Chromium manchmal, was gerade gespeichert wurde, wenn die Seite gleich danach neu lädt (Prüfungen wurden zufällig rot).
const server = require('http').createServer((q, r) => q.url === '/' ? fs.readFile(path.join(__dirname, '..', 'index.html'), (e, d) => { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); r.end(d); }) : r.writeHead(404).end());
let URL_;
let ok = 0; const fehler = [];
const pruef = (wahr, was) => { if (wahr) ok++; else fehler.push(was); };
const gleich = (ist, soll, was) => pruef(JSON.stringify(ist) === JSON.stringify(soll), was + ': ist ' + JSON.stringify(ist) + ', soll ' + JSON.stringify(soll));

(async () => {
  await new Promise(fertig => server.listen(0, '127.0.0.1', fertig));
  URL_ = 'http://127.0.0.1:' + server.address().port + '/';
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', colorScheme: 'dark', acceptDownloads: true });
  const page = await ctx.newPage();
  page.on('pageerror', e => fehler.push('Fehler in der Seite: ' + e.message));
  await page.clock.setFixedTime(new Date('2026-11-15T10:00:00'));
  await page.goto(URL_);
  const text = s => page.textContent(s);
  const tab = v => page.click(`[data-tab="${v}"]`);
  const chip = (f, v) => page.click(`#dlg [data-f="${f}"][data-v="${v}"]`);
  const obj = name => page.click(`#dlg [data-b="obj"]:has-text("${name}")`);
  const speichern = () => page.click('#dlg [data-b="speichern"]');
  const ev = f => page.evaluate(f);
  // Version 19: Kredite und Verbindlichkeiten zeigen zugeklappt nur Name und Summe; auf() klappt alle auf, kredit() öffnet einen über „Bearbeiten“
  const auf = async (p = page) => { for (let b; (b = await p.$('#v-kred [data-fold^="k-"][aria-expanded="false"], #v-kred [data-fold^="v-"][aria-expanded="false"]'));) await b.click(); };
  const kredit = async (n, p = page) => { await auf(p); await p.click(`#v-kred .card:has([data-fold^="k-"]:has-text("${n}")) [data-a="kredit"]`); };
  const verb = async (n, p = page) => { await auf(p); await p.click(`#v-kred [data-fold^="v-"]:has-text("${n}") + [data-a="verb"]`); };

  pruef((await text('#v-start')).includes('Alles auf einen Blick'), 'leere Übersicht');

  // Vermögen: Wohnung 300.000, Praxis 400.000, ETF 100.000 (heute 105.000), Girokonto 20.000; alle am 31.10.
  await page.click('#v-start [data-a="wert"]');
  gleich(await ev(() => document.activeElement.id), 'f-name', 'Fokus im Namen');
  await page.fill('#f-name', 'Wohnung'); await page.fill('#f-v', '300.000'); await page.fill('#f-d', '2026-10-31'); await speichern();
  await tab('verm');
  for (const [n, typ, v] of [['Praxis Dr. X', 'Praxis', '400000'], ['ETF-Depot', 'Depot', '100000'], ['Girokonto', 'Konto', '20000']]) {
    await page.click('#kopf'); await page.fill('#f-name', n); await chip('typ', typ); await page.fill('#f-v', v); await page.fill('#f-d', '2026-10-31'); await speichern();
  }
  await page.click('#v-verm [data-a="wert"]:has-text("ETF-Depot")'); await page.fill('#f-v', '105000'); await speichern();
  // Kredite: Wohnung 200.000, Rate 1.000, 3 %; Praxis 100.000, Rate 2.000, 4,8 %; beide Stand 31.10.
  await tab('kred');
  await page.click('#v-kred [data-a="kredit"]');
  await page.fill('#f-name', 'Darlehen Wohnung'); await page.fill('#f-v', '200.000'); await page.fill('#f-d', '2026-10-31'); await page.fill('#f-rate', '1.000'); await page.fill('#f-zins', '3'); await page.fill('#f-summe', '250.000'); await obj('Wohnung'); await speichern();
  await page.click('#kopf');
  await page.fill('#f-name', 'Praxiskredit'); await page.fill('#f-v', '100000'); await page.fill('#f-d', '2026-10-31'); await page.fill('#f-rate', '2000'); await page.fill('#f-zins', '4,8'); await obj('Praxis'); await speichern();
  // Einnahmen: Miete 1.200 und Praxis 9.000 monatlich ab Januar, einmalig 500 heute
  await tab('fluss');
  await page.click('#kopf');
  gleich(await ev(() => document.activeElement.id), 'f-b', 'Fokus im Betrag');
  await page.fill('#f-b', '1.200'); await page.fill('#f-ab', '2026-01'); await obj('Wohnung'); await speichern();
  await page.click('#kopf');
  await page.fill('#f-b', '9000'); await page.fill('#f-ab', '2026-01'); await obj('Praxis');
  pruef(await page.$eval('#dlg [data-f="kat"][data-v="Praxis"]', b => b.getAttribute('aria-pressed') === 'true'), 'Quelle folgt dem Objekt');
  await speichern();
  await page.click('#kopf');
  await page.fill('#f-b', '500'); await chip('kat', 'Sonstiges'); await chip('rh', '0'); await speichern();

  // November: Einnahmen 1.200 + 9.000 + 500 = 10.700
  // Zinsen: 200.000 × 3 %/12 = 500; 100.000 × 4,8 %/12 = 400 → 900. Tilgung: 1.000 − 500 + 2.000 − 400 = 2.100. Cashflow 10.700 − 3.000 = 7.700
  let f = await ev(() => Bilanz.fluss('2026-11'));
  gleich([f.E, f.Z, f.T, f.rest], [1070000, 90000, 210000, 770000], 'Cashflow November');
  const fl = await text('#v-fluss');
  pruef(fl.includes('7.700€'), 'Cashflow groß');
  // je Objekt: Wohnung 1.200 − 500 − 500 = +200; Praxis 9.000 − 400 − 1.600 = +7.000; ohne Zuordnung +500
  pruef(fl.includes('Miete 1.200 € · Zinsen 500 € · Tilgung 500 €+200 €'), 'Wohnung je Objekt');
  pruef(fl.includes('Einnahmen 9.000 € · Zinsen 400 € · Tilgung 1.600 €+7.000 €'), 'Praxis je Objekt');
  pruef(fl.includes('Ohne Zuordnung') && fl.includes('Einnahmen 500 €+500 €'), 'ohne Zuordnung');
  // Dezember: Restschuld 1.12. = 200.000 + 500 − 1.000 = 199.500 → Zinsen 498,75; Praxis 100.000 + 400 − 2.000 = 98.400 → 393,60
  f = await ev(() => Bilanz.fluss('2026-12'));
  gleich([f.Z, f.T], [49875 + 39360, (100000 - 49875) + (200000 - 39360)], 'Zinsen und Tilgung Dezember');
  // Jahr: Raten ab Oktober (Monat des ersten Stands). Zinsen Okt. 900 + Nov. 900 + Dez. 892,35 = 2.692,35; Tilgung 2.100 + 2.100 + 2.107,65 = 6.307,65
  gleich(await ev(() => { let z = 0, t = 0; for (let i = 1; i <= 12; i++) { const x = Bilanz.fluss('2026-' + String(i).padStart(2, '0')); z += x.Z; t += x.T; } return [z, t]; }), [269235, 630765], 'Zinsen und Tilgung im Jahr');
  pruef(fl.includes('Zinsen2.692 €') && fl.includes('Tilgung') && fl.includes('6.308 €'), 'Jahressummen gezeigt');
  // Kredit im September: noch keiner (erster Stand 31.10.)
  gleich(await ev(() => Bilanz.fluss('2026-09').R), 0, 'keine Rate vor dem ersten Stand');

  // Übersicht: Vermögen 300.000 + 400.000 + 105.000 + 20.000 = 825.000; Kredite 300.000; netto 525.000; Ende Okt. 820.000 − 300.000 = 520.000 → +5.000
  await tab('start');
  // Version 13 (Wunsch des Nutzers): Eigenkapitalquote, Veränderung seit dem Vormonat und Verlauf sind in der Vorgabe aus. Für die weiteren Prüfungen werden sie eingeschaltet.
  const kahl = await text('#v-start .hero');
  pruef(kahl.includes('525.000€') && !kahl.includes('Eigenkapital') && !kahl.includes('seit Ende') && !(await page.$('#v-start .g-line')), 'Vorgabe: Übersicht ohne Quote, Veränderung und Verlauf: ' + kahl);
  /* Version 18 (Wunsch des Nutzers): keine Prozente und keine Kredite/Eigenkapital unter den Arten, Cashflow nur als Summe des Monats, die Kredite in einer eigenen Karte vor den Zahlungen.
     Kredite 200.000 + 100.000 = 300.000, aufgeklappt in der Vorgabe */
  const kahlA = await text('#v-start');
  pruef(!kahlA.includes('% des Vermögens') && !kahlA.includes('Eigenkapital') && kahlA.includes('CashflowNovember+7.700 €') && kahlA.includes('Kredite−300.000 €') && kahlA.includes('Darlehen Wohnung−200.000 €'), 'Vorgabe: Arten ohne Anteil und Eigenkapital, Cashflow nur die Summe, Kredite eigene Karte: ' + kahlA);
  await page.click('#kopf'); await page.click('#dlg [data-b="seite"][data-v="start"]'); for (const k of ['zEkq', 'zSeit', 'zLauf', 'zAnt', 'zEk']) await page.click(`#dlg [data-k="${k}"]`); await page.click('#dlg [data-b="zu"]');
  pruef(!!(await page.$('#v-start .g-line')), 'Verlauf einschaltbar');
  const st = await text('#v-start');
  pruef(st.includes('525.000€'), 'Nettovermögen');
  pruef(st.includes('+5.000 € seit Ende Oktober'), 'Vergleich mit Oktober');
  pruef(st.includes('Eigenkapital 64 % · +5.000 €'), 'Eigenkapitalquote 525/825 = 63,6 %');
  pruef(st.includes('Kredite 200.000 € · Eigenkapital 100.000 €'), 'Immobilien mit Eigenkapital');
  pruef(st.includes('Kredite 100.000 € · Eigenkapital 300.000 €'), 'Praxis mit Eigenkapital');
  pruef(st.includes('Depots & ETF') && st.includes('13 % des Vermögens'), 'Depots: 105/825 = 12,7 %');
  pruef(st.includes('+7.700 €'), 'Cashflow auf der Übersicht');
  // Wohnung: ln 2 / ln(1,0025) = 277,6 → 278 Raten. Stand vom 31.10., die erste dieser Raten fällt am 30.11.2026 an, die letzte also im Dezember 2049 = 277 Monate nach November 2026
  // (bis Version 14 zählte die erste Rate erst im Folgemonat: Januar 2050, einen Monat später als die letzte Rate im Cashflow)
  pruef(st.includes('Dez 2049'), 'Schuldenfrei: Wohnung 278 Raten ab 30.11.2026 → Dezember 2049');
  gleich(await ev(() => { const k = Object.values(Bilanz.daten().kredite).find(k => k.rate === 100000), p = Bilanz.kPlan(k); return [p.n, p.ende, !!Bilanz.kMonat(k, '2049-12'), Bilanz.kMonat(k, '2050-01')]; }), [277, '2049-12', true, null], 'Monate Wohnung; die letzte Rate im Cashflow liegt im selben Monat');
  pruef(!st.includes('Weitere Kredite'), 'alle Kredite zugeordnet');

  // Vermögen, Version 16 (Wunsch des Nutzers): in der Vorgabe nur Name und Wert, ohne „Stand vom“, Veränderung und Eigenkapital
  const vEinz = async () => { await tab('start'); await page.click('#kopf'); await page.click('#dlg [data-b="seite"][data-v="verm"]'); await page.click('#dlg [data-k="vEinz"]'); await page.click('#dlg [data-b="zu"]'); await tab('verm'); };
  await tab('verm');
  const vk = await text('#v-verm');
  pruef(vk.includes('ETF-Depot105.000 €') && !vk.includes('Stand ') && !vk.includes('Eigenkapital') && !vk.includes('+5.000 €') && !vk.includes('seit Ende') && !(await page.$('#v-verm .pos, #v-verm .neg')), 'Vorgabe: Vermögen ohne Stand, Veränderung und Eigenkapital: ' + vk);
  // einschaltbar (Einstellungen → Vermögen → Einzelheiten): Eigenkapital an der Position, Veränderung beim ETF, Stand am Konto
  await vEinz();
  const vm = await text('#v-verm');
  pruef(vm.includes('Eigenkapital 100.000 €') && vm.includes('+5.000 €') && vm.includes('Stand 31.10.') && vm.includes('seit Ende Oktober'), 'Vermögen mit Einzelheiten: ' + vm);
  await vEinz();

  // Mieterhöhung ab Dezember: 1.300; November bleibt 1.200
  await tab('fluss');
  await page.click('[data-a="mon"][data-d="1"]');
  pruef((await text('#v-fluss')).includes('geplant'), 'Dezember als geplant');
  await page.click('#v-fluss [data-a="posten"]:has-text("Mieten")');
  pruef((await text('#dlg')).includes('gilt ab Dezember 2026'), 'Hinweis neuer Betrag');
  await page.fill('#f-b', '1300'); await speichern();
  gleich(await ev(() => [Bilanz.fluss('2026-11').E, Bilanz.fluss('2026-12').E]), [1070000, 1030000], 'Betrag je Zeitraum (Dez. ohne die 500 vom Nov.)');

  // Praxis löschen: Zuordnungen fallen weg; Rückgängig stellt alles wieder her
  await tab('verm');
  await page.click('#v-verm [data-a="wert"]:has-text("Praxis")');
  await page.click('#dlg [data-b="loeschen"]');
  gleich(await ev(() => Object.values(Bilanz.daten().kredite).filter(k => k.obj).length), 1, 'Zuordnung weg');
  await tab('start');
  pruef((await text('#v-start')).includes('Weitere Kredite'), 'Kredit ohne Objekt auf der Übersicht');
  await page.click('#toast-b');
  gleich(await ev(() => Object.values(Bilanz.daten().kredite).filter(k => k.obj).length), 2, 'Rückgängig');

  // Neuladen behält alles
  await page.reload();
  gleich(await ev(() => Bilanz.fluss('2026-11').rest), 770000, 'nach Neuladen');

  // Einstellungen: erste Seite mit Zeilen je Thema
  await page.click('[data-tab="start"]');
  // Erinnerung „nach jeder Änderung“ (Vorgabe): Hinweis auf der Übersicht, solange nicht gesichert
  pruef((await text('#v-start')).includes('Noch keine Sicherung gespeichert'), 'Hinweis Sicherung');
  const seite = async k => { await page.click('#kopf'); await page.click(`#dlg [data-b="seite"][data-v="${k}"]`); };
  const zu = () => page.click('#dlg [data-b="zu"]');
  await seite('fluss'); await page.click('#dlg [data-k="tilgAus"]'); await zu();
  // ohne Tilgung: 10.700 − 900 Zinsen = 9.800
  gleich(await ev(() => Bilanz.fluss('2026-11').rest), 980000, 'Cashflow ohne Tilgung');
  await seite('fluss'); await page.click('#dlg [data-k="tilgAus"]'); await zu();
  await seite('darst'); await page.click('#dlg [data-k="verbergen"]'); await zu();
  pruef((await text('#v-start')).includes('•••') && !(await text('#v-start')).includes('525.000'), 'Beträge verborgen');
  await seite('darst'); await page.click('#dlg [data-k="verbergen"]'); await page.click('#dlg [data-k="theme"][data-v="hell"]'); await page.click('#dlg [data-k="akz"][data-v="gruen"]');
  gleich(await ev(() => [document.documentElement.dataset.theme, document.documentElement.dataset.akz]), ['hell', 'gruen'], 'Erscheinungsbild und Akzent');
  await page.click('#dlg [data-k="theme"][data-v="system"]');
  // Grund im dunklen Modus wie Track. v181: Graphit (Vorgabe), Nachtblau wählbar
  const grund = () => ev(() => [getComputedStyle(document.documentElement).getPropertyValue('--bg').trim(), document.querySelector('meta[name="theme-color"][media*="dark"]').content]);
  gleich(await grund(), ['#0A0A0B', '#0A0A0B'], 'Grund Graphit');
  await page.click('#dlg [data-k="grund"][data-v="nacht"]'); gleich(await grund(), ['#04060C', '#04060C'], 'Grund Nachtblau');
  await page.click('#dlg [data-k="grund"][data-v="graphit"]'); await zu();
  await seite('ber'); await page.click('#dlg [data-b="bereich"][data-v="kred"]'); await zu();
  gleich(await ev(() => [document.querySelector('[data-tab="kred"]').hidden, getComputedStyle(document.querySelector('#tabs')).getPropertyValue('--n').trim()]), [true, '4'], 'Bereich Kredite aus');
  await page.goto(URL_ + '#kred'); gleich(await ev(() => location.hash), '#start', 'ausgeschalteter Bereich öffnet nicht');
  await seite('ber'); await page.click('#dlg [data-b="bereich"][data-v="kred"]'); await zu();
  // Restschuld nicht schätzen: im Januar 2027 bleibt der Stand der Bank (200.000) stehen; geschätzt: 2 volle Monate (31.10. → 15.1.) = 198.997,50
  // 200.000 + 500 − 1.000 = 199.500; 199.500 + 498,75 − 1.000 = 198.998,75
  const kW = () => ev(() => Bilanz.kAm(Object.values(Bilanz.daten().kredite).find(k => k.rate === 100000), '2027-01-15'));
  gleich(await kW(), 19899875, 'Restschuld geschätzt');
  await seite('kred'); await page.click('#dlg [data-k="schaetzen"]'); await page.click('#dlg [data-k="ksort"][data-v="name"]'); await zu();
  gleich(await kW(), 20000000, 'Restschuld wie von der Bank');
  await tab('kred');
  gleich(await page.$$eval('#v-kred .card > .li[data-fold^="k-"] .n', x => x.map(n => n.textContent)), ['Darlehen Wohnung', 'Praxiskredit'], 'nach Namen sortiert');
  // Einstellungen bleiben nach Neuladen
  await page.reload();
  gleich(await ev(() => [Bilanz.daten().e.schaetzen, Bilanz.daten().e.ksort]), [0, 'name'], 'Einstellungen gespeichert');
  // Kopien auf dem Gerät: Position löschen, alten Stand wiederherstellen
  gleich(await ev(() => JSON.parse(localStorage.getItem('bilanz.versionen')).length >= 1), true, 'Kopien vorhanden');
  await tab('verm');
  // die Uhr steht im Test, alle Änderungen liegen in derselben Minute: Löschen und Wiederherstellen legen trotzdem je eine neue Kopie an (bis Version 14 überschrieben sie die letzte)
  await page.click('#v-verm [data-a="wert"]:has-text("Girokonto")'); await page.click('#dlg [data-b="loeschen"]');
  gleich(await ev(() => Object.keys(Bilanz.daten().werte).length), 3, 'Girokonto gelöscht');
  await page.click('[data-tab="start"]'); await seite('sich');
  await page.click('#dlg [data-fold="ver"]');
  page.once('dialog', d => d.accept());
  await page.click('#dlg [data-b="zurueck-zu"][data-i="1"]');
  gleich(await ev(() => Object.keys(Bilanz.daten().werte).length), 4, 'Stand wiederhergestellt');
  gleich(await ev(() => Bilanz.daten().e.ksort), 'name', 'Einstellungen bleiben beim Wiederherstellen');
  // Kopien danach, die neueste zuerst: wiederhergestellt (4 Positionen), nach dem Löschen (3), vor dem Löschen (4)
  gleich(await ev(() => JSON.parse(localStorage.getItem('bilanz.versionen')).slice(0, 3).map(x => Object.keys(JSON.parse(x.d).werte).length)), [4, 3, 4], 'Wiederherstellen: der Stand davor bleibt als Kopie');

  // Sicherung speichern und in leere App einlesen
  await page.click('[data-tab="start"]'); await seite('sich');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#dlg [data-b="sichern"]')]);
  await zu();
  pruef(!(await text('#v-start')).includes('nicht gesichert') && !(await text('#v-start')).includes('Noch keine Sicherung'), 'Hinweis weg nach Sicherung');
  const datei = path.join(os.tmpdir(), 'bilanz-test.json'); await dl.saveAs(datei);
  const j = JSON.parse(fs.readFileSync(datei, 'utf8'));
  gleich([j.app, Object.keys(j.daten.werte).length, Object.keys(j.daten.kredite).length], ['bilanz', 4, 2], 'Sicherung');
  await ev(() => localStorage.clear());
  await page.reload();
  pruef((await text('#v-start')).includes('Alles auf einen Blick'), 'leer nach Löschen');
  gleich(await ev(() => Bilanz.daten().e.ksort), 'rest', 'Vorgaben auf neuem Gerät');
  await page.setInputFiles('#datei', datei);
  await page.waitForTimeout(200);
  gleich(await ev(() => Bilanz.fluss('2026-12').E), 1030000, 'nach Einlesen');
  gleich(await ev(() => Bilanz.daten().e.ksort), 'name', 'Einstellungen kommen auf ein neues Gerät mit');

  // Ausgaben aus Version 1 (art 'aus') werden beim Laden verworfen
  await ev(() => { const d = JSON.parse(localStorage.getItem('bilanz.v1')); d.buch.alt = { art: 'aus', kat: 'Lebensmittel', b: 4550, d: '2026-11-10' }; localStorage.setItem('bilanz.v1', JSON.stringify(d)); });
  await page.reload();
  gleich(await ev(() => Bilanz.fluss('2026-11').E), 1070000, 'alte Ausgabe zählt nicht');

  // Version 4. Stand hier: Restschuld nicht geschätzt (Bank: Wohnung 200.000), Miete 1.200 im Nov., ab Dez. 1.300
  // Laufende Kosten: Hausgeld 250 monatlich ab Januar für die Wohnung
  await tab('fluss'); await page.click('#kopf');
  await page.click('#dlg [data-b="art"][data-v="1"]');
  pruef(await page.$eval('#dlg [data-f="kat"][data-v="Hausgeld"]', b => b.getAttribute('aria-pressed') === 'true'), 'Kosten: Hausgeld vorgewählt');
  await page.fill('#f-b', '250'); await page.fill('#f-ab', '2026-01'); await speichern();
  pruef((await text('#dlg .err')).includes('wozu die Kosten gehören'), 'Kosten brauchen ein Objekt');
  await obj('Wohnung'); await speichern();
  // November: 10.700 − 250 Kosten − 900 Zinsen − 2.100 Tilgung = 7.450; Wohnung 1.200 − 250 − 500 − 500 = −50
  f = await ev(() => Bilanz.fluss('2026-11'));
  gleich([f.E, f.K, f.rest], [1070000, 25000, 745000], 'Cashflow mit Kosten');
  const fk = await text('#v-fluss');
  pruef(fk.includes('Miete 1.200 € · Kosten 250 € · Zinsen 500 € · Tilgung 500 €−50 €'), 'Kosten je Objekt');
  pruef(fk.includes('Laufende Kosten') && fk.includes('Hausgeld') && fk.includes('nach Kosten, Zinsen und Tilgung'), 'Kosten im Cashflow');

  // Rendite Wohnung, nächste 12 Monate (Nov. 26 bis Okt. 27): Miete 1.200 + 11 × 1.300 = 15.500; Kosten 12 × 250 = 3.000
  // Zinsen: je Monat Restschuld × 0,25 %, Restschuld + Zinsen − 1.000; ab 200.000 über 12 Monate = 5.916,81
  // Mietrendite 15.500 ÷ 300.000 = 5,17 %; aufs Eigenkapital (15.500 − 3.000 − 5.916,81) ÷ (300.000 − 200.000) = 6,58 %
  const wId = await ev(() => Object.entries(Bilanz.daten().werte).find(([, w]) => w.name === 'Wohnung')[0]);
  const r = await page.evaluate(id => Bilanz.rendite(id), wId);
  gleich([r.E, r.K, r.Z, r.ek], [1550000, 300000, 591681, 10000000], 'Rendite: Miete, Kosten, Zinsen, Eigenkapital');
  // Rendite ist seit Version 5 abgeschaltet (Wunsch: Finanzübersicht, keine Wirtschaftlichkeit) und lässt sich einschalten
  await tab('verm');
  pruef(!(await text('#v-verm')).includes('aufs Eigenkapital'), 'Rendite in der Vorgabe aus');
  await tab('start'); await seite('verm'); await page.click('#dlg [data-k="rend"]'); await zu();
  await tab('verm');
  const vr = await text('#v-verm');
  pruef(vr.includes('5,2 %') && vr.includes('6,6 % aufs Eigenkapital') && vr.includes('nach Kosten und Zinsen 6.583 €'), 'Rendite im Vermögen');

  // Zinsbindung bis Januar 2028: in 14 Monaten; Restschuld am 31.1.2028 nach 15 Monaten ab 31.10.2026 = 192.367,31
  await tab('kred');
  /* zugeklappt nur Name und Summe, keine Veränderung unter der Summe (Wunsch des Nutzers, Version 19) */
  const kz = await text('#v-kred');
  pruef(kz.includes('Darlehen Wohnung200.000 €') && !kz.includes('Rate') && !kz.includes('getilgt') && !kz.includes('seit Ende') && !kz.includes('fällig') && !kz.includes('Monatsabschluss'), 'Kredite zugeklappt: nur Name und Summe: ' + kz);
  await kredit('Darlehen Wohnung');
  await page.fill('#f-bind', '2028-01'); await speichern();
  await auf(); const kb = await text('#v-kred');
  pruef(kb.includes('Zinsbindung bis') && kb.includes('Januar 2028') && kb.includes('in 14 Monaten') && kb.includes('Restschuld dann etwa 192.367 €'), 'Zinsbindung im Kredit');
  await tab('start');
  pruef((await text('#v-start')).includes('Zinsbindung Darlehen Wohnung endet in 14 Monaten'), 'Hinweis Zinsbindung');
  await page.reload();
  gleich(await ev(() => Object.values(Bilanz.daten().kredite).find(k => k.bind).bind), '2028-01', 'Zinsbindung gespeichert');

  // Monatsabschluss: alle Stände vom 31.10. → nichts fehlt; ein Tagesgeld mit Stand 30.9. fehlt für Oktober
  gleich(await ev(() => Bilanz.abschlussFehlt()), 0, 'nichts fehlt');
  await tab('verm'); await page.click('#kopf');
  await page.fill('#f-name', 'Tagesgeld'); await chip('typ', 'Konto'); await page.fill('#f-v', '5000'); await page.fill('#f-d', '2026-09-30'); await speichern();
  await tab('start');
  /* Version 19 (Wunsch des Nutzers): kein Hinweis und keine Zeile Monatsabschluss in der Vorgabe; Einstellungen → Vermögen → Monatsabschluss */
  pruef(!(await text('#v-start')).includes('Monatsabschluss') && !(await page.$('#v-verm [data-a="abschluss"]')), 'Monatsabschluss in der Vorgabe aus');
  await seite('verm'); await page.click('#dlg [data-k="abs"]'); await zu();
  pruef((await text('#v-start')).includes('Monatsabschluss Oktober: 1 Stand fehlt'), 'Hinweis Monatsabschluss');
  await page.click('#v-start [data-a="abschluss"]');
  pruef(await ev(() => document.activeElement.matches('#dlg .ab input')), 'Fokus im ersten Feld');
  pruef(await page.$eval('#dlg [data-b="adat"][data-v="2026-10-31"]', b => b.getAttribute('aria-pressed') === 'true'), 'am 15. vorgewählt: Ende Oktober');
  await speichern();
  pruef((await text('#dlg .err')).includes('mindestens einen'), 'leerer Abschluss');
  const feld = n => `#dlg .ab:has-text("${n}") input`;
  await page.fill(feld('Tagesgeld'), '5.100'); await page.fill(feld('Darlehen Wohnung'), '199.000');
  // dann „Heute“ (15.11.) wählen: die Eingaben davor bleiben stehen; Girokonto 21.000 dazu, alles gilt am 15.11.
  await page.click('#dlg [data-b="adat"][data-v="2026-11-15"]');
  gleich(await page.inputValue(feld('Tagesgeld')), '5.100', 'Eingabe bleibt beim Datumswechsel');
  await page.fill(feld('Girokonto'), '21000'); await speichern();
  const dd = await ev(() => { const d = Bilanz.daten(), n = x => Object.values(d.werte).concat(Object.values(d.kredite)).find(y => y.name === x).st; return [n('Tagesgeld'), n('Girokonto'), n('Darlehen Wohnung'), n('ETF-Depot').length]; });
  gleich(dd, [[{ d: '2026-09-30', v: 500000 }, { d: '2026-11-15', v: 510000 }], [{ d: '2026-10-31', v: 2000000 }, { d: '2026-11-15', v: 2100000 }], [{ d: '2026-10-31', v: 20000000 }, { d: '2026-11-15', v: 19900000 }], 2], 'Stände aus dem Monatsabschluss, leere bleiben');
  gleich(await ev(() => Bilanz.abschlussFehlt()), 0, 'nach dem Abschluss fehlt nichts');

  // Version 5: Kredit nach Plan. 120.000 am 15.5.2025, 4 %, Laufzeit 5 Jahre, davon 1 Jahr tilgungsfrei, gleiche Tilgung.
  // Tilgungsfrei bis 15.5.2026 → erste Tilgung 30.6.2026; (60 − 12) ÷ 3 = 16 Raten je 120.000 ÷ 16 = 7.500, letzte am 31.3.2030; mit 4 Terminen davor 20 Termine.
  // Zinsen: 30.6.2025 anteilig 45 Zinstage: 120.000 × 4 % × 45 ÷ 360 = 600; danach je Quartal 1 %: 1.200 (Sep., Dez. 2025, März, Juni 2026);
  // 30.9.2026: 112.500 × 1 % = 1.125, Rest 105.000 (heute); 31.12.2026: 1.050 Zinsen + 7.500 Tilgung = 8.550, Rest 97.500
  const vorN = await ev(() => Bilanz.nettoAm('2026-11-15')), vorD = await ev(() => Bilanz.fluss('2026-12')), vorNov = await ev(() => Bilanz.fluss('2026-11').rest), vorF = await ev(() => Bilanz.abschlussFehlt());
  await tab('kred'); await page.click('#kopf');
  await page.fill('#f-name', 'Plankredit'); await chip('art', 'plan');
  gleich(await page.inputValue('#f-name'), 'Plankredit', 'Name bleibt beim Wechsel der Berechnung');
  // leeres Datum: Hinweis „Datum wählen“ steht im Feld (am iPhone wäre es sonst leer und nicht zu erkennen); nach der Wahl ist er weg
  const hinweis = () => ev(() => { const e = document.querySelector('#f-ab + em'); return [e.textContent, getComputedStyle(e).display]; });
  gleich(await hinweis(), ['Datum wählen', 'block'], 'leeres Datum der Aufnahme zeigt einen Hinweis');
  pruef((await text('#dlg')).includes('auch wenn das Jahre her ist'), 'Erklärung: rechnet ab der Aufnahme');
  // Version 13: nur Summe, Aufnahme, letzte Rate und Rate im Monat; den Zinssatz rechnet die App.
  // 10.000 am 1.11.2026, letzte Rate am 1.12.2026 → eine Rate. Mit 10.100: 10.000 × (1 + r) = 10.100 → r = 1 % im Monat = 12 % im Jahr; heute (15.11.) ist noch alles offen.
  await page.fill('#f-summe', '10.000'); await page.fill('#f-ab', '2026-11-01');
  gleich((await hinweis())[1], 'none', 'Hinweis weg, sobald ein Datum gewählt ist');
  // die Vorschau folgt den Eingaben, ohne dass das Blatt neu gezeichnet wird (dasselbe Feld bleibt stehen, sonst schlösse sich am iPhone der Datumswähler)
  await ev(() => { document.querySelector('#f-ab').dataset.selbes = '1'; });
  await page.fill('#f-bis', '2026-12-01'); await page.dispatchEvent('#f-bis', 'change'); await page.fill('#f-rate', '10.100');
  const vs = await text('#k-vor');
  gleich([await ev(() => document.querySelector('#f-ab').dataset.selbes), vs.includes('Zinssatz 12 % im Jahr (errechnet)'), vs.includes('Restschuld heute 10.000,00 €'), vs.includes('nächste Rate am 1.12.: 10.100,00 €')], ['1', true, true, true], 'Plan: Zinssatz errechnet, Vorschau folgt den Eingaben, ohne das Blatt neu zu zeichnen: ' + vs);
  pruef(!(await page.$('#f-zins')) && !(await page.$('#f-lauf')), 'Plan: kein Feld für Zinssatz oder Laufzeit');
  // zwei Raten (bis 1.1.2027) je 4.000 = 8.000: reicht nicht für 10.000
  await page.fill('#f-bis', '2027-01-01'); await page.fill('#f-rate', '4.000'); await speichern();
  pruef((await text('#dlg .err')).includes('nicht getilgt: 2 Raten ergeben 8.000,00 €, es fehlen 2.000,00 €'), 'Plan: Rate zu klein für die Laufzeit');
  await page.click('#dlg [data-b="zu"]');
  // Rechnung allein: 10.000 am 15.1.2026 bis 15.3.2026, Rate 5.075,12, 12 % → 15.2.: Zinsen 10.000 × 1 % = 100,00, Tilgung 4.975,12, Rest 5.024,88; 15.3. (letzte): Zinsen 50,25, Tilgung = Rest
  gleich(await ev(() => { const k = { art: 'plan', summe: 1000000, ab: '2026-01-15', bis: '2026-03-15', rate: 507512, zins: 12 }; return [Bilanz.kTermine(k).map(x => [x.d, x.zins, x.tilg, x.rest]), Bilanz.kAm(k, '2026-02-14'), Bilanz.kAm(k, '2026-02-15'), Bilanz.kMonat(k, '2026-03').rate]; }),
    [[['2026-02-15', 10000, 497512, 502488], ['2026-03-15', 5025, 502488, 0]], 1000000, 502488, 507513], 'Plan mit Monatsrate: Zinsen, Tilgung und Rest je Termin, die letzte Rate nimmt den Rest');
  /* Version 18, Rate alle 3 Monate (Wunsch des Nutzers): Stand 31.10.2026 = 100.000, Rate 3.000 im März, Juni, September, Dezember (q = 2), 4 %.
     November: keine Rate. Dezember: Zinsen 100.000 × 4 % × 3 ÷ 12 = 1.000, Tilgung 2.000 → 98.000. Januar, Februar nichts; März: Zinsen 98.000 × 1 % = 980, Tilgung 2.020 → 95.980 */
  gleich(await ev(() => { const k = { rate: 300000, zins: 4, rh: 3, q: 2, st: [{ d: '2026-10-31', v: 10000000 }] };
    return [Bilanz.kMonat(k, '2026-11'), Bilanz.kMonat(k, '2026-12'), Bilanz.kMonat(k, '2027-01'), Bilanz.kMonat(k, '2027-03'), Bilanz.kAm(k, '2026-11-30', true), Bilanz.kAm(k, '2026-12-31', true), Bilanz.kAm(k, '2027-03-31', true)]; }),
    [null, { rate: 300000, zins: 100000, tilg: 200000 }, null, { rate: 300000, zins: 98000, tilg: 202000 }, 10000000, 9800000, 9598000], 'Rate alle 3 Monate: Zinsen für drei Monate, nur in den gewählten Monaten');
  /* Endfällig: Stand 31.10.2026 = 50.000, 3 %, Rückzahlung im Juni 2027. Jeden Monat Zinsen 50.000 × 3 % ÷ 12 = 125, keine Tilgung; im Juni 125 + 50.000.
     Ab heute (15.11.) acht Monate November bis Juni: 8 × 125 = 1.000 Zinsen, schuldenfrei im Juni 2027 (7 Monate nach November) */
  gleich(await ev(() => { const k = { rate: 0, zins: 3, endf: 1, ende: '2027-06', st: [{ d: '2026-10-31', v: 5000000 }] };
    return [Bilanz.kMonat(k, '2026-11'), Bilanz.kMonat(k, '2027-06'), Bilanz.kMonat(k, '2027-07'), Bilanz.kAm(k, '2027-05-31', true), Bilanz.kAm(k, '2027-06-30', true), Bilanz.kPlan(k)]; }),
    [{ rate: 12500, zins: 12500, tilg: 0 }, { rate: 5012500, zins: 12500, tilg: 5000000 }, null, 5000000, 0, { n: 7, z: 100000, ende: '2027-06' }], 'Endfällig: nur Zinsen, im Monat der Rückzahlung die ganze Restschuld');
  // Monatsende: Vom 31. bis zum letzten Tag eines kürzeren Monats ist ein voller Monat vergangen (bis Version 14 fehlte dann eine Rate).
  // Stand 31.1.2026 = 100.000, Rate 1.000, 0 %: 27.2. noch 100.000; 28.2. eine Rate → 99.000; 30.3. weiter 99.000; 31.3. zwei → 98.000; 30.4. drei → 97.000
  gleich(await ev(() => { const k = { rate: 100000, zins: 0, st: [{ d: '2026-01-31', v: 10000000 }] }; return ['2026-02-27', '2026-02-28', '2026-03-30', '2026-03-31', '2026-04-30'].map(d => Bilanz.kAm(k, d, true)); }), [10000000, 9900000, 9900000, 9800000, 9700000], 'Stand am 31.: am Ende eines kürzeren Monats ist die Rate abgezogen');
  // Plan 13.000 am 31.3.2025, letzte Rate 30.4.2026, Rate 1.000, 0 %: 13 Raten (30.4.2025 bis 30.4.2026), die letzte 1.000. Schaltjahr: 12.000 am 29.2.2028 bis 28.2.2029 → 12 Raten, die letzte am 28.2.2029 mit 1.000
  gleich(await ev(() => [{ summe: 1300000, ab: '2025-03-31', bis: '2026-04-30' }, { summe: 1200000, ab: '2028-02-29', bis: '2029-02-28' }].map(x => { const t = Bilanz.kTermine({ art: 'plan', rate: 100000, zins: 0, ...x }), l = t[t.length - 1]; return [t.length, l.d, l.tilg]; })), [[13, '2026-04-30', 100000], [12, '2029-02-28', 100000]], 'Plan vom Monatsende: alle Raten gezählt, die letzte am eingetragenen Tag');
  // Zinssatz: 12 Raten je 1.000 für 12.000 → 0 %; je 900 reichen nicht → keiner; zwei Raten je 5.075,12 für 10.000: r aus 10.000 × (1 + r)² = 5.075,12 × (2 + r) → r = 0,99994 % im Monat = 11,999 % im Jahr
  gleich(await ev(() => [Bilanz.planZins(1200000, 100000, 12), Bilanz.planZins(1200000, 90000, 12), Bilanz.planZins(1000000, 507512, 2), Bilanz.planZins(1000000, 1010000, 1)]), [0, null, 11.999, 12], 'Zinssatz aus Summe, Rate und Zahl der Raten');
  // Der Plankredit der weiteren Prüfungen ist ein Plan aus Version 5 bis 12 (Zinssatz, Laufzeit, tilgungsfrei; fällig am Quartalsende). Solche Kredite rechnen weiter wie bisher;
  // das Blatt bietet diese Eingabe nicht mehr, deshalb kommt er aus dem Speicher.
  const alt = async aend => { await page.evaluate(a => { const d = JSON.parse(localStorage.getItem('bilanz.v1')); d.kredite.plank = Object.assign(d.kredite.plank || { name: 'Plankredit', art: 'plan', summe: 12000000, ab: '2025-05-15', zins: 4, lauf: 60, frei: 12, tilg: 'gleich', rate: 0, st: [] }, a); localStorage.setItem('bilanz.v1', JSON.stringify(d)); }, aend); await page.reload(); await tab('kred'); };
  await alt({});
  const plan = () => ev(() => { const k = Object.values(Bilanz.daten().kredite).find(x => x.name === 'Plankredit'), t = Bilanz.kTermine(k); return { t: t.slice(0, 6).map(x => [x.d, x.zins, x.tilg]), n: t.length, ende: [t[t.length - 1].d, t[t.length - 1].rest], am: ['2025-05-14', '2026-06-29', '2026-06-30', '2026-11-15'].map(d => Bilanz.kAm(k, d)), p: Bilanz.kPlan(k), feld: [k.art, k.ab, k.lauf, k.frei, k.tilg, k.st.length] }; });
  let pl = await plan();
  gleich(pl.t, [['2025-06-30', 60000, 0], ['2025-09-30', 120000, 0], ['2025-12-31', 120000, 0], ['2026-03-31', 120000, 0], ['2026-06-30', 120000, 750000], ['2026-09-30', 112500, 750000]], 'Plan: Zinsen und Tilgung je Quartalsende');
  gleich([pl.n, pl.ende], [20, ['2030-03-31', 0]], 'Plan: 20 Termine, letzte Rate 31.3.2030');
  gleich(pl.am, [null, 12000000, 11250000, 10500000], 'Plan: Restschuld vor der Aufnahme, vor und nach der ersten Tilgung, heute');
  // Aufnahme vor Jahren: 100.000 am 1.1.2022, 3 %, 10 Jahre, nicht tilgungsfrei, gleiche Tilgung → 40 Raten je 2.500 ab 31.3.2022.
  // Bis heute (15.11.2026) 19 Quartalsenden (2022 bis 2025 je 4, 2026 drei) → 47.500 getilgt, Restschuld 52.500; 31.12.2026: Zinsen 52.500 × 0,75 % = 393,75
  gleich(await ev(() => { const k = { art: 'plan', summe: 10000000, ab: '2022-01-01', lauf: 120, frei: 0, zins: 3, tilg: 'gleich' }, t = Bilanz.kTermine(k).find(x => x.d === '2026-12-31'); return [Bilanz.kAm(k, '2026-11-15'), t.zins, t.tilg]; }), [5250000, 39375, 250000], 'Plan: Kredit von vor Jahren rechnet ab der Aufnahme');
  // ab heute: 14 Raten, Restschuld davor 105.000, 97.500, …, 7.500 = 7.500 × (1 + … + 14) = 787.500 → 1 % davon 7.875 Zinsen; Nov. 2026 bis März 2030 = 40 Monate
  gleich(pl.p, { n: 40, z: 787500, ende: '2030-03' }, 'Plan: schuldenfrei und Zinsen bis dahin');
  gleich(await ev(() => Bilanz.nettoAm('2026-11-15')), vorN - 10500000, 'Plan: Restschuld zählt im Nettovermögen');
  gleich(await ev(() => Bilanz.fluss('2026-11').rest), vorNov, 'Plan: im November keine Zahlung');
  f = await ev(() => Bilanz.fluss('2026-12'));
  gleich([f.Z - vorD.Z, f.T - vorD.T, f.rest - vorD.rest], [105000, 750000, -855000], 'Plan: Zinsen und Tilgung im Dezember');
  gleich(await ev(() => Bilanz.abschlussFehlt()), vorF, 'Plan: braucht keinen Monatsabschluss');
  await auf(); const kp = await text('#v-kred');
  // getilgt 15.000 von 120.000 = 12,5 → 13 %
  pruef(kp.includes('nach Plan') && kp.includes('Nächste Zahlung') && kp.includes('8.550,00 €') && kp.includes('1.050 € Zinsen · 7.500 € Tilgung') && kp.includes('März 2030') && kp.includes('Getilgtvon 120.000 €13 %'), 'Plan im Bereich Kredite: ' + kp);
  await page.click('#v-kred [data-a="abschluss"]');
  pruef(!(await text('#dlg')).includes('Plankredit'), 'Plan: nicht im Monatsabschluss');
  await page.click('#dlg [data-b="zu"]');
  // Umschalter „Gleiche Rate“ (Annuität): A = 120.000 × 0,01 ÷ (1 − 1,01^−16) = 8.153,35
  // 30.6.2026: 1.200 Zinsen, 6.953,35 Tilgung, Rest 113.046,65; 30.9.2026: 1.130,47 Zinsen, 7.022,88 Tilgung, Rest 106.023,77; 31.12.2026: 1.060,24 Zinsen
  await alt({ tilg: 'rate' });
  pl = await plan();
  gleich([pl.t[4], pl.t[5], pl.am[3], pl.n, pl.ende], [['2026-06-30', 120000, 695335], ['2026-09-30', 113047, 702288], 10602377, 20, ['2030-03-31', 0]], 'Gleiche Rate: Annuität');
  gleich(await ev(() => { const x = Bilanz.fluss('2026-12').kred.find(k => k.name === 'Plankredit'); return [x.zins, x.tilg, x.rate]; }), [106024, 709311, 815335], 'Gleiche Rate im Dezember');
  await alt({ tilg: 'gleich' });
  // im Blatt: Enddatum aus der Laufzeit vorbelegt (15.5.2025 + 60 Monate), Hinweis auf die alte Rechnung; ohne Sichern ändert sich nichts
  await kredit('Plankredit');
  gleich([await page.inputValue('#f-bis'), (await text('#dlg')).includes('rechnet noch wie früher (Zinssatz 4 %')], ['2030-05-15', true], 'alter Plan im Blatt: Enddatum vorbelegt, Hinweis');
  await page.click('#dlg [data-b="zu"]');
  gleich((await plan()).feld, ['plan', '2025-05-15', 60, 12, 'gleich', 0], 'Plan bleibt nach dem Neuladen');

  // Offene Verbindlichkeit: Steuer 12.000, fällig am 10.12.2026. Zählt als Schuld und steht im Dezember im Cashflow.
  await tab('kred'); await page.click('#kopf'); await page.click('#dlg [data-b="art"][data-v="verb"]');
  gleich(await ev(() => document.activeElement.id), 'f-name', 'Verbindlichkeit: Fokus im Namen');
  await page.fill('#f-name', 'Steuer'); await page.fill('#f-b', '12.000'); await speichern();
  pruef((await text('#dlg .err')).includes('Fälligkeit'), 'Verbindlichkeit braucht eine Fälligkeit');
  await page.fill('#f-d', '2026-12-10'); await speichern();
  gleich(await ev(() => Bilanz.nettoAm('2026-11-15')), vorN - 10500000 - 1200000, 'Verbindlichkeit zählt als Schuld');
  f = await ev(() => Bilanz.fluss('2026-12'));
  gleich([f.V, f.rest - vorD.rest], [1200000, -855000 - 1200000], 'Verbindlichkeit im Cashflow im Monat der Fälligkeit');
  gleich(await ev(() => Bilanz.fluss('2026-11').V), 0, 'nicht in anderen Monaten');
  let kv = await text('#v-kred');
  pruef(kv.includes('Verbindlichkeiten12.000 €Steuer12.000,00 €') && !kv.includes('fällig 10.12.'), 'Verbindlichkeit zugeklappt: nur Name und Betrag');
  await auf(); kv = await text('#v-kred');
  pruef(kv.includes('Steuer12.000,00 €fällig 10.12.'), 'Verbindlichkeit aufgeklappt mit Fälligkeit');
  // Zahlungen auf der Übersicht. November: Praxiskredit 2.000 + Darlehen Wohnung 1.000 + Hausgeld 250 = 3.250
  // Dezember: Steuer 12.000 + Plankredit 8.550 + 2.000 + 1.000 + 250 = 23.800
  const za = await ev(() => Bilanz.zahlungen(2).map(z => [z.m, z.S, z.p.map(x => x.name)]));
  gleich(za, [['2026-11', 325000, ['Praxiskredit', 'Darlehen Wohnung', 'Hausgeld']], ['2026-12', 2380000, ['Steuer', 'Plankredit', 'Praxiskredit', 'Darlehen Wohnung', 'Hausgeld']]], 'Zahlungen je Monat, das Größte zuerst');
  await tab('start');
  let sz = await text('#v-start');
  pruef(sz.includes('Zahlungenbis April 2027') && sz.includes('Dezember23.800 €') && !sz.includes('Steuer 12.000 €'), 'Zahlungen auf der Übersicht: je Monat nur die Summe');
  // Version 18: ein Tipp auf den Monat klappt die Zahlungen auf, das Größte zuerst; ein Tipp auf eine Zahlung öffnet sie
  await page.click('#v-start [data-fold="zahl-2026-12"]');
  gleich(await page.$$eval('#v-start [data-fold="zahl-2026-12"] ~ .li.unter', x => x.map(n => n.textContent).filter(t => /Steuer|Plankredit|Hausgeld/.test(t))), ['Steuer12.000 €', 'Plankredit8.550 €', 'Hausgeld250 €'], 'Monat aufgeklappt: die einzelnen Zahlungen');
  await page.click('#v-start .li.unter[data-a="posten"]:has-text("Hausgeld")');
  gleich(await page.inputValue('#f-b'), '250', 'Tipp auf eine Zahlung öffnet sie');
  await page.click('#dlg [data-b="zu"]'); await page.click('#v-start [data-fold="zahl-2026-12"]');
  pruef(sz.includes('Schulden') && sz.includes('Verbindlichkeiten−12.000 €'), 'Verbindlichkeit auf der Übersicht, direkt unter den Krediten');
  // Version 21: Verbindlichkeiten in der Karte der Kredite, darunter, nicht beim Vermögen
  gleich(await ev(() => { const v = document.querySelector('#v-start [data-k="verb"]'), k = v.closest('.card').querySelector('[data-k="kred"]'); return [!!k, !!(k && k.compareDocumentPosition(v) & 4)]; }), [true, true], 'Verbindlichkeiten in der Kreditkarte, unter den Krediten');
  // Version 16: offene Verbindlichkeiten klappen auf wie eine Art; ein Tipp auf den Eintrag öffnet ihn; aufgeklappt bleibt gemerkt
  gleich(await page.$$eval('#v-start [data-a="verb"]', x => x.length), 0, 'Verbindlichkeiten in der Vorgabe zugeklappt');
  await page.click('#v-start [data-a="klapp"][data-k="verb"]');
  await page.reload();
  gleich(await page.$$eval('#v-start .li.unter[data-a="verb"]', x => x.map(n => n.textContent)), ['Steuer−12.000 €'], 'Verbindlichkeiten aufgeklappt, bleibt gemerkt');
  await page.click('#v-start .li.unter[data-a="verb"]');
  gleich(await page.inputValue('#f-name'), 'Steuer', 'Tipp auf die Verbindlichkeit öffnet sie');
  await page.click('#dlg [data-b="zu"]');
  await page.click('#v-start [data-a="klapp"][data-k="verb"]');
  gleich(await page.$$eval('#v-start [data-a="verb"]', x => x.length), 0, 'Verbindlichkeiten wieder zugeklappt');
  // Dezember im Cashflow
  await tab('fluss'); await page.click('#v-fluss [data-a="mon"][data-d="1"]');
  const fd = await text('#v-fluss');
  pruef(fd.includes('Dezember 2026') && fd.includes('Verbindlichkeiten12.000 €') && fd.includes('nach Kosten, Zinsen, Tilgung und Fälligem') && fd.includes('am 31.12. · Zinsen 1.050 € · Tilgung 7.500 €'), 'Dezember im Cashflow');
  gleich(await ev(() => document.querySelector('#scroll').scrollWidth <= document.querySelector('#scroll').clientWidth), true, 'fünf Kacheln passen');
  // überfällig: Handwerker 3.000, fällig am 2.11.; steht oben in den Zahlungen und als Hinweis; „Bezahlt“ nimmt ihn aus den Schulden, im November bleibt er stehen
  await tab('kred'); await page.click('#v-kred [data-a="verb"]:not([data-id])');
  await page.fill('#f-name', 'Handwerker'); await page.fill('#f-b', '3000'); await page.fill('#f-d', '2026-11-02'); await speichern();
  await auf(); pruef((await text('#v-kred')).includes('überfällig seit 2.11.'), 'überfällig im Bereich Kredite');
  await tab('start');
  sz = await text('#v-start');
  pruef(sz.includes('Handwerker ist überfällig (3.000 €)'), 'Hinweis überfällig');
  // der 2.11. liegt im laufenden Monat: steht dort, nicht unter „Überfällig“ (das sind frühere Monate)
  gleich(await ev(() => Bilanz.zahlungen(1).map(z => [z.m, z.S])), [['2026-11', 625000]], 'fällig im laufenden Monat');
  await ev(() => { const d = JSON.parse(localStorage.getItem('bilanz.v1')); d.verb.alt = { name: 'Alte Rechnung', b: 50000, d: '2026-09-20' }; localStorage.setItem('bilanz.v1', JSON.stringify(d)); });
  await page.reload();
  gleich(await ev(() => Bilanz.zahlungen(1).map(z => [z.m, z.S])), [['', 50000], ['2026-11', 625000]], 'frühere Monate unter Überfällig');
  await page.click('#v-start [data-fold="zahl-alt"]');
  pruef((await text('#v-start')).includes('Überfällig500 €Alte Rechnung500 €'), 'Überfällig auf der Übersicht, aufgeklappt mit dem Eintrag');
  await page.click('#v-start [data-fold="zahl-alt"]');
  await tab('kred'); await verb('Handwerker'); await page.click('#dlg [data-b="bezahlt"]');
  gleich(await ev(() => [Bilanz.nettoAm('2026-11-15'), Bilanz.fluss('2026-11').V, Bilanz.zahlungen(1)[1].S]), [vorN - 10500000 - 1200000 - 50000, 300000, 325000], 'bezahlt: keine Schuld mehr, bleibt im Cashflow des Monats');
  pruef((await text('#v-kred')).includes('Bezahlt1'), 'Bezahltes in der Klappzeile');
  await page.reload();
  gleich(await ev(() => Object.values(Bilanz.daten().verb).map(x => [x.name, x.b, x.d, x.bez]).sort()), [['Alte Rechnung', 50000, '2026-09-20', null], ['Handwerker', 300000, '2026-11-02', '2026-11-15'], ['Steuer', 1200000, '2026-12-10', null]], 'Verbindlichkeiten bleiben nach dem Neuladen');
  // Sicherung: Verbindlichkeiten und Plan kommen mit
  await tab('start'); await seite('sich');
  const [dl2] = await Promise.all([page.waitForEvent('download'), page.click('#dlg [data-b="sichern"]')]);
  await zu();
  const datei2 = path.join(os.tmpdir(), 'bilanz-test2.json'); await dl2.saveAs(datei2);
  const stand = await ev(() => [Bilanz.nettoAm('2026-11-15'), Bilanz.fluss('2026-12').rest]);
  await ev(() => localStorage.clear());
  await page.reload();
  await page.setInputFiles('#datei', datei2);
  await page.waitForTimeout(200);
  gleich(await ev(() => [Bilanz.nettoAm('2026-11-15'), Bilanz.fluss('2026-12').rest]), stand, 'Sicherung mit Plan und Verbindlichkeiten');
  // Einstellungen: Zahlungen abschalten, Zeitraum 3 Monate
  await tab('start'); await seite('start'); await page.click('#dlg [data-k="zMon"][data-v="3"]'); await zu();
  pruef((await text('#v-start')).includes('Zahlungenbis Januar 2027'), 'Zahlungen für 3 Monate');
  await seite('start'); await page.click('#dlg [data-k="zZahl"]'); await zu();
  pruef(!(await text('#v-start')).includes('Zahlungenbis'), 'Zahlungen abgeschaltet');
  await seite('start'); await page.click('#dlg [data-k="zZahl"]'); await zu();

  // Version 7: Vermögen nach Verfügbarkeit. Stand hier: Girokonto 21.000, Tagesgeld 5.100, ETF 105.000, Wohnung 300.000, Praxis 400.000
  // dazu Bargeld 2.000 und offene Posten der Praxis 30.000
  await tab('verm');
  for (const [n, typ, v] of [['Kasse', 'Bargeld', '2000'], ['Offene Rechnungen', 'Offen', '30000']]) { await page.click('#kopf'); await page.fill('#f-name', n); await chip('typ', typ); await page.fill('#f-v', v); await speichern(); }
  gleich(await page.$$eval('#v-verm .sec', x => x.map(n => n.firstChild.textContent).filter(t => t !== 'Rendite')), ['Bargeld', 'Konten', 'Depots & ETF', 'Immobilien', 'Praxis', 'Offene Posten'], 'Vermögen: das Flüssigste oben');
  // sofort verfügbar: 2.000 + 21.000 + 5.100 = 28.100; mit Depots 133.100
  gleich(await ev(() => { const l = Bilanz.verfuegbar(); return [l.sofort, l.depots]; }), [2810000, 10500000], 'sofort verfügbar: Bargeld und Konten');
  // Version 10: Kacheln sind in der Vorgabe aus (Wunsch: nur die große Zahl, dann die Auflistung) und lassen sich einschalten
  pruef(!(await text('#v-verm')).includes('Sofort verfügbar'), 'Vermögen: Kachel in der Vorgabe aus');
  await tab('start');
  gleich(await page.$$eval('#v-start .figs', x => x.length), 0, 'Übersicht: keine Kacheln unter dem Nettovermögen');
  await seite('verm'); await page.click('#dlg [data-k="vSofort"]'); await zu();
  await seite('start'); await page.click('#dlg [data-k="zSofort"]'); await page.click('#dlg [data-k="zSummen"]'); await zu();
  await tab('verm');
  pruef((await text('#v-verm')).includes('28.100 €Sofort verfügbar · mit Depots 133.100 €'), 'Kachel im Vermögen');
  await tab('start');
  pruef((await text('#v-start .figs')).startsWith('28.100 €Sofort verfügbar · mit Depots 133.100 €'), 'Kachel auf der Übersicht, vor Vermögen und Schulden');
  gleich(await page.$$eval('#v-start .figs .fig', x => { const r = x.map(n => n.getBoundingClientRect()); return [x.length, r[1].top === r[2].top, r[0].width > r[1].width * 1.9]; }), [3, true, true], 'Vermögen und Schulden nebeneinander unter der breiten Kachel');
  gleich(await page.$$eval('#v-start .li.gr .n', x => x.map(n => n.textContent).slice(0, 6)), ['Bargeld', 'Konten', 'Depots & ETF', 'Immobilien', 'Praxis', 'Offene Posten'], 'Übersicht: dieselbe Reihenfolge');
  /* Version 17 (Aussehen wie Track v171, Inhalt unverändert): Vermögen, Cashflow und Schuldenfrei je eine Karte mit dem Hauch ihrer Bereichsfarbe, in derselben Reihenfolge;
     der kleine Knopf oben (30 px) lässt sich weiter auf 44 px treffen; Jahresbalken als Pfad (oben rund, unten gerade) */
  gleich(await page.$$eval('#v-start .card.hauch', x => x.map(n => n.querySelector('.n').textContent)), ['Bargeld', 'Cashflow', 'Schuldenfrei', 'Kredite'], 'Übersicht: Karten in Bereichsfarbe, die Kredite vor den Zahlungen');
  // Kredite zuklappen bleibt gemerkt
  await page.click('#v-start [data-a="klapp"][data-k="kred"]'); await page.reload();
  gleich([await page.$$eval('#v-start .li.unter[data-a="kredit"]', x => x.length), await ev(() => Bilanz.daten().e.kredZu)], [0, 1], 'Kredite zugeklappt, bleibt gemerkt');
  await page.click('#v-start [data-a="klapp"][data-k="kred"]');
  gleich(await ev(() => { const k = document.querySelector('#kopf'), r = k.getBoundingClientRect(); return [r.width, document.elementFromPoint(r.left - 6, r.top - 6) === k]; }), [30, true], 'Knopf oben: 30 px groß, 44 px Tippfläche');
  await tab('fluss');
  gleich(await ev(() => [document.querySelectorAll('#v-fluss path.b-bar').length > 0, document.querySelectorAll('#v-fluss rect.b-bar').length]), [true, 0], 'Jahresbalken als Pfad');
  await tab('start');
  // Version 16: keine Symbole vor den Arten; die Art ist fett und größer als die Positionen darunter
  gleich(await page.$$eval('#v-start .ic', x => x.length), 0, 'Übersicht: keine Symbole vor den Arten');
  gleich(await ev(() => { const s = q => getComputedStyle(document.querySelector('#v-start ' + q)), g = s('.li.gr .n'), u = s('.li.unter .n'); return [g.fontWeight, parseFloat(g.fontSize) > parseFloat(u.fontSize), u.fontWeight]; }), ['700', true, '400'], 'Art fett und größer als die Position');
  // Version 8: Bargeld und Konten stehen einzeln unter ihrer Art (seit Version 13 in der Reihenfolge des Eintragens); die Karte steht vor den Zahlungen
  const unter = () => page.$$eval('#v-start .li.unter[data-a="wert"]', x => x.map(n => n.textContent));
  gleich(await unter(), ['Kasse2.000 €', 'Girokonto21.000 €', 'Tagesgeld5.100 €'], 'Übersicht: Bargeld und Konten einzeln, ohne Tippen');
  const sx = await text('#v-start');
  pruef(sx.indexOf('Girokonto21.000 €') > 0 && sx.indexOf('Girokonto21.000 €') < sx.indexOf('Zahlungenbis'), 'Konten stehen vor den Zahlungen');
  await page.click('#v-start .li.unter:has-text("Tagesgeld")');
  gleich(await page.inputValue('#f-name'), 'Tagesgeld', 'Tipp auf die Position öffnet sie');
  await page.click('#dlg [data-b="zu"]');
  // die anderen Arten klappen bei Bedarf auf; das bleibt nach dem Neuladen
  await page.click('#v-start [data-a="klapp"][data-k="Depot"]'); await page.click('#v-start [data-a="klapp"][data-k="Konto"]');
  gleich(await unter(), ['Kasse2.000 €', 'ETF-Depot105.000 €'], 'Arten auf- und zuklappen');
  await page.reload();
  gleich([await unter(), await ev(() => Bilanz.daten().e.auf)], [['Kasse2.000 €', 'ETF-Depot105.000 €'], ['Bargeld', 'Depot']], 'aufgeklappt bleibt gemerkt');
  await page.click('#v-start [data-a="klapp"][data-k="Depot"]'); await page.click('#v-start [data-a="klapp"][data-k="Konto"]');
  // Zahlungen einklappen: nur die Überschrift bleibt; gemerkt
  gleich(await page.$$eval('#v-start [data-fold^="zahl-2"]', x => x.length), 3, 'Zahlungen offen (Zeitraum steht hier auf 3 Monaten)');
  await page.click('#v-start [data-a="klapp"][data-k="zahl"]');
  await page.reload();
  gleich([await page.$$eval('#v-start [data-fold^="zahl-2"]', x => x.length), (await text('#v-start')).includes('Zahlungenbis Januar 2027')], [0, true], 'Zahlungen eingeklappt, bleibt gemerkt');
  await page.click('#v-start [data-a="klapp"][data-k="zahl"]');
  gleich(await page.$$eval('#v-start [data-fold^="zahl-2"]', x => x.length), 3, 'Zahlungen wieder offen');
  pruef(!(await ev(() => document.body.innerHTML)).includes('stapel'), 'keine farbigen Balken mehr');
  // heißt die einzige Position wie ihre Art, gibt es nichts aufzuklappen
  await page.click('#v-start .li.unter:has-text("Kasse")'); await page.fill('#f-name', 'Bargeld'); await speichern();
  gleich([(await unter())[0], await page.$$eval('#v-start [data-k="Bargeld"]', x => x.length)], ['Girokonto21.000 €', 0], 'gleicher Name nicht doppelt');
  await seite('start'); await page.click('#dlg [data-k="zSofort"]'); await zu();
  pruef(!(await text('#v-start')).includes('Sofort verfügbar'), 'Kachel abschaltbar');
  await seite('start'); await page.click('#dlg [data-k="zSofort"]'); await zu();
  // Reihenfolge der Übersicht: Vermögen nach Art, dann Cashflow, die Zahlungen zuletzt
  const so = await text('#v-start');
  pruef(so.indexOf('Girokonto21.000 €') < so.indexOf('CashflowNovember') && so.indexOf('CashflowNovember') < so.indexOf('Zahlungenbis') && so.indexOf('Schuldenfrei') < so.indexOf('Zahlungenbis'), 'Cashflow steht vor den Zahlungen, die Zahlungen zuletzt');
  // weitere Schalter: Eigenkapitalquote, Anteil in Prozent, Kacheln in Cashflow und Krediten
  pruef((await text('#v-start .hero')).includes('Eigenkapital ') && so.includes('% des Vermögens'), 'Quote und Anteil (oben eingeschaltet) stehen da');
  await seite('start'); await page.click('#dlg [data-k="zEkq"]'); await page.click('#dlg [data-k="zAnt"]'); await zu();
  pruef(!(await text('#v-start .hero')).includes('Eigenkapital') && !(await text('#v-start')).includes('% des Vermögens'), 'Quote und Anteil abschaltbar');
  await seite('start'); await page.click('#dlg [data-k="zEkq"]'); await page.click('#dlg [data-k="zAnt"]'); await zu();
  await tab('kred');
  pruef(!(await text('#v-kred')).includes('Raten im Monat'), 'Kredite: Kacheln in der Vorgabe aus');
  await tab('start'); await seite('kred'); await page.click('#dlg [data-k="kKach"]'); await zu(); await tab('kred');
  pruef((await text('#v-kred')).includes('Raten im Monat'), 'Kredite: Kacheln einschaltbar');
  await tab('fluss');
  gleich(await page.$$eval('#v-fluss .figs', x => x.length), 1, 'Cashflow: Kacheln in der Vorgabe an');
  await tab('start'); await seite('fluss'); await page.click('#dlg [data-k="fKach"]'); await zu(); await tab('fluss');
  gleich(await page.$$eval('#v-fluss .figs', x => x.length), 0, 'Cashflow: Kacheln abschaltbar');
  await tab('start'); await seite('fluss'); await page.click('#dlg [data-k="fKach"]'); await zu();
  // eigene Reihenfolge durch Ziehen: Vorgabe wie eingetragen (erst Girokonto, dann Tagesgeld); Tagesgeld am Griff über Girokonto ziehen
  await seite('verm'); await page.click('#dlg [data-b="reihe"]');
  const reihe = () => page.$$eval('#dlg .reihe', x => x.map(c => [...c.children].map(z => z.textContent)).find(c => c.includes('Girokonto')));
  gleich(await reihe(), ['Girokonto', 'Tagesgeld'], 'Reihenfolge: Vorgabe wie eingetragen');
  const griff = await page.locator('#dlg .zeile:has-text("Tagesgeld") .zug').boundingBox();
  await page.mouse.move(griff.x + griff.width / 2, griff.y + griff.height / 2); await page.mouse.down();
  await page.mouse.move(griff.x + griff.width / 2, griff.y + griff.height / 2 - 20, { steps: 4 }); await page.mouse.move(griff.x + griff.width / 2, griff.y + griff.height / 2 - 40, { steps: 4 }); await page.mouse.up();
  gleich(await reihe(), ['Tagesgeld', 'Girokonto'], 'Ziehen tauscht die Zeilen');
  await page.click('#dlg [data-b="zu"]');
  gleich((await unter()).slice(0, 2), ['Tagesgeld5.100 €', 'Girokonto21.000 €'], 'eigene Reihenfolge auf der Übersicht');
  await tab('verm');
  gleich(await page.$$eval('#v-verm [data-a="wert"] .n', x => x.map(n => n.textContent).filter(n => ['Girokonto', 'Tagesgeld'].includes(n))), ['Tagesgeld', 'Girokonto'], 'eigene Reihenfolge im Vermögen');
  await page.reload();
  gleich(await ev(() => Object.values(Bilanz.daten().werte).filter(w => w.typ === 'Konto').map(w => [w.name, w.pos]).sort()), [['Girokonto', 1], ['Tagesgeld', 0]], 'Reihenfolge bleibt nach dem Neuladen');
  await tab('start');
  await page.reload();
  gleich(await ev(() => Object.values(Bilanz.daten().werte).filter(w => ['Bargeld', 'Offen'].includes(w.typ)).map(w => w.typ).sort()), ['Bargeld', 'Offen'], 'neue Arten bleiben nach dem Neuladen');

  // 320 px: nichts seitlich wischbar, in allen Ansichten und Blättern
  await page.setViewportSize({ width: 320, height: 640 });
  for (const v of ['start', 'fluss', 'verm', 'kred']) {
    await tab(v);
    gleich(await ev(() => document.querySelector('#scroll').scrollWidth <= document.querySelector('#scroll').clientWidth), true, '320 px ' + v);
    await page.click('#kopf');
    gleich(await ev(() => { const d = document.querySelector('#dlg'); return d.open && d.scrollWidth <= d.clientWidth; }), true, '320 px Blatt ' + v);
    await page.click('#dlg [data-b="zu"]');
  }
  // neue Blätter: Monatsabschluss, Kosten
  await tab('verm'); await page.click('#v-verm [data-a="abschluss"]');
  gleich(await ev(() => { const d = document.querySelector('#dlg'); return d.open && d.scrollWidth <= d.clientWidth; }), true, '320 px Monatsabschluss');
  await page.click('#dlg [data-b="zu"]');
  await tab('fluss'); await page.click('#v-fluss [data-a="kost"]');
  gleich(await ev(() => { const d = document.querySelector('#dlg'); return d.open && d.scrollWidth <= d.clientWidth; }), true, '320 px Kosten');
  await page.click('#dlg [data-b="zu"]');
  await tab('kred'); await page.click('#kopf'); await chip('art', 'plan');
  gleich(await ev(() => { const d = document.querySelector('#dlg'); return d.open && d.scrollWidth <= d.clientWidth; }), true, '320 px Kredit nach Plan');
  await page.click('#dlg [data-b="art"][data-v="verb"]');
  gleich(await ev(() => { const d = document.querySelector('#dlg'); return d.open && d.scrollWidth <= d.clientWidth; }), true, '320 px Verbindlichkeit');
  await page.click('#dlg [data-b="zu"]');
  for (const k of ['sich', 'darst', 'ber', 'start', 'fluss', 'verm', 'kred']) {
    await tab('start'); await page.click('#kopf'); await page.click(`#dlg [data-b="seite"][data-v="${k}"]`);
    gleich(await ev(() => { const d = document.querySelector('#dlg'); return d.scrollWidth <= d.clientWidth; }), true, '320 px Einstellungen ' + k);
    await page.click('#dlg [data-b="zu"]');
  }
  // Blatt am Griff nach unten wegziehen (Entwurf „Aurora“). Es schließt ab 140 px Weg oder 30 % der Höhe des Blatts (das kleinere Maß), sonst federt es zurück;
  // gezogen wird langsam, damit nur der Weg zählt (Schwung ab 0,6 px je ms). Aus dem Inhalt heraus zieht nichts: 20 px am Griff bleibt offen, 200 px im Inhalt bleibt offen, 200 px am Griff schließt.
  const cdp = await page.context().newCDPSession(page);
  const zieh = async (sel, weg) => {
    const b = await page.evaluate(q => { const r = document.querySelector(q).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, sel);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: b[0], y: b[1] }] });
    for (let i = 1; i <= 4; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: b[0], y: b[1] + weg * i / 4 }] }); await page.waitForTimeout(90); }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.waitForTimeout(120);
  };
  const blattOffen = () => page.evaluate(() => document.querySelector('#dlg').open);
  await tab('start'); await page.click('#kopf');
  await zieh('#dlg .griff', 20);
  gleich([await blattOffen(), await page.evaluate(() => document.querySelector('#dlg').style.transform)], [true, ''], 'Griff 20 px gezogen: Blatt bleibt offen und steht wieder an seinem Platz');
  await zieh('#dlg .li', 200);
  gleich(await blattOffen(), true, 'aus dem Inhalt gezogen: Blatt bleibt offen');
  await zieh('#dlg .griff', 200);
  gleich(await blattOffen(), false, 'Griff 200 px gezogen: Blatt geht zu');
  // Linse in der Leiste ziehen (Entwurf „Aurora“): Bei 320 px ist die Leiste 320 − 28 = 292 px breit, vier Bereiche zu je (292 − 8) ÷ 4 = 71 px; Übersicht liegt um x = 54, Vermögen um 196.
  // Vom ersten zum dritten Bereich gezogen öffnet Vermögen; ein Zug nach oben aus der Leiste hinaus (mehr als 60 px) wechselt nichts.
  const ziehQuer = async (x0, y0, x1, y1) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y: y0 }] });
    for (let i = 1; i <= 5; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + (x1 - x0) * i / 5, y: y0 + (y1 - y0) * i / 5 }] }); await page.waitForTimeout(20); }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.waitForTimeout(80);
  };
  await tab('start');
  const yLeiste = await page.evaluate(() => { const r = document.querySelector('#tabs').getBoundingClientRect(); return r.top + r.height / 2; });
  const [xStart, xVerm] = await page.evaluate(() => ['start', 'verm'].map(t => { const r = document.querySelector('[data-tab="' + t + '"]').getBoundingClientRect(); return r.left + r.width / 2; }));   // Mitte der Reiter (seit Version 27 fünf)
  await ziehQuer(xStart, yLeiste, xVerm, yLeiste);
  gleich(await page.evaluate(() => [document.body.dataset.v, document.querySelector('#tabs').style.getPropertyValue('--i')]), ['verm', '2'], 'Linse von Übersicht nach Vermögen gezogen');
  await ziehQuer(xVerm, yLeiste, xStart, yLeiste - 150);
  gleich(await page.evaluate(() => document.body.dataset.v), 'verm', 'Linse nach oben aus der Leiste gezogen: nichts wechselt');
  // Zwischen Monaten wischen (Entwurf „Aurora“): heute ist der 15.11.2026, der Cashflow zeigt November. Nach rechts gewischt (180 px, mehr als 60 px) kommt Oktober, nach links wieder November;
  // 40 px reichen nicht, und vom Bildschirmrand aus (x = 10, unter 24 px) passiert nichts.
  await tab('fluss');
  const monatT = () => page.evaluate(() => document.querySelector('#v-fluss .mnav b').firstChild.nodeValue);
  gleich(await monatT(), 'November 2026', 'Cashflow zeigt den laufenden Monat');
  await ziehQuer(80, 300, 260, 304); gleich(await monatT(), 'Oktober 2026', 'nach rechts gewischt: Monat davor');
  await ziehQuer(260, 300, 80, 304); gleich(await monatT(), 'November 2026', 'nach links gewischt: Monat danach');
  await ziehQuer(120, 300, 160, 300); gleich(await monatT(), 'November 2026', '40 px gewischt: nichts wechselt');
  await ziehQuer(10, 300, 200, 300); gleich(await monatT(), 'November 2026', 'vom Rand gewischt: nichts wechselt');
  gleich(await page.evaluate(() => document.querySelector('#v-fluss').style.transform), '', 'die Ansicht steht nach dem Wischen wieder an ihrem Platz');
  // Große Zahl zählt beim Wechsel des Bereichs hoch und rollt, wenn sich ihr Wert ändert (Entwurf „Aurora“): in einem zweiten Fenster mit Bewegung und denselben Daten, Bild für Bild mitgelesen.
  // Den richtigen Endwert liefert ein drittes Fenster mit denselben Daten und derselben Uhr, aber ohne Bewegung (dort steht er sofort). Beim Wechsel beginnt die Zahl bei 70 % und steigt nur; beim Blättern im Cashflow
  // beginnt sie beim alten Wert (kein Aufblitzen des neuen) und läuft nur in eine Richtung zum neuen.
  const gespeichert = await page.evaluate(() => localStorage.getItem('bilanz.v1'));
  const fenster = async bewegung => { const c = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: 'dark', reducedMotion: bewegung ? 'no-preference' : 'reduce' }), s = await c.newPage();
    s.on('pageerror', e => fehler.push('Fehler in der Seite (zweites Fenster): ' + e.message));
    await s.clock.setFixedTime(new Date('2026-11-15T10:00:00'));
    await s.addInitScript(d => { if (!localStorage.getItem('bilanz.v1')) localStorage.setItem('bilanz.v1', d); }, gespeichert);
    await s.goto(URL_); return s; };
  const p2 = await fenster(true), p3 = await fenster(false);
  const lesen = (sicht, tipp) => p2.evaluate(([sicht, tipp]) => new Promise(fertig => {
    const wert = x => +x.replace(/\./g, '').replace('−', '-'), vor = document.querySelector('#v-' + sicht + ' .big'), alt = vor ? wert(vor.firstChild.nodeValue) : null;
    document.querySelector(tipp).click();
    const t = document.querySelector('#v-' + sicht + ' .big').firstChild, texte = [], t0 = performance.now();
    const lies = () => { if (texte[texte.length - 1] !== t.nodeValue) texte.push(t.nodeValue); if (performance.now() - t0 < 900) requestAnimationFrame(lies); else fertig({ alt, texte, w: texte.map(wert), ende: texte[texte.length - 1] }); };
    requestAnimationFrame(lies); }), [sicht, tipp]);
  const soll = (sicht, tipp) => p3.evaluate(([sicht, tipp]) => { document.querySelector(tipp).click(); return document.querySelector('#v-' + sicht + ' .big').firstChild.nodeValue; }, [sicht, tipp]);
  const zV = await lesen('verm', '[data-tab="verm"]'), sV = await soll('verm', '[data-tab="verm"]'), eV = zV.w[zV.w.length - 1];
  pruef(zV.texte.length > 3 && zV.w[0] >= 0.7 * eV - 1 && zV.w[0] < 0.85 * eV &&   /* das erste gelesene Bild liegt kurz nach dem Start bei 70 % */ zV.w.every((w, i) => i === 0 || w >= zV.w[i - 1]) && zV.ende === sV && /^[\d.]+$/.test(sV), 'große Zahl zählt hoch (ab 70 %, nur steigend) und endet genau beim Wert ohne Bewegung: ' + JSON.stringify([sV, zV.texte.slice(0, 3), zV.texte.length]));
  await lesen('fluss', '[data-tab="fluss"]'); await soll('fluss', '[data-tab="fluss"]');
  const zF = await lesen('fluss', '#v-fluss [data-a="mon"][data-d="-1"]'), sF = await soll('fluss', '#v-fluss [data-a="mon"][data-d="-1"]'), eF = zF.w[zF.w.length - 1], ri = Math.sign(eF - zF.alt);
  pruef(eF !== zF.alt && zF.texte.length > 3 && zF.w[0] === zF.alt && zF.w.every((w, i) => i === 0 || (w - zF.w[i - 1]) * ri >= 0) && zF.ende === sF, 'große Zahl rollt beim Blättern vom alten zum neuen Wert und endet genau beim Wert ohne Bewegung: ' + JSON.stringify([zF.alt, zF.w.slice(0, 4), sF, zF.texte.length]));
  /* Scharfstellen (Version 12): Beim Öffnen läuft am Inhalt des Blatts eine Bewegung von blur(10px) nach scharf, dahinter wächst die Unschärfe (glasAn);
     danach steht kein Filter mehr. Ein Neuzeichnen des offenen Blatts startet nichts. Ohne Bewegung (p3) läuft nichts. */
  const blatt = s => s.evaluate(() => { document.querySelector('[data-tab="start"]').click(); document.querySelector('#kopf').click();
    const sh = document.querySelector('#dlg .sh'), l = sh.getAnimations(); return { n: l.length, von: l[0] ? l[0].effect.getKeyframes()[0].filter : '', hinten: getComputedStyle(document.querySelector('#dlg'), '::backdrop').animationName }; });
  const b2 = await blatt(p2); await p2.waitForTimeout(600);
  const danach = await p2.evaluate(() => { const s = getComputedStyle(document.querySelector('#dlg .sh')); return s.filter + ' ' + s.opacity + ' ' + document.querySelector('#dlg .sh').getAnimations().length; });
  pruef(b2.n === 1 && b2.von === 'blur(10px)' && b2.hinten === 'glasAn' && danach === 'none 1 0', 'Blatt öffnet: Inhalt wird scharf, dahinter wächst die Unschärfe, danach kein Filter: ' + JSON.stringify(b2) + ' ' + danach);
  const b3 = await blatt(p3);
  pruef(b3.n === 0 && b3.hinten === 'none', 'Blatt öffnet mit „Bewegung reduzieren“: nichts läuft: ' + JSON.stringify(b3));
  /* Version 13 im dritten Fenster (ohne Bewegung; eigene Kopie der Daten, die Summen oben bleiben):
     Kredit nach Plan anlegen: 10.000 am 1.11.2026, letzte Rate 1.12.2026, Rate 10.100 → 12 %; im Dezember 100 Zinsen und 10.000 Tilgung; bleibt nach dem Neuladen.
     Neues Konto mit dem größten Betrag steht unter den Konten zuletzt (Reihenfolge wie eingetragen, nicht nach Größe). */
  await p3.click('#dlg [data-b="zu"]');   // das Blatt aus der Prüfung davor
  await p3.click('[data-tab="kred"]'); await p3.click('#kopf'); await p3.fill('#f-name', 'Monatsplan'); await p3.click('#dlg [data-f="art"][data-v="plan"]');
  await p3.fill('#f-summe', '10.000'); await p3.fill('#f-ab', '2026-11-01'); await p3.fill('#f-bis', '2026-12-01'); await p3.fill('#f-rate', '10.100'); await p3.click('#dlg [data-b="speichern"]');
  const neuerPlan = () => p3.evaluate(() => { const k = Object.values(Bilanz.daten().kredite).find(x => x.name === 'Monatsplan'), x = Bilanz.fluss('2026-12').kred.find(y => y.name === 'Monatsplan'); return [k.art, k.ab, k.bis, k.rate, k.zins, k.lauf === undefined, x.zins, x.tilg, Bilanz.kAm(k, '2026-11-15'), Bilanz.kAm(k, '2026-12-01')]; });
  gleich(await neuerPlan(), ['plan', '2026-11-01', '2026-12-01', 1010000, 12, true, 10000, 1000000, 1000000, 0], 'neuer Plan gespeichert: Zinssatz 12 %, im Dezember 100 Zinsen und 10.000 Tilgung');
  await auf(p3); pruef((await p3.textContent('#v-kred')).includes('Monatsplan') && (await p3.textContent('#v-kred')).includes('12 % im Jahr'), 'neuer Plan im Bereich Kredite mit errechnetem Zinssatz');
  await p3.reload();
  gleich(await neuerPlan(), ['plan', '2026-11-01', '2026-12-01', 1010000, 12, true, 10000, 1000000, 1000000, 0], 'neuer Plan bleibt nach dem Neuladen');
  await p3.click('[data-tab="verm"]'); await p3.click('#kopf'); await p3.fill('#f-name', 'Zuletzt eingetragen'); await p3.click('#dlg [data-f="typ"][data-v="Konto"]'); await p3.fill('#f-v', '900.000'); await p3.click('#dlg [data-b="speichern"]');
  await p3.click('[data-tab="start"]');
  const konten = await p3.$$eval('#v-start .li.unter[data-a="wert"]', x => x.map(n => n.querySelector('.n').textContent));
  pruef(konten[konten.length - 1] === 'Zuletzt eingetragen' && konten.length > 2, 'Reihenfolge wie eingetragen: das neue, größte Konto steht zuletzt: ' + konten.join(', '));
  /* Version 15: Im Blatt eines Kredits ist „Stand vom“ mit heute vorbelegt (bis Version 14 mit dem Datum des alten Stands: Ein neuer Betrag ersetzte ihn dann).
     Auszug: 100.000 am 31.8.2026, Rate 1.000, ohne Zinsen. Am 15.11. kommt 98.000 vom Auszug dazu → zwei Stände, Restschuld heute 98.000 (vorher: ein Stand, 96.000).
     Nur die Rate geändert (1.100): kein neuer Stand. */
  await p3.click('[data-tab="kred"]'); await p3.click('#kopf'); await p3.fill('#f-name', 'Auszug'); await p3.fill('#f-v', '100.000'); await p3.fill('#f-d', '2026-08-31'); await p3.fill('#f-rate', '1.000'); await p3.click('#dlg [data-b="speichern"]');
  const auszug = () => p3.evaluate(() => { const k = Object.values(Bilanz.daten().kredite).find(x => x.name === 'Auszug'); return [k.st.map(x => [x.d, x.v]), Bilanz.kAm(k, '2026-11-15'), k.rate]; });
  await kredit('Auszug', p3);
  gleich(await p3.inputValue('#f-d'), '2026-11-15', 'Kredit: „Stand vom“ ist mit heute vorbelegt');
  await p3.fill('#f-v', '98.000'); await p3.click('#dlg [data-b="speichern"]');
  gleich(await auszug(), [[['2026-08-31', 10000000], ['2026-11-15', 9800000]], 9800000, 100000], 'Kredit: neue Restschuld wird ein neuer Stand, der alte bleibt');
  await kredit('Auszug', p3); await p3.fill('#f-rate', '1.100'); await p3.click('#dlg [data-b="speichern"]');
  gleich(await auszug(), [[['2026-08-31', 10000000], ['2026-11-15', 9800000]], 9800000, 110000], 'Kredit: nur die Rate geändert, kein neuer Stand');
  /* Eine ältere Sicherung einlesen (der Kredit „Auszug“ nur mit dem Stand vom 31.8.): Der Eintrag wird ersetzt, der Stand davor (zwei Stände) bleibt als Kopie, auch in derselben Minute. */
  const aid = await p3.evaluate(() => Object.entries(Bilanz.daten().kredite).find(x => x[1].name === 'Auszug')[0]);
  await p3.setInputFiles('#datei', { name: 'alt.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ app: 'bilanz', daten: { kredite: { [aid]: { name: 'Auszug', rate: 100000, zins: 0, st: [{ d: '2026-08-31', v: 10000000 }] } } } })) });
  await p3.waitForTimeout(200);
  gleich(await p3.evaluate(id => [Bilanz.daten().kredite[id].st.length, ...JSON.parse(localStorage.getItem('bilanz.versionen')).slice(0, 2).map(x => JSON.parse(x.d).kredite[id].st.length)], aid), [1, 1, 2], 'Einlesen: der Stand davor bleibt als Kopie');
  /* Sichern: Lehnt das Teilen-Menü ab (anderer Fehler als der Abbruch durch den Nutzer), gilt nichts als gesichert (bis Version 14: „Sicherung gespeichert“). */
  await p3.evaluate(() => { navigator.canShare = () => true; navigator.share = () => Promise.reject(new DOMException('nicht erlaubt', 'NotAllowedError')); });
  const sVor = await p3.evaluate(() => Bilanz.daten().sAm);
  await p3.click('[data-tab="start"]'); await p3.click('#kopf'); await p3.click('#dlg [data-b="seite"][data-v="sich"]'); await p3.click('#dlg [data-b="sichern"]');
  await p3.waitForTimeout(100);
  gleich(await p3.evaluate(v => [document.querySelector('#toast-t').textContent, Bilanz.daten().sAm === v, document.querySelector('#dlg').textContent.includes('seitdem geändert') || document.querySelector('#dlg').textContent.includes('Noch nie gesichert')], sVor), ['Sicherung fehlgeschlagen', true, true], 'Teilen scheitert: Meldung, nichts gilt als gesichert');
  await p3.click('#dlg [data-b="zu"]');
  /* Einnahme „Staffel“: 1.000 ab September 2026, im Januar 2027 schon auf 1.200 erhöht. Im November auf 1.050 geändert:
     gilt ab November, September und Oktober bleiben 1.000, die Erhöhung ab Januar bleibt 1.200 (bis Version 14 fiel sie weg). */
  await p3.click('[data-tab="fluss"]'); await p3.click('#kopf'); await p3.fill('#f-b', '1.000'); await p3.fill('#f-name', 'Staffel'); await p3.fill('#f-ab', '2026-09'); await p3.click('#dlg [data-b="speichern"]');
  const staffel = async (schritte, betrag) => { for (let i = 0; i < Math.abs(schritte); i++) await p3.click(`#v-fluss [data-a="mon"][data-d="${Math.sign(schritte)}"]`); await p3.click('#v-fluss [data-a="posten"]:has-text("Staffel")'); await p3.fill('#f-b', betrag); await p3.click('#dlg [data-b="speichern"]'); };
  await staffel(2, '1.200'); await staffel(-2, '1.050');
  gleich(await p3.evaluate(() => Object.values(Bilanz.daten().posten).find(x => x.name === 'Staffel').hist.map(h => [h.ab, h.b])), [['2026-09', 100000], ['2026-11', 105000], ['2027-01', 120000]], 'neuer Betrag: spätere Erhöhung bleibt');
  /* Position „Depot alt“: 50.000 am 15.10.2026. Nur „Speichern“ getippt (z. B. nach dem Umbenennen): kein neuer Stand. Denselben Betrag neu getippt: Stand von heute (bis Version 14 keiner,
     der Hinweis „Stand fehlt“ blieb). Ein Tippfehler („1,5,5“) wird gemeldet (bis Version 14 ging das Blatt zu, als wäre gespeichert). */
  await p3.click('[data-tab="verm"]'); await p3.click('#kopf'); await p3.fill('#f-name', 'Depot alt'); await p3.click('#dlg [data-f="typ"][data-v="Depot"]'); await p3.fill('#f-v', '50.000'); await p3.fill('#f-d', '2026-10-15'); await p3.click('#dlg [data-b="speichern"]');
  const depotAlt = () => p3.evaluate(() => Object.values(Bilanz.daten().werte).find(x => x.name === 'Depot alt').st.map(x => [x.d, x.v]));
  await p3.click('#v-verm [data-a="wert"]:has-text("Depot alt")'); await p3.click('#dlg [data-b="speichern"]');
  const ohneTippen = await depotAlt();
  await p3.click('#v-verm [data-a="wert"]:has-text("Depot alt")'); await p3.fill('#f-v', '50.000'); await p3.click('#dlg [data-b="speichern"]');
  gleich([ohneTippen, await depotAlt()], [[['2026-10-15', 5000000]], [['2026-10-15', 5000000], ['2026-11-15', 5000000]]], 'Position: gleicher Betrag neu getippt wird ein Stand von heute, ohne Tippen nicht');
  await p3.click('#v-verm [data-a="wert"]:has-text("Depot alt")'); await p3.fill('#f-v', '1,5,5'); await p3.click('#dlg [data-b="speichern"]');
  gleich([await p3.textContent('#dlg .err'), (await depotAlt()).length], ['Der Wert sieht nicht wie ein Betrag aus.', 2], 'Position: unlesbarer Betrag wird gemeldet');
  await p3.click('#dlg [data-b="zu"]');
  /* Speicher voll: Die Meldung „Speichern fehlgeschlagen“ bleibt stehen (bis Version 14 überdeckte sie „Gespeichert“). */
  await p3.evaluate(() => { Bilanz.daten().e.erinn = 'sofort'; Storage.prototype.setItem = () => { throw new DOMException('voll', 'QuotaExceededError'); }; });
  await p3.click('[data-tab="verm"]'); await p3.click('#kopf'); await p3.fill('#f-name', 'Passt nicht mehr'); await p3.fill('#f-v', '1'); await p3.click('#dlg [data-b="speichern"]');
  await p3.waitForTimeout(100);
  gleich(await p3.textContent('#toast-t'), 'Speichern fehlgeschlagen', 'Speicher voll: Fehler wird gemeldet');
  /* Version 18: im Blatt „Alle 3 Monate“ mit den Monaten wählen; „Endfällig“ ohne Monat der Rückzahlung wird gemeldet, mit Monat gespeichert */
  const p4 = await fenster(false), c4 = (f, v) => p4.click(`#dlg [data-f="${f}"][data-v="${v}"]`);
  await p4.click('[data-tab="kred"]'); await p4.click('#kopf');
  await p4.fill('#f-name', 'Quartal'); await p4.fill('#f-v', '100000'); await c4('rh', '3'); await c4('q', '0'); await p4.fill('#f-rate', '3000'); await p4.fill('#f-zins', '4'); await p4.click('#dlg [data-b="speichern"]');
  await p4.click('[data-tab="kred"] '); await p4.click('#kopf');
  await p4.fill('#f-name', 'Endfällig'); await p4.fill('#f-v', '50000'); await c4('endf', '1'); await p4.fill('#f-zins', '3'); await p4.click('#dlg [data-b="speichern"]');
  const err4 = await p4.textContent('#dlg .err');
  await p4.fill('#f-ende', '2027-06'); await p4.click('#dlg [data-b="speichern"]');
  gleich([err4, await p4.evaluate(() => Object.values(Bilanz.daten().kredite).filter(k => ['Quartal', 'Endfällig'].includes(k.name)).map(k => [k.name, k.rate, k.rh || 1, k.q ?? null, k.endf || 0, k.ende || null]))],
    ['Bitte den Monat der Rückzahlung eintragen.', [['Quartal', 300000, 3, 0, 0, null], ['Endfällig', 0, 1, null, 1, '2027-06']]], 'Blatt: Rate alle 3 Monate und endfällig');
  await auf(p4); const kv4 = await p4.textContent('#v-kred');
  pruef(kv4.includes('Rate alle 3 Monate') && kv4.includes('nächste im Januar: 1.000 € Zinsen · 2.000 € Tilgung') && kv4.includes('Zinsen im Monat') && kv4.includes('Rückzahlung 50.000 € · noch 875 € Zinsen bis dahin'), 'Kredite: Rate alle 3 Monate und endfällig: ' + kv4);
  /* Version 19, feste Tilgung (Rate rechnet die App): Restschuld 100.000 heute, alle 3 Monate (Mär · Jun · Sep · Dez), Tilgung 2.000, 4 %.
     Dezember: Zinsen 100.000 × 4 % ÷ 4 = 1.000, Rate 3.000; März 2027: 98.000 × 1 % = 980, Rate 2.980.
     Schuldenfrei nach 100.000 ÷ 2.000 = 50 Zahlungen: Dez 2026 + 49 Quartale = März 2039 (148 Monate ab Nov 2026);
     Zinsen 1 % × (50 × 100.000 − 2.000 × (0 + 1 + … + 49)) = 1 % × (5.000.000 − 2.450.000) = 25.500 */
  await p4.click('#kopf'); await p4.fill('#f-name', 'Feste Tilgung'); await p4.fill('#f-v', '100000'); await c4('endf', 't'); await c4('rh', '3');
  pruef((await p4.textContent('#dlg')).includes('Tilgung alle 3 Monate'), 'Blatt: Feld heißt Tilgung');
  await p4.click('#dlg [data-b="speichern"]');
  const err5 = await p4.textContent('#dlg .err');
  await p4.fill('#f-rate', '2.000'); await p4.fill('#f-zins', '4'); await p4.click('#dlg [data-b="speichern"]');
  gleich([err5, await p4.evaluate(() => { const k = Object.values(Bilanz.daten().kredite).find(x => x.name === 'Feste Tilgung'), m = x => { const y = Bilanz.fluss(x).kred.find(z => z.name === 'Feste Tilgung'); return y && [y.zins, y.tilg, y.rate]; }; return [k.tf, k.rate, m('2026-11'), m('2026-12'), m('2027-03'), Bilanz.kPlan(k), Bilanz.kAm(k, '2027-04-01', true)]; })],
    ['Bitte die Tilgung eintragen.', [200000, 0, undefined, [100000, 200000, 300000], [98000, 200000, 298000], { n: 148, z: 2550000, ende: '2039-03' }, 9600000]], 'feste Tilgung: Rate aus Zinsen und Tilgung, sinkt');
  await auf(p4); const kv5 = await p4.textContent('#v-kred');
  pruef(kv5.includes('feste Tilgung · nächste im Dezember: 1.000 € Zinsen · 2.000 € Tilgung3.000,00 €') && kv5.includes('März 2039'), 'Kredite: feste Tilgung mit nächster Rate: ' + kv5);
  await kredit('Feste Tilgung', p4);
  gleich([await p4.getAttribute('#dlg [data-f="endf"][data-v="t"]', 'aria-pressed'), await p4.inputValue('#f-rate')], ['true', '2.000'], 'Blatt: feste Tilgung wieder da');
  await p4.context().close();
  /* ---------- Version 22: Befunde der Prüfung vom 3.12.2026 ---------- */
  const mit = async (daten, bewegung = false) => { const s = await fenster(bewegung); await s.evaluate(d => { localStorage.clear(); localStorage.setItem('bilanz.v1', JSON.stringify(d)); }, daten); await s.reload(); return s; };
  const K = (p, f, ...a) => p.evaluate(([f, a]) => { const k = Bilanz.daten().kredite; return new Function('k', 'Bilanz', 'a', 'return ' + f)(k, Bilanz, a); }, [f, a]);
  /* Doppeltipp auf „Speichern“, solange das Blatt zugeht (0,15 s, nur mit Bewegung): bleibt ein Eintrag */
  const p5 = await mit({}, true);
  await p5.click('[data-tab="fluss"]'); await p5.click('#kopf'); await p5.fill('#f-b', '1000'); await p5.dblclick('#dlg [data-b="speichern"]'); await p5.waitForTimeout(300);
  await p5.click('[data-tab="kred"]'); await p5.click('#kopf'); await p5.fill('#f-name', 'K'); await p5.fill('#f-v', '1000'); await p5.fill('#f-rate', '100'); await p5.press('#f-rate', 'Enter'); await p5.keyboard.press('Enter'); await p5.waitForTimeout(300);
  gleich(await p5.evaluate(() => [Object.keys(Bilanz.daten().posten).length, Object.keys(Bilanz.daten().kredite).length]), [1, 1], 'Doppeltipp auf Speichern: ein Eintrag');
  await p5.context().close();
  /* Kennungen aus einer eingelesenen Sicherung kommen nie ungeschützt in die Seite; die Zeile klappt trotzdem auf */
  const p6 = await mit({ kredite: { 'x" onclick="window.X1=1': { name: 'K', rate: 100, zins: 0, st: [{ d: '2026-10-31', v: 1000 }] } }, verb: { 'y"><img src=x onerror="window.X2=1">': { name: 'V', b: 100, d: '2026-12-01' } } });
  await p6.click('[data-tab="kred"]'); await p6.click('#v-kred [data-fold^="k-"]'); await p6.click('#v-kred [data-fold^="v-"]'); await p6.waitForTimeout(100);
  gleich(await p6.evaluate(() => [window.X1 ?? null, window.X2 ?? null, document.querySelectorAll('#v-kred img').length, document.querySelectorAll('#v-kred [data-fold][aria-expanded="true"]').length]), [null, null, 0, 2], 'Kennung aus der Sicherung bleibt Text');
  await p6.context().close();
  /* Meldung bei offenem Blatt: steht im Blatt und lässt sich tippen. Konto mit zwei Ständen, den neuesten löschen, „Rückgängig“ bringt ihn zurück (auch im Verlauf des Blatts) */
  const p7 = await mit({ werte: { a: { name: 'Konto', typ: 'Konto', st: [{ d: '2026-09-30', v: 100000 }, { d: '2026-10-31', v: 200000 }] } } });
  await p7.click('[data-tab="verm"]'); await p7.click('#v-verm [data-a="wert"]'); await p7.click('#dlg [data-b="stweg"]');
  const oben = () => p7.evaluate(() => { const b = document.querySelector('#toast-b'), q = b.getBoundingClientRect(), el = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2); return el && el.id; });
  gleich([await p7.textContent('#toast-t'), await oben(), await p7.evaluate(() => Bilanz.daten().werte.a.st.length)], ['Stand gelöscht', 'toast-b', 1], 'Meldung steht im offenen Blatt');
  await p7.click('#toast-b');
  gleich([await p7.evaluate(() => Bilanz.daten().werte.a.st.length), await p7.$$eval('#dlg .verlauf .li', x => x.length), await p7.inputValue('#f-v')], [2, 2, '2.000'], 'Rückgängig aus dem Blatt: Stand wieder da');
  await p7.click('#dlg [data-b="zu"]');
  pruef(await p7.waitForFunction(() => document.querySelector('#toast').parentNode === document.body, null, { timeout: 2000 }).then(() => true, () => false), 'Meldung nach dem Schließen wieder auf der Seite');
  /* Wiederherstellen einer Kopie behält den Zeitpunkt der letzten Sicherung (bis Version 21: „Noch keine Sicherung“) */
  await p7.evaluate(() => { Bilanz.daten().sAm = 1000; });
  await p7.click('[data-tab="verm"]'); await p7.click('#v-verm [data-a="wert"]'); await p7.fill('#f-v', '3000'); await p7.click('#dlg [data-b="speichern"]');
  p7.once('dialog', d => d.accept());
  await p7.click('[data-tab="start"]'); await p7.click('#kopf'); await p7.click('#dlg [data-b="seite"][data-v="sich"]'); await p7.click('#dlg [data-fold="ver"]'); await p7.click('#dlg [data-b="zurueck-zu"]');
  gleich(await p7.evaluate(() => Bilanz.daten().sAm), 1000, 'Wiederherstellen behält den Zeitpunkt der Sicherung');
  /* Speicher voll: Die Daten gehen vor, die älteren Kopien weichen. Hier passt nichts mehr, solange mehr als drei Kopien liegen. */
  await p7.evaluate(() => { localStorage.setItem('bilanz.versionen', JSON.stringify([1, 2, 3, 4, 5].map(t => ({ t, d: '{}' })))); const setz = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) { if (k === 'bilanz.v1' && JSON.parse(this.getItem('bilanz.versionen') || '[]').length > 3) throw new DOMException('voll', 'QuotaExceededError'); return setz.call(this, k, v); }; });
  await p7.click('[data-tab="verm"]'); await p7.click('#v-verm [data-a="wert"]'); await p7.fill('#f-v', '4000'); await p7.click('#dlg [data-b="speichern"]'); await p7.waitForTimeout(100);
  gleich(await p7.evaluate(() => [JSON.parse(localStorage.getItem('bilanz.v1')).werte.a.st.pop().v, JSON.parse(localStorage.getItem('bilanz.versionen')).length <= 3, document.querySelector('#toast-t').textContent]), [400000, true, 'Gespeichert'], 'Speicher voll: Daten gespeichert, alte Kopien weichen');
  await p7.context().close();
  /* Kredit-Blatt: nur der Name geändert → kein neuer Stand; eine unlesbare Rate wird gemeldet (bis Version 21 still 0) */
  const p9 = await mit({ kredite: { k: { name: 'Darlehen', rate: 50000, zins: 0, st: [{ d: '2026-01-01', v: 10000000 }] } } });
  const blatt9 = async () => { await p9.click('[data-tab="kred"]'); await auf(p9); await p9.click('#v-kred [data-a="kredit"]'); };
  await blatt9(); await p9.fill('#f-name', 'Darlehen neu'); await p9.fill('#f-rate', '5oo'); await p9.click('#dlg [data-b="speichern"]');
  const err9 = await p9.textContent('#dlg .err');
  await p9.fill('#f-rate', '600'); await p9.click('#dlg [data-b="speichern"]');
  gleich([err9, await K(p9, '[k.k.name, k.k.rate, k.k.st.length]')], ['Die Rate sieht nicht wie ein Betrag aus.', ['Darlehen neu', 60000, 1]], 'Kredit: unlesbare Rate wird gemeldet');
  /* Datum in der Zukunft wird abgelehnt (Tippfehler im Jahr); ein alter Stand in der Zukunft weicht dem nächsten Stand, auch ohne neu getippten Betrag */
  await blatt9(); await p9.fill('#f-d', '2027-11-15'); await p9.click('#dlg [data-b="speichern"]');
  const errK = await p9.textContent('#dlg .err'); await p9.click('#dlg [data-b="zu"]');
  await p9.click('[data-tab="verm"]'); await p9.click('#kopf'); await p9.fill('#f-name', 'Konto'); await p9.fill('#f-v', '5000'); await p9.fill('#f-d', '2027-11-15'); await p9.click('#dlg [data-b="speichern"]');
  const errW = await p9.textContent('#dlg .err'); await p9.click('#dlg [data-b="zu"]');
  await p9.evaluate(() => { const d = JSON.parse(localStorage.getItem('bilanz.v1')); d.kredite.z = { name: 'Zukunft', rate: 0, zins: 0, st: [{ d: '2027-11-15', v: 700000 }] }; localStorage.setItem('bilanz.v1', JSON.stringify(d)); });
  await p9.reload(); await p9.click('[data-tab="kred"]'); await auf(p9); await p9.click('#v-kred .card:has([data-fold="k-z"]) [data-a="kredit"]'); await p9.click('#dlg [data-b="speichern"]');
  gleich([errK, errW, await K(p9, 'k.z.st'), await K(p9, "Bilanz.kAm(k.z, '2026-11-15')")], ['Das Datum liegt in der Zukunft.', 'Das Datum liegt in der Zukunft.', [{ d: '2026-11-15', v: 700000 }], 700000], 'Datum in der Zukunft: abgelehnt, alter Stand ersetzt');
  await p9.context().close();
  /* Endfällig, 10.000 zu 6 %. „A“: Stand 3.11., Rückzahlung in diesem Monat (November) → noch nicht überfällig, „schuldenfrei“ diesen Monat.
     „B“: Rückzahlung war im August, der Stand vom 10.9. sagt noch 10.000 → kein „schuldenfrei“ (bis Version 21 „in 0 M“), Hinweis auf der Übersicht und im Kredit. */
  const p10 = await mit({ kredite: { a: { name: 'A', rate: 0, zins: 6, endf: 1, ende: '2026-11', st: [{ d: '2026-11-03', v: 1000000 }] }, b: { name: 'B', rate: 0, zins: 6, endf: 1, ende: '2026-08', st: [{ d: '2026-06-30', v: 1000000 }, { d: '2026-09-10', v: 1000000 }] } } });
  gleich([await K(p10, 'Bilanz.kPlan(k.a)'), await K(p10, 'Bilanz.kPlan(k.b)')], [{ n: 0, z: 0, ende: '2026-11' }, null], 'endfällig: überfällig ohne „schuldenfrei“');
  const start10 = await p10.textContent('#v-start'); await p10.click('[data-tab="kred"]'); await auf(p10); const kv10 = await p10.textContent('#v-kred');
  pruef(start10.includes('Rückzahlung B war im August 2026 fällig') && !start10.includes('Rückzahlung A') && !start10.includes('Schuldenfrei') && kv10.split('Rückzahlung überfällig').length === 2, 'endfällig überfällig: Hinweise');
  await p10.context().close();
  /* „Restschuld schätzen“ aus: 10.000 am 31.1.2026, Rate 500, 0 % → 20 Raten, Februar 2026 bis September 2027; „schuldenfrei“ ist der Monat der letzten Rate im Cashflow
     (10 Monate ab November 2026; bis Version 21 Juni 2028). Gezeigt wird der Stand der Bank, also nicht „geschätzt“. */
  const p11 = await mit({ kredite: { k: { name: 'D', rate: 50000, zins: 0, st: [{ d: '2026-01-31', v: 1000000 }] } }, e: { schaetzen: 0 } });
  await p11.click('[data-tab="kred"]'); await auf(p11); const kv11 = await p11.textContent('#v-kred');
  gleich([await K(p11, 'Bilanz.kPlan(k.k)'), await K(p11, "[Bilanz.kMonat(k.k, '2027-09'), Bilanz.kMonat(k.k, '2027-10')].map(x => x && x.rate)"), kv11.includes('geschätzt'), kv11.includes('Stand 31.1.')], [{ n: 10, z: 0, ende: '2027-09' }, [50000, null], false, true], 'Schätzen aus: schuldenfrei wie die letzte Rate, Zeile nennt den Stand');
  await p11.context().close();
  await p2.context().close(); await p3.context().close();
  await browser.close();
  console.log(fehler.length ? fehler.join('\n') + '\n' + fehler.length + ' Fehler, ' + ok + ' stimmen' : 'Alle ' + ok + ' Prüfungen stimmen');
  process.exit(fehler.length ? 1 : 0);
})();
