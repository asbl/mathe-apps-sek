/* Tests für core/erweiterungen/report.js (Meldung an den Online-Material-Server): node tests/report.test.js */
'use strict';
const assert = require('assert');

globalThis.LA_DATA = { manifest: {}, texts: require('../core/erweiterungen/report.texts.json'), assets: { mascots: {}, icons: {} }, build: {} };
require('../core/base.js');
require('../core/ext.js');
require('../core/erweiterungen/report.js');
require('../core/erweiterungen/transport.web.js');
const LA = globalThis.LA;

// Tests laufen streng sequentiell (await), damit async-Fortsetzungen nicht den Zustand der nächsten Tests stören.
const tests = [];
const test = (name, fn) => tests.push([name, fn]);

const mockStorage = () => {
  const m = new Map();
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), _map: m };
};

function setGlobal(k, value) {
  Object.defineProperty(globalThis, k, { value, writable: true, configurable: true });
}

function setupEnv({ hash = '', search = '?set=s1&stunde=2026-12-03', protocol = 'https:', fetchImpl = async () => ({ ok: true }) } = {}) {
  const saved = {};
  for (const k of ['location', 'sessionStorage', 'localStorage', 'history', 'fetch', 'navigator', 'addEventListener']) {
    saved[k] = Object.getOwnPropertyDescriptor(globalThis, k);
  }
  globalThis.sessionStorage = mockStorage();
  globalThis.localStorage = mockStorage();
  globalThis.location = { protocol, origin: protocol + '//material.it-teaching.de', pathname: '/apps/c5_malkreuz.html', search, hash };
  globalThis.history = { replaceState: (a, b, url) => { globalThis.location.__cleanedUrl = url; } };
  setGlobal('fetch', fetchImpl);
  setGlobal('navigator', { sendBeacon: (url, blob) => { globalThis.__beacons.push({ url, blob }); return true; } });
  globalThis.__beacons = [];
  globalThis.addEventListener = (ev, fn) => { (globalThis.__listeners[ev] = globalThis.__listeners[ev] || []).push(fn); };
  globalThis.__listeners = {};
  LA.report.code = null; LA.report.endpoint = null; LA.report.queue = null; LA.report.sending = false;
  LA.report.kind = null;
  if (LA.report._timer) { clearTimeout(LA.report._timer); }
  LA.report._timer = null;
  LA.report._backoff = 0;
  return () => {
    for (const k of Object.keys(saved)) {
      if (saved[k] === undefined) delete globalThis[k];
      else Object.defineProperty(globalThis, k, saved[k]);
    }
  };
}

test('report: Code aus Fragment aktiviert, wird aus URL entfernt und in sessionStorage gelegt', () => {
  const teardown = setupEnv({ hash: '#code=abcd-efgh' });
  LA.report.init();
  assert.strictEqual(LA.report.code, 'ABCD-EFGH');
  assert.strictEqual(LA.report.endpoint, 'https://material.it-teaching.de/api/events');
  assert.strictEqual(globalThis.sessionStorage.getItem('om-code'), 'ABCD-EFGH');
  assert.strictEqual(globalThis.location.__cleanedUrl, '/apps/c5_malkreuz.html?set=s1&stunde=2026-12-03'); // Code nicht mehr in der URL
  assert.ok(Object.keys(globalThis.__listeners).includes('pagehide'));
  teardown();
});

test('report: ungültiger Code und http bleiben inaktiv', () => {
  let teardown = setupEnv({ hash: '#code=IIII-!!!!' });
  LA.report.init();
  assert.strictEqual(LA.report.active, false);
  teardown();
  teardown = setupEnv({ hash: '#code=ABCD-EFGH', protocol: 'http:' });
  LA.report.init();
  assert.strictEqual(LA.report.code, 'ABCD-EFGH');
  assert.strictEqual(LA.report.active, false);   // nie unverschlüsselt melden
  LA.report.task({ t: 1 });
  assert.strictEqual(LA.report.queue, null);      // No-Op
  teardown();
});

test('report: im SCORM-Build nie aktiv (Seite läuft schon im LMS)', () => {
  const teardown = setupEnv({ hash: '#code=ABCD-EFGH' });
  globalThis.LA_DATA.build = { scorm: true };
  LA.report.init();
  assert.strictEqual(LA.report.code, 'ABCD-EFGH');
  assert.strictEqual(LA.report.active, false);
  LA.report.task({ t: 9 });
  assert.strictEqual(LA.report.queue, null);
  globalThis.LA_DATA.build = {};
  teardown();
});

test('report: http nur für localhost aktiv, sonst inaktiv', () => {
  let teardown = setupEnv({ hash: '#code=ABCD-EFGH', protocol: 'http:' });
  globalThis.location.hostname = 'material.it-teaching.de';
  globalThis.location.origin = 'http://material.it-teaching.de';
  LA.report.init();
  assert.strictEqual(LA.report.active, false);          // http + nicht-lokal: nie melden
  teardown();
  teardown = setupEnv({ hash: '#code=ABCD-EFGH', protocol: 'http:' });
  globalThis.location.hostname = '127.0.0.1';
  globalThis.location.origin = 'http://127.0.0.1:8000';
  LA.report.init();
  assert.strictEqual(LA.report.active, true);           // lokale Entwicklung ok
  assert.strictEqual(LA.report.endpoint, 'http://127.0.0.1:8000/api/events');
  teardown();
});

test('transport.web: eigener Header, keine implizite Übernahme des Materialcodes', async () => {
  const posts = [];
  const teardown = setupEnv({fetchImpl: async (url, opts) => {
    posts.push({url, opts});
    return {ok: true, json: async () => ({receipts: ['accepted']})};
  }});
  const endpoint = 'https://schule.invalid/events';
  LA_DATA.build = {report: endpoint};
  sessionStorage.setItem('om-code', 'AAAA-1111');
  await LA.report.init();
  assert.strictEqual(LA.report.active, false);
  assert.strictEqual(await LA.transportWeb.sendBatch('http://schule.invalid/events', {}, [{}]), null);
  assert.deepStrictEqual(await LA.transportWeb.sendBatch(endpoint, {'X-Session': 'demo'}, [{id: 'event'}]), ['accepted']);
  assert.strictEqual(posts.length, 1);
  assert.strictEqual(posts[0].opts.headers['X-Session'], 'demo');
  assert.ok(!posts[0].opts.headers['X-Code']);
  LA_DATA.build = {};
  teardown();
});

test('report: ohne Code bleibt alles lokal (No-Op)', () => {
  const teardown = setupEnv({ hash: '' });
  LA.report.init();
  assert.strictEqual(LA.report.active, false);
  LA.report.task({ ok: true }); LA.report.round({ pct: 1 }); LA.report.session('start');
  assert.strictEqual(LA.report.queue, null);
  teardown();
});

test('report: task/round legen Events mit set/stunde in die Queue, flush schickt X-Code und räumt auf', async () => {
  const posts = [];
  const teardown = setupEnv({ hash: '#code=ABCD-EFGH', fetchImpl: async (url, opts) => {
    if (url.indexOf('/api/events') >= 0) posts.push({ url, opts });   // whoami-Aufruf nicht mitzählen
    return { ok: true, json: async () => ({ accepted: 1, duplicate: 1, rejected: 0 }) };
  } });
  LA.report.init();
  LA.report.task({ t: 1, ok: true, hint: 0, ms: 1200 });
  LA.report.round({ correct: 1, total: 1, pct: 1 });
  assert.strictEqual(LA.report.queue.length, 2);
  const e0 = LA.report.queue[0];
  assert.strictEqual(e0.type, 'task');
  assert.strictEqual(e0.set, 's1');
  assert.strictEqual(e0.stunde, '2026-12-03');
  assert.strictEqual(e0.data.ok, true);
  await LA.report.flush();
  assert.strictEqual(posts.length, 1);
  assert.strictEqual(posts[0].url, 'https://material.it-teaching.de/api/events');
  assert.strictEqual(posts[0].opts.headers['X-Code'], LA.report.code);
  const body = JSON.parse(posts[0].opts.body);
  assert.strictEqual(body.events.length, 2);
  assert.ok(!posts[0].url.includes('code='), 'Code nie in der URL');
  assert.strictEqual(LA.report.queue.length, 0);
  assert.strictEqual(globalThis.localStorage.getItem(LA.report.scope + 'queue'), '[]');
  teardown();
});

test('report: fehlgeschlagenes flush behält die Queue, nächster Aufruf sendet erneut', async () => {
  let fail = true;
  const posts = [];
  const teardown = setupEnv({ hash: '#code=ABCD-EFGH', fetchImpl: async (url, opts) => {
    if (url.indexOf('/api/events') >= 0) posts.push(opts);
    return { ok: !fail, json: async () => ({ receipts: ['accepted'] }) };
  } });
  LA.report.init();
  LA.report.task({ t: 2 });
  await LA.report.flush();
  assert.strictEqual(LA.report.queue.length, 1);
  assert.strictEqual(posts.length, 1);
  fail = false;
  await LA.report.flush();
  assert.strictEqual(LA.report.queue.length, 0);
  assert.strictEqual(posts.length, 2);
  teardown();
});

test('report: Netzfehler plant Retry mit Backoff, Erfolg setzt Backoff zurück', async () => {
  let fail = true;
  const posts = [];
  const teardown = setupEnv({ hash: '#code=ABCD-EFGH', fetchImpl: async (url, opts) => {
    if (url.indexOf('/api/events') >= 0) { posts.push(opts); if (fail) throw new Error('offline'); }
    return { ok: true, json: async () => ({ receipts: ['accepted'] }) };
  } });
  LA.report.init();
  LA.report.task({ t: 2 });
  await LA.report.flush();
  assert.strictEqual(LA.report.queue.length, 1, 'Queue bleibt bei Netzfehler erhalten');
  assert.strictEqual(posts.length, 1);
  assert.ok(LA.report._timer, 'Retry-Timer ist geplant');
  assert.strictEqual(LA.report._backoff, 4000, 'Backoff verdoppelt (2 s -> 4 s)');
  if (LA.report._timer) clearTimeout(LA.report._timer);
  LA.report._timer = null;
  fail = false;
  await LA.report.flush();
  assert.strictEqual(LA.report.queue.length, 0, 'Retry sendet erfolgreich');
  assert.strictEqual(posts.length, 2);
  assert.strictEqual(LA.report._backoff, 0, 'Backoff nach Erfolg zurückgesetzt');
  assert.ok(!LA.report._timer, 'kein Retry bei leerer Queue');
  teardown();
});

test('report: navigator.onLine === false verhindert Versand, Queue bleibt lokal', async () => {
  const posts = [];
  const teardown = setupEnv({ hash: '#code=ABCD-EFGH', fetchImpl: async (url, opts) => {
    if (url.indexOf('/api/events') >= 0) posts.push(opts);
    return { ok: true, json: async () => ({ receipts: ['accepted'] }) };
  } });
  Object.defineProperty(globalThis.navigator, 'onLine', { value: false, configurable: true });
  LA.report.init();
  LA.report.task({ t: 5 });
  await LA.report.flush();
  assert.strictEqual(posts.length, 0, 'offline: kein Request');
  assert.strictEqual(LA.report.queue.length, 1, 'Event bleibt in der lokalen Queue');
  assert.ok(LA.report._timer, 'Retry geplant (kommt bei „online“ oder nächstem Timer)');
  Object.defineProperty(globalThis.navigator, 'onLine', { value: true, configurable: true });
  if (LA.report._timer) clearTimeout(LA.report._timer);
  LA.report._timer = null; LA.report._backoff = 0;
  await LA.report.flush();
  assert.strictEqual(posts.length, 1, 'online: Versand klappt');
  assert.strictEqual(LA.report.queue.length, 0);
  teardown();
});

test('report: pagehide-Beacon trägt den Code im Body, nie in der URL', () => {
  const teardown = setupEnv({ hash: '#code=ABCD-EFGH' });
  LA.report.init();
  LA.report.task({ t: 3 });
  globalThis.__listeners.pagehide.forEach(fn => fn());
  assert.strictEqual(globalThis.__beacons.length, 1);
  assert.strictEqual(globalThis.__beacons[0].url, 'https://material.it-teaching.de/api/events');
  assert.ok(!globalThis.__beacons[0].url.includes('ABCD'));
  teardown();
});

test('report: Queue überlebt Neustart über localStorage und ist gedeckelt', async () => {
  const teardown = setupEnv({ hash: '#code=ABCD-EFGH' });
  globalThis.localStorage.setItem('om-report-queue', JSON.stringify([{ v: 1, id: 'alt', type: 'task', data: {} }]));
  await LA.report.init();
  assert.strictEqual(LA.report.queue.length, 0);
  LA.report.task({ok: true});
  const saved = LA.report.queue[0].id;
  LA.report.code = null;
  await LA.report.init();
  assert.strictEqual(LA.report.queue.length, 1);
  assert.strictEqual(LA.report.queue[0].id, saved);
  LA.report.queue = Array.from({ length: 6000 }, (_, i) => ({ v: 1, id: 'x' + i, type: 'task', data: {} }));
  LA.report.task({ t: 4 });
  assert.strictEqual(LA.report.queue.length, 5000);
  teardown();
});

test('report: markDone schreibt Häkchen ins localStorage, bester Sternestand gewinnt', async () => {
  const teardown = setupEnv({ hash: '#code=ABCD-EFGH', fetchImpl: async () => ({ ok: true, json: async () => ({ kind: 'klasse' }) }) });
  await LA.report.init();
  await new Promise(r => setImmediate(r));
  assert.strictEqual(LA.report.kind, 'klasse');
  LA.report.markDone('s1', { stars: 1, correct: 5, total: 8 });
  LA.report.markDone('s1', { stars: 3, correct: 8, total: 8 });
  LA.report.markDone('s1', { stars: 0, correct: 1, total: 8 });   // schlechter -> bleibt 3
  LA.report.markDone(null, { stars: 3 });                          // ohne Set: No-Op
  const done = JSON.parse(globalThis.localStorage.getItem(LA.report.scope + 'done'));
  assert.deepStrictEqual(Object.keys(done), ['s1']);
  assert.strictEqual(done.s1.stars, 3);
  assert.strictEqual(done.s1.correct, 8);
  assert.strictEqual(done.s1.total, 8);
  assert.ok(done.s1.ts > 0);
  teardown();
});

test('report: Schülercode (kind=einzeln) schickt Häkchen zusätzlich als PUT /api/userstorage', async () => {
  const puts = [];
  const teardown = setupEnv({ hash: '#code=ABCD-EFGH', fetchImpl: async (url, opts) => {
    if (url.indexOf('/api/whoami') >= 0) return { ok: true, json: async () => ({ kind: 'einzeln' }) };
    if (url.indexOf('/api/userstorage') >= 0) { puts.push({ url, opts }); return { ok: true, json: async () => ({ ok: true }) }; }
    return { ok: true };
  } });
  await LA.report.init();
  await new Promise(r => setImmediate(r));
  assert.strictEqual(LA.report.kind, 'einzeln');
  LA.report.markDone('s1', { stars: 2, correct: 7, total: 8 });
  await new Promise(r => setTimeout(r, 0));
  assert.strictEqual(puts.length, 1);
  assert.strictEqual(puts[0].opts.method, 'PUT');
  assert.strictEqual(puts[0].opts.headers['X-Code'], 'ABCD-EFGH');
  const body = JSON.parse(puts[0].opts.body);
  assert.strictEqual(body.key, 'done');
  assert.strictEqual(body.value.s1.stars, 2);
  assert.ok(!puts[0].url.includes('ABCD'), 'Code nie in der URL');
  teardown();
});

test('report: Klassencode (kind=klasse) schickt kein PUT ans UserStorage', async () => {
  const puts = [];
  const teardown = setupEnv({ hash: '#code=ABCD-EFGH', fetchImpl: async (url, opts) => {
    if (url.indexOf('/api/whoami') >= 0) return { ok: true, json: async () => ({ kind: 'klasse' }) };
    if (url.indexOf('/api/userstorage') >= 0) puts.push(opts);
    return { ok: true };
  } });
  await LA.report.init();
  await new Promise(r => setImmediate(r));
  LA.report.markDone('s1', { stars: 2, correct: 7, total: 8 });
  await new Promise(r => setTimeout(r, 0));
  assert.strictEqual(puts.length, 0);
  assert.ok(globalThis.localStorage.getItem(LA.report.scope + 'done'));
  teardown();
});

test('report: ohne aktiven Code ist markDone ein No-Op', () => {
  const teardown = setupEnv({ hash: '' });
  LA.report.init();
  LA.report.markDone('s1', { stars: 3, correct: 8, total: 8 });
  assert.strictEqual(globalThis.localStorage.getItem('om-done:v1'), null);
  teardown();
});

test('report: next() liefert die nächste noch nicht erledigte Übung der Warteschlange', async () => {
  const teardown = setupEnv({ hash: '#code=abcd-efgh', search: '?set=s2&stunde=2026-12-09' });
  await LA.report.init();
  globalThis.localStorage.setItem(LA.report.scope + 'weiter', JSON.stringify({ v: 1, liste: [
    { set: 's1', url: '/k/apps/a.html?set=s1', titel: 'Eins' }, { set: 's2', url: '/k/apps/a.html?set=s2', titel: 'Zwei' },
    { set: 's3', url: '/k/apps/a.html?set=s3', titel: 'Drei' }, { set: 's4', url: '/k/apps/a.html?set=s4', titel: 'Vier' },
    { set: 's5', url: '//evil.example/x', titel: 'Fremd' }] }));
  globalThis.localStorage.setItem(LA.report.scope + 'done', JSON.stringify({ s3: { stars: 2, correct: 5, total: 6 } }));
  assert.deepStrictEqual(LA.report.next(), { url: '/k/apps/a.html?set=s4', titel: 'Vier' });   // s3 ist schon erledigt
  globalThis.localStorage.setItem(LA.report.scope + 'done', JSON.stringify({ s3: {}, s4: {} }));
  assert.strictEqual(LA.report.next(), null);                                               // fremde Adresse wird nie angeboten
  globalThis.localStorage.removeItem(LA.report.scope + 'weiter');
  assert.strictEqual(LA.report.next(), null);
  teardown();
});

test('report: als Erweiterung angemeldet; Runde mit set setzt das Häkchen', async () => {
  const teardown = setupEnv({ hash: '#code=abcd-efgh', search: '?set=s7&stunde=2026-12-09' });
  const ext = LA.ext.list.find(e => e.name === 'report');
  assert.ok(ext, 'report fehlt in LA.ext');
  LA.ext.start({});
  assert.strictEqual(LA.report.active, true);
  assert.deepStrictEqual(LA.report.queue.map(e => e.type), ['session']);
  LA.ext.round({ stars: 2, correct: 5, total: 6 }, {});
  await LA.report.ready;
  assert.strictEqual(JSON.parse(globalThis.localStorage.getItem(LA.report.scope + 'done')).s7.stars, 2);
  teardown();
});

test('report: Nutzer- und Empfängerwechsel übernehmen weder Aufgaben noch Sterne', async () => {
  const writes = [];
  const teardown = setupEnv({ hash: '#code=AAAA-1111', fetchImpl: async (url, opts) => {
    if (opts.method) writes.push(opts);
    return { ok: true, json: async () => ({ kind: 'einzeln' }) };
  } });
  localStorage.setItem('om-done:v1', JSON.stringify({alt: {stars: 3}}));
  await LA.report.init();
  assert.deepStrictEqual(LA.report.done(), {});
  LA.report.task({antwort: 'A'});
  LA.report.markDone('nurA', {stars: 2});
  const original = LA.report.scope;
  assert.ok(!original.includes('AAAA-1111'));
  for (const [hash, endpoint] of [['#code=BBBB-2222', null], ['#code=AAAA-1111', 'https://schule.invalid/events']]) {
    writes.length = 0;
    LA.report.code = null;
    LA.report.kind = null;
    location.hash = hash;
    LA_DATA.build = { report: endpoint };
    await LA.report.init();
    await new Promise(resolve => setImmediate(resolve));
    assert.notStrictEqual(LA.report.scope, original);
    assert.deepStrictEqual(LA.report.done(), {});
    assert.deepStrictEqual(LA.report.queue, []);
    assert.deepStrictEqual(writes, []);
  }
  LA_DATA.build = {};
  teardown();
});

test('report: Bestätigungen positionsweise, unklare Antworten behalten die Queue', async () => {
  let result = {accepted: 1, duplicate: 1, rejected: 1};
  const teardown = setupEnv({hash: '#code=AAAA-1111', fetchImpl: async () => ({ok: true, json: async () => result})});
  await LA.report.init();
  for (const task of [1, 2, 3]) LA.report.task({task});
  await LA.report.flush();
  assert.strictEqual(LA.report.queue.length, 3);
  result = {receipts: ['accepted', 'rejected', 'duplicate']};
  await LA.report.flush();
  assert.strictEqual(LA.report.queue.length, 0);
  assert.deepStrictEqual(JSON.parse(localStorage.getItem(LA.report.scope + 'rejected')).map(event => event.data.task), [2]);
  teardown();
});

test('report: Ergebnisknöpfe nur bei fester Übung online mit Code', () => {
  let teardown = setupEnv({ hash: '#code=abcd-efgh', search: '?set=s2' });
  LA.report.init();
  const ext = LA.ext.list.find(e => e.name === 'report');
  assert.strictEqual(ext.resultActions({ shell: {}, locked: false }), null);
  // LA.h braucht ein DOM: nur prüfen, dass Knöpfe angefordert werden (h als Attrappe)
  const h0 = LA.h, s0 = LA.symLabel;
  LA.h = (tag, attrs, ...kids) => ({ tag, attrs, kids }); LA.symLabel = (btn, label) => Object.assign(btn, { label });
  try {
    const r = ext.resultActions({ shell: {}, locked: true });
    assert.strictEqual(r.primary, true);
    assert.strictEqual(typeof r.back, 'function');
    assert.deepStrictEqual(r.buttons.filter(Boolean).map(b => b.label), ['Zurück zu meinen Übungen']);
  } finally { LA.h = h0; LA.symLabel = s0; }
  teardown();
  teardown = setupEnv({ search: '?set=s2' });
  LA.report.init();
  assert.strictEqual(ext.resultActions({ shell: {}, locked: true }), null);   // ohne Code: Verhalten des Kerns
  teardown();
});

(async () => {
  let n = 0;
  for (const [name, fn] of tests) {
    await fn();
    n++;
    console.log('  ✔ ' + name);
  }
  console.log(n + ' Tests bestanden (report).');
})().catch(e => { console.error(e); process.exit(1); });
