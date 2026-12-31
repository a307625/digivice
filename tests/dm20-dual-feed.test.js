#!/usr/bin/env node
/**
 * v325 + v328: Verifies Digital Monster Ver.20th (DM20) dual-feeding visuals & 4-bite cadence:
 *  - Left/right Digimon expose 10 cols each (x=-6 -> 0..9, x=22 -> 22..31).
 *  - 14x16 full-height Giant Bone-in Meat at x=9 (cols 9..22):
 *    meat body 10 rows tall (r03..r12) with marbling highlights ('5'), 3-row bone ends
 *    (r00..r02, r13..r15); drops y=-9 -> -5 -> 0; 4 bites (bite 1 intact, bites 2-4 shrink
 *    to dual_meat_1 -> dual_meat_2 -> dual_meat_bone); bare bone persists in idle0 on t=10.
 *  - 10x16 full-height Giant vertical capsule Protein pill at x=11 (cols 11..20):
 *    white upper half (r00..r07 + curved dip r08 c3..c6), solid red bottom (r08..r15) with
 *    right-side highlight curving c7 (r09..r12) -> c6 (r13); drops y=-9 -> -5 -> 0;
 *    4 bites (bite 1 intact, bites 2-4 shrink to dual_pill_1 -> dual_pill_2 -> gone).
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

console.log('1) Giant dual-feeding item sprites (12x16 meat w/ 10-row body, 10x16 pill w/ curved right highlight)');
{
  const meatNames = ['dual_meat', 'dual_meat_1', 'dual_meat_2', 'dual_meat_bone'];
  for (const nm of meatNames) {
    const sp = Items.ITEMS[nm];
    ok(!!sp, nm + ' exists in VpetItems.ITEMS');
    eq(sp.w, 12, nm + ' width is 12 dots');
    eq(sp.h, 16, nm + ' height is 16 dots (full height)');
    eq(sp.frames.idle0.length, 16, nm + ' has 16 rows');
    ok(sp.frames.idle0.every((r) => r.length === 12), nm + ' every row is 12 chars');
    ok(sp.frames.idle0.every((r) => [...r].every((ch) => parseInt(ch, 36) < sp.pal.length)),
      nm + ' all palette indices valid');
    ok(/[^0]/.test(sp.frames.idle0[0]) && /[^0]/.test(sp.frames.idle0[15]),
      nm + ' spans full 16-row height (row 0 & row 15 have bone ink)');
  }
  // Verify full giant meat has 10-row meat body (rows 3..12) and 3-row bone ends (0..2, 13..15)
  const dmRows = Items.ITEMS.dual_meat.frames.idle0;
  const meatBodyRows = dmRows.filter((r) => /[3-8]/.test(r)).length;
  eq(meatBodyRows, 10, 'dual_meat meat body is exactly 10 dots tall (r03..r12)');
  ok(dmRows.slice(0, 3).every((r) => !/[3-8]/.test(r)) && dmRows.slice(13, 16).every((r) => !/[3-8]/.test(r)),
    'dual_meat top 3 rows (0..2) and bottom 3 rows (13..15) are pure bone');
  const mCounts = meatNames.map((nm) => countInk(Items.ITEMS[nm]));
  ok(mCounts[0] > mCounts[1] && mCounts[1] > mCounts[2] && mCounts[2] > mCounts[3] && mCounts[3] > 20,
    'Giant meat shrinks strictly across 4 stages (ink counts: ' + mCounts.join(' > ') + ')');

  const pillNames = ['dual_pill', 'dual_pill_1', 'dual_pill_2'];
  for (const nm of pillNames) {
    const sp = Items.ITEMS[nm];
    ok(!!sp, nm + ' exists in VpetItems.ITEMS');
    eq(sp.w, 10, nm + ' width is 10 dots');
    eq(sp.h, 16, nm + ' height is 16 dots (full height)');
    eq(sp.frames.idle0.length, 16, nm + ' has 16 rows');
    ok(sp.frames.idle0.every((r) => r.length === 10), nm + ' every row is 10 chars');
    ok(sp.frames.idle0.every((r) => [...r].every((ch) => parseInt(ch, 36) < sp.pal.length)),
      nm + ' all palette indices valid');
    // Check red highlight ('3' = #ffebefff) curves on the RIGHT half: c7 (r09..r12) -> c6 (r13)
    const hlPos = [];
    sp.frames.idle0.forEach((r, ri) => {
      for (let c = 0; c < r.length; c++) if (r[c] === '3') hlPos.push([ri, c]);
    });
    ok(hlPos.length >= 2 && hlPos.every(([ri, c]) => (ri === 13 ? c === 6 : c === 7)),
      nm + ' red-section highlight follows real hardware curve c7 (r09..r12) -> c6 (r13)');
  }
  const dpRows = Items.ITEMS.dual_pill.frames.idle0;
  ok(/[^0]/.test(dpRows[0]) && /[^0]/.test(dpRows[15]),
    'dual_pill spans full 16-row height (row 0 & row 15 have capsule ink)');
  const pCounts = pillNames.map((nm) => countInk(Items.ITEMS[nm]));
  ok(pCounts[0] > pCounts[1] && pCounts[1] > pCounts[2] && pCounts[2] > 20,
    'Giant protein pill shrinks strictly across 3 stages (ink counts: ' + pCounts.join(' > ') + ')');
}

console.log('2) Runtime eatFoodSprite() 4-bite cadence (bite 1 intact, bites 2-4 shrink; meat bone persists)');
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
  for (let t = 0; t <= 10; t++) {
    const r = eatFoodSprite({ on: true, t, kind: 'meat', refused: false, pets: [0, 1] });
    dualMeatSeq.push(r ? [r.food, r.xDots, r.yDots] : null);
  }
  eq(dualMeatSeq, [
    ['dual_meat', 10, -9],
    ['dual_meat', 10, -5],
    ['dual_meat', 10, 0],
    ['dual_meat', 10, 0],
    ['dual_meat', 10, 0],
    ['dual_meat_1', 10, 0],
    ['dual_meat_1', 10, 0],
    ['dual_meat_2', 10, 0],
    ['dual_meat_2', 10, 0],
    ['dual_meat_bone', 10, 0],
    ['dual_meat_bone', 10, 0]
  ], 'DM20 dual meat drop-in (-9,-5,0) at x=10 (12x16), 4 bites (bite 1 stays intact), bare bone persists');

  const dualPillSeq = [];
  for (let t = 0; t <= 9; t++) {
    const r = eatFoodSprite({ on: true, t, kind: 'protein', refused: false, pets: [0, 1] });
    dualPillSeq.push(r ? [r.food, r.xDots, r.yDots] : null);
  }
  eq(dualPillSeq, [
    ['dual_pill', 11, -9],
    ['dual_pill', 11, -5],
    ['dual_pill', 11, 0],
    ['dual_pill', 11, 0],
    ['dual_pill', 11, 0],
    ['dual_pill_1', 11, 0],
    ['dual_pill_1', 11, 0],
    ['dual_pill_2', 11, 0],
    ['dual_pill_2', 11, 0],
    null
  ], 'DM20 dual protein drop-in (-9,-5,0) at x=11 and 4-bite sequence (bite 1 stays intact)');

  // Single DM20 feeding (8x8 at x=24, y=0 -> 8): meat keeps bare bone at t=6, protein has 3rd-stage small_pill at t=4..5 -> gone at t=6
  const soloMeatSeq = [0, 1, 2, 3, 4, 5, 6].map((t) => {
    const r = eatFoodSprite({ on: true, t, kind: 'meat', refused: false, pets: [0] });
    return r ? [r.food, r.xDots, r.yDots] : null;
  });
  eq(soloMeatSeq, [
    ['meat', 24, 0], ['meat', 24, 8], ['half_meat', 24, 8], ['half_meat', 24, 8],
    ['empty_meat', 24, 8], ['empty_meat', 24, 8], ['empty_meat', 24, 8]
  ], 'DM20 single meat: drop y=0 -> 3 bites at y=8 -> bare bone stays at t=6');
  const soloPillSeq = [0, 1, 2, 3, 4, 5, 6].map((t) => {
    const r = eatFoodSprite({ on: true, t, kind: 'protein', refused: false });
    return r ? [r.food, r.xDots, r.yDots] : null;
  });
  eq(soloPillSeq, [
    ['pill', 24, 0], ['pill', 24, 8], ['half_pill', 24, 8], ['half_pill', 24, 8],
    ['small_pill', 24, 8], ['small_pill', 24, 8], null
  ], 'DM20 single protein: drop y=0 -> 3 stages (pill -> half_pill -> small_pill) -> gone at t=6');

  // 1997 Ver.1-5 feeding: drop y=0 -> y=8 at far-left x=0, meat keeps bone at t=6, protein 3 stages -> gone at t=6
  const make1997EatFood = (ver) => {
    const fn = new Function('eatAnim', 'dm20Jp', 'brickThreeBite', 'is1997Brick', 'backdropVersion', 'glyph97',
      fnCode + '\nreturn eatFoodSprite;');
    return fn({ on: false, t: 0, kind: 'meat', refused: false }, () => false, () => true, () => true, () => ver,
      (name) => (name === 'small_pill_v2' || name === 'meat_v2' || name === 'half_meat_v2' || name === 'empty_meat_v2' || name === 'pill_v2' || name === 'half_pill_v2'));
  };
  const eat97 = make1997EatFood(1);
  eq([0, 1, 2, 3, 4, 5, 6, 7].map((t) => { const r = eat97({ on: true, t, kind: 'meat', refused: false }); return r ? [r.food, r.xDots, r.yDots] : null; }), [
    ['meat', 0, 0], ['meat', 0, 8], ['half_meat', 0, 8], ['half_meat', 0, 8],
    ['empty_meat', 0, 8], ['empty_meat', 0, 8], ['empty_meat', 0, 8], ['empty_meat', 0, 8]
  ], '1997 Ver.1 meat: far-left x=0, drop y=0 -> 8, bare bone remains across t=6..7 (4.0 s total)');
  eq([0, 1, 2, 3, 4, 5, 6, 7].map((t) => { const r = eat97({ on: true, t, kind: 'protein', refused: false }); return r ? [r.food, r.xDots, r.yDots] : null; }), [
    ['pill', 0, 0], ['pill', 0, 8], ['half_pill', 0, 8], ['half_pill', 0, 8],
    ['small_pill', 0, 8], ['small_pill', 0, 8], null, null
  ], '1997 Ver.1 protein: far-left x=0, drop y=0 -> 8, 3 stages -> gone at t=6..7');
  // Ver.2 & Ver.4 share _v2 drumstick meat + round scored tablet pill; Ver.1/3/5 share standard meat + capsule pill.
  for (const ver of [2, 4]) {
    const eatV2 = make1997EatFood(ver);
    eq([0, 2, 4, 7].map((t) => eatV2({ on: true, t, kind: 'meat', refused: false }).food),
      ['meat_v2', 'half_meat_v2', 'empty_meat_v2', 'empty_meat_v2'],
      '1997 Ver.' + ver + ' meat uses _v2 drumstick sprites through t=7');
    eq([0, 2, 4, 6, 7].map((t) => { const r = eatV2({ on: true, t, kind: 'protein', refused: false }); return r ? r.food : null; }),
      ['pill_v2', 'half_pill_v2', 'small_pill_v2', null, null],
      '1997 Ver.' + ver + ' protein uses _v2 round tablet sprites -> gone at t=6..7');
  }
  for (const ver of [3, 5]) {
    const eatStd = make1997EatFood(ver);
    eq(eatStd({ on: true, t: 0, kind: 'meat', refused: false }).food, 'meat', '1997 Ver.' + ver + ' meat uses standard bone-in meat');
    eq(eatStd({ on: true, t: 4, kind: 'protein', refused: false }).food, 'small_pill', '1997 Ver.' + ver + ' protein uses standard capsule remnant');
  }
  ok(!!Items.ITEMS.small_pill && Items.ITEMS.small_pill.w === 8 && Items.ITEMS.small_pill.h === 8,
    'VpetItems.ITEMS.small_pill 8x8 remnant sprite exists');
}

console.log('3) Runtime drawDm20Dual() layout (10 cols per pet), LCD clip during drop-in, and chewing sync');
{
  const efsStart = uiSrc.indexOf('function eatFoodSprite(');
  const efsEnd = uiSrc.indexOf('function idleFrame(');
  const dualStart = uiSrc.indexOf('function drawDm20Dual()');
  const dualEnd = uiSrc.indexOf('function flush97WaveCol()');
  const code = uiSrc.slice(efsStart, efsEnd) + '\n' + uiSrc.slice(dualStart, dualEnd);

  function runDualEat(eatAnim) {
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
      () => 'idle0', () => (eatAnim.pets && eatAnim.pets[0]) || 0, () => {}, () => {},
      (c) => c * 4, (r) => r * 4,
      (id, x, y, _s, fr, flip) => ops.push({ k: 'mon', id, c: x / 4, r: y / 4, fr, flip: !!flip, clipped }),
      (n, x, y) => ops.push({ k: 'item', n, c: x / 4, r: y / 4, clipped })
    );
    drawDm20Dual();
    return ops;
  }

  // Drop-in t=0 (meat): pets at -6 and 22 (10 cols each!), dual_meat at (10, -9) INSIDE LCD clip
  const dropOps = runDualEat({ on: true, t: 0, kind: 'meat', refused: false, pets: [0, 1] });
  eq(dropOps.filter((o) => o.k === 'mon').map((m) => [m.id, m.c, m.fr, m.flip, m.clipped]),
    [['gabumon', -6, 'idle0', true, true], ['agumon', 22, 'idle0', false, true]],
    'Dual eat drop-in t=0: pets stand at x=-6 (0..9) and x=22 (22..31) exposing 10 cols each');
  eq(dropOps.filter((o) => o.k === 'item').map((it) => [it.n, it.c, it.r, it.clipped]),
    [['dual_meat', 10, -9, true]],
    'Dual eat drop-in t=0: 12x16 giant meat drawn at (10, -9) INSIDE LCD clip');

  // Bite 1 close t=3 (meat): pets close mouths (eat0) AND giant meat stays FULL intact!
  const meatBite1Close = runDualEat({ on: true, t: 3, kind: 'meat', refused: false, pets: [0, 1] });
  eq(meatBite1Close.filter((o) => o.k === 'mon').map((m) => m.fr), ['eat0', 'eat0'],
    'Dual meat bite 1 close t=3: pets close mouths (eat0)');
  eq(meatBite1Close.filter((o) => o.k === 'item').map((it) => it.n), ['dual_meat'],
    'Dual meat bite 1 close t=3: giant meat remains FULL intact');

  // Final meat beat t=10: bare bone STILL visible at (10, 0) while pets rest in idle0 (no 5th bite!)
  const boneOps = runDualEat({ on: true, t: 10, kind: 'meat', refused: false, pets: [0, 1] });
  eq(boneOps.filter((o) => o.k === 'mon').map((m) => m.fr), ['idle0', 'idle0'],
    'Dual meat final hold beat t=10: pets rest in idle0 (never chomp the bare bone)');
  eq(boneOps.filter((o) => o.k === 'item').map((it) => [it.n, it.c, it.r]),
    [['dual_meat_bone', 10, 0]],
    'Dual meat final beat t=10: bare bone remains on screen (never eaten)');

  // Bite 1 open t=2 & close t=3 (protein): pill stays FULL intact through Bite 1
  const bite1Ops = runDualEat({ on: true, t: 2, kind: 'protein', refused: false, pets: [0, 1] });
  eq(bite1Ops.filter((o) => o.k === 'mon').map((m) => m.fr), ['eat1', 'eat1'],
    'Dual protein t=2: both pets open mouths (eat1) on landed giant pill');
  eq(bite1Ops.filter((o) => o.k === 'item').map((it) => [it.n, it.c, it.r]), [['dual_pill', 11, 0]],
    'Dual protein t=2: full 10x16 dual_pill at (11, 0)');

  const bite1Close = runDualEat({ on: true, t: 3, kind: 'protein', refused: false, pets: [0, 1] });
  eq(bite1Close.filter((o) => o.k === 'mon').map((m) => m.fr), ['eat0', 'eat0'],
    'Dual protein t=3 (bite 1 close): both pets close mouths (eat0)');
  eq(bite1Close.filter((o) => o.k === 'item').map((it) => it.n), ['dual_pill'],
    'Dual protein t=3 (bite 1 close): pill remains FULL intact');

  // Bite 2 close t=5 (protein): pill shrinks to dual_pill_1
  const bite2Close = runDualEat({ on: true, t: 5, kind: 'protein', refused: false, pets: [0, 1] });
  eq(bite2Close.filter((o) => o.k === 'mon').map((m) => m.fr), ['eat0', 'eat0'],
    'Dual protein t=5 (bite 2 close): both pets close mouths (eat0)');
  eq(bite2Close.filter((o) => o.k === 'item').map((it) => it.n), ['dual_pill_1'],
    'Dual protein t=5 (bite 2 close): pill shrinks to cracked upper dual_pill_1');

  // Solo eat when only 1 pet could eat: keeps x=8 and standard 8x8 meat at x=24
  const soloOps = runDualEat({ on: true, t: 1, kind: 'meat', refused: false, pets: [1] });
  eq(soloOps.filter((o) => o.k === 'mon').map((m) => [m.id, m.c, m.fr, m.flip]),
    [['agumon', 8, 'eat1', true]], 'Solo eat fallback draws only hungry pet at x=8');
  eq(soloOps.filter((o) => o.k === 'item').map((it) => [it.n, it.c, it.r]),
    [['meat', 24, 8]], 'Solo eat fallback uses standard 8x8 meat at (24, 8)');

  // maxT wiring check
  ok(/if \(eatAnim\.pets && eatAnim\.pets\.length >= 2\)\s*\{\s*maxT = \(eatAnim\.kind === 'protein'\) \? 10 : 11;/.test(uiSrc),
    'ANIM_MS loop uses maxT=10 for dual protein and maxT=11 for dual meat (4 bites + bare bone hold)');
}

console.log('\nDM20 dual-feeding test: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
