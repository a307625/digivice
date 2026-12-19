#!/usr/bin/env node
/**
 * v271 (Eric 2026-12-20): on the DM20 an injured Digimon (skull) refuses
 * food, training, Colosseum, and link battles until MEDICAL. Poop alone
 * does not block those actions.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

global.EvolutionData = require('../js/evolution-data.js');
global.Evolution = require('../js/evolution.js');
const Engine = require('../js/engine.js');
const ui = fs.readFileSync(path.join(__dirname, '../js/ui.js'), 'utf8');

let passed = 0, failed = 0;
function ok(c, m) { if (c) passed++; else { failed++; console.log('  FAIL  ' + m); } }
function eq(a, b, m) { ok(JSON.stringify(a) === JSON.stringify(b), m + ' (got ' + JSON.stringify(a) + ', expected ' + JSON.stringify(b) + ')'); }

function mk(extra) {
  const s = Engine.defaultState(1, 'zuba');
  s.mon = 'agumon';
  Engine.applySpeciesCare(s, { setWeight: true });
  Object.assign(s, {
    hunger: 2, strength: 2, weight: 20, dp: 8, dpMax: 14,
    dead: false, sleeping: false, lights: true,
    injured: false, injuredAt: null, poop: 0,
    deviceFamily: 'dm20', train: 0
  }, extra || {});
  return s;
}

console.log('1) injured DM20 refuses food, training, and battle');
{
  const s = mk({ injured: true, injuredAt: 0, poop: 4 });
  const h0 = s.hunger, w0 = s.weight, str0 = s.strength, p0 = s.proteinRemainder || 0, t0 = s.train;
  const meat = Engine.feedMeat(s), protein = Engine.feedProtein(s);
  eq([meat.ok, meat.reason, protein.ok, protein.reason], [false, 'injured', false, 'injured'], 'meat and protein refused');
  eq([s.hunger, s.weight, s.strength, s.proteinRemainder || 0], [h0, w0, str0, p0], 'a refused meal changes nothing');
  ok(Engine.canTrain(s) === false, 'cannot train');
  eq(Engine.noteTrainingOpened(s).ok, false, 'opening training is refused');
  eq(s.train, t0, 'refused training is not counted');
  const wall = Engine.finishDm20Training(s, 80);
  ok(wall && wall.ok === false && wall.reason === 'injured', 'finishDm20Training refuses');
  eq(s.train, t0, 'refused wall result is not counted');
  const tag = Engine.finishDm20TagTraining(s, 5);
  ok(tag && tag.ok === false && tag.reason === 'injured', 'finishDm20TagTraining refuses');
  ok(Engine.canBattle(s) === false, 'cannot battle / Colosseum / link');
  const fight = Engine.recordBattle(s, 'win', () => 0.99);
  ok(fight && fight.ok === false && fight.reason === 'injured', 'recordBattle reason injured');
}

console.log('2) poop without injury does not block; heal restores actions');
{
  const dirty = mk({ poop: 4, injured: false });
  ok(Engine.feedMeat(dirty).ok === true, '4 piles, healthy: meat accepted');
  ok(Engine.canTrain(dirty) === true, '4 piles, healthy: can train');
  ok(Engine.canBattle(dirty) === true, '4 piles, healthy: can battle');
  const s = mk({ injured: true, injuredAt: 0, hunger: 2, strength: 2 });
  for (let i = 0; i < 4 && s.injured; i++) Engine.heal(s);
  ok(!s.injured, 'cured after MEDICAL');
  ok(Engine.feedMeat(s).ok === true && Engine.canTrain(s) === true && Engine.canBattle(s) === true, 'after the cure feed / train / battle work');
}

console.log('3) two-pet feed: the injured pet refuses, the healthy pet still eats');
{
  const s = mk({ hunger: 2 });
  if (Engine.dm20HatchSecond) {
    s.secondEggUnlocked = true;
    const hatched = Engine.dm20HatchSecond(s, 1, 'zuba');
    if (hatched && hatched.ok && s.slots && s.slots[1]) {
      s.slots[0].mon = 'agumon';
      s.slots[1].mon = 'gabumon';
      s.slots[0].injured = true;
      s.slots[0].hunger = 2;
      s.slots[1].injured = false;
      s.slots[1].hunger = 2;
      s.slots[1].dead = false;
      s.slots[1].sleeping = false;
      s.activeView = 'both';
      if (Engine.dm20Focus) Engine.dm20Focus(s, 0);
      const fed = Engine.dm20Feed(s, 'meat');
      const r0 = fed && fed.results && fed.results[0];
      const r1 = fed && fed.results && fed.results[1];
      ok(r0 && r0.ok === false && r0.reason === 'injured', 'left injured pet refuses meat');
      ok(r1 && r1.ok === true, 'right healthy pet still eats');
    } else ok(true, 'second egg hatch skipped');
  } else ok(true, 'no dual hatch');
}

console.log('4) UI still gates train / Colosseum / link on the engine checks');
{
  ok(/if \(!window\.Engine\.canTrain\(state\)\) \{\s*playPose\('refuse', 2000\);/.test(ui), 'startTrain refuses when canTrain is false');
  ok(/if \(!window\.Engine\.canBattle\(state\)\) \{ view = 'play'; playPose\('refuse', 2000\); return; \}/.test(ui), 'link wait refuses when canBattle is false');
  ok(/dm20PetCanFight\(state, 0\) \|\| window\.Engine\.dm20PetCanFight\(state, 1\)/.test(ui), 'Colosseum opens only if an on-screen pet can fight');
  function block(name) { const a = ui.indexOf('  function ' + name + '('); return ui.slice(a, ui.indexOf('\n  }\n', a) + 4); }
  const w = { pose: [], timers: [] };
  const sb = {
    state: mk({ injured: true, injuredAt: 0 }), view: 'food', sel: 1, foodSel: 0, feedReturnPending: false,
    eatAnim: { on: false }, window: { Engine }, persist() {}, brickThreeBite: () => false, lastAnimAt: 0,
    playPose(n, ms) { w.pose.push([n, ms]); },
    setTimeout(f, ms) { w.timers.push([f, ms]); }, performance: { now: () => 0 },
    selectable: () => ['STATUS', 'FEED', 'TRAIN', 'COLOSSEUM'], dm20Asleep: () => false, disturb() {},
    dm20DualOn: () => false, dm20Both: () => false, dm20Ui: () => null,
    mon: () => ({ stage: 'rookie' }), currentDevice: () => ({ family: 'dm20', version: 'special' }),
    is1997Brick: () => false, nextTrainGen() {}
  };
  vm.createContext(sb);
  vm.runInContext(block('doFeed') + block('startTrain') + '\nthis.doFeed = doFeed; this.startTrain = startTrain;', sb);
  sb.doFeed();
  eq(w.pose[0], ['refuse', 1100], 'injured DM20 feed: refuse pose, no meal');
  ok(!sb.eatAnim.on, 'injured DM20 feed: no eating animation');
  eq(sb.state.hunger, 2, 'injured DM20 feed: hunger unchanged');
  sb.view = 'play'; w.pose = [];
  sb.startTrain();
  eq([w.pose[0], sb.view], [['refuse', 2000], 'play'], 'injured DM20 training: refuse, stays home');
}

console.log('5) refuse head-shake draws no status marks');
{
  ok(/state\.injured && !isHealingMore\(\) && !isRefusePose\(\) && view !== 'dying'/.test(ui), 'DM20 skull is skipped during the refuse pose');
  ok(/if \(v1 && state\.injured && !isHealingMore\(\) && !isRefusePose\(\)/.test(ui), '1997 skull is skipped during the refuse pose');
  ok(/isRefusingFood\(\)/.test(ui), 'piles stay hidden during the refuse pose');
}

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
