/**
 * Digital Monster Ver.20th (DM20 brick) — engine rules.
 * Phase 1 split (v218): these functions were moved verbatim from
 * js/engine.js. js/engine.js keeps the same exported names and forwards
 * to Dm20Engine.create(host); the 1997 engine helpers they use (mon,
 * markCount, STAGE_TRAIN_BATTLE, clearStrengthCall, setLights,
 * isSleepHours) come in through that host, so behaviour is identical.
 * The DM20 branches inside the shared simStep / evolution / death code
 * stay in js/engine.js for Phase 1 (see README in this folder).
 * Classic script (iOS 15 Safari), ES5.
 */
(function (root) {
  'use strict';

  function dm20Data() {
    if (root.Dm20Data) return root.Dm20Data;
    if (typeof module !== 'undefined' && module.exports && typeof require === 'function') return require('./data.js');
    return null;
  }

  function create(host) {
    var D20 = dm20Data();
    var mon = host.mon;
    var markCount = host.markCount;
    var STAGE_TRAIN_BATTLE = host.stageTrainBattle();
    // v226: the real DM20 trains from Baby I (Humulos, Bandai 841850 manual);
    // only the egg cannot. Battle keeps STAGE_TRAIN_BATTLE (Child and up).
    function dm20CanTrainStage(stage) {
      return !!(STAGE_TRAIN_BATTLE[stage] || stage === 'baby1' || stage === 'baby2');
    }
    var clearStrengthCall = host.clearStrengthCall;
    var setLights = host.setLights;
    var isSleepHours = host.isSleepHours;
    var DM20_WAKE_SEC = D20.DM20_WAKE_SEC;
    var DM20_NAP_SEC = D20.DM20_NAP_SEC;

    /**
     * DM20 Adult → Perfect. NHOKO cites the Bandai Ver.20th post; Humulos
     * states the same endpoints (chance from 6/15, certain at 12/15).
     * Only this stage's battles count, and only the latest 15.
     *   0–5 wins  (under 39%) → 0
     *   6–10 wins (40–69%)    → 1/4
     *   11 wins   (70–79%)    → 1/2
     *   12–15 wins (80%+)     → certain
     * 1997 keeps rollPerfect. This table is not that die.
     */
    function dm20PerfectChance(results) {
      var a = results || [];
      if (a.length < 15) return 0;
      var wins = markCount(a.slice(a.length - 15), 'W');
      if (wins >= 12) return 1;
      if (wins >= 11) return 0.5;
      if (wins >= 6) return 0.25;
      return 0;
    }

    /* DM20 single training (Bandai manual + NHOKO Ver.20th table + Humulos):
       after "!" mash A within the time limit to break the wall.
         untouched  → fail,  weight −1, strength  0, no effort
         half-broken→ fail,  weight −1, strength  0, effort +1 training
         wrecked    → success, weight −2, strength +1, effort +1
         destroyed  → success, weight −4, strength +2, effort +1
       Humulos: every training loses 1–4 g depending on performance, so the
       untouched wall loses the floor (1 g) rather than 0. 13 presses =
       destroyed and is the 4 g end of that range. The 4 / 9 press cut-offs
       for the two middle states are unpublished → PLACEHOLDER. Effort:
       NHOKO and Humulos say failures count too; the Bandai manual says some
       wall must be destroyed, so an untouched wall still gives no effort. */
    var DM20_TRAIN_CUTS = D20.DM20_TRAIN_CUTS;
    function dm20TrainTier(presses) {
      var n = presses || 0;
      if (n >= DM20_TRAIN_CUTS.destroy) return 3;
      if (n >= DM20_TRAIN_CUTS.wreck) return 2;
      if (n >= DM20_TRAIN_CUTS.half) return 1;
      return 0;
    }
    function finishDm20Training(state, presses) {
      if (!state || state.dead) return { ok: false };
      if (state.injured) return { ok: false, reason: 'injured' };
      var m = mon(state);
      if (!m || !dm20CanTrainStage(m.stage)) return { ok: false, reason: 'too-young' };
      var tier = dm20TrainTier(presses);
      var minW = m.weight || 5;
      var loss = [1, 1, 2, 4][tier];
      var gain = [0, 0, 1, 2][tier];
      state.weight = Math.max(minW, (state.weight || minW) - loss);
      // v222 Phase 2A (Eric Q1, Humulos / NHOKO): every completed training
      // counts toward effort, won or lost (4 trainings = 1 heart). A
      // training cancelled with C never reaches here, so it does not count.
      state.train = (state.train || 0) + 1;
      if (tier >= 2) state.stageTrainOk = (state.stageTrainOk || 0) + 1;
      if (gain) state.strength = Math.min(4, (state.strength || 0) + gain);
      state._trainSessionCounted = false;
      clearStrengthCall(state);
      return { ok: true, tier: tier, success: tier >= 2, train: state.train, strength: state.strength, weight: state.weight };
    }

    /* DM20 tag training (Humulos). Two Digimon, five shots. A is the top
       button (high), B is the middle button (low). 3 of 5 past the shield
       succeeds. The six patterns repeat. */
    var DM20_TAG_PATTERNS = D20.DM20_TAG_PATTERNS;
    function dm20TagPattern(round) {
      var n = DM20_TAG_PATTERNS.length;
      var i = ((round || 0) % n + n) % n;
      return DM20_TAG_PATTERNS[i];
    }
    function finishDm20TagTraining(state, hits) {
      if (!state || state.dead) return { ok: false };
      if (state.injured) return { ok: false, reason: 'injured' };
      var m = mon(state);
      if (!m || !dm20CanTrainStage(m.stage)) return { ok: false, reason: 'too-young' };
      var pattern = dm20TagPattern(state.dm20TagRound || 0);
      state.dm20TagRound = ((state.dm20TagRound || 0) + 1) % DM20_TAG_PATTERNS.length;
      var nHits = hits || 0;
      var success = nHits >= 3;
      var minW = m.weight || 5;
      // NHOKO Ver.20th tag table: every finished round loses 2 g.
      // 0–2 hits fail, 3–4 succeed with +1 strength, 5 hits succeed with +2.
      var gain = nHits >= 5 ? 2 : (success ? 1 : 0);
      state.weight = Math.max(minW, (state.weight || minW) - 2);
      state.train = (state.train || 0) + 1;
      if (success) state.stageTrainOk = (state.stageTrainOk || 0) + 1;
      if (gain) state.strength = Math.min(4, (state.strength || 0) + gain);
      state.dm20TagActive = false;
      state._trainSessionCounted = false;
      clearStrengthCall(state);
      return {
        ok: true, success: success, hits: nHits, pattern: pattern,
        train: state.train, strength: state.strength, weight: state.weight
      };
    }

    /**
     * DM20 Sleep (light-bulb) menu.
     * Official LCD options are On and Off (Humulos DM20 manual: "you are
     * given an option for On and Off"; Bandai English manual describes the
     * icon as "LIGHTS (wake up/put to sleep)"). Effects (Humulos):
     *   Not tired and not sleeping: On = no sleep change; Off = 3-hour nap
     *     (continues into normal bedtime if it overlaps).
     *   Tired: On = wake; Off = put to sleep.
     *   Sleeping: On = wake; Off = nothing (sleep state).
     * Waking is not a care mistake and not a sleep disturbance (do not
     * call disturbSleep). On ALWAYS turns the lamp on — including when the
     * pet is already awake (Humulos "On — Nothing!" is about sleep state,
     * not leaving the LCD dark). The user can always turn lights back on.
     * sel 0 = On, sel 1 = Off.
     */
    function confirmDm20Light(state, sel) {
      if (!state || state.dead) return { ok: false };
      var wantOn = (sel === 0);
      if (wantOn) {
        setLights(state, true);
        var woken = false;
        if (state.sleeping) {
          state.sleeping = false;
          state.napUntil = 0;
          // Keep a short awake window so tick() does not immediately re-sleep
          // at night. DISTURB_AWAKE_SEC is an unverified placeholder.
          state.awakeUntil = (state.gameTime || 0) + DM20_WAKE_SEC;
          woken = true;
        }
        return { ok: true, lights: true, woken: woken };
      }
      // Off
      if (state.sleeping) {
        if (state.lights) {
          // Bedtime auto-sleep with lights still on (calling to be tucked in):
          // turn the lamp off, resolve the lights-out call, and put on the blanket.
          setLights(state, false);
          state.napUntil = 0;
          return { ok: true, lights: false, sleeping: true, nap: false };
        }
        // Official: Off does nothing to sleep while already tucked in (sleeping && !lights).
        return { ok: true, lights: state.lights, noop: true };
      }
      setLights(state, false);
      state.sleeping = true;
      if (isSleepHours(state)) {
        // Tired (bedtime, not yet asleep in official terms): put to bed.
        state.napUntil = 0;
        return { ok: true, lights: false, sleeping: true, nap: false };
      }
      // Awake, not bedtime: 3-hour nap. If it later overlaps bedtime, tick
      // keeps them asleep (Humulos).
      state.napUntil = (state.gameTime || 0) + DM20_NAP_SEC;
      return { ok: true, lights: false, sleeping: true, nap: true };
    }

    return {
      dm20PerfectChance: dm20PerfectChance,
      dm20TrainTier: dm20TrainTier,
      finishDm20Training: finishDm20Training,
      dm20TagPattern: dm20TagPattern,
      finishDm20TagTraining: finishDm20TagTraining,
      confirmDm20Light: confirmDm20Light
    };
  }

  var api = { create: create };
  root.Dm20Engine = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
