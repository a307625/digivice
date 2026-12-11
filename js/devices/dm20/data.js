/**
 * Digital Monster Ver.20th (DM20 brick) — rule constants.
 * Phase 1 split (v218): moved verbatim from js/engine.js. Values and
 * comments are unchanged; js/engine.js reads them from here.
 * Classic script (iOS 15 Safari), ES5, no load-time dependencies.
 */
(function (root) {
  'use strict';

  // DM20 (Ver.20th) rules for the 20th-exclusive eggs (Dracomon, Huckmon, ...):
  // Humulos DM20 manual / NHOKO Ver.20th / Bandai English manual.
  var DM20_CALL_TIMEOUT = 10 * 60;   // call light goes out after 10 min → 1 mistake (Humulos, NHOKO, Wikimon)
  var DM20_WAKE_SEC = 15 * 60;       // Bandai manual: LIGHTS wake = stay up an extra 15 minutes
  var DM20_WAKE_HOUR = 7;            // Humulos: "All Digimon will wake up at 7:00 AM"
  var DM20_DEATH_CM_FORM = 20;       // Humulos: 20 care mistakes in one form
  var DM20_OLD_AGE_AWAKE = 48 * 3600;// Humulos: 5 mistakes upon/after 48 h awake in the current stage
  var DM20_OLD_AGE_CM = 5;
  // Humulos DM20 "Evolution" table, minutes, counted only while awake.
  var DM20_STAGE_MIN = { baby1: 10, baby2: 6 * 60, rookie: 24 * 60, champion: 36 * 60, ultimate: 48 * 60 };
  // Humulos DM20 evolution guide sleep times (Dracomon line). Others keep species data.
  var DM20_SLEEP_START = {
    dracomon: 21, coredramon_blue: 23, coredramon_green: 23,
    wingdramon: 23, groundramon: 23, slayerdramon: 23, breakdramon: 0
  };
  var DM20_DP_REFILL_SEC = 3 * 3600; // DM20: 3 h sleep / nap recovers stamina (Humulos, Wikimon)
  // Humulos + namu: one cap per stage, not the 1997 per-species table.
  // Child 14, then +14 each evolution, 70 at Super Ultimate.
  var DM20_DP_BY_STAGE = {
    egg: 0, baby1: 0, baby2: 0,
    rookie: 14, champion: 28, ultimate: 42, mega: 56, super: 70
  };
  var DM20_NAP_SEC = 3 * 3600;       // Humulos DM20: nap lasts 3 hours
  var DM20_POOP_CAP = 4;             // DM20: injury at 4 piles, then no more poop (Humulos / community)

  /* Single-training wall cut-offs (see Dm20Engine.dm20TrainTier). */
  var DM20_TRAIN_CUTS = { half: 4, wreck: 9, destroy: 13, source: 'destroy=Humulos; half/wreck=PLACEHOLDER' };

  /* Tag-training shield patterns (see Dm20Engine.dm20TagPattern). */
  var DM20_TAG_PATTERNS = ['ABABB', 'BBAAB', 'BAABB', 'ABBAA', 'BABAB', 'ABABA'];

  var api = {
    DM20_CALL_TIMEOUT: DM20_CALL_TIMEOUT,
    DM20_WAKE_SEC: DM20_WAKE_SEC,
    DM20_WAKE_HOUR: DM20_WAKE_HOUR,
    DM20_DEATH_CM_FORM: DM20_DEATH_CM_FORM,
    DM20_OLD_AGE_AWAKE: DM20_OLD_AGE_AWAKE,
    DM20_OLD_AGE_CM: DM20_OLD_AGE_CM,
    DM20_STAGE_MIN: DM20_STAGE_MIN,
    DM20_SLEEP_START: DM20_SLEEP_START,
    DM20_DP_REFILL_SEC: DM20_DP_REFILL_SEC,
    DM20_DP_BY_STAGE: DM20_DP_BY_STAGE,
    DM20_NAP_SEC: DM20_NAP_SEC,
    DM20_POOP_CAP: DM20_POOP_CAP,
    DM20_TRAIN_CUTS: DM20_TRAIN_CUTS,
    DM20_TAG_PATTERNS: DM20_TAG_PATTERNS
  };
  root.Dm20Data = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
