/**
 * Digital Monster Ver.20th (DM20 brick) — two-pet save model (schema 2).
 * v223 Phase 2B. Pure helpers, no load-time dependencies.
 *
 * Model: the DM20 save keeps ONE Digimon "in focus" on the top-level state
 * (state.dm20Focus = 0 or 1), so every existing single-pet engine / UI path
 * (feed, status, wall training, lights, heal, battle, link) works unchanged
 * on whichever pet is shown. state.slots[0] / state.slots[1] hold the two
 * pets' own fields; the focused slot is a mirror of the top level, rebuilt
 * by sync() (end of every tick, every action, every save). Device-level
 * fields (clock, shared poop, album, steps, view) live only on the top level.
 * Classic script (iOS 15 Safari), ES5.
 */
(function (root) {
  'use strict';

  var SHARED = [
    'gameTime', 'lastReal', 'simAt', 'clockOffset', 'clockAnchor', 'clockSyncOffset',
    'clockSet', 'clockInitialized', 'speed', 'speedMigrated',
    'poop', 'album', 'events', 'steps',
    'deviceFamily', 'deviceId', 'dm20Shell', 'family', 'sound', 'soundMuted', 'tamerName',
    'schema', 'slots', 'activeView', 'secondEggUnlocked', 'dm20Focus',
    // v224 Phase 2C device-level fields
    'colosseum', 'record', 'copymon', 'jogressPairs', 'lastLinkFoe'
  ];
  var SH = {};
  for (var i = 0; i < SHARED.length; i++) SH[SHARED[i]] = true;
  var hasOwn = Object.prototype.hasOwnProperty;

  function isShared(k) { return SH[k] === true; }
  function focusIdx(state) { return (state && state.dm20Focus === 1) ? 1 : 0; }

  /* Per-pet fields of the top level, as a new plain object. */
  function snapshot(state) {
    var o = {};
    for (var k in state) if (hasOwn.call(state, k) && !SH[k]) o[k] = state[k];
    return o;
  }

  /* Refresh the mirror of the focused pet. */
  function sync(state) {
    if (!state || !state.slots) return state;
    state.slots[focusIdx(state)] = snapshot(state);
    return state;
  }

  /* The live record of pet idx: the top level when focused, else its slot. */
  function slot(state, idx) {
    if (!state) return null;
    if (idx === focusIdx(state)) return state;
    return state.slots ? (state.slots[idx] || null) : null;
  }

  /* Bring pet idx onto the top level (no-op if already there or empty). */
  function focus(state, idx) {
    idx = idx === 1 ? 1 : 0;
    var cur = focusIdx(state);
    if (idx === cur || !state.slots) return state;
    var next = state.slots[idx];
    if (!next) return state;
    state.slots[cur] = snapshot(state);
    var k;
    for (k in state) if (hasOwn.call(state, k) && !SH[k]) delete state[k];
    for (k in next) if (hasOwn.call(next, k) && !SH[k]) state[k] = next[k];
    state.dm20Focus = idx;
    return state;
  }

  /* Read-only merged view of pet idx (device fields + that pet's fields). */
  function petView(state, idx) {
    var s = slot(state, idx);
    if (!s) return null;
    if (s === state) return state;
    var o = {}, k;
    for (k in state) if (hasOwn.call(state, k) && SH[k]) o[k] = state[k];
    for (k in s) if (hasOwn.call(s, k) && !SH[k]) o[k] = s[k];
    return o;
  }

  /* Swap left and right (the top-level pet keeps its data, its index flips). */
  function swapSlots(state) {
    sync(state);
    var a = state.slots[0];
    state.slots[0] = state.slots[1];
    state.slots[1] = a;
    state.dm20Focus = 1 - focusIdx(state);
    return state;
  }

  var api = {
    SHARED: SHARED,
    isShared: isShared,
    focusIdx: focusIdx,
    snapshot: snapshot,
    sync: sync,
    slot: slot,
    focus: focus,
    petView: petView,
    swapSlots: swapSlots
  };
  root.Dm20Slots = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
