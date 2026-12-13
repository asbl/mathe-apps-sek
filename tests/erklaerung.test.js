/* Tests für core/erweiterungen/erklaerung.js (ohne Browser: Auswahl der Erklärung zu Übung und Fehlercode): node tests/erklaerung.test.js */
'use strict';
const assert = require('assert');

globalThis.LA_DATA = { manifest: { erklaerungen: [
  { id: 'a', title: 'A', modes: ['m1', 'm3'], errorCodes: { F1: 'falle', F2: 'x' } },
  { id: 'b', title: 'B', modes: ['m2', 'm3'], errorCodes: ['F2', 'F3'] },
  { id: 'ohne', title: 'ohne Inhalt in der App', modes: ['m1'], errorCodes: ['F4'] }
] }, texts: require('../core/erweiterungen/erklaerung.texts.json'), assets: { mascots: {}, icons: {} }, build: {} };
require('../core/base.js');
require('../core/ext.js');
require('../core/erweiterungen/erklaerung.js');
const LA = globalThis.LA;
LA.app = { modes: {}, explanations: { a: { steps: () => [], mount() {} }, b: { steps: () => [], mount() {} } } };
const E = LA.erklaerung;

let n = 0;
const test = (name, fn) => { fn(); n++; };
test('nur Erklärungen mit Inhalt in der App', () => assert.deepStrictEqual(E.list().map(e => e.id), ['a', 'b']));
test('Fehlercode → Erklärung und Startschritt', () => {
  assert.deepStrictEqual([E.forError('F1', 'm1').meta.id, E.forError('F1', 'm1').step], ['a', 'falle']);
  assert.deepStrictEqual([E.forError('F3', 'm1').meta.id, E.forError('F3', 'm1').step], ['b', null]);
});
test('gleicher Fehlercode: Erklärung der laufenden Übung zuerst', () => {
  assert.strictEqual(E.forError('F2', 'm1').meta.id, 'a');
  assert.strictEqual(E.forError('F2', 'm2').meta.id, 'b');
});
test('unbekannter Code, kein Code, Erklärung ohne Inhalt: nichts', () => {
  assert.strictEqual(E.forError('XX', 'm1'), null);
  assert.strictEqual(E.forError(undefined, 'm1'), null);
  assert.strictEqual(E.forError('F4', 'm1'), null);
});
test('Haken feedback: Knopf nur bei passendem Fehler', () => {
  const ext = LA.ext.list.find(e => e.name === 'erklaerung');
  assert.strictEqual(ext.feedback({ shell: {}, res: { check: { ok: false }, task: { mode: 'm1' } } }), null);
  const acts = LA.ext.feedback({ shell: {}, res: { check: { ok: false, errorCode: 'F1' }, task: { mode: 'm1' } } });
  assert.deepStrictEqual(acts.map(a => [a.label, a.cls]), [['Erklärung ansehen', 'erk-why']]);
});
test('ohne Erklärungen im Manifest: kein Knopf, kein Fehler', () => {
  const saved = LA.data.manifest.erklaerungen;
  delete LA.data.manifest.erklaerungen;
  assert.deepStrictEqual(LA.ext.feedback({ shell: {}, res: { check: { errorCode: 'F1' }, task: { mode: 'm1' } } }), []);
  LA.data.manifest.erklaerungen = saved;
});
console.log(n + ' Tests bestanden (Erklärungen).');
