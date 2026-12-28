#!/usr/bin/env node
/**
 * v225 (Eric t330u): 1997 flush while asleep. The sleep Z must slide left
 * with the water wave exactly like the Digimon and the piles, be covered by
 * the wave, and be gone once swept off the left edge (it used to stay frozen
 * at its resting column, redrawn on top of the cleaned glass).
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ui = fs.readFileSync(path.join(__dirname, '..', 'js', 'ui.js'), 'utf8');
let passed = 0, failed = 0;
function ok(c, m) { if (c) passed++; else { failed++; console.log('  FAIL  ' + m); } }
function eq(a, b, m) { ok(a === b, m + ' (got ' + JSON.stringify(a) + ', expected ' + JSON.stringify(b) + ')'); }
function grab(name) {
  const m = ui.match(new RegExp('  function ' + name + '\\([^)]*\\) \\{[\\s\\S]*?\\n  \\}'));
  if (!m) throw new Error('missing ' + name);
  return m[0];
}

// Harness: the real drawSleepZ / flush97 helpers from js/ui.js, with stubbed drawing.
function makeEnv(fam) {
  const src = [
    'var DOT = 4, FW = 32, FH = 16, ITEM = 4;',
    'function fx(d) { return d * DOT; } function fy(d) { return d * DOT; }',
    'var state = null, flushAnim = { on: false }, tick = 0;',
    'function animTick() { return tick; }',
    'function dm20MonCol(c) { return c; }', // v228: no piles in this harness
    'function currentDevice() { return { family: FAM }; }',
    'var drawn = [];',
    'function items() { return { drawText: function (ctx, text, x, y) { drawn.push({ text: text, x: x, y: y }); } }; }',
    'var ctx = {};',
    grab('drawSleepZ'), grab('flush97WaveCol'), grab('flush97TriggerCol'), grab('flush97Shift'),
    'return { set: function (s, f, t) { state = s; flushAnim = f; tick = t || 0; },',
    '  draw: function () { drawn = []; drawSleepZ(); return drawn; },',
    '  setTrig: function (v) { flushAnim.trig = v; }, shift: flush97Shift, trigger: flush97TriggerCol };'
  ].join('\n').replace('FAM', JSON.stringify(fam));
  return new Function(src)();
}

// Mirrors drawPlay: the sleeping Digimon sits at col 8; trig is fixed on the first frame.
function sweep(env, n, monRight, asleep) {
  const f = { on: true, t: 0, n: n, off: 0 };
  const st = { sleeping: asleep !== false, lights: true, injured: false, dead: false, mon: 'agumon' };
  const frames = [];
  for (let off = 0; off <= 40; off++) {
    f.off = off;
    env.set(st, f, off);
    if (typeof f.trig !== 'number') {
      let right = monRight;
      if (st.sleeping && !st.injured && NEW_TRIG) right = Math.max(right, 14 + 5);
      f.trig = env.trigger(8, right);
    }
    const shift = env.shift();
    const z = env.draw().filter((d) => d.text === 'Z')[0];
    frames.push({ off: off, shift: shift, monX: (8 - shift) * 4, zX: z ? z.x : null, wave: (32 - off) * 4 });
  }
  return frames;
}
const NEW_TRIG = /monRight97 = Math\.max\(monRight97, 14 \+ 5\)/.test(ui);

console.log('1) source: Z drawn before the 1997 wave sweep');
{
  const play = ui.slice(ui.indexOf('  function drawPlay() {'), ui.indexOf('  /* ---- v223 DM20 Phase 2B'));
  const iPoop = play.indexOf('    drawPoop();'), iZ = play.indexOf('    drawSleepZ();'), iWave = play.indexOf('    if (v1 && flushAnim.on) drawFlushSweep97();');
  ok(iPoop >= 0 && iZ > iPoop, 'Z still drawn after the poop');
  ok(iWave > iZ, 'sleep Z is drawn before drawFlushSweep97 (wave covers it, cleaned glass stays clean)');
}

console.log('2) 1997 sleeping flush with poop: Z slides with the Digimon');
{
  const env = makeEnv('dm1997');
  const fr = sweep(env, 2, 16);
  eq(fr[0].zX, 88, 'at the start the Z is at its resting x (col 22)');
  let moved = 0, sameDelta = true, stuck = false;
  for (const f of fr) {
    if (f.zX == null) continue;
    if (f.zX - f.monX !== 56) sameDelta = false;
    if (f.shift > 0 && f.zX !== 88) moved++;
    if (f.shift > 0 && f.zX === 88) stuck = true;
  }
  ok(moved > 5, 'Z moves left once the picture starts sliding (' + moved + ' frames)');
  ok(!stuck, 'Z never stays at its resting x while the picture is sliding');
  ok(sameDelta, 'Z keeps its 14-dot spacing from the Digimon on every frame');
  const goneAt = fr.find((f) => f.zX == null);
  ok(goneAt && goneAt.monX <= -64 + 20, 'Z is gone once swept off the left edge (off ' + (goneAt && goneAt.off) + ')');
  ok(fr.slice(28).every((f) => f.zX == null), 'Z stays gone for the rest of the sweep');
}

console.log('3) 1997 empty sleeping flush: slide starts when the wave touches the Z');
{
  const env = makeEnv('dm1997');
  const fr = sweep(env, 0, 15);
  // Z spans cols 22..27; with no piles the rightmost part of the picture is the Z (col 27).
  eq(fr[4].shift, 0, 'off 4 (wave col 28): nothing touched yet, picture frozen');
  eq(fr[4].zX, 88, 'off 4: Z still at rest');
  eq(fr[5].shift, 0, 'off 5 (wave front at col 27, on the Z edge): picture still frozen');
  eq(fr[5].zX, 88, 'off 5: Z still at rest');
  eq(fr[6].shift, 1, 'off 6 (wave col 26): wave has touched the Z, picture starts sliding');
  eq(fr[6].zX, 84, 'off 6: Z slid 1 dot left with the wave');
  let sameDelta = true;
  for (const f of fr) if (f.zX != null && f.zX - f.monX !== 56) sameDelta = false;
  ok(sameDelta, 'empty flush: Z keeps its spacing from the Digimon');
  ok(fr[fr.length - 1].zX == null, 'empty flush: Z gone at the end of the sweep');
}

console.log('4) not flushing / awake / DM20 2 Hz sleep Z clamped left of poop');
{
  const env = makeEnv('dm1997');
  env.set({ sleeping: true, injured: false }, { on: false }, 0);
  eq((env.draw()[0] || {}).x, 88, '1997 asleep, no flush: Z at col 22');
  const dm = makeEnv('dm20');
  dm.set({ sleeping: true, injured: false }, { on: true, n: 2, off: 12, trig: 32 }, 0);
  const z0 = dm.draw();
  eq(z0.length, 1, 'DM20 draws one 2 Hz alternating Z sprite/glyph');
  eq(z0[0].x, 88, 'DM20 beat 0 (no poopCols in stub): Z at col 22');
  eq(z0[0].y, 0, 'DM20 even beat: high Z (row 0)');
  dm.set({ sleeping: true, injured: false }, { on: false }, 1);
  const z1 = dm.draw();
  eq(z1.length, 1, 'DM20 beat 1 draws alternating Z');
  eq(z1[0].y, 4, 'DM20 odd beat: low Z (row 1)');
}

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
