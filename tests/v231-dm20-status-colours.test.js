'use strict';
// v231 (Eric t341u): status-page colours from his close-up photos of the real
// DM20 (hearts.png, age-weight.png), and the 1997 Ver.1-5 pages that show the
// same info drawing the DM20 pages through the same code.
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
function lum(h) { const n = parseInt(h.slice(1), 16); return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255); }
function sat(h) { const n = parseInt(h.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b); return mx ? (mx - mn) / mx : 0; }

function colourGrid(op) {
  const g = {};
  S.colourDots(op).forEach((d) => { g[d[0] + ',' + d[1]] = d[2]; });
  return g;
}
function rowsOf(g, c0, c1, r0, r1) {
  const out = [];
  for (let r = r0; r <= r1; r++) { let s = ''; for (let c = c0; c <= c1; c++) s += g[c + ',' + r] ? '#' : '.'; out.push(s); }
  return out;
}

// ---- Botamon icon: same silhouette as the video page, colours from the photo
{
  const pet = colourGrid({ k: 'item', name: 'pet', col: 0, row: 0 });
  const mono = S.grid('age', { age: 0, weight: 5 }, ITEMS).slice(0, 6);
  for (let r = 0; r < 6; r++) for (let c = 0; c < 8; c++) {
    if (mono[r][c]) ok(!!pet[c + ',' + r], 'pet dot ' + c + ',' + r + ' of the video silhouette is coloured');
  }
  const extra = Object.keys(pet).filter((k) => !(mono[+k.split(',')[1]] && mono[+k.split(',')[1]][+k.split(',')[0]])).sort();
  eq(extra.join(' '), '0,6 1,6 2,2 2,6 3,4 3,6 4,4 4,6 5,2 5,6 6,6 7,6', 'eye and mouth holes plus the second base row (v233) are added');
  eq(pet['2,2'], '#f6fd8a', 'left eye yellow'); eq(pet['5,2'], '#f6fd8a', 'right eye yellow');
  eq(pet['3,4'], '#e28c61', 'mouth orange'); eq(pet['4,4'], '#e28c61', 'mouth orange 2');
  eq(pet['2,0'], '#3e9bce', 'ear blue (v233 more saturated)'); eq(pet['1,1'], '#3e9bce', 'head blue (v233 more saturated)');
  eq(pet['4,3'], '#1a1c16', 'lower body = text black (v233)'); eq(pet['0,5'], '#1a1c16', 'base = text black (v233)');
  eq(pet['0,6'], '#1a1c16', 'second base row = text black (v233)'); eq(pet['7,6'], '#1a1c16', 'second base row right end');
  const pet2 = colourGrid({ k: 'item', name: 'pet', col: 4, row: 9 });
  eq(pet2['6,11'], '#f6fd8a', 'name page icon (cols 4-11, rows 9-15) is the same coloured Botamon');
}

// ---- scale: black-teal outline and base, white window, orange needle dot
{
  const sc = colourGrid({ k: 'item', name: 'scale', col: 0, row: 8 });
  const mono = S.grid('age', { age: 0, weight: 5 }, ITEMS);
  for (let r = 8; r < 16; r++) for (let c = 0; c < 7; c++) {
    if (mono[r][c]) ok(!!sc[c + ',' + r], 'scale dot ' + c + ',' + r + ' is coloured');
  }
  const extra = Object.keys(sc).filter((k) => !mono[+k.split(',')[1]][+k.split(',')[0]]).sort();
  eq(extra.join(' '), '2,12 2,13 2,14 3,12 3,13 4,12 4,13 4,14', 'only the window holes are added');
  eq(sc['0,9'], '#1a1c16', 'outline = text black (v233)'); eq(sc['3,15'], '#1a1c16', 'base = text black (v233)'); eq(sc['3,11'], '#1a1c16', 'frame top = text black (v233)');
  eq(sc['3,12'], '#f8ffff', 'window white'); eq(sc['2,14'], '#f8ffff', 'window white bottom');
  eq(sc['3,14'], '#e28c61', 'needle dot = mouth colour (v233)'); eq(sc['3,14'], S.COL.o, 'needle dot exactly the mouth colour');
}

// ---- hearts: red full, cyan empty, hue of the photo, less washed out
const FULL_ROWS = ['.PR.EE.', 'PWPRRRE', 'PWPRRRE', 'EPRRRRE', '.RRRRE.', '..RRE..', '...E...'];
const EMPTY_ROWS = ['.cc.cc.', 'cVpcqqc', 'cVpppqc', 'cppppqc', '.cqpcC.', '..CcC..', '...C...'];
for (const page of ['hunger', 'strength', 'effort']) {
  const op = S.ops(page, { hunger: 2, strength: 2, effort: 2 }).filter((o) => o.k === 'hearts')[0];
  ok(!!op, page + ': one hearts op'); eq(op.filled, 2, page + ': 2 full hearts');
  const g = colourGrid(op);
  for (let h = 0; h < 4; h++) {
    const art = h < 2 ? FULL_ROWS : EMPTY_ROWS;
    for (let r = 0; r < 7; r++) for (let c = 0; c < 7; c++) {
      const key = (h * 8 + c) + ',' + (9 + r);
      eq(!!g[key], art[r][c] !== '.', page + ' heart ' + h + ' dot ' + c + ',' + r);
      if (art[r][c] !== '.') eq(g[key], S.COL[art[r][c]], page + ' heart ' + h + ' colour ' + c + ',' + r);
    }
  }
}
{
  const C = S.COL;
  eq(C.R, '#e24a78', 'full heart base'); eq(C.c, '#2bbfd6', 'empty heart outline'); eq(C.p, '#7fe3f1', 'empty heart inside');
  eq(C.P, '#f47f9f', 'full heart pink'); eq(C.W, '#ffc4d6', 'full heart highlight'); eq(C.V, '#d2f8fc', 'empty heart highlight');
  ok(lum(C.R) < lum('#ee85ad') - 25, 'full red is darker than the overexposed photo');
  ok(lum(C.p) < lum('#dffefe') - 40 && lum(C.c) < lum('#94fcfd') - 30, 'cyan is darker than the overexposed photo');
  ok(sat(C.R) > sat('#ee85ad') && sat(C.c) > sat('#94fcfd') && sat(C.p) > sat('#dffefe'), 'both hearts are more saturated than the photo');
  ok(lum(C.P) > lum(C.R) && lum(C.W) > lum(C.P) && lum(C.M) > lum(C.R) && lum(C.V) > lum(C.p), 'highlights are lighter than the base');
  ok(lum(C.E) < lum(C.R), 'edge shade is darker than the base');
}

// ---- 1997 draws the same pages through the same code (no copy)
{
  const ui = read('js/ui.js');
  const ds = ui.match(/  function drawStatus\(\) \{[\s\S]*?\n  \}/)[0];
  ok(/if \(\(dm20Jp\(\) \|\| is1997Brick\(\)\) && dm20StatusJp\(\)\)/.test(ds), '1997 status goes to the DM20 page code');
  const reg = read('js/devices/registry.js');
  ok(/STATUS_1997: \['age', 'hunger', 'strength', 'dp', 'win'\]/.test(reg), '1997 page order untouched');
  ['age', 'hunger', 'strength', 'dp', 'win'].forEach((p) => ok(S.PAGES.indexOf(p) >= 0, '1997 page ' + p + ' exists on DM20'));
  const fn = ui.match(/  function drawStatusDm20Jp\([\s\S]*?\n  \}\n/)[0];
  ok(/S\.colourDots\(op\)/.test(fn), 'page code draws the coloured pet / scale / hearts');
  ok(/hideWinLetter: is1997Brick\(\)/.test(fn), '1997 win-rate page hides the DM20 S letter');
  const prof = read('js/devices/dm1997/profiles.js');
  ok(/statusPages: \['age', 'hunger', 'strength', 'dp', 'win'\]/.test(prof), '1997 profile has no name / effort / Tag page');
  const lines = require('child_process').execSync('git -C ' + ROOT + ' diff --name-only HEAD~0 -- js/attack-dots.js js/sprites.js js/lcd-kana.js').toString().trim();
  eq(lines, '', 'attack-dots / sprites / lcd-kana untouched');
}

console.log('v231-dm20-status-colours: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
