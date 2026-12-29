/**
 * Digital Monster care / time / evolution engine.
 * 1997 Ver.1–5 firmware for care, timers, battles, and Perfect.
 * DM20 rules only for Mega, Jogress, and 20th-exclusive eggs.
 *
 * Battles, wins, losses, win score and the Perfect-qualified bit CARRY
 * from Child→Adult. Other stage counters reset on evolution.
 *
 * Sleep wake (UI worker): disturbSleep / awakeUntil / DISTURB_AWAKE_SEC
 * and sleepCalledTonight / toggleLights behaviour are kept. The 10-minute
 * DISTURB_AWAKE_SEC is Eric's rule (2026-11-28): woken, stay awake 10 min,
 * then sleep again.
 */
(function (root) {
  'use strict';
  var data = root.EvolutionData;
  var evo = root.Evolution;

  // v218/v219 Phase 1 split: device-specific code lives in js/devices/<line>/.
  // Browser: the classic <script> already set root[name]. Node tests: require it.
  function deviceModule(name, rel) {
    if (root[name]) return root[name];
    if (typeof module !== 'undefined' && module.exports && typeof require === 'function') {
      try { return require(rel); } catch (e) { return null; }
    }
    return null;
  }
  // 1997 Ver.1–5 constants and firmware formulas: js/devices/dm1997/ (moved v219).
  var D97 = deviceModule('Dm1997Data', './devices/dm1997/data.js') || {};
  var E97 = deviceModule('Dm1997Engine', './devices/dm1997/engine.js') || {};
  var CALL_TIMEOUT = D97.CALL_TIMEOUT;
  var LIGHTS_CALL_TIMEOUT = D97.LIGHTS_CALL_TIMEOUT;
  var VER1_LIGHTS_CALL_TIMEOUT = D97.VER1_LIGHTS_CALL_TIMEOUT;
  var BRICK97_LIGHTS_CALL_TIMEOUT = D97.BRICK97_LIGHTS_CALL_TIMEOUT;
  var HUNGER_FREEZE_SEC = D97.HUNGER_FREEZE_SEC;
  var DISTURB_AWAKE_SEC = D97.DISTURB_AWAKE_SEC;
  var POOP_INTERVAL = D97.POOP_INTERVAL;
  var INJURY_DEATH = D97.INJURY_DEATH;
  var STARVE_DEATH = D97.STARVE_DEATH;
  var MAX_INJURIES = D97.MAX_INJURIES;
  var OVERFEED_LOCK = D97.OVERFEED_LOCK;
  // v32: no catch-up cap. The whole closed period is simulated on a fixed
  // 60-second game-time grid (SIM_GRID), so a long close gives exactly the
  // same result as leaving the app open (same calls, mistakes, poop, sleep,
  // evolution and death times). 3 days = 4320 cheap steps.
  var SIM_GRID = 60;
  // DM20 (Ver.20th) constants: js/devices/dm20/data.js (moved v218).
  var D20 = deviceModule('Dm20Data', './devices/dm20/data.js') || {};
  // Dm20Engine holds the moved DM20 functions; it gets the 1997 engine
  // helpers it needs through this host (created on first use).
  var dm20CoreInst = null;
  function dm20Core() {
    if (!dm20CoreInst) {
      var M = deviceModule('Dm20Engine', './devices/dm20/engine.js');
      dm20CoreInst = M.create({
        mon: mon,
        markCount: markCount,
        stageTrainBattle: function () { return STAGE_TRAIN_BATTLE; },
        clearStrengthCall: clearStrengthCall,
        setLights: setLights,
        isSleepHours: isSleepHours
      });
    }
    return dm20CoreInst;
  }
  var DM20_CALL_TIMEOUT = D20.DM20_CALL_TIMEOUT;
  var DM20_WAKE_SEC = D20.DM20_WAKE_SEC;
  var DM20_WAKE_HOUR = D20.DM20_WAKE_HOUR;
  var DM20_DEATH_CM_FORM = D20.DM20_DEATH_CM_FORM;
  var DM20_OLD_AGE_AWAKE = D20.DM20_OLD_AGE_AWAKE;
  var DM20_OLD_AGE_CM = D20.DM20_OLD_AGE_CM;
  var DM20_STAGE_MIN = D20.DM20_STAGE_MIN;
  var DM20_SLEEP_START = D20.DM20_SLEEP_START;
  var DM20_DP_REFILL_SEC = D20.DM20_DP_REFILL_SEC;
  var DM20_DP_BY_STAGE = D20.DM20_DP_BY_STAGE;
  var DM20_NAP_SEC = D20.DM20_NAP_SEC;
  var DM20_POOP_CAP = D20.DM20_POOP_CAP;
  var DM20_DP_PER_HOUR = D20.DM20_DP_PER_HOUR || 10;
  function dm20PoopIntervalMs(stage, randFn) { return D20.dm20PoopIntervalMs(stage, randFn); }
  /* Deterministic per-pile jitter: the same grid time and save always draw
     the same number, so one long catch-up equals many short ticks. */
  function dm20PoopRand(state) {
    var x = (Math.floor(state.lastPoopAt || 0) ^ ((state.dm20PoopSeed || 0) * 2654435761)) >>> 0;
    x = (x + 0x6D2B79F5) >>> 0;
    var t = Math.imul(x ^ (x >>> 15), x | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function dm20NextPoopSec(state, stage) {
    return dm20PoopIntervalMs(stage, function () { return dm20PoopRand(state); }) / 1000;
  }
  var DP_REFILL_SEC = D97.DP_REFILL_SEC;
  var POOP_CAP = D97.POOP_CAP;
  var CALLS_CAP = D97.CALLS_CAP;
  var WIN_SCORE_MAX = D97.WIN_SCORE_MAX;

  function now() { return Date.now(); }

  var SPECIAL_EGG_IDS = {
    zuba: "egg_zuba", hack: "egg_hack",
    dra_blue: "egg_dra_blue", dra_green: "egg_dra_green",
    doru: "egg_doru",
    anime_agumon: "egg_anime_agumon", anime_gabumon: "egg_anime_gabumon",
    corona: "egg_corona", luna: "egg_luna", meicoo: "egg_meicoo"
  };

  function defaultState(eggVersion, specialEgg) {
    var eggId, monId, eggKind, version;
    if (specialEgg) {
      eggId = SPECIAL_EGG_IDS[specialEgg] || ("egg_" + specialEgg);
      monId = eggId;
      eggKind = specialEgg;
      version = specialEgg;
    } else {
      eggId = "egg_v" + (eggVersion || 1);
      monId = eggId;
      eggKind = "ver" + (eggVersion || 1);
      version = eggVersion || 1;
    }
    var state = {
      mon: monId,
      version: version,
      eggKind: eggKind,
      bornAt: now(),
      stageEnteredAt: now(),
      stageEnteredGame: 0,
      gameTime: 0,
      lastReal: now(),
      tagWins: 0,
      // Device reset default AM 12:00 (not the phone's clock); the player
      // sets the time with SET and it then runs at real speed.
      clockOffset: 0,
      speed: 1,
      speedMigrated: true,
      clockInitialized: false,
      clockSet: { on: false, h24: 0, min: 0 },
      hunger: 4,
      hungerCap: 4,
      strength: 4,
      dp: 0,
      dpMax: 0,
      weight: (data.MONSTERS[monId] && data.MONSTERS[monId].weight) || 5,
      calls: 0,
      train: 0,
      stageTrainOk: 0,
      stageWins: 0,
      stageLosses: 0,
      overfeed: 0,
      sleepDist: 0,
      injuries: 0,
      battles: 0,
      wins: 0,
      losses: 0,
      lifeBattles: 0,
      lifeWins: 0,
      lifeLosses: 0,
      poop: 0,
      stageResults: [],
      lights: true,
      sleeping: false,
      injured: false,
      dead: false,
      callHungerAt: null,
      callStrengthAt: null,
      callLightsAt: null,
      injuredAt: null,
      emptySince: null,
      lastPoopAt: 0,
      lastHungerTick: 0,
      lastStrTick: 0,
      overfeedLockUntil: 0,
      hungerFreezeUntil: 0,
      dm20TagRound: 0,
      album: monId ? [monId] : [],
      events: [],
      sleepStart: 21,
      sleepEnd: 8,
      awakeUntil: 0,
      sleepCalledTonight: false,
      // New official-rule fields
      winScore: 0,
      perfectQualified: false,
      perfectRolledThisStage: false,
      megaChecked: false,
      overdose: 0,
      proteinRemainder: 0,
      proteinPowerUp: 0,
      boostCareDown: 0,
      satietyFilled: 4,
      sleptContinuously: 0,
      lifespanElapsed: false,
      oldAgeMistakes: 0,
      evoDueAt: null,
      callAt: null,
      callResolved: false,
      lightsCallResolved: false,
      healProgress: 0,
      emptyCallSince: null,
      awakeInStage: 0,
      cpuPlayerInitiates: true,
      steps: (root.Steps && root.Steps.empty) ? root.Steps.empty() : {
        days: {}, lastHealthSyncAt: 0, lastHealthSyncDate: '', lastHealthSyncTotal: 0,
        lifetime: 0, dayEffectsDate: '', dayEffort: 0, dayStrength: 0, dayWeightLoss: 0
      }
    };
    applySpeciesCare(state, { setWeight: true });
    rollEvoDueAt(state);
    return state;
  }

  function mon(state) { return data.MONSTERS[state.mon]; }

  function runningClockSeconds(state) {
    return ((state.clockOffset + state.gameTime) % 86400 + 86400) % 86400;
  }
  function isClockSet(state) {
    return !!(state && state.clockSet && state.clockSet.on);
  }
  // While SET is open, time of day is frozen at the edited hour:minute
  // (FileIsland / Wikimon Pause). Age and evolution keep using gameTime.
  function clockSeconds(state) {
    if (isClockSet(state)) {
      var h = state.clockSet.h24 || 0;
      var min = state.clockSet.min || 0;
      return ((h * 3600 + min * 60) % 86400 + 86400) % 86400;
    }
    return runningClockSeconds(state);
  }
  function clockHour(state) {
    return Math.floor(clockSeconds(state) / 3600);
  }
  function isSleepHoursAt(state, sec) {
    var start = state.sleepStart != null ? state.sleepStart : 21;
    var end = state.sleepEnd != null ? state.sleepEnd : 8;
    var h = Math.floor((((sec % 86400) + 86400) % 86400) / 3600);
    if (start > end) return h >= start || h < end;
    return h >= start && h < end;
  }
  function isSleepHours(state) {
    return isSleepHoursAt(state, clockSeconds(state));
  }
  function clockStageMaySleep(state) {
    var m = mon(state);
    return !!(m && m.stage !== 'baby1' && m.stage !== 'egg' && !state.dead);
  }
  // 1997 egg hatch minutes: js/devices/dm1997/data.js (moved v219).
  var VER1_HATCH_MIN = D97.VER1_HATCH_MIN;
  function isVer1Brick(state) {
    if (!state || isDm20(state)) return false;
    var m = data.MONSTERS[state.mon];
    var v = m && m.version != null ? m.version : state.version;
    return Number(v) === 1;
  }
  // v100: the 1997 一般版 Ver.1-Ver.5 (not DM20 or the special lines).
  function is1997Brick(state) {
    if (!state || isDm20(state)) return false;
    var m = data.MONSTERS[state.mon];
    var v = Number(m && m.version != null ? m.version : NaN);
    if (!(v >= 1 && v <= 5)) v = Number(state.version);
    return v >= 1 && v <= 5;
  }
  var BRICK97_HATCH_MIN = D97.BRICK97_HATCH_MIN;
  function eggHatchMinutes(state) {
    return is1997Brick(state) ? BRICK97_HATCH_MIN : 1;
  }
  function beginClockSet(state) {
    if (!state) return { ok: false };
    var sec = runningClockSeconds(state);
    state.clockSet = {
      on: true,
      h24: Math.floor(sec / 3600),
      min: Math.floor((sec % 3600) / 60)
    };
    return { ok: true, h24: state.clockSet.h24, min: state.clockSet.min };
  }
  function adjustClockSet(state, part, dir) {
    if (!isClockSet(state)) return { ok: false };
    dir = dir == null ? 1 : dir;
    if (part === 'h' || part === 'hour') {
      state.clockSet.h24 = (state.clockSet.h24 + dir + 24) % 24;
    } else {
      state.clockSet.min = (state.clockSet.min + dir + 60) % 60;
    }
    var h24 = state.clockSet.h24;
    return { ok: true, h24: h24, min: state.clockSet.min, isAM: h24 < 12 };
  }
  // Jump to daytime: same effect as turning the lights on — wakes, no
  // sleep disturbance (Wikimon Ver.1). Jump into night / set-and-restore:
  // puts a woken pet back to sleep (NHOKO). Does not fake DP, hunger,
  // poop, evolution, or age (those are gameTime).
  function applyClockJump(state, oldSec, newSec) {
    var result = { woke: false, slept: false, sleepDist: state.sleepDist || 0 };
    if (!clockStageMaySleep(state)) return result;
    var nowNight = isSleepHoursAt(state, newSec);
    if (nowNight && !state.sleeping) {
      state.sleeping = true;
      state.awakeUntil = 0;
      state.napUntil = 0;
      result.slept = true;
      if (state.lights && !state.sleepCalledTonight) {
        state.lightsCallResolved = false;
        markCall(state, 'lights');
      }
      state.sleepCalledTonight = true;
    }
    if (!nowNight && state.sleeping) {
      state.sleeping = false;
      state.napUntil = 0;
      state.callLightsAt = null;
      state.lightsCallResolved = false;
      state.sleepCalledTonight = false;
      // "Same effects as turning the lights on" (Wikimon). No sleepDist.
      // Do not refill DP: sleptContinuously is accumulated in gameTime.
      setLights(state, true);
      result.woke = true;
    }
    result.sleepDist = state.sleepDist || 0;
    return result;
  }
  function confirmClockSet(state) {
    if (!isClockSet(state)) return { ok: false };
    var oldSec = runningClockSeconds(state);
    var newSec = ((state.clockSet.h24 * 3600 + state.clockSet.min * 60) % 86400 + 86400) % 86400;
    var first = !state.clockInitialized;
    state.clockOffset = ((newSec - state.gameTime) % 86400 + 86400) % 86400;
    state.clockSet = { on: false, h24: 0, min: 0 };
    state.clockInitialized = true;
    var hatchStarted = false;
    if (first) {
      var egg = mon(state);
      if (egg && egg.stage === 'egg') {
        state.stageEnteredGame = state.gameTime;
        state.evoDueAt = eggHatchMinutes(state);
        hatchStarted = true;
      }
    }
    var jump = applyClockJump(state, oldSec, newSec);
    return {
      ok: true,
      first: first,
      hatchStarted: hatchStarted,
      oldSec: oldSec,
      newSec: newSec,
      jump: jump
    };
  }
  function ageDays(state) {
    return Math.floor(state.gameTime / 86400);
  }
  function timeInStage(state) {
    return Math.max(0, state.gameTime - (state.stageEnteredGame || 0));
  }
  function winRate(battles, wins) {
    return battles > 0 ? wins / battles : 0;
  }

  function isDm20(state) {
    if (!state) return false;
    // v222 Phase 2A: any egg raised on a DM20 device (Ver.1-5 eggs included)
    // runs the DM20 rules. 1997 saves carry none of these, so stay 1997.
    if (state.deviceFamily === 'dm20' || state.family === 'dm20') return true;
    if (state.deviceId && String(state.deviceId).indexOf('dm20-') === 0) return true;
    if (!data.SPECIAL_EGGS) return false;
    if (state.eggKind && data.SPECIAL_EGGS[state.eggKind]) return true;
    // A special-line pet keeps the brick ladder even if the save lost eggKind.
    var m = mon(state);
    return !!(m && m.egg && data.SPECIAL_EGGS[m.egg]);
  }

  function cycleSec(state) {
    var m = mon(state);
    if (!m) return 3600;
    // With the Will, 20th-brick playtest (BladeSabre): Baby I ~3 min,
    // Baby II ~30 min. Later stages are "60–90 depending on kind", and
    // poop-type / Jogress / "faster when old" have no roster or formula,
    // so those keep the species cycle.
    if (isDm20(state) && m.stage === 'baby1') return 3 * 60;
    if (isDm20(state) && m.stage === 'baby2') return 30 * 60;
    if (m.cycleMin != null) return m.cycleMin * 60;
    if (m.stage === 'egg') return 600;
    if (m.stage === 'baby1') return 3 * 60;
    return 57 * 60; // placeholder fallback, labelled on the monster when used
  }

  function dpRefillSec(state) {
    return isDm20(state) ? DM20_DP_REFILL_SEC : DP_REFILL_SEC;
  }

  function poopIntervalSec(state) {
    // 1997: NHOKO 約3時間; Wikimon ~2 h; ROM interval unpublished. Keep 3 h.
    // DM20: "very frequent" — no official minute figure found; do not invent.
    // Use the same 3 h community figure until a measured source exists.
    return POOP_INTERVAL;
  }

  function poopCapOf(state) {
    return isDm20(state) ? DM20_POOP_CAP : POOP_CAP;
  }

  /* Stages that may battle or link-battle (1997 + DM20 Mega).
     Baby I / Baby II / Egg cannot battle. Child (rookie) and up,
     including Perfect, Mega and Super Ultimate, can (battle also needs
     DP and no injury).
     1997 training is not this gate. Strength exists from Baby I, and
     NHOKO writes 成長期以降 only on the battle command. A real Ver.1
     session trains Koromon (ASCII.jp). Egg still cannot. v226: the real
     DM20 trains from Baby I too (Humulos manual: "Feed it, train it ..."
     on the very first Baby I; the Bandai 841850 manual states no stage
     limit for TRAIN, unlike sleep and battle; Wikimon, NHOKO and NamuWiki
     list none; DM20 is the Ver.1 remake). The "Stage III" in Humulos is
     the 2nd egg and the DP start, not training. */
  var STAGE_TRAIN_BATTLE = {
    rookie: 1, champion: 1, ultimate: 1, mega: 1, super: 1
  };

  function trainTooYoung(state) {
    var m = mon(state);
    if (!m || m.stage === 'egg') return true;
    // v226: Baby I / II train on the 1997 bricks and on the real DM20.
    if (m.stage === 'baby1' || m.stage === 'baby2') return !(is1997Brick(state) || isDm20(state));
    return !STAGE_TRAIN_BATTLE[m.stage];
  }

  // v176 (Eric 2026-12-05): on the 1997 bricks (Ver.1-5) an injured Digimon (the
  // skull icon) refuses food and training; only MEDICAL works until it is cured.
  // v271 (Eric 2026-12-20): the DM20 does the same. Injured Digimon will not
  // eat, train, or battle until MEDICAL clears the skull (Humulos / hardware).
  function injuredRefuses(state) {
    return !!(state && state.injured && (is1997Brick(state) || isDm20(state)));
  }

  function canTrain(state) {
    if (!state || state.dead) return false;
    if (injuredRefuses(state)) return false;
    return !trainTooYoung(state);
  }

  function satietyOf(state) {
    var m = mon(state);
    if (m && m.satiety != null) return m.satiety;
    return 4;
  }

  function pushEvent(state, type, text) {
    state.events = (state.events || []).slice(-30);
    state.events.push({ t: state.gameTime, type: type, text: text });
  }

  function albumAdd(state, id) {
    if (!state.album) state.album = [];
    if (id && state.album.indexOf(id) < 0) state.album.push(id);
  }

  function hasPerfectRoll(m) {
    if (!m) return false;
    var rules = data.BRANCHES[m.id] || [];
    for (var i = 0; i < rules.length; i++) if (rules[i].perfectRoll) return true;
    return false;
  }

  // v36 note: the 1997 Ver.1 ROM ends at Perfect (BlitzGreymon and
  // BanchoMamemon come from the 2017 Ver.20th). Eric's choice (2026-11-28):
  // KEEP the Megas on Ver.1 so it can reach Ultimate. Deliberate deviation
  // from the original brick; v35 behaviour is unchanged.
  function megaAllowed(state, m) {
    if (!m || !hasMegaBranch(m)) return false;
    // 20th: Monzaemon / Vademon / Giromon / Piccolomon / Nanomon have no Mega.
    // 1997 bricks also carry the matching Digital Monster Color Mega.
    if (m.noMega && !is1997Brick(state)) return false;
    return true;
  }

  function hasMegaBranch(m) {
    if (!m) return false;
    if (m.megaAwakeMin) return true;
    var rules = data.BRANCHES[m.id] || [];
    for (var i = 0; i < rules.length; i++) {
      var r = rules[i];
      if (r.to && !r.stay && !r.perfectRoll && !r.leftover) {
        var dest = data.MONSTERS[r.to];
        if (dest && (dest.stage === 'mega' || dest.stage === 'super')) return true;
      }
    }
    return false;
  }

  /* 1997 firmware Perfect die: moved to js/devices/dm1997/engine.js (v219). */
  var rollPerfect = E97.rollPerfect;

  function markCount(results, mark) {
    var n = 0;
    var a = results || [];
    for (var i = 0; i < a.length; i++) if (a[i] === mark) n++;
    return n;
  }

  /* DM20 Adult → Perfect chance: moved to js/devices/dm20/engine.js (v218). */
  function dm20PerfectChance(results) { return dm20Core().dm20PerfectChance(results); }

  /* 1997 firmware battle-injury roll and boost: moved to js/devices/dm1997/engine.js (v219). */
  var rollBattleInjury = E97.rollBattleInjury;
  var enhancement = E97.enhancement;

  function rngOf(rngOrOpts) {
    if (typeof rngOrOpts === 'function') return rngOrOpts;
    if (rngOrOpts && typeof rngOrOpts.rng === 'function') return rngOrOpts.rng;
    return Math.random;
  }

  function rollEvoDueAt(state, rng) {
    var m = mon(state);
    if (!m) { state.evoDueAt = 0; return state.evoDueAt; }
    rng = rng || Math.random;
    if (m.stage === 'ultimate' && hasMegaBranch(m) && m.noMega) {
      // shouldn't happen
    }
    if (m.lifespanMode === 'baby1-dice' || (m.stage === 'baby1' && (m.lifespanMin || 0) <= 69)) {
      var tens = Math.floor(rng() * 10);
      var lo = tens >= 5 ? 60 : 50;
      state.evoDueAt = lo + Math.floor(rng() * 10);
      return state.evoDueAt;
    }
    var a = m.lifespanMin != null ? m.lifespanMin : 0;
    var b = m.lifespanMax != null ? m.lifespanMax : a;
    if (b < a) b = a;
    state.evoDueAt = a + Math.floor(rng() * (b - a + 1));
    return state.evoDueAt;
  }

  function applySpeciesCare(state, opts) {
    opts = opts || {};
    var m = mon(state);
    if (!m) return;
    if (m.sleepStart != null) {
      state.sleepStart = m.sleepStart;
      state.sleepEnd = m.sleepEnd;
    }
    if (isDm20(state)) {
      if (DM20_SLEEP_START[m.id] != null) state.sleepStart = DM20_SLEEP_START[m.id];
      state.sleepEnd = DM20_WAKE_HOUR;
      var cap = DM20_DP_BY_STAGE[m.stage];
      if (cap == null) cap = 0;
      state.dpMax = cap;
      if ((state.dp || 0) > cap) state.dp = cap;
      if (opts.setWeight && m.weight != null) state.weight = m.weight;
      return;
    }
    if (m.dpMax != null) {
      if (opts.migrate) {
        if ((state.dpMax || 0) < m.dpMax) state.dpMax = m.dpMax;
      } else {
        state.dpMax = m.dpMax;
        if ((state.dp || 0) > state.dpMax) state.dp = state.dpMax;
      }
    }
    if (opts.setWeight && m.weight != null) state.weight = m.weight;
  }

  function resetStageCounters(state) {
    // Official: care counters reset. Battles + win score + Perfect bit CARRY
    // Child→Adult (and are harmless to keep after later evos).
    state.calls = 0;
    state.stageTrainOk = 0;
    state.stageWins = 0;
    state.stageLosses = 0;
    state.cmForm = 0;
    state.hungerEmptySince = null;
    state.train = 0;
    state.overfeed = 0;
    state.sleepDist = 0;
    state.injuries = 0;
    state.callHungerAt = null;
    state.callStrengthAt = null;
    state.callLightsAt = null;
    state.callAt = null;
    state.callResolved = false;
    state.lightsCallResolved = false;
    state.emptyCallSince = null;
    state.emptySince = null;
    state.overdose = 0;
    state.proteinPowerUp = 0;
    state.boostCareDown = 0;
    state.healProgress = 0;
    state.lifespanElapsed = false;
    state.oldAgeMistakes = 0;
    state.perfectRolledThisStage = false;
    state.megaChecked = false;
    state.stageResults = [];
    state.satietyFilled = state.hunger || 0;
    state.sleptContinuously = 0;
    state.awakeInStage = 0;
    state.sleepCalledTonight = false;
    // proteinRemainder CARRIES. battles / wins / losses / winScore /
    // perfectQualified CARRY.
  }

  function evolveTo(state, toId, reason) {
    // FileIsland Pause: if evolution hits while left on SET, unpause,
    // evolve, and (if still night) stay / go back to sleep.
    if (isClockSet(state)) confirmClockSet(state);
    var from = state.mon;
    state.mon = toId;
    state.stageEnteredGame = state.gameTime;
    var m = mon(state);
    if (m) state.weight = m.weight || state.weight;
    resetStageCounters(state);
    // v222 Phase 2A: the next DM20 pile is drawn from the new stage's table.
    if (isDm20(state)) state.dm20PoopDue = 0;
    applySpeciesCare(state, { setWeight: true });
    // A form that can battle starts with a full たいりょく bar. Baby stages
    // stay empty. The 20th brick already refilled; 1997 Ver.1–5 do the same.
    if (m && STAGE_TRAIN_BATTLE[m.stage] && (state.dpMax || 0) > 0) state.dp = state.dpMax;
    rollEvoDueAt(state);
    albumAdd(state, toId);
    pushEvent(state, 'evolve', (data.MONSTERS[from] || {}).nameZh + ' → ' + (m ? m.nameZh : toId) + '（' + (reason || '') + '）');
    return true;
  }

  function applyResolvedEvolution(state, stats) {
    var r = evo.resolveEvolution(data, state.mon, stats);
    if (!r.stayed && r.to && r.to !== state.mon) return evolveTo(state, r.to, r.reason);
    return false;
  }

  function stageMinsForEvo(state, m) {
    if (m.stage === 'ultimate' && megaAllowed(state, m)) {
      return (state.awakeInStage || 0) / 60;
    }
    return timeInStage(state) / 60;
  }

  function evoDueMinutes(state, m) {
    if (isDm20(state) && DM20_STAGE_MIN[m.stage] != null) return DM20_STAGE_MIN[m.stage];
    var due = state.evoDueAt;
    var lo = m.lifespanMin || 0;
    // After the first clock SET, hatch at 1 minute. A save that stored the
    // old 10-minute placeholder must not keep the egg waiting.
    if (m.stage === 'egg' && state.clockInitialized) return eggHatchMinutes(state);
    // Stale due from an earlier form (e.g. tests that swap mon after defaultState):
    if (due == null || due < lo) due = lo;
    return due;
  }

  function tryEvolve(state, rngOrOpts) {
    if (state.dead) return false;
    var m = mon(state);
    if (!m) return false;
    // Official: the egg does not hatch until the clock has been set.
    // The hatch timer itself starts on the first confirm (1 minute).
    if (m.stage === 'egg' && !state.clockInitialized) return false;
    var rng = rngOf(rngOrOpts);

    // Mega: 48 h AWAKE (DM20), independent of the 1997 Perfect lifespan window.
    if (m.stage === 'ultimate' && megaAllowed(state, m) && !state.megaChecked) {
      var need = m.megaAwakeMin || 2880;
      if ((state.awakeInStage || 0) / 60 >= need) {
        state.megaChecked = true;
        // Engine already gated on 48 h awake; bypass lifespanMin (1997 Perfect window is longer).
        var megaStats = buildStats(state, 999999);
        if (applyResolvedEvolution(state, megaStats)) return true;
        // Failed (calls > 2): stay. Old-age still uses the 1997 Perfect window.
      }
    }

    // DM20: the evolution timer only runs while awake (Humulos DM20 manual).
    var mins = (isDm20(state) && m.stage !== 'egg') ? (state.awakeInStage || 0) / 60 : timeInStage(state) / 60;
    var due = evoDueMinutes(state, m);
    if (mins < due) return false;

    // Already failed this form's evolution and is in old-age.
    if (state.lifespanElapsed && m.stage !== 'rookie' && m.stage !== 'baby1' && m.stage !== 'baby2' && m.stage !== 'egg') {
      return false;
    }

    // Ultimates with a Mega: Mega is only via the 48 h awake path above.
    // At the 1997 Perfect window, start old-age (5 CM) if still in this form.
    if (m.stage === 'ultimate' && megaAllowed(state, m)) {
      state.lifespanElapsed = true;
      return false;
    }

    // DM20 timing is gated above (awake-only Humulos table); do not let the
    // 1997 lifespanMin in the species data hold the evolution back.
    // Egg data still says lifespanMin 10 (the old placeholder). Once the
    // 1-minute hatch is due, do not let that field hold the egg.
    var statMins = (isDm20(state) || m.stage === 'egg') ? Math.max(mins, m.lifespanMin || 0) : mins;
    var stats = buildStats(state, statMins);

    if (isDm20(state) && hasPerfectRoll(m)) {
      // 20th brick: one roll at this stage's window, from the latest 15
      // battles fought in this form. Child battles and the 1997 win-score
      // die do not qualify it.
      var chance = dm20PerfectChance(state.stageResults);
      stats.perfectEligible = chance >= 1 || (chance > 0 && rng() < chance);
    } else if (hasPerfectRoll(m)) {
      if (!state.perfectRolledThisStage) {
        state.perfectRolledThisStage = true;
        if ((state.battles || 0) >= 15) {
          if (state.perfectQualified) {
            // Child-stage success is enough; no second required roll.
          } else if (rollPerfect(state.winScore || 0, rng)) {
            state.perfectQualified = true;
          }
        }
      }
      stats.perfectEligible = !!(state.perfectQualified && (state.battles || 0) >= 15);
    }

    var evolved = applyResolvedEvolution(state, stats);

    if (!isDm20(state) && m.stage === 'rookie' && (state.battles || 0) >= 15 && !state.perfectQualified) {
      // III→IV qualifying roll, carried into Adult. Runs whether or not
      // this Child became a "good" Adult (e.g. Numemon still carries the bit).
      if (rollPerfect(state.winScore || 0, rng)) state.perfectQualified = true;
    }

    if (evolved) return true;

    // Stay: Champion that failed Perfect, or a no-mega Ultimate at its window,
    // or a failed-mega Ultimate at its 1997 window.
    if (m.stage === 'champion' || m.stage === 'ultimate' || m.stage === 'mega' || m.stage === 'super') {
      state.lifespanElapsed = true;
    }
    return false;
  }

  function buildStats(state, mins) {
    // DM20 battle gates (Perfect win rate, Wingdramon's 100) use this
    // form's own fights. Lifetime totals stay on the status screen.
    var stageBattles = isDm20(state);
    var results = state.stageResults || [];
    var battles = stageBattles ? results.length : state.battles;
    var wins = stageBattles ? markCount(results, 'W') : state.wins;
    return {
      calls: state.calls,
      train: state.train,
      overfeed: state.overfeed,
      sleepDist: state.sleepDist,
      weight: state.weight,
      battles: battles,
      wins: wins,
      winRate: winRate(battles, wins),
      stageBattles: (state.stageWins || 0) + (state.stageLosses || 0),
      stageWins: state.stageWins || 0,
      lifeWinRate: winRate(state.lifeBattles, state.lifeWins),
      timeInStage: mins,
      eggKind: state.eggKind || null,
      family: isDm20(state) ? 'dm20' : (is1997Brick(state) ? 'dm1997' : (state.family || null)),
      lifeSteps: (state.steps && state.steps.lifetime) || 0,
      perfectEligible: !!state.perfectQualified
    };
  }

  function addCareMistake(state, why) {
    state.calls = Math.min(CALLS_CAP, (state.calls || 0) + 1);
    state.cmForm = (state.cmForm || 0) + 1; // uncapped, per form (DM20 20-mistake death)
    state.boostCareDown = Math.min(4, (state.boostCareDown || 0) + 1);
    if (state.lifespanElapsed) {
      state.oldAgeMistakes = (state.oldAgeMistakes || 0) + 1;
    }
    pushEvent(state, 'call', why || '育成失誤 +1');
  }

  function syncCallMeters(state) {
    var emptyH = state.hunger <= 0;
    var emptyS = state.strength <= 0;
    if (!emptyH && !emptyS) {
      state.callAt = null;
      state.callResolved = false;
      state.callHungerAt = null;
      state.callStrengthAt = null;
      state.emptyCallSince = null;
      state.emptySince = null;
      return;
    }
    if (state.callResolved) {
      // Mistake already taken for this empty period; do not start a new call
      // until a meter is filled (firmware: no retrigger).
      if (!state.emptyCallSince) state.emptyCallSince = state.callAt || state.gameTime;
      state.emptySince = state.emptyCallSince;
      return;
    }
    if (state.callAt == null) {
      state.callAt = state.gameTime;
      if (emptyH) state.callHungerAt = state.gameTime;
      if (emptyS) state.callStrengthAt = state.gameTime;
    }
    if (!state.emptyCallSince) state.emptyCallSince = state.callAt;
    state.emptySince = state.emptyCallSince;
  }

  function callTimeout(state) {
    return isDm20(state) ? DM20_CALL_TIMEOUT : CALL_TIMEOUT;
  }

  function lightsCallTimeout(state) {
    if (isDm20(state)) return DM20_CALL_TIMEOUT;
    return is1997Brick(state) ? BRICK97_LIGHTS_CALL_TIMEOUT : LIGHTS_CALL_TIMEOUT;
  }

  function isCallLit(state) {
    if (!state || state.dead) return false;
    if (isDm20(state)) {
      if (dm20NeedCallLit(state)) return true;
    } else if (state.callAt != null && !state.callResolved && (state.hunger <= 0 || state.strength <= 0) &&
        state.gameTime - state.callAt < callTimeout(state)) {
      return true;
    }
    if (state.callLightsAt != null && !state.lightsCallResolved && state.sleeping && state.lights &&
        state.gameTime - state.callLightsAt < lightsCallTimeout(state)) {
      return true;
    }
    // v203 (Eric approved, follow the manual): only the real calls light CALL —
    // hunger empty, strength empty, and the lights-left-on call at bedtime.
    // Poop and an untreated injury do not light CALL and do not trigger the
    // call beep (callSoundStep keys off this), and they are not care mistakes.
    // The pile and the injury skull are drawn on the LCD regardless.
    return false;
  }

  function markCall(state, kind) {
    if (kind === 'hunger' || kind === 'strength') {
      syncCallMeters(state);
      return;
    }
    if (kind === 'lights' && state.callLightsAt == null && !state.lightsCallResolved) {
      state.callLightsAt = state.gameTime;
    }
  }

  /* v222 Phase 2A (Eric Q2): DM20 tracks the hunger call and the strength
     call separately. Each empty meter left 10 min is its own care mistake,
     so both empty together and unattended = 2 mistakes; filling one meter
     clears only that meter's pending call. */
  function dm20SyncNeedCalls(state) {
    if (state.hunger <= 0) {
      if (state.dm20HungerCallAt == null && !state.dm20HungerCallDone) state.dm20HungerCallAt = state.gameTime;
    } else {
      state.dm20HungerCallAt = null;
      state.dm20HungerCallDone = false;
    }
    if (state.strength <= 0) {
      if (state.dm20StrCallAt == null && !state.dm20StrCallDone) state.dm20StrCallAt = state.gameTime;
    } else {
      state.dm20StrCallAt = null;
      state.dm20StrCallDone = false;
    }
  }
  function dm20NeedCallLit(state) {
    var t = callTimeout(state);
    if (state.hunger <= 0 && state.dm20HungerCallAt != null && !state.dm20HungerCallDone &&
        state.gameTime - state.dm20HungerCallAt < t) return true;
    if (state.strength <= 0 && state.dm20StrCallAt != null && !state.dm20StrCallDone &&
        state.gameTime - state.dm20StrCallAt < t) return true;
    return false;
  }
  function dm20ResolveNeedCalls(state) {
    dm20SyncNeedCalls(state);
    var t = callTimeout(state);
    if (state.dm20HungerCallAt != null && !state.dm20HungerCallDone &&
        state.gameTime - state.dm20HungerCallAt >= t) {
      addCareMistake(state, '空腹呼叫逾時，育成失誤 +1');
      state.dm20HungerCallDone = true;
    }
    if (state.dm20StrCallAt != null && !state.dm20StrCallDone &&
        state.gameTime - state.dm20StrCallAt >= t) {
      addCareMistake(state, '力量呼叫逾時，育成失誤 +1');
      state.dm20StrCallDone = true;
    }
    if ((state.hunger > 0 || state.dm20HungerCallDone) && (state.strength > 0 || state.dm20StrCallDone) &&
        (state.hunger <= 0 || state.strength <= 0)) state.callResolved = true;
  }

  function resolveCalls(state) {
    syncCallMeters(state);
    if (isDm20(state)) {
      dm20ResolveNeedCalls(state);
    } else if (state.callAt != null && !state.callResolved &&
        (state.hunger <= 0 || state.strength <= 0) &&
        state.gameTime - state.callAt >= callTimeout(state)) {
      addCareMistake(state, '育成失誤 +1');
      state.callResolved = true;
      // Do not restart the call.
    }
    if (state.callLightsAt != null && !state.lightsCallResolved &&
        state.sleeping && state.lights &&
        state.gameTime - state.callLightsAt >= lightsCallTimeout(state)) {
      addCareMistake(state, '未關燈，育成失誤 +1');
      state.lightsCallResolved = true;
      // Do not retrigger; one lights mistake per night (sleepCalledTonight).
    }
  }

  function tick(state, realNow, opts) {
    // Pendulum (and later lines) have their own engine. Never run 1997
    // care / evo / battle formulas against those saves.
    if (state && state.family === 'digivice' && root.DigiviceEngine) {
      return root.DigiviceEngine.tick(state, realNow, opts);
    }
    if (state && state.family === 'pen20' && root.Pen20Engine) {
      return root.Pen20Engine.tick(state, realNow, opts);
    }
    if (state && state.family === 'pendulum' && root.PendulumEngine) {
      return root.PendulumEngine.tick(state, realNow, opts);
    }
    if (state.dead) return { died: false, evolved: false };
    migrateState(state);
    var dtReal = Math.max(0, (realNow - state.lastReal) / 1000);
    state.lastReal = realNow;
    var dt = dtReal * (state.speed || 1);
    if (!(dt > 0)) return { died: false, evolved: false };
    // v223 DM20 Phase 2B: two pets on one device tick together.
    if (dm20HasTwo(state)) {
      var rr = advanceGrid(state, dt, function (s, step) { return dm20DualStep(s, step, opts); });
      dm20UpdateUnlock(state);
      DS.sync(state);
      return rr;
    }
    var res1 = advanceGrid(state, dt, function (s, step) { return simStep(s, step, opts); });
    if (isDm20Dual(state)) { dm20UpdateUnlock(state); DS.sync(state); }
    return res1;
  }

  /**
   * Advance game time by dt seconds, running the care logic once per
   * 60-second grid boundary (state.simAt = last boundary processed).
   * gameTime itself stays continuous for the clock / UI. The step
   * sequence depends only on the grid, so one long catch-up after the app
   * was closed produces exactly the same state as many small open ticks.
   */
  function advanceGrid(state, dt, stepFn) {
    var res = { evolved: false, died: false };
    var g0 = state.gameTime || 0;
    // Round to 1 µs: real ms deltas then add up exactly (no float drift that
    // could make open play miss a grid boundary the long catch-up hits).
    var target = Math.round((g0 + dt) * 1e6) / 1e6;
    var t = state.simAt;
    if (typeof t !== 'number' || !isFinite(t) || t > g0 || t < g0 - SIM_GRID) t = g0;
    while (!state.dead) {
      var nb = (Math.floor(t / SIM_GRID) + 1) * SIM_GRID;
      if (nb > target) break;
      var stepLen = nb - t;
      state.gameTime = nb;
      var r = stepFn(state, stepLen);
      t = nb;
      if (r && r.evolved) res.evolved = true;
      if (r && typeof r.petDied === 'number') {
        res.petDied = r.petDied;
        res.petDiedMon = r.petDiedMon || null;
      }
      if (r && r.died) { res.died = true; break; }
    }
    state.simAt = t;
    state.gameTime = state.dead ? t : target;
    return res;
  }

  function simStep(state, step, opts) {
    var r = { evolved: false, died: false };
    var m = mon(state);
    if (!m) return r;

    if (m.stage !== 'egg') {
      var cyc = cycleSec(state);
      if (state.sleeping) {
        // Original: both heart timers pause while asleep. Shift the stamps
        // with this step so a long night does not empty a heart on waking.
        state.lastHungerTick = (state.lastHungerTick || 0) + step;
        state.lastStrTick = (state.lastStrTick || 0) + step;
        // v201: the poop timer pauses while asleep too. The poop check lives
        // in the awake branch, so no pile is added here, but without this
        // shift gameTime - lastPoopAt keeps growing all night. The v200
        // while-loop then dumped every elapsed 3 h interval on the first
        // awake step after waking (pre-v200 `if` added at most one).
        // Shifting lastPoopAt by the slept step keeps the awake progress,
        // so waking does not dump piles that "accrued" during sleep.
        // No reset-on-wake and no random jitter.
        state.lastPoopAt = (state.lastPoopAt || 0) + step;
        if (isDm20(state)) {
          // v222 Phase 2A: DM20 recovers +10 DP per hour asleep (night or
          // nap), and is full after 3 hours asleep.
          var slept0 = state.dm20SleepSec || 0;
          var slept1 = slept0 + step;
          state.dm20SleepSec = slept1;
          var gainH = Math.floor(slept1 / 3600) - Math.floor(slept0 / 3600);
          var dpCap = state.dpMax || 0;
          if (gainH > 0) state.dp = Math.min(dpCap, (state.dp || 0) + DM20_DP_PER_HOUR * gainH);
          if (slept1 >= DM20_DP_REFILL_SEC) state.dp = Math.max(state.dp || 0, dpCap);
        }
      } else {
        if (isDm20(state)) state.dm20SleepSec = 0;
        state.awakeInStage = (state.awakeInStage || 0) + step;
        // Hunger and strength share this species cycle at every stage.
        // NHOKO: a refused meal freezes hunger hearts for about 1 hour.
        // Strength keeps dropping. DM20 has no such freeze.
        var hungerFrozen = !isDm20(state) && state.gameTime < (state.hungerFreezeUntil || 0);
        if (hungerFrozen) {
          state.lastHungerTick = (state.lastHungerTick || 0) + step;
        } else if (state.gameTime - (state.lastHungerTick || 0) >= cyc) {
          state.lastHungerTick = state.gameTime;
          var prevH = state.hunger;
          state.hunger = Math.max(0, state.hunger - 1);
          if (state.hunger < prevH) {
            // New fullness cycle after a heart drops (next OF after drop).
            state.satietyFilled = state.hunger;
          }
        }
        if (state.gameTime - (state.lastStrTick || 0) >= cyc) {
          state.lastStrTick = state.gameTime;
          state.strength = Math.max(0, state.strength - 1);
        }
        var poopInt = poopIntervalSec(state);
        var poopCap = poopCapOf(state);
        // v200 (Eric t276u): a live tick may pass { deferPoop: true } while the
        // pet is not idle (eating, a reaction pose, a menu, …). lastPoopAt is
        // left alone so the due pile is not dropped; once idle, every elapsed
        // interval is applied so the count and the 3 h grid stay faithful.
        // Catch-up and tests omit the flag and behave as before.
        if (isDm20(state) && !(opts && opts.deferPoop)) {
          // v222 Phase 2A (Eric Q4): WTW-S stage table +/-15 % per pile.
          if (!(state.dm20PoopDue > 0)) state.dm20PoopDue = dm20NextPoopSec(state, m.stage);
          while (state.gameTime - (state.lastPoopAt || 0) >= state.dm20PoopDue) {
            state.lastPoopAt = (state.lastPoopAt || 0) + state.dm20PoopDue;
            if ((state.poop || 0) < poopCap) {
              state.poop = (state.poop || 0) + 1;
              if (state.poop >= poopCap) injure(state, 'poop');
            }
            state.dm20PoopDue = dm20NextPoopSec(state, m.stage);
          }
        } else if (!(opts && opts.deferPoop) && poopInt > 0) {
          while (state.gameTime - (state.lastPoopAt || 0) >= poopInt) {
            state.lastPoopAt = (state.lastPoopAt || 0) + poopInt;
            // DM20 at 4 piles: will not poop (or injure) again (Humulos / community).
            // 1997: stack to 8, 8th pile injures (firmware, measured).
            if ((state.poop || 0) < poopCap) {
              state.poop = (state.poop || 0) + 1;
              if (state.poop >= poopCap) injure(state, 'poop');
            }
          }
        }
      }

      if (state.hunger <= 0 || state.strength <= 0) syncCallMeters(state);
      else {
        state.callAt = null;
        state.callResolved = false;
        state.callHungerAt = null;
        state.callStrengthAt = null;
        state.emptyCallSince = null;
        state.emptySince = null;
      }

      // Sleep follows the clock. The lamp does not start it (toggleLights
      // only flips state.lights). Egg and Baby I have no bedtime.
      var shouldSleep = m.stage !== 'baby1' && m.stage !== 'egg' && isSleepHours(state);
      var inDisturbAwake = !!(state.awakeUntil && state.gameTime < state.awakeUntil);
      if (state.sleeping) {
        state.sleptContinuously = (state.sleptContinuously || 0) + step;
      }
      if (shouldSleep && !state.sleeping) {
        if (!inDisturbAwake) {
          state.sleeping = true;
          state.awakeUntil = 0;
          // One lights-out call per night (Humulos DMC Call).
          if (state.lights && !state.sleepCalledTonight) {
            state.lightsCallResolved = false;
            markCall(state, 'lights');
          }
          state.sleepCalledTonight = true;
        }
      }
      // DM20 daytime nap: do not treat "not bedtime" as a morning wake
      // until napUntil is reached. If the nap overlaps bedtime, they
      // keep sleeping (Humulos).
      var napping = !!(state.napUntil && state.sleeping && state.gameTime < state.napUntil);
      if (!shouldSleep) {
        if (state.sleeping && !napping) {
          state.sleeping = false;
          state.callLightsAt = null;
          state.lightsCallResolved = false;
          // Natural morning wake, or a completed 3 h nap, refills DP after
          // continuous sleep: 1997 = 8 h; DM20 = 3 h (Humulos, Wikimon).
          // A disturbance wake does not (disturbSleep resets sleptContinuously).
          // No hunger / strength gift (that was invented).
          if ((state.sleptContinuously || 0) >= dpRefillSec(state)) {
            state.dp = state.dpMax || 0;
          }
          state.napUntil = 0;
          // DM20 morning wake / nap end turns the lamp back on.
          if (isDm20(state)) setLights(state, true);
        }
        if (!napping) {
          state.sleepCalledTonight = false;
          state.awakeUntil = 0;
          state.sleptContinuously = 0;
        }
      }

      resolveCalls(state);

      if (state.injured && state.injuredAt != null && state.gameTime - state.injuredAt >= INJURY_DEATH) {
        die(state, '受傷未治療');
        r.died = true;
        return r;
      }
      if (isDm20(state)) {
        // DM20 (Humulos / NHOKO / Bandai): 12 h with empty HUNGER kills; empty
        // strength alone is not lethal (NHOKO, Bandai "dies of hunger").
        if (state.hunger <= 0 && m.stage !== 'baby1') {
          if (state.hungerEmptySince == null) state.hungerEmptySince = state.gameTime - step;
        } else {
          state.hungerEmptySince = null;
        }
        if (state.hungerEmptySince != null && state.gameTime - state.hungerEmptySince >= STARVE_DEATH) {
          die(state, '飢餓過久');
          r.died = true;
          return r;
        }
        if ((state.cmForm || 0) >= DM20_DEATH_CM_FORM) {
          die(state, '育成失誤過多');
          r.died = true;
          return r;
        }
        if ((state.awakeInStage || 0) >= DM20_OLD_AGE_AWAKE && (state.cmForm || 0) >= DM20_OLD_AGE_CM) {
          die(state, '壽終');
          r.died = true;
          return r;
        }
      } else if (state.emptyCallSince && state.gameTime - state.emptyCallSince >= STARVE_DEATH &&
          m.stage !== 'baby1' && m.stage !== 'egg') {
        die(state, '飢餓過久');
        r.died = true;
        return r;
      }
      if (state.injuries >= MAX_INJURIES) {
        die(state, '受傷次數過多');
        r.died = true;
        return r;
      }
      if (!isDm20(state) && state.lifespanElapsed && (state.oldAgeMistakes || 0) >= 5) {
        die(state, '壽終');
        r.died = true;
        return r;
      }
    }
    if (tryEvolve(state)) r.evolved = true;
    return r;
  }

  function injure(state, why) {
    // Do not reset the 6 h untreated clock if already injured.
    if (!state.injured) {
      state.injured = true;
      state.injuredAt = state.gameTime;
      state.healProgress = 0;
    }
    state.injuries = (state.injuries || 0) + 1;
    pushEvent(state, 'injury', '受傷（' + why + '）');
  }

  function die(state, why) {
    state.dead = true;
    state.deadReason = why;
    state.sleeping = false;
    pushEvent(state, 'death', why);
  }

  /**
   * Official wake (Humulos 1997 FAQ, Wikimon Ver.1/2, Humulos DMC Sleep):
   * attempting to feed, train or battle wakes the pet and counts a sleep
   * disturbance (not a care mistake). Lights on/off do not wake it (1997 / DMC).
   * It then stays awake DISTURB_AWAKE_SEC before falling back asleep if it
   * is still night. That duration is an unverified, non-official placeholder
   * (see the DISTURB_AWAKE_SEC comment); it is not the Humulos DMC "10 minutes",
   * which is a call timeout.
   */
  // v36, 1997 only: asleep with the lights off. NHOKO (初代: 「電気をつけ
  // ながら寝ている時」 food/train/battle wake it = 睡眠妨害) and the CUBE
  // blog (「電気が付いているときに妨害することが可能」) both limit sleep
  // disturbance to lights ON. With the lights off nothing wakes it.
  function asleepInDark(state) {
    return !!(state && !state.dead && state.sleeping && !state.lights && !isDm20(state));
  }

  function disturbSleep(state, reason) {
    if (!state || state.dead || !state.sleeping) return { woken: false };
    if (asleepInDark(state)) return { woken: false, dark: true };
    if (reason !== 'food' && reason !== 'train' && reason !== 'battle') {
      return { woken: false };
    }
    state.sleeping = false;
    // DM20 removed sleep disturbance (Wikimon Ver.20th, NHOKO).
    if (!isDm20(state)) state.sleepDist = (state.sleepDist || 0) + 1;
    state.awakeUntil = state.gameTime + (isDm20(state) ? DM20_WAKE_SEC : DISTURB_AWAKE_SEC);
    state.callLightsAt = null;
    // Disturbance breaks the 8 h continuous-sleep stretch for DP refill.
    state.sleptContinuously = 0;
    pushEvent(state, 'sleep', '睡眠打擾');
    return { woken: true, sleepDist: state.sleepDist };
  }

  function wakePenalty(state, action) {
    return disturbSleep(state, action).woken;
  }

  function clearHungerCall(state) {
    if (state.hunger > 0) {
      state.callHungerAt = null;
      if (isDm20(state)) { state.dm20HungerCallAt = null; state.dm20HungerCallDone = false; }
    }
    if (state.hunger > 0 && state.strength > 0) {
      state.callAt = null;
      state.callResolved = false;
      state.emptyCallSince = null;
      state.emptySince = null;
      state.callStrengthAt = null;
    }
  }
  function clearStrengthCall(state) {
    if (state.strength > 0) {
      state.callStrengthAt = null;
      if (isDm20(state)) { state.dm20StrCallAt = null; state.dm20StrCallDone = false; }
    }
    if (state.hunger > 0 && state.strength > 0) {
      state.callAt = null;
      state.callResolved = false;
      state.emptyCallSince = null;
      state.emptySince = null;
      state.callHungerAt = null;
    }
  }

  function feedMeat(state) {
    if (asleepInDark(state)) return { ok: false, reason: 'asleep-dark' };
    if (state.dead) return { ok: false, reason: 'dead' };
    var m = mon(state);
    if (!m || m.stage === 'egg') return { ok: false, reason: 'egg' };
    if (injuredRefuses(state)) return { ok: false, reason: 'injured' };
    wakePenalty(state, 'food');
    var capHearts = 4;
    var capSat = satietyOf(state);
    var filled = state.satietyFilled || 0;
    if (state.hunger < capHearts) {
      state.hunger = Math.min(capHearts, state.hunger + 1);
      state.weight = Math.min(99, (state.weight || 0) + 1);
      state.satietyFilled = filled + 1;
      clearHungerCall(state);
      return { ok: true };
    }
    // Hearts full: further meats count toward 満腹 until the refuse cap.
    if (filled < capSat) {
      state.satietyFilled = filled + 1;
      state.weight = Math.min(99, (state.weight || 0) + 1);
      return { ok: true, satiety: true };
    }
    if (state.gameTime >= (state.overfeedLockUntil || 0)) {
      state.overfeed = (state.overfeed || 0) + 1;
      state.overfeedLockUntil = state.gameTime + OVERFEED_LOCK;
      state.weight = Math.min(99, (state.weight || 0) + 1);
      // NHOKO 初代: the refuse itself starts the ~1 h hunger freeze. DM20 does not.
      if (!isDm20(state)) state.hungerFreezeUntil = state.gameTime + HUNGER_FREEZE_SEC;
      return { ok: true, overfeed: true, refused: true };
    }
    return { ok: false, reason: 'full' };
  }

  // Energy from every 4th protein.
  // 1997 protein energy wrap: js/devices/dm1997/data.js (moved v219).
  var ENERGY_WRAP_AT = D97.ENERGY_WRAP_AT;
  function proteinEnergy(state, m) {
    var max = state.dpMax || 0;
    var cur = state.dp || 0;
    // v100: JP Ver.2 wraps too (DMComm), and it runs Ver.1's program.
    if (!isDm20(state) && m && (Number(m.version) === 1 || Number(m.version) === 2) && max > 0) {
      if (cur < max) return cur + 1;
      var next = cur + 1;
      return next >= max + ENERGY_WRAP_AT ? max : next;
    }
    return Math.min(max, cur + 1);
  }

  function feedProtein(state) {
    if (asleepInDark(state)) return { ok: false, reason: 'asleep-dark' };
    if (state.dead) return { ok: false, reason: 'dead' };
    var m = mon(state);
    if (!m || m.stage === 'egg') return { ok: false, reason: 'egg' };
    if (injuredRefuses(state)) return { ok: false, reason: 'injured' };
    wakePenalty(state, 'food');
    // +1 strength (no overfill past 4), +2 g, always accepted (protein is
    // not a 満腹 refuse). Every 4 proteins: +1 Energy (see proteinEnergy:
    // Ver.1 wraps at default+10, others stop at dpMax), +1 overdose (0–15), +1 power-up (0–4). Remainder 0–3 carries.
    if (state.strength < 4) state.strength = state.strength + 1;
    state.weight = Math.min(99, (state.weight || 0) + 2);
    clearStrengthCall(state);
    var rem = (state.proteinRemainder != null ? state.proteinRemainder : (state._proteinBank || 0)) + 1;
    if (rem >= 4) {
      rem = 0;
      state.overdose = Math.min(15, (state.overdose || 0) + 1);
      state.proteinPowerUp = Math.min(4, (state.proteinPowerUp || 0) + 1);
      state.dp = proteinEnergy(state, m);
    }
    state.proteinRemainder = rem;
    state._proteinBank = rem; // alias for older UI
    return { ok: true, proteinRemainder: rem };
  }

  function noteTrainingOpened(state) {
    if (asleepInDark(state)) return { ok: false, reason: 'asleep-dark' };
    if (!state || state.dead) return { ok: false };
    if (trainTooYoung(state)) return { ok: false, reason: 'too-young' };
    if (injuredRefuses(state)) return { ok: false, reason: 'injured' };
    var m = mon(state);
    var countsAny = m.trainCounts === 'any' || Number(m.version) === 1;
    // v222 Phase 2A: DM20 counts effort when a training finishes (win or
    // loss), never on open, so a C-cancelled training does not count.
    if (isDm20(state)) countsAny = false;
    if (countsAny && !state._trainSessionCounted) {
      state.train = (state.train || 0) + 1;
      state._trainSessionCounted = true;
    }
    return { ok: true, train: state.train };
  }

  function cancelTraining(state) {
    // Ver.1 already counted on open; no weight change (they did not exercise).
    // NHOKO: cancelling a tag round still advances the six-pattern rotation.
    if (state && state.dm20TagActive) {
      state.dm20TagRound = ((state.dm20TagRound || 0) + 1) % DM20_TAG_PATTERNS.length;
      state.dm20TagActive = false;
      if (isDm20Dual(state) && DS) {
        if (DS.slot(state, 0)) DS.slot(state, 0).dm20TagRound = state.dm20TagRound;
        if (DS.slot(state, 1)) DS.slot(state, 1).dm20TagRound = state.dm20TagRound;
        DS.sync(state);
      }
    }
    if (state) state._trainSessionCounted = false;
    return { ok: true, train: state ? state.train : 0 };
  }

  function finishTraining(state, success, attempted) {
    if (state.dead) return { ok: false };
    if (asleepInDark(state)) return { ok: false, reason: 'asleep-dark' };
    if (trainTooYoung(state)) return { ok: false, reason: 'too-young' };
    if (injuredRefuses(state)) return { ok: false, reason: 'injured' };
    var m = mon(state);
    wakePenalty(state, 'train');
    var countsAny = m.trainCounts === 'any' || Number(m.version) === 1;
    if (state._trainSessionCounted) {
      state._trainSessionCounted = false;
    } else {
      if (countsAny && attempted) state.train += 1;
      else if (!countsAny && success) state.train += 1;
    }
    if (success) {
      state.stageTrainOk = (state.stageTrainOk || 0) + 1;
      state.strength = Math.min(4, state.strength + 1);
      state.weight = Math.max(m.weight || 5, state.weight - (Number(m.version) === 1 ? 1 : 2));
    } else if (attempted) {
      state.weight = Math.max(m.weight || 5, state.weight - 1);
    }
    clearStrengthCall(state);
    return { ok: true, train: state.train };
  }

  /* DM20 single / tag training: moved to js/devices/dm20/engine.js (v218). */
  var DM20_TRAIN_CUTS = D20.DM20_TRAIN_CUTS;
  var DM20_TAG_PATTERNS = D20.DM20_TAG_PATTERNS;
  function dm20TrainTier(presses) { return dm20Core().dm20TrainTier(presses); }
  function finishDm20Training(state, presses) { return dm20Core().finishDm20Training(state, presses); }
  function dm20TagPattern(round) { return dm20Core().dm20TagPattern(round); }
  function finishDm20TagTraining(state, hits) { return dm20Core().finishDm20TagTraining(state, hits); }

  function flush(state) {
    if (state.dead) return { ok: false };
    state.poop = 0;
    return { ok: true };
  }

  function setLights(state, on) {
    if (!state) return { lights: true };
    state.lights = !!on;
    // Turning the lamp off clears and resolves a pending lights-left-on call (1997 / DMC / DM20).
    if (!state.lights) {
      state.callLightsAt = null;
      state.lightsCallResolved = true;
    }
    return { lights: state.lights };
  }

  function toggleLights(state) {
    // 1997 / DMC: Light only toggles the lamp. It does not wake the pet
    // and does not start a second lights-out call (Humulos DMC: one call per night).
    // The user can always toggle back on.
    return setLights(state, !state.lights);
  }

  /* DM20 Sleep (light-bulb) menu: moved to js/devices/dm20/engine.js (v218). */
  function confirmDm20Light(state, sel) { return dm20Core().confirmDm20Light(state, sel); }

  function heal(state) {
    if (state.dead) return { ok: false };
    if (!state.injured) return { ok: false, reason: 'healthy' };
    var m = mon(state);
    var doses = (m && m.healDoses != null) ? m.healDoses : 1;
    if (doses < 1) doses = 1;
    state.healProgress = (state.healProgress || 0) + 1;
    var remaining = Math.max(0, doses - state.healProgress);
    if (remaining > 0) {
      return { ok: true, remaining: remaining, needMore: true };
    }
    state.injured = false;
    state.injuredAt = null;
    state.healProgress = 0;
    return { ok: true, remaining: 0 };
  }

  function recordBattle(state, result, rng) {
    if (state.dead) return;
    if (asleepInDark(state)) return { ok: false, reason: 'asleep-dark' };
    var m = mon(state);
    if (!m || !m.canBattle || !STAGE_TRAIN_BATTLE[m.stage]) return { ok: false, reason: 'cannot-battle' };
    if (state.dp <= 0) return { ok: false, reason: 'no-dp' };
    if (state.injured) return { ok: false, reason: 'injured' };
    wakePenalty(state, 'battle');
    state.dp = Math.max(0, state.dp - 1);
    state.weight = Math.max(m.weight || 5, state.weight - (Number(m.version) === 1 ? 2 : 4));
    state.battles = (state.battles || 0) + 1;
    if (isDm20(state)) {
      if (!state.stageResults) state.stageResults = [];
      state.stageResults.push(result === 'win' ? 'W' : 'L');
    }
    state.lifeBattles = (state.lifeBattles || 0) + 1;
    if (result === 'win') {
      state.wins = (state.wins || 0) + 1;
      state.lifeWins = (state.lifeWins || 0) + 1;
      state.stageWins = (state.stageWins || 0) + 1;
      state.winScore = Math.min(WIN_SCORE_MAX, (state.winScore || 0) + 1);
    } else {
      state.losses = (state.losses || 0) + 1;
      state.lifeLosses = (state.lifeLosses || 0) + 1;
      state.stageLosses = (state.stageLosses || 0) + 1;
      state.winScore = Math.max(0, (state.winScore || 0) - 1);
    }
    var base = m.injuryBase != null ? m.injuryBase : 0;
    if (rollBattleInjury(base, state.overdose || 0, rng || Math.random)) {
      injure(state, 'battle');
    }
    return {
      ok: true, result: result,
      battles: state.battles, wins: state.wins,
      winScore: state.winScore,
      wr: winRate(state.battles, state.wins)
    };
  }

  function nextCpuInitiator(state) {
    // 1997: the device that presses Battle is the initiator on every fight.
    // CPU battles do not take turns. Link battles use the offerer instead.
    if (state) state.cpuPlayerInitiates = true;
    return true;
  }

  function tryJogress(state, partnerId) {
    if (state.dead) return { ok: false };
    var self = mon(state);
    // 1997 Ver.1–5 has no Jogress (Pendulum / DM20). Babies / Egg cannot.
    if (!self || !STAGE_TRAIN_BATTLE[self.stage]) return { ok: false, reason: 'too-young' };
    var pairs = data.JOGRESS || [];
    var hit = null;
    for (var i = 0; i < pairs.length; i++) {
      var j = pairs[i];
      if ((j.a === state.mon && j.b === partnerId) || (j.b === state.mon && j.a === partnerId)) {
        hit = j; break;
      }
    }
    if (!hit) return { ok: false, reason: 'not-pair' };
    var need = hit.tagWins || 5;
    if ((state.tagWins || 0) < need) return { ok: false, reason: 'need-tags', need: need, have: state.tagWins || 0, to: hit.to, nameZh: hit.nameZh };
    evolveTo(state, hit.to, '合體進化（標籤對戰 ' + need + ' 勝）');
    state.tagWins = 0;
    return { ok: true, to: hit.to, nameZh: hit.nameZh };
  }

  function addTagWin(state) {
    state.tagWins = (state.tagWins || 0) + 1;
    return state.tagWins;
  }

  function jogressPartners(state) {
    return (data.JOGRESS || []).filter(function (j) {
      return j.a === state.mon || j.b === state.mon;
    }).map(function (j) {
      var other = j.a === state.mon ? j.b : j.a;
      return { to: j.to, partner: other, nameZh: j.nameZh, tagWins: j.tagWins || 5, have: state.tagWins || 0 };
    });
  }

  function canBattle(state) {
    var m = mon(state);
    // Child (rookie) and up, including DM20 Mega / Super. Need DP, not injured.
    // Wikimon / Humulos: Baby I and Baby II cannot battle; must heal before
    // fighting again; cannot fight at 0 Energy.
    return !!(m && m.canBattle && STAGE_TRAIN_BATTLE[m.stage] &&
      !state.dead && state.dp > 0 && !state.injured);
  }

  function status(state) {
    var m = mon(state) || {};
    var st = data.STAGES[m.stage] || {};
    var br = state.battles, bw = state.wins;
    return {
      id: state.mon,
      nameZh: m.nameZh || '？',
      nameEn: m.nameEn || '',
      nameJp: m.nameJp || '',
      stageZh: st.zh || '',
      stageEn: st.en || m.stage || '',
      version: m.version,
      age: ageDays(state),
      weight: state.weight,
      hunger: state.hunger,
      strength: state.strength,
      dp: state.dp,
      dpMax: state.dpMax,
      calls: state.calls,
      train: state.train,
      overfeed: state.overfeed,
      sleepDist: state.sleepDist,
      battles: br,
      wins: bw,
      losses: state.losses,
      winRate: winRate(br, bw),
      winScore: state.winScore || 0,
      perfectQualified: !!state.perfectQualified,
      lifeBattles: state.lifeBattles,
      lifeWins: state.lifeWins,
      lifeLosses: state.lifeLosses,
      lifeWinRate: winRate(state.lifeBattles, state.lifeWins),
      poop: state.poop,
      lights: state.lights,
      sleeping: state.sleeping,
      injured: state.injured,
      dead: state.dead,
      clock: clockHour(state),
      clockSec: clockSeconds(state),
      timeInStageMin: Math.floor(timeInStage(state) / 60),
      lifespanMin: m.lifespanMin,
      lifespanMax: m.lifespanMax,
      evoDueAt: state.evoDueAt,
      canBattle: !!(m.canBattle && !state.dead),
      tagWins: state.tagWins || 0,
      lifeSteps: (state.steps && state.steps.lifetime) || 0,
      steps: root.Steps ? root.Steps.todaySummary(state) : null,
      calling: isCallLit(state)
    };
  }

  function hatchIfEggSelect(state, version, randomize, special, deviceFamily) {
    if (randomize) version = 1 + Math.floor(Math.random() * 5);
    var s = defaultState(version, special || null);
    if (deviceFamily === 'dm20') s.deviceFamily = 'dm20';
    // Real-time (1x) is the official default. Inherit a previous speed only
    // when that save already went through speedMigrated (a deliberate debug
    // rate). An unmigrated 60x default must not carry onto the new egg.
    s.speed = (state && state.speedMigrated && state.speed) ? state.speed : 1;
    s.speedMigrated = true;
    if (root.Steps && root.Steps.carryLedger) {
      root.Steps.carryLedger(state, s);
    }
    albumAdd(s, s.mon);
    // v224 DM20 Phase 2C: a new DM20 egg on a DM20 device keeps the device's
    // Album, Colosseum rounds, S / T record, Copymon stock and Tamer Name.
    if (DC && state && isDm20(state) && isDm20(s)) DC.carryDevice(state, s);
    if (isDm20(s)) dm20MigrateSchema2(s);
    return s;
  }

  /**
   * Backward-compatible save migration. Idempotent.
   * Old saves get defaults, a winScore estimated from wins−losses, a
   * random evoDueAt inside the official window (or "due now" if already
   * past the max), and a raised dpMax without a free DP refill.
   */
  function migrateState(state) {
    if (!state) return state;
    if (state.family === 'digivice' && root.DigiviceEngine && root.DigiviceEngine.migrateState) {
      return root.DigiviceEngine.migrateState(state);
    }
    if (state.family === 'pen20' && root.Pen20Engine && root.Pen20Engine.migrateState) {
      return root.Pen20Engine.migrateState(state);
    }
    if (state.family === 'pendulum' && root.PendulumEngine && root.PendulumEngine.migrateState) {
      return root.PendulumEngine.migrateState(state);
    }
    if (state.winScore == null) {
      state.winScore = Math.min(WIN_SCORE_MAX, Math.max(0, (state.wins || 0) - (state.losses || 0)));
    }
    if (state.perfectQualified == null) state.perfectQualified = false;
    if (state.perfectRolledThisStage == null) state.perfectRolledThisStage = false;
    if (state.megaChecked == null) state.megaChecked = false;
    if (state.overdose == null) state.overdose = 0;
    if (state.proteinRemainder == null) {
      state.proteinRemainder = state._proteinBank || 0;
    }
    if (state.proteinPowerUp == null) state.proteinPowerUp = 0;
    if (state.boostCareDown == null) state.boostCareDown = Math.min(4, state.calls || 0);
    if (state.satietyFilled == null) state.satietyFilled = state.hunger || 0;
    if (state.sleptContinuously == null) state.sleptContinuously = 0;
    if (state.lifespanElapsed == null) state.lifespanElapsed = false;
    if (state.oldAgeMistakes == null) state.oldAgeMistakes = 0;
    if (state.callResolved == null) state.callResolved = false;
    if (state.lightsCallResolved == null) state.lightsCallResolved = false;
    if (state.healProgress == null) state.healProgress = 0;
    if (state.awakeInStage == null) state.awakeInStage = 0;
    if (!state.stageResults) state.stageResults = [];
    if (state.awakeUntil == null) state.awakeUntil = 0;
    if (state.hungerFreezeUntil == null) state.hungerFreezeUntil = 0;
    if (state.dm20TagRound == null) state.dm20TagRound = 0;
    if (state.stageTrainOk == null) state.stageTrainOk = 0;
    if (state.stageWins == null) state.stageWins = 0;
    if (state.stageLosses == null) state.stageLosses = 0;
    if (state.sleepCalledTonight == null) state.sleepCalledTonight = false;
    if (state.cpuPlayerInitiates == null) state.cpuPlayerInitiates = true;
    if (state.emptyCallSince == null && state.emptySince != null) state.emptyCallSince = state.emptySince;
    // Official device is real-time. Old builds defaulted to 60x, which
    // starved pets in minutes. One-shot: 60 or missing → 1, then flag.
    // Already-migrated saves keep a debug rate (including 60) the user set.
    if (!state.speedMigrated) {
      if (state.speed == null || state.speed === 60) state.speed = 1;
      state.speedMigrated = true;
    }
    // Existing saves already ran (and could hatch) without a required SET.
    // Only brand-new eggs (clockInitialized: false in defaultState) wait.
    if (state.clockInitialized == null) state.clockInitialized = true;
    if (!state.clockSet) state.clockSet = { on: false, h24: 0, min: 0 };
    applySpeciesCare(state, { migrate: true });
    if (state.evoDueAt == null) {
      var m = mon(state);
      var mins = timeInStage(state) / 60;
      if (m && m.lifespanMax != null && mins >= m.lifespanMax) {
        // Already past the official window: evolve on the next tick.
        state.evoDueAt = mins;
      } else if (m && m.lifespanMin != null && mins >= m.lifespanMin) {
        // Already inside the window (old flat timer): due now.
        state.evoDueAt = mins;
      } else {
        rollEvoDueAt(state);
      }
    }
    if (isDm20(state)) dm20MigrateSchema2(state);
    return state;
  }

  /* ---- v223 DM20 Phase 2B: two pets on one device (schema 2) ----------
     js/devices/dm20/slots.js keeps one pet "in focus" on the top level so
     the single-pet code runs on it; slots[0] / slots[1] are the left and
     right pets. Shared on the device: clock, poop (cap 4), album, steps.
     1997 saves never reach this code (isDm20 is false for them). */
  var DS = deviceModule('Dm20Slots', './devices/dm20/slots.js');
  // v224 DM20 Phase 2C: Colosseum / Album / Copymon / Jogress (device-level).
  var DC = deviceModule('Dm20Colosseum', './devices/dm20/colosseum.js');
  var DM20_STAGE_RANK = { egg: 0, baby1: 1, baby2: 2, rookie: 3, champion: 4, ultimate: 5, mega: 6, super: 7 };
  var DM20_VIEWS = { both: 1, left: 1, right: 1 };

  function isDm20Dual(state) {
    return !!(DS && state && state.schema >= 2 && state.slots && isDm20(state));
  }
  function slotAlive(s) { return !!(s && s.mon && !s.dead); }
  function slotRank(s) {
    var m = s && data.MONSTERS[s.mon];
    return m ? (DM20_STAGE_RANK[m.stage] || 0) : 0;
  }
  function dm20Pet(state, idx) {
    if (!isDm20Dual(state)) return idx === 0 ? state : null;
    return DS.petView(state, idx);
  }
  function dm20HasTwo(state) {
    return isDm20Dual(state) && slotAlive(DS.slot(state, 0)) && slotAlive(DS.slot(state, 1));
  }
  function dm20SecondSlotFree(state) {
    return isDm20Dual(state) && !slotAlive(DS.slot(state, 1));
  }
  function dm20Sync(state) { if (isDm20Dual(state)) DS.sync(state); return state; }
  function dm20Focus(state, idx) {
    if (isDm20Dual(state) && slotAlive(DS.slot(state, idx))) DS.focus(state, idx);
    return state;
  }
  /* Focus the pet the current view shows ('right' → slot 1 when it lives). */
  function dm20ApplyView(state) {
    if (!isDm20Dual(state)) return state;
    var idx = (state.activeView === 'right' && slotAlive(DS.slot(state, 1))) ? 1 : 0;
    if (!slotAlive(DS.slot(state, idx))) idx = 1 - idx;
    if (slotAlive(DS.slot(state, idx))) DS.focus(state, idx);
    DS.sync(state);
    return state;
  }
  function dm20UpdateUnlock(state) {
    if (!isDm20Dual(state) || state.secondEggUnlocked) return;
    if (slotRank(DS.slot(state, 0)) >= DM20_STAGE_RANK.rookie) state.secondEggUnlocked = true;
  }

  /* Idempotent v1 → v2 upgrade of a DM20 save. The single pet becomes
     slots[0], slots[1] = null, view 'left'. The top level always wins for
     the focused slot, so a v2 save loaded twice gives the same state. */
  function dm20MigrateSchema2(state) {
    if (!DS || !state) return state;
    if (!(state.schema >= 2) || !state.slots) {
      if (!state.dm20Shell && root.Devices && root.Devices.profileFor) {
        try {
          var p = root.Devices.profileFor(state);
          if (p && p.family === 'dm20' && p.id) state.dm20Shell = p.id;
        } catch (eP) {}
      }
      if (!state.dm20Shell) state.dm20Shell = 'dm20-zuba';
      state.deviceFamily = 'dm20';
      state.schema = 2;
      state.dm20Focus = 0;
      state.slots = [null, null];
      state.activeView = 'left';
      state.secondEggUnlocked = false;
    }
    while (state.slots.length < 2) state.slots.push(null);
    if (state.slots.length > 2) state.slots.length = 2;
    if (state.dm20Focus !== 0 && state.dm20Focus !== 1) state.dm20Focus = 0;
    state.deviceFamily = 'dm20';
    DS.sync(state);
    if (!DM20_VIEWS[state.activeView]) state.activeView = 'left';
    if (state.activeView === 'both' && !dm20HasTwo(state)) state.activeView = 'left';
    if (typeof state.secondEggUnlocked !== 'boolean') state.secondEggUnlocked = false;
    dm20UpdateUnlock(state);
    if (DC) DC.ensureDevice(state);
    return state;
  }

  /* One 60 s grid step for both pets. Each pet runs the normal DM20 simStep
     (own evolution timer, hunger / strength, calls, sleep, DP, poop timer);
     the piles go into the shared counter. The pile that reaches the cap of 4
     injures every awake pet once; then no more piles until a flush. */
  function dm20DualStep(state, step, opts) {
    var r = { evolved: false, died: false };
    var f0 = DS.focusIdx(state);
    var wasAlive0 = slotAlive(DS.slot(state, 0));
    var wasAlive1 = slotAlive(DS.slot(state, 1));
    var mon0 = DS.slot(state, 0) && DS.slot(state, 0).mon;
    var mon1 = DS.slot(state, 1) && DS.slot(state, 1).mon;
    var cap = poopCapOf(state);
    var capBy = -1, ran = [], i;
    for (i = 0; i < 2; i++) {
      if (!slotAlive(DS.slot(state, i))) continue;
      DS.focus(state, i);
      var before = state.poop || 0;
      var ri = simStep(state, step, opts);
      ran.push(i);
      if (before < cap && (state.poop || 0) >= cap) capBy = i;
      if (ri && ri.evolved) r.evolved = true;
    }
    if (capBy >= 0) {
      for (i = 0; i < ran.length; i++) {
        if (ran[i] === capBy) continue;
        DS.focus(state, ran[i]);
        if (!state.dead && !state.sleeping) injure(state, 'poop');
      }
    }
    var a0 = slotAlive(DS.slot(state, 0)), a1 = slotAlive(DS.slot(state, 1));
    if (wasAlive0 && !a0 && a1) {
      // The left pet just died: the survivor moves to the left (focus 0) and the
      // dead one becomes the right-hand grave.
      DS.focus(state, 1);
      DS.swapSlots(state);
      state.activeView = 'left';
      r.petDied = 0;
      r.petDiedMon = mon0 || (DS.slot(state, 1) && DS.slot(state, 1).mon) || null;
      DS.sync(state);
      return r;
    }
    if (wasAlive1 && a0 && !a1) {
      DS.focus(state, 0);
      if (state.activeView !== 'left') state.activeView = 'left';
      r.petDied = 1;
      r.petDiedMon = mon1 || (DS.slot(state, 1) && DS.slot(state, 1).mon) || null;
      DS.sync(state);
      return r;
    }
    if ((wasAlive0 || wasAlive1) && !a0 && !a1) {
      DS.focus(state, 0);
      r.died = true;
      DS.sync(state);
      return r;
    }
    DS.focus(state, f0);
    return r;
  }

  /* C on the idle screen: left → both → right → left with two pets (official
     Bandai Ver.20th manual / Humulos); left → right (? EGG / grave) → left
     with one. Locked before Rookie. */
  function dm20CycleView(state) {
    if (!isDm20Dual(state) || !state.secondEggUnlocked) return null;
    var v = state.activeView || 'left';
    if (dm20HasTwo(state)) v = v === 'left' ? 'both' : (v === 'both' ? 'right' : 'left');
    else v = v === 'right' ? 'left' : 'right';
    state.activeView = v;
    dm20ApplyView(state);
    return v;
  }

  /* Pets on screen: indexes the menus act on. */
  function dm20OnScreen(state) {
    if (!isDm20Dual(state)) return [0];
    var v = state.activeView, out = [];
    if (v === 'both') {
      if (slotAlive(DS.slot(state, 0))) out.push(0);
      if (slotAlive(DS.slot(state, 1))) out.push(1);
      return out;
    }
    if (v === 'right') return slotAlive(DS.slot(state, 1)) ? [1] : [];
    return slotAlive(DS.slot(state, 0)) ? [0] : [];
  }
  function dm20WithPet(state, idx, fn) {
    if (!isDm20Dual(state)) return idx === 0 ? fn(state, 0) : null;
    if (!slotAlive(DS.slot(state, idx))) return null;
    var f0 = DS.focusIdx(state);
    DS.focus(state, idx);
    var out = fn(state, idx);
    DS.focus(state, f0);
    DS.sync(state);
    return out;
  }
  function dm20ForEachOnScreen(state, fn) {
    var out = [];
    if (!isDm20Dual(state)) { out.push(fn(state, 0)); return out; }
    var idxs = dm20OnScreen(state);
    var f0 = DS.focusIdx(state);
    for (var i = 0; i < idxs.length; i++) {
      DS.focus(state, idxs[i]);
      var r = fn(state, idxs[i]);
      if (r && typeof r === 'object') r.slot = idxs[i];
      out.push(r);
    }
    DS.focus(state, f0);
    DS.sync(state);
    return out;
  }
  function dm20Pick(list) {
    var i;
    for (i = 0; i < list.length; i++) if (list[i] && list[i].ok && !list[i].refused && !list[i].needMore) return list[i];
    for (i = 0; i < list.length; i++) if (list[i] && list[i].ok) return list[i];
    return list[0] || { ok: false, reason: 'none' };
  }
  function dm20Wrap(list) {
    var p = dm20Pick(list), o = {};
    for (var k in p) if (Object.prototype.hasOwnProperty.call(p, k)) o[k] = p[k];
    o.results = list;
    return o;
  }
  /* Feed whichever pet(s) are on screen ('both' feeds both at once). */
  function dm20Feed(state, kind) {
    return dm20Wrap(dm20ForEachOnScreen(state, function (s) {
      var m = mon(s);
      if (!m || m.stage === 'egg') return { ok: false, reason: 'egg' };
      if (s.dead) return { ok: false, reason: 'dead' };
      if (s.sleeping) return { ok: false, reason: 'asleep' };
      return kind === 'protein' ? feedProtein(s) : feedMeat(s);
    }));
  }
  /* LIGHTS On / Off for the pet(s) on screen. */
  function dm20Light(state, sel) {
    return dm20Wrap(dm20ForEachOnScreen(state, function (s) { return confirmDm20Light(s, sel); }));
  }
  /* Medical: heals whichever on-screen pet is injured.
     v319: aggregate per-slot results explicitly so a mixed outcome (one pet cured,
     one pet still needMore) never gets masked as fully cured by dm20Pick(). */
  function dm20Heal(state) {
    var list = dm20ForEachOnScreen(state, function (s) {
      if (!s.injured) return { ok: false, reason: 'healthy' };
      return heal(s);
    });
    var anyOk = false, anyNeedMore = false, maxRem = 0;
    var healedSlots = [], needMoreSlots = [], treatedSlots = [];
    for (var i = 0; i < list.length; i++) {
      var r = list[i];
      if (r && r.ok) {
        anyOk = true;
        treatedSlots.push(r.slot);
        if (r.needMore) {
          anyNeedMore = true;
          needMoreSlots.push(r.slot);
          if ((r.remaining || 0) > maxRem) maxRem = r.remaining || 0;
        } else {
          healedSlots.push(r.slot);
        }
      }
    }
    if (!anyOk) {
      return {
        ok: false,
        reason: (list[0] && list[0].reason) || 'healthy',
        needMore: false,
        remaining: 0,
        healedSlots: [],
        needMoreSlots: [],
        treatedSlots: [],
        results: list
      };
    }
    return {
      ok: true,
      needMore: anyNeedMore,
      remaining: anyNeedMore ? maxRem : 0,
      healedSlots: healedSlots,
      needMoreSlots: needMoreSlots,
      treatedSlots: treatedSlots,
      results: list
    };
  }
  function dm20AllAsleep(state) {
    var idxs = dm20OnScreen(state);
    if (!idxs.length) return false;
    for (var i = 0; i < idxs.length; i++) {
      var p = DS ? DS.slot(state, idxs[i]) : state;
      if (!p || !p.sleeping) return false;
    }
    return true;
  }
  /* Tag training needs both pets on screen and both old enough. */
  function dm20CanTagTrain(state) {
    if (!dm20HasTwo(state) || state.activeView !== 'both') return false;
    var p0 = DS.petView(state, 0), p1 = DS.petView(state, 1);
    if (!p0 || !p1 || p0.sleeping || p1.sleeping) return false;
    return canTrain(p0) && canTrain(p1);
  }
  /* 2-pet tag training result: BOTH pets get effort (+1 training, win or
     lose), strength on a win and the weight loss. A cancel never gets here. */
  function dm20TagTrainBoth(state, hits) {
    if (!dm20HasTwo(state)) return finishDm20TagTraining(state, hits);
    var round = DS.slot(state, 0).dm20TagRound || 0;
    var f0 = DS.focusIdx(state), list = [];
    for (var i = 0; i < 2; i++) {
      DS.focus(state, i);
      state.dm20TagRound = round;
      var r = finishDm20TagTraining(state, hits);
      if (r) r.slot = i;
      list.push(r);
    }
    DS.focus(state, f0);
    DS.sync(state);
    var o = dm20Wrap(list);
    o.success = !!(list[0] && list[0].success);
    o.both = true;
    return o;
  }
  /* Shared blanket: both tucked in (sleeping && !lights) and no poop on the glass. */
  function dm20BlanketMode(state) {
    if (!isDm20Dual(state)) return (state && state.sleeping && !state.lights) ? 'individual' : 'none';
    var a = DS.slot(state, 0), b = DS.slot(state, 1);
    var sa = slotAlive(a) && a.sleeping && !a.lights, sb = slotAlive(b) && b.sleeping && !b.lights;
    if (sa && sb && !(state.poop > 0)) return 'shared';
    if (sa || sb) return 'individual';
    return 'none';
  }
  /* CALL lights when either pet has a live call. */
  function dm20AnyCallLit(state) {
    if (!isDm20Dual(state)) return isCallLit(state);
    for (var i = 0; i < 2; i++) {
      var p = DS.slot(state, i);
      if (!slotAlive(p)) continue;
      if (isCallLit(p === state ? state : DS.petView(state, i))) return true;
    }
    return false;
  }
  /* A+B on the "? EGG" / grave screen: hatch the second egg into slots[1]
     (1-minute hatch, DM20 rules for Ver.1-5 and DM20 eggs alike). */
  function dm20HatchSecond(state, version, special) {
    if (!isDm20Dual(state)) return { ok: false, reason: 'not-dm20' };
    if (!state.secondEggUnlocked) return { ok: false, reason: 'locked' };
    if (slotAlive(DS.slot(state, 1))) return { ok: false, reason: 'occupied' };
    if (DS.focusIdx(state) !== 0) DS.focus(state, 0);
    var s = defaultState(version || 1, special || null);
    var pet = {}, k;
    for (k in s) if (Object.prototype.hasOwnProperty.call(s, k) && !DS.isShared(k)) pet[k] = s[k];
    var g = state.gameTime || 0;
    pet.stageEnteredGame = g;
    pet.lastHungerTick = g;
    pet.lastStrTick = g;
    pet.lastPoopAt = g;
    pet.awakeInStage = 0;
    state.slots[1] = pet;
    albumAdd(state, pet.mon);
    state.activeView = 'both';
    DS.sync(state);
    return { ok: true, mon: pet.mon };
  }

  /* ---- v224 DM20 Phase 2C: Colosseum, Copymon, Jogress -------------
     Pure rules live in js/devices/dm20/colosseum.js (Dm20Colosseum); these
     wrappers bind them to the two-pet save. 1997 never reaches them. */
  function dm20PetCanFight(state, idx) {
    var p = dm20Pet(state, idx);
    return !!(p && slotAlive(p) && canBattle(p));
  }
  /* Tag partners for the pet in focus: the other live pet (Rookie+), then
     each stored Copymon. */
  function dm20TagOptions(state) {
    var out = [];
    if (!DC) return out;
    DC.ensureDevice(state);
    var me = isDm20Dual(state) ? DS.focusIdx(state) : 0;
    var other = 1 - me;
    if (isDm20Dual(state) && dm20HasTwo(state) && slotRank(DS.slot(state, other)) >= DM20_STAGE_RANK.rookie) {
      var op = dm20Pet(state, other);
      out.push({ type: 'pet', idx: other, mon: op.mon, strength: op.strength || 0, label: 'PAIR' });
    }
    for (var i = 0; i < 2; i++) {
      var c = state.copymon[i];
      if (c && c.mon) out.push({ type: 'copymon', idx: i, mon: c.mon, strength: c.strength || 0, label: 'COPY' + (i + 1) });
    }
    return out;
  }
  /* After a Colosseum fight (the pet in focus fought). Updates rounds and the
     S / T record; a Tag battle with a Jogress partner counts toward the 5.
     Returns { round result, jogress: ready info or null }. The Jogress itself
     is applied by dm20ApplyJogress (the UI waits for the fight replay). */
  function dm20ColoFinish(state, kind, round, result, partner) {
    if (!DC) return null;
    var won = result === 'win';
    var out = DC.applyResult(state, kind, round, won);
    out.jogress = null;
    if (kind === 'tag' && partner && partner.mon) {
      var j = DC.recordTagBattleForJogress(state, state.mon, partner.mon);
      out.jogressCount = j.count || 0;
      if (j.ready) {
        out.jogress = {
          mode: partner.type === 'pet' ? 'pair' : 'copymon',
          liveIdx: isDm20Dual(state) ? DS.focusIdx(state) : 0,
          copyIdx: partner.type === 'copymon' ? partner.idx : null,
          to: j.to, key: j.key, a: j.a, b: j.b
        };
      }
    }
    return out;
  }
  /* After a DM20 Link battle (single, tag, or other). Updates the focused
     pet's battle record, plus the live partner slot in Tag mode, device S/T
     record, and Tag Jogress counter (triggers Jogress at 5 tag battles). */
  function dm20LinkFinish(state, mode, result, partner) {
    var won = result === 'win';
    var isTag = mode === 'tag';
    recordBattle(state, won ? 'win' : 'loss');
    if (isTag && partner && partner.type === 'pet' && typeof partner.idx === 'number' && isDm20Dual(state)) {
      var curFocus = DS.focusIdx(state);
      if (partner.idx !== curFocus) {
        dm20WithPet(state, partner.idx, function (ps) {
          if (ps && !ps.dead && !ps.injured && (ps.dp || 0) > 0) {
            recordBattle(ps, won ? 'win' : 'loss');
          }
        });
      }
    }
    var out = { mode: mode || 'single', won: won, jogress: null, jogressCount: 0, record: null };
    if (DC) {
      DC.ensureDevice(state);
      var rec = state.record;
      var cap999 = function (n) { return n > 999 ? 999 : (n < 0 ? 0 : n); };
      if (isTag) {
        rec.tagBattles = cap999((rec.tagBattles | 0) + 1);
        if (won) rec.tagWins = cap999((rec.tagWins | 0) + 1);
      } else {
        rec.singleBattles = cap999((rec.singleBattles | 0) + 1);
        if (won) rec.singleWins = cap999((rec.singleWins | 0) + 1);
      }
      out.record = rec;
      if (isTag && partner && partner.mon) {
        var j = DC.recordTagBattleForJogress(state, state.mon, partner.mon);
        out.jogressCount = j.count || 0;
        if (j.ready) {
          out.jogress = {
            mode: partner.type === 'pet' ? 'pair' : 'copymon',
            liveIdx: isDm20Dual(state) ? DS.focusIdx(state) : 0,
            copyIdx: partner.type === 'copymon' ? partner.idx : null,
            to: j.to, key: j.key, a: j.a, b: j.b
          };
        }
      }
    }
    return out;
  }
  function dm20ApplyJogress(state, info) {
    if (!DC || !info || !info.to) return { ok: false };
    var res;
    if (info.mode === 'pair') {
      if (!dm20HasTwo(state)) return { ok: false, reason: 'pair-gone' };
      res = DC.findJogressResult(DS.slot(state, 0).mon, DS.slot(state, 1).mon);
    } else {
      var live = dm20Pet(state, info.liveIdx === 1 ? 1 : 0);
      DC.ensureDevice(state);
      var cm = state.copymon[info.copyIdx === 1 ? 1 : 0];
      res = (live && slotAlive(live) && cm) ? DC.findJogressResult(live.mon, cm.mon) : null;
    }
    if (!res || res.to !== info.to) return { ok: false, reason: 'not-pair' };
    var from = (info.mode === 'pair') ? DS.slot(state, 0).mon : dm20Pet(state, info.liveIdx === 1 ? 1 : 0).mon;
    var r = DC.applyJogress(state, info, {
      evolve: function (idx, to, reason) {
        if (isDm20Dual(state)) dm20WithPet(state, idx, function (s) { evolveTo(s, to, reason); });
        else evolveTo(state, to, reason);
      },
      clearSlot: function (idx) {
        if (!isDm20Dual(state)) return;
        DS.focus(state, 0);
        state.slots[idx === 0 ? 0 : 1] = null;
        state.activeView = 'left';
        DS.sync(state);
      }
    });
    r.from = from;
    if (isDm20Dual(state)) dm20ApplyView(state);
    return r;
  }
  /* Album COPY tab: copy pet idx (Rookie+) into the stock. */
  function dm20CopyPet(state, petIdx, slotIdx) {
    if (!DC) return { ok: false };
    var cm = DC.makeCopymonFromSlot(dm20Pet(state, petIdx));
    if (!cm) return { ok: false, reason: 'too-young' };
    return DC.addCopymon(state, cm, slotIdx);
  }
  function dm20CopyLink(state, slotIdx) {
    if (!DC) return { ok: false };
    var cm = DC.makeCopymonFromLink(state.lastLinkFoe);
    if (!cm) return { ok: false, reason: 'no-link' };
    return DC.addCopymon(state, cm, slotIdx);
  }

  root.Engine = {
    defaultState: defaultState,
    tick: tick,
    feedMeat: feedMeat,
    feedProtein: feedProtein,
    finishTraining: finishTraining,
    finishDm20Training: finishDm20Training,
    dm20TrainTier: dm20TrainTier,
    dm20TagPattern: dm20TagPattern,
    finishDm20TagTraining: finishDm20TagTraining,
    DM20_TAG_PATTERNS: DM20_TAG_PATTERNS,
    isDm20: isDm20,
    dm20PoopIntervalMs: dm20PoopIntervalMs,
    DM20_POOP_MIN: D20.DM20_POOP_MIN,
    DM20_EVO_MIN: D20.DM20_EVO_MIN,
    DM20_CALL_TIMEOUT: DM20_CALL_TIMEOUT,
    DM20_POOP_CAP: DM20_POOP_CAP,
    advanceGrid: advanceGrid,
    SIM_GRID: SIM_GRID,
    noteTrainingOpened: noteTrainingOpened,
    cancelTraining: cancelTraining,
    flush: flush,
    toggleLights: toggleLights,
    setLights: setLights,
    confirmDm20Light: confirmDm20Light,
    isDm20: isDm20,
    dm20PoopIntervalMs: dm20PoopIntervalMs,
    DM20_POOP_MIN: D20.DM20_POOP_MIN,
    DM20_EVO_MIN: D20.DM20_EVO_MIN,
    DM20_CALL_TIMEOUT: DM20_CALL_TIMEOUT,
    DM20_POOP_CAP: DM20_POOP_CAP,
    heal: heal,
    recordBattle: recordBattle,
    canBattle: canBattle,
    canTrain: canTrain,
    tryJogress: tryJogress,
    injure: injure,
    addTagWin: addTagWin,
    jogressPartners: jogressPartners,
    status: status,
    hatchIfEggSelect: hatchIfEggSelect,
    tryEvolve: tryEvolve,
    timeInStage: timeInStage,
    clockHour: clockHour,
    clockSeconds: clockSeconds,
    runningClockSeconds: runningClockSeconds,
    isClockSet: isClockSet,
    beginClockSet: beginClockSet,
    adjustClockSet: adjustClockSet,
    confirmClockSet: confirmClockSet,
    applyClockJump: applyClockJump,
    eggHatchMinutes: eggHatchMinutes,
    isSleepHoursAt: isSleepHoursAt,
    ageDays: ageDays,
    winRate: winRate,
    mon: mon,
    isSleepHours: isSleepHours,
    disturbSleep: disturbSleep,
    asleepInDark: asleepInDark,
    DISTURB_AWAKE_SEC: DISTURB_AWAKE_SEC,
    CALL_TIMEOUT: CALL_TIMEOUT,
    LIGHTS_CALL_TIMEOUT: LIGHTS_CALL_TIMEOUT,
    VER1_LIGHTS_CALL_TIMEOUT: VER1_LIGHTS_CALL_TIMEOUT,
    VER1_HATCH_MIN: VER1_HATCH_MIN,
    lightsCallTimeout: lightsCallTimeout,
    isVer1Brick: isVer1Brick,
    is1997Brick: is1997Brick,
    BRICK97_HATCH_MIN: BRICK97_HATCH_MIN,
    BRICK97_LIGHTS_CALL_TIMEOUT: BRICK97_LIGHTS_CALL_TIMEOUT,
    HUNGER_FREEZE_SEC: HUNGER_FREEZE_SEC,
    MAX_CATCHUP: Infinity, // v32: no cap (whole closed period simulated on SIM_GRID)
    STARVE_DEATH: STARVE_DEATH,
    INJURY_DEATH: INJURY_DEATH,
    OVERFEED_LOCK: OVERFEED_LOCK,
    DP_REFILL_SEC: DP_REFILL_SEC,
    DM20_DP_REFILL_SEC: DM20_DP_REFILL_SEC,
    DM20_DP_BY_STAGE: DM20_DP_BY_STAGE,
    DM20_NAP_SEC: DM20_NAP_SEC,
    POOP_INTERVAL: POOP_INTERVAL,
    poopCapOf: poopCapOf,
    dpRefillSec: dpRefillSec,
    cycleSec: cycleSec,
    MAX_INJURIES: MAX_INJURIES,
    isCallLit: dm20AnyCallLit,
    enhancement: enhancement,
    rollPerfect: rollPerfect,
    rollBattleInjury: rollBattleInjury,
    rollEvoDueAt: rollEvoDueAt,
    migrateState: migrateState,
    // v223 DM20 Phase 2B (two pets, schema 2)
    isDm20Dual: isDm20Dual,
    dm20Pet: dm20Pet,
    dm20HasTwo: dm20HasTwo,
    dm20SecondSlotFree: dm20SecondSlotFree,
    dm20Sync: dm20Sync,
    dm20Focus: dm20Focus,
    dm20ApplyView: dm20ApplyView,
    dm20CycleView: dm20CycleView,
    dm20OnScreen: dm20OnScreen,
    dm20WithPet: dm20WithPet,
    dm20ForEachOnScreen: dm20ForEachOnScreen,
    dm20Feed: dm20Feed,
    dm20Light: dm20Light,
    dm20Heal: dm20Heal,
    dm20AllAsleep: dm20AllAsleep,
    dm20CanTagTrain: dm20CanTagTrain,
    dm20TagTrainBoth: dm20TagTrainBoth,
    dm20BlanketMode: dm20BlanketMode,
    dm20HatchSecond: dm20HatchSecond,
    dm20MigrateSchema2: dm20MigrateSchema2,
    // v224 DM20 Phase 2C
    dm20PetCanFight: dm20PetCanFight,
    dm20TagOptions: dm20TagOptions,
    dm20ColoFinish: dm20ColoFinish,
    dm20LinkFinish: dm20LinkFinish,
    dm20ApplyJogress: dm20ApplyJogress,
    dm20CopyPet: dm20CopyPet,
    dm20CopyLink: dm20CopyLink,
    applySpeciesCare: applySpeciesCare,
    nextCpuInitiator: nextCpuInitiator,
    evolveTo: evolveTo
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.Engine;
})(typeof globalThis !== 'undefined' ? globalThis : this);
