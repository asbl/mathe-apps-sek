/* Tests der optionalen Komponenten-Module (ohne Browser): node tests/components.test.js
   Lädt algebra.js (Compute Engine, vendoriert) und mathfield.js (MathLive, vendoriert, mit DOM-Stubs)
   und prüft die Wrapper-APIs LA.algebra / LA.mathfield direkt. */
'use strict';
const assert = require('assert');
const path = require('path');
const core = f => require(path.join(__dirname, '..', 'core', f));

// minimale DOM-Stubs, damit die vendorierte MathLive-Bibliothek unter Node lädt
globalThis.window = globalThis;
globalThis.document = {
  createElement: () => ({ style: {}, setAttribute() {}, appendChild() {} }),
  createElementNS: () => ({ style: {}, setAttribute() {}, appendChild() {} }),
  head: { appendChild() {} },
  addEventListener() {}
};
try { Object.defineProperty(globalThis, 'navigator', { value: { userAgent: 'node' }, configurable: true }); } catch (e) { /* Node hat navigator schon */ }
globalThis.HTMLElement = class {};
globalThis.customElements = { define() {}, get() { return undefined; } };

globalThis.LA_DATA = { manifest: {}, texts: require('../core/texts.json'), assets: { mascots: {}, icons: {} }, build: {} };
['base.js', 'rng.js', 'speech.js', 'storage.js', 'profiles.js', 'log.js', 'engine.js', 'inputs.js'].forEach(core);
core('components/algebra.js');
core('components/mathfield.js');
const LA = globalThis.LA;

let n = 0;
const test = (name, fn) => { fn(); n++; console.log('  ✔ ' + name); };

test('Module geladen und als verfügbar gemeldet', () => {
  assert.ok(LA.algebra && LA.algebra.available, 'algebra.available');
  assert.ok(LA.mathfield && LA.mathfield.available, 'mathfield.available');
  assert.ok(LA.mathfield.ML, 'MathLive-Bibliothek erreichbar');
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

test('mathfield: kanonisches LaTeX (AST-Roundtrip)', () => {
  const ML = LA.mathfield.ML;
  const canon = s => String(ML.astToLatex(ML.latexToAST(s))).replace(/\s+/g, '');
  assert.strictEqual(canon('2x + 5'), canon('2x+5'));
  assert.strictEqual(canon('x^2-4'), canon('x^2 - 4'));
  assert.notStrictEqual(canon('2x+5'), canon('2x+6'));
  assert.notStrictEqual(canon('2x+5'), canon('x2+5'));             // 2x vs. x·2? nein: verschieden
});

console.log(n + ' Tests bestanden');
