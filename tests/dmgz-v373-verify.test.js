#!/usr/bin/env node
'use strict';
// v373: Digital Monster COLOR Godzilla 70th Edition — Puppeteer-confirmed fixes verification:
//   1) 14 self-drawn Godzilla backgrounds replaced with pixel-exact official Humulos PNGs
//   2) 5 new static Link DMC Ver.1-5 backgrounds (dmgz_bg_ver1..5.png) + LINK_DMC_BG_STEPS + STATIC_BGS + migrateState
//   3) Training Phase 1 weapon rightward advance x = Math.min(10, Math.floor((el / 1800) * 10)) + p1_fail captured x
//   4) Official DMC 540 8x8 4-color sun (SUN_540 / SUN_540_PAL) via drawPalSprite
//   5) Official DMC 544 8x8 9-entry skull (SKULL_544 / SKULL_544_PAL), DM20_SKULL_7X8 & SKULL_LOSE_COLOR removed,
//      and 2 Hz 543/544 alternation for home injured skull

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const BG_DIR = path.join(ROOT, 'assets/user-sprites/backgrounds');
const HUMULOS_DIR = '/workspace/dmgz-ref/humulos-bg';

let passed = 0, failed = 0;
function ok(cond, msg) {
  if (cond) passed++;
  else { failed++; console.error('FAIL:', msg); }
}
function eq(a, b, msg) {
  const sa = JSON.stringify(a), sb = JSON.stringify(b);
  if (sa === sb) passed++;
  else { failed++; console.error('FAIL:', msg, 'got=', sa, 'expected=', sb); }
}

const ctx = {
  window: {},
  performance: { now: () => Date.now() },
  console,
  Math,
  Date,
  setTimeout,
  clearTimeout
};
ctx.window = ctx;
for (const rel of [
  'js/lcd-kana.js',
  'js/devices/dmc-godzilla/data.js',
  'js/devices/dmc-godzilla/sprites.js',
  'js/devices/dmc-godzilla/engine.js',
  'js/devices/dmc-godzilla/ui.js'
]) {
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, rel), 'utf8'), ctx, { filename: rel });
}
const E = ctx.DmgzEngine;
const Sp = ctx.DmgzSprites;
const UI = ctx.DmgzUI;
const uiSrc = fs.readFileSync(path.join(ROOT, 'js/devices/dmc-godzilla/ui.js'), 'utf8');
const swSrc = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');

function sha256(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function makeHost(state) {
  const ops = [];
  const items = [];
  let view = 'play', sel = -1, tick = 0;
  return {
    state,
    get view() { return view; },
    setView(v) { view = v; },
    getSel() { return sel; },
    setSel(v) { sel = v; },
    persist() {},
    beep() {},
    toast() {},
    animTick() { return tick; },
    setTick(t) { tick = t; },
    LCD_W: 128, LCD_H: 64, DOT: 4, ANIM_MS: 500, ITEM: 1,
    fx(c) { return c * 4; },
    fy(r) { return r * 4; },
    ctx: {
      fillStyle: '#000',
      clearRect() {},
      fillRect(x, y, w, h) { ops.push({ x, y, w, h, color: this.fillStyle }); }
    },
    blitItem(name, x, y) { items.push({ name, x, y }); },
    ops,
    items
  };
}

console.log('1) Official Humulos background PNGs (14 replaced + 5 new static Link Ver.1-5)');
{
  const expected = [
    ['bg00_day.png',   'dmgz_bg_lv1_day.png',   '9bc6dcb9848b486fc1beced8f8121e2b6f6575fcf6f0734c3f09da3758575089'],
    ['bg00_dusk.png',  'dmgz_bg_lv1_dusk.png',  'aa7abde63bc33b4dc563984e97e54cf5232ca852f31a37403c03794d0f6d621d'],
    ['bg00_night.png', 'dmgz_bg_lv1_night.png', 'abffd846dfe12f377f578fefd253c763212264ff34a0876b02b98085cf970e61'],
    ['bg01_day.png',   'dmgz_bg_lv2_day.png',   '5ebb11975cf2a09c9619843bde9449385ef53bd4caea118df24721b273d06dbe'],
    ['bg01_dusk.png',  'dmgz_bg_lv2_dusk.png',  'ad38c36f20a439c8aa4477da607d91f7caedd70e39f85c797bb4aadcfb5d3300'],
    ['bg01_night.png', 'dmgz_bg_lv2_night.png', '117604c3e635479e86d07394d57a5cd5d21ffaf3c82973ace9ef0481659df66c'],
    ['bg02_day.png',   'dmgz_bg_lv3_day.png',   'be73b3636cf3320cef3e75b38f8ef99e460de4b077442b7ddb3fcc6f38dd1c75'],
    ['bg02_dusk.png',  'dmgz_bg_lv3_dusk.png',  'cd122c78054e6b8f562e28557d63b5006bbb61b5ba055d67bd944dbfdc3230e5'],
    ['bg02_night.png', 'dmgz_bg_lv3_night.png', '3937527761255a75b70274aae7111204f9572f7391418fa7a76f5a15918c6742'],
    ['bg03_day.png',   'dmgz_bg_lv4_day.png',   'fdcb7ddfde114c2aa9981237833cb427873631e2d2ec67acd017d7d4d0f8a692'],
    ['bg03_dusk.png',  'dmgz_bg_lv4_dusk.png',  '57bc49480cdd91ec643809057e785d018d97968b3944419d489425fbf41a9652'],
    ['bg03_night.png', 'dmgz_bg_lv4_night.png', 'dd3edf65368b09577f25bf9d0fee71a70f3f3c2ead78d91ba9abf4915b868be9'],
    ['bg_logo.png',    'dmgz_bg_logo.png',      'a42792f2ae8c5eca39be77bb9996d2c5b538f4b44c4cb4ddb623148d58b17bbd'],
    ['bg_70.png',      'dmgz_bg_70th.png',      '3c286adaf58fc2f61c9cf9882ab49e3b6c014c28850843426f1caf70a68686c8'],
    ['bg_ver1.png',    'dmgz_bg_ver1.png',      '00762dd1b30a16228a86e0e6344706e971ecf53b72e8afc7a1a9fb3a2764a140'],
    ['bg_ver2.png',    'dmgz_bg_ver2.png',      '091b16d4698d2a4ca785ee7620493607ce24a78d5a8df97bbab5420ea32318b2'],
    ['bg_ver3.png',    'dmgz_bg_ver3.png',      '3540d976db5007a4733675ff6e5601356441083af1e9a25dd9fd61d152936e18'],
    ['bg_ver4.png',    'dmgz_bg_ver4.png',      'fc1187f2e120cd93225e3075cd64fc1d84c5ece6f4cec2d3657eddaca9ce8236'],
    ['bg_ver5.png',    'dmgz_bg_ver5.png',      '7990e740dc1e150d814e6d48d253e552e73a85b79cfb1e2bb7e7580239518cf1']
  ];
  for (const [srcName, dstName, expectedSha] of expected) {
    const dstPath = path.join(BG_DIR, dstName);
    ok(fs.existsSync(dstPath), dstName + ' exists');
    const buf = fs.readFileSync(dstPath);
    ok(buf.slice(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])), dstName + ' valid PNG');
    eq([buf.readUInt32BE(16), buf.readUInt32BE(20)], [96, 96], dstName + ' is 96x96');
    eq(sha256(dstPath), expectedSha, dstName + ' is byte-identical to official humulos ' + srcName);
    const srcPath = path.join(HUMULOS_DIR, srcName);
    if (fs.existsSync(srcPath)) {
      ok(buf.equals(fs.readFileSync(srcPath)), dstName + ' matches live ' + srcPath);
    }
  }
  ok(swSrc.includes("backgrounds/dmgz_bg_ver' + gv + '.png"), 'sw.js precaches dmgz_bg_ver1..5.png');
}

console.log('2) Link DMC Ver.1-5 static routing, unlocks, and legacy save migration');
{
  for (let v = 1; v <= 5; v++) {
    const key = 'dmgz_bg_ver' + v;
    eq(Sp.bgFileName(key, 'day'), key + '.png', key + ' day -> static .png');
    eq(Sp.bgFileName(key, 'dusk'), key + '.png', key + ' dusk -> static .png');
    eq(Sp.bgFileName(key, 'night'), key + '.png', key + ' night -> static .png');
  }

  // Old save holding dm1997_v1..v5 in unlockedBgs, activeBg, and backup.gz migrates cleanly
  const legacy = E.defaultState('dmgz_egg_black', { now: 1700000000000 });
  legacy.dmgz.unlockedBgs.dm1997_v1 = true;
  legacy.dmgz.unlockedBgs.dm1997_v3 = true;
  legacy.dmgz.unlockedBgs.dm1997_v5 = true;
  legacy.dmgz.activeBg = 'dm1997_v3';
  legacy.dmgz.backup = { gz: { activeBg: 'dm1997_v2', unlockedBgs: { dm1997_v2: true } } };
  E.migrateState(legacy);
  eq(legacy.dmgz.activeBg, 'dmgz_bg_ver3', 'migrateState maps activeBg dm1997_v3 -> dmgz_bg_ver3');
  ok(legacy.dmgz.unlockedBgs.dmgz_bg_ver1 && legacy.dmgz.unlockedBgs.dmgz_bg_ver3 && legacy.dmgz.unlockedBgs.dmgz_bg_ver5,
    'migrateState maps unlockedBgs dm1997_v1/3/5 -> dmgz_bg_ver1/3/5');
  ok(!legacy.dmgz.unlockedBgs.dm1997_v1 && !legacy.dmgz.unlockedBgs.dm1997_v3 && !legacy.dmgz.unlockedBgs.dm1997_v5,
    'migrateState removes old dm1997_v* keys from unlockedBgs');
  eq(legacy.dmgz.backup.gz.activeBg, 'dmgz_bg_ver2', 'migrateState also migrates backup.gz.activeBg');
  ok(legacy.dmgz.backup.gz.unlockedBgs.dmgz_bg_ver2 && !legacy.dmgz.backup.gz.unlockedBgs.dm1997_v2,
    'migrateState also migrates backup.gz.unlockedBgs');
  eq(UI.backdropFor(legacy).key, 'dmgz_bg_ver3', 'backdropFor serves static dmgz_bg_ver3 after migration');

  // Unmigrated fallback in backdropFor also resolves static dmgz_bg_verN
  const unmig = E.defaultState('dmgz_egg_black', { now: 1700000000000 });
  unmig.dmgz.activeBg = 'dm1997_v4';
  eq(UI.backdropFor(unmig).key, 'dmgz_bg_ver4', 'backdropFor fallback maps unmigrated dm1997_v4 -> dmgz_bg_ver4');
}

console.log('3) Training Phase 1 weapon moves 0->10 and p1_fail draws at captured x');
{
  const mons = [];
  const origBlit = Sp.blit;
  const origShot = Sp.blitShot;
  let fakeNow = 100000;
  const origNow = ctx.performance.now;
  ctx.performance.now = () => fakeNow;
  Sp.blit = function (_ctx, id, frame, x, y, _sc, flip) { mons.push({ id, frame, x, y, flip: !!flip }); return true; };
  Sp.blitShot = function () { return true; };

  try {
    const st = E.defaultState('dmgz_egg_black');
    E.enterForm(st, 'dmgz_agumon', false);
    st.dp = 30; st.strength = 4;
    const h = makeHost(st);
    UI.resetUi();
    UI.startTraining(h);
    const tr = UI._state().train;
    tr.phase = 'p1_wave'; tr.wave = 0; tr.waves[0] = 0;
    tr.phaseAt = fakeNow;

    for (const [el, expX] of [[0, 0], [180, 1], [540, 3], [900, 5], [1260, 7], [1620, 9], [1800, 10], [2000, 10]]) {
      fakeNow = tr.phaseAt + el;
      mons.length = 0;
      UI.draw(h);
      const w = mons.find(m => m.id === 'dmgz_antig_high');
      ok(w && w.x === expX * 4 && w.y === 4,
        'p1_wave high weapon moves to col ' + expX + ' at el=' + el + 'ms (got ' + JSON.stringify(w) + ')');
    }

    // Wrong-lane press at el = 1260ms (col 7): p1_fail draws weapon at captured col 7 (not fixed 2!)
    tr.waves[0] = 1; // ground tank (low = B); pressing A (high) triggers wrong-lane fail
    tr.phaseAt = 200000;
    fakeNow = 200000 + 1260; // x = floor(1260/1800*10) = 7
    UI.pressA(h);
    eq(tr.phase, 'p1_fail', 'wrong-lane press enters p1_fail');
    eq(tr.failWeaponX, 7, 'wrong-lane press captures failWeaponX=7');
    fakeNow += 150;
    mons.length = 0;
    UI.draw(h);
    const failTgt = mons.find(m => m.id === 'dmgz_antig_low');
    ok(failTgt && failTgt.x === 7 * 4 && failTgt.y === 32,
      'p1_fail draws missed target at captured col 7 (got ' + JSON.stringify(failTgt) + ')');
  } finally {
    Sp.blit = origBlit;
    Sp.blitShot = origShot;
    ctx.performance.now = origNow;
  }
}

console.log('4) Official DMC 540 4-color sun & 544 9-entry skull pixel-exact + home 543/544 2 Hz alternation');
{
  const expSunPal = [null, '#ff6900', '#ff9a52', '#f7c6a5', '#ce5500'];
  const expSunGrid = [
    '00001000',
    '01000010',
    '00021000',
    '10231101',
    '00111400',
    '00044000',
    '01000001',
    '00010100'
  ];
  eq(UI.SUN_540_PAL, expSunPal, 'SUN_540_PAL matches official /workspace/dmc-ref/v1/540.png');
  eq(UI.SUN_540, expSunGrid, 'SUN_540 8x8 grid matches official /workspace/dmc-ref/v1/540.png');

  const expSkullPal = [
    null,
    '#9c9eb5', '#c5c2de', '#7b7dc5', '#f7f7ff',
    '#cecaef', '#525573', '#9492c5', '#b5b6d6'
  ];
  const expSkullGrid = [
    '00000000',
    '00122330',
    '01444553',
    '02665663',
    '02552553',
    '07856583',
    '00858570',
    '00505050'
  ];
  eq(UI.SKULL_544_PAL, expSkullPal, 'SKULL_544_PAL matches official /workspace/dmc-ref/v1/544.png');
  eq(UI.SKULL_544, expSkullGrid, 'SKULL_544 8x8 grid matches official /workspace/dmc-ref/v1/544.png');

  // Verify DM20_SKULL_7X8 and SKULL_LOSE_COLOR are completely removed from Godzilla UI source & exports
  ok(!uiSrc.includes('DM20_SKULL_7X8'), 'DM20_SKULL_7X8 completely removed from dmc-godzilla/ui.js');
  ok(!uiSrc.includes('SKULL_LOSE_COLOR'), 'SKULL_LOSE_COLOR completely removed from dmc-godzilla/ui.js');
  ok(!uiSrc.includes('#c8e4ff'), 'video-sampled #c8e4ff completely removed from dmc-godzilla/ui.js');
  ok(typeof UI.DM20_SKULL_7X8 === 'undefined' && typeof UI.SKULL_LOSE_COLOR === 'undefined',
    'removed skull constants not exported on DmgzUI');

  // Verify every pixel of home injured skull on beat 0 (543 ITEMS.skull) vs beat 1 (544 SKULL_544 at col 24, row 0)
  const st = E.defaultState('dmgz_egg_black');
  E.enterForm(st, 'dmgz_godzilla_1954', false);
  st.injured = true;
  const h = makeHost(st);
  const origBlit = Sp.blit;
  Sp.blit = () => true;
  try {
    UI.resetUi();
    h.setTick(0);
    h.ops.length = 0; h.items.length = 0;
    UI.draw(h);
    ok(h.items.some(i => i.name === 'skull' && i.x === 96 && i.y === 0), 'home injured beat 0 renders official 543 ITEMS.skull at (24,0)');

    h.setTick(1);
    h.ops.length = 0; h.items.length = 0;
    UI.draw(h);
    ok(!h.items.some(i => i.name === 'skull'), 'home injured beat 1 does not render 543');
    const skull544Colors = new Set(expSkullPal.filter(Boolean));
    const drawn544 = h.ops.filter(o => skull544Colors.has(o.color) && o.x >= 96 && o.y < 32);
    let expNonZero = 0;
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const idx = parseInt(expSkullGrid[r][c], 10);
        if (idx > 0) {
          expNonZero++;
          ok(drawn544.some(o => o.x === (24 + c) * 4 && o.y === r * 4 && o.color === expSkullPal[idx]),
            'home injured beat 1 pixel (' + c + ',' + r + ') matches 544 color ' + expSkullPal[idx]);
        }
      }
    }
    eq(drawn544.length, expNonZero, 'home injured beat 1 draws exact pixel count of 544 (' + expNonZero + ')');
  } finally {
    Sp.blit = origBlit;
  }
}

console.log('\nGodzilla v373 verification test: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
