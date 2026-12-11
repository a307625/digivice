/**
 * Digital Monster 1997 Ver.1–5 (一般版磚機) — firmware battle maths.
 * Phase 1 split (v219): moved verbatim from js/battle.js, which keeps the
 * same Battle.* names (resolveBattle, start1997CpuBattle, build1997CpuHits,
 * selfWinChance, initiatorWinsOutOf16, TABLE, UPSET, STAGE_VAL) and
 * forwards here. resolveBattle uses js/battle.js's EvolutionData and
 * mulberry RNG through create(host), so a seed gives the same fight and the
 * code-exchange PvP (still in js/battle.js) is unchanged.
 * Classic script (iOS 15 Safari), ES5. Loaded before js/battle.js.
 */
(function (root) {
  'use strict';

  var STAGE_VAL = { rookie: 1, champion: 2, ultimate: 3, mega: 4, super: 5 };

  // Official initiator wins / 16. Rows = initiator A–L, columns = opponent.
  // Source: rules-audit appendix B = Humulos battle chart = firmware 0x0D7A.
  var TABLE = {
    A: { A: 8, B: 8, C: 2, D: 3, E: 2, F: 3, G: 2, H: 3, I: 2, J: 1, K: 1, L: 1 },
    B: { A: 8, B: 8, C: 2, D: 3, E: 2, F: 3, G: 2, H: 3, I: 2, J: 1, K: 1, L: 1 },
    C: { A: 14, B: 13, C: 9, D: 9, E: 9, F: 9, G: 9, H: 9, I: 9, J: 2, K: 3, L: 2 },
    D: { A: 14, B: 13, C: 9, D: 9, E: 9, F: 9, G: 9, H: 9, I: 9, J: 2, K: 3, L: 2 },
    E: { A: 14, B: 13, C: 9, D: 9, E: 9, F: 9, G: 9, H: 9, I: 9, J: 2, K: 3, L: 2 },
    F: { A: 14, B: 13, C: 9, D: 9, E: 9, F: 9, G: 9, H: 9, I: 9, J: 2, K: 3, L: 2 },
    G: { A: 14, B: 13, C: 9, D: 9, E: 9, F: 9, G: 9, H: 9, I: 9, J: 2, K: 3, L: 2 },
    H: { A: 14, B: 13, C: 9, D: 9, E: 9, F: 9, G: 9, H: 9, I: 9, J: 2, K: 3, L: 2 },
    I: { A: 9, B: 9, C: 3, D: 5, E: 3, F: 5, G: 3, H: 5, I: 3, J: 1, K: 1, L: 1 },
    J: { A: 15, B: 15, C: 14, D: 11, E: 14, F: 11, G: 14, H: 11, I: 14, J: 5, K: 5, L: 5 },
    K: { A: 15, B: 15, C: 14, D: 11, E: 14, F: 11, G: 14, H: 11, I: 14, J: 5, K: 5, L: 5 },
    L: { A: 15, B: 15, C: 14, D: 11, E: 14, F: 11, G: 14, H: 11, I: 14, J: 5, K: 5, L: 5 }
  };

  // No-slot fallback only: win chance of the LOWER stage by stage gap (1, 2, 3+).
  // Not a 1997 firmware value. Slotted fights never read this.
  var UPSET = [0.5, 0.08, 0.02, 0.005];

  function stageGap(self, foe) {
    if (!self || !foe) return 0;
    return (STAGE_VAL[self.stage] || 1) - (STAGE_VAL[foe.stage] || 1);
  }

  function slotOf(m) {
    return m && m.slot ? m.slot : null;
  }

  function tableCell(initSlot, foeSlot) {
    if (!initSlot || !foeSlot || !TABLE[initSlot]) return null;
    var v = TABLE[initSlot][foeSlot];
    return v == null ? null : v;
  }

  /**
   * Official initiator wins out of 16, after boost, clamped 1–16.
   * Returns null if the pairing has no table cell.
   */
  function initiatorWinsOutOf16(initSlot, foeSlot, boostDiff) {
    var cell = tableCell(initSlot, foeSlot);
    if (cell == null) return null;
    var w = cell + (boostDiff || 0);
    if (w < 1) w = 1;
    if (w > 16) w = 16;
    return w;
  }

  function boostOf(extra) {
    if (!extra) return 0;
    if (extra.enhancement != null) return extra.enhancement;
    return 0;
  }

  /**
   * Player (self) win probability.
   * selfExtra.initiator === false means the opponent initiates (default: self initiates).
   */
  function selfWinChance(self, foe, selfExtra, foeExtra) {
    var selfInit = !(selfExtra && selfExtra.initiator === false);
    var sb = boostOf(selfExtra);
    var fb = boostOf(foeExtra);
    var ss = slotOf(self);
    var fs = slotOf(foe);
    if (ss && fs) {
      if (selfInit) {
        var w = initiatorWinsOutOf16(ss, fs, sb - fb);
        if (w != null) return w / 16;
      } else {
        var w2 = initiatorWinsOutOf16(fs, ss, fb - sb);
        if (w2 != null) return 1 - w2 / 16;
      }
    }
    // No 1997 slot on one or both sides. Not a firmware value.
    var gap = stageGap(self, foe);
    if (gap === 0) return 0.5;
    var underMax = UPSET[Math.min(Math.abs(gap), 3)];
    return gap > 0 ? 1 - underMax : underMax;
  }

  function create(host) {
    var data = host.data;
    var mulberry = host.mulberry;

    /**
     * Deterministic resolution from seed. Returns 'win' | 'loss' (no ties).
     */
    function resolveBattle(selfId, foeId, seed, selfExtra, foeExtra) {
      var self = data.MONSTERS[selfId];
      var foe = data.MONSTERS[foeId];
      var rng = mulberry(seed);
      var chance = selfWinChance(self, foe, selfExtra, foeExtra);
      return rng() < chance ? 'win' : 'loss';
    }

    /* Firmware 0x0D7A: initiator wins when the battle RNG beats (16−t)/16.
       Build per-round hit flashes for the 26.5 s LCD (does not change outcome). */
    function build1997CpuHits(result, seed) {
      var rng = mulberry((seed ^ 0x97a5d) >>> 0);
      var win = result === 'win';
      var hits = [];
      var n;
      for (n = 0; n < 4; n++) {
        if (n < 3) hits.push(rng() < 0.45);
        else hits.push(win ? rng() < 0.35 : false);
      }
      return hits;
    }

    function start1997CpuBattle(selfId, foeId, selfExtra, foeExtra, seed) {
      seed = (seed >>> 0) || 0;
      var result = resolveBattle(selfId, foeId, seed, selfExtra, foeExtra);
      return {
        seed: seed,
        result: result,
        foe: foeId,
        hits: build1997CpuHits(result, seed)
      };
    }

    return {
      resolveBattle: resolveBattle,
      build1997CpuHits: build1997CpuHits,
      start1997CpuBattle: start1997CpuBattle
    };
  }

  var api = {
    STAGE_VAL: STAGE_VAL,
    TABLE: TABLE,
    UPSET: UPSET,
    stageGap: stageGap,
    slotOf: slotOf,
    tableCell: tableCell,
    initiatorWinsOutOf16: initiatorWinsOutOf16,
    boostOf: boostOf,
    selfWinChance: selfWinChance,
    create: create
  };
  root.Dm1997Battle = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
