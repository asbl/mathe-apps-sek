/* report.js – eingebaute Erweiterung (core/ext.js): optionale Meldung an den Online-Material-Server
   (z. B. material.it-teaching.de), Häkchen je Übungsset, „Nächste Übung“ und „Zurück zu meinen Übungen“.
   Einziges Modul mit Netzzugriff (tests/check_dist.py lässt nur diesen Abschnitt zu).

   Aktiv nur mit Code: #code=XXXX-XXXX im URL-Fragment. Der Code wird sofort aus der Adresse
   entfernt (history.replaceState) und in sessionStorage gelegt; ab dann gilt er seitenübergreifend
   für dieselbe Sitzung. Ohne Code oder ohne https-Endpunkt bleibt alles wie bisher (localStorage /
   SCORM unverändert) — report() ist dann ein No-Op.

   Gesendet werden: Aufgaben-Events (LA.log-Satz aus engine.js + set/stunde aus der URL),
   Runden-Zusammenfassungen (engine.Round.summary) und Sitzungs-Start. Der Code landet nie in
   URL-Query oder Logs: fetch schickt ihn als Header X-Code, der pagehide-Beacon im JSON-Body
   (sendBeacon erlaubt keine Header); der Server liest beides und loggt keine Bodies.

   Häkchen je Übungsset (markDone, key 'done'): immer im localStorage des Geräts; bei
   Schülercodes (kind='einzeln' aus /api/whoami) zusätzlich als PUT /api/userstorage an den
   Server. Bei Klassencodes antwortet der Server dort mit 403 — der Stand bleibt gerätelokal.

   Queue in localStorage (max. 5000, älteste werden verworfen), Batchversand alle 2 s,
   Nachsenden bei „online" und als Beacon bei pagehide. Der Server dedupliziert über die
   Event-IDs (id), weil ein Beacon nicht bestätigt wird. */
(function (g) {
  'use strict';
  const LA = g.LA = g.LA || {};
  const CODE_RE = /^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/;   // Crockford Base32 ohne I L O U
  const QUEUE_KEY = 'om-report-queue';
  const WEITER_KEY = 'om-weiter:v1';      // Warteschlange der Einstiegsseite: {v:1, liste:[{set,url,titel}]} in empfohlener Reihenfolge
  const DONE_KEY = 'om-done:v1';          // Häkchen je Übungsset: {setId: {stars, correct, total, ts}}
  const MAX_QUEUE = 5000, BATCH = 200, FLUSH_MS = 2000;

  function storageGet(k) { try { return g.localStorage ? g.localStorage.getItem(k) : null; } catch (e) { return null; } }
  function storageSet(k, v) { try { if (g.localStorage) g.localStorage.setItem(k, v); } catch (e) { /* voll/privat: Queue nur im Speicher */ } }

  const report = {
    code: null,
    endpoint: null,
    queue: null,
    sending: false,
    kind: null,               // 'klasse' | 'einzeln' — kommt von /api/whoami (async, daher erst später da)
    _timer: null,

    init() {
      if (report.code) return;
      let code = null;
      const hash = (g.location && g.location.hash) || '';
      const m = /(?:^|[#&])code=([0-9A-Za-z-]+)/.exec(hash);
      if (m) {
        code = m[1].toUpperCase();
        if (CODE_RE.test(code)) {
          try { g.sessionStorage && g.sessionStorage.setItem('om-code', code); } catch (e) { /* egal */ }
          try { g.history && g.history.replaceState && g.history.replaceState(null, '', (g.location.pathname || '/') + (g.location.search || '')); } catch (e) { /* egal */ }
        } else code = null;
      }
      if (!code) { try { code = (g.sessionStorage && g.sessionStorage.getItem('om-code')) || null; } catch (e) { code = null; } }
      if (code && CODE_RE.test(code)) report.code = code;
      const b = (LA.data && LA.data.build) || {};
      if (b.report) report.endpoint = String(b.report);                            // Server-Build kann den Endpunkt fest vorgeben
      else if (g.location && g.location.protocol === 'https:') report.endpoint = g.location.origin + '/api/events';
      else if (g.location && g.location.protocol === 'http:' && /^(localhost|127\.0\.0\.1|\[::1\])/.test(g.location.hostname || ''))
        report.endpoint = g.location.origin + '/api/events';                        // lokale Entwicklung (nie produktiv: http sonst inaktiv)
      if (!report.active) return;
      let q = null;
      try { q = JSON.parse(storageGet(QUEUE_KEY) || '[]'); } catch (e) { q = []; }
      report.queue = Array.isArray(q) ? q : [];
      if (g.addEventListener) {
        g.addEventListener('pagehide', () => report._beacon());
        g.addEventListener('online', () => report.flush());
      }
      report.flush();
      report._loadKind();
    },

    /** Codetyp vom Server holen (wer bestimmt, wo die Häkchen landen: Klasse -> lokal, einzeln -> UserStorage). */
    async _loadKind() {
      if (!report.active || !g.fetch) return;
      try {
        const res = await g.fetch(report.endpoint.replace(/\/api\/events\/?$/, '/api/whoami'),
          { headers: { 'X-Code': report.code } });
        if (!res || !res.ok) return;
        const who = await res.json();
        if (who && (who.kind === 'klasse' || who.kind === 'einzeln')) {
          report.kind = who.kind;
          if (who.kind === 'einzeln') report._syncDone();   // lokal gemerkte Häkchen einmalig hochladen
        }
      } catch (e) { /* offline: kind bleibt null, Häkchen bleiben lokal */ }
    },

    /** Nur https (lokal http://localhost für Entwicklung) und nie im SCORM-Paket. */
    get active() {
      const b = (LA.data && LA.data.build) || {};
      const okScheme = report.endpoint && (report.endpoint.indexOf('https://') === 0
        || (report.endpoint.indexOf('http://') === 0 && /\/\/(localhost|127\.0\.0\.1|\[::1\])(:|$)/.test(report.endpoint)));
      return !!(report.code && okScheme && !b.scorm);
    },

    /** set/stunde aus der URL (vom Zeitstrahl an die App angehängt) — nie der Code. */
    params() {
      const q = new URLSearchParams(g.location ? g.location.search : '');
      return { set: q.get('set'), stunde: q.get('stunde') };
    },

    /** Nächste noch nicht erledigte Übung nach der aktuellen (Warteschlange der Einstiegsseite):
        { url, titel } oder null. Nur Adressen auf demselben Server (beginnen mit „/“, nicht „//“). */
    next() {
      const cur = report.params().set;
      if (!cur) return null;
      let q = null;
      try { q = JSON.parse(storageGet(WEITER_KEY) || 'null'); } catch (e) { q = null; }
      const liste = q && Array.isArray(q.liste) ? q.liste : [];
      const i = liste.findIndex(e => e && e.set === cur);
      if (i < 0) return null;
      const done = report.done();
      for (let j = i + 1; j < liste.length; j++) {
        const e = liste[j];
        if (!e || typeof e.url !== 'string' || !/^\/(?!\/)/.test(e.url)) continue;
        if (e.set && done[e.set] && typeof done[e.set] === 'object') continue;
        return { url: e.url, titel: String(e.titel || '') };
      }
      return null;
    },

    /** Nächste Übung der Einstiegsseite öffnen (Code im Fragment, wie beim Zeitstrahl). */
    goNext(next) {
      if (next && report.code && g.location) g.location.href = g.location.origin + next.url.replace(/#.*$/, '') + '#code=' + encodeURIComponent(report.code);
    },

    /** Zurück zur Einstiegsseite des Online-Materials (Code im Fragment, wird dort sofort wieder entfernt),
        wenn die App online mit Code läuft — auch bei fester Übung (lock). Sonst App-Start. */
    leaveToMaterial(shell) {
      if (report.active && report.code && g.location && /^https?:$/.test(g.location.protocol || '')) {
        g.location.href = g.location.origin + '/#code=' + encodeURIComponent(report.code);
      } else if (shell) shell.showHome();
    },

    task(entry) { report._enqueue('task', entry); },
    round(summary) { report._enqueue('round', summary); },
    session(kind) { report._enqueue('session', { kind }); },

    /* ---------- Häkchen je Übungsset (done) ----------
       Klassencode: Stand liegt im localStorage des Geräts (Einstiegsseite liest ihn von dort).
       Schülercode (kind='einzeln'): zusätzlich ins UserStorage des Servers (PUT /api/userstorage).
       Der beste Stand je Set gewinnt (meiste Sterne). */
    done() {
      let d = null;
      try { d = JSON.parse(storageGet(DONE_KEY) || '{}'); } catch (e) { d = null; }
      return (d && typeof d === 'object' && !Array.isArray(d)) ? d : {};
    },
    markDone(setId, summary) {
      if (!report.active || !setId) return;
      const d = report.done(), prev = d[setId] && typeof d[setId] === 'object' ? d[setId] : {};
      const stars = typeof summary.stars === 'number' ? summary.stars : 0;
      if (stars < (prev.stars || 0)) return;          // schlechtere Runde verdrängt den besseren Stand nicht
      d[setId] = { stars, correct: summary.correct, total: summary.total, ts: Math.floor(Date.now() / 1000) };
      storageSet(DONE_KEY, JSON.stringify(d));
      if (report.kind === 'einzeln') report._putDone(d);
    },
    _syncDone() {
      const d = report.done();
      if (Object.keys(d).length) report._putDone(d);
    },
    async _putDone(d) {
      if (!report.active || !g.fetch) return;
      try {
        await g.fetch(report.endpoint.replace(/\/api\/events\/?$/, '/api/userstorage'), {
          method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-Code': report.code },
          body: JSON.stringify({ key: 'done', value: d }) });
      } catch (e) { /* offline: lokaler Stand bleibt, nächster Sync holt es nach */ }
    },

    _enqueue(type, data) {
      if (!report.active || !report.queue) return;
      const p = report.params();
      report.queue.push({ v: 1, id: 'e' + Date.now().toString(36) + Math.floor(Math.random() * 1e9).toString(36),
        ts: Math.floor(Date.now() / 1000), type: type, set: p.set, stunde: p.stunde, data: data });
      if (report.queue.length > MAX_QUEUE) report.queue.splice(0, report.queue.length - MAX_QUEUE);
      storageSet(QUEUE_KEY, JSON.stringify(report.queue));
      report._schedule();
    },
    _schedule() {
      if (report._timer || !g.setTimeout) return;
      report._timer = g.setTimeout(() => { report._timer = null; report.flush(); }, FLUSH_MS);
    },
    async flush() {
      if (!report.active || !report.queue || !report.queue.length || report.sending) return;
      report.sending = true;
      try {
        while (report.queue.length) {
          const batch = report.queue.slice(0, BATCH);
          const res = await g.fetch(report.endpoint, { method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-Code': report.code },
            body: JSON.stringify({ events: batch }) });
          if (!res || !res.ok) break;                              // offline/Fehler: Queue bleibt stehen
          report.queue.splice(0, batch.length);
          storageSet(QUEUE_KEY, JSON.stringify(report.queue));
        }
      } catch (e) { /* offline: nächster Versuch bei „online"/pagehide/Neustart */ }
      report.sending = false;
    },
    /** pagehide: sendBeacon erlaubt keine Header — der Code steht im Body, nie in der URL. */
    _beacon() {
      if (!report.active || !report.queue || !report.queue.length || !g.navigator || !g.navigator.sendBeacon) return;
      try {
        g.navigator.sendBeacon(report.endpoint, new Blob([JSON.stringify({ code: report.code, events: report.queue.slice(0, BATCH) })], { type: 'application/json' }));
      } catch (e) { /* egal */ }
    }
  };
  LA.report = report;

  /* Anbindung an den Kern (engine/core/ext.js). */
  if (LA.ext) LA.ext.register({
    name: 'report',
    start() { report.init(); report.session('start'); },
    task(entry) { report.task(entry); },
    round(summary) {
      report.round(summary);
      const p = report.params();
      if (p.set) report.markDone(p.set, summary);          // Häkchen je Übungsset (lokal / UserStorage)
    },
    /** Feste Übung (lock) online mit Code: „Nächste Übung“ und „Zurück zu meinen Übungen“ statt App-Start. */
    resultActions({ shell, locked }) {
      if (!locked || !(report.active && report.code)) return null;
      const h = LA.h, t = LA.t, next = report.next(), leave = () => report.leaveToMaterial(shell);
      return {
        primary: true,
        back: leave,
        buttons: [
          next ? h('button', { type: 'button', class: 'btn btn-primary btn-next', onclick: () => report.goNext(next) },
            h('span', { text: t('result.next') }), h('small', { class: 'next-title', text: next.titel })) : null,
          LA.symLabel(h('button', { type: 'button', class: 'btn ' + (next ? '' : 'btn-primary'), onclick: leave }), t('result.back'), 'back')
        ]
      };
    }
  });
})(typeof globalThis !== 'undefined' ? globalThis : this);
