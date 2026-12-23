/* uebung.js – Baustein für Übungs-Apps mit erzeugten Aufgaben (s1–s11): Aufgabe beschreiben statt programmieren.
   LA.Uebung.modus(id, generator, optionen) macht aus einem Generator einen vollständigen Modus (LA.app.modes.<id>).
   Der Generator (level, lp, rng) liefert eine Beschreibung:
     { key, frage,                                 Schlüssel und kurze Frage (Aufgabenkasten)
       text?, term?, bild?, tabelle?,              Material: Sachtext, Rechenausdruck, SVG-Text, Tabelle [[…], …]
       antwort: { typ:'zahl', wert, vz?, komma? }  Ziffernblock; vz: Taste ± (immer setzen, wenn negative Ergebnisse vorkommen können)
              | { typ:'bruch', z, n, gekuerzt? }   Zähler und Nenner eintippen; gleichwertige Brüche gelten, außer gekuerzt: true
              | { typ:'wahl', wert, liste? }       Auswahl; falsch liefert die Ablenker, liste legt die Reihenfolge fest
              | { typ:'mehrfach', wert:[…], von }  mehrere von 1 … von antippen
       falsch: [[Wert, FEHLERCODE], …],            typische falsche Antworten; der Text dazu steht in tip.<FEHLERCODE>
       h1, h2, weg?,                               Hilfe 1, Lösung in Worten, Rechenweg (Zeilen, erscheinen im Material)
       skizze?: [Hilfe 1, Hilfe 2],                Bild zur Hilfe: SVG-Text oder Zeilen; Hilfe 1 ohne Ergebnis, Hilfe 2 mit Ergebnis
       ersatzbild?: [Hilfe 1, Hilfe 2],            Aufgabenbild mit Hilfslinien, ersetzt bild
       form?,                                      Aufgabenform für die Wiederholung, sonst nach dem Text von Hilfe 1
       ok?, daten? }                               Lob, Angaben für Tests
   Wiederholung: Nach einer Aufgabe mit Hilfe kommt dieselbe Form mit neuen Zahlen, möglichst so, dass der gemachte Fehler wieder auffiele.
   Option fallen: { FEHLERCODE: Anteil } – Aufgaben, bei denen dieser Fehler zufällig zum richtigen Ergebnis führt, nur mit diesem Anteil zulassen.
   Formelsatz in term, text, tabelle, weg und Auswahl: \f{Zähler}{Nenner} und ^{hoch}. */
(function (g) {
  'use strict';
  const LA = g.LA = g.LA || {};
  const h = (...a) => LA.h(...a), T = (...a) => LA.t(...a);
  const M = '−';
  // Texte des Bausteins; eine App kann sie in ihrer texts.json überschreiben
  const texte = LA.data.texts = LA.data.texts || {};
  for (const [k, v] of Object.entries({
    'ub.vz': 'Vorzeichen wechseln', 'ub.zaehler': 'Zähler', 'ub.nenner': 'Nenner', 'ub.stark': 'Stark! Das kannst du sicher.',
    'ub.tip.null': 'Der Nenner darf nicht 0 sein.', 'ub.tip.kuerzen': 'Der Wert stimmt. Kürze den Bruch noch vollständig.'
  })) if (texte[k] == null) texte[k] = v;

  /* ---------- Zahlen und Schreibweisen ---------- */
  const rund = n => Math.round(n * 1e9) / 1e9;
  const gleich = (a, b) => Math.abs(a - b) < 1e-9;
  const zahl = n => LA.fmt(rund(n));
  const klammer = n => (n < 0 ? '(' + zahl(n) + ')' : zahl(n));                       // Rechenzeichen vor negativer Zahl
  const euro = n => { const r = Math.round(n * 100) / 100; return (Number.isInteger(r) ? zahl(r) : r.toFixed(2).replace('.', ',')) + ' €'; };
  const ggt = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a; };
  const kuerze = (z, n) => { const t = ggt(z, n) || 1; return [z / t, n / t]; };
  const bruch = (z, n) => (z < 0 ? M + '\\f{' + zahl(-z) : '\\f{' + (typeof z === 'number' ? zahl(z) : z)) + '}{' + (typeof n === 'number' ? zahl(n) : n) + '}';
  const HOCH = '⁰¹²³⁴⁵⁶⁷⁸⁹';
  /** Formelsatz als einfacher Text (Sprechblase, Protokoll): \f{3}{4} → 3/4, x^{2} → x² */
  const klartext = s => String(s).replace(/\\f\{([^{}]*)\}\{([^{}]*)\}/g, '$1/$2').replace(/\^\{(\d+)\}/g, (m, d) => [...d].map(c => HOCH[+c]).join(''));

  function satz(s, i, innen) {
    const out = []; let buf = '';
    const leeren = () => { if (buf) { out.push(document.createTextNode(buf)); buf = ''; } };
    while (i < s.length) {
      if (s[i] === '}' && innen) { leeren(); return [out, i + 1]; }
      if (s.startsWith('^{', i)) { leeren(); const [k, j] = satz(s, i + 2, true); out.push(h('sup', { class: 'ub-hoch' }, k)); i = j; continue; }
      if (s.startsWith('\\f{', i)) {
        leeren(); const [a, j] = satz(s, i + 3, true), [b, k] = satz(s, j + 1, true);
        out.push(h('span', { class: 'ub-bruch' }, h('span', { class: 'ub-z' }, a), h('span', { class: 'sr-only', text: '/' }), h('span', { class: 'ub-n' }, b))); i = k; continue;
      }
      buf += s[i++];
    }
    leeren();
    return [out, i];
  }
  /** Zahl und Einheit nicht auseinanderbrechen */
  const fest = s => String(s).replace(/(\d) (?=(?:%|€|°C|[mck]?m|[km]?g|km\/h|t|h|min|cl|l)(?![\wäöüß]))/g, '$1\u00A0');
  const formel = s => satz(fest(s), 0, false)[0];

  /* ---------- Zeichnungen (SVG als Text) ---------- */
  const f1 = n => Math.round(n * 10) / 10;
  const svg = (b, ho, inhalt, titel) => `<svg class="ub-svg" viewBox="0 0 ${f1(b)} ${f1(ho)}" width="${f1(b)}" height="${f1(ho)}" role="img" aria-label="${LA.esc(titel || '')}">${inhalt}</svg>`;
  const strich = (p, q, cls) => `<line class="${cls || 'ub-l'}" x1="${f1(p[0])}" y1="${f1(p[1])}" x2="${f1(q[0])}" y2="${f1(q[1])}"/>`;
  const vieleck = (ps, cls) => `<polygon class="${cls || 'ub-f'}" points="${ps.map(p => f1(p[0]) + ',' + f1(p[1])).join(' ')}"/>`;
  const schrift = (x, y, s, cls, anker) => `<text class="ub-t ${cls || ''}" x="${f1(x)}" y="${f1(y)}" text-anchor="${anker || 'middle'}" dominant-baseline="central">${LA.esc(s)}</text>`;
  /** Winkelbogen am Scheitel s von Richtung p nach q (der Winkel unter 180°) mit Beschriftung; cls: 'geg' (gegeben) oder 'ges' (gesucht) */
  function winkel(s, p, q, text, cls, r) {
    const a = Math.atan2(p[1] - s[1], p[0] - s[0]); let d = Math.atan2(q[1] - s[1], q[0] - s[0]) - a;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    const eng = Math.abs(d) < 0.62, R = r || (eng ? 52 : 34), an = (w, l) => [s[0] + l * Math.cos(w), s[1] + l * Math.sin(w)];
    const A = an(a, R), B = an(a + d, R), L = an(a + d / 2, R + (eng ? 24 : 21));
    return `<path class="ub-w ub-${cls || 'geg'}" d="M${f1(s[0])} ${f1(s[1])}L${f1(A[0])} ${f1(A[1])}A${R} ${R} 0 0 ${d > 0 ? 1 : 0} ${f1(B[0])} ${f1(B[1])}Z"/>` + (text ? schrift(L[0], L[1], text, 'ub-t' + (cls || 'geg')) : '');
  }
  /** Koordinatensystem im ersten Quadranten: { b, h, svg, X, Y }; schritt = [x, y] Gitterabstand, beschr = Beschriftung je Achse */
  function achsen(o) {
    const L = 58, U = 44, O = 26, R = 26, ux = o.ux, uy = o.uy, X = x => L + (x - o.x[0]) * ux, Y = y => O + (o.y[1] - y) * uy;
    const b = X(o.x[1]) + R, ho = Y(o.y[0]) + U, sx = o.schritt[0], sy = o.schritt[1]; let s = '';
    for (let x = o.x[0]; x <= o.x[1] + 1e-9; x += sx) s += strich([X(x), Y(o.y[0])], [X(x), Y(o.y[1])], 'ub-g') + ((o.jedesX || 1) && Math.round((x - o.x[0]) / sx) % (o.jedesX || 1) === 0 ? schrift(X(x), Y(o.y[0]) + 16, o.fx ? o.fx(x) : zahl(x), 'ub-k') : '');
    for (let y = o.y[0]; y <= o.y[1] + 1e-9; y += sy) s += strich([X(o.x[0]), Y(y)], [X(o.x[1]), Y(y)], 'ub-g') + schrift(L - 8, Y(y), zahl(y), 'ub-k', 'end');
    s += strich([X(o.x[0]), Y(o.y[0])], [X(o.x[1]) + 12, Y(o.y[0])], 'ub-a') + strich([X(o.x[0]), Y(o.y[0])], [X(o.x[0]), Y(o.y[1]) - 10], 'ub-a');
    if (o.tx) s += schrift(X(o.x[1]) + 12, Y(o.y[0]) + 34, o.tx, 'ub-k', 'end');
    if (o.ty) s += schrift(X(o.x[0]) + 8, 9, o.ty, 'ub-k', 'start');
    return { b, h: ho, svg: s, X, Y };
  }

  /* ---------- Bilder für die Hilfen ---------- */
  /** Hilfslinien in ein fertiges Bild einzeichnen, je Hilfestufe eine Fassung */
  const dazu = (bild, ...teile) => teile.map(t => bild.replace(/<\/svg>$/, t + '</svg>'));
/** Pfeilspitze bei (x|y), zeigt in Richtung (dx|dy) */
  const spitze = (x, y, dx, dy) => `<polygon class="ub-pk" points="${f1(x)},${f1(y)} ${f1(x - 11 * dx - 6 * dy)},${f1(y - 11 * dy - 6 * dx)} ${f1(x - 11 * dx + 6 * dy)},${f1(y - 11 * dy + 6 * dx)}"/>`;
  /** Zahlengerade mit einem Sprung von a um d; ende: Beschriftung am Ziel („?“ oder das Ergebnis) */
  function zahlengerade(a, d, ende) {
    const z = a + d, lo = Math.min(0, a, z), hi = Math.max(0, a, z), roh = (hi - lo) / 12, st = [1, 2, 5, 10, 20, 50].find(x => x >= roh) || 100, von = Math.floor(lo / st) * st - st, bis = Math.ceil(hi / st) * st + st;
    const X = x => 24 + (x - von) / (bis - von) * 472, Y = 92, h0 = 44, m = (X(a) + X(z)) / 2; let s = strich([10, Y], [502, Y], 'ub-a') + spitze(512, Y, 1, 0);
    for (let x = von + st; x < bis - 1e-9; x += st) s += strich([X(x), Y - (x === 0 ? 10 : 6)], [X(x), Y + (x === 0 ? 10 : 6)], 'ub-a') + schrift(X(x), Y + 24, zahl(x), x === 0 ? '' : 'ub-k');
    s += `<path class="ub-sprung" d="M${f1(X(a))} ${Y - 8}C${f1(X(a))} ${h0} ${f1(X(z))} ${h0} ${f1(X(z))} ${Y - 14}"/>` + spitze(X(z), Y - 4, 0, 1) + `<circle class="ub-start" cx="${f1(X(a))}" cy="${Y}" r="6"/>`;
    return svg(520, 130, s + schrift(m, h0 - 6, (d < 0 ? M : '+') + ' ' + zahl(Math.abs(d)), 'ub-tges') + schrift(X(z) + (d < 0 ? -13 : 13), Y - 24, ende, 'ub-tgeg', d < 0 ? 'end' : 'start'), 'Zahlengerade');
  }
  /** Prozent- oder Anteilstreifen. o: { max, grau, felder (Zahl der Teilstriche auf 100 %), marken: [[Stelle, oben, unten, art?], …] }; art 'ges' hebt das Gesuchte hervor;
      mittig: Marken beschriften Abschnitte statt Stellen */
  function streifen(o) {
    const max = o.max || 100, L = 62, B = 350, X = p => L + p / max * B, Y = 40, H = 34, n = o.felder || 10; let s = `<rect class="ub-leer" x="${L}" y="${Y}" width="${B}" height="${H}"/><rect class="ub-streif" x="${L}" y="${Y}" width="${f1(X(o.grau) - L)}" height="${H}"/>`;
    for (let i = 1; i / n * 100 < max - 1e-9; i++) s += strich([X(i / n * 100), Y], [X(i / n * 100), Y + H], 'ub-g2');
    s += `<rect class="ub-o" x="${L}" y="${Y}" width="${B}" height="${H}"/>`;
    const ms = o.marken.slice().sort((a, b) => a[0] - b[0]);
    ms.forEach(([p, oben, unten, art], i) => {
      const nl = i && X(p) - X(ms[i - 1][0]) < 92, nr2 = i < ms.length - 1 && X(ms[i + 1][0]) - X(p) < 92, an = nl && !nr2 ? 'start' : nr2 && !nl ? 'end' : 'middle', c = art === 'ges' ? 'ub-tges' : 'ub-tgeg';
      s += (o.mittig && p < 100 ? '' : strich([X(p), Y - 7], [X(p), Y + H + 7], 'ub-l')) + schrift(X(p) + (an === 'start' ? -4 : an === 'end' ? 4 : 0), Y - 20, oben, c, an) + schrift(X(p) + (an === 'start' ? -4 : an === 'end' ? 4 : 0), Y + H + 22, unten, c, an);
    });
    return svg(524, 116, s, 'Streifen für Anteile');
  }
  /** Dreisatz: kopf [x, y]; zeilen [[x, y], [x, y], [x, y]]; links und rechts je zwei Rechenschritte an den Pfeilen */
  function dreisatz(kopf, zeilen, links, rechts) {
    const X0 = 122, B = 280, Z = 38, Y = i => 44 + i * Z; let s = schrift(X0 + B / 4, 16, kopf[0], 'ub-k') + schrift(X0 + 3 * B / 4, 16, kopf[1], 'ub-k');
    zeilen.forEach(([x, y], i) => { s += `<rect class="${i === 1 ? 'ub-mitte' : 'ub-leer'}" x="${X0}" y="${Y(i) - Z / 2}" width="${B}" height="${Z}"/>` + schrift(X0 + B / 4, Y(i), x, x === '?' ? 'ub-tges' : '') + schrift(X0 + 3 * B / 4, Y(i), y, y === '?' ? 'ub-tges' : ''); });
    s += strich([X0 + B / 2, Y(0) - Z / 2], [X0 + B / 2, Y(2) + Z / 2], 'ub-a');
    for (const i of [0, 1]) for (const [x, r, t, an] of [[X0 - 6, -1, links[i], 'end'], [X0 + B + 6, 1, rechts[i], 'start']]) s += `<path class="ub-sprung" d="M${x} ${Y(i) + 3}C${x + r * 26} ${Y(i) + 8} ${x + r * 26} ${Y(i + 1) - 8} ${x + r * 9} ${Y(i + 1) - 4}"/>` + spitze(x, Y(i + 1) - 3, -r, 0) + schrift(x + r * 27, (Y(i) + Y(i + 1)) / 2, t, 'ub-tges', an);
    return svg(524, 44 + 2 * Z + Z / 2 + 6, s, 'Dreisatz mit Rechenschritten');
  }
  /** Baumdiagramm mit zwei Stufen. aeste: [{ name, p, weg?, kinder?: [{ name, p, weg?, ende? }] }]; weg hebt den passenden Pfad hervor */
  function baum(aeste) {
    const blaetter = aeste.reduce((n, a) => n + Math.max(1, (a.kinder || []).length), 0), H = Math.max(150, blaetter * 44), S = [26, H / 2], id = c => (c ? 'ub-pfad' : 'ub-ast'); let s = '', y = 0; const dh = H / blaetter;
    const kante = (p, q, t, w) => { const m = [p[0] + (q[0] - p[0]) * 0.56, p[1] + (q[1] - p[1]) * 0.56]; return strich(p, q, id(w)) + `<rect class="ub-halo" x="${f1(m[0] - 24)}" y="${f1(m[1] - 12)}" width="48" height="24" rx="4"/>` + schrift(m[0], m[1], t, w ? 'ub-tges ub-klein' : 'ub-k'); };
    for (const a of aeste) {
      const k = a.kinder || [], n = Math.max(1, k.length), A = [178, (y + n / 2) * dh]; s += kante([S[0] + 6, S[1]], [A[0] - 6, A[1]], a.p, a.weg) + schrift(A[0], A[1], a.name, a.weg ? '' : 'ub-k', 'start');
      k.forEach((b, i) => { const K = [364, (y + i + 0.5) * dh]; s += kante([A[0] + a.name.length * 9.5 + 8, A[1]], [K[0] - 6, K[1]], b.p, b.weg) + schrift(K[0], K[1], b.name + (b.ende ? '  → ' + b.ende : ''), b.weg ? '' : 'ub-k', 'start'); });
      y += n;
    }
    return svg(570, H, s + `<circle class="ub-start" cx="${S[0]}" cy="${S[1]}" r="5"/>`, 'Baumdiagramm');
  }

  /* ---------- Eingaben ---------- */
  /** Ziffernblock mit Taste ± */
  class VzBlock extends LA.Numpad {
    constructor(el, o) {
      super(el, o);
      this.pm = h('button', { type: 'button', class: 'np-key ub-pm', 'aria-label': T('ub.vz'), text: '±', onclick: () => this.wende() });
      this.keys.before(this.pm);
      this._minus = e => { if (e.key === '-' && !document.querySelector('.overlay')) { this.wende(); e.preventDefault(); } };
      document.addEventListener('keydown', this._minus);
      this.render();
    }
    get value() { const v = super.value; return v == null ? null : this.minus ? -v : v; }
    wende() { if (this.mode !== 'input') return; this.fresh(); this.minus = !this.minus; this.changed(); }
    fresh() { if (this.stale) this.minus = false; super.fresh(); }
    render() { super.render(); if (this.minus) this.display.textContent = M + this.display.textContent; if (this.pm) this.pm.disabled = this.mode !== 'input'; }
    destroy() { document.removeEventListener('keydown', this._minus); super.destroy(); }
  }
  const stellen = v => String(Math.abs(rund(v))).replace('.', ',').length;

  const eingabe = {
    vz(el, task, senden) {
      const np = LA.shell.numpad = new VzBlock(el, { maxLen: task.maxLen, comma: task.comma, onOk: senden });
      return { mark: k => np.mark(k), retry: () => { np.stale = true; },
        solution: t => { np.mark(''); np.stale = false; np.minus = t.solution < 0; np.text = String(Math.abs(rund(t.solution))).replace('.', ','); np.render(); } };
    },
    bruch(el, task, senden) {
      const zeile = ['_', '/', '_'], vorlage = [zeile];
      vorlage.maxLen = task.maxLen;
      const s = LA.inputs.slots(el, 1, r => senden({ z: r[0][0], n: r[0][1] }), null, vorlage);
      const [oben, unten] = el.querySelectorAll('.slot');
      el.querySelector('.slot-row').classList.add('ub-slots');
      oben.setAttribute('aria-label', T('ub.zaehler')); unten.setAttribute('aria-label', T('ub.nenner'));
      return Object.assign({}, s, { solution: t => s.solution([[t.solution.z, t.solution.n]]) });
    },
    wahl(el, task, senden) {
      const knoepfe = task.liste.map(w => h('button', { type: 'button', class: 'btn choice', data: { wert: w }, onclick: () => senden(w) }, h('span', {}, formel(w))));
      const box = h('div', { class: 'choices' + (task.liste.every(w => klartext(w).length < 4) ? ' ub-kurz' : '') }, knoepfe);
      el.append(box);
      return { mark: k => { box.classList.remove('fb-ok', 'fb-again'); if (k) box.classList.add('fb-' + k); },
        solution: t => { box.classList.remove('fb-again'); for (const b of knoepfe) b.classList.toggle('is-sel', b.dataset.wert === t.solution); },
        lock: () => { for (const b of knoepfe) b.disabled = true; } };
    },
    mehrfach(el, task, senden) {
      const s = LA.inputs.multi(el, Array.from({ length: task.von }, (_, i) => i + 1), senden);
      return Object.assign({}, s, { solution: t => s.solution(t.solution) });
    }
  };

  /* ---------- Aufgabe ---------- */
  const TYP = { zahl: 'number', bruch: 'bruch', wahl: 'wahl', mehrfach: 'mehrfach' };
  const wertGleich = (a, b) => (Array.isArray(a) ? JSON.stringify(a) === JSON.stringify(b) : typeof a === 'object' ? a.z * b.n === b.z * a.n : typeof a === 'number' ? gleich(a, b) : a === b);

  function aufgabe(id, s, lp, rng, opt) {
    const a = s.antwort, falsch = [];
    for (const [w, code] of s.falsch || []) {
      const v = a.typ === 'bruch' && Array.isArray(w) ? { z: w[0], n: w[1] } : w;
      if (v == null || (typeof v === 'number' && !Number.isFinite(v)) || (v.n != null && !(v.n > 0))) continue;
      const loesung = a.typ === 'bruch' ? a : a.wert;
      if (!wertGleich(v, loesung) && !falsch.some(f => wertGleich(f.w, v))) falsch.push({ w: v, c: code || null });       // nie die Lösung, der erste Fehlertyp gilt
    }
    const task = { key: id + ':' + s.key, prompt: fest(klartext(s.frage)), typ: a.typ, answerType: TYP[a.typ],
      data: { text: s.text || '', term: s.term || '', bild: s.bild || '', skizze: s.skizze || null, ersatzbild: s.ersatzbild || null, tabelle: s.tabelle || null, weg: [].concat(s.weg || []), falsch, ok: s.ok || '', d: s.daten || {} },
      hints: [{ stage: 1, text: klartext(s.h1), action: { hilfe: 1 } }, { stage: 2, text: klartext(s.h2), action: { hilfe: 2 } }],
      form: s.form || s.h1.replace(/[−\d.,:]+/g, '#'), meta: { ab: s.ab || 'I', competence: opt.kompetenz || id } };
    if (a.typ === 'zahl') {
      task.solution = rund(a.wert); task.comma = a.komma !== false; task.maxLen = Math.max(4, stellen(a.wert) + 2, ...falsch.map(f => stellen(f.w)).filter(n => n < 8));      // typische Fehler müssen sich eintippen lassen
      if (a.vz) task.answerType = 'vz';
    } else if (a.typ === 'bruch') { task.solution = { z: a.z, n: a.n }; task.gekuerzt = !!a.gekuerzt; task.maxLen = 4; }
    else if (a.typ === 'mehrfach') { task.solution = a.wert.slice(); task.von = a.von; }
    else {
      task.solution = a.wert;
      const ablenker = falsch.slice(0, lp === 'F' ? 2 : 3).map(f => f.w);
      task.liste = a.liste ? a.liste.slice() : rng.shuffle([a.wert, ...ablenker]);
    }
    return task;
  }

  let akt = null;
  function zeichne(stage, task) {
    const d = task.data, wrap = h('div', { class: 'ub-mat' });
    if (d.text) wrap.append(h('p', { class: 'ub-text' }, formel(d.text)));
    if (d.term) wrap.append(h('div', { class: 'ub-term' }, formel(d.term)));
    if (d.tabelle) wrap.append(h('table', { class: 'ub-tab' }, h('tbody', {}, d.tabelle.map(z => h('tr', {}, z.map((c, i) => h(i ? 'td' : 'th', c === '?' ? { class: 'ub-luecke' } : {}, formel(c))))))));
    const bild = d.bild ? h('div', { class: 'ub-bild', html: d.bild }) : null, skizze = h('div', { class: 'ub-skizze', hidden: true });
    if (bild) wrap.append(bild);
    wrap.append(skizze);
    const weg = h('div', { class: 'ub-weg', hidden: true }, d.weg.map(z => h('div', {}, formel(z))));
    wrap.append(weg);
    stage.append(wrap);
    akt = { weg, d, bild, skizze, wrap };
    const work = stage.closest && stage.closest('.work');      // Handy: neue Aufgabe von oben zeigen, auch wenn vorher gescrollt wurde
    if (work) requestAnimationFrame(() => { work.scrollTop = 0; });
  }

  /** Bild zur Hilfe zeigen: 1 ohne, 2 mit Ergebnis */
  function zeigeHilfe(stufe) {
    if (!akt) return;
    const { d } = akt, wahl = l => l && (l[stufe - 1] || l[0]), s = wahl(d.skizze), e = wahl(d.ersatzbild);
    if (e && akt.bild) akt.bild.innerHTML = e;
    if (s) { akt.skizze.hidden = false; if (Array.isArray(s)) akt.skizze.replaceChildren(h('div', { class: 'ub-reihe' }, s.map(z => h('div', {}, formel(z))))); else akt.skizze.innerHTML = s; }
    akt.wrap.classList.add('hat-hilfe');
    let unten = s ? akt.skizze : null;
    if (stufe === 2 && d.weg.length) { akt.weg.hidden = false; unten = akt.weg; }
    if (unten) try { unten.scrollIntoView({ block: 'nearest' }); } catch (x) { /* ältere Browser */ }
  }

  function pruefe(task, ans) {
    const sol = task.solution;
    if (task.typ === 'bruch') {
      if (!ans.n) return { ok: false, errorCode: 'NENNER_NULL', tip: T('ub.tip.null') };
      if (wertGleich(ans, sol)) {
        if (!task.gekuerzt || ggt(ans.z, ans.n) === 1) return { ok: true };
        return { ok: false, errorCode: 'NICHT_GEKUERZT', tip: T('ub.tip.kuerzen') };
      }
    } else if (wertGleich(sol, ans)) return { ok: true };
    const f = task.data.falsch.find(x => wertGleich(x.w, ans));
    task.fehler = f && f.c ? f.c : task.fehler;                    // für die Wiederholung: dieser Fehler soll wieder auffallen können
    return f && f.c ? { ok: false, errorCode: f.c, tip: T('tip.' + f.c) } : { ok: false };
  }

  /** opt: { kompetenz, …Überschreibungen des Modus (render, input, check, applyHint) } */
  function modus(id, generator, opt) {
    opt = opt || {};
    const loesung = a => (a.typ === 'bruch' ? { z: a.z, n: a.n } : a.wert), alsWert = (a, w) => (a.typ === 'bruch' && Array.isArray(w) ? { z: w[0], n: w[1] } : w);
    const blind = s => (s.falsch || []).find(([w, c]) => c && opt.fallen && opt.fallen[c] != null && w != null && wertGleich(alsWert(s.antwort, w), loesung(s.antwort)));
    const erzeuge = (level, lp, rng) => {
      let s;
      for (let i = 0; i < 40; i++) { s = generator(level, lp, rng); const b = blind(s); if (!b || rng.chance(opt.fallen[b[1]])) break; }
      return aufgabe(id, s, lp, rng, opt);
    };
    const m = {
      generate: erzeuge,
      variant(task, rng, lp) {
        let gleicheForm = null;
        for (let i = 0; i < 120; i++) {
          const t = erzeuge(task.level, lp, rng);
          if (t.form !== task.form || t.key === task.key) continue;
          if (!task.fehler || t.data.falsch.some(f => f.c === task.fehler)) return t;
          gleicheForm = gleicheForm || t;
        }
        return gleicheForm || erzeuge(task.level, lp, rng);
      },
      check: pruefe,
      render: zeichne,
      input: (el, task, senden) => eingabe[task.answerType](el, task, senden),
      applyHint(hi) { zeigeHilfe((hi.action || {}).hilfe || 1); },
      label: task => klartext([task.data.text, task.data.term, task.prompt].filter(Boolean).join(' – ')),
      brief: ans => (ans && ans.n != null ? ans.z + '/' + ans.n : Array.isArray(ans) ? ans.join(', ') : klartext(ans)),
      praise: task => (task.data.ok ? klartext(task.data.ok) : null),
      resultText: sum => (sum.stars === 3 ? T('ub.stark') : null)
    };
    for (const k of ['render', 'input', 'check', 'applyHint', 'brief', 'resultText']) if (opt[k]) m[k] = opt[k];
    return m;
  }

  LA.Uebung = { modus, M, rund, zahl, klammer, euro, ggt, kuerze, bruch, klartext, formel, svg, strich, vieleck, schrift, winkel, achsen, zahlengerade, streifen, dreisatz, baum, dazu, eingabe, zeichne, zeigeHilfe };
})(typeof globalThis !== 'undefined' ? globalThis : this);
