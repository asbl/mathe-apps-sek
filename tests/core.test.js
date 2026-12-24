/* Tests der Kernlogik (ohne Browser): node tests/core.test.js */
'use strict';
const assert = require('assert');
const path = require('path');
const core = f => require(path.join(__dirname, '..', 'core', f));
globalThis.LA_DATA = { manifest: {}, texts: require('../core/texts.json'), assets: { mascots: {}, icons: {} }, build: {} };
['base.js', 'rng.js', 'speech.js', 'storage.js', 'profiles.js', 'log.js', 'engine.js', 'embed.js', 'ansicht.js', 'ext.js', 'preset.js', 'scorm.js', 'hefte.js'].forEach(core);
const LA = globalThis.LA;
let n = 0;
const test = (name, fn) => { fn(); n++; console.log('  ✔ ' + name); };

test('Einbettung: nur auf Anforderung, online nur an die eigene Herkunft', () => {
  const targets = [];
  globalThis.parent = {postMessage(message, target) { targets.push(target); }};
  globalThis.location = {protocol: 'https:', origin: 'https://schule.invalid'};
  try {
    assert.strictEqual(LA.embed.post({}), false);
    LA.embed.params.embed = true;
    assert.strictEqual(LA.embed.post({}), true);
    globalThis.location = {protocol: 'file:', origin: 'null'};
    assert.strictEqual(LA.embed.post({}), true);
    assert.deepStrictEqual(targets, ['https://schule.invalid', '*']);
  } finally {
    LA.embed.params.embed = false;
    delete globalThis.location;
    delete globalThis.parent;
  }
});

test('zahlwort: Liste 0–1 000 000', () => {
  const list = { 0: 'null', 1: 'eins', 7: 'sieben', 10: 'zehn', 11: 'elf', 12: 'zwölf', 13: 'dreizehn', 16: 'sechzehn', 17: 'siebzehn', 19: 'neunzehn',
    20: 'zwanzig', 21: 'einundzwanzig', 30: 'dreißig', 31: 'einunddreißig', 46: 'sechsundvierzig', 47: 'siebenundvierzig', 60: 'sechzig', 66: 'sechsundsechzig',
    70: 'siebzig', 77: 'siebenundsiebzig', 99: 'neunundneunzig', 100: 'hundert', 101: 'hunderteins', 110: 'hundertzehn', 121: 'hunderteinundzwanzig',
    200: 'zweihundert', 301: 'dreihunderteins', 495: 'vierhundertfünfundneunzig', 999: 'neunhundertneunundneunzig', 1000: 'tausend', 1001: 'tausendeins',
    1100: 'tausendeinhundert', 2000: 'zweitausend', 2021: 'zweitausendeinundzwanzig', 10000: 'zehntausend', 21000: 'einundzwanzigtausend',
    100000: 'hunderttausend', 101000: 'hunderteintausend', 999999: 'neunhundertneunundneunzigtausendneunhundertneunundneunzig', 1000000: 'eine Million' };
  for (const [k, v] of Object.entries(list)) assert.strictEqual(LA.speech.zahlwort(+k), v, k);
  const seen = new Set();
  for (let i = 0; i <= 1000; i++) { const w = LA.speech.zahlwort(i); assert.ok(/^[a-zäöüß]+$/.test(w), i + ' ' + w); assert.ok(!seen.has(w), 'doppelt ' + w); seen.add(w); }
});

test('sayable: Rechenzeichen werden sprechbar', () => {
  assert.strictEqual(LA.speech.sayable('7 · 8 = ___'), '7 mal 8 gleich Lücke');
  assert.strictEqual(LA.speech.sayable('13 − 5'), '13 minus 5');
  assert.strictEqual(LA.speech.sayable('14 : 4'), '14 geteilt durch 4');
  assert.strictEqual(LA.speech.sayable('8 + 5'), '8 plus 5');
});

test('rng: mulberry32 ist reproduzierbar, Grenzen stimmen', () => {
  const a = LA.rng.mulberry32(42), b = LA.rng.mulberry32(42), c = LA.rng.mulberry32(43);
  const sa = Array.from({ length: 50 }, () => a.next()), sb = Array.from({ length: 50 }, () => b.next()), sc = Array.from({ length: 50 }, () => c.next());
  assert.deepStrictEqual(sa, sb); assert.notDeepStrictEqual(sa, sc);
  const r = LA.rng.mulberry32(1); const seen = new Set();
  for (let i = 0; i < 5000; i++) { const x = r.int(3, 7); assert.ok(x >= 3 && x <= 7); seen.add(x); }
  assert.strictEqual(seen.size, 5);
  assert.deepStrictEqual(LA.rng.mulberry32(5).shuffle([1, 2, 3, 4, 5]).sort(), [1, 2, 3, 4, 5]);
  assert.strictEqual(LA.rng.seedFrom('123'), 123);
  assert.strictEqual(LA.rng.seedFrom('klasse2a'), LA.rng.seedFrom('klasse2a'));
  const f = LA.rng.fair.int(1, 6); assert.ok(f >= 1 && f <= 6);
});

test('ansicht: ohne Angabe voll, Bausteine zuschaltbar', () => {
  const A = LA.ansicht, mit = s => { A.wahl = A.parse(s); return A.BAUSTEINE.filter(b => A.an(b)); }, vorher = A.wahl;
  assert.deepStrictEqual(mit(''), A.BAUSTEINE);
  assert.deepStrictEqual(mit('?ansicht=gibtsnicht'), A.BAUSTEINE);
  assert.deepStrictEqual(mit('?ansicht=constructor'), A.BAUSTEINE);
  assert.deepStrictEqual(mit('?ansicht=kern'), []);
  assert.deepStrictEqual(mit('?ansicht=ueben'), ['hilfe', 'wiederholung', 'punkte', 'beispiel']);
  assert.deepStrictEqual(mit('?ansicht=Kern&mit=figur,%20punkte,quatsch'), ['punkte', 'figur']);
  A.wahl = vorher;
});
test('Runde ohne Wiederholung: Aufgaben mit Hilfe kommen nicht noch einmal', () => {
  const lauf = wiederholen => {
    let n = 0;
    const r = new LA.engine.Round({ appId: 'x', modeId: 'm', level: 1, lp: 'S', size: 3, rng: LA.rng.mulberry32(1), wiederholen, mode: { generate: () => ({ key: 'k' + ++n, solution: 1 }), check: (t, a) => ({ ok: a === 1 }) } });
    let i = 0;
    while (r.next()) { if (i++ === 0) r.help(); r.submit(1); }
    return [r.entries.length, r.summary().correct, r.summary().total];
  };
  assert.deepStrictEqual([lauf(undefined), lauf(true), lauf(false)], [[4, 2, 3], [4, 2, 3], [3, 2, 3]]);
});
test('ansicht: rueckmeldung=aus schlägt Ansicht und mit', () => {
  const A = LA.ansicht, vorher = A.wahl, mit = s => { A.wahl = A.parse(s); return [A.still, ...A.BAUSTEINE.filter(b => A.an(b))]; };
  assert.deepStrictEqual(mit('?rueckmeldung=aus'), [true, 'punkte', 'auswahl', 'kopf', 'figur']);
  assert.deepStrictEqual(mit('?ansicht=kern&rueckmeldung=aus&mit=hilfe,lob,sterne'), [true, 'punkte']);
  assert.deepStrictEqual(mit('?ansicht=kern&rueckmeldung=an'), [false]);
  A.wahl = vorher;
});
test('Runde mit einem Versuch: gewertet, aber ohne Ergebnis, Hilfe und Wiederholung', () => {
  let n = 0;
  const r = new LA.engine.Round({ appId: 'x', modeId: 'm', level: 1, lp: 'S', size: 3, rng: LA.rng.mulberry32(1), einVersuch: true, wiederholen: false,
    mode: { generate: () => ({ key: 'k' + ++n }), check: (t, a) => (a === 1 ? { ok: true } : { ok: false, errorCode: 'X' }) } });
  const out = [1, 2, 1].map(a => { r.next(); return [r.help(), r.submit(a).result, r.submit(1)]; });
  assert.deepStrictEqual(out, [[null, 'abgegeben', null], [null, 'abgegeben', null], [null, 'abgegeben', null]]);
  assert.strictEqual(r.next(), null);
  assert.deepStrictEqual(r.entries.map(e => [e.ok, e.tries, e.hint, e.err]), [[true, 1, 0, []], [false, 1, 0, ['X']], [true, 1, 0, []]]);
  assert.deepStrictEqual([r.summary().correct, r.summary().total], [2, 3]);
});
test('embed: URL-Parameter', () => {
  const p = LA.embed.parse('?profil=F&modus=blitz&stufe=4&runde=5&embed=1&lock=1&seed=abc');
  assert.deepStrictEqual(p, { profil: 'F', modus: 'blitz', stufe: 4, runde: 5, embed: true, lock: true, seed: 'abc', werkzeug: false, leise: false, beispiel: false, nichtleser: false, klasse: null });
  assert.deepStrictEqual([LA.embed.parse('?nichtleser=1&klasse=1').nichtleser, LA.embed.parse('?klasse=1').klasse, LA.embed.parse('?klasse=7').klasse], [true, 1, null]);
  assert.deepStrictEqual([LA.embed.parse('?leise=1&beispiel=1').leise, LA.embed.parse('?leise=1&beispiel=1').beispiel, LA.embed.parse('').leise], [true, true, false]);
  assert.strictEqual(LA.embed.parse('?profil=fuchs').profil, 'Fuchs');
  assert.strictEqual(LA.embed.parse('?profil=x&runde=99&stufe=abc').profil, null);
  assert.strictEqual(LA.embed.parse('?runde=99').runde, null);
  assert.strictEqual(LA.embed.parse('?werkzeug=1').werkzeug, true);
  const msg = LA.embed.message({ app: 'a1', mode: 'blitz', level: 4, correct: 7, total: 8, withHelp: 1, errors: { 'Z±1': 1 }, durationMs: 93000, pct: 0.875, stars: 2 });
  assert.deepStrictEqual(msg, { type: 'ggs-lernapp-result', version: 1, app: 'a1', mode: 'blitz', level: 4, correct: 7, total: 8, withHelp: 1, errors: { 'Z±1': 1 }, durationMs: 93000 });
});

const memBackend = () => { const m = {}; return { m, getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; } }; };

test('storage: Schlüssel, Version, Migration, Fallback auf Arbeitsspeicher', () => {
  const be = memBackend();
  assert.strictEqual(LA.storage.init('a1', be), true);
  LA.storage.save('profiles', { profiles: [] });
  assert.ok('ggs-lernapps:v1:a1:profiles' in be.m);
  assert.strictEqual(JSON.parse(be.m['ggs-lernapps:v1:a1:profiles']).v, 1);
  be.m['ggs-lernapps:v1:a1:alt'] = JSON.stringify({ cur: { x: 2 } });           // Stand ohne Versionsfeld
  assert.deepStrictEqual(LA.storage.load('alt'), { cur: { x: 2 }, v: 1 });
  be.m['ggs-lernapps:v1:a1:kaputt'] = '{nicht json';
  assert.strictEqual(LA.storage.load('kaputt'), null);
  const broken = { getItem() { throw new Error('SecurityError'); }, setItem() { throw new Error('QuotaExceeded'); }, removeItem() {} };
  assert.strictEqual(LA.storage.init('a1', broken), false);
  assert.strictEqual(LA.storage.persistent, false);
  LA.storage.save('p1', { stars: 3 });
  assert.strictEqual(LA.storage.load('p1').stars, 3);                             // läuft im Arbeitsspeicher weiter
  // Speicher fällt erst später aus (z. B. voll)
  const be2 = memBackend(); LA.storage.init('a1', be2);
  be2.setItem = () => { throw new Error('voll'); };
  assert.strictEqual(LA.storage.save('p2', { stars: 1 }), false);
  assert.strictEqual(LA.storage.persistent, false);
  assert.strictEqual(LA.storage.load('p2').stars, 1);
});

const manifest = {
  id: 't1', settings: { x: 1 },
  modes: [{ id: 'mat', phase: 1 }, { id: 'augenzu', phase: 3 }, { id: 'sym', phase: 4 }, { id: 'zeit', phase: 4, timed: true }, { id: 'fuchs', profiles: ['Fuchs'] }],
  levels: [{ id: 1 }, { id: 2 }, { id: 3 }],
  errorCodes: { 'Z±1': 'Zählfehler um eins' },
  competences: [{ id: 'k1', title: 'Kompetenz 1', modes: ['mat', 'augenzu', 'sym'], hefte: { standard: ['K1-3 S. ?'], F: [] } }]
};

test('profiles: anlegen, ändern, löschen, Export/Import', () => {
  LA.data.manifest = manifest;
  LA.storage.init('t1', memBackend());
  const P = LA.profiles; P.load();
  assert.strictEqual(P.settings.roundF, 5); assert.strictEqual(P.settings.roundS, 8); assert.strictEqual(P.settings.roundFuchs, 6);
  assert.strictEqual(P.settings.app.x, 1);
  const mia = P.add({ name: '  Mia  ', lp: 'F' }), ben = P.add({ name: 'Ben', animal: 'hund', lp: 'Fuchs' });
  assert.strictEqual(mia.name, 'Mia'); assert.strictEqual(P.add({ name: '   ' }), null);
  assert.strictEqual(P.roundSize('F'), 5); assert.strictEqual(P.roundSize('Fuchs'), 6);
  P.saveData(mia.id, Object.assign(P.freshData(), { stars: 7 }));
  const exp = JSON.parse(JSON.stringify(P.exportAll(true)));
  assert.strictEqual(exp.type, 'ggs-lernapps-export'); assert.strictEqual(exp.data[mia.id].stars, 7);
  P.remove(mia.id); P.remove(ben.id);
  assert.strictEqual(P.list().length, 0); assert.strictEqual(LA.storage.load(mia.id), null);
  const res = P.importAll(exp);
  assert.deepStrictEqual([res.ok, res.added, res.data], [true, 2, 1]);
  assert.strictEqual(P.loadData(mia.id).stars, 7);
  // Klassenliste in einer anderen App übernehmen: nur Profile, keine Arbeitsstände
  LA.storage.init('t2', memBackend()); P.load();
  const res2 = P.importAll(exp);
  assert.deepStrictEqual([res2.ok, res2.added, res2.data, res2.sameApp], [true, 2, 0, false]);
  assert.strictEqual(P.list().find(p => p.name === 'Ben').lp, 'Fuchs');
  assert.strictEqual(P.importAll({ foo: 1 }).ok, false);
});

/* Test-Modus: Aufgabe „a + b“, Antwort Zahl. */
const mode = {
  generate(level, lp, rng) { const a = rng.int(1, 9), b = rng.int(1, 9); return { key: a + '+' + b, swapKey: b + '+' + a, solution: a + b, meta: { competence: 'k1' } }; },
  check(task, ans) { return ans === task.solution ? { ok: true } : Math.abs(ans - task.solution) === 1 ? { ok: false, errorCode: 'Z±1' } : { ok: false }; }
};
const newRound = (size, seed) => { let clock = 0; return new LA.engine.Round({ appId: 't1', modeId: 'sym', mode, level: 1, lp: 'S', size, rng: LA.rng.mulberry32(seed || 1), now: () => (clock += 1000) }); };

test('engine: Rückmeldestufen grün / nochmal / Hilfe 1 / Hilfe 2', () => {
  const r = newRound(3);
  let t = r.next();
  assert.strictEqual(r.submit(t.solution).result, 'ok');
  t = r.next();
  assert.strictEqual(r.submit(t.solution + 1).result, 'again');
  assert.strictEqual(r.submit(t.solution + 5).result, 'hint1');
  assert.strictEqual(r.submit(t.solution).result, 'ok');             // mit Hilfe gelöst
  t = r.next();
  assert.strictEqual(r.submit(0).result, 'again');
  assert.strictEqual(r.submit(0).result, 'hint1');
  assert.strictEqual(r.submit(0).result, 'solution');                 // Lösung mit Weg
  assert.strictEqual(r.submit(t.solution), null);                     // Aufgabe ist abgeschlossen
  // zwei Aufgaben mit Hilfe → kommen am Ende in veränderter Form erneut
  const keys = r.entries.map(e => e.task);
  const r1 = r.next(), r2 = (r.submit(r1.solution), r.next());
  assert.ok(r1.rep && r2.rep); assert.ok(!keys.includes(r1.key) && !keys.includes(r2.key));
  r.submit(r2.solution - 1); r.submit(r2.solution);                   // Wiederholung mit einem Fehler → nicht nochmals wiederholen
  assert.strictEqual(r.next(), null); assert.ok(r.finished);
  const s = r.summary();
  assert.deepStrictEqual([s.correct, s.total, s.withHelp, s.repeats, s.stars], [1, 3, 2, 2, 0]);
  assert.strictEqual(s.errors['Z±1'], 2); assert.strictEqual(s.errors.SONST, 4);
  const e = r.entries[1];
  assert.deepStrictEqual([e.ok, e.tries, e.hint, e.err.length, e.c, e.app, e.mode, e.level], [true, 3, 1, 2, 'k1', 't1', 'sym', 1]);
  assert.deepStrictEqual([r.entries[2].ok, r.entries[2].hint, r.entries[2].tries], [false, 2, 3]);
  assert.strictEqual(r.entries[3].rep, 1);
});

test('engine: Hilfe auf Wunsch, 3 Fehler in Folge, Sterne', () => {
  const r = newRound(4);
  let t = r.next();
  assert.strictEqual(r.help().result, 'hint1');
  assert.strictEqual(r.submit(t.solution).result, 'ok');
  assert.strictEqual(r.entries[0].hint, 1); assert.strictEqual(r.wantsEasier(), false);
  t = r.next(); r.help(); const sol = r.help(); assert.strictEqual(sol.result, 'solution'); assert.strictEqual(sol.task, t, 'Lösung auf Wunsch liefert die Aufgabe mit');
  t = r.next(); r.submit(-1); r.submit(-1); r.submit(t.solution);
  assert.strictEqual(r.wantsEasier(), true); assert.strictEqual(r.wantsEasier(), false);     // nur einmal je Runde
  assert.deepStrictEqual([0, 0.39, 0.4, 0.69, 0.7, 0.89, 0.9, 1].map(LA.engine.stars), [0, 0, 1, 1, 2, 2, 3, 3]);
});

test('engine: keine doppelten Aufgaben, keine Tauschaufgabe direkt hintereinander, deterministisch', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const r = newRound(8, seed); const keys = []; let prev = null, t;
    while ((t = r.next())) { assert.ok(!keys.includes(t.key), 'doppelt'); if (prev) assert.notStrictEqual(t.key, prev.swapKey, 'Tauschaufgabe'); keys.push(t.key); prev = t; r.submit(t.solution); }
    assert.strictEqual(keys.length, 8);
    const r2 = newRound(8, seed); const keys2 = []; while ((t = r2.next())) { keys2.push(t.key); r2.submit(t.solution); }
    assert.deepStrictEqual(keys, keys2);
  }
});

const entry = (ok, hint, o) => Object.assign({ t: 1, app: 't1', mode: 'sym', level: 1, task: 'x', q: '3 + 4', answer: ok && !hint ? [7] : [8, 7], ok, tries: 1, hint, ms: 2000, err: ok && !hint ? [] : ['Z±1'], c: 'k1' }, o);
const pdataWith = (good, bad, o) => { const p = LA.profiles.freshData(); for (let i = 0; i < bad; i++) LA.log.add(p, entry(true, 1, o)); for (let i = 0; i < good; i++) LA.log.add(p, entry(true, 0, o)); return p; };

test('log: Einstufung sicher / teilweise sicher / Förderbedarf / zu wenig Daten', () => {
  assert.strictEqual(LA.log.classify(9, 9), 'wenig');
  assert.strictEqual(LA.log.classify(10, 8), 'sicher');
  assert.strictEqual(LA.log.classify(10, 7), 'teilweise');
  assert.strictEqual(LA.log.classify(10, 5), 'teilweise');
  assert.strictEqual(LA.log.classify(20, 9), 'foerder');
  const c = LA.log.competenceStats(pdataWith(16, 4), manifest)[0];
  assert.deepStrictEqual([c.n, c.ok0, c.pct, c.cls, c.avgSec], [20, 16, 80, 'sicher', 2]);
  assert.deepStrictEqual(c.hefte.standard, ['K1-3 S. ?']);
  // Einstufung richtet sich nach den letzten 20 Aufgaben: 30 alte mit Hilfe, dann 20 ohne Hilfe
  const p = pdataWith(20, 30);
  const c2 = LA.log.competenceStats(p, manifest)[0];
  assert.deepStrictEqual([c2.n, c2.pct, c2.recentPct, c2.cls], [50, 40, 100, 'sicher']);
  const errs = LA.log.errorStats(p, manifest);
  assert.deepStrictEqual([errs[0].code, errs[0].n, errs[0].title, errs[0].examples[0]], ['Z±1', 30, 'Zählfehler um eins', '3 + 4 → 8']);
});

test('log: höchstens 2000 Einträge, ältere werden zusammengefasst; CSV', () => {
  const p = pdataWith(1500, 700);
  assert.strictEqual(p.log.length, 2000);
  assert.deepStrictEqual([p.agg.k1.n, p.agg.k1.ok0, p.agg.k1.err['Z±1']], [200, 0, 200]);
  const c = LA.log.competenceStats(p, manifest)[0];
  assert.deepStrictEqual([c.n, c.ok0], [2200, 1500]);
  assert.strictEqual(LA.log.errorStats(p, manifest)[0].n, 700);
  const csv = LA.log.toCSV([{ profile: { name: 'Mia; "die Schnelle"', lp: 'F' }, pdata: p }], manifest);
  const lines = csv.replace(/\r\n$/, '').split('\r\n');
  assert.strictEqual(lines.length, 2);
  assert.ok(lines[0].startsWith('﻿Kind;Lernprofil;Kompetenz'));
  assert.ok(lines[1].startsWith('"Mia; ""die Schnelle""";F;Kompetenz 1;2200;1500;68;100;sicher;2;'));
});

test('engine: Stufenaufstieg (8 von 10, F: 9 von 10), Abstieg unter 50 %, Sperren', () => {
  const S = { fConfirmLevelUp: false }, base = { manifest, modeId: 'sym', level: 1, settings: S, locked: [] };
  const adv = (pdata, lp, extra) => LA.engine.levelAdvice(Object.assign({}, base, { pdata, lp }, extra));
  assert.strictEqual(adv(pdataWith(8, 2), 'S').up, 2);
  assert.strictEqual(adv(pdataWith(7, 3), 'S').up, null);
  assert.strictEqual(adv(pdataWith(8, 0), 'S').up, null);                       // erst 8 Aufgaben
  assert.strictEqual(adv(pdataWith(8, 2), 'F').up, null);
  assert.strictEqual(adv(pdataWith(9, 1), 'F').up, 2);
  const blocked = adv(pdataWith(9, 1), 'F', { settings: { fConfirmLevelUp: true } });
  assert.deepStrictEqual([blocked.up, blocked.upBlocked], [null, true]);       // Lehrkraft bestätigt
  const locked = adv(pdataWith(10, 0), 'S', { locked: [2] });
  assert.deepStrictEqual([locked.up, locked.upBlocked], [null, true]);
  assert.strictEqual(adv(pdataWith(10, 0, { level: 3 }), 'S', { level: 3 }).up, null);     // höchste Stufe
  assert.strictEqual(adv(pdataWith(0, 0), 'S', { level: 2, summary: { total: 8, pct: 0.375 } }).down, 1);
  assert.strictEqual(adv(pdataWith(0, 0), 'S', { level: 2, summary: { total: 8, pct: 0.5 } }).down, null);
  assert.strictEqual(adv(pdataWith(0, 0), 'S', { level: 1, summary: { total: 8, pct: 0 } }).down, null);
  assert.strictEqual(adv(pdataWith(0, 0), 'S', { level: 3, locked: [2], summary: { total: 8, pct: 0 } }).down, 1);
});

test('engine: Modi je Lernprofil, Phasenlogik', () => {
  const ids = (lp, s) => LA.engine.modesFor(manifest, lp, Object.assign({ modesOff: [], timedModes: true }, s)).map(m => m.id);
  assert.deepStrictEqual(ids('S'), ['mat', 'augenzu', 'sym', 'zeit']);
  assert.deepStrictEqual(ids('F'), ['mat', 'augenzu', 'sym']);                  // keine Zeitspiele im F-Profil
  assert.deepStrictEqual(ids('Fuchs'), ['mat', 'augenzu', 'sym', 'zeit', 'fuchs']);
  assert.deepStrictEqual(ids('S', { timedModes: false, modesOff: ['mat'] }), ['augenzu', 'sym']);
  // Phase 4 sicher → Phase 3 wird auf dieser Stufe nicht mehr angeboten
  const p = pdataWith(10, 0);
  assert.strictEqual(LA.engine.offered(manifest, p, 'augenzu', 1), false);
  assert.strictEqual(LA.engine.offered(manifest, p, 'augenzu', 2), true);
  assert.strictEqual(LA.engine.offered(manifest, p, 'mat', 1), true);
  assert.strictEqual(LA.engine.offered(manifest, pdataWith(5, 5), 'augenzu', 1), true);
  // Probleme in Phase 4 → zurück auf Phase 3, sonst Phase 1
  assert.strictEqual(LA.engine.fallbackMode(manifest, 'sym', 'S', { modesOff: [] }), 'augenzu');
  assert.strictEqual(LA.engine.fallbackMode(manifest, 'sym', 'S', { modesOff: ['augenzu'] }), 'mat');
  assert.strictEqual(LA.engine.fallbackMode(manifest, 'mat', 'S', { modesOff: [] }), null);
});

test('engine: Leitner-Kasten mit 5 Fächern', () => {
  const L = new LA.engine.Leitner();
  ['2·3', '2·4', '2·5'].forEach(k => L.add(k, 0));
  assert.deepStrictEqual(L.due(0), ['2·3', '2·4', '2·5']);
  assert.strictEqual(L.answer('2·3', true, true, 0), 2);        // richtig und schnell → Fach 2, fällig in 2 Tagen
  assert.strictEqual(L.answer('2·4', true, false, 0), 1);       // richtig, aber langsam → bleibt
  assert.strictEqual(L.answer('2·5', false, false, 0), 1);
  assert.deepStrictEqual(L.due(1), ['2·4', '2·5']);
  assert.deepStrictEqual(L.due(2), ['2·4', '2·5', '2·3']);
  for (let d = 2; d < 40 && L.box('2·3') < 5; d += 16) L.answer('2·3', true, true, d);
  for (let i = 0; i < 5; i++) L.answer('2·4', true, true, 3);
  assert.strictEqual(L.box('2·4'), 5);
  assert.strictEqual(L.answer('2·4', false, false, 50), 1);     // falsch → zurück in Fach 1
  assert.deepStrictEqual(L.count().slice(1), [2, 0, 0, 1, 0].map((x, i) => [L.box('2·3'), L.box('2·4'), L.box('2·5')].filter(b => b === i + 1).length));
  assert.strictEqual(L.pick(2, 60).length, 2);
  assert.deepStrictEqual(new LA.engine.Leitner(JSON.parse(JSON.stringify(L))).cards, L.cards);
});

test('scorm: Arbeitsstand bleibt unter 4000 Zeichen und lässt sich wiederherstellen', () => {
  const data = { 'cmi.core.student_name': 'Muster, Mia', 'cmi.core.student_id': '42', 'cmi.interactions._count': '0' };
  globalThis.API = { LMSInitialize: () => 'true', LMSFinish: () => 'true', LMSCommit: () => 'true', LMSGetValue: k => data[k] || '', LMSSetValue: (k, v) => { data[k] = String(v); return 'true'; } };
  globalThis.addEventListener = () => {};
  LA.data.build = { scorm: true };
  assert.strictEqual(LA.scorm.init(), true);
  assert.deepStrictEqual(LA.scorm.student(), { id: 'lms42', name: 'Mia' });
  assert.strictEqual(data['cmi.core.lesson_status'], 'incomplete');
  const p = pdataWith(1500, 700); p.cur = { sym: 2 }; p.stars = 12; p.rounds = 5;
  const packed = LA.scorm.pack(p, 'S', manifest);
  assert.ok(packed.length < 4000);
  LA.scorm.interaction(entry(false, 2, { task: '10r3b struct', answer: [12, 13] }));
  assert.strictEqual(data['cmi.interactions.0.id'], 'T1_sym_S1_10r3b-struct');
  assert.strictEqual(data['cmi.interactions.0.student_response'], '12|13');
  assert.strictEqual(data['cmi.interactions.0.result'], 'wrong');
  LA.scorm.roundDone({ pct: 0.875 }, p, 'S', manifest);
  assert.deepStrictEqual([data['cmi.core.score.raw'], data['cmi.core.lesson_status']], ['88', 'completed']);
  const fresh = LA.profiles.freshData();
  assert.strictEqual(LA.scorm.restore(fresh), true);
  assert.deepStrictEqual([fresh.cur.sym, fresh.stars, fresh.rounds, fresh.agg.k1.n], [2, 12, 5, 2200]);
  assert.strictEqual(LA.scorm.restore(fresh), false);                 // lokaler Stand ist nicht älter
  LA.scorm.finish(); assert.strictEqual(LA.scorm.active, false);
  LA.data.build = {}; delete globalThis.API;
  assert.strictEqual(LA.scorm.init(), false);                          // normale HTML-Datei: SCORM bleibt aus
});

/* ---------- Erweiterung 1.1 ---------- */
test('Q1 fmt: Dreiergruppen ab fünf Stellen mit U+202F', () => {
  const N = '\u202F';
  assert.deepStrictEqual([0, 7, 999, 4000, 9999, 40000, 40500, 999999, 1000000].map(LA.fmt), ['0', '7', '999', '4000', '9999', '40' + N + '000', '40' + N + '500', '999' + N + '999', '1' + N + '000' + N + '000']);
  assert.strictEqual(LA.fmt('12345'), '12' + N + '345');
  assert.strictEqual(LA.fmt(-12345), '−12' + N + '345');
  assert.strictEqual(LA.fmt('1234,5'), '1234,5');
  assert.strictEqual(LA.unfmt('40' + N + '000'), '40000');
  assert.deepStrictEqual(LA.PLACES, ['E', 'Z', 'H', 'T', 'ZT', 'HT', 'M']);
});
test('Q1 Vorlesen großer Zahlen in Gruppen', () => {
  const N = '\u202F';
  assert.strictEqual(LA.speech.sayNumber(743209), 'siebenhundertdreiundvierzigtausend, zweihundertneun');
  assert.strictEqual(LA.speech.sayNumber(40000), 'vierzigtausend');
  assert.strictEqual(LA.speech.sayNumber(1000000), 'eine Million');
  assert.strictEqual(LA.speech.sayable('40' + N + '500 + 4000 = 44' + N + '500'), 'vierzigtausend, fünfhundert plus 4000 gleich vierundvierzigtausend, fünfhundert');
  assert.strictEqual(LA.speech.sayable('3,25 € und 999'), '3,25 € und 999');
  for (let k = 0; k < 2000; k++) { const n = 10000 + Math.floor(k * 494.99); const w = LA.speech.sayNumber(n).replace(', ', ''); assert.strictEqual(w, LA.speech.zahlwort(n), String(n)); }
});
test('Q4 Heftverweise über Themen-IDs', () => {
  LA.data.hefte = { 'K1.zahlen_zerlegen': { klasse: 1, heft: '13', alt: '1', titel: 'Zahlen zerlegen und ergänzen' }, 'FK1.gleich_waage': { klasse: 1, heft: '3', reihe: 'Fuchs', titel: 'Gleich & Waage' } };
  assert.strictEqual(LA.hefte.label('K1.zahlen_zerlegen S. ?'), 'K1-13 „Zahlen zerlegen und ergänzen“');
  assert.strictEqual(LA.hefte.label('K1.zahlen_zerlegen S. 4', true), 'K1-13F „Zahlen zerlegen und ergänzen“ S. 4');
  assert.strictEqual(LA.hefte.label('FK1.gleich_waage'), 'Fuchs K1-3 „Gleich & Waage“');
  assert.strictEqual(LA.hefte.label('K2 „Geld“ S. ?'), 'K2 „Geld“ S. ?');            // Klartext bleibt
  const all = require('../core/hefte.json');
  assert.ok(Object.keys(all).length >= 190 && all['K4.schriftlich_multiplizieren_einstellig'].heft === '15');
  for (const d of require('./appdirs.js').appDirs()) {
    const f = path.basename(d), m = require(path.join(d, 'manifest.json'));
    for (const c of m.competences) for (const refs of Object.values(c.hefte || {})) for (const r of refs) assert.ok(all[r.split(' ')[0]], f + ': ' + r);
  }
});
test('Stufen: Anzeige-Reihenfolge über „order“, Klassenfilter (Q5)', () => {
  const m = { modes: [{ id: 'a' }], levels: [{ id: 1, zr: 20 }, { id: 2, zr: 100 }, { id: 3, zr: 1000 }, { id: 4, klasse: 4 }, { id: 9, order: -1, klasse: 1 }] };
  assert.deepStrictEqual(LA.engine.levels(m, 'a').map(l => l.id), [9, 1, 2, 3, 4]);
  assert.deepStrictEqual(LA.engine.levelsForKlasse(LA.engine.levels(m, 'a'), 1).map(l => l.id), [9, 1]);
  assert.deepStrictEqual(LA.engine.levelsForKlasse(LA.engine.levels(m, 'a'), 4).map(l => l.id), [3, 4]);
  assert.deepStrictEqual(LA.engine.levelsForKlasse(LA.engine.levels(m, 'a'), null).length, 5);
  assert.deepStrictEqual(LA.engine.levels({ modes: [{ id: 'a' }], levels: [{ id: 2 }, { id: 1 }] }, 'a').map(l => l.id), [2, 1]);   // ohne order: wie im Manifest
});
test('Q2/Q5 Profile: Klasse und Nichtleser-Modus', () => {
  LA.storage.init('qtest', null); LA.profiles.load();
  const a = LA.profiles.add({ name: 'Ali', lp: 'F', klasse: 1 }), b = LA.profiles.add({ name: 'Bea', klasse: '3' }), c = LA.profiles.add({ name: 'Cem', klasse: 9 });
  assert.deepStrictEqual([a.klasse, b.klasse, c.klasse], [1, 3, undefined]);
  assert.deepStrictEqual([LA.profiles.noread(a), LA.profiles.noread(b), LA.profiles.noread(c)], [true, false, false]);
  LA.profiles.update(a.id, { noread: false }); assert.strictEqual(LA.profiles.noread(a), false);
  LA.profiles.update(a.id, { noread: null }); assert.strictEqual(LA.profiles.noread(a), true);
  LA.profiles.settings.noreadK1 = false; assert.strictEqual(LA.profiles.noread(a), false); LA.profiles.settings.noreadK1 = true;
  LA.profiles.update('gast', { klasse: 1 }); assert.deepStrictEqual([LA.profiles.guest().klasse, LA.profiles.noread(LA.profiles.guest())], [1, true]);
  const ex = LA.profiles.exportAll(false); LA.profiles.root.profiles = [];
  LA.profiles.importAll(ex); assert.deepStrictEqual(LA.profiles.list().map(p => [p.name, p.klasse || null]), [['Ali', 1], ['Bea', 3], ['Cem', null]]);
});
test('Q2 Texte mit Vorlese-Fassung', () => {
  LA.data.texts = Object.assign({}, LA.data.texts, { 'x.a': { text: 'Hallo {name}!', spoken: 'Hallo {name}, tippe hier.' }, 'x.b': 'Nur Text' });
  assert.deepStrictEqual([LA.t('x.a', { name: 'Ali' }), LA.ts('x.a', { name: 'Ali' }), LA.ts('x.b')], ['Hallo Ali!', 'Hallo Ali, tippe hier.', 'Nur Text']);
});

test('Q6 Mess-Modul: Längen, Winkel, senkrecht/parallel, Raster', () => {
  core('components/measure.js'); const M = LA.Measure;
  const s = (ax, ay, bx, by) => ({ a: { x: ax, y: ay }, b: { x: bx, y: by } });
  assert.strictEqual(M.dist({ x: 0, y: 0 }, { x: 30, y: 40 }), 50);
  assert.strictEqual(Math.round(M.angle({ x: 10, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 10 })), 90);
  assert.strictEqual(Math.round(M.angle({ x: 10, y: 0 }, { x: 0, y: 0 }, { x: -10, y: 0.0001 })), 180);
  assert.ok(M.isPerpendicular(s(0, 0, 50, 0), s(20, -10, 20, 30)));
  assert.ok(M.isPerpendicular(s(0, 0, 50, 0), s(20, -10, 21.2, 30)));          // 1,7° daneben: in der Toleranz von 2°
  assert.ok(!M.isPerpendicular(s(0, 0, 50, 0), s(20, -10, 22, 30)));
  assert.ok(M.isParallel(s(0, 0, 50, 0), s(60, 20, 0, 20.5)));
  assert.ok(M.isParallel(s(0, 0, 10, 10), s(5, 0, 15, 10)) && !M.isParallel(s(0, 0, 10, 10), s(0, 0, 10, 0)));
  assert.strictEqual(Math.round(M.direction(s(10, 0, 0, 0))), 0);
  assert.strictEqual(M.distToLine({ x: 5, y: 20 }, s(0, 0, 50, 0)), 20);
  assert.deepStrictEqual([M.fmtLen(65), M.fmtLen(60), M.fmtLen(4.6)], ['6,5 cm', '6 cm', '0,5 cm']);
  assert.deepStrictEqual(M.snap({ x: 12.4, y: 7.6 }, 'karo', true), { x: 10, y: 10 });
  assert.deepStrictEqual(M.snap({ x: 12.4, y: 7.6 }, 'karo', false), { x: 12, y: 8 });
  assert.deepStrictEqual(M.snap({ x: 14, y: 6 }, 'punkt', true), { x: 10, y: 10 });
  assert.strictEqual(M.scale.calibrated, false);
});
test('Q9 Taschenrechner: Rechnen und Anzeige', () => {
  core('components/calculator.js'); const C = LA.Calculator;
  assert.deepStrictEqual([C.compute(4805, '+', 195), C.compute(10, '−', 25), C.compute(999, '·', 1001), C.compute(7, ':', 2), C.compute(1, ':', 3), C.compute(5, ':', 0), C.compute(999999, '·', 99999)],
    [5000, -15, 999999, 3.5, 0.3333, null, null]);
  assert.deepStrictEqual([C.show(45000), C.show(3.5), C.show(null), C.show(-15)], ['45\u202F000', '3,5', 'Fehler', '−15']);
});

test('ext: Haken, Ergebnisknöpfe zusammengeführt, Fehler hält nicht an', () => {
  const calls = [], err = console.error;
  console.error = () => calls.push('fehler');
  try {
    LA.ext.register({ name: 'a', start: () => calls.push('start'), task: e => calls.push('task:' + e.ok), resultActions: () => ({ buttons: ['x'], back: () => 'zurück' }) });
    LA.ext.register({ name: 'b', round: () => { throw new Error('kaputt'); }, resultActions: c => c.locked ? { buttons: ['y', null], primary: true } : null });
    LA.ext.start({}); LA.ext.task({ ok: true }, {}); LA.ext.round({}, {});
    assert.deepStrictEqual(calls, ['start', 'task:true', 'fehler']);
    const r = LA.ext.resultActions({ locked: true });
    assert.deepStrictEqual([r.buttons, r.primary, r.back()], [['x', 'y'], true, 'zurück']);
    assert.deepStrictEqual(LA.ext.resultActions({ locked: false }).primary, false);
  } finally { console.error = err; }
});

console.log(n + ' Tests bestanden (Kern).');
