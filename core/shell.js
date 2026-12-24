/* shell.js – App-Rahmen: Kopfzeile, Profilwahl, Startbildschirm mit Modus-Kacheln, Rundenansicht, Ergebnisansicht.
   Eine App meldet sich mit LA.app = { modes: { <id>: { generate, check, render, applyHint?, praise?, label?, variant?, example? } }, tool? }
   und wird über LA.shell.start() gestartet (siehe build.py). */
(function (g) {
  'use strict';
  const LA = g.LA = g.LA || {};
  const h = (...a) => LA.h(...a), t = (...a) => LA.t(...a), an = b => LA.ansicht.an(b);      // an('figur'): zeigt die gewählte Ansicht diesen Baustein? (core/ansicht.js)

  const shell = {
    session: null,       // { profile, lp, pdata }
    round: null,
    screen: '',
    exampleShown: {},

    /* ---------- Start ---------- */
    start() {
      const m = shell.manifest = LA.data.manifest;
      shell.app = LA.app || { modes: {} };
      shell.params = LA.embed.params;
      const lv = LA.lv.detect();                                                  // LearningView: Stand und Vorgabe kommen aus der Plattform
      const preset = LA.preset.load(m, g.location ? g.location.search : '', lv ? LA.lv.templatePreset() : null);      // Kursbaukasten: Vorgabe in der Datei oder ?vorgabe=
      LA.storage.init(preset ? m.id + '~' + LA.preset.key(preset) : m.id, lv ? false : undefined);       // eigener Speicherbereich, die normale App bleibt unberührt
      LA.profiles.load();
      if (preset) { LA.preset.applySettings(LA.profiles.settings, preset, m); LA.preset.applyParams(shell.params, preset); }
      if (!an('auswahl') && shell.params.modus) shell.params.lock = true;          // ohne Übungsauswahl bleibt es bei der verlinkten Übung
      const s = LA.profiles.settings;
      LA.feedback.soundOn = !!s.sound;
      LA.speech.enabled = !!s.speech;
      LA.speech.init();
      LA.scorm.init();
      LA.ext.start(shell);                                                       // Erweiterungen aus einem App-Paket (core/ext.js)

      document.title = (preset && preset.titel) || m.title;
      const root = document.getElementById('app');
      shell.header = h('header', { class: 'top' });
      shell.main = h('main', { class: 'main', id: 'main' });
      shell.toastEl = h('div', { class: 'toast', role: 'status', 'aria-live': 'polite', hidden: true });
      root.replaceChildren(shell.header, shell.main, shell.toastEl);
      document.body.classList.toggle('embed', shell.params.embed);
      document.body.dataset.ansicht = LA.ansicht.wahl.name;
      document.documentElement.classList.toggle('layout-side', m.layout === 'side');      // Material links in voller Höhe, Aufgabe und Eingabe rechts
      document.addEventListener('keydown', e => { if (e.key === 'Escape') { const o = document.querySelector('.overlay:last-of-type [data-esc]'); if (o) o.click(); } });

      if (lv) return LA.lvui.start();
      if (shell.params.werkzeug) return shell.showTool();
      const student = LA.scorm.student();
      if (student) {
        let p = LA.profiles.get(student.id);
        if (!p) p = LA.profiles.add({ id: student.id, name: student.name, lp: shell.params.profil || 'S' });
        return shell.selectProfile(p);
      }
      if (shell.params.embed || !an('auswahl')) return shell.selectProfile(LA.profiles.guest());
      shell.showProfiles();
    },

    get fixedProfile() { return shell.params.embed || !an('auswahl') || LA.scorm.active || LA.lv.active; },
    get lp() { return shell.session ? shell.session.lp : (shell.params.profil || 'S'); },
    /** Q2: Kind kann noch nicht lesen → alles wird vorgelesen, Knöpfe zeigen Symbole. */
    get noread() { return shell.session ? !!shell.session.noread : !!shell.params.nichtleser; },
    get klasse() { return shell.session ? shell.session.klasse : shell.params.klasse; },
    /** Aufgaben und Hilfen automatisch vorlesen: Nichtleser immer, F-Profil nach Einstellung. */
    autoSpeak() { if (shell.params.leise && !shell.noread) return false; return shell.noread || (shell.lp === 'F' && LA.profiles.settings.autoSpeakF) || shell.levelSpeaks(); },
    /** Stufe mit „vorlesen: true“ im Manifest (Stufen für Nichtleser, z. B. W-A4): Aufträge und Hilfen immer vorlesen */
    levelSpeaks() { const r = shell.round, l = r && (LA.data.manifest.levels || []).find(x => x.id === r.level); return !!(l && l.vorlesen); },
    makeSession(p) {
      return { profile: p, lp: shell.params.profil || p.lp, pdata: LA.profiles.loadData(p.id), guestDefault: p.guest ? LA.profiles.root.guestLp : null,
        noread: shell.params.nichtleser || LA.profiles.noread(p), klasse: shell.params.klasse || p.klasse || null };
    },
    save() { const s = shell.session; if (s) { LA.profiles.saveData(s.profile.id, s.pdata); LA.lv.queue(s); } },

    selectProfile(p) {
      shell.session = shell.makeSession(p);
      if (LA.scorm.restore(shell.session.pdata)) shell.save();
      if (!p.guest) { LA.profiles.root.last = p.id; LA.profiles.save(); }
      const modes = shell.modes();
      if (shell.missingSetting()) return shell.showSetup(shell.missingSetting());
      if (shell.params.modus && modes.some(m => m.id === shell.params.modus)) {
        return shell.startRound(shell.params.modus, shell.levelFor(shell.params.modus));
      }
      shell.showHome();
    },

    /* ---------- Hilfen für Modi und Stufen ---------- */
    modes() {
      let ms = LA.engine.modesFor(shell.manifest, shell.lp, LA.profiles.settings).filter(m => shell.app.modes[m.id]);
      if (shell.params.lock && shell.params.modus && ms.some(m => m.id === shell.params.modus)) ms = ms.filter(m => m.id === shell.params.modus);
      return ms;
    },
    levels(modeId) {
      const locked = shell.session.profile.locked || [], P = shell.params;
      if (P.stufeFest && LA.engine.levels(shell.manifest, modeId).some(l => l.id === P.stufe)) return LA.engine.levels(shell.manifest, modeId).filter(l => l.id === P.stufe);   // Kursbaukasten: Stufe festgehalten
      return LA.engine.levels(shell.manifest, modeId).filter(l => !locked.includes(l.id) &&
        (LA.engine.released(shell.manifest, shell.session.pdata, modeId, l.id) || ((P.modus === modeId || P.preset) && P.stufe === l.id)));      // Modusfreigabe; ein Link der Lehrkraft (oder eine Vorgabe) gilt immer
    },
    levelFor(modeId) {
      const ls = shell.levels(modeId), s = shell.session;
      if (!ls.length) return (LA.engine.levels(shell.manifest, modeId)[0] || { id: 1 }).id;
      const P = shell.params, weiter = P.preset && !P.stufeFest && s.pdata.cur[modeId] != null;   // Kursbaukasten: Startstufe nur beim ersten Mal
      const want = P.stufe != null && !s.levelChosen && !weiter ? P.stufe : s.pdata.cur[modeId];
      return (ls.find(l => l.id === want) || LA.engine.levelsForKlasse(ls, s.klasse)[0] || ls[0]).id;     // Q5: ohne Stand die erste Stufe der eigenen Klasse
    },
    ctx(extra) {
      return Object.assign({ lp: shell.lp, klasse: shell.klasse, noread: shell.noread, settings: LA.profiles.settings.app, t, speech: LA.speech, coach: shell.coach, stage: shell.stage,
        level: shell.round ? shell.round.level : null, rng: shell.round ? shell.round.rng : null, onLeave: fn => shell.cleanups.push(fn) }, extra);
    },

    /* ---------- Kopfzeile ---------- */
    renderHeader(opts) {
      opts = opts || {};
      const m = shell.manifest, s = shell.session, kopf = an('kopf'), slim = shell.params.embed || shell.params.werkzeug || !kopf;
      document.body.dataset.lp = shell.lp;
      document.body.classList.toggle('noread', shell.noread);
      const left = h('div', { class: 'top-left' });
      if (opts.back) left.append(LA.iconBtn('back', t('top.back'), opts.back, 'top-btn'));
      left.append(h('h1', { class: kopf ? 'top-title' : 'sr-only', text: m.title }));
      const right = h('div', { class: 'top-right' });
      if (s && !slim) {
        const chip = h('button', { type: 'button', class: 'chip', 'aria-label': t('top.profile', { name: s.profile.name }), disabled: shell.fixedProfile || shell.screen === 'round',
          onclick: () => shell.showProfiles() });
        chip.innerHTML = LA.profiles.animalSvg(s.profile.animal);
        chip.append(h('span', { class: 'chip-name', text: s.profile.name }));
        if (s.pdata.stars) { const st = h('span', { class: 'chip-stars', 'aria-label': t('top.stars', { n: s.pdata.stars }) }); st.innerHTML = LA.icon('star') + '<b>' + s.pdata.stars + '</b>'; chip.append(st); }
        right.append(chip);
      }
      const spk = LA.speech.button(() => (shell.currentText ? shell.currentText() : ''), t('top.speak'));
      spk.classList.add('top-btn');
      right.append(spk);
      if (!shell.params.werkzeug && !(LA.ansicht.still && shell.screen === 'round')) right.append(LA.iconBtn('help', t('top.help'), () => shell.onHelp(), 'top-btn help'));
      const snd = LA.iconBtn(LA.feedback.soundOn ? 'sound-on' : 'sound-off', t(LA.feedback.soundOn ? 'top.sound.on' : 'top.sound.off'), () => {
        LA.feedback.soundOn = LA.profiles.settings.sound = !LA.feedback.soundOn;
        LA.profiles.save();
        LA.feedback.tone();
        shell.renderHeader(opts);
      }, 'top-btn sound');
      snd.setAttribute('aria-pressed', String(LA.feedback.soundOn));
      if (kopf) right.append(snd);
      const inLv = LA.lv.active;      // LearningView: keine Links zu anderen Apps, keine Downloads, Einstellungen über die Aufgabe
      if (!slim && !inLv && !LA.data.build.scorm && (LA.data.related || []).length) right.append(LA.iconBtn('more', t('top.more'), () => shell.showRelated(), 'top-btn more'));
      if (!slim && !inLv) right.append(LA.iconBtn('qr', t('top.link'), () => LA.link.open(), 'top-btn link'));
      if (!slim && !inLv) {
        if (document.fullscreenEnabled) right.append(LA.iconBtn('fullscreen', t('top.full'), () => {
          if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {});
        }, 'top-btn full'));
        const gear = LA.iconBtn('gear', t('top.gear'), null, 'top-btn gear');
        LA.teacher.attach(gear);
        right.append(gear);
      }
      shell.header.classList.toggle('is-schlicht', !kopf);
      shell.header.replaceChildren(left, right);
      shell.headerOpts = opts;
    },

    toast(text) {
      const el = shell.toastEl;
      el.textContent = text; el.hidden = false;
      clearTimeout(shell._toast);
      shell._toast = setTimeout(() => { el.hidden = true; }, 3200);
    },

    /** Q7: „Mehr dazu“ – passende Nachbar-Apps (Manifest „related“), Links relativ zum selben Ordner. */
    showRelated() {
      const list = h('ul', { class: 'related-list' }, (LA.data.related || []).map(r => h('li', {},
        h('a', { class: 'related-link', href: r.file + (shell.lp !== 'S' ? '?profil=' + shell.lp : ''), text: r.title }), r.subtitle ? h('span', { class: 'related-sub', text: r.subtitle }) : null)));
      shell.dialog({ title: t('top.more'), text: t('more.text'), body: list, cls: 'related-dlg', actions: [{ label: t('dlg.close'), primary: true, esc: true }] });
      if (shell.noread) LA.speech.speak(t('more.text') + ' ' + (LA.data.related || []).map(r => r.title).join(', '));
    },
    /** Q3: Bildnachweis (ⓘ im Startbildschirm und im Lehrkraftbereich), wenn die App Bilder von symbole.urff.app nutzt. */
    creditsNode() {
      const sy = LA.data.symbole || {};
      const ids = Object.keys(sy);
      if (!ids.length) return null;
      const a = (href, text) => h('a', { href, text, target: '_blank', rel: 'noopener' });
      const changes = [...new Set(ids.flatMap(i => sy[i].changes || []))];
      return h('div', { class: 'credits' },
        h('p', {}, 'Bilder: ', a('https://symbole.urff.app', 'symbole.urff.app'), ' · ', a('https://creativecommons.org/licenses/by/4.0/deed.de', 'CC BY 4.0')),
        changes.length ? h('p', { class: 't-mute', text: 'Änderungen: ' + changes.join(', ') + '.' }) : null,
        h('p', { class: 't-mute', text: 'Verwendete Symbole: ' + ids.map(i => sy[i].word + (sy[i].attribution ? ' (' + sy[i].attribution + ')' : '')).join(', ') + '.' }));
    },
    showCredits() {
      shell.dialog({ title: t('info.title'), body: shell.creditsNode(), cls: 'adult credits-dlg', actions: [{ label: t('dlg.close'), primary: true, esc: true }] });
    },

    /** Einfacher Dialog. actions: [{label, primary, onclick, esc}] – onclick liefert false, um offen zu bleiben. */
    dialog({ title, text, body, actions, cls }) {
      const box = h('div', { class: 'dialog ' + (cls || ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': title });
      const ov = h('div', { class: 'overlay' }, box);
      const close = () => ov.remove();
      box.append(h('h2', { text: title }));
      if (text) box.append(h('p', { text }));
      if (body) box.append(body);
      box.append(h('div', { class: 'dialog-actions' }, (actions || []).map(a => h('button', {
        type: 'button', class: 'btn ' + (a.primary ? 'btn-primary' : ''), text: a.label, 'data-esc': a.esc ? '' : null,
        onclick: () => { if (!a.onclick || a.onclick() !== false) close(); }
      }))));
      document.body.append(ov);
      const f = box.querySelector('input, select, button');
      if (f) f.focus();
      return { el: box, close };
    },

    /** Aufräumarbeiten (Timer, Komponenten), die beim Verlassen einer Aufgabe oder Ansicht laufen: ctx.onLeave(fn) */
    cleanups: [],
    runCleanups() { const list = shell.cleanups; shell.cleanups = []; for (const fn of list) { try { fn(); } catch (e) { /* weiter */ } } },

    setScreen(name, node, opts) {
      shell.screen = name;
      shell.runCleanups();
      LA.speech.stop();
      if (shell.numpad) { shell.numpad.destroy(); shell.numpad = null; }
      document.body.dataset.screen = name;
      shell.renderHeader(opts);
      shell.main.replaceChildren(node);
      shell.main.scrollTop = 0;
    },

    /* ---------- Profilwahl ---------- */
    showProfiles() {
      shell.session = null;
      shell.currentText = () => t('prof.title');
      const list = h('div', { class: 'profile-grid' });
      const tile = p => {
        const b = h('button', { type: 'button', class: 'profile-tile' + (LA.profiles.root.last === p.id ? ' is-last' : ''), onclick: () => (p.guest && !shell.params.profil ? shell.showGuestLevels() : shell.selectProfile(p)) });
        b.innerHTML = LA.profiles.animalSvg(p.animal);
        b.append(h('span', { text: p.guest ? t('prof.guest') : p.name }));
        return b;
      };
      for (const p of LA.profiles.list()) list.append(tile(p));
      list.append(tile(LA.profiles.guest()));
      const node = h('section', { class: 'screen profiles' },
        h('div', { class: 'hello' }, LA.feedback.mascot(shell.params.profil || 'S'), h('h2', { class: 'big-q', text: t('prof.title') })),
        list,
        LA.profiles.list().length ? null : h('p', { class: 'adult-note', text: t('prof.empty') }));
      shell.setScreen('profiles', node);
    },

    /** Gast: Das Kind wählt, wie es üben möchte (kleine Schritte, Standard, Forscher). Markiert ist die Voreinstellung
        der Lehrkraft („Lernprofil Gast“). Die Wahl gilt für diese Sitzung; mit ?profil=… in der Adresse entfällt sie. */
    showGuestLevels(onPick) {                      // onPick (LearningView): eigene Übernahme der Wahl, ohne Zurück zur Profilwahl
      shell.session = null;
      shell.currentText = () => t('prof.lp.title');
      const guest = LA.profiles.guest(), list = h('div', { class: 'profile-grid' });
      for (const lp of ['F', 'S', 'Fuchs']) {
        const b = h('button', { type: 'button', class: 'lp-tile' + (guest.lp === lp ? ' is-last' : ''), 'data-lp': lp,
          onclick: () => (onPick ? onPick(lp) : shell.selectProfile(Object.assign(LA.profiles.guest(), { lp }))) }, LA.feedback.mascot(lp), h('span', { text: t('prof.lp.' + lp) }));
        list.append(b);
      }
      const node = h('section', { class: 'screen profiles' }, h('div', { class: 'hello' }, h('h2', { class: 'big-q', text: t('prof.lp.title') })), list);
      shell.setScreen('guestlp', node, onPick ? {} : { back: () => shell.showProfiles() });
    },

    /* ---------- Startbildschirm ---------- */
    /** Pflicht-Einstellungen (manifest.requiredSettings): Solange eine fehlt, kann kein Kind üben. Die Lehrkraft wählt nach der Rechenfrage. */
    missingSetting() { const m = shell.manifest, app = LA.profiles.settings.app || {}; return (m.requiredSettings || []).find(k => !app[k]) || null; },
    showSetup(key) {
      const info = (shell.manifest.settingsInfo || {})[key] || { label: key, options: [] };
      const coach = shell.coach = new LA.feedback.Coach(shell.lp);
      const choose = () => {
        const body = h('div', { class: 'setup-options' }, info.options.map(o => h('button', { type: 'button', class: 'btn setup-option', 'data-value': String(o[0]), text: o[1],
          onclick: () => { LA.profiles.settings.app[key] = o[0]; LA.profiles.save(); dlg.close(); shell.showHome(); } })));
        const dlg = shell.dialog({ title: info.label, text: info.help || '', body, cls: 'adult', actions: [{ label: 'Abbrechen', esc: true }] });
      };
      const gate = () => {
        const a = LA.rng.fair.int(6, 9), b = LA.rng.fair.int(6, 9), input = h('input', { type: 'text', inputmode: 'numeric', autocomplete: 'off', class: 'gate-input', 'aria-label': 'Ergebnis' });
        const check = () => { if (parseInt(input.value, 10) === a * b) setTimeout(choose, 0); return true; };
        const dlg = shell.dialog({ title: 'Bereich für Lehrkräfte', text: 'Bitte die Aufgabe lösen:', body: h('div', { class: 'gate' }, h('span', { class: 'gate-q', text: a + ' · ' + b + ' =' }), input), cls: 'adult',
          actions: [{ label: 'Abbrechen', esc: true }, { label: 'Öffnen', primary: true, onclick: check }] });
        shell.setupAnswer = a * b;      // für automatische Tests
        input.addEventListener('keydown', e => { if (e.key === 'Enter') { check(); dlg.close(); } });
        input.focus();
      };
      const node = h('section', { class: 'screen home setup' }, coach.el, h('div', { class: 'setup-box' }, LA.lv.active
        ? h('p', { class: 'adult-note lv-setup', text: 'Für Lehrkräfte: In LearningView bei dieser Aufgabe „Einstellungen“ öffnen und „' + info.label + '“ wählen.' })
        : h('button', { type: 'button', class: 'btn btn-primary setup-open adult', text: t('setup.open'), onclick: gate })));
      shell.setScreen('setup', node, shell.fixedProfile ? {} : { back: () => shell.showProfiles() });
      shell.currentText = () => t('setup.wait');
      coach.say(t('setup.wait'), {});
    },

    /** lock=1 mit einer Übung, die es hier nicht gibt (unbekannt, anderes Lernprofil, von der Lehrkraft ausgeblendet):
        Hinweis statt Übersicht, sonst übt das Kind unbemerkt etwas anderes. */
    linkMissing() { const p = shell.params; return !!(p.lock && p.modus && !shell.modes().some(m => m.id === p.modus)); },
    showLinkMissing() {
      const coach = shell.coach = new LA.feedback.Coach(shell.lp);
      shell.round = null;
      shell.setScreen('nolink', h('section', { class: 'screen home' }, coach.el), shell.fixedProfile ? {} : { back: () => shell.showProfiles() });
      shell.currentText = () => t('link.missing');
      coach.say(t('link.missing'), { state: 'think', speak: shell.autoSpeak() });
    },

    showHome() {
      const missing = shell.missingSetting();
      if (missing) return shell.showSetup(missing);
      if (shell.linkMissing()) return shell.showLinkMissing();
      const s = shell.session, modes = shell.modes();
      shell.round = null;
      let sel = modes.find(m => m.id === s.pdata.lastMode) || modes[0];
      const anon = s.profile.guest || s.profile.anon;
      const hello = anon ? t('home.hello.guest') : t('home.hello', { name: s.profile.name });
      const helloSpoken = s.noread ? LA.ts(anon ? 'home.hello.guest' : 'home.hello', { name: s.profile.name }) : hello;
      let armed = null;                                         // Q2: erstes Tippen liest vor, zweites Tippen startet
      shell.currentText = () => hello;
      const coach = shell.coach = new LA.feedback.Coach(shell.lp);
      const tiles = h('div', { class: 'mode-list', role: 'radiogroup', 'aria-label': t('home.modes') });
      const levelBox = h('div', { class: 'level-pick' });
      const go = LA.symLabel(h('button', { type: 'button', class: 'btn btn-primary btn-go', onclick: () => sel && shell.startRound(sel.id, shell.levelFor(sel.id)) }), t('home.go'), 'play');
      let moreLevels = false;

      const draw = () => {
        shell.linkSel = sel ? { modeId: sel.id, level: shell.levelFor(sel.id) } : null;   // Vorauswahl für Link und QR-Code
        tiles.replaceChildren(...modes.map(m => {
          const offered = LA.engine.offered(shell.manifest, s.pdata, m.id, shell.levelFor(m.id));
          const b = h('button', { type: 'button', class: 'mode-tile' + (m === sel ? ' is-sel' : '') + (offered ? '' : ' is-done'), role: 'radio', 'aria-checked': String(m === sel),
            onclick: () => {
              if (s.noread && armed === m) return shell.startRound(m.id, shell.levelFor(m.id));
              sel = m; armed = m; draw();
              if (s.noread) LA.speech.speak(m.spoken || m.title);
            } }, s.noread ? h('span', { class: 'mode-sym', html: LA.icon(shell.modeIcon(m)) }) : null, h('span', { class: 'mode-title', text: m.title }));
          const meta = h('span', { class: 'mode-meta' });
          if (m.partner) meta.append(h('span', { class: 'tag', html: LA.icon('partner') + '<span' + (modes.length > 12 ? ' class="sr-only"' : '') + '>' + t('home.partner') + '</span>', title: t('home.partner') }));
          if (m.timed) meta.append(h('span', { class: 'tag', html: LA.icon('timer') + '<span' + (modes.length > 12 ? ' class="sr-only"' : '') + '>' + t('home.timed') + '</span>', title: t('home.timed') }));
          if (!offered) meta.append(h('span', { class: 'tag', html: LA.icon('check') + '<span>' + t('home.done') + '</span>' }));
          if (meta.childNodes.length) b.append(meta);
          return b;
        }));
        levelBox.replaceChildren();
        if (sel && !shell.params.lock) {
          const ls = shell.levels(sel.id), cur = shell.levelFor(sel.id);
          // Q5: Stufen der eigenen Klasse und eine darunter; „Mehr Stufen“ zeigt alle (Förderung und Forderung)
          const near = LA.engine.levelsForKlasse(ls, s.klasse);
          const shown = moreLevels || near.length === ls.length || !near.length ? ls : ls.filter(l => near.includes(l) || l.id === cur);
          if (ls.length > 1) {
            levelBox.append(h('span', { class: 'level-label', id: 'lvl-label', text: t('home.level') }),
              h('div', { class: 'level-row', role: 'radiogroup', 'aria-labelledby': 'lvl-label' }, shown.map(l => h('button', {
                type: 'button', class: 'level-btn' + (l.id === cur ? ' is-sel' : ''), role: 'radio', 'aria-checked': String(l.id === cur),
                onclick: () => { s.pdata.cur[sel.id] = l.id; s.levelChosen = true; shell.save(); draw(); if (s.noread) LA.speech.speak(t('home.level') + ' ' + (ls.indexOf(l) + 1)); }
              }, h('b', { text: String(ls.indexOf(l) + 1) }), h('span', { text: l.title })))),
              ...(shown.length < ls.length ? [h('button', { type: 'button', class: 'btn btn-small level-more', text: t('home.level.more'), onclick: () => { moreLevels = true; draw(); } })] : []));
          }
        }
        go.disabled = !sel;
      };
      draw();
      const info = LA.data.symbole && Object.keys(LA.data.symbole).length ? LA.iconBtn('info', t('info.title'), () => shell.showCredits(), 'info-btn') : null;
      const extra = LA.ext.home({ shell, modes });                                   // z. B. Knopf „Erklärungen“ links neben „Los“ (core/ext.js)
      const node = h('section', { class: 'screen home' + (modes.length > 4 ? ' is-many' : '') + (modes.length > 12 ? ' is-lots' : '') + (s.noread ? ' is-noread' : '') }, coach.el, h('div', { class: 'home-pick' }, tiles, h('div', { class: 'home-foot' }, levelBox, extra.length ? h('div', { class: 'home-go' }, ...extra, go) : go)), info);
      shell.setScreen('home', node, shell.fixedProfile ? {} : { back: () => shell.showProfiles() });
      coach.say(modes.length ? hello : t('home.none'), { speak: shell.autoSpeak(), spoken: helloSpoken });
    },

    /** Bildsymbol einer Übung für Nichtleser: Feld „icon“ im Manifest, sonst nach Phase (Handeln, Bild, Vorstellung, Automatisieren). */
    modeIcon(m) {
      if (m.icon && LA.icon(m.icon)) return m.icon;
      if ((m.profiles || []).length === 1 && m.profiles[0] === 'Fuchs') return 'fox';
      if (m.partner) return 'partner';
      return ({ 1: 'hand', 2: 'eye', 3: 'cloud', 4: 'bolt' })[m.phase] || 'play';
    },

    onHelp() {
      if (shell.screen === 'round' && shell.offen) shell.offen();                        // Tipp oder Lösung liegt schon bereit
      else if (shell.screen === 'round' && shell.round && shell.round.task && !shell.busy) {
        const res = shell.round.help();
        if (res) shell.react(res);
      } else if (shell.coach && shell.screen === 'home') shell.coach.say(t('home.help'), { state: 'point', speak: true });
      else shell.toast(t(shell.screen === 'profiles' ? 'prof.help' : 'help.none'));
    },

    /* ---------- Runde ---------- */
    startRound(modeId, level) {
      const s = shell.session, p = shell.params;
      const meta = shell.manifest.modes.find(m => m.id === modeId);
      if (meta.free) return shell.showFree(modeId, level);
      const seed = p.seed != null ? LA.rng.seedFrom(p.seed + ':' + modeId + ':' + level) : LA.rng.newSeed();
      const mode = shell.app.modes[modeId];
      s.pdata.lastMode = modeId;
      s.pdata.cur[modeId] = level;
      shell.linkSel = { modeId, level };
      shell.save();
      shell.modeMeta = meta;
      shell.mode = mode;
      shell.round = new LA.engine.Round({
        appId: shell.manifest.id, modeId, mode, level, lp: shell.lp, size: p.runde || meta.size /* feste Rundenlänge einer Übungsform */ || LA.profiles.roundSize(shell.lp), rng: LA.rng.mulberry32(seed), wiederholen: an('wiederholung'), einVersuch: LA.ansicht.still,
        competence: ((shell.manifest.competences || []).find(c => (c.modes || []).includes(modeId)) || {}).id,
        onLog: entry => { LA.log.add(s.pdata, entry); shell.save(); LA.scorm.interaction(entry); LA.ext.task(entry, shell); }
      });
      shell.round.seed = seed;

      const side = LA.profiles.settings.numpadSide === 'left' ? 'left' : 'right';
      shell.offen = null;
      shell.progress = h('div', { class: 'progress', role: 'img', hidden: !an('punkte') });
      shell.promptEl = h('p', { class: 'prompt' });
      shell.stage = h('div', { class: 'stage' });
      shell.patternEl = h('p', { class: 'pattern', hidden: true });
      shell.coach = new LA.feedback.Coach(shell.lp);
      shell.entry = h('div', { class: 'entry' });
      const work = h('div', { class: 'work' },
        h('div', { class: 'prompt-row' }, shell.promptEl, LA.speech.button(() => shell.promptEl.textContent)),
        shell.stage, shell.patternEl, shell.coach.el);
      const node = h('section', { class: 'screen round', 'data-side': side }, shell.progress, work, shell.entry);
      const leave = shell.params.lock && shell.fixedProfile ? null : () => shell.showHome();
      shell.setScreen('round', node, leave ? { back: leave } : {});
      shell.currentText = () => shell.promptEl.textContent;

      const key = modeId + ':' + level;
      if (((shell.lp === 'F' && an('beispiel')) || (shell.params.beispiel && !LA.ansicht.still)) && shell.exampleFn(mode) && !shell.exampleShown[key]) { shell.exampleShown[key] = true; shell.showExample(); }
      else shell.nextTask();
    },

    /** Freie Modi ohne Runde (Manifest: free=true): Werkzeug ohne Aufgabe, Partnerspiele. */
    showFree(modeId, level) {
      const s = shell.session, meta = shell.manifest.modes.find(m => m.id === modeId), mode = shell.app.modes[modeId];
      s.pdata.lastMode = modeId; s.pdata.cur[modeId] = level; shell.save();
      shell.linkSel = { modeId, level };
      shell.round = null;
      const box = h('div', { class: 'tool-box free-box' });
      shell.currentText = () => meta.title;
      const leave = shell.params.lock && shell.fixedProfile ? null : () => shell.showHome();
      shell.setScreen('free', h('section', { class: 'screen tool' }, box), leave ? { back: leave } : {});
      shell.coach = null;
      mode.free(box, shell.ctx({ level, mode: meta }));
    },

    /** Beispielaufgabe einer Übungsform: eigene `example`-Funktion der App, sonst (nur mit beispiel=1) eine
        feste, leichte Aufgabe aus dem Generator – ihre Hilfe 2 zeigt den Lösungsweg. */
    exampleFn(mode) {
      if (mode.example) return mode.example;
      if (!shell.params.beispiel || !mode.generate || !mode.render) return null;
      return (level, lp) => mode.generate(level, lp, LA.rng.mulberry32(20261209));
    },

    /** F-Profil oder beispiel=1: gelöstes Beispiel vor der ersten Aufgabe (wird nicht gewertet). */
    showExample() {
      const r = shell.round, task = shell.exampleFn(shell.mode)(r.level, r.lp, r.rng);
      shell.runCleanups();
      shell.drawProgress();
      shell.promptEl.textContent = t('round.example');
      shell.stage.className = 'stage is-example';
      shell.stage.replaceChildren();
      shell.mode.render(shell.stage, task, shell.ctx());
      const sol = (task.hints || []).find(x => x.stage === 2) || {};
      if (shell.mode.applyHint) shell.mode.applyHint(sol, task, shell.ctx());
      shell.coach.say(sol.text || t('round.solution'), { state: 'point', kind: 'hint', speak: LA.profiles.settings.autoSpeakF || shell.noread, spoken: sol.spoken,
        actions: [{ label: t('round.example.go'), primary: true, icon: 'play', onclick: () => shell.nextTask() }] });
      // Ziffernblock zeigt schon, wo die Zahl später getippt wird (noch nicht bedienbar)
      shell.entry.replaceChildren();
      shell.markEntry(task);
      if (task.answerType === 'number') {
        shell.numpad = new LA.Numpad(shell.entry, {});
        shell.numpad.text = String(task.solution).replace('.', ',');
        shell.numpad.off();
      }
    },

    drawProgress() {
      const r = shell.round, n = r.totalSteps, i = r.stepIndex;
      shell.progress.setAttribute('aria-label', t('round.progress', { i: Math.min(i + 1, n), n }));
      shell.progress.replaceChildren(...Array.from({ length: n }, (_, k) => {
        const e = r.entries[k];
        const cls = e ? (LA.ansicht.still ? 'is-abgegeben' : LA.log.noHelp(e) ? 'is-ok' : 'is-help') : (k === i ? 'is-now' : '');
        return h('span', { class: 'dot ' + cls + (k >= r.size ? ' is-rep' : '') });
      }));
    },

    nextTask() {
      const r = shell.round, s = LA.profiles.settings;
      shell.busy = false;
      shell.offen = null;
      const wasRepeat = r.inRepeats;
      const task = r.next();
      if (!task) return shell.finishRound();
      shell.runCleanups();
      shell.task = task;
      shell.drawProgress();
      shell.promptEl.textContent = task.prompt;
      shell.stage.className = 'stage';
      shell.stage.replaceChildren();
      shell.patternEl.hidden = true;
      if (shell.mode.render) shell.mode.render(shell.stage, task, shell.ctx());
      if (task.pattern) { shell.patternEl.textContent = task.pattern; shell.patternEl.hidden = false; }
      shell.coach.quiet();
      if (task.rep && !wasRepeat) shell.coach.say(t('round.repeat'), { state: 'point' });
      shell.buildInput(task);
      shell.markEntry(task);
      if (shell.autoSpeak()) LA.speech.speak(task.spoken || task.say || task.prompt);
    },

    buildInput(task) {
      if (shell.numpad) { shell.numpad.destroy(); shell.numpad = null; }
      shell.entry.replaceChildren();
      shell.inp = {};
      shell.choiceBtns = null;
      if (task.answerType === 'choice') {
        shell.choiceBtns = (task.choices || []).map(c => h('button', { type: 'button', class: 'btn choice', text: c.label != null ? c.label : String(c), onclick: () => shell.onAnswer(c.value != null ? c.value : c) }));
        shell.entry.append(h('div', { class: 'choices' }, shell.choiceBtns));
        shell.confirmBox = h('div', { class: 'confirm-box' });
        shell.entry.append(shell.confirmBox);
      } else if (shell.mode.input && task.answerType !== 'number') {
        // eigene Eingabe der App; sie liefert { mark(kind), retry(), solution(task), lock() } zurück (alles optional)
        shell.inp = shell.mode.input(shell.entry, task, ans => shell.onAnswer(ans), shell.ctx()) || {};
        shell.confirmBox = h('div', { class: 'confirm-box' });
        shell.entry.append(shell.confirmBox);
      } else {
        const digits = String(Math.abs(Array.isArray(task.solution) ? Math.max(...task.solution) : Number(task.solution) || 0)).length;
        const np = shell.numpad = new LA.Numpad(shell.entry, { maxLen: task.maxLen || Math.max(2, digits + 1), comma: !!task.comma, onOk: v => shell.onAnswer(v) });
        shell.inp = { mark: k => np.mark(k), retry: () => { np.stale = true; },
          solution: tk => { np.mark(''); np.text = String(Array.isArray(tk.solution) ? tk.solution[0] : tk.solution).replace('.', ','); np.render(); } };
      }
    },

    /** Kennzeichnet Aufgaben mit hoher Eingabe (Ziffernblock, Auswahl): Layouts können die Eule dann anders anordnen. */
    markEntry(task) { const r = shell.main.querySelector('.round'); if (r) { r.classList.toggle('has-pad', task.answerType !== 'component'); r.classList.toggle('is-wide', !!task.wide); } },     // task.wide: breites Material, Eingabe darunter

    /** Nach der Rückmeldung: großer Knopf „Weiter“ bzw. „Verstanden“. */
    confirm(label, fn, icon) {
      if (shell.inp.lock) shell.inp.lock();
      if (shell.numpad) return shell.numpad.confirm(label, fn, icon);
      for (const b of shell.choiceBtns || []) b.disabled = true;
      const b = LA.symLabel(h('button', { type: 'button', class: 'btn btn-primary btn-go', onclick: fn }), label, icon || 'play');
      shell.confirmBox.replaceChildren(b);
      b.focus({ preventScroll: true });
    },

    onAnswer(answer) {
      if (shell.busy || !shell.round || !shell.round.task) return;
      if (shell.mode.collect) answer = shell.mode.collect(answer, shell.round.task);      // z. B. eingetippte Zahl + Zustand des Materials
      const res = shell.round.submit(answer);
      if (!res) return;
      if (res.result === 'abgegeben') shell.abgegeben(); else shell.react(res);
    },

    /** rueckmeldung=aus: Antwort ist gewertet, das Kind sieht sofort die nächste Aufgabe. Auch die App erfährt das Ergebnis
        nicht (onResult, afterOk, resultText), denn viele zeigen dort den Weg oder schreiben Lernstände fort. */
    abgegeben() {
      const runde = shell.round;
      shell.busy = true;
      if (shell.inp && shell.inp.lock) shell.inp.lock();
      shell.drawProgress();
      setTimeout(() => { if (shell.round === runde && shell.screen === 'round') shell.nextTask(); }, 0);      // erst die Eingabe der App zu Ende laufen lassen
    },

    /** Rückmeldung exakt nach L3.7/T6: grün · orange „Schau noch einmal genau hin.“ · Hilfestufe 1 · Hilfestufe 2 (Lösung mit Weg). */
    react(res) {
      const task = res.task, mode = shell.mode, coach = shell.coach, ctx = shell.ctx();
      const inp = shell.inp || {}, mark = k => inp.mark && inp.mark(k), retry = () => inp.retry && inp.retry();
      const hint = n => (task.hints || []).find(x => x.stage === n) || {};
      const more = res.result === 'ok' ? [] : LA.ext.feedback({ shell, res });         // Knöpfe aus Erweiterungen, z. B. „Erklärung ansehen“
      // Ohne den Baustein „hilfe“ erscheinen Tipp und Lösung nach einem Fehler erst auf Knopfdruck; die Wertung bleibt gleich.
      shell.offen = null;
      const zeigen = (label, fn) => {
        if (an('hilfe') || !res.check) return fn();
        shell.offen = () => { shell.offen = null; fn(); };
        coach.say(t('round.again.kurz'), { state: 'think', kind: 'again', actions: [{ label: t(label), cls: 'btn-small', onclick: () => shell.offen && shell.offen() }] });
      };
      shell.drawProgress();
      if (mode.onResult) mode.onResult(task, res, ctx);          // z. B. Leitner-Kartei fortschreiben (auch bei falscher Antwort)
      if (res.result === 'ok') {
        shell.busy = true;
        mark('ok');
        shell.stage.classList.add('fb-ok');
        const praise = !an('lob') ? t('round.ok.kurz') : res.check.praise || (mode.praise && mode.praise(task, ctx)) || t('round.ok', null, shell.round.stepIndex);
        coach.say(praise, { state: 'ok', kind: 'ok', spoken: an('lob') ? res.check.praiseSpoken : undefined });
        LA.feedback.tone();
        shell.confirm(t('round.next'), () => shell.afterTask());
        if (mode.afterOk) mode.afterOk(task, ctx, shell.round.last, res);
      } else if (res.result === 'again') {
        mark('again'); retry();
        // Die App kann den erkannten Fehler schon beim ersten Mal in einem kurzen Satz benennen (check.tip).
        const tip = res.check && typeof res.check.tip === 'string' && res.check.tip ? res.check.tip : null;
        const again = an('hilfe') ? 'round.again' : 'round.again.kurz';
        coach.say(tip || t(again), { state: 'think', kind: 'again', spoken: tip || LA.ts(again), actions: an('hilfe') ? more : [] });
      } else if (res.result === 'hint1') {
        if (res.check) { mark('again'); retry(); }
        zeigen('round.hint.show', () => {
          const hi = hint(1);
          shell.stage.classList.add('has-hint');
          if (mode.applyHint) mode.applyHint(hi, task, ctx);
          coach.say(hi.text || t('round.hint'), { state: 'point', kind: 'hint', speak: shell.autoSpeak(), spoken: hi.spoken, actions: more });
        });
      } else if (res.result === 'solution') {
        shell.busy = true;
        zeigen('round.solution.show', () => {
          const hi = hint(2);
          shell.stage.classList.add('has-hint', 'has-solution');
          if (mode.applyHint) mode.applyHint(hi, task, ctx);
          if (inp.solution) inp.solution(task);
          coach.say(hi.text || t('round.solution'), { state: 'point', kind: 'hint', speak: shell.autoSpeak(), spoken: hi.spoken, actions: more });
          shell.confirm(t('round.understood'), () => shell.afterTask(), 'check');
        });
        if (shell.offen) { mark('again'); shell.confirm(t('round.next'), () => shell.afterTask()); }
      }
    },

    /** Zwischen zwei Aufgaben: nach 3 Fehlern in Folge freundlich Material (frühere Phase) oder die vorherige Stufe anbieten. */
    afterTask() {
      const r = shell.round;
      if (an('empfehlung') && !shell.params.lock && !r.finished && r.wantsEasier()) {
        const fb = LA.engine.fallbackMode(shell.manifest, r.modeId, r.lp, LA.profiles.settings);
        const ls = shell.levels(r.modeId), i = ls.findIndex(l => l.id === r.level);
        const lower = i > 0 ? ls[i - 1].id : null;
        if ((fb && shell.app.modes[fb]) || lower != null) {
          const material = fb && shell.app.modes[fb];
          if (shell.numpad) shell.numpad.off();
          shell.coach.say(t(material ? 'easier.material' : 'easier.ask'), { state: 'think', speak: r.lp === 'F' || shell.noread, actions: [
            { label: t(material ? 'easier.material.yes' : 'easier.yes'), primary: true, onclick: () => material ? shell.startRound(fb, r.level) : shell.startRound(r.modeId, lower) },
            { label: t('easier.no'), onclick: () => shell.nextTask() }] });
          return;
        }
      }
      shell.nextTask();
    },

    /* ---------- Ergebnis ---------- */
    finishRound() {
      const r = shell.round, s = shell.session, sum = r.summary(), set = LA.profiles.settings;
      s.pdata.rounds++;
      if (!LA.ansicht.still) s.pdata.stars += sum.stars;      // die Sterne am Profil verrieten sonst das Testergebnis
      const adv = LA.engine.levelAdvice({ pdata: s.pdata, manifest: shell.manifest, modeId: r.modeId, level: r.level, lp: r.lp, settings: set, locked: s.profile.locked, summary: sum });
      if (adv.upBlocked) s.pdata.upReady[r.modeId] = r.level; else delete s.pdata.upReady[r.modeId];
      shell.save();
      shell.lastSummary = sum;
      LA.embed.post(sum);
      LA.scorm.roundDone(sum, s.pdata, r.lp, shell.manifest);
      LA.lv.score(sum.pct);
      LA.ext.round(sum, shell);
      const still = LA.ansicht.still;

      const stars = h('div', { class: 'stars', role: 'img', 'aria-label': t('result.stars', { n: sum.stars }) });
      stars.innerHTML = [0, 1, 2].map(i => '<span class="star ' + (i < sum.stars ? 'is-on' : '') + '">' + LA.icon(i < sum.stars ? 'star' : 'star-empty') + '</span>').join('');
      const coach = shell.coach = new LA.feedback.Coach(r.lp);
      const text = !an('sterne') ? t('result.done') : (shell.mode.resultText && shell.mode.resultText(sum, shell.ctx())) || t('result.' + sum.stars);
      const count = still ? t('result.abgegeben') : t('result.count', { correct: sum.correct, total: sum.total });
      shell.currentText = () => text + ' ' + count;
      const advice = h('div', { class: 'advice' });
      const locked = shell.params.lock;
      const levelNo = id => LA.engine.levels(shell.manifest, r.modeId).findIndex(l => l.id === id) + 1;
      if (shell.params.stufeFest || !an('empfehlung')) { adv.up = null; adv.down = null; }      // Kursbaukasten: Stufe festgehalten, keine Empfehlung
      if (!locked && adv.up != null) {
        advice.append(h('p', { text: t('result.up', { n: levelNo(adv.up) }) }),
          h('button', { type: 'button', class: 'btn btn-primary', text: t('result.up.yes', { n: levelNo(adv.up) }), onclick: () => shell.startRound(r.modeId, adv.up) }));
      } else if (!locked && adv.down != null) {
        advice.append(h('p', { text: t('result.down') }),
          h('button', { type: 'button', class: 'btn btn-primary', text: t('result.down.yes'), onclick: () => shell.startRound(r.modeId, adv.down) }));
      }
      const ext = LA.ext.resultActions({ shell, summary: sum, round: r, locked: !!locked });      // Knöpfe aus Erweiterungen (core/ext.js)
      const buttons = h('div', { class: 'result-actions' },
        still ? null : LA.symLabel(h('button', { type: 'button', class: 'btn ' + (advice.childNodes.length || ext.primary ? '' : 'btn-primary'), onclick: () => shell.startRound(r.modeId, r.level) }), t('result.again'), 'again'),
        locked ? null : LA.symLabel(h('button', { type: 'button', class: 'btn', onclick: () => shell.showHome() }), t('result.other'), 'home'),
        ...ext.buttons);
      const node = h('section', { class: 'screen result' },
        h('div', { class: 'result-card' }, h('h2', { text: t(an('sterne') ? 'result.title' : 'result.done') }), an('sterne') ? stars : null, h('p', { class: 'result-count', text: count }), advice.childNodes.length ? advice : null, buttons),
        coach.el);
      const back = ext.back || (locked && shell.fixedProfile ? null : () => shell.showHome());
      shell.setScreen('result', node, back ? { back } : {});
      if (!an('sterne')) return shell.autoSpeak() ? LA.speech.speak(shell.currentText()) : undefined;
      coach.say(text, { state: sum.stars >= 2 ? 'ok' : 'neutral', kind: 'info', speak: shell.autoSpeak() });
      if (sum.stars >= 2) LA.feedback.tone();
    },

    /* ---------- Werkzeugmodus (werkzeug=1): nur das Arbeitsmittel, ohne Aufgaben ---------- */
    showTool() {
      const box = h('div', { class: 'tool-box' });
      shell.currentText = () => shell.manifest.title;
      shell.setScreen('tool', h('section', { class: 'screen tool' }, box));
      if (shell.app.tool) shell.app.tool(box, shell.ctx({ lp: shell.lp }));
      else box.append(h('p', { class: 'prompt', text: t('tool.none') }));
    },

    /** Nach Änderungen im Lehrkraftbereich neu aufbauen. */
    refresh() {
      const s = LA.profiles.settings;
      LA.feedback.soundOn = !!s.sound;
      LA.speech.setEnabled(!!s.speech);
      if (shell.params.werkzeug) return shell.showTool();
      const cur = shell.session && LA.profiles.get(shell.session.profile.id);
      if (cur && (shell.fixedProfile || shell.screen !== 'profiles' && shell.screen !== 'guestlp')) {
        // Gast: die selbst gewählte Stufe bleibt, solange die Lehrkraft die Voreinstellung nicht geändert hat
        if (cur.guest && shell.session.guestDefault === cur.lp) cur.lp = shell.session.lp;
        shell.session = null; return shell.selectProfileQuiet(cur);
      }
      shell.showProfiles();
    },
    selectProfileQuiet(p) {
      shell.session = shell.makeSession(p);
      shell.showHome();
    }
  };

  LA.shell = shell;
})(typeof globalThis !== 'undefined' ? globalThis : this);
