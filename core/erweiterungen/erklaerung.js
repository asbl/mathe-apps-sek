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
   Ohne App-Inhalt (Stufe 2): die Schritte stehen im Manifest unter "schritte" mit Bildern, siehe unten.

   Aufruf: Knopf „Erklärungen“ im Startbildschirm, Knopf „Erklärung ansehen“ in der Rückmeldung bei einem passenden
   Fehler (über den Haken feedback), oder per Adresse: ?erklaerung=<id>[&schritt=<n>]. Die Erklärung liegt als Ebene
   über der Übung; eine laufende Aufgabe bleibt erhalten. Ohne Einträge im Manifest ändert sich nichts. */
(function (g) {
  'use strict';
  const LA = g.LA = g.LA || {};
  const h = (...a) => LA.h(...a), t = (...a) => LA.t(...a);

  const specs = () => (LA.app && LA.app.explanations) || {};
  /** Erklärungen aus dem Manifest, zu denen die App einen Inhalt hat */
  /* ---------- Bilder ohne eigenes Material: "erklaerungen": [{ …, "schritte": [{ id?, text, bild?: [Block], ask? }] }]
     Blöcke: {t, hl?} Zeile · {pkt: [Zeilen, Spalten, k]} Punktefeld, die ersten k Spalten andersfarbig · {zehner: [rot, blau]} Zwanzigerfeld
     {strahl: [min, max, [Zahlen], [[von, bis, Text]]]} · {streifen: [z, n, Text?]} z von n Teilen · {tab: [[Kopf], [Zeile] …], hl?: [[z, s]]}
     {gitter: [breit, hoch, [[x, y]], achse?]} Kästchen, achse: senkrechte Spiegelachse bei x · {saeulen: [[Name, Wert]], hl?: i}
     {karten: [Text], hl?: [i]} · {uhr: [Stunde, Minute]} · {svg: Inhalt, box: [breit, hoch]} ---------- */
  const NS = 'http://www.w3.org/2000/svg';
  function svg(w, h2, inhalt, breit) {
    const s = document.createElementNS(NS, 'svg');
    s.setAttribute('viewBox', `0 0 ${w} ${h2}`); s.setAttribute('class', 'erk-svg'); s.style.width = `min(100%, ${breit || w / 9}rem)`; s.setAttribute('aria-hidden', 'true');
    s.innerHTML = inhalt;
    return s;
  }
  const txt = (x, y, s, cls) => `<text x="${x}" y="${y}" class="erk-b-text ${cls || ''}">${LA.esc(String(s))}</text>`;
  const rect = (x, y, w, h2, cls) => `<rect x="${x}" y="${y}" width="${w}" height="${h2}" rx="2" class="${cls}"/>`;
  const kreis = (x, y, r, cls) => `<circle cx="${x}" cy="${y}" r="${r}" class="${cls}"/>`;
  const BLOCK = {
    t: b => h('p', { class: 'erk-b-zeile' + (b.hl ? ' is-hl' : ''), text: b.t }),
    pkt: ({ pkt: [r, c, k] }) => {
      const x = j => 14 + j * 24 + Math.floor(j / 5) * 8, y = i => 14 + i * 24 + Math.floor(i / 5) * 8;
      let s = '';
      for (let i = 0; i < r; i++) for (let j = 0; j < c; j++) s += kreis(x(j), y(i), 9, k != null && j < k ? 'erk-b-a' : 'erk-b-b');
      return svg(x(c - 1) + 14, y(r - 1) + 14, s);
    },
    zehner: ({ zehner: [a, b] }) => {
      let s = '';
      for (let i = 0; i < 20; i++) { const x = 4 + (i % 10) * 30 + (i % 10 > 4 ? 8 : 0), y = 4 + Math.floor(i / 10) * 32; s += rect(x, y, 28, 28, 'erk-b-feld') + (i < a + b ? kreis(x + 14, y + 14, 11, i < a ? 'erk-b-a' : 'erk-b-b') : ''); }
      return svg(318, 68, s, 30);
    },
    strahl: ({ strahl: [min, max, marken, boegen] }) => {
      const x = v => 30 + (v - min) / (max - min) * 440;
      let s = `<line x1="15" y1="70" x2="488" y2="70" class="erk-b-linie"/>`;
      for (const m of marken) s += `<line x1="${x(m)}" y1="62" x2="${x(m)}" y2="78" class="erk-b-linie"/>` + txt(x(m), 96, LA.fmt(m));
      for (const [v, w, t2] of boegen || []) { const m = (x(v) + x(w)) / 2, hoch = Math.min(46, 16 + Math.abs(x(w) - x(v)) / 4); s += `<path d="M${x(v)} 68 Q${m} ${68 - 2 * hoch} ${x(w)} 68" class="erk-b-bogen"/>` + txt(m, 62 - hoch, t2, 'is-bogen'); }
      return svg(500, 104, s, 44);
    },
    streifen: ({ streifen: [z, n, name] }) => {
      let s = '';
      for (let i = 0; i < n; i++) s += rect(2 + i * 320 / n, 2, 320 / n - 2, 34, i < z ? 'erk-b-a' : 'erk-b-feld');
      return h('div', { class: 'erk-b-streifen' }, svg(324, 38, s, 28), name ? h('span', { text: name }) : null);
    },
    tab: ({ tab, hl }) => h('table', { class: 'erk-b-tab' }, h('tbody', {}, tab.map((z, i) => h('tr', {}, z.map((v, j) => h(i ? 'td' : 'th', { class: (hl || []).some(p => p[0] === i && p[1] === j) ? 'is-hl' : '', text: String(v) })))))),
    gitter: ({ gitter: [w, hoch, voll, achse] }) => {
      let s = '';
      for (let y = 0; y < hoch; y++) for (let x = 0; x < w; x++) s += rect(2 + x * 28, 2 + y * 28, 28, 28, (voll || []).some(p => p[0] === x && p[1] === y) ? 'erk-b-voll' : 'erk-b-feld');
      if (achse != null) s += `<line x1="${2 + achse * 28}" y1="0" x2="${2 + achse * 28}" y2="${hoch * 28 + 4}" class="erk-b-achse"/>`;
      return svg(w * 28 + 4, hoch * 28 + 4, s);
    },
    saeulen: ({ saeulen, hl }) => {
      const max = Math.max(...saeulen.map(x => x[1])), b = 64;
      return svg(saeulen.length * b + 8, 150, saeulen.map(([n, v], i) => { const hh = v / max * 100; return rect(14 + i * b, 120 - hh, b - 20, hh, hl === i ? 'erk-b-a' : 'erk-b-b') + txt(14 + i * b + (b - 20) / 2, 114 - hh, LA.fmt(v)) + txt(14 + i * b + (b - 20) / 2, 140, n); }).join('') + `<line x1="4" y1="120" x2="${saeulen.length * b + 4}" y2="120" class="erk-b-linie"/>`);
    },
    karten: ({ karten, hl }) => h('div', { class: 'erk-b-karten' }, karten.map((k, i) => h('span', { class: (hl || []).includes(i) ? 'is-hl' : '', text: String(k) }))),
    uhr: ({ uhr: [hh, m] }) => {
      const p = (winkel, l) => [80 + Math.sin(winkel) * l, 80 - Math.cos(winkel) * l];
      let s = kreis(80, 80, 76, 'erk-b-feld');
      for (let i = 1; i <= 12; i++) { const [x, y] = p(i * Math.PI / 6, 62); s += txt(x, y + 5, i); }
      const [hx, hy] = p((hh % 12 + m / 60) * Math.PI / 6, 36), [mx, my] = p(m * Math.PI / 30, 54);
      return svg(160, 160, s + `<line x1="80" y1="80" x2="${hx}" y2="${hy}" class="erk-b-kurz"/><line x1="80" y1="80" x2="${mx}" y2="${my}" class="erk-b-lang"/>`, 10);
    },
    svg: b => svg(b.box[0], b.box[1], b.svg)
  };
  const zeichne = bloecke => (bloecke || []).map(b => BLOCK[Object.keys(BLOCK).find(k => b[k] !== undefined)](b));
  /** Inhalt direkt aus dem Manifest, wenn die App nichts Eigenes mitbringt */
  const ausManifest = e => ({ steps: () => e.schritte, mount: stage => { const box = h('div', { class: 'erk-bild' }); stage.append(box); return { show: s => box.replaceChildren(...zeichne(s.bild)) }; } });
  const spec = e => specs()[e.id] || (e.schritte ? ausManifest(e) : null);
  const list = () => ((LA.data.manifest || {}).erklaerungen || []).filter(e => e && e.id && spec(e));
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
      const meta = find(id), inhalt = meta && spec(meta);
      if (!inhalt) return null;
      if (erk.view) erk.view.close();
      const shell = opts.shell || LA.shell || {};
      const ctx = { t, speech: LA.speech, lp: shell.lp, klasse: shell.klasse, noread: !!shell.noread, explain: true };
      const steps = inhalt.steps(ctx) || [];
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
      const view = inhalt.mount(stage, ctx) || {};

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

  /** Öffnet die Erklärung(en) vom Startbildschirm: direkt bei einer, sonst als Auswahl-Dialog. */
  const openHome = (shell, es) => {
    if (es.length === 1) return erk.open(es[0].id, { shell, from: 'home' });
    let dlg;
    const body = h('div', { class: 'erk-pick' }, es.map(e => h('button', { type: 'button', class: 'btn erk-open', 'data-erk': e.id, text: e.title,
      onclick: () => { dlg.close(); erk.open(e.id, { shell, from: 'home' }); } })));
    dlg = shell.dialog({ title: t('erk.home'), body, cls: 'erk-dlg', actions: [{ label: t('erk.cancel'), esc: true }] });
  };

  LA.ext.register({
    name: 'erklaerung',
    start(shell) {
      if (!list().length) return;
      const q = new URLSearchParams((g.location && g.location.search) || '');
      const id = q.get('erklaerung'), n = parseInt(q.get('schritt'), 10);
      if (id && find(id)) setTimeout(() => erk.open(id, { shell, from: 'link', start: Number.isFinite(n) ? n - 1 : 0 }), 0);   // nach dem ersten Bildschirm
      // Knopf in die Titelleiste statt neben „Los“: Der Startbildschirm füllt seine Höhe exakt aus, und ein
      // Knopf neben „Los“ nähme dem Stufenwähler die Breite — die Stufen brächen um und der Bildschirm liefe
      // über (gemessen bei 1024×768). renderHeader umhüllen, damit der Knopf auch nach Neu-Rendern der
      // Titelleiste (z. B. Sound umschalten) erhalten bleibt; setScreen setzt shell.screen vor renderHeader.
      const renderHeader = shell.renderHeader;
      shell.renderHeader = function (opts) {
        const r = renderHeader.call(this, opts);
        if (shell.screen === 'home' && !shell.noread) {
          const right = shell.header && shell.header.querySelector('.top-right');
          const es = visible(shell.modes());
          if (right && es.length && !right.querySelector('.erk-home')) {
            right.append(h('button', { type: 'button', class: 'top-btn erk-home', title: t('erk.home'), 'aria-label': t('erk.home'), onclick: () => openHome(shell, es) },
              h('span', { class: 'erk-home-sym', 'aria-hidden': 'true', html: LA.icon('info') }), h('span', { class: 'erk-home-text', text: t('erk.home') })));
          }
        }
        return r;
      };
    },
    home({ shell, modes }) {
      // Bewusst kein Knopf neben „Los“: Der Knopf sitzt in der Titelleiste (siehe start-Hook).
      return null;
    },
    feedback({ shell, res }) {
      const code = res && res.check && res.check.errorCode, hit = forError(code, res.task && res.task.mode);
      if (!hit) return null;
      return [{ label: t('erk.why'), icon: 'info', cls: 'erk-why', inline: true, onclick: () => erk.open(hit.meta.id, { shell, from: 'task', start: hit.step }) }];
    }
  });
})(typeof globalThis !== 'undefined' ? globalThis : this);
