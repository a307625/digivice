#!/usr/bin/env node
/**
 * v222 DM20 Phase 2A — core rules and the 10-icon face (Eric's decisions,
 * 2026-12-12): effort on win AND loss (not on cancel); 10-min calls with
 * hunger + strength empty together = 2 care mistakes; strength 0 for 12 h
 * does not kill; poop cap 4 + WTW-S stage table +/-15 %; awake-only
 * evolution, nap / 7:00 wake / 15-min wake, DP +10/h asleep, full at 3 h.
 * 1997 Ver.1-5 must stay as they were.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
global.EvolutionData = require('../js/evolution-data.js');
global.Evolution = require('../js/evolution.js');
const Engine = require('../js/engine.js');
const Devices = require('../js/devices/registry.js');
const D20 = require('../js/devices/dm20/data.js');
const P20 = require('../js/devices/dm20/profiles.js');

let passed = 0, failed = 0;
function ok(c, m) { if (c) passed++; else { failed++; console.log('  FAIL  ' + m); } }
function eq(a, b, m) { ok(a === b, m + ' (got ' + JSON.stringify(a) + ', expected ' + JSON.stringify(b) + ')'); }
const M = global.EvolutionData.MONSTERS;

function mk(egg, monId, extra) {
  const s = egg ? Engine.defaultState(1, egg) : Engine.defaultState(1);
  s.mon = monId;
  s.clockInitialized = true;
  Engine.applySpeciesCare(s, { setWeight: true });
  s.gameTime = 0; s.simAt = 0; s.stageEnteredGame = 0;
  s.lastReal = 1e12; s.speed = 1;
  s.sleeping = false; s.lights = true; s.napUntil = 0; s.awakeUntil = 0;
  s.hunger = 4; s.strength = 4; s.dead = false; s.poop = 0; s.injured = false; s.injuries = 0;
  s.lastHungerTick = 0; s.lastStrTick = 0; s.lastPoopAt = 0; s.awakeInStage = 0;
  s.calls = 0; s.cmForm = 0; s.sleepDist = 0;
  s.dp = s.dpMax || 0;
  s.clockOffset = 10 * 3600; // 10:00
  if (extra) Object.assign(s, extra);
  return s;
}
// advance game seconds in 60 s ticks; hook(s) after every tick
function run(s, sec, hook) {
  for (let t = 0; t < sec && !s.dead; t += 60) {
    const now = s.lastReal + 60000;
    Engine.tick(s, now);
    if (hook) hook(s);
  }
}
const clean = (s) => { s.poop = 0; s.injured = false; s.injuredAt = null; };
const hourOf = (s) => Math.floor((((s.clockOffset + s.gameTime) % 86400) + 86400) % 86400 / 3600);

console.log('1) 10-icon DM20 face vs 8-icon 1997 face');
{
  const p = Devices.profileFor(Engine.defaultState(1, 'zuba'));
  eq(JSON.stringify(p.layout.names_top), JSON.stringify(['STATUS', 'FEED', 'TRAIN', 'COLOSSEUM', 'FLUSH']), 'DM20 top row');
  eq(JSON.stringify(p.layout.names_bot), JSON.stringify(['LIGHT', 'MEDIC', 'ALBUM', 'CONNECT', 'CALL']), 'DM20 bottom row');
  eq(JSON.stringify(p.selectable), JSON.stringify(['STATUS', 'FEED', 'TRAIN', 'COLOSSEUM', 'FLUSH', 'LIGHT', 'MEDIC', 'ALBUM', 'CONNECT']), 'DM20 A-cycle: 9 icons in order');
  ok(p.selectable.indexOf('CALL') < 0, 'CALL is alert-only');
  eq(p.layout.icons_top.length, 5, '5 top slots'); eq(p.layout.icons_bot.length, 5, '5 bottom slots');
  [p.layout.icons_top, p.layout.icons_bot].forEach((row, r) => {
    for (let i = 1; i < 5; i++) {
      ok(row[i].left > row[i - 1].left + row[i - 1].width, 'row ' + r + ' slot ' + i + ' right of the previous, no overlap');
      ok(Math.abs((row[i].left - row[i - 1].left) - (row[1].left - row[0].left)) < 0.01, 'row ' + r + ' even pitch');
      eq(row[i].top, row[0].top, 'row ' + r + ' slot ' + i + ' aligned');
    }
    ok(row[0].left > p.layout.lcd.left && row[4].left + row[4].width < p.layout.lcd.left + p.layout.lcd.width, 'row ' + r + ' strictly inside LCD width');
  });
  eq(JSON.stringify(p.layout.lcd), JSON.stringify({ left: 13.098, top: 40.058, width: 31.6, height: 22.8 }), 'DM20 LCD inset inside shrunken screen opening');
  eq(p.layout.buttons, Devices.LAYOUT_1997.buttons, 'DM20 keeps the v25 buttons');
  eq(JSON.stringify(Devices.SELECTABLE_DM20), JSON.stringify(p.selectable), 'Devices.SELECTABLE_DM20 matches');
  Object.keys(Devices.DM20_EGGS).forEach((k) => {
    const q = Devices.profileFor(Engine.defaultState(1, k));
    eq(q.layout.names_top.length + q.layout.names_bot.length, 10, k + ': 10 icons');
  });
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  p.layout.names_top.concat(p.layout.names_bot).forEach((n) => {
    const f = 'icons/shell/dm20-icons/' + n.toLowerCase() + '.png';
    ok(fs.existsSync(path.join(ROOT, f)), f + ' exists');
    ok(sw.indexOf("'./" + f + "'") >= 0, f + ' precached in sw.js');
  });
  for (let v = 1; v <= 5; v++) {
    const q = Devices.profileFor(Engine.defaultState(v));
    eq(q.family, 'dm1997', 'Ver.' + v + ' family');
    eq(JSON.stringify(q.layout.names_top), JSON.stringify(['STATUS', 'FEED', 'TRAIN', 'BATTLE']), 'Ver.' + v + ' top row untouched');
    eq(JSON.stringify(q.layout.names_bot), JSON.stringify(['FLUSH', 'LIGHT', 'MEDIC', 'CALL']), 'Ver.' + v + ' bottom row untouched');
    eq(JSON.stringify(q.selectable), JSON.stringify(['STATUS', 'FEED', 'TRAIN', 'BATTLE', 'FLUSH', 'LIGHT', 'MEDIC']), 'Ver.' + v + ' 7 selectable');
    eq(q.layout, Devices.LAYOUT_1997C || q.layout, 'Ver.' + v + ' COLOR layout');
    ok(!q.layout.glyphDir, 'Ver.' + v + ' uses the 1997 glyphs');
  }
  const ui = fs.readFileSync(path.join(ROOT, 'js/ui.js'), 'utf8');
  ok(/id === 'COLOSSEUM' && currentDevice\(\)\.family === 'dm20'\) openDm20Colosseum\(\)/.test(ui), 'B on COLOSSEUM opens the DM20 CPU fight');
  ok(/id === 'CONNECT' && currentDevice\(\)\.family === 'dm20'\) openDm20Connect\(\)/.test(ui), 'B on CONNECT opens the link');
  ok(/id === 'ALBUM' && currentDevice\(\)\.family === 'dm20'\) openDm20Album\(\)/.test(ui), 'B on ALBUM opens the DM20 album');
  ok(/function openDm20Connect\(\)[\s\S]*?startLinkWait\(\);/.test(ui), 'Connect starts the link room');
  ok(/dm20BattleKind === 'colo' \? \['SINGLE', 'TAG'\]/.test(ui), 'Colosseum lists Single / Tag');
  // v224 Phase 2C: the Album became 4 tabs (A cycles / browses, B enters, C backs out).
  ok(/view === 'dm20Album'\) dm20AlbumA\(\)/.test(ui) && /view === 'dm20Album' && dm20AlbumBack\(\)/.test(ui) && /view === 'dm20Album' \|\| view === 'dm20Colo';/.test(ui), 'Album: A/B step, C (menu view) exits');
}

console.log('2) isDm20: DM20 device, any egg; 1997 stays 1997');
{
  for (let v = 1; v <= 5; v++) {
    ok(!Engine.isDm20(Engine.defaultState(v)), 'Ver.' + v + ' 1997 save is not DM20');
    const s = Engine.defaultState(v); s.deviceFamily = 'dm20';
    ok(Engine.isDm20(s), 'Ver.' + v + ' egg on a DM20 device runs DM20 rules');
    eq(Devices.profileFor(s).family, 'dm20', 'Ver.' + v + ' egg on a DM20 device keeps the DM20 face');
  }
  ok(Engine.isDm20(Engine.defaultState(1, 'zuba')), 'zuba egg is DM20');
  ok(Engine.isDm20({ deviceId: 'dm20-zuba', eggKind: 'ver1', mon: 'botamon' }), 'deviceId dm20-* is DM20');
  ok(!Engine.isDm20({ deviceId: 'dm1997-v1', eggKind: 'ver1', mon: 'botamon' }), 'deviceId dm1997-v1 is not');
}

console.log('3) Effort: win and loss count, cancel does not');
{
  const s = mk('zuba', 'zubamon'); s.train = 0;
  Engine.noteTrainingOpened(s); eq(s.train, 0, 'opening a DM20 training does not count');
  Engine.cancelTraining(s); eq(s.train, 0, 'C-cancelled training does not count');
  Engine.finishDm20Training(s, 0); eq(s.train, 1, 'lost wall (untouched) counts');
  Engine.finishDm20Training(s, 5); eq(s.train, 2, 'lost wall (half) counts');
  Engine.finishDm20Training(s, 13); eq(s.train, 3, 'won wall counts');
  Engine.finishDm20TagTraining(s, 0); eq(s.train, 4, 'lost tag counts');
  eq(Math.floor(s.train / 4), 1, '4 trainings = 1 effort heart');
  Engine.finishDm20TagTraining(s, 5); eq(s.train, 5, 'won tag counts');
  const v = mk(null, 'agumon', { deviceFamily: 'dm20' }); v.train = 0;
  Engine.noteTrainingOpened(v); eq(v.train, 0, 'Ver.1 egg on DM20: no count on open');
  Engine.cancelTraining(v); eq(v.train, 0, 'Ver.1 egg on DM20: cancel does not count');
  const o = mk(null, 'agumon'); o.train = 0;
  Engine.noteTrainingOpened(o); eq(o.train, 1, '1997 Ver.1 still counts on open (unchanged)');
}

console.log('4) Calls: 10 min on DM20, per need; 1997 20 min, one mistake');
{
  eq(Engine.DM20_CALL_TIMEOUT, 600, 'DM20 call timeout 600 s');
  const both = mk('zuba', 'zubamon', { hunger: 0, strength: 0 });
  run(both, 9 * 60); eq(both.calls, 0, 'both empty, 9 min: no mistake yet'); ok(Engine.isCallLit(both), 'CALL lit');
  run(both, 2 * 60); eq(both.calls, 2, 'both empty 10 min: 2 care mistakes');
  ok(!Engine.isCallLit(both), 'CALL out after the timeout');
  run(both, 30 * 60, (s) => { s.hunger = 0; s.strength = 0; }); eq(both.calls, 2, 'no retrigger while still empty');
  const h = mk('zuba', 'zubamon', { hunger: 0 });
  run(h, 11 * 60, (s) => { s.strength = 4; }); eq(h.calls, 1, 'hunger only: 1 care mistake');
  const st = mk('zuba', 'zubamon', { hunger: 0 });
  run(st, 5 * 60, (s) => { s.strength = 4; });
  st.strength = 0;
  run(st, 6 * 60); eq(st.calls, 1, 'staggered: hunger times out first (1)');
  run(st, 5 * 60); eq(st.calls, 2, 'then strength times out (2)');
  const fed = mk('zuba', 'zubamon', { hunger: 0, strength: 0 });
  run(fed, 5 * 60);
  fed.hunger = 2; // fed: only the hunger call clears
  run(fed, 6 * 60, (s) => { s.hunger = Math.max(s.hunger, 1); }); eq(fed.calls, 1, 'feeding clears only the hunger call; strength still counts');
  const v = mk(null, 'agumon', { hunger: 0, strength: 0 });
  eq(Engine.CALL_TIMEOUT, 1200, '1997 call timeout 20 min');
  run(v, 11 * 60); eq(v.calls, 0, '1997: no mistake at 11 min');
  run(v, 10 * 60); eq(v.calls, 1, '1997: both empty 20 min = 1 mistake (unchanged)');
}

console.log('5) Death: hunger 0 for 12 h kills DM20, strength 0 for 12 h does not');
{
  const h = mk('zuba', 'zubamon');
  run(h, 12 * 3600 + 120, (s) => { s.hunger = 0; s.strength = 4; clean(s); });
  ok(h.dead && h.deadReason === '飢餓過久', 'hunger 0 for 12 h: starvation (' + h.deadReason + ')');
  const st = mk('zuba', 'zubamon');
  run(st, 13 * 3600, (s) => { s.hunger = 4; s.strength = 0; clean(s); });
  ok(!st.dead, 'strength 0 for 13 h: alive (' + st.deadReason + ')');
}

console.log('6) Poop: cap 4, WTW-S table +/-15 %');
{
  const base = { baby1: 3, baby2: 30, rookie: 60, champion: 70, ultimate: 80, mega: 100 };
  Object.keys(base).forEach((st) => {
    eq(D20.DM20_POOP_MIN[st], base[st], st + ' base minutes');
    const lo = Engine.dm20PoopIntervalMs(st, () => 0), hi = Engine.dm20PoopIntervalMs(st, () => 0.999999), mid = Engine.dm20PoopIntervalMs(st, () => 0.5);
    eq(lo, Math.max(st === 'baby1' ? 120000 : 0, Math.round(base[st] * 60000 * 0.85)), st + ' min = base x 0.85');
    ok(Math.abs(hi - base[st] * 60000 * 1.15) < 2, st + ' max = base x 1.15');
    eq(mid, base[st] * 60000, st + ' middle = base');
    for (let i = 0; i < 200; i++) {
      const x = Engine.dm20PoopIntervalMs(st, Math.random);
      if (x < lo || x > hi + 1) { ok(false, st + ' random draw in bounds'); break; }
    }
    ok(lo >= 120000, st + ' never below 2 min');
  });
  eq(Engine.poopCapOf(mk('zuba', 'zubamon')), 4, 'DM20 cap 4');
  eq(Engine.poopCapOf(mk(null, 'agumon')), 8, '1997 cap 8 (unchanged)');
  const s = mk('zuba', 'zubamon', { poop: 3 });
  let first = null;
  run(s, 2 * 3600, (x) => { if (first == null && x.poop === 4) first = x.gameTime; });
  eq(s.poop, 4, 'reaches 4');
  ok(s.injured && s.injuries === 1, 'injured once at 4');
  ok(first >= 0.85 * 3600 - 60 && first <= 1.15 * 3600 + 60, 'rookie pile within 60 min +/-15 % (' + first + ' s)');
  run(s, 6 * 3600, (x) => { x.injured = false; x.hunger = 4; x.strength = 4; });
  eq(s.poop, 4, 'no more piles at 4'); eq(s.injuries, 1, 'no re-injury at 4');
  const b = mk('zuba', 'sakumon');
  let n = 0;
  run(b, 9 * 60, (x) => { n += x.poop; x.poop = 0; });
  ok(n >= 2 && n <= 4, 'Baby I: a pile every ~3 min (' + n + ' in 9 min)');
  // deterministic: the same save and grid draw the same piles
  const a1 = mk('zuba', 'zubamon'), a2 = mk('zuba', 'zubamon');
  run(a1, 5 * 3600, clean);
  for (let i = 0; i < 5; i++) run(a2, 3600, clean);
  eq(a1.lastPoopAt, a2.lastPoopAt, 'jitter is deterministic per grid');
}

console.log('7) Evolution, sleep, nap, DP');
{
  eq(JSON.stringify(D20.DM20_EVO_MIN), JSON.stringify({ egg: 1, baby1: 10, baby2: 360, rookie: 1440, champion: 2160, ultimate: 2880 }), 'durations 1m/10m/6h/24h/36h/48h');
  Object.keys(D20.DM20_STAGE_MIN).forEach((k) => eq(D20.DM20_STAGE_MIN[k], D20.DM20_EVO_MIN[k], k + ' engine table matches'));
  const egg = mk('zuba', 'egg_zuba');
  run(egg, 3 * 60);
  eq(M[egg.mon].stage, 'baby1', 'egg hatches about 1 min after SET');
  const b1 = mk('zuba', 'sakumon');
  run(b1, 9 * 60, clean); eq(b1.mon, 'sakumon', 'Baby I still at 9 min');
  run(b1, 2 * 60, clean); eq(M[b1.mon].stage, 'baby2', 'Baby I -> II at 10 min awake');
  // Baby II: a 3 h nap pauses evolution, hunger, strength and poop.
  const b2 = mk('zuba', 'sakuttomon');
  const r = Engine.confirmDm20Light(b2, 1);
  ok(r.nap && b2.sleeping, 'Lights Off in the day = 3 h nap');
  eq(b2.napUntil, 3 * 3600, 'napUntil = now + 3 h');
  run(b2, 3 * 3600 - 120);
  ok(b2.sleeping, 'still napping at 2 h 58 m');
  eq(b2.awakeInStage, 0, 'evolution timer paused while napping');
  eq(b2.hunger, 4, 'no hunger decay asleep'); eq(b2.strength, 4, 'no strength decay asleep'); eq(b2.poop, 0, 'no poop asleep');
  run(b2, 240);
  ok(!b2.sleeping, 'nap ends after 3 h');
  run(b2, 6 * 3600 - 15 * 60, (x) => { clean(x); x.hunger = 4; x.strength = 4; });
  eq(b2.mon, 'sakuttomon', 'Baby II not yet at 5 h 45 m awake');
  run(b2, 25 * 60, (x) => { clean(x); x.hunger = 4; x.strength = 4; });
  eq(M[b2.mon].stage, 'rookie', 'Baby II -> Child after 6 h awake (nap not counted)');
  // nap that overlaps bedtime turns into the night's sleep, wake 7:00
  const n = mk('zuba', 'zubamon');
  const bed = n.sleepStart;
  n.clockOffset = ((bed - 1) * 3600 + 86400) % 86400;
  Engine.confirmDm20Light(n, 1);
  run(n, 4 * 3600);
  ok(n.sleeping, 'nap overlapping bedtime keeps sleeping (' + hourOf(n) + ':00)');
  let woke = null;
  run(n, 14 * 3600, (x) => { if (woke == null && !x.sleeping) woke = hourOf(x); if (!x.sleeping) { x.hunger = 4; x.strength = 4; clean(x); } });
  eq(woke, 7, 'wakes at 7:00');
  eq(n.calls, 0, 'no care mistakes over the night');
  // 15-minute wake at bedtime, no mistake, no disturbance
  const w = mk('zuba', 'zubamon');
  w.clockOffset = ((w.sleepStart + 1) * 3600) % 86400;
  run(w, 120, (x) => { x.lights = false; });
  ok(w.sleeping, 'asleep at bedtime');
  const r2 = Engine.confirmDm20Light(w, 0);
  ok(r2.woken && !w.sleeping, 'Lights On wakes it');
  run(w, 14 * 60);
  ok(!w.sleeping, 'still awake at 14 min');
  w.lights = false;
  run(w, 3 * 60);
  ok(w.sleeping, 'back asleep after 15 min');
  eq(w.calls, 0, 'waking is not a care mistake'); eq(w.sleepDist || 0, 0, 'waking is not a sleep disturbance');
  // DP +10 per hour asleep, full at 3 h
  const d = mk('zuba', 'zubaeagermon');
  eq(d.dpMax, 28, 'Adult DP cap 28');
  d.dp = 0;
  Engine.confirmDm20Light(d, 1);
  run(d, 3600); eq(d.dp, 10, '+10 after 1 h asleep');
  run(d, 3600); eq(d.dp, 20, '+20 after 2 h asleep');
  run(d, 3600); eq(d.dp, 28, 'full after 3 h asleep');
  const aw = mk('zuba', 'zubaeagermon'); aw.dp = 0;
  run(aw, 2 * 3600, clean); eq(aw.dp, 0, 'no DP regen while awake');
  // 1997 sleeping DP is untouched (8 h rule)
  const o = mk(null, 'greymon'); o.dp = 0; o.sleeping = true; o.lights = false; o.clockOffset = 22 * 3600;
  run(o, 3600); eq(o.dp, 0, '1997: no hourly DP regen asleep (unchanged)');
}

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
