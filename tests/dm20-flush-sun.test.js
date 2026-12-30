#!/usr/bin/env node
/**
 * v324: Verifies DM20 flush celebration (sun97) and emotion icon audit:
 * 1) DM20 single flush with poop (awake, healthy): calls playPose('happy', 4000, 'flush')
 *    and draws sun97 at top-left (0, 0) on odd beats (1,3,5,7) with centered Digimon at x=8.
 * 2) DM20 single empty flush / asleep flush / injured flush: NO happy cheer, NO sun97.
 * 3) DM20 dual flush (activeView === 'both'):
 *    - both awake & healthy -> playPose('happy', 4000, 'flush'), centered sun97 at (12, 0) on odd beats.
 *    - both asleep or both injured -> NO cheer, NO sun97.
 *    - one asleep + one awake -> per-slot slotPoses so only the awake pet cheers with sun97.
 *    - empty flush -> refuses, NO cheer.
 * 4) DM20 COPY success uses 2000ms (4 full beats = 2 full sun flashes, no 100ms cut).
 * 5) finishBattleFx 'battle' pose only applies to non-1997 / non-DM20 devices.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const Engine = require(path.join(ROOT, 'js/engine.js'));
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

function extractFn(name) {
  const sig = '  function ' + name + '(';
  const a = uiSrc.indexOf(sig);
  if (a < 0) throw new Error('function not found: ' + name);
  const b = uiSrc.indexOf('\n  }\n', a);
  return uiSrc.slice(a, b + 4);
}

const doFlushSrc = extractFn('doFlush');
const tickStart = uiSrc.indexOf('    if (flushAnim.on) {\n      var v1fl');
const tickEnd = uiSrc.indexOf("    if (state && (view === 'play' || view === 'train'", tickStart);
const flushTickSrc = uiSrc.slice(tickStart, tickEnd);

function runDm20Flush({ poop, sleeping = false, injured = false, dual = false, p0 = null, p1 = null, forceEmptyAnim = false }) {
  const poses = [];
  let st;
  if (dual) {
    const s0 = Object.assign({ mon: 'agumon', sleeping: false, injured: false, dead: false }, p0 || {});
    const s1 = Object.assign({ mon: 'gabumon', sleeping: false, injured: false, dead: false }, p1 || {});
    st = {
      mon: s0.mon, poop, sleeping: s0.sleeping, injured: s0.injured, dead: false,
      activeView: 'both', slots: [s0, s1]
    };
  } else {
    st = { mon: 'agumon', poop, sleeping, injured, dead: false, activeView: 'left' };
  }
  const mockEngine = {
    flush(s) { s.poop = 0; return { ok: true }; },
    dm20Pet(s, idx) { return s.slots ? s.slots[idx] : s; }
  };
  const sb = {
    state: st,
    flushAnim: { on: false },
    flushLastAt: 0,
    now: 0,
    FLUSH97_MS: 30,
    FLUSH97_STEPS: 40,
    FLUSH_MS: 60,
    FLUSH97_HAPPY_MS: 4000,
    window: { Engine: mockEngine },
    persist() {},
    playPose(name, ms, extra, soloMon, slotPoses) {
      poses.push({ name, ms, extra: extra || null, soloMon: soloMon || null, slotPoses: slotPoses || null });
    },
    is1997Brick: () => false,
    dm20Jp: () => true,
    dm20Both: () => !!dual,
    monFrame: () => 'idle0',
    animTick: () => 0
  };
  vm.createContext(sb);
  vm.runInContext(doFlushSrc + '\nthis.doFlush = doFlush;', sb);
  if (forceEmptyAnim) {
    sb.flushAnim = { on: true, t: 0, n: 0, off: 0, asleep: !!sleeping, empty: true, fr: 'idle0', poopPhase: 0 };
  } else {
    sb.doFlush();
  }
  const started = !!sb.flushAnim.on;
  for (let i = 0; i < 60 && sb.flushAnim.on; i++) {
    sb.now += 60;
    vm.runInContext('now = ' + sb.now + ';', sb);
    vm.runInContext(flushTickSrc, sb);
  }
  return { started, ended: !sb.flushAnim.on, poop: st.poop, poses };
}

console.log('1) DM20 single flush lifecycle (poop / empty / asleep / injured)');
{
  const awake = runDm20Flush({ poop: 2 });
  ok(awake.started && awake.ended && awake.poop === 0, 'single awake flush cleans poop and completes');
  eq(awake.poses, [{ name: 'happy', ms: 4000, extra: 'flush', soloMon: null, slotPoses: null }],
    'single awake flush triggers 4000ms happy pose with extra="flush"');

  const empty = runDm20Flush({ poop: 0 });
  ok(!empty.started, 'single empty flush does not start flushAnim');
  eq(empty.poses.map((p) => p.name), ['refuse'], 'single empty flush plays refuse (no sun)');

  const forcedEmpty = runDm20Flush({ poop: 0, forceEmptyAnim: true });
  eq(forcedEmpty.poses, [], 'even if flushAnim.empty finishes, no cheer plays');

  const asleep = runDm20Flush({ poop: 2, sleeping: true });
  ok(asleep.started && asleep.ended && asleep.poop === 0, 'single asleep flush still cleans poop');
  eq(asleep.poses, [], 'single asleep flush skips happy + sun cheer');

  const injured = runDm20Flush({ poop: 4, injured: true });
  ok(injured.started && injured.ended && injured.poop === 0, 'single injured (4-poop) flush cleans poop');
  eq(injured.poses, [], 'single injured flush skips happy cheer so skull stays unobstructed');
}

console.log('2) DM20 dual flush lifecycle (both awake / both asleep / 1 asleep + 1 awake / both injured / empty)');
{
  const bothAwake = runDm20Flush({ poop: 3, dual: true });
  ok(bothAwake.started && bothAwake.ended && bothAwake.poop === 0, 'dual both-awake flush cleans poop');
  eq(bothAwake.poses, [{ name: 'happy', ms: 4000, extra: 'flush', soloMon: null, slotPoses: null }],
    'dual both-awake flush triggers 4000ms happy pose with extra="flush"');

  const bothAsleep = runDm20Flush({ poop: 2, dual: true, p0: { sleeping: true }, p1: { sleeping: true } });
  ok(bothAsleep.poop === 0, 'dual both-asleep flush cleans poop');
  eq(bothAsleep.poses, [], 'dual both-asleep flush skips cheer');

  const oneAsleep = runDm20Flush({ poop: 2, dual: true, p0: { sleeping: true }, p1: { sleeping: false } });
  eq(oneAsleep.poses, [{ name: 'happy', ms: 4000, extra: 'flush', soloMon: null, slotPoses: [null, 'happy'] }],
    'dual 1-asleep/1-awake flush cheers only for the awake healthy slot');

  const bothInjured = runDm20Flush({ poop: 4, dual: true, p0: { injured: true }, p1: { injured: true } });
  ok(bothInjured.poop === 0, 'dual both-injured flush cleans poop');
  eq(bothInjured.poses, [], 'dual both-injured flush skips cheer');

  const dualEmpty = runDm20Flush({ poop: 0, dual: true });
  ok(!dualEmpty.started && dualEmpty.poses[0].name === 'refuse', 'dual empty flush refuses');
}

console.log('3) DM20 single & dual flush sun97 rendering coordinates and 2 Hz odd-beat cadence');
{
  // 3a) Single DM20 drawPlay(): sun97 at top-left (0, 0) on odd beats (1, 3, 5, 7), off on even beats (0, 2, 4, 6)
  const monFrameSrc = uiSrc.slice(uiSrc.indexOf('  function monFrame() {'), uiSrc.indexOf('  function isCalling() {'));
  const drawPlaySrc = uiSrc.slice(uiSrc.indexOf('  function drawPlay() {'), uiSrc.indexOf('  function dm20DualOn() {'));
  const drawDualSrc = uiSrc.slice(uiSrc.indexOf('  function drawDm20Dual() {'), uiSrc.indexOf('  function flush97WaveCol() {'));

  function makeSingleEnv() {
    let nowVal = 10000;
    const log = [];
    const sb = {
      FW: 32, FH: 16, DOT: 4, MON: 1, ITEM: 1, SUN97_COL: 24, SKULL97_COL: 24, SKULL97_ROW: 0,
      EMO97_BEAT_MS: 500, EMO97_BEATS: 8,
      view: 'play', dyingMon: null,
      state: { mon: 'agumon', poop: 0, sleeping: false, injured: false, dead: false, lights: true },
      walk: { x: 8, dir: -1 },
      eatAnim: { on: false },
      flushAnim: { on: false, n: 0, off: 0 },
      poseFx: { name: 'happy', until: 14000, extra: 'flush', started: 10000 },
      performance: { now: () => nowVal },
      ctx: { save() {}, restore() {}, beginPath() {}, rect() {}, clip() {} },
      fx: (c) => c * 4, fy: (r) => r * 4,
      animTick: () => 0,
      poseBeatNow: () => Math.floor(Math.max(0, nowVal - 10000) / 500),
      is1997Brick: () => false,
      dm20Jp: () => true,
      currentDevice: () => ({ family: 'dm20' }),
      isEggStage: () => false,
      isCalling: () => false,
      isHealingMore: () => false,
      isRefusePose: () => false,
      battleHoldAlerts: () => false,
      brickThreeBite: () => true,
      idleFrame: () => 'idle0',
      poopCount: () => 0,
      poopCols: () => 0,
      walkMaxX: () => 16,
      dm20MonCol: (c) => c,
      lcdBg() {},
      is1997PlayDark: () => false,
      drawDarkSleepZ() {},
      drawGrave() {},
      dm20DualOn: () => false,
      drawDm20Dual: () => false,
      drawPoop() {},
      drawSleepZ() {},
      drawFlushSweep97() {},
      drawTrainLoseBeats97() {},
      eatFoodSprite: () => null,
      drawMonAt(mx, my, fr, flip) { log.push({ k: 'mon', c: mx / 4, r: my / 4, fr, flip: !!flip }); },
      blitMon(id, mx, my, _s, fr, flip) { log.push({ k: 'mon', id, c: mx / 4, r: my / 4, fr, flip: !!flip }); },
      blitGlyph97(name, c, r) { log.push({ k: 'glyph', name, c, r }); },
      blitItem(name, x, y) { log.push({ k: 'item', name, c: x / 4, r: y / 4 }); }
    };
    vm.createContext(sb);
    vm.runInContext(monFrameSrc + '\n' + drawPlaySrc + '\nthis.drawPlay = drawPlay;', sb);
    return {
      at(ms) { log.length = 0; nowVal = 10000 + ms; sb.drawPlay(); return log.slice(); }
    };
  }

  const singleEnv = makeSingleEnv();
  const singleSuns = [];
  const singleFrames = [];
  for (let b = 0; b < 8; b++) {
    const out = singleEnv.at(b * 500 + 250);
    const mon = out.find((e) => e.k === 'mon');
    const suns = out.filter((e) => e.k === 'glyph' && e.name === 'sun97');
    singleFrames.push(mon.fr);
    singleSuns.push(suns.length ? [suns[0].c, suns[0].r] : null);
    if (b === 1) eq([mon.c, mon.r], [8, 0], 'DM20 single flush beat 1: Digimon centered at (8, 0)');
  }
  eq(singleFrames, ['idle0', 'happy', 'idle0', 'happy', 'idle0', 'happy', 'idle0', 'happy'],
    'DM20 single flush alternates idle0 (even) / happy (odd) across 8 beats');
  eq(singleSuns, [null, [0, 0], null, [0, 0], null, [0, 0], null, [0, 0]],
    'DM20 single flush renders sun97 at top-left (0, 0) on odd beats (1, 3, 5, 7)');

  // 3b) Dual DM20 drawDm20Dual(): sun97 centered at (12, 0) on odd beats (1, 3, 5, 7)
  function makeDualEnv() {
    let nowVal = 10000;
    const log = [];
    const p0 = { mon: 'agumon', sleeping: false, injured: false, dead: false };
    const p1 = { mon: 'gabumon', sleeping: false, injured: false, dead: false };
    const sb = {
      FW: 32, FH: 16, DOT: 4, MON: 1, ITEM: 1, SUN97_COL: 24, EMO97_BEATS: 8,
      state: { activeView: 'both', poop: 0, slots: [p0, p1] },
      window: {
        Engine: {
          dm20SecondSlotFree: () => false,
          dm20HasTwo: () => true,
          dm20Pet: (_s, i) => (i === 0 ? p0 : p1),
          dm20BlanketMode: () => 'none'
        }
      },
      walkDual: [{ x: 0, dir: 1 }, { x: 16, dir: -1 }],
      eatAnim: { on: false },
      flushAnim: { on: false },
      poseFx: { name: 'happy', until: 14000, extra: 'flush', started: 10000 },
      performance: { now: () => nowVal },
      ctx: { save() {}, restore() {}, beginPath() {}, rect() {}, clip() {} },
      fx: (c) => c * 4, fy: (r) => r * 4,
      animTick: () => 0,
      poseBeatNow: () => Math.floor(Math.max(0, nowVal - 10000) / 500),
      isEggId: () => false,
      isHealingMore: () => false,
      isRefusePose: () => false,
      poopCount: () => 0,
      dm20MonCol: (c) => c,
      dm20PetFrame: () => 'idle0',
      dm20EatPetIdx: () => 0,
      drawDm20QuestionEgg() {},
      drawDm20ViewMark() {},
      drawDm20Blanket() {},
      drawPoop() {},
      drawTrainLoseBeats97() {},
      blitMon(id, mx, my, _s, fr, flip) { log.push({ k: 'mon', id, c: mx / 4, r: my / 4, fr, flip: !!flip }); },
      blitGlyph97(name, c, r) { log.push({ k: 'glyph', name, c, r }); },
      blitItem(name, x, y) { log.push({ k: 'item', name, c: x / 4, r: y / 4 }); }
    };
    vm.createContext(sb);
    vm.runInContext(drawDualSrc + '\nthis.drawDm20Dual = drawDm20Dual;', sb);
    return {
      at(ms) { log.length = 0; nowVal = 10000 + ms; sb.drawDm20Dual(); return log.slice(); }
    };
  }

  const dualEnv = makeDualEnv();
  const dualSuns = [];
  for (let b = 0; b < 8; b++) {
    const out = dualEnv.at(b * 500 + 250);
    const suns = out.filter((e) => e.k === 'glyph' && e.name === 'sun97');
    dualSuns.push(suns.length ? [suns[0].c, suns[0].r] : null);
    if (b === 1) {
      eq(out.filter((e) => e.k === 'mon').map((m) => [m.id, m.c, m.fr, m.flip]),
        [['agumon', -4, 'happy', true], ['gabumon', 20, 'happy', false]],
        'DM20 dual flush beat 1: both pets face center celebrating');
    }
  }
  eq(dualSuns, [null, [12, 0], null, [12, 0], null, [12, 0], null, [12, 0]],
    'DM20 dual flush renders sun97 centered at (12, 0) on odd beats (1, 3, 5, 7)');
}

console.log('4) DM20 COPY happy duration & finishBattleFx guard');
{
  const copyMatches = uiSrc.match(/playPose\('happy', 1600, 'heal'\)/g) || [];
  eq(copyMatches.length, 0, 'no truncated 1600ms DM20 COPY happy poses remain');
  const copy2000 = uiSrc.match(/playPose\('happy', 2000, 'heal'\)/g) || [];
  ok(copy2000.length >= 3, 'all 3 DM20 COPY success paths use full 4-beat 2000ms happy+sun');
  ok(/if \(!is1997Brick\(\) && famEnd !== 'dm20' && battleFx\.result !== 'draw'\)\s*\{\s*playPose\(battleFx\.result === 'win' \? 'happy' : 'angry', 2000, 'battle'\);/.test(uiSrc),
    "finishBattleFx 'battle' pose strictly excludes 1997 and DM20");
}

console.log('\nDM20 flush sun & emotion audit test: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
