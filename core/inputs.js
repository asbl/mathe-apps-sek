/* inputs.js – wiederverwendbare Eingabeformen neben dem Ziffernblock.
   Jede liefert ein Objekt { mark(kind), retry(), solution(…), lock() } für die Shell (mode.input gibt es zurück).
     LA.inputs.done(entry, submit, getAnswer, opts)   Knopf „Fertig“ – die Antwort ist der Zustand des Arbeitsmittels
     LA.inputs.slots(entry, rows, submit, lead)        Aufgaben-Lücken „_ + _ = _“ mit Ziffernblock; Antwort [[a, b, c], …]
     LA.inputs.multi(entry, numbers, submit)           Mehrfachauswahl von Zahlen, dann „Fertig“; Antwort sortierte Liste */
(function (g) {
  'use strict';
  const LA = g.LA = g.LA || {};
  const h = (...a) => LA.h(...a), T = (...a) => LA.t(...a);

  /** opts: { markEl: Element für die Rückmeldefarbe, onLock: Funktion (z. B. Material sperren) } */
  function done(entry, submit, getAnswer, opts) {
    opts = opts || {};
    const btn = h('button', { type: 'button', class: 'btn btn-primary btn-go', onclick: () => submit(getAnswer()) });
    LA.symLabel(btn, T('input.done'), 'check');                  // Q2: im Nichtleser-Modus ✓ statt „Fertig“
    entry.append(btn);
    return {
      mark: k => { const el = opts.markEl; if (!el) return; el.classList.remove('fb-ok', 'fb-again'); if (k) el.classList.add('fb-' + k); },
      lock: () => { btn.hidden = true; if (opts.onLock) opts.onLock(); }
    };
  }

  /** Aufgaben-Lücken „_ + _ = _“ (eine oder zwei Zeilen) mit Ziffernblock. Antwort: [[a, b, c], …] */
  /** templates (optional): je Zeile eine Liste von Zeichen, '_' ist eine Lücke – z. B. [['33', '+', '4', '=', '_'], ['_', '<', '47', '<', '_']].
      Ohne Angabe: jede Zeile „_ + _ = _“. Die Antwort enthält je Zeile die Zahlen der Lücken. */
  function slots(entry, rowsN, submit, lead, templates) {
    const box = h('div', { class: 'slots' });
    if (lead) box.append(h('p', { class: 'slots-lead', text: lead }));
    const slots = [], perRow = [];
    let active = null, locked = false;
    const activate = s => {
      if (locked) return;
      active = s;
      for (const x of slots) x.classList.toggle('is-active', x === s);
      np.text = s.textContent; np.stale = !!s.textContent; np.render();
      try { s.scrollIntoView({ block: 'nearest' }); } catch (e) { /* ältere Browser */ }      // Handy: die aktive Lücke bleibt im Bild
    };
    for (let r = 0; r < rowsN; r++) {
      const row = h('div', { class: 'slot-row' }), tpl = (templates && templates[r]) || ['_', '+', '_', '=', '_'];
      let n = 0;
      for (const tok of tpl) {
        if (tok !== '_') { row.append(h('span', { class: /^\d+$/.test(tok) ? 'slot-num' : 'slot-op', text: tok })); continue; }
        n++;
        const s = h('button', { type: 'button', class: 'slot', 'aria-label': 'Zahl ' + n + (rowsN > 1 ? ', Zeile ' + (r + 1) : ''), onclick: () => activate(s) });
        slots.push(s); row.append(s);
      }
      perRow.push(n);
      box.append(row);
    }
    entry.append(box);
    const np = new LA.Numpad(entry, {
      maxLen: (templates && templates.maxLen) || 2,
      onChange: text => { if (active) { active.textContent = text; box.classList.remove('fb-ok', 'fb-again'); } },
      onOk: () => {
        const empty = slots.find(s => !s.textContent);
        if (empty) return activate(empty);
        const vals = slots.map(s => parseInt(s.textContent, 10));
        let k = 0;
        submit(perRow.map(n => vals.slice(k, k += n)));
      }
    });
    np.el.classList.add('np-nodisplay');
    LA.shell.numpad = np;
    activate(slots[0]);
    return {
      mark: k => { box.classList.remove('fb-ok', 'fb-again'); if (k) box.classList.add('fb-' + k); },
      retry: () => { np.stale = true; },
      solution: rows => { rows.flat().forEach((v, i) => { if (slots[i]) slots[i].textContent = String(v); }); box.classList.remove('fb-again'); },
      lock: () => { locked = true; for (const s of slots) { s.disabled = true; s.classList.remove('is-active'); } }
    };
  }

  /** Mehrfachauswahl: Zahlen antippen, dann „Fertig“. Antwort: sortierte Liste. */
  function multi(entry, numbers, submit) {
    const chosen = new Set();
    const chips = numbers.map(n => {
      const b = h('button', { type: 'button', class: 'btn chip-num', 'aria-pressed': 'false', text: String(n), onclick: () => {
        if (chosen.has(n)) chosen.delete(n); else chosen.add(n);
        b.classList.toggle('is-sel', chosen.has(n)); b.setAttribute('aria-pressed', String(chosen.has(n)));
        box.classList.remove('fb-ok', 'fb-again');
      } });
      return b;
    });
    const box = h('div', { class: 'chips' }, chips);
    const btn = h('button', { type: 'button', class: 'btn btn-primary btn-go', onclick: () => submit([...chosen].sort((a, b) => a - b)) });
    LA.symLabel(btn, T('input.done'), 'check');
    entry.append(box, btn);
    return {
      mark: k => { box.classList.remove('fb-ok', 'fb-again'); if (k) box.classList.add('fb-' + k); },
      solution: list => { chips.forEach((b, i) => { const on = list.includes(numbers[i]); b.classList.toggle('is-sel', on); b.setAttribute('aria-pressed', String(on)); }); },
      lock: () => { btn.hidden = true; for (const b of chips) b.disabled = true; }
    };
  }

  LA.inputs = { done, slots, multi };
})(typeof globalThis !== 'undefined' ? globalThis : this);
