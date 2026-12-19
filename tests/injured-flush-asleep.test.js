#!/usr/bin/env node
'use strict';
/**
 * v176 (Eric 2026-12-05), 1997 bricks Ver.1-5:
 *  2  an injured Digimon (skull icon) refuses feeding and training; MEDICAL still works
 *  3  flushing while asleep (lights on or off) cleans, but no happy + sun cheer follows
 * (Items 4 / 5, the C / B skips, are in ver1-button-lock.test.js section 1 and 12.)
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

global.EvolutionData = require('../js/evolution-data.js');
global.Evolution = require('../js/evolution.js');
const Engine = require('../js/engine.js');
const src = fs.readFileSync(path.join(__dirname, '../js/ui.js'), 'utf8');

let passed = 0, failed = 0;
function ok(c, m) { if (c) passed++; else { failed++; console.log('  FAIL  ' + m); } }
function eq(a, b, m) { ok(JSON.stringify(a) === JSON.stringify(b), m + ' (got ' + JSON.stringify(a) + ', expected ' + JSON.stringify(b) + ')'); }
function rookieOf(v) {
  const M = global.EvolutionData.MONSTERS;
  return Object.keys(M).find((id) => M[id].stage === 'rookie' && Number(M[id].version) === v && !M[id].egg);
}
function mk(mon, extra) {
  const M = global.EvolutionData.MONSTERS;
  const s = Engine.defaultState(Number((M[mon] || {}).version) || 1);
  s.mon = mon;
  Engine.applySpeciesCare(s, { setWeight: true });
  return Object.assign(s, { mon: mon || 'agumon', hunger: 2, strength: 1, weight: 30, dp: 3, dpMax: 3, train: 0, dead: false, sleeping: false, lights: true, injured: false }, extra || {});
}

console.log('2a) Engine: injured 1997 pet refuses food and training, heal still works');
for (const mon of [1, 2, 3, 4, 5].map(rookieOf)) {
  const s = mk(mon);
  ok(Engine.feedMeat(s).ok === true, mon + ': healthy meat accepted');
  ok(Engine.canTrain(s) === true, mon + ': healthy can train');
  s.injured = true; s.injuredAt = s.gameTime || 0;
  const h0 = s.hunger, w0 = s.weight, sat0 = s.satietyFilled || 0, str0 = s.strength, p0 = s.proteinRemainder || 0;
  const m = Engine.feedMeat(s), p = Engine.feedProtein(s);
  eq([m.ok, m.reason, p.ok, p.reason], [false, 'injured', false, 'injured'], mon + ': injured meat and protein refused');
  eq([s.hunger, s.weight, s.satietyFilled || 0, s.strength, s.proteinRemainder || 0], [h0, w0, sat0, str0, p0], mon + ': a refused meal changes nothing');
  ok(Engine.canTrain(s) === false, mon + ': injured cannot train');
  const t0 = s.train;
  eq(Engine.noteTrainingOpened(s).ok, false, mon + ': injured training open is refused');
  eq(s.train, t0, mon + ': ... and not counted');
  const hr = Engine.heal(s);
  ok(hr.ok === true, mon + ': MEDICAL still works while injured');
  // cure (some Digimon need more doses) then everything works again
  for (let i = 0; i < 4 && s.injured; i++) Engine.heal(s);
  ok(!s.injured, mon + ': cured after the doses');
  ok(Engine.feedMeat(s).ok === true && Engine.canTrain(s) === true, mon + ': after the cure feeding and training work again');
}
{
  // v271: a DM20-line save (SPECIAL_EGGS) also refuses training and food while injured.
  const eggs = global.EvolutionData.SPECIAL_EGGS || {};
  const kind = Object.keys(eggs)[0];
  if (kind) {
    const s = mk('agumon', { eggKind: kind, injured: true, hunger: 2, strength: 1 });
    ok(Engine.canTrain(s) === false, 'special-egg / DM20 line: injured cannot train');
    const meal = Engine.feedMeat(s);
    ok(meal && meal.ok === false && meal.reason === 'injured', 'special-egg / DM20 line: injured refuses food');
  } else ok(true, 'no special egg data');
}

console.log('2b) UI: a refused meal / training uses the normal refuse behaviour');
{
  function block(name) { const a = src.indexOf('  function ' + name + '('); return src.slice(a, src.indexOf('\n  }\n', a) + 4); }
  const w = { pose: [], timers: [] };
  const sb = {
    state: mk('agumon', { injured: true }), view: 'food', sel: 1, foodSel: 0, feedReturnPending: false,
    eatAnim: { on: false }, window: { Engine }, persist() {}, brickThreeBite: () => false, lastAnimAt: 0,
    playPose(n, ms) { w.pose.push([n, ms]); },
    setTimeout(f, ms) { w.timers.push([f, ms]); }, performance: { now: () => 0 },
    selectable: () => ['STATUS', 'FEED', 'TRAIN'], dm20Asleep: () => false, disturb() {},
    dm20DualOn: () => false, dm20Both: () => false, dm20Ui: () => null, is1997Brick: () => true,
    mon: () => ({ stage: 'rookie' }), currentDevice: () => ({ family: 'dm1997', version: 1 }),
    noteTrainingOpened() {}, nextTrainGen() {}
  };
  vm.createContext(sb);
  vm.runInContext(block('doFeed') + block('startTrain') + '\nthis.doFeed = doFeed; this.startTrain = startTrain;', sb);
  sb.doFeed();
  eq(w.pose[0], ['refuse', 1100], 'injured feed: the normal refusal head-shake (same as a full pet)');
  ok(sb.feedReturnPending === true && !sb.eatAnim.on, 'injured feed: no eating animation, back to the food menu afterwards');
  eq(sb.state.hunger, 2, 'injured feed: the meal was not applied');
  w.timers[0][0]();
  eq([sb.view, sb.sel], ['food', 1], 'injured feed: returns to the food menu on FEED, nothing stuck busy');
  sb.foodSel = 1; w.pose = []; sb.state.strength = 1;
  sb.doFeed();
  eq([w.pose[0], sb.state.strength], [['refuse', 1100], 1], 'injured protein: refused too, strength unchanged');
  sb.view = 'play'; w.pose = [];
  sb.startTrain();
  eq([w.pose[0], sb.view], [['refuse', 2000], 'play'], 'injured training: the normal refusal, stays on the home screen');
  sb.state.injured = false; sb.foodSel = 0; w.pose = [];
  sb.doFeed();
  ok(sb.eatAnim.on && w.pose.length === 0, 'cured: feeding eats normally');
}

console.log('3) Flush while asleep: cleans, no happy + sun');
{
  const a = src.indexOf('  function doFlush() {');
  const doFlushSrc = src.slice(a, src.indexOf('\n  }\n', a) + 4);
  const b = src.indexOf('    if (flushAnim.on) {\n      var v1fl');
  const tickSrc = src.slice(b, src.indexOf("    if (state && (view === 'play' || view === 'train'", b));
  function run(sleeping, lights, family) {
    const w = { poses: [] };
    const sb = {
      state: mk('agumon', { poop: 2, sleeping, lights }), flushAnim: { on: false }, flushLastAt: 0, now: 0,
      FLUSH97_MS: 30, FLUSH97_STEPS: 40, FLUSH_MS: 60, FLUSH97_HAPPY_MS: 4000,
      window: { Engine }, persist() {},
      playPose(n, ms, extra) { w.poses.push([n, ms, extra]); },
      is1997Brick: () => family !== 'dm20', monFrame: () => 'idle0', animTick: () => 0
    };
    vm.createContext(sb);
    vm.runInContext(doFlushSrc + '\nthis.doFlush = doFlush;', sb);
    sb.doFlush();
    w.piles = sb.state.poop;
    const step = new Function('s', 'with (s) { ' + 'now = s.now; ' + tickSrc.replace(/\bnow\b/g, 'now') + ' }');
    for (let i = 0; i < 80 && sb.flushAnim.on; i++) { sb.now += 30; vm.runInContext('now = ' + sb.now + ';', sb); vm.runInContext(tickSrc, sb); }
    w.on = sb.flushAnim.on;
    return w;
  }
  let r = run(false, true);
  eq([r.piles, r.on, r.poses.length], [0, false, 1], 'awake: the pile is cleaned and one cheer starts');
  eq(r.poses[0], ['happy', 4000, 'flush'], 'awake: happy + sun cheer, 4000 ms (4 times)');
  for (const lights of [true, false]) {
    r = run(true, lights);
    eq([r.piles, r.on, r.poses.length], [0, false, 0], 'asleep, lights ' + (lights ? 'on' : 'off') + ': cleaned normally, NO cheer');
  }
  ok(/flushAnim = \{ on: true, t: 0, n: n, off: 0, asleep: !!state\.sleeping, empty: n <= 0,/.test(src), 'doFlush records the sleep state at the start');
  ok(/if \(!flushAnim\.asleep && !state\.sleeping && !flushAnim\.empty\) playPose\('happy', FLUSH97_HAPPY_MS, 'flush'\)/.test(src), 'the cheer is skipped when asleep at the start or at the end (v179: and after an empty flush)');
}

console.log('1) Ver.2-5 miss scene: no angry face (the angry shout is the 4-time end pose)');
{
  const m = src.match(/function ver25TrainScene\([^)]*\) \{[\s\S]*?\n  \}/)[0];
  const pre = 'var V25 = { shotHold: 500, shot: 667 }; function v25Layout(){return { mon: 24, target: 0, from: 16, to: 8, shotMs: 667 };} function clamp01(v){return v<0?0:v>1?1:v;} function lerp(a,b,t){return a+(b-a)*t;} function shotDot97(c,f,t){return t<f?Math.ceil(c-1e-6):Math.floor(c+1e-6);}';
  const scene = new Function(pre + m + '; return ver25TrainScene;')();
  for (const ms of [0, 250, 500, 750, 999]) {
    const mon = scene('meter', 'miss', ms, 9, false).filter((e) => e.kind === 'mon');
    eq(mon.map((e) => e.frame), ['idle0'], 'miss scene at ' + ms + ' ms: Digimon stands (idle0), never angry');
  }
  ok(scene('meter', 'miss', 0, 9, false).some((e) => e.kind === 'target' && e.frame === 'idle0'), 'miss still leaves the target standing');
}

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
