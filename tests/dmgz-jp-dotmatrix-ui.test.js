#!/usr/bin/env node
/**
 * Digital Monster COLOR Godzilla 70th Edition — Japanese Dot-Matrix LCD UI Regression Test (v337):
 *  - Verifies zero ctx.fillText / monospace / dark-blue web panel usage in js/devices/dmc-godzilla/ui.js
 *  - Verifies all 34 monster Japanese names (nameJp) render with 100% dot-matrix glyph coverage
 *  - Verifies Green Monster Meat is strictly isolated in DmgzUI without modifying shared VpetItems.ITEMS.meat
 *  - Verifies every LCD screen (Clock SET, Status パラメーター/アルバム, Gサイボウ 3-color segmented meter,
 *    Food エサ/プロテイン, Green Meat eating stages, Lights おん/おふ/コールド & Cold Mode, Quest ステージ 1..F,
 *    Two-Phase Training over COLOR bg w/ red '!' & 4-step gauge, Boss WARNING & Stage CLEAR banners)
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
  for (const label of ['パラメーター', 'アルバム', 'ステージ', 'コールド', 'はいけい', 'ロゴ', 'エサ', 'プロテイン']) {
    ok(UI.dotTextWidth(label) > 0, 'Japanese UI label "' + label + '" resolves cleanly');
  }
}

console.log('4) Gサイボウ 3-color segmented meter math & color zones');
{
  eq(UI.gCellMeterBars(0), 0, '0 G-Cells -> 0 bars');
  eq(UI.gCellMeterBars(112), 4, '112 G-Cells (Lv1 cap) -> 4 bars (Q1 full)');
  eq(UI.gCellMeterBars(232), 7, '232 G-Cells (Lv2 cap) -> 7 bars (Q1+Q2 full)');
  eq(UI.gCellMeterBars(352), 10, '352 G-Cells (Lv3 cap) -> 10 bars (Q1-Q3 full)');
  eq(UI.gCellMeterBars(472), 14, '472 G-Cells (MAX) -> 14 bars (all 4 quarters full)');
  eq(UI.gCellBarColor(0), '#2488f8', 'Q1 bars are Blue');
  eq(UI.gCellBarColor(4), '#e8c418', 'Q2 bars are Yellow');
  eq(UI.gCellBarColor(7), '#e62424', 'Q3-Q4 bars are Red');
}

console.log('5) Live runtime render audit across every screen & navigation flow');
{
  function makeHost(state) {
    let view = 'play';
    let sel = -1;
    let tick = 1;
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
      persist() {}, isSoundOn: () => false, returnToFoodSoon() {}
    };
    return host;
  }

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
  renderAndCheck(host, 'clock view', true);
  UI.maybeChord(host, true, true);
  ok(UI._state().clockSet.on, 'A+C enters clock SET mode');
  renderAndCheck(host, 'clock SET mode', true);
  UI.pressC(host);
  ok(!UI._state().clockSet.on, 'C commits clock SET');

  // Status sub-menu -> パラメーター (all 8 pages) -> C back to sub-menu -> アルバム -> C back -> C play
  host.setView('play');
  host.setSel(0);
  UI.pressB(host);
  eq([host.view, UI._state().statusSub, UI._state().statusPage], ['status', 'menu', 0], 'STATUS opens パラメーター/アルバム sub-menu');
  renderAndCheck(host, 'status sub-menu', true);
  UI.pressB(host);
  eq([UI._state().statusSub, UI._state().statusPage], ['params', 0], 'B on パラメーター enters params page 0 (age)');
  for (let p = 0; p < UI.STATUS_PAGES.length; p++) {
    const ops = renderAndCheck(host, 'status param ' + UI.STATUS_PAGES[p], true);
    if (UI.STATUS_PAGES[p] === 'gcells') {
      const colors = new Set(ops.filter((o) => o[0] === 'rect').map((o) => o[5]));
      ok(colors.has('#2488f8') && colors.has('#e8c418') && colors.has('#e62424'),
        'Gサイボウ page draws blue, yellow, and red segmented bars');
    }
    UI.pressA(host);
  }
  UI.pressC(host);
  eq(UI._state().statusSub, 'menu', 'C from params returns to パラメーター/アルバム sub-menu');
  UI.pressA(host);
  eq(UI._state().statusPage, 1, 'A moves cursor to アルバム');
  UI.pressB(host);
  eq(UI._state().statusSub, 'album', 'B opens アルバム view');
  renderAndCheck(host, 'status album view', true);
  UI.pressC(host);
  eq(UI._state().statusSub, 'menu', 'C from album returns to sub-menu');
  UI.pressC(host);
  eq(host.view, 'play', 'C from sub-menu returns to play');

  // Food menu & Green Monster Meat feeding animation
  host.setView('food');
  renderAndCheck(host, 'food menu (エサ/プロテイン)', true);
  UI.pressB(host);
  ok(UI._state().eatFx.on && UI._state().eatFx.kind === 'meat', 'confirming エサ starts meat eatFx');
  const eatOps = renderAndCheck(host, 'green monster meat feeding', false);
  ok(eatOps.some((o) => o[0] === 'rect' && o[5] === '#2ea878'), 'feeding meat draws Godzilla green meat pixels');
  UI._state().eatFx.on = false;

  // Light menu & Cold Mode
  host.setView('lightMenu');
  renderAndCheck(host, 'light menu (おん/おふ/コールド)', true);
  st.dmgz.coldMode = true;
  host.setView('play');
  renderAndCheck(host, 'Cold Mode stasis screen', false);
  st.dmgz.coldMode = false;

  // Quest menu (ステージ 1..F)
  host.setView('battleMenu');
  renderAndCheck(host, 'quest menu (ステージ 1/2)', true);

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
    if (ph === 'p2_mash') {
      ok(ops.some((o) => o[0] === 'rect' && o[5] === '#1a1c16'), 'train p2_mash renders black stacked charge gauge');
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
  bt.phaseAt = performance.now() - 2000;
  UI.tickMinigame(host);
  eq([bt.roundIdx, bt.phase], [2, 'warn'], 'advancing to Quest Area final Boss triggers WARNING phase');
  const warnOps = renderAndCheck(host, 'battle boss WARNING', false);
  const warnColors = new Set(warnOps.filter((o) => o[0] === 'rect').map((o) => o[5]));
  ok(warnColors.has('#f8d818') && warnColors.has('#141414') && (warnColors.has('#d81414') || warnColors.has('#b81010')),
    'WARNING banner draws yellow/black hazard stripes and red WARNING text');

  bt.phase = 'area_clear';
  const clearOps = renderAndCheck(host, 'battle stage CLEAR', false);
  const clearColors = new Set(clearOps.filter((o) => o[0] === 'rect').map((o) => o[5]));
  ok(clearColors.has('#38a8f8') && clearColors.has('#101418'), 'CLEAR banner draws blue/black borders and cyan CLEAR text');
}

console.log('\nGodzilla JP dot-matrix UI test: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
