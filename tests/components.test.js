/* Tests der optionalen Komponenten-Module (ohne Browser): node tests/components.test.js
   Lädt algebra.js (Compute Engine, vendoriert), mathtasten.js, mathfield.js (MathLive, vendoriert) und raum.js
   und prüft die Wrapper-APIs direkt. Bedienung und Anzeige prüfen die Browser-Tests der Apps (s16–s18). */
'use strict';
const assert = require('assert');
const path = require('path');
const core = f => require(path.join(__dirname, '..', 'core', f));

globalThis.LA_DATA = { manifest: {}, texts: require('../core/texts.json'), assets: { mascots: {}, icons: {} }, build: {} };
['base.js', 'rng.js', 'speech.js', 'storage.js', 'profiles.js', 'log.js', 'engine.js', 'inputs.js'].forEach(core);
core('components/algebra.js');
core('components/mathtasten.js');
core('components/mathfield.js');
core('components/raum.js');
const LA = globalThis.LA;

let n = 0;
const test = (name, fn) => { fn(); n++; console.log('  ✔ ' + name); };

test('Module geladen und als verfügbar gemeldet', () => {
  assert.ok(LA.algebra && LA.algebra.available, 'algebra.available');
  assert.ok(LA.mathfield && !LA.mathfield.available, 'mathfield: unter Node ohne Bibliothek, canon() geht');
  assert.ok(LA.MathTasten && LA.inputs.loesungen && LA.inputs.mathfield, 'Eingaben registriert');
});

test('algebra.parse/diagnose: LaTeX und Plain-Text, Fehlerfälle', () => {
  const A = LA.algebra;
  assert.strictEqual(A.parse('x+1').ok, true);
  assert.strictEqual(A.parse('2x + 3 = 14').ok, true);
  assert.strictEqual(A.parse('').error, 'empty');
  assert.strictEqual(A.parse('   ').error, 'empty');
  assert.strictEqual(A.parse('x+').error, 'syntax');
  assert.strictEqual(A.diagnose('x+'), 'syntax');
  assert.strictEqual(A.diagnose('x+1'), null);
});

test('algebra.latex/simplify/equivalent: kanonisch und semantisch', () => {
  const A = LA.algebra;
  assert.strictEqual(A.latex(A.parse('2x + 3').expr), '2x+3');
  assert.strictEqual(A.simplify('2x+3x'), '5x');
  assert.strictEqual(A.equivalent('2(x+3)', '2x+6'), true);
  assert.strictEqual(A.equivalent('x+1', 'x+2'), false);
  assert.strictEqual(A.equivalent('x^2-4', '(x-2)(x+2)'), true);
});

test('algebra.equivalent: gleichwertige Oberstufen-Antworten werden erkannt', () => {
  for (const [a, b] of [
    ['0,5x', '\\frac{1}{2}x'], ['0{,}5x', '\\frac12x'], ['7x-14', '7(x-2)'], ['(x-3)^2(x+6)', 'x^3-27x+54'],
    ['\\frac{3}{4}x^2-3x', '\\frac{3x^2-12x}{4}'], ['xe^{-ax^2}', 'e^{-ax^2}\\cdot x'], ['2\\cdot x', '2x'],
    ['e^{-ax^2}(1-2ax^2)', 'e^{-ax^2}-2ax^2e^{-ax^2}'], ['e^{2x}', '(e^x)^2'], ['2\\ln(\\frac{1}{2})', '-2\\ln(2)'],
    ['\\sqrt{8}', '2\\sqrt{2}'], ['\\sin(x)^2+\\cos(x)^2', '1'], ['2\\cos(2x)', '2\\cos(x)^2-2\\sin(x)^2'],
    ['\\left(x+1\\right)^2', 'x^2+2x+1'], ['\\frac34x^2-3x', '0,75x^2-3x'],
    // getippte Schreibweise
    ['e^(2x)', 'e^{2x}'], ['3/4x^2-3x', '\\frac{3}{4}x^2-3x'], ['x*e^(-x)', 'xe^{-x}'], ['ln(2)', '\\ln(2)'], ['2ln(x)', '2\\ln(x)'],
    ['sqrt(8)', '\\sqrt{8}'], ['x²−4', '(x-2)(x+2)'], ['2·x', '2x'],
    // Gleichungen mit zwei Variablen
    ['y=9x-52', '9x-y=52'], ['y=9x-52', '2y+104=18x']
  ]) assert.strictEqual(LA.algebra.equivalent(a, b), true, a + ' = ' + b);
});

test('algebra.equivalent: falsche und unlesbare Antworten werden abgelehnt', () => {
  for (const [a, b] of [
    ['7x-13', '7(x-2)'], ['kx', '3x'], ['\\frac{1}{3}x^3+C', '\\frac{1}{3}x^3'], ['e^{-ax^2}(1-2ax)', 'e^{-ax^2}-2ax^2e^{-ax^2}'],
    ['e^{2x}', 'e^x'], ['2\\ln(\\frac{1}{2})', '\\ln(5)'], ['\\ln(x^2)', '2\\ln(x)'], ['\\sqrt{x^2}', 'x'], ['f(x)', '3x'],
    ['x+1)', 'x+2'], ['e^(2x', 'e^{2x}'], ['', '0'], ['\\sqrt{-x}', '\\ln(-x)'], ['3/(4x)', '\\frac{3}{4}x'], ['0,33', '\\frac{1}{3}'],
    ['y=9x-52', 'y=9x+52'], ['y=2x+1', 'y=3x'], ['9x-52', 'y=9x-52']
  ]) assert.strictEqual(LA.algebra.equivalent(a, b), false, a + ' ≠ ' + b);
});

test('algebra.solve: linear, quadratisch, Potenzgleichungen, biquadratisch', () => {
  const solve = eq => {
    const s = LA.algebra.solve(eq, 'x');
    assert.ok(s.ok, eq + ' lösbar');
    return s.solutions.map(x => x.num).sort((a, b) => a - b);
  };
  assert.deepStrictEqual(solve('3x+5=14'), [3]);
  assert.deepStrictEqual(solve('x^2-5x+6=0'), [2, 3]);
  assert.deepStrictEqual(solve('x^3=-27'), [-3]);
  assert.deepStrictEqual(solve('x^2=16'), [-4, 4]);
  assert.deepStrictEqual(solve('x^2=-4'), []);                    // keine reelle Lösung
  assert.deepStrictEqual(solve('x^6=64'), [-2, 2]);
  assert.deepStrictEqual(solve('x^4-5x^2+4=0'), [-2, -1, 1, 2]);   // Substitution z=x^2
  assert.deepStrictEqual(solve('2x^2=8'), [-2, 2]);
});

test('mathfield.canon: gleiche Formel in verschiedenen Schreibweisen', () => {
  const c = LA.mathfield.canon;
  for (const [a, b] of [['2x + 5', '2x+5'], ['\\frac34x', '\\frac{3}{4}x'], ['\\frac{1}2', '\\frac12'], ['x^2', 'x^{2}'], ['2\\cdot5', '2 \\cdot 5'],
    ['2*5', '2\\cdot5'], ['\\left(x+1\\right)', '(x+1)'], ['0{,}5x', '0,5x'], ['\\sqrt2', '\\sqrt{2}'], ['2\\cdot x', '2\\cdot  x']]) assert.strictEqual(c(a), c(b), a + ' = ' + b);
  for (const [a, b] of [['2x+5', '2x+6'], ['2x+5', 'x2+5'], ['2x+3', '3+2x'], ['x^2', 'x2'], ['x^{12}', 'x^12'], ['2x', '2\\cdot x']]) assert.notStrictEqual(c(a), c(b), a + ' ≠ ' + b);
  assert.strictEqual(c(''), null);
});

test('algebra liest, was das Mathfield liefert', () => {
  for (const [a, b] of [['\\frac34x^2-3x', '3/4x^2-3x'], ['2\\cdot x', '2x'], ['e^{\\left(2x\\right)}', 'e^{2x}'], ['\\sqrt{\\left(8\\right)}', '\\sqrt8'], ['x^{2}+1', 'x^2+1'],
    ['\\ln\\left(x\\right)', '\\ln x']]) assert.strictEqual(LA.algebra.equivalent(a, b), true, a + ' = ' + b);
});

test('mathtasten: Tastensätze', () => {
  const w = LA.MathTasten.auswahl;
  assert.deepStrictEqual(w({ satz: 'zahl', ohne: ['pm'] }).slice(8), ['1', '2', '3', 'komma', '0']);
  const t = w({ satz: 'term', dazu: ['ehoch', 'x'], ohne: ['gleich'] });
  assert.strictEqual(t.filter(n => n === 'x').length, 1);          // keine doppelten Tasten
  assert.ok(t.indexOf('ehoch') < t.indexOf('links') && !t.includes('gleich'));
  assert.throws(() => w({ satz: 'zahl', dazu: ['gibtsnicht'] }));
});

test('loesungen: Tippen in einer Zahlenlücke', () => {
  const tippe = folge => folge.split(' ').reduce(LA.inputs.loesungen.tippe, '');
  assert.strictEqual(tippe('4 minus'), '−4');                       // Vorzeichen auch nachträglich
  assert.strictEqual(tippe('minus 4 minus'), '4');
  assert.strictEqual(tippe('minus 4 pm'), '±4');
  assert.strictEqual(tippe('komma 0 komma 5 komma'), '0,5');
  assert.strictEqual(tippe('0 7'), '7');
  assert.strictEqual(tippe('1 2 del'), '1');
});

test('luecken: Dezimalzahlen, Brüche und Vorzeichen', () => {
  const { lies, tippe } = LA.inputs.luecken, folge = s => s.split(' ').reduce((z, name) => tippe(z, name, false, 9), '');
  assert.deepStrictEqual(['−3/2', '-3', '0,5', '0,32/0,5', '6/4'].map(lies), [-1.5, -3, 0.5, 0.64, 1.5]);
  assert.ok(['', '−', '1/', '/2', '1/0', '3,', '1/2/3'].every(s => isNaN(lies(s))));
  assert.strictEqual(folge('komma bruch 3 bruch bruch 5'), '3/5');
  assert.strictEqual(folge('0 komma komma 4 minus'), '−0,4');
  assert.strictEqual(folge('0 komma 3 bruch 0 komma 5 del'), '0,3/0,');
  assert.strictEqual(tippe('12', '7', true, 9), '7');                // gerade gewählt: überschreiben
  assert.strictEqual(tippe('12', 'minus', true, 9), '−');
  assert.strictEqual(tippe('123', '4', false, 3), '123');
});

test('raum: Vektorrechnung, Schreibweise, Ausschnitt einer Ebene', () => {
  const V = LA.raum;
  assert.deepStrictEqual(V.kreuz([1, 0, 0], [0, 1, 0]), [0, 0, 1]);
  assert.deepStrictEqual(V.minus([3, 1, 0], V.mal(2, [1, 1, -1])), [1, -1, 2]);
  assert.ok(V.parallel([1, -2, 3], [-2, 4, -6]) && !V.parallel([1, 2, 3], [1, 2, 4]));
  assert.deepStrictEqual([-1.5, 0, -0, 7, 1 / 3].map(V.num), ['−3/2', '0', '0', '7', '0,33']);
  assert.strictEqual(V.punkt('P', [1, -2, 0.5]), 'P(1\u00a0|\u00a0−2\u00a0|\u00a01/2)');
  for (const [n, d] of [[[2, 1, 2], 6], [[0, 0, 3], -6], [[1, 0, 0], 2], [[-1, 4, 0], 0]]) {
    const e = V.ausschnitt(n, d, [1, 2, 3], 2);
    for (const p of e) assert.ok(Math.abs(V.skalar(n, p) - d) < 1e-9, 'Ecke liegt in der Ebene');
    e.forEach((p, i) => assert.ok(Math.abs(Math.hypot(...V.minus(p, e[(i + 1) % 4])) - 4) < 1e-9, 'Seitenlänge'));
  }
  assert.deepStrictEqual(V.blick(), [0.5, 0.35]);
  let knapp = 1, frontal = 0;
  for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) for (let c = 0; c <= 4; c++) if (a || b || c) {
    const [t, p] = V.blick([a, b, c]), w = Math.abs(V.skalar([a, b, c], [Math.cos(t) * Math.cos(p), Math.sin(t) * Math.cos(p), Math.sin(p)])) / Math.hypot(a, b, c);
    knapp = Math.min(knapp, w); frontal = Math.max(frontal, w);
  }
  assert.ok(knapp > 0.15 && frontal < 0.93, 'Ebene ist schräg zu sehen: ' + knapp + ' ' + frontal);
});

console.log(n + ' Tests bestanden');
