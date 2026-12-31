/**
 * Per-device architecture (v26 Step 0).
 *
 * Each egg maps to one device profile: shell art, orientation, button
 * layout, icon set and menu order, status pages, training/battle screens,
 * clock-SET procedure, lights-off screen, and a rules-engine module.
 * Devices must not share another model's UI.
 *
 * 1997 Ver.1–5 and DM20 profiles wrap the EXISTING Engine / UI behaviour
 * bit-for-bit — same selectable lists, status pages, shell files, LCD
 * percentages, and Engine.tick. Pendulum (and later lines) register
 * their own modules and are routed only when the egg is theirs.
 *
 * Step counting is a cross-cutting extra and is never gated by family.
 */
(function (root) {
  'use strict';

  // v218/v219 Phase 1 split: the 1997 layouts + dm1997Profile live in
  // js/devices/dm1997/profiles.js, the DM20 egg → shell map and profile in
  // js/devices/dm20/profiles.js (both loaded before this file). Node: require them.
  function deviceModule(name, rel) {
    if (root[name]) return root[name];
    if (typeof module !== 'undefined' && module.exports && typeof require === 'function') {
      try { return require(rel); } catch (e) { return null; }
    }
    return null;
  }
  var P97 = deviceModule('Dm1997Profiles', './dm1997/profiles.js') || {};
  // Exact v25 1997 / DM20 layout (LAYOUT_1997) and the v187 COLOR glass
  // layout (LAYOUT_1997C): js/devices/dm1997/profiles.js (moved v219).
  var LAYOUT_1997 = P97.LAYOUT_1997;
  var LAYOUT_1997C = P97.LAYOUT_1997C;
  var P20 = deviceModule('Dm20Profiles', './dm20/profiles.js') || {};
  var DM20_EGGS = P20.DM20_EGGS || {};

  var byId = {};
  var eggIndex = {};

  function copy(obj) {
    if (obj == null || typeof obj !== 'object') return obj;
    if (Array.isArray(obj)) return obj.map(copy);
    var o = {};
    Object.keys(obj).forEach(function (k) { o[k] = copy(obj[k]); });
    return o;
  }

  function register(profile) {
    if (!profile || !profile.id) return;
    byId[profile.id] = profile;
    var eggs = profile.eggs || [];
    for (var i = 0; i < eggs.length; i++) eggIndex[eggs[i]] = profile.id;
    return profile;
  }

  function profileById(id) { return byId[id] || null; }

  function profileByEgg(eggKind) {
    if (!eggKind) return null;
    var id = eggIndex[String(eggKind)];
    return id ? byId[id] : null;
  }

  // 1997 Ver.1–5 profile: js/devices/dm1997/profiles.js (moved v219).
  function dm1997Profile(ver) {
    return P97.dm1997Profile(ver);
  }

  // DM20 builds its 10-icon layout on LAYOUT_1997 (v25 LCD / buttons), passed in from here.
  function dm20Profile(shell, eggKind) {
    return P20.dm20Profile(shell, eggKind, LAYOUT_1997);
  }

  // Register the five 1997 shells and the DM20 eggs so profileFor works
  // even before a later line's module loads.
  for (var v = 1; v <= 5; v++) {
    var p = dm1997Profile(v);
    p.eggs = ['ver' + v];
    register(p);
  }
  Object.keys(DM20_EGGS).forEach(function (kind) {
    var q = dm20Profile(DM20_EGGS[kind], kind);
    q.eggs = [kind];
    register(q);
  });

  function profileFor(state) {
    if (!state) return dm1997Profile(1);
    // v223 DM20 Phase 2B: a two-pet DM20 save pins its shell, so focusing a
    // Ver.1-5 egg raised on it does not change the device face.
    if (state.dm20Shell && byId[state.dm20Shell]) return byId[state.dm20Shell];
    // Pendulum (and future lines) set family / deviceId on the save.
    if (state.deviceId && byId[state.deviceId]) return byId[state.deviceId];
    // v222 Phase 2A: a Ver.1-5 egg raised on a DM20 device keeps the DM20
    // face (10 icons) and the DM20 rules (Engine.isDm20 reads deviceFamily).
    if (state.deviceFamily === 'dm20') {
      var own = profileByEgg(state.eggKind || '');
      if (own && own.family === 'dm20') return own;
      return byId['dm20-zuba'] || own;
    }
    if (state.family && state.family !== 'dm1997' && state.family !== 'dm20') {
      var found = null;
      Object.keys(byId).some(function (id) {
        if (byId[id].family === state.family &&
            (!state.eggKind || (byId[id].eggs || []).indexOf(state.eggKind) >= 0)) {
          found = byId[id];
          return true;
        }
        return false;
      });
      if (found) return found;
    }
    var kind = state.eggKind || '';
    var fromEgg = profileByEgg(kind);
    if (fromEgg) {
      // DM20 eggs all share family 'dm20' but different shells — return
      // a profile whose shell matches the v25 DM20_EGGS map.
      return fromEgg;
    }
    var ver = parseInt(state.version, 10);
    if (kind && /^ver[1-5]$/.test(String(kind))) ver = parseInt(String(kind).charAt(3), 10);
    return dm1997Profile(ver);
  }

  function isPendulum(state) {
    var p = profileFor(state);
    return !!(p && p.family === 'pendulum');
  }

  function isPendulumEgg(kind) {
    var p = profileByEgg(kind);
    return !!(p && p.family === 'pendulum');
  }

  function isPen20(state) {
    var p = profileFor(state);
    return !!(p && p.family === 'pen20');
  }

  function isPen20Egg(kind) {
    var p = profileByEgg(kind);
    return !!(p && p.family === 'pen20');
  }

  function isDigivice(state) {
    var p = profileFor(state);
    return !!(p && p.family === 'digivice');
  }

  function isDigiviceEgg(kind) {
    var p = profileByEgg(kind);
    return !!(p && p.family === 'digivice');
  }

  function isDmgz(state) {
    var p = profileFor(state);
    return !!(p && p.family === 'dmc-godzilla');
  }

  function isDmgzEgg(kind) {
    var p = profileByEgg(kind);
    return !!(p && p.family === 'dmc-godzilla');
  }

  function engineFor(state) {
    var p = profileFor(state);
    if (p && p.family === 'dmc-godzilla' && root.DmgzEngine) return root.DmgzEngine;
    if (p && p.family === 'digivice' && root.DigiviceEngine) return root.DigiviceEngine;
    if (p && p.family === 'pen20' && root.Pen20Engine) return root.Pen20Engine;
    if (p && p.family === 'pendulum' && root.PendulumEngine) return root.PendulumEngine;
    return root.Engine;
  }

  /* v31 device clock: user-set time that runs at real speed.
     The time of day is NOT the phone's clock. It is the value the player
     entered with the device's own SET operation (or the device's reset
     default), advanced by real elapsed time:

         clock = clockAnchor.value + (Date.now() - clockAnchor.at) / 1000

     Engines still read time of day as clockOffset + gameTime (sleep, wake,
     lights, calls, midnight age), so after every tick clockOffset is
     re-derived from the anchor. gameTime is simulation time and may be
     capped during a long catch-up; the clock is not.
     - SET confirm / clock jumps change clockOffset → detected (it no longer
       equals clockSyncOffset) → re-anchored at the new value, now.
     - While SET is open the edited value is shown (original behaviour);
       the anchor is untouched until confirm.
     - Old saves without an anchor: anchored at their last known clock at
       their lastReal, so the time they were closed is caught up.
     - Debug speeds > 1 run the clock at game speed (re-anchored each tick). */
  function mod86400(x) { return ((x % 86400) + 86400) % 86400; }
  function rawClock(state) { return mod86400((state.clockOffset || 0) + (state.gameTime || 0)); }

  function syncClock(state, before, realNow) {
    if (!state || typeof state !== 'object') return;
    if (state.clockSet && state.clockSet.on) return;
    var a = state.clockAnchor;
    var external = before && before.syncOffset != null &&
      Math.abs(mod86400((before.offset || 0) - before.syncOffset + 43200) - 43200) > 0.5;
    if (!a || typeof a.value !== 'number' || typeof a.at !== 'number' || external) {
      // Anchor at the clock as it stood before this tick, at the time it was valid.
      var at = (before && !external && typeof before.lastReal === 'number') ? before.lastReal : realNow;
      var val = before ? mod86400((before.offset || 0) + (before.gameTime || 0)) : rawClock(state);
      if (external && before) at = realNow;
      a = state.clockAnchor = { value: val, at: at };
    }
    if ((state.speed || 1) !== 1) {
      // Debug fast-forward: clock follows game time; keep the anchor current.
      state.clockAnchor = { value: rawClock(state), at: realNow };
    } else {
      var target = mod86400(a.value + (realNow - a.at) / 1000);
      // Rounded to 1 µs so the offset is bit-stable between ticks (v32: the
      // grid simulation reads it for sleep / age times).
      state.clockOffset = mod86400(Math.round((target - (state.gameTime || 0)) * 1e6) / 1e6);
    }
    state.clockSyncOffset = state.clockOffset;
  }

  function tick(state, realNow, opts) {
    var eng = engineFor(state);
    if (!eng || typeof eng.tick !== 'function') return { ok: false };
    if (realNow == null) realNow = Date.now();
    var before = state ? {
      lastReal: (typeof state.lastReal === 'number' && state.lastReal <= realNow) ? state.lastReal : realNow,
      gameTime: state.gameTime || 0,
      offset: state.clockOffset || 0,
      syncOffset: state.clockSyncOffset
    } : null;
    var r = eng.tick(state, realNow, opts);
    syncClock(state, before, realNow);
    return r;
  }

  function clockSeconds(state) {
    if (!state) return 0;
    var eng = engineFor(state);
    if (state.family === 'digivice' && eng && eng.clockH24) {
      var c = eng.clockH24(state);
      return c.h24 * 3600 + c.min * 60 + (c.sec || 0);
    }
    if (eng && eng.clockSeconds) return eng.clockSeconds(state);
    if (eng && eng.runningClockSeconds) return eng.runningClockSeconds(state);
    return ((((state.clockOffset || 0) + (state.gameTime || 0)) % 86400) + 86400) % 86400;
  }

  function migrate(state) {
    var eng = engineFor(state);
    if (eng && typeof eng.migrateState === 'function') return eng.migrateState(state);
    return state;
  }

  function hatchEgg(prev, version, randomize, special, deviceFamily) {
    if (isDmgzEgg(special) && root.DmgzEngine) {
      var sgz = root.DmgzEngine.defaultState(special);
      sgz.speed = (prev && prev.speedMigrated && prev.speed) ? prev.speed : 1;
      sgz.speedMigrated = true;
      if (root.Steps && root.Steps.carryLedger) root.Steps.carryLedger(prev, sgz);
      return sgz;
    }
    if (isDigiviceEgg(special) && root.DigiviceEngine) {
      var sdv = root.DigiviceEngine.defaultState(special);
      sdv.speed = (prev && prev.speedMigrated && prev.speed) ? prev.speed : 1;
      sdv.speedMigrated = true;
      if (root.Steps && root.Steps.carryLedger) root.Steps.carryLedger(prev, sdv);
      return sdv;
    }
    if (isPen20Egg(special) && root.Pen20Engine) {
      var s20 = root.Pen20Engine.defaultState(special);
      s20.speed = (prev && prev.speedMigrated && prev.speed) ? prev.speed : 1;
      s20.speedMigrated = true;
      if (root.Steps && root.Steps.carryLedger) root.Steps.carryLedger(prev, s20);
      return s20;
    }
    if (isPendulumEgg(special) && root.PendulumEngine) {
      var s = root.PendulumEngine.defaultState(special);
      s.speed = (prev && prev.speedMigrated && prev.speed) ? prev.speed : 1;
      s.speedMigrated = true;
      if (root.Steps && root.Steps.carryLedger) root.Steps.carryLedger(prev, s);
      return s;
    }
    return root.Engine.hatchIfEggSelect(prev, version, !!randomize, special || null, deviceFamily || null);
  }

  /* v99 (Eric, 2026-11-28): only these lines can be picked or started for
     now. Everything else (Pendulum 1.0–5.5 / ZERO, Pen20, 神聖計畫 Digivice,
     …) stays in the code, assets and tests but is hidden. To bring a line
     back, add its family here (one line). */
  var ENABLED_FAMILIES = ['dm1997', 'dm20', 'dmc-godzilla'];

  function isFamilyEnabled(family) {
    return ENABLED_FAMILIES.indexOf(String(family || 'dm1997')) >= 0;
  }

  // Picker value (data-egg) or eggKind → device family.
  function familyOfEgg(egg) {
    var k = String(egg == null ? '' : egg);
    if (/^[1-5]$/.test(k) || /^ver[1-5]$/.test(k)) return 'dm1997';
    var p = profileByEgg(k);
    if (p && p.family) return p.family;
    if (DM20_EGGS[k]) return 'dm20';
    if (/^dmgz_/.test(k)) return 'dmc-godzilla';
    if (/^pen_20th/.test(k)) return 'pen20';
    if (/^pen_/.test(k)) return 'pendulum';
    if (/^dv1999/.test(k)) return 'digivice';
    return 'unknown';
  }

  function isEggEnabled(egg) {
    return isFamilyEnabled(familyOfEgg(egg));
  }

  // A save belongs to an enabled line? (Hidden-line saves are kept, not loaded.)
  function stateFamily(state) {
    if (!state) return null;
    if (state.family) return String(state.family);
    if (state.deviceFamily) return String(state.deviceFamily);
    if (state.eggKind && familyOfEgg(state.eggKind) !== 'unknown') return familyOfEgg(state.eggKind);
    var p = profileFor(state);
    return (p && p.family) || 'dm1997';
  }

  function isStateEnabled(state) {
    if (!state) return true;
    return isFamilyEnabled(stateFamily(state));
  }

  var api = {
    LAYOUT_1997: LAYOUT_1997,
    DM20_EGGS: DM20_EGGS,
    register: register,
    profileById: profileById,
    profileByEgg: profileByEgg,
    profileFor: profileFor,
    dm1997Profile: dm1997Profile,
    dm20Profile: dm20Profile,
    isPendulum: isPendulum,
    isPendulumEgg: isPendulumEgg,
    isPen20: isPen20,
    isPen20Egg: isPen20Egg,
    isDigivice: isDigivice,
    isDigiviceEgg: isDigiviceEgg,
    isDmgz: isDmgz,
    isDmgzEgg: isDmgzEgg,
    engineFor: engineFor,
    tick: tick,
    syncClock: syncClock,
    clockSeconds: clockSeconds,
    migrate: migrate,
    hatchEgg: hatchEgg,
    ENABLED_FAMILIES: ENABLED_FAMILIES,
    isFamilyEnabled: isFamilyEnabled,
    familyOfEgg: familyOfEgg,
    isEggEnabled: isEggEnabled,
    stateFamily: stateFamily,
    isStateEnabled: isStateEnabled,
    allProfiles: function () {
      return Object.keys(byId).map(function (k) { return byId[k]; });
    },
    // Public identical-to-v25 snapshot used by tests.
    SELECTABLE_1997: ['STATUS', 'FEED', 'TRAIN', 'BATTLE', 'FLUSH', 'LIGHT', 'MEDIC'],
    // v222 Phase 2A: DM20 10-icon face, 9 selectable (Call is alert-only).
    SELECTABLE_DM20: ['STATUS', 'FEED', 'TRAIN', 'COLOSSEUM', 'FLUSH', 'LIGHT', 'MEDIC', 'ALBUM', 'CONNECT'],
    STATUS_1997: ['age', 'hunger', 'strength', 'dp', 'win'],
    STATUS_DM20: ['name', 'age', 'hunger', 'strength', 'effort', 'dp', 'win', 'winTag']
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.Devices = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
