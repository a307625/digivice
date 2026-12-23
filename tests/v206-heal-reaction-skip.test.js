#!/usr/bin/env node
/**
 * v206 (Eric t284u): B during a heal reaction (heal_more, or happy / angry
 * tagged extra 'heal') only ends that animation; it never heals. The next B
 * heals through the normal path (cursor still on MEDIC). The skip needs no
 * cursor on MEDIC, like the existing happy / angry skip. Runs the real
 * pressA / pressB from js/ui.js in the ver1-button-lock sandbox.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

let passed = 0, failed = 0;
function ok(cond, msg) {
  if (cond) passed++;
  else { failed++; console.log('  FAIL  ' + msg); }
}
function eq(a, b, msg) {
  ok(a === b || (a && typeof a === 'object' && JSON.stringify(a) === JSON.stringify(b)), msg + ' (got ' + JSON.stringify(a) + ', expected ' + JSON.stringify(b) + ')');
}

const src = fs.readFileSync(path.join(__dirname, '../js/ui.js'), 'utf8');
function fn(name) {
  const start = src.indexOf('  function ' + name + '(');
  if (start < 0) throw new Error('missing ' + name);
  // Functions in ui.js are two-space indented; the body ends at "\n  }\n".
  const end = src.indexOf('\n  }\n', start);
  return src.slice(start, end + 4);
}
function block(name) {
  const start = src.indexOf('  var ' + name);
  return src.slice(start, src.indexOf('\n', start) + 1);
}


const NAMES = ['goHome', 'isMenuView', 'grave97Home', 'cycleSel', 'confirmSel', 'pressA', 'pressB', 'pressC',
  'v1ActionBusy', 'v1EggLocked', 'v1IdleHome', 'maybeNewEggCombo', 'playPose', 'notePoop',
  'skipReactionMood', 'isReactionMoodActive', 'isHealReactionPose', 'skipHealReactionByB', 'decideVer1Train', 'setVer1Phase',
  'goMain97', 'skipEatAnim97', 'skipLinkResult97', 'endEmotionByC97', 'normalizeBattleResult', 'battle97Phase', 'battle97Clock'];
const code = block('feedReturnPending') + block('poopSeen') + block('GRAVE97_OFF') + block('CHOT_AT_MS') + NAMES.map(fn).join('\n') + `
  this.api = { pressA: pressA, pressB: pressB, pressC: pressC,
    busy: v1ActionBusy, eggLocked: v1EggLocked, idleHome: v1IdleHome, eggCombo: maybeNewEggCombo, notePoop: notePoop,
    setFeedPending: function (v) { feedReturnPending = v; },
    getPose: function () { return poseFx; },
    skipEat: skipEatAnim97, endEmotion: endEmotionByC97, skipLink: skipLinkResult97, isHealPose: isHealReactionPose, skipHeal: skipHealReactionByB };`;

function makeWorld(family) {
  const w = {
    family: family || 'dm1997',
    now: 1000,
    calls: [],
    egg: false,
    setMode: false
  };
  const ctx = {
    performance: { now: () => w.now },
    window: { Engine: { cancelTraining() { w.calls.push('cancelTraining'); }, finishTraining(st, ok, att) { w.calls.push('finishTraining:' + ok); } }, LinkRoom: { view: () => ctx.linkView } },
    view: 'play', sel: -1, statusPage: 0, foodSel: 0, lightSel: 0, battleSel: 0,
    albumSel: 0, albumPose: 0, connectSel: 0, chordAt: 0, lastKeyAt: 0,
    keyA: false, keyB: false, keyC: false,
    eatAnim: { on: false }, flushAnim: { on: false }, poseFx: { name: null, until: 0 },
    train: {}, charge: {}, battleFx: { active: false }, cpuBattleCloseAt: 0,
    linkBattleDone: false, linkEnded: false, linkResultWon: null, linkView: null,
    finishLinkCalls: [], finishBattleCalls: 0,
    finishLinkToPlay(won) { ctx.finishLinkCalls.push(won); ctx.linkBattleDone = true; ctx.view = 'play'; },
    finishBattleFx() { ctx.finishBattleCalls++; ctx.battleFx.active = false; ctx.view = 'play'; },
    Date: { now: () => 100000 + w.now * 10 },
    state: { mon: 'agumon', dead: false },
    beep() {}, anyOverlay: () => false, hideAllOverlays() {},
    maybeClockSetCombo: () => false,
    isClockSetView: () => w.setMode,
    getClockHold: () => ({ shouldIgnoreClick: () => false }),
    clockSetAdjust(part) { w.calls.push('adjust:' + part); },
    engine: () => ({ confirmClockSet() { w.calls.push('confirmSet'); w.setMode = false; } }),
    persist() {},
    isDigivice: () => false, isPen20: () => false, isPendulum: () => false,
    dm20DualOn: () => false, dm20Both: () => false, dm20EggSlotShown: () => false,
    currentDevice: () => ({ family: w.family }),
    is1997Brick: () => w.family === 'dm1997',
    isEggStage: () => w.egg,
    statusPages: () => [0, 1, 2, 3, 4],
    battleMenuItems: () => ['SINGLE'],
    selectable: () => ['STATUS', 'FEED', 'TRAIN', 'BATTLE', 'FLUSH', 'LIGHT', 'MEDIC'],
    trainInput(k) { w.calls.push('train:' + k); },
    ver1CancelLocked: () => false,
    V25_MODES: { meter: 2, mash: 3, number: 4, meter_slow: 5 },
    openStatus() { ctx.statusPage = 0; ctx.view = 'status'; },
    openFood() { ctx.view = 'food'; w.calls.push('openFood'); },
    startTrain() { w.calls.push('startTrain'); ctx.view = 'train'; },
    openBattleMenu() { w.calls.push('battle'); ctx.view = 'battle'; },
    doFlush() { w.calls.push('flush'); },
    doLights() { ctx.view = 'lightMenu'; },
    doHeal() { w.calls.push('heal'); },
    doFeed() { w.calls.push('feed'); ctx.view = 'play'; ctx.eatAnim.on = true; },
    confirmLight() { ctx.view = 'play'; },
    confirmAlbum() {}, confirmConnect() {}, cpuBattle() { w.calls.push('cpuBattle'); },
    stopTagMeter() {}, fillJogress() {}, showOverlay(id) { w.calls.push('overlay:' + id); },
    fillEggGrid() {}
  };
  vm.createContext(ctx);
  vm.runInContext(code, ctx);
  w.ctx = ctx;
  w.api = ctx.api;
  w.press = function (k) {
    w.now += 1000; // past the 900 ms chord guard
    w.api['press' + k]();
  };
  return w;
}


console.log('v206 heal reaction: first B only skips the animation, second B heals');
console.log('=====================================================================\n');

function heals(w) { return w.calls.filter((c) => c === 'heal').length; }
const MEDIC = 6;

for (const family of ['dm1997', 'dm20']) {
  console.log('[' + family + ']');
  for (const pose of ['heal_more', 'happy', 'angry']) {
    for (const cursor of [MEDIC, 4, -1]) {
      const w = makeWorld(family); const c = w.ctx;
      c.view = 'play'; c.sel = cursor;
      c.poseFx = { name: pose, until: w.now + 20000, extra: 'heal', started: w.now };
      w.press('B');
      eq(c.poseFx.name, null, pose + ' (heal), cursor ' + cursor + ': press 1 clears the pose');
      eq(heals(w), 0, pose + ' (heal), cursor ' + cursor + ': press 1 -> 0 heals');
      ok(!w.api.busy(), pose + ' (heal): nothing busy after the skip');
      c.sel = MEDIC; // cursor still on MEDIC (or moved back to it)
      w.press('B');
      eq(heals(w), 1, pose + ' (heal): press 2 on MEDIC -> exactly 1 heal');
    }
  }
  // Other poses keep their current B behaviour.
  for (const [pose, extra] of [['happy', 'flush'], ['happy', 'train'], ['happy', null], ['angry', 'train'], ['angry', 'battle'], ['refuse', null], ['hurt', null], ['poop', null], ['sleep', null], ['eat', null]]) {
    const w = makeWorld(family); const c = w.ctx;
    c.view = 'play'; c.sel = MEDIC;
    c.poseFx = { name: pose, until: w.now + 20000, extra: extra, started: w.now };
    w.press('B');
    const skippable = pose === 'happy' || pose === 'angry';
    if (skippable) {
      eq(c.poseFx.name, null, family + ' ' + pose + ' extra=' + extra + ': still skipped by the happy / angry skip');
      eq(heals(w), 0, family + ' ' + pose + ' extra=' + extra + ': skip, no heal');
    } else if (family === 'dm1997' || family === 'dm20') {
      eq(c.poseFx.name, pose, family + ' ' + pose + ': 1997/DM20 busy lock swallows B, pose kept');
      eq(heals(w), 0, family + ' ' + pose + ': no heal');
    } else {
      eq(heals(w), 1, family + ' ' + pose + ': non-brick has no busy lock; B on MEDIC heals once via confirmSel as before');
    }
  }
  // Expired heal reaction: B heals normally (one heal).
  {
    const w = makeWorld(family); const c = w.ctx;
    c.view = 'play'; c.sel = MEDIC;
    c.poseFx = { name: 'heal_more', until: w.now - 1, extra: 'heal', started: w.now - 5000 };
    ok(!w.api.isHealPose(), 'expired heal pose is not an active heal reaction');
    w.press('B');
    eq(heals(w), 1, 'expired heal pose: B on MEDIC heals once through confirmSel');
  }
  // Not on the play screen.
  {
    const w = makeWorld(family); const c = w.ctx;
    c.view = 'status'; c.sel = MEDIC;
    c.poseFx = { name: 'heal_more', until: w.now + 20000, extra: 'heal', started: w.now };
    ok(!w.api.skipHeal(), 'status view: not a heal-reaction skip');
  }
  // A does not gain a heal_more skip (only B).
  if (family === 'dm1997') {
    const w = makeWorld(family); const c = w.ctx;
    c.view = 'play'; c.sel = MEDIC;
    c.poseFx = { name: 'heal_more', until: w.now + 20000, extra: 'heal', started: w.now };
    w.press('A');
    eq([c.poseFx.name, c.sel, heals(w)], ['heal_more', MEDIC, 0], '1997: A during heal_more keeps the pose and MEDIC (unchanged)');
  }
}

console.log('\nTrain high/low skip unchanged');
{
  const w = makeWorld(); const c = w.ctx;
  c.view = 'train'; c.train = { mode: 'highlow', done: false, phase: 'after', round: 2 };
  ok(!w.api.isHealPose(), 'train view is never a heal reaction');
  ok(/if \(skipHealReactionByB\(\)\) return;\s*if \(skipReactionMood\(\)\) return;/.test(fn('pressB')), 'pressB: heal-reaction skip runs before the happy / angry skip');
  ok(!/doHeal/.test(fn('skipHealReactionByB')), 'the heal-reaction skip never calls doHeal');
  ok(!/consecutiveHealByB/.test(src), 'v204 chaining helper removed');
}

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
