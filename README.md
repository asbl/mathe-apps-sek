> **mathe-apps-sek** – eigene Engine für den Container [mathe-apps-container](https://github.com/asbl/mathe-apps-container) mit den Apps aus [asbl/mathe-apps-apps](https://github.com/asbl/mathe-apps-apps),
> aufgebaut auf [mathe-apps-grundschule](https://github.com/asbl/mathe-apps-grundschule) (= Original von
> Bingenberger ohne Apps). Gleicher Aufbau und gleiche App-Schnittstelle wie das Original; die Sammlung baut ihre
> Grundschul-Apps mit beiden Engines und prüft so, dass die Schnittstelle gleich bleibt. Zusätzlich:
>
> | Commit / Ort | was |
> |---|---|
> | Kernfunktionen | `beispiel=1` (Beispiel vor jeder Übung), `check.tip` (Fehler benennen), `leise=1`, Handy-Ansicht – PR-Kandidat fürs Original |
> | `core/ext.js` | Erweiterungen: Haken für Start, Aufgabe, Runde, Ergebnisseite – PR-Kandidat fürs Original |
> | `core/erweiterungen/erklaerung.js` | Erklärungen zum Durchklicken mit Vorlesen: Manifest `erklaerungen`, Inhalt in `LA.app.explanations`; Knopf „Erklärungen“ im Start, „Erklärung ansehen“ bei passendem Fehlercode, `?erklaerung=<id>&schritt=<n>` (Beispiel: C8) |
> | `core/erweiterungen/report.js` | Meldung an material.it-teaching.de, Häkchen je Übungsset, „Nächste Übung“ (`docs/report-online-material.md`) |
> | `build.py`, Manifest `teile` | Eine App bindet Übungen anderer Apps ein (`LA.teile[<ordner>] = { app, texts }`), z. B. für einen gemischten Test (S12) |
> | `core/components/plot.js` | Koordinatensystem mit Funktionsgraphen (C12) |
> | `core/components/raum.js` | Analytische Geometrie: Spaltenvektoren, Geradengleichungen, drehbare 3D-Ansicht mit Punkten, Geraden und Ebenen (S22, S26) |
> | `core/components/uebung.js` | Baustein für Übungs-Apps mit erzeugten Aufgaben (S1–S11): Aufgabe beschreiben, Eingaben für Brüche und negative Zahlen, Formelsatz, Zeichnungen |
>
> Die Grundschul-Engine wird wöchentlich per pin-basiertem Patch übernommen (`.github/workflows/grundschul-engine.yml`, Stand in `GRUNDSCHUL-ENGINE`). Allgemeine Verbesserungen
> zuerst als PR ans Original bzw. an die Grundschul-Engine, Sek-Spezifisches hier.
>
> ```bash
> git clone --recurse-submodules https://github.com/asbl/mathe-apps-container.git ../mathe-apps-container
> python3 build.py --apps ../mathe-apps-container/apps/grundschule/apps --apps ../mathe-apps-container/apps/sek/apps --all --scorm
> ```

> Der folgende Text stammt aus dem Original; „apps/“ meint dort die Apps der Sammlung.

# Lernapps Mathematik (GGS Niederkassel)

Arbeitsgrundlage ist `../LERNAPPS.md`. Dieser Ordner enthält den **Kern** (Auftrag 0 aus T14), die Demo-App `z0_demo` und die Apps der Stufe 1.

| App | Stand |
|---|---|
| `z0_demo` Zahlwörter (Demo für den Kern) | fertig |
| `a1_plaettchenfeld` Plättchenfeld mit Blitzblick | fertig (Auftrag 1) |
| `a2_rechenrahmen20` Zwanziger-Rechenrahmen | fertig (Auftrag 2) |
| `a3_rechenrahmen100` Hunderter-Rechenrahmen | fertig (Auftrag 3) |
| `a5_zahlenstrahl` Zahlenstrahl | fertig (Auftrag 4) |
| `a8_stellenwert` Stellenwertmaterial und Stellentafel | fertig (Auftrag 5) |
| `a4_zahlenhaus` Zahlenhaus und Schüttelbox | fertig (Auftrag 6) |
| `a7_hundertertafel` Hundertertafel und Tausenderbuch | fertig (Auftrag 7) |
| `b1_zehneruebergang` Zehnerübergang | fertig (Auftrag 8) |
| `b3_rechenstrich` Rechenstrich | fertig (Auftrag 9) |
| `c1_malaufgaben` Malaufgaben verstehen | fertig (Auftrag 10) |
| `c2_malwinkel` Punktefeld mit Malwinkel | fertig (Auftrag 11) |
| `c3_einmaleins` Einmaleins-Tafel und Blitzrechnen | fertig (Auftrag 12) |
| `a6_hunderterfeld` Hunderterfeld (Stufe 2) | fertig (Auftrag 13) |
| `b2_aufgabenwerkstatt` Aufgaben-Werkstatt (Stufe 2) | fertig (Auftrag 14) |
| `b4_aufgabenfamilien` Aufgabenfamilien (Stufe 2) | fertig (Auftrag 15) |
| `b5_schriftlich_addieren` Schriftliche Addition (Stufe 2) | fertig (Auftrag 16) |
| `c4_teilen` Aufteilen und Verteilen (Stufe 2) | fertig (Auftrag 17) |
| `c5_malkreuz` Malkreuz (Stufe 2) | fertig (Auftrag 18) |
| `d1_zahlenmauern` Zahlenmauern (Stufe 2) | fertig (Auftrag 19) |
| `e1_rechengeld` Rechengeld (Stufe 2) | fertig (Auftrag 20) |
| `e2_lernuhr` Lernuhr (Stufe 2) | fertig (Auftrag 21) |
| `e6_sachaufgaben` Sachaufgaben-Werkstatt (Stufe 2) | fertig (Auftrag 22) |
| `f1_wuerfelbauwerke` Würfelbauwerke (Stufe 2) | fertig (Auftrag 23) |
| `f2_wuerfelnetze` Würfelnetze (Stufe 2) | fertig (Auftrag 24) |
| `f3_geobrett` Geobrett (Stufe 2) | fertig (Auftrag 25) |
| `f4_spiegeln` Spiegeln und Symmetrie (Stufe 2) | fertig (Auftrag 26) |
| `b6_schriftlich_subtrahieren` Schriftliche Subtraktion (Stufe 2) | fertig (Auftrag 27) – Verfahren wählt die Lehrkraft beim ersten Start |
| `a9_vergleichen` Vergleichen und Ordnen (Stufe 3) | fertig (Auftrag 28) |
| `b7_rechendetektiv` Rechendetektiv und Überschlag (Stufe 3) | fertig (Auftrag 29) |
| `d2_rechendreiecke` Rechendreiecke (Stufe 3) | fertig (Auftrag 30) |
| `d3_entdeckerpaeckchen` Entdeckerpäckchen, Zahlenketten, Rechenzüge (Stufe 3) | fertig (Auftrag 31) |
| `d4_zauberquadrate` Zauberquadrate und Ziffernkarten (Stufe 3) | fertig (Auftrag 32) |
| `e3_kalender` Kalender (Stufe 3) | fertig (Auftrag 33) |
| `e4_laengen` Lineal und Längen (Stufe 3) | fertig (Auftrag 34) |
| `e5_waage` Balkenwaage (Stufe 3) | fertig (Auftrag 35) |
| `f5_legen` Legen und Auslegen (Stufe 3) | fertig (Auftrag 36) |
| `f6_lage_wege_muster` Lage, Wege und Muster (Stufe 3) | fertig (Auftrag 37) |
| `g1_diagramme` Strichliste und Diagramm (Stufe 3) | fertig (Auftrag 38) |
| `g2_zufallslabor` Zufallslabor (Stufe 3) | fertig (Auftrag 39) |
| `g3_kombinieren` Kombinier-Werkstatt (Stufe 3) | fertig (Auftrag 40) |
Jede App wird zu **einer** HTML-Datei gebaut, die per Doppelklick offline läuft.

## Bauen und testen

```bash
python3 build.py z0_demo --scorm     # dist/z0_demo.html, dist/scorm/z0_demo_scorm.zip, dist/texte/z0_demo_kindertexte.txt
python3 build.py --all --scorm       # alle Apps
./test.sh z0_demo --shots --webkit   # bauen + alle Tests + Bildschirmfotos (tests/screenshots/)
```

**Apps aus einem anderen Ordner** (z. B. einer App-Sammlung in einem eigenen Repository): `--apps <ordner>` (mehrfach möglich, sonst Umgebungsvariable `LA_APPS`, mehrere Ordner getrennt mit `:`), `--dist <ordner>` und `--web <adresse>` (Ziel der Direktlinks und QR-Codes). Ohne diese Angaben gilt wie bisher `apps/`, `dist/` und die veröffentlichte Adresse. Tests und Werkzeuge, die alle Apps durchgehen (`core.test.js`, `e2e_regal.js`, `e2e_index.js`, `vorschau.js`, `handbuch_bilder.js`, `tools/hefte_bauen.py`), lesen ebenfalls `LA_APPS` (`tests/appdirs.js`). Gleiche Ordnernamen, Kennungen oder Dateinamen in zwei Ordnern brechen den Build ab.

```bash
python3 build.py --apps ../mathe-apps/grundschule/apps --dist ../mathe-apps/dist --all --scorm
python3 tests/check_dist.py --dist ../mathe-apps/dist
```

Für die Browser-Tests (nur Entwicklung) werden Node.js und Playwright gebraucht:
`PW_PATH` = Pfad zum playwright-Modul, `CHROME_PATH` = Chromium, `WEBKIT_PATH` = WebKit-Startskript (`pw_run.sh`).
`test.sh` liest diese Pfade aus `tests/env.local.sh`, falls die Datei vorhanden ist.

| Test | Aufruf | prüft |
|---|---|---|
| Kernlogik | `node tests/core.test.js` | Zahlwörter, Zufall, Speicher/Migration/Fallback, Profile, Export/Import, Rundenablauf, Stufenlogik, Phasenlogik, Leitner, Protokoll/Einstufung, SCORM-Stand |
| Aufgaben | `node apps/<app>/tasks.test.js` | 10 000 Aufgaben je Modus × Stufe × Profil, Prüffunktion mit Fehlercodes |
| Auslieferung | `python3 tests/check_dist.py` | Dateigröße (Ziel 400 KB, Obergrenze 800 KB, Übersicht und Kursbaukasten 1200/1600 KB; Komponenten-Module heben beides um ihr `platzKB` aus dem `.modul.json` an), keine Netzwerkzugriffe im Quelltext |
| Apps-Ordner | `python3 tests/apps_test.py` | `--apps`, `--dist`, `--web`, `LA_APPS`, doppelte Kennungen |
| Browser | `node tests/e2e_<app>.js [--shots] [--webkit]` | Durchspielen per `file://` mit blockiertem Netz, Layout in 4 Formaten (Helfer in `tests/e2e_lib.js`) |

## Aufbau

- `core/` – Kernbibliothek (T3): `base` (Namensraum `LA`, DOM-Helfer, Texte), `rng`, `speech`, `storage`, `profiles`, `log`, `engine`,
  `feedback`, `numpad`, `inputs` (Fertig-Knopf, Aufgaben-Lücken, Mehrfachauswahl), `embed`, `scorm`, `teacher`, `shell`, dazu `core.css`, `texts.json` (gemeinsame Kindertexte), `template.html`.
  `core/components/` – Arbeitsmittel nach der Schnittstelle T3.1, je `<name>.js` und optional `<name>.css`: bisher `tokenfield` (Plättchenfeld), `abacus` (Rechenrahmen mit 1, 2 oder 10 Stangen), `numberline` (Zahlenreihe, Zahlenstrahl, Sprungbögen, Kärtchen, Zoom) `cover` (Abdecktuch, mit `LA.Cover.flash` für den Blitzblick) sowie – mit den Apps dazugekommen – `dotfield`, `shakebox`, `numberhouse`, `hundredchart`, `placevalue`, `openline`, `groups`, `multable`, `pointfield`, `plustable`, `scheme` (Rechenschema für schriftliches Rechnen), `money` (Rechengeld), `clock` (Lernuhr), `cubes` (Würfelgebäude im Schrägbild), `net` (Würfelnetze, Faltung, Spielwürfel), `geoboard` (Geobrett), `mirrorgrid` (Kästchengitter mit Spiegelachse), `towers` (Steckwürfeltürme) `calendar` (Kalenderrechnung, Monatsblatt, Jahreskreis) `ruler` (Lineal mit Kalibrierung je Gerät) `balance` (Balkenwaage mit Gewichtsstücken) `tiles` (Legeplättchen mit Löser: Tangram, Pentominos) `gridplan` (Gitterplan mit Pfeilcode und Wegsuche) `chart` (Säulen- und Kästchendiagramm, Strichliste) `chance` (Zufallsgeräte mit fairem Zufall) und `combi` (Kombinier-Baukasten mit Sammlung, Tabelle und Baum) sowie – als optionale Module für Algebra-Aufgaben – `algebra` (vendorierte Compute Engine 0.19.0, `LA.algebra` mit parse/solve/equivalent/simplify; Terme werden durch Einsetzen verglichen; S16, S18), `mathtasten` (Formeltastatur `LA.MathTasten`, Lösungseingabe „x = ▢“ `LA.inputs.loesungen` und Zahlenlücken in eigener Anordnung `LA.inputs.luecken`, ohne Fremdbibliothek; S16, S18) und `mathfield` (vendorierte MathLive 0.111.4 mit Schriften, `LA.mathfield`/`LA.inputs.mathfield` für freie Formeln und Formeln mit Lücken, braucht `mathtasten`; S17). Vendorierte Teile erzeugt `tools/vendor_libs.py`. Jede App-README beschreibt ihre Komponente.
- `apps/<app>/` – `manifest.json`, `texts.json`, `app.js`, optional `app.css`, `tasks.test.js`, `README.md`.
- `assets/` – Schrift „Lernapps Schrift“ (Teilmenge von Andika New Basic, OFL, siehe `assets/fonts/LIZENZ.txt`), Maskottchen (Eule grau, Eule lila, Fuchs; je 4 Zustände), Symbole.
- `dist/` – fertige Dateien. `tests/` – Tests.

## Übersichtsseite: Lernapp-Regal (Z0)

`dist/index.html` ist das Lernapp-Regal mit zwei Ansichten:

- **Kinderansicht** (Startseite): erst die Klasse wählen (wird auf dem Gerät gemerkt), dann große Kacheln mit Bild und Lautsprecher, Bereiche Zahlen · Rechnen · Mal und Geteilt · Geometrie · Größen · Knobeln (Zuordnung nach dem Kürzel, im Manifest mit `"regal": "geo"` überschreibbar). Die Links tragen `?klasse=…`. In Klasse 1 liest das erste Tippen den Namen vor, das zweite startet (Q2). `index.html#kinder=2` öffnet direkt die Kacheln der Klasse 2 (z. B. als QR-Code an der Tafel).
- **Lehrkraftansicht**: Zahnrad „Lehrkräfte“ 3 Sekunden halten, dann Rechenaufgabe (wie T10). Karten mit Start, HTML, SCORM und Handbuch; **Tabelle mit Heftbezug** (aus `core/hefte.json`) und Lernwegen; Suche nach Stichwort oder Heftnummer („K2-15“ findet genau dieses Heft, auch das F-Heft); **Link-Generator** mit QR-Code (lokal erzeugt) für Übung, Stufe, Lernweg, Rundenlänge, `embed`, `lock`, `nichtleser` und die Einstellungen der App (Abweichungen von `settings` als `?vorgabe=` im Format von `core/preset.js`) – angeboten werden nur Werte aus dem Manifest, `REGAL.validate(url)` prüft das, auch die Vorgabe. Links mit Filtern oder `#handbuch=…` öffnen direkt die Lehrkraftansicht.
- Apps mit Manifest, aber ohne gebaute Datei erscheinen ausgegraut („kommt bald“). Das stellt der Build fest (`build.py --index`/`--all`); die Seite selbst greift nie aufs Netz zu.

Dazu gibt es zwei Sammel-ZIPs in `dist/pakete/`.

```
python3 build.py --all --scorm       # Apps, SCORM-Pakete, Übersichtsseite, Sammel-ZIPs
node tests/vorschau.js               # Vorschaubilder dist/vorschau/*.jpg (braucht Playwright), danach:
python3 build.py --index             # nur die Übersichtsseite neu schreiben
node tests/e2e_index.js [--webkit]   # Test der Übersichtsseite (Lehrkraftansicht)
node tests/e2e_regal.js [--webkit]   # Kinderansicht, Zugang, Tabelle, Heftsuche, Link-Generator, ausgegraute Apps
```

- Für das Internet den ganzen Ordner `dist/` hochladen (ohne `texte/`, das sind die Gegenlese-Listen). Die Seite braucht keinen Server-Code.
- Die Vorlage steht in `core/index_template.html`. Apps mit `"index": false` im Manifest (Demo) erscheinen nicht.
- Das Vorschaubild zeigt die erste Übungsform; im Manifest lässt es sich festlegen: `"vorschau": {"modus": "…", "stufe": 2, "seed": 3}`.
- Per Doppelklick geöffnet (`file://`) öffnet der Browser die HTML-Datei, statt sie herunterzuladen; über eine Web-Adresse lädt er sie herunter.

### Erweiterungen (`core/ext.js`)
Eine Erweiterung ergänzt den Ablauf, ohne den Kern zu ändern: `LA.ext.register({ name, start(shell), task(entry, shell), round(summary, shell), resultActions(ctx) })`, alle Haken optional. `resultActions` liefert `{ buttons, primary, back }` für die Ergebnisseite (zusätzliche Knöpfe nach „Noch eine Runde“, Ziel des Zurück-Pfeils). Eingebaute Erweiterungen liegen in `core/erweiterungen/` (`<name>.js`, optional `<name>.css` und `<name>.texts.json`) und kommen in jede App; ohne sie ändert sich nichts. Ein Fehler in einer Erweiterung wird nur protokolliert.

### LearningView (Embed API)
`core/learningview.js` (Protokoll, Speicherstand, Regeln der Einstellungen) und `core/lvui.js` (Ansichten) binden jede App an die [Embed API von LearningView](https://learningview.org/embed-api.php) an. Aktiv nur, wenn LearningView vor dem ersten Skript `window.learningView` setzt und die App eingebettet läuft; sonst ändert sich nichts. Nachrichten gehen nur an `https://learningview.org`, Antworten zählen nur von `window.parent` mit dieser Origin.
- **student:** Stand laden (`getAnswerData`, bis 8 s), dann üben mit einem festen Kind ohne Profilwahl (Lernweg wählt das Kind beim ersten Start, wenn die Aufgabe keinen festlegt). Speichern nach jeder Änderung gebündelt und nacheinander (`saveAnswerData`, auf `"SAVED"` warten), Format `{version:1, app, lp, pdata}`, über 1 MB wird das Protokoll gekürzt (Zähler bleiben). Nach jeder Runde `result.score.scaled` = Anteil ohne Hilfe richtig. Kein localStorage (Arbeitsspeicher, `LA.storage.init(id, false)`), kein Zahnrad, kein QR-Code, keine Links zu anderen Apps.
- **preview:** üben ohne Laden, Speichern und Ergebnis. **studentReview:** Auswertung des Kindes (`teacher.childReport`, nur lesen). **class:** `getClassAnswerData` → Klassentabelle (`teacher.classTable`), Name antippen → Auswertung; Freigabe (`classDataConsentPending`) und Ablehnung werden erklärt, Namen nur als Text.
- **settings:** `<meta name="learningview-settings" content="1">` steht in jeder App. Formular für Übungen, Stufe, Stufe festhalten, Lernweg, Rundenlänge, Nichtleser, App-Einstellungen (gleiche Regeln wie der Kursbaukasten); gespeichert als `appTemplate` = `{version:1, preset:{…}}` im Format von `core/preset.js`, ohne Personendaten. Beim Üben gilt die Vorlage wie eine Vorgabe aus dem Kursbaukasten (eine Vorgabe in der Datei hat Vorrang).
- **Tests:** `node tests/learningview.test.js`, `node tests/e2e_learningview.js [--webkit]` (nachgebautes LearningView-Fenster unter `https://learningview.org`, App im iframe mit `sandbox="allow-scripts"`, kein Netz). Mit echtem LearningView noch nicht geprüft.

### Kursbaukasten (einzelne Übungen für Moodle, LearningView)
`dist/baukasten.html` (aus `core/baukasten/`, gebaut mit `--index`/`--all`): Die Lehrkraft wählt eine App, Übungen, Stufe (optional festgehalten), Lernweg, Rundenlänge, Nichtleser-Modus, App-Einstellungen und die Rundenzahl bis „abgeschlossen“. Daraus entsteht im Browser eine **HTML-Datei**, ein **SCORM-1.2-Paket** (eigenes ZIP ohne Bibliothek, `core/baukasten/lib.js`) oder ein **Link**. Die Seite holt dazu die fertige App-Datei per `fetch` von derselben Adresse, funktioniert also nur online. Verlinkt ist sie nur aus der Lehrkraftansicht (`?app=b6` wählt die App direkt).
- **Vorgabe:** `{ v:1, app, modi?, stufe?, stufeFest?, profil?, runde?, nichtleser?, app_settings?, abschluss?, titel? }`, in der Datei als `var LA_PRESET = …` (direkt nach `LA_DATA`) oder als `?vorgabe=<base64url-JSON>`. `core/preset.js` prüft sie gegen das Manifest (Unbekanntes fällt weg) und überträgt sie auf URL-Parameter, `modesOff`, `settings.app` und Rundenlängen. Mit Vorgabe speichert die App unter `<app-id>~<key>`, die normale App auf dem Gerät bleibt unberührt. Im Lehrkraftbereich sind festgelegte Einstellungen gesperrt.
- **SCORM:** Status `completed` nach `abschluss` Runden (sonst `incomplete`), Punkte wie bisher.
- **Tests:** `node tests/preset.test.js`, `node tests/baukasten.test.js`, `node tests/e2e_baukasten.js [--webkit]` (lokaler Webserver, Downloads, Moodle-Attrappe mit `window.API`).

### Lehrerhandbuch

Das Handbuch stellt jede App mit didaktischem Kern, Hinweisen für den Unterricht und allen Spielvarianten vor, jede Variante mit Bildschirmfoto und didaktischer Funktion. Es gibt drei Ausgaben aus denselben Texten:

- `dist/handbuch/mathe_lernapps_lehrerhandbuch.pdf` – Druckfassung A4 mit Inhaltsverzeichnis und Seitenzahlen
- `dist/handbuch/mathe_lernapps_lehrerhandbuch.docx` – bearbeitbare Fassung (Word, LibreOffice)
- auf der Übersichtsseite: Knopf „Handbuch“ auf jeder Karte und „Lehrerhandbuch: Grundlagen“ oben; Links wie `index.html#handbuch=a3` öffnen das Handbuch einer App direkt

**Texte ändern:** `apps/<app>/handbuch.md` (Abschnitte `## Kern`, `## Unterricht`, dann `## Übung: <modus-id>` für jede Übungsform) und `handbuch/grundlagen.md` (allgemeine Kapitel). Erlaubt sind Absätze, Listen mit `- `, `**fett**` und `` `code` ``. Der Build bricht ab, wenn eine Übungsform ohne Text ist.

**Bilder neu aufnehmen:** `node tests/handbuch_bilder.js [app …]` (nach `. tests/env.local.sh`) schreibt `dist/handbuch/bilder/<app>_<modus>.jpg`. Im Manifest steuert `"handbuchBild": {"<modus>": {"stufe", "seed", "profil", "settings", "klicks"}}` einzelne Bilder.

**Bilder der Grundlagen:** `node tests/handbuch_grundlagen_bilder.js [name …]` spielt in a3 echte Beispielrunden (sechs Beispielkinder) und schreibt 23 Bilder mit orangen Markierungen und Nummern nach `dist/handbuch/bilder/grundlagen_<name>.jpg`. In `handbuch/grundlagen.md` steht ein Bild als eigener Absatz `![① … · ② …](grundlagen_<name>.jpg)`; die Nummern in der Bildunterschrift entsprechen den Markierungen. Fehlt ein Bild, bricht der Build ab. Prüfung: `python3 tests/handbuch_test.py`.

**Bauen:** `python3 build.py --handbuch` erzeugt PDF (Chrome/Chromium, Pfad aus `CHROME_PATH`; Seitenzahlen über `pdftotext`) und DOCX (LibreOffice) und schreibt danach die Übersichtsseite neu. Die Übersichtsseite übernimmt die Handbuchtexte bei jedem `--index` bzw. `--all`.

## Veröffentlichen über GitHub Pages

Veröffentlicht wird aus diesem Repository: `.github/workflows/pages.yml` baut die Seite mit dieser Engine und allen Apps der Sammlung (Grundschule und Sek)
(Checkout von `asbl/mathe-apps-container` samt `apps`-Submodul) und stellt sie unter <https://asbl.github.io/mathe-apps-sek/> bereit –
bei jedem Push auf `main`, wöchentlich nach dem Submodul-Abgleich im Container und manuell (Actions → „Seite veröffentlichen“ → Run workflow,
z. B. nach einem gemergten Apps-PR). Direktlinks und QR-Codes zeigen auf diese Adresse (`--web`).
Einmalig eingeschaltet: Repository → Settings → Pages → Source „GitHub Actions“.


## So meldet sich eine App beim Kern

```js
LA.app = {
  tool(box, ctx) { … },                       // optional: Werkzeugmodus (?werkzeug=1)
  modes: {
    <modusId>: {
      generate(level, lp, rng) → task,         // task: { key, prompt, say?, data, answerType, solution, hints:[{stage:1,text,action},{stage:2,…}], meta:{ab, competence} }
      check(task, answer) → { ok, errorCode? },
      render(stage, task, ctx),                // Aufgabe im Arbeitsbereich darstellen
      applyHint(hint, task, ctx),              // Hilfe 1 / Hilfe 2 (Lösung mit Weg) am Material zeigen
      praise(task) → Text,                     // sachbezogenes Lob
      variant(task, rng, lp) → task,           // Wiederholung in veränderter Form
      example(level, lp, rng) → task,          // gelöstes Beispiel im F-Profil
      label(task) → Text,                      // lesbare Aufgabe für die Auswertung
      resultText(summary) → Text,              // Rückmeldung am Rundenende
      input(el, task, submit, ctx),            // optional: eigene Eingabe statt Ziffernblock; liefert { mark, retry, solution, lock }
      brief(answer, task) → kurz,              // optional: kurze Form der Antwort für das Protokoll
      afterOk(task, ctx, entry),               // optional: nach richtiger Antwort (z. B. aufdecken, nachfragen)
      free(box, ctx)                           // statt Runde: freier Modus (Manifest: "free": true), z. B. Werkzeug oder Partnerspiel
    }
  }
};
```

`answerType: "number"` nutzt den Ziffernblock, `"choice"` Auswahlknöpfe (`task.choices`), alles andere `mode.input`.
`check` darf zusätzlich `praise` (Lobtext zur konkreten Antwort) und `obs` (Beobachtungen wie `ZAEHLT`, auch bei richtiger Antwort) liefern. Mit `tip` (kurzer Satz) benennt die App einen erkannten Fehler schon beim ersten Fehlversuch statt des allgemeinen „Schau noch einmal“.
Kompetenzen, Stufen, Fehlercodes, Heftverweise und App-Einstellungen (`settings` + `settingsInfo` für die Beschriftung im Lehrkraftbereich) stehen im Manifest.
Mit `requiredSettings` (Liste von Schlüsseln) verlangt eine App eine Pflicht-Einstellung: Solange der Wert leer ist, zeigt der Kern statt der Übungen einen Hinweis für das Kind und einen Knopf für die Lehrkraft (Rechenfrage, dann Auswahl aus `settingsInfo.<schlüssel>.options`). Beispiel: B6, Verfahren der Subtraktion.

## Festlegungen im Kern (wo LERNAPPS.md Spielraum lässt)

- **Sterne:** Anteil „ohne Hilfe richtig“ ≥ 90 % → 3, ≥ 70 % → 2, ≥ 40 % → 1. Einmal „Schau noch einmal genau hin“ zählt noch als ohne Hilfe.
- **Wiederholungen** am Rundenende zählen nicht in die Sterne und nicht in die „letzten 10“ für den Stufenaufstieg.
- **Einstufung** (sicher / teilweise sicher / Förderbedarf) aus den letzten 20 Aufgaben je Kompetenz, unter 10 Aufgaben „noch zu wenig Daten“.
- **Hilfe-Knopf:** erstes Tippen Hilfestufe 1, zweites Tippen Lösung mit Weg (zählt als mit Hilfe).
- **Link und QR-Code** (`core/link.js`, `core/qr.js`): Das QR-Symbol in der Kopfzeile (nicht bei `embed=1`) erzeugt einen Direktlink zu Übung, Stufe und Lernweg (`?modus=…&stufe=…&profil=…[&lock=1]`) samt QR-Code, auf Wunsch mit Einstellungen der App: Werte, die von `settings` im Manifest abweichen (Pflicht-Einstellungen immer), gehen als `&vorgabe=` mit (`{v:1, app, app_settings}`, wie beim Kursbaukasten; eigener Speicherbereich), zum Kopieren oder als PNG mit Beschriftung. Ziel ist die eigene Adresse, wenn die App im Netz läuft, sonst `build.WEB` (veröffentlichte Fassung). Der QR-Encoder (Byte-Modus, Versionen 1–40) wird mit `python3 tests/qr_vergleich.py` Modul für Modul gegen die Python-Bibliothek `qrcode` geprüft; die Funktion selbst mit `node tests/e2e_link.js`.
- **Gast-Profil** ist immer vorhanden, damit die App auch ohne angelegte Kinder sofort nutzbar ist. Nach dem Tippen auf „Gast“ wählt das Kind die Stufe (Kleine Schritte, Standard, Forscher); vorgemerkt ist das „Lernprofil Gast“ aus dem Bereich für Lehrkräfte. Die Wahl gilt für die Sitzung. Mit `?profil=…` oder in der Einbettung entfällt sie.
- **Lehrkraftbereich** nutzt 18 px Schrift (dichte Tabellen für Erwachsene); alle Kinderansichten ≥ 20 px.
- **SCORM:** Anbindung nur im SCORM-Paket aktiv; der Arbeitsstand in `cmi.suspend_data` enthält Stufen, Sterne und Kompetenz-Zähler.
- **Layout „side“** (Manifest `"layout": "side"`): Für hohes Material (Hunderter-Rahmen) steht das Material links in voller Höhe, Aufgabe, Eule und Eingabe rechts. Bei Aufgaben mit Ziffernblock oder Auswahl steht die Eule unter dem Material.
- **Breites Layout** (`task.wide = true`): Für breites Material (Zahlenstrahl) geht der Arbeitsbereich über die ganze Breite, die Eingabe steht darunter; im Querformat steht die Anzeige des Ziffernblocks neben den Tasten.
- **Aufgaben-Lücken mit Vorlage:** `LA.inputs.slots(…, templates)` erlaubt beliebige Zeilen wie `33 + 4 = _` oder `_ < 47 < _`.
- **Hochformat:** Der Ziffernblock ist dort breit und flach (5 Spalten), damit das Material mehr Platz hat.
- Laufende Runden werden beim Neuladen nicht fortgesetzt (Profile, Stufen, Sterne und Protokoll bleiben erhalten).

## Erweiterung 1.1: Kern (LERNAPPS_ERWEITERUNG.md, Q1–Q10)

- **Q1 Zahlen bis 1 000 000:** `LA.fmt(n)` schreibt ab fünf Stellen Dreiergruppen mit U+202F (`40 000`), vierstellig ohne Abstand (`4000`); `LA.unfmt`, `LA.PLACES` (E, Z, H, T, ZT, HT, M). Der Ziffernblock gruppiert beim Tippen. Vorlesen: große Zahlen als Zahlwort in Gruppen mit kurzer Pause (`LA.speech.sayNumber`).
- **Einsteigerfreundlich:** `beispiel=1` zeigt vor der ersten Aufgabe jeder Übungsform ein vorgerechnetes Beispiel (wie im F-Profil, auch für Apps ohne eigene `example`-Funktion: eine feste Aufgabe aus `generate`, deren Hilfe 2 den Lösungsweg zeigt). `leise=1` schaltet das automatische Vorlesen ab (Klassenzimmer, Handys; nicht bei Nichtlesern), der Lautsprecherknopf bleibt. Auf Handys im Hochformat weicht das Maskottchen dem Material.
- **Ansichten** (`core/ansicht.js`): `ansicht=kern|ueben|voll` bestimmt, wie viel Rahmen eine App zeigt. Ohne Angabe gilt `voll`.
  - `kern`: Aufgabe, Eingabe, „Richtig.“ / „Noch nicht richtig.“; Tipp und Lösungsweg auf Knopfdruck, keine Wiederholung.
  - `ueben`: dazu Hilfen von selbst, Wiederholung, Fortschrittspunkte und das Beispiel im F-Profil.
  - `voll`: dazu Profil- und Übungsauswahl, Kopfzeile, Figur, Lob, Ton, Sterne und Empfehlungen.

  Einzelne Bausteine lassen sich zuschalten: `ansicht=kern&mit=figur,punkte` (Namen: `LA.ansicht.BAUSTEINE`). In `kern` und `ueben` bleibt es bei der verlinkten Übung (`modus=…`, wie `lock=1`); ohne `modus` erscheint die Übungsauswahl. Wertung und Protokoll je Aufgabe sind in allen Ansichten gleich. Der Rahmen fragt nur `LA.ansicht.an('<baustein>')`. In `kern` ist die Eingabe schon gesperrt (`lock()`), wenn `solution()` aufgerufen wird.
- **Test ohne Rückmeldung:** `rueckmeldung=aus` (mit jeder Ansicht) gibt je Aufgabe einen Versuch und geht sofort zur nächsten. Richtig oder Falsch, Tipps, Beispiel, Wiederholung und Ergebnis erscheinen nicht; Protokoll, `postMessage`, LearningView, SCORM und Erweiterungen erhalten das Ergebnis wie sonst. Die App-Haken `onResult`, `afterOk` und `resultText` laufen dann nicht. Übungen, die schon beim Bearbeiten selbst rückmelden, eignen sich nicht als Test. Kein Prüfungsschutz: Die Lösung steckt weiter in der Datei.
- **Q2 Nichtleser-Modus:** Profilfeld `noread` (true/false) oder automatisch bei `klasse: 1` (Einstellung „noreadK1“, Voreinstellung an); URL-Parameter `nichtleser=1`. Dann wird jede Aufgabe (`task.spoken || task.say || task.prompt`) und jede Rückmeldung vorgelesen, Knöpfe zeigen Symbole (`LA.symLabel`), Übungskacheln haben Bildsymbole (Manifest `icon`, sonst nach Phase) und starten erst beim zweiten Tippen. Texte in `texts.json` dürfen `{ "text": …, "spoken": … }` sein (`LA.t` / `LA.ts`). Fehlt eine deutsche Stimme, zeigt der Lehrkraftbereich einen Hinweis mit Anleitung.
- **Q3 Bilder von symbole.urff.app (CC BY 4.0):** einmalig mit `python3 tools/symbole_holen.py` nach `assets/symbole/` (SVG, sonst PNG ≤ 15 KB, 128 px) samt `manifest.json` (Lizenz, Namensangabe, Änderungen, Freigabe `approved`) und `kontaktbogen.html`. Eine App nennt ihre Bilder im Manifest (`"symbole": ["apfel", …]`); `build.py` bettet nur **freigegebene** ein (höchstens 150 KB je App). `LA.symbol(id)` liefert ein Bild oder `null` (dann zeichnet die App selbst). Namensnennung über ⓘ im Startbildschirm und im Lehrkraftbereich (Reiter „Daten“). Die Apps rufen die Seite nie auf.
- **Q4 Heft-Zuordnung:** `core/hefte.json` (stabile Themen-IDs → aktuelle Heftnummern, erzeugt mit `tools/hefte_bauen.py` aus den Übersichtstabellen). Manifeste nennen nur Themen-IDs (`"K1.zahlen_zerlegen S. 4"`); `LA.hefte.label` zeigt „K1-13 „Zahlen zerlegen und ergänzen“ S. 4“. Klasse 1 und 2 nutzen die neue Nummerierung, die alte steht im Feld `alt`. Umnummerieren = `hefte.json` ändern und neu bauen.
- **Q5 Klasse:** Profilfeld `klasse` (1–4), URL `klasse=…`. Der Startbildschirm zeigt die Stufen der eigenen Klasse und eine darunter („Mehr Stufen“ zeigt alle). Klasse einer Stufe: Feld `klasse`, sonst aus `zr` geschätzt. Neue Stufen können mit `order` vor alten stehen, ohne dass sich IDs ändern.
- **Q6 Mess-Modul** `components/measure.js`: Zeichenblatt (Karo, Punkt, blanko), Kalibrierung je Gerät für alle Apps (übernimmt die aus E4), Längen/Winkel, senkrecht/parallel mit Toleranz, Einrasten, Rückgängig/Wiederholen.
- **Geodreieck** `components/geodreieck.js` (F7, auch für W-F4): Ebene über dem Zeichenblatt, Skala −7 … 0 … 7 cm, Mittelsenkrechte, Parallelen-Linien; ein Finger verschiebt, zwei Finger drehen ohne Sprung (relativ zum Gestenbeginn), Drehgriff, Einrasten an Kante, Mittellinie oder Parallelen-Linie (abschaltbar), Bleistift zeichnet nur entlang der langen Kante. Option `onTap(p)`: kurzes Antippen ohne Bewegung wird weitergegeben (W-F4: Punkt setzen). Gegebene Strecken können `name` (Beschriftung) und `noLen` (ohne Längenangabe) tragen.
- **Gefäße** `components/vessel.js` (E7): Messbecher, Flasche, Tasse, Eimer, Gläser als SVG mit Volumen-Höhe-Tabelle je Form (Querschnitt ∝ Breite²); Skala, animiertes Füllen, `heightFor`/`volumeAt`.
- **Freischalten für alle** (D6): Ein Modus mit `profiles: ["Fuchs"]` und `unlock: "<Einstellung>"` erscheint für alle Lernprofile, wenn die Lehrkraft diese App-Einstellung einschaltet (`engine.modesFor`).
- **Q7 Mehr dazu:** Manifest `related` (App-IDs); Knopf in der Kopfzeile mit relativen Links (nicht eingebettet, nicht im SCORM-Paket).
- **Q8 Begründen ohne Schreiben:** `components/reasons.js` (Bausteine zum Antippen, bei Nichtlesern vorgelesen); `core/recorder.js` Sprachaufnahme bis 30 s, nur wenn eingeschaltet (Voreinstellung aus), bleibt in IndexedDB auf dem Gerät, im Lehrkraftbereich anhörbar und löschbar, nie exportiert.
- **Q9 Taschenrechner** `components/calculator.js`: große Tasten, Gruppierung nach Q1, je Aufgabe ein-/ausschaltbar, Protokoll `usage()`.
- **Q10 Regression:** `node tests/regression.js` startet alle Aufrufe (Modus × Stufe × Lernweg) der Fassung 1.0 aus `tests/fixtures/v1_0/urls.json`, spielt je Standard-Aufruf eine Runde und liest einen gespeicherten Stand 1.0 je App ein. Die Testdaten erzeugt `node tests/regression.js --fixtures` aus dem Commit `abe76e8`. Den Kern prüft zusätzlich `node tests/e2e_kern11.js`.

## Lizenz

Die Lernapps, ihr Quelltext, die Texte, die Maskottchen und Symbole sind gemeinfrei gewidmet nach **CC0 1.0 Universal** (Datei `LICENSE`). Sie dürfen ohne Nachfrage und ohne Namensnennung genutzt, verändert, weitergegeben und in eigene Materialien eingebaut werden, auch kommerziell.

Ausnahmen: Bilder von symbole.urff.app stehen unter **CC BY 4.0** (Namensnennung in jeder App, die sie nutzt; Angaben in `assets/symbole/manifest.json`). Und die eingebettete Schrift: eine Teilmenge von Andika New Basic (SIL International) unter der **SIL Open Font License 1.1** (`assets/fonts/OFL.txt`). Copyright-Hinweis und Lizenztext stecken in den Schriftdateien und damit in jeder gebauten App. Wer die Schrift verändert, muss sie unter der OFL lassen und darf sie nicht „Andika“ nennen.
