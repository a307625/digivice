'use strict';
// v233 (Eric markup on markup-v233.png): status page colours.
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
global.window = global;
require(path.join(ROOT, 'js/items.js'));
const S = require(path.join(ROOT, 'js/devices/dm20/status-jp.js'));
const ITEMS = global.VpetItems.ITEMS;
let passed = 0, failed = 0;
function ok(c, m) { if (c) passed++; else { failed++; console.log('FAIL: ' + m); } }
function eq(a, b, m) { ok(a === b, m + ' (got ' + JSON.stringify(a) + ', want ' + JSON.stringify(b) + ')'); }
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const INK = '#1a1c16';
function sat(h) { const n = parseInt(h.slice(1), 16), v = [n >> 16, (n >> 8) & 255, n & 255], mx = Math.max(...v), mn = Math.min(...v); return (mx - mn) / mx; }

// 1 Botamon
{
  const P = S.ART.pet;
  eq(P.length, 7, 'Botamon icon is 7 rows');
  eq(P[5], '########', 'base row 1 full width');
  eq(P[6], '########', 'base row 2 full width (bottom 2 rows tall)');
  eq(S.COL['#'], INK, 'Botamon darkest = text black');
  ok(sat(S.COL.b) > sat('#74aece') + 0.15, 'light blue more saturated');
  ok(sat(S.COL.m) > sat('#638b97') + 0.1, 'shade more saturated');
  ok(sat(S.COL.n) > sat('#568ea8') + 0.15, 'left shade more saturated');
  eq(S.COL.y, '#f6fd8a', 'eyes unchanged');
  eq(S.COL.o, '#e28c61', 'mouth unchanged');
  const namePet = S.ops('name', {}).filter((o) => o.k === 'item' && o.name === 'pet')[0];
  eq(namePet.row, 9, 'name page icon moved up one row so the 2-row base fits (rows 9-15)');
  const agePet = S.ops('age', {}).filter((o) => o.k === 'item' && o.name === 'pet')[0];
  eq(agePet.row, 0, 'age page icon at row 0 (base rows 5-6)');
}
// 2 + 4 scale
{
  eq(S.COL.k, INK, 'scale outline / base = text black');
  eq(S.COL.d, S.COL.o, 'needle dot = mouth colour');
  const sc = S.colourDots({ k: 'item', name: 'scale', col: 0, row: 8 });
  const dark = sc.filter((d) => S.ART.scale[d[1] - 8][d[0]] === 'k');
  ok(dark.length > 20 && dark.every((d) => d[2] === INK), 'every scale outline dot is text black');
  ok(!sc.some((d) => d[2] === '#22464d'), 'no old grey-teal on the scale');
}
// 3 text
{
  for (let n = 0; n < 10; n++) {
    const f = ITEMS['digit_' + n].frames.idle0.map((r) => r.replace(/[^0]/g, '1'));
    eq(S.DIGITS[n].join(''), f.join(''), 'digit ' + n + ' keeps its shape');
  }
  const nd = S.numberDots(53, 23, 0);
  ok(nd.length > 0 && nd.every((d) => d[2] === INK), 'status digits are all text black');
  const pc = S.colourDots({ k: 'item', name: 'percent', col: 24, row: 8 });
  const want = ITEMS.percent.frames.idle0.map((r) => r.replace(/[^0]/g, '#')).join('');
  ok(pc.length === (want.match(/#/g) || []).length && pc.every((d) => d[2] === INK), '% sign: same dots, all text black');
  for (const k of Object.keys(S.LABELS)) ok(S.LABELS[k].rows.every((r) => /^[#.]*$/.test(r)), k + ' label is plain dots (drawn in INK)');
  const ui = read('js/ui.js');
  ok(/var INK = '#1a1c16';/.test(ui), 'ui INK is #1a1c16');
  const fn = ui.match(/  function drawStatusDm20Jp\([\s\S]*?\n  \}\n/)[0];
  ok(/S\.numberDots\(op\.n, op\.endCol, op\.row\)/.test(fn), 'status pages draw digits through numberDots');
  ok(/if \(\(dm20Jp\(\) \|\| is1997Brick\(\)\) && dm20StatusJp\(\)\)/.test(ui), 'DM20 and 1997 status share this code');
}
// hearts unchanged since Eric's e50bd44
{
  eq(S.ART.heartFull.join('/'), ['.PR.EE.', 'PWPRRRE', 'PWPRRRE', 'EPRRRRE', '.RRRRE.', '..RRE..', '...E...'].join('/'), 'full heart pattern unchanged');
  eq(S.ART.heartEmpty.join('/'), ['.cc.cc.', 'cVpcqqc', 'cVpppqc', 'cppppqc', '.cqpcC.', '..CcC..', '...C...'].join('/'), 'empty heart pattern unchanged');
  eq([S.COL.R, S.COL.E, S.COL.P, S.COL.M, S.COL.W, S.COL.c, S.COL.C, S.COL.p, S.COL.q, S.COL.V].join(','), '#e24a78,#c63a66,#f47f9f,#ec6389,#ffc4d6,#2bbfd6,#1ca6bd,#7fe3f1,#5ad3e6,#d2f8fc', 'heart colours unchanged');
}
const changed = require('child_process').execSync('git -C ' + ROOT + ' diff --name-only HEAD -- js/attack-dots.js js/sprites.js js/items.js js/lcd-kana.js').toString().trim();
eq(changed, '', 'attack-dots / sprites / items / kana untouched');
ok(!/=>|\blet\b|\bconst\b|\x60/.test(read('js/devices/dm20/status-jp.js')), 'status-jp.js is ES5');

console.log('v233-dm20-status-markup: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
