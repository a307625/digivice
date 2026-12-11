/**
 * Digital Monster 1997 Ver.1–5 (一般版磚機) — rule constants.
 * Phase 1 split (v219): moved verbatim from js/engine.js. Values and comments are
 * unchanged; js/engine.js reads them from here and keeps every Engine.* name.
 * Classic script (iOS 15 Safari), ES5, no load-time dependencies.
 */
(function (root) {
  'use strict';

  var CALL_TIMEOUT = 20 * 60;      // hunger / strength call, 20 min (1997 firmware, 0x08C3)
  // NHOKO: leaving the lamp on for 60 min after sleep starts is the lights
  // care mistake. The call icon also stays up for those 60 min. This is not
  // the 20 min hunger call.
  var LIGHTS_CALL_TIMEOUT = 60 * 60;
  // v36, Eric's decision (2026-11-28): on 1997 Ver.1 the lights call is a
  // care mistake after 20 minutes, the same ROM timer as the hunger call
  // (BladeSabre real-device test, 1997 ROM 20-min call timer). v100: Ver.2-5
  // use it too (below).
  var VER1_LIGHTS_CALL_TIMEOUT = 20 * 60;
  // v100 (Eric 「改 Ver.2 到 Ver.5」): Ver.2 runs the same program as Ver.1 with
  // another monster set (disassembly: bank0 82% shared, same routine
  // addresses), and Wikimon's Ver.2-5 pages all give 20 min for the lights
  // care mistake. So the whole 1997 Ver.1-5 line uses the 20-min ROM timer.
  // NHOKO's 60 min is kept only for lines that are not 1997 bricks.
  var BRICK97_LIGHTS_CALL_TIMEOUT = VER1_LIGHTS_CALL_TIMEOUT;
  // NHOKO: once a meal is refused (満腹), hunger hearts do not drop for about 1 h.
  var HUNGER_FREEZE_SEC = 60 * 60;
  // Awake window after a sleep disturbance. Eric's decision (2026-11-28):
  // a Digimon woken during sleep stays awake 10 minutes, then sleeps again.
  // (The exact ROM duration is not published; this is the owner's rule.)
  var DISTURB_AWAKE_SEC = 10 * 60;
  var POOP_INTERVAL = 3 * 3600;    // NHOKO ~3 h; Wikimon ~2 h — unverified vs ROM, keep current
  var INJURY_DEATH = 6 * 3600;
  var STARVE_DEATH = 12 * 3600;
  var MAX_INJURIES = 20;
  var OVERFEED_LOCK = 3600;

  var DP_REFILL_SEC = 8 * 3600;     // 1997: 8 h continuous sleep (NHOKO / Wikimon / DMComm)
  var POOP_CAP = 8;                  // 1997 firmware: 8th pile injures (measured)
  var CALLS_CAP = 15;
  var WIN_SCORE_MAX = 15;

  // The egg hatches 1 minute after the clock is first set. It does not
  // hatch at all before that SET. The old 10 was egg lifespanMin, a CARE
  // placeholder, and it left the egg sitting after a full minute.
  // v36, Eric's decision (2026-11-28): the 1997 Ver.1 egg hatches 5 minutes
  // after the clock SET, as the Bandai manual says (「約5分後」, p.1 and p.6).
  // DM20 and the special lines keep the 1-minute hatch (v100: Ver.2-5 now 5).
  var VER1_HATCH_MIN = 5;
  // v100: Ver.2-5 hatch 5 minutes after the clock SET too. Ver.2 Bandai
  // manual (「約5分後」, three places) + shared Ver.1/Ver.2 program; Ver.5
  // real-device video (clock set 5:05:00, hatch 5:10:00). Ver.3/4 follow the
  // same rule (no source says otherwise except NHOKO's lone 10 min).
  var BRICK97_HATCH_MIN = VER1_HATCH_MIN;
  // Ver.1 (JP V1, DMComm "Wrapping"): energy can rise past the default by up
  // to +9; the protein that would make it default+10 resets it to the default.
  // Other bricks (DMComm "No overfill", EN V2/V3, JP V4/V5) stop at the default.
  // JP V2 also wraps per DMComm (v100: applied, same program as Ver.1).
  var ENERGY_WRAP_AT = 10;

  var api = {
    CALL_TIMEOUT: CALL_TIMEOUT,
    LIGHTS_CALL_TIMEOUT: LIGHTS_CALL_TIMEOUT,
    VER1_LIGHTS_CALL_TIMEOUT: VER1_LIGHTS_CALL_TIMEOUT,
    BRICK97_LIGHTS_CALL_TIMEOUT: BRICK97_LIGHTS_CALL_TIMEOUT,
    HUNGER_FREEZE_SEC: HUNGER_FREEZE_SEC,
    DISTURB_AWAKE_SEC: DISTURB_AWAKE_SEC,
    POOP_INTERVAL: POOP_INTERVAL,
    INJURY_DEATH: INJURY_DEATH,
    STARVE_DEATH: STARVE_DEATH,
    MAX_INJURIES: MAX_INJURIES,
    OVERFEED_LOCK: OVERFEED_LOCK,
    DP_REFILL_SEC: DP_REFILL_SEC,
    POOP_CAP: POOP_CAP,
    CALLS_CAP: CALLS_CAP,
    WIN_SCORE_MAX: WIN_SCORE_MAX,
    VER1_HATCH_MIN: VER1_HATCH_MIN,
    BRICK97_HATCH_MIN: BRICK97_HATCH_MIN,
    ENERGY_WRAP_AT: ENERGY_WRAP_AT
  };
  root.Dm1997Data = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
