/* base.js – Namensraum LA, DOM-Helfer, Texte. Wird als erstes Modul eingebunden.
   Alle Kern-Module hängen sich an das globale Objekt LA (läuft im Browser und in Node-Tests). */
(function (g) {
  'use strict';
  const LA = g.LA = g.LA || {};
  LA.FORMAT_VERSION = 1;
  LA.data = g.LA_DATA || LA.data || { manifest: {}, texts: {}, assets: { mascots: {}, icons: {} }, build: {} };

  /** „1 Kugeln“ → „1 Kugel“: Zahlen werden in Texte eingesetzt, hier stimmen Einzahl und Verb wieder.
   *  Nur bekannte Mehrzahlformen direkt nach einer alleinstehenden 1 (nicht nach 11, 0,1 oder „5 · 1“). */
  const EINS = { Kugeln: 'Kugel', Stangen: 'Stange', Zeilen: 'Zeile', Augen: 'Auge', Karten: 'Karte', Murmeln: 'Murmel', Perlen: 'Perle', Schritte: 'Schritt', Sekunden: 'Sekunde',
    Reihen: 'Reihe', Stellen: 'Stelle', Quadrate: 'Quadrat', Stücke: 'Stück', Minuten: 'Minute', Tage: 'Tag', Wochen: 'Woche', Stimmen: 'Stimme', Möglichkeiten: 'Möglichkeit', Teile: 'Teil',
    Nachkommastellen: 'Nachkommastelle', Fische: 'Fisch', Bälle: 'Ball', Enten: 'Ente', Herzen: 'Herz', Birnen: 'Birne', Äpfel: 'Apfel', Autos: 'Auto', Punkte: 'Punkt', Sterne: 'Stern', Kreise: 'Kreis' };
  const ADJ = '(?:(?:rote|blaue|gelbe|grüne|ganze|volle) )?', ENDE = '(?![A-Za-zÄÖÜäöüß])';
  const MEHR = new RegExp('(?<![\\d,.])(?<![\\d)] [·+−:] )\\b1 (' + ADJ + ')(' + Object.keys(EINS).join('|') + ')' + ENDE, 'g');
  const EINZ = '1 ' + ADJ + '(?:' + Object.values(EINS).join('|') + ')' + ENDE, VERB = { sind: 'ist', bleiben: 'bleibt', gehen: 'geht', kommen: 'kommt', liegen: 'liegt', fehlen: 'fehlt' };
  const VOR = new RegExp('\\b(sind|bleiben|gehen|kommen|liegen|fehlen)( es)? (?=' + EINZ + ')|\\b(sind|bleiben|gehen|kommen)( es)? (?=1(?: weg| dazu|\\.(?!\\d)))', 'g');
  const NACH = new RegExp('(' + EINZ + ') (sind|bleiben|gehen|kommen|liegen|fehlen)\\b', 'g');
  LA.einzahl = function (s) {
    if (!/(^|\D)1[ .]/.test(s)) return s;
    return s.replace(MEHR, (m, adj, wort) => '1 ' + adj + EINS[wort]).replace(VOR, (m, a, es, b, es2) => VERB[a || b] + (es || es2 || '') + ' ').replace(NACH, (m, was, verb) => was + ' ' + VERB[verb]);
  };

  /** Text aus texts.json (Kern + App). Platzhalter {name}; Listen liefern das Element idx (Standard 0). */
  LA.t = function (key, vars, idx) {
    let s = (LA.data.texts || {})[key];
    if (s == null) return key;
    if (s && typeof s === 'object' && !Array.isArray(s)) s = s.text;          // Q2: { text, spoken }
    if (Array.isArray(s)) s = s[(idx || 0) % s.length];
    return LA.einzahl(String(s).replace(/\{(\w+)\}/g, (m, k) => (vars && vars[k] != null ? vars[k] : m)));
  };

  /** Q2: Vorlese-Fassung eines Textes (Feld „spoken“ in texts.json, für Kinder, die noch nicht lesen), sonst der Text. */
  LA.ts = function (key, vars, idx) {
    const s = (LA.data.texts || {})[key];
    if (s && typeof s === 'object' && !Array.isArray(s) && s.spoken != null) {
      const v = Array.isArray(s.spoken) ? s.spoken[(idx || 0) % s.spoken.length] : s.spoken;
      return LA.einzahl(String(v).replace(/\{(\w+)\}/g, (m, k) => (vars && vars[k] != null ? vars[k] : m)));
    }
    return LA.t(key, vars, idx);
  };
  /** Q2: Knopf zeigt im Nichtleser-Modus ein Symbol statt des Wortes (▶ Los, ✓ Fertig, ↺ Nochmal …); das Wort bleibt als Beschriftung für Vorlesehilfen. */
  LA.symLabel = function (btn, label, icon) {
    const noread = LA.shell && LA.shell.manifest ? LA.shell.noread : !!(g.document && document.body && document.body.classList.contains('noread'));
    if (noread && icon && LA.icon(icon)) { btn.innerHTML = LA.icon(icon) + '<span class="sr-only">' + LA.esc(label) + '</span>'; btn.classList.add('is-sym'); btn.setAttribute('aria-label', label); }
    else { btn.textContent = label; btn.classList.remove('is-sym'); btn.removeAttribute('aria-label'); }
    return btn;
  };

  /** Q3: Bild von symbole.urff.app (nur freigegebene, vom Build eingebettet). Fehlt es, null – die App zeichnet dann selbst. */
  LA.symbol = function (id, alt) {
    const e = (LA.data.symbole || {})[id];
    if (!e) return null;
    return LA.h('img', { class: 'sym-img', src: e.src, alt: alt != null ? alt : e.word, draggable: 'false' });
  };

  /** DOM-Element erzeugen: h('button', {class:'btn', onclick:fn, text:'OK'}, kind1, kind2) */
  LA.h = function (tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const k in (attrs || {})) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'html') el.innerHTML = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'data') Object.assign(el.dataset, v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat()) {
      if (kid == null || kid === false) continue;
      el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    }
    return el;
  };

  LA.icon = name => (LA.data.assets.icons || {})[name] || '';

  /** Knopf mit Symbol (und optionalem Text). label ist immer die zugängliche Beschriftung. */
  LA.iconBtn = function (icon, label, onclick, cls, text) {
    const b = LA.h('button', { type: 'button', class: 'ibtn ' + (cls || ''), 'aria-label': label, title: label, onclick });
    b.innerHTML = LA.icon(icon);
    if (text) b.append(LA.h('span', { text }));
    return b;
  };

  /* Q1: Zahlen bis 1 000 000 wie in den Heften schreiben: ab fünf Stellen Dreiergruppen mit schmalem geschütztem
     Leerzeichen (U+202F), vierstellige Zahlen ohne Abstand (4000, 40 000, 999 999). Komma-Zahlen: nur der ganze Teil. */
  LA.NNBSP = '\u202F';
  LA.fmt = function (n) {
    if (n == null || n === '') return '';
    let s = typeof n === 'number' ? (Number.isInteger(n) ? String(n) : String(n).replace('.', ',')) : String(n).replace(/[\s\u202F\u00A0]/g, '');
    let sign = '';
    if (/^[-−]/.test(s)) { sign = '−'; s = s.slice(1); }
    const [int, dec] = s.split(',');
    const g = /^\d{5,}$/.test(int) ? int.replace(/\B(?=(\d{3})+(?!\d))/g, LA.NNBSP) : int;
    return sign + g + (dec != null ? ',' + dec : '');
  };
  /** Gruppierte Eingabe zurück in eine Zahl/Ziffernfolge („40 000“ → „40000“). */
  LA.unfmt = s => String(s == null ? '' : s).replace(/[\s\u202F\u00A0]/g, '');
  /** Stellenwert-Kürzel wie in den Heften, von rechts: E, Z, H, T, ZT, HT, M */
  LA.PLACES = ['E', 'Z', 'H', 'T', 'ZT', 'HT', 'M'];
  LA.PLACE_NAMES = ['Einer', 'Zehner', 'Hunderter', 'Tausender', 'Zehntausender', 'Hunderttausender', 'Million'];

  LA.clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  LA.esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  LA.reducedMotion = () => !!(g.matchMedia && g.matchMedia('(prefers-reduced-motion: reduce)').matches);
  LA.wait = ms => new Promise(r => setTimeout(r, LA.reducedMotion() ? Math.min(ms, 60) : ms));
})(typeof globalThis !== 'undefined' ? globalThis : this);
