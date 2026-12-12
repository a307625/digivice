#!/usr/bin/env node
'use strict';
/**
 * v226 (Eric t332u, iPhone 7 test of v225):
 *  1) DM20 shows all 10 menu icons. The base CSS hides #icon-CONNECT /
 *     #icon-COLOSSEUM / #icon-ALBUM (display:none) and only pen20 un-hid
 *     them, so on DM20 the top-4 (Colosseum) and bottom-3/4 (Album, Connect)
 *     were invisible.
 *  2) DM20's Call icon is the 1997 brick's notification icon graphic.
 *  3) DM20 trains from Baby I (Humulos manual, Bandai 841850 manual: no
 *     stage limit on TRAIN; Wikimon / NHOKO / NamuWiki list none). The egg
 *     cannot. Battle stays Child+. 1997's gate is unchanged.
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const ROOT = path.join(__dirname, '..');
let passed = 0, failed = 0;
function ok(c, m) { if (c) passed++; else { failed++; console.log('  FAIL  ' + m); } }
function eq(a, b, m) { ok(a === b, m + ' (got ' + JSON.stringify(a) + ', expected ' + JSON.stringify(b) + ')'); }
function readPng(f) {
  const b = fs.readFileSync(path.join(ROOT, f));
  let p = 8, w = 0, h = 0, idat = [];
  while (p < b.length) {
    const len = b.readUInt32BE(p), type = b.toString('latin1', p + 4, p + 8);
    if (type === 'IHDR') { w = b.readUInt32BE(p + 8); h = b.readUInt32BE(p + 12); eq(b[p + 16], 8, f + ' 8-bit'); eq(b[p + 17], 6, f + ' RGBA'); eq(b[p + 20], 0, f + ' not interlaced'); }
    if (type === 'IDAT') idat.push(b.slice(p + 8, p + 8 + len));
    p += 12 + len;
  }
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const bpp = 4, stride = w * bpp, out = Buffer.alloc(h * stride);
  for (let y = 0; y < h; y++) {
    const ft = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x++) {
      const v = raw[y * (stride + 1) + 1 + x];
      const a = x >= bpp ? out[y * stride + x - bpp] : 0;
      const up = y ? out[(y - 1) * stride + x] : 0;
      const c = (x >= bpp && y) ? out[(y - 1) * stride + x - bpp] : 0;
      let r = v;
      if (ft === 1) r = v + a; else if (ft === 2) r = v + up; else if (ft === 3) r = v + ((a + up) >> 1);
      else if (ft === 4) { const pp = a + up - c, pa = Math.abs(pp - a), pb = Math.abs(pp - up), pc = Math.abs(pp - c); r = v + (pa <= pb && pa <= pc ? a : (pb <= pc ? up : c)); }
      out[y * stride + x] = r & 255;
    }
  }
  return { w, h, d: out };
}
const css = fs.readFileSync(path.join(ROOT, 'css/style.css'), 'utf8');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
global.window = global;
global.EvolutionData = require('../js/evolution-data.js');
global.Evolution = require('../js/evolution.js');
require('../js/devices/registry.js');
const Engine = require('../js/engine.js');

console.log('1) all 10 DM20 menu icons are visible');
const P = require('../js/devices/dm20/profiles.js');
const L = P.dm20Layout({ aspectW: 1494, aspectH: 1037, lcd: {}, buttons: {} });
const names = L.names_top.concat(L.names_bot);
eq(names.length, 10, '10 icon names');
eq(L.names_top[3], 'COLOSSEUM', 'top-4 is COLOSSEUM');
eq(L.names_bot[2], 'ALBUM', 'bottom-3 is ALBUM');
eq(L.names_bot[3], 'CONNECT', 'bottom-4 is CONNECT');
eq(L.names_bot[4], 'CALL', 'bottom-5 is CALL');
eq(L.icons_top.length, 5, '5 top slots'); eq(L.icons_bot.length, 5, '5 bottom slots');
names.forEach((n) => {
  ok(html.indexOf('id="icon-' + n + '"') >= 0, 'index.html has #icon-' + n);
  const hiddenBase = new RegExp('(^|\\n)#icon-' + n + ' \\{ display: none; \\}').test(css);
  const shownDm20 = new RegExp('\\.device\\[data-model="dm20"\\][^{]*#icon-' + n + '\\b[^{]*\\{ display: block; \\}').test(css) ||
    new RegExp('\\.device\\[data-model="dm20"\\] #icon-' + n + '[,\\s][\\s\\S]{0,200}?\\{ display: block; \\}').test(css);
  ok(!hiddenBase || shownDm20, n + ': not left display:none on DM20 (base hidden=' + hiddenBase + ', dm20 shown=' + shownDm20 + ')');
  const f = 'icons/shell/dm20-icons/' + n.toLowerCase() + '.png';
  const png = readPng(f);
  eq(png.w + 'x' + png.h, '72x60', f + ' size');
  let ink = 0; for (let i = 3; i < png.d.length; i += 4) if (png.d[i] > 128) ink++;
  ok(ink > 300, f + ' is not blank (' + ink + ' ink px)');
  ok(sw.indexOf("'./" + f + "'") >= 0, f + ' precached');
});
ok(/setAttribute\('data-model', d\.family\)/.test(fs.readFileSync(path.join(ROOT, 'js/ui.js'), 'utf8')), 'ui.js sets data-model = family (dm20)');
// 1997 + pen20 CSS untouched
ok(/\.device\[data-model="pen20"\] #icon-CONNECT,/.test(css), 'pen20 rules kept');

console.log('2) DM20 Call icon = the 1997 notification icon');
{
  const c97 = readPng('icons/shell/dm1997-icons/call.png');
  const c20 = readPng('icons/shell/dm20-icons/call.png');
  const ox = (c20.w - c97.w) >> 1, oy = (c20.h - c97.h) >> 1;
  let same = true, outside = 0;
  for (let y = 0; y < c20.h; y++) for (let x = 0; x < c20.w; x++) {
    const i = (y * c20.w + x) * 4;
    const inside = x >= ox && x < ox + c97.w && y >= oy && y < oy + c97.h;
    if (inside) {
      const j = ((y - oy) * c97.w + (x - ox)) * 4;
      for (let k = 0; k < 4; k++) if (c20.d[i + k] !== c97.d[j + k]) same = false;
    } else if (c20.d[i + 3] !== 0) outside++;
  }
  ok(same, 'DM20 call.png pixels = 1997 call.png, centred 1:1 (no scaling)');
  eq(outside, 0, 'nothing else drawn around it');
}

console.log('3) DM20 trains from Baby I; 1997 unchanged');
function dm20Mon(id, egg) {
  const s = Engine.defaultState(1, egg);
  s.mon = id; Engine.applySpeciesCare(s, { setWeight: true });
  s.clockInitialized = true; s.gameTime = 0; s.stageEnteredGame = 0; s.hunger = 4; s.strength = 1; s.weight = 20; s.train = 0;
  s.sleeping = false; s.lights = true; s.clockOffset = 10 * 3600; s.lastReal = Date.now();
  return s;
}
['zuba', 'dra_blue'].forEach((egg) => {
  const d = Engine.defaultState(1, egg); ok(Engine.isDm20(d), egg + ' is DM20');
});
const dm = global.EvolutionData.MONSTERS;
const dm20Baby1 = Object.keys(dm).find((k) => dm[k].stage === 'baby1' && Engine.isDm20(dm20Mon(k, 'dra_blue')));
const dm20Baby2 = 'babydmon';
[[dm20Baby1, 'Baby I'], [dm20Baby2, 'Baby II']].forEach(([id, label]) => {
  ok(!!id && dm[id], label + ' species exists (' + id + ')');
  const s = dm20Mon(id, 'dra_blue');
  ok(Engine.isDm20(s), label + ' is DM20');
  ok(Engine.canTrain(s), label + ' can train on DM20');
  const r = Engine.finishDm20Training(s, 13);
  ok(r.ok, label + ' wall training finishes');
  eq(s.train, 1, label + ' effort counter +1');
  eq(s.strength, 3, label + ' destroyed wall +2 strength');
  const t = dm20Mon(id, 'dra_blue');
  ok(Engine.finishDm20TagTraining(t, 4).ok, label + ' tag training finishes');
  eq(Engine.canBattle(Object.assign(dm20Mon(id, 'dra_blue'), { dp: 8, dpMax: 8 })), false, label + ' still cannot battle');
});
{
  const egg = dm20Mon('dracomon', 'dra_blue'); egg.mon = Object.keys(dm).find((k) => dm[k].stage === 'egg') || 'egg_v1';
  ok(!Engine.canTrain(egg), 'DM20 egg cannot train');
  eq(Engine.finishDm20Training(egg, 13).ok, false, 'DM20 egg wall training refused');
  ok(Engine.canTrain(dm20Mon('dracomon', 'dra_blue')), 'DM20 Rookie still trains');
}
{ // 1997 gate untouched
  const eg = Engine.defaultState(1); 
  ok(Engine.canTrain(Object.assign(Engine.defaultState(1), { mon: 'botamon', stage: undefined })), '1997 Baby I trains (as before)');
  ok(Engine.canTrain(Object.assign(Engine.defaultState(1), { mon: 'koromon' })), '1997 Baby II trains (as before)');
  ok(!Engine.canTrain(eg), '1997 egg cannot train (as before)');
}

console.log('v226 DM20 icons / Call / training: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
