#!/usr/bin/env node
'use strict';
// v375: Digital Monster COLOR Godzilla 70th Edition — Round 2 Puppeteer-confirmed fixes verification:
//   1) Battle dodge: idle1 facing away (foe left flip=false, player right flip=true)
//   2) Random encounter alert: clean bg (no row-0 strip), col 16 facing left idle0<->angry, red '!' at (10,1) on angry frames
//   3) Quest WARNING (official DMC 125/126) & CLEAR (official DMC 127/128) pixel-exact 32x16 banners
//   4) Evolution & dying: zero translucent rgba(...) box washes
//   5) Settings brightness boxes: official 518 hollow / 519 solid (no #e8eef2) + integer page-1 ys
//   6) Full-screen brightness dimming via Godzilla-scoped CSS filter (no middle-band dark canvas wash)
//   7) Home screen: no 3x1 G-Cell tier pip at (0, 15)
//   8) Backup/swap (イレカエ): official DMC 556 yellow folder at (8,0) for 1000ms -> happy sun (restore) or normal egg
//   9) Raremon poop shot SHOT_UN_PAL matches official POOP_DMC_PAL

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const uiSrc = fs.readFileSync(path.join(ROOT, 'js/devices/dmc-godzilla/ui.js'), 'utf8');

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

// Mock minimal document to test Item 6 (full-screen Godzilla-scoped brightness stylesheet)
const styleNodes = {};
const mockDoc = {
  head: {
    appendChild(el) { if (el && el.id) styleNodes[el.id] = el; }
  },
  createElement(tag) { return { tagName: tag.toUpperCase(), id: '', textContent: '' }; },
  getElementById(id) { return styleNodes[id] || null; }
};

let fakeNow = 100000;
const ctx = {
  window: {},
  document: mockDoc,
  performance: { now: () => fakeNow },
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

const mons = [];
Sp.blit = function (_c, id, frame, x, y, _sc, flip) { mons.push({ id, frame, x, y, flip: !!flip }); return true; };
Sp.blitShot = function () { return true; };
Sp.blitCutin = function () { return true; };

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
      fillRect(x, y, w, h) { ops.push({ x, y, w, h, color: String(this.fillStyle) }); }
    },
    blitItem(name, x, y) { items.push({ name, x, y }); },
    ops,
    items
  };
}

console.log('1) Battle dodge: idle1 facing away from shooter');
{
  const st = E.defaultState('dmgz_egg_black');
  E.enterForm(st, 'dmgz_godzilla_1954', false);
  st.dp = 20;
  const h = makeHost(st);
  UI.resetUi();
  UI.startQuestArea(h, 0);
  const b = UI._state().battle;
  b.foe = { mon: 'dmgz_agumon', attr: 'Vaccine', power: 20 };
  b.phase = 'clash';
  b.clashIdx = 0;

  // Player shoots, foe dodges on left facing left (flip=false)
  b.result = { won: true, rounds: [{ round: 1, attacker: 'player', hit: false, playerHit: false, pHp: 3, eHp: 3 }] };
  b.phaseAt = fakeNow - (UI.ATK_SHOOT_MS + UI.ATK_MISS_FLY_MS + 100);
  mons.length = 0;
  UI.draw(h);
  ok(mons.some(m => m.id === 'dmgz_agumon' && m.x === 0 && m.y === 0 && m.frame === 'idle1' && m.flip === false),
    'foe dodge on left uses idle1 facing left (flip=false)');

  // Foe shoots, player dodges on right facing right (flip=true)
  b.result = { won: true, rounds: [{ round: 1, attacker: 'foe', hit: false, playerHit: false, pHp: 3, eHp: 3 }] };
  mons.length = 0;
  UI.draw(h);
  ok(mons.some(m => m.id === 'dmgz_godzilla_1954' && m.x === 64 && m.y === 0 && m.frame === 'idle1' && m.flip === true),
    'player dodge on right uses idle1 facing right (flip=true)');
}

console.log('2) Random encounter alert: clean bg, col 16 idle0<->angry, red "!" at (10,1) on angry only');
{
  const st = E.defaultState('dmgz_egg_black');
  E.enterForm(st, 'dmgz_godzilla_1954', false);
  st.dmgz.encounter = { foe: 'dmgz_godzilla_1994', triggeredAt: 0, expiresAt: 99999 };
  const h = makeHost(st);
  UI.resetUi();

  // Beat 0: idle0 at col 16 (x=64), flip=false, NO yellow/black row-0 strip, NO red '!'
  h.setTick(0);
  mons.length = 0; h.ops.length = 0;
  UI.draw(h);
  ok(mons.some(m => m.id === 'dmgz_godzilla_1954' && m.x === 64 && m.flip === false && m.frame === 'idle0'),
    'encounter beat 0 draws monster at col 16 facing left in idle0');
  ok(!h.ops.some(o => o.color === '#f8d818' || o.color === '#141414'), 'encounter has no yellow/black row-0 hazard strip');
  ok(!h.ops.some(o => o.color === '#e82020'), 'encounter beat 0 hides red "!"');

  // Beat 1: angry at col 16 (x=64), flip=false, red '!' at (10, 1) (cols 10..12 -> x=40..48, rows 1..7 -> y=4..28)
  h.setTick(1);
  mons.length = 0; h.ops.length = 0;
  UI.draw(h);
  ok(mons.some(m => m.id === 'dmgz_godzilla_1954' && m.x === 64 && m.flip === false && m.frame === 'angry'),
    'encounter beat 1 draws monster at col 16 facing left in angry');
  ok(!h.ops.some(o => o.color === '#f8d818'), 'encounter beat 1 still has no yellow hazard strip');
  const bang = h.ops.filter(o => o.color === '#e82020');
  ok(bang.length > 0 && Math.min(...bang.map(o => o.x)) === 40 && Math.min(...bang.map(o => o.y)) === 4,
    'encounter beat 1 draws RED_BANG at (10, 1)');
}

console.log('3) Quest WARNING (DMC 125/126) & CLEAR (DMC 127/128) pixel-exact banners');
{
  eq(UI.WARNING_125_PAL, [null, '#ffd700', '#000000', '#ff2000'], 'WARNING_125_PAL matches 125.png');
  eq(UI.WARNING_126_PAL, [null, '#000000', '#ffd700', '#6b1408'], 'WARNING_126_PAL matches 126.png');
  eq(UI.CLEAR_127_PAL, [null, '#000000', '#00bee6'], 'CLEAR_127_PAL matches 127.png');
  eq(UI.CLEAR_128_PAL, [null, '#000000', '#007d94'], 'CLEAR_128_PAL matches 128.png');
  eq([UI.WARNING_125.length, UI.WARNING_125[0].length], [16, 32], 'WARNING_125 is 32x16');
  eq([UI.WARNING_126.length, UI.WARNING_126[0].length], [16, 32], 'WARNING_126 is 32x16');
  eq([UI.CLEAR_127.length, UI.CLEAR_127[0].length], [16, 32], 'CLEAR_127 is 32x16');
  // Row 3 and Row 12 in WARNING are solid yellow (NO black horizontal separator lines)
  eq(UI.WARNING_125[3], '11111111111111111111111111111111', 'WARNING_125 row 3 is solid yellow (no black line)');
  eq(UI.WARNING_125[12], '11111111111111111111111111111111', 'WARNING_125 row 12 is solid yellow (no black line)');
  eq(UI.WARNING_126[3], '22222222222222222222222222222222', 'WARNING_126 row 3 is solid yellow (no black line)');
  // CLEAR has 2-dot checker borders at rows 0..1 and 14..15, black at rows 2..3 and 12..13
  eq(UI.CLEAR_127[0], '12221222122212221222122212221222', 'CLEAR row 0 matches 127.png checker');
  eq(UI.CLEAR_127[1], '22122212221222122212221222122212', 'CLEAR row 1 matches 127.png checker');
  eq(UI.CLEAR_127[2], '11111111111111111111111111111111', 'CLEAR row 2 is solid black');
  eq(UI.CLEAR_127[14], '22122212221222122212221222122212', 'CLEAR row 14 matches 127.png checker');
  eq(UI.CLEAR_127[15], '12221222122212221222122212221222', 'CLEAR row 15 matches 127.png checker');

  const st = E.defaultState('dmgz_egg_black');
  E.enterForm(st, 'dmgz_godzilla_1954', false);
  st.dp = 20;
  const h = makeHost(st);
  UI.resetUi();
  UI.startQuestArea(h, 0);
  const b = UI._state().battle;
  b.phase = 'warn';
  h.setTick(0); h.ops.length = 0; UI.draw(h);
  ok(h.ops.length === 512 && h.ops.some(o => o.color === '#ff2000'), 'WARNING beat 0 draws 125.png bright red');
  h.setTick(1); h.ops.length = 0; UI.draw(h);
  ok(h.ops.length === 512 && h.ops.some(o => o.color === '#6b1408'), 'WARNING beat 1 draws 126.png dark maroon');

  b.phase = 'area_clear';
  h.setTick(0); h.ops.length = 0; UI.draw(h);
  ok(h.ops.length === 512 && h.ops.some(o => o.color === '#00bee6'), 'CLEAR beat 0 draws 127.png bright cyan');
  h.setTick(1); h.ops.length = 0; UI.draw(h);
  ok(h.ops.length === 512 && h.ops.some(o => o.color === '#007d94'), 'CLEAR beat 1 draws 128.png deep cyan');
}

console.log('4) Evolution & dying have ZERO translucent rgba(...) box washes');
{
  const st = E.defaultState('dmgz_egg_black');
  E.enterForm(st, 'dmgz_agumon', false);
  const h = makeHost(st);
  UI.resetUi();

  h.setView('evo');
  for (const t of [0, 1, 4, 5, 6, 7]) {
    h.evoFx = { t, from: 'dmgz_agumon', to: 'dmgz_godzilla_1954' };
    h.ops.length = 0;
    UI.draw(h);
    ok(!h.ops.some(o => o.color.indexOf('rgba(') === 0), 'drawEvo t=' + t + ' draws no rgba() wash');
  }

  h.setView('dying');
  for (const tk of [0, 1]) {
    h.setTick(tk);
    h.ops.length = 0;
    UI.draw(h);
    ok(!h.ops.some(o => o.color.indexOf('rgba(') === 0), 'drawDying beat=' + tk + ' draws no rgba() wash');
  }
}

console.log('5 & 6) Settings 518/519 brightness boxes, integer page-1 ys, full-screen Godzilla-scoped dimming');
{
  ok(!uiSrc.includes('#e8eef2'), 'invented #e8eef2 fill completely removed from ui.js');
  ok(!/var ys\s*=\s*\[[^\]]*\.\d/.test(uiSrc) && uiSrc.includes('var ys = [0, 6, 11]'),
    'settings page 1 ys uses integer dot coordinates [0, 6, 11] (no fractional 5.5)');
  eq(UI.BRIGHT_518, ['000000', '111110', '100010', '100010', '100010', '111110', '000000', '000000'], 'BRIGHT_518 matches 518.png');
  eq(UI.BRIGHT_519, ['000000', '111110', '111110', '111110', '111110', '111110', '000000', '000000'], 'BRIGHT_519 matches 519.png');

  const st = E.defaultState('dmgz_egg_black');
  E.enterForm(st, 'dmgz_godzilla_1954', false);
  const h = makeHost(st);
  UI.resetUi();
  UI.openSettings(h);
  // Page 1 renders at integer dot coords only
  h.ops.length = 0; UI.draw(h);
  ok(h.ops.every(o => Number.isInteger(o.x) && Number.isInteger(o.y)), 'settings page 1 draws at integer dot coordinates');

  // Open アカルサ and set brightnessLv = 2
  UI.pressA(h); // sel -> 1
  UI.pressB(h); // settingsSub -> 'bright'
  UI.pressA(h); // 5 -> 1
  UI.pressA(h); // 1 -> 2
  eq(UI._state().brightnessLv, 2, 'brightnessLv is 2');

  h.ops.length = 0;
  UI.draw(h);
  // No middle-band translucent canvas wash on host.ctx
  ok(!h.ops.some(o => o.color.indexOf('rgba(') === 0), 'brightness dimming does NOT draw partial-band rgba wash on canvas');
  // 2 solid 5x5 boxes (2*25=50 dots) + 3 hollow 5x5 boxes (3*16=48 dots) = 98 black #000000 dots at y>=36
  const boxOps = h.ops.filter(o => o.color === '#000000' && o.y >= 36);
  eq(boxOps.length, 2 * 25 + 3 * 16, 'brightness level 2 draws 2 solid 519 (50px) + 3 hollow 518 (48px) = 98 dots');
  // Verify interior of 3rd box (b=2, col 13..17 -> interior cols 14..16, rows 11..13) is completely transparent
  ok(!h.ops.some(o => o.x >= 14 * 4 && o.x <= 16 * 4 && o.y >= 11 * 4 && o.y <= 13 * 4),
    'unselected brightness box interior is completely transparent');

  // Verify full-screen Godzilla-scoped CSS filter dims #screen97, #lcd-window, and .face-icon
  const stEl = styleNodes['dmgz-brightness-style'];
  ok(!!stEl && stEl.textContent.includes('#device[data-model="dmc-godzilla"] #screen97') &&
     stEl.textContent.includes('#device[data-model="dmc-godzilla"] #lcd-window') &&
     stEl.textContent.includes('#device[data-model="dmc-godzilla"] .face-icon') &&
     stEl.textContent.includes('brightness(0.58)'),
    'brightnessLv=2 injects Godzilla-scoped full-screen filter covering #screen97, #lcd-window, and .face-icon');

  // B saves brightness=2 and returns directly to play with sel=-1 (Bandai manual p.26)
  UI.pressB(h);
  eq([h.view, h.getSel(), UI._state().settingsSub, UI._state().brightnessLv], ['play', -1, 'menu', 2],
    'B in brightness saves and returns to play with sel=-1');

  // Re-open brightness, preview 3, cancel with C -> reverts to 2 and reverts CSS filter, returns to Settings menu
  UI.openSettings(h);
  UI.pressA(h); UI.pressB(h); // bright (starts at 2)
  UI.pressA(h); // preview 3
  ok(styleNodes['dmgz-brightness-style'].textContent.includes('brightness(0.72)'), 'previewing brightness=3 updates CSS filter');
  UI.pressC(h);
  eq([h.view, UI._state().settingsSub, UI._state().brightnessLv], ['settings', 'menu', 2],
    'C in brightness returns to Settings menu without saving');
  ok(styleNodes['dmgz-brightness-style'].textContent.includes('brightness(0.58)'), 'C in brightness reverts CSS filter back to level 2');

  // Resetting UI restores brightness=5 and clears the CSS filter
  UI.resetUi();
  eq(styleNodes['dmgz-brightness-style'].textContent, '', 'resetUi clears brightness CSS filter');
}

console.log('7) Home screen removes invented 3x1 G-Cell tier pip at (0, 15)');
{
  const st = E.defaultState('dmgz_egg_black');
  E.enterForm(st, 'dmgz_godzilla_1954', false);
  const h = makeHost(st);
  UI.resetUi();
  for (const tier of [1, 2, 3, 4]) {
    st.dmgz.gTier = tier;
    h.ops.length = 0;
    UI.draw(h);
    ok(!h.ops.some(o => o.x === 0 && o.y === 60), 'home screen tier ' + tier + ' draws no 3x1 pip at (0, 15)');
  }
}

console.log('8) Backup/swap (イレカエ): official DMC 556 folder at (8,0) for 1000ms -> happy sun / egg');
{
  const expPal = [null, '#000000', '#bdb273', '#d6cea5', '#efdb94', '#adaaad', '#8c8a84'];
  eq(UI.FOLDER_556_PAL, expPal, 'FOLDER_556_PAL matches official /workspace/dmc-ref/v1/556.png');
  eq([UI.FOLDER_556.length, UI.FOLDER_556[0].length], [16, 16], 'FOLDER_556 is 16x16');
  eq(UI.SWAP_FOLDER_MS, 1000, 'SWAP_FOLDER_MS is 1000ms');

  const st = E.defaultState('dmgz_egg_black');
  E.enterForm(st, 'dmgz_godzilla_1954', false);
  const h = makeHost(st);
  UI.resetUi();

  // First swap (no backup yet -> stores monster, spawns egg)
  fakeNow = 500000;
  h.setSel(UI.SELECTABLE.indexOf('LIGHT'));
  UI.pressB(h); // lightMenu
  UI.pressA(h); // sel=1 (コールド)
  UI.pressB(h); // lightSub='cold'
  UI.pressA(h); // sel=1 (イレカエ)
  UI.pressB(h); // confirm swap!
  eq(st.stage, 'egg', 'first swap starts new egg');
  ok(UI._state().swapFx.on && !UI._state().swapFx.restored, 'first swap starts swapFx (restored=false)');

  // At +400ms: folder 556 is drawn centered at (8, 0) instead of egg; inputs locked
  fakeNow = 500400;
  mons.length = 0; h.ops.length = 0;
  UI.draw(h);
  ok(mons.length === 0, 'during 1000ms folder display, egg is not drawn yet');
  const folderColors = new Set(expPal.filter(Boolean));
  const fOps = h.ops.filter(o => folderColors.has(o.color));
  let expFolderPx = 0;
  for (let r = 0; r < 16; r++) {
    for (let c = 0; c < 16; c++) {
      const ci = parseInt(UI.FOLDER_556[r][c], 10);
      if (ci > 0) {
        expFolderPx++;
        ok(fOps.some(o => o.x === (8 + c) * 4 && o.y === r * 4 && o.color === expPal[ci]),
          'folder 556 pixel (' + c + ',' + r + ') drawn at (' + (8 + c) + ',' + r + ')');
      }
    }
  }
  eq(fOps.length, expFolderPx, 'folder 556 draws exact pixel count (' + expFolderPx + ') with no binary-digit rows');

  // At +1050ms: folder settles into normal egg state (NO happy pose)
  fakeNow = 501050;
  mons.length = 0; h.ops.length = 0;
  UI.draw(h);
  ok(!UI._state().swapFx.on && !UI._state().poseFx.name, 'first swap finishes without happy pose');
  ok(mons.some(m => m.id === 'dmgz_egg' && m.x === 32), 'first swap shows new egg in normal egg state');

  // Hatch egg and swap again to restore Godzilla -> folder 1000ms -> happy sun pose!
  E.enterForm(st, 'dmgz_botamon', false);
  fakeNow = 600000;
  h.setSel(UI.SELECTABLE.indexOf('LIGHT'));
  UI.pressB(h); UI.pressA(h); UI.pressB(h); UI.pressA(h); UI.pressB(h);
  eq(st.mon, 'dmgz_godzilla_1954', 'second swap restores original monster');
  ok(UI._state().swapFx.on && UI._state().swapFx.restored, 'restore starts swapFx (restored=true)');
  fakeNow = 601050;
  UI.draw(h);
  ok(!UI._state().swapFx.on && UI._state().poseFx.name === 'happy' && UI._state().poseFx.badge === 'sun',
    'restore finishes with setPose(happy, POSE_HAPPY_MS, sun)');
  eq(UI._state().poseFx.until - UI._state().poseFx.startedAt, UI.POSE_HAPPY_MS,
    'restore happy sun lasts POSE_HAPPY_MS (3000ms)');
}

console.log('9) Raremon poop shot SHOT_UN_PAL equals official POOP_DMC_PAL');
{
  eq(UI.SHOT_UN_PAL, UI.POOP_DMC_PAL, 'SHOT_UN_PAL matches POOP_DMC_PAL');
  eq(UI.SHOT_UN_PAL, [null, '#6b5931', '#211408', '#312010', '#ded7ce'],
    'SHOT_UN_PAL uses official DMC 533/578 palette');
}

console.log('\nGodzilla v375 round 2 test: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
