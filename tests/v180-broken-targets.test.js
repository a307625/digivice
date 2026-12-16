#!/usr/bin/env node
/**
 * v180: Ver.2 / Ver.4 / Ver.5 broken training targets redrawn from the
 * Digital Monster COLOR broken-target photos (white shell = Ver.2 sandbag,
 * red shell = Ver.4 rock, green shell = Ver.5 tree). Ver.3 wall unchanged.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ui = fs.readFileSync(path.join(__dirname, '../js/ui.js'), 'utf8');
let passed = 0, failed = 0;
function ok(c, m) { if (c) passed++; else { failed++; console.log('  FAIL  ' + m); } }
function eq(a, b, m) { ok(JSON.stringify(a) === JSON.stringify(b), m + ' (got ' + JSON.stringify(a) + ', expected ' + JSON.stringify(b) + ')'); }
const block = ui.slice(ui.indexOf('  var GLYPHS97 = {'), ui.indexOf('  function registerGlyphs97()'));
const G = new Function('return ' + block.replace(/^\s*var GLYPHS97 = /, '').replace(/;\s*$/, ''))();
const used = (g) => g.frames.idle0.map((r, i) => (/[^0]/.test(r) ? i : -1)).filter((i) => i >= 0);
const cols = (g) => { const s = new Set(); g.frames.idle0.forEach((r) => [...r].forEach((c, i) => { if (c !== '0') s.add(i); })); return [...s].sort((a, b) => a - b); };

console.log('1) Ver.2 sandbag: only the upper part hangs on (white-shell photo)');
{
  const g = G.train_v2_broken;
  eq(g.src, 'v183-v2-sandbag-broken-hung', 'Ver.2 broken: top piece of the hung bag (v183)');
  eq(g.frames.idle0[0], '00001000', 'knob on row 0 (hung)');
  eq([Math.min(...used(g)), Math.max(...used(g))], [0, 8], 'rows 0-8 only: no lower remnant');
  eq(g.frames.idle0.slice(2, 7), G.train_v2.frames.idle0.slice(2, 7), 'same "7" highlight as the whole bag');
  ok(g.frames.idle0.slice(10).every((r) => r === '00000000'), 'rows 10-15 empty');
  ok(g.pal.includes('#d8283aff') && g.pal.includes('#f88ca0ff'), 'red body + pink highlight');
  ok(/0/.test(g.frames.idle0[8].slice(1, 7)), 'torn fringe on the bottom row');
}
console.log('2) Ver.4 rock: a low flat slab (red-shell photo)');
{
  const g = G.train_v4_broken;
  eq(g.src, 'v182-v4-rock-broken', 'Ver.4 broken from the photo (v182 redraw)');
  eq(used(g), [13, 14, 15], 'v182: 3 rows high (13-15)');
  eq(cols(g), [0, 1, 2, 3, 4, 5, 6, 7], 'spans cols 0-7');
  ok(/4/.test(g.frames.idle0[13]) && !/4/.test(g.frames.idle0[15]), 'v182: lighter top edge');
  eq(g.pal, G.train_v4.pal, 'same yellow as the whole rock');
}
console.log('3) Ver.5 tree: a near-black brown stump (green-shell photo)');
{
  const g = G.train_v5_broken;
  eq(g.src, 'v180-v5-tree-broken-photo', 'Ver.5 broken back to the v180 photo stump (v183)');
  eq(used(g), [11, 12, 13, 14, 15], 'rows 11-15 only');
  eq(cols(g), [0, 1, 2, 3, 4, 5, 6], 'stump at the left, cols 0-6');
  eq(g.pal, ['#00000000', '#1e160cff', '#3a2c18ff', '#5e4c2cff'], 'dark brown palette, no green');
  ok(g.frames.idle0[11].slice(4) === '0000' && g.frames.idle0[12].charAt(5) !== '0', 'stepped top: left part higher');
}
console.log('4) Ver.3 wall left as v179; layout unchanged');
{
  eq(G.train_v3_broken.src, 'v179-v3-brick-wall-broken', 'Ver.3 broken wall untouched');
  ok(/2: \{ mon: 24, target: 0, targetW: 8 \}|mon: 24/.test(ui), 'monster still at col 24');
}
console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
