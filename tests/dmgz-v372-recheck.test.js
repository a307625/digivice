#!/usr/bin/env node
'use strict';
// v372: Digital Monster COLOR Godzilla 70th Edition — regression tests reproducing all 5 verified issues:
//   1) Recurring empty hunger/strength calls & CMs every heart-loss cycle (Humulos DMGZ Manual)
//   2) Sleep pauses injury 6h death, empty-heart 12h death, and pending 10m call timeout (nhoko + Humulos)
//   3) Quest stops immediately on round injury (return to play, no Area Clear) or 15th-injury death (view='dying')
//   4) Quest C button cancels pre-battle (warn/cutin/intro/battle_banner; no DP spent on round 0) and round_end
//      (EXCEPT Boss victory screen), leaving Random Encounter & Link Battle C behavior unchanged
//   5) Lights-off screen renders full-width black middle band in backdropFor (matching real DMC n4eL02YS1-w 0:06),
//      restores normal BG in menus & Cold Mode, and ensures v366 dark Zz (537/538 #3155adff) renders while asleep
//      even when injured & shared js/ui.js clears state.sleeping

const path = require('path');
const ROOT = path.resolve(__dirname, '..');

let passed = 0, failed = 0;
function ok(c, m) { if (c) passed++; else { failed++; console.error('  FAIL:', m); } }
function eq(a, b, m) {
  const sa = JSON.stringify(a), sb = JSON.stringify(b);
  ok(sa === sb, m + (sa === sb ? '' : ' (got ' + sa + ', expected ' + sb + ')'));
}

let T = 100000;
const origPerfNow = performance.now;
performance.now = () => T;

global.window = global;
require(path.join(ROOT, 'js/devices/dmc-godzilla/data.js'));
const Sp = require(path.join(ROOT, 'js/devices/dmc-godzilla/sprites.js'));
const E = require(path.join(ROOT, 'js/devices/dmc-godzilla/engine.js'));
const UI = require(path.join(ROOT, 'js/devices/dmc-godzilla/ui.js'));

function setClock(s, hour, min) {
  s.clockOffset = (((hour * 3600 + (min || 0) * 60) - (s.gameTime || 0)) % 86400 + 86400) % 86400;
}

function mkMon(mon, hour, min) {
  const s = E.defaultState('dmgz_egg_black', { now: 1700000000000 });
  E.enterForm(s, mon, false);
  s.evoDueAt = Infinity;
  s.hunger = 4; s.strength = 4; s.careMistakes = 0; s.poop = 0;
  setClock(s, hour == null ? 9 : hour, min || 0);
  return s;
}

function stepMin(s, minutes, opts) {
  opts = opts || {};
  for (let i = 0; i < minutes && !s.dead; i++) {
    E.tick(s, s.lastReal + 60 * 1000, { rng: () => 0.99 });
    if (opts.simulateCoreInjuredSleepClear && s.injured && s.sleeping) {
      s.sleeping = false; // mimics js/ui.js L7627
    }
    if (opts.clean !== false) s.poop = 0;
    if (opts.keepHunger && s.hunger < 4) s.hunger = 4;
    if (opts.keepStrength && s.strength < 4) s.strength = 4;
    if (opts.onMin) opts.onMin(i + 1, s);
  }
}

function makeHost(st, opts) {
  opts = opts || {};
  let view = opts.view || 'play', sel = -1, tickVal = opts.tick || 0, snd = opts.soundOn !== undefined ? !!opts.soundOn : true;
  const ops = [];
  const ctx = {
    _fill: '#000',
    get fillStyle() { return this._fill; },
    set fillStyle(v) { this._fill = v; },
    clearRect() {},
    fillRect(x, y, w, h) { ops.push({ x, y, w, h, c: this._fill }); },
    strokeRect() {}, fillText() {}, drawImage() {},
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, rect() {}, clip() {}
  };
  return {
    state: st, ctx, ops,
    get view() { return view; }, setView(v) { view = v; },
    getSel() { return sel; }, setSel(v) { sel = v; },
    setTick(n) { tickVal = n; },
    DOT: 4, LCD_W: 128, LCD_H: 64, ITEM: 4, MON: 4, ANIM_MS: 500,
    fx: c => c * 4, fy: r => r * 4,
    animTick: () => tickVal, blitItem() {}, persist() {},
    isSoundOn: () => snd, setSoundOn(v) { snd = !!v; },
    toast() {}, returnToFoodSoon() {}
  };
}

function startQuest(h) {
  for (let i = 0; i < 4; i++) UI.pressA(h); // BATTLE icon (index 3)
  UI.pressB(h); // battleMenu (mode: クエスト)
  UI.pressB(h); // quest stage picker (stage 1)
  UI.pressB(h); // start Area 1
}

function stepUiUntil(h, pred, maxMs) {
  const t0 = T;
  while (T - t0 < maxMs) {
    T += 50;
    UI.tickMinigame(h);
    if (pred()) return true;
  }
  return false;
}

console.log('1) Empty hunger/strength re-calls every heart-loss cycle & accrues additional CMs (item1 repro)');
{
  // 1a) Koromon (lossMin 30), awake 09:00, hunger=0, strength=4
  const s1 = mkMon('dmgz_koromon', 9, 0);
  s1.hunger = 0;
  stepMin(s1, 11, { keepStrength: true });
  eq([s1.careMistakes, E.isCallLit(s1), s1.dmgz.callHungerMissed], [1, false, true],
    '1a: +11min -> CM=1, CALL off');
  stepMin(s1, 19, { keepStrength: true }); // total +30min = 1 heart-loss cycle
  eq([s1.careMistakes, E.isCallLit(s1), s1.dmgz.callHungerMissed], [1, true, false],
    '1a: +30min (next lossMin cycle) -> hunger re-calls, CALL lit again');
  stepMin(s1, 10, { keepStrength: true }); // total +40min
  eq([s1.careMistakes, E.isCallLit(s1), s1.dmgz.callHungerMissed], [2, false, true],
    '1a: +40min (10m after re-call) -> CM=2, CALL off');
  stepMin(s1, 20, { keepStrength: true }); // total +60min
  eq([E.isCallLit(s1), s1.dmgz.callHungerMissed], [true, false],
    '1a: +60min -> third hunger call lights CALL again');
  stepMin(s1, 10, { keepStrength: true }); // total +70min
  eq(s1.careMistakes, 3, '1a: +70min -> CM=3');

  // 1b) Koromon (lossMin 30), awake 09:00, hunger=4, strength=0
  const s1b = mkMon('dmgz_koromon', 9, 0);
  s1b.strength = 0;
  stepMin(s1b, 11, { keepHunger: true });
  eq([s1b.careMistakes, E.isCallLit(s1b)], [1, false], '1b: strength=0 +11min -> CM=1, CALL off');
  stepMin(s1b, 19, { keepHunger: true }); // +30min
  eq([s1b.careMistakes, E.isCallLit(s1b)], [1, true], '1b: strength=0 +30min -> re-calls, CALL lit');
  stepMin(s1b, 10, { keepHunger: true }); // +40min
  eq([s1b.careMistakes, E.isCallLit(s1b)], [2, false], '1b: strength=0 +40min -> CM=2, CALL off');

  // 1c) Agumon (lossMin 48), natural depletion from hunger=1 -> 0 + UI callAlarm chime on re-call
  const prevDev = global.DeviceAudio;
  let alarms = 0;
  global.DeviceAudio = { callAlarm(en) { if (en) alarms++; }, beep() {} };
  try {
    UI.resetUi();
    const s1c = mkMon('dmgz_agumon', 9, 0);
    s1c.hunger = 1;
    const h1c = makeHost(s1c, { soundOn: true });
    UI.tickMinigame(h1c); // sync callWasLit = false
    stepMin(s1c, 48, { keepStrength: true, onMin: () => UI.tickMinigame(h1c) }); // 09:48 hunger -> 0
    eq([s1c.hunger, E.isCallLit(s1c), alarms], [0, true, 1], '1c: +48min natural empty lights CALL & chimes (1)');
    stepMin(s1c, 10, { keepStrength: true, onMin: () => UI.tickMinigame(h1c) }); // 09:58 timeout
    eq([s1c.careMistakes, E.isCallLit(s1c), alarms], [1, false, 1], '1c: +58min CM=1, CALL off');
    stepMin(s1c, 38, { keepStrength: true, onMin: () => UI.tickMinigame(h1c) }); // 10:36 (+96min) re-call!
    eq([s1c.careMistakes, E.isCallLit(s1c), alarms], [1, true, 2], '1c: +96min re-calls, lights CALL & chimes again (2)');
    stepMin(s1c, 10, { keepStrength: true, onMin: () => UI.tickMinigame(h1c) }); // 10:46 (+106min) CM=2
    eq([s1c.careMistakes, E.isCallLit(s1c)], [2, false], '1c: +106min CM=2, CALL off');

    // Muted re-call lights CALL without chiming
    UI.maybeChord(h1c, true, true); // mute
    stepMin(s1c, 38, { keepStrength: true, onMin: () => UI.tickMinigame(h1c) }); // +144min re-call muted
    eq([E.isCallLit(s1c), alarms], [true, 2], '1c: muted re-call lights CALL without chiming');
  } finally {
    if (prevDev === undefined) delete global.DeviceAudio; else global.DeviceAudio = prevDev;
  }

  // Sleeping does NOT re-call empty hunger/strength (v365 preserved)
  const sSlp = mkMon('dmgz_koromon', 19, 45); // Koromon sleeps at 20:00
  sSlp.lights = false;
  sSlp.hunger = 0;
  stepMin(sSlp, 11, { keepStrength: true }); // 19:56 CM=1, CALL off
  eq([sSlp.careMistakes, E.isCallLit(sSlp)], [1, false], 'pre-sleep CM=1');
  stepMin(sSlp, 4 * 60, { keepStrength: true }); // asleep 20:00..23:56
  eq([sSlp.sleeping, sSlp.careMistakes, E.isCallLit(sSlp)], [true, 1, false],
    'sleeping suppresses empty-heart re-calls and CMs');
}

console.log('2) Sleep pauses injury 6h, empty 12h, and pending 10m call timeout (item2 repro)');
{
  // 2a) Agumon injured at 19:00, lights off, sleeps 20:00-08:00 -> must NOT die at 01:00 or 08:00; dies at 13:00 (1h + 5h awake)
  const s2a = mkMon('dmgz_agumon', 19, 0);
  s2a.lights = false;
  E.triggerInjury(s2a);
  stepMin(s2a, 6 * 60); // 01:00 (asleep!)
  eq([s2a.dead, s2a.sleeping, s2a.injured], [false, true, true], '2a: still alive at 01:00 while sleeping');
  stepMin(s2a, 7 * 60); // 08:00 (wake up!)
  eq([s2a.dead, s2a.sleeping, s2a.injured], [false, false, true], '2a: wakes alive at 08:00 with 5h injury timer left');
  stepMin(s2a, 5 * 60 - 1); // 12:59 (5h59m awake injured)
  eq(s2a.dead, false, '2a: still alive at 12:59 (5h59m awake injured)');
  stepMin(s2a, 1); // 13:00 (exact 6h awake injured!)
  eq(s2a.dead, true, '2a: dies at exact 13:00 after 6 total awake injured hours');

  // 2a-control) Agumon injured at 09:00 awake -> dies at exact 15:00 (6h)
  const s2c0 = mkMon('dmgz_agumon', 9, 0);
  s2c0.lights = false;
  E.triggerInjury(s2c0);
  stepMin(s2c0, 359);
  eq(s2c0.dead, false, '2a-control: alive at 14:59');
  stepMin(s2c0, 1);
  eq(s2c0.dead, true, '2a-control: dies at exact 15:00 (6h awake)');

  // 2a-live-core-resilience) Even if shared js/ui.js L7627 clears state.sleeping=false every tick while injured,
  // engine keeps sleep cycle active (pauses injury timer & still recovers DP after 4h sleep & isAsleep()===true)!
  const s2res = mkMon('dmgz_agumon', 19, 0);
  s2res.lights = false;
  s2res.dp = 5;
  E.triggerInjury(s2res);
  stepMin(s2res, 6 * 60, { simulateCoreInjuredSleepClear: true }); // 01:00
  eq([s2res.dead, E.isAsleep(s2res), s2res.dp], [false, true, s2res.dpMax],
    '2a-resilience: survives sleep, E.isAsleep stays true, and 4h DP recovery works even when core clears state.sleeping');

  // 2b) Agumon hunger=0 at 19:55, sleeps 20:00-08:00 -> wakes at 08:00 ALIVE with CM=0, CALL=1; times out at 08:06
  const s2b = mkMon('dmgz_agumon', 19, 55);
  s2b.lights = false;
  s2b.hunger = 0;
  stepMin(s2b, 5, { keepStrength: true }); // 20:00 asleep
  eq([s2b.sleeping, s2b.dead, s2b.careMistakes, E.isCallLit(s2b)], [true, false, 0, false],
    '2b: falls asleep at 20:00 with 0 CM and CALL off');
  stepMin(s2b, 12 * 60, { keepStrength: true }); // 08:00 wake up!
  eq([s2b.sleeping, s2b.dead, s2b.careMistakes, E.isCallLit(s2b)], [false, false, 0, true],
    '2b: wakes at 08:00 ALIVE with CM=0 and resumed pending CALL');
  stepMin(s2b, 5, { keepStrength: true }); // 08:05 (9m awake total since 19:56)
  eq([s2b.dead, s2b.careMistakes, E.isCallLit(s2b)], [false, 0, true],
    '2b: at 08:05 (9m awake call) still 0 CM and CALL lit');
  stepMin(s2b, 1, { keepStrength: true }); // 08:06 (10m awake call)
  eq([s2b.dead, s2b.careMistakes, E.isCallLit(s2b)], [false, 1, false],
    '2b: at 08:06 (10m awake call) records CM=1 and stays alive');

  // 2b-2) Agumon hunger=0 at 16:00 (4h awake before 20:00 sleep), wakes 08:00 -> alive until 16:00 next day (12h awake)
  const s2b2 = mkMon('dmgz_agumon', 16, 0);
  s2b2.lights = false;
  s2b2.hunger = 0;
  stepMin(s2b2, 16 * 60, { keepStrength: true }); // 08:00 next day (4h awake + 12h sleep)
  eq([s2b2.dead, s2b2.sleeping], [false, false], '2b-2: wakes at 08:00 ALIVE (only 4h awake empty)');
  stepMin(s2b2, 8 * 60 - 1, { keepStrength: true }); // 15:59 (11h59m awake empty)
  eq(s2b2.dead, false, '2b-2: still alive at 15:59 (11h59m awake empty)');
  stepMin(s2b2, 2, { keepStrength: true }); // 16:01 (past 12h awake empty)
  eq(s2b2.dead, true, '2b-2: dies after 12 total awake empty hours');

  // 2c) Agumon strength=0 at 19:55, sleeps 20:00-08:00 -> wakes alive with CM=0, CALL=1; times out at 08:06
  const s2c = mkMon('dmgz_agumon', 19, 55);
  s2c.lights = false;
  s2c.strength = 0;
  stepMin(s2c, 12 * 60 + 5, { keepHunger: true }); // 08:00 wake up
  eq([s2c.sleeping, s2c.dead, s2c.careMistakes, E.isCallLit(s2c)], [false, false, 0, true],
    '2c: strength=0 wakes at 08:00 ALIVE with CM=0 and CALL lit');
  stepMin(s2c, 6, { keepHunger: true }); // 08:06
  eq([s2c.dead, s2c.careMistakes, E.isCallLit(s2c)], [false, 1, false],
    '2c: strength=0 times out for CM=1 at 08:06 without dying');
}

console.log('3) Quest stops immediately on round injury or 15th-injury death (item3 repro)');
{
  const origRandom = Math.random;
  try {
    // 3a) Injured in round 0 despite winning -> stops after round_end, returns to play, NO round 1, NO Area Clear
    Math.random = () => 0.01;
    UI.resetUi();
    const sInj = mkMon('dmgz_godzilla_1954', 12, 0);
    sInj.dp = sInj.dpMax; sInj.weight = 60;
    const hInj = makeHost(sInj);
    startQuest(hInj);
    ok(stepUiUntil(hInj, () => hInj.view === 'play', 40000), '3a: Quest exits to play after round 0 injury');
    eq([sInj.injured, sInj.dmgz.injuriesInForm, sInj.dead, sInj.battles, sInj.wins, !!sInj.dmgz.questCleared.area1],
      [true, 1, false, 1, 1, false],
      '3a: injured after winning round 0 -> stops at 1 battle, does NOT play rounds 1-2 or clear Area 1');

    // 3b) 15th injury death in round 0 -> exits directly to dying flow, NO round 1, NO Area Clear, battles === 1
    UI.resetUi();
    const sDie = mkMon('dmgz_godzilla_1954', 12, 0);
    sDie.dp = sDie.dpMax; sDie.weight = 60;
    sDie.dmgz.injuriesInForm = 14;
    const hDie = makeHost(sDie);
    startQuest(hDie);
    ok(stepUiUntil(hDie, () => hDie.view === 'dying', 40000), '3b: 15th-injury death exits directly to view=dying');
    eq([sDie.dead, sDie.dmgz.injuriesInForm, sDie.battles, sDie.wins, !!sDie.dmgz.questCleared.area1, UI._state().battle.on],
      [true, 15, 1, 1, false, false],
      '3b: 15th-injury death stops after round 0 (battles=1, Area 1 NOT cleared, battle.on=false)');

    // 3c) Boss round win + injury -> stops to play and does NOT mark Area 1 cleared
    Math.random = () => 0.5; // win rounds 0 & 1 cleanly without injury
    UI.resetUi();
    const sBossInj = mkMon('dmgz_godzilla_1954', 12, 0);
    sBossInj.dp = sBossInj.dpMax; sBossInj.weight = 60;
    const hBossInj = makeHost(sBossInj);
    startQuest(hBossInj);
    ok(stepUiUntil(hBossInj, () => UI._state().battle.roundIdx === 2 && UI._state().battle.phase === 'battle_banner', 90000),
      '3c: reached Area 1 boss battle_banner');
    Math.random = () => 0.01; // win boss + get injured
    ok(stepUiUntil(hBossInj, () => hBossInj.view === 'play', 40000), '3c: returns to play after boss round injury');
    eq([sBossInj.injured, !!sBossInj.dmgz.questCleared.area1, UI._state().battle.on], [true, false, false],
      '3c: injured on boss round does NOT grant Area Clear');
  } finally {
    Math.random = origRandom;
  }
}

console.log('4) Quest C cancel rules (Bandai manual p.14/16, item4 repro) + Encounter/Link unchanged');
{
  const origRandom = Math.random;
  try {
    Math.random = () => 0.5; // strong Godzilla 1954 wins without injury

    // 4a) Round 0 pre-battle phases (cutin_foe..battle_banner): C cancels with 0 DP spent & 0 battles
    for (const ph of ['cutin_foe', 'intro_foe', 'cutin_self', 'intro_self', 'battle_banner']) {
      UI.resetUi();
      const s = mkMon('dmgz_godzilla_1954', 12, 0);
      s.dp = 40; s.weight = 60;
      const h = makeHost(s);
      startQuest(h);
      ok(stepUiUntil(h, () => UI._state().battle.roundIdx === 0 && UI._state().battle.phase === ph, 20000),
        '4a: reached round 0 ' + ph);
      UI.pressC(h);
      eq([h.view, UI._state().battle.on, h.getSel(), s.dp, s.battles], ['play', false, -1, 40, 0],
        '4a: C at round 0 ' + ph + ' cancels Quest to play without spending DP');
    }

    // 4b) Round 0 clash: C is ignored
    {
      UI.resetUi();
      const s = mkMon('dmgz_godzilla_1954', 12, 0);
      s.dp = 40; s.weight = 60;
      const h = makeHost(s);
      startQuest(h);
      ok(stepUiUntil(h, () => UI._state().battle.roundIdx === 0 && UI._state().battle.phase === 'clash', 20000),
        '4b: reached round 0 clash');
      UI.pressC(h);
      eq([h.view, UI._state().battle.on, UI._state().battle.phase], ['battle', true, 'clash'],
        '4b: C during clash is ignored');
    }

    // 4c) Round 0 round_end (non-boss win): C cancels back to play without starting round 1
    {
      UI.resetUi();
      const s = mkMon('dmgz_godzilla_1954', 12, 0);
      s.dp = 40; s.weight = 60;
      const h = makeHost(s);
      startQuest(h);
      ok(stepUiUntil(h, () => UI._state().battle.roundIdx === 0 && UI._state().battle.phase === 'round_end', 40000),
        '4c: reached round 0 round_end');
      UI.pressC(h);
      eq([h.view, UI._state().battle.on, s.dp, s.battles], ['play', false, 39, 1],
        '4c: C at round 0 round_end cancels Quest to play (DP already spent for attempt, no round 1)');
    }

    // 4d) Round 1 pre-battle & Boss warn: C cancels back to play
    for (const spec of [{ rd: 1, ph: 'cutin_foe' }, { rd: 1, ph: 'battle_banner' }, { rd: 2, ph: 'warn' }]) {
      UI.resetUi();
      const s = mkMon('dmgz_godzilla_1954', 12, 0);
      s.dp = 40; s.weight = 60;
      const h = makeHost(s);
      startQuest(h);
      ok(stepUiUntil(h, () => UI._state().battle.roundIdx === spec.rd && UI._state().battle.phase === spec.ph, 90000),
        '4d: reached round ' + spec.rd + ' ' + spec.ph);
      UI.pressC(h);
      eq([h.view, UI._state().battle.on], ['play', false],
        '4d: C at round ' + spec.rd + ' ' + spec.ph + ' cancels Quest to play');
    }

    // 4e) Stage Boss VICTORY screen (round 2 round_end won=true): C MUST NOT cancel!
    {
      UI.resetUi();
      const s = mkMon('dmgz_godzilla_1954', 12, 0);
      s.dp = 40; s.weight = 60;
      const h = makeHost(s);
      startQuest(h);
      ok(stepUiUntil(h, () => UI._state().battle.roundIdx === 2 && UI._state().battle.phase === 'round_end', 120000),
        '4e: reached Boss victory round_end');
      ok(UI._state().battle.result && UI._state().battle.result.won, '4e: won Boss round');
      UI.pressC(h);
      eq([h.view, UI._state().battle.on, UI._state().battle.phase], ['battle', true, 'round_end'],
        '4e: C on Boss victory screen CANNOT cancel (Bandai manual p.14/16)');
      ok(stepUiUntil(h, () => UI._state().battle.phase === 'area_clear', 10000),
        '4e: proceeds cleanly to area_clear');
      ok(s.dmgz.questCleared.area1, '4e: Area 1 cleared after Boss victory');
    }

    // 4f) Stage Boss DEFEAT screen (round 2 round_end won=false): C CAN cancel!
    {
      UI.resetUi();
      const s = mkMon('dmgz_godzilla_1954', 12, 0);
      s.dp = 40; s.weight = 60;
      const h = makeHost(s);
      startQuest(h);
      ok(stepUiUntil(h, () => UI._state().battle.roundIdx === 2 && UI._state().battle.phase === 'battle_banner', 90000),
        '4f: reached Boss battle_banner');
      Math.random = () => 0.99; // lose Boss round without injury
      ok(stepUiUntil(h, () => UI._state().battle.roundIdx === 2 && UI._state().battle.phase === 'round_end', 30000),
        '4f: reached Boss defeat round_end');
      eq(UI._state().battle.result.won, false, '4f: lost Boss round');
      UI.pressC(h);
      eq([h.view, UI._state().battle.on], ['play', false], '4f: C on Boss defeat screen cancels back to play');
    }

    // 4g) Random Encounter & Link Battle C behavior unchanged
    {
      Math.random = () => 0.5;
      UI.resetUi();
      const sEnc = mkMon('dmgz_godzilla_1954', 12, 0);
      sEnc.dp = 40;
      E.triggerEncounterNow(sEnc, 'dmgz_godzilla_1994');
      const hEnc = makeHost(sEnc);
      ok(UI.startEncounterBattle(hEnc), '4g: started Random Encounter');
      UI.pressC(hEnc);
      eq([hEnc.view, UI._state().battle.on], ['battle', true],
        '4g: Random Encounter ignores C during battle (unchanged)');

      UI.resetUi();
      const sLink = mkMon('dmgz_godzilla_1954', 12, 0);
      sLink.dp = 40;
      const hLink = makeHost(sLink);
      ok(UI.startLinkBattle(hLink), '4g: started Link Battle');
      UI.pressC(hLink);
      eq([hLink.view, UI._state().battle.on], ['battleMenu', false],
        '4g: Link Battle link_wait C still returns to battleMenu (unchanged)');
    }
  } finally {
    Math.random = origRandom;
  }
}

console.log('5) Lights-off full-width black middle band + lit icon strips + visible Zz (even injured asleep) + Cold Mode');
{
  const origDoc = global.document;
  const origBgImage = Sp.bgImage;
  const canvasRects = [];
  const canvasDraws = [];
  global.document = {
    createElement(tag) {
      if (tag !== 'canvas') return {};
      const cv = {
        width: 0, height: 0,
        getContext() {
          return {
            _fill: '#000',
            set fillStyle(v) { this._fill = v; },
            get fillStyle() { return this._fill; },
            drawImage(im, x, y, w, h) { canvasDraws.push({ im, x, y, w, h }); },
            fillRect(x, y, w, h) { canvasRects.push({ x, y, w, h, c: this._fill }); }
          };
        }
      };
      return cv;
    }
  };
  const fakeBaseImg = { naturalWidth: 96, naturalHeight: 96 };
  Sp.bgImage = () => fakeBaseImg;

  try {
    UI.resetUi();
    const s = mkMon('dmgz_agumon', 20, 1); // Agumon bedtime 20:00
    s.lights = false;
    E.triggerInjury(s);
    stepMin(s, 1, { simulateCoreInjuredSleepClear: true }); // simulates app_i2a_2001.png (injured, 20:01, core cleared sleeping!)
    eq([s.injured, s.sleeping, E.isAsleep(s)], [true, false, true],
      '5a: mimics app_i2a_2001.png (injured at 20:02 after core cleared state.sleeping, E.isAsleep still true)');

    const h = makeHost(s, { view: 'play', tick: 0 });
    canvasRects.length = 0;
    canvasDraws.length = 0;
    const bgDark = UI.backdropFor(s);
    ok(bgDark && /_dark$/.test(bgDark.key), '5b: lights-off home backdropFor returns _dark key (' + (bgDark && bgDark.key) + ')');
    eq([bgDark.img.naturalWidth, bgDark.img.naturalHeight], [96, 96],
      '5b: lights-off backdrop canvas exposes 96x96 naturalWidth/naturalHeight for js/ui.js updateScreen97');
    ok(canvasDraws.some(d => d.im === fakeBaseImg && d.w === 96 && d.h === 96),
      '5b: preserves original background artwork on top/bottom icon strips');
    ok(canvasRects.some(r => r.x === 0 && r.y === 24 && r.w === 96 && r.h === 48 && r.c === '#000000'),
      '5b: paints full-width solid #000000 middle band (rows 24..71) edge-to-edge (no left/right sky bleed)');

    // Draw lights-off play screen: middle box black + official dark Zz (#3155adff) drawn even while injured asleep!
    h.ops.length = 0;
    UI.draw(h);
    ok(h.ops.some(o => o.w === 128 && o.h === 64 && o.c === '#000000'), '5c: playfield canvas filled solid black');
    const zOps = h.ops.filter(o => o.c === '#3155adff');
    ok(zOps.length > 0 && zOps.every(o => o.x >= 20 * 4 && o.y >= 4 * 4),
      '5c: official DMC 537/538 dark Zz (#3155adff) renders at (20, 4+beat) even when injured during sleep');

    // Opening a menu (e.g. LIGHT menu) while lights are off restores normal un-darkened background
    h.setSel(UI.SELECTABLE.indexOf('LIGHT'));
    UI.pressB(h);
    eq(h.view, 'lightMenu', '5d: opened lightMenu while lights off');
    const bgMenu = UI.backdropFor(s);
    ok(bgMenu && !/_dark/.test(bgMenu.key) && bgMenu.img === fakeBaseImg,
      '5d: backdropFor restores normal lit background inside menus');

    // Cold Mode priority over lights-off (v362 preserved)
    UI.pressA(h); UI.pressB(h); UI.pressB(h); // コールド -> コールド
    eq([s.dmgz.coldMode, s.lights, h.view], [true, false, 'play'], '5e: entered Cold Mode while lights off');
    const bgCold = UI.backdropFor(s);
    ok(bgCold && !/_dark/.test(bgCold.key) && bgCold.img === fakeBaseImg,
      '5e: Cold Mode takes priority over lights-off in backdropFor (v362 preserved)');
  } finally {
    Sp.bgImage = origBgImage;
    if (origDoc === undefined) delete global.document; else global.document = origDoc;
  }
}

performance.now = origPerfNow;
console.log('\nGodzilla v372 recheck test: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
