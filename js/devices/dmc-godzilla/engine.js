/**
 * Digital Monster COLOR Godzilla 70th Edition — standalone rules engine.
 * Completely independent from js/engine.js, dm1997, and dm20.
 * Implements:
 *  - Official evolution timers (8s -> 10m -> 12h -> 24h -> 36h -> 48h -> 48h)
 *  - 4-tier G-Cells meter (0..472, persists across evolution) & exact +/- deltas
 *  - 15% G-Cell Fragment death drop on 7 eligible species + Fragment reincarnation
 *  - Complete 34-character evolution tree (with Area 7 unlock, G-Cell tiers, Fragment gates)
 *  - Two-phase training (Phase 1 Anti-G Weapons 5 hits; Phase 2 M.O.G.E.R.A. mash)
 *  - 10 Quest Areas (Area 1-9 + Area F) + unlocks
 *  - Scheduled Random Encounters (8 Time Groups x 8 Opponent Groups)
 * Strictly ES5 classic script.
 */
(function (root) {
  'use strict';

  function dataMod() {
    if (root.DmgzData) return root.DmgzData;
    if (typeof module !== 'undefined' && module.exports && typeof require === 'function') {
      try { return require('./data.js'); } catch (e) { return null; }
    }
    return null;
  }

  var MAX_CATCHUP_SEC = 7 * 86400;
  var SIM_STEP_SEC = 60;
  var WAKE_HOUR = 8;
  var CALL_CARE_TIMEOUT = 600;       // 10 min
  var CALL_SLEEP_TIMEOUT = 3600;     // 60 min
  var SLEEP_RECOVER_SEC = 4 * 3600;  // Godzilla: Bandai p.20 + Humulos DMGZ
  var WAKE_CARE_SEC = 600;           // 10 min temporary wake for care
  var INJURED_DEATH_SEC = 6 * 3600;  // 6 consecutive hours injured
  var EMPTY_DEATH_SEC = 12 * 3600;   // 12 consecutive hours empty hunger/strength
  var ENCOUNTER_EXPIRE_SEC = 600;    // 10 min encounter call window

  function clamp(n, a, b) { return n < a ? a : n > b ? b : n; }
  function mod86400(x) { return ((x % 86400) + 86400) % 86400; }

  function defaultDmgzBucket() {
    return {
      gCells: 0,
      gTier: 1,
      fromFragment: false,
      traited: false,
      pendingFragment: false,
      pendingTraited: false,
      proteinOverdoses: 0,
      proteinFed: 0,
      meatOverfeedCount: 0,
      hungerOverfeedBuffer: 0,
      hungerOverfeedActive: false,
      injuriesInForm: 0,
      healDoses: 0,
      injuredSince: null,
      emptySince: null,
      hungerAccum: 0,
      strengthAccum: 0,
      poopAccum: 0,
      ageAccum: 0,
      callHungerAt: null,
      callStrengthAt: null,
      callLightsAt: null,
      callHungerMissed: false,
      callStrengthMissed: false,
      callLightsMissed: false,
      inSleepCycle: false,
      area7Cleared: false,
      questCleared: {},
      unlockedBgs: {},
      activeBg: 'gcell',
      album: {},
      encIdx: 0,
      encLastSlotKey: '',
      encounter: null,
      coldMode: false,
      linkBattles: 0,
      linkWins: 0,
      linkDmcBattles: 0,
      evoPendingDeathCheck: false,
      lastEvoAt: 0
    };
  }

  function defaultState(eggKind, opts) {
    opts = opts || {};
    var D = dataMod();
    var sh = D ? D.shellByEgg(eggKind) : { id: 'dmc-gz-black', eggKind: 'dmgz_egg_black' };
    var now = opts.now || Date.now();
    var d = new Date(now);
    var secOfDay = d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds();
    var gz = defaultDmgzBucket();
    if (opts.fromFragment) gz.fromFragment = true;
    if (opts.traited) gz.traited = true;

    return {
      family: 'dmc-godzilla',
      deviceFamily: 'dmc-godzilla',
      deviceId: sh.id,
      eggKind: sh.eggKind,
      version: 'gz70',
      mon: gz.fromFragment ? 'dmgz_frag' : 'dmgz_egg',
      stage: 'egg',
      age: 0,
      weight: 5,
      hunger: 0,
      strength: 0,
      dp: 0,
      dpMax: 0,
      poop: 0,
      lights: true,
      sleeping: false,
      injured: false,
      dead: false,
      careMistakes: 0,
      train: 0,
      battles: 0,
      wins: 0,
      losses: 0,
      last15: [],
      clockOffset: secOfDay,
      clockSyncOffset: secOfDay,
      clockAnchor: { value: secOfDay, at: now },
      clockInitialized: true,
      gameTime: 0,
      lastReal: now,
      speed: 1,
      speedMigrated: true,
      stageEnteredGame: 0,
      evoDueAt: D ? D.STAGE_HOURS.egg : (8 / 3600),
      lastDayIdx: Math.floor(secOfDay / 86400),
      wakeUntilGame: 0,
      soundMuted: false,
      dmgz: gz
    };
  }

  var LEGACY_DMC_BG_MAP = {
    dm1997_v1: 'dmgz_bg_ver1',
    dm1997_v2: 'dmgz_bg_ver2',
    dm1997_v3: 'dmgz_bg_ver3',
    dm1997_v4: 'dmgz_bg_ver4',
    dm1997_v5: 'dmgz_bg_ver5'
  };

  function migrateLegacyDmcBgKeys(gz) {
    if (!gz || typeof gz !== 'object') return;
    if (gz.unlockedBgs && typeof gz.unlockedBgs === 'object') {
      for (var oldK in LEGACY_DMC_BG_MAP) {
        if (Object.prototype.hasOwnProperty.call(gz.unlockedBgs, oldK)) {
          if (gz.unlockedBgs[oldK]) gz.unlockedBgs[LEGACY_DMC_BG_MAP[oldK]] = true;
          delete gz.unlockedBgs[oldK];
        }
      }
    }
    if (gz.activeBg && LEGACY_DMC_BG_MAP[gz.activeBg]) {
      gz.activeBg = LEGACY_DMC_BG_MAP[gz.activeBg];
    }
  }

  function migrateState(state) {
    if (!state || typeof state !== 'object') return defaultState('dmgz_egg_black');
    var D = dataMod();
    state.family = 'dmc-godzilla';
    state.deviceFamily = 'dmc-godzilla';
    if (!state.deviceId) {
      var sh = D ? D.shellByEgg(state.eggKind) : { id: 'dmc-gz-black', eggKind: 'dmgz_egg_black' };
      state.deviceId = sh.id;
      state.eggKind = sh.eggKind;
    }
    if (!state.dmgz || typeof state.dmgz !== 'object') state.dmgz = defaultDmgzBucket();
    var def = defaultDmgzBucket();
    for (var k in def) {
      if (typeof state.dmgz[k] === 'undefined') state.dmgz[k] = def[k];
    }
    if (!Array.isArray(state.last15)) state.last15 = [];
    if (typeof state.dmgz.ageAccum !== 'number' || !isFinite(state.dmgz.ageAccum) || state.dmgz.ageAccum < 0) {
      state.dmgz.ageAccum = 0;
    }
    migrateLegacyDmcBgKeys(state.dmgz);
    if (state.dmgz.backup && state.dmgz.backup.gz) {
      migrateLegacyDmcBgKeys(state.dmgz.backup.gz);
    }
    if (state.dmgz.album && state.dmgz.album.dmgz_wargreymon_g) {
      state.dmgz.unlockedBgs.dmgz_bg_wargreymon_gerosion = true;
    }
    if (D) {
      state.dmgz.gCells = D.clampGCells(state.dmgz.gCells);
      state.dmgz.gTier = D.gCellsTier(state.dmgz.gCells);
    }
    return state;
  }

  function clockSeconds(state) {
    return mod86400((state.clockOffset || 0) + (state.gameTime || 0));
  }

  function addGCells(state, delta) {
    var D = dataMod();
    if (!state || !state.dmgz || !D) return 0;
    state.dmgz.gCells = D.clampGCells((state.dmgz.gCells || 0) + (delta || 0));
    state.dmgz.gTier = D.gCellsTier(state.dmgz.gCells);
    return state.dmgz.gCells;
  }

  function winRatio(state) {
    if (!state) return 0;
    // Humulos DMGZ/DMC FAQ & nhoko digicolor.html: win ratio uses all lifetime battles
    // (wins / (wins + losses), persisted across evolutions), not the 1997/DM20 last-15 window.
    var tot = (state.wins || 0) + (state.losses || 0);
    if (tot > 0) return Math.round(((state.wins || 0) * 100) / tot);
    var list = Array.isArray(state.last15) ? state.last15 : [];
    if (list.length > 0) {
      var w = 0;
      for (var i = 0; i < list.length; i++) if (list[i]) w++;
      return Math.round((w * 100) / list.length);
    }
    return 0;
  }

  function recordCareMistake(state) {
    var D = dataMod();
    state.careMistakes = (state.careMistakes || 0) + 1;
    if (D) addGCells(state, D.GCELL.DELTA.careMistake);
  }

  function currentMon(state) {
    var D = dataMod();
    if (!D || !state) return null;
    return D.monster(state.mon);
  }

  function isSleepWindow(state, mon) {
    if (!mon || mon.sleepHour == null) return false;
    var h = Math.floor(clockSeconds(state) / 3600);
    if (mon.sleepHour === 0) return h >= 0 && h < WAKE_HOUR;
    return h >= mon.sleepHour || h < WAKE_HOUR;
  }

  function isAsleep(state) {
    if (!state || state.dead || state.stage === 'egg' || (state.dmgz && state.dmgz.coldMode)) return false;
    if (state.sleeping) return true;
    // Shared js/ui.js clears state.sleeping when state.injured (1997/DM20 rule),
    // but Godzilla monsters remain in their sleep cycle (gz.inSleepCycle) until wake-up.
    return !!(state.dmgz && state.dmgz.inSleepCycle);
  }

  function asleepInDark(state) {
    return isAsleep(state) && !state.lights;
  }

  function enterForm(state, monId, preserveStats) {
    var D = dataMod();
    var m = D ? D.monster(monId) : null;
    if (!m) return false;
    var gz = state.dmgz;
    state.mon = m.id;
    state.stage = m.stage;
    state.dpMax = m.energy || 0;
    state.dp = state.dpMax;
    state.weight = Math.max(state.weight || 0, m.minWt || 5);
    state.stageEnteredGame = state.gameTime || 0;
    var hrs = D.STAGE_HOURS[m.stage];
    state.evoDueAt = hrs == null ? Infinity : (state.gameTime || 0) / 3600 + hrs;
    gz.album[m.id] = true;
    if (m.id === 'dmgz_wargreymon_g') {
      gz.unlockedBgs.dmgz_bg_wargreymon_gerosion = true;
    }
    gz.lastEvoAt = state.gameTime || 0;

    if (!preserveStats) {
      // Humulos manual: reset per-form counters on evolution; G-Cells & Win Ratio PERSIST!
      state.careMistakes = 0;
      state.train = 0;
      state.battles = 0;
      state.injured = false;
      gz.proteinOverdoses = 0;
      gz.proteinFed = 0;
      gz.meatOverfeedCount = 0;
      gz.hungerOverfeedBuffer = 0;
      gz.hungerOverfeedActive = false;
      gz.injuriesInForm = 0;
      gz.healDoses = 0;
      gz.injuredSince = null;
      gz.emptySince = null;
      gz.hungerAccum = 0;
      gz.strengthAccum = 0;
      gz.poopAccum = 0;
      gz.callHungerAt = null;
      gz.callStrengthAt = null;
      gz.callLightsAt = null;
      gz.callHungerMissed = false;
      gz.callStrengthMissed = false;
      gz.callLightsMissed = false;
      gz.evoPendingDeathCheck = false;
    }
    if (m.stage === 'I') {
      // Real hardware (iB6qfXZjFYc 01:48-02:19, status_big.png U182-U184/U244, Humulos manual):
      // Botamon hatches with hunger=0, strength=0 and immediately lights the Call icon until both > 0.
      state.hunger = 0;
      state.strength = 0;
      state.weight = m.minWt;
      gz.callHungerAt = state.gameTime || 0;
      gz.callStrengthAt = state.gameTime || 0;
      gz.callHungerMissed = false;
      gz.callStrengthMissed = false;
    }
    return true;
  }

  function triggerInjury(state) {
    if (!state || state.dead || state.stage === 'egg') return false;
    var gz = state.dmgz;
    state.injured = true;
    gz.injuriesInForm = (gz.injuriesInForm || 0) + 1;
    if (gz.injuredSince == null) gz.injuredSince = state.gameTime || 0;
    if (gz.injuriesInForm >= 15) {
      triggerDeath(state, Math.random);
      return true;
    }
    return true;
  }

  function triggerDeath(state, rng) {
    var D = dataMod();
    rng = typeof rng === 'function' ? rng : Math.random;
    var gz = state.dmgz;
    var m = currentMon(state);
    state.dead = true;
    state.sleeping = false;
    state.injured = false;
    gz.inSleepCycle = false;
    gz.encounter = null;
    gz.pendingFragment = false;
    gz.pendingTraited = false;
    if (m && D) {
      var r = rng();
      if (m.dropFragment) {
        if (r < D.FRAGMENT_RATE) gz.pendingFragment = true;
        else if (r < D.FRAGMENT_RATE + D.FRAGMENT_RATE) gz.pendingTraited = true;
      } else if (m.stage === 'V' || m.stage === 'VI' || m.stage === 'VI+') {
        if (r < D.TRAITED_RATE) gz.pendingTraited = true;
      }
    }
    return {
      dead: true,
      pendingFragment: !!gz.pendingFragment,
      pendingTraited: !!gz.pendingTraited
    };
  }

  function hatchNext(state, newEggKind) {
    var D = dataMod();
    migrateState(state);
    var gz = state.dmgz;
    var keepAlbum = gz.album || {};
    var keepQuest = gz.questCleared || {};
    var keepBgs = gz.unlockedBgs || {};
    var keepBackup = gz.backup ? rebaseBackup(cloneDeep(gz.backup), 0) : null;
    var keepArea7 = !!gz.area7Cleared;
    var keepBg = gz.activeBg || 'gcell';
    var keepLinkBattles = gz.linkBattles || 0;
    var keepLinkWins = gz.linkWins || 0;
    var keepLinkDmcBattles = gz.linkDmcBattles || 0;
    var useFrag = !!gz.pendingFragment;
    var useTrait = !useFrag && !!gz.pendingTraited;
    var sh = D ? D.shellByEgg(newEggKind || state.eggKind) : { id: state.deviceId, eggKind: state.eggKind };

    var fresh = defaultState(sh.eggKind, {
      now: Date.now(),
      fromFragment: useFrag,
      traited: useTrait
    });
    // Preserve device clock and permanent progression (album, quests, unlocked BGs, lifetime link counts).
    fresh.clockOffset = state.clockOffset;
    fresh.clockSyncOffset = state.clockSyncOffset;
    fresh.clockAnchor = state.clockAnchor;
    fresh.soundMuted = !!state.soundMuted;
    fresh.speed = state.speed || 1;
    if (keepBackup) fresh.dmgz.backup = keepBackup;
    fresh.dmgz.album = keepAlbum;
    fresh.dmgz.questCleared = keepQuest;
    fresh.dmgz.unlockedBgs = keepBgs;
    fresh.dmgz.area7Cleared = keepArea7;
    fresh.dmgz.activeBg = keepBg;
    fresh.dmgz.linkBattles = keepLinkBattles;
    fresh.dmgz.linkWins = keepLinkWins;
    fresh.dmgz.linkDmcBattles = keepLinkDmcBattles;

    // Copy onto existing state object in-place for callers holding reference
    var k;
    for (k in state) delete state[k];
    for (k in fresh) state[k] = fresh[k];
    return state;
  }

  function inRange(val, rngPair) {
    if (!rngPair) return true;
    if (rngPair[0] != null && val < rngPair[0]) return false;
    if (rngPair[1] != null && val > rngPair[1]) return false;
    return true;
  }

  function winRatioEvoChance(wr) {
    if (wr >= 80) return 1.0;
    if (wr >= 60) return 0.5;
    if (wr >= 40) return 0.25;
    return 0.0;
  }

  function matchEvoRule(state, rule) {
    var D = dataMod();
    var gz = state.dmgz;
    var gc = D.gCellsBreakdown(gz.gCells);
    if (typeof rule.frag === 'boolean' && (!!gz.fromFragment) !== rule.frag) return false;
    if (typeof rule.area7 === 'boolean' && (!!gz.area7Cleared) !== rule.area7) return false;
    if (rule.cm && !inRange(state.careMistakes || 0, rule.cm)) return false;
    if (rule.blue && !inRange(gc.blue, rule.blue)) return false;
    if (rule.yellow && !inRange(gc.yellow, rule.yellow)) return false;
    if (rule.red && !inRange(gc.red, rule.red)) return false;
    if (rule.battles != null && (state.battles || 0) < rule.battles) return false;
    return true;
  }

  function evaluateEvolution(state, rng) {
    var D = dataMod();
    rng = typeof rng === 'function' ? rng : Math.random;
    if (!D || !state || state.dead) return null;
    if (state.stage === 'egg') return 'dmgz_botamon';
    var rules = D.EVOLUTIONS[state.mon];
    if (!rules || !rules.length) return null;
    for (var i = 0; i < rules.length; i++) {
      var rule = rules[i];
      if (!matchEvoRule(state, rule)) continue;
      if (rule.battles != null) {
        var wr = winRatio(state);
        var chance = winRatioEvoChance(wr);
        if (chance <= 0 || (chance < 1 && rng() >= chance)) return null;
      }
      if (rule.split && rule.split.length) {
        var idx = Math.floor(rng() * rule.split.length);
        if (idx >= rule.split.length) idx = rule.split.length - 1;
        return rule.split[idx];
      }
      return rule.to;
    }
    return null;
  }

  function advanceEncounterIndex(state) {
    if (!state || !state.dmgz) return;
    state.dmgz.encIdx = ((state.dmgz.encIdx || 0) + 1) % 16;
  }

  function checkScheduledEncounter(state) {
    var D = dataMod();
    var gz = state.dmgz;
    var m = currentMon(state);
    if (!D || !m || state.dead || state.sleeping || gz.coldMode || gz.encounter) return;
    if (m.encTime == null || m.encTime < 0 || m.encOpp == null || m.encOpp < 0) return;
    var times = D.ENCOUNTER_TIMES[m.encTime];
    var opps = D.ENCOUNTER_OPPONENTS[m.encOpp];
    if (!times || !opps) return;
    var sec = clockSeconds(state);
    var curMin = Math.floor(sec / 60);
    var dayIdx = Math.floor(((state.clockOffset || 0) + (state.gameTime || 0)) / 86400);
    var slotKey = dayIdx + ':' + curMin;
    if (gz.encLastSlotKey === slotKey) return;
    if (times.indexOf(curMin) < 0) return;
    gz.encLastSlotKey = slotKey;
    var foeId = opps[(gz.encIdx || 0) % opps.length];
    advanceEncounterIndex(state);
    if (!foeId) return;
    gz.encounter = {
      foe: foeId,
      triggeredAt: state.gameTime || 0,
      expiresAt: (state.gameTime || 0) + ENCOUNTER_EXPIRE_SEC
    };
  }

  function triggerEncounterNow(state, foeId) {
    var D = dataMod();
    migrateState(state);
    var gz = state.dmgz;
    var m = currentMon(state);
    if (!D || !m || state.dead || state.stage === 'egg' || state.stage === 'I' || state.stage === 'II') {
      return { ok: false, reason: 'stage' };
    }
    var foe = foeId;
    if (!foe) {
      var opps = (m.encOpp >= 0 && D.ENCOUNTER_OPPONENTS[m.encOpp]) || D.ENCOUNTER_OPPONENTS[0];
      for (var tries = 0; tries < opps.length; tries++) {
        var cand = opps[(gz.encIdx || 0) % opps.length];
        advanceEncounterIndex(state);
        if (cand) { foe = cand; break; }
      }
      if (!foe) foe = 'dmgz_godzilla_1954';
    }
    gz.encounter = {
      foe: foe,
      triggeredAt: state.gameTime || 0,
      expiresAt: (state.gameTime || 0) + ENCOUNTER_EXPIRE_SEC
    };
    return { ok: true, encounter: gz.encounter };
  }

  function declineEncounter(state) {
    if (!state || !state.dmgz || !state.dmgz.encounter) return { ok: false };
    state.dmgz.encounter = null;
    return { ok: true };
  }

  function simStep(state, dt, rng) {
    var D = dataMod();
    var gz = state.dmgz;
    if (state.dead || gz.coldMode) return;

    state.gameTime = (state.gameTime || 0) + dt;

    // Expire unattended Random Encounter
    if (gz.encounter && state.gameTime >= gz.encounter.expiresAt) {
      gz.encounter = null;
    }

    // Egg hatching (8 seconds)
    if (state.stage === 'egg') {
      if (state.gameTime / 3600 >= (state.evoDueAt || 0)) {
        enterForm(state, 'dmgz_botamon', false);
      }
      return;
    }

    // Age increments +1 for every 24h (86400s) of active post-hatch gameTime (per nhoko:
    // independent of clock/midnight changes, persists across evolution, paused in Cold Mode).
    gz.ageAccum = (gz.ageAccum || 0) + dt;
    while (gz.ageAccum >= 86400) {
      gz.ageAccum -= 86400;
      state.age = (state.age || 0) + 1;
    }

    var m = currentMon(state);
    if (!m) return;

    // Sleep & wake schedule
    var shouldSleep = isSleepWindow(state, m);
    if (shouldSleep && (state.wakeUntilGame || 0) > state.gameTime) {
      shouldSleep = false;
    }
    if (shouldSleep) {
      if (!state.sleeping && !gz.inSleepCycle) {
        gz.sleepContinuousSec = 0;
        if (state.lights) {
          gz.callLightsAt = state.gameTime;
          gz.callLightsMissed = false;
        }
      }
      state.sleeping = true;
      gz.inSleepCycle = true;
      var sleptBefore = gz.sleepContinuousSec || 0;
      gz.sleepContinuousSec = sleptBefore + dt;
      // Full Energy after 4 continuous hours of sleep, regardless of the lights.
      if (sleptBefore < SLEEP_RECOVER_SEC && gz.sleepContinuousSec + 1e-6 >= SLEEP_RECOVER_SEC) {
        if (state.stage !== 'I' && state.stage !== 'II' && state.dpMax > 0) state.dp = state.dpMax;
      }
      if (state.lights && gz.callLightsAt != null && !gz.callLightsMissed &&
          (state.gameTime - gz.callLightsAt) >= CALL_SLEEP_TIMEOUT) {
        gz.callLightsMissed = true;
        recordCareMistake(state);
      }
    } else {
      if (state.sleeping || gz.inSleepCycle) {
        state.sleeping = false;
        gz.inSleepCycle = false;
        state.lights = true;
        gz.callLightsAt = null;
        gz.callLightsMissed = false;
        gz.sleepContinuousSec = 0;
      }
    }

    // Care decay & active timers (paused while sleeping per nhoko digicolor.html & Humulos DMGZ Manual)
    if (state.sleeping) {
      // Shift start timestamps forward by dt so injury (6h), empty-heart (12h), and
      // pending hunger/strength call (10m) timers pause during sleep and resume cleanly at wake-up.
      if (gz.injuredSince != null) gz.injuredSince += dt;
      if (gz.emptySince != null) gz.emptySince += dt;
      if (gz.callHungerAt != null) gz.callHungerAt += dt;
      if (gz.callStrengthAt != null) gz.callStrengthAt += dt;
    } else {
      var lossSec = (m.lossMin || 48) * 60;
      // Overfeed delays only the next hunger drop; buffer pauses during sleep like normal care decay
      var hungerDt = dt;
      if ((gz.hungerOverfeedBuffer || 0) > 0) {
        var used = Math.min(gz.hungerOverfeedBuffer, hungerDt);
        gz.hungerOverfeedBuffer -= used;
        hungerDt -= used;
      }
      gz.hungerAccum = (gz.hungerAccum || 0) + hungerDt;
      while (gz.hungerAccum >= lossSec) {
        gz.hungerAccum -= lossSec;
        gz.hungerOverfeedActive = false;
        if (state.hunger > 0) {
          state.hunger--;
        } else if (gz.callHungerMissed) {
          // Humulos DMGZ Manual: an empty hunger meter calls again each heart-loss cycle
          gz.callHungerAt = state.gameTime;
          gz.callHungerMissed = false;
        }
        if (state.hunger < 4) gz.meatOverfeedCount = 0;
      }
      gz.strengthAccum = (gz.strengthAccum || 0) + dt;
      while (gz.strengthAccum >= lossSec) {
        gz.strengthAccum -= lossSec;
        if (state.strength > 0) {
          state.strength--;
        } else if (gz.callStrengthMissed) {
          // Humulos DMGZ Manual: an empty strength meter calls again each heart-loss cycle
          gz.callStrengthAt = state.gameTime;
          gz.callStrengthMissed = false;
        }
      }
      var poopSec = D.POOP_SEC[m.stage];
      if (poopSec) {
        gz.poopAccum = (gz.poopAccum || 0) + dt;
        while (gz.poopAccum >= poopSec) {
          gz.poopAccum -= poopSec;
          if ((state.poop || 0) < 8) {
            state.poop = (state.poop || 0) + 1;
            if (state.poop >= 8) {
              triggerInjury(state);
              if (state.dead) return;
            }
          }
        }
      }

      // Hunger & Strength empty calls (10 min timeout; Stage I warms up without CM / G-Cell penalty per Humulos)
      if (state.hunger <= 0) {
        if (gz.callHungerAt == null) { gz.callHungerAt = state.gameTime; gz.callHungerMissed = false; }
        else if (!gz.callHungerMissed && (state.gameTime - gz.callHungerAt) >= CALL_CARE_TIMEOUT) {
          gz.callHungerMissed = true;
          if (m.stage !== 'I') recordCareMistake(state);
        }
      } else {
        gz.callHungerAt = null;
        gz.callHungerMissed = false;
      }

      if (state.strength <= 0) {
        if (gz.callStrengthAt == null) { gz.callStrengthAt = state.gameTime; gz.callStrengthMissed = false; }
        else if (!gz.callStrengthMissed && (state.gameTime - gz.callStrengthAt) >= CALL_CARE_TIMEOUT) {
          gz.callStrengthMissed = true;
          if (m.stage !== 'I') recordCareMistake(state);
        }
      } else {
        gz.callStrengthAt = null;
        gz.callStrengthMissed = false;
      }

      // 12 consecutive awake hours empty hunger/strength -> death
      if (state.hunger <= 0 || (state.strength <= 0 && m.stage !== 'I')) {
        if (gz.emptySince == null) gz.emptySince = state.gameTime;
        else if ((state.gameTime - gz.emptySince) >= EMPTY_DEATH_SEC) {
          triggerDeath(state, rng);
          return;
        }
      } else {
        gz.emptySince = null;
      }

      // 6 consecutive awake hours injured -> death (paused during sleep per nhoko digicolor.html)
      if (state.injured) {
        if (gz.injuredSince == null) gz.injuredSince = state.gameTime;
        else if ((state.gameTime - gz.injuredSince) >= INJURED_DEATH_SEC) {
          triggerDeath(state, rng);
          return;
        }
      } else {
        gz.injuredSince = null;
      }
    }

    // Scheduled Random Encounter check
    checkScheduledEncounter(state);

    // Evolution timer check (ticks even during sleep per Humulos manual)
    var curHours = state.gameTime / 3600;
    if (state.evoDueAt != null && isFinite(state.evoDueAt) && curHours >= state.evoDueAt) {
      var nextId = evaluateEvolution(state, rng);
      if (nextId) {
        enterForm(state, nextId, false);
        return;
      }
      // Humulos DMGZ FAQ & DMC Manual: Stage IV / V / VI check evolution only once when
      // the timer runs out. Missing requirements or failing the win-ratio roll permanently
      // locks evolution (evoDueAt = Infinity). Stage IV / V then enter post-timeout 5+ CM
      // death check; Stage VI / VI+ keep their 48h rule; Stage I-III always evolve (no lockout).
      if (m.stage === 'IV' || m.stage === 'V') {
        state.evoDueAt = Infinity;
        gz.evoPendingDeathCheck = true;
      } else if (m.stage === 'VI') {
        state.evoDueAt = Infinity;
      } else {
        state.evoDueAt = curHours + 12;
      }
    }
    // Stage IV / V post-timeout 5+ CM death check (at expiration or any later step)
    if ((m.stage === 'IV' || m.stage === 'V') && gz.evoPendingDeathCheck && (state.careMistakes || 0) >= 5) {
      triggerDeath(state, rng);
      return;
    }
    // Stage VI / VI+ age/CM death check after 48h in form with 5+ CMs
    if ((m.stage === 'VI' || m.stage === 'VI+') && (state.gameTime - (state.stageEnteredGame || 0)) >= 48 * 3600 && (state.careMistakes || 0) >= 5) {
      triggerDeath(state, rng);
      return;
    }
  }

  function tick(state, realNow, opts) {
    opts = opts || {};
    migrateState(state);
    realNow = realNow != null ? realNow : Date.now();
    var rng = typeof opts.rng === 'function' ? opts.rng : Math.random;
    var last = typeof state.lastReal === 'number' ? state.lastReal : realNow;
    var elapsedReal = Math.max(0, (realNow - last) / 1000);
    state.lastReal = realNow;
    var spd = clamp(Number(state.speed) || 1, 1, 600);
    var simDt = Math.min(elapsedReal * spd, MAX_CATCHUP_SEC);
    if (simDt <= 0) return { ok: true, dt: 0, evolved: false, died: false };

    var prevMon = state.mon;
    var prevDead = !!state.dead;
    // Use fine 1-second steps during egg stage (8s hatch), 60-second steps afterward
    var rem = simDt;
    while (rem > 0 && !state.dead && !state.dmgz.coldMode) {
      var step = (state.stage === 'egg') ? Math.min(rem, 1) : Math.min(rem, SIM_STEP_SEC);
      simStep(state, step, rng);
      rem -= step;
    }
    var evolved = !!(state.mon && prevMon && state.mon !== prevMon);
    var died = !!(!prevDead && state.dead);
    return { ok: true, dt: simDt, evolved: evolved, died: died, from: prevMon, to: state.mon };
  }

  // nhoko DMC (Godzilla follows DMC base rules): sleep disturbance only happens while
  // asleep with the lights still ON; wakes for 600 s without changing state.lights.
  function wakeTemporarilyIfSleeping(state) {
    if (!isAsleep(state) || !state.lights) return false;
    state.sleeping = false;
    if (state.dmgz) {
      state.dmgz.inSleepCycle = false;
      state.dmgz.sleepContinuousSec = 0;
      state.dmgz.callLightsAt = null;
      state.dmgz.callLightsMissed = false;
    }
    state.wakeUntilGame = (state.gameTime || 0) + WAKE_CARE_SEC;
    return true;
  }

  // Bandai p.21 + nhoko DMC: confirming Feed, Training or Battle disturbs sleep only while
  // the lights are still ON; asleep in the dark does nothing.
  function disturbSleep(state) {
    return wakeTemporarilyIfSleeping(state);
  }

  function feed(state, kind) {
    var D = dataMod();
    migrateState(state);
    if (state.dead || state.stage === 'egg' || state.dmgz.coldMode) return { ok: false, refused: true };
    if (asleepInDark(state)) return { ok: false, refused: true, reason: 'asleep_dark' };
    if (state.injured) return { ok: false, refused: true, reason: 'injured' };
    wakeTemporarilyIfSleeping(state);
    if (kind === 'protein') {
      // Bandai manual p.12 + Humulos: every 4 Protein -> Energy (DP) +1; Humulos: every 4 Protein -> 1 Protein Overdose (max 7),
      // counted regardless of current strength. Counter resets on evolution.
      state.dmgz.proteinFed = (state.dmgz.proteinFed || 0) + 1;
      if (state.dmgz.proteinFed % 4 === 0) {
        if (state.dpMax > 0) state.dp = Math.min(state.dpMax, (state.dp || 0) + 1);
        state.dmgz.proteinOverdoses = Math.min(7, (state.dmgz.proteinOverdoses || 0) + 1);
      }
      state.strength = Math.min(4, (state.strength || 0) + 1);
      state.weight = Math.min(99, (state.weight || 0) + 2);
      if (D) addGCells(state, D.GCELL.DELTA.protein);
      state.dmgz.callStrengthAt = null;
      state.dmgz.callStrengthMissed = false;
      if (state.hunger > 0) state.dmgz.emptySince = null;
      return { ok: true, kind: 'protein', gDelta: D ? D.GCELL.DELTA.protein : -4 };
    }
    // Meat: up to 10 overfeeds after 4 full hunger hearts (Humulos; Eric's decision)
    if (state.hunger >= 4) {
      if ((state.dmgz.meatOverfeedCount || 0) >= 10) return { ok: false, refused: true, reason: 'full' };
      state.dmgz.meatOverfeedCount = (state.dmgz.meatOverfeedCount || 0) + 1;
      state.weight = Math.min(99, (state.weight || 0) + 1);
      // One 60-minute bonus before the next hunger drop; repeated overfeeds do not stack
      if (!state.dmgz.hungerOverfeedActive) {
        state.dmgz.hungerOverfeedActive = true;
        state.dmgz.hungerOverfeedBuffer = 3600;
      }
      return { ok: true, kind: 'meat', gDelta: 0, overfeed: true };
    }
    state.hunger = Math.min(4, (state.hunger || 0) + 1);
    state.weight = Math.min(99, (state.weight || 0) + 1);
    state.dmgz.callHungerAt = null;
    state.dmgz.callHungerMissed = false;
    if (state.strength > 0 || state.stage === 'I') state.dmgz.emptySince = null;
    return { ok: true, kind: 'meat', gDelta: 0 };
  }

  function flush(state) {
    migrateState(state);
    if (state.dead || state.stage === 'egg' || state.dmgz.coldMode) return { ok: false };
    var had = (state.poop || 0) > 0;
    state.poop = 0;
    return { ok: true, hadPoop: had, asleep: !!state.sleeping };
  }

  function setLights(state, on) {
    migrateState(state);
    if (state.dead || state.stage === 'egg') return { ok: false };
    state.lights = !!on;
    if (!state.lights) {
      state.dmgz.callLightsAt = null;
      state.dmgz.callLightsMissed = false;
    }
    return { ok: true, lights: state.lights };
  }

  function setColdMode(state, on) {
    migrateState(state);
    if (state.dead || state.stage === 'egg') return { ok: false };
    state.dmgz.coldMode = !!on;
    if (on) {
      // nhoko digicolor.html: entering Cold Mode clears injury and preserves poop.
      state.injured = false;
      state.dmgz.injuredSince = null;
      state.dmgz.healDoses = 0;
      state.dmgz.encIdx = 0;
      state.dmgz.encounter = null;
    }
    return { ok: true, coldMode: state.dmgz.coldMode };
  }

  // ---- Backup / swap (Bandai p.21-22, Humulos DMGZ): one paused monster ----
  var PET_TOP = ['mon', 'stage', 'age', 'weight', 'hunger', 'strength', 'dp', 'dpMax', 'sleeping',
                 'injured', 'dead', 'careMistakes', 'train', 'battles', 'wins', 'losses', 'last15',
                 'stageEnteredGame', 'evoDueAt', 'wakeUntilGame'];
  var SHARED_GZ = ['album', 'questCleared', 'unlockedBgs', 'area7Cleared', 'activeBg', 'backup', 'linkBattles', 'linkWins', 'linkDmcBattles'];

  function own(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function cloneDeep(v) {
    if (Array.isArray(v)) {
      var a = [];
      for (var i = 0; i < v.length; i++) a.push(cloneDeep(v[i]));
      return a;
    }
    if (v && typeof v === 'object') {
      var o = {};
      for (var k in v) if (own(v, k)) o[k] = cloneDeep(v[k]);
      return o;
    }
    return v;
  }
  function snapshotPet(state) {
    var b = { top: {}, gz: {}, savedAt: state.gameTime || 0 };
    for (var i = 0; i < PET_TOP.length; i++) b.top[PET_TOP[i]] = cloneDeep(state[PET_TOP[i]]);
    for (var k in state.dmgz) {
      if (own(state.dmgz, k) && SHARED_GZ.indexOf(k) < 0) b.gz[k] = cloneDeep(state.dmgz[k]);
    }
    return b;
  }
  // A stored monster is paused: move its timers to the current simulation time.
  function rebaseBackup(b, now) {
    if (!b) return b;
    var delta = now - (b.savedAt || 0);
    function sh(o, k, div) {
      if (typeof o[k] === 'number' && isFinite(o[k])) o[k] += delta / (div || 1);
    }
    sh(b.top, 'stageEnteredGame');
    sh(b.top, 'evoDueAt', 3600);
    if (b.top.wakeUntilGame) sh(b.top, 'wakeUntilGame');
    var keys = ['injuredSince', 'emptySince', 'callHungerAt', 'callStrengthAt', 'callLightsAt', 'lastEvoAt'];
    for (var i = 0; i < keys.length; i++) sh(b.gz, keys[i]);
    if (b.gz.encounter) {
      sh(b.gz.encounter, 'triggeredAt');
      sh(b.gz.encounter, 'expiresAt');
    }
    b.savedAt = now;
    return b;
  }
  function applyPet(state, b) {
    var k;
    for (var i = 0; i < PET_TOP.length; i++) state[PET_TOP[i]] = b.top[PET_TOP[i]];
    for (k in state.dmgz) {
      if (own(state.dmgz, k) && SHARED_GZ.indexOf(k) < 0) delete state.dmgz[k];
    }
    for (k in b.gz) if (own(b.gz, k)) state.dmgz[k] = b.gz[k];
  }
  function swapBackup(state) {
    if (!state) return { ok: false };
    migrateState(state);
    if (state.dead || state.stage === 'egg') return { ok: false };
    var now = state.gameTime || 0;
    var stored = snapshotPet(state);
    var previous = state.dmgz.backup;
    stored.gz.coldMode = false;
    stored.gz.encounter = null;
    if (previous) {
      previous = rebaseBackup(cloneDeep(previous), now);
      applyPet(state, previous);
      // Hunger and strength are not saved in backup.
      state.hunger = 0;
      state.strength = 0;
      state.dmgz.callHungerAt = null;
      state.dmgz.callStrengthAt = null;
      state.dmgz.callHungerMissed = false;
      state.dmgz.callStrengthMissed = false;
      state.dmgz.emptySince = null;
      state.dmgz.meatOverfeedCount = 0;
      state.dmgz.hungerOverfeedBuffer = 0;
      state.dmgz.hungerOverfeedActive = false;
    } else {
      var fresh = defaultState(state.eggKind, { now: state.lastReal || Date.now() });
      fresh.stageEnteredGame = now;
      fresh.evoDueAt = (now + 8) / 3600;
      fresh.dmgz.lastEvoAt = now;
      applyPet(state, snapshotPet(fresh));
    }
    state.dmgz.backup = stored;
    state.dmgz.coldMode = false;
    state.dmgz.encounter = null;
    state.dmgz.encIdx = 0;
    state.dmgz.encLastSlotKey = '';
    migrateState(state);
    return { ok: true, restored: !!previous };
  }

  function heal(state) {
    migrateState(state);
    if (state.dead || state.stage === 'egg' || state.dmgz.coldMode) return { ok: false };
    if (!state.injured) return { ok: false, noop: true };
    var m = currentMon(state);
    var need = (m && m.heal) ? m.heal : 1;
    state.dmgz.healDoses = (state.dmgz.healDoses || 0) + 1;
    if (state.dmgz.healDoses >= need) {
      state.injured = false;
      state.dmgz.healDoses = 0;
      state.dmgz.injuredSince = null;
      return { ok: true, cured: true, needMore: false };
    }
    return { ok: true, cured: false, needMore: true };
  }

  function canTrain(state) {
    if (!state || state.dead || state.injured || state.stage === 'egg' || state.dmgz.coldMode) {
      return false;
    }
    if (asleepInDark(state)) return false;
    return true;
  }

  function canBattle(state) {
    if (!state || state.dead || state.injured || state.dmgz.coldMode) return false;
    if (asleepInDark(state)) return false;
    if ((state.dp || 0) <= 0) return false;
    return state.stage !== 'egg' && state.stage !== 'I' && state.stage !== 'II';
  }

  function applyTrainPhase1Fail(state) {
    var D = dataMod();
    migrateState(state);
    if (!canTrain(state)) return { ok: false };
    wakeTemporarilyIfSleeping(state);
    var m = currentMon(state);
    var minWt = (m && m.minWt) || 5;
    state.weight = Math.max(minWt, (state.weight || minWt) - 1);
    advanceEncounterIndex(state);
    var gDelta = D ? D.GCELL.DELTA.train1Fail : -2;
    addGCells(state, gDelta);
    return { ok: true, phase: 1, won: false, strGain: 0, gDelta: gDelta };
  }

  function applyTrainPhase2(state, won) {
    var D = dataMod();
    migrateState(state);
    if (!canTrain(state)) return { ok: false };
    wakeTemporarilyIfSleeping(state);
    var m = currentMon(state);
    var minWt = (m && m.minWt) || 5;
    state.weight = Math.max(minWt, (state.weight || minWt) - 1);
    state.strength = Math.min(4, (state.strength || 0) + 1);
    state.train = (state.train || 0) + 1;
    state.dmgz.callStrengthAt = null;
    state.dmgz.callStrengthMissed = false;
    if (state.hunger > 0) state.dmgz.emptySince = null;
    advanceEncounterIndex(state);
    var gDelta = D ? (won ? D.GCELL.DELTA.train2Win : D.GCELL.DELTA.train2Lose) : (won ? 4 : 2);
    addGCells(state, gDelta);
    return { ok: true, phase: 2, won: !!won, strGain: 1, gDelta: gDelta };
  }

  function effectivePower(state) {
    var D = dataMod();
    var m = currentMon(state);
    if (!m || !D) return 10;
    var p = m.power || 10;
    var b = D.POWER_BONUS[m.stage];
    if (b) {
      if ((state.strength || 0) >= 4) p += b[0];
      if (state.dmgz && (state.dmgz.traited || state.dmgz.fromFragment)) p += b[1];
    }
    return p;
  }

  function attrAdvantage(a, b) {
    if (!a || !b || a === 'Free' || b === 'Free' || a === b) return 0;
    if ((a === 'Vaccine' && b === 'Virus') || (a === 'Virus' && b === 'Data') || (a === 'Data' && b === 'Vaccine')) return 5;
    return -5;
  }

  function hitRate(pPow, pAttr, ePow, eAttr) {
    var base = Math.round((pPow * 100) / Math.max(1, pPow + ePow));
    return clamp(base + attrAdvantage(pAttr, eAttr), 5, 95);
  }

  function resolveBattle(state, enemy, opts) {
    var D = dataMod();
    opts = opts || {};
    migrateState(state);
    if (asleepInDark(state)) return { ok: false };
    var rng = typeof opts.rng === 'function' ? opts.rng : Math.random;
    var m = currentMon(state);
    if (!m || !D) return { ok: false };
    var foeMon = D.monster(enemy.mon) || m;
    var pPow = effectivePower(state);
    var ePow = enemy.power || foeMon.power || 20;
    var eAttr = enemy.attr || foeMon.attr || 'Free';
    var pct = hitRate(pPow, m.attr, ePow, eAttr);

    // Bandai p.15 / real device (iB6qfXZjFYc 04:06-05:27): alternating auto-attacks
    // for up to 5 turns, first side to land 3 hits wins; misses animate a dodge cut.
    var pHp = 3, eHp = 3;
    var rounds = [];
    for (var r = 0; r < 5 && pHp > 0 && eHp > 0; r++) {
      var pHit = (rng() * 100) < pct;
      if (pHit) eHp--;
      rounds.push({ round: r + 1, attacker: 'player', hit: pHit, playerHit: pHit, pHp: pHp, eHp: eHp });
      if (eHp <= 0) break;
      var eHit = (rng() * 100) >= pct;
      if (eHit) pHp--;
      rounds.push({ round: r + 1, attacker: 'foe', hit: eHit, playerHit: false, pHp: pHp, eHp: eHp });
    }
    var won;
    if (eHp <= 0) won = true;
    else if (pHp <= 0) won = false;
    else if (pHp !== eHp) won = pHp > eHp;
    else won = (rng() * 100) < pct;
    var isEnc = !!opts.isEncounter;
    var gDelta = isEnc
      ? (won ? D.GCELL.DELTA.encounterWin : D.GCELL.DELTA.encounterLose)
      : (won ? D.GCELL.DELTA.battleWin : D.GCELL.DELTA.battleLose);

    var injuredNow = false;
    if (opts.commit !== false) {
      wakeTemporarilyIfSleeping(state);
      // Bandai p.14: Quest charges 1 DP once per stage attempt (not per round); nhoko: Quest weight -6g.
      if (opts.chargeCost !== false) {
        if (state.dp > 0) state.dp = Math.max(0, state.dp - 1);
        if (!isEnc) {
          var qMinW = (m && m.minWt) || 5;
          state.weight = Math.max(qMinW, (state.weight || qMinW) - 6);
        }
      }
      state.battles = (state.battles || 0) + 1;
      if (won) state.wins = (state.wins || 0) + 1;
      else state.losses = (state.losses || 0) + 1;
      state.last15 = (state.last15 || []).concat([won]).slice(-15);
      addGCells(state, gDelta);
      if (isEnc) state.dmgz.encounter = null;
      // Humulos Heal: 1/16 chance of injury after any battle; on a loss +1/16 per Protein Overdose, max 1/2
      var injChance = won ? (1 / 16) : Math.min(0.5, (1 + (state.dmgz.proteinOverdoses || 0)) / 16);
      if (rng() < injChance) {
        injuredNow = true;
        triggerInjury(state);
      }
    }
    return {
      ok: true,
      won: won,
      rounds: rounds,
      playerHp: pHp,
      enemyHp: eHp,
      hitPct: pct,
      gDelta: gDelta,
      injured: injuredNow,
      foe: foeMon.id
    };
  }

  // ---- Communication / Link Battle (Bandai p.14, 17-18; Humulos; nhoko) ----
  // 4-hit rule: first 3 rounds ALWAYS land on both monsters; 4th round decides winner.
  // Cost: DP -1, Weight -4g (clamped to baseWeight). G-Cells: +6 win / -4 loss.
  // Unlocks: Shobijin BG at 70 link wins; standard DMC Ver.1-5 BGs at 3/6/9/12/15 battles.
  var LINK_DMC_BG_STEPS = [
    { count: 3,  key: 'dmgz_bg_ver1' },
    { count: 6,  key: 'dmgz_bg_ver2' },
    { count: 9,  key: 'dmgz_bg_ver3' },
    { count: 12, key: 'dmgz_bg_ver4' },
    { count: 15, key: 'dmgz_bg_ver5' }
  ];

  function resolveLinkBattle(state, enemy, opts) {
    var D = dataMod();
    migrateState(state);
    if (!canBattle(state) || !D) return { ok: false };
    opts = opts || {};
    var rng = opts.rng || Math.random;
    var m = currentMon(state);
    var foeMon = (enemy && enemy.mon && D.monster(enemy.mon)) || D.monster('dmgz_agumon');
    var pPow = effectivePower(state);
    var ePow = (enemy && enemy.power) || foeMon.power;
    var eAttr = (enemy && enemy.attr) || foeMon.attr || 'Free';
    var pct = hitRate(pPow, m.attr, ePow, eAttr);

    var won = (rng() * 100) < pct;
    // Rounds 1-3: both monsters land a hit (4 -> 3 -> 2 -> 1 HP); Round 4: winner lands 4th hit.
    var rounds = [
      { round: 1, playerHit: true, foeHit: true, bothHit: true, pHp: 3, eHp: 3 },
      { round: 2, playerHit: true, foeHit: true, bothHit: true, pHp: 2, eHp: 2 },
      { round: 3, playerHit: true, foeHit: true, bothHit: true, pHp: 1, eHp: 1 },
      { round: 4, playerHit: won,  foeHit: !won, bothHit: false, doubleShot: true, pHp: won ? 1 : 0, eHp: won ? 0 : 1 }
    ];
    var gDelta = won ? D.GCELL.DELTA.battleWin : D.GCELL.DELTA.battleLose;
    var injuredNow = false;
    var unlockedBgs = [];

    if (opts.commit !== false) {
      wakeTemporarilyIfSleeping(state);
      if (state.dp > 0) state.dp = Math.max(0, state.dp - 1);
      var minW = (m && m.minWt) || 5;
      state.weight = Math.max(minW, (state.weight || minW) - 4);
      state.battles = (state.battles || 0) + 1;
      if (won) state.wins = (state.wins || 0) + 1;
      else state.losses = (state.losses || 0) + 1;
      state.last15 = (state.last15 || []).concat([won]).slice(-15);
      addGCells(state, gDelta);

      var gz = state.dmgz;
      gz.linkBattles = (gz.linkBattles || 0) + 1;
      if (won) {
        gz.linkWins = (gz.linkWins || 0) + 1;
        if (gz.linkWins >= 70 && !gz.unlockedBgs.dmgz_bg_shobijin) {
          gz.unlockedBgs.dmgz_bg_shobijin = true;
          unlockedBgs.push('dmgz_bg_shobijin');
        }
      }
      if (opts.vsStandardDmc) {
        gz.linkDmcBattles = (gz.linkDmcBattles || 0) + 1;
        for (var bi = 0; bi < LINK_DMC_BG_STEPS.length; bi++) {
          var step = LINK_DMC_BG_STEPS[bi];
          if (gz.linkDmcBattles >= step.count && !gz.unlockedBgs[step.key]) {
            gz.unlockedBgs[step.key] = true;
            unlockedBgs.push(step.key);
          }
        }
      }

      var injChance = won ? (1 / 16) : Math.min(0.5, (1 + (gz.proteinOverdoses || 0)) / 16);
      if (rng() < injChance) {
        injuredNow = true;
        triggerInjury(state);
      }
    }

    return {
      ok: true,
      isLink: true,
      won: won,
      rounds: rounds,
      playerHp: won ? 1 : 0,
      enemyHp: won ? 0 : 1,
      hitPct: pct,
      gDelta: gDelta,
      injured: injuredNow,
      foe: foeMon.id,
      unlockedBgs: unlockedBgs
    };
  }

  function unlockedQuestAreas(state) {
    var D = dataMod();
    if (!D || !D.QUEST_AREAS) return [];
    migrateState(state);
    var cleared = (state && state.dmgz && state.dmgz.questCleared) || {};
    var out = [];
    for (var i = 0; i < D.QUEST_AREAS.length; i++) {
      if (i === 0 || cleared[D.QUEST_AREAS[i - 1].id]) out.push(D.QUEST_AREAS[i]);
      else break;
    }
    return out;
  }

  function completeQuestArea(state, areaId) {
    var D = dataMod();
    migrateState(state);
    var gz = state.dmgz;
    var area = null;
    if (D) {
      for (var i = 0; i < D.QUEST_AREAS.length; i++) {
        if (D.QUEST_AREAS[i].id === areaId) { area = D.QUEST_AREAS[i]; break; }
      }
    }
    if (!area) return { ok: false };
    gz.questCleared[area.id] = true;
    var unlocked = null;
    if (area.unlock === 'bg_logo') { gz.unlockedBgs.dmgz_bg_logo = true; unlocked = 'dmgz_bg_logo'; }
    else if (area.unlock === 'gcell_bg2') { gz.unlockedBgs.gcell_bg2 = true; unlocked = 'gcell_bg2'; }
    else if (area.unlock === 'area7_evo') { gz.area7Cleared = true; unlocked = 'area7_evo'; }
    else if (area.unlock === 'bg_70th') { gz.unlockedBgs.dmgz_bg_70th = true; unlocked = 'dmgz_bg_70th'; }
    return { ok: true, areaId: area.id, unlocked: unlocked };
  }

  function isCallLit(state) {
    if (!state || state.dead || !state.dmgz || state.dmgz.coldMode) return false;
    var gz = state.dmgz;
    if (state.stage === 'egg') return false;
    // Bandai manual 2756901.pdf, nhoko gozimon.html & Humulos DMGZ manual:
    // Random Encounter does NOT light the bottom-right Call icon; empty hunger/strength calls
    // turn off after the 10-min timeout (call*Missed) and do not light while sleeping.
    if (isAsleep(state)) {
      return !!(state.lights && gz.callLightsAt != null && !gz.callLightsMissed);
    }
    if (state.hunger <= 0 && !gz.callHungerMissed) return true;
    if (state.strength <= 0 && !gz.callStrengthMissed) return true;
    return false;
  }

  // Cycle unlocked backgrounds matching official Humulos DMGZ Manual order:
  // G-Cell BG 1 (default), G-Cell BG 2 (Area 4), Ocean Floor (default), Device Logo (Area 1),
  // 70th Logo (Area F), WarGreymon: G-Erosion Mode (evolve), Shobijin (70 link wins),
  // and standard DMC Ver.1-5 (3/6/9/12/15 battles vs standard DMC).
  function cycleActiveBg(state) {
    migrateState(state);
    var gz = state.dmgz;
    var opts = ['gcell'];
    if (gz.unlockedBgs.gcell_bg2) opts.push('gcell_bg2');
    opts.push('dmgz_bg_ocean_floor');
    if (gz.unlockedBgs.dmgz_bg_logo) opts.push('dmgz_bg_logo');
    if (gz.unlockedBgs.dmgz_bg_70th) opts.push('dmgz_bg_70th');
    if (gz.unlockedBgs.dmgz_bg_wargreymon_gerosion) opts.push('dmgz_bg_wargreymon_gerosion');
    if (gz.unlockedBgs.dmgz_bg_shobijin) opts.push('dmgz_bg_shobijin');
    for (var bi = 0; bi < LINK_DMC_BG_STEPS.length; bi++) {
      var bk = LINK_DMC_BG_STEPS[bi].key;
      if (gz.unlockedBgs[bk]) opts.push(bk);
    }
    var idx = opts.indexOf(gz.activeBg || 'gcell');
    gz.activeBg = opts[(idx + 1) % opts.length];
    return gz.activeBg;
  }

  var api = {
    defaultState: defaultState,
    migrateState: migrateState,
    clockSeconds: clockSeconds,
    tick: tick,
    addGCells: addGCells,
    winRatio: winRatio,
    currentMon: currentMon,
    enterForm: enterForm,
    evaluateEvolution: evaluateEvolution,
    triggerInjury: triggerInjury,
    triggerDeath: triggerDeath,
    hatchNext: hatchNext,
    feed: feed,
    flush: flush,
    setLights: setLights,
    setColdMode: setColdMode,
    swapBackup: swapBackup,
    disturbSleep: disturbSleep,
    heal: heal,
    canTrain: canTrain,
    canBattle: canBattle,
    applyTrainPhase1Fail: applyTrainPhase1Fail,
    applyTrainPhase2: applyTrainPhase2,
    effectivePower: effectivePower,
    attrAdvantage: attrAdvantage,
    hitRate: hitRate,
    resolveBattle: resolveBattle,
    resolveLinkBattle: resolveLinkBattle,
    unlockedQuestAreas: unlockedQuestAreas,
    completeQuestArea: completeQuestArea,
    advanceEncounterIndex: advanceEncounterIndex,
    triggerEncounterNow: triggerEncounterNow,
    declineEncounter: declineEncounter,
    isAsleep: isAsleep,
    asleepInDark: asleepInDark,
    isCallLit: isCallLit,
    cycleActiveBg: cycleActiveBg
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.DmgzEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
