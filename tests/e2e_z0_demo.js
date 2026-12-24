/* E2E-Test einer gebauten Lernapp mit Playwright (T13.3–T13.5), hier für die Demo-App z0_demo.
   Aufruf:  node tests/e2e_z0_demo.js [--shots] [--webkit]
   Umgebung: PW_PATH = Pfad zum playwright-Modul (sonst "playwright"), CHROME_PATH = Chromium (optional),
             WEBKIT_PATH = WebKit-Startskript pw_run.sh (optional, für --webkit).
   Geprüft wird: file://-Aufruf, keine Netzwerkanfragen, Rundenablauf mit richtigen und falschen Antworten, Rückmeldestufen,
   Speichern/Neuladen, Lehrkraftbereich, Export/Import, URL-Parameter, Einbettung (postMessage), Werkzeugmodus, SCORM,
   Speicher-Fallback, Vorlesen, Tastatur, Layout in vier Bildschirmformaten (Bildschirmfotos in tests/screenshots/). */
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { ROOT, ok, eq, section, newContext, newPage, openTeacher, closeTeacher, tab, addChild, shotAll, main } = require('./e2e_lib.js');

const FILE = path.join(ROOT, 'dist', 'z0_demo.html');
const URL0 = 'file://' + FILE;
let TMP = '';

/* ---------- Bedien-Helfer ---------- */
const task = page => page.evaluate(() => { const t = LA.shell.task; return { key: t.key, solution: t.solution, rep: !!t.rep, prompt: t.prompt, word: t.data.wort }; });
async function type(page, n) { for (const d of String(n)) await page.locator('.np-key', { hasText: new RegExp('^' + d + '$') }).click(); await page.locator('.np-ok').click(); }
const wrongFor = s => (s === 55 ? 54 : 55);     // sicher falsch und ohne besonderen Fehlertyp-Bezug
async function solve(page) { const t = await task(page); await type(page, t.solution); await page.locator('.np-ok').click(); return t; }
async function failTask(page) {                    // dreimal falsch → Lösung mit Weg → „Verstanden“
  const t = await task(page);
  for (let i = 0; i < 3; i++) await type(page, wrongFor(t.solution));
  await page.locator('.np-ok').click();
  return t;
}
async function playRound(page, plan) {              // plan(i) → 'ok' | 'fail'; spielt bis zum Ergebnisbildschirm
  let i = 0;
  while (await page.locator('.round').count()) {
    if (await page.locator('.bubble-actions .btn').count() && !(await page.evaluate(() => !!LA.shell.round.task))) { await page.locator('.bubble-actions .btn').last().click(); continue; }
    const t = await task(page);
    if (!t.rep && plan && plan(i) === 'fail') await failTask(page); else await solve(page);
    if (!t.rep) i++;
  }
}
const stored = (page, suffix) => page.evaluate(s => JSON.parse(localStorage.getItem('ggs-lernapps:v1:z0:' + s)), suffix);

/* ---------- Testablauf ---------- */
async function run(browser, name, tmp) {
  TMP = tmp;
  const full = name === 'Chromium';
  let ctx = await newContext(browser);
  let page = await newPage(ctx);

  section('Start per file://, Schrift, Profilwahl');
  await page.goto(URL0);
  ok(await page.locator('.profile-tile').count() === 1, 'Profilwahl zeigt zu Beginn nur „Gast“');
  ok(await page.evaluate(() => document.fonts.ready.then(() => document.fonts.check('20px "Lernapps Schrift"'))), 'Schrift (Andika-Teilmenge) ist eingebettet und geladen');
  eq(await page.evaluate(() => getComputedStyle(document.body).fontFamily.split(',')[0].replace(/"/g, '')), 'Lernapps Schrift', 'Grundschrift');
  ok(parseFloat(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize)) >= 20, 'Grundgröße ≥ 20 px');
  if (full) await shotAll(page, 'profilwahl_leer');

  section('Lehrkraftbereich: Zugang, Kinder anlegen');
  await page.locator('.gear').click();
  ok(await page.locator('.toast:visible').count() === 1 && !(await page.locator('.gate-input').count()), 'kurzes Tippen auf das Zahnrad öffnet nichts, zeigt nur den Hinweis');
  const box = await page.locator('.gear').boundingBox();
  await page.mouse.move(box.x + 20, box.y + 20); await page.mouse.down(); await page.waitForSelector('.gate-input', { timeout: 6000 }); await page.mouse.up();
  await page.locator('.gate-input').fill('1'); await page.locator('.dialog .btn-primary').click();
  ok(!(await page.locator('.t-panel').count()), 'falsche Antwort auf die Rechenaufgabe öffnet den Bereich nicht');
  await openTeacher(page);
  await addChild(page, 'Mia', 'F'); await addChild(page, 'Ben', 'Fuchs'); await addChild(page, 'Lina', 'S');
  eq(await page.locator('.t-table tbody tr:not(.t-guest)').count(), 3, 'drei Kinder angelegt');
  if (full) await shotAll(page, 'lehrkraft_kinder');
  await closeTeacher(page);
  eq(await page.locator('.profile-tile span').allTextContents(), ['Mia', 'Ben', 'Lina', 'Gast'], 'Profilkacheln');
  if (full) await shotAll(page, 'profilwahl');

  section('F-Profil: gelöstes Beispiel, Runde mit 5 Aufgaben, Rückmeldestufen');
  await page.locator('.profile-tile', { hasText: 'Mia' }).click();
  eq(await page.evaluate(() => document.body.dataset.lp), 'F', 'Profilfarbe F (lila)');
  eq(await page.evaluate(() => getComputedStyle(document.querySelector('.top')).backgroundColor), 'rgb(122, 94, 168)', 'Kopfzeile lila');
  if (full) await shotAll(page, 'start_F');
  await page.locator('.btn-go').click();
  ok(await page.locator('.stage.is-example').count() === 1, 'F-Profil beginnt mit einem gelösten Beispiel');
  if (full) await shotAll(page, 'beispiel_F');
  await page.locator('.bubble-actions .btn').click();
  eq(await page.locator('.progress .dot').count(), 5, 'F-Runde hat 5 Aufgaben');
  if (full) await shotAll(page, 'aufgabe');

  // Aufgabe 1: sofort richtig → grün
  let t = await task(page);
  await type(page, t.solution);
  ok(await page.locator('.np-display.fb-ok').count() === 1, 'richtig: Eingabe grün');
  eq(await page.locator('.bubble').getAttribute('data-kind'), 'ok', 'richtig: Sprechblase grün');
  eq(await page.locator('.mascot').getAttribute('data-state'), 'ok', 'richtig: Maskottchen nickt');
  ok((await page.locator('.bubble-text').textContent()).startsWith('Richtig.'), 'richtig: sachbezogenes Lob');
  eq(await page.locator('.np-ok').textContent(), 'Weiter', 'Taste heißt jetzt „Weiter“');
  if (full) await shotAll(page, 'rueckmeldung_richtig');
  await page.locator('.np-ok').click();

  // Aufgabe 2: falsch → orange, falsch → Hilfe 1, falsch → Hilfe 2 (Lösung mit Weg)
  t = await task(page);
  const t2 = t;
  await type(page, wrongFor(t.solution));
  eq(await page.locator('.bubble-text').textContent(), 'Schau noch einmal genau hin.', '1. Fehler: Text');
  eq(await page.locator('.bubble').getAttribute('data-kind'), 'again', '1. Fehler: orange Sprechblase');
  ok(await page.locator('.np-display.fb-again').count() === 1, '1. Fehler: orange Umrandung');
  eq(await page.evaluate(() => getComputedStyle(document.querySelector('.np-display')).borderTopColor), 'rgb(217, 130, 43)', '1. Fehler: Farbe ist Orange, nicht Rot');
  eq(await page.locator('.mascot').getAttribute('data-state'), 'think', '1. Fehler: Maskottchen nachdenklich');
  ok(!(await page.locator('.stage.has-hint').count()), '1. Fehler: noch keine Hilfe');
  if (full) await shotAll(page, 'rueckmeldung_nochmal');
  await type(page, wrongFor(t.solution));
  ok(await page.locator('.stage.has-hint').count() === 1 && !(await page.locator('.stage.has-solution').count()), '2. Fehler: Hilfestufe 1');
  eq(await page.locator('.bubble').getAttribute('data-kind'), 'hint', '2. Fehler: Hilfe-Sprechblase');
  eq(await page.locator('.mascot').getAttribute('data-state'), 'point', '2. Fehler: Maskottchen zeigt');
  ok(await page.locator('.helpzone > *, .word .part').count() > 0, '2. Fehler: Hilfe am Material sichtbar');
  if (full) await shotAll(page, 'hilfe1');
  await type(page, wrongFor(t.solution));
  ok(await page.locator('.stage.has-solution').count() === 1, '3. Fehler: Hilfestufe 2 (Lösung mit Weg)');
  eq(await page.locator('.np-display').textContent(), String(t.solution), '3. Fehler: Lösung wird gezeigt');
  eq(await page.locator('.np-ok').textContent(), 'Verstanden', '3. Fehler: Kind bestätigt mit „Verstanden“');
  ok(await page.locator('.np-key:not(.np-ok):not(:disabled)').count() === 0, 'Ziffern sind gesperrt, bis „Verstanden“ getippt ist');
  if (full) await shotAll(page, 'hilfe2_loesung');
  await page.locator('.np-ok').click();

  // Aufgabe 3: einmal falsch, dann richtig (ohne Hilfe) · Aufgabe 4: Hilfe-Knopf · Aufgabe 5: richtig
  t = await task(page);
  await type(page, wrongFor(t.solution));
  await page.locator('.np-key', { hasText: /^1$/ }).click();
  eq(await page.locator('.np-display').textContent(), '1', 'nach einem Fehler beginnt die neue Eingabe von vorn');
  await page.locator('.np-del').click();
  await type(page, t.solution); await page.locator('.np-ok').click();
  await page.locator('.top .help').click();
  ok(await page.locator('.stage.has-hint').count() === 1, 'Hilfe-Knopf zeigt Hilfestufe 1');
  await solve(page);
  await solve(page);
  // Wiederholungen: Aufgabe 2 und 4 (mit Hilfe) kommen in veränderter Form erneut
  t = await task(page);
  ok(t.rep && t.key !== t2.key, 'Aufgabe mit Hilfe kommt am Rundenende in veränderter Form erneut');
  eq(await page.locator('.progress .dot').count(), 7, 'Fortschritt zeigt 5 + 2 Wiederholungen');
  await solve(page); await solve(page);
  await page.waitForSelector('.result');
  eq(await page.locator('.star.is-on').count(), 1, 'Sterne: 3 von 5 ohne Hilfe → 1 Stern');
  eq(await page.locator('.result-count').textContent(), '3 von 5 Aufgaben ohne Hilfe richtig.', 'Ergebniszeile');
  eq(await page.locator('.result-actions .btn').allTextContents(), ['Noch eine Runde', 'Andere Übung'], 'Knöpfe am Rundenende');
  if (full) await shotAll(page, 'ergebnis_F');
  eq(await page.evaluate(() => getComputedStyle(document.querySelector('.np-display') || document.body).color !== 'rgb(255, 0, 0)'), true, 'kein Rot');

  section('Speichern und Wiederherstellen nach Neuladen');
  const miaId = await page.evaluate(() => LA.shell.session.profile.id);
  let pd = await stored(page, miaId);
  eq([pd.v, pd.log.length, pd.rounds, pd.stars, pd.cur.tippen], [1, 7, 1, 1, 1], 'Arbeitsstand gespeichert (Version, 7 Protokollsätze, Runde, Stern, Stufe)');
  const e2 = pd.log[1];
  eq([e2.app, e2.mode, e2.level, e2.ok, e2.tries, e2.hint, e2.err.length, e2.c, typeof e2.ms, typeof e2.t], ['z0', 'tippen', 1, false, 3, 2, 3, 'zahlwort', 'number', 'number'], 'Protokollsatz nach T5.3');
  eq([pd.log[2].ok, pd.log[2].tries, pd.log[2].hint], [true, 2, 0], 'einmal „nochmal schauen“ zählt als ohne Hilfe richtig');
  eq([pd.log[3].hint, pd.log[5].rep, pd.log[6].rep], [1, 1, 1], 'Hilfe-Knopf und Wiederholungen protokolliert');
  await page.reload();
  eq(await page.locator('.profile-tile span').allTextContents(), ['Mia', 'Ben', 'Lina', 'Gast'], 'Profile nach Neuladen vorhanden');
  ok(await page.locator('.profile-tile.is-last', { hasText: 'Mia' }).count() === 1, 'zuletzt genutztes Profil ist markiert');
  await page.locator('.profile-tile', { hasText: 'Mia' }).click();
  ok((await page.locator('.chip').textContent()).includes('1'), 'Sterne nach Neuladen sichtbar');

  section('Standard-Profil: 8 Aufgaben, Stufenaufstieg nach 8 von 10');
  await page.locator('.top-btn[aria-label="Zurück"]').click();
  await page.locator('.profile-tile', { hasText: 'Lina' }).click();
  eq(await page.evaluate(() => getComputedStyle(document.querySelector('.top')).backgroundColor), 'rgb(93, 97, 101)', 'Kopfzeile grau');
  await page.locator('.btn-go').click();
  ok(!(await page.locator('.stage.is-example').count()), 'Standard-Profil: kein gelöstes Beispiel');
  eq(await page.locator('.progress .dot').count(), 8, 'Standard-Runde hat 8 Aufgaben');
  await playRound(page);
  eq(await page.locator('.star.is-on').count(), 3, 'alles richtig → 3 Sterne');
  ok(!(await page.locator('.advice').count()), 'nach 8 Aufgaben noch kein Aufstiegsvorschlag (erst ab 10)');
  await page.locator('.result-actions .btn', { hasText: 'Noch eine Runde' }).click();
  // Tastatur: Ziffern und Enter
  t = await task(page);
  await page.keyboard.type(String(t.solution)); await page.keyboard.press('Enter');
  ok(await page.locator('.np-display.fb-ok').count() === 1, 'Tastatur: Ziffern tippen, Enter = OK');
  await page.keyboard.press('Enter');
  ok((await task(page)).key !== t.key, 'Tastatur: Enter = Weiter');
  await playRound(page);
  ok((await page.locator('.advice p').textContent()).includes('Stufe 2'), 'Aufstiegsvorschlag (kein Zwang) nach ≥ 8 von 10');
  if (full) await shotAll(page, 'ergebnis_aufstieg');
  await page.locator('.advice .btn').click();
  eq(await page.evaluate(() => LA.shell.round.level), 2, 'Runde auf Stufe 2 gestartet');

  section('Stufenabstieg: 3 Fehler in Folge, unter 50 %');
  await failTask(page); await failTask(page); await failTask(page);
  ok((await page.locator('.bubble-text').textContent()).includes('leichter'), 'nach 3 Fehlern in Folge wird freundlich eine leichtere Stufe angeboten');
  eq(await page.locator('.bubble-actions .btn').count(), 2, 'zwei Antworten: Ja, leichter / Nein, weiter');
  if (full) await shotAll(page, 'angebot_leichter');
  await page.locator('.bubble-actions .btn', { hasText: 'Nein' }).click();
  await playRound(page, i => (i < 2 ? 'fail' : 'ok'));          // 3 von 8 ohne Hilfe → unter 50 %
  ok((await page.locator('.advice p').textContent()).includes('leichter'), 'unter 50 %: vorherige Stufe wird angeboten');
  await page.locator('.advice .btn').click();
  eq(await page.evaluate(() => LA.shell.round.level), 1, 'Runde auf Stufe 1 gestartet');
  await page.locator('.top-btn[aria-label="Zurück"]').click();
  eq(await page.locator('.level-btn.is-sel b').textContent(), '1', 'Startbildschirm merkt sich die Stufe');

  section('Fuchs-Profil: 6 Aufgaben, Forscheraufgaben');
  await page.locator('.top-btn[aria-label="Zurück"]').click();
  await page.locator('.profile-tile', { hasText: 'Ben' }).click();
  eq(await page.evaluate(() => getComputedStyle(document.querySelector('.top')).backgroundColor), 'rgb(232, 113, 26)', 'Kopfzeile orange');
  await page.locator('.level-btn', { hasText: 'Zahlen bis 100' }).last().click();
  if (full) await shotAll(page, 'start_Fuchs');
  await page.locator('.btn-go').click();
  eq(await page.locator('.progress .dot').count(), 6, 'Fuchs-Runde hat 6 Aufgaben');
  const kinds = new Set();
  for (let i = 0; i < 6; i++) {
    kinds.add(await page.evaluate(() => LA.shell.task.kind));
    if (i === 1) { const s = (await task(page)).solution; await type(page, wrongFor(s)); await type(page, wrongFor(s)); if (full) await shotAll(page, 'hilfe1_Fuchs'); await type(page, wrongFor(s)); if (full) await shotAll(page, 'hilfe2_Fuchs'); await page.locator('.np-ok').click(); }
    else await solve(page);
  }
  ok(kinds.size >= 2, 'Fuchs-Profil stellt verschiedene Aufgabenarten: ' + [...kinds].join(', '));
  await playRound(page);

  section('Lehrkraftbereich: Auswertung, Klasse, Einstellungen, Export, Import');
  await page.locator('.result-actions .btn', { hasText: 'Andere Übung' }).click();
  await openTeacher(page);
  await tab(page, 'Auswertung');
  await page.locator('.t-body select').first().selectOption({ label: 'Mia' });
  ok((await page.locator('.t-comp').first().textContent()).includes('noch zu wenig Daten'), 'Mia: 7 Aufgaben → noch zu wenig Daten');
  ok((await page.locator('.t-comp').first().textContent()).includes("Wiederholen: K1-16 „Zwanzigerfeld und Stellentafel“"), 'Heftverweise aus dem Manifest werden angezeigt');
  ok(await page.locator('.t-table tbody tr').count() >= 1, 'Fehlertypen werden aufgelistet');
  ok(/→ \d+/.test(await page.locator('.t-table tbody').textContent()), 'Fehlertypen mit Beispiel (Aufgabe → Antwort)');
  const vp = page.viewportSize();
  await page.setViewportSize({ width: 800, height: 480 }); await page.waitForTimeout(150);
  eq(await page.$$eval('.t-body .t-scroll', els => els.filter(e => e.getBoundingClientRect().height + 2 < e.scrollHeight).length), 0, 'Tabellen im Lehrkraftbereich schrumpfen bei wenig Platz nicht zusammen');
  await page.setViewportSize(vp);
  if (full) await shotAll(page, 'lehrkraft_auswertung');
  await page.locator('.t-body select').first().selectOption({ label: 'Lina' });
  ok(/sicher|Förderbedarf/.test(await page.locator('.t-comp .amp-label').first().textContent()), 'Lina: Einstufung vorhanden (≥ 10 Aufgaben)');
  await tab(page, 'Klasse');
  eq(await page.locator('.t-class tbody tr').count(), 4, 'Klassenübersicht: 3 Kinder + Gast');
  ok(await page.locator('.t-class .amp').count() === 8, 'Klassenübersicht: Symbol je Kind und Kompetenz');
  if (full) await shotAll(page, 'lehrkraft_klasse');
  await tab(page, 'Einstellungen');
  if (full) await shotAll(page, 'lehrkraft_einstellungen');
  await page.locator('.t-body select[aria-label="Seite des Ziffernblocks"]').selectOption('left');
  await page.locator('.t-num input').nth(1).fill('4'); await page.locator('.t-num input').nth(1).dispatchEvent('change');
  await tab(page, 'Daten');
  ok((await page.locator('.t-privacy').textContent()).startsWith('Alle Daten bleiben auf diesem Gerät.'), 'Datenschutzhinweis');
  ok(!(await page.locator('.t-warn').count()), 'kein Speicher-Warnhinweis, wenn Speichern funktioniert');
  if (full) await shotAll(page, 'lehrkraft_daten');
  let csv = '', jsonPath = path.join(TMP, 'sicherung.json');
  if (name !== 'WebKit') {
    let dl = await Promise.all([page.waitForEvent('download'), page.locator('.t-body .btn', { hasText: 'CSV' }).click()]);
    csv = fs.readFileSync(await dl[0].path(), 'utf8');
    ok(dl[0].suggestedFilename().endsWith('.csv'), 'CSV-Dateiname');
    dl = await Promise.all([page.waitForEvent('download'), page.locator('.t-body .btn', { hasText: 'Alles sichern' }).click()]);
    await dl[0].saveAs(jsonPath);
  } else {                                        // WebKit (Linux) meldet Blob-Downloads nicht zuverlässig: Inhalt direkt prüfen
    await page.locator('.t-body .btn', { hasText: 'CSV' }).click(); csv = await page.evaluate(() => LA.storage.lastDownload.text);
    await page.locator('.t-body .btn', { hasText: 'Alles sichern' }).click(); fs.writeFileSync(jsonPath, await page.evaluate(() => LA.storage.lastDownload.text));
  }
  const rows = csv.replace(/^﻿/, '').trim().split('\r\n').map(l => l.split(';'));
  eq(rows[0].slice(0, 3), ['Kind', 'Lernprofil', 'Kompetenz'], 'CSV-Kopfzeile');
  eq(rows.length, 1 + 4 * 2, 'CSV: je Kind und Kompetenz eine Zeile');
  ok(rows.some(r => r[0] === 'Lina' && r[7] !== 'noch zu wenig Daten'), 'CSV enthält Einstufung');
  const backup = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
  eq([backup.type, backup.v, backup.app, backup.profiles.length, Object.keys(backup.data).length], ['ggs-lernapps-export', 1, 'z0', 3, 3], 'JSON-Sicherung');
  ok(!JSON.stringify(backup).match(/nachname|geburt/i), 'Sicherung enthält nur Vornamen, Tiersymbol und Arbeitsergebnisse');
  // alles löschen, dann Sicherung einspielen
  await page.locator('.t-body .btn', { hasText: 'Alles löschen' }).click();
  await page.locator('.dialog .btn-primary').click();
  await tab(page, 'Kinder');
  eq(await page.locator('.t-table tbody tr:not(.t-guest)').count(), 0, 'nach „Alles löschen“ sind keine Kinder mehr da');
  ok(await page.evaluate(id => localStorage.getItem('ggs-lernapps:v1:z0:' + id) === null, miaId), 'Arbeitsstände gelöscht');
  await tab(page, 'Daten');
  await page.locator('.t-body input[type=file]').setInputFiles(jsonPath);
  await page.waitForFunction(() => /Kinder neu angelegt/.test(document.querySelector('.t-body [role=status]').textContent));
  ok((await page.locator('.t-body [role=status]').textContent()).includes('3 Kinder neu angelegt, 3 Arbeitsstände'), 'Import meldet Ergebnis');
  await closeTeacher(page);
  await page.locator('.top-btn[aria-label="Zurück"]').click();
  eq(await page.locator('.profile-tile span').allTextContents(), ['Mia', 'Ben', 'Lina', 'Gast'], 'Profile nach Import wieder da');
  pd = await stored(page, miaId);
  eq([pd.log.length, pd.stars], [7, 1], 'Arbeitsstand nach Import wiederhergestellt');
  await page.locator('.profile-tile', { hasText: 'Lina' }).click();
  await page.locator('.btn-go').click();
  eq(await page.locator('.round').getAttribute('data-side'), 'left', 'Ziffernblock links (Einstellung aus der Sicherung)');
  ok(await page.evaluate(() => document.querySelector('.entry').getBoundingClientRect().left < document.querySelector('.work').getBoundingClientRect().left), 'Ziffernblock steht links vom Material');
  eq(await page.locator('.progress .dot').count(), 4, 'Rundenlänge aus den Einstellungen (4)');
  if (full) await shotAll(page, 'aufgabe_ziffernblock_links');
  eq(ctx.network, [], 'keine Netzwerkanfragen');
  eq(page.errors, [], 'keine Fehler in der Konsole');
  await ctx.close();
  if (!full) { await browser.close(); return; }

  section('Stufen sperren, F-Aufstieg nur mit Freigabe');
  ctx = await newContext(browser); page = await newPage(ctx);
  await page.goto(URL0 + '?seed=7');
  await openTeacher(page);
  await addChild(page, 'Ali', 'F');
  await page.locator('.t-levels input').nth(2).uncheck(); await page.locator('.t-levels input').nth(3).uncheck();
  await tab(page, 'Einstellungen');
  await page.locator('.t-check', { hasText: 'nur nach Freigabe' }).locator('input').check();
  await closeTeacher(page);
  await page.locator('.profile-tile', { hasText: 'Ali' }).click();
  eq(await page.locator('.level-btn').count(), 2, 'gesperrte Stufen werden dem Kind nicht angezeigt');
  await page.locator('.btn-go').click(); await page.locator('.bubble-actions .btn').click();
  await playRound(page); await page.locator('.result-actions .btn').first().click(); await playRound(page);
  ok(!(await page.locator('.advice').count()), 'F-Profil mit Freigabe: kein Aufstiegsvorschlag für das Kind');
  await page.locator('.result-actions .btn', { hasText: 'Andere Übung' }).click();
  await openTeacher(page);
  await tab(page, 'Kinder');
  ok(await page.locator('.t-ready').count() === 1, 'Lehrkraft sieht: bereit für die nächste Stufe');
  await closeTeacher(page);
  eq(page.errors, [], 'keine Fehler in der Konsole');
  await ctx.close();

  section('URL-Parameter: profil, modus, stufe, runde, embed, lock, seed');
  ctx = await newContext(browser); page = await newPage(ctx);
  const q = '?profil=F&modus=tippen&stufe=3&runde=3&embed=1&lock=1&seed=klasse2a';
  await page.goto(URL0 + q);
  ok(await page.locator('.round').count() === 1 && !(await page.locator('.profiles').count()), 'startet ohne Profilwahl direkt im Modus');
  ok(!(await page.locator('.gear').count()) && !(await page.locator('.chip').count()), 'Einbettung: kein Lehrkraftbereich, keine Profilanzeige');
  eq(await page.evaluate(() => [document.body.dataset.lp, LA.shell.round.level, LA.shell.round.size]), ['F', 3, 3], 'Profil F, Stufe 3, 3 Aufgaben');
  ok(!(await page.locator('.top-btn[aria-label="Zurück"]').count()), 'lock=1: Modus und Stufe nicht änderbar');
  if (full) await shotAll(page, 'einbettung');
  await page.locator('.bubble-actions .btn').click();
  const seqA = []; while (await page.locator('.round').count()) seqA.push((await solve(page)).key);
  eq(await page.locator('.result-actions .btn').allTextContents(), ['Noch eine Runde'], 'lock=1: keine „Andere Übung“');
  await page.goto(URL0 + q);
  await page.locator('.bubble-actions .btn').click();
  const seqB = []; while (await page.locator('.round').count()) seqB.push((await solve(page)).key);
  eq(seqA.slice(0, 3), seqB.slice(0, 3), 'seed: gleiche Aufgabenfolge');
  await page.goto(URL0 + '?modus=gibtsnicht&stufe=1&embed=1&lock=1');
  ok(/kann hier nicht geöffnet werden/.test(await page.locator('.bubble-text').textContent()) && !(await page.locator('.mode-tile, .btn-go').count()), 'lock=1 mit unbekannter Übung: Hinweis statt Übersicht');
  await page.goto(URL0 + '?modus=gibtsnicht&stufe=1&embed=1');
  ok(await page.locator('.mode-tile').count() === 1, 'ohne lock: weiterhin die Übersicht');
  await page.goto(URL0 + '?modus=tippen&stufe=2&profil=Fuchs');
  ok(await page.locator('.profiles').count() === 1, 'ohne embed: erst Profilwahl');
  await page.locator('.profile-tile').click(); if (await page.locator('.lp-tile').count()) await page.locator('.lp-tile.is-last').click();
  eq(await page.evaluate(() => [document.body.dataset.lp, LA.shell.round.level, LA.shell.round.size]), ['Fuchs', 2, 6], 'modus/stufe/profil ohne embed');
  eq(page.errors, [], 'keine Fehler in der Konsole');

  section('Ansichten: kern, ueben, voll (core/ansicht.js)');
  const LINK = '?profil=S&modus=tippen&stufe=2&runde=2&seed=ansicht', bub = () => page.locator('.bubble-text').textContent();
  const teile = async () => { const o = {}; for (const [k, q] of Object.entries({ figur: '.mascot', punkte: '.progress', titel: '.top-title', zahnrad: '.gear', link: '.top-btn.link', zurueck: '.top-btn[aria-label="Zurück"]' })) o[k] = await page.locator(q + ':visible').count(); return Object.keys(o).filter(k => o[k]); };
  await page.goto(URL0 + LINK);
  ok(await page.locator('.profiles').count() === 1, 'ohne Angabe: Profilwahl wie bisher');
  await page.goto(URL0 + LINK + '&embed=1&ansicht=voll');
  eq(await teile(), ['figur', 'punkte', 'titel', 'zurueck'], 'voll eingebettet: wie bisher');

  await page.goto(URL0 + LINK + '&ansicht=kern');
  ok(await page.locator('.round').count() === 1, 'kern: Aufgabe sofort, ohne Profil- und Übungsauswahl');
  eq([await teile(), await page.locator('.top .help').count()], [[], 1], 'kern: ohne Rahmen, der Hilfeknopf bleibt');
  if (full) await shotAll(page, 'ansicht_kern');
  let ta = await task(page);
  await type(page, wrongFor(ta.solution));
  eq([await bub(), await page.locator('.bubble-actions .btn').count()], ['Noch nicht richtig.', 0], 'kern, 1. Fehler: knapp');
  await type(page, wrongFor(ta.solution));
  eq([await bub(), await page.locator('.bubble-actions .btn').allTextContents(), await page.locator('.stage.has-hint').count()], ['Noch nicht richtig.', ['Tipp'], 0], 'kern, 2. Fehler: Tipp auf Knopfdruck');
  await page.locator('.top .help').click();
  ok(await page.locator('.stage.has-hint').count() === 1 && await page.evaluate(() => !!LA.shell.round.task), 'kern: der Hilfeknopf zeigt erst den Tipp, nicht gleich die Lösung');
  await type(page, wrongFor(ta.solution));
  eq([await page.locator('.bubble-actions .btn').allTextContents(), await page.locator('.np-ok').textContent(), await page.locator('.stage.has-solution').count()], [['Lösung'], 'Weiter', 0], 'kern, 3. Fehler: Lösung auf Knopfdruck oder weiter');
  await page.locator('.bubble-actions .btn').click();
  eq([await page.locator('.stage.has-solution').count(), await page.locator('.np-display').textContent(), await page.locator('.np-ok').textContent()], [1, String(ta.solution), 'Verstanden'], 'kern: Lösung mit Weg');
  await page.locator('.np-ok').click();
  ta = await task(page); await type(page, ta.solution);
  eq(await bub(), 'Richtig.', 'kern: Rückmeldung ohne Lob');
  await page.locator('.np-ok').click();
  eq([await page.locator('.result h2').textContent(), await page.locator('.result-count').textContent(), await page.locator('.stars, .bubble:visible').count(), await page.locator('.result-actions .btn').allTextContents()],
    ['Fertig', '1 von 2 Aufgaben ohne Hilfe richtig.', 0, ['Noch eine Runde']], 'kern: Ergebnis ohne Wiederholung, Sterne und Figur');
  if (full) await shotAll(page, 'ansicht_kern_ergebnis');

  await page.goto(URL0 + LINK + '&ansicht=ueben');
  eq(await teile(), ['punkte'], 'ueben: Fortschrittspunkte, sonst kein Rahmen');
  ta = await task(page);
  await type(page, wrongFor(ta.solution)); await type(page, wrongFor(ta.solution));
  eq([await page.locator('.stage.has-hint').count(), await page.locator('.bubble-actions .btn').count()], [1, 0], 'ueben: Tipp erscheint von selbst');
  if (full) await shotAll(page, 'ansicht_ueben_tipp');
  await type(page, ta.solution); eq(await bub(), 'Richtig.', 'ueben: Rückmeldung ohne Lob'); await page.locator('.np-ok').click();
  await solve(page);
  ok((await task(page)).rep, 'ueben: Aufgabe mit Hilfe kommt noch einmal');
  await solve(page);
  ok(await page.locator('.result').count() === 1 && !(await page.locator('.stars').count()), 'ueben: Ergebnis ohne Sterne');

  await page.goto(URL0 + LINK + '&ansicht=kern&mit=figur,punkte');
  eq(await teile(), ['figur', 'punkte'], 'mit=figur,punkte schaltet einzelne Bausteine zu');
  await page.goto(URL0 + LINK.replace('tippen', 'gibtsnicht') + '&ansicht=kern');
  ok(/kann hier nicht geöffnet werden/.test(await bub()), 'kern mit unbekannter Übung: Hinweis');
  await page.goto(URL0 + '?ansicht=kern');
  ok(await page.locator('.mode-tile').count() > 0 && !(await page.locator('.mascot, .profiles').count()), 'kern ohne Übung im Link: Übungsauswahl, ohne Profilwahl');

  section('Test: rueckmeldung=aus');
  for (const a of ['voll', 'kern']) {
    await page.goto(URL0 + LINK.replace('runde=2', 'runde=3').replace('profil=S', 'profil=F') + '&embed=1&beispiel=1&rueckmeldung=aus&ansicht=' + a);
    await page.evaluate(() => { window.gemeldet = []; window.sterne = LA.shell.session.pdata.stars; LA.ext.register({ name: 'probe', round: s => gemeldet.push([s.correct, s.total]), task: e => gemeldet.push(e.ok) }); });
    eq([await page.locator('.stage.is-example').count(), await page.locator('.top .help').count()], [0, 0], a + ': kein Beispiel, kein Hilfeknopf');
    for (const richtig of [true, false, true]) {
      const x = await task(page);
      await type(page, richtig ? x.solution : wrongFor(x.solution));
      await page.waitForFunction(k => LA.shell.screen === 'result' || (LA.shell.task.key !== k && !LA.shell.busy), x.key);
      eq(await page.locator('.fb-ok, .fb-again, .has-hint, .has-solution, .dot.is-ok, .dot.is-help, .bubble:visible').count(), 0, a + ': nach ' + (richtig ? 'richtiger' : 'falscher') + ' Antwort kein Hinweis auf das Ergebnis');
      if (full && a === 'kern' && !richtig) await shotAll(page, 'test_ohne_rueckmeldung');
    }
    eq([await page.locator('.result-card').innerText().then(x => x.replace(/\s+/g, ' ').trim().replace(' Andere Übung', '')), await page.locator('.stars').count()], ['Fertig Du hast alle Aufgaben bearbeitet.', 0], a + ': Schluss ohne Ergebnis');
    eq([await page.evaluate(() => gemeldet), await page.evaluate(() => [LA.embed.lastMessage.correct, LA.embed.lastMessage.total]), await page.evaluate(() => LA.shell.session.pdata.stars === sterne)], [[true, false, true, [2, 3]], [2, 3], true], a + ': Ergebnis geht vollständig an die Plattform');
  }

  section('Gast wählt die Stufe');
  { const gctx = await newContext(browser), page = await newPage(gctx);     // eigenes Fenster: die Abschnitte danach nutzen das bisherige weiter
  const lpNow = () => page.evaluate(() => [LA.shell.lp, document.body.dataset.lp]);
  await page.goto(URL0);
  await page.locator('.profile-tile').click();
  eq(await page.locator('.lp-tile span').allTextContents(), ['Kleine Schritte', 'Standard', 'Forscher'], 'Gast: drei Stufen zur Wahl');
  eq(await page.locator('.big-q').textContent(), 'Wie möchtest du üben?', 'Gast: Frage zur Stufe');
  eq(await page.locator('.lp-tile.is-last').getAttribute('data-lp'), 'S', 'Gast: Standard ist vorgemerkt');
  eq(await page.locator('.lp-tile .mascot svg').count(), 3, 'Gast: jede Stufe zeigt ihre Figur');
  await shotAll(page, 'gast_stufe');
  await page.locator('.top-btn[aria-label="Zurück"]').click();
  ok(await page.locator('.profile-tile').count() === 1, 'Gast: Zurück führt zur Profilwahl');
  await page.locator('.profile-tile').click();
  await page.locator('.lp-tile[data-lp="Fuchs"]').click();
  await page.locator('.home').waitFor();
  eq(await lpNow(), ['Fuchs', 'Fuchs'], 'Gast: Forscher gewählt');
  await openTeacher(page); await closeTeacher(page);
  eq(await lpNow(), ['Fuchs', 'Fuchs'], 'Gast: Stufe bleibt nach dem Bereich für Lehrkräfte');
  await page.locator('.chip').click();
  await page.locator('.profile-tile').click();
  await page.locator('.lp-tile[data-lp="F"]').click();
  eq(await lpNow(), ['F', 'F'], 'Gast: kleine Schritte gewählt');
  ok(await page.evaluate(() => LA.profiles.root.guestLp) === 'S', 'Gast: Voreinstellung der Lehrkraft bleibt unverändert');
  await page.evaluate(() => LA.profiles.update('gast', { lp: 'F' }));
  await page.reload();
  await page.locator('.profile-tile').click();
  eq(await page.locator('.lp-tile.is-last').getAttribute('data-lp'), 'F', 'Gast: Voreinstellung der Lehrkraft ist vorgemerkt');
  await page.goto(URL0 + '?profil=Fuchs');
  await page.locator('.profile-tile').click();
  await page.locator('.home').waitFor();
  eq(await lpNow(), ['Fuchs', 'Fuchs'], 'Gast: mit profil= in der Adresse entfällt die Wahl');
  eq(page.errors, [], 'keine Fehler in der Konsole');
  await gctx.close(); }

  section('Einbettung im iframe: postMessage am Rundenende');
  const host = path.join(TMP, 'heft.html');
  fs.writeFileSync(host, '<!doctype html><meta charset="utf-8"><title>Heft</title><script>window.msgs=[];addEventListener("message",e=>msgs.push(e.data));<\/script><iframe id="f" style="width:1000px;height:740px;border:0" src="file://' + FILE + '?embed=1&modus=tippen&stufe=2&runde=3&profil=S&lock=1"></iframe>');
  await page.goto('file://' + host);
  const frame = page.frameLocator('#f');
  const fr = page.frames().find(f => f.url().includes('z0_demo.html'));
  await frame.locator('.np-ok').waitFor();
  const ft = async () => fr.evaluate(() => LA.shell.task.solution);
  const ftype = async n => { for (const d of String(n)) await frame.locator('.np-key', { hasText: new RegExp('^' + d + '$') }).click(); await frame.locator('.np-ok').click(); };
  let s = await ft(); await ftype(s); await frame.locator('.np-ok').click();
  s = await ft(); await ftype(s === 19 ? 18 : s + 1); await ftype(s); await frame.locator('.np-ok').click();       // Z±1, dann richtig
  s = await ft(); for (let i = 0; i < 3; i++) await ftype(wrongFor(s)); await frame.locator('.np-ok').click();
  s = await ft(); await ftype(s); await frame.locator('.np-ok').click();                                             // Wiederholung
  await frame.locator('.result').waitFor();
  await page.waitForFunction(() => window.msgs.length > 0, null, { timeout: 3000 }).catch(() => {});     // postMessage kommt asynchron an
  await page.waitForTimeout(200);
  const msgs = await page.evaluate(() => window.msgs);
  eq(msgs.length, 1, 'genau eine Nachricht am Rundenende');
  const m = msgs[0] || {};
  eq([m.type, m.version, m.app, m.mode, m.level, m.correct, m.total, m.withHelp], ['ggs-lernapp-result', 1, 'z0', 'tippen', 2, 2, 3, 1], 'Nachricht nach T11.2');
  eq([(m.errors || {})['Z±1'], (m.errors || {}).SONST, typeof m.durationMs], [1, 3, 'number'], 'Nachricht: Fehlertypen und Dauer');
  eq(Object.keys(m).sort(), ['app', 'correct', 'durationMs', 'errors', 'level', 'mode', 'total', 'type', 'version', 'withHelp'], 'Nachricht: Felder');

  section('Werkzeugmodus (werkzeug=1)');
  await page.goto(URL0 + '?werkzeug=1');
  ok(await page.locator('.tool-box .numpad').count() === 1 && !(await page.locator('.gear').count()), 'nur das Werkzeug, ohne Aufgaben und Lehrkraftbereich');
  await type(page, 47);
  eq(await page.locator('.word .part').allTextContents(), ['sieben7 E', 'und', 'vierzig4 Z'], 'Werkzeug zeigt Zahlwort mit Teilen');
  eq(await page.locator('.pv td').allTextContents(), ['4', '7'], 'Werkzeug zeigt Stellentafel');
  if (full) await shotAll(page, 'werkzeug');
  eq(page.errors, [], 'keine Fehler in der Konsole');
  eq(ctx.network, [], 'keine Netzwerkanfragen');
  await ctx.close();

  section('Fallback ohne Speicher (localStorage gesperrt)');
  ctx = await newContext(browser); page = await newPage(ctx);
  await page.addInitScript(() => { const fail = () => { throw new DOMException('gesperrt', 'SecurityError'); }; Storage.prototype.setItem = fail; Storage.prototype.getItem = fail; });
  await page.goto(URL0);
  await page.locator('.profile-tile').click(); if (await page.locator('.lp-tile').count()) await page.locator('.lp-tile.is-last').click(); await page.locator('.btn-go').click();
  await playRound(page);
  ok(await page.locator('.result').count() === 1, 'App läuft ohne Speicher im Arbeitsspeicher weiter');
  ok(!(await page.locator('.t-warn').count()) && !/speicher/i.test(await page.locator('#app').textContent()), 'das Kind sieht keinen Speicher-Hinweis');
  await page.locator('.result-actions .btn', { hasText: 'Andere Übung' }).click();
  ok((await page.locator('.chip').textContent()).includes('3'), 'Sterne bleiben in der Sitzung erhalten');
  await openTeacher(page);
  ok(await page.locator('.t-warn').count() === 1, 'die Lehrkraft sieht den Speicher-Hinweis');
  if (full) await shotAll(page, 'lehrkraft_ohne_speicher');
  eq(page.errors, [], 'keine Fehler in der Konsole');
  await ctx.close();

  section('Vorlesen (Sprachausgabe nachgebildet), Ton, reduzierte Bewegung');
  ctx = await newContext(browser, { reducedMotion: 'reduce' }); page = await newPage(ctx);
  await page.addInitScript(() => {
    window.spoken = [];
    window.SpeechSynthesisUtterance = function (text) { this.text = text; };
    Object.defineProperty(window, 'speechSynthesis', { value: { getVoices: () => [{ lang: 'en-US', localService: true }, { lang: 'de-DE', localService: true, name: 'Deutsch' }], speak: u => window.spoken.push(u.lang + ': ' + u.text), cancel() {}, addEventListener() {} } });
  });
  await page.goto(URL0 + '?profil=F&seed=3');
  ok(await page.evaluate(() => !document.body.classList.contains('no-speech')), 'mit deutscher Stimme sind die Vorlese-Knöpfe sichtbar');
  await page.locator('.top .speak').click();
  eq(await page.evaluate(() => window.spoken.pop()), 'de-DE: Wer bist du?', 'Vorlesen in der Kopfzeile (de-DE)');
  await page.locator('.profile-tile').click(); if (await page.locator('.lp-tile').count()) await page.locator('.lp-tile.is-last').click(); await page.locator('.btn-go').click(); await page.locator('.bubble-actions .btn').click();
  t = await task(page);
  eq(await page.evaluate(() => window.spoken.pop()), 'de-DE: ' + t.prompt + ' ' + t.word, 'F-Profil: Aufgabe wird automatisch vorgelesen');
  await page.locator('.wordcard .speak').click();
  eq(await page.evaluate(() => window.spoken.pop()), 'de-DE: ' + t.word, 'Vorlese-Knopf am Zahlwort');
  ok(await page.locator('.prompt-row .speak:visible').count() === 1, 'Vorlese-Knopf an der Aufgabe');
  if (full) await shotAll(page, 'aufgabe_mit_vorlesen');
  eq(await page.locator('.top .sound').getAttribute('aria-pressed'), 'false', 'Ton ist standardmäßig aus (Klassenraum)');
  await page.locator('.top .sound').click();
  eq(await page.locator('.top .sound').getAttribute('aria-pressed'), 'true', 'Ton lässt sich in der Kopfzeile einschalten');
  ok(await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.bubble')).animationDuration) < 0.01), 'prefers-reduced-motion wird berücksichtigt');
  await ctx.close();
  ctx = await newContext(browser); page = await newPage(ctx);
  await page.goto(URL0);
  ok(await page.evaluate(() => document.body.classList.contains('no-speech')) && await page.locator('.speak:visible').count() === 0, 'ohne deutsche Stimme sind die Vorlese-Knöpfe ausgeblendet');
  await ctx.close();

  section('SCORM-Paket');
  const zip = path.join(ROOT, 'dist', 'scorm', 'z0_demo_scorm.zip');
  const sdir = path.join(TMP, 'scorm');
  fs.rmSync(sdir, { recursive: true, force: true });
  fs.mkdirSync(sdir);
  execFileSync('unzip', ['-q', zip, '-d', sdir]);
  eq(fs.readdirSync(sdir).sort(), ['imsmanifest.xml', 'index.html'], 'Paket enthält imsmanifest.xml und index.html');
  const ims = fs.readFileSync(path.join(sdir, 'imsmanifest.xml'), 'utf8');
  ok(/<schemaversion>1\.2<\/schemaversion>/.test(ims) && /adlcp:scormtype="sco" href="index\.html"/.test(ims) && (ims.match(/<resource /g) || []).length === 1, 'imsmanifest: SCORM 1.2, eine SCO');
  /* Lernplattform nachbilden: window.API im Fenster der App (bei file:// darf ein iframe nicht auf das Elternfenster zugreifen).
     Der Stand kommt als Argument hinein, LMSCommit legt ihn in window.lmsSaved ab. Nicht in localStorage: Der ist bei file://
     in Chromium 145 (Playwright 1.58) nach dem ersten Neuladen eines Tabs selten leer (unter Last etwa 1 von 200). */
  const lmsMock = d => {
    const data = Object.assign({ 'cmi.core.student_name': 'Muster, Mia', 'cmi.core.student_id': '42', 'cmi.core.lesson_status': 'not attempted', 'cmi.interactions._count': '0' }, d);
    const persist = () => { window.lmsSaved = Object.assign({}, data); };
    window.lmsLog = []; window.lmsData = data;
    window.API = { LMSInitialize: () => 'true', LMSFinish: () => { persist(); return 'true'; }, LMSCommit: () => { persist(); return 'true'; },
      LMSGetValue: k => data[k] ?? '', LMSGetLastError: () => '0', LMSGetErrorString: () => '', LMSGetDiagnostic: () => '',
      LMSSetValue: (k, v) => {
        if (k === 'cmi.suspend_data' && v.length > 4000) { window.lmsLog.push('ZU LANG ' + v.length); return 'false'; }
        if (k.endsWith('.id') && !/^[A-Za-z0-9_-]{1,255}$/.test(v)) window.lmsLog.push('ID UNGUELTIG ' + v);
        const m = k.match(/^cmi\.interactions\.(\d+)\./); if (m) data['cmi.interactions._count'] = String(Math.max(+data['cmi.interactions._count'], +m[1] + 1));
        data[k] = String(v); return 'true';
      } };
  };
  ctx = await newContext(browser); page = await newPage(ctx);
  await page.addInitScript(lmsMock, {});
  await page.goto('file://' + path.join(sdir, 'index.html') + '?runde=3');
  await page.locator('.home').waitFor();
  ok(!(await page.locator('.profiles').count()), 'SCORM: keine Profilwahl');
  ok((await page.locator('.chip').textContent()).includes('Mia'), 'SCORM: Name aus cmi.core.student_name („Muster, Mia“ → Mia)');
  ok(await page.locator('.chip').isDisabled(), 'SCORM: Profil ist fest');
  eq(await page.evaluate(() => lmsData['cmi.core.lesson_status']), 'incomplete', 'SCORM: lesson_status incomplete beim Start');
  await page.locator('.level-btn').nth(3).click();
  await page.locator('.btn-go').click();
  for (let i = 0; i < 3; i++) { const sol = (await task(page)).solution; if (i === 1) await type(page, wrongFor(sol)); await type(page, sol); await page.locator('.np-ok').click(); }
  await page.locator('.result').waitFor();
  const lms = await page.evaluate(() => lmsData);
  eq([lms['cmi.core.score.raw'], lms['cmi.core.score.min'], lms['cmi.core.score.max'], lms['cmi.core.lesson_status']], ['100', '0', '100', 'completed'], 'SCORM: Punktzahl und Status');
  eq(lms['cmi.interactions._count'], '3', 'SCORM: je Aufgabe eine Interaktion');
  ok(/^Z0_tippen_S4_wort-\d+$/.test(lms['cmi.interactions.0.id']), 'SCORM: Interaktions-ID im Muster Z0_tippen_S4_… (' + lms['cmi.interactions.0.id'] + ')');
  eq([lms['cmi.interactions.0.result'], lms['cmi.interactions.1.result']], ['correct', 'correct'], 'SCORM: result');
  ok(/^\d+\|\d+$/.test(lms['cmi.interactions.1.student_response']), 'SCORM: student_response enthält alle Antworten');
  const sus = JSON.parse(lms['cmi.suspend_data']);
  ok(lms['cmi.suspend_data'].length < 4000 && sus.cur.tippen === 4 && sus.r === 1 && !('log' in sus), 'SCORM: suspend_data kompakt (' + lms['cmi.suspend_data'].length + ' Zeichen), ohne Rohprotokoll');
  eq(await page.evaluate(() => lmsLog), [], 'SCORM: keine ungültigen Werte');
  const saved = await page.evaluate(() => window.lmsSaved);
  eq(saved, lms, 'SCORM: Stand am Rundenende mit LMSCommit gesichert');
  eq(page.errors, [], 'keine Fehler in der Konsole');
  eq(ctx.network, [], 'keine Netzwerkanfragen');
  await ctx.close();
  // anderes Gerät: frischer Browser ohne lokalen Speicher, Stand kommt aus dem LMS
  ctx = await newContext(browser); page = await newPage(ctx);
  await page.addInitScript(lmsMock, saved);
  await page.goto('file://' + path.join(sdir, 'index.html') + '?runde=3');
  await page.locator('.home').waitFor();
  // der Stand aus suspend_data wird evtl. erst nach dem ersten Rendern gesetzt – auf die Stufe warten (langsamer CI-Rechner)
  await page.waitForFunction(() => (document.querySelector('.level-btn.is-sel b') || { textContent: '' }).textContent === '4', null, { timeout: 10000 }).catch(() => {});
  eq(await page.locator('.level-btn.is-sel b').textContent(), '4', 'SCORM: Stufe aus suspend_data wiederhergestellt');
  await page.waitForFunction(() => (document.querySelector('.chip') || { textContent: '' }).textContent.includes('3'), null, { timeout: 10000 }).catch(() => {});
  ok((await page.locator('.chip').textContent()).includes('3'), 'SCORM: Sterne aus suspend_data wiederhergestellt');
  await page.waitForFunction(() => window.lmsData && window.lmsData['cmi.interactions._count'] === '3', null, { timeout: 10000 }).catch(() => {});
  eq(await page.evaluate(() => lmsData['cmi.interactions._count']), '3', 'SCORM: Interaktionen werden nach Neustart fortgezählt');
  eq(page.errors, [], 'keine Fehler in der Konsole');
  eq(ctx.network, [], 'keine Netzwerkanfragen');
  await ctx.close();
  // SCORM-Datei ohne Lernplattform: arbeitet normal mit localStorage
  ctx = await newContext(browser); page = await newPage(ctx);
  await page.goto('file://' + path.join(sdir, 'index.html'));
  ok(await page.locator('.profiles').count() === 1, 'SCORM-Datei ohne API: normale Profilwahl');
  eq(page.errors, [], 'keine Fehler in der Konsole');
  await ctx.close();
  await browser.close();
}

main('z0_demo', run).catch(e => { console.error(e); process.exit(1); });
