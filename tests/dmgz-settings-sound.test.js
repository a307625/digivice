#!/usr/bin/env node
'use strict';
// v370: Digital Monster COLOR Godzilla 70th Edition —
//   1) A+C mute shortcut requires main screen with no icon selected (getSel() < 0), stays in sync
//      with オンリョウ soundLv (0 <-> remembered non-zero 1/2), keeps calls active while muted,
//      and lowers WebAudio gain for soundLv === 1 (小) vs soundLv === 2 (大)
//   2) アカルサ (brightness) uses A to cycle and B to confirm & return to Settings menu
//   3) cycleActiveBg skips unlocked background keys lacking bundled PNGs (gcell_bg2, dmgz_bg_shobijin)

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

function makeHost(st, opts) {
  opts = opts || {};
  let view = opts.view || 'play';
  let sel = typeof opts.sel === 'number' ? opts.sel : -1;
  let snd = opts.soundOn !== undefined ? !!opts.soundOn : true;
  const toasts = [];
  const ctx = {
    fillStyle: '#000',
    clearRect() {}, fillRect() {}, strokeRect() {}, fillText() {}, drawImage() {},
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, rect() {}, clip() {}
  };
  return {
    state: st, ctx, toasts,
    get view() { return view; }, setView(v) { view = v; },
    getSel() { return sel; }, setSel(v) { sel = v; },
    DOT: 4, LCD_W: 128, LCD_H: 64, ITEM: 4, MON: 4, ANIM_MS: 500,
    fx: c => c * 4, fy: r => r * 4,
    animTick: () => 0, blitItem() {}, persist() {},
    isSoundOn: () => snd, setSoundOn(v) { snd = !!v; },
    toast(msg) { toasts.push(msg); },
    returnToFoodSoon() {}
  };
}

console.log('1) A+C mute shortcut requires no icon selected & stays synced with soundLv (0 <-> 1/2)');
{
  UI.resetUi();
  const st = E.defaultState('dmgz_egg_black', { now: 1700000000000 });
  E.enterForm(st, 'dmgz_agumon', false);
  st.hunger = 3; st.strength = 3;
  const host = makeHost(st, { view: 'play', sel: 0, soundOn: true });

  // Icon selected (sel = 0): A+C MUST NOT toggle mute
  eq(UI.maybeChord(host, true, true), false, 'A+C ignored when an icon is selected on main screen');
  eq([host.isSoundOn(), UI._state().soundLv], [true, 2], 'sound and soundLv unchanged when icon selected');

  // Clock view with sel >= 0: A+C STILL enters clock SET
  host.setView('clock');
  eq(UI.maybeChord(host, true, true), true, 'A+C on clock still enters SET even if sel >= 0');
  eq(UI._state().clockSet.on, true, 'clockSet.on enabled');
  UI.pressC(host);
  host.setView('play');

  // No icon selected (sel = -1): A+C mutes (2 -> 0) and restores (0 -> 2)
  host.setSel(-1);
  eq(UI.maybeChord(host, true, true), true, 'A+C on main screen with sel=-1 toggles mute');
  eq([host.isSoundOn(), UI._state().soundLv], [false, 0], 'A+C mutes host sound and sets soundLv=0');
  eq(UI.maybeChord(host, true, true), true, 'second A+C unmutes');
  eq([host.isSoundOn(), UI._state().soundLv], [true, 2], 'A+C restores host sound and remembered soundLv=2');

  // Set オンリョウ to 1 (小), exit, then A+C mute -> unmute restores soundLv=1 (not 2!)
  UI.openSettings(host);
  UI.pressA(host); // sel -> 1 (アカルサ)
  UI.pressA(host); // sel -> 2 (オンリョウ)
  UI.pressB(host); // enter sound sub-view (soundLv = 2)
  UI.pressA(host); // 2 -> 1 (小)
  eq([UI._state().soundLv, host.isSoundOn()], [1, true], 'オンリョウ A sets soundLv=1 (小)');
  UI.pressB(host); // Bandai p.27: B confirms & returns directly to play (sel = -1)
  eq([host.view, host.getSel()], ['play', -1], 'B in オンリョウ saves & returns directly to play with sel=-1');

  eq(UI.maybeChord(host, true, true), true, 'A+C mutes from soundLv=1');
  eq([host.isSoundOn(), UI._state().soundLv], [false, 0], 'muted: soundOn=false, soundLv=0');
  eq(UI.maybeChord(host, true, true), true, 'A+C unmutes back to remembered soundLv=1');
  eq([host.isSoundOn(), UI._state().soundLv], [true, 1], 'unmuted: soundOn=true, soundLv restored to 1 (小)');

  // Set オンリョウ to 0 (オフ), confirm with B (returns directly to play), then A+C unmutes cleanly
  UI.openSettings(host);
  UI.pressA(host); UI.pressA(host); UI.pressB(host); // enter sound sub-view (currently 1)
  UI.pressA(host); // preview 1 -> 0 (オフ), host stays on until B confirms
  eq([UI._state().soundLv, host.isSoundOn()], [0, true], 'オンリョウ A preview sets local soundLv=0 without muting host yet');
  UI.pressB(host); // confirms mute & returns directly to play
  eq([host.view, host.getSel(), host.isSoundOn()], ['play', -1, false], 'B in オンリョウ (オフ) mutes host and returns to play with sel=-1');
  eq(UI.maybeChord(host, true, true), true, 'A+C unmutes after muting via オンリョウ');
  eq([host.isSoundOn(), UI._state().soundLv], [true, 1], 'A+C after オンリョウ mute restores soundLv=1 and soundOn=true');
}

console.log('2) WebAudio gain (小 < 大), mute silence, and CALL icon remaining lit while muted');
{
  const origAC = global.AudioContext;
  const origDevAudio = global.DeviceAudio;
  const origAudioFx = global.AudioFx;
  const gainEvents = [];
  let alarmCalls = 0;

  global.AudioContext = function MockAudioContext() {
    this.currentTime = 0;
    this.destination = {};
    this.createOscillator = function () {
      return {
        type: '',
        frequency: { setValueAtTime() {} },
        connect() {}, start() {}, stop() {}
      };
    };
    this.createGain = function () {
      return {
        gain: {
          setValueAtTime(val) { gainEvents.push(val); },
          exponentialRampToValueAtTime() {}
        },
        connect() {}
      };
    };
  };
  global.DeviceAudio = { callAlarm(en) { if (en) alarmCalls++; }, beep() {} };
  delete global.AudioFx;

  try {
    UI.resetUi();
    const st = E.defaultState('dmgz_egg_black', { now: 1700000000000 });
    E.enterForm(st, 'dmgz_godzilla_1954', false);
    st.hunger = 3; st.strength = 3;
    const host = makeHost(st, { view: 'play', sel: -1, soundOn: true });

    // Loud (soundLv = 2): Godzilla motif plays at 0.06 gain
    gainEvents.length = 0;
    st.gameTime = 100;
    E.triggerEncounterNow(st, 'dmgz_godzilla_1994');
    UI.draw(host);
    ok(gainEvents.length === 6 && gainEvents.every(v => v === 0.06),
      'soundLv=2 (大) plays Godzilla motif at 0.06 gain (' + JSON.stringify(gainEvents) + ')');

    // Switch to Low (soundLv = 1): Godzilla motif plays quieter (0.025 < 0.06)
    UI.openSettings(host);
    UI.pressA(host); UI.pressA(host); UI.pressB(host);
    UI.pressA(host); // 2 -> 1 (小)
    UI.pressB(host); // returns directly to play
    eq([host.view, UI._state().soundLv], ['play', 1], 'switched to soundLv=1 (小) and returned to play');

    gainEvents.length = 0;
    st.gameTime = 200;
    E.triggerEncounterNow(st, 'dmgz_godzilla_1994');
    UI.draw(host);
    ok(gainEvents.length === 6 && gainEvents.every(v => v === 0.025 && v < 0.06),
      'soundLv=1 (小) plays Godzilla motif at lower 0.025 gain (' + JSON.stringify(gainEvents) + ')');

    // Low (soundLv = 1) local beep also uses lower WebAudio gain (0.025)
    gainEvents.length = 0;
    UI.openSettings(host); // triggers beep() at 0.025
    eq(gainEvents, [0.025], 'soundLv=1 (小) openSettings local beep plays at 0.025 gain');
    UI.pressA(host); UI.pressA(host); UI.pressA(host); UI.pressB(host); // デンゲン power off
    gainEvents.length = 0;
    UI.pressA(host); // wakeFromPowerOff triggers beep() at 0.025
    eq(gainEvents, [0.025], 'soundLv=1 (小) wakeFromPowerOff local beep plays at 0.025 gain');

    // Mute via A+C (soundLv = 0): motif is silent AND CALL icon still lights with zero chime
    UI.maybeChord(host, true, true);
    eq([UI._state().soundLv, host.isSoundOn()], [0, false], 'muted via A+C');
    gainEvents.length = 0;
    st.gameTime = 300;
    E.triggerEncounterNow(st, 'dmgz_godzilla_1994');
    UI.draw(host);
    eq(gainEvents.length, 0, 'soundLv=0 (オフ) silences playGodzillaMotif completely');
    st.dmgz.encounter = null;

    // Hunger drops to 0 while muted: CALL light is still ON, alarm does NOT sound
    st.hunger = 0;
    UI.tickMinigame(host);
    eq([E.isCallLit(st), UI.isCallLit(st), alarmCalls], [true, true, 0],
      'while muted, CALL icon still lights up without sounding callAlarm');

    // Unmute via A+C -> next false -> true call transition DOES chime (proving soundLv synced!)
    st.hunger = 3;
    UI.tickMinigame(host); // callWasLit -> false
    UI.maybeChord(host, true, true); // unmute -> soundLv=1, soundOn=true
    st.hunger = 0;
    UI.tickMinigame(host);
    eq(alarmCalls, 1, 'after A+C unmute, callAlarm sounds again on new call');
  } finally {
    if (origAC === undefined) delete global.AudioContext; else global.AudioContext = origAC;
    if (origDevAudio === undefined) delete global.DeviceAudio; else global.DeviceAudio = origDevAudio;
    if (origAudioFx === undefined) delete global.AudioFx; else global.AudioFx = origAudioFx;
  }
}

console.log('3) Settings アカルサ / オンリョウ (Bandai manual pp.25-27): B saves & returns to play/grave (sel=-1); C cancels without saving to menu; menu C returns to play/grave');
{
  UI.resetUi();
  const st = E.defaultState('dmgz_egg_black', { now: 1700000000000 });
  E.enterForm(st, 'dmgz_agumon', false);
  const host = makeHost(st, { view: 'play', sel: 2, soundOn: true });

  // 3a) Brightness: B confirms & returns directly to play with sel=-1
  UI.openSettings(host);
  UI.pressA(host); // sel -> 1 (アカルサ)
  UI.pressB(host);
  eq([UI._state().settingsSub, UI._state().brightnessLv], ['bright', 5], 'B opens アカルサ at level 5');

  UI.pressA(host); // 5 -> 1
  UI.pressA(host); // 1 -> 2
  UI.pressA(host); // 2 -> 3
  eq(UI._state().brightnessLv, 3, 'A adjusts brightness 5 -> 1 -> 2 -> 3');

  UI.pressB(host);
  eq([host.view, host.getSel(), UI._state().settingsSub, UI._state().brightnessLv], ['play', -1, 'menu', 3],
    'B in アカルサ saves brightness=3 and returns to play with sel=-1');

  // 3b) Brightness: C cancels without saving and returns to Settings menu; C from menu returns to play
  UI.openSettings(host);
  UI.pressA(host); // sel -> 1 (アカルサ)
  UI.pressB(host);
  UI.pressA(host); // preview 3 -> 4
  eq(UI._state().brightnessLv, 4, 'A previews brightness=4');
  UI.pressC(host);
  eq([host.view, UI._state().settingsSub, UI._state().brightnessLv], ['settings', 'menu', 3],
    'C in アカルサ returns to Settings menu without saving (reverted to 3)');
  UI.pressC(host);
  eq([host.view, host.getSel()], ['play', -1], 'C from Settings menu returns to play with sel=-1');

  // 3c) Volume: C cancels without saving (reverts soundLv & soundOn); B confirms & returns to play (sel=-1)
  UI.openSettings(host);
  UI.pressA(host); UI.pressA(host); // sel -> 2 (オンリョウ)
  UI.pressB(host);
  eq([UI._state().settingsSub, UI._state().soundLv, host.isSoundOn()], ['sound', 2, true], 'B opens オンリョウ at level 2');
  UI.pressA(host); // preview 2 -> 1
  UI.pressA(host); // preview 1 -> 0 (mute)
  eq([UI._state().soundLv, host.isSoundOn()], [0, true], 'A previews オンリョウ mute locally without muting host');
  UI.pressC(host);
  eq([host.view, UI._state().settingsSub, UI._state().soundLv, host.isSoundOn()], ['settings', 'menu', 2, true],
    'C in オンリョウ returns to Settings menu without saving (reverts soundLv=2 and keeps soundOn=true)');

  UI.pressB(host); // re-open オンリョウ (settingsSel is still 2)
  UI.pressA(host); // 2 -> 1
  UI.pressB(host); // confirm -> play, sel=-1
  eq([host.view, host.getSel(), UI._state().settingsSub, UI._state().soundLv, host.isSoundOn()], ['play', -1, 'menu', 1, true],
    'B in オンリョウ saves soundLv=1 and returns to play with sel=-1');

  // 3d) Dead monster: B in アカルサ / オンリョウ and C in Settings menu return to 'grave' with sel=-1
  st.dead = true;
  host.setView('settings'); host.setSel(1);
  // Enter アカルサ directly from menu
  UI.pressA(host); // sel 0 -> 1
  UI.pressB(host); // bright
  UI.pressA(host); // 3 -> 4
  UI.pressB(host); // confirm -> grave, sel=-1
  eq([host.view, host.getSel(), UI._state().brightnessLv], ['grave', -1, 4],
    'when dead, B in アカルサ saves and returns to grave with sel=-1');

  host.setView('settings'); host.setSel(1);
  UI.pressA(host); UI.pressA(host); // sel 0 -> 2 (オンリョウ)
  UI.pressB(host); // sound
  UI.pressA(host); // 1 -> 0
  UI.pressB(host); // confirm -> grave, sel=-1
  eq([host.view, host.getSel(), UI._state().soundLv], ['grave', -1, 0],
    'when dead, B in オンリョウ saves and returns to grave with sel=-1');

  host.setView('settings'); host.setSel(1);
  UI.pressC(host); // C from Settings menu when dead -> grave, sel=-1
  eq([host.view, host.getSel()], ['grave', -1],
    'when dead, C from Settings menu returns to grave with sel=-1');
}

console.log('4) cycleActiveBg cycles all bundled official Godzilla backgrounds in Humulos order');
{
  const st = E.defaultState('dmgz_egg_black', { now: 1700000000000 });
  E.enterForm(st, 'dmgz_godzilla_1994', false);
  st.dmgz.unlockedBgs.dmgz_bg_logo = true;
  st.dmgz.unlockedBgs.dmgz_bg_70th = true;
  st.dmgz.unlockedBgs.gcell_bg2 = true;
  st.dmgz.unlockedBgs.dmgz_bg_wargreymon_gerosion = true;
  st.dmgz.unlockedBgs.dmgz_bg_shobijin = true;

  const seen = [st.dmgz.activeBg];
  for (let i = 0; i < 7; i++) seen.push(E.cycleActiveBg(st));
  eq(seen, [
    'gcell',
    'gcell_bg2',
    'dmgz_bg_ocean_floor',
    'dmgz_bg_logo',
    'dmgz_bg_70th',
    'dmgz_bg_wargreymon_gerosion',
    'dmgz_bg_shobijin',
    'gcell'
  ], 'cycleActiveBg cycles all unlocked official Godzilla backgrounds cleanly');
}

console.log('\nGodzilla v370 settings & sound test: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
