// Prüfungen für Bilanz. (Playwright mit Chromium, Uhr fest auf So, 15.11.2026). Aufruf: node tests/test.js
// Rechenwege stehen an den Prüfungen. Gehört nicht zur App.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs'), os = require('os');
const URL_ = 'file://' + path.join(__dirname, '..', 'index.html');
let ok = 0; const fehler = [];
const pruef = (wahr, was) => { if (wahr) ok++; else fehler.push(was); };
const gleich = (ist, soll, was) => pruef(JSON.stringify(ist) === JSON.stringify(soll), was + ': ist ' + JSON.stringify(ist) + ', soll ' + JSON.stringify(soll));

(async () => {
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
  const st = await text('#v-start');
  pruef(st.includes('525.000€'), 'Nettovermögen');
  pruef(st.includes('+5.000 € seit Ende Oktober'), 'Vergleich mit Oktober');
  pruef(st.includes('Eigenkapital 64 % · +5.000 €'), 'Eigenkapitalquote 525/825 = 63,6 %');
  pruef(st.includes('Kredite 200.000 € · Eigenkapital 100.000 €'), 'Immobilien mit Eigenkapital');
  pruef(st.includes('Kredite 100.000 € · Eigenkapital 300.000 €'), 'Praxis mit Eigenkapital');
  pruef(st.includes('Depots & ETF') && st.includes('13 % des Vermögens'), 'Depots: 105/825 = 12,7 %');
  pruef(st.includes('+7.700 €'), 'Cashflow auf der Übersicht');
  pruef(st.includes('Jan 2050'), 'Schuldenfrei: Wohnung ln 2 / ln(1,0025) = 277,6 → 278 Monate');
  gleich((await ev(() => Bilanz.kPlan(Object.values(Bilanz.daten().kredite).find(k => k.rate === 100000)))).n, 278, 'Monate Wohnung');
  pruef(!st.includes('Weitere Kredite'), 'alle Kredite zugeordnet');

  // Vermögen: Eigenkapital an der Position, Veränderung beim ETF
  await tab('verm');
  const vm = await text('#v-verm');
  pruef(vm.includes('Eigenkapital 100.000 €') && vm.includes('+5.000 €'), 'Vermögen');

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
  await page.click('#dlg [data-k="theme"][data-v="system"]'); await zu();
  await seite('ber'); await page.click('#dlg [data-b="bereich"][data-v="kred"]'); await zu();
  gleich(await ev(() => [document.querySelector('[data-tab="kred"]').hidden, getComputedStyle(document.querySelector('#tabs')).getPropertyValue('--n').trim()]), [true, '3'], 'Bereich Kredite aus');
  await page.goto(URL_ + '#kred'); gleich(await ev(() => location.hash), '#start', 'ausgeschalteter Bereich öffnet nicht');
  await seite('ber'); await page.click('#dlg [data-b="bereich"][data-v="kred"]'); await zu();
  // Restschuld nicht schätzen: im Januar 2027 bleibt der Stand der Bank (200.000) stehen; geschätzt: 2 volle Monate (31.10. → 15.1.) = 198.997,50
  // 200.000 + 500 − 1.000 = 199.500; 199.500 + 498,75 − 1.000 = 198.998,75
  const kW = () => ev(() => Bilanz.kAm(Object.values(Bilanz.daten().kredite).find(k => k.rate === 100000), '2027-01-15'));
  gleich(await kW(), 19899875, 'Restschuld geschätzt');
  await seite('kred'); await page.click('#dlg [data-k="schaetzen"]'); await page.click('#dlg [data-k="ksort"][data-v="name"]'); await zu();
  gleich(await kW(), 20000000, 'Restschuld wie von der Bank');
  await tab('kred');
  gleich(await page.$$eval('#v-kred .card > .li[data-a="kredit"]:first-child .n', x => x.map(n => n.textContent)), ['Darlehen Wohnung', 'Praxiskredit'], 'nach Namen sortiert');
  // Einstellungen bleiben nach Neuladen
  await page.reload();
  gleich(await ev(() => [Bilanz.daten().e.schaetzen, Bilanz.daten().e.ksort]), [0, 'name'], 'Einstellungen gespeichert');
  // Kopien auf dem Gerät: Position löschen, alten Stand wiederherstellen
  gleich(await ev(() => JSON.parse(localStorage.getItem('bilanz.versionen')).length >= 1), true, 'Kopien vorhanden');
  await tab('verm');
  // die Uhr steht im Test: die letzte Kopie künstlich älter als 10 Minuten machen, sonst landet das Löschen in derselben Kopie
  await ev(() => { const v = JSON.parse(localStorage.getItem('bilanz.versionen')); v[0].t -= 7e5; localStorage.setItem('bilanz.versionen', JSON.stringify(v)); });
  await page.click('#v-verm [data-a="wert"]:has-text("Girokonto")'); await page.click('#dlg [data-b="loeschen"]');
  gleich(await ev(() => Object.keys(Bilanz.daten().werte).length), 3, 'Girokonto gelöscht');
  await page.click('[data-tab="start"]'); await seite('sich');
  await page.click('#dlg [data-fold="ver"]');
  page.once('dialog', d => d.accept());
  await page.click('#dlg [data-b="zurueck-zu"][data-i="1"]');
  gleich(await ev(() => Object.keys(Bilanz.daten().werte).length), 4, 'Stand wiederhergestellt');
  gleich(await ev(() => Bilanz.daten().e.ksort), 'name', 'Einstellungen bleiben beim Wiederherstellen');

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
  await tab('verm');
  const vr = await text('#v-verm');
  pruef(vr.includes('5,2 %') && vr.includes('6,6 % aufs Eigenkapital') && vr.includes('nach Kosten und Zinsen 6.583 €'), 'Rendite im Vermögen');

  // Zinsbindung bis Januar 2028: in 14 Monaten; Restschuld am 31.1.2028 nach 15 Monaten ab 31.10.2026 = 192.367,31
  await tab('kred');
  await page.click('#v-kred [data-a="kredit"]:has-text("Darlehen Wohnung")');
  await page.fill('#f-bind', '2028-01'); await speichern();
  const kb = await text('#v-kred');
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
  for (const k of ['sich', 'darst', 'ber', 'start', 'fluss', 'kred']) {
    await tab('start'); await page.click('#kopf'); await page.click(`#dlg [data-b="seite"][data-v="${k}"]`);
    gleich(await ev(() => { const d = document.querySelector('#dlg'); return d.scrollWidth <= d.clientWidth; }), true, '320 px Einstellungen ' + k);
    await page.click('#dlg [data-b="zu"]');
  }
  await browser.close();
  console.log(fehler.length ? fehler.join('\n') + '\n' + fehler.length + ' Fehler, ' + ok + ' stimmen' : 'Alle ' + ok + ' Prüfungen stimmen');
  process.exit(fehler.length ? 1 : 0);
})();
