'use strict';
// v230 (Eric t340u): DM20 Japanese status pages rebuilt from his real Ver.20th video.
// Each page's 32 x 16 dot layout must match the reconstruction in
// /workspace/ref-status/pages (video values: age 0, weight 5, empty hearts,
// empty meter, S 0%, T 0%), and the 1997 status must stay as it was.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const ROOT = path.join(__dirname, '..');
global.window = global;
require(path.join(ROOT, 'js/items.js'));
const S = require(path.join(ROOT, 'js/devices/dm20/status-jp.js'));
const ITEMS = global.VpetItems.ITEMS;
let passed = 0, failed = 0;
function ok(c, m) { if (c) passed++; else { failed++; console.log('FAIL: ' + m); } }
function eq(a, b, m) { ok(a === b, m + ' (got ' + JSON.stringify(a) + ', want ' + JSON.stringify(b) + ')'); }
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

const EXPECT = {
  'name': [
    '................................',
    '................................',
    '................................',
    '................................',
    '................................',
    '................................',
    '................................',
    '................................',
    '................################',
    '......#..#......################',
    '.....######.....################',
    '.....#.##.#.....################',
    '.....######.....################',
    '.....##..##.....################',
    '....########....################',
    '....########....################'
  ],
  'age': [
    '..#..#...............##......#..',
    '.######.............#..#.######.',
    '.#.##.#.............#..#.....#..',
    '.######.............#..#...####.',
    '.##..##.............#..#..#..#..',
    '########............#..#.#...#..',
    '########.............##.....##..',
    '................................',
    '#.....#.............####...###..',
    '#######.............#.....#..#..',
    '...#................#......###..',
    '.#####..............###......##.',
    '.#...#.................#..####..',
    '.#...#.................#.#...#..',
    '.#.#.#..............###...###...',
    '#######.........................'
  ],
  'hunger': [
    '................................',
    '...#..#...#.......#..#..........',
    '.#####.#.###.#....#...#.........',
    '...#......#...#..####.#.........',
    '..####...#...#....#.#...........',
    '.#.#..#..#..###...#.#...........',
    '.#.#..#....#.#...#..#...........',
    '..#..#.....###...#..#...........',
    '................................',
    '.##.##...##.##...##.##...##.##..',
    '#..#..#.#..#..#.#..#..#.#..#..#.',
    '#.....#.#.....#.#.....#.#.....#.',
    '#.....#.#.....#.#.....#.#.....#.',
    '.#...#...#...#...#...#...#...#..',
    '..#.#.....#.#.....#.#.....#.#...',
    '...#.......#.......#.......#....'
  ],
  'strength': [
    '................................',
    '...#....#......#...#..........#.',
    '..####..#......#...#...#.....#..',
    '....#...#......#...#...###..#...',
    '..#####.#.......#..#...#...#....',
    '.....#..#.#........#..###...#...',
    '.#..##..##.#.#....#..#.#.#...#..',
    '.##.....#..##....#....##.#....#.',
    '................................',
    '.##.##...##.##...##.##...##.##..',
    '#..#..#.#..#..#.#..#..#.#..#..#.',
    '#.....#.#.....#.#.....#.#.....#.',
    '#.....#.#.....#.#.....#.#.....#.',
    '.#...#...#...#...#...#...#...#..',
    '..#.#.....#.#.....#.#.....#.#...',
    '...#.......#.......#.......#....'
  ],
  'effort': [
    '...#.#..........................',
    '#......#...#..........#.........',
    '#..##..#...#...#.....#..........',
    '.##....#...#...###..#...........',
    '.#......#..#...#...#............',
    '#..........#..###...#...........',
    '#.........#..#.#.#...#..........',
    '.####....#....##.#....#.........',
    '................................',
    '.##.##...##.##...##.##...##.##..',
    '#..#..#.#..#..#.#..#..#.#..#..#.',
    '#.....#.#.....#.#.....#.#.....#.',
    '#.....#.#.....#.#.....#.#.....#.',
    '.#...#...#...#...#...#...#...#..',
    '..#.#.....#.#.....#.#.....#.#...',
    '...#.......#.......#.......#....'
  ],
  'dp': [
    '................................',
    '.#..........#...#..........#....',
    '####..#..#..#...#...#.....#.....',
    '.#....#...#.#...#...###..#......',
    '#.###.#...#..#..#...#...#.......',
    '#.....#.........#..###...#......',
    '#.....#........#..#.#.#...#.....',
    '#.###..##.....#....##.#....#....',
    '................................',
    '#..............#..............#.',
    '.#############################..',
    '#.............................#.',
    '#.............................#.',
    '#.............................#.',
    '#.............................#.',
    '.#############################..'
  ],
  'win': [
    '.#............###..#...#........',
    '.#.......#.........#...#...###..',
    '.#.......###..###..#...#.##...#.',
    '.#.......#...#...#..#..#......#.',
    '.#......###......#.....#......#.',
    '.#...#.#.#.#....#.....#......#..',
    '..###...##.#..##.....#.....##...',
    '................................',
    '....................##..........',
    '.####..............#..#...#....#',
    '#....#.............#..#..#.#..#.',
    '#..................#..#..#.#.#..',
    '.####..............#..#...#.#.#.',
    '.....#.............#..#....#.#.#',
    '#....#..............##....#..#.#',
    '.####....................#....#.'
  ],
  'winTag': [
    '.#............###..#...#........',
    '.#.......#.........#...#...###..',
    '.#.......###..###..#...#.##...#.',
    '.#.......#...#...#..#..#......#.',
    '.#......###......#.....#......#.',
    '.#...#.#.#.#....#.....#......#..',
    '..###...##.#..##.....#.....##...',
    '................................',
    '....................##..........',
    '#######............#..#...#....#',
    '...#...............#..#..#.#..#.',
    '...#...............#..#..#.#.#..',
    '...#...............#..#...#.#.#.',
    '...#...............#..#....#.#.#',
    '...#................##....#..#.#',
    '...#.....................#....#.'
  ]
};

const VIDEO = { name: 'PUNIMON', age: 0, weight: 5, hunger: 0, strength: 0, effort: 0, bars: 0, pct: 0, tagPct: 0, nameOffset: -1 };
function rows(page, d) { return S.grid(page, d || VIDEO, ITEMS).map((r) => r.map((v) => (v ? '#' : '.')).join('')); }

// ---- page order (video: name, age/weight, おなか, きんりょく, どりょく, たいりょく, しょうりつ S, しょうりつ T)
eq(S.PAGES.join(','), 'name,age,hunger,strength,effort,dp,win,winTag', 'DM20 status page order');
global.Devices = undefined;
require(path.join(ROOT, 'js/devices/registry.js'));
const D = global.Devices || global.VpetDevices || null;
const reg = read('js/devices/registry.js');
ok(/STATUS_DM20: \['name', 'age', 'hunger', 'strength', 'effort', 'dp', 'win', 'winTag'\]/.test(reg), 'registry STATUS_DM20 has the 8 video pages');
ok(/STATUS_1997: \['age', 'hunger', 'strength', 'dp', 'win'\]/.test(reg), '1997 status pages unchanged');
ok(/statusPages: \['name', 'age', 'hunger', 'strength', 'effort', 'dp', 'win', 'winTag'\]/.test(read('js/devices/dm20/profiles.js')), 'DM20 profile uses the 8 video pages');

// ---- every page, dot for dot
for (const p of S.PAGES) {
  const got = rows(p);
  eq(got.length, 16, p + ': 16 rows');
  for (let r = 0; r < 16; r++) eq(got[r], EXPECT[p][r], p + ' row ' + r);
}

// ---- element positions called out in the video
{
  const age = rows('age');
  ok(age[0].slice(20, 24) === '.##.' && age[6].slice(20, 24) === '.##.', 'age 0 at cols 20-23 rows 0-6');
  ok(age[1].slice(25, 31) === '######', '才 top bar cols 25-30 row 1');
  ok(age[8].slice(20, 24) === '####', 'weight 5 at cols 20-23 from row 8');
  ok(age[5].slice(0, 8) === '########' && age[15].slice(0, 7) === '#######', 'pet icon rows 0-5, scale icon to row 15');
  const a2 = rows('age', Object.assign({}, VIDEO, { age: 12, weight: 105 }));
  ok(a2[0].slice(15, 24) !== '.........' && a2[8].slice(13, 24).indexOf('#') >= 0, 'numbers grow leftwards from col 23');
}
for (const p of ['hunger', 'strength', 'effort']) {
  const g = rows(p);
  eq(g[9], '.##.##...##.##...##.##...##.##..', p + ': hearts at cols 0/8/16/24, rows 9-15');
  eq(g[8], '................................', p + ': empty row between label and hearts');
}
eq(rows('effort')[0], '...#.#..........................', 'どりょく dakuten on row 0');
eq(rows('hunger')[0], '................................', 'おなか starts on row 1');
{
  const g = rows('dp');
  eq(g[9], '#..............#..............#.', 'meter ticks on row 9 at cols 0 / 15 / 30');
  eq(g[10], '.#############################..', 'meter top cols 1-29');
  eq(g[12], '#.............................#.', 'meter sides cols 0 and 30');
  const full = rows('dp', Object.assign({}, VIDEO, { bars: 14 }));
  eq(full[12], '#.#.#.#.#.#.#.#.#.#.#.#.#.#.#.#.', '14 bars on cols 2..28 when full');
  const half = rows('dp', Object.assign({}, VIDEO, { bars: 7 }));
  eq(half[11], '#.............................#.', 'bars are 2 rows high (Eric 0a5e10b): row 11 sides only');
  eq(half[12], '#.#.#.#.#.#.#.#...............#.', '7 bars on rows 12-13');
}
{
  const s = rows('win'), t = rows('winTag');
  eq(s[9].slice(0, 6), '.####.', 'S cols 0-5 from row 9');
  eq(t[9].slice(0, 7), '#######', 'T cols 0-6 from row 9');
  eq(s[8].slice(19, 23), '.##.', '0 at cols 19-22 rows 8-14');
  eq(s[15].slice(25, 32), '#....#.', '% cols 25-31 down to row 15');
  const s100 = rows('win', Object.assign({}, VIDEO, { pct: 100 }));
  ok(s100[8].slice(12, 23).indexOf('#') === 0 || s100[9].slice(12, 23).indexOf('#') >= 0, '100% right-aligned to col 22');
  eq(rows('winTag', Object.assign({}, VIDEO, { tagPct: 50 }))[8].slice(14, 23), '####..##.', 'Tag page shows its own % (50)');
  const noS = rows('win', Object.assign({}, VIDEO, { hideWinLetter: true }));
  eq(noS[9].slice(0, 6), '......', '1997 win page has no S');
  eq(noS[8].slice(19, 23), '.##.', '1997 win page still shows the % on the right');
}
{
  const n = rows('name');
  eq(n[8].slice(16), '################', 'name box cols 16-31 from row 8');
  eq(n[15].slice(0, 16), '....########....', 'pet icon cols 4-11 rows 9-15, 2-row base (v233)');
  const scrolled = rows('name', Object.assign({}, VIDEO, { nameOffset: 14 }));
  ok(scrolled[9].slice(17).indexOf('.') >= 0, 'name drawn in light dots inside the box');
  eq(scrolled[9].charAt(16), '#', 'box keeps its left column at col 17 alignment');
  const w = S.textW('PUNIMON', ITEMS);
  const travel = (S.NAME_BOX.w - 1) + w;
  eq(S.nameOffset(w, 0), 0, 'name enters cleanly from the right edge when the page opens');
  eq(S.nameOffset(w, S.NAME_STEP_MS * 3 + 1), 3, 'one column per step');
  eq(S.nameOffset(w, travel * S.NAME_STEP_MS + 10), -1, 'brief empty box after the name has exited left');
  eq(S.nameOffset(w, travel * S.NAME_STEP_MS + S.NAME_PAUSE_MS), 0, 'then the name smoothly re-enters from the right');
}

// ---- ui.js wiring, DM20 only
const ui = read('js/ui.js');
const ds = ui.match(/  function drawStatus\(\) \{[\s\S]*?\n  \}/)[0];
ok(/if \(\(dm20Jp\(\) \|\| is1997Brick\(\)\) && dm20StatusJp\(\)\) \{ drawStatusDm20Jp\(I, s, page\); return; \}/.test(ds), 'drawStatus hands DM20 (and, v231, the 1997 pages) to the video layout');
ok(require(path.join(ROOT, 'js/lcd-kana.js')).has('ア'), 'lcd-kana.js provides full Katakana glyphs');
ok(/function dm20Jp\(\) \{ var d = currentDevice\(\); return !!\(d && d.family === 'dm20'\); \}/.test(ui), 'dm20Jp() is the DM20 family only');
ok(read('index.html').indexOf('./js/devices/dm20/status-jp.js') > 0, 'index.html loads status-jp.js');
ok(read('sw.js').indexOf("'./js/devices/dm20/status-jp.js'") > 0, 'sw.js precaches status-jp.js');
ok(!/=>|\blet\b|\bconst\b|`/.test(read('js/devices/dm20/status-jp.js')), 'status-jp.js is ES5');

console.log('v230-dm20-status-pages: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
