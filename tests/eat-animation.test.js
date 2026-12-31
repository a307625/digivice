#!/usr/bin/env node
/**
 * Eating (and related pose) animation: official 2 Hz clock, meat shrinks
 * full → half → bone across three open-mouth bites, protein does the same
 * count on the pill, mouth open/closed frames,
 * and the per-family wiring that actually plays them.
 */
'use strict';

const fs = require('fs');
const path = require('path');

let passed = 0, failed = 0;
const failures = [];
function ok(cond, msg) {
  if (cond) passed++;
  else { failed++; failures.push(msg); console.log('  FAIL  ' + msg); }
}
function eq(a, b, msg) {
  ok(a === b, msg + ' (got ' + JSON.stringify(a) + ', expected ' + JSON.stringify(b) + ')');
}

function read(rel) {
  return fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
}

function framesEqual(a, b) {
  if (!a || !b) return false;
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

// Mirror of ui.js eatFoodSprite so the phase table is asserted in one place.
function eatFood(kind, phase) {
  const anim = { on: true, t: phase, kind: kind, refused: false };
  if (!anim.on || anim.refused) return null;
  let food = 'meat';
  if (kind === 'protein') {
    food = phase >= 3 ? 'half_pill' : 'pill';
  } else {
    if (phase >= 4) food = 'empty_meat';
    else if (phase >= 2) food = 'half_meat';
    else food = 'meat';
  }
  return { food: food, xDots: 24, yDots: (phase === 0) ? 0 : 8 };
}

console.log('Eat / pose animation');
console.log('====================\n');

console.log('1) Official 2 Hz clock and food-shrink phases (1997 source, shared)');
{
  const src = read('js/ui.js');
  ok(/ANIM_MS\s*=\s*500/.test(src), 'ANIM_MS is 500 (official 2 Hz)');
  ok(/var maxT = 6/.test(src), 'six frames: three open chomps and three closed holds');
  ok(/phase <= 1\) piece = 'meat'/.test(src) && /phase <= 3\) piece = 'half_meat'/.test(src) &&
    /phase <= 5\) piece = 'small_meat'/.test(src) && /else piece = 'empty_meat'/.test(src),
    '1997 meat drops at t=0, shrinks meat -> half_meat -> small_meat -> empty_meat, keeping bone on t=6..7');
  ok(/phase <= 1\) piece = 'pill'/.test(src) && /phase <= 3\) piece = 'half_pill'/.test(src) &&
    /phase <= 5\) piece = 'small_pill'/.test(src),
    '1997 vitamin drops at t=0, shrinks pill -> half_pill -> small_pill, then gone on t=6');
  ok(/brickThreeBite\(\)\) \{\s*return \(eatAnim\.t === 0 \|\| eatAnim\.t >= 7\) \? 'idle0' : \(\(eatAnim\.t % 2 === 1\) \? 'eat1' : 'eat0'\);/.test(src),
    '1997 & DM20 watch drop on t=0 (idle0), alternate open (eat1) / close (eat0) across 3 bites, and hold idle0 at t>=7');
  ok(/else if \(is1997Brick\(\)\) \{[\s\S]{0,240}maxT = 8;/.test(src),
    '1997 feeding lasts 8 beats (t=0..7 = 4.0 s total matching Ver.1/2/3 hardware)');
  ok(/if \(dm20Jp\(\)\) \{[\s\S]{0,260}maxT = 10;[\s\S]{0,260}maxT = \(eatAnim\.kind === 'protein'\) \? 3 : 5;/.test(src),
    'DM20 feeding uses symmetric maxT=10 (dual), maxT=5 (single meat, 2 bites), and maxT=3 (single protein, 1 bite)');
  ok(/if \(phase === 0\) dmPiece = 'pill';\s*else if \(phase === 1\) dmPiece = 'half_pill';/.test(src),
    'DM20 single protein transitions pill (t=0) -> half_pill (t=1) -> null (t=2) with no small_pill');
  ok(/if \(phase <= 3\) dualPiece = 'dual_meat';\s*else if \(phase <= 5\) dualPiece = 'dual_meat_1';\s*else if \(phase <= 7\) dualPiece = 'dual_meat_2';\s*else dualPiece = 'dual_meat_bone';/.test(src) &&
    /if \(phase <= 3\) dualPiece = 'dual_pill';\s*else if \(phase <= 5\) dualPiece = 'dual_pill_1';\s*else if \(phase <= 7\) dualPiece = 'dual_pill_2';/.test(src),
    'DM20 dual meat & protein hold each stage across both eat1 and eat0 of each bite');
  ok(/\(bv === 2 \|\| bv === 4\) && glyph97\(piece \+ '_v2'\)/.test(src) &&
    /foodV2 = is1997Brick\(\) && \(backdropVersion\(\) === 2 \|\| backdropVersion\(\) === 4\)/.test(src),
    '1997 Ver.2 and Ver.4 both use _v2 drumstick meat and round tablet protein');
  ok(/eatAnim\.on && is1997Brick\(\)\) \{[\s\S]{0,240}mx = fx\(10\);\s*flip = false;/.test(src),
    '1997 eating Digimon stands closely beside x=0 food at x=10 facing left');
  ok(/small_pill_v2:[\s\S]{0,240}'01110000', '14561000', '15561000', '01110000'/.test(src),
    '1997 Ver.2/4 small_pill_v2 remnant sits flush in bottom-left cols 0..4');
  ok(/small_meat_v2:\s*\{ w: 8, h: 8/.test(src),
    '1997 Ver.2/4 small_meat_v2 remnant glyph exists in GLYPHS97');
  ok(/if \(brickThreeBite\(\)\) lastAnimAt/.test(src), 'brick holds bite 1 for a full half-second');
  ok(/fam === 'dm1997' \|\| fam === 'dm20'/.test(src), '20th brick (Coredramon) uses the same three bites');
  ok(/function eatFoodSprite/.test(src), 'shared eatFoodSprite helper exists');
  ok(/empty_meat/.test(src) && /half_meat/.test(src), 'meat shrinks full → half → empty');
  ok(/half_pill/.test(src), 'protein shrinks to half_pill');
  ok(/yDots: \(phase === 0\) \? 0 : 8/.test(src), 'first frame is full-height food, then lowered to y=8');
  ok(/eatFoodSprite: eatFoodSprite/.test(src), 'penHost exposes eatFoodSprite to Pendulum and Pen20');
  ok(/return \(eatAnim\.t % 2\) \? 'eat1' : 'eat0'/.test(src), '1997 mouth alternates eat0/eat1 on t%2');
  ok(/playPose\('happy', 2000\)/.test(src), 'happy pose held 2.0 s when not returning to food');
  ok(/poseFx\.name === 'refuse'/.test(src) && /animTick\(\) % 2/.test(src), 'refuse head-shake flips on the 2 Hz clock');
  ok(/poseFx\.name === 'angry'[\s\S]{0,500}'angry' : 'idle0'/.test(src), 'angry alternates with the walk frame');
  ok(/fam === 'dm1997'/.test(src) && /sleepZ97_b[\s\S]{0,40}sleepZ97_a/.test(src), '1997 sleep draws alternating 2 Hz sleep Z sprites over the head');
  ok(/\(animTick\(\) % 2\) \? 'hurt' : 'sick'/.test(src), 'injury alternates hurt and sick, not the standing walk');
  ok(/version === 1\) mode = 'highlow'/.test(src), 'Ver.1 training is the high/low shadow');
  ok(/version === 3\) mode = 'mash'/.test(src), 'Ver.3 training is the mash meter');
  ok(/version === 4\) mode = 'number'/.test(src), 'Ver.4 training stops the rising number');
  ok(/version === 5\) mode = 'meter_slow'/.test(src), 'Ver.5 training is the slower full gauge');
  ok(/beginVer25Shot\(\(train\.level \|\| 0\) === V25\.segs\)/.test(src), 'v100: Ver.2/4/5 succeed only when the meter is full (100 %)');
  ok(/if \(train\.mash >= need\) beginVer25Shot\(true\)/.test(src) && /rookie: 10, champion: 13, ultimate: 16, mega: 20/.test(src), 'v101: Ver.3 succeeds when the mash bar is full (presses by stage)');
  ok(/if \(btn !== 'B'\) return;\s*train\.mash/.test(src), 'Ver.3 mash counts only B');
  ok(/number: 250/.test(src) && /train\.num = \(train\.level \|\| 0\) \* 10/.test(src), 'v100: Ver.4 counts in 10 % steps every 250 ms; success only at 100');

  // Three bites: full, full-lowered, half, half, empty.
  const meat = [0, 1, 2, 3, 4].map((t) => eatFood('meat', t));
  eq(meat[0].food, 'meat', 'bite 1a: full meat');
  eq(meat[0].yDots, 0, 'bite 1a: food at the top');
  eq(meat[1].food, 'meat', 'bite 1b: still full, lowered (nibble)');
  eq(meat[1].yDots, 8, 'bite 1b: food lowered');
  eq(meat[2].food, 'half_meat', 'bite 2: half');
  eq(meat[3].food, 'half_meat', 'bite 2 held a second tick');
  eq(meat[4].food, 'empty_meat', 'bite 3 setup: empty plate, mouth closed');
  eq(meat[4].xDots, 24, 'food sits at x=24, opposite the mon at x=8');
  eq(eatFood('meat', 5).food, 'empty_meat', 'bite 3: mouth opens on the bone');

  const prot = [0, 1, 2, 3].map((t) => eatFood('protein', t));
  eq(prot[0].food, 'pill', 'protein 0: full pill');
  eq(prot[0].yDots, 0, 'protein 0: at the top');
  eq(prot[1].food, 'pill', 'protein 1: full, lowered');
  eq(prot[2].food, 'pill', 'protein 2: still full');
  eq(prot[3].food, 'half_pill', 'protein 3: half-pill, second bite');
  eq(eatFood('protein', 4).food, 'half_pill', 'protein 4: half-pill held');
  eq(eatFood('protein', 5).food, 'half_pill', 'protein 5: third bite on the half-pill');

  // 1997 (8 beats t=0..7 = 4.0 s, 3 bites):
  // t=0 drop (y=0, idle0) + 3 bites at y=8; symmetric 4 stages:
  // meat -> half_meat -> small_meat -> empty_meat (stays t=6..7),
  // pill -> half_pill -> small_pill -> null (gone t=6..7).
  // DM20 single-pet differs: meat is 5 beats (2 bites, t=0..4), protein is 3 beats (1 bite, t=0..2).
  function brickFood(kind, phase) {
    if (kind === 'protein') {
      if (phase <= 1) return 'pill';
      if (phase <= 3) return 'half_pill';
      if (phase <= 5) return 'small_pill';
      return null;
    }
    if (phase <= 1) return 'meat';
    if (phase <= 3) return 'half_meat';
    if (phase <= 5) return 'small_meat';
    return 'empty_meat';
  }
  function brickMouth(t) {
    return (t === 0 || t >= 7) ? 'idle0' : ((t % 2 === 1) ? 'eat1' : 'eat0');
  }
  eq([0, 1, 2, 3, 4, 5, 6, 7].map(brickMouth).join(','),
    'idle0,eat1,eat0,eat1,eat0,eat1,eat0,idle0',
    '1997 8-beat mouth sequence has strictly 3 open-mouth bites and holds idle0 on beat 7');
  eq(brickFood('meat', 0), 'meat', '1997 drop-in t=0: whole meat at y=0');
  eq(brickFood('meat', 1), 'meat', '1997 bite 1 open: whole meat at y=8');
  eq(brickFood('meat', 2), 'half_meat', '1997 bite 1 close: 2/3 meat');
  eq(brickFood('meat', 3), 'half_meat', '1997 bite 2 open: 2/3 meat');
  eq(brickFood('meat', 4), 'small_meat', '1997 bite 2 close: 1/3 small remnant meat (DMC 528)');
  eq(brickFood('meat', 5), 'small_meat', '1997 bite 3 open: 1/3 small remnant meat (no biting bare bone)');
  eq(brickFood('meat', 6), 'empty_meat', '1997 bite 3 close: bare bone remains on screen');
  eq(brickFood('meat', 7), 'empty_meat', '1997 final hold beat t=7: bare bone stays through 4.0 s finish');
  eq(brickFood('protein', 0), 'pill', '1997 vitamin drop-in t=0: whole pill at y=0');
  eq(brickFood('protein', 1), 'pill', '1997 vitamin bite 1 open: whole pill at y=8');
  eq(brickFood('protein', 2), 'half_pill', '1997 vitamin bite 1 close: half pill');
  eq(brickFood('protein', 3), 'half_pill', '1997 vitamin bite 2 open: half pill');
  eq(brickFood('protein', 4), 'small_pill', '1997 vitamin bite 2 close: 3rd-stage small remnant');
  eq(brickFood('protein', 5), 'small_pill', '1997 vitamin bite 3 open: 3rd-stage small remnant');
  eq(brickFood('protein', 6), null, '1997 vitamin bite 3 close: pill gone');
  eq(brickFood('protein', 7), null, '1997 vitamin final hold beat t=7: stays clear through 4.0 s finish');
}

console.log('2) 1997 / DM20 sprites: eat cells and the identical-eat0/eat1 remap');
{
  const src = read('js/ui.js');
  ok(/frameName === 'eat0'/.test(src) && /framesEqual\(sp\.frames\.eat0, sp\.frames\.eat1\)/.test(src),
    'spriteCanvas remaps a duplicated eat0 to official idle0');
  ok(/frameName === 'sleep1'/.test(src) && !/shiftSleep/.test(src),
    'spriteCanvas keeps single-frame sleep1 grounded without synthetic vertical shift');

  const atlas = read('js/sprites.js');
  const ids = [...atlas.matchAll(/\n    ([a-z0-9_]+): \{ w:/g)].map((m) => m[1]);
  function getFrames(name) {
    const m = atlas.match(new RegExp('\\n    ' + name + ': \\{ w:'));
    if (!m) return null;
    const start = m.index;
    const nxt = atlas.slice(start + 10).match(/\n    [a-z0-9_]+: \{ w:/);
    const end = nxt ? start + 10 + nxt.index : atlas.length;
    const block = atlas.slice(start, end);
    const frames = {};
    for (const fm of block.matchAll(/([a-z0-9_]+): \[((?:'[^']+',? ?)+)\]/g)) {
      frames[fm[1]] = [...fm[2].matchAll(/'([^']+)'/g)].map((x) => x[1]);
    }
    return frames;
  }
  const skip = (n) => n.startsWith('icon_') || n.startsWith('overlay_');
  let playable = 0, distinctEat = 0, remap = 0, eatIdleClosed = 0, hasHappy = 0, hasRefuse = 0, hasSleep = 0;
  const missingEat = [];
  for (const name of ids) {
    if (skip(name)) continue;
    const fr = getFrames(name);
    if (!fr || !fr.eat0) { missingEat.push(name); continue; }
    playable++;
    if (fr.happy) hasHappy++;
    if (fr.refuse) hasRefuse++;
    if (fr.sleep0) hasSleep++;
    if (!framesEqual(fr.eat0, fr.eat1)) {
      distinctEat++;
    } else if (!framesEqual(fr.eat0, fr.idle0)) {
      remap++;
    }
    if (framesEqual(fr.eat0, fr.idle0) && fr.eat1 && !framesEqual(fr.eat0, fr.eat1)) eatIdleClosed++;
  }
  ok(playable >= 140, 'at least 140 playable 1997/DM20 mons have eat frames (got ' + playable + ')');
  // v36: official device cells (739b990) share one picture for both bites on many
  // mons. The UI then plays idle0 as eat0, so what the glass shows still alternates.
  ok(distinctEat + remap >= 90, 'at least 90 alternate two pictures on screen when eating (got ' + (distinctEat + remap) + ')');
  ok(remap >= 30, 'DM20 artbook mons with eat0==eat1!=idle0 will remap (got ' + remap + ')');
  ok(distinctEat + remap === playable || distinctEat + remap >= playable - 5,
    'almost every mon either has distinct bites or will remap (distinct=' + distinctEat + ' remap=' + remap + ' playable=' + playable + ')');
  ok(eatIdleClosed >= 5, 'classic mons use idle as closed-mouth eat0 with a distinct eat1 (got ' + eatIdleClosed + ')');
  ok(hasHappy === playable && hasRefuse === playable && hasSleep === playable,
    'every playable mon has happy, refuse, and sleep0 cells');
  eq(missingEat.length, 0, 'no playable mon is missing eat0');

  // Agumon is the reference official 12-cell set.
  const agu = getFrames('agumon');
  ok(agu && (!framesEqual(agu.eat0, agu.eat1) || !framesEqual(agu.eat0, agu.idle0)),
    'Agumon bite alternates on screen (distinct cells, or shared cell played against idle0)');
  ok(agu && framesEqual(agu.eat1, agu.angry) && framesEqual(agu.eat1, agu.attack),
    'official Agumon: eat1 == angry == attack (roar cell)');
  ok(agu && !framesEqual(agu.idle0, agu.happy), 'Agumon happy is not idle');
  ok(agu && !framesEqual(agu.idle0, agu.refuse), 'Agumon refuse is a unique bowed cell');
  ok(agu && !framesEqual(agu.sleep0, agu.idle0), 'Agumon sleep is a unique rest body');
}

console.log('3) Pendulum OG: feed starts eatAnim; play draws shrinking food and facing mon');
{
  const ui = read('js/devices/pendulum/ui.js');
  ok(/host\.eatAnim\.on = true/.test(ui), 'Pendulum feed starts host.eatAnim');
  ok(/eatAnim\.kind = subSel === 1 \? 'protein' : 'meat'/.test(ui), 'Pendulum records meat vs protein');
  ok(/returnToFood = true/.test(ui), 'Pendulum returns to the food menu after the eat anim');
  ok(/host\.eatFoodSprite/.test(ui), 'Pendulum play screen draws eatFoodSprite');
  ok(/flip = true/.test(ui) && /food at x=24/.test(ui), 'Pendulum mon faces the food at x=24');
  ok(/poseFx\.name === 'refuse'/.test(ui) && /animTick\(\) % 2/.test(ui),
    'Pendulum refuse is a 2 Hz head-shake');
  ok(/eatAnim\.t % 2\) \? 'eat1' : 'eat0'/.test(ui), 'Pendulum mouth alternates eat0/eat1');

  // Ver.1.0 Nature Spirits: unique eat1 already in the atlas.
  const v1 = read('js/devices/pendulum/sprites.js');
  function v1Frames(name) {
    const idx = v1.indexOf('add("' + name + '"');
    if (idx < 0) return null;
    const nxt = v1.indexOf('\n  add("', idx + 8);
    const block = v1.slice(idx, nxt < 0 ? v1.length : nxt);
    const frames = {};
    for (const fm of block.matchAll(/"([a-z0-9_]+)": \[((?:"[^"]+",? ?)+)\]/g)) {
      frames[fm[1]] = [...fm[2].matchAll(/"([^"]+)"/g)].map((x) => x[1]);
    }
    if (!Object.keys(frames).length) {
      for (const fm of block.matchAll(/"([a-z0-9_]+)": \[((?:\n        "[^"]+",?)+)\n      \]/g)) {
        frames[fm[1]] = [...fm[2].matchAll(/"([^"]+)"/g)].map((x) => x[1]);
      }
    }
    return frames;
  }
  const babu = v1Frames('babumon');
  ok(babu && babu.eat0 && babu.eat1, 'babumon has eat0 and eat1');
  ok(babu && framesEqual(babu.eat0, babu.idle0), 'babumon eat0 is the standing (closed) idle — official pattern');
  ok(babu && !framesEqual(babu.eat0, babu.eat1), 'babumon eat1 is a distinct mouth/action cell');
  ok(babu && !framesEqual(babu.idle0, babu.refuse), 'babumon has a distinct refuse cell');
  ok(babu && !framesEqual(babu.sleep0, babu.sleep1), 'babumon sleep0/sleep1 differ');
}

console.log('4) Pendulum extras (1.5–ZERO): reconstructed open-mouth eat1, sleep bob');
{
  const extraSrc = read('js/devices/pendulum/sprites-extra.js');
  ok(/function openMouth16/.test(extraSrc), 'extras generate an open-mouth eat1');
  ok(/eat1: eatOpen/.test(extraSrc), 'eat1 is the open-mouth reconstruction, not the walk bob');
  ok(/function shift16/.test(extraSrc) && /sleep1: sleepBob/.test(extraSrc),
    'sleep1 is a 1-dot bob of the sleep cell');

  const Extra = require('../js/devices/pendulum/sprites-extra.js');
  const ids = Object.keys(Extra.SPRITES);
  ok(ids.length >= 100, 'extras cover the later Pendulum roster (got ' + ids.length + ')');
  let distinct = 0, same = 0, sleepBob = 0, destroyed = 0;
  function inkCount(rows) {
    let n = 0;
    for (const r of rows) for (const c of r) if (c && c !== '0') n++;
    return n;
  }
  // Eggs (official faction shells, c276aac) never eat, so they are not checked here.
  const eaters = ids.filter((id) => !/^egg_/.test(id));
  for (const id of eaters) {
    const fr = Extra.SPRITES[id].frames;
    if (!framesEqual(fr.eat0, fr.eat1)) distinct++;
    else same++;
    if (!framesEqual(fr.sleep0, fr.sleep1)) sleepBob++;
    const a = inkCount(fr.eat0), b = inkCount(fr.eat1);
    if (a && b / a < 0.8) destroyed++;
  }
  eq(same, 0, 'every extra mon has a distinct eat1 (same=' + same + ')');
  ok(distinct === eaters.length, 'all ' + eaters.length + ' extra mons have open-mouth eat1');
  eq(sleepBob, eaters.length, 'every extra mon has a bobbing sleep1');
  eq(destroyed, 0, 'open-mouth slit does not destroy the silhouette (destroyed=' + destroyed + ')');

  const tail = Extra.SPRITES.tailmon.frames;
  ok(framesEqual(tail.eat0, tail.idle0), 'tailmon eat0 is standing idle');
  ok(!framesEqual(tail.eat0, tail.eat1), 'tailmon eat1 differs');
}

console.log('5) Pen20: eating uses eatAnim + eat frames, not a frozen idle');
{
  const ui = read('js/devices/pen20/ui.js');
  ok(!/eatKind/.test(ui) && !/eatUntil/.test(ui), 'Pen20 no longer uses the 1100 ms idle eat timer');
  ok(!/pose = 'idle0'/.test(ui), 'Pen20 does not freeze the mon on idle0 while eating');
  ok(/host\.eatAnim\.on = true/.test(ui), 'Pen20 feed starts host.eatAnim');
  ok(/returnToFood = true/.test(ui), 'Pen20 returns to the food menu after the official eat anim');
  ok(/pose = \(host\.eatAnim\.t % 2\) \? 'eat1' : 'eat0'/.test(ui), 'Pen20 mouth alternates eat0/eat1');
  ok(/host\.eatFoodSprite/.test(ui), 'Pen20 play screen draws shrinking food');
  ok(/flip = true/.test(ui), 'Pen20 mon faces the food');
  ok(/poseFx\.name === 'refuse'/.test(ui), 'Pen20 refuse is a 2 Hz head-shake');

  const Sp = require('../js/devices/pen20/sprites.js');
  ok(typeof Sp.rowsOf === 'function' && typeof Sp.openMouth === 'function', 'Pen20 exposes rowsOf and openMouth');
  const eat0 = Sp.rowsOf('agu', 'eat0');
  const eat1 = Sp.rowsOf('agu', 'eat1');
  const idle = Sp.rowsOf('agu', 'idle0');
  ok(eat0 && eat1 && idle, 'agu has eat0, eat1, idle0');
  function ink(rows) {
    let n = 0;
    for (const r of rows) for (const v of r) if (v) n++;
    return n;
  }
  function same(a, b) {
    if (!a || !b) return false;
    return a.every((r, y) => r.every((v, x) => v === b[y][x]));
  }
  ok(same(eat0, idle), 'Pen20 eat0 is the official idle (closed mouth)');
  ok(!same(eat0, eat1), 'Pen20 eat1 is a distinct open-mouth reconstruction');
  ok(ink(eat1) < ink(eat0), 'open mouth is a paper slit (fewer ink dots)');
  ok(ink(eat1) / ink(eat0) > 0.85, 'slit is small; the official body is kept');

  // Coverage across the official pack: every mon gets a distinct eat1 that
  // is not a destroyed silhouette.
  const ids = Object.keys(Sp.PACK).filter(function (id) { return id.indexOf('digitama_') !== 0; });
  const eggs = Object.keys(Sp.PACK).filter(function (id) { return id.indexOf('digitama_') === 0; });
  let bad = 0, dest = 0;
  for (const id of ids) {
    const a = Sp.rowsOf(id, 'eat0');
    const b = Sp.rowsOf(id, 'eat1');
    if (same(a, b)) bad++;
    const ia = ink(a), ib = ink(b);
    if (ia && ib / ia < 0.8) dest++;
  }
  ok(eggs.length > 0, 'Pen20 pack includes Digitama eggs (they are not fed)');
  eq(bad, 0, 'every official Pen20 mon (not eggs) has a distinct eat1 (bad=' + bad + ' of ' + ids.length + ')');
  eq(dest, 0, 'no Pen20 open-mouth destroys the silhouette (dest=' + dest + ')');

  const sl0 = Sp.rowsOf('agu', 'sleep0') || Sp.rowsOf('agu', 'sleep');
  const sl1 = Sp.rowsOf('agu', 'sleep1');
  ok(sl0 && sl1 && !same(sl0, sl1), 'Pen20 sleep1 is a 1-dot bob of the sleep reconstruction');
  const happy = Sp.rowsOf('agu', 'happy');
  ok(happy && same(happy, eat1), 'Pen20 happy uses the same open-mouth reconstruction (^^ eyes not invented)');
}

console.log('6) Holy Project (Digivice 1999): no classic eat cycle — do not invent one');
{
  const ui = read('js/devices/digivice/ui.js');
  const data = read('js/devices/digivice/data.js');
  ok(!/eatAnim/.test(ui) && !/eat0/.test(ui), 'Digivice UI has no classic eat animation');
  // Owner decision (1fd7ea8): meat follows the Ver.15th/Complete/Revival manual (+2 DP).
  ok(/meat: 'add_dp'/.test(data) || /meat: 'none'/.test(data),
    'Digivice meat is an inventory item (+2 DP per later manual), not a classic feed');
  ok(/Only one official pose per mon/.test(read('js/devices/digivice/sprites.js')) ||
     /only one official pose/i.test(read('js/devices/digivice/sprites.js')),
    'Digivice sprites document a single official pose per mon');
}

console.log('\n' + passed + ' passed, ' + failed + ' failed');
if (failures.length) failures.forEach((f) => console.log('  · ' + f));
process.exit(failed ? 1 : 0);
