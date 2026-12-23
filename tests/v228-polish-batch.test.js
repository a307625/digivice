'use strict';
// v228 polish batch (Eric t334u items 1-5 + DM20 poop room, DM20 Japanese pages, no view dot).
const fs = require('fs');
const path = require('path');
const cp = require('child_process');
const ROOT = path.join(__dirname, '..');
const ui = fs.readFileSync(path.join(ROOT, 'js/ui.js'), 'utf8');
let passed = 0, failed = 0;
function ok(c, m) { if (c) passed++; else { failed++; console.log('FAIL: ' + m); } }
function eq(a, b, m) { ok(a === b, m + ' (got ' + JSON.stringify(a) + ', want ' + JSON.stringify(b) + ')'); }
function grab(name) {
  const m = ui.match(new RegExp('  function ' + name + '\\([^)]*\\) \\{[\\s\\S]*?\\n  \\}'));
  if (!m) throw new Error('missing ' + name);
  return m[0];
}

// ---- Item 1: hatch without dark flash / crack; DM20 = 1997
{
  const hatchPhase = new Function(grab('hatchPhase') + '; return hatchPhase;')();
  const seen = {};
  for (let t = 0; t <= 12; t++) seen[hatchPhase(t)] = true;
  eq(Object.keys(seen).join(','), 'rock,shake,split,baby', 'hatch phases are rock / shake / split / baby only');
  const dh = grab('drawHatch');
  ok(!/fillRect\(0, 0, LCD_W, LCD_H\)/.test(dh), 'no full-LCD dark flash in drawHatch');
  ok(!/drawHatchCrack/.test(ui), 'no drawn crack overlay anywhere');
  ok(!/is1997Brick\(\)/.test(dh), 'DM20 hatch runs the very same drawHatch path as 1997 (official split cell on both)');
  ok(/if \(evoIsHatch\(\)\) \{ drawHatch\(\); return; \}/.test(grab('drawEvo')), 'drawEvo sends every egg hatch (1997 and DM20) to drawHatch');
}

// ---- Item 2: DM20 = one clean picture under an open shell panel, transparent icons
{
  ok(/function colorGlass\(\) \{[\s\S]*?'dm1997'[\s\S]*?'dm20'/.test(ui), 'colorGlass covers 1997 and DM20');
  ok(/if \(!colorGlass\(\)\) return;/.test(grab('sizeLcd')), 'DM20 gets the whole-pixel dot fit');
  ok(/if \(!colorGlass\(\) \|\| !lcdFit\)/.test(grab('updateScreen97')) && /dm20BgImage\(\)/.test(grab('updateScreen97')), '#screen97 draws the DM20 egg picture');
  ok(/if \(lcdFit\) \{\s*updateScreen97\(\);\s*ctx\.clearRect/.test(grab('drawDm20Backdrop')), 'the DM20 dot canvas stays clear over the one picture');
  const py = String.raw`
import json,sys
from PIL import Image
import numpy as np
out={}
for f in ['dm20-zuba','dm20-brown','dm20-alpha','dm20-omega']:
    a=np.array(Image.open('icons/shell/%s.webp'%f).convert('RGBA'))[:,:,3]
    out[f]=[int((a[280:672,180:600]>8).sum()), int(a[100,700]), int(a[200,380]), int(a[750,380])]
for f in ['album','call','colosseum','connect','feed','flush','light','medic','status','train']:
    im=np.array(Image.open('icons/shell/dm20-icons/%s.png'%f).convert('RGBA'))
    op=im[:,:,3]>0
    out['icon:'+f]=[int(im[0,0,3]),int(im[-1,-1,3]),int(im[op][:,:3].max()) if op.any() else 0, float(op.mean())]
print(json.dumps(out))
`;
  let px = null;
  try { px = JSON.parse(cp.execFileSync('python3', ['-c', py], { cwd: ROOT, encoding: 'utf8' })); } catch (e) { px = null; }
  if (!px) console.log('  (PIL not available: shell / icon pixel checks skipped)');
  else {
    ['dm20-zuba', 'dm20-brown', 'dm20-alpha', 'dm20-omega'].forEach((f) => {
      eq(px[f][0], 0, f + ': no baked picture / cutout left in the screen panel (fully transparent)');
      ok(px[f][1] > 200 && px[f][2] > 200 && px[f][3] > 200, f + ': shell, top bar and bottom bar stay opaque');
    });
    Object.keys(px).filter((k) => k.indexOf('icon:') === 0).forEach((k) => {
      const v = px[k];
      ok(v[0] === 0 && v[1] === 0 && v[2] <= 60 && v[3] < 0.6, k.slice(5) + '.png: transparent background, dark glyph only');
    });
  }
}

// ---- Item 3: Ver.2-5 training shot height = battle rounds 1-3 single shot
{
  const scene = grab('ver25TrainScene');
  const tr = scene.match(/kind: 'shot', col: shotCol, row: (\d+)/);
  const bt = grab('drawBattle1997').match(/var selfRow0 = (\d+);/);
  const ft = grab('drawBattle1997').match(/var foeRow0 = (\d+);/);
  ok(tr && bt && ft, 'shot rows found');
  eq(+tr[1], +bt[1], 'Ver.2-5 training shot row = battle single-shot row');
  eq(+ft[1], +bt[1], 'incoming battle single shot on the same row');
  ok(/var SHOT97_ROW = 0;/.test(ui), 'SHOT97_ROW documents the shared row');
}

// ---- Item 4: DM20 = the pre-v187 (6f91833) larger screen, 1997 unchanged
{
  global.window = global;
  require(path.join(ROOT, 'js/devices/dm1997/profiles.js'));
  require(path.join(ROOT, 'js/devices/dm20/profiles.js'));
  const P97 = global.Dm1997Profiles, P20 = global.Dm20Profiles;
  const L20 = P20.dm20Layout(P97.LAYOUT_1997);
  eq(JSON.stringify(L20.lcd), JSON.stringify({ left: 13.098, top: 40.058, width: 31.6, height: 22.8 }), 'DM20 dots = v294 slightly shrunk LCD box');
  eq(JSON.stringify(L20.glass), JSON.stringify({ left: 10.495, top: 26.35, width: 36.882, height: 50.54 }), 'DM20 glass = the v185 open panel');
  eq(JSON.stringify(P97.LAYOUT_1997C.lcd), JSON.stringify({ left: 11.919, top: 40.227, width: 31.034, height: 22.354 }), '1997 keeps the current (v187) dots');
  eq(JSON.stringify(P97.LAYOUT_1997C.glass), JSON.stringify({ left: 11.544, top: 28.510, width: 31.784, height: 45.788 }), '1997 keeps the current (v187) glass');
  ok(L20.lcd.width > P97.LAYOUT_1997C.lcd.width && L20.lcd.height > P97.LAYOUT_1997C.lcd.height, 'DM20 screen is slightly larger than 1997');
  ok(/var SCREEN97_BOX = \{ left: 10\.495, top: 26\.35, width: 36\.882, height: 50\.54 \}/.test(ui), 'backdrop box = v185 panel');
}

// ---- Item 5: 1997 grave flush sweeps the grave, no sun after
{
  const env = new Function([
    'var FW = 32, state = { dead: true, poop: 2 }, flushAnim = { on: false }, flushLastAt = 5, flushed = 0, persisted = 0;',
    'var window = { Engine: { flush: function (s) { flushed++; s.poop = 0; } } };',
    'function animTick() { return 0; } function persist() { persisted++; }',
    grab('flush97WaveCol'), grab('flush97TriggerCol'), grab('flush97Shift'), grab('grave97FlushShift'), grab('startGraveFlush97'),
    'return { start: startGraveFlush97, fa: function () { return flushAnim; }, shift: grave97FlushShift, st: function () { return [state.poop, flushed, persisted]; } };'
  ].join('\n'))();
  env.start();
  const fa = env.fa();
  ok(fa.on && fa.grave && fa.asleep, 'Flush on the grave starts the full wave (no cheer flag)');
  eq(env.st().join(','), '0,1,1', 'grave flush cleans the piles once and saves');
  const shifts = [];
  for (let off = 0; off <= 40; off += 8) { fa.off = off; shifts.push(env.shift()); }
  eq(shifts.join(','), '0,8,16,24,32,40', 'the grave screen slides left 1 dot per wave step');
  const dg = grab('drawGrave');
  ok(/fx\(2 - gs\)/.test(dg) && /29 - gs/.test(dg) && /drawFlushSweep97\(\)/.test(dg), 'grave and age move with the wave, wave drawn over them');
  ok(/else if \(gid === 'FLUSH'\) startGraveFlush97\(\);/.test(ui), 'grave menu Flush runs the sweep');
  ok(/if \(state && !state\.dead\) \{\s*if \(v1fl\)/.test(ui), 'after the sweep a dead pet never plays happy + sun');
}

// ---- Item 6: DM20 piles shrink the room, never over the Digimon (walking or sick)
{
  const mk = (n) => new Function([
    'var FW = 32, state = { poop: ' + n + ' }, flushAnim = { on: false };',
    grab('poopCount'), grab('poopCols'), grab('walkMaxX'), grab('dm20MonCol'),
    'return { col: dm20MonCol, max: walkMaxX, cols: poopCols };'
  ].join('\n'))();
  [1, 2, 3, 4].forEach((n) => {
    const e = mk(n);
    const leftPile = 32 - 8 * e.cols();
    [0, 8, 16].forEach((c) => {
      const x = e.col(c);
      ok(x + 16 <= leftPile, n + ' piles: Digimon at col ' + c + ' -> ' + x + ' ends before the piles (col ' + leftPile + ')');
    });
    const x1 = e.col(16), x0 = Math.max(-8, Math.min(0, x1 - 16));
    ok(x1 + 16 <= leftPile && x0 + 16 <= leftPile, n + ' piles: both pets of the two-pet view stay left of the piles');
  });
  const dp = grab('drawPlay');
  ok(/currentDevice\(\)\.family === 'dm20' && !isEggStage\(\) && !eatAnim\.on && view !== 'dying'\) \{\s*mx = fx\(dm20MonCol/.test(dp), 'DM20 clamp runs after every pose (walk, sick / injured, call, sleep, cheer)');
  ok(dp.indexOf('dm20MonCol') > dp.indexOf("} else if (state.injured || calling) {"), 'the clamp comes after the centred sick pose');
  ok(/x1 = dm20MonCol\(16\)/.test(grab('drawDm20Dual')), 'two-pet view clamps the right pet');
}

// ---- Item 7: DM20 pages in Japanese (NHOKO words)
{
  global.VpetItems = null;
  const K = require(path.join(ROOT, 'js/lcd-kana.js'));
  const words = ['おなか', 'きんりょく', 'どりょく', 'たいりょく', 'しょうりつ', 'デジモン', 'ストック', 'せんせき', 'なまえ',
    'さいしょ', 'つづき', 'シングル', 'タッグ', 'ひだり', 'みぎ', 'なかま', 'コピー', 'つうしん', 'なし', 'エラー', 'デジタマ', '才'];
  words.forEach((w) => {
    const miss = w.split('').filter((ch) => !K.has(ch));
    eq(miss.join(''), '', 'kana glyphs for ' + w);
  });
  Object.keys(K.GLYPHS).forEach((ch) => { const g = K.GLYPHS[ch]; ok(g.h === 7 && g.rows.every((r) => r.length === g.w && /^[01]+$/.test(r)), ch + ' glyph 7 rows'); });
  ok(K.kanaDots('しょうりつ') <= 31 && K.kanaDots('きんりょく') <= 31 && K.kanaDots('たいりょく') <= 31, 'status words fit after col 1');
  ok(K.kanaDots('デジモン') + 1 < 27, 'album tab word ends before the tab number');
  ['さいしょ', 'つづき', 'ひだり', 'みぎ', 'なかま', 'コピー2', 'つうしん', 'デジモン'].forEach((w) => ok(5 + K.kanaDots(w) <= 32, w + ' fits after the arrow'));
  ok(/if \(!\(is1997Brick\(\) \|\| dm20Jp\(\)\) \|\| !kanaApi\(\)\) return false;/.test(grab('statusLabel')), 'kana status labels on DM20');
  const st = grab('drawStatus');
  ok(/\(is1997Brick\(\) \|\| dm20Jp\(\)\) && kanaApi\(\)/.test(st), 'DM20 age / weight page uses 才 / G');
  ok(/statusLabel\('どりょく'\)/.test(st) && /statusLabel\('たいりょく'\)/.test(st), 'どりょく / たいりょく');
  ok(/DIGI: 'デジモン', COPY: 'ストック', REC: 'せんせき', NAME: 'なまえ'/.test(ui), 'album tabs デジモン / ストック / せんせき / なまえ');
  ok(/START: 'さいしょ', CONT: 'つづき'/.test(ui) && /drawKanaList\(dm20ColoItems\(\), dm20ColoSel\)/.test(ui), 'colosseum はじめ / つづき and fighter / partner lists in kana');
  ok(/kana: 'シングル'/.test(ui) && /kana: 'タッグ'/.test(ui), 'せんせき: Single / Tag wins / battles');
  ok(/drawKana\(ctx, 'エラー'/.test(ui) && /drawDm20QuestionEgg\(8\)/.test(ui), 'link error in kana and 2nd-egg slot draws ? Digitama pixel egg');
  ok(/if \(is1997Brick\(\) && kanaApi\(\)\) \{ drawKanaMenu\(\['おん', 'おふ'\]/.test(ui), '1997 lights menu untouched');
}

// ---- Item 8: no DM20 view corner dot
{
  ok(/function drawDm20ViewMark\(\) \{\}/.test(ui), 'the left / right view corner dot is gone');
}

// ---- release
{
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  ok(+((sw.match(/var CACHE = 'digivice-v(\d+)'/) || [])[1]) >= 229, 'cache at least digivice-v229 (v228 was taken by Eric 59b35c7)');
}
console.log('v228 polish batch: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
