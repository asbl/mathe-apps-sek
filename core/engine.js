/* engine.js – Rundenablauf, Stufenlogik, Adaptivität (T6). Reine Logik ohne DOM (in Node testbar).
   Ablauf je Aufgabe: 1. Fehler → „nochmal schauen“ · 2. Fehler → Hilfestufe 1 · 3. Fehler → Hilfestufe 2 (Lösung mit Weg).
   Aufgaben mit Hilfe kommen am Rundenende in veränderter Form erneut. */
(function (g) {
  'use strict';
  const LA = g.LA = g.LA || {};

  class Round {
    /** opts: { appId, modeId, mode:{generate,check,variant?,label?}, level, lp, size, rng, now?, competence?, wiederholen? } – wiederholen:false: Aufgaben mit Hilfe kommen nicht noch einmal;
        einVersuch:true (Test): jede Antwort schließt die Aufgabe ab, submit meldet nur 'abgegeben', keine Hilfe */
    constructor(opts) {
      Object.assign(this, opts);
      this.now = opts.now || (() => Date.now());
      this.keys = new Set();          // schon gestellte Aufgaben (keine Wiederholung in einer Runde)
      this.repeats = [];              // Aufgaben, die mit Hilfe gelöst wurden → am Ende erneut
      this.helped = new Set();        // Schlüssel der Aufgaben mit Hilfe und ihrer Wiederholungen
      this.entries = [];              // Protokollsätze dieser Runde
      this.done = 0;                  // erledigte Hauptaufgaben
      this.repDone = 0;
      this.failStreak = 0;            // Aufgaben in Folge, die nicht ohne Hilfe gelöst wurden
      this.task = null;
      this.t0 = this.now();
      this.seq = 0;
    }

    get inRepeats() { return this.done >= this.size; }
    get finished() { return this.done >= this.size && this.repeats.length === 0 && !this.task; }
    get totalSteps() { return this.size + this.repDone + this.repeats.length + (this.task && this.task.rep ? 1 : 0); }
    get stepIndex() { return this.done + this.repDone; }

    _generate() {
      let t = null;
      for (let i = 0; i < 60; i++) {
        t = this.mode.generate(this.level, this.lp, this.rng);
        const swap = this.prev && t.swapKey && t.swapKey === this.prev.key;   // Tauschaufgabe nicht direkt hintereinander
        if (!this.keys.has(t.key) && !swap) break;
      }
      return t;
    }
    _variant(task) {
      const make = () => (this.mode.variant ? this.mode.variant(task, this.rng, this.lp) : this.mode.generate(this.level, this.lp, this.rng));
      let t = null;
      for (let i = 0; i < 60; i++) { t = make(); if (!this.keys.has(t.key)) return t; }
      // Aufgabenvorrat der Stufe erschöpft: eine Aufgabe nehmen, die in dieser Runde ohne Hilfe gelöst wurde
      for (let i = 0; i < 60; i++) { t = make(); if (!this.helped.has(t.key)) return t; }
      for (let i = 0; i < 20 && t.key === task.key; i++) t = make();
      return t;
    }

    /** Nächste Aufgabe oder null, wenn die Runde vorbei ist. */
    next() {
      let t;
      if (this.done < this.size) t = this._generate();
      else if (this.repeats.length) { t = this._variant(this.repeats.shift()); t.rep = 1; this.helped.add(t.key); }
      else { this.task = null; return null; }
      this.keys.add(t.key);
      this.seq++;
      t.id = t.id || [this.appId, this.modeId, this.level, String(this.seq).padStart(4, '0')].join('-');
      t.mode = this.modeId; t.level = this.level;
      this.task = t;
      this.st = { tries: 0, fails: 0, hint: 0, answers: [], err: [], obs: [], start: this.now(), closed: false };
      return t;
    }

    /** Antwort prüfen. result: 'ok' | 'again' | 'hint1' | 'solution', im Test immer 'abgegeben' */
    submit(answer) {
      const st = this.st, task = this.task;
      if (!task || st.closed) return null;
      const check = this.mode.check(task, answer);
      st.tries++;
      st.answers.push(this.mode.brief ? this.mode.brief(answer, task) : answer);     // brief: kurze, lesbare Form für das Protokoll
      if (answer && answer.gesture) task.gesture = answer.gesture;
      if (check.obs) for (const o of check.obs) if (!st.obs.includes(o)) st.obs.push(o);        // Beobachtungen auch bei richtiger Antwort (z. B. ZAEHLT)
      if (check.ok) { this._close(true); return { result: this.einVersuch ? 'abgegeben' : 'ok', check, task }; }
      st.fails++;
      st.err.push(check.errorCode || 'SONST');
      if (this.einVersuch) { this._close(false); return { result: 'abgegeben', check, task }; }
      if (st.fails === 1) return { result: 'again', check, task };
      if (st.fails === 2) { st.hint = Math.max(st.hint, 1); return { result: 'hint1', check, task }; }
      st.hint = 2;
      this._close(false);
      return { result: 'solution', check, task };
    }

    /** Hilfe auf Wunsch des Kindes (Knopf ❓): erst Hilfestufe 1, beim zweiten Mal die Lösung mit Weg. */
    help() {
      const st = this.st;
      if (!this.task || st.closed || this.einVersuch) return null;
      if (st.hint === 0) { st.hint = 1; return { result: 'hint1', task: this.task }; }
      st.hint = 2;
      const task = this.task;                              // _close setzt this.task zurück
      this._close(false);
      return { result: 'solution', task };
    }

    _close(ok) {
      const st = this.st, task = this.task;
      st.closed = true;
      const entry = {
        t: Math.floor(this.now() / 1000), app: this.appId, mode: this.modeId, level: this.level, task: task.key,
        q: this.mode.label ? this.mode.label(task) : task.key,
        answer: st.answers.slice(), ok, tries: st.tries, hint: st.hint, ms: this.now() - st.start, err: st.err.slice(),
        c: (task.meta && task.meta.competence) || this.competence || null
      };
      if (task.rep) entry.rep = 1;
      if (st.obs.length) entry.obs = st.obs.slice();
      if (task.gesture) entry.gesture = task.gesture;
      this.entries.push(entry);
      this.last = entry;
      if (task.rep) this.repDone++;
      else {
        this.done++;
        if ((st.hint > 0 || !ok) && this.wiederholen !== false) { this.repeats.push(task); this.helped.add(task.key); }
      }
      this.failStreak = (ok && st.hint === 0) ? 0 : this.failStreak + 1;
      this.prev = task;
      this.task = null;
      if (this.onLog) this.onLog(entry, task);
    }

    /** true (einmal je Runde), wenn 3 Aufgaben in Folge nicht ohne Hilfe gelöst wurden. */
    wantsEasier() {
      if (this.failStreak >= 3 && !this._asked) { this._asked = true; return true; }
      return false;
    }

    summary() {
      const main = this.entries.filter(e => !e.rep);
      const correct = main.filter(LA.log.noHelp).length;
      const errors = {};
      for (const e of this.entries) for (const c of e.err.concat(e.obs || [])) errors[c] = (errors[c] || 0) + 1;
      const total = main.length, pct = total ? correct / total : 0;
      return {
        app: this.appId, mode: this.modeId, level: this.level, correct, total, withHelp: total - correct, errors,
        durationMs: this.now() - this.t0, pct, stars: engine.stars(pct), repeats: this.entries.length - total
      };
    }
  }

  /* Leitner-Kasten mit 5 Fächern für Automatisierungsmodi (z. B. C3, A4).
     Fach 1 täglich, Fach 2 alle 2 Tage, Fach 3 alle 4, Fach 4 alle 8, Fach 5 = sicher (alle 16 Tage zur Kontrolle). */
  class Leitner {
    constructor(state) { this.cards = (state && state.cards) || {}; }
    static get INTERVALS() { return [0, 1, 2, 4, 8, 16]; }
    static day(ms) { return Math.floor((ms == null ? Date.now() : ms) / 86400000); }
    add(key, day) { if (!this.cards[key]) this.cards[key] = { b: 1, d: day || 0 }; }
    box(key) { return this.cards[key] ? this.cards[key].b : 0; }
    /** richtig und schnell → ein Fach weiter; richtig, aber langsam → bleibt; falsch → zurück in Fach 1 */
    answer(key, ok, fast, day) {
      const c = this.cards[key] = this.cards[key] || { b: 1, d: day };
      if (!ok) c.b = 1; else if (fast) c.b = Math.min(5, c.b + 1);
      c.d = day + Leitner.INTERVALS[c.b];
      return c.b;
    }
    due(day) { return Object.keys(this.cards).filter(k => this.cards[k].d <= day).sort((a, b) => this.cards[a].b - this.cards[b].b || (a < b ? -1 : 1)); }
    /** n Karten für eine Runde: zuerst fällige (niedrige Fächer zuerst), dann die am frühesten wieder fälligen. */
    pick(n, day, rng) {
      const due = this.due(day);
      const rest = Object.keys(this.cards).filter(k => !due.includes(k)).sort((a, b) => this.cards[a].d - this.cards[b].d || (a < b ? -1 : 1));
      const out = due.concat(rest).slice(0, n);
      return rng ? rng.shuffle(out) : out;
    }
    count() { const n = [0, 0, 0, 0, 0, 0]; for (const k in this.cards) n[this.cards[k].b]++; return n; }
    toJSON() { return { cards: this.cards }; }
  }

  const engine = {
    Round, Leitner,
    stars: pct => (pct >= 0.9 ? 3 : pct >= 0.7 ? 2 : pct >= 0.4 ? 1 : 0),

    /** Stufen eines Modus (Manifest: mode.levels = [IDs] schränkt ein, sonst alle). Reihenfolge der Anzeige: Feld „order“
        (neue Stufen können so vor alten stehen, ohne dass sich IDs ändern), sonst Reihenfolge im Manifest. */
    levels(manifest, modeId) {
      const mode = (manifest.modes || []).find(m => m.id === modeId) || {};
      const all = engine.orderedLevels(manifest);
      return mode.levels ? all.filter(l => mode.levels.includes(l.id)) : all;
    },
    orderedLevels(manifest) {
      const all = manifest.levels || [];
      if (!all.some(l => l.order != null)) return all;
      return all.map((l, i) => [l.order != null ? l.order : i, i, l]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[2]);
    },
    /** Klassenstufe einer Stufe (Q5): Feld „klasse“, sonst aus dem Zahlenraum geschätzt (bis 20: 1, 100: 2, 1000: 3, darüber 4). */
    levelKlasse(l) {
      if (!l) return null;
      if (l.klasse != null) return l.klasse;
      if (l.zr == null || typeof l.zr !== 'number') return null;
      return l.zr <= 20 ? 1 : l.zr <= 100 ? 2 : l.zr <= 1000 ? 3 : 4;
    },
    /** Q5: Stufen der eigenen Klasse und der Klasse darunter (ohne Klassenangabe: alle). */
    levelsForKlasse(levels, klasse) {
      if (!klasse) return levels;
      return levels.filter(l => { const k = engine.levelKlasse(l); return k == null || (k <= klasse && k >= klasse - 1); });
    },
    /** Modi, die ein Kind sehen darf (Lernprofil, Einstellungen der Lehrkraft, keine Zeitspiele im F-Profil). */
    modesFor(manifest, lp, settings) {
      return (manifest.modes || []).filter(m =>
        (!m.profiles || m.profiles.includes(lp) || (m.unlock && settings.app && settings.app[m.unlock] === true)) &&      // unlock: Einstellung der Lehrkraft schaltet für alle frei (D6)
        !(settings.modesOff || []).includes(m.id) &&
        !(m.timed && (lp === 'F' || settings.timedModes === false)));
    },

    /** Vorschlag (kein Zwang) für Auf- oder Abstieg nach einer Runde.
        Aufstieg: letzte 10 Aufgaben der Stufe, ≥ 8 ohne Hilfe richtig (F-Profil ≥ 9).
        Abstieg: < 50 % in der Runde. locked = von der Lehrkraft gesperrte Stufen. */
    levelAdvice({ pdata, manifest, modeId, level, lp, settings, locked, summary }) {
      const ls = engine.levels(manifest, modeId).filter(l => !(locked || []).includes(l.id) || l.id === level);
      const all = engine.levels(manifest, modeId);
      const i = ls.findIndex(l => l.id === level), ia = all.findIndex(l => l.id === level);
      const last = LA.log.lastOf(pdata, modeId, level, 10);
      const good = last.filter(LA.log.noHelp).length;
      const weak = !!(summary && summary.total > 0 && summary.pct < 0.5);      // schwache Runde: kein Aufstieg anbieten
      const ready = !weak && last.length >= 10 && good >= (lp === 'F' ? 9 : 8);
      const out = { up: null, upBlocked: false, down: null, ready };
      const nextAny = ia >= 0 ? all[ia + 1] : null;
      if (ready && nextAny) {
        const lockedNext = (locked || []).includes(nextAny.id);
        if (lockedNext || (lp === 'F' && settings.fConfirmLevelUp)) out.upBlocked = true;   // Lehrkraft bestätigt
        else out.up = nextAny.id;
      }
      if (weak && i > 0) out.down = ls[i - 1].id;
      return out;
    },

    /** Modusfreigabe (W-A9): mode.freigabe = [{ level, nach: [Modus-IDs] }] – die Stufe wird erst angeboten, wenn sie in allen
        genannten Modi sicher ist (z. B. Relationszeichen erst, wenn „mehr/weniger/gleich viele“ als Wörter sitzen). */
    released(manifest, pdata, modeId, level) {
      const mode = (manifest.modes || []).find(m => m.id === modeId);
      const rule = mode && (mode.freigabe || []).find(r => r.level === level);
      return !rule || (!!pdata && rule.nach.every(id => engine.secure(pdata, id, level)));
    },
    /** Ist eine Stufe in einem Modus sicher (letzte 10 Aufgaben, ≥ 8 ohne Hilfe)? */
    secure(pdata, modeId, level) {
      const last = LA.log.lastOf(pdata, modeId, level, 10);
      return last.length >= 10 && last.filter(LA.log.noHelp).length >= 8;
    },
    _siblings(manifest, modeId) {
      const ids = new Set();
      for (const c of manifest.competences || []) if ((c.modes || []).includes(modeId)) c.modes.forEach(m => ids.add(m));
      ids.delete(modeId);
      return (manifest.modes || []).filter(m => ids.has(m.id));
    },
    /** Phasenlogik: Ist eine Stufe in Phase 4 sicher, wird sie in Phase 3 (Abdeck-Modus) nicht mehr angeboten. */
    offered(manifest, pdata, modeId, level) {
      const mode = (manifest.modes || []).find(m => m.id === modeId);
      if (!mode || mode.phase !== 3) return true;
      return !engine._siblings(manifest, modeId).some(m => m.phase === 4 && engine.secure(pdata, m.id, level));
    },
    /** Bei Problemen in Phase 4: Modus derselben Kompetenz mit Material (Phase 3, sonst 1/2), auf den zurückgesprungen wird. */
    fallbackMode(manifest, modeId, lp, settings) {
      const mode = (manifest.modes || []).find(m => m.id === modeId);
      if (!mode || !(mode.phase >= 3)) return null;
      const allowed = engine.modesFor(manifest, lp, settings || {}).map(m => m.id);
      const sib = engine._siblings(manifest, modeId).filter(m => m.phase && m.phase < mode.phase && allowed.includes(m.id));
      sib.sort((a, b) => b.phase - a.phase);
      return sib.length ? sib[0].id : null;
    }
  };
  LA.engine = engine;
})(typeof globalThis !== 'undefined' ? globalThis : this);
