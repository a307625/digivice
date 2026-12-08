#!/usr/bin/env node
/**
 * v201: the poop timer pauses while the pet is asleep.
 * The sleeping branch of simStep already skipped adding piles, but it did
 * not shift lastPoopAt. gameTime kept moving, so on the first awake step
 * after waking the v200 while-loop dumped every elapsed 3 h interval.
 * Shifting lastPoopAt by the slept step (same pattern as hunger/strength)
 * keeps the awake progress and stops the morning dump.
 */
'use strict';

global.EvolutionData = require('../js/evolution-data.js');
global.Evolution = require('../js/evolution.js');
const Engine = require('../js/engine.js');

let passed = 0, failed = 0;
function ok(cond, msg) {
  if (cond) passed++;
  else { failed++; console.log('  FAIL  ' + msg); }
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
  s.lastReal = 1e12;
  s.speed = 1;
  s.sleeping = false;
  s.lights = false;
  s.hunger = 4;
  s.strength = 4;
  s.dead = false;
  s.poop = 0;
  s.lastPoopAt = 0;
  s.lastHungerTick = 0;
  s.lastStrTick = 0;
  s.clockInitialized = true;
  if (extra) Object.assign(s, extra);
  return s;
}
function setClock(s, h, min) {
  const want = ((h * 3600 + (min || 0) * 60) % 86400 + 86400) % 86400;
  s.clockOffset = ((want - s.gameTime) % 86400 + 86400) % 86400;
}
function adv(s, sec, opts) {
  return Engine.tick(s, s.lastReal + sec * 1000, opts);
}
function clockHour(s) { return Engine.clockHour(s); }

const POOP = Engine.POOP_INTERVAL; // 3 h

console.log('v201 poop timer pauses during sleep');
console.log('====================================\n');

console.log('1) Agumon 19:00 asleep → 08:00 wake: no pile dump');
{
  const s = form({ sleeping: true });
  setClock(s, 19, 0);
  adv(s, 13 * 3600); // exactly 08:00, wake happens at the end of this step
  eq(s.sleeping, false, 'woke at 08:00');
  eq(s.poop, 0, 'at the wake instant: no piles');
  adv(s, 120); // two minutes awake
  eq(s.sleeping, false, 'still awake just after 08:00');
  eq(s.poop, 0, 'just after waking: still no piles (was 4 before the fix)');
  const gap = s.gameTime - (s.lastPoopAt || 0);
  ok(gap < POOP, 'awake poop progress did not include the night (gap ' + gap + 's)');
}

console.log('2) Awake progress before bed is preserved, not reset');
{
  // 2 h awake, then sleep the night, then 1 h awake → one pile (2+1 = 3 h awake).
  const s = form();
  setClock(s, 17, 0); // agumon bedtime 19:00
  adv(s, 2 * 3600); // 19:00
  eq(s.poop, 0, '2 h awake before bed: no pile yet');
  ok(s.sleeping, 'asleep at 19:00');
  const stampBeforeNight = s.lastPoopAt;
  const gameBeforeNight = s.gameTime;
  adv(s, 13 * 3600); // to 08:00
  eq(s.sleeping, false, 'woke at 08:00');
  // lastPoopAt should have moved with the night, preserving the 2 h awake gap
  const slept = s.gameTime - gameBeforeNight;
  const shifted = (s.lastPoopAt || 0) - stampBeforeNight;
  ok(Math.abs(shifted - slept) < 120, 'lastPoopAt shifted by the slept time (shifted ' + shifted + ', slept ' + slept + ')');
  adv(s, 3600); // 1 h awake after wake
  eq(s.poop, 1, '1 h after wake: the preserved 2 h + 1 h = one 3 h pile');
}

console.log('3) Offline catch-up across the night does not dump piles on wake');
{
  const s = form({ sleeping: true });
  setClock(s, 19, 0);
  adv(s, 13 * 3600 + 180); // one long closed-time tick past 08:00
  eq(s.sleeping, false, 'catch-up crossed the morning wake');
  eq(s.poop, 0, 'catch-up across the night: no pile dump');
}

console.log('4) disturbSleep: waking at night does not dump, and the awake window counts');
{
  const s = form({ sleeping: true, lights: true });
  setClock(s, 22, 0);
  adv(s, 6 * 3600); // sleep until 04:00
  eq(s.poop, 0, 'still asleep at 04:00: no piles');
  const r = Engine.disturbSleep(s, 'food');
  ok(r.woken, 'disturbSleep woke the pet');
  eq(s.sleeping, false, 'awake after disturbance');
  adv(s, 60);
  eq(s.poop, 0, 'right after a night disturbance: no pile dump');
}

console.log('5) Clock jump from night to day wakes without dumping sleep-accrued piles');
{
  const s = form({ sleeping: true });
  setClock(s, 22, 0);
  adv(s, 4 * 3600); // 02:00, still night
  eq(s.poop, 0, 'asleep at 02:00: no piles');
  Engine.beginClockSet(s);
  s.clockSet.h24 = 10;
  s.clockSet.min = 0;
  const c = Engine.confirmClockSet(s);
  ok(c.jump && c.jump.woke, 'clock jump to 10:00 wakes the pet');
  eq(s.sleeping, false, 'awake after daytime clock jump');
  adv(s, 60);
  eq(s.poop, 0, 'after clock-jump wake: no pile dump');
}

console.log('6) v200 idle deferral still holds an awake due pile, then applies it');
{
  const s = form();
  setClock(s, 10, 0);
  adv(s, POOP, { deferPoop: true });
  eq(s.poop, 0, 'deferred while awake and not idle: no pile');
  adv(s, 60);
  eq(s.poop, 1, 'idle again: the deferred awake pile is applied');
}

console.log('7) A pile already due while awake is not erased by a later sleep');
{
  const s = form();
  setClock(s, 16, 0);
  adv(s, POOP, { deferPoop: true }); // due, held because not idle
  eq(s.poop, 0, 'held before bed');
  // jump into bedtime by advancing to 19:00 (3 h). Still deferred? We stop deferring.
  // Advance to bedtime while still deferred so the due pile is not applied awake.
  adv(s, 3 * 3600, { deferPoop: true }); // 16:00 + 3h poop wait already + 3h = 19:00
  ok(s.sleeping, 'asleep by 19:00');
  adv(s, 13 * 3600, { deferPoop: true }); // sleep through to morning, still "not idle"
  adv(s, 120); // awake and idle
  eq(s.poop >= 1, true, 'the awake-due pile is not dropped by the night (poop ' + s.poop + ')');
  // It must not be a night-sized dump. Awake time: 3 h deferred before bed + ~2 min.
  // Could be 1 or 2 if the pre-bed deferred span exceeded one interval plus later awake.
  ok(s.poop <= 2, 'not a multi-pile night dump (poop ' + s.poop + ')');
}


console.log('8) Pendulum: overnight sleep does not dump poop on wake');
{
  global.PendulumData = require('../js/devices/pendulum/data.js');
  const P = require('../js/devices/pendulum/engine.js');
  const s = P.defaultState('pen_1_0');
  s.clockInitialized = true;
  if (s.clockSet) s.clockSet.on = false;
  s.mon = 'tentomon';
  s.gameTime = 0;
  s.simAt = 0;
  s.lastReal = 1e12;
  s.speed = 1;
  s.sleeping = true;
  s.lights = false;
  s.dead = false;
  s.poop = 0;
  s.lastPoopAt = 0;
  // tentomon bedtime 20:00, wake 08:00
  s.clockOffset = ((20 * 3600 - s.gameTime) % 86400 + 86400) % 86400;
  P.tick(s, s.lastReal + (12 * 3600 + 180) * 1000);
  eq(s.sleeping, false, 'pendulum woke in the morning');
  eq(s.poop, 0, 'pendulum: no pile dump after the night (poop ' + s.poop + ')');
}

console.log('9) Pen20: overnight sleep does not add trash piles');
{
  const Pen = require('../js/devices/pen20/engine.js');
  const s = Pen.defaultState();
  s.clockInitialized = true;
  if (s.clockSet) s.clockSet.on = false;
  s.gameTime = 0;
  s.simAt = 0;
  s.lastReal = 1e12;
  s.speed = 1;
  s.trash = 0;
  const pet = s.pets[0];
  pet.mon = 'agumon';
  pet.level = 'III';
  pet.sleeping = true;
  pet.dead = false;
  pet._pAcc = 0;
  // put clock at 21:00
  s.clockOffset = ((21 * 3600 - s.gameTime) % 86400 + 86400) % 86400;
  Pen.tick(s, s.lastReal + (14 * 3600) * 1000); // 21:00 -> 11:00, past the 10:00 wake
  eq(pet.sleeping, false, 'pen20 woke in the morning (sleeping ' + pet.sleeping + ')');
  eq(s.trash || 0, 0, 'pen20: no trash dump after the night (trash ' + (s.trash || 0) + ')');
}

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
