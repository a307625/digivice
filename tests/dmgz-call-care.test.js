#!/usr/bin/env node
'use strict';
// v365: Digital Monster COLOR Godzilla 70th Edition — Call light, Care Mistakes,
// Stage I (Botamon) hatch hunger/strength=0 + call, and Call alarm sound (DeviceAudio.callAlarm).

const path = require('path');
const ROOT = path.resolve(__dirname, '..');

let passed = 0, failed = 0;
function ok(c, m) { if (c) passed++; else { failed++; console.error('  FAIL:', m); } }
function eq(a, b, m) {
  const sa = JSON.stringify(a), sb = JSON.stringify(b);
  ok(sa === sb, m + (sa === sb ? '' : ' (got ' + sa + ', expected ' + sb + ')'));
}

global.window = global;
require(path.join(ROOT, 'js/devices/dmc-godzilla/data.js'));
require(path.join(ROOT, 'js/devices/dmc-godzilla/sprites.js'));
const E = require(path.join(ROOT, 'js/devices/dmc-godzilla/engine.js'));
const UI = require(path.join(ROOT, 'js/devices/dmc-godzilla/ui.js'));

function makeHost(st, soundOn) {
  let view = 'play', sel = -1, snd = !!soundOn;
  const ctx = {
    fillStyle: '#000',
    clearRect() {}, fillRect() {}, strokeRect() {}, fillText() {}, drawImage() {},
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, rect() {}, clip() {}
  };
  return {
    state: st, ctx,
    get view() { return view; }, setView(v) { view = v; },
    getSel() { return sel; }, setSel(v) { sel = v; },
    DOT: 4, LCD_W: 128, LCD_H: 64, ITEM: 4, MON: 4, ANIM_MS: 500,
    fx: c => c * 4, fy: r => r * 4,
    animTick: () => 0, blitItem() {}, persist() {},
    isSoundOn: () => snd, setSoundOn(v) { snd = !!v; }, returnToFoodSoon() {}
  };
}

function setClock(s, hour, min) {
  s.clockOffset = (((hour * 3600 + (min || 0) * 60) - (s.gameTime || 0)) % 86400 + 86400) % 86400;
}

function advSec(s, sec) {
  let left = sec;
  while (left > 0) {
    const step = Math.min(60, left);
    E.tick(s, s.lastReal + step * 1000, { rng: () => 0.99 });
    left -= step;
  }
}

console.log('1) Random Encounter does NOT light CALL icon (Bandai manual + nhoko + Humulos)');
{
  const t0 = 1700000000000;
  const st = E.defaultState('dmgz_egg_black', { now: t0 });
  E.enterForm(st, 'dmgz_godzilla_1954', false);
  setClock(st, 12, 0);
  st.hunger = 4; st.strength = 4;
  eq(E.isCallLit(st), false, 'healthy awake monster has CALL off');
  E.triggerEncounterNow(st, 'dmgz_godzilla_1994');
  ok(!!st.dmgz.encounter, 'encounter active');
  eq(E.isCallLit(st), false, 'CALL icon remains false during Random Encounter');
  eq(UI.isCallLit(st), false, 'UI.isCallLit also returns false during Random Encounter');
}

console.log('2) Hunger 0 / Strength 0 10-min timeout turns CALL off (+1 CM, -8 G-Cells); sleeping suppresses hunger/strength call');
{
  // Hunger 0 timeout (10 min)
  const stH = E.defaultState('dmgz_egg_black', { now: 1700000000000 });
  E.enterForm(stH, 'dmgz_godzilla_1954', false);
  setClock(stH, 10, 0);
  stH.evoDueAt = Infinity;
  stH.hunger = 0; stH.strength = 4;
  E.addGCells(stH, 40);

  advSec(stH, 60); // starts callHungerAt at t=60
  eq([E.isCallLit(stH), stH.careMistakes, stH.dmgz.gCells], [true, 0, 40], 'hunger=0 lights CALL at start of 10-min window');
  advSec(stH, 9 * 60); // 9 min elapsed since callHungerAt
  eq([E.isCallLit(stH), stH.careMistakes, stH.dmgz.gCells], [true, 0, 40], 'hunger=0 CALL still lit at 9 min with 0 CM');
  advSec(stH, 60); // 10 min elapsed -> timeout!
  eq([E.isCallLit(stH), stH.dmgz.callHungerMissed, stH.careMistakes, stH.dmgz.gCells], [false, true, 1, 32],
    'at 10 min hunger=0 records +1 CM, -8 G-Cells, and turns CALL off');

  // Strength 0 timeout (10 min)
  const stS = E.defaultState('dmgz_egg_black', { now: 1700000000000 });
  E.enterForm(stS, 'dmgz_godzilla_1954', false);
  setClock(stS, 10, 0);
  stS.evoDueAt = Infinity;
  stS.hunger = 4; stS.strength = 0;
  E.addGCells(stS, 40);

  advSec(stS, 60);
  eq([E.isCallLit(stS), stS.careMistakes], [true, 0], 'strength=0 lights CALL at start of 10-min window');
  advSec(stS, 9 * 60);
  eq([E.isCallLit(stS), stS.careMistakes], [true, 0], 'strength=0 CALL still lit at 9 min');
  advSec(stS, 60);
  eq([E.isCallLit(stS), stS.dmgz.callStrengthMissed, stS.careMistakes, stS.dmgz.gCells], [false, true, 1, 32],
    'at 10 min strength=0 records +1 CM, -8 G-Cells, and turns CALL off');

  // Hungry monster asleep with lights off -> CALL is OFF (no hunger/strength call during sleep)
  const stSlp = E.defaultState('dmgz_egg_black', { now: 1700000000000 });
  E.enterForm(stSlp, 'dmgz_godzilla_1954', false); // sleeps at 23:00
  setClock(stSlp, 22, 59);
  stSlp.evoDueAt = Infinity;
  stSlp.hunger = 0; stSlp.strength = 0;
  E.setLights(stSlp, false);
  advSec(stSlp, 60);
  ok(stSlp.sleeping && !stSlp.lights, 'hungry monster fell asleep with lights off');
  eq(E.isCallLit(stSlp), false, 'sleeping with lights off suppresses hunger/strength CALL');

  // Hungry monster asleep with lights on -> CALL is only for lights; turning lights off turns CALL off even with hunger=0
  const stSlpOn = E.defaultState('dmgz_egg_black', { now: 1700000000000 });
  E.enterForm(stSlpOn, 'dmgz_godzilla_1954', false);
  setClock(stSlpOn, 22, 59);
  stSlpOn.evoDueAt = Infinity;
  stSlpOn.hunger = 0; stSlpOn.strength = 0;
  advSec(stSlpOn, 60);
  ok(stSlpOn.sleeping && stSlpOn.lights && E.isCallLit(stSlpOn), 'sleeping with lights on shows lights-off CALL');
  E.setLights(stSlpOn, false);
  eq(E.isCallLit(stSlpOn), false, 'turning lights off clears CALL during sleep even while hunger=0 & strength=0');
}

console.log('3) Stage I (Botamon) hatches with hunger=0, strength=0, CALL=true; requires both >0; safe 10-min evolution');
{
  const t0 = 1700000000000;
  const st = E.defaultState('dmgz_egg_black', { now: t0 });
  setClock(st, 10, 0);
  eq(E.isCallLit(st), false, 'egg does not light CALL');
  E.tick(st, t0 + 8 * 1000);
  eq([st.mon, st.stage, st.hunger, st.strength, st.weight], ['dmgz_botamon', 'I', 0, 0, 5],
    'Botamon hatches with hunger=0, strength=0, weight=5');
  eq(E.isCallLit(st), true, 'Botamon immediately lights CALL on hatch');

  // Feeding meat alone leaves strength=0 -> CALL stays ON
  E.feed(st, 'meat');
  eq([st.hunger, st.strength, E.isCallLit(st)], [1, 0, true], 'feeding meat alone keeps Botamon CALL lit while strength=0');

  // Restoring strength (protein or training) turns CALL OFF
  E.applyTrainPhase2(st, true);
  eq([st.hunger, st.strength, E.isCallLit(st)], [1, 1, false], 'restoring strength after meat turns Botamon CALL off');

  // Completely ignored Botamon for 10 min does NOT die, suffers 0 CM / 0 G-Cell loss, and evolves cleanly to Koromon
  const stIgn = E.defaultState('dmgz_egg_black', { now: t0 });
  setClock(stIgn, 10, 0);
  E.tick(stIgn, t0 + 8 * 1000);
  E.addGCells(stIgn, 40);
  advSec(stIgn, 10 * 60);
  eq([stIgn.dead, stIgn.mon, stIgn.stage, stIgn.careMistakes, stIgn.dmgz.gCells],
    [false, 'dmgz_koromon', 'II', 0, 40],
    'ignored Botamon survives and evolves to Koromon with 0 CM and preserved G-Cells');
}

console.log('4) Godzilla Call alarm sound: false -> true chimes once via DeviceAudio.callAlarm, respects mute & save load');
{
  const prevDev = global.DeviceAudio;
  const prevFx = global.AudioFx;
  try {
    const alarms = [];
    global.DeviceAudio = { callAlarm(en) { if (en) alarms.push('callAlarm'); }, beep() {} };
    delete global.AudioFx;

    // Loading an already-calling save must NOT trigger a spurious alarm on first draw/tick
    const stLoaded = E.defaultState('dmgz_egg_black');
    E.enterForm(stLoaded, 'dmgz_botamon', false); // hunger=0, strength=0 -> already calling
    UI.resetUi();
    const hLoaded = makeHost(stLoaded, true);
    UI.tickMinigame(hLoaded);
    UI.draw(hLoaded);
    eq(alarms.length, 0, 'loading an already-calling save does not chime spuriously');

    // Transition false -> true triggers DeviceAudio.callAlarm(true) exactly once
    const st = E.defaultState('dmgz_egg_black');
    E.enterForm(st, 'dmgz_godzilla_1954', false);
    st.hunger = 4; st.strength = 4;
    UI.resetUi();
    const h = makeHost(st, true);
    UI.tickMinigame(h); // observes lit=false
    eq(alarms.length, 0, 'no alarm while CALL is off');

    st.hunger = 0; // false -> true!
    UI.tickMinigame(h);
    UI.draw(h);
    UI.tickMinigame(h);
    eq(alarms.length, 1, 'false -> true transition fires DeviceAudio.callAlarm exactly once (no repeat)');

    // Care clears call (true -> false), then another false -> true chimes again
    E.feed(st, 'meat');
    UI.tickMinigame(h); // observes lit=false
    st.strength = 0; // false -> true!
    UI.draw(h);
    eq(alarms.length, 2, 'subsequent false -> true transition fires DeviceAudio.callAlarm again');

    // Muted via Settings (soundLv === 0) suppresses alarm even if host.isSoundOn() stays true
    E.applyTrainPhase2(st, true);
    UI.tickMinigame(h); // lit=false
    UI.openSettings(h);
    UI.pressA(h); UI.pressA(h); // sel=2 (オンリョウ)
    UI.pressB(h); // enter sound sub-view (soundLv=2)
    UI.pressA(h); // 1 (中)
    UI.pressA(h); // 0 (オフ)
    eq(UI._state().soundLv, 0, 'Settings sets soundLv = 0 (オフ)');
    h.setSoundOn(true); // force host sound flag true to prove soundLv === 0 alone mutes call alarm
    h.setView('play');
    st.hunger = 0; // false -> true while soundLv === 0!
    UI.tickMinigame(h);
    UI.draw(h);
    eq(alarms.length, 2, 'soundLv === 0 suppresses call alarm');

    // Fallback to beep when DeviceAudio.callAlarm is absent
    delete global.DeviceAudio;
    const fallbackBeeps = [];
    global.AudioFx = { beep(f, d) { fallbackBeeps.push({ f, d }); } };
    const stFb = E.defaultState('dmgz_egg_black');
    E.enterForm(stFb, 'dmgz_godzilla_1954', false);
    stFb.hunger = 4; stFb.strength = 4;
    UI.resetUi();
    const hFb = makeHost(stFb, true);
    UI.tickMinigame(hFb);
    stFb.hunger = 0;
    UI.tickMinigame(hFb);
    eq(fallbackBeeps.length, 1, 'falls back to beep when DeviceAudio.callAlarm is unavailable');
  } finally {
    if (prevDev === undefined) delete global.DeviceAudio; else global.DeviceAudio = prevDev;
    if (prevFx === undefined) delete global.AudioFx; else global.AudioFx = prevFx;
  }
}

console.log('\nGodzilla call & care test: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
