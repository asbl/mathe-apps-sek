/* raum.js – Analytische Geometrie im Raum: Vektorrechnung, Spaltenvektoren und Geradengleichungen als HTML, drehbare 3D-Ansicht
   (selbst gezeichnetes SVG, Ziehen oder Pfeiltasten). Genutzt von S22 und S26.
   LA.raum.ansicht(szene, titel, n) → { box, zeichne }; mit Normalenvektor n beginnt die Ansicht schräg zur Ebene (nicht frontal, nicht als Strich)
     szene() → { punkte: [{ p, name, cls }], geraden: [{ A, u, name, cls }], strecken: [{ a, b, cls }], flaechen: [{ ecken, name, cls }] }
     Punkte und Vektoren sind Felder [x, y, z]. Farben: cls is-p (rot), is-q (grün), is-zweit (grau); Strecke raum-strecke.
   LA.raum.spalte([…]), .pfeil('x'), .gleichung('g', A, u, 'r') liefern HTML; Einträge sind Zahlen oder Elemente (Lücken). */
(function (g) {
  'use strict';
  const LA = g.LA = g.LA || {};
  const h = (...a) => LA.h(...a), NS = 'http://www.w3.org/2000/svg', ACHSEN = ['x', 'y', 'z'];
  const near = (a, b) => Math.abs(a - b) < 1e-9;

  /* ---------- Rechnen ---------- */
  const plus = (a, b) => a.map((x, i) => x + b[i]), minus = (a, b) => a.map((x, i) => x - b[i]), mal = (k, a) => a.map(x => k * x);
  const skalar = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0), gleich = (a, b) => a.every((x, i) => near(x, b[i]));
  const kreuz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const null3 = a => a.every(x => near(x, 0)), parallel = (a, b) => null3(kreuz(a, b));
  /** Zahl lesbar: ganze Zahl, Halbe als Bruch, sonst zwei Nachkommastellen */
  const num = n => { const a = Math.abs(n), v = n < 0 && !near(n, 0) ? '−' : ''; return v + (near(a, Math.round(a)) ? Math.round(a) : near(a * 2, Math.round(a * 2)) ? Math.round(a * 2) + '/2' : String(Math.round(a * 100) / 100).replace('.', ',')); };
  const punkt = (n, p) => n + '(' + p.map(num).join(' | ') + ')';
  /** Viereck in der Ebene n · x = d um den Fußpunkt von m, halbe Seitenlänge s */
  function ausschnitt(n, d, m, s) {
    const M = plus(m, mal((d - skalar(n, m)) / skalar(n, n), n)), ein = v => mal(1 / Math.hypot(...v), v);
    const a = ein(near(n[0], 0) && near(n[1], 0) ? [1, 0, 0] : [-n[1], n[0], 0]), b = ein(kreuz(n, a));
    return [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([i, j]) => plus(M, plus(mal(i * s, a), mal(j * s, b))));
  }

  /** Blickrichtung [theta, phi] nahe der Schulbuchlage, unter der eine Ebene mit Normalenvektor n schräg zu sehen ist */
  function blick(n) {
    let best = [0.5, 0.35], w = 9;
    if (n) for (let t = 0.2; t < 1.25; t += 0.1) for (let p = 0.2; p < 0.65; p += 0.1) {
      const c = Math.abs(skalar(n, [Math.cos(t) * Math.cos(p), Math.sin(t) * Math.cos(p), Math.sin(p)])) / Math.hypot(...n), x = Math.abs(c - 0.55) + 0.1 * (Math.abs(t - 0.5) + Math.abs(p - 0.35));
      if (x < w) { w = x; best = [t, p]; }
    }
    return best;
  }

  /* ---------- Schreibweisen ---------- */
  const spalte = zellen => h('span', { class: 'raum-vek' }, zellen.map(z => (typeof z === 'number' ? h('span', { text: num(z) }) : z)));
  const pfeil = text => h('span', { class: 'raum-pfeil', text });
  const gleichung = (name, a, u, par) => h('div', { class: 'raum-gl' }, h('span', { text: name + ':' }), pfeil('x'), h('span', { text: '=' }), spalte(a), h('span', { text: '+ ' + (par || 'r') + ' ·' }), spalte(u));

  /* ---------- 3D-Ansicht ---------- */
  const sv = (tag, a, text) => { const el = document.createElementNS(NS, tag); for (const k in a) el.setAttribute(k, a[k]); if (text != null) el.textContent = text; return el; };
  function ansicht(szene, titel, n0) {
    let [theta, phi] = blick(n0);
    const box = h('div', { class: 'raum-box', role: 'img', tabindex: '0', 'aria-label': titel });
    function zeichne() {
      const s = szene(), R = Math.max(4, ...(s.punkte || []).map(q => Math.hypot(...q.p)), ...(s.flaechen || []).flatMap(f => f.ecken.map(p => 0.9 * Math.hypot(...p)))) * 1.12, k = 132 / R;
      const [ct, st, cp, sp] = [Math.cos(theta), Math.sin(theta), Math.cos(phi), Math.sin(phi)];
      const ab = p => [k * (p[1] * ct - p[0] * st), -k * (p[2] * cp - (p[0] * ct + p[1] * st) * sp)];      // Schulbuchlage: x nach vorn, y nach rechts, z nach oben
      const svg = sv('svg', { viewBox: '-160 -145 320 290', class: 'raum-svg' });
      const linie = (a, b, cls) => { const [p, q] = [ab(a), ab(b)]; svg.append(sv('line', { x1: p[0], y1: p[1], x2: q[0], y2: q[1], class: cls })); };
      const name = (q, dx, dy, cls, text) => svg.append(sv('text', { x: q[0] + dx, y: q[1] + dy, class: 'raum-name ' + (cls || '') }, text));
      const schritt = R > 14 ? 5 : R > 7 ? 2 : 1, n = Math.floor(R / schritt) * schritt;
      for (let i = -n; i <= n; i += schritt) { linie([i, -n, 0], [i, n, 0], 'raum-gitter'); linie([-n, i, 0], [n, i, 0], 'raum-gitter'); }
      ACHSEN.forEach((achse, i) => {
        const e = [0, 0, 0]; e[i] = R;
        linie(mal(-0.6, e), e, 'raum-achse');
        const q = ab(mal(1.08, e)); svg.append(sv('text', { x: q[0], y: q[1] + 5, class: 'raum-achsname' }, achse));
        for (const w of [schritt, 2 * schritt]) { const m = [0, 0, 0]; m[i] = w; const c = ab(m); svg.append(sv('circle', { cx: c[0], cy: c[1], r: 1.8, class: 'raum-strich' }), sv('text', { x: c[0] - 5, y: c[1] - 4, class: 'raum-skala' }, String(w))); }
      });
      for (const f of s.flaechen || []) {
        const e = f.ecken.map(ab);
        svg.append(sv('polygon', { points: e.map(q => q.map(x => x.toFixed(1)).join()).join(' '), class: 'raum-flaeche ' + (f.cls || '') }));
        if (f.name) name(e.reduce((a, b) => (b[1] < a[1] ? b : a)), 4, 14, 'is-flaeche', f.name);
      }
      for (const { A, u, name: gn, cls } of s.geraden || []) {
        // Teil der Geraden innerhalb der Kugel mit Radius R
        const a = skalar(u, u), b = skalar(A, u), c = skalar(A, A) - R * R, w = Math.sqrt(Math.max(0, b * b - a * c)), E = plus(A, mal((-b + w) / a, u));
        linie(plus(A, mal((-b - w) / a, u)), E, 'raum-gerade ' + (cls || ''));
        name(ab(E), 5, -4, cls, gn);
      }
      for (const { a, b, cls } of s.strecken || []) linie(a, b, cls);
      for (const { p, name: pn, cls } of s.punkte || []) {
        linie(p, [p[0], p[1], 0], 'raum-lotlinie');
        const q = ab(p); svg.append(sv('circle', { cx: q[0], cy: q[1], r: 4.5, class: 'raum-punkt ' + (cls || '') }));
        name(q, 7, 13, cls, pn);
      }
      box.replaceChildren(svg);
    }
    let von = null;
    const drehe = (dx, dy) => { theta -= dx * 0.01; phi = Math.max(-0.2, Math.min(1.5, phi + dy * 0.01)); zeichne(); };
    box.addEventListener('pointerdown', e => { von = [e.clientX, e.clientY]; box.setPointerCapture(e.pointerId); });
    box.addEventListener('pointermove', e => { if (von) { drehe(e.clientX - von[0], e.clientY - von[1]); von = [e.clientX, e.clientY]; } });
    for (const n of ['pointerup', 'pointercancel']) box.addEventListener(n, () => { von = null; });
    box.addEventListener('keydown', e => { const s = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, -12], ArrowDown: [0, 12] }[e.key]; if (s) { drehe(...s); e.preventDefault(); } });
    zeichne();
    return { box, zeichne };
  }

  LA.raum = { plus, minus, mal, skalar, gleich, kreuz, null3, parallel, num, punkt, ausschnitt, blick, spalte, pfeil, gleichung, ansicht };
})(typeof globalThis !== 'undefined' ? globalThis : this);
