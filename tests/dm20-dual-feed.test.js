#!/usr/bin/env node
/**
 * v323: Verifies Digital Monster Ver.20th (DM20) dual-feeding visuals & cadence:
 *  - 10x16 Giant Bone-in Meat (4GamerSP 360cYW7iJ4s 0:10-0:15):
 *    2-step top-edge drop-in (y=-8 -> -4 -> 0) + 4 bites (dual_meat -> dual_meat_1
 *    -> dual_meat_2 -> dual_meat_bone -> gone), centered at x=11.
 *  - 8x16 Giant vertical capsule Protein pill (PatGOSQv1fg 0:25-0:29):
 *    2-step top-edge drop-in (y=-8 -> -4 -> 0) + 3 bites (dual_pill -> dual_pill_1
 *    -> dual_pill_2 -> gone), centered at x=12.
 *  - Clipped inside LCD bounds (FW x FH) during drop-in; single-pet feed unchanged.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const Items = require(path.join(ROOT, 'js/items.js'));
const uiSrc = fs.readFileSync(path.join(ROOT, 'js/ui.js'), 'utf8');

let passed = 0, failed = 0;
function ok(cond, msg) {
  if (cond) passed++;
  else { failed++; console.error('  FAIL:', msg); }
}
function eq(a, b, msg) {
  const sa = JSON.stringify(a), sb = JSON.stringify(b);
  ok(sa === sb, msg + (sa === sb ? '' : ' (got ' + sa + ', want ' + sb + ')'));
}
function countInk(sp) {
  let n = 0;
  for (const row of sp.frames.idle0) for (const ch of row) if (ch !== '0') n++;
  return n;
}

console.log('1) Giant dual-feeding item sprites (dimensions, palettes, progressive shrinking)');
{
  const meatNames = ['dual_meat', 'dual_meat_1', 'dual_meat_2', 'dual_meat_bone'];
  for (const nm of meatNames) {
    const sp = Items.ITEMS[nm];
    ok(!!sp, nm + ' exists in VpetItems.ITEMS');
    eq(sp.w, 10, nm + ' width is 10 dots');
    eq(sp.h, 16, nm + ' height is 16 dots');
    eq(sp.frames.idle0.length, 16, nm + ' has 16 rows');
    ok(sp.frames.idle0.every((r) => r.length === 10), nm + ' every row is 10 chars');
    ok(sp.frames.idle0.every((r) => [...r].every((ch) => parseInt(ch, 36) < sp.pal.length)),
      nm + ' all palette indices valid');
  }
  const mCounts = meatNames.map((nm) => countInk(Items.ITEMS[nm]));
  ok(mCounts[0] > mCounts[1] && mCounts[1] > mCounts[2] && mCounts[2] > mCounts[3] && mCounts[3] > 20,
    'Giant meat shrinks strictly across 4 stages (ink counts: ' + mCounts.join(' > ') + ')');

  const pillNames = ['dual_pill', 'dual_pill_1', 'dual_pill_2'];
  for (const nm of pillNames) {
    const sp = Items.ITEMS[nm];
    ok(!!sp, nm + ' exists in VpetItems.ITEMS');
    eq(sp.w, 8, nm + ' width is 8 dots');
    eq(sp.h, 16, nm + ' height is 16 dots');
    eq(sp.frames.idle0.length, 16, nm + ' has 16 rows');
    ok(sp.frames.idle0.every((r) => r.length === 8), nm + ' every row is 8 chars');
    ok(sp.frames.idle0.every((r) => [...r].every((ch) => parseInt(ch, 36) < sp.pal.length)),
      nm + ' all palette indices valid');
  }
  const pCounts = pillNames.map((nm) => countInk(Items.ITEMS[nm]));
  ok(pCounts[0] > pCounts[1] && pCounts[1] > pCounts[2] && pCounts[2] > 20,
    'Giant protein pill shrinks strictly across 3 stages (ink counts: ' + pCounts.join(' > ') + ')');
}

console.log('2) Runtime eatFoodSprite() for DM20 dual meat, dual protein & single feed');
{
  const start = uiSrc.indexOf('function eatFoodSprite(');
  const end = uiSrc.indexOf('function idleFrame(');
  const fnCode = uiSrc.slice(start, end);
  const makeEatFoodSprite = (isDm20) => {
    const fn = new Function('eatAnim', 'dm20Jp', 'brickThreeBite', 'is1997Brick', 'backdropVersion', 'glyph97',
      fnCode + '\nreturn eatFoodSprite;');
    return fn({ on: false, t: 0, kind: 'meat', refused: false }, () => isDm20, () => true, () => false, () => 1, () => null);
  };
  const eatFoodSprite = makeEatFoodSprite(true);

  const dualMeatSeq = [];
  for (let t = 0; t <= 9; t++) {
    const r = eatFoodSprite({ on: true, t, kind: 'meat', refused: false, pets: [0, 1] });
    dualMeatSeq.push(r ? [r.food, r.xDots, r.yDots] : null);
  }
  eq(dualMeatSeq, [
    ['dual_meat', 11, -8],
    ['dual_meat', 11, -4],
    ['dual_meat', 11, 0],
    ['dual_meat_1', 11, 0],
    ['dual_meat_1', 11, 0],
    ['dual_meat_2', 11, 0],
    ['dual_meat_2', 11, 0],
    ['dual_meat_bone', 11, 0],
    ['dual_meat_bone', 11, 0],
    null
  ], 'DM20 dual meat drop-in (-8,-4,0) and 4-bite sequence');

  const dualPillSeq = [];
  for (let t = 0; t <= 7; t++) {
    const r = eatFoodSprite({ on: true, t, kind: 'protein', refused: false, pets: [0, 1] });
    dualPillSeq.push(r ? [r.food, r.xDots, r.yDots] : null);
  }
  eq(dualPillSeq, [
    ['dual_pill', 12, -8],
    ['dual_pill', 12, -4],
    ['dual_pill', 12, 0],
    ['dual_pill_1', 12, 0],
    ['dual_pill_1', 12, 0],
    ['dual_pill_2', 12, 0],
    ['dual_pill_2', 12, 0],
    null
  ], 'DM20 dual protein drop-in (-8,-4,0) and 3-bite sequence');

  // Single DM20 feeding unchanged (8x8 at x=24, y=0 -> 8)
  const solo0 = eatFoodSprite({ on: true, t: 0, kind: 'meat', refused: false, pets: [0] });
  const solo1 = eatFoodSprite({ on: true, t: 1, kind: 'meat', refused: false, pets: [0] });
  const soloP = eatFoodSprite({ on: true, t: 2, kind: 'protein', refused: false });
  eq([solo0.food, solo0.xDots, solo0.yDots], ['meat', 24, 0], 'DM20 single meat drop-in unchanged');
  eq([solo1.food, solo1.xDots, solo1.yDots], ['meat', 24, 8], 'DM20 single meat bite 1 unchanged');
  eq([soloP.food, soloP.xDots, soloP.yDots], ['half_pill', 24, 8], 'DM20 single protein unchanged');
}

console.log('3) Runtime drawDm20Dual() layout, LCD clip during drop-in, and chewing sync');
{
  const efsStart = uiSrc.indexOf('function eatFoodSprite(');
  const efsEnd = uiSrc.indexOf('function idleFrame(');
  const dualStart = uiSrc.indexOf('function drawDm20Dual()');
  const dualEnd = uiSrc.indexOf('function flush97WaveCol()');
  const code = uiSrc.slice(efsStart, efsEnd) + '\n' + uiSrc.slice(dualStart, dualEnd);

  function runDualEat(eatAnim, kind) {
    const ops = [];
    let clipped = false;
    const ctx = {
      save() { ops.push({ k: 'save' }); },
      restore() { clipped = false; ops.push({ k: 'restore' }); },
      beginPath() {},
      rect(x, y, w, h) { ops.push({ k: 'rect', x: x / 4, y: y / 4, w: w / 4, h: h / 4 }); },
      clip() { clipped = true; ops.push({ k: 'clip' }); }
    };
    const p0 = { mon: 'gabumon', sleeping: false, injured: false, dead: false };
    const p1 = { mon: 'agumon', sleeping: false, injured: false, dead: false };
    const state = { activeView: 'both', slots: [p0, p1] };
    const Engine = {
      dm20SecondSlotFree: () => false,
      dm20HasTwo: () => true,
      dm20Pet: (_s, i) => (i === 0 ? p0 : p1)
    };
    const fn = new Function(
      'window', 'state', 'ctx', 'DOT', 'FW', 'FH', 'MON', 'ITEM', 'EMO97_BEATS',
      'eatAnim', 'poseFx', 'performance', 'animTick', 'poseBeatNow',
      'dm20Jp', 'brickThreeBite', 'is1997Brick', 'backdropVersion', 'glyph97',
      'dm20PetFrame', 'dm20EatPetIdx', 'drawDm20QuestionEgg', 'drawDm20ViewMark',
      'fx', 'fy', 'blitMon', 'blitItem',
      code + '\nreturn drawDm20Dual;'
    );
    const drawDm20Dual = fn(
      { Engine }, state, ctx, 4, 32, 16, 1, 1, 8,
      eatAnim, { name: null, until: 0 }, { now: () => 0 }, () => 0, () => 0,
      () => true, () => true, () => false, () => 1, () => null,
      () => 'idle0', (a, b) => (eatAnim.pets && eatAnim.pets[0]) || 0, () => {}, () => {},
      (c) => c * 4, (r) => r * 4,
      (id, x, y, _s, fr, flip) => ops.push({ k: 'mon', id, c: x / 4, r: y / 4, fr, flip: !!flip, clipped }),
      (n, x, y) => ops.push({ k: 'item', n, c: x / 4, r: y / 4, clipped })
    );
    drawDm20Dual();
    return ops;
  }

  // Drop-in t=0 (meat): pets watch in idle0, dual_meat drawn at (11, -8) INSIDE LCD clip rect!
  const dropOps = runDualEat({ on: true, t: 0, kind: 'meat', refused: false, pets: [0, 1] });
  eq(dropOps.filter((o) => o.k === 'mon').map((m) => [m.id, m.c, m.fr, m.flip, m.clipped]),
    [['gabumon', -4, 'idle0', true, true], ['agumon', 20, 'idle0', false, true]],
    'Dual eat drop-in t=0: both pets face center in idle0 inside clip');
  eq(dropOps.filter((o) => o.k === 'item').map((it) => [it.n, it.c, it.r, it.clipped]),
    [['dual_meat', 11, -8, true]],
    'Dual eat drop-in t=0: giant meat drawn at (11, -8) INSIDE LCD clip');

  // Bite 1 open t=2 (protein): pets open mouths (eat1), full dual_pill at (12, 0)
  const bite1Ops = runDualEat({ on: true, t: 2, kind: 'protein', refused: false, pets: [0, 1] });
  eq(bite1Ops.filter((o) => o.k === 'mon').map((m) => m.fr), ['eat1', 'eat1'],
    'Dual protein t=2: both pets open mouths (eat1) on landed giant pill');
  eq(bite1Ops.filter((o) => o.k === 'item').map((it) => [it.n, it.c, it.r]), [['dual_pill', 12, 0]],
    'Dual protein t=2: full dual_pill at (12, 0)');

  // Bite 1 close t=3 (protein): pets close mouths (eat0), pill shrinks to dual_pill_1
  const bite1Close = runDualEat({ on: true, t: 3, kind: 'protein', refused: false, pets: [0, 1] });
  eq(bite1Close.filter((o) => o.k === 'mon').map((m) => m.fr), ['eat0', 'eat0'],
    'Dual protein t=3: both pets close mouths (eat0)');
  eq(bite1Close.filter((o) => o.k === 'item').map((it) => it.n), ['dual_pill_1'],
    'Dual protein t=3: pill shrinks to top-bitten dual_pill_1');

  // Solo eat when only 1 pet could eat: keeps x=8 and standard 8x8 meat at x=24
  const soloOps = runDualEat({ on: true, t: 1, kind: 'meat', refused: false, pets: [1] });
  eq(soloOps.filter((o) => o.k === 'mon').map((m) => [m.id, m.c, m.fr, m.flip]),
    [['agumon', 8, 'eat1', true]], 'Solo eat fallback draws only hungry pet at x=8');
  eq(soloOps.filter((o) => o.k === 'item').map((it) => [it.n, it.c, it.r]),
    [['meat', 24, 8]], 'Solo eat fallback uses standard 8x8 meat at (24, 8)');

  // maxT wiring check
  ok(/if \(eatAnim\.pets && eatAnim\.pets\.length >= 2\)\s*\{\s*maxT = \(eatAnim\.kind === 'protein'\) \? 8 : 10;/.test(uiSrc),
    'ANIM_MS loop uses maxT=8 for dual protein and maxT=10 for dual meat');
}

console.log('\nDM20 dual-feeding test: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
