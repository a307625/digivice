#!/usr/bin/env node
/**
 * v181 (Eric t230u / t231u / t232u): mirrored ground poop, poop attack = the
 * ground pile, background upload hook + Ver.4 tint, no orientation lock,
 * fixed Ver.1 result "you" mark, shield top edge.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const R = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ui = R('js/ui.js'), html = R('index.html'), css = R('css/style.css'), man = JSON.parse(R('manifest.json'));
let passed = 0, failed = 0;
function ok(c, m) { if (c) passed++; else { failed++; console.log('  FAIL  ' + m); } }
function eq(a, b, m) { ok(JSON.stringify(a) === JSON.stringify(b), m + ' (got ' + JSON.stringify(a) + ', expected ' + JSON.stringify(b) + ')'); }
const block = ui.slice(ui.indexOf('  var GLYPHS97 = {'), ui.indexOf('  function registerGlyphs97()'));
const G = new Function('return ' + block.replace(/^\s*var GLYPHS97 = /, '').replace(/;\s*$/, ''))();

console.log('1) ground poop mirrored (both blink frames)');
{
  const V179A = ['40000040', '04000004', '40020040', '00021000', '00113100', '00111110', '01311111', '01111111'];
  const V179B = ['04000004', '40000040', '04020004', '00021000', '00113100', '00111310', '01111111', '01111111'];
  eq(G.poop97.frames.idle0, V179A.map((r) => [...r].reverse().join('')), 'poop97 = v179 frame A mirrored');
  eq(G.poop97b.frames.idle0, V179B.map((r) => [...r].reverse().join('')), 'poop97b = v179 frame B mirrored');
  ok(/var flip = !v97 && !flushAnim\.on/.test(ui), '1997 piles still never flip while sitting');
}
console.log('2) poop attack = ground pile on 1997');
{
  ok(/if \(\(name === 'atk_un' \|\| name === 'un'\) && is1997Brick\(\) && glyph97\('poop97'\)\) return 'poop97';/.test(ui), 'attackItem maps atk_un to poop97 on the 1997 bricks');
  ok(/if \(name === 'poop97'\) flip = false;/.test(ui), 'battle / link battle shotAt never mirrors the pile');
  ok(/fromRight && shotName !== 'poop97'/.test(ui), 'drawShot never mirrors the pile');
  const AD = require('../js/attack-dots.js');
  eq(AD.itemFor('numemon', 'dm1997'), 'atk_un', 'attack-dots.js unchanged: Numemon still lists un');
}
console.log('3) backgrounds: version mapping, upload hook, Ver.4 tint');
{
  ok(/Ver\.1 野原, Ver\.2 荒野,/.test(ui) && /Ver\.3 森林, Ver\.4 高原, Ver\.5 海岸/.test(ui), 'version → scene mapping = COLOR defaults');
  ok(/m\.backgrounds && m\.backgrounds\.dm1997/.test(ui) && /BG97_CROP = \{ y: 24 \/ 96, h: 48 \/ 96 \}/.test(ui), 'uploaded 96x96 cards read from manifest.backgrounds.dm1997, middle 96x48 band');
  ok(/if \(h >= 6 && h < 16\) return 'day';/.test(ui) && /if \(h >= 16 && h < 19\) return 'dusk';/.test(ui), 'day / dusk / night switch at 6:00, 16:00, 19:00');
  ok(/4: \{ pal: \['#8ec8ea', '#f7fbff', '#8aa0b4', '#9a9cc4', '#c6cad8', '#dfe2ea'\]/.test(ui), 'Ver.4 placeholder: pale ground, violet foothills (no green)');
  ok(!fs.existsSync(path.join(__dirname, '../assets/user-sprites/backgrounds')), 'no background art shipped by the app');
}
console.log('4) no orientation lock');
{
  ok(!/screen\.orientation\.lock\(orient/.test(ui) && !/function tryLockOrient/.test(ui), 'no screen.orientation.lock call');
  ok(!/rotate-hint/.test(html) && !/\.rotate-hint\s*\{/.test(css), 'rotate overlay removed from HTML and CSS');
  eq(man.orientation, 'any', 'manifest orientation stays "any"');
}
console.log('5) Ver.1 result mark and shield');
{
  const y = G.you97;
  // v182 (photo D): 10 x 6 blob, wider than tall, facing left.
  ok(y && y.w === 10 && y.h === 8 && y.frames.idle0.length === 8 && y.frames.idle0.every((r) => r.length === 10), 'you97 is 10 wide, 8 high (art rows 2-7)');
  ok(y.pal.includes('#141414ff') && y.pal.includes('#f8d838ff') && y.pal.includes('#f04820ff'), 'black body, yellow eye, orange-red mouth');
  ok((y.frames.idle0[2].match(/1/g) || []).length === 2 && /4/.test(y.frames.idle0[2]), 'two grey-edged ear points');
  const draw = ui.match(/function drawVer1Train\(\) \{[\s\S]*?\n  \}/)[0];
  ok(/blitGlyph97\('you97', e\.col, e\.row\)/.test(draw), 'result draws you97, not state.mon');
  const sh = ui.match(/var SHIELD97 = \{[\s\S]*?src: 'v1-shield-color'/)[0];
  const rows = sh.match(/idle0: \[([\s\S]*?)\]/)[1].match(/'[0-5]+'/g).map((x) => x.slice(1, -1));
  eq(rows, ['00111100', '01333310', '13344331', '13444431', '13344331', '01355310', '00133100', '00011000'], 'shield: only row 0 changed');
}
console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
