#!/usr/bin/env node
/**
 * v90 button audit (1997 brick). Runs the real pressA / pressB / pressC,
 * cycleSel, confirmSel and goHome from js/ui.js in a sandbox with stub
 * screens, then checks:
 *  - while a feed, a refusal, a flush or an action's reaction pose plays,
 *    A does not move the icon, B does not start another action and C does
 *    not cut it short (disassembly §9: the icon cursor is the mode; Humulos
 *    DMC: no animation skip on Ver.1/Ver.2; NHOKO: training C only before
 *    the attack);
 *  - on the egg only the clock works: A and C do nothing, B shows the clock
 *    (Bandai Ver.1 JP manual p1, US manual "Setting the Timer");
 *  - C in clock SET locks the time in and leaves the running clock up; B
 *    then goes home (both manuals). DM20 still goes straight home.
 *  - idle, status, food, lights and clock keys are unchanged.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

let passed = 0, failed = 0;
const failures = [];
function ok(cond, msg) {
  if (cond) passed++;
  else { failed++; failures.push(msg); console.log('  FAIL  ' + msg); }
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

console.log('1997 Ver.1 buttons during actions, on the egg, and in clock SET');
console.log('================================================================\n');

const NAMES = ['goHome', 'isMenuView', 'grave97Home', 'cycleSel', 'confirmSel', 'pressA', 'pressB', 'pressC',
  'v1ActionBusy', 'v1EggLocked', 'v1IdleHome', 'maybeNewEggCombo', 'maybeMuteCombo', 'playPose', 'notePoop',
  'skipReactionMood', 'isReactionMoodActive', 'isHealReactionPose', 'skipHealReactionByB', 'decideVer1Train', 'setVer1Phase',
  'goMain97', 'skipEatAnim97', 'skipLinkResult97', 'endEmotionByC97', 'normalizeBattleResult', 'battle97Phase', 'battle97Clock'];
const code = block('feedReturnPending') + block('poopSeen') + block('GRAVE97_OFF') + block('CHOT_AT_MS') + NAMES.map(fn).join('\n') + `
  this.api = { pressA: pressA, pressB: pressB, pressC: pressC,
    busy: v1ActionBusy, eggLocked: v1EggLocked, idleHome: v1IdleHome, eggCombo: maybeNewEggCombo, muteCombo: maybeMuteCombo, notePoop: notePoop,
    setFeedPending: function (v) { feedReturnPending = v; },
    getPose: function () { return poseFx; },
    skipEat: skipEatAnim97, endEmotion: endEmotionByC97, skipLink: skipLinkResult97 };`;

function makeWorld(family) {
  const w = {
    family: family || 'dm1997',
    now: 1000,
    calls: [],
    egg: false,
    setMode: false,
    dualOn: false,
    bothOn: false,
    eggSlot: false
  };
  const ctx = {
    performance: { now: () => w.now },
    window: {
      Engine: {
        cancelTraining() { w.calls.push('cancelTraining'); },
        finishTraining(st, ok, att) { w.calls.push('finishTraining:' + ok); },
        dm20Focus(st, idx) { w.calls.push('dm20Focus:' + idx); },
        dm20ApplyView() { w.calls.push('dm20ApplyView'); },
        dm20CycleView() { w.calls.push('dm20CycleView'); return true; }
      },
      LinkRoom: { view: () => ctx.linkView }
    },
    view: 'play', sel: -1, statusPage: 0, statusPet: 0, foodSel: 0, lightSel: 0, battleSel: 0,
    albumSel: 0, albumPose: 0, connectSel: 0, chordAt: 0, lastKeyAt: 0,
    keyA: false, keyB: false, keyC: false, soundOn: true,
    eatAnim: { on: false }, flushAnim: { on: false }, poseFx: { name: null, until: 0 },
    train: {}, charge: {}, battleFx: { active: false }, cpuBattleCloseAt: 0,
    linkBattleDone: false, linkEnded: false, linkResultWon: null, linkView: null,
    finishLinkCalls: [], finishBattleCalls: 0,
    finishLinkToPlay(won) { ctx.finishLinkCalls.push(won); ctx.linkBattleDone = true; ctx.view = 'play'; },
    finishBattleFx() { ctx.finishBattleCalls++; ctx.battleFx.active = false; ctx.view = 'play'; },
    toggleSound() { ctx.soundOn = !ctx.soundOn; w.calls.push('toggleSound:' + ctx.soundOn); },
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
    dm20DualOn: () => w.dualOn,
    dm20Both: () => w.bothOn,
    dm20EggSlotShown: () => w.eggSlot,
    openSecondEggPicker() { w.calls.push('openSecondEggPicker'); },
    openDm20Album() { ctx.view = 'dm20Album'; w.calls.push('openDm20Album'); },
    openDm20Colosseum() { ctx.view = 'dm20Colo'; w.calls.push('openDm20Colosseum'); },
    openDm20Connect() { w.calls.push('openDm20Connect'); },
    startGraveFlush97() { w.calls.push('graveFlush'); },
    dm20AlbumA() {}, dm20AlbumB() {}, dm20AlbumBack: () => false,
    dm20ColoConfirm() {}, dm20ColoBack: () => false, dm20ColoItems: () => ['SINGLE', 'TAG'],
    nextTrainGen() { w.calls.push('nextTrainGen'); },
    currentDevice: () => ({ family: w.family }),
    is1997Brick: () => w.family === 'dm1997',
    isEggStage: () => w.egg,
    statusPages: () => [0, 1, 2, 3, 4],
    battleMenuItems: () => ['SINGLE'],
    selectable: () => w.family === 'dm20'
      ? ['STATUS', 'FEED', 'TRAIN', 'COLOSSEUM', 'FLUSH', 'LIGHT', 'MEDIC', 'ALBUM', 'CONNECT']
      : ['STATUS', 'FEED', 'TRAIN', 'BATTLE', 'FLUSH', 'LIGHT', 'MEDIC'],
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

console.log('1) Feeding: A is ignored during the meal; B skips to the food menu, C goes home (v176)');
{
  const w = makeWorld();
  const c = w.ctx;
  c.view = 'play'; c.sel = 1; c.eatAnim = { on: true, t: 1, kind: 'meat', refused: false, returnToFood: true };
  ok(w.api.busy(), 'eating counts as busy');
  w.press('A'); eq(c.sel, 1, 'A during eating keeps the FEED icon');
  eq(c.view, 'play', 'A during eating keeps the eating screen');
  ok(c.eatAnim.on, 'A does not skip the meal');
  w.press('B');
  eq([c.view, c.sel, c.eatAnim.on, c.eatAnim.returnToFood], ['food', 1, false, false], 'B during eating: skip, back to the food menu on the FEED icon');
  ok(w.calls.indexOf('feed') < 0 && w.calls.indexOf('openFood') < 0, 'B skip does not feed again nor reopen through openFood');
  ok(!w.api.busy(), 'nothing left busy after the B skip');
  w.press('A'); eq(c.foodSel, 1, 'after the skip A moves the meat / protein arrow again');
  // C skips straight to the main screen.
  c.view = 'play'; c.sel = 1; c.eatAnim = { on: true, t: 2, kind: 'protein', refused: false, returnToFood: true };
  w.press('C');
  eq([c.view, c.sel, c.eatAnim.on], ['play', -1, false], 'C during eating: skip, main screen, no icon lit');
  ok(!w.api.busy(), 'nothing left busy after the C skip');
  // B while the pet is asleep (or the meal does not return to the menu): main screen.
  c.view = 'play'; c.sel = 1; c.state.sleeping = true; c.eatAnim = { on: true, t: 2, kind: 'meat', refused: false, returnToFood: true };
  w.press('B');
  eq([c.view, c.sel, c.eatAnim.on], ['play', -1, false], 'B during eating while asleep: main screen');
  c.state.sleeping = false;
  c.view = 'play'; c.sel = 1; c.eatAnim = { on: true, t: 2, kind: 'meat', refused: false, returnToFood: false };
  w.press('B');
  eq([c.view, c.sel], ['play', -1], 'B when the meal does not return to the menu: main screen');
  c.eatAnim = { on: true, t: 2, kind: 'meat', refused: true, returnToFood: true }; c.view = 'play'; c.sel = 1;
  ok(w.api.skipEat(true) === false, 'a refused meal is not skippable (that is the head-shake)');
  // The food effect is applied in doFeed before the animation, so a skip cannot double it.
  const df = src.slice(src.indexOf('  function doFeed() {'), src.indexOf('  function dm20Asleep() {'));
  ok(df.indexOf('feedMeat(state)') > 0 && df.indexOf('feedMeat(state)') < df.indexOf('eatAnim = { on: true'), 'doFeed applies the food (Engine.feedMeat / feedProtein) before the animation starts');
  ok(!/feedMeat|feedProtein/.test(src.slice(src.indexOf('function skipEatAnim97'), src.indexOf('function skipLinkResult97'))), 'the skip helper never touches the engine');
  // DM20 matches 1997 (B skips back to food, C goes home); Pendulum keeps old behaviour.
  const d = makeWorld('dm20'); d.ctx.view = 'play'; d.ctx.sel = 1; d.ctx.eatAnim = { on: true, t: 1, kind: 'meat', refused: false, returnToFood: true, pets: [0, 1], petIdx: 0 };
  d.press('B');
  eq([d.ctx.view, d.ctx.sel, d.ctx.eatAnim.on, d.ctx.eatAnim.pets], ['food', 1, false, null], 'DM20: B skips meal back to food menu like 1997');
  d.ctx.view = 'play'; d.ctx.sel = 1; d.ctx.eatAnim = { on: true, t: 1, kind: 'meat', refused: false, returnToFood: true };
  d.press('C');
  eq([d.ctx.view, d.ctx.sel, d.ctx.eatAnim.on], ['play', -1, false], 'DM20: C skips meal straight home like 1997');
  const p = makeWorld('pendulum'); p.ctx.view = 'play'; p.ctx.eatAnim = { on: true, t: 1, kind: 'meat', refused: false, returnToFood: true };
  p.press('B'); ok(p.ctx.eatAnim.on, 'Pendulum: B does not skip the meal');
}

console.log('2) Refusal: the head-shake and the way back to the menu are locked');
{
  const w = makeWorld();
  const c = w.ctx;
  c.view = 'play'; c.sel = 1;
  c.poseFx = { name: 'refuse', until: w.now + 5000 };
  w.api.setFeedPending(true);
  w.press('A'); eq(c.sel, 1, 'A during the refusal keeps FEED');
  w.press('B'); ok(w.calls.length === 0, 'B during the refusal starts nothing');
  c.poseFx = { name: null, until: 0 };
  ok(w.api.busy(), 'still busy until the screen goes back to the food menu');
  w.api.setFeedPending(false);
  ok(!w.api.busy(), 'free once the food menu is back');
}

console.log('3) Flush, heal, training and battle reaction poses');
{
  const w = makeWorld();
  const c = w.ctx;
  c.view = 'play'; c.sel = 4; c.flushAnim.on = true;
  w.press('A'); eq(c.sel, 4, 'A during the flush keeps FLUSH');
  w.press('B'); ok(w.calls.indexOf('flush') < 0, 'B during the flush does not flush again');
  w.press('C'); eq(c.sel, 4, 'C during the flush keeps FLUSH');
  c.flushAnim.on = false;
  c.poseFx = { name: 'happy', until: w.now + 1500 };
  c.sel = 6;
  w.press('A'); // +1000 ms, still inside the pose
  eq(c.sel, 6, 'A during the heal pose keeps MEDIC (no wrap to home)');
  c.poseFx = { name: 'happy', until: w.now + 1500 };
  w.press('B'); eq(c.view, 'play', 'B during the heal pose does not open the clock');
  ok(w.calls.indexOf('heal') < 0, 'B during the heal pose does not heal again');
  c.poseFx = { name: 'happy', until: w.now + 500 }; // ends before the next press
  w.press('A'); eq(c.sel, -1, 'after the pose, A on MEDIC wraps home as before');
  // A skips a happy / angry reaction (skipReactionMood), so each press gets its own running pose.
  c.sel = 2; c.poseFx = { name: 'angry', until: w.now + 4000, extra: 'train' };
  w.press('A');
  eq(c.sel, 2, 'training result pose: A keeps TRAIN');
  c.poseFx = { name: 'angry', until: w.now + 4000, extra: 'train', started: w.now };
  w.press('B');
  ok(w.calls.indexOf('battle') < 0 && w.calls.indexOf('startTrain') < 0, 'training result pose: B starts nothing');
}

console.log('4) Free states are unchanged');
{
  const w = makeWorld();
  const c = w.ctx;
  w.press('C'); eq(c.sel, -1, 'idle: C keeps no icon');
  w.press('A'); eq(c.sel, 0, 'idle: A selects STATUS');
  w.press('C'); eq(c.sel, -1, 'icon: C clears it');
  w.press('B'); eq(c.view, 'clock', 'idle: B opens the clock');
  w.press('A'); eq(c.view, 'clock', 'clock: A does nothing');
  w.press('B'); eq(c.view, 'play', 'clock: B goes home');
  c.sel = 0; w.press('B'); eq(c.view, 'status', 'B on STATUS opens status');
  w.press('A'); eq(c.statusPage, 1, 'status: A turns the page');
  w.press('B'); eq(c.statusPage, 2, 'status: B turns the page');
  w.press('C'); eq(c.view, 'play', 'status: C goes home'); eq(c.sel, -1, 'status: C clears the icon');
  c.sel = 5; w.press('B'); eq(c.view, 'lightMenu', 'B on LIGHT opens on / off');
  w.press('A'); eq(c.lightSel, 1, 'lights: A moves the arrow');
  w.press('C'); eq(c.view, 'play', 'lights: C goes home');
  c.sel = 6; w.press('A'); eq(c.sel, -1, 'A after MEDIC wraps home');
  ok(!w.api.busy(), 'nothing busy on an idle screen');
}

console.log('5) Egg: only the clock works before the hatch');
{
  const w = makeWorld();
  const c = w.ctx;
  w.egg = true;
  ok(w.api.eggLocked(), 'egg locked on the 1997 play screen');
  w.press('A'); eq(c.sel, -1, 'egg: A selects no icon');
  w.press('C'); eq(c.sel, -1, 'egg: C does nothing');
  c.sel = 1; w.press('B'); eq(c.view, 'clock', 'egg: B shows the clock even if an icon was left lit');
  eq(c.sel, -1, 'egg: the icon is cleared');
  ok(w.calls.length === 0, 'egg: no care action ran');
  w.press('B'); eq(c.view, 'play', 'egg clock: B goes back to the egg');
  const d = makeWorld('dm20');
  d.egg = true;
  ok(d.api.eggLocked(), 'DM20 egg locked like 1997 (v227)');
  const p = makeWorld('pendulum');
  p.egg = true;
  ok(!p.api.eggLocked(), 'Pendulum egg keeps its own rules');
}

console.log('6) Clock SET: C locks the time in, the clock stays up, B goes home');
{
  const w = makeWorld();
  const c = w.ctx;
  c.view = 'clock'; w.setMode = true;
  w.press('A'); w.press('B');
  ok(w.calls[0] === 'adjust:h' && w.calls[1] === 'adjust:m', 'SET: A = hour, B = minute');
  w.press('C');
  ok(w.calls.indexOf('confirmSet') >= 0, 'SET: C confirms');
  eq(c.view, 'clock', 'SET: after C the running clock is still shown');
  w.press('B'); eq(c.view, 'play', 'clock: B returns to the main screen');
  const d = makeWorld('dm20');
  d.ctx.view = 'clock'; d.setMode = true;
  d.press('C'); eq(d.ctx.view, 'clock', 'DM20: C confirm leaves running clock up like 1997');
  d.press('B'); eq(d.ctx.view, 'play', 'DM20 clock: B returns to the main screen');
  const p = makeWorld('pendulum');
  p.ctx.view = 'clock'; p.setMode = true;
  p.press('C'); eq(p.ctx.view, 'play', 'Pendulum: C confirm returns straight to the pet');
}

console.log('7) DM20 matches 1997 busy lock; Pendulum is not locked');
{
  const d = makeWorld('dm20');
  d.ctx.view = 'play'; d.ctx.sel = 1; d.ctx.eatAnim.on = true;
  ok(d.api.busy(), 'DM20 eating is covered by the action busy lock');
  const p = makeWorld('pendulum');
  p.ctx.view = 'play'; p.ctx.sel = 1; p.ctx.eatAnim.on = true;
  ok(!p.api.busy(), 'Pendulum eating is not covered by the 1997/DM20 lock');
}

console.log('8) Idle count closes any open 1997 menu (disassembly 0x0866)');
{
  ['status', 'food', 'lightMenu'].forEach(function (v) {
    const w = makeWorld();
    w.ctx.view = v; w.ctx.sel = 1;
    ok(w.api.idleHome() === true, v + ': idle timeout acts');
    eq(w.ctx.view, 'play', v + ': back home'); eq(w.ctx.sel, -1, v + ': no icon lit');
  });
  const t = makeWorld();
  t.ctx.view = 'train'; t.ctx.sel = 2;
  t.ctx.train = { mode: 'highlow', phase: 'standoff', done: false, decided: false };
  ok(t.api.idleHome() === true, 'training stand-off times out');
  eq(t.ctx.view, 'play', 'training stand-off: home'); eq(t.ctx.sel, -1, 'training stand-off: no icon');
  ok(t.calls.indexOf('cancelTraining') >= 0, 'training stand-off: counted like a C cancel');
  const a = makeWorld();
  a.ctx.view = 'train'; a.ctx.train = { mode: 'highlow', phase: 'attack', done: false };
  ok(!a.api.idleHome() && a.ctx.view === 'train', 'a shot in flight is not cut by the timeout');
  ['clock', 'play', 'evo', 'battle', 'grave'].forEach(function (v) {
    const x = makeWorld(); x.ctx.view = v;
    ok(!x.api.idleHome() && x.ctx.view === v, v + ': not closed by the menu timeout');
  });
  ['status', 'food', 'lightMenu', 'dm20Colo', 'dm20Album'].forEach(function (v) {
    const d = makeWorld('dm20'); d.ctx.view = v; d.ctx.sel = 3;
    ok(d.api.idleHome() === true && d.ctx.view === 'play' && d.ctx.sel === -1, 'DM20 ' + v + ': 60 s idle goes home like 1997');
  });
  const p = makeWorld('pendulum'); p.ctx.view = 'status';
  ok(!p.api.idleHome() && p.ctx.view === 'status', 'Pendulum menus unchanged');
  ok(/v1IdleHome\(\)/.test(src) && /lastKeyAt > 60000\) v1IdleHome/.test(src), 'frame loop calls the menu timeout with the 60 s idle count');
}

console.log('9) Grave: 1997 takes only A+C (ROM 0x0CEF); DM20 still A+B');
{
  const w = makeWorld();
  w.ctx.view = 'grave'; w.ctx.state.dead = true;
  w.ctx.keyA = true; w.ctx.keyB = true;
  ok(!w.api.eggCombo(), '1997 grave: A+B does nothing');
  w.ctx.keyB = false; w.ctx.keyC = true;
  ok(w.api.eggCombo(), '1997 grave: A+C opens the egg picker');
  const d = makeWorld('dm20');
  d.ctx.view = 'grave'; d.ctx.state.dead = true; d.ctx.keyA = true; d.ctx.keyB = true;
  ok(d.api.eggCombo(), 'DM20 grave: A+B still works');
}

console.log('10) Eric\'s poop squat (refuse cell, then happy) locks the keys (ROM mode A)');
{
  const w = makeWorld();
  w.ctx.view = 'play'; w.ctx.sel = -1;
  w.ctx.poseFx = { name: 'poop', until: w.now + 5000, started: w.now };
  ok(w.api.busy(), 'the poop pose counts as busy');
  w.press('A'); eq(w.ctx.sel, -1, 'A during the squat lights no icon');
  w.press('B'); eq(w.ctx.view, 'play', 'B during the squat opens no clock');
  w.press('C'); eq(w.ctx.view, 'play', 'C during the squat changes nothing');
  w.now += 5000;
  ok(!w.api.busy(), 'free once the squat and sit are over');
  w.press('A'); eq(w.ctx.sel, 0, 'A works again afterwards');
  ok(/function notePoop\(\)/.test(src) && /playPose\('poop', 2000\)/.test(src), 'Eric\'s notePoop squat is the only squat path');
  ok(!/_toilet|'toilet'/.test(src), 'the old <id>_toilet.png hook is gone');
  ok(/poseFx\.name === 'poop'/.test(src) && /'refuse' : 'happy'/.test(src), 'squat draws refuse, then happy');
  const t = makeWorld();
  t.ctx.view = 'status';
  ok(t.api.idleHome() && t.ctx.view === 'play', 'menu timeout lands on play, where a later pile can squat');
}

console.log('10b) v93: 1997 squat only from the plain home screen (ROM mode 0)');
{
  function pile(family, view, sel, extra) {
    const w = makeWorld(family);
    w.ctx.state = Object.assign({ mon: 'agumon', dead: false, sleeping: false, poop: 0 }, extra || {});
    w.ctx.view = view; w.ctx.sel = sel;
    w.api.notePoop();                 // first tick only records the count
    w.ctx.state.poop = 1;
    w.api.notePoop();
    return w;
  }
  let w = pile('dm1997', 'play', -1);
  eq(w.api.getPose().name, 'poop', '1997 home screen, no icon lit: squat plays');
  eq(w.ctx.state.poop, 1, 'and the pile is there');
  ok(w.api.busy(), 'keys locked while it plays');
  for (const s of [0, 3, 5]) {
    w = pile('dm1997', 'play', s);
    eq(w.api.getPose().name, null, '1997 icon ' + s + ' lit: no squat');
    eq(w.ctx.state.poop, 1, '1997 icon ' + s + ' lit: pile still added');
    w.press('A'); eq(w.ctx.sel, s + 1, '1997 icon ' + s + ' lit: A still moves the cursor (not locked)');
  }
  for (const v of ['status', 'food', 'lightMenu', 'clock', 'train']) {
    w = pile('dm1997', v, -1);
    eq(w.api.getPose().name, null, '1997 ' + v + ' open: no squat');
    eq(w.ctx.state.poop, 1, '1997 ' + v + ' open: pile still added');
  }
  // Later pile after going back home with no icon lit squats again.
  w = pile('dm1997', 'play', 2);
  w.ctx.sel = -1; w.ctx.state.poop = 2; w.api.notePoop();
  eq(w.api.getPose().name, 'poop', '1997: next pile after returning to the plain home screen squats');
  w = pile('dm1997', 'play', -1, { sleeping: true });
  eq(w.api.getPose().name, null, '1997 asleep: no squat (unchanged)');
  // Other families keep Eric's b00ed93 behaviour (ROM rule only known for Ver.1).
  for (const f of ['dmc', 'dm20', 'pen20', 'pendulum']) {
    w = pile(f, 'play', 2);
    eq(w.api.getPose().name, 'poop', f + ' with an icon lit: squat unchanged (Eric b00ed93)');
    w = pile(f, 'status', -1);
    eq(w.api.getPose().name, null, f + ' on a menu: no squat (unchanged)');
  }
  ok(/var v1Quiet = is1997Brick\(\) && sel >= 0;/.test(src), 'notePoop carries the 1997 icon-lit check');
}

console.log('12) v176: C ends any happy / angry / skull animation and goes to the main screen');
{
  for (const [name, extra] of [['happy', 'flush'], ['happy', 'heal'], ['happy', 'train'], ['angry', 'train'], ['heal_more', 'heal']]) {
    const w = makeWorld();
    const c = w.ctx;
    c.view = 'play'; c.sel = 3;
    c.poseFx = { name, until: w.now + 4000, extra, started: w.now };
    w.press('C');
    eq([c.poseFx.name, c.view, c.sel], [null, 'play', -1], `C during ${name}/${extra}: ended, main screen, no icon`);
    ok(!w.api.busy(), `C during ${name}/${extra}: nothing left busy`);
    ok(w.calls.length === 0, `C during ${name}/${extra}: no action ran`);
  }
  {
    const w = makeWorld(); const c = w.ctx;
    c.poseFx = { name: 'refuse', until: w.now + 5000 }; c.sel = 1;
    w.press('C'); eq(c.poseFx.name, 'refuse', 'C does not cut a refusal (not an emotion animation)');
  }
  {
    const w = makeWorld('dm20'); const c = w.ctx;
    c.poseFx = { name: 'happy', until: w.now + 4000, extra: 'flush', started: w.now };
    ok(w.api.endEmotion() && c.poseFx.name === null && c.sel === -1, 'DM20: C ends emotion pose like 1997');
    const p = makeWorld('pendulum'); p.ctx.poseFx = { name: 'happy', until: p.now + 4000, extra: 'flush', started: p.now };
    ok(!p.api.endEmotion(), 'Pendulum: C is not the 1997/DM20 emotion skip');
  }
  // Ver.1 reaction after a round: apply once if decided, otherwise cancel (counted once).
  {
    const w = makeWorld(); const c = w.ctx;
    c.view = 'train'; c.sel = 2;
    c.train = { mode: 'highlow', phase: 'after', done: false, decided: false, round: 3, hits: 3 };
    w.press('C');
    eq([c.view, c.sel, c.train.done, c.train.decided], ['play', -1, true, true], 'Ver.1 after, 3 hits: session decided, home');
    eq(w.calls.filter((x) => x === 'finishTraining:true').length, 1, 'Ver.1 after, 3 hits: the win is applied exactly once');
    ok(w.calls.indexOf('cancelTraining') < 0, 'Ver.1 after, 3 hits: no extra cancel');
    w.api.endEmotion(); eq(w.calls.filter((x) => x === 'finishTraining:true').length, 1, 'a second call does nothing (no double count)');
    const w2 = makeWorld(); const c2 = w2.ctx;
    c2.view = 'train'; c2.train = { mode: 'highlow', phase: 'after', done: false, decided: false, round: 2, hits: 1 };
    w2.press('C');
    eq([c2.view, c2.train.done], ['play', true], 'Ver.1 after, undecided: home');
    eq(w2.calls.filter((x) => x === 'cancelTraining').length, 1, 'Ver.1 after, undecided: counted once as a cancel (no strength / weight change)');
    ok(w2.calls.every((x) => x.indexOf('finishTraining') < 0), 'Ver.1 after, undecided: nothing finished');
    const w3 = makeWorld(); w3.ctx.view = 'train'; w3.ctx.train = { mode: 'highlow', phase: 'attack', done: false };
    ok(!w3.api.endEmotion(), 'Ver.1 attack is not an emotion animation (C stays locked there)');
    const w4 = makeWorld(); w4.ctx.view = 'train'; w4.ctx.train = { mode: 'highlow', phase: 'result', done: false };
    ok(!w4.api.endEmotion(), 'Ver.1 "N VS M" result is not an emotion animation');
  }
  // Ver.2-5 finish scene.
  for (const mode of ['meter', 'mash', 'number', 'meter_slow']) {
    for (const phase of ['shot', 'burst', 'broken', 'miss']) {
      const w = makeWorld(); const c = w.ctx;
      c.view = 'train'; c.sel = 2; c.train = { mode, phase, done: true, success: phase !== 'miss' };
      w.press('C');
      eq([c.view, c.sel, c.train.phase], ['play', -1, 'end'], `Ver.2-5 ${mode} ${phase}: C ends the finish scene`);
      ok(w.calls.length === 0, `Ver.2-5 ${mode} ${phase}: result untouched (already applied at the stop)`);
    }
  }
  {
    const w = makeWorld(); const c = w.ctx;
    c.view = 'train'; c.train = { mode: 'meter', phase: null, done: false };
    ok(!w.api.endEmotion(), 'Ver.2-5 meter still running: not an emotion animation');
  }
  // Solo battle result.
  {
    const mk = (ms, result) => { const w = makeWorld(); const c = w.ctx; c.view = 'battle'; c.sel = 3;
      c.battleFx = { active: true, ms, result, recorded: false }; return w; };
    let w = mk(24000, 'win'); w.press('C');
    eq([w.ctx.view, w.ctx.sel, w.ctx.finishBattleCalls], ['play', -1, 1], 'battle result (win): C ends it, finishBattleFx runs once (it records once)');
    w = mk(25000, 'loss'); w.press('C');
    eq([w.ctx.view, w.ctx.finishBattleCalls], ['play', 1], 'battle result (loss): C ends it');
    w = mk(12000, 'win'); w.press('C');
    eq([w.ctx.view, w.ctx.finishBattleCalls], ['battle', 0], 'mid-fight: C does not skip');
    w = mk(24000, ''); w.press('C');
    eq(w.ctx.finishBattleCalls, 0, 'result not decided: nothing to skip');
    w = mk(24000, 'win'); w.press('C'); w.ctx.view = 'battle'; w.ctx.battleFx.active = true; w.ctx.battleFx.recorded = true;
    ok(w.api.endEmotion() && w.ctx.finishBattleCalls === 2, 'finishBattleFx is the only closer (its own recorded flag stops double counting)');
  }
  // Link battle result.
  {
    const w = makeWorld(); const c = w.ctx;
    c.view = 'link'; c.linkView = { outcomeReady: true, ms: 24000, won: true };
    w.press('C');
    eq([c.finishLinkCalls.length, c.finishLinkCalls[0], c.sel], [1, true, -1], 'link result: C closes through finishLinkToPlay (records once)');
    const w2 = makeWorld(); w2.ctx.view = 'link'; w2.ctx.linkView = { outcomeReady: true, ms: 12000, won: true };
    ok(!w2.api.skipLink() && w2.ctx.finishLinkCalls.length === 0, 'link mid-fight: C is still the in-game C input');
    const w3 = makeWorld(); w3.ctx.view = 'link'; w3.ctx.linkView = { outcomeReady: false, ms: 24000, won: false };
    ok(!w3.api.skipLink(), 'link without an outcome: no skip');
  }
  ok(/if \(skipEatAnim97\(false\)\) return;\s*if \(endEmotionByC97\(\)\) return;\s*if \(v1ActionBusy\(\)\) return;/.test(src), 'pressC: skips run after the chords and before the busy lock');
  ok(/if \(skipEatAnim97\(true\)\) return;\s*if \(v1ActionBusy\(\)\) return;/.test(src), 'pressB: eat skip runs before the busy lock');
}

console.log('11) Source wiring');
{
  ['pressA', 'pressB', 'pressC'].forEach(function (n) {
    const f = fn(n);
    const lock = f.indexOf('v1ActionBusy()');
    ok(lock > 0, n + ' checks the action lock');
    ok(lock < f.indexOf('isClockSetView()'), n + ' checks it before the clock and device paths');
    ok(f.indexOf('v1EggLocked()') > 0, n + ' checks the egg lock');
  });
  ok(/is1997Brick\(\)/.test(fn('v1ActionBusy')), 'the action lock is 1997 only');
  ok(/feedReturnPending = false;/.test(fn('doFeed')), 'the refusal clears its pending flag when the food menu returns');
  ok(/uiState: function/.test(src), 'VpetDebug.uiState test hook present');
}

console.log('13) DM20 A/B/C parity with 1997 (icons, status A, A+C mute, grave, battle/train C skip)');
{
  // Icon wrap past CONNECT -> -1 (idle), next A -> STATUS (0)
  const w = makeWorld('dm20');
  w.ctx.sel = 8; // CONNECT (last of 9 icons)
  w.press('A'); eq(w.ctx.sel, -1, 'DM20: A on last icon (CONNECT) wraps to -1 (idle)');
  w.press('A'); eq(w.ctx.sel, 0, 'DM20: next A starts at STATUS');
  // Idle C still cycles dual-pet view when sel < 0
  w.dualOn = true; w.ctx.sel = -1;
  w.press('C'); ok(w.calls.indexOf('dm20CycleView') >= 0, 'DM20: idle C keeps dual-pet view cycling');
  // Status page turning by A (including dual-pet left -> right switch)
  w.bothOn = true; w.ctx.view = 'status'; w.ctx.statusPage = 0; w.ctx.statusPet = 0;
  w.press('A'); eq(w.ctx.statusPage, 1, 'DM20 status: A turns page');
  w.ctx.statusPage = 4;
  w.press('A'); eq([w.ctx.statusPage, w.ctx.statusPet], [0, 1], 'DM20 dual-pet status: A wraps from left pet to right pet');
  ok(w.calls.indexOf('dm20Focus:1') >= 0, 'DM20 dual-pet status: focuses right pet');
  // A+C mute combo on DM20 play screen (and NOT on clock/grave)
  const m = makeWorld('dm20');
  m.ctx.view = 'play'; m.ctx.keyA = true; m.ctx.keyC = true;
  ok(m.api.muteCombo() && m.ctx.soundOn === false, 'DM20 play: A+C toggles mute');
  m.ctx.view = 'clock';
  ok(!m.api.muteCombo(), 'DM20 clock: A+C does not mute (reserved for SET)');
  m.ctx.view = 'grave'; m.ctx.state.dead = true;
  ok(!m.api.eggCombo(), 'DM20 grave: A+C does not open egg picker (DM20 uses A+B only)');
  ok(m.api.muteCombo(), 'DM20 grave: A+C stays sound mute toggle');
  // Single-dead DM20 grave: A cycles icons, B with sel < 0 opens clock, care/battle disabled, STATUS/LIGHT/FLUSH/ALBUM usable
  const g = makeWorld('dm20');
  g.ctx.view = 'grave'; g.ctx.state.dead = true; g.ctx.sel = -1;
  g.press('B'); eq(g.ctx.view, 'clock', 'DM20 grave: B with no icon opens clock');
  g.ctx.view = 'grave'; g.ctx.sel = -1;
  g.press('A'); eq(g.ctx.sel, 0, 'DM20 grave: A selects STATUS');
  g.press('B'); eq(g.ctx.view, 'status', 'DM20 grave: B on STATUS opens status');
  g.press('C'); eq([g.ctx.view, g.ctx.sel], ['grave', -1], 'DM20 grave status: C returns to grave');
  g.ctx.sel = 1; g.press('B'); eq(g.ctx.view, 'grave', 'DM20 grave: FEED disabled');
  g.ctx.sel = 3; g.press('B'); eq(g.ctx.view, 'grave', 'DM20 grave: COLOSSEUM disabled');
  g.ctx.sel = 7; g.press('B'); eq(g.ctx.view, 'dm20Album', 'DM20 grave: ALBUM usable');
  // DM20 Colosseum battle result C skip (step = 3800 ms; 3 steps = 11400 ms)
  const b = makeWorld('dm20');
  b.ctx.view = 'battle'; b.ctx.sel = 3;
  b.ctx.battleFx = { active: true, ms: 6000, log: [{}, {}, {}], result: 'win' };
  b.press('C'); eq([b.ctx.view, b.ctx.finishBattleCalls], ['battle', 0], 'DM20 mid-battle: C does not skip');
  b.ctx.battleFx.ms = 11500;
  b.press('C'); eq([b.ctx.view, b.ctx.sel, b.ctx.finishBattleCalls, b.ctx.poseFx.name], ['play', -1, 1, null], 'DM20 battle result: C skips cleanly with no extra pose');
  // DM20 wall finish C skip
  const tw = makeWorld('dm20');
  tw.ctx.view = 'train'; tw.ctx.sel = 2; tw.ctx.train = { mode: 'wall', phase: 'result', done: true };
  tw.press('C');
  eq([tw.ctx.view, tw.ctx.sel], ['play', -1], 'DM20 wall finish: C returns home cleanly');
  ok(tw.calls.indexOf('nextTrainGen') >= 0 && tw.calls.indexOf('cancelTraining') < 0, 'DM20 wall finish: C cancels pending pose without double-cancelling training');
  // openFood resets foodSel to 0 on DM20 like 1997
  ok(/if \(is1997Brick\(\) \|\| famFood === 'dm20'\) foodSel = 0;/.test(src), 'DM20 openFood resets foodSel to 0 like 1997');
}

console.log('\n' + passed + ' passed, ' + failed + ' failed');
if (failed) { console.log(failures.join('\n')); process.exit(1); }
