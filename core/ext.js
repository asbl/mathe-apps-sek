/* ext.js – Erweiterungen: Ergänzungen am Ablauf, ohne den Kern zu ändern (z. B. Meldung an einen eigenen
   Server, zusätzliche Knöpfe auf der Ergebnisseite). Eine Erweiterung ist ein Objekt mit optionalen Haken
   und meldet sich mit LA.ext.register({...}) an. Eingebaute Erweiterungen liegen in core/erweiterungen/ (je
   <name>.js, optional .css und .texts.json) und stehen in der fertigen Datei nach den Kernmodulen vor dem App-Code.

     name                          Name für Fehlermeldungen
     start(shell)                  nach dem Laden von Einstellungen und SCORM, vor dem ersten Bildschirm
     task(entry, shell)            nach jeder gewerteten Aufgabe (Protokollsatz aus engine.js)
     round(summary, shell)         nach jeder Runde (engine.Round.summary)
     resultActions(ctx)            Ergebnisseite, ctx = { shell, summary, round, locked }; Rückgabe null oder
                                   { buttons: [Knoten], primary: true|false, back: function }
                                   buttons stehen nach „Noch eine Runde“; primary nimmt diesem Knopf die Hervorhebung;
                                   back ersetzt das Ziel des Zurück-Pfeils.
     home(ctx)                     Startbildschirm, ctx = { shell, modes }; Rückgabe null oder ein Knoten (z. B. ein Knopf),
                                   der links neben „Los“ steht
     feedback(ctx)                 Rückmeldung nach einer Antwort, ctx = { shell, res } (res aus engine.submit: result,
                                   check, task); Rückgabe null oder eine Liste von Knöpfen [{ label, icon, cls, onclick }],
                                   die die Eule unter ihrer Rückmeldung zeigt (nicht bei „richtig“)

   LA.ext.hooks nennt die Haken, die dieser Host aufruft, mit ihrer Stufe (Laufzeitvertrag, siehe VERTRAEGE.md im Container).
   Neuer Haken oder neue Fähigkeit eines Hakens: Eintrag ergänzen bzw. Stufe erhöhen – im selben Commit wie der Aufruf in shell.js.

   Ohne angemeldete Erweiterung ändert sich nichts. Ein Fehler in einer Erweiterung wird protokolliert und hält
   die App nicht an. */
(function (g) {
  'use strict';
  const LA = g.LA = g.LA || {};
  const list = [];

  function each(hook, args) {
    const out = [];
    for (const e of list) {
      if (typeof e[hook] !== 'function') continue;
      try {
        const r = e[hook].apply(e, args);
        if (r != null) out.push(r);
      } catch (err) {
        if (g.console) g.console.error('Erweiterung ' + (e.name || '?') + '.' + hook + ':', err);
      }
    }
    return out;
  }

  LA.ext = {
    hooks: Object.freeze({
      start: 1,
      task: 1,
      round: 1,
      resultActions: 1,
      home: 1,
      feedback: 1
    }),
    register(e) { if (e && typeof e === 'object') list.push(e); return e; },
    get list() { return list.slice(); },
    start(shell) { each('start', [shell]); },
    task(entry, shell) { each('task', [entry, shell]); },
    round(summary, shell) { each('round', [summary, shell]); },
    home(ctx) { return each('home', [ctx]).filter(n => n && n.nodeType); },
    feedback(ctx) { return [].concat(...each('feedback', [ctx]).filter(Array.isArray)).filter(a => a && a.label && a.onclick); },
    resultActions(ctx) {
      const rs = each('resultActions', [ctx]).filter(r => typeof r === 'object');
      const back = rs.map(r => r.back).find(b => typeof b === 'function') || null;
      return { buttons: [].concat(...rs.map(r => r.buttons || [])).filter(Boolean), primary: rs.some(r => r.primary), back };
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
