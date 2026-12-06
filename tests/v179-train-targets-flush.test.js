#!/usr/bin/env node
/**
 * v179: Ver.2-5 training targets / positions from the Digital Monster COLOR
 * photos, full-glass BATTLE banner, COLOR poop + blink, 1997 flush sweep
 * (frozen screen, objects ride in front of the wave, empty flush allowed).
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
global.EvolutionData = require('../js/evolution-data.js');
global.Evolution = require('../js/evolution.js');
const Engine = require('../js/engine.js');
const ui = fs.readFileSync(path.join(__dirname, '../js/ui.js'), 'utf8');

let passed = 0, failed = 0;
function ok(c, m) { if (c) passed++; else { failed++; console.log('  FAIL  ' + m); } }
function eq(a, b, m) { ok(JSON.stringify(a) === JSON.stringify(b), m + ' (got ' + JSON.stringify(a) + ', expected ' + JSON.stringify(b) + ')'); }
function fnSrc(name) {
  const m = ui.match(new RegExp('  function ' + name + '\\([^)]*\\) \\{[\\s\\S]*?\\n  \\}'));
  if (!m) throw new Error('missing ' + name);
  return m[0];
}
function varSrc(name, end) { const a = ui.indexOf('  var ' + name); if (a < 0) throw new Error('missing var ' + name); return ui.slice(a, ui.indexOf(end, a) + end.length); }

const layoutPrelude = varSrc('EMO97_BEAT_MS', '\n') + varSrc('EMO97_BEATS', '\n') + varSrc('EMO97_MS', '\n') + varSrc('TRAIN_SHOT_SPEED', '\n') +
  varSrc('V25_MODES', '\n') + varSrc('V25 =', '};\n') + varSrc('V25_LAYOUT', '};\n') +
  ['clamp01', 'lerp', 'shotDot97', 'v25Layout', 'ver25TrainScene', 'ver25PhaseMs'].map(fnSrc).join('\n');

console.log('1) Ver.2-5: Digimon at col 24, shot from col 16 to the target right edge (col 8)');
{
  const sb = { Math }; vm.createContext(sb);
  vm.runInContext(layoutPrelude + '\nthis.L = v25Layout; this.scene = ver25TrainScene; this.pms = ver25PhaseMs; this.V25 = V25; this.LAY = V25_LAYOUT; this.SPEED = TRAIN_SHOT_SPEED;', sb);
  const MODE = { 2: 'meter', 3: 'mash', 4: 'number', 5: 'meter_slow' };
  for (const v of [2, 3, 4, 5]) {
    const mode = MODE[v];
    const L = sb.L(mode);
    // v182: the Ver.2 sandbag is 7 wide (cols 0-6), so its shot stops on col 7.
    const edge = 8; // v183: the hung Ver.2 bag is 8 wide again
    eq([L.mon, L.target, L.from, L.to], [24, 0, 16, edge], 'Ver.' + v + ': layout from the COLOR photo (mon 24, target 0-' + (edge - 1) + ', shot 16 → ' + edge + ')');
    eq(L.shotMs, Math.round((16 - edge) / sb.SPEED), 'Ver.' + v + ': flight time = distance / TRAIN_SHOT_SPEED');
    eq(sb.pms('shot', mode), sb.V25.shotHold + L.shotMs, 'Ver.' + v + ': the shot phase lasts hold + flight');
    const pre = sb.scene(mode, 'shot', 100, 10, true);
    eq(pre.filter((e) => e.kind === 'mon').map((e) => [e.x, e.frame]), [[24, 'idle0']], 'Ver.' + v + ': pre-shot the Digimon stands at col 24');
    ok(!pre.some((e) => e.kind === 'shot'), 'Ver.' + v + ': no shot before the 0.5 s hold');
    const start = sb.scene(mode, 'shot', sb.V25.shotHold, 10, true).find((e) => e.kind === 'shot');
    const end = sb.scene(mode, 'shot', sb.V25.shotHold + L.shotMs, 10, true).find((e) => e.kind === 'shot');
    eq([start.col, end.col], [16, edge], 'Ver.' + v + ': shot starts in front of the Digimon and lands on the target right edge');
    const mid = sb.scene(mode, 'shot', sb.V25.shotHold + L.shotMs / 2, 10, true).find((e) => e.kind === 'shot');
    eq(mid.col, edge === 8 ? 12 : 11, 'Ver.' + v + ': mid-flight halfway (12, or 11 for the 9-dot Ver.2 flight)');
    eq(sb.scene(mode, 'broken', 0).filter((e) => e.kind === 'mon').map((e) => e.x), [24], 'Ver.' + v + ': broken scene keeps the Digimon at col 24');
    eq(sb.scene(mode, 'miss', 0).filter((e) => e.kind === 'mon').map((e) => [e.x, e.frame]), [[24, 'idle0']], 'Ver.' + v + ': miss scene keeps the Digimon at col 24, standing');
    ok(sb.scene(mode, 'burst', 0).some((e) => e.kind === 'burst'), 'Ver.' + v + ': burst unchanged (full glass)');
  }
  // Moving the Digimon moves the shot and its time with it.
  sb.LAY[3].mon = 20;
  const L3 = sb.L('mash');
  eq([L3.from, L3.to, L3.shotMs], [12, 8, Math.round(4 / sb.SPEED)], 'a Digimon moved to col 20 starts its shot at 12 and flies 4 dots (333 ms)');
  eq(sb.scene('mash', 'shot', sb.V25.shotHold + L3.shotMs, 10, true).find((e) => e.kind === 'shot').col, 8, '... and still lands exactly on the target right edge');
  ok(/ver25PhaseMs\(train\.phase, train\.mode\)/.test(ui), 'the tick uses the per-version flight time');
}

console.log('2) Ver.2-5 targets: 8x16 COLOR glyphs, user PNG override still first');
{
  const block = ui.slice(ui.indexOf('  var GLYPHS97 = {'), ui.indexOf('  function registerGlyphs97()'));
  const G = new Function('return ' + block.replace(/^\s*var GLYPHS97 = /, '').replace(/;\s*$/, ''))();
  const want = {
    train_v2: ['#d8283aff', '#f88ca0ff'], train_v3: ['#bba65aff', '#4a3a12ff'],
    train_v4: ['#e8e4a2ff', '#b4b07aff'], train_v5: ['#3ea834ff', '#b49c46ff']
  };
  for (const id of Object.keys(want)) {
    for (const nm of [id, id + '_broken']) {
      const g = G[nm];
      ok(g && g.w === 8 && g.h === 16 && g.frames.idle0.length === 16 && g.frames.idle0.every((r) => r.length === 8), nm + ' is 8x16');
      ok(g.frames.idle0.every((r) => [...r].every((ch) => +ch < g.pal.length)), nm + ' uses only its palette');
      // v180: Ver.2/4/5 broken frames were redrawn from the broken photos
      // (tests/v180-broken-targets.test.js); the Ver.5 stump has its own palette.
      // v182: Ver.2/4/5 targets and broken frames redrawn again (photos B-H).
      const v180 = nm !== id && id !== 'train_v3';
      // v183: Ver.2 hung bag (v183), Ver.4 rock kept (v182), Ver.5 tree back to v179 / v180.
      const SRC = { train_v2: /^v183-/, train_v2_broken: /^v183-/, train_v3: /^v179-/, train_v3_broken: /^v179-/, train_v4: /^v182-/, train_v4_broken: /^v182-/, train_v5: /^v179-/, train_v5_broken: /^v180-/ };
      if (!(v180 && id === 'train_v5')) ok(want[id].every((c) => g.pal.indexOf(c) > 0), nm + ' carries the photo colours ' + want[id].join(' '));
      ok(SRC[nm].test(g.src), nm + ' source ' + SRC[nm]);
    }
    const rows = G[id].frames.idle0;
    // v182: the Ver.2 sandbag is 7 wide; its shot stops on col 7 instead.
    const last = 7;
    ok(rows.some((r) => r.charAt(last) !== '0') && rows.every((r) => r.slice(last + 1).replace(/0/g, '') === ''), id + ': right edge on col ' + last + ', so the shot (col ' + (last + 1) + ') lands on it');
  }
  ok(G.train_v2.frames.idle0[0] === '00001000', 'Ver.2 sandbag has its knob on top, on row 0 (v183: hung)');
  ok(G.train_v3.frames.idle0.filter((r) => r === '11111111').length === 6, 'Ver.3 wall: five brick courses between dark mortar lines');
  ok(/^1+$/.test(G.train_v4.frames.idle0[15].replace(/5/g, '1')) && G.train_v4.frames.idle0[1].charAt(0) !== '0' && G.train_v4.frames.idle0[1].charAt(7) === '0', 'Ver.4 rock: flat left side, rounded top right');
  ok(G.train_v5.frames.idle0.slice(0, 11).every((r) => /^[0123]+$/.test(r)) && G.train_v5.frames.idle0.slice(12).every((r) => /^[0456]+$/.test(r)), 'Ver.5 tree: green crown on top, olive trunk below');
  const d = fnSrc('drawV25Target');
  ok(d.indexOf('v25TargetCanvas(ver, frame)') < d.indexOf('glyph97(gName)'), 'a user train_v<N> PNG is still drawn before the built-in glyph');
  ok(/US\.getExact\('dm1997', id, frame\)/.test(fnSrc('v25TargetCanvas')), 'user-sprites lookup path unchanged');
}

console.log('3) BATTLE banner fills the whole 32x16 glass (COLOR photo)');
{
  const rows = JSON.parse('[' + ui.match(/var BATTLE_BANNER_97 = \[([\s\S]*?)\];/)[1].replace(/'/g, '"') + ']');
  eq([rows.length, rows.every((r) => r.length === 32)], [16, true], 'banner is 32x16 dots');
  ok(rows[3] === '#'.repeat(32) && rows[12] === '#'.repeat(32), 'solid bands across the full width');
  ok(rows.every((r) => r.charAt(0) === '#'), 'edge to edge: column 0 lit on every row');
  // Rows transcribed from the photo (rows 0-5 and 12-15 are clear of glare).
  eq(rows.slice(0, 6), ['##....##.....#...#.....#....#..#', '###..####...###.###...###..##.##', '##########.#########.####.######', '################################', '##...###..##...#...##.####....##', '##....#....#...#...##.####....##'], 'top rows match the photo');
  ok(/if \(ph === 'banner'\) \{ drawDots\(BATTLE_BANNER_97, 0, 0\); return; \}/.test(ui), 'battle banner phase draws it at (0, 0)');
}

console.log('4) Poop: COLOR pile, two blink frames, no mirroring');
{
  const block = ui.slice(ui.indexOf('  var GLYPHS97 = {'), ui.indexOf('  function registerGlyphs97()'));
  const G = new Function('return ' + block.replace(/^\s*var GLYPHS97 = /, '').replace(/;\s*$/, ''))();
  const a = G.poop97.frames.idle0, b = G.poop97b.frames.idle0;
  ok(a.length === 8 && b.length === 8 && a.every((r) => r.length === 8), 'poop97 / poop97b are 8x8');
  const pile = (rows) => rows.map((r) => r.replace(/[13]/g, 'P').replace(/4/g, '0'));
  eq(pile(a).slice(3), pile(b).slice(3), 'the pile shape is the same in both frames (no blink mirror)');
  ok(a.join('') !== b.join(''), 'frame A and B differ (stink dots / highlights move)');
  ok(a.slice(0, 3).join('').indexOf('4') >= 0 && b.slice(0, 3).join('').indexOf('4') >= 0, 'stink dots in both frames');
  ok(a.join('').indexOf('3') >= 0 && b.join('').indexOf('3') >= 0, 'white highlights in both frames');
  const dp = fnSrc('drawPoop');
  ok(/var flip = !v97 && !flushAnim\.on/.test(dp), '1997 piles never flip');
  ok(/var phase97 = v1f \? \(flushAnim\.poopPhase \|\| 0\) : \(animTick\(\) % 2\)/.test(dp), '1997 blink = frame A / B on the 2 Hz tick, frozen during a flush');
}

console.log('5) Flush (1997, v181): frozen; once the wave touches the first object the whole picture slides with it');
{
  const draws = [];
  const sb = {
    Math, FW: 32, FH: 16, ITEM: 4, state: { poop: 0 }, flushAnim: { on: true, n: 4, off: 0, poopPhase: 1 },
    is1997Brick: () => true, animTick: () => 0, glyph97() {}, fx: (d) => d, fy: (d) => d, isFinite,
    blitItem(name, x, y) { draws.push([name, x, y]); },
    poopCount() { return this.flushAnim.n; }
  };
  vm.createContext(sb);
  vm.runInContext(fnSrc('flush97WaveCol') + fnSrc('flush97TriggerCol') + fnSrc('flush97Shift') + fnSrc('drawPoop') + '\nthis.draw = drawPoop; this.poopCount = function(){ return flushAnim.on ? flushAnim.n : state.poop; };', sb);
  vm.runInContext('poopCount = this.poopCount;', sb);
  const at = (off, trig) => { draws.length = 0; sb.flushAnim.off = off; if (trig === undefined) delete sb.flushAnim.trig; else sb.flushAnim.trig = trig; sb.draw(); return draws.map((d) => d[1]); };
  eq(at(0), [24, 24, 16, 16], 'wave at the right edge: piles where they were');
  eq(at(4), [20, 20, 12, 12], 'the right pile is touched at once: every column slides 4 together (spacing kept, no squeeze)');
  eq(at(12), [12, 12, 4, 4], '... 12 steps: still 8 dots apart');
  eq(at(40), [], 'wave gone: every pile left the glass');
  ok(draws.length === 0 || draws.every((d) => d[0] === 'poop97b'), 'frozen on the blink frame the flush started with');
  // trigger = rightmost object (pile at the edge, or the Digimon visible right edge)
  sb.flushAnim = { on: true, n: 0, off: 0 };
  eq(vm.runInContext('flush97TriggerCol(4, 14)', sb), 18, 'no poop: the trigger is the Digimon right edge');
  sb.flushAnim = { on: true, n: 2, off: 0 };
  eq(vm.runInContext('flush97TriggerCol(4, 14)', sb), 32, 'with poop: the right-edge pile is reached first');
  sb.flushAnim = { on: true, n: 0, off: 10, trig: 18 };
  eq(vm.runInContext('flush97Shift()', sb), 0, 'nothing moves before the wave front touches it (wave col 22)');
  sb.flushAnim.off = 20;
  eq(vm.runInContext('flush97Shift()', sb), 6, 'then the picture slides 1 dot per wave step (wave col 12 → shift 6)');
  const dpl = fnSrc('drawPlay');
  ok(!/Math\.min\(col0, flush97WaveCol\(\) - monW\)/.test(dpl) && !/Math\.min\(x, wave97 - pw\)/.test(fnSrc('drawPoop')), 'v179 squeeze clamps are gone');
  ok(/var colW = col0 - flush97Shift\(\);/.test(dpl) && /if \(!monGone\) drawMonAt/.test(dpl), 'the Digimon moves with the same shift and is gone past the left edge');
  ok(/if \(flushAnim\.fr\) fr = flushAnim\.fr;/.test(dpl), 'the Digimon frame is frozen during the flush');
  ok(/function drawFlushSweep97\(\)/.test(ui) && /blitGlyph97\('wave97', wx, 0\)/.test(ui), 'Eric\'s wave97 water graphic is still the one drawn');
}

console.log('6) Empty flush allowed on 1997, no stats, no cheer; others still refuse');
{
  const doFlushSrc = fnSrc('doFlush');
  const a = ui.indexOf('    if (flushAnim.on) {\n      var v1fl');
  const tickSrc = ui.slice(a, ui.indexOf("    if (state && (view === 'play' || view === 'train'", a));
  function run(poop, family, sleeping) {
    const w = { poses: [], flushed: 0, persisted: 0 };
    const st = Object.assign(Engine.defaultState(1), { mon: 'agumon', poop, sleeping: !!sleeping, lights: true, careMistakes: 2, hunger: 3, strength: 2, weight: 20 });
    const before = JSON.stringify(st);
    const sb = {
      state: st, flushAnim: { on: false }, flushLastAt: 0, now: 0,
      FLUSH97_MS: 30, FLUSH97_STEPS: 40, FLUSH_MS: 60, FLUSH97_HAPPY_MS: 4000,
      window: { Engine: { flush(s) { w.flushed++; return Engine.flush(s); } } }, persist() { w.persisted++; },
      playPose(n, ms, extra) { w.poses.push([n, ms, extra]); },
      is1997Brick: () => family !== 'dm20', monFrame: () => 'idle1', animTick: () => 3
    };
    vm.createContext(sb);
    vm.runInContext(doFlushSrc + '\nthis.doFlush = doFlush;', sb);
    sb.doFlush();
    w.started = !!sb.flushAnim.on; w.anim = JSON.parse(JSON.stringify(sb.flushAnim));
    for (let i = 0; i < 80 && sb.flushAnim.on; i++) { sb.now += 30; vm.runInContext('now = ' + sb.now + ';', sb); vm.runInContext(tickSrc, sb); }
    w.same = JSON.stringify(st) === before; w.poop = st.poop; w.on = sb.flushAnim.on;
    return w;
  }
  let r = run(0, 'dm1997');
  ok(r.started && r.anim.empty === true, '1997 empty flush starts the sweep');
  eq([r.flushed, r.persisted, r.same], [0, 0, true], 'empty flush: Engine.flush not called, nothing saved, no stat / care count changes');
  eq([r.on, r.poses.length], [false, 0], 'empty flush ends with no cheer (nothing was cleaned)');
  eq([r.anim.fr, r.anim.poopPhase], ['idle1', 1], 'the frame shown at the start is frozen for the sweep');
  r = run(2, 'dm1997');
  eq([r.flushed, r.poop, r.poses], [1, 0, [['happy', 4000, 'flush']]], 'flush with poop: cleaned, one 4-time cheer (v176, back in v180)');
  r = run(2, 'dm1997', true);
  eq([r.poop, r.poses.length], [0, 0], 'asleep: cleaned, no cheer (v176)');
  r = run(0, 'dm20');
  eq([r.started, r.poses[0] && r.poses[0][0]], [false, 'refuse'], 'non-1997 lines keep refusing an empty flush');
}

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
