#!/usr/bin/env node
/**
 * v182 (Eric t234u):
 *  1) the 1997 clock keeps 0 for the 12 o'clock hour (Ver.1 / Ver.2 manual
 *     mock-ups show "0:00" with AM); other devices show 12;
 *  2) an injured 1997 Digimon refusing food shakes its head in place and the
 *     skull is hidden until the refuse pose ends;
 *  3) every 1997 Baby I / Baby II (NHOKO 技ドット: all w/awa.gif) fires the
 *     colour-device bubble, found from stage data, not a species list;
 *  4) Ver.2 / Ver.4 / Ver.5 targets + broken frames and the Ver.1 result mark
 *     redrawn from the COLOR photos.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = path.join(__dirname, '..');
const ui = fs.readFileSync(path.join(root, 'js/ui.js'), 'utf8');
let passed = 0, failed = 0;
function ok(c, m) { if (c) passed++; else { failed++; console.log('  FAIL  ' + m); } }
function eq(a, b, m) { ok(JSON.stringify(a) === JSON.stringify(b), m + ' (got ' + JSON.stringify(a) + ', expected ' + JSON.stringify(b) + ')'); }
const fnSrc = (n) => { const m = ui.match(new RegExp('  function ' + n + '\\([^)]*\\) \\{[\\s\\S]*?\\n  \\}')); if (!m) throw new Error('missing ' + n); return m[0]; };
const block = ui.slice(ui.indexOf('  var GLYPHS97 = {'), ui.indexOf('  function registerGlyphs97()'));
const G = new Function('return ' + block.replace(/^\s*var GLYPHS97 = /, '').replace(/;\s*$/, ''))();
const ink = (g) => { const r = [], c = new Set(); g.frames.idle0.forEach((row, y) => { if (/[^0]/.test(row)) r.push(y); [...row].forEach((ch, x) => { if (ch !== '0') c.add(x); }); }); return { rows: r, cols: [...c].sort((a, b) => a - b) }; };

console.log('1) clock: 0 for the 12 o\'clock hour on the 1997 bricks');
{
  ok(/var h = h24 % 12;\s*var jpHour = is1997Brick\(\);\s*if \(h === 0 && !jpHour\) h = 12;/.test(ui), '1997 shows 0 at noon / midnight, other devices 12');
  const hour = (h24, jp) => { let h = h24 % 12; if (h === 0 && !jp) h = 12; return h; };
  eq([hour(0, true), hour(12, true), hour(13, true)], [0, 0, 1], '1997: 0:00 AM, 0:00 PM, 1:00 PM');
  eq([hour(0, false), hour(12, false)], [12, 12], 'DM20: 12:00 AM / PM');
}

console.log('2) injured refusal: head-shake in place, skull hidden, back afterwards');
{
  const sb = { performance: { now: () => sb.t }, t: 0, poseFx: {} };
  vm.createContext(sb);
  vm.runInContext('var poseFx = {};' + fnSrc('playPose') + fnSrc('isRefusePose') + 'this.play = playPose; this.isR = isRefusePose;', sb);
  sb.t = 1000; sb.play('refuse', 1100);
  ok(sb.isR(), 'refusing right after the press');
  sb.t = 2050; ok(sb.isR(), 'still refusing near the end');
  sb.t = 2101; ok(!sb.isR(), 'refuse over after 1100 ms, so the skull returns');
  ok(/if \(v1 && state\.injured && !isHealingMore\(\) && !isRefusePose\(\) && !battleHoldAlerts\(\)[^\n]*\n\s*blitGlyph97\('skull97', SKULL97_COL, SKULL97_ROW\);/.test(ui), 'drawPlay skips the 1997 skull during the refuse pose');
  ok(/\} else if \(poseFx\.name === 'refuse'\) \{\s*flip = \(animTick\(\) % 2\) === 1;[\s\S]{0,200}mx = v1 \? fx\(Math\.min\(walk\.x, walkMaxX\(\)\)\)/.test(ui), 'refuse shakes left-right (flip at 2 Hz) where it stands');
  const feed = fnSrc('doFeed');
  ok(/if \(!r\.ok \|\| r\.refused\) \{[\s\S]*?playPose\('refuse', 1100\);/.test(feed), 'an injured refusal (ok:false, reason injured) plays the refuse pose');
}

console.log('3) every 1997 Baby I / II fires the bubble (stage data)');
{
  const sb = { window: {}, is1997: true };
  sb.globalThis = sb.window;
  vm.createContext(sb);
  vm.runInContext(fs.readFileSync(path.join(root, 'js/evolution-data.js'), 'utf8'), sb);
  vm.runInContext('var window = this.window; window.VpetAttack = null;', sb);
  sb.window.EvolutionData = sb.window.EvolutionData || sb.EvolutionData;
  const atk = { window: sb.window }; atk.globalThis = atk.window; atk.self = atk.window; vm.createContext(atk);
  vm.runInContext('var window = this.window;' + fs.readFileSync(path.join(root, 'js/attack-dots.js'), 'utf8'), atk);
  ok(sb.window.VpetAttack && sb.window.EvolutionData, 'attack-dots and evolution data load');
  vm.runInContext('function is1997Brick() { return this.is1997; }' + fnSrc('isBabyBubble97') + 'this.isB = isBabyBubble97;', sb);
  const babies = ['botamon', 'koromon', 'punimon', 'tsunomon', 'poyomon', 'tokomon', 'yuramon', 'tanemon', 'zurumon', 'pagumon'];
  for (const b of babies) ok(sb.isB(b), b + ' fires the bubble');
  for (const b of babies) ok(sb.window.VpetAttack.itemFor(b, 'dm1997') === 'atk_awa', b + ': attack-dots.js keeps the official awa cell');
  for (const m of ['agumon', 'gabumon', 'numemon', 'egg_v1']) ok(!sb.isB(m), m + ' keeps its own shot');
  sb.is1997 = false; ok(!sb.isB('koromon'), 'not on non-1997 devices');
  const ai = fnSrc('attackItem');
  ok(/if \(isBabyBubble97\(monId\)\)/.test(ai) && !/isKoromon97/.test(ui), 'attackItem uses the stage check; isKoromon97 is gone');
}

console.log('4) redraws still in place (bubble, sandbag, tree, result mark: see v183 test)');
{
  const v4 = G.train_v4;
  eq(ink(v4), { rows: [...Array(16).keys()], cols: [0, 1, 2, 3, 4, 5, 6, 7] }, 'rock: full height, cols 0-7');
  ok(v4.frames.idle0.every((r) => r[0] !== '0'), 'rock: flat left side');
  ok(v4.frames.idle0[0].replace(/0+$/, '').length < v4.frames.idle0[8].replace(/0+$/, '').length, 'rock: rounded top-right shoulder');
  ok(v4.pal.includes('#e8e4a2ff') && v4.pal.includes('#f6f4daff') && v4.pal.includes('#b4b07aff'), 'rock: butter yellow, cream highlight, khaki shade');
  eq(ink(G.train_v4_broken).rows, [13, 14, 15], 'broken rock: 3-row slab');
}
console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
