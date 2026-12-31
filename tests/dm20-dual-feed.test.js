#!/usr/bin/env node
/**
 * v325 + v328 + v331 + v333 + v338 + v339: Verifies Digital Monster Ver.20th (DM20) single & dual feeding:
 *  - Left/right Digimon expose 10 cols each (x=-6 -> 0..9, x=22 -> 22..31).
 *  - 12x16 full-height Giant Bone-in Meat at x=10 (cols 10..21):
 *    meat body 10 rows tall (r03..r12) with marbling highlights ('5'), 3-row bone ends
 *    (r00..r02, r13..r15); 2-beat drop y=-8 (t=0) -> -4 (t=1) in idle0, then 4 bites at y=0
 *    (even=eat1 open keeping stage -> odd=eat0 chomp; Bite 1 keeps food intact, Bites 2-4 shrink
 *    on close at t=5,7,9) + t=10 idle0 hold (maxT=11 = 5.5 s):
 *    t=0..1 idle0 -> Bite 1 t=2 eat1 / t=3 eat0 dual_meat -> Bite 2 t=4 eat1 dual_meat /
 *    t=5 eat0 dual_meat_1 -> Bite 3 t=6 eat1 dual_meat_1 / t=7 eat0 dual_meat_2 ->
 *    Bite 4 t=8 eat1 dual_meat_2 / t=9 eat0 dual_meat_bone -> t=10 idle0 dual_meat_bone.
 *  - 10x16 full-height Giant vertical capsule Protein pill at x=11 (cols 11..20):
 *    symmetric maxT=11 (5.5 s: same 4-bite even-open/odd-chomp polarity, t=9 eat0 & t=10 idle0 null).
 *  - DM20 single feeding (NACV-iQXcns, hu5ibonk64E, yokfVCqYmFM):
 *    symmetric maxT=5 (2.5 s, 2 bites) for both meat & protein (no small_pill):
 *    meat:    t=0 (24,0) meat -> t=1 (24,8) meat -> t=2..3 half_meat -> t=4 empty_meat;
 *    protein: t=0 (24,0) pill -> t=1 (24,8) pill -> t=2..3 half_pill -> t=4 null.
 *  - 1997 Ver.1-5 remains untouched (8 beats, 3 bites, 4 stages w/ small_meat & Ver.2/4 _v2).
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

console.log('2) Runtime eatFoodSprite() cadence: DM20 dual (maxT=11, y=0 ready beat), DM20 single (symmetric 5 beats), 1997 (8 beats)');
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
    ['dual_meat', 10, -8],
    ['dual_meat', 10, -4],
    ['dual_meat', 10, 0],
    ['dual_meat', 10, 0],
    ['dual_meat', 10, 0],
    ['dual_meat_1', 10, 0],
    ['dual_meat_1', 10, 0],
    ['dual_meat_2', 10, 0],
    ['dual_meat_2', 10, 0],
    ['dual_meat_bone', 10, 0],
    ['dual_meat_bone', 10, 0]
  ], 'DM20 dual meat (t=0..10, 5.5s): drop (-8,-4,0) at x=10, each bite holds same stage across eat1 & eat0');

  const dualPillSeq = [];
  for (let t = 0; t <= 10; t++) {
    const r = eatFoodSprite({ on: true, t, kind: 'protein', refused: false, pets: [0, 1] });
    dualPillSeq.push(r ? [r.food, r.xDots, r.yDots] : null);
  }
  eq(dualPillSeq, [
    ['dual_pill', 11, -8],
    ['dual_pill', 11, -4],
    ['dual_pill', 11, 0],
    ['dual_pill', 11, 0],
    ['dual_pill', 11, 0],
    ['dual_pill_1', 11, 0],
    ['dual_pill_1', 11, 0],
    ['dual_pill_2', 11, 0],
    ['dual_pill_2', 11, 0],
    null,
    null
  ], 'DM20 dual protein (t=0..10, 5.5s): drop (-8,-4,0) at x=11, each bite holds same stage across eat1 & eat0, Bite 4 (t=9..10) null');

  // Single DM20 feeding (NACV-iQXcns, hu5ibonk64E, yokfVCqYmFM):
  // Symmetric maxT=5 (t=0..4, 2.5 s, 2 bites) for both meat & protein (no small_pill).
  const soloMeatSeq = [0, 1, 2, 3, 4].map((t) => {
    const r = eatFoodSprite({ on: true, t, kind: 'meat', refused: false, pets: [0] });
    return r ? [r.food, r.xDots, r.yDots] : null;
  });
  eq(soloMeatSeq, [
    ['meat', 24, 0], ['meat', 24, 8], ['half_meat', 24, 8], ['half_meat', 24, 8], ['empty_meat', 24, 8]
  ], 'DM20 single meat (5 beats t=0..4): drop y=0 -> 2 bites at y=8 -> bare bone on t=4');
  const soloPillSeq = [0, 1, 2, 3, 4].map((t) => {
    const r = eatFoodSprite({ on: true, t, kind: 'protein', refused: false });
    return r ? [r.food, r.xDots, r.yDots] : null;
  });
  eq(soloPillSeq, [
    ['pill', 24, 0], ['pill', 24, 8], ['half_pill', 24, 8], ['half_pill', 24, 8], null
  ], 'DM20 single protein (5 beats t=0..4): drop y=0 -> full pill landed t=1 -> half_pill t=2..3 -> null t=4 (no small_pill)');

  // 1997 Ver.1-5 feeding (8 beats t=0..7 = 4.0 s): drop y=0 -> y=8 at far-left x=0;
  // symmetric 4-stage progression: meat -> half_meat -> small_meat -> empty_meat (stays t=6..7);
  // protein: pill -> half_pill -> small_pill -> null (gone t=6..7).
  const make1997EatFood = (ver) => {
    const fn = new Function('eatAnim', 'dm20Jp', 'brickThreeBite', 'is1997Brick', 'backdropVersion', 'glyph97',
      fnCode + '\nreturn eatFoodSprite;');
    return fn({ on: false, t: 0, kind: 'meat', refused: false }, () => false, () => true, () => true, () => ver,
      (name) => (name === 'small_pill_v2' || name === 'meat_v2' || name === 'half_meat_v2' || name === 'small_meat_v2' || name === 'empty_meat_v2' || name === 'pill_v2' || name === 'half_pill_v2'));
  };
  const eat97 = make1997EatFood(1);
  eq([0, 1, 2, 3, 4, 5, 6, 7].map((t) => { const r = eat97({ on: true, t, kind: 'meat', refused: false }); return r ? [r.food, r.xDots, r.yDots] : null; }), [
    ['meat', 0, 0], ['meat', 0, 8], ['half_meat', 0, 8], ['half_meat', 0, 8],
    ['small_meat', 0, 8], ['small_meat', 0, 8], ['empty_meat', 0, 8], ['empty_meat', 0, 8]
  ], '1997 Ver.1 meat: far-left x=0, 4 stages (meat -> half_meat -> small_meat -> empty_meat at t=6..7)');
  eq([0, 1, 2, 3, 4, 5, 6, 7].map((t) => { const r = eat97({ on: true, t, kind: 'protein', refused: false }); return r ? [r.food, r.xDots, r.yDots] : null; }), [
    ['pill', 0, 0], ['pill', 0, 8], ['half_pill', 0, 8], ['half_pill', 0, 8],
    ['small_pill', 0, 8], ['small_pill', 0, 8], null, null
  ], '1997 Ver.1 protein: far-left x=0, drop y=0 -> 8, 3 stages -> gone at t=6..7');
  // Ver.2 & Ver.4 share _v2 drumstick meat + round scored tablet pill; Ver.1/3/5 share standard meat + capsule pill.
  for (const ver of [2, 4]) {
    const eatV2 = make1997EatFood(ver);
    eq([0, 1, 2, 3, 4, 5, 6, 7].map((t) => eatV2({ on: true, t, kind: 'meat', refused: false }).food),
      ['meat_v2', 'meat_v2', 'half_meat_v2', 'half_meat_v2', 'small_meat_v2', 'small_meat_v2', 'empty_meat_v2', 'empty_meat_v2'],
      '1997 Ver.' + ver + ' meat uses all 4 _v2 drumstick stages through t=7');
    eq([0, 2, 4, 6, 7].map((t) => { const r = eatV2({ on: true, t, kind: 'protein', refused: false }); return r ? r.food : null; }),
      ['pill_v2', 'half_pill_v2', 'small_pill_v2', null, null],
      '1997 Ver.' + ver + ' protein uses _v2 round tablet sprites -> gone at t=6..7');
  }
  for (const ver of [3, 5]) {
    const eatStd = make1997EatFood(ver);
    eq(eatStd({ on: true, t: 0, kind: 'meat', refused: false }).food, 'meat', '1997 Ver.' + ver + ' meat uses standard bone-in meat');
    eq(eatStd({ on: true, t: 4, kind: 'meat', refused: false }).food, 'small_meat', '1997 Ver.' + ver + ' meat uses standard small_meat at t=4..5');
    eq(eatStd({ on: true, t: 4, kind: 'protein', refused: false }).food, 'small_pill', '1997 Ver.' + ver + ' protein uses standard capsule remnant');
  }
  ok(!!Items.ITEMS.small_meat && Items.ITEMS.small_meat.w === 8 && Items.ITEMS.small_meat.h === 8,
    'VpetItems.ITEMS.small_meat 8x8 remnant sprite exists');
  {
    const smCounts = ['meat', 'half_meat', 'small_meat', 'empty_meat'].map((k) => countInk(Items.ITEMS[k]));
    ok(smCounts[0] > smCounts[1] && smCounts[1] > smCounts[2] && smCounts[2] > smCounts[3],
      '1997 Ver.1/3/5 meat shrinks strictly across 4 stages (' + smCounts.join(' > ') + ')');
    const isSub = (a, b) => a.frames.idle0.every((row, r) => [...row].every((ch, c) => ch === '0' || b.frames.idle0[r][c] !== '0'));
    ok(isSub(Items.ITEMS.empty_meat, Items.ITEMS.small_meat) && isSub(Items.ITEMS.small_meat, Items.ITEMS.half_meat),
      '1997 Ver.1/3/5 small_meat silhouette lies strictly between empty_meat and half_meat');
    const gStart = uiSrc.indexOf('var GLYPHS97 = {');
    const gEnd = uiSrc.indexOf('function registerGlyphs97()');
    const g97 = (new Function(uiSrc.slice(gStart, gEnd) + '\nreturn GLYPHS97;'))();
    const v2Counts = ['meat_v2', 'half_meat_v2', 'small_meat_v2', 'empty_meat_v2'].map((k) => countInk(g97[k]));
    ok(v2Counts[0] > v2Counts[1] && v2Counts[1] > v2Counts[2] && v2Counts[2] > v2Counts[3],
      '1997 Ver.2/4 drumstick shrinks strictly across 4 stages (' + v2Counts.join(' > ') + ')');
    ok(isSub(g97.empty_meat_v2, g97.small_meat_v2) && isSub(g97.small_meat_v2, g97.half_meat_v2),
      '1997 Ver.2/4 small_meat_v2 silhouette lies strictly between empty_meat_v2 and half_meat_v2');
    ok(g97.small_meat_v2.frames.idle0.every((r) => r.length === 8 && [...r].every((ch) => parseInt(ch, 36) < g97.small_meat_v2.pal.length)),
      '1997 Ver.2/4 small_meat_v2 has valid 8x8 palette indices');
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

  // Drop-in t=0 (meat): pets at -6 and 22 (10 cols each!), dual_meat at (10, -8) INSIDE LCD clip
  const dropOps = runDualEat({ on: true, t: 0, kind: 'meat', refused: false, pets: [0, 1] });
  eq(dropOps.filter((o) => o.k === 'mon').map((m) => [m.id, m.c, m.fr, m.flip, m.clipped]),
    [['gabumon', -6, 'idle0', true, true], ['agumon', 22, 'idle0', false, true]],
    'Dual eat drop-in t=0: pets stand at x=-6 (0..9) and x=22 (22..31) exposing 10 cols each');
  eq(dropOps.filter((o) => o.k === 'item').map((it) => [it.n, it.c, it.r, it.clipped]),
    [['dual_meat', 10, -8, true]],
    'Dual eat drop-in t=0: 12x16 giant meat drawn at (10, -8) INSIDE LCD clip');

  // Verify every beat t=0..10 for dual meat:
  // t=0..1 idle0 drop (-8,-4), 4 bites (t=2..9: even=eat1 open keeps stage -> odd=eat0 chomp;
  // Bite 1 t=2..3 keeps full meat, Bites 2-4 shrink on close at t=5,7,9), t=10 idle0 hold on bone
  const meatTimeline = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((t) => {
    const ops = runDualEat({ on: true, t, kind: 'meat', refused: false, pets: [0, 1] });
    const fr = ops.filter((o) => o.k === 'mon').map((m) => m.fr).join('/');
    const it = ops.find((o) => o.k === 'item');
    return [t, fr, it ? it.n : null, it ? it.r : null];
  });
  eq(meatTimeline, [
    [0, 'idle0/idle0', 'dual_meat', -8],
    [1, 'idle0/idle0', 'dual_meat', -4],
    [2, 'eat1/eat1', 'dual_meat', 0],
    [3, 'eat0/eat0', 'dual_meat', 0],
    [4, 'eat1/eat1', 'dual_meat', 0],
    [5, 'eat0/eat0', 'dual_meat_1', 0],
    [6, 'eat1/eat1', 'dual_meat_1', 0],
    [7, 'eat0/eat0', 'dual_meat_2', 0],
    [8, 'eat1/eat1', 'dual_meat_2', 0],
    [9, 'eat0/eat0', 'dual_meat_bone', 0],
    [10, 'idle0/idle0', 'dual_meat_bone', 0]
  ], 'Dual meat full 11-beat timeline (5.5s): 2-beat drop + 4 bites (Bite 1 full, Bites 2-4 shrink on odd eat0) + t=10 idle0 hold');

  // Verify every beat t=0..10 for dual protein: identical 4-bite even-open/odd-chomp cadence, t=9 eat0 gone & t=10 idle0 hold
  const pillTimeline = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((t) => {
    const ops = runDualEat({ on: true, t, kind: 'protein', refused: false, pets: [0, 1] });
    const fr = ops.filter((o) => o.k === 'mon').map((m) => m.fr).join('/');
    const it = ops.find((o) => o.k === 'item');
    return [t, fr, it ? it.n : null, it ? it.r : null];
  });
  eq(pillTimeline, [
    [0, 'idle0/idle0', 'dual_pill', -8],
    [1, 'idle0/idle0', 'dual_pill', -4],
    [2, 'eat1/eat1', 'dual_pill', 0],
    [3, 'eat0/eat0', 'dual_pill', 0],
    [4, 'eat1/eat1', 'dual_pill', 0],
    [5, 'eat0/eat0', 'dual_pill_1', 0],
    [6, 'eat1/eat1', 'dual_pill_1', 0],
    [7, 'eat0/eat0', 'dual_pill_2', 0],
    [8, 'eat1/eat1', 'dual_pill_2', 0],
    [9, 'eat0/eat0', null, null],
    [10, 'idle0/idle0', null, null]
  ], 'Dual protein full 11-beat timeline (5.5s): 2-beat drop + 4 bites (Bite 1 full, Bites 2-4 shrink on odd eat0) + t=10 idle0 hold');

  // Solo eat when only 1 pet could eat: symmetric 5 beats for both meat & protein at x=8 facing right toward x=24
  const soloOps = runDualEat({ on: true, t: 1, kind: 'meat', refused: false, pets: [1] });
  eq(soloOps.filter((o) => o.k === 'mon').map((m) => [m.id, m.c, m.fr, m.flip]),
    [['agumon', 8, 'eat1', true]], 'Solo eat fallback draws only hungry pet at x=8');
  eq(soloOps.filter((o) => o.k === 'item').map((it) => [it.n, it.c, it.r]),
    [['meat', 24, 8]], 'Solo meat fallback uses standard 8x8 meat at (24, 8) on t=1');
  const soloProtTimeline = [0, 1, 2, 3, 4].map((t) => {
    const ops = runDualEat({ on: true, t, kind: 'protein', refused: false, pets: [1] });
    const m = ops.find((o) => o.k === 'mon');
    const it = ops.find((o) => o.k === 'item');
    return [t, m.fr, it ? it.n : null, it ? it.r : null];
  });
  eq(soloProtTimeline, [
    [0, 'idle0', 'pill', 0],
    [1, 'eat1', 'pill', 8],
    [2, 'eat0', 'half_pill', 8],
    [3, 'eat1', 'half_pill', 8],
    [4, 'eat0', null, null]
  ], 'Solo protein full 5-beat timeline (2.5s): full pill landed on t=1 (eat1) -> half_pill t=2..3 -> gone t=4');

  // maxT wiring check: DM20 dual symmetric maxT=11; DM20 single symmetric maxT=5
  ok(/if \(eatAnim\.pets && eatAnim\.pets\.length >= 2\) \{[\s\S]{0,260}maxT = 11;[\s\S]{0,260}maxT = 5;/.test(uiSrc),
    'ANIM_MS loop uses symmetric maxT=11 for DM20 dual (5.5s) and maxT=5 for DM20 single (2.5s)');
}

console.log('\nDM20 dual-feeding test: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
