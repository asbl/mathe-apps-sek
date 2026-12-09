/* plot.js – Koordinatensystem mit Funktionsgraphen (Klasse 9/10: Potenz- und Wurzelfunktionen).
   Nur Darstellung, keine Eingabe: LA.Plot.svg(opts) liefert ein <svg>.
   Polstellen werden erkannt (Vorzeichenwechsel mit großem Betrag, nicht endliche Werte) – der Graph
   bricht dort ab, statt eine senkrechte Linie zu zeichnen. Asymptoten und Punkte optional.
   opts: { x:[min,max], y:[min,max], fns:[{ f, color, label, dash, width }], hlines:[{ y, color, dash, label }],
           vlines:[{ x, color, dash }], points:[{ x, y, color, label }], step:1, ystep (sonst step), unit:34, uy (sonst unit), title } */
(function (g) {
  'use strict';
  const LA = g.LA = g.LA || {};
  const NS = 'http://www.w3.org/2000/svg';
  const sv = (tag, attrs) => { const el = document.createElementNS(NS, tag); for (const k in attrs || {}) if (attrs[k] != null) el.setAttribute(k, attrs[k]); return el; };

  /** Punkte eines Graphen als Teilstücke (ohne Sprung über Polstellen). Reine Rechnung, testbar ohne DOM. */
  function segments(f, x0, x1, y0, y1, n) {
    const N = n || 480, span = y1 - y0, big = span * 40, out = [];
    let cur = [], prev = null;
    for (let i = 0; i <= N; i++) {
      const x = x0 + (x1 - x0) * i / N;
      let y;
      try { y = f(x); } catch (e) { y = NaN; }
      const bad = !isFinite(y) || Math.abs(y) > big;
      const jump = prev != null && !bad && Math.sign(y) !== Math.sign(prev) && Math.abs(y - prev) > span * 2;
      if (bad || jump) { if (cur.length > 1) out.push(cur); cur = []; }
      if (!bad) cur.push([x, y]);
      prev = bad ? null : y;
    }
    if (cur.length > 1) out.push(cur);
    return out;
  }

  /** Schöne Zahl für Achsen: −2 → „−2“, 0.5 → „0,5“ */
  const lab = v => (v < 0 ? '−' : '') + String(Math.abs(Math.round(v * 100) / 100)).replace('.', ',');

  function svg(opts) {
    const o = Object.assign({ x: [-3, 3], y: [-3, 3], fns: [], hlines: [], vlines: [], points: [], step: 1, unit: 34 }, opts);
    const [x0, x1] = o.x, [y0, y1] = o.y, u = o.unit, uy = o.uy || u, pad = 14, s = o.step, sy = o.ystep || s;
    const W = (x1 - x0) * u + 2 * pad, H = (y1 - y0) * uy + 2 * pad;
    const X = x => pad + (x - x0) * u, Y = y => pad + (y1 - y) * uy;
    const root = sv('svg', { class: 'pl-svg', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': o.title || 'Koordinatensystem' });
    // Inneres <svg> mit denselben Koordinaten: schneidet Graphen und Hilfslinien am Rand ab (ohne clipPath-Verweis)
    const box = cls => sv('svg', { class: cls, x: X(x0), y: Y(y1), width: (x1 - x0) * u, height: (y1 - y0) * uy, viewBox: `${X(x0)} ${Y(y1)} ${(x1 - x0) * u} ${(y1 - y0) * uy}`, overflow: 'hidden' });
    // Gitter
    const grid = sv('g', { class: 'pl-grid' });
    for (let x = Math.ceil(x0 / s) * s; x <= x1 + 1e-9; x += s) grid.append(sv('line', { x1: X(x), y1: Y(y0), x2: X(x), y2: Y(y1) }));
    for (let y = Math.ceil(y0 / sy) * sy; y <= y1 + 1e-9; y += sy) grid.append(sv('line', { x1: X(x0), y1: Y(y), x2: X(x1), y2: Y(y) }));
    root.append(grid);
    // Achsen mit Pfeil und Beschriftung
    const ax = sv('g', { class: 'pl-axes' });
    if (y0 <= 0 && y1 >= 0) ax.append(sv('line', { x1: X(x0), y1: Y(0), x2: X(x1) + 6, y2: Y(0) }), sv('path', { d: `M${X(x1) + 8},${Y(0)} l-7,-4 v8 z`, class: 'pl-arrow' }));
    if (x0 <= 0 && x1 >= 0) ax.append(sv('line', { x1: X(0), y1: Y(y0), x2: X(0), y2: Y(y1) - 6 }), sv('path', { d: `M${X(0)},${Y(y1) - 8} l-4,7 h8 z`, class: 'pl-arrow' }));
    const ticks = sv('g', { class: 'pl-ticks' });
    for (let x = Math.ceil(x0 / s) * s; x <= x1 - 0.01; x += s) if (Math.abs(x) > 1e-9 && y0 <= 0 && y1 >= 0) {
      const t = sv('text', { x: X(x), y: Y(0) + 12 }); t.textContent = lab(x); ticks.append(t);
    }
    for (let y = Math.ceil(y0 / sy) * sy; y <= y1 - 0.01 * sy; y += sy) if (Math.abs(y) > 1e-9 && x0 <= 0 && x1 >= 0) {
      const t = sv('text', { x: X(0) - 4, y: Y(y) + 3.5, class: 'pl-ty' }); t.textContent = lab(y); ticks.append(t);
    }
    root.append(ax, ticks);
    // Asymptoten und Hilfslinien
    const helpers = box('pl-helpers');
    for (const l of o.hlines) helpers.append(sv('line', { x1: X(x0), y1: Y(l.y), x2: X(x1), y2: Y(l.y), stroke: l.color || '#b32635', 'stroke-dasharray': l.dash === false ? null : '5 4', class: 'pl-help' }));
    for (const l of o.vlines) helpers.append(sv('line', { x1: X(l.x), y1: Y(y0), x2: X(l.x), y2: Y(y1), stroke: l.color || '#b32635', 'stroke-dasharray': l.dash === false ? null : '5 4', class: 'pl-help' }));
    root.append(helpers);
    // Graphen
    const graphs = box('pl-graphs'), labels = sv('g', { class: 'pl-labels' });
    o.fns.forEach((fn, i) => {
      const color = fn.color || '#1565c0';
      for (const seg of segments(fn.f, x0, x1, y0 - 1, y1 + 1)) {
        graphs.append(sv('path', { class: 'pl-graph', d: 'M' + seg.map(([x, y]) => X(x).toFixed(1) + ',' + Y(Math.max(y0 - 2, Math.min(y1 + 2, y))).toFixed(1)).join('L'),
          stroke: color, 'stroke-width': fn.width || 2.6, 'stroke-dasharray': fn.dash ? '6 4' : null, 'data-fn': String(i) }));
      }
      if (fn.label) {
        const at = labelAt(fn.f, x0, x1, y0, y1, fn.labelX);
        if (at) { const t = sv('text', { x: X(at[0]) + 6, y: Y(at[1]) - 6, fill: color, class: 'pl-fnlabel' }); t.textContent = fn.label; labels.append(t); }
      }
    });
    root.append(graphs);
    for (const p of o.points) {
      root.append(sv('circle', { cx: X(p.x), cy: Y(p.y), r: 3.6, fill: p.color || '#2f3437', class: 'pl-point' }));
      if (p.label) { const t = sv('text', { x: X(p.x) + 6, y: Y(p.y) - 6, class: 'pl-fnlabel', fill: p.color || '#2f3437' }); t.textContent = p.label; labels.append(t); }
    }
    root.append(labels);
    return root;
  }

  /** Stelle für die Beschriftung: Wunsch-x, sonst eine Stelle rechts, an der der Graph gut sichtbar ist */
  function labelAt(f, x0, x1, y0, y1, want) {
    const inside = x => { const y = f(x); return isFinite(y) && y > y0 + 0.4 && y < y1 - 0.4 ? [x, y] : null; };
    if (want != null && inside(want)) return inside(want);
    for (let i = 0; i <= 60; i++) { const x = x1 - 0.35 - (x1 - x0 - 0.7) * i / 60, p = inside(x); if (p) return p; }
    return null;
  }

  LA.Plot = { svg, segments, labelAt };
})(typeof globalThis !== 'undefined' ? globalThis : this);
