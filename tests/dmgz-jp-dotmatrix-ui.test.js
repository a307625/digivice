#!/usr/bin/env node
/**
 * Digital Monster COLOR Godzilla 70th Edition — Japanese Dot-Matrix LCD UI Regression Test (v340):
 *  - Verifies zero ctx.fillText / monospace / dark-blue web panel usage in js/devices/dmc-godzilla/ui.js
 *  - Verifies exact 6-page パラメーター order (age -> hunger -> strength -> gcells -> dp -> win; no name/bg)
 *  - Verifies 4-stage rolling 14-bar Gサイボウ meter (Lv1..Lv4 boundaries + every-5-bars ticks [0,11,21,30])
 *  - Verifies アルバム real-hardware behavior (no name marquee, A cycles + resets cut-in, B toggles 32x16 Cut-in, C returns)
 *  - Verifies long-press C Settings menu (ハイケイ / アカルサ / オンリョウ) isolated inside DmgzUI
 *  - Verifies all 34 monster Japanese names (nameJp) render with 100% dot-matrix glyph coverage
 *  - Verifies Green Monster Meat is strictly isolated in DmgzUI without modifying shared VpetItems.ITEMS.meat
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
let passed = 0, failed = 0;
function ok(c, m) { if (c) passed++; else { failed++; console.error('  FAIL:', m); } }
function eq(a, b, m) {
  const sa = JSON.stringify(a), sb = JSON.stringify(b);
  ok(sa === sb, m + (sa === sb ? '' : ' (got ' + sa + ', expected ' + sb + ')'));
}

global.window = global;
const K = require(path.join(ROOT, 'js/lcd-kana.js'));
const Items = require(path.join(ROOT, 'js/items.js'));
const D = require(path.join(ROOT, 'js/devices/dmc-godzilla/data.js'));
const E = require(path.join(ROOT, 'js/devices/dmc-godzilla/engine.js'));
const UI = require(path.join(ROOT, 'js/devices/dmc-godzilla/ui.js'));

console.log('1) Static checks: zero fillText / monospace / dark web panels / strict ES5');
{
  const src = fs.readFileSync(path.join(ROOT, 'js/devices/dmc-godzilla/ui.js'), 'utf8');
  ok(!/ctx\.fillText\s*\(/.test(src), 'dmc-godzilla/ui.js has zero ctx.fillText() calls');
  ok(!/px monospace/.test(src), 'dmc-godzilla/ui.js has zero monospace font strings');
  ok(!/rgba\(\s*14\s*,\s*18\s*,\s*28/.test(src), 'dmc-godzilla/ui.js removed dark-blue web panel fill');
  ok(!/\blet\b|\bconst\b|=>|`/.test(src), 'dmc-godzilla/ui.js remains strict ES5');
  ok(!/'PROT -4G'|'MEAT'|'LIGHT ON'|'QUEST'|'G-LV/.test(src), 'old English menu strings removed');
  ok(!/function drawNameMarquee\b/.test(src), 'drawNameMarquee removed from Status/Album per JP real hardware');
  eq(UI.STATUS_PAGES, ['age', 'hunger', 'strength', 'gcells', 'dp', 'win'],
    'パラメーター has exact 6 real-hardware pages in order (gcells before dp, no name/bg)');
  eq(UI.GCELL_METER_TICKS, [0, 10, 20, 30], 'Gサイボウ top ticks sit at both corners and above the 5th / 10th bar ([0, 10, 20, 30])');
  eq(UI.SETTINGS_ITEMS, ['ハイケイ', 'アカルサ', 'オンリョウ', 'デンゲン'], 'Settings menu exposes 4 items (page 1: ハイケイ/アカルサ/オンリョウ, page 2: デンゲン)');
  eq(UI.SETTINGS_HOLD_MS, 2000, 'Long-press C threshold is ~2 seconds (2000 ms)');
}

console.log('2) Isolation: Green Monster Meat is exclusive to Godzilla; shared ITEMS.meat untouched');
{
  eq(Items.ITEMS.meat.src, 'official-dmc-v1-526', 'shared VpetItems.ITEMS.meat src untouched');
  ok(Items.ITEMS.meat.pal.includes('#bd5510ff'), 'shared VpetItems.ITEMS.meat keeps reddish-brown meat color');
  ok(Array.isArray(UI.GREEN_MEAT_PAL) && UI.GREEN_MEAT_PAL.includes('#2ea878'), 'DmgzUI defines vivid green monster meat palette');
  for (const stg of ['full', 'half', 'small', 'bone']) {
    ok(Array.isArray(UI.GREEN_MEAT_FRAMES[stg]) && UI.GREEN_MEAT_FRAMES[stg].length === 8,
      'DmgzUI.GREEN_MEAT_FRAMES.' + stg + ' is 8x8');
  }
}

console.log('3) 100% dot-matrix glyph coverage for all 34 Godzilla nameJp strings & Japanese UI labels');
{
  for (const m of D.MONSTER_LIST) {
    const w = UI.dotTextWidth(m.nameJp, 1);
    ok(w > 0, m.id + ' nameJp (' + m.nameJp + ') has non-zero dot width (' + w + ')');
    for (const ch of m.nameJp) {
      if (ch === ' ' || /[A-Za-z0-9]/.test(ch)) continue;
      const supported = K.has(ch) || !!UI.EXTRA_GLYPHS[ch];
      ok(supported, 'glyph "' + ch + '" in ' + m.nameJp + ' is covered by LcdKana or DmgzUI.EXTRA_GLYPHS');
    }
  }
  for (const label of ['パラメーター', 'アルバム', 'ステージ', 'コールド', 'はいけい', 'ハイケイ', 'アカルサ', 'オンリョウ', 'オン', 'オフ', 'ロゴ', 'エサ', 'プロテイン']) {
    ok(UI.dotTextWidth(label) > 0, 'Japanese UI label "' + label + '" resolves cleanly');
  }
}

console.log('4) Gサイボウ 4-stage rolling 14-bar meter math & color boundaries');
{
  const B = UI.GCELL_COLORS.blue;
  const Y = UI.GCELL_COLORS.yellow;
  const R = UI.GCELL_COLORS.red;
  const rep = (c, n) => Array(n).fill(c);

  // Boundary rule (Bandai manual p.11 満タン -> メーターの続き): at 112 / 232 / 352 the meter shows the
  // previous level FULL (14 bars). It stays full until the first cell of the next level is earned
  // (+12 pts), then the continuation starts at 4 carried bars + 1. `tier` (level for backgrounds /
  // evolution, same as data.gCellsTier) still switches exactly at 112 / 232 / 352.
  const cases = [
    [0, 1, 1, []],
    [8, 1, 1, rep(B, 1)],
    [104, 1, 1, rep(B, 13)],
    [111, 1, 1, rep(B, 13)],
    [112, 2, 1, rep(B, 14)],                       // Lv1 満タン: 14 Blue
    [124, 2, 2, rep(B, 4).concat(rep(Y, 1))],      // continuation starts: 4 Blue + 1 Yellow
    [231, 2, 2, rep(B, 4).concat(rep(Y, 9))],
    [232, 3, 2, rep(B, 4).concat(rep(Y, 10))],     // Lv2 満タン: 4 Blue + 10 Yellow
    [244, 3, 3, rep(Y, 4).concat(rep(R, 1))],      // continuation: 4 Yellow + 1 Red
    [351, 3, 3, rep(Y, 4).concat(rep(R, 9))],
    [352, 4, 3, rep(Y, 4).concat(rep(R, 10))],     // Lv3 満タン: 4 Yellow + 10 Red
    [364, 4, 4, rep(R, 5)],                        // continuation: 4 Red + 1 Red
    [471, 4, 4, rep(R, 13)],
    [472, 4, 4, rep(R, 14)]                        // MAX: 14 Red
  ];
  for (const [pts, tier, page, bars] of cases) {
    eq(UI.gCellMeterSlots(pts), { tier, page, count: bars.length, bars },
      pts + ' G-Cells -> tier ' + tier + ', meter page ' + page + ', ' + bars.length + ' bars');
    eq(UI.gCellMeterSlots(pts).tier, D.gCellsTier(pts), pts + ' G-Cells meter tier matches data.gCellsTier (level logic unchanged)');
  }
  // Real Lv3 close-up (iB6qfXZjFYc ~05:44) shows 4 Yellow + 8 Red
  eq(UI.gCellMeterSlots(330).bars, rep(Y, 4).concat(rep(R, 8)), '330 G-Cells reproduces real Lv3 frame (4 Yellow + 8 Red)');
  // nhoko 黄の９ = 4 Blue + 9 Yellow
  eq(UI.gCellMeterSlots(220).bars, rep(B, 4).concat(rep(Y, 9)), '220 G-Cells reproduces nhoko 黄の９ (4 Blue + 9 Yellow)');
  // Meter never shrinks while G-Cells rise
  let prevTotal = -1, monotonic = true;
  for (let p = 0; p <= 472; p++) {
    const sl = UI.gCellMeterSlots(p);
    const total = sl.page === 1 ? sl.count : 14 + (sl.page - 2) * 10 + (sl.count - 4);
    if (total < prevTotal) monotonic = false;
    prevTotal = total;
  }
  ok(monotonic, 'G-Cell meter fill never goes backwards across 0..472');
  eq(UI.gCellMeterBars(472), 14, 'gCellMeterBars(472) === 14');
}

console.log('5) Live runtime render audit across every screen & navigation flow');
{
  function makeHost(state) {
    let view = 'play';
    let sel = -1;
    let tick = 1;
    let soundOn = true;
    const ops = [];
    const ctx = {
      fillStyle: '#000',
      clearRect(x, y, w, h) { ops.push(['clear', x, y, w, h]); },
      fillRect(x, y, w, h) { ops.push(['rect', x, y, w, h, this.fillStyle]); },
      strokeRect() { ops.push(['ERR_strokeRect']); },
      fillText(s) { ops.push(['ERR_fillText', s]); },
      drawImage() {}, save() {}, restore() {}, translate() {}, scale() {},
      beginPath() {}, rect() {}, clip() {}
    };
    const host = {
      state, ops,
      get view() { return view; },
      setView(v) { view = v; },
      getSel() { return sel; },
      setSel(v) { sel = v; },
      setTick(t) { tick = t; },
      ctx, LCD_W: 128, LCD_H: 64, DOT: 4, ITEM: 4, ANIM_MS: 500,
      fx: (c) => c * 4, fy: (r) => r * 4,
      blitItem(name, x, y) { ops.push(['item', name, x, y]); },
      items: () => Items,
      animTick: () => tick,
      persist() {},
      isSoundOn: () => soundOn,
      setSoundOn(v) { soundOn = !!v; },
      returnToFoodSoon() {}
    };
    return host;
  }

  // Install lightweight DmgzSprites spy to verify 16x16 sprite vs 32x16 Cut-in blits
  const sprCalls = [];
  const origSprites = global.DmgzSprites;
  global.DmgzSprites = {
    isLoaded: () => true,
    load() {},
    blit(ctx, id, frame, x, y) { sprCalls.push(['blit', id, frame, x, y]); return true; },
    blitCutin(ctx, id, x, y) { sprCalls.push(['cutin', id, x, y]); return true; },
    blitShot(ctx, name, x, y) { sprCalls.push(['shot', name, x, y]); return true; }
  };

  function renderAndCheck(host, label, expectWash) {
    host.ops.length = 0;
    UI.draw(host);
    const fillTextOps = host.ops.filter((o) => o[0] === 'ERR_fillText');
    const strokeOps = host.ops.filter((o) => o[0] === 'ERR_strokeRect');
    eq(fillTextOps.length, 0, label + ' emits zero fillText calls');
    eq(strokeOps.length, 0, label + ' emits zero strokeRect calls');
    const hasWash = host.ops.some((o) => o[0] === 'rect' && o[3] === 128 && o[4] === 64 && String(o[5]).indexOf('rgba(248, 250, 252') === 0);
    if (typeof expectWash === 'boolean') {
      eq(hasWash, expectWash, label + (expectWash ? ' uses translucent light wash' : ' renders directly on transparent COLOR glass'));
    }
    return host.ops.slice();
  }

  UI.resetUi();
  const st = E.defaultState('dmgz_egg_black');
  E.enterForm(st, 'dmgz_godzilla_1954', false);
  st.dmgz.gCells = 420;
  st.dmgz.questCleared.area1 = true;
  const host = makeHost(st);

  // Clock view & Clock SET
  host.setView('clock');
  renderAndCheck(host, 'clock view', false);
  UI.maybeChord(host, true, true);
  ok(UI._state().clockSet.on, 'A+C enters clock SET mode');
  renderAndCheck(host, 'clock SET mode', false);
  UI.pressC(host);
  ok(!UI._state().clockSet.on, 'C commits clock SET');

  // Status sub-menu -> パラメーター (exact 6 pages) -> C back to sub-menu -> アルバム (A/B Cut-in/C) -> C play
  host.setView('play');
  host.setSel(0);
  UI.pressB(host);
  eq([host.view, UI._state().statusSub, UI._state().statusPage], ['status', 'menu', 0], 'STATUS opens パラメーター/アルバム sub-menu');
  renderAndCheck(host, 'status sub-menu', false);
  UI.pressB(host);
  eq([UI._state().statusSub, UI._state().statusPage], ['params', 0], 'B on パラメーター enters params page 0 (age)');
  st.dmgz.gCells = 244; // Lv3: 4 yellow + 1 red
  for (let p = 0; p < UI.STATUS_PAGES.length; p++) {
    const ops = renderAndCheck(host, 'status param ' + UI.STATUS_PAGES[p], false);
    if (UI.STATUS_PAGES[p] === 'gcells') {
      const tickCols = ops.filter((o) => o[0] === 'rect' && o[2] === 9 * 4 && o[3] === 4 && o[4] === 4 && o[5] === '#1a1c16')
        .map((o) => o[1] / 4);
      eq(tickCols, [0, 10, 20, 30], 'Gサイボウ draws raised ticks at cols [0, 10, 20, 30] on row 9');
      const barCols = ops.filter((o) => o[0] === 'rect' && o[2] === 12 * 4 && o[3] === 4 && o[4] === 8).map((o) => o[1] / 4);
      ok(barCols[4] === 10, 'middle tick col 10 sits directly above the 5th bar');
      ok(tickCols.every((c) => c === 0 || c === 30 || c === 2 + 4 * 2 || c === 2 + 9 * 2), 'middle ticks align with bar 5 (col 10) and bar 10 (col 20)');
      const barOps = ops.filter((o) => o[0] === 'rect' && o[2] === 12 * 4 && o[3] === 4 && o[4] === 8);
      eq(barOps.map((o) => o[5]), [
        UI.GCELL_COLORS.yellow, UI.GCELL_COLORS.yellow, UI.GCELL_COLORS.yellow, UI.GCELL_COLORS.yellow,
        UI.GCELL_COLORS.red
      ], 'Gサイボウ at 244 pts renders 4 yellow + 1 red bars');
    }
    UI.pressA(host);
  }
  eq(UI._state().statusPage, 0, '6 A presses cycle cleanly through all 6 パラメーター pages back to page 0');

  // Spot-check Lv2 (124 pts) and Lv4 (472 pts) live draws on gcells page (index 3)
  UI.pressA(host); UI.pressA(host); UI.pressA(host); // age -> hunger -> strength -> gcells
  eq(UI.STATUS_PAGES[UI._state().statusPage], 'gcells', 'page index 3 is gcells (before dp)');
  st.dmgz.gCells = 124;
  {
    const opsLv2 = renderAndCheck(host, 'gcells Lv2 (124)', false);
    const barOps = opsLv2.filter((o) => o[0] === 'rect' && o[2] === 12 * 4 && o[3] === 4 && o[4] === 8);
    eq(barOps.map((o) => o[5]), [
      UI.GCELL_COLORS.blue, UI.GCELL_COLORS.blue, UI.GCELL_COLORS.blue, UI.GCELL_COLORS.blue,
      UI.GCELL_COLORS.yellow
    ], 'Gサイボウ at 124 pts renders 4 blue + 1 yellow bars');
  }
  st.dmgz.gCells = 472;
  {
    const opsLv4 = renderAndCheck(host, 'gcells Lv4 (472)', false);
    const barOps = opsLv4.filter((o) => o[0] === 'rect' && o[2] === 12 * 4 && o[3] === 4 && o[4] === 8);
    eq(barOps.length, 14, 'Gサイボウ at 472 pts renders full 14 bars');
    ok(barOps.every((o) => o[5] === UI.GCELL_COLORS.red), 'Gサイボウ at 472 pts renders all 14 bars in Red');
  }

  UI.pressC(host);
  eq(UI._state().statusSub, 'menu', 'C from params returns to パラメーター/アルバム sub-menu');
  UI.pressA(host);
  eq(UI._state().statusPage, 1, 'A moves cursor to アルバム');
  UI.pressB(host);
  eq([UI._state().statusSub, UI._state().albumIdx, UI._state().albumCutin], ['album', 0, false],
    'B opens アルバム at index 0 in 16x16 sprite mode');

  // Add a second raised monster (dmgz_agumon) so we can test cycling ONLY raised monsters (skipping unraised)
  st.dmgz.album.dmgz_agumon = true;
  const raisedIds = UI.raisedAlbumList(st).map((m) => m.id);
  eq(raisedIds.length, 2, 'raisedAlbumList contains only the 2 raised monsters');
  ok(raisedIds.includes('dmgz_agumon') && raisedIds.includes('dmgz_godzilla_1954'),
    'raisedAlbumList contains dmgz_agumon and dmgz_godzilla_1954 and skips all unraised');

  // Index 0 renders first raised monster + right black arrow, ZERO left-side index/total numbers, ZERO name marquee
  sprCalls.length = 0;
  const albOps = renderAndCheck(host, 'status album raised sprite + right arrow', false);
  const albInkRects = albOps.filter((o) => o[0] === 'rect' && o[5] === '#1a1c16');
  ok(albInkRects.length > 0 && albInkRects.every((o) => o[1] >= 25 * 4),
    'アルバム draws right arrow at col >= 25 with zero left-side index/total numbers and zero ?');
  ok(sprCalls.some((c) => c[0] === 'blit' && c[1] === raisedIds[0] && c[3] === 8 * 4 && c[4] === 0),
    'アルバム draws centered 16x16 sprite of first raised monster at (8, 0)');

  // A cycles to second raised monster, then wraps directly back to first (never shows unraised)
  UI.pressA(host);
  eq([UI._state().albumIdx, UI._state().albumCutin], [1, false], 'A advances to 2nd raised monster');
  sprCalls.length = 0;
  renderAndCheck(host, 'status album 2nd raised sprite', false);
  ok(sprCalls.some((c) => c[0] === 'blit' && c[1] === raisedIds[1] && c[3] === 8 * 4 && c[4] === 0),
    'アルバム draws 2nd raised monster (' + raisedIds[1] + ')');

  // B toggles 32x16 Cut-in on raised monster
  UI.pressB(host);
  eq(UI._state().albumCutin, true, 'B on raised monster toggles albumCutin = true');
  sprCalls.length = 0;
  renderAndCheck(host, 'status album Cut-in view', false);
  ok(sprCalls.some((c) => c[0] === 'cutin' && c[1] === raisedIds[1]),
    'アルバム Cut-in invokes DmgzSprites.blitCutin(' + raisedIds[1] + ')');

  // B again toggles back to 16x16 sprite
  UI.pressB(host);
  eq(UI._state().albumCutin, false, 'second B press returns from Cut-in to 16x16 sprite');

  // A while in Cut-in wraps to 0 (first raised monster) AND resets albumCutin to false
  UI.pressB(host);
  eq(UI._state().albumCutin, true, 're-enter Cut-in before testing A reset');
  UI.pressA(host);
  eq([UI._state().albumIdx, UI._state().albumCutin], [0, false],
    'A while in Cut-in wraps across raised monsters only and resets albumCutin = false');

  // Edge case: empty album draws no wash, without '?' or crash, and B does not enter Cut-in
  const savedAlbum = st.dmgz.album;
  st.dmgz.album = {};
  const emptyAlbOps = renderAndCheck(host, 'status album empty edge case', false);
  eq(emptyAlbOps.filter((o) => o[0] === 'rect' && o[5] === '#1a1c16').length, 0,
    'empty album draws zero ink pixels (no ? or numbers)');
  UI.pressB(host);
  eq(UI._state().albumCutin, false, 'B on empty album does not enter Cut-in');
  st.dmgz.album = savedAlbum;

  // C from Cut-in resets albumCutin and returns to パラメーター / アルバム sub-menu
  UI.pressB(host);
  eq(UI._state().albumCutin, true, 'enter Cut-in before testing C exit');
  UI.pressC(host);
  eq([UI._state().statusSub, UI._state().statusPage, UI._state().albumCutin], ['menu', 1, false],
    'C from album resets albumCutin and returns to sub-menu on アルバム');
  UI.pressC(host);
  eq(host.view, 'play', 'C from sub-menu returns to play');

  // Long-press C Settings menu (ハイケイ / アカルサ / オンリョウ)
  st.dmgz.unlockedBgs.dmgz_bg_logo = true;
  st.dmgz.unlockedBgs.dmgz_bg_70th = true;
  ok(UI.openSettings(host), 'openSettings opens Godzilla Settings menu');
  eq([host.view, UI._state().settingsSub, UI._state().settingsSel], ['settings', 'menu', 0],
    'Settings opens at menu item 0 (ハイケイ)');
  renderAndCheck(host, 'settings menu (ハイケイ/アカルサ)', false);
  // Page 1 shows all 3 rows simultaneously at integer dot rows (y = 0, 6, 11 -> pixel rows 0, 24, 44)
  const menuP1Ops = renderAndCheck(host, 'settings menu page 1 (3 rows)', false);
  ok(menuP1Ops.some((o) => o[0] === 'rect' && o[2] === 0 && o[5] === '#1a1c16'), 'Settings page 1 draws row 1 (ハイケイ) at y=0');
  ok(menuP1Ops.some((o) => o[0] === 'rect' && o[2] === 24 && o[5] === '#1a1c16'), 'Settings page 1 draws row 2 (アカルサ) at y=24');
  ok(menuP1Ops.some((o) => o[0] === 'rect' && o[2] === 44 && o[5] === '#1a1c16'), 'Settings page 1 draws row 3 (オンリョウ) at y=44');

  // ハイケイ sub-view: transparent background + right arrow only (no wash, no text on left)
  UI.pressB(host);
  eq(UI._state().settingsSub, 'bg', 'B opens ハイケイ sub-view');
  const bgOps = renderAndCheck(host, 'settings ハイケイ sub-view (no wash, no text)', false);
  const bgInkRects = bgOps.filter((o) => o[0] === 'rect' && o[5] === '#1a1c16');
  ok(bgInkRects.length > 0 && bgInkRects.every((o) => o[1] >= 25 * 4), 'ハイケイ sub-view draws only right arrow (col >= 25), zero text');
  eq(st.dmgz.activeBg, 'gcell', 'initial activeBg is gcell');
  UI.pressA(host);
  eq(st.dmgz.activeBg, 'dmgz_bg_ocean_floor', 'A in ハイケイ cycles to default-unlocked dmgz_bg_ocean_floor');
  UI.pressA(host);
  eq(st.dmgz.activeBg, 'dmgz_bg_logo', 'A in ハイケイ cycles next to dmgz_bg_logo');
  UI.pressB(host);
  eq(UI._state().settingsSub, 'menu', 'B in ハイケイ confirms selection and returns to Settings menu');
  eq(st.dmgz.activeBg, 'dmgz_bg_logo', 'confirmed activeBg persists');
  // Re-enter, preview next, cancel with C restores previous bg
  UI.pressB(host);
  UI.pressA(host);
  eq(st.dmgz.activeBg, 'dmgz_bg_70th', 'A cycles preview to dmgz_bg_70th');
  UI.pressC(host);
  eq(UI._state().settingsSub, 'menu', 'C returns from ハイケイ to Settings menu');
  eq(st.dmgz.activeBg, 'dmgz_bg_logo', 'C cancels preview and restores previous activeBg');

  UI.pressA(host); // sel -> 1 (アカルサ)
  UI.pressB(host);
  eq(UI._state().settingsSub, 'bright', 'B opens アカルサ sub-view');
  UI.pressA(host);
  eq(UI._state().brightnessLv, 1, 'A in アカルサ cycles brightness 5 -> 1');
  renderAndCheck(host, 'settings アカルサ sub-view', false);
  // Restore brightness to 5 before later exact-color assertions, then confirm with B
  UI.pressA(host); UI.pressA(host); UI.pressA(host); UI.pressA(host);
  eq(UI._state().brightnessLv, 5, 'brightness restored to 5');
  UI.pressB(host);
  eq([host.view, host.getSel(), UI._state().settingsSub, UI._state().brightnessLv], ['play', -1, 'menu', 5],
    'B in アカルサ confirms brightness and returns to play with sel=-1');

  UI.openSettings(host);
  UI.pressA(host); UI.pressA(host); // sel -> 2 (オンリョウ)
  renderAndCheck(host, 'settings menu page 1 (cursor on オンリョウ)', false);
  UI.pressB(host);
  eq(UI._state().settingsSub, 'sound', 'B opens オンリョウ sub-view');
  eq(UI._state().soundLv, 2, 'soundLv defaults to 2 (大)');
  renderAndCheck(host, 'settings オンリョウ sub-view (大)', false);
  UI.pressA(host);
  eq(UI._state().soundLv, 1, 'A cycles オンリョウ 2 (大) -> 1 (中)');
  eq(host.isSoundOn(), true, 'A preview does not change host sound');
  renderAndCheck(host, 'settings オンリョウ sub-view (中)', false);
  UI.pressA(host);
  eq(UI._state().soundLv, 0, 'A cycles オンリョウ 1 (中) -> 0 (オフ)');
  eq(host.isSoundOn(), true, 'A preview of オフ keeps host sound untouched until B confirms');
  renderAndCheck(host, 'settings オンリョウ sub-view (オフ)', false);
  UI.pressA(host);
  eq(UI._state().soundLv, 2, 'A cycles オンリョウ 0 (オフ) -> 2 (大)');
  eq(host.isSoundOn(), true, 'host sound stays on');
  UI.pressB(host);
  eq([host.view, host.getSel(), UI._state().settingsSub], ['play', -1, 'menu'],
    'B confirms オンリョウ and returns to play with sel=-1');

  // Page 2: デンゲン (sel -> 3), B blanks LCD after saving, any key wakes back to play
  UI.openSettings(host);
  UI.pressA(host); UI.pressA(host); UI.pressA(host);
  eq(UI._state().settingsSel, 3, 'A advances to settingsSel 3 (Page 2: デンゲン)');
  renderAndCheck(host, 'settings menu page 2 (デンゲン)', false);
  UI.pressB(host);
  eq(UI._state().poweredOff, true, 'B on デンゲン sets poweredOff = true');
  const offOps = renderAndCheck(host, 'powered off black LCD', false);
  ok(offOps.some((o) => o[0] === 'rect' && o[3] === 128 && o[4] === 64 && o[5] === '#000000'), 'poweredOff fills LCD solid black');
  UI.pressA(host);
  eq(UI._state().poweredOff, false, 'any key (A) wakes from poweredOff');
  eq(host.view, 'play', 'waking from poweredOff returns to play');
  host.setSoundOn(false);

  // Food menu & Green Monster Meat feeding animation
  host.setView('food');
  renderAndCheck(host, 'food menu (エサ/プロテイン)', false);
  UI.pressB(host);
  ok(UI._state().eatFx.on && UI._state().eatFx.kind === 'meat', 'confirming エサ starts meat eatFx');
  const eatOps = renderAndCheck(host, 'green monster meat feeding', false);
  ok(eatOps.some((o) => o[0] === 'rect' && o[5] === '#2ea878'), 'feeding meat draws Godzilla green meat pixels');
  UI._state().eatFx.on = false;

  // Light menu & Cold Mode
  host.setView('lightMenu');
  renderAndCheck(host, 'light menu (デンキ/コールド)', false);
  st.dmgz.coldMode = true;
  host.setView('play');
  renderAndCheck(host, 'Cold Mode stasis screen', false);
  st.dmgz.coldMode = false;

  // Quest menu (ステージ 1..F)
  host.setView('battleMenu');
  renderAndCheck(host, 'quest menu (ステージ 1/2)', false);

  // Two-Phase Training (no dark panel, red '!' & stacked charge units over COLOR bg)
  UI.startTraining(host);
  for (const ph of ['p1_intro', 'p1_wave', 'p1_hit', 'p1_fail', 'p2_intro', 'p2_ready', 'p2_mash', 'p2_fire', 'p2_result']) {
    const tr = UI._state().train;
    tr.phase = ph;
    tr.mash = 12;
    const ops = renderAndCheck(host, 'train ' + ph, false);
    if (ph === 'p2_ready') {
      ok(ops.some((o) => o[0] === 'rect' && o[5] === '#e82020'), 'train p2_ready renders red pixel "!"');
    }
    if (ph === 'p1_wave') {
      ok(!ops.some((o) => o[0] === 'rect' && (o[5] === '#28e068' || o[5] === '#f8d818')), 'train p1_wave has no colored progress dots');
    }
    if (ph === 'p1_fail') {
      tr.phaseAt -= (UI.TRAIN_P1_MISS_SHOT_MS + UI.TRAIN_P1_BURST_MS + 100);
      const failOps = renderAndCheck(host, 'train p1_fail gloom', false);
      ok(failOps.some((o) => o[0] === 'rect' && o[5] === '#081c5a'), 'train p1_fail renders official 541/542 dark-blue gloom icon');
    }
    if (ph === 'p2_mash') {
      ok(ops.some((o) => o[0] === 'rect' && o[5] === '#1a1c16'), 'train p2_mash renders black stacked charge gauge');
      ok(!ops.some((o) => o[0] === 'rect' && o[5] === '#e82020'), 'train p2_mash hides red "!" at full 4 bars');
      tr.mash = 6;
      const midOps = renderAndCheck(host, 'train p2_mash mid', false);
      ok(midOps.some((o) => o[0] === 'rect' && o[5] === '#e82020'), 'train p2_mash keeps red "!" visible while charging (<4 bars)');
    }
    if (ph === 'p2_result') {
      tr.p2Won = true;
      const resOps = renderAndCheck(host, 'train p2_result win', false);
      ok(!resOps.some((o) => o[0] === 'rect' && o[5] === '#7894b8'), 'train p2_result win uses official dmgz_mogera_hurt pack sprite (no hand-drawn MOGERA_DEFEATED rects)');
    }
  }
  UI._state().train.on = false;

  // Quest Battle: Boss WARNING trigger + yellow/black WARNING banner + blue/black CLEAR banner
  UI.startQuestArea(host, 0); // Area 1 has 3 rounds (0, 1, 2=boss)
  const bt = UI._state().battle;
  eq(bt.phase, 'cutin_foe', 'round 0 starts at cutin_foe');
  // Simulate winning round 1 -> entering round 2 (final Boss) -> MUST enter phase 'warn'!
  bt.roundIdx = 1;
  bt.phase = 'round_end';
  bt.result = { won: true, rounds: [] };
  bt.phaseAt = performance.now() - (UI.BATTLE_ROUND_END_MS + 50);
  UI.tickMinigame(host);
  eq([bt.roundIdx, bt.phase], [2, 'warn'], 'advancing to Quest Area final Boss triggers WARNING phase');
  const warnOps = renderAndCheck(host, 'battle boss WARNING', false);
  const warnColors = new Set(warnOps.filter((o) => o[0] === 'rect').map((o) => o[5]));
  ok(warnColors.has('#ffd700') && warnColors.has('#000000') && (warnColors.has('#ff2000') || warnColors.has('#6b1408')),
    'WARNING banner draws official DMC 125/126 yellow/black hazard stripes and flashing WARNING text');

  bt.phase = 'area_clear';
  const clearOps = renderAndCheck(host, 'battle stage CLEAR', false);
  const clearColors = new Set(clearOps.filter((o) => o[0] === 'rect').map((o) => o[5]));
  ok(clearColors.has('#000000') && (clearColors.has('#00bee6') || clearColors.has('#007d94')),
    'CLEAR banner draws official DMC 127/128 black/cyan borders and CLEAR text');
  global.DmgzSprites = origSprites;
}

console.log('v345) Status screens: no white wash + real-device (Bandai manual) glyph bitmaps');

{
  const W = UI.WORD_ARTS;
  eq(W['パラメーター'], [
    '000010011100100000111000',
    '010101000000100000101000',
    '010110011101100110111011',
    '010100000100110000101000',
    '100010000100100000001000',
    '100010011001000000010000'
  ], 'パラメーター menu word uses the 6-row manual bitmap');
  eq(W['アルバム'], [
    '111110101000000010001000',
    '000010101000010101001000',
    '001100101000010100010000',
    '001000101010010010010000',
    '001001001010100010100010',
    '010001001100100010111110'
  ], 'アルバム menu word uses the 6-row manual bitmap (dakuten on the top row)');
  const src = fs.readFileSync(path.join(ROOT, 'js/devices/dmc-godzilla/ui.js'), 'utf8');
  ok(src.indexOf("drawDotText(host, 'パラメーター', 8, 1, INK)") >= 0, 'パラメーター drawn at col 8, row 1 (manual cols 8..31)');
  ok(src.indexOf("drawDotText(host, 'アルバム', 8, 9, INK)") >= 0, 'アルバム drawn at col 8, row 9 (manual cols 8..31, rows 9..14)');
  ok(/gcells: \{ x: 0, y: 0, rows: \[\s*'00000000000000000000000101000000'/.test(src), 'Gサイボウ label starts at row 0 with ボ dakuten on row 0');
  ok(src.indexOf("'01011100110000010000110100001000'") >= 0, 'たいりょく label shifted 1 column right to match manual');
}

console.log('\nGodzilla JP dot-matrix UI test: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
