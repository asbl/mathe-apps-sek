# report.js: Meldung an einen eigenen Server (Online-Material)

`core/erweiterungen/report.js` ist der Material-Adapter. `transport.web.js` überträgt Ereignisse.
Der Adapter ist **opt-in** und nur aktiv,
wenn alle drei Bedingungen gelten:

1. **Code vorhanden** — `#code=XXXX-XXXX` im URL-Fragment (Crockford Base32, 8 Zeichen). Der Code
   wird sofort per `history.replaceState` aus der Adresse entfernt und in `sessionStorage`
   gelegt; danach gilt er für die Sitzung seitenübergreifend.
2. **https-Endpunkt** — entweder `LA.data.build.report` (fest im Build) oder
   `<origin>/api/events`, wenn die App selbst per https ausgeliefert wird.
3. **Nicht im SCORM-Build** (`LA.data.build.scorm` aus) — im LMS-Paket wäre der Endpunkt falsch.

Ohne diese Bedingungen ist `LA.report` ein No-Op: Apps verhalten sich exakt wie bisher
(localStorage/SCORM). `tests/check_dist.py` nimmt nur den genauen Quelltext dieser zwei Module
von der Netzprüfung aus. Weitere Netzwerkaufrufe in Apps sind nicht erlaubt.

## Gesendete Events

| Typ | Inhalt |
| --- | --- |
| `task` | LA.log-Satz aus `engine.js` (`ok`, `hint`, `ms`, `err`, `rep`, …) + `set`/`stunde` aus der URL |
| `round` | `engine.Round.summary()` (`correct`, `total`, `withHelp`, `durationMs`, `pct`, `stars`, `repeats`) |
| `session` | `start` beim App-Start |

Wire-Format: `POST <endpoint>` mit Header `X-Code: <code>`, Body `{events: [{v, id, ts, type, set, stunde, data}], receipts: true}`.
Beim Schließen (`pagehide`) als `sendBeacon` — dort steht der Code im JSON-Body (Beacons erlauben
keine Header), nie in der URL. Server-seitig wird über die Event-`id` dedupliziert.

`receipts` enthält in Eingabereihenfolge `accepted`, `duplicate` oder `rejected`. Nur eindeutig
bestätigte Stapel verlassen die Warteschlange. Abgelehnte Einträge landen im lokalen Speicher
`rejected`. Bei alten Servern genügt die Summe aus `accepted` und `duplicate`, wenn sie der
Stapelgröße entspricht und `rejected` null ist. Ein Beacon bestätigt nichts.

## Andere Webseiten

`core/erweiterungen/transport.web.js` kann einzeln eingebunden werden. Es enthält keine
Navigation, Kennungen, Speicherzugriffe oder automatischen Aufrufe. Die aufrufende Seite bestimmt
Ziel und Authentifizierung; die Adresse nicht aus URL-Parametern übernehmen.

```js
const receipts = await LA.transportWeb.sendBatch(endpoint, { 'X-Session': sessionId }, events);
```

Nur HTTPS oder lokale Entwicklung über HTTP, keine Weiterleitungen. Bei Netzwerkfehlern oder
ungültigem JSON kann das Promise fehlschlagen, bei fehlender Bestätigung ist das Ergebnis `null`.
In beiden Fällen die Ereignisse behalten. `whoami`, `userstorage` und Zurück-Navigation bleiben
auf den lokalen Materialdienst unter `/api/events` beschränkt.

## Speicher und Umstellung

`await LA.report.init()` wartet auf den Speicherbereich. Der Präfix ist `om:v2:` plus SHA-256
von `JSON.stringify([endpoint, code])` als Hex und `:`. `queue`, `rejected`, `done` und `weiter`
liegen darunter. Die Warteschlange hält maximal 5000 Ereignisse, überträgt bis zu 200 pro Anfrage
und versucht es nach zwei Sekunden, bei `online` und beim nächsten Start erneut. Ohne Web Crypto
bleibt der Zustand im Speicher. Die Trennung ist keine Verschlüsselung oder Zugriffsgrenze für
andere Skripte derselben Herkunft. Ein gemeinsamer Klassencode trennt keine Kinder voneinander.

Die vorherigen globalen Speicherstände lassen sich nicht sicher zuordnen und werden nie importiert.
Zuerst den neuen Container und den abwärtskompatiblen Server bereitstellen. Dann Apps neu bauen
und zusammen mit dem neuen Zeitstrahl austauschen. Alte HTML-Dateien verwenden weiterhin die alten
Schlüssel. Lokale Klassenstände erscheinen nach der Umstellung leer, Einzelstände bleiben serverseitig.

## Datenschutz

- Der Code steht nie in URL-Query, nie in Logs (nginx loggt ohne `$args`, uvicorn ohne Access-Log).
- Es werden keine Namen/Konten übertragen — der Code ist die einzige Kennung.
- Sprachaufnahmen (`recorder.js`) verlassen das Gerät weiterhin nicht.

## Tests

`node tests/report.test.js` (in `test.sh` und der CI): Code-Parsing/-Entfernung, Inaktiv ohne
Code/http/SCORM, Queueing mit `set`/`stunde`, Flush mit `X-Code`-Header, Retry bei Fehler, Beacon
ohne Code in der URL, Queue-Cap und Persistenz über Neustart.
