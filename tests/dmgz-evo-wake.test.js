#!/usr/bin/env node
'use strict';
// v367: Digital Monster COLOR Godzilla 70th Edition —
//   1) Missed evolution permanent lockout (Stage IV / V / VI) + Stage IV / V post-timeout 5+ CM death check
//      (Stage VI / VI+ keep 48h rule; Stage I-III do not get permanent lockout)
//   2) LCD poweredOff auto-wake on evolve (view === 'evo'), new call (isCallLit false -> true),
//      and new poop (poop count increases); no wake on view === 'dying' or unchanged state.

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

function setClock(s, hour, min) {
  s.clockOffset = (((hour * 3600 + (min || 0) * 60) - (s.gameTime || 0)) % 86400 + 86400) % 86400;
}

// Advance simulation hours in 1h chunks while keeping hunger/strength/poop safe
// so we isolate evolution / care-mistake death rules cleanly.
function advHoursSafe(s, hours, rng) {
  const r = typeof rng === 'function' ? rng : () => 0.99;
  let remSec = Math.round(hours * 3600);
  while (remSec > 0 && !s.dead) {
    const chunk = Math.min(1800, remSec); // 30-min steps (well below lossMin / poop cap)
    s.hunger = 4;
    s.strength = 4;
    s.poop = 0;
    s.injured = false;
    s.dmgz.emptySince = null;
    s.dmgz.injuredSince = null;
    s.lights = false; // prevent sleep lights-off care mistakes during long advances
    E.tick(s, s.lastReal + chunk * 1000, { rng: r });
    remSec -= chunk;
  }
}

function makeHost(st, soundOn) {
  let view = 'play', sel = -1, snd = !!soundOn;
  const ops = [];
  const ctx = {
    _fill: '#000',
    get fillStyle() { return this._fill; },
    set fillStyle(v) { this._fill = v; },
    clearRect(x, y, w, h) { ops.push(['clear', x, y, w, h]); },
    fillRect(x, y, w, h) { ops.push(['rect', x, y, w, h, this._fill]); },
    strokeRect() {}, fillText() {}, drawImage() {},
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, rect() {}, clip() {}
  };
  return {
    state: st, ctx, ops,
    get view() { return view; }, setView(v) { view = v; },
    getSel() { return sel; }, setSel(v) { sel = v; },
    evoFx: { t: 1000, from: 'dmgz_agumon', to: 'dmgz_greymon' },
    DOT: 4, LCD_W: 128, LCD_H: 64, ITEM: 4, MON: 4, ANIM_MS: 500,
    fx: c => c * 4, fy: r => r * 4,
    animTick: () => 0, blitItem() {}, persist() {},
    isSoundOn: () => snd, setSoundOn(v) { snd = !!v; }, returnToFoodSoon() {}
  };
}

function powerOffViaSettings(host) {
  host.setView('settings');
  UI.pressA(host); // 0 -> 1 (アカルサ)
  UI.pressA(host); // 1 -> 2 (オンリョウ)
  UI.pressA(host); // 2 -> 3 (デンゲン)
  UI.pressB(host); // confirm デンゲン -> poweredOff = true
}

console.log('1) Stage IV missed evolution permanently locks evolution & enables post-timeout 5+ CM death');
{
  // 1a) Miss Stage IV evolution (unmet battle count), verify permanent lockout even after meeting reqs & save/load
  const st = E.defaultState('dmgz_egg_black', { now: 1700000000000 });
  E.enterForm(st, 'dmgz_greymon', false); // Stage IV, 36h timer
  setClock(st, 10, 0);
  st.careMistakes = 2;
  st.battles = 0;

  advHoursSafe(st, 35.5);
  eq([st.mon, st.dead, st.dmgz.evoPendingDeathCheck], ['dmgz_greymon', false, false],
    'Stage IV before 36h: still alive, evoPendingDeathCheck false');
  ok(isFinite(st.evoDueAt), 'Stage IV before 36h: evoDueAt still finite');

  advHoursSafe(st, 0.5); // hits 36h
  eq([st.mon, st.dead, st.dmgz.evoPendingDeathCheck], ['dmgz_greymon', false, true],
    'Stage IV at 36h with <5 CMs and unmet reqs: stays alive, evoPendingDeathCheck = true');
  eq(st.evoDueAt, Infinity, 'Stage IV missed evolution locks evoDueAt to Infinity');

  // Now fulfill all evolution conditions and advance +48h -> MUST NOT retry evolution
  st.battles = 15;
  st.wins = 15;
  st.losses = 0;
  advHoursSafe(st, 48, () => 0.01);
  eq([st.mon, st.dead], ['dmgz_greymon', false],
    'Stage IV never retries evolution after timer expires even when requirements are met later');

  // JSON save/load round-trip (Infinity -> null) must keep permanent lockout and pending death flag
  const reloaded = E.migrateState(JSON.parse(JSON.stringify(st)));
  eq(reloaded.evoDueAt, null, 'JSON round-trip turns Infinity into null');
  eq(reloaded.dmgz.evoPendingDeathCheck, true, 'JSON round-trip preserves evoPendingDeathCheck');
  advHoursSafe(reloaded, 12, () => 0.01);
  eq([reloaded.mon, reloaded.dead], ['dmgz_greymon', false],
    'after save/load, missed Stage IV still never retries evolution');

  // Accumulating 5th CM AFTER timeout immediately triggers death on the next simStep
  reloaded.careMistakes = 5;
  E.tick(reloaded, reloaded.lastReal + 60 * 1000, { rng: () => 0.99 });
  eq(reloaded.dead, true, 'Stage IV dies immediately when careMistakes reaches 5 after timeout');

  // 1b) Already at 5+ CMs before 36h -> survives until 36h, then dies immediately at 36h
  const stCm = E.defaultState('dmgz_egg_black', { now: 1700000000000 });
  E.enterForm(stCm, 'dmgz_greymon', false);
  setClock(stCm, 10, 0);
  stCm.careMistakes = 5;
  advHoursSafe(stCm, 35.5);
  eq(stCm.dead, false, 'Stage IV with 5 CMs does not die before 36h timer expires');
  advHoursSafe(stCm, 0.5);
  eq([stCm.dead, stCm.dmgz.evoPendingDeathCheck], [true, true],
    'Stage IV with 5 CMs dies immediately upon 36h expiration');

  // 1c) Dead-end Stage IV (Chibi Godzilla) locks at 36h and dies once CMs reach 5
  const stChibi = E.defaultState('dmgz_egg_black', { now: 1700000000000 });
  E.enterForm(stChibi, 'dmgz_chibi_godzilla', false);
  setClock(stChibi, 10, 0);
  stChibi.careMistakes = 3;
  advHoursSafe(stChibi, 36);
  eq([stChibi.dead, stChibi.evoDueAt, stChibi.dmgz.evoPendingDeathCheck], [false, Infinity, true],
    'dead-end Stage IV Chibi Godzilla locks at 36h with evoPendingDeathCheck = true');
  stChibi.careMistakes = 5;
  E.tick(stChibi, stChibi.lastReal + 60 * 1000, { rng: () => 0.99 });
  eq(stChibi.dead, true, 'dead-end Stage IV Chibi Godzilla dies at 5 CMs after 36h');
}

console.log('2) Stage V missed evolution (failed win-ratio roll & dead-end) locks permanently + post-timeout 5+ CM death');
{
  // 2a) Failed win-ratio roll at 48h (50% WR -> 25% chance; rng=0.80 fails)
  const st = E.defaultState('dmgz_egg_black', { now: 1700000000000 });
  E.enterForm(st, 'dmgz_godzilla_jr', false); // Stage V, 48h timer
  setClock(st, 10, 0);
  st.careMistakes = 0;
  st.battles = 15;
  st.wins = 10;
  st.losses = 10; // 50% lifetime WR -> 25% evo chance

  advHoursSafe(st, 48, () => 0.80);
  eq([st.mon, st.dead, st.evoDueAt, st.dmgz.evoPendingDeathCheck],
    ['dmgz_godzilla_jr', false, Infinity, true],
    'Stage V failing win-ratio roll at 48h permanently locks evolution and sets evoPendingDeathCheck');

  // Raising WR to 90% and waiting 24h must NOT retry evolution
  st.wins = 90;
  st.losses = 10;
  advHoursSafe(st, 24, () => 0.01);
  eq([st.mon, st.dead], ['dmgz_godzilla_jr', false],
    'Stage V never retries evolution after failed win-ratio roll');

  // Hitting 5 CMs afterwards immediately triggers death
  st.careMistakes = 5;
  E.tick(st, st.lastReal + 60 * 1000, { rng: () => 0.99 });
  eq(st.dead, true, 'Stage V dies immediately on reaching 5 CMs after missed evolution');

  // 2b) Dead-end Stage V (Zilla & Fire Rodan)
  for (const deadEnd of ['dmgz_zilla', 'dmgz_fire_rodan']) {
    const s = E.defaultState('dmgz_egg_black', { now: 1700000000000 });
    E.enterForm(s, deadEnd, false);
    setClock(s, 10, 0);
    s.careMistakes = 4;
    advHoursSafe(s, 48);
    eq([s.dead, s.evoDueAt, s.dmgz.evoPendingDeathCheck], [false, Infinity, true],
      deadEnd + ' locks at 48h with <5 CMs');
    s.careMistakes = 5;
    E.tick(s, s.lastReal + 60 * 1000, { rng: () => 0.99 });
    eq(s.dead, true, deadEnd + ' dies immediately once CMs reach 5 after 48h');
  }
}

console.log('3) Stage VI / VI+ keep 48h + 5 CM rule (and Stage VI does not retry evolution after 48h)');
{
  // 3a) Stage VI Godzilla 1994 without Fragment misses Burning Godzilla at 48h
  const st6 = E.defaultState('dmgz_egg_black', { now: 1700000000000 });
  E.enterForm(st6, 'dmgz_godzilla_1994', false);
  setClock(st6, 10, 0);
  st6.dmgz.fromFragment = false;
  st6.careMistakes = 2;
  advHoursSafe(st6, 48);
  eq([st6.mon, st6.dead, st6.evoDueAt, st6.dmgz.evoPendingDeathCheck],
    ['dmgz_godzilla_1994', false, Infinity, false],
    'Stage VI locks evoDueAt at 48h without setting evoPendingDeathCheck (uses 48h rule)');

  // Even if fragment/battles are toggled later, Stage VI does not retry evolution at 60h
  st6.dmgz.fromFragment = true;
  st6.battles = 15;
  st6.wins = 15;
  advHoursSafe(st6, 12, () => 0.01);
  eq([st6.mon, st6.dead], ['dmgz_godzilla_1994', false],
    'Stage VI does not retry evolution after 48h');

  // At >=48h in form, hitting 5 CMs triggers death via the Stage VI 48h rule
  st6.careMistakes = 5;
  E.tick(st6, st6.lastReal + 60 * 1000, { rng: () => 0.99 });
  eq(st6.dead, true, 'Stage VI dies when careMistakes >= 5 at/after 48h in form');

  // 3b) Stage VI with 5 CMs BEFORE 48h stays alive until 48h, then dies at 48h
  const st6Early = E.defaultState('dmgz_egg_black', { now: 1700000000000 });
  E.enterForm(st6Early, 'dmgz_wargreymon_g', false);
  setClock(st6Early, 10, 0);
  st6Early.careMistakes = 5;
  advHoursSafe(st6Early, 47.5);
  eq(st6Early.dead, false, 'Stage VI with 5 CMs stays alive before 48h in form');
  advHoursSafe(st6Early, 0.5);
  eq(st6Early.dead, true, 'Stage VI with 5 CMs dies at 48h in form');

  // 3c) Stage VI+ Burning Godzilla keeps 48h + 5 CM rule
  const st6p = E.defaultState('dmgz_egg_black', { now: 1700000000000 });
  E.enterForm(st6p, 'dmgz_burning_godzilla', false);
  setClock(st6p, 10, 0);
  st6p.careMistakes = 5;
  advHoursSafe(st6p, 47.5);
  eq(st6p.dead, false, 'Stage VI+ Burning Godzilla stays alive before 48h');
  advHoursSafe(st6p, 0.5);
  eq(st6p.dead, true, 'Stage VI+ Burning Godzilla dies at 48h with 5 CMs');
}

console.log('4) Stage III and below do NOT apply permanent lockout or evoPendingDeathCheck');
{
  const st3 = E.defaultState('dmgz_egg_black', { now: 1700000000000 });
  E.enterForm(st3, 'dmgz_monodramon', false); // Stage III, 24h
  setClock(st3, 10, 0);
  // Synthetic case where area7Cleared=false & blue=0 -> evaluateEvolution returns null
  st3.dmgz.area7Cleared = false;
  st3.careMistakes = 5;
  advHoursSafe(st3, 24);
  eq([st3.dead, st3.dmgz.evoPendingDeathCheck], [false, false],
    'Stage III never enables evoPendingDeathCheck or dies from missed-evo 5 CM rule');
  ok(isFinite(st3.evoDueAt), 'Stage III never permanently locks evoDueAt to Infinity');
}

console.log('5) LCD poweredOff auto-wake on evolve, call, and poop (NOT on dying or initial sync)');
{
  let alarmCalls = 0;
  const origDevAudio = global.DeviceAudio;
  global.DeviceAudio = {
    beep() {},
    callAlarm(on) { if (on) alarmCalls++; }
  };

  try {
    // 5a) Evolve wakes poweredOff via tickMinigame
    UI.resetUi();
    const stEvo = E.defaultState('dmgz_egg_black', { now: 1700000000000 });
    E.enterForm(stEvo, 'dmgz_agumon', false);
    stEvo.hunger = 3; stEvo.strength = 3; stEvo.poop = 0;
    const hEvo = makeHost(stEvo, true);
    powerOffViaSettings(hEvo);
    eq([UI._state().poweredOff, hEvo.view], [true, 'play'],
      'デンゲン sets poweredOff = true and returns host.view to play so ticks keep running');
    hEvo.ops.length = 0;
    UI.draw(hEvo);
    ok(hEvo.ops.length === 1 && hEvo.ops[0][0] === 'rect' && hEvo.ops[0][5] === '#000000',
      'poweredOff draws solid black LCD before wake event');

    hEvo.setView('evo');
    UI.tickMinigame(hEvo);
    eq([UI._state().poweredOff, hEvo.view], [false, 'evo'],
      'tickMinigame clears poweredOff on host.view === evo without leaving evo view');

    // 5b) Evolve also wakes poweredOff directly inside draw(host) even if tickMinigame was not called first
    powerOffViaSettings(hEvo);
    eq(UI._state().poweredOff, true, 'powered off again before direct draw evo test');
    hEvo.setView('evo');
    hEvo.ops.length = 0;
    UI.draw(hEvo);
    eq(UI._state().poweredOff, false, 'draw(host) clears poweredOff on host.view === evo');
    ok(!hEvo.ops.some(o => o[0] === 'rect' && o[3] === 128 && o[4] === 64 && o[5] === '#000000'),
      'evo frame renders normally instead of solid black screen');

    // 5c) New CALL (isCallLit false -> true) wakes poweredOff & chimes
    UI.resetUi();
    alarmCalls = 0;
    const stCall = E.defaultState('dmgz_egg_black', { now: 1700000000000 });
    E.enterForm(stCall, 'dmgz_agumon', false);
    stCall.hunger = 3; stCall.strength = 3; stCall.poop = 0;
    const hCall = makeHost(stCall, true);
    UI.draw(hCall);
    powerOffViaSettings(hCall);
    eq(UI._state().poweredOff, true, 'poweredOff before hunger call');

    // Random Encounter is NOT a call and must NOT wake poweredOff
    E.triggerEncounterNow(stCall, 'dmgz_godzilla_1994');
    UI.tickMinigame(hCall);
    eq([UI._state().poweredOff, alarmCalls], [true, 0],
      'Random Encounter does not wake poweredOff or trigger call alarm');
    stCall.dmgz.encounter = null;

    // Hunger drops to 0 -> isCallLit false -> true wakes poweredOff & triggers alarm
    stCall.hunger = 0;
    UI.tickMinigame(hCall);
    eq([UI._state().poweredOff, alarmCalls], [false, 1],
      'new hunger CALL (false -> true) auto-wakes poweredOff and plays callAlarm');

    // Powering off while ALREADY calling does NOT immediately wake on unchanged true state
    powerOffViaSettings(hCall);
    UI.tickMinigame(hCall);
    UI.draw(hCall);
    eq([UI._state().poweredOff, alarmCalls], [true, 1],
      'unchanged already-lit CALL stays poweredOff without spurious wake or re-chime');

    // Sleep lights-on call transitioning false -> true also wakes poweredOff
    stCall.hunger = 3;
    UI.tickMinigame(hCall); // callWasLit -> false (stays poweredOff)
    eq(UI._state().poweredOff, true, 'call clearing does not wake poweredOff');
    stCall.sleeping = true;
    stCall.lights = true;
    stCall.dmgz.callLightsAt = 100;
    stCall.dmgz.callLightsMissed = false;
    UI.tickMinigame(hCall);
    eq([UI._state().poweredOff, alarmCalls], [false, 2],
      'new sleep lights-on CALL auto-wakes poweredOff and plays callAlarm');

    // 5d) New POOP (poop count increases) wakes poweredOff
    UI.resetUi();
    const stPoop = E.defaultState('dmgz_egg_black', { now: 1700000000000 });
    E.enterForm(stPoop, 'dmgz_agumon', false);
    stPoop.hunger = 3; stPoop.strength = 3; stPoop.poop = 1;
    const hPoop = makeHost(stPoop, false);
    powerOffViaSettings(hPoop);
    UI.draw(hPoop);
    eq(UI._state().poweredOff, true, 'unchanged poop=1 stays poweredOff');

    // Flushing/decreasing poop must NOT wake
    stPoop.poop = 0;
    UI.tickMinigame(hPoop);
    eq(UI._state().poweredOff, true, 'poop decreasing 1 -> 0 does not wake poweredOff');

    // New poop 0 -> 1 wakes poweredOff
    stPoop.poop = 1;
    UI.tickMinigame(hPoop);
    eq(UI._state().poweredOff, false, 'new poop (0 -> 1) auto-wakes poweredOff');

    // Also works when called directly through draw(host)
    powerOffViaSettings(hPoop);
    stPoop.poop = 2;
    hPoop.ops.length = 0;
    UI.draw(hPoop);
    eq(UI._state().poweredOff, false, 'new poop (1 -> 2) also auto-wakes inside draw(host)');
    ok(!hPoop.ops.some(o => o[0] === 'rect' && o[3] === 128 && o[4] === 64 && o[5] === '#000000'),
      'poop wake draws play screen immediately instead of solid black');

    // 5e) view === 'dying' MUST NOT auto-wake poweredOff (no hardware source)
    UI.resetUi();
    const stDie = E.defaultState('dmgz_egg_black', { now: 1700000000000 });
    E.enterForm(stDie, 'dmgz_agumon', false);
    stDie.hunger = 3; stDie.strength = 3; stDie.poop = 0;
    const hDie = makeHost(stDie, false);
    powerOffViaSettings(hDie);
    stDie.dead = true;
    hDie.setView('dying');
    UI.tickMinigame(hDie);
    hDie.ops.length = 0;
    UI.draw(hDie);
    eq(UI._state().poweredOff, true, 'host.view === dying does NOT auto-wake poweredOff');
    ok(hDie.ops.length === 1 && hDie.ops[0][0] === 'rect' && hDie.ops[0][5] === '#000000',
      'dying while poweredOff keeps LCD blank');
  } finally {
    global.DeviceAudio = origDevAudio;
  }
}

console.log('\nGodzilla v367 evo lockout & LCD auto-wake test: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
