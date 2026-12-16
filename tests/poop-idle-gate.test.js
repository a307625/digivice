#!/usr/bin/env node
/**
 * v200 (Eric t276u): a live poop may only appear while the pet is idle.
 * Eating, reaction poses, a flush, training, battle, or any other screen
 * defer the pile; it is applied once the pet returns to idle. Offline
 * catch-up (no deferPoop flag) still credits piles on the 3 h grid.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

global.EvolutionData = require('../js/evolution-data.js');
global.Evolution = require('../js/evolution.js');
const Engine = require('../js/engine.js');

let passed = 0, failed = 0;
const failures = [];
function ok(cond, msg) {
  if (cond) passed++;
  else { failed++; failures.push(msg); console.log('  FAIL  ' + msg); }
}
function eq(a, b, msg) {
  ok(a === b, msg + ' (got ' + JSON.stringify(a) + ', expected ' + JSON.stringify(b) + ')');
}

function form(extra) {
  const s = Engine.defaultState(1);
  s.mon = 'agumon';
  Engine.applySpeciesCare(s, { setWeight: true });
  s.stageEnteredGame = 0;
  s.gameTime = 0;
  s.simAt = 0;
  s.lastReal = Date.now();
  s.speed = 1;
  s.sleeping = false;
  s.lights = true;
  s.clockOffset = 10 * 3600; // mid-morning, so a 3 h advance does not hit bedtime
  s.hunger = 4;
  s.strength = 4;
  s.dead = false;
  s.poop = 0;
  s.lastPoopAt = 0;
  s.lastHungerTick = 0;
  s.lastStrTick = 0;
  if (extra) Object.assign(s, extra);
  return s;
}

function advance(s, gameSec, opts) {
  s.lastReal = Date.now() - gameSec * 1000 / (s.speed || 1);
  return Engine.tick(s, Date.now(), opts);
}

const POOP = Engine.POOP_INTERVAL;

console.log('v200 poop idle gate (Eric t276u)');
console.log('================================\n');

console.log('1) Engine: a free tick still poops on the 3 h grid');
{
  const s = form();
  advance(s, POOP);
  eq(s.poop, 1, 'no defer flag: first pile at 3 h');
  eq(s.lastPoopAt, POOP, 'lastPoopAt advances by one interval');
}

console.log('2) Engine: deferPoop holds the pile and the stamp');
{
  const s = form();
  const stamp = s.lastPoopAt;
  advance(s, POOP, { deferPoop: true });
  eq(s.poop, 0, 'deferred: no pile while not idle');
  eq(s.lastPoopAt, stamp, 'deferred: lastPoopAt stays put so the due pile is not dropped');
  ok(!s.injured, 'deferred: no injury either');
}

console.log('3) Engine: the deferred pile appears on the first idle tick');
{
  const s = form();
  advance(s, POOP, { deferPoop: true });
  eq(s.poop, 0, 'still held during the non-idle stretch');
  // A short follow-up tick, now idle: the due interval must flush.
  advance(s, 60);
  eq(s.poop, 1, 'idle again: the deferred pile is applied');
  eq(s.lastPoopAt, POOP, 'idle flush keeps the original 3 h grid (not "now")');
}

console.log('4) Engine: a long deferral does not drop a second due pile');
{
  const s = form();
  advance(s, POOP * 2 + 60, { deferPoop: true });
  eq(s.poop, 0, 'two intervals deferred: still no piles');
  advance(s, 60);
  eq(s.poop, 2, 'idle again: both due piles are applied');
  eq(s.lastPoopAt, POOP * 2, 'both intervals stay on the 3 h grid');
}

console.log('5) Engine: catch-up (no flag) still credits poop while "away"');
{
  const s = form();
  advance(s, POOP * 2);
  eq(s.poop, 2, 'a long closed-time tick without deferPoop credits both piles');
}

console.log('6) Engine: sleep still pauses poop (unchanged)');
{
  const s = form({ sleeping: true, lights: false, clockOffset: 22 * 3600, lastPoopAt: 0 });
  advance(s, POOP + 60);
  eq(s.poop, 0, 'asleep: no pile, even without the defer flag');
}

console.log('7) Engine: injury at the cap is also deferred until idle');
{
  const cap = Engine.poopCapOf(form());
  const s = form({ poop: cap - 1, lastPoopAt: 0, injuries: 0, injured: false });
  advance(s, POOP, { deferPoop: true });
  eq(s.poop, cap - 1, 'deferred at cap-1: the last pile is held');
  ok(!s.injured, 'deferred at cap-1: not yet injured');
  advance(s, 60);
  eq(s.poop, cap, 'idle: the last pile lands');
  ok(s.injured, 'idle: injury is applied with the pile');
}

console.log('8) UI: isPoopIdle is false during eating, poses, flush, and menus');
{
  const src = fs.readFileSync(path.join(__dirname, '../js/ui.js'), 'utf8');
  function fn(name) {
    const start = src.indexOf('  function ' + name + '(');
    if (start < 0) throw new Error('missing ' + name);
    const end = src.indexOf('\n  }\n', start);
    return src.slice(start, end + 4);
  }
  ok(/function isPoopIdle\(\)/.test(src), 'isPoopIdle is defined');
  ok(/function simTickNow\(\)/.test(src), 'simTickNow is defined');
  ok(/deferPoop: !isPoopIdle\(\)/.test(src), 'live ticks pass deferPoop: !isPoopIdle()');
  ok(/function catchUpNow\(\)[\s\S]*?simTickNow\(\)/.test(src), 'catchUpNow uses the gated tick');
  // The play-loop tick (not the other-family mid-action ticks) also uses it.
  const frame = src.slice(src.indexOf('function frameStep()'), src.indexOf('function frameStep()') + 8000);
  ok(/var r = simTickNow\(\);/.test(frame), 'frameStep uses the gated tick');

  const sandbox = {
    state: { dead: false, injured: false, sleeping: false },
    view: 'play',
    eatAnim: { on: false },
    flushAnim: { on: false },
    feedReturnPending: false,
    poseFx: { name: null, until: 0 },
    performance: { now: () => 10000 }
  };
  vm.createContext(sandbox);
  vm.runInContext(fn('isPoopIdle') + '\nthis.idle = isPoopIdle;', sandbox);
  function idle() { return vm.runInContext('isPoopIdle()', sandbox); }

  ok(idle() === true, 'plain home screen: idle');
  sandbox.state.injured = true;
  ok(idle() === true, 'injured but walking on the home screen: still idle');
  sandbox.state.injured = false;

  sandbox.eatAnim.on = true;
  ok(idle() === false, 'eating: not idle');
  sandbox.eatAnim.on = false;

  sandbox.flushAnim.on = true;
  ok(idle() === false, 'flushing: not idle');
  sandbox.flushAnim.on = false;

  sandbox.feedReturnPending = true;
  ok(idle() === false, 'returning to the food menu: not idle');
  sandbox.feedReturnPending = false;

  for (const name of ['happy', 'angry', 'refuse', 'hurt', 'heal_more', 'poop']) {
    sandbox.poseFx = { name, until: 20000 };
    ok(idle() === false, name + ' pose: not idle');
  }
  sandbox.poseFx = { name: 'happy', until: 5000 }; // already expired at now=10000
  ok(idle() === true, 'an expired pose does not block poop');
  sandbox.poseFx = { name: null, until: 0 };

  for (const v of ['food', 'status', 'lightMenu', 'clock', 'train', 'battle', 'battleMenu', 'evo', 'healMenu']) {
    sandbox.view = v;
    ok(idle() === false, v + ' screen: not idle');
  }
  sandbox.view = 'play';
  ok(idle() === true, 'back on the home screen: idle again');

  sandbox.state.dead = true;
  ok(idle() === false, 'dead: not idle');
}

console.log('\n' + passed + ' passed, ' + failed + ' failed');
if (failed) failures.forEach((m) => console.log('  - ' + m));
process.exit(failed ? 1 : 0);
