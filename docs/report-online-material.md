# report.js: Meldung an einen eigenen Server (Online-Material)

`core/erweiterungen/report.js` ist eine eingebaute Erweiterung (`core/ext.js`) und das einzige Modul mit Netzwerkzugriff. Es ist **opt-in** und nur aktiv,
wenn alle drei Bedingungen gelten:

1. **Code vorhanden** — `#code=XXXX-XXXX` im URL-Fragment (Crockford Base32, 8 Zeichen). Der Code
   wird sofort per `history.replaceState` aus der Adresse entfernt und in `sessionStorage`
   gelegt; danach gilt er für die Sitzung seitenübergreifend.
2. **https-Endpunkt** — entweder `LA.data.build.report` (fest im Build) oder
   `<origin>/api/events`, wenn die App selbst per https ausgeliefert wird.
3. **Nicht im SCORM-Build** (`LA.data.build.scorm` aus) — im LMS-Paket wäre der Endpunkt falsch.

Ohne diese Bedingungen ist `LA.report` ein No-Op: Apps verhalten sich exakt wie bisher
(localStorage/SCORM). `tests/check_dist.py` erlaubt die Netzmuster nur im markierten
`core/erweiterungen/report.js`-Abschnitt und stellt so sicher, dass sonst nirgends Netzwerkcode steht.

## Gesendete Events

| Typ | Inhalt |
| --- | --- |
| `task` | LA.log-Satz aus `engine.js` (`ok`, `hint`, `ms`, `err`, `rep`, …) + `set`/`stunde` aus der URL |
| `round` | `engine.Round.summary()` (`correct`, `total`, `withHelp`, `durationMs`, `pct`, `stars`, `repeats`) |
| `session` | `start` beim App-Start |

Wire-Format: `POST <endpoint>` mit Header `X-Code: <code>`, Body `{events: [{v, id, ts, type, set, stunde, data}]}`.
Beim Schließen (`pagehide`) als `sendBeacon` — dort steht der Code im JSON-Body (Beacons erlauben
keine Header), nie in der URL. Server-seitig wird über die Event-`id` dedupliziert.

Queue: `localStorage` (`om-report-queue`, max. 5000, älteste zuerst verworfen), Batchversand
(200er) alle 2 s und bei `online`, nächtlicher Rest per Beacon. Offline bleibt die Queue stehen.

## Datenschutz

- Der Code steht nie in URL-Query, nie in Logs (nginx loggt ohne `$args`, uvicorn ohne Access-Log).
- Es werden keine Namen/Konten übertragen — der Code ist die einzige Kennung.
- Sprachaufnahmen (`recorder.js`) verlassen das Gerät weiterhin nicht.

## Tests

`node tests/report.test.js` (in `test.sh` und der CI): Code-Parsing/-Entfernung, Inaktiv ohne
Code/http/SCORM, Queueing mit `set`/`stunde`, Flush mit `X-Code`-Header, Retry bei Fehler, Beacon
ohne Code in der URL, Queue-Cap und Persistenz über Neustart.
