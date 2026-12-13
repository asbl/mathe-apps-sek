/* Gemeinsame Helfer für die E2E-Tests der Lernapps (Playwright, T13.3–T13.5).
   Umgebung: PW_PATH = Pfad zum playwright-Modul (sonst "playwright"), CHROME_PATH = Chromium (optional),
             WEBKIT_PATH = WebKit-Startskript pw_run.sh (optional, für --webkit).
   Aufruf der Tests: node tests/e2e_<app>.js [--shots] [--webkit] */
'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');
const pw = require(process.env.PW_PATH || 'playwright');

const ROOT = path.join(__dirname, '..');
const args = process.argv.slice(2);
const SIZES = { tablet_quer: [1024, 768], tablet_hoch: [768, 1024], laptop: [1366, 768], tafel: [1920, 1080] };
let SHOTS = path.join(__dirname, 'screenshots');
const EXTRA_GROUPS = [];

let fails = 0, checks = 0;
const ok = (cond, msg) => { checks++; if (!cond) { fails++; console.log('  ✘ ' + msg); } else if (process.env.VERBOSE) console.log('  ✔ ' + msg); };
const eq = (a, b, msg) => ok(JSON.stringify(a) === JSON.stringify(b), msg + ' (erhalten: ' + JSON.stringify(a) + ', erwartet: ' + JSON.stringify(b) + ')');
const section = name => console.log('• ' + name);

async function newContext(browser, opts) {
  const ctx = await browser.newContext(Object.assign({ viewport: { width: 1024, height: 768 }, acceptDownloads: true, locale: 'de-DE' }, opts));
  ctx.network = [];
  await ctx.route('**/*', route => {
    const u = route.request().url();
    if (u.startsWith('file:')) return route.continue();
    ctx.network.push(u);
    return route.abort();
  });
  return ctx;
}
async function newPage(ctx) {
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', e => page.errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/net::ERR_FAILED/.test(m.text())) page.errors.push('console: ' + m.text()); });
  return page;
}

async function openTeacher(page) {
  const gear = page.locator('.gear');
  const box = await gear.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForSelector('.gate-input', { timeout: 6000 });
  await page.mouse.up();
  await page.locator('.gate-input').fill(String(await page.evaluate(() => LA.teacher.gateAnswer)));
  await page.locator('.dialog .btn-primary').click();
  await page.waitForSelector('.t-panel');
}
const closeTeacher = page => page.locator('.t-head .btn').click();
const tab = (page, name) => page.locator('.t-tab', { hasText: name }).click();
async function addChild(page, name, lp, klasse) {
  await page.locator('.t-newname').fill(name);
  await page.locator('.t-add select[aria-label="Lernprofil des neuen Kindes"]').selectOption(lp);
  if (klasse) await page.locator('.t-add select[aria-label="Klasse des neuen Kindes"]').selectOption(String(klasse));
  await page.locator('.t-add .btn-primary').click();
}
/* ---------- Layout-Prüfung: nichts abgeschnitten, nichts überlappt, Größen eingehalten ---------- */
async function layoutIssues(page) {
  return page.evaluate(extra => {
    const out = [], vw = innerWidth, vh = innerHeight;
    const vis = el => { const r = el.getBoundingClientRect(), cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
    const name = el => el.tagName.toLowerCase() + (el.className && el.className.baseVal == null ? '.' + String(el.className).trim().split(/\s+/).join('.') : '') + (el.textContent ? ' „' + el.textContent.trim().slice(0, 24) + '“' : '');
    const adult = el => !!el.closest('.adult');
    if (document.scrollingElement.scrollWidth > vw + 1) out.push('Seite ist breiter als der Bildschirm');
    const main = document.querySelector('.main');
    if (main && main.scrollHeight > main.clientHeight + 2 && !document.querySelector('.overlay')) out.push('Inhalt passt nicht ohne Scrollen (' + main.scrollHeight + ' > ' + main.clientHeight + ')');
    const stage = document.querySelector('.stage');
    if (stage && stage.scrollWidth > stage.clientWidth + 2) out.push('Arbeitsbereich ist zu schmal und müsste seitlich gescrollt werden (' + stage.scrollWidth + ' > ' + stage.clientWidth + ')');
    if (stage && stage.scrollHeight > stage.clientHeight + 2) out.push('Arbeitsbereich ist zu klein und müsste gescrollt werden (' + stage.scrollHeight + ' > ' + stage.clientHeight + ')');
    const scope = document.querySelector('.overlay') || document.getElementById('app');
    const stray = /(^|[^A-Za-zÄÖÜäöüß])(null|undefined|NaN)($|[^A-Za-zÄÖÜäöüß])/.exec(scope.innerText || '');      // Platzhalter statt Inhalt (z. B. replaceChildren(null))
    if (stray) out.push('Platzhaltertext sichtbar: „' + stray[2] + '“');
    // runde Tippflächen in Zeichnungen (z. B. Nägel am Geobrett); die Rauten der Würfelfelder sind ausgenommen (breiter als 80 px, dazu die Würfelflächen)
    for (const el of scope.querySelectorAll('svg circle[role="button"]')) { if (!vis(el)) continue; const r = el.getBoundingClientRect(); if (!adult(el) && (r.width < 47.5 || r.height < 47.5)) { out.push('Tippfläche < 48 px: ' + (el.getAttribute('aria-label') || 'Kreis') + ' ' + Math.round(r.width) + '×' + Math.round(r.height)); break; } }
    for (const el of scope.querySelectorAll('button, input, select, a')) {
      if (!vis(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.left < -1 || r.top < -1 || r.right > vw + 1 || r.bottom > vh + 1) { if (!adult(el)) out.push('abgeschnitten: ' + name(el)); }
      if (el.tagName === 'BUTTON' && !adult(el) && (r.width < 47.5 || r.height < 47.5)) out.push('Tippfläche < 48 px: ' + name(el) + ' ' + Math.round(r.width) + '×' + Math.round(r.height));
      if (el.classList.contains('np-key') && (r.width < 63.5 || r.height < 63.5)) out.push('Zifferntaste < 64 px: ' + name(el) + ' ' + Math.round(r.width) + '×' + Math.round(r.height));
    }
    // Schrift ≥ 20 px (Kinderbereich): alle Elemente mit eigenem Text
    for (const el of scope.querySelectorAll('*')) {
      if (adult(el) || !vis(el) || el.closest('svg') || el.classList.contains('sr-only')) continue;
      const own = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
      if (own && parseFloat(getComputedStyle(el).fontSize) < 19.99) out.push('Schrift < 20 px: ' + name(el) + ' ' + getComputedStyle(el).fontSize);
      if (own && el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).overflow === 'hidden' && !el.classList.contains('chip-name') && !el.classList.contains('top-title')) out.push('Text abgeschnitten: ' + name(el));
    }
    // Überlappungen zwischen den Hauptbereichen und zwischen Geschwister-Knöpfen
    const hit = (a, b) => { const x = a.getBoundingClientRect(), y = b.getBoundingClientRect(); return Math.min(x.right, y.right) - Math.max(x.left, y.left) > 1 && Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top) > 1; };
    const groups = [['.top-left', '.top-right'], ['.work', '.entry'], ['.progress', '.work'], ['.stage', '.coach'], ['.prompt-row', '.stage'], ['.wordcard', '.helpzone'], ['.home .coach', '.home-pick'], ['.result-card', '.result .coach'], ['.tool-out', '.tool-in'], ['.np-display', '.np-keys']];
    for (const [a, b] of groups.concat(extra || [])) { const x = scope.querySelector(a), y = scope.querySelector(b); if (x && y && vis(x) && vis(y) && hit(x, y)) out.push('Überlappung: ' + a + ' / ' + b); }
    const btns = [...scope.querySelectorAll('button')].filter(vis);
    for (let i = 0; i < btns.length; i++) for (let j = i + 1; j < btns.length; j++) if (!btns[i].contains(btns[j]) && !btns[j].contains(btns[i]) && hit(btns[i], btns[j])) out.push('Knöpfe überlappen: ' + name(btns[i]) + ' / ' + name(btns[j]));
    // Inhalte ragen aus ihrer Karte
    for (const sel of ['.work', '.home-pick', '.result-card', '.tool-box', '.bubble']) for (const box of scope.querySelectorAll(sel)) {
      if (!vis(box)) continue;
      const b = box.getBoundingClientRect();
      for (const el of box.querySelectorAll('*')) { if (!vis(el) || el.closest('svg') && el.tagName !== 'svg') continue; const r = el.getBoundingClientRect(); if (r.right > b.right + 2 || r.bottom > b.bottom + 2 || r.left < b.left - 2 || r.top < b.top - 2) { out.push('ragt aus ' + sel + ': ' + name(el)); break; } }
    }
    return out;
  }, EXTRA_GROUPS);
}
let shotNo = 0;
async function shotAll(page, label) {
  await page.waitForTimeout(260);                            // Einblend-Animationen abwarten (die Sprechblase wächst kurz)
  await page.evaluate(() => (document.fonts && document.fonts.ready) || Promise.resolve());   // Webfont geladen, sonst misst man mit Fallback-Metriken (CI: andere Texthöhen)
  if (!args.includes('--shots')) { const issues = await layoutIssues(page); ok(!issues.length, 'Layout ' + label + ' (1024×768): ' + issues.join('; ')); return; }
  const orig = page.viewportSize();
  shotNo++;
  for (const [name, [w, h]] of Object.entries(SIZES)) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(120);
    await page.evaluate(() => (document.fonts && document.fonts.ready) || Promise.resolve());
    const issues = await layoutIssues(page);
    ok(!issues.length, 'Layout ' + label + ' ' + w + '×' + h + ': ' + issues.join('; '));
    await page.screenshot({ path: path.join(SHOTS, String(shotNo).padStart(2, '0') + '_' + label + '_' + name + '.png') });
  }
  await page.setViewportSize(orig);
}


/** Startet die Browser nacheinander und beendet den Prozess mit Fehlercode, wenn Prüfungen fehlschlagen. */
async function main(app, run) {
  SHOTS = path.join(__dirname, 'screenshots', app);
  if (args.includes('--shots')) { fs.rmSync(SHOTS, { recursive: true, force: true }); fs.mkdirSync(SHOTS, { recursive: true }); }
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'lernapps-e2e-'));
  try {
    console.log('\n=== Chromium ===');
    await run(await pw.chromium.launch(Object.assign({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] }, process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {})), 'Chromium', TMP);   // simuliertes Mikrofon (Q8)
    if (args.includes('--webkit')) {
      let browser = null;
      try { browser = await pw.webkit.launch(process.env.WEBKIT_PATH ? { executablePath: process.env.WEBKIT_PATH } : {}); }
      catch (e) { console.log('WebKit nicht verfügbar – übersprungen: ' + String(e.message).split('\n')[0]); }
      if (browser) { console.log('\n=== WebKit ==='); await run(browser, 'WebKit', TMP); }
    }
  } finally { fs.rmSync(TMP, { recursive: true, force: true }); }
  console.log('\n' + (fails ? fails + ' von ' + checks + ' Prüfungen FEHLGESCHLAGEN' : checks + ' Prüfungen bestanden (E2E ' + app + ').'));
  process.exit(fails ? 1 : 0);
}

module.exports = { ROOT, SIZES, args, ok, eq, section, newContext, newPage, openTeacher, closeTeacher, tab, addChild, layoutIssues, shotAll, main, groups: EXTRA_GROUPS };
