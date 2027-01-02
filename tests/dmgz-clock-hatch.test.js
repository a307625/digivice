#!/usr/bin/env node
'use strict';
// v368: Digital Monster COLOR Godzilla 70th Edition —
//   1) Japanese 12h clock format (0:00-11:59 AM/PM), default h:0 m:0, unified SET blinking
//   2) Japanese hardware SET keys (A = hour, B = minute, C = confirm)
//   3) Official-asset egg/fragment hatch animation (shake idle0 -> row-10 split shell -> newborn idle0;
//      zero custom dots, zero color wash, zero happy/sun on hatch)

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
const Sp = require(path.join(ROOT, 'js/devices/dmc-godzilla/sprites.js'));
const E = require(path.join(ROOT, 'js/devices/dmc-godzilla/engine.js'));
const UI = require(path.join(ROOT, 'js/devices/dmc-godzilla/ui.js'));

function makeHost(st, opts) {
  opts = opts || {};
  let view = opts.view || 'clock', sel = -1, tickVal = opts.tick || 0, persists = 0;
  const rects = [];
  const draws = [];
  const clips = [];
  const ctx = {
    _fill: '#000',
    get fillStyle() { return this._fill; },
    set fillStyle(v) { this._fill = v; },
    clearRect() {},
    fillRect(x, y, w, h) { rects.push({ x, y, w, h, c: this._fill }); },
    strokeRect() {},
    fillText() {},
    drawImage() { draws.push(Array.prototype.slice.call(arguments)); },
    save() {}, restore() {}, translate() {}, scale() {},
    beginPath() {},
    rect(x, y, w, h) { clips.push({ x, y, w, h }); },
    clip() {}
  };
  return {
    state: st, ctx, rects, draws, clips,
    get view() { return view; }, setView(v) { view = v; },
    getSel() { return sel; }, setSel(v) { sel = v; },
    setTick(n) { tickVal = n; },
    get persists() { return persists; },
    evoFx: opts.evoFx || { t: 0, from: 'dmgz_egg', to: 'dmgz_botamon' },
    DOT: 4, LCD_W: 128, LCD_H: 64, ITEM: 4, MON: 4, ANIM_MS: 500,
    fx: c => c * 4, fy: r => r * 4,
    animTick: () => tickVal, blitItem() {}, persist() { persists++; },
    isSoundOn: () => false, setSoundOn() {}, returnToFoodSoon() {}
  };
}

function setClock(s, hour, min, sec) {
  const total = hour * 3600 + (min || 0) * 60 + (sec || 0);
  s.clockOffset = (((total - (s.gameTime || 0)) % 86400) + 86400) % 86400;
}

// Extract drawn 32x16 dot grid from rects (each dot is 4x4 at fx(c), fy(r))
function dotSet(rects) {
  const set = new Set();
  for (const r of rects) {
    const c0 = Math.round(r.x / 4), r0 = Math.round(r.y / 4);
    const cw = Math.round(r.w / 4), ch = Math.round(r.h / 4);
    for (let dy = 0; dy < ch; dy++) {
      for (let dx = 0; dx < cw; dx++) {
        set.add((c0 + dx) + ',' + (r0 + dy));
      }
    }
  }
  return set;
}

function hasAnyDotIn(set, c0, c1, r0, r1) {
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      if (set.has(c + ',' + r)) return true;
    }
  }
  return false;
}

function readRectPattern(set, c0, r0, w, h) {
  const rows = [];
  for (let dy = 0; dy < h; dy++) {
    let s = '';
    for (let dx = 0; dx < w; dx++) s += set.has((c0 + dx) + ',' + (r0 + dy)) ? '1' : '0';
    rows.push(s);
  }
  return rows;
}

console.log('1) Japanese 12h clock (0:00-11:59 AM/PM), default h:0 m:0 & unified SET blink');
{
  UI.resetUi();
  eq(UI._state().clockSet, { on: false, h: 0, m: 0 }, 'clockSet defaults to { on: false, h: 0, m: 0 } (no field)');

  const st = E.defaultState('dmgz_egg_black', { now: 1700000000000 });
  E.enterForm(st, 'dmgz_agumon', false);
  const host = makeHost(st, { view: 'clock', tick: 0 });

  // 1a) Midnight 00:05:32 -> AM 0:05 (NOT 12:05!)
  setClock(st, 0, 5, 32);
  host.rects.length = 0;
  UI.draw(host);
  const mid = dotSet(host.rects);
  ok(!hasAnyDotIn(mid, 2, 5, 1, 7), 'midnight (00:05) draws single digit 0 (no tens digit at cols 2..5)');
  eq(readRectPattern(mid, 7, 1, 4, 7), ['0110', '1001', '1001', '1001', '1001', '1001', '0110'],
    'midnight hour digit is 0 (cols 7..10)');
  eq(readRectPattern(mid, 2, 8, 6, 4), ['011100', '100010', '111110', '100010'],
    'midnight shows AM indicator');

  // 1b) Noon 12:34:56 -> PM 0:34 (NOT 12:34!)
  setClock(st, 12, 34, 56);
  host.rects.length = 0;
  UI.draw(host);
  const noon = dotSet(host.rects);
  ok(!hasAnyDotIn(noon, 2, 5, 1, 7), 'noon (12:34) draws single digit 0 (no tens digit at cols 2..5)');
  eq(readRectPattern(noon, 7, 1, 4, 7), ['0110', '1001', '1001', '1001', '1001', '1001', '0110'],
    'noon hour digit is 0 (cols 7..10)');
  eq(readRectPattern(noon, 2, 8, 6, 4), ['111100', '100010', '111100', '100000'],
    'noon shows PM indicator');

  // 1c) 23:59:00 -> PM 11:59 (two-digit hour 11)
  setClock(st, 23, 59, 0);
  host.rects.length = 0;
  UI.draw(host);
  const late = dotSet(host.rects);
  ok(hasAnyDotIn(late, 2, 5, 1, 7) && hasAnyDotIn(late, 7, 10, 1, 7),
    '23:59 shows two-digit hour 11');
  eq(readRectPattern(late, 2, 8, 6, 4), ['111100', '100010', '111100', '100000'],
    '23:59 shows PM indicator');

  // 1d) SET mode unified blink: even beat shows all; odd beat hides H, M, AM/PM together while keeping :, 00, SET
  setClock(st, 14, 25, 47);
  ok(UI.maybeChord(host, true, true), 'A+C on clock enters SET mode');
  eq(UI._state().clockSet, { on: true, h: 14, m: 25 }, 'SET initializes to live h:14 m:25');

  host.setTick(0);
  host.rects.length = 0;
  UI.draw(host);
  const setEven = dotSet(host.rects);
  ok(hasAnyDotIn(setEven, 7, 10, 1, 7), 'SET even beat shows hour');
  ok(hasAnyDotIn(setEven, 13, 21, 1, 7), 'SET even beat shows minutes');
  ok(hasAnyDotIn(setEven, 2, 7, 8, 15), 'SET even beat shows AM/PM');
  ok(hasAnyDotIn(setEven, 11, 11, 2, 7), 'SET even beat shows colon');
  ok(hasAnyDotIn(setEven, 16, 30, 8, 14), 'SET even beat shows SET label');
  eq(readRectPattern(setEven, 24, 3, 3, 5), ['111', '101', '101', '101', '111'],
    'SET mode zeroes small seconds to 00 (first digit 0)');
  eq(readRectPattern(setEven, 28, 3, 3, 5), ['111', '101', '101', '101', '111'],
    'SET mode zeroes small seconds to 00 (second digit 0)');

  host.setTick(1);
  host.rects.length = 0;
  UI.draw(host);
  const setOdd = dotSet(host.rects);
  ok(!hasAnyDotIn(setOdd, 2, 10, 1, 7), 'SET odd beat blinks hour off');
  ok(!hasAnyDotIn(setOdd, 13, 21, 1, 7), 'SET odd beat blinks minutes off in unison (no single-field blink)');
  ok(!hasAnyDotIn(setOdd, 2, 7, 8, 15), 'SET odd beat blinks AM/PM off in unison');
  ok(hasAnyDotIn(setOdd, 11, 11, 2, 7), 'SET odd beat keeps colon steady');
  ok(hasAnyDotIn(setOdd, 24, 30, 3, 7), 'SET odd beat keeps 00 seconds steady');
  ok(hasAnyDotIn(setOdd, 16, 30, 8, 14), 'SET odd beat keeps SET label steady');
}

console.log('2) Japanese hardware SET keys (A = hour, B = minute, C = confirm)');
{
  UI.resetUi();
  const st = E.defaultState('dmgz_egg_black', { now: 1700000000000 });
  E.enterForm(st, 'dmgz_agumon', false);
  setClock(st, 23, 58, 45);
  const host = makeHost(st, { view: 'clock', tick: 0 });

  ok(UI.maybeChord(host, true, true), 'A+C enters SET');
  eq(UI._state().clockSet, { on: true, h: 23, m: 58 }, 'SET starts at 23:58');

  // A increments hours 23 -> 0 -> 1 without touching minutes or exiting SET
  UI.pressA(host);
  eq(UI._state().clockSet, { on: true, h: 0, m: 58 }, 'A wraps hour 23 -> 0 (PM -> AM)');
  UI.pressA(host);
  eq(UI._state().clockSet, { on: true, h: 1, m: 58 }, 'A increments hour 0 -> 1');

  // B increments minutes directly 58 -> 59 -> 0 (does NOT switch field or exit SET!)
  UI.pressB(host);
  eq(UI._state().clockSet, { on: true, h: 1, m: 59 }, 'B increments minute 58 -> 59');
  UI.pressB(host);
  eq(UI._state().clockSet, { on: true, h: 1, m: 0 }, 'B wraps minute 59 -> 0 without carrying hour or exiting SET');
  UI.pressB(host);
  eq(UI._state().clockSet, { on: true, h: 1, m: 1 }, 'third B press still increments minute 0 -> 1');

  // C commits 01:01:00, clears clockSet.on, persists, and stays on clock view
  const pBefore = host.persists;
  UI.pressC(host);
  eq(UI._state().clockSet.on, false, 'C exits clock SET mode');
  eq(host.view, 'clock', 'C commit stays on clock view');
  eq(host.persists, pBefore + 1, 'C commit calls persist()');
  eq(E.clockSeconds(st), 1 * 3600 + 1 * 60, 'committed clock is exact 01:01:00 (seconds zeroed)');

  // Outside SET, B returns to play
  UI.pressB(host);
  eq(host.view, 'play', 'B on non-SET clock returns to play');
}

console.log('3) Egg & G-Cell Fragment 13-beat DM1997 hatch animation (2 rock -> 6 shake -> 3 split -> 2 baby)');
{
  // Build fake 16x16 canvases so we can verify exact drawImage slice args & Botamon lift without DOM
  function makeMockCanvas(opaqueTop, opaqueBot) {
    const data = new Uint8ClampedArray(16 * 16 * 4);
    for (let y = opaqueTop; y <= opaqueBot; y++) {
      for (let x = 4; x <= 11; x++) {
        data[(y * 16 + x) * 4 + 3] = 255;
      }
    }
    return {
      width: 16, height: 16,
      getContext() { return { getImageData() { return { data }; } }; }
    };
  }

  const origLookup = Sp.lookup;
  const origBlit = Sp.blit;
  const blitCalls = [];
  const eggCanvas = makeMockCanvas(4, 15);
  const fragCanvas = makeMockCanvas(0, 14);
  const botaCanvas = makeMockCanvas(10, 15); // exact real dmgz_botamon_idle0 bounds (rows 10..15)

  try {
    Sp.lookup = function (id, frame) {
      if (id === 'dmgz_egg') return { w: 16, h: 16, canvas: eggCanvas };
      if (id === 'dmgz_frag') return { w: 16, h: 16, canvas: fragCanvas };
      if (id === 'dmgz_botamon') return { w: 16, h: 16, canvas: botaCanvas };
      return null;
    };
    Sp.blit = function (ctx, id, frame, x, y, scale, flip) {
      blitCalls.push({ id, frame, x, y, scale, flip });
      return true;
    };

    for (const fromId of ['dmgz_egg', 'dmgz_frag']) {
      UI.resetUi();
      const st = E.defaultState('dmgz_egg_black', { now: 1700000000000 });
      E.enterForm(st, 'dmgz_botamon', false);

      // Phase 1 (t = 0..1, 2 beats = 1000ms): rock at x=8 alternating idle0/idle1
      for (let t = 0; t < 2; t++) {
        blitCalls.length = 0;
        const h = makeHost(st, { view: 'evo', tick: t, evoFx: { t, from: fromId, to: 'dmgz_botamon' } });
        UI.draw(h);
        eq(h.rects.length, 0, fromId + ' hatch rock t=' + t + ': zero invented dots/rects');
        eq(h.draws.length, 0, fromId + ' hatch rock t=' + t + ': no split drawImage during rock');
        eq(blitCalls.length, 1, fromId + ' hatch rock t=' + t + ': draws egg once');
        eq([blitCalls[0].id, blitCalls[0].frame, blitCalls[0].x, blitCalls[0].y, blitCalls[0].flip],
          [fromId, t % 2 ? 'idle1' : 'idle0', 8 * 4, 0, false],
          fromId + ' hatch rock t=' + t + ': alternates idle0/idle1 centered at (8,0)');
      }

      // Phase 2 (t = 2..7, 6 beats = 3000ms): egg/frag shakes +-1 dot using idle0 only
      for (let t = 2; t < 8; t++) {
        blitCalls.length = 0;
        const h = makeHost(st, { view: 'evo', tick: t, evoFx: { t, from: fromId, to: 'dmgz_botamon' } });
        UI.draw(h);
        eq(h.rects.length, 0, fromId + ' hatch shake t=' + t + ': zero invented dots/rects');
        eq(h.draws.length, 0, fromId + ' hatch shake t=' + t + ': no split drawImage during shake');
        eq(blitCalls.length, 1, fromId + ' hatch shake t=' + t + ': draws egg once');
        eq([blitCalls[0].id, blitCalls[0].frame, blitCalls[0].y], [fromId, 'idle0', 0],
          fromId + ' hatch shake t=' + t + ': uses idle0 only');
        ok(blitCalls[0].x === 7 * 4 || blitCalls[0].x === 9 * 4,
          fromId + ' hatch shake t=' + t + ': shakes horizontally +-1 dot (x=' + blitCalls[0].x + ')');
      }

      // Phase 3 (t = 8..10, 3 beats = 1500ms): row-10 split shell using official egg/frag + lifted Botamon idle0
      for (const t of [8, 9, 10]) {
        blitCalls.length = 0;
        const h = makeHost(st, { view: 'evo', tick: t, evoFx: { t, from: fromId, to: 'dmgz_botamon' } });
        UI.draw(h);
        eq(h.rects.length, 0, fromId + ' hatch split t=' + t + ': zero white/cyan wash rects');
        eq(h.clips.length, 1, fromId + ' hatch split t=' + t + ': clips split pieces to 32x16 LCD');
        eq(h.clips[0], { x: 0, y: 0, w: 128, h: 64 }, fromId + ' hatch split t=' + t + ': clip rect matches 32x16 LCD');
        eq(blitCalls.length, 1, fromId + ' hatch split t=' + t + ': draws newborn idle0 once');
        eq([blitCalls[0].id, blitCalls[0].frame, blitCalls[0].x, blitCalls[0].y],
          ['dmgz_botamon', 'idle0', 8 * 4, -5 * 4],
          fromId + ' hatch split t=' + t + ': lifts Botamon (rows 10..15) by 5 dots to peek above row-10 shell rim');
        eq(h.draws.length, 3, fromId + ' hatch split t=' + t + ': composites 3 shell pieces (bottom + left top + right top)');
        const srcCanvas = fromId === 'dmgz_egg' ? eggCanvas : fragCanvas;
        eq(h.draws[0].slice(1), [0, 10, 16, 6, 32, 40, 64, 24],
          fromId + ' hatch split t=' + t + ': bottom shell (rows 10..15) stays in place');
        eq(h.draws[1].slice(1), [0, 0, 8, 10, 16, -16, 32, 40],
          fromId + ' hatch split t=' + t + ': top-left shell flies up-left (-4,-4 dots)');
        eq(h.draws[2].slice(1), [8, 0, 8, 10, 80, -16, 32, 40],
          fromId + ' hatch split t=' + t + ': top-right shell flies up-right (+4,-4 dots)');
        ok(h.draws.every(args => args[0] === srcCanvas),
          fromId + ' hatch split t=' + t + ': all shell pieces come directly from official ' + fromId + ' idle0');
      }

      // Phase 4 (t = 11..12, 2 beats = 1000ms): newborn Botamon alternates idle0/idle1 at (8,0)
      for (const t of [11, 12]) {
        blitCalls.length = 0;
        const h = makeHost(st, { view: 'evo', tick: t, evoFx: { t, from: fromId, to: 'dmgz_botamon' } });
        UI.draw(h);
        eq(h.rects.length, 0, fromId + ' hatch baby t=' + t + ': zero sun icon or extra rects');
        eq(blitCalls.length, 1, fromId + ' hatch baby t=' + t + ': draws newborn once');
        eq([blitCalls[0].id, blitCalls[0].frame, blitCalls[0].x, blitCalls[0].y, blitCalls[0].flip],
          ['dmgz_botamon', t % 2 ? 'idle1' : 'idle0', 8 * 4, 0, false],
          fromId + ' hatch baby t=' + t + ': newborn alternates idle0/idle1 at (8,0)');
      }

      // Full 13-beat lifecycle simulating shared js/ui.js loop (evoFx.t++; if (evoFx.t > 8) view = 'play')
      UI.resetUi();
      const sharedEf = { t: 0, from: fromId, to: 'dmgz_botamon' };
      const hLoop = makeHost(st, { view: 'evo', tick: 0, evoFx: sharedEf });
      const phases = [];
      for (let beat = 0; beat < 13; beat++) {
        hLoop.setTick(beat);
        hLoop.rects.length = 0;
        hLoop.draws.length = 0;
        blitCalls.length = 0;
        UI.tickMinigame(hLoop);
        eq(hLoop.view, 'evo', fromId + ' full loop beat ' + beat + ': stays in evo');
        eq(UI._state().hatchFx.t, beat, fromId + ' full loop beat ' + beat + ': hatchFx.t matches beat');
        UI.draw(hLoop);
        if (hLoop.draws.length === 3) phases.push('split');
        else if (blitCalls[0].id === 'dmgz_botamon') phases.push('baby:' + blitCalls[0].frame);
        else if (blitCalls[0].x === 8 * 4) phases.push('rock:' + blitCalls[0].frame);
        else phases.push('shake:' + blitCalls[0].frame);
        // Simulate shared js/ui.js 500ms beat tick
        sharedEf.t++;
        if (sharedEf.t > 8) hLoop.setView('play');
      }
      eq(phases, [
        'rock:idle0', 'rock:idle1',
        'shake:idle0', 'shake:idle0', 'shake:idle0', 'shake:idle0', 'shake:idle0', 'shake:idle0',
        'split', 'split', 'split',
        'baby:idle1', 'baby:idle0'
      ], fromId + ' full 13-beat (6500ms) hatch matches DM1997 exact sequence');
      eq(hLoop.view, 'play', fromId + ' full loop exits cleanly to play after 13th beat (6500ms)');
      UI.tickMinigame(hLoop);
      eq(UI._state().hatchFx.active, false, fromId + ' clears hatchFx after returning to play');
    }

    // Graceful fallback when sprite lookup returns null (unloaded pack)
    Sp.lookup = () => null;
    blitCalls.length = 0;
    const stNull = E.defaultState('dmgz_egg_black', { now: 1700000000000 });
    E.enterForm(stNull, 'dmgz_botamon', false);
    const hNull = makeHost(stNull, { view: 'evo', evoFx: { t: 8, from: 'dmgz_egg', to: 'dmgz_botamon' } });
    UI.draw(hNull);
    eq(hNull.rects.length, 0, 'unloaded split fallback draws zero wash rects');
    eq([blitCalls[0].id, blitCalls[0].frame], ['dmgz_botamon', 'idle0'], 'unloaded split fallback draws newborn idle0');

    console.log('4) Evolution 9-beat DM1997 sequence (old/new x6, then new idle0/idle1 x3, zero sun/happy/attack)');
    {
      UI.resetUi();
      const stEvo = E.defaultState('dmgz_egg_black', { now: 1700000000000 });
      E.enterForm(stEvo, 'dmgz_greymon', false);
      const evoEf = { t: 0, from: 'dmgz_agumon', to: 'dmgz_greymon' };
      const hEvo = makeHost(stEvo, { view: 'evo', tick: 0, evoFx: evoEf });
      const seq = [];
      for (let beat = 0; beat < 9; beat++) {
        hEvo.setTick(beat);
        hEvo.rects.length = 0;
        blitCalls.length = 0;
        UI.tickMinigame(hEvo);
        eq(hEvo.view, 'evo', 'evo beat ' + beat + ': stays in evo');
        UI.draw(hEvo);
        eq(hEvo.rects.length, 0, 'evo beat ' + beat + ': zero sun or wash rects');
        eq(blitCalls.length, 1, 'evo beat ' + beat + ': draws one monster');
        eq([blitCalls[0].x, blitCalls[0].y, blitCalls[0].flip], [8 * 4, 0, false],
          'evo beat ' + beat + ': centered at (8,0) facing left');
        seq.push(blitCalls[0].id + ':' + blitCalls[0].frame);
        evoEf.t++;
        if (evoEf.t > 8) hEvo.setView('play');
      }
      eq(seq, [
        'dmgz_agumon:idle0', 'dmgz_greymon:idle0',
        'dmgz_agumon:idle0', 'dmgz_greymon:idle0',
        'dmgz_agumon:idle0', 'dmgz_greymon:idle0',
        'dmgz_greymon:idle0', 'dmgz_greymon:idle1', 'dmgz_greymon:idle0'
      ], '9-beat (4500ms) evolution matches DM1997 (no happy, no attack, no sun)');
      eq(hEvo.view, 'play', 'non-hatch evolution exits cleanly to play after 9th beat (4500ms)');
    }

    console.log('5) Walk matches DM1997 (1 dot/tick, edge bounce, 0.14 pre-step turn, 0.16 even-tick 1s eat1 pause)');
    {
      const origRandom = Math.random;
      try {
        UI.resetUi();
        const stW = E.defaultState('dmgz_egg_black', { now: 1700000000000 });
        E.enterForm(stW, 'dmgz_agumon', false);
        stW.hunger = 4; stW.strength = 4; stW.poop = 0; stW.lights = true;
        const hW = makeHost(stW, { view: 'play', tick: 0 });

        // High RNG (0.99): no eat1 pause and no random mid-screen turn -> pure 1-dot/tick walk, NO tk%7 turn!
        Math.random = () => 0.99;
        const xs = [];
        for (let tk = 0; tk < 10; tk++) {
          hW.setTick(tk);
          blitCalls.length = 0;
          UI.draw(hW);
          xs.push(blitCalls[0].x / 4);
        }
        // Starts at x=8 dir=-1: ticks 0..8 -> 7,6,5,4,3,2,1,0 (bounces dir=+1), tick 9 -> 1 (NO turn on tk=7!)
        eq(xs, [7, 6, 5, 4, 3, 2, 1, 0, 1, 2], 'walk steps 1 dot per 500ms tick, bounces at x=0, no tk%7 reverse');
        eq(UI._state().walk.dir, 1, 'dir flips to +1 after bouncing off x=0');

        // Pre-step mid-screen turn (Math.random < 0.14 while 0 < x < maxX) on an odd tick (so eat1 cannot fire)
        // Currently x=2, dir=+1, next tick=10 (even) -> let's advance to tick=10 with 0.99 (x=3, dir=+1)
        hW.setTick(10); UI.draw(hW);
        eq([UI._state().walk.x, UI._state().walk.dir], [3, 1], 'x=3, dir=+1 before mid-screen turn test');
        // Odd tick 11 with random=0.10 (< 0.14): reverses dir +1 -> -1 BEFORE stepping -> lands at x=2!
        Math.random = () => 0.10;
        hW.setTick(11);
        blitCalls.length = 0;
        UI.draw(hW);
        eq([UI._state().walk.x, UI._state().walk.dir, blitCalls[0].x / 4, blitCalls[0].flip], [2, -1, 2, false],
          'mid-screen random < 0.14 reverses direction before stepping 1 dot');

        // Even-tick mouth-open eat1 pause (Math.random < 0.16): lasts 2 ticks (1000ms) standing still at x=2
        Math.random = () => 0.10;
        hW.setTick(12); // even tick -> enters eat1 pause, does NOT move
        blitCalls.length = 0;
        UI.draw(hW);
        eq([UI._state().walk.x, UI._state().walk.pose, blitCalls[0].x / 4, blitCalls[0].frame], [2, 'eat1', 2, 'eat1'],
          'even tick with random < 0.16 pauses in eat1 mouth-open pose without moving');
        Math.random = () => 0.99;
        hW.setTick(13); // odd tick -> clears eat1 pose, still stands at x=2 (completing 1000ms pause)
        blitCalls.length = 0;
        UI.draw(hW);
        eq([UI._state().walk.x, UI._state().walk.pose, blitCalls[0].x / 4, blitCalls[0].frame], [2, null, 2, 'idle1'],
          'second 500ms tick of eat1 pause clears pose and remains stationary (1000ms total pause)');
        hW.setTick(14); // resumes 1-dot walking -> x=1
        blitCalls.length = 0;
        UI.draw(hW);
        eq([UI._state().walk.x, blitCalls[0].x / 4, blitCalls[0].frame], [1, 1, 'idle0'],
          'walk resumes 1-dot stepping after 1000ms eat1 pause');

        // Odd tick never triggers eat1 even when random < 0.16 (at x=0 so mid-screen turn doesn't trigger either)
        hW.setTick(15); // x=1 -> x=0, dir=1
        UI.draw(hW);
        Math.random = () => 0.05;
        hW.setTick(17); // odd tick at x=0 -> steps to x=1, no eat1
        blitCalls.length = 0;
        UI.draw(hW);
        eq([UI._state().walk.x, UI._state().walk.pose, blitCalls[0].frame], [1, null, 'idle1'],
          'odd tick never starts eat1 pause');

        // While CALL is lit (hunger=0), eat1 pause is suppressed like DM1997
        stW.hunger = 0;
        Math.random = () => 0.05;
        hW.setTick(18); // even tick, call lit -> no eat1 pause
        blitCalls.length = 0;
        UI.draw(hW);
        eq(UI._state().walk.pose, null, 'calling state suppresses eat1 pause (matching DM1997)');
        ok(blitCalls[0].frame !== 'eat1', 'calling state draws normal idle frame, not eat1');
      } finally {
        Math.random = origRandom;
      }
    }
  } finally {
    Sp.lookup = origLookup;
    Sp.blit = origBlit;
  }

  // Verify v365 egg hatch (8s) -> Botamon 0/0 hunger/strength & CALL lit remains intact
  const t0 = 1700000000000;
  const stHatch = E.defaultState('dmgz_egg_black', { now: t0 });
  const r = E.tick(stHatch, t0 + 8000);
  eq([r.evolved, stHatch.mon, stHatch.hunger, stHatch.strength, E.isCallLit(stHatch)],
    [true, 'dmgz_botamon', 0, 0, true],
    '8s hatch still produces starving Botamon with CALL lit (v365 preserved)');
}

console.log('\nGodzilla v381 clock, evo, hatch & walk test: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
