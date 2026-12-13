/* erklaerung.js – eingebaute Erweiterung (core/ext.js): Erklärungen zum Durchklicken, Schritt für Schritt mit Vorlesen.
   Eine Erklärung zeigt das Material der App (dieselbe Darstellung wie in den Übungen) und führt in kurzen
   Schritten durch eine Idee, z. B. „Warum ziehe ich beim Ergänzen ganze Spalten ab?“.

   Manifest (Beschreibung, für Übersichten und Verknüpfungen):
     "erklaerungen": [{ "id": "ergaenzen", "title": "…", "modes": ["ergaenzen", …],
                        "errorCodes": { "NUR_SPALTEN_ABGEZOGEN": "falle" } }]
       modes       zu welchen Übungen die Erklärung gehört; die erste davon startet „Jetzt selbst üben“
       errorCodes  Fehlercode → Schritt (id), an dem die Erklärung beginnt, wenn ein Kind genau diesen Fehler macht
   App (Inhalt):
     LA.app.explanations = { <id>: { steps(ctx) → [{ id?, text, spoken?, ask?: { q, options: [{ label, ok? }], yes, no }, … }], mount(stage, ctx) → { show(step, i) } } }
       mount baut das Material einmal auf; show stellt den Zustand des Schritts her (vorwärts wie rückwärts).

   Aufruf: Knopf „Erklärungen“ im Startbildschirm, Knopf „Erklärung ansehen“ in der Rückmeldung bei einem passenden
   Fehler (über den Haken feedback), oder per Adresse: ?erklaerung=<id>[&schritt=<n>]. Die Erklärung liegt als Ebene
   über der Übung; eine laufende Aufgabe bleibt erhalten. Ohne Einträge im Manifest ändert sich nichts. */
(function (g) {
  'use strict';
  const LA = g.LA = g.LA || {};
  const h = (...a) => LA.h(...a), t = (...a) => LA.t(...a);

  const specs = () => (LA.app && LA.app.explanations) || {};
  /** Erklärungen aus dem Manifest, zu denen die App einen Inhalt hat */
  const list = () => ((LA.data.manifest || {}).erklaerungen || []).filter(e => e && e.id && specs()[e.id]);
  const find = id => list().find(e => e.id === id) || null;
  /** Erklärung und Startschritt zu einem Fehlercode (errorCodes als Objekt Code → Schritt oder als Liste) */
  function forError(code, modeId) {
    if (!code) return null;
    const es = list(), mine = es.filter(e => (e.modes || []).includes(modeId));      // Erklärungen der laufenden Übung zuerst
    for (const e of mine.concat(es.filter(e => !mine.includes(e)))) {
      const ec = e.errorCodes || {};
      if (Array.isArray(ec) ? ec.includes(code) : Object.prototype.hasOwnProperty.call(ec, code)) return { meta: e, step: Array.isArray(ec) ? null : ec[code] };
    }
    return null;
  }

  const erk = {
    list, find, forError,
    view: null,              // offene Erklärung (für Tests): { id, i, n, step, close }
    auto: true,              // Schritte automatisch vorlesen (sofern eine Stimme da ist und die Lehrkraft Vorlesen erlaubt)

    /** opts: { start: Schritt-id oder Nummer (0-basiert), shell, from: 'home'|'task'|'link', onClose } */
    open(id, opts) {
      opts = opts || {};
      const meta = find(id), spec = specs()[id];
      if (!meta || !spec) return null;
      if (erk.view) erk.view.close();
      const shell = opts.shell || LA.shell || {};
      const ctx = { t, speech: LA.speech, lp: shell.lp, klasse: shell.klasse, noread: !!shell.noread, explain: true };
      const steps = spec.steps(ctx) || [];
      if (!steps.length) return null;
      let i = 0;
      if (typeof opts.start === 'number') i = Math.max(0, Math.min(steps.length - 1, opts.start));
      else if (opts.start) i = Math.max(0, steps.findIndex(s => s.id === opts.start));

      const answered = {};     // Schritt → gewählte Antwort (−1: übersprungen); beantwortete Fragen bleiben beim Zurückblättern gelöst
      if (opts.from === 'task' && steps[i].ask) answered[i] = -1;       // wer gerade den Fehler gemacht hat, bekommt die Antwort gleich gezeigt
      const stage = h('div', { class: 'stage erk-stage' });
      const text = h('div', { class: 'erk-text', 'aria-live': 'polite' });
      const count = h('span', { class: 'erk-count' });
      const dots = h('nav', { class: 'erk-dots', 'aria-label': t('erk.steps') });
      const speak = () => LA.speech.speak(spoken());
      const autoBtn = h('button', { type: 'button', class: 'ibtn speak erk-auto', 'aria-pressed': String(erk.auto), title: t('erk.auto'), 'aria-label': t('erk.auto'), html: LA.icon('speaker'),
        onclick: () => { erk.auto = !erk.auto; autoBtn.setAttribute('aria-pressed', String(erk.auto)); if (erk.auto) speak(); else LA.speech.stop(); } });
      const prev = LA.symLabel(h('button', { type: 'button', class: 'btn erk-prev', onclick: () => go(i - 1) }), t('erk.prev'), 'back');
      const next = h('button', { type: 'button', class: 'btn btn-primary erk-next', onclick: () => (i < steps.length - 1 ? go(i + 1) : finish()) });
      const close = LA.iconBtn('close', t('erk.close'), () => done(), 'erk-close');
      close.setAttribute('data-esc', '');
      const box = h('section', { class: 'erk', role: 'dialog', 'aria-modal': 'true', 'aria-label': meta.title },
        h('header', { class: 'erk-head' }, h('h2', { class: 'erk-title', text: meta.title }), h('div', { class: 'erk-tools' }, count, autoBtn, close)),
        stage, h('div', { class: 'erk-say' }, LA.feedback.mascot(shell.lp || 'S'), h('div', { class: 'erk-bubble bubble' }, text)),
        h('footer', { class: 'erk-foot' }, prev, dots, next));
      const ov = h('div', { class: 'overlay erk-overlay' }, box);
      const view = spec.mount(stage, ctx) || {};

      // Am Ende: in der Aufgabe zurück, sonst die passende Übung starten (wenn es eine gibt)
      const inTask = shell.screen === 'round';
      const practice = !inTask && shell.session && (meta.modes || []).find(m => (shell.modes ? shell.modes() : []).some(x => x.id === m));
      const lastLabel = inTask ? t('erk.back') : practice ? t('erk.practice') : t('erk.done');
      function finish() {
        done();
        if (practice && shell.startRound) shell.startRound(practice, shell.levelFor(practice));
      }
      function done() {
        LA.speech.stop();
        document.removeEventListener('keydown', onKey, true);
        ov.remove();
        if (erk.view === api) erk.view = null;
        if (opts.onClose) opts.onClose();
      }
      /** Was bei Schritt i gesagt wird: offene Frage, sonst Rückmeldung zur Antwort + Text */
      const asking = () => !!steps[i].ask && answered[i] === undefined;
      const feedbackLine = () => { const a = steps[i].ask, v = answered[i]; return a && v >= 0 ? (a.options[v].ok ? a.yes : a.no) : ''; };
      const spoken = () => (asking() ? steps[i].ask.q : [feedbackLine(), steps[i].spoken || steps[i].text].filter(Boolean).join(' '));
      function fill() {
        const s = steps[i];
        if (asking()) {
          text.replaceChildren(h('p', { class: 'erk-q', text: s.ask.q }),
            h('div', { class: 'erk-opts', role: 'group', 'aria-label': s.ask.q }, s.ask.options.map((o, k) => h('button', { type: 'button', class: 'btn erk-opt', text: o.label, onclick: () => { answered[i] = k; go(i); } }))));
        } else {
          const fb = feedbackLine();
          text.replaceChildren(...(fb ? [h('p', { class: 'erk-fb ' + (s.ask.options[answered[i]].ok ? 'is-ok' : 'is-no'), text: fb })] : []), h('p', { text: s.text }));
        }
      }
      function go(k) {
        i = Math.max(0, Math.min(steps.length - 1, k));
        const s = steps[i];
        if (view.show) view.show(asking() ? steps[Math.max(0, i - 1)] : s, i);       // Frage offen: noch der Zustand davor
        fill();
        count.textContent = t('erk.count', { i: i + 1, n: steps.length });
        prev.disabled = i === 0;
        LA.symLabel(next, i < steps.length - 1 ? t('erk.next') : lastLabel, i < steps.length - 1 ? 'play' : (inTask ? 'back' : practice ? 'play' : 'check'));
        dots.replaceChildren(...steps.map((_, k2) => h('button', { type: 'button', class: 'erk-dot' + (k2 === i ? ' is-now' : k2 < i ? ' is-seen' : ''),
          'aria-label': t('erk.count', { i: k2 + 1, n: steps.length }), 'aria-current': k2 === i ? 'step' : null, onclick: () => go(k2) })));
        Object.assign(api, { i, step: s });
        if (erk.auto) speak(); else LA.speech.stop();
      }
      function onKey(e) {
        if (!ov.isConnected || e.target.closest && e.target.closest('input, select, textarea')) return;
        const k = e.key;
        if (k === 'ArrowRight' || k === 'PageDown') { e.preventDefault(); e.stopPropagation(); if (i < steps.length - 1) go(i + 1); }
        else if (k === 'ArrowLeft' || k === 'PageUp') { e.preventDefault(); e.stopPropagation(); go(i - 1); }
        else if (k === 'Home') { e.preventDefault(); go(0); }
        else if (k === 'End') { e.preventDefault(); go(steps.length - 1); }
      }
      const api = { id, n: steps.length, i, step: null, close: done, go: k => go(k), el: box };
      erk.view = api;
      document.addEventListener('keydown', onKey, true);
      document.body.append(ov);
      go(i);
      next.focus({ preventScroll: true });
      return api;
    }
  };
  LA.erklaerung = erk;

  /** Erklärungen, die zu den Übungen dieser Sitzung passen (oder zu keiner bestimmten Übung gehören) */
  const visible = modes => list().filter(e => !(e.modes || []).length || e.modes.some(m => modes.some(x => x.id === m)));

  LA.ext.register({
    name: 'erklaerung',
    start(shell) {
      if (!list().length) return;
      const q = new URLSearchParams((g.location && g.location.search) || '');
      const id = q.get('erklaerung'), n = parseInt(q.get('schritt'), 10);
      if (id && find(id)) setTimeout(() => erk.open(id, { shell, from: 'link', start: Number.isFinite(n) ? n - 1 : 0 }), 0);   // nach dem ersten Bildschirm
    },
    home({ shell, modes }) {
      const es = visible(modes || []);
      if (!es.length || shell.noread) return null;
      const pick = () => {
        if (es.length === 1) return erk.open(es[0].id, { shell, from: 'home' });
        const body = h('div', { class: 'erk-pick' }, es.map(e => h('button', { type: 'button', class: 'btn erk-open', 'data-erk': e.id, text: e.title,
          onclick: () => { dlg.close(); erk.open(e.id, { shell, from: 'home' }); } })));
        const dlg = shell.dialog({ title: t('erk.home'), body, cls: 'erk-dlg', actions: [{ label: t('erk.cancel'), esc: true }] });
      };
      return LA.symLabel(h('button', { type: 'button', class: 'btn erk-home', onclick: pick }), t('erk.home'), 'info');
    },
    feedback({ shell, res }) {
      const code = res && res.check && res.check.errorCode, hit = forError(code, res.task && res.task.mode);
      if (!hit) return null;
      return [{ label: t('erk.why'), icon: 'info', cls: 'erk-why', inline: true, onclick: () => erk.open(hit.meta.id, { shell, from: 'task', start: hit.step }) }];
    }
  });
})(typeof globalThis !== 'undefined' ? globalThis : this);
