#!/usr/bin/env node
/**
 * v185 (Eric t238u): the real Digital Monster COLOR shows ONE picture over the
 * whole square screen (top icons, 32x16 dots, bottom icons). Eric provided the
 * five day pictures (96x96). Checks:
 *  1) they ship as his art and are wired through manifest "backgrounds";
 *  2) the 1997 shells' screen panel is open (no printed bands or icons);
 *  3) #screen97 draws the picture so its middle 96x48 band lands exactly on
 *     the canvas (1:1, 3 px per dot), edges continued, lights-off = night;
 *  4) the canvas stays clear over the picture; the glass has no bleed then;
 *  5) icons: unselected faint, selected solid black, CALL blinks; DM20 keeps
 *     its printed icons and glow.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const ui = read('js/ui.js'), css = read('css/style.css'), html = read('index.html'), sw = read('sw.js');
let passed = 0, failed = 0;
function ok(c, m) { if (c) passed++; else { failed++; console.log('  FAIL  ' + m); } }
function eq(a, b, m) { ok(a === b, m + ' (got ' + JSON.stringify(a) + ', expected ' + JSON.stringify(b) + ')'); }
function fn(name, prelude) {
  const m = ui.match(new RegExp('function ' + name + '\\([^)]*\\) \\{[\\s\\S]*?\\n  \\}'));
  if (!m) return null;
  // eslint-disable-next-line no-new-func
  return new Function((prelude || '') + m[0] + '; return ' + name + ';')();
}
function pngSize(f) {
  const b = fs.readFileSync(f);
  return b.slice(1, 4).toString() === 'PNG' ? [b.readUInt32BE(16), b.readUInt32BE(20)] : null;
}

console.log('1) Eric\'s COLOR backgrounds via manifest "backgrounds"');
{
  const m = JSON.parse(read('assets/user-sprites/manifest.json'));
  ok(Array.isArray(m.files) && m.files.length > 1000, 'sprite list untouched');
  const set = m.backgrounds && m.backgrounds.dm1997;
  ok(!!set, 'manifest.backgrounds.dm1997 exists');
  for (let v = 1; v <= 5; v++) {
    const e = set && set[String(v)];
    const f = e && (typeof e === 'string' ? e : e.day);
    eq(f, 'backgrounds/dm1997_v' + v + '_day.png', 'Ver.' + v + ' day picture');
    const p = path.join(root, 'assets/user-sprites', f || 'x');
    ok(fs.existsSync(p) && JSON.stringify(pngSize(p)) === '[96,96]', 'Ver.' + v + ' picture is a 96x96 PNG');
    ok(sw.includes("'backgrounds/dm1997_v' + v + '_day.png'"), 'sw precaches the pictures');
  }
  ok(/return BG97_IMG\[ver \+ ':' \+ tod\] \|\| BG97_IMG\[ver \+ ':day'\] \|\| null;/.test(ui), 'dusk / night fall back to the day picture');
}

console.log('2) 1997 shells: whole screen panel open (no printed bands or icons)');
{
  const dir = path.join(root, 'icons/shell');
  const files = [1, 2, 3, 4, 5].map((v) => path.join(dir, 'dm1997-v' + v + '.webp'));
  let res = null;
  try {
    res = JSON.parse(execFileSync('python3', [path.join(__dirname, 'tools/shell-bands.py'), dir, ...files], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }));
  } catch (e) { console.log('  SKIP  python3 + Pillow not available'); }
  if (res) for (let v = 1; v <= 5; v++) {
    const r = res['dm1997-v' + v + '.webp'];
    ok(r && r.holeOpaque === 0 && r.topOpaque === 0 && r.botOpaque === 0, 'Ver.' + v + ': LCD and both icon rows are open (got ' + JSON.stringify(r) + ')');
  }
  ok(/\.screen97 \{[\s\S]*?z-index: 0;/.test(css) && /\.shell-art \{[\s\S]*?z-index: 1;/.test(css), '#screen97 sits under the shell art');
  ok(/<div class="screen97" id="screen97" hidden><canvas><\/canvas><\/div>\s*<img class="shell-art"/.test(html), '#screen97 in the device, before the shell');
}

console.log('3) #screen97: middle band 1:1 on the canvas, edges continued');
{
  ok(typeof fn('updateScreen97', '') === 'function', 'updateScreen97 exists');
  for (const c of [
    { dpr: 2, box: { left: 42.5, top: 273.5, width: 135.5, height: 128.5 }, can: { left: 54, top: 309.5, width: 112, height: 56 } },
    { dpr: 2, box: { left: 124.5, top: 100.5, width: 195, height: 185.5 }, can: { left: 142, top: 153, width: 160, height: 80 } },
    { dpr: 3, box: { left: 10, top: 20, width: 200, height: 190 }, can: { left: 30, top: 70, width: 160, height: 80 } }
  ]) {
    const m = ui.match(/function updateScreen97\(\) \{[\s\S]*?\n  \}/)[0];
    const calls = [];
    const g = { setTransform() {}, clearRect() {}, fillRect(x, y, w, h) { calls.push(['fill', this.fillStyle, x, y, w, h]); }, drawImage() { calls.push(['img'].concat([].slice.call(arguments))); } };
    const cv = { width: 0, height: 0, getContext: () => g };
    const B = { hidden: false, querySelector: () => cv, getBoundingClientRect: () => c.box };
    const S = { getBoundingClientRect: () => c.can };
    const I = { naturalWidth: 96, naturalHeight: 96 };
    // eslint-disable-next-line no-new-func
    const f = new Function('B', 'S', 'I', 'dark', 'var lastScreen97Key = ""; var NIGHT = "#10141c"; var LCD_H = 64; var BG97_CROP = { y: 24 / 96, h: 48 / 96 };' +
      'var lcdFit = {}; var window = { devicePixelRatio: ' + c.dpr + ' }; function $(id) { return id === "screen97" ? B : S; }' +
      'function is1997Brick() { return true; } function backdropVersion() { return 1; } function bg97TimeOfDay() { return "day"; }' +
      'function lcdGlassDark() { return dark; } function bg97Image() { return { img: I }; } function card97Canvas() { return null; }' + m + '; return updateScreen97;')(B, S, I, false);
    f();
    const d = c.dpr, dx = Math.round((c.can.left - c.box.left) * d), dy = Math.round((c.can.top - c.box.top) * d), dw = c.can.width * d, dh = c.can.height * d;
    const main = calls.find((k) => k[0] === 'img' && k[1] === I && k[4] === 96);
    ok(!!main, 'whole picture drawn');
    if (main) {
      const [, , sx, sy, sw, sh, X, Y, Wd, Ht] = main;
      ok(sx === 0 && sy === 0 && sw === 96 && sh === 96, 'source = the whole 96x96 picture');
      eq(X, dx, 'picture left = canvas left');
      eq(Wd, dw, 'picture width = canvas width (32 dots = 96 px)');
      ok(Math.abs(Y + 24 * dh / 48 - dy) < 1e-9, 'picture row 24 lands on the canvas top (dot row 0)');
      ok(Math.abs(Ht - 2 * dh) < 1e-9, 'picture height = 2 x canvas height (rows 0-23 and 72-95 behind the icons)');
    }
    eq(cv.width, Math.round(c.box.width * d), 'backdrop buffer in device px');
    const side = calls.filter((k) => k[0] === 'img' && k[1] === I && k[4] === 1).length;
    ok(side >= 1, 'side strips continue the picture edge columns');
    ok(calls.some((k) => k[0] === 'fill' && /rgba\(20, 30, 20, 0\.05\)/.test(k[1])), 'canvas scanlines continue over the picture');
    // lights off
    const calls2 = [];
    const g2 = { setTransform() {}, clearRect() {}, fillRect(x, y, w, h) { calls2.push([this.fillStyle, w, h]); }, drawImage() { calls2.push(['img']); } };
    const B2 = { hidden: false, querySelector: () => ({ width: 0, height: 0, getContext: () => g2 }), getBoundingClientRect: () => c.box };
    // eslint-disable-next-line no-new-func
    new Function('B', 'S', 'I', 'dark', 'var lastScreen97Key = ""; var NIGHT = "#10141c"; var LCD_H = 64; var BG97_CROP = { y: 24 / 96, h: 48 / 96 };' +
      'var lcdFit = {}; var window = { devicePixelRatio: ' + c.dpr + ' }; function $(id) { return id === "screen97" ? B : S; }' +
      'function is1997Brick() { return true; } function backdropVersion() { return 1; } function bg97TimeOfDay() { return "day"; }' +
      'function lcdGlassDark() { return dark; } function bg97Image() { return { img: I }; } function card97Canvas() { return null; }' + m + '; return updateScreen97;')(B2, S, I, true)();
    ok(calls2.length === 1 && calls2[0][0] === '#10141c', 'lights off: the whole screen is the night glass');
  }
}

console.log('4) canvas clear over the picture; no separate band / bleed');
{
  ok(/if \(up && lcdFit\) \{[\s\S]*?ctx\.clearRect\(0, 0, LCD_W, LCD_H\);\s*return;/.test(ui), 'draw1997Backdrop clears the glass when the picture is shown');
  ok(/win\.classList\.toggle\('has-fullbg', !!up\);\s*updateScreen97\(\);\s*if \(up\) return;/.test(ui), 'no bleed gradient over the picture');
  const iFull = css.indexOf('.lcd-window.has-fullbg {'), iBleed = css.indexOf('.lcd-window.has-bleed {'), iDark = css.indexOf('.lcd-window.is-dark {');
  ok(iFull > iBleed && iDark > iFull && /\.lcd-window\.has-fullbg \{\s*background: transparent;/.test(css), 'glass transparent over the picture; lights-off still wins');
  ok(/lastScreen97Key = '';\s*try \{ if \(state && canvas\) draw\(\); \} catch/.test(ui), 'a picture that loads late repaints at once');
  ok(/placeScreen97\(\);/.test(ui) && /function placeScreen97\(\)/.test(ui), 'backdrop box snapped to device pixels on layout');
}

console.log('5) icons: faint when not selected, black when selected, CALL blinks');
{
  ok(/\.face-icon \.icon97 \{[\s\S]*?opacity: 0\.32;\s*filter: invert\(1\);/.test(css), 'unselected: faint pale ghost (photo)');
  ok(/\.face-icon\.glyph97\.on \.icon97 \{ opacity: 1; filter: none; \}/.test(css), 'selected: solid black');
  ok(/\.face-icon\.glyph97\.call-blink \.icon97 \{ animation: glyph97blink 1s steps\(1\) infinite; \}/.test(css), 'CALL blinks at 2 Hz');
  ok(/\.face-icon\.glyph97\.on,\s*\.face-icon\.glyph97\.call-blink \{\s*background: transparent;\s*box-shadow: none;/.test(css), 'no yellow glow on 1997');
  ok(/renderGlyph97\(!!\(dev && dev\.family === 'dm1997'\)\);/.test(ui), 'glyphs only on the 1997 shells (DM20 keeps its printed icons + glow)');
  ok(/el\.setAttribute\('data-selected', lit \? '1' : '0'\);/.test(ui), 'data-selected mirrors .on');
  for (const n of ['status', 'feed', 'train', 'battle', 'flush', 'light', 'medic', 'call']) {
    ok(fs.existsSync(path.join(root, 'icons/shell/dm1997-icons', n + '.png')), n + ' glyph exists');
    ok(sw.includes("'./icons/shell/dm1997-icons/" + n + ".png'"), n + ' glyph precached');
  }
  // updateIcons: only the current icon gets .on
  const m = ui.match(/function updateIcons\(\) \{[\s\S]*?\n  \}/);
  ok(!!m, 'updateIcons found');
  if (m) {
    const els = ['STATUS', 'FEED', 'TRAIN', 'BATTLE', 'FLUSH', 'LIGHT', 'MEDIC', 'CALL'].map((id) => {
      const cls = new Set(); const attrs = {};
      return { id, cls, attrs, getAttribute: (k) => (k === 'data-icon' ? id : attrs[k]), setAttribute: (k, v) => { attrs[k] = v; }, classList: { toggle: (c, on) => (on ? cls.add(c) : cls.delete(c)), remove: (c) => cls.delete(c) } };
    });
    // eslint-disable-next-line no-new-func
    const up = new Function('els', 'v', 's', 'var view = v, sel = s; var document = { querySelectorAll: function () { return els; } };' +
      'function selectable() { return ["STATUS", "FEED", "TRAIN", "BATTLE", "FLUSH", "LIGHT", "MEDIC"]; } function isPendulum() { return false; }' +
      'function isCalling() { return false; } function battleHoldAlerts() { return false; }' + m[0] + '; return updateIcons;');
    up(els, 'play', -1)();
    ok(els.every((e) => !e.cls.has('on') && e.attrs['data-selected'] === '0'), 'no cursor: every icon faint');
    up(els, 'play', 2)();
    ok(els.filter((e) => e.cls.has('on')).map((e) => e.id).join() === 'TRAIN' && els[2].attrs['data-selected'] === '1', 'cursor on TRAIN: only TRAIN black');
    up(els, 'train', -1)();
    ok(els.filter((e) => e.cls.has('on')).map((e) => e.id).join() === 'TRAIN', 'training screen: TRAIN black');
  }
}
console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
