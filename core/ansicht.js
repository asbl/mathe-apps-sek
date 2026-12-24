/* ansicht.js – wie viel Rahmen eine App zeigt: ?ansicht=kern | ueben | voll (ohne Angabe: voll, wie bisher).
   kern   nur Aufgabe, Eingabe und knappe Rückmeldung; Tipp und Lösungsweg auf Knopfdruck
   ueben  dazu Hilfen, Wiederholung und Fortschrittspunkte, aber ohne Figur, Lob, Ton, Sterne und Übungsauswahl
   voll   alles
   Einzelne Bausteine lassen sich zuschalten: ?ansicht=kern&mit=figur,punkte
   Nur hier steht, was zu welcher Ansicht gehört; die Oberfläche fragt LA.ansicht.an('<baustein>'). */
(function (g) {
  'use strict';
  const LA = g.LA = g.LA || {};

  const UEBEN = [
    'hilfe',           // Tipp und Lösungsweg erscheinen nach Fehlern von selbst (sonst auf Knopfdruck)
    'wiederholung',    // Aufgaben mit Hilfe kommen am Ende der Runde noch einmal
    'punkte',          // Fortschrittspunkte über der Aufgabe
    'beispiel'         // Beispiel der App im F-Profil (beispiel=1 zeigt es in jeder Ansicht)
  ];
  const VOLL = UEBEN.concat([
    'auswahl',         // Profilwahl und Rückweg zur Übungsauswahl
    'kopf',            // Titel, Profil, Ton-, Link- und Lehrkraftknopf (Vorlesen und Hilfe bleiben immer)
    'figur',           // Eule/Fuchs neben der Sprechblase
    'lob',             // Lob der App statt „Richtig.“
    'ton',             // Klang bei richtiger Antwort
    'sterne',          // Sterne und Schlusssatz am Ende der Runde
    'empfehlung'       // andere Stufe oder Material anbieten
  ]);
  const ANSICHTEN = { kern: [], ueben: UEBEN, voll: VOLL };

  function parse(search) {
    const q = new URLSearchParams(search || ''), name = (q.get('ansicht') || '').toLowerCase();
    const mit = (q.get('mit') || '').toLowerCase().split(',').map(x => x.trim()).filter(x => VOLL.includes(x));
    return { name: Object.prototype.hasOwnProperty.call(ANSICHTEN, name) ? name : 'voll', mit };
  }

  const ansicht = {
    ANSICHTEN, BAUSTEINE: VOLL, parse,
    wahl: parse(g.location ? g.location.search : ''),
    /** Gehört der Baustein zur gewählten Ansicht oder ist er zugeschaltet? */
    an(baustein) { return ANSICHTEN[ansicht.wahl.name].includes(baustein) || ansicht.wahl.mit.includes(baustein); }
  };
  LA.ansicht = ansicht;
})(typeof globalThis !== 'undefined' ? globalThis : this);
