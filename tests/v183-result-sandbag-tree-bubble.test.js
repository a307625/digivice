#!/usr/bin/env node
/**
 * v183 (Eric t235u): Ver.1 result icon = the Botamon sprite (always);
 * Ver.2 sandbag = the v181 bag hung to row 0 with its highlight mirrored into
 * a "7"; Ver.5 tree / broken tree back to v181; baby bubble 8 x 8 like the
 * official 'awa'; Ver.4 rock and the tip-right poop untouched.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { execSync } = require('child_process');
const root = path.join(__dirname, '..');
const ui = fs.readFileSync(path.join(root, 'js/ui.js'), 'utf8');
const dots = fs.readFileSync(path.join(root, 'js/attack-dots.js'), 'utf8');
let passed = 0, failed = 0;
function ok(c, m) { if (c) passed++; else { failed++; console.log('  FAIL  ' + m); } }
function eq(a, b, m) { ok(JSON.stringify(a) === JSON.stringify(b), m + ' (got ' + JSON.stringify(a) + ', expected ' + JSON.stringify(b) + ')'); }
const glyphs = (src) => { const b = src.slice(src.indexOf('  var GLYPHS97 = {'), src.indexOf('  function registerGlyphs97()')); return new Function('return ' + b.replace(/^\s*var GLYPHS97 = /, '').replace(/;\s*$/, ''))(); };
const G = glyphs(ui);
let G181 = null;
try { G181 = glyphs(execSync('git show 40fb839:js/ui.js', { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })); } catch (e) { G181 = null; }
const fnSrc = (n) => { const m = ui.match(new RegExp('  function ' + n + '\\([^)]*\\) \\{[\\s\\S]*?\\n  \\}')); if (!m) throw new Error('missing ' + n); return m[0]; };

console.log('1) Ver.1 result: always the Botamon sprite, top half, left');
{
  ok(/var RESULT97_MON = 'botamon';/.test(ui), 'fixed Botamon id');
  const f = fnSrc('blitResultBotamon97');
  ok(/blitMon\(RESULT97_MON, left, top, MON, 'idle0', false\)/.test(f), 'normal sprite (user PNG override via blitMon), idle cell, MON scale');
  ok(/ctx\.rect\(fx\(0\), fy\(0\), 32 \* DOT, 8 \* DOT\)/.test(f), 'clipped to rows 0-7: never touches "N VS M"');
  ok(/\(8 \* DOT\) - \(b\.y1 - b\.y0 \+ 1\)/.test(f), 'ink centred on the shield rows 0-7');
  ok(!/you97/.test(ui), 'v182 glyph removed');
  // Built-in Botamon ink fits the top half next to the shield (col 22).
  const sb = { window: {} }; sb.globalThis = sb.window; vm.createContext(sb);
  vm.runInContext('var window = this.window;' + fs.readFileSync(path.join(root, 'js/sprites.js'), 'utf8'), sb);
  const sp = sb.window.SpriteAtlas.SPRITES.botamon, fr = sp.frames.idle0;
  let x0 = 99, x1 = -1, y0 = 99, y1 = -1;
  fr.forEach((r, y) => [...r].forEach((c, x) => { if (c !== '0') { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } }));
  const s = 16 / sp.w; // sprite px -> LCD dots
  const w = (x1 - x0 + 1) * s, h = (y1 - y0 + 1) * s;
  ok(h <= 8, 'Botamon ink is ' + h + ' dots tall: fits the 8-row top half');
  ok(1 + w - 1 < 22, 'Botamon ink (' + w + ' wide from col 1) ends before the shield at col 22');
}

console.log('2) Ver.2 sandbag: v181 bag hung to row 0, "7" highlight');
{
  const v2 = G.train_v2.frames.idle0;
  eq(v2[0], '00001000', 'knob on row 0');
  eq(v2[15], '00000000', 'not full height: bottom row empty');
  if (G181) {
    const old = G181.train_v2.frames.idle0;
    const mirrorHl = (r) => { const a = [...r]; const hl = a.map((c) => c === '3'); const out = a.map((c) => (c === '3' ? '2' : c)); for (let x = 1; x <= 6; x++) if (hl[x]) out[7 - x] = '3'; return out.join(''); };
    eq(v2.slice(0, 15), old.slice(1).map(mirrorHl), 'same bag one row up, highlight mirrored within the body (cols 1-6)');
    eq(old.slice(1).map((r) => r.replace(/3/g, '2')), v2.slice(0, 15).map((r) => r.replace(/3/g, '2')), 'same height and width as v181');
  }
  const hl = v2.map((r) => [...r].map((c, x) => (c === '3' ? x : -1)).filter((x) => x >= 0));
  const top = hl.findIndex((a) => a.length > 1);
  ok(top >= 0 && hl[top].length === 3 && Math.max(...hl[top]) === 5, 'horizontal stroke along the top (cols 3-5)');
  ok(hl.slice(top + 1, top + 5).every((a) => a.length === 1 && a[0] === 5), 'then down the right side (col 5): reads as "7"');
  ok(v2.slice(2, 14).every((r) => r[7] !== '0'), 'right edge on col 7 for bag rows 2-13 (the shot rows)');
  ok(/2: \{ mon: 24, target: 0, targetW: 8 \}/.test(ui), 'shot ends at col 8, on the bag right edge (shot rows lie within rows 0-14)');
  const b = G.train_v2_broken.frames.idle0;
  eq(b.slice(0, 7), v2.slice(0, 7), 'broken: same hung top piece and highlight');
  ok(b.slice(9).every((r) => r === '00000000') && /0/.test(b[8].slice(1, 7)), 'broken: torn fringe, nothing below');
}

console.log('3) Ver.5 tree and broken tree back to v181; Ver.4 rock untouched');
if (G181) {
  for (const n of ['train_v5', 'train_v5_broken']) eq(G[n], G181[n], n + ' identical to v181 (40fb839)');
}
ok(G.train_v4.src === 'v182-v4-rock-color' && G.train_v4_broken.src === 'v182-v4-rock-broken', 'rock kept (v182)');
eq(G.poop97.frames.idle0[6], '01311110', "poop = Eric's own f55b501 redraw (2026-12-07)");

console.log('4) baby bubble: 8 x 8 like the official awa, COLOR look');
{
  const awa = dots.match(/'awa': \[([^\]]*)\]/)[1].match(/'[01]+'/g).map((x) => x.slice(1, -1));
  const bub = G.shot97Bubble;
  eq([bub.w, bub.h, bub.frames.idle0.length, bub.frames.idle0[0].length], [awa[0].length, awa.length, awa.length, awa[0].length], 'same cell size as awa');
  eq(bub.frames.idle0.map((r) => r.replace(/[1-3]/g, '1')), awa.map((r, y) => (y === 0 || y === 7 ? r : bub.frames.idle0[y].replace(/[1-3]/g, '1'))), 'outline rows 0 / 7 match awa');
  const filled = bub.frames.idle0.map((r) => r.replace(/[1-3]/g, '1'));
  const awaBox = awa.map((r) => r.indexOf('1') + ',' + r.lastIndexOf('1'));
  eq(filled.map((r) => r.indexOf('1') + ',' + r.lastIndexOf('1')), awaBox, 'same round silhouette as awa, every row');
  const lum = (h) => { const n = parseInt(h.slice(1, 7), 16); return ((n >> 16) + ((n >> 8) & 255) + (n & 255)) / 3; };
  ok(bub.pal.slice(1).every((c) => lum(c) > 190), 'no dark outline');
  ok(bub.frames.idle0[3].indexOf('3') > 0 && bub.frames.idle0[0].indexOf('3') < 0, 'white centre, pale rim');
  ok(/var introHi = 0;/.test(ui) && /var introLo = 8;/.test(ui), 'intro pair rows 0-7 and 8-15');
  ok(/o\.push\(\{ kind: 'shot', item: atkName, col: shotCol, row: shotRow \}\)/.test(ui), 'training lane: no +1 nudge');
  ok(/var selfRow0 = 0;/.test(ui) && /var foeRow0 = 0;/.test(ui), 'battle rows: no nudge');
}
console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
