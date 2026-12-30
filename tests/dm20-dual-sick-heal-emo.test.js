#!/usr/bin/env node
'use strict';

/**
 * v319: Verifies DM20 dual-pet visual layout, steady horned skulls, walking
 * pause, 4-case dual healing (dm20Heal / doHeal / drawDm20Dual), and 3-4 poop
 * emotion poses (happy / angry / refuse) with zero pet/skull/poop overlap.
 */

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
global.EvolutionData = require(path.join(ROOT, 'js/evolution-data.js'));
global.Evolution = require(path.join(ROOT, 'js/evolution.js'));
global.Devices = require(path.join(ROOT, 'js/devices/registry.js'));
const Engine = require(path.join(ROOT, 'js/engine.js'));

const uiSrc = fs.readFileSync(path.join(ROOT, 'js/ui.js'), 'utf8');

let passed = 0;
let failed = 0;
function ok(cond, msg) {
  if (cond) passed++;
  else { failed++; console.error('  FAIL:', msg); }
}
function eq(a, b, msg) {
  const sa = JSON.stringify(a), sb = JSON.stringify(b);
  ok(sa === sb, msg + ' (got ' + sa + ', expected ' + sb + ')');
}

function grabFn(name) {
  const marker = '  function ' + name + '(';
  const start = uiSrc.indexOf(marker);
  if (start < 0) throw new Error('Missing function ' + name);
  let depth = 0;
  const bodyStart = uiSrc.indexOf('{', start);
  for (let i = bodyStart; i < uiSrc.length; i++) {
    if (uiSrc[i] === '{') depth++;
    else if (uiSrc[i] === '}') {
      depth--;
      if (depth === 0) return uiSrc.slice(start, i + 1);
    }
  }
  throw new Error('Unclosed function ' + name);
}

function grabVar(name, endMark) {
  const start = uiSrc.indexOf('  var ' + name);
  if (start < 0) throw new Error('Missing var ' + name);
  const end = uiSrc.indexOf(endMark, start);
  return uiSrc.slice(start, end + endMark.length);
}

function setSlot(s, idx, patch) {
  Engine.dm20WithPet(s, idx, (p) => { Object.assign(p, patch); });
}

function makeDualState() {
  const s = Engine.defaultState(1, 'zuba');
  s.mon = 'zubamon';
  Engine.applySpeciesCare(s, { setWeight: true });
  s.dead = false; s.sleeping = false; s.injured = false; s.poop = 0;
  Engine.migrateState(s);
  s.secondEggUnlocked = true;
  Engine.dm20HatchSecond(s, null, 'dra_blue');
  setSlot(s, 0, { mon: 'zubamon', dead: false, sleeping: false, injured: false, healProgress: 0 });
  setSlot(s, 1, { mon: 'dracomon', dead: false, sleeping: false, injured: false, healProgress: 0 });
  s.activeView = 'both';
  Engine.dm20ApplyView(s);
  return s;
}

// =========================================================================
// 1. Engine.dm20Heal: all 5 cases in dual ('both') view
// =========================================================================
console.log('1) Engine.dm20Heal per-slot aggregation (all 4 injured cases + healthy)');
{
  // Case 1: both injured, 1 dose each (zubamon / dracomon have healDoses = 1) -> both cured
  const s1 = makeDualState();
  setSlot(s1, 0, { injured: true }); setSlot(s1, 1, { injured: true });
  const r1 = Engine.dm20Heal(s1);
  eq([r1.ok, r1.needMore, r1.healedSlots, r1.needMoreSlots, r1.treatedSlots],
    [true, false, [0, 1], [], [0, 1]], 'case 1 (both cured): ok=true, needMore=false, healed=[0,1]');
  ok(!Engine.dm20Pet(s1, 0).injured && !Engine.dm20Pet(s1, 1).injured, 'case 1: both pets no longer injured');

  // Case 2: both injured, 2 doses each (agumon / gabumon have healDoses = 2) -> both needMore
  const s2 = makeDualState();
  setSlot(s2, 0, { mon: 'agumon', injured: true }); setSlot(s2, 1, { mon: 'gabumon', injured: true });
  const r2 = Engine.dm20Heal(s2);
  eq([r2.ok, r2.needMore, r2.healedSlots, r2.needMoreSlots, r2.treatedSlots],
    [true, true, [], [0, 1], [0, 1]], 'case 2 (both needMore): ok=true, needMore=true, needMoreSlots=[0,1]');
  ok(Engine.dm20Pet(s2, 0).injured && Engine.dm20Pet(s2, 1).injured, 'case 2: both pets still injured after dose 1');

  // Case 3: mixed — slot 0 cures in 1 dose (zubamon), slot 1 needs 2 doses (agumon)
  const s3 = makeDualState();
  setSlot(s3, 0, { mon: 'zubamon', injured: true }); setSlot(s3, 1, { mon: 'agumon', injured: true });
  const r3 = Engine.dm20Heal(s3);
  eq([r3.ok, r3.needMore, r3.healedSlots, r3.needMoreSlots, r3.treatedSlots],
    [true, true, [0], [1], [0, 1]], 'case 3 (mixed 1 cured + 1 needMore): needMore=true (not masked by cured slot 0!)');
  ok(!Engine.dm20Pet(s3, 0).injured && Engine.dm20Pet(s3, 1).injured, 'case 3: slot 0 cured while slot 1 remains injured');
  // Second dose cures remaining slot 1 only
  const r3b = Engine.dm20Heal(s3);
  eq([r3b.ok, r3b.needMore, r3b.healedSlots, r3b.needMoreSlots, r3b.treatedSlots],
    [true, false, [1], [], [1]], 'case 3 dose 2: heals remaining slot 1 only');

  // Case 4a: only slot 1 injured -> cured
  const s4a = makeDualState();
  setSlot(s4a, 1, { injured: true });
  const r4a = Engine.dm20Heal(s4a);
  eq([r4a.ok, r4a.needMore, r4a.healedSlots, r4a.needMoreSlots, r4a.treatedSlots],
    [true, false, [1], [], [1]], 'case 4a (single injured cured): treated=[1], healed=[1]');

  // Case 4b: only slot 0 injured -> needMore
  const s4b = makeDualState();
  setSlot(s4b, 0, { mon: 'agumon', injured: true });
  const r4b = Engine.dm20Heal(s4b);
  eq([r4b.ok, r4b.needMore, r4b.healedSlots, r4b.needMoreSlots, r4b.treatedSlots],
    [true, true, [], [0], [0]], 'case 4b (single injured needMore): treated=[0], needMore=[0]');

  // Case 5: neither injured
  const s5 = makeDualState();
  const r5 = Engine.dm20Heal(s5);
  eq([r5.ok, r5.needMore, r5.treatedSlots], [false, false, []], 'case 5 (both healthy): ok=false');
}

// =========================================================================
// Sandbox for UI functions: playPose, doHeal, walkUpdate, drawDm20Dual
// =========================================================================
const uiBundle =
  grabVar('EMO97_BEAT_MS', '\n') +
  grabVar('EMO97_BEATS', '\n') +
  grabVar('EMO97_MS', '\n') +
  grabVar('SUN97_COL', '\n') +
  grabVar('LOSE_BEAT_COLOR', '\n') +
  grabVar('BEAT_SMALL_SQ', '];') +
  grabVar('BEAT_LARGE_SQ', '];') +
  grabVar('BEAT_SMALL_CROSS', '];') +
  grabVar('BEAT_LARGE_CROSS', '];') +
  ['playPose', 'poseBeatNow', 'isHealingMore', 'isRefusePose', 'poopCount', 'poopCols',
    'walkMaxX', 'dm20MonCol', 'walkUpdate', 'dm20PetFrame', 'isEggId', 'dm20EatPetIdx',
    'fillBitmap97', 'drawTrainLoseBeats97', 'drawDm20Dual', 'doHeal'].map(grabFn).join('\n') +
  '\nthis.api = { playPose, poseBeatNow, walkUpdate, drawDm20Dual, doHeal };';

function createUiSandbox(state) {
  const w = { now: 10000, tick: 0, log: [] };
  const ctx = {
    fillStyle: '',
    save() {}, restore() {}, beginPath() {}, clip() {},
    rect(x, y, ww, hh) { w.log.push({ k: 'clip', c: x / 10, w: ww / 10 }); },
    fillRect(x, y, ww, hh) { w.log.push({ k: 'fill', c: x / 10, r: y / 10, color: ctx.fillStyle }); }
  };
  const sb = {
    Math, JSON, ctx, DOT: 10, FW: 32, FH: 16, MON: 10, ITEM: 10,
    view: 'play', state,
    poseFx: { name: null, until: 0, extra: null, started: 0, soloMon: null, slotPoses: null },
    eatAnim: { on: false }, flushAnim: { on: false, n: 0, off: 0 },
    walk: { x: 8, dir: -1, pose: null },
    walkDual: [{ x: -2, dir: 1, pose: null }, { x: 18, dir: -1, pose: null }],
    window: { Engine },
    performance: { now: () => w.now },
    persist() {},
    animTick: () => w.tick,
    is1997Brick: () => false,
    dm20Jp: () => true,
    dm20DualOn: () => true,
    dm20Both: () => state.activeView === 'both' && Engine.dm20HasTwo(state),
    currentDevice: () => ({ family: 'dm20' }),
    isCalling: () => false,
    isEggStage: () => false,
    fx: (c) => c * 10, fy: (r) => r * 10,
    blitMon(id, x, y, s, fr, flip) { w.log.push({ k: 'mon', id, c: x / 10, r: y / 10, fr, flip: !!flip }); },
    blitItem(n, x, y) { w.log.push({ k: 'item', n, c: x / 10, r: y / 10 }); },
    blitGlyph97(n, c, r) { w.log.push({ k: 'glyph', n, c, r }); },
    eatFoodSprite: () => null,
    drawPoop() { w.log.push({ k: 'poop', n: state.poop || 0 }); },
    drawDm20Blanket(c, width) { w.log.push({ k: 'blanket', c, w: width }); },
    drawDm20ViewMark() {},
    drawDm20SleepZAt(c, lim) { w.log.push({ k: 'sleepZ', c, lim }); },
    drawDm20QuestionEgg() {}
  };
  vm.createContext(sb);
  vm.runInContext(uiBundle, sb);
  w.sb = sb;
  w.draw = () => { w.log = []; sb.api.drawDm20Dual(); return w.log; };
  return w;
}

// =========================================================================
// 2. Dual-pet healing animations & duration (all 4 cases)
// =========================================================================
console.log('2) doHeal + drawDm20Dual per-slot animations & 4000 ms duration');
{
  // Case 1: Both cured -> happy (4000 ms), slotPoses=['happy','happy'], poop hidden even at 4 poops
  // v320 phase: even beats (0,2,4,6) = idle0 (no sun), odd beats (1,3,5,7) = happy + sun97
  const s1 = makeDualState();
  s1.poop = 4; setSlot(s1, 0, { injured: true }); setSlot(s1, 1, { injured: true });
  const w1 = createUiSandbox(s1);
  w1.sb.api.doHeal();
  eq([w1.sb.poseFx.name, w1.sb.poseFx.until - w1.sb.poseFx.started, w1.sb.poseFx.slotPoses],
    ['happy', 4000, ['happy', 'happy']], 'dual heal case 1: happy 4000ms for both slots');
  let log = w1.draw();
  eq(log.filter((e) => e.k === 'mon').map((m) => [m.c, m.fr, m.flip]),
    [[-4, 'idle0', true], [20, 'idle0', false]], 'case 1 beat 0: both start on idle0 facing center at -4 and 20');
  eq(log.filter((e) => e.k === 'glyph').length, 0, 'case 1 beat 0: sun97 off on even beat');
  eq(log.filter((e) => e.k === 'poop').length, 0, 'case 1: 4 poops hidden during dual happy');
  w1.now += 500;
  log = w1.draw();
  eq(log.filter((e) => e.k === 'mon').map((m) => [m.c, m.fr, m.flip]),
    [[-4, 'happy', true], [20, 'happy', false]], 'case 1 beat 1: both happy facing center at -4 and 20');
  eq(log.filter((e) => e.k === 'glyph'), [{ k: 'glyph', n: 'sun97', c: 12, r: 0 }], 'case 1 beat 1: sun97 centered at col 12');

  // Case 2: Both needMore -> heal_more (4000 ms), squares on even beats 0,2,4,6, crosses on odd beats 1,3,5,7
  const s2 = makeDualState();
  s2.poop = 4; setSlot(s2, 0, { mon: 'agumon', injured: true }); setSlot(s2, 1, { mon: 'gabumon', injured: true });
  const w2 = createUiSandbox(s2);
  w2.sb.api.doHeal();
  eq([w2.sb.poseFx.name, w2.sb.poseFx.until - w2.sb.poseFx.started, w2.sb.poseFx.slotPoses],
    ['heal_more', 4000, ['heal_more', 'heal_more']], 'dual heal case 2: heal_more 4000ms for both slots');
  for (let b = 0; b < 8; b++) {
    w2.now = 10000 + b * 500 + 10;
    const bl = w2.draw();
    const fills = bl.filter((e) => e.k === 'fill');
    eq(fills.length, (b % 2 === 1) ? 22 : 5, 'case 2 beat ' + b + ': full 8-beat squares(5)/crosses(22)');
    ok(fills.every((f) => f.c >= 12 && f.c <= 19), 'case 2 beat ' + b + ': marks strictly inside center gap 12..19');
    eq(bl.filter((e) => e.k === 'glyph').length, 0, 'case 2 beat ' + b + ': skulls hidden during heal_more');
    eq(bl.filter((e) => e.k === 'poop').length, 0, 'case 2 beat ' + b + ': poop hidden during heal_more');
  }

  // Case 3: Mixed (slot 0 cured, slot 1 needMore) -> on odd beat 1: p0 happy, p1 angry, center crosses
  const s3 = makeDualState();
  setSlot(s3, 0, { mon: 'zubamon', injured: true }); setSlot(s3, 1, { mon: 'agumon', injured: true });
  const w3 = createUiSandbox(s3);
  w3.sb.api.doHeal();
  eq([w3.sb.poseFx.name, w3.sb.poseFx.slotPoses], ['heal_more', ['happy', 'heal_more']], 'dual heal case 3: mixed slotPoses');
  w3.now += 500;
  log = w3.draw();
  eq(log.filter((e) => e.k === 'mon').map((m) => [m.fr, m.flip]),
    [['happy', true], ['angry', false]], 'case 3 beat 1: cured p0 is happy (facing right), needMore p1 is angry');
  eq(log.filter((e) => e.k === 'fill').length, 22, 'case 3 beat 1: crosses drawn in center to indicate more doses needed');
  // After heal_more ends, only p1 has a steady skull
  w3.now += 3600;
  log = w3.draw();
  eq(log.filter((e) => e.k === 'glyph'), [{ k: 'glyph', n: 'skull97', c: 24, r: 0 }], 'case 3 after pose: only still-injured p1 keeps skull');

  // Case 4: Only slot 1 injured -> slot 0 stays calm idle (not forced to happy/angry)
  const s4 = makeDualState();
  setSlot(s4, 1, { injured: true });
  const w4 = createUiSandbox(s4);
  w4.sb.api.doHeal();
  eq([w4.sb.poseFx.name, w4.sb.poseFx.slotPoses], ['happy', [null, 'happy']], 'dual heal case 4: only slot 1 celebrates');
  w4.now += 500;
  log = w4.draw();
  eq(log.filter((e) => e.k === 'mon').map((m) => [m.fr, m.flip]),
    [['idle0', false], ['happy', false]], 'case 4 beat 1: untreated healthy p0 stays calm idle0 while p1 plays happy');
}

// =========================================================================
// 3. Steady horned skulls, walking pause, and zero-overlap across 0..4 poops
// =========================================================================
console.log('3) Steady skulls, injury walk-pause, and zero-overlap across 0/1/2/3/4 poops');
{
  // Walking pauses for BOTH pets whenever either pet is injured
  const sw = makeDualState();
  setSlot(sw, 1, { injured: true });
  const ww = createUiSandbox(sw);
  ww.sb.walkDual[0].x = -3; ww.sb.walkDual[1].x = 20;
  ww.sb.api.walkUpdate();
  eq([ww.sb.walkDual[0].x, ww.sb.walkDual[1].x], [-3, 20], 'injury walk-pause: both pets stop walking when p1 is injured');

  const cases = [
    // [poop, p0Inj, p1Inj, expX0, expX1, expSkulls]
    [0, true,  true,  -4,  20, [[12, 0], [12, 8]]],
    [0, true,  false, -8,  16, [[8, 0]]],
    [0, false, true,  -8,   8, [[24, 0]]],
    [1, false, true,  -8,   8, [[24, 0]]],          // TuYox9LDx_4: 1 poop at (24,8), skull at (24,0)
    [1, true,  false,  0, -16, [[16, 0]]],
    [1, true,  true, -16,   0, [[16, 0], [16, 8]]],
    [2, false, true, -16,   0, [[16, 0]]],
    [2, true,  true, -16,   0, [[16, 0], [16, 8]]],
    [3, true,  false, -8, -24, [[8, 0]]],
    [3, false, true, -24,  -8, [[8, 0]]],
    [4, true,  true, -24,  -8, [[8, 0], [8, 8]]]
  ];
  for (const [poop, i0, i1, ex0, ex1, skExp] of cases) {
    const s = makeDualState();
    s.poop = poop; setSlot(s, 0, { injured: i0 }); setSlot(s, 1, { injured: i1 });
    const w = createUiSandbox(s);
    for (const tick of [0, 1]) {
      w.tick = tick;
      const log = w.draw();
      const mons = log.filter((e) => e.k === 'mon');
      const sks = log.filter((e) => e.k === 'glyph' && e.n === 'skull97').map((g) => [g.c, g.r]);
      eq([mons[0].c, mons[1].c], [ex0, ex1], `poop=${poop} inj=[${i0},${i1}] tick=${tick}: pet positions`);
      eq(sks, skExp, `poop=${poop} inj=[${i0},${i1}] tick=${tick}: steady horned skull(s)`);
      // Check zero overlap between skulls and visible pets, and between skulls and poop cells
      const pCols = Math.ceil(poop / 2);
      const leftPile = 32 - pCols * 8;
      const poopCells = [];
      for (let pi = 0; pi < poop; pi++) poopCells.push([32 - 8 - Math.floor(pi / 2) * 8, (pi % 2 === 0) ? 8 : 0]);
      for (const [sc, sr] of sks) {
        for (const [pc, pr] of poopCells) {
          ok(!(sc < pc + 8 && sc + 8 > pc && sr < pr + 8 && sr + 8 > pr),
            `poop=${poop} inj=[${i0},${i1}]: skull(${sc},${sr}) does not overlap poop(${pc},${pr})`);
        }
        for (const m of mons) {
          const visL = Math.max(0, m.c);
          const visR = Math.min(leftPile, m.c + 16);
          if (visR > visL) {
            ok(!(sc < visR && sc + 8 > visL),
              `poop=${poop} inj=[${i0},${i1}]: skull(${sc},${sr}) does not overlap pet[${visL}..${visR})`);
          }
        }
      }
    }
  }
}

// =========================================================================
// 4. Dual alive + 3-4 poops + emotions (happy, angry, refuse)
// =========================================================================
console.log('4) Dual alive + 3-4 poops + happy / angry / refuse (poop hidden, zero overlap)');
{
  // happy (heal) with 4 poops (check beat 1 = happy + sun97)
  const sh = makeDualState(); sh.poop = 4;
  const wh = createUiSandbox(sh);
  wh.sb.api.playPose('happy', 4000, 'heal');
  wh.now += 500;
  let log = wh.draw();
  eq(log.filter((e) => e.k === 'poop').length, 0, '4 poops + happy: poop hidden');
  eq(log.filter((e) => e.k === 'clip')[0].w, 32, '4 poops + happy: full 32-col clip');
  eq(log.filter((e) => e.k === 'mon').map((m) => [m.c, m.fr]), [[-4, 'happy'], [20, 'happy']], '4 poops + happy: p0=-4, p1=20');
  eq(log.filter((e) => e.k === 'glyph'), [{ k: 'glyph', n: 'sun97', c: 12, r: 0 }], '4 poops + happy: sun97 at col 12');

  // angry (train) with 4 poops (check beat 1 = angry + crosses)
  const sa = makeDualState(); sa.poop = 4;
  const wa = createUiSandbox(sa);
  wa.sb.api.playPose('angry', 4000, 'train');
  wa.now += 500;
  log = wa.draw();
  eq(log.filter((e) => e.k === 'poop').length, 0, '4 poops + angry: poop hidden');
  eq(log.filter((e) => e.k === 'clip')[0].w, 32, '4 poops + angry: full 32-col clip');
  eq(log.filter((e) => e.k === 'mon').map((m) => [m.c, m.fr]), [[-4, 'angry'], [20, 'angry']], '4 poops + angry: p0=-4, p1=20');
  ok(log.filter((e) => e.k === 'fill').every((f) => f.c >= 12 && f.c <= 19), '4 poops + angry: crosses strictly in 12..19');

  // refuse with 4 poops (and 1 sleeping pet)
  const sr = makeDualState(); sr.poop = 4; setSlot(sr, 0, { sleeping: true });
  const wr = createUiSandbox(sr);
  wr.sb.api.playPose('refuse', 1200);
  wr.tick = 1;
  log = wr.draw();
  eq(log.filter((e) => e.k === 'poop').length, 0, '4 poops + refuse: poop hidden');
  eq(log.filter((e) => e.k === 'clip')[0].w, 32, '4 poops + refuse: full 32-col clip (no off-screen push)');
  eq(log.filter((e) => e.k === 'mon').map((m) => [m.c, m.fr, m.flip]),
    [[0, 'sleep1', false], [16, 'refuse', true]], '4 poops + refuse: p0 at 0 (sleeping, no flip), p1 at 16 (refuse shaking)');
}

console.log('\nDM20 dual sick/heal/emotion test: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
