#!/usr/bin/env node
/**
 * v96 expression / animation audit fixes (1997 bricks, Ver.1–5 share this
 * code). Runs the real drawPlay, walkUpdate, drawPoop, drawFlushSweep97,
 * drawEvo / evo97Pick and drawBattle1997 from js/ui.js in a sandbox whose
 * blit calls are recorded, then checks:
 *  1  poop on screen: the Digimon keeps walking, left of the piles
 *  2  injury skull: DMC dark skull, top-right corner, blinking, not on the pet
 *  3  sun: DMC sprite 540 verbatim; training / heal / flush blink it
 *  4  flush: one upright wave sweeps right → left in 1.2 s, then a 3 s
 *     centred cheer with the sun; keys stay locked (action lock)
 *  7  battle: traced banner, shot steps, hit flash, four suns / corner marks
 *  8  refuse: head-shake where it stands
 *  9  calling: icon only, no centring / hop, walk continues
 * 10  evolution: no cream wash; old / new alternate, then new
 *  5  hatch: user crack / burst frames are used only if present
 * DM20 keeps its old behaviour.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

let passed = 0, failed = 0;
function ok(c, m) { if (c) passed++; else { failed++; console.log('  FAIL  ' + m); } }
function eq(a, b, m) { ok(JSON.stringify(a) === JSON.stringify(b), m + ' (got ' + JSON.stringify(a) + ', expected ' + JSON.stringify(b) + ')'); }

const src = fs.readFileSync(path.join(__dirname, '../js/ui.js'), 'utf8');
function fn(name) {
  const start = src.indexOf('  function ' + name + '(');
  if (start < 0) throw new Error('missing ' + name);
  const end = src.indexOf('\n  }\n', start);
  return src.slice(start, end + 4);
}
function varBlock(name, endMark) {
  const start = src.indexOf('  var ' + name);
  if (start < 0) throw new Error('missing var ' + name);
  return src.slice(start, src.indexOf(endMark, start) + endMark.length);
}
const NAMES = ['walkMaxX', 'walkUpdate', 'drawMonAt', 'drawPlay', 'flush97WaveCol', 'flush97TriggerCol', 'flush97Shift', 'monVisibleRight', 'drawFlushSweep97',
  'poopCount', 'poopCols', 'isRefusingFood', 'drawPoop', 'glyph97', 'blitGlyph97', 'v1HatchFrame', 'evo97Pick', 'drawEvo',
  'battle97Phase', 'shotDot97', 'zig', 'drawHitBurst', 'drawBattle1997', 'battleHoldAlerts',
  // v176: the real pose logic (4 times = 8 beats) runs in this sandbox too
  'poseBeatNow', 'isHealingMore', 'isRefusePose', 'monFrame', 'fillBitmap97', 'drawTrainLoseBeats97', 'normalizeBattleResult'];
const code = varBlock('EMO97_BEAT_MS', '\n') + varBlock('EMO97_BEATS', '\n') + varBlock('EMO97_MS', '\n') +
  varBlock('GLYPHS97', '\n  };\n') +
  varBlock('SUN97_COL', '\n') + varBlock('SKULL97_COL', '\n') + varBlock('FLUSH97_MS', '\n') +
  varBlock('FLUSH97_STEPS', '\n') + varBlock('FLUSH97_HAPPY_MS', '\n') +
  varBlock('LOSE_BEAT_COLOR', '\n') + varBlock('BEAT_SMALL_SQ', '];') + varBlock('BEAT_LARGE_SQ', '];') +
  varBlock('BEAT_SMALL_CROSS', '];') + varBlock('BEAT_LARGE_CROSS', '];') +
  NAMES.map(fn).join('\n') + `
  this.api = { drawPlay: drawPlay, walkUpdate: walkUpdate, drawEvo: drawEvo, evo97Pick: evo97Pick,
    drawBattle1997: drawBattle1997, walkMaxX: walkMaxX, G: GLYPHS97 };`;

function world(opts) {
  opts = opts || {};
  const w = { log: [], tick: 0, now: 0, family: opts.family || 'dm1997', calling: false, user: {} };
  const ITEMS = { skull: { frames: { idle0: ['0110'] } } };
  const ctx = {
    fillStyle: '', fillRect(x, y, ww, hh) { w.log.push({ k: 'fill', c: x / 10, r: y / 10, color: ctx.fillStyle }); }, save() {}, restore() {}, beginPath() {}, clip() {},
    rect(x, y, ww, hh) { w.log.push({ k: 'clip', x: x / 10 }); }
  };
  const sb = {
    Math, JSON, String, ctx, DOT: 10, FW: 32, FH: 16, LCD_W: 320, LCD_H: 160, MON: 10, ITEM: 10, INK: '#000', LCD_LIGHT: '#fff',
    shotMode: false, view: 'play', state: { mon: 'agumon', poop: 0, dead: false, sleeping: false, injured: false },
    walk: { x: 4, dir: -1 }, poseFx: { name: null, until: 0, extra: null }, eatAnim: { on: false }, flushAnim: { on: false, n: 0, off: 0 },
    evoFx: { t: 0, from: 'agumon', to: 'greymon' }, battleFx: { t: 0, foe: 'betamon', result: 'win' },
    fx: (c) => c * 10, fy: (r) => r * 10,
    fillRectLog: [],
    animTick: () => w.tick, is1997Brick: () => w.family === 'dm1997', isCalling: () => w.calling,
    isEggStage: () => false, idleFrame: () => 'idle0', ANIM_MS: 500, brickThreeBite: () => false, lcdBg() { w.log.push({ k: 'bg' }); },
    dm20DualOn: () => false, drawDm20Dual: () => false, drawDm20ViewMark() {},
    currentDevice: () => ({ family: w.family }), dm20MonCol: (c) => c,
    backdropVersion: () => 1,
    is1997PlayDark: () => false, drawGrave() {}, drawSleepZ() {}, drawDarkSleepZ() {}, eatFoodSprite: () => null,
    draw1997Backdrop() { w.log.push({ k: 'backdrop' }); }, drawDots(rows, c, r) { w.log.push({ k: 'dots', c, r }); },
    drawBattleBanner() {}, attackItem: () => 'shot',
    items: () => ({ ITEMS, drawText() {}, drawNumber() {} }),
    blitItem(name, x, y, scale, flip) { w.log.push({ k: 'item', name, c: x / 10, r: y / 10, flip: !!flip }); },
    blitMon(id, x, y, s, fr, flip) { w.log.push({ k: 'mon', id, c: x / 10, r: y / 10, fr, flip: !!flip }); },
    playPose(name, ms, extra) { sb.poseFx = { name, until: w.now + ms, extra: extra || null, started: w.now }; w.log.push({ k: 'pose', name, ms, extra }); },
    performance: { now: () => w.now },
    window: { UserSprites: { getExact: (f, id, fr) => w.user[id + '_' + fr] || null } }
  };
  vm.createContext(sb);
  vm.runInContext(code, sb);
  w.sb = sb; w.api = sb.api; w.ITEMS = ITEMS; w.G = sb.api.G;
  w.draw = function () { w.log = []; sb.api.drawPlay(); return w.log; };
  w.mon = function (log) { return log.filter((e) => e.k === 'mon')[0]; };
  w.items = function (log, name) { return log.filter((e) => e.k === 'item' && e.name === name); };
  return w;
}

console.log('1/9) Poop and calls: the Digimon keeps walking, left of the piles');
{
  const w = world();
  w.sb.state.poop = 3; // two columns: x 16..31
  eq(w.api.walkMaxX(), 0, '3 piles leave columns 0..15, so the walk stops at x 0');
  w.sb.state.poop = 1; w.sb.walk = { x: 8, dir: 1 };
  w.calling = true;
  for (let i = 0; i < 20; i++) w.api.walkUpdate();
  ok(w.sb.walk.x <= 8, 'walk never passes the pile column (x ' + w.sb.walk.x + ' ≤ 8)');
  const before = w.sb.walk.x; w.api.walkUpdate();
  ok(w.sb.walk.x !== before, 'a lit call does not stop the walk on 1997');
  w.sb.walk = { x: 3, dir: 1 }; w.tick = 1;
  const m = w.mon(w.draw());
  eq([m.c, m.r], [3, 0], 'calling: drawn at its walk spot, no centring, no 1-dot hop');
  eq(m.flip, true, 'calling: faces its walk direction');
  // DM20 matches real Ver.20th hardware: calling lights CALL only, grounded walk continues (no hop)
  const d = world({ family: 'dm20' }); d.calling = true; d.sb.walk = { x: 3, dir: 1 }; d.tick = 1;
  const dm = d.mon(d.draw());
  eq([dm.c, dm.r], [3, 0], 'DM20 calling stays grounded at its walk spot (no attention hop)');
  const before2 = d.sb.walk.x; d.api.walkUpdate(); ok(d.sb.walk.x !== before2, 'DM20 call does not stop the walk');
}

console.log('2) Injury skull: DMC dark skull, top right, blinking');
{
  const w = world();
  w.sb.state.injured = true;
  w.tick = 0;
  let log = w.draw();
  const sk = w.items(log, 'skull97');
  eq(sk.length, 1, 'skull drawn on the even tick');
  eq([sk[0].c, sk[0].r], [24, 1], 'skull in the top-right corner (cols 24-31)');
  const m = w.mon(log);
  ok(m.c + 16 <= 24, 'skull is apart from the Digimon (pet ends at col ' + (m.c + 16) + ')');
  eq(w.items(log, 'skull').length, 0, 'old white skull over the head is gone');
  w.tick = 1; log = w.draw();
  eq(w.items(log, 'skull97').length, 0, 'odd tick: skull off (blink, not bob)');
  eq(w.mon(log).r, 0, 'the Digimon does not hop');
  eq(w.G.skull97.pal[1], '#101042ff', 'skull colours are DMC sprite 543 (dark navy)');
  w.sb.state.poop = 3; w.tick = 0; log = w.draw();
  eq(w.mon(log).c, 0, 'injured with 3 piles: kept left of the piles');
  const d = world({ family: 'dm20' }); d.sb.state.injured = true; d.tick = 0;
  const dl = d.draw();
  eq(d.items(dl, 'skull97').length, 1, 'DM20 draws steady Ver.20th skull97 on even tick');
  d.tick = 1;
  eq(d.items(d.draw(), 'skull97').length, 1, 'DM20 skull97 stays steady on odd tick (yokfVCqYmFM 04:22-04:24)');
  d.tick = 0;
  d.sb.poseFx = { name: 'refuse', until: 1e12, extra: null, started: 0 };
  eq(d.items(d.draw(), 'skull97').length, 0, 'DM20 refuse head-shake hides the skull');
  d.sb.poseFx = { name: null, until: 0, extra: null };
  eq(d.items(d.draw(), 'skull97').length, 1, 'DM20 skull returns after the refuse pose');
  w.sb.poseFx = { name: 'angry', until: 5000, extra: 'battle' };
  w.tick = 0;
  eq(w.items(w.draw(), 'skull97').length, 0, 'skull waits until the win/loss face finishes');
  w.sb.poseFx = { name: null, until: 0, extra: null };
  eq(w.items(w.draw(), 'skull97').length, 1, 'skull shows once that face is done');
}

console.log('3) Sun: DMC 540 verbatim, blinking');
{
  const w = world();
  const g = w.G.sun97;
  const rows = g.frames.idle0;
  const DMC540 = ['00001000', '01000010', '00021000', '10231101', '00111400', '00044000', '01000001', '00010100'];
  eq(rows, DMC540, 'sun is DMC sprite 540 verbatim (filled centre, Eric v96)');
  eq(g.src, 'dmc-color-540', 'source tag');
  const outer = [[0, 4], [1, 1], [1, 6], [3, 0], [3, 7], [6, 1], [6, 7], [7, 3], [7, 5]].filter(([r, c]) => rows[r].charAt(c) !== '0').length;
  ok(outer >= 8, 'eight separate dots around the centre (same as the Ver.1 manual sun)');
  ok(!w.G.sun97_dmc, 'no second competing sun glyph');
  eq(g.pal[1], '#ff6900ff', 'DMC orange');
  // v176: the sun follows the pose's own beats (0, 2, 4, 6 of 8), not the global tick.
  for (const extra of ['train', 'heal', 'flush']) {
    w.now = 10000; w.sb.poseFx = { name: 'happy', until: w.now + 4000, extra, started: w.now };
    const sunAt = (dt, tick) => { w.now = 10000 + dt; w.tick = tick; return w.items(w.draw(), 'sun97'); };
    const s0 = sunAt(0, 1), s1 = sunAt(500, 0);
    eq([s0.length, s1.length], [1, 0], extra + ': sun on beat 0, off on beat 1, whatever the global tick is');
    eq(s0[0].c, 24, extra + ': sun at the right edge');
    eq(s0[0].r, extra === 'train' ? 0 : 1, extra + ': sun row unchanged');
  }
  eq(w.log.filter((e) => e.k === 'dots').length, 0, 'old solid star (SUN_DOTS) is no longer drawn on the play screen');
  // A dose that counts: happy first, sun on the happy beat, no hop; standing on the odd beat.
  w.now = 20000; w.sb.poseFx = { name: 'happy', until: w.now + 4000, extra: 'heal', started: w.now };
  w.tick = 0;
  let hm = w.mon(w.draw());
  eq([hm.fr, hm.r, hm.c], ['happy', 0, 8], 'heal beat 0: happy picture, centred, no hop');
  eq(w.items(w.draw(), 'sun97')[0].r, 1, 'sun sits with the happy picture');
  w.now = 20500; hm = w.mon(w.draw());
  eq([hm.fr, hm.r], ['idle0', 0], 'heal beat 1: standing picture, still no hop');
  eq(w.items(w.draw(), 'sun97').length, 0, 'sun is off on the standing beat');
  ok(/r\.needMore\) playPose\('hurt', 1600, 'heal'\)/.test(src) === false, 'the old "hurt" pain face for a partial dose is gone (heal_more is the angry shout)');
  ok(/if \(poseFx\.name === 'hurt'\) return 'hurt';/.test(src), 'a held pain face is still supported for other callers');
}

console.log('4) Flush: wave sweeps right → left, then a 4 s (4-time) cheer with the sun');
{
  ok(/var FLUSH97_MS = 30;/.test(src) && /var FLUSH97_STEPS = 40;/.test(src), '40 steps × 30 ms = 1.2 s');
  ok(/playPose\('happy', FLUSH97_HAPPY_MS, 'flush'\)/.test(src) && /var FLUSH97_HAPPY_MS = EMO97_MS;/.test(src) && /var EMO97_BEATS = 8;/.test(src), 'then 4 cheers (8 beats = 4 s) with the sun');
  const w = world();
  w.sb.state.poop = 0; w.sb.walk = { x: 0, dir: 1 };
  const cols = [];
  for (const off of [1, 10, 20, 30, 39]) {
    w.sb.flushAnim = { on: true, n: 2, off };
    const log = w.draw();
    const wave = w.items(log, 'wave97');
    cols.push(wave.length ? wave[0].c : null);
    eq(wave.length ? wave[0].r : null, 0, 'off ' + off + ': one upright column from the top row');
    eq(w.items(log, 'poopwave').length, 0, 'off ' + off + ': no old per-pile scroll');
  }
  ok(cols.every((c, i) => i === 0 || c < cols[i - 1]), 'wave moves right → left: ' + cols.join(' > '));
  eq(cols[0], 31, 'enters at the right edge');
  // Behind the wave the glass is wiped (backdrop redrawn right of it).
  w.sb.flushAnim = { on: true, n: 2, off: 20 };
  const log = w.draw();
  const clip = log.filter((e) => e.k === 'clip')[0];
  eq(clip && clip.x, 20, 'everything right of the wave (cols 20..31) is wiped');
  ok(log.findIndex((e) => e.k === 'backdrop') > log.findIndex((e) => e.k === 'mon'), 'wipe happens after the Digimon is drawn, so it is swept too');
  const piles = w.items(log, 'poop97');
  ok(piles.every((p) => p.r === 0 || p.r === 8), 'piles do not slide down on 1997');
  eq(w.items(log, 'poop').length, 0, '1997 flush does not use the near-black shared pile');
  const poop = w.G.poop97;
  // v179: redrawn from the Digital Monster COLOR photos (8-wide brown pile, two white
  // highlights, tan stink dots that swap places between frame A and B; the pile never mirrors).
  eq(poop.src, 'v181-poop-color-a', 'pile follows the COLOR-device photo (frame A), v181 mirrored per Eric');
  eq(poop.pal[1], '#6e4a34ff', 'pile is mid brown, not ink');
  ok(poop.pal.indexOf('#f6efeaff') > 0 && poop.frames.idle0.join('').indexOf('3') >= 0, 'pile has the white highlights');
  const atk = fs.readFileSync(path.join(__dirname, '../js/attack-dots.js'), 'utf8');
  ok(/'un': \{ pal: \['#00000000', '#6b5931ff', '#ded7ceff'\]/.test(atk), 'the poop shot uses the DMC brown, not black ink');
  ok(/if \(eatAnim\.on \|\| flushAnim\.on \|\| feedReturnPending\) return true;/.test(src), 'keys stay locked during the sweep (v90 action lock)');
  ok(/return !!\(poseFx\.name && performance\.now\(\) < poseFx\.until\);/.test(src), 'and during the cheer');
  w.sb.flushAnim = { on: false, n: 0, off: 0 };
  w.now = 0; w.sb.poseFx = { name: 'happy', until: 1e12, extra: 'flush', started: 0 };
  w.tick = 1; const m = w.mon(w.draw());
  eq([m.c, m.r], [8, 0], 'cheer is centred, no hop (sun blinks instead)');
  const d = world({ family: 'dm20' }); d.sb.state.poop = 2; d.sb.flushAnim = { on: true, n: 2, off: 4 };
  const dl = d.draw();
  ok(d.items(dl, 'poopwave').length > 0 && d.items(dl, 'wave97').length === 0, 'DM20 keeps the old scroll');
}

console.log('7) Battle: shot flight, hit flash, four suns or corner marks');
{
  const w = world();
  function at(ms, result) {
    w.sb.battleFx = { ms: ms, foe: 'betamon', result: result };
    w.log = []; w.api.drawBattle1997();
    return w.log;
  }
  const shot = at(7500, 'win').filter((e) => e.k === 'item');
  eq(shot.map((e) => [e.c, e.r, e.flip]), [[8, 0, false]], 'first outgoing step is col 8, not flipped');
  const mon = at(7500, 'win').filter((e) => e.k === 'mon')[0];
  eq([mon.c, mon.fr], [16, 'attack'], 'you stay on the right in the attack picture');
  eq(at(8250, 'win').filter((e) => e.k === 'item').map((e) => e.c), [-1], 'the shot flies on smoothly (0.012 dot/ms), col -1 at 750 ms');
  const inc = at(8500, 'win').filter((e) => e.k === 'item')[0];
  eq([inc.c, inc.flip], [-4, true], 'foe shot enters from the left, flipped');
  eq(at(9500, 'win').filter((e) => e.k === 'dots').length, 1, 'hit is one full-screen picture');
  eq(at(21500, 'loss').filter((e) => e.k === 'dots').length, 1, 'loser takes the last hit too (forced hit on exchange four, not dodged; later than v101)');
  const win4 = at(19500, 'win').filter((e) => e.k === 'item');
  eq(win4.map((e) => [e.c, e.r, e.flip]), [[8, 0, false], [8, 8, false]], 'winner fourth outgoing is two shots, eight dots apart');
  eq(at(19500, 'loss').filter((e) => e.k === 'item').map((e) => [e.c, e.r]), [[8, 0]], 'loser fourth outgoing is one shot');
  eq(at(20500, 'loss').filter((e) => e.k === 'item').map((e) => [e.c, e.r, e.flip]), [[-4, 0, true], [-4, 8, true]], 'loser receives two shots on the fourth incoming');
  eq(at(20500, 'win').filter((e) => e.k === 'item').map((e) => [e.c, e.r]), [[-4, 0]], 'winner receives one shot on the fourth incoming');
  const CORNERS = [[0, 0], [24, 0], [0, 8], [24, 8]];
  const glyphs = (ms, result, name) => at(ms, result).filter((e) => e.k === 'item' && e.name === name).map((e) => [e.c, e.r]);
  const monFr = (ms, result) => at(ms, result).filter((e) => e.k === 'mon')[0].fr;
  // v176: the result is 8 beats (23500 → 27500 ms) = exactly 4 times, emotion on beats 0, 2, 4, 6.
  const onBeats = [];
  for (let b = 0; b < 8; b++) {
    const ms = 23500 + b * 500 + 10;
    onBeats.push([glyphs(ms, 'win', 'sun97').length, glyphs(ms, 'loss', 'skull97').length,
      monFr(ms, 'win'), monFr(ms, 'loss'), at(ms, 'loss').filter((e) => e.k === 'fill').length]);
  }
  eq(onBeats.map((b) => b[0]), [4, 0, 4, 0, 4, 0, 4, 0], 'win: four suns on beats 0, 2, 4, 6 only = 4 times');
  eq(onBeats.map((b) => b[1]), [4, 0, 4, 0, 4, 0, 4, 0], 'loss: four corner skulls on beats 0, 2, 4, 6 only = 4 times');
  eq(onBeats.map((b) => b[2]), ['happy', 'idle0', 'happy', 'idle0', 'happy', 'idle0', 'happy', 'idle0'], 'win: happy on even beats, idle0 on odd');
  eq(onBeats.map((b) => b[3]), ['angry', 'idle0', 'angry', 'idle0', 'angry', 'idle0', 'angry', 'idle0'], 'loss: angry on even beats, idle0 on odd');
  eq(onBeats.map((b) => b[4]), [0, 0, 0, 0, 0, 0, 0, 0], 'loss: no train-fail cross / squares on the battle screen');
  eq(glyphs(23500, 'win', 'sun97'), CORNERS, 'win: sun layout unchanged (four corners)');
  eq(glyphs(23500, 'loss', 'skull97'), CORNERS, 'loss: skull97 in all four corners, as the Ver.1 / Ver.2 manuals and the v101 build');
  eq([glyphs(27510, 'win', 'sun97').length, glyphs(27510, 'loss', 'skull97').length], [0, 0], 'nothing blinks after beat 7');
  ok(/skull97/.test(src.slice(src.indexOf("if (ph === 'result')"), src.indexOf("if (ph === 'hold' && ms >= 23500)"))) &&
    !/drawTrainLoseBeats97/.test(src.slice(src.indexOf("if (ph === 'result')"), src.indexOf("if (ph === 'hold' && ms >= 23500)"))), 'result branch uses skull97, not drawTrainLoseBeats97');
}

console.log('8) Refuse: head-shake where it stands');
{
  const w = world();
  w.sb.walk = { x: 2, dir: -1 };
  w.sb.poseFx = { name: 'refuse', until: 1e12, extra: null };
  w.tick = 0; const a = w.mon(w.draw());
  w.tick = 1; const b = w.mon(w.draw());
  eq([a.c, b.c], [2, 2], 'stays at its spot (x 2), not forced to the centre');
  ok(a.flip !== b.flip, 'turns left / right at 2 Hz');
  w.sb.walk = { x: 14, dir: -1 }; w.sb.state.poop = 3;
  eq(w.mon(w.draw()).c, 0, 'never over the piles');
  const d = world({ family: 'dm20' }); d.sb.walk = { x: 2, dir: -1 }; d.sb.poseFx = { name: 'refuse', until: 1e12 };
  eq(d.mon(d.draw()).c, 8, 'DM20 unchanged (centre)');
}

console.log('8b) v192: a sick 1997 refuse re-centres; walk.x is stale from before the injury');
{
  const w = world();
  w.sb.state.injured = true;
  w.sb.walk = { x: 2, dir: -1 };
  w.sb.poseFx = { name: 'refuse', until: 1e12, extra: null, started: 0 };
  w.tick = 0; const a = w.mon(w.draw());
  w.tick = 1; const b = w.mon(w.draw());
  eq([a.c, b.c], [8, 8], 'injured refuse is centred at x 8, not at stale walk.x 2');
  ok(a.flip !== b.flip, 'injured refuse still shakes left / right at 2 Hz');
  w.sb.state.poop = 3;
  eq(w.mon(w.draw()).c, 0, 'injured refuse never stands over the piles');
  w.sb.poseFx = { name: null, until: 0, extra: null };
  eq(w.mon(w.draw()).c, 0, 'that x is the same clamp as standing injured');
  const h = world();
  h.sb.state.injured = false;
  h.sb.walk = { x: 2, dir: -1 };
  h.sb.poseFx = { name: 'refuse', until: 1e12, extra: null };
  eq(h.mon(h.draw()).c, 2, 'healthy refuse still shakes where it stands');
  // Same 1997 brick path for every version and for both user-sprite and
  // built-in species (is1997Brick is family === dm1997, Ver.1–5).
  ['agumon', 'kingetemon', 'titamon', 'botamon', 'numemon'].forEach((mon) => {
    [1, 2, 3, 4, 5].forEach((ver) => {
      const w2 = world();
      w2.sb.state.injured = true;
      w2.sb.state.mon = mon;
      w2.sb.state.version = ver;
      w2.sb.walk = { x: 0, dir: 1 };
      w2.sb.poseFx = { name: 'refuse', until: 1e12, extra: null };
      eq(w2.mon(w2.draw()).c, 8, mon + ' Ver.' + ver + ' sick refuse is centred');
    });
  });
}

console.log('10) Evolution: no cream wash, old / new alternate, then new');
{
  ok(/if \(is1997Brick\(\)\) \{\s*var pk = evo97Pick\(t\);[\s\S]{0,120}return;\s*\}\s*if \(t % 2 === 0\)/.test(src), '1997 path returns before the wash (DM20 keeps it)');
  const w = world();
  w.sb.evoFx = { t: 0, from: 'agumon', to: 'greymon' };
  const seq = [];
  for (let t = 0; t <= 8; t++) seq.push(w.api.evo97Pick(t).id);
  eq(seq, ['agumon', 'greymon', 'agumon', 'greymon', 'agumon', 'greymon', 'greymon', 'greymon', 'greymon'], '2 Hz alternation, ends on the new form');
  let wash = false;
  w.sb.ctx.fillRect = () => { wash = true; };
  for (let t = 0; t <= 8; t++) { w.sb.evoFx.t = t; w.api.drawEvo(); }
  ok(!wash, 'no translucent fill on any evolution tick');
}

console.log('5) Hatch: user crack / burst frames only when present');
{
  const w = world();
  w.sb.evoFx = { t: 0, from: 'egg_v1', to: 'botamon' };
  const plain = [0, 1, 2, 3, 4, 5, 6, 7].map((t) => { const p = w.api.evo97Pick(t); return p.id + ':' + p.fr; });
  eq(plain, ['egg_v1:idle0', 'egg_v1:idle0', 'egg_v1:crack', 'egg_v1:hatch', 'egg_v1:hatch', 'egg_v1:hatch', 'egg_v1:hatch', 'botamon:idle0'], 'no user frames: official crack, then the hatch cell ~2 s like the real Ver.1 (v101)');
  w.user = { egg_v1_crack: {}, egg_v1_burst0: {}, egg_v1_burst1: {} };
  const art = [0, 1, 2, 3, 4, 5, 6, 7].map((t) => { const p = w.api.evo97Pick(t); return p.id + ':' + p.fr; });
  eq(art, ['egg_v1:idle0', 'egg_v1:idle0', 'egg_v1:crack', 'egg_v1:hatch', 'egg_v1:hatch', 'egg_v1:burst0', 'egg_v1:burst1', 'botamon:idle0'], 'with crack + burst frames: egg → crack → hatch → burst (2 s total) → baby');
}

console.log('11) v176: every 1997 happy / angry animation plays EXACTLY 4 times (8 beats of 500 ms)');
{
  const NAVY = '#081C5A';
  // Beat-by-beat probe of the real drawPlay: sample the middle of each 500 ms beat,
  // plus the last millisecond of the 4000 ms window and just after it.
  function probe(name, extra, ms, family) {
    const w = world({ family });
    w.sb.walk = { x: 4, dir: -1 };
    w.now = 50000;
    w.sb.poseFx = { name, until: w.now + ms, extra: extra || null, started: w.now };
    const beats = [];
    for (let b = 0; b < 9; b++) {
      w.now = 50000 + b * 500 + 250;
      w.tick = (b + 1) % 2; // a global tick that disagrees with the beat on purpose
      const log = w.draw();
      const fills = log.filter((e) => e.k === 'fill' && e.color === NAVY);
      beats.push({
        fr: w.mon(log).fr,
        sun: w.items(log, 'sun97').length,
        marks: fills.length,
        // top-right 8-dot cell: cols 24..31, rows 0..15 (cross rows 1..9, squares rows 6..8)
        inCell: fills.every((f) => f.c >= 24 && f.c < 32 && f.r >= 0 && f.r < 16)
      });
    }
    // first millisecond after the window: the pose is over
    w.now = 50000 + ms + 1; w.sb.poseFx = { name: null, until: 0, extra: null };
    return beats;
  }
  const runs = (frames, emo) => { let n = 0; for (let i = 0; i < frames.length; i++) if (frames[i] === emo && (i === 0 || frames[i - 1] !== emo)) n++; return n; };
  const EVEN = [0, 2, 4, 6], ODD = [1, 3, 5, 7];

  for (const extra of ['train', 'flush', 'heal']) {
    const b = probe('happy', extra, 4000, 'dm1997');
    const fr = b.slice(0, 8).map((x) => x.fr);
    eq(fr, ['idle0', 'happy', 'idle0', 'happy', 'idle0', 'happy', 'idle0', 'happy'], `happy ${extra}: idle0 on beats 0, 2, 4, 6, happy on 1, 3, 5, 7`);
    eq(runs(fr, 'happy'), 4, `happy ${extra}: exactly 4 happy flashes`);
    eq(b.slice(0, 8).map((x) => x.sun), [0, 1, 0, 1, 0, 1, 0, 1], `happy ${extra}: sun97 only on the odd happy beats (4 times), whatever the global tick`);
    eq(b.slice(0, 8).reduce((n, x) => n + x.marks, 0), 0, `happy ${extra}: no anger marks`);
  }
  {
    const b = probe('angry', 'train', 4000, 'dm1997');
    const fr = b.slice(0, 8).map((x) => x.fr);
    eq(fr, ['idle0', 'angry', 'idle0', 'angry', 'idle0', 'angry', 'idle0', 'angry'], 'angry train: idle0 on even beats, angry on odd beats 1, 3, 5, 7');
    eq(runs(fr, 'angry'), 4, 'angry train: exactly 4 shouts');
    ok(b.slice(0, 8).every((x) => x.marks > 0 && x.inCell), 'angry train: a navy #081C5A mark in the top-right cell on EVERY beat 0..7');
    // squares on even beats (4 + 1 = 5), cross on odd beats (large cross 17 dots + small cross 5 = 22)
    eq(b.slice(0, 8).map((x) => x.marks), [5, 22, 5, 22, 5, 22, 5, 22], 'angry train: squares (5 dots) on even beats 0,2,4,6, cross (22 dots) on odd beats 1,3,5,7');
    eq(b.slice(0, 8).reduce((n, x) => n + x.sun, 0), 0, 'angry train: no sun');
  }
  {
    const b = probe('heal_more', 'heal', 4000, 'dm1997');
    const fr = b.slice(0, 8).map((x) => x.fr);
    eq(runs(fr, 'angry'), 4, 'heal_more (1997, 4000 ms): exactly 4 shouts');
    eq(b.slice(0, 8).map((x) => x.marks), [5, 22, 5, 22, 5, 22, 5, 22], 'heal_more (1997): squares on even beats, cross on odd beats 1, 3, 5, 7');
  }
  {
    // DM20 uses 8-beat squares/crosses (yokfVCqYmFM 04:25-04:28); non-brick devices (pen20) keep legacy 7-beat drawing.
    const bd = probe('heal_more', 'heal', 4000, 'dm20');
    eq(bd.slice(0, 8).map((x) => x.marks), [5, 22, 5, 22, 5, 22, 5, 22], 'DM20 heal_more: 8 beats, squares on even and crosses on odd beats 1,3,5,7');
    const bp = probe('heal_more', 'heal', 3500, 'pen20');
    eq(bp.slice(0, 7).map((x) => x.marks), [22, 5, 22, 0, 22, 0, 22], 'pen20 heal_more unchanged: squares on beat 1 only, 3500 ms');
  }
  // The window is 8 beats; nothing is drawn once it has ended.
  {
    const w = world();
    w.now = 70000; w.sb.poseFx = { name: 'angry', until: w.now + 4000, extra: 'train', started: w.now };
    w.now = 70000 + 3999; w.tick = 0;
    const last = w.draw();
    eq([w.mon(last).fr, last.filter((e) => e.k === 'fill').length], ['angry', 22], 'the last millisecond (beat 7) still shows angry with the cross marks');
    w.now = 70000 + 4000; w.sb.poseFx = { name: null, until: 0, extra: null };
    eq(w.draw().filter((e) => e.k === 'fill').length, 0, 'after 4000 ms no mark is drawn');
  }
  // drawTrainLoseBeats97 itself: beats 0..7 only on 1997 (full8), 0..6 otherwise.
  {
    const w = world();
    const count = (ms, beat, full8) => { w.log = []; w.sb.ctx.fillStyle = ''; w.sb.drawTrainLoseBeatsProbe(ms, beat, full8); return w.log.filter((e) => e.k === 'fill').length; };
    w.sb.drawTrainLoseBeatsProbe = (ms, beat, full8) => vm.runInContext('drawTrainLoseBeats97', w.sb)(ms, beat, full8);
    eq([0, 1, 2, 3, 4, 5, 6, 7, 8].map((b) => count(b * 500, b, true)), [5, 22, 5, 22, 5, 22, 5, 22, 0], 'drawTrainLoseBeats97(full8): squares on even beats, crosses on odd beats 0..7, nothing from beat 8');
    eq([0, 1, 2, 3, 4, 5, 6, 7].map((b) => count(b * 500, b, false)), [22, 5, 22, 0, 22, 0, 22, 0], 'drawTrainLoseBeats97(legacy): 7 beats, squares on beat 1 only');
    eq([count(3999, undefined, true), count(4000, undefined, true), count(3500, undefined, false)], [22, 0, 0], 'without a beat override the window follows ms (4000 full8 / 3500 legacy)');
  }
  // Source wiring: every caller's window covers the 8 beats.
  ok(/var EMO97_BEATS = 8;/.test(src) && /var EMO97_MS = EMO97_BEAT_MS \* EMO97_BEATS;/.test(src), 'EMO97 constants: 8 beats x 500 ms = 4000 ms');
  ok(/var FLUSH97_HAPPY_MS = EMO97_MS;/.test(src) && /var EMO97_BEATS = 8;/.test(src), 'flush cheer window is 4000 ms');
  ok(/var healMs = \(is1997Brick\(\) \|\| isDm20H\) \? EMO97_MS : 3500;/.test(src) && /var happyMs = \(is1997Brick\(\) \|\| isDm20H\) \? EMO97_MS : 1600;/.test(src), 'heal: 4000 ms on 1997 & DM20, old windows elsewhere');
  ok(/pose: EMO97_MS\n  \};/.test(src) && /after: EMO97_MS, result: 1750, pose: EMO97_MS/.test(src) && /var EMO97_BEATS = 8;/.test(src), 'Ver.2-5 and Ver.1 training end poses are 4000 ms; Ver.1 mid-round "after" is 4000 ms');
  ok(!/drawTrainLoseBeats97\([^)]*\);/.test(src.slice(src.indexOf("if (ph === 'result') {"), src.indexOf("if (ph === 'hold' && ms >= 23500)"))), 'battle result does not draw the training-fail cross');
  ok(/var targetEndMs = Math\.max\(BATTLE97_MS, 23500 \+ EMO97_MS \+ 200\);/.test(src), 'endLinkFight waits for the whole 8-beat result window');
}

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
