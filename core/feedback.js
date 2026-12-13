/* feedback.js – einheitliche Rückmeldung (L3.7): Maskottchen mit Sprechblase, grün/orange, sanfter Ton.
   Kein Rot, kein Kreuz, kein Ton bei falsch. Maskottchen-Zustände: neutral, ok (nickt), think (nochmal schauen), point (Hilfe). */
(function (g) {
  'use strict';
  const LA = g.LA = g.LA || {};

  const feedback = {
    soundOn: false,
    ctx: null,

    mascotName: lp => (lp === 'Fuchs' ? 'fuchs' : lp === 'F' ? 'eule-lila' : 'eule-grau'),
    mascot(lp, state) {
      const el = LA.h('div', { class: 'mascot', 'data-state': state || 'neutral' });
      el.innerHTML = LA.data.assets.mascots[feedback.mascotName(lp)] || '';
      return el;
    },

    /** Heller Zweiklang bei richtig (WebAudio, keine Audiodatei). */
    tone() {
      if (!feedback.soundOn) return;
      try {
        const AC = g.AudioContext || g.webkitAudioContext;
        if (!AC) return;
        const ctx = feedback.ctx = feedback.ctx || new AC();
        if (ctx.state === 'suspended') ctx.resume();
        const t0 = ctx.currentTime;
        [[659.25, 0], [880, 0.11]].forEach(([f, dt]) => {
          const o = ctx.createOscillator(), gain = ctx.createGain();
          o.type = 'sine'; o.frequency.value = f;
          gain.gain.setValueAtTime(0, t0 + dt);
          gain.gain.linearRampToValueAtTime(0.07, t0 + dt + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dt + 0.32);
          o.connect(gain).connect(ctx.destination);
          o.start(t0 + dt); o.stop(t0 + dt + 0.35);
        });
      } catch (e) { /* Ton ist nie notwendig */ }
    }
  };

  /** Maskottchen + Sprechblase. say(text, {state, kind, actions:[{label, onclick, primary, cls}], speak}) */
  class Coach {
    constructor(lp) {
      const h = LA.h;
      this.mascot = feedback.mascot(lp);
      this.textEl = h('p', { class: 'bubble-text' });
      this.actions = h('div', { class: 'bubble-actions' });
      this.speakBtn = LA.speech.button(() => this.textEl.textContent);
      this.bubble = h('div', { class: 'bubble', role: 'status', 'aria-live': 'polite' }, h('div', { class: 'bubble-row' }, this.textEl, this.speakBtn), this.actions);
      this.el = h('div', { class: 'coach' }, this.mascot, this.bubble);
      this.quiet();
    }
    state(s) { this.mascot.dataset.state = s; }
    say(text, opts) {
      opts = opts || {};
      this.state(opts.state || 'neutral');
      this.bubble.dataset.kind = opts.kind || 'info';
      this.textEl.textContent = text;
      this.actions.replaceChildren(...(opts.actions || []).map(a => LA.symLabel(LA.h('button', { type: 'button', class: 'btn ' + (a.primary ? 'btn-primary ' : '') + (a.cls || ''), onclick: a.onclick }), a.label, a.icon)));
      this.bubble.hidden = false;
      this.bubble.classList.remove('pop'); void this.bubble.offsetWidth; this.bubble.classList.add('pop');
      if (opts.speak || (opts.speak !== false && LA.shell && LA.shell.noread)) LA.speech.speak(opts.spoken || text);      // Q2: Nichtleser hören jede Rückmeldung
    }
    quiet() { this.state('neutral'); this.bubble.hidden = true; this.textEl.textContent = ''; this.actions.replaceChildren(); }
  }
  feedback.Coach = Coach;
  LA.feedback = feedback;
})(typeof globalThis !== 'undefined' ? globalThis : this);
