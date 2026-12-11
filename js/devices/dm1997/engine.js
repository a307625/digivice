/**
 * Digital Monster 1997 Ver.1–5 (一般版磚機) — firmware formulas.
 * Phase 1 split (v219): moved verbatim from js/engine.js. Pure functions (no
 * state outside their arguments); js/engine.js aliases them, so
 * Engine.rollPerfect / rollBattleInjury / enhancement are the same functions.
 * Classic script (iOS 15 Safari), ES5, no load-time dependencies.
 */
(function (root) {
  'use strict';

  /**
   * Firmware Perfect die: winScore 0–4 / 5–8 / 9–15 → 1/8, 1/4, 1/2.
   * Inequality is ASSUMED as `die < 2/4/8` with die in 0..15
   * (2/16, 4/16, 8/16). The exact 0x0D67 comparison was not re-read.
   */
  function rollPerfect(winScore, rng) {
    var t;
    var s = winScore || 0;
    if (s <= 4) t = 2;
    else if (s <= 8) t = 4;
    else t = 8;
    var die = Math.floor((rng || Math.random)() * 16);
    return die < t;
  }

  /**
   * Battle injury: (s+1)/16 where s = base + overdose, s in 0..15.
   * Firmware hole at s === 15: the comparison never hits; no injury.
   * rng() is 0..1; we use floor(rng*16) as a 0..15 die.
   */
  function rollBattleInjury(base, overdose, rng) {
    var s = (base || 0) + (overdose || 0);
    if (s > 15) s = 15;
    if (s === 15) return false;
    var t = s + 1;
    return Math.floor((rng || Math.random)() * 16) < t;
  }

  /**
   * Boost / enhancement: ⌊max(min(overdoses,4) + strengthHearts − min(CM,4), 0) / 2⌋
   */
  function enhancement(state) {
    if (!state) return 0;
    var od = Math.min(4, state.proteinPowerUp || 0);
    var hearts = state.strength || 0;
    var cm = Math.min(4, state.calls || 0);
    return Math.floor(Math.max(od + hearts - cm, 0) / 2);
  }

  var api = {
    rollPerfect: rollPerfect,
    rollBattleInjury: rollBattleInjury,
    enhancement: enhancement
  };
  root.Dm1997Engine = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
