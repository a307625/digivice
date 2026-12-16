/**
 * v227 (Eric t333u): 9-item accuracy batch.
 */
'use strict';
var fs = require('fs');
var path = require('path');
var root = path.join(__dirname, '..');
var ui = fs.readFileSync(path.join(root, 'js/ui.js'), 'utf8');
var sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
var kana = fs.readFileSync(path.join(root, 'js/lcd-kana.js'), 'utf8');
var passed = 0, failed = 0;
function ok(c, m) { if (c) passed++; else { failed++; console.log('FAIL: ' + m); } }
function eq(a, b, m) { ok(a === b, m + ' (got ' + JSON.stringify(a) + ')'); }

// 1. hatch sequence
ok(/var HATCH_END_T = 12;/.test(ui), 'hatch lasts to t 12 on the 2 Hz clock');
// v228 (Eric t334u item 1): no dark flash and no crack any more: rock / shake / split / baby.
ok(/if \(t < 2\) return 'rock';/.test(ui) && /if \(t < 8\) return 'shake';/.test(ui) && /if \(t < 11\) return 'split';/.test(ui), 'phases rock / shake / split / baby (v228)');
ok(/if \(evoIsHatch\(\)\) \{ drawHatch\(\); return; \}/.test(ui), 'drawEvo uses the hatch sequence on every family');
ok(/evoFx\.t > \(evoIsHatch\(\) \? HATCH_END_T : 8\)/.test(ui), 'evo ends later for a hatch');
ok(/function drawHatchSplit/.test(ui) && /y - 3 \* DOT/.test(ui), 'split: top shell pops up 3 dots');
ok(/!isEggId\(p0\.mon\)/.test(ui) && /!isEggId\(p1\.mon\)/.test(ui), 'DM20 two-pet egg rocks without the hop (same as 1997)');

// 2. DM20 egg -> background
var map = { zuba: 'v1_dusk', hack: 'v2_dusk', dra_blue: 'v3_dusk', dra_green: 'v4_dusk', doru: 'v5_dusk',
  anime_agumon: 'v1_night', anime_gabumon: 'v2_night', corona: 'v3_night', luna: 'v4_night', meicoo: 'v5_night' };
Object.keys(map).forEach(function (k) {
  var re = new RegExp(k + ": 'dm1997_" + map[k] + "\\.png'");
  ok(re.test(ui), k + ' -> dm1997_' + map[k]);
  ok(fs.existsSync(path.join(root, 'assets/user-sprites/backgrounds/dm1997_' + map[k] + '.png')), map[k] + ' file exists');
});
global.window = global;
require(path.join(root, 'js/items.js'));
var order = global.VpetItems.EGG_PICKER.map(function (e) { return e.dataEgg; });
var z = order.indexOf('zuba');
eq(order.slice(z, z + 10).join(','), 'zuba,hack,dra_blue,dra_green,doru,anime_agumon,anime_gabumon,corona,luna,meicoo', 'egg picker order from Zuba');
ok(/_dusk\.png'\); urls\.push\(USER_SPRITES_DIR \+ 'backgrounds\/dm1997_v' \+ v2 \+ '_night\.png'\)/.test(sw), 'dusk / night precached in sw.js');
ok(/if \(fam === 'dm20' && drawDm20Backdrop\(\)\) return;/.test(ui), 'DM20 lcdBg draws the egg picture');

// 3. egg lock
ok(/\(fam === 'dm1997' \|\| fam === 'dm20'\) && view === 'play' && !!state && !state\.dead && isEggStage\(\)/.test(ui), 'egg lock on 1997 and DM20');
ok(/if \(v1EggLocked\(\)\) \{ sel = -1; view = 'clock'; return; \}/.test(ui), 'B on the egg shows the clock');

// 4. 1997 grave
ok(/var GRAVE97_OFF = \{ FEED: 1, TRAIN: 1, BATTLE: 1, MEDIC: 1 \};/.test(ui), 'grave: Feed / Train / Battle / Medical disabled');
ok(/if \(grave97Home\(\)\) \{\s*var gl = selectable\(\);/.test(ui), 'grave: A moves the cursor');
ok(/if \(sel < 0\) \{ view = 'clock'; return; \}\s*var gid/.test(ui), 'grave: B with no icon = clock');

// 5. DM20 LCD = 1997 LCD (kakaku.com: same 16x32 LCD as back then, body ~5.8 x 4.1 x 1.5 cm)
require(path.join(root, 'js/devices/dm1997/profiles.js'));
require(path.join(root, 'js/devices/dm20/profiles.js'));
var L97 = global.Dm1997Profiles ? global.Dm1997Profiles.LAYOUT_1997 : null;
if (L97) eq(global.Dm20Profiles.dm20Layout(L97).lcd, L97.lcd, 'DM20 LCD rect = 1997 LCD rect');

// 6. icons
var PNG = function (f) { var b = fs.readFileSync(path.join(root, 'icons/shell/dm20-icons/' + f)); return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) }; };
['colosseum.png', 'album.png'].forEach(function (f) { var p = PNG(f); eq(p.w + 'x' + p.h, '72x60', f + ' is 72x60'); });

// 7. Japanese menus
ok(/drawKanaMenu\(\['おこす', 'ねかす'\], lightSel\)/.test(ui), 'DM20 lights おこす / ねかす');
ok(/drawKanaMenu\(\['シングル', 'タッグ'\], dm20ColoSel\)/.test(ui), 'DM20 colosseum シングル / タッグ');
ok(/\(is1997Brick\(\) \|\| dm20Jp\(\)\) && kanaApi\(\)\) \{ drawKanaMenu\(\['エサ', 'プロテイン'\]/.test(ui), 'DM20 feed エサ / プロテイン');
var K = require(path.join(root, 'js/lcd-kana.js'));
'おこすねかすシングルタッグエサプロテイン'.split('').forEach(function (ch) { ok(K.has(ch), 'kana glyph ' + ch); });

// 8. Power
ok(!/s: 'POWER'/.test(ui), 'no POWER caps header left');
var m = ui.match(/var POWER97_ROWS = \[([\s\S]*?)\];/);
ok(!!m, 'Power bitmap present');
var rows = m ? m[1].match(/'[^']*'/g).map(function (s) { return s.slice(1, -1); }) : [];
eq(rows.length, 7, 'Power is 7 rows');
ok(rows.every(function (r) { return r.length <= 32; }), 'Power fits 32 cols');
eq(rows[0].slice(5).indexOf('#'), -1, 'only the P reaches the top row (lowercase ower)');

// 9. Ver.2 / Ver.5 meter
// Eric 59b35c7 (修正訓練條): every Ver.2-5 meter screen now uses the 14-bar meter.
ok(/\} else \{\s*o\.push\(\{ kind: 'bar14', level: level, col: 0, row: 9 \}\);/.test(ui), 'Ver.2-5 use the new 14-bar meter (Eric 59b35c7)');
ok(/ctx\.fillRect\(fx\(col \+ 15\), fy\(row\), DOT, DOT\);/.test(ui), 'middle mark above the frame');
ok(/fx\(col \+ 2 \+ 2 \* i\), fy\(top \+ 2\), DOT, 2 \* DOT/.test(ui), '1-dot bars with 1-dot gaps');
ok(/var BAR14_MAX = 14;/.test(ui), '14 bars full');

ok(+(((sw.match(/var CACHE = 'digivice-v(\d+)'/) || [])[1]) || 0) >= 227, 'cache v227 or later');
console.log('v227 accuracy batch: ' + passed + ' passed, ' + failed + ' failed');
if (failed) process.exit(1);
