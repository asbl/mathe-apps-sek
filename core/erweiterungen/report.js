/* report.js – eingebaute Erweiterung (core/ext.js): optionale Meldung an den Online-Material-Server
   (z. B. material.it-teaching.de), Häkchen je Übungsset, „Nächste Übung“ und „Zurück zu meinen Übungen“.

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

   Queue in localStorage (max. 5000, älteste werden verworfen), Batchversand alle 2 s.
   Netzfehler-Resilienz: bei offline (navigator.onLine === false) oder fehlgeschlagenem Batch
   Retry mit exponentiellem Backoff (2 s → 60 s), außerdem Nachsenden bei „online“ und als
   Beacon bei pagehide. Der Server dedupliziert über die Event-IDs (id), weil ein Beacon nicht
   bestätigt wird. */
(function (g) {
  'use strict';
  const LA = g.LA = g.LA || {};
  const CODE_RE = /^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/;   // Crockford Base32 ohne I L O U
  const MAX_QUEUE = 5000, BATCH = 200, FLUSH_MS = 2000;

  async function storageScope(endpoint, code) {
    if (!g.crypto || !g.crypto.subtle) return null;
    const bytes = new TextEncoder().encode(JSON.stringify([endpoint, code]));
    const digest = await g.crypto.subtle.digest('SHA-256', bytes);
    return 'om:v2:' + Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('') + ':';
  }

  function storageGet(name) {
    try { return report.scope && g.localStorage.getItem(report.scope + name); } catch { return null; }
  }

  function storageSet(name, value) {
    try { if (report.scope) g.localStorage.setItem(report.scope + name, JSON.stringify(value)); } catch {}
  }

  const report = {
    code: null,
    endpoint: null,
    queue: null,
    scope: null,
    ready: null,
    pendingDone: {},
    sending: false,
    kind: null,               // 'klasse' | 'einzeln' — kommt von /api/whoami (async, daher erst später da)
    _timer: null,

    init() {
      if (report.code) return report.ready;
      report.scope = null;
      report.pendingDone = {};
      report.ready = null;
      const b = (LA.data && LA.data.build) || {};
      report.endpoint = b.report ? String(b.report) : g.location && g.location.origin + '/api/events';
      if (!LA.transportWeb.validEndpoint(report.endpoint)) report.endpoint = null;
      const key = report.material ? 'om-code' : 'om-code:' + report.endpoint;
      let code = null;
      const hash = (g.location && g.location.hash) || '';
      const m = /(?:^|[#&])code=([^&]*)/.exec(hash);
      if (m) {
        code = m[1].toUpperCase();
        if (CODE_RE.test(code)) {
          if (report.endpoint && !b.scorm) {
            try { g.sessionStorage && g.sessionStorage.setItem(key, code); } catch {}
          }
          try { g.history && g.history.replaceState && g.history.replaceState(null, '', (g.location.pathname || '/') + (g.location.search || '')); } catch (e) { /* egal */ }
        } else return;
      }
      if (!code) { try { code = (g.sessionStorage && g.sessionStorage.getItem(key)) || null; } catch (e) { code = null; } }
      if (code && CODE_RE.test(code)) report.code = code;
      if (!report.active) return;
      report.queue = [];
      if (g.addEventListener) {
        g.addEventListener('pagehide', () => report._beacon());
        g.addEventListener('online', () => { report.flush(); report._loadKind(); });
      }
      const { endpoint, code: owner, queue } = report;
      report.ready = storageScope(endpoint, owner).catch(() => null).then(scope => {
        if (queue !== report.queue) return;
        report.scope = scope;
        let saved;
        try { saved = JSON.parse(storageGet('queue')); } catch {}
        if (Array.isArray(saved) && saved.length) {
          queue.unshift(...saved.slice(-MAX_QUEUE));
          report.flush();
        }
        if (queue.length) storageSet('queue', queue);
        if (Object.keys(report.pendingDone).length) storageSet('done', report.done());
        report._loadKind();
      });
      return report.ready;
    },

    /** Codetyp vom Server holen (wer bestimmt, wo die Häkchen landen: Klasse -> lokal, einzeln -> UserStorage). */
    async _loadKind() {
      if (!report.active || !g.fetch || !report.material) return;
      try {
        const res = await g.fetch(g.location.origin + '/api/whoami',
          { headers: { 'X-Code': report.code }, redirect: 'error', cache: 'no-store' });
        if (!res || !res.ok) return;
        const who = await res.json();
        if (who && (who.kind === 'klasse' || who.kind === 'einzeln')) {
          report.kind = who.kind;
          if (who.kind === 'einzeln') report._syncDone();   // lokal gemerkte Häkchen einmalig hochladen
        }
      } catch (e) { /* offline: kind bleibt null, Häkchen bleiben lokal */ }
    },

    get material() {
      return !!g.location && report.endpoint === g.location.origin + '/api/events';
    },

    /** Nur https (lokal http://localhost für Entwicklung) und nie im SCORM-Paket. */
    get active() {
      const b = (LA.data && LA.data.build) || {};
      return !!(report.code && LA.transportWeb.validEndpoint(report.endpoint) && !b.scorm);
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
      try { q = JSON.parse(storageGet('weiter') || 'null'); } catch (e) { q = null; }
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
      try { d = JSON.parse(storageGet('done') || '{}'); } catch (e) { d = null; }
      if (!d || typeof d !== 'object' || Array.isArray(d)) d = {};
      for (const [key, value] of Object.entries(report.pendingDone)) {
        if (!d[key] || value.stars >= d[key].stars) d[key] = value;
      }
      return d;
    },
    markDone(setId, summary) {
      if (!report.active || !setId) return;
      const d = report.done(), prev = d[setId] && typeof d[setId] === 'object' ? d[setId] : {};
      const stars = typeof summary.stars === 'number' ? summary.stars : 0;
      if (stars < (prev.stars || 0)) return;          // schlechtere Runde verdrängt den besseren Stand nicht
      d[setId] = { stars, correct: summary.correct, total: summary.total, ts: Math.floor(Date.now() / 1000) };
      report.pendingDone[setId] = d[setId];
      storageSet('done', d);
      if (report.kind === 'einzeln') report._putDone(d);
    },
    _syncDone() {
      const d = report.done();
      if (Object.keys(d).length) report._putDone(d);
    },
    async _putDone(d) {
      if (!report.active || !g.fetch || !report.material) return;
      try {
        await g.fetch(g.location.origin + '/api/userstorage', {
          method: 'PUT', redirect: 'error', headers: { 'Content-Type': 'application/json', 'X-Code': report.code },
          body: JSON.stringify({ key: 'done', value: d }) });
      } catch (e) { /* offline: lokaler Stand bleibt, nächster Sync holt es nach */ }
    },

    _enqueue(type, data) {
      if (!report.active || !report.queue) return;
      const p = report.params();
      report.queue.push({ v: 1, id: 'e' + Date.now().toString(36) + Math.floor(Math.random() * 1e9).toString(36),
        ts: Math.floor(Date.now() / 1000), type: type, set: p.set, stunde: p.stunde, data: data });
      if (report.queue.length > MAX_QUEUE) report.queue.splice(0, report.queue.length - MAX_QUEUE);
      storageSet('queue', report.queue);
      report._schedule();
    },
    _schedule() {
      if (report._timer || !g.setTimeout) return;
      report._timer = g.setTimeout(() => { report._timer = null; report.flush(); }, FLUSH_MS);
    },
    /** Netzfehler: Retry mit exponentiellem Backoff (2 s → … → 60 s), zusätzlich „online"/pagehide/Neustart. */
    _retryLater() {
      if (!g.setTimeout) return;
      report._backoff = Math.min((report._backoff || FLUSH_MS) * 2, 60000);
      if (report._timer) return;
      report._timer = g.setTimeout(() => { report._timer = null; report.flush(); }, report._backoff);
    },
    async flush() {
      await report.ready;
      if (!report.active || !report.queue || !report.queue.length || report.sending) return;
      report.sending = true;
      try {
        while (report.queue.length) {
          if (g.navigator && g.navigator.onLine === false) break;      // offline: auf „online“ warten
          const batch = report.queue.slice(0, BATCH);
          const receipts = await LA.transportWeb.sendBatch(report.endpoint, { 'X-Code': report.code }, batch);
          if (!receipts) break;
          const rejected = batch.filter((event, index) => receipts[index] === 'rejected');
          if (rejected.length) {
            const previous = JSON.parse(storageGet('rejected') || '[]');
            if (!report.scope) break;
            g.localStorage.setItem(report.scope + 'rejected', JSON.stringify(previous.concat(rejected).slice(-MAX_QUEUE)));
            g.console.warn('Nicht angenommene Lernereignisse lokal zurückgestellt:', rejected.length);
          }
          const sent = new Set(batch);
          report.queue = report.queue.filter(event => !sent.has(event));
          storageSet('queue', report.queue);
          report._backoff = 0;                                          // Erfolg: Backoff zurücksetzen
        }
      } catch (e) { /* offline: nächster Versuch per Backoff/„online"/pagehide/Neustart */ }
      report.sending = false;
      if (report.queue && report.queue.length) report._retryLater();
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
      if (!locked || !report.material || !(report.active && report.code)) return null;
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
