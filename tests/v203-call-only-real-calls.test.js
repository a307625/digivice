#!/usr/bin/env node
/**
 * v203: CALL lights only for the real calls — hunger empty, strength empty,
 * and the lights-left-on call at bedtime. Poop and an untreated injury no
 * longer light CALL, and so cannot trigger the call beep (ui.js
 * callSoundStep beeps on an off -> on edge of isCalling(), which reads
 * Engine.isCallLit for the 1997 / DM20 engine). The pile and the injury
 * skull are LCD drawings independent of the CALL icon.
 * No other call / care-mistake rule changes.
 */
'use strict';

const fs = require('fs');
const path = require('path');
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
  s.lastPoopAt = 1e9; // no natural piles during short runs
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
function adv(s, sec) { return Engine.tick(s, s.lastReal + sec * 1000); }

// Mirror of ui.js callSoundStep's trigger: beep when lit goes false -> true.
function beepEdge(wasLit, lit) { return lit && !wasLit; }

console.log('v203 CALL lights only for hunger / strength / lights calls');
console.log('=========================================================\n');

console.log('1) one pile, full hearts -> CALL not lit, no care mistake');
{
  const s = form({ poop: 1 });
  setClock(s, 10, 0);
  ok(!Engine.isCallLit(s), 'one pile with full hearts: CALL not lit');
  eq(Engine.status(s).calling, false, 'status().calling false with a pile');
  adv(s, 60);
  ok(!Engine.isCallLit(s) && s.poop === 1, 'still not lit after a minute, pile still there');
  eq(s.calls || 0, 0, 'poop is not a care mistake');
}

console.log('2) injured, full hearts -> CALL not lit');
{
  const s = form();
  setClock(s, 10, 0);
  Engine.injure(s, 'test');
  ok(s.injured, 'injured flag set');
  ok(!Engine.isCallLit(s), 'injured with full hearts: CALL not lit');
  s.poop = 2;
  ok(!Engine.isCallLit(s), 'injured + piles, full hearts: CALL not lit');
}

console.log('3) hunger empty -> CALL lit');
{
  const s = form({ hunger: 0 });
  setClock(s, 10, 0);
  adv(s, 60);
  ok(Engine.isCallLit(s), 'hunger empty: CALL lit');
  s.poop = 3; s.injured = true;
  ok(Engine.isCallLit(s), 'hunger call still lit with piles / injury alongside');
}

console.log('4) strength empty -> CALL lit');
{
  const s = form({ strength: 0 });
  setClock(s, 10, 0);
  adv(s, 60);
  ok(Engine.isCallLit(s), 'strength empty: CALL lit');
}

console.log('5) lights call at bedtime -> CALL lit');
{
  const s = form();
  s.lights = true;
  setClock(s, 18, 50); // Agumon bedtime 19:00
  adv(s, 11 * 60);
  ok(s.sleeping, 'asleep at 19:01');
  ok(Engine.isCallLit(s), 'lights call while asleep with lights on: CALL lit');
}

console.log('6) no call beep on a new poop');
{
  const s = form();
  setClock(s, 10, 0);
  let wasLit = Engine.isCallLit(s);
  let beeps = 0;
  s.lastPoopAt = s.gameTime; // next pile due after the poop interval
  const POOP = Engine.POOP_INTERVAL;
  for (let t = 0; t < POOP + 120; t += 60) {
    adv(s, 60);
    const lit = Engine.isCallLit(s);
    if (beepEdge(wasLit, lit)) beeps++;
    wasLit = lit;
  }
  ok(s.poop >= 1, 'a new pile appeared (poop ' + s.poop + ')');
  eq(beeps, 0, 'no call beep for the new pile');
  // Control: a real hunger call does beep once.
  s.hunger = 0;
  adv(s, 60);
  const lit = Engine.isCallLit(s);
  ok(beepEdge(wasLit, lit), 'control: hunger call off -> on triggers the beep');
}

console.log('7) ui.js wiring: CALL icon and beep both read isCalling() -> Engine.isCallLit');
{
  const ui = fs.readFileSync(path.join(__dirname, '../js/ui.js'), 'utf8');
  const m = ui.match(/function callSoundStep\(\) \{[\s\S]*?\n  \}/);
  ok(!!m && /isCalling\(\)/.test(m[0]), 'callSoundStep reads isCalling()');
  const ic = ui.match(/function isCalling\(\) \{[\s\S]*?\n  \}/);
  ok(!!ic && /E\.isCallLit/.test(ic[0]), 'isCalling() defers to the engine isCallLit');
  ok(/id === 'CALL'\) el\.classList\.toggle\('call-blink', isCalling\(\)/.test(ui), 'CALL icon class uses isCalling()');
  const eng = fs.readFileSync(path.join(__dirname, '../js/engine.js'), 'utf8');
  const lit = eng.match(/function isCallLit\(state\) \{[\s\S]*?\n  \}/)[0];
  ok(!/state\.poop/.test(lit) && !/state\.injured/.test(lit), 'engine isCallLit has no poop / injured term');
}

console.log('8) poop and injury visuals are independent of CALL');
{
  const ui = fs.readFileSync(path.join(__dirname, '../js/ui.js'), 'utf8');
  const dp = ui.match(/function drawPoop\(\) \{[\s\S]*?\n  \}/);
  ok(!!dp && !/isCalling|isCallLit/.test(dp[0]), 'drawPoop does not depend on the CALL state');
  ok(/injured/.test(ui) && /skull/.test(ui), 'injury skull drawing still present');
}

console.log('9) DM20 path uses the same engine isCallLit');
{
  // DM20 = special-egg line; use a special egg id if the data exposes one.
  const D = global.EvolutionData;
  const special = D.SPECIAL_EGGS ? Object.keys(D.SPECIAL_EGGS)[0] : null;
  const s = form({ poop: 1 });
  if (special) s.eggKind = special;
  ok(!Engine.isCallLit(s), "DM20 path (shared Engine.isCallLit) with a pile, full hearts: CALL not lit");
}

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
