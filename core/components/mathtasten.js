/* mathtasten.js – Modul „mathtasten“: Bildschirmtastatur für Formeln und die Eingabe von Gleichungslösungen
   (Manifest: "components": ["mathtasten"]). Kommt ohne Fremdbibliothek aus.

     new LA.MathTasten(entry, opts)            Tastenfeld mit großer OK-Taste; Schnittstelle wie LA.Numpad (confirm, off, destroy)
         opts.satz      'zahl' (Ziffern, Komma, Minus, ±) oder 'term' (dazu Bruch, Hochzahl, Wurzel, Klammern …)
         opts.dazu      zusätzliche Tasten, z. B. ['ehoch', 'ln', 'y', 'pi']   (Namen: siehe TASTEN)
         opts.ohne      weggelassene Tasten, z. B. ['wurzel', 'gleich']
         opts.onTaste   (name, taste) => …   name aus TASTEN
         opts.onOk      () => …
         opts.tastatur  true: Ziffern, Komma, Minus, Löschen und Enter auch über die echte Tastatur
     LA.inputs.loesungen(entry, submit, opts)  „x = ▢“ nach dem Vertrag von inputs.js { mark, retry, solution, lock }
         opts.variable  Name der Unbekannten (Standard x)
         opts.mehrere   true: Knopf „weitere Lösung“, ±-Taste und Knopf „keine Lösung“. Die Eingabe beginnt immer mit
                        einer Lücke, damit sie die Anzahl der Lösungen nicht verrät.
         opts.markEl    Element für die Rückmeldefarbe (Standard: die Lücken)
       Antwort an submit(): Text wie „x = 3“, „x = -4; x = 4“, „x = ±4“ oder „keine“.
     LA.inputs.luecken(entry, felder, submit, opts)  gemeinsame Zahlentastatur für beliebig angeordnete Lücken (Knöpfe, die die
                        App selbst in ihre Formel, ihren Baum … gesetzt hat; aria-label ist der Name der Lücke)
         opts.max       höchstens so viele Zeichen je Lücke (Standard 9)
         opts.bereit    () => boolean: weitere Bedingung vor dem Abschicken, z. B. eine getroffene Auswahl
         opts.onTippen  (i) => …  nach jeder Änderung der Lücke i
       Erlaubt sind Dezimalzahlen und Brüche („−2“, „0,4“, „3/5“, „0,32/0,5“). submit() bekommt die Texte aller Lücken, unvollständige
       Eingaben werden nicht abgeschickt. Liefert { werte, retry, setze(liste), lock }; mark() und solution() ergänzt die App.
     LA.inputs.luecken.lies(text)              Zahl zu einem solchen Text, sonst NaN */
(function (g) {
  'use strict';
  const LA = g.LA = g.LA || {};
  const h = (...a) => LA.h(...a);
  const MINUS = '−';
  // Texte des Moduls; eine App kann sie in ihrer texts.json überschreiben
  const texte = LA.data && (LA.data.texts = LA.data.texts || {});
  for (const [k, v] of Object.entries({
    'mt.del': 'Löschen', 'mt.links': 'nach links', 'mt.rechts': 'nach rechts', 'mt.minus': 'minus', 'mt.mal': 'mal', 'mt.pm': 'plus oder minus',
    'mt.komma': 'Komma', 'mt.bruch': 'Bruch', 'mt.quadrat': 'hoch zwei', 'mt.hoch': 'hoch', 'mt.wurzel': 'Wurzel', 'mt.ehoch': 'e hoch',
    'mt.gleich': 'ist gleich', 'mt.plus': 'plus', 'mt.auf': 'Klammer auf', 'mt.zu': 'Klammer zu', 'mt.pi': 'Pi',
    'lo.mehr': '+ weitere Lösung', 'lo.keine': 'keine Lösung', 'lo.luecke': 'Lösung {n}'
  })) if (texte && texte[k] == null) texte[k] = v;
  const T = (k, v) => LA.t(k, v);

  const L = '<i class="mt-l"></i>';                      // leeres Kästchen auf der Taste
  /* name: [Beschriftung (HTML), Textschlüssel fürs Vorlesen, Gruppe] */
  const TASTEN = {
    komma: [',', 'mt.komma', 'z'], minus: [MINUS, 'mt.minus', 'o'], plus: ['+', 'mt.plus', 'o'], mal: ['·', 'mt.mal', 'o'], pm: ['±', 'mt.pm', 'o'],
    gleich: ['=', 'mt.gleich', 'o'], auf: ['(', 'mt.auf', 'o'], zu: [')', 'mt.zu', 'o'],
    bruch: ['<span class="mt-bruch">' + L + L + '</span>', 'mt.bruch', 'f'], quadrat: ['<i>x</i><sup>2</sup>', 'mt.quadrat', 'f'],
    hoch: ['<i>x</i><sup>' + L + '</sup>', 'mt.hoch', 'f'], wurzel: ['√' + L, 'mt.wurzel', 'f'], ehoch: ['e<sup>' + L + '</sup>', 'mt.ehoch', 'f'],
    ln: ['ln', null, 'f'], sin: ['sin', null, 'f'], cos: ['cos', null, 'f'], pi: ['π', 'mt.pi', 'f'],
    del: ['⌫', 'mt.del', 'n'], links: ['←', 'mt.links', 'n'], rechts: ['→', 'mt.rechts', 'n']
  };
  for (const d of '0123456789') TASTEN[d] = [d, null, 'z'];
  for (const v of ['x', 'y', 'z', 'a', 'b', 'k', 't']) TASTEN[v] = ['<i>' + v + '</i>', null, 'o'];

  const SAETZE = {
    zahl: { spalten: 4, tasten: ['7', '8', '9', 'del', '4', '5', '6', 'minus', '1', '2', '3', 'pm', '0', 'komma'] },
    term: { spalten: 5, tasten: ['7', '8', '9', 'bruch', 'del', '4', '5', '6', 'quadrat', 'hoch', '1', '2', '3', 'wurzel', 'mal',
      '0', 'komma', 'x', 'plus', 'minus', 'auf', 'zu', 'gleich', 'links', 'rechts'] }
  };
  /** Tastenliste eines Satzes – zusätzliche Tasten stehen vor den Pfeilen bzw. am Ende */
  function auswahl(opts) {
    const satz = SAETZE[opts.satz || 'zahl'], ohne = opts.ohne || [], dazu = (opts.dazu || []).filter(n => !satz.tasten.includes(n));
    const liste = satz.tasten.filter(n => !ohne.includes(n)), i = liste.indexOf('links');
    if (satz === SAETZE.zahl && ohne.includes('pm') && liste.includes('komma')) liste.push(liste.splice(liste.indexOf('0'), 1)[0]);      // Komma rückt neben die 3, die 0 bleibt unten links
    liste.splice(i < 0 ? liste.length : i, 0, ...dazu);
    const fremd = liste.find(n => !TASTEN[n]);
    if (fremd) throw new Error('MathTasten: unbekannte Taste ' + fremd);
    return liste;
  }

  class MathTasten {
    constructor(container, opts) {
      this.o = Object.assign({ satz: 'zahl' }, opts);
      this.mode = 'input';                             // 'input' | 'confirm' | 'off'
      const satz = SAETZE[this.o.satz], namen = auswahl(this.o);
      this.keys = {};
      const feld = h('div', { class: 'mt-keys mt-' + satz.spalten });
      for (const name of namen) {
        const [html, sprich, gruppe] = TASTEN[name];
        const b = h('button', { type: 'button', class: 'mt-key mt-g' + gruppe, 'data-taste': name, 'aria-label': sprich ? T(sprich) : name,
          onclick: () => { if (this.mode === 'input') this.o.onTaste(name, b); } });
        b.innerHTML = html;                            // feste Beschriftung aus TASTEN
        b.addEventListener('pointerdown', e => e.preventDefault());      // Fokus und Cursor bleiben im Eingabefeld
        this.keys[name] = b;
        feld.append(b);
      }
      this.ok = h('button', { type: 'button', class: 'mt-key mt-ok', onclick: () => this.submit() });
      this.ok.addEventListener('pointerdown', e => e.preventDefault());
      LA.symLabel(this.ok, T('np.ok'), 'check');
      const rest = namen.length % satz.spalten;        // OK füllt die letzte Zeile auf, wenn dort mindestens zwei Plätze frei sind
      this.ok.style.gridColumn = rest && satz.spalten - rest >= 2 ? 'span ' + (satz.spalten - rest) : '1 / -1';
      feld.append(this.ok);
      this.el = h('div', { class: 'mathtasten' }, feld);
      container.append(this.el);
      this._key = e => this.onKey(e);
      if (this.o.tastatur) document.addEventListener('keydown', this._key);
    }
    submit() {
      if (this.mode === 'off') return;
      if (this.mode === 'confirm') { if (this.onConfirm) this.onConfirm(); return; }
      this.o.onOk();
    }
    setMode(mode) { this.mode = mode; for (const n in this.keys) this.keys[n].disabled = mode !== 'input'; this.ok.disabled = mode === 'off'; this.el.dataset.mode = mode; }
    /** nach der Rückmeldung: OK trägt label („Weiter“, „Verstanden“) – aufgerufen von der Shell wie beim Ziffernblock */
    confirm(label, fn, icon) { this.setMode('confirm'); this.onConfirm = fn; LA.symLabel(this.ok, label, icon || 'play'); this.ok.focus({ preventScroll: true }); }
    off() { this.setMode('off'); }
    onKey(e) {
      if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('.overlay')) return;
      const t = e.target;
      if (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable)) return;
      const name = /^[0-9]$/.test(e.key) ? e.key : { ',': 'komma', '.': 'komma', '-': 'minus', '±': 'pm', Backspace: 'del', Delete: 'del' }[e.key];
      if (name && this.keys[name]) { if (this.mode === 'input') this.o.onTaste(name, this.keys[name]); e.preventDefault(); } else if (e.key === 'Enter') {
        if (t && t.tagName === 'BUTTON' && t !== this.ok && !t.closest('.mathtasten') && !t.classList.contains('mt-luecke')) return;      // Enter auf anderem Knopf
        this.submit();
        e.preventDefault();
      }
    }
    destroy() { document.removeEventListener('keydown', this._key); this.el.remove(); }
  }
  MathTasten.auswahl = auswahl;
  LA.MathTasten = MathTasten;

  /* ---------- Lösungen einer Gleichung ---------- */
  const TIEF = '₁₂₃₄';
  /** Tastendruck in einer Zahlenlücke: neuer Text („−“ nur vorn, ± nur vorn, ein Komma, höchstens 7 Zeichen) */
  function tippe(text, name) {
    if (name === 'del') return text.slice(0, -1);
    if (name === 'minus' || name === 'pm') {
      const z = name === 'pm' ? '±' : MINUS, rest = text.replace(/^[−±]/, '');
      return text[0] === z ? rest : z + rest;          // noch einmal tippen nimmt das Vorzeichen zurück
    }
    if (text.length >= 7) return text;
    if (name === 'komma') return /\d$/.test(text) && !text.includes(',') ? text + ',' : text;
    return /^[−±]?0$/.test(text) ? text.slice(0, -1) + name : text + name;
  }

  function loesungen(entry, submit, opts) {
    const o = Object.assign({ variable: 'x', mehrere: false }, opts);
    const box = h('div', { class: 'slots mt-loesungen' }), zeilen = h('div', { class: 'mt-zeilen' });
    box.append(zeilen);
    let felder = [], aktiv = null, neu = false, zu = false;
    const nummern = () => felder.forEach((f, i) => {
      f.name.innerHTML = '<i>' + LA.esc(o.variable) + '</i>' + (felder.length > 1 ? TIEF[i] : '') + ' =';
      f.el.setAttribute('aria-label', T('lo.luecke', { n: i + 1 }) + (f.text ? ': ' + f.text : ''));
    });
    const zeige = f => { f.el.textContent = f.text; box.classList.remove('fb-ok', 'fb-again'); nummern(); };
    const waehle = f => { if (zu) return; aktiv = f; neu = !!f.text; felder.forEach(x => x.el.classList.toggle('is-active', x === f)); };
    function dazu() {
      const f = { text: '', name: h('span', { class: 'slot-op' }) };
      f.el = h('button', { type: 'button', class: 'slot mt-luecke', onclick: () => waehle(f) });
      f.zeile = h('div', { class: 'slot-row' }, f.name, f.el);
      felder.push(f); zeilen.append(f.zeile); nummern(); waehle(f);
      if (mehr) mehr.disabled = felder.length >= TIEF.length;
      return f;
    }
    function weg(f) { const i = felder.indexOf(f); felder.splice(i, 1); f.zeile.remove(); nummern(); waehle(felder[Math.max(0, i - 1)]); if (mehr) mehr.disabled = false; }
    let mehr = null, keine = null;
    if (o.mehrere) {
      mehr = h('button', { type: 'button', class: 'btn mt-mehr', text: T('lo.mehr'), onclick: () => { const leer = felder.find(f => !f.text); if (leer) waehle(leer); else dazu(); } });
      keine = h('button', { type: 'button', class: 'btn mt-keine', text: T('lo.keine'), onclick: () => submit('keine') });
      box.append(h('div', { class: 'mt-knoepfe' }, mehr, keine));
    }
    entry.append(box);
    const pad = new MathTasten(entry, {
      satz: 'zahl', ohne: o.mehrere ? [] : ['pm'], tastatur: true,
      onTaste: name => {
        if (name === 'del' && !aktiv.text && felder.length > 1) return weg(aktiv);
        if (neu && (name === 'minus' || name === 'pm')) {      // gewählte Lücke: Vorzeichen setzen, die nächste Ziffer überschreibt die Zahl
          aktiv.text = (name === 'pm' ? '±' : MINUS) + aktiv.text.replace(/^[−±]/, '');
          neu = 'zahl';
        } else {
          if (neu && /^\d$/.test(name)) aktiv.text = neu === 'zahl' ? aktiv.text[0] : '';
          neu = false;
          aktiv.text = tippe(aktiv.text, name);
        }
        zeige(aktiv);
      },
      onOk: () => {
        const unfertig = felder.find(f => f.text && !/\d$/.test(f.text));
        const voll = felder.filter(f => f.text);
        if (unfertig || !voll.length) {
          const f = unfertig || felder[0];
          waehle(f); neu = false;
          f.el.classList.remove('mt-nudge'); void f.el.offsetWidth; f.el.classList.add('mt-nudge');
          return;
        }
        submit(voll.map(f => o.variable + ' = ' + f.text.replace(MINUS, '-')).join('; '));
      }
    });
    dazu();
    if (LA.shell) LA.shell.numpad = pad;               // Shell setzt „Weiter“ auf die OK-Taste und räumt auf
    const mark = k => { const el = o.markEl || box; el.classList.remove('fb-ok', 'fb-again'); if (k) el.classList.add('fb-' + k); };
    return {
      mark,
      retry: () => { neu = !!aktiv.text; },
      /** Lösung eintragen: Zahl oder Liste (leer: keine Lösung) */
      solution: werte => {
        const liste = [...new Set([].concat(werte))];
        mark('');
        while (felder.length > Math.max(1, liste.length)) weg(felder[felder.length - 1]);
        while (felder.length < liste.length) dazu();
        felder.forEach((f, i) => { f.text = liste.length ? String(liste[i]).replace('-', MINUS).replace('.', ',') : ''; zeige(f); });
        if (keine) keine.classList.toggle('is-sel', !liste.length);
      },
      lock: () => { zu = true; for (const f of felder) { f.el.disabled = true; f.el.classList.remove('is-active'); } if (mehr) { mehr.hidden = true; keine.disabled = true; } }
    };
  }
  loesungen.tippe = tippe;

  /* ---------- Lücken in eigener Anordnung ---------- */
  function lies(text) {
    const teile = String(text).split('/');
    if (teile.length > 2 || !teile.every(s => /^[−-]?\d+(,\d+)?$/.test(s))) return NaN;
    const [z, n] = teile.map(s => Number(s.replace(MINUS, '-').replace(',', '.')));
    return teile.length === 2 ? (n ? z / n : NaN) : z;
  }
  /** Tastendruck in einer Lücke; neu: Die Lücke wurde gerade gewählt, die Eingabe beginnt von vorn */
  function tippeBruch(s, name, neu, max) {
    if (name === 'minus') return neu ? MINUS : s[0] === MINUS ? s.slice(1) : MINUS + s;      // Vorzeichen auch nachträglich
    if (name === 'del') return s.slice(0, -1);
    if (neu) s = '';
    if (s.length >= max) return s;
    if (name === 'bruch') return /\d$/.test(s) && !s.includes('/') ? s + '/' : s;
    if (name === 'komma') return /(^|\/|−)\d+$/.test(s) ? s + ',' : s;
    return s + name;
  }
  function luecken(entry, felder, submit, opts) {
    const o = Object.assign({ max: 9 }, opts), werte = felder.map(() => ''), namen = felder.map(f => f.getAttribute('aria-label') || '');
    let aktiv = 0, neu = false, zu = false;
    const zeige = i => { felder[i].textContent = werte[i]; felder[i].setAttribute('aria-label', namen[i] + (werte[i] ? ': ' + werte[i] : '')); };
    const waehle = i => { if (zu) return; aktiv = i; neu = !!werte[i]; felder.forEach((f, k) => f.classList.toggle('is-active', k === i)); };
    felder.forEach((f, i) => { f.onclick = () => waehle(i); });
    const taste = name => {
      if (zu) return;
      werte[aktiv] = tippeBruch(werte[aktiv], name, neu, o.max); neu = false;
      zeige(aktiv); felder[aktiv].classList.remove('mt-leer');
      if (o.onTippen) o.onTippen(aktiv);
    };
    const pad = new MathTasten(entry, { satz: 'zahl', ohne: ['pm'], dazu: ['bruch'], tastatur: true, onTaste: taste, onOk: () => {
      const leer = werte.findIndex(w => isNaN(lies(w)));
      if (leer >= 0) { waehle(leer); neu = false; felder[leer].classList.add('mt-leer'); return; }
      if (!o.bereit || o.bereit()) submit(werte.slice());
    } });
    // „/“ für Brüche; Enter in einer Lücke heißt OK (sonst löst es nur den Klick auf die Lücke aus)
    const extra = e => {
      if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('.overlay')) return;
      if (e.key === '/') { taste('bruch'); e.preventDefault(); } else if (e.key === 'Enter' && felder.includes(e.target)) { pad.submit(); e.preventDefault(); }
    };
    document.addEventListener('keydown', extra);
    const weg = pad.destroy.bind(pad);
    pad.destroy = () => { document.removeEventListener('keydown', extra); weg(); };
    if (LA.shell) { if (LA.shell.numpad) LA.shell.numpad.destroy(); LA.shell.numpad = pad; }
    waehle(0);
    return {
      werte,
      retry: () => { neu = !!werte[aktiv]; },
      setze: liste => liste.forEach((w, i) => { werte[i] = w; zeige(i); }),
      lock: () => { zu = true; felder.forEach(f => { f.disabled = true; f.classList.remove('is-active', 'mt-leer'); }); }
    };
  }
  luecken.lies = lies;
  luecken.tippe = tippeBruch;
  if (LA.inputs) Object.assign(LA.inputs, { loesungen, luecken });
})(typeof globalThis !== 'undefined' ? globalThis : this);
