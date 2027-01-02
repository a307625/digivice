#!/usr/bin/env node
'use strict';
// v363: Digital Monster COLOR Godzilla 70th Edition — Poop 2Hz dual-frame (533/578)
// & official DMC jagged wave flush (534, 1200ms, frozen snapshot sweep left -> 3000ms single-sun happy).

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
const D = require(path.join(ROOT, 'js/devices/dmc-godzilla/data.js'));
const Sp = require(path.join(ROOT, 'js/devices/dmc-godzilla/sprites.js'));
const E = require(path.join(ROOT, 'js/devices/dmc-godzilla/engine.js'));
const UI = require(path.join(ROOT, 'js/devices/dmc-godzilla/ui.js'));

const monDraws = [];
const origBlit = Sp.blit;
Sp.blit = function (ctx, id, frame, x, y, sc, flip) {
  monDraws.push({ id, frame, x, y, flip: !!flip });
  return true;
};

function makeHost(st) {
  const ops = [];
  const items = [];
  let view = 'play', sel = -1, tick = 0;
  const ctx = {
    fillStyle: '#000',
    clearRect() {},
    fillRect(x, y, w, h) { ops.push({ x, y, w, h, color: String(this.fillStyle) }); },
    strokeRect() {}, fillText() {}, drawImage() {}, save() {}, restore() {}, translate() {}, scale() {},
    beginPath() {}, rect() {}, clip() {}
  };
  return {
    state: st, ops, items, ctx,
    get view() { return view; }, setView(v) { view = v; },
    getSel() { return sel; }, setSel(v) { sel = v; },
    getTick() { return tick; }, setTick(t) { tick = t; },
    DOT: 4, LCD_W: 128, LCD_H: 64, ITEM: 4, MON: 4, ANIM_MS: 500,
    fx: c => c * 4, fy: r => r * 4,
    animTick: () => tick,
    blitItem(name, x, y) { items.push({ name, x, y }); },
    persist() {}, isSoundOn: () => false, setSoundOn() {}, returnToFoodSoon() {}
  };
}

function drawSnap(h) {
  h.ops.length = 0;
  h.items.length = 0;
  monDraws.length = 0;
  UI.draw(h);
}

console.log('1) Official DMC 533 / 578 poop and 534 wave sprites copied verbatim from js/ui.js');
{
  const uiSrc = fs.readFileSync(path.join(ROOT, 'js/ui.js'), 'utf8');
  function extractIdle0(key) {
    const m = uiSrc.match(new RegExp(key + ':\\s*\\{[^}]*idle0:\\s*(\\[[\\s\\S]*?\\])'));
    return m ? eval(m[1]) : null; // eslint-disable-line no-eval
  }
  eq(UI.POOP_DMC_A, extractIdle0('poop97'), 'POOP_DMC_A matches official poop97 (dmc-color-533) verbatim');
  eq(UI.POOP_DMC_B, extractIdle0('poop97b'), 'POOP_DMC_B matches official poop97b (dmc-color-578) verbatim');
  eq(UI.WAVE_DMC, extractIdle0('wave97'), 'WAVE_DMC matches official wave97 (dmc-color-534) verbatim');
  eq(UI.FLUSH_MS, 1200, 'FLUSH_MS is 1200ms');
}

console.log('2) Idle poop 2Hz dual-frame animation (533 / 578, no mirroring)');
{
  const st = E.defaultState('dmgz_egg_black');
  E.enterForm(st, 'dmgz_godzilla_1954', false);
  st.poop = 3; // (24,8), (24,0), (16,8)
  UI.resetUi();
  const h = makeHost(st);

  // Even beat -> POOP_DMC_A (533): row 0 col 7 stink dot at (24+7, 8) = (124, 32), NOT (96, 32)
  h.setTick(0);
  drawSnap(h);
  ok(h.items.every(i => i.name !== 'poop'), 'idle poop renders official DMC 533/578 directly, not legacy single-frame blitItem');
  ok(h.ops.some(o => o.x === 31 * 4 && o.y === 8 * 4 && o.color === '#6b5931'),
    'even tick draws POOP_DMC_A (533) top-right stink dot at col 31');
  ok(!h.ops.some(o => o.x === 24 * 4 && o.y === 8 * 4 && o.color === '#6b5931'),
    'even tick does NOT draw POOP_DMC_B (578) top-left stink dot at col 24');
  ok(h.ops.some(o => o.x === 31 * 4 && o.y === 0 && o.color === '#6b5931'),
    '2nd pile renders at top-right (24,0)');
  ok(h.ops.some(o => o.x === 23 * 4 && o.y === 8 * 4 && o.color === '#6b5931'),
    '3rd pile renders at (16,8)');
  const evenPts = h.ops.map(o => o.x + ',' + o.y + ':' + o.color).sort().join('|');

  // Odd beat -> POOP_DMC_B (578): row 0 col 0 stink dot at (24, 8) = (96, 32), NOT (124, 32)
  h.setTick(1);
  drawSnap(h);
  ok(h.ops.some(o => o.x === 24 * 4 && o.y === 8 * 4 && o.color === '#6b5931'),
    'odd tick draws POOP_DMC_B (578) top-left stink dot at col 24');
  ok(!h.ops.some(o => o.x === 31 * 4 && o.y === 8 * 4 && o.color === '#6b5931'),
    'odd tick does NOT draw POOP_DMC_A (533) top-right stink dot at col 31');
  const oddPts = h.ops.map(o => o.x + ',' + o.y + ':' + o.color).sort().join('|');
  ok(evenPts !== oddPts, 'even and odd ticks produce distinct 2Hz poop frames');
}

console.log('3) Flush with poop: instant clear, frozen snapshot pushed left by 534 wave (1200ms) -> 3000ms happy sun');
{
  const realNow = performance.now.bind(performance);
  try {
    const st = E.defaultState('dmgz_egg_black');
    E.enterForm(st, 'dmgz_godzilla_1954', false);
    st.poop = 3;
    UI.resetUi();
    const h = makeHost(st);
    h.setTick(0);
    // Render one idle frame so walk is initialized
    drawSnap(h);
    const monStartX = monDraws[0].x / 4;

    // Select FLUSH icon and confirm
    h.setSel(UI.SELECTABLE.indexOf('FLUSH'));
    UI.pressB(h);
    const fl = UI._state().flushFx;
    eq(st.poop, 0, 'Eng.flush immediately zeroes state.poop');
    ok(fl.on && fl.hadPoop && !fl.asleep, 'flushFx starts with hadPoop=true, asleep=false');
    eq([fl.poopCount, fl.poopPhase, fl.monX, fl.trig], [3, 0, monStartX, 32],
      'flushFx snapshots poopCount, frozen poopPhase, monX, and right-edge trigger=32 before flush');

    const t0 = fl.startedAt;
    // Mid-sweep: fEl = 300ms -> step = 10, waveX = 22, shift = 10; flip animTick to 1 to verify poop frame stays frozen at 0!
    h.setTick(1);
    performance.now = () => t0 + 300;
    drawSnap(h);
    ok(h.ops.some(o => o.color === '#295dd6') && h.ops.some(o => o.color === '#3a8af7') && h.ops.some(o => o.color === '#def7ff'),
      'flush renders official DMC wave 534 palette (#295dd6 / #3a8af7 / #def7ff)');
    ok(!h.ops.some(o => o.color === '#38a8ff' || o.color === '#c8f0ff'),
      'flush no longer draws old solid-rectangle #38a8ff/#c8f0ff wave');
    ok(monDraws.length === 1 && monDraws[0].x === (monStartX - 10) * 4,
      'monster slides left by shift=10 dots at 300ms (got ' + (monDraws[0] && monDraws[0].x) + ')');
    // Pile 0 originally at col 24 -> shifted to col 14; frozen on POOP_DMC_A so stink dot at 14+7=21 (NOT 14+0=14)
    ok(h.ops.some(o => o.x === 21 * 4 && o.y === 8 * 4 && o.color === '#6b5931'),
      'snapshot poop pile slides left by 10 dots and stays frozen on POOP_DMC_A even when animTick flips');
    ok(!h.ops.some(o => o.x === 14 * 4 && o.y === 8 * 4 && o.color === '#6b5931'),
      'frozen poop pile does not switch to POOP_DMC_B mid-flush');
    // Clean background to the right of wave (waveX=22, visible wave cols 22..27 -> nothing at x >= 28*4)
    ok(h.ops.every(o => o.x < 28 * 4), 'area right of wave is clean COLOR background');

    // Near end: fEl = 990ms -> step = 33, waveX = -1, shift = 33 -> monster & all poop pushed off left edge
    performance.now = () => t0 + 990;
    drawSnap(h);
    eq(monDraws.length, 0, 'monster completely pushed off left edge at 990ms');
    ok(!h.ops.some(o => o.color === '#6b5931' || o.color === '#211408'), 'all poop piles completely pushed off left edge at 990ms');
    ok(h.ops.some(o => o.color === '#295dd6' || o.color === '#3a8af7'), 'wave still exiting left edge at 990ms');

    // Still active at 1150ms (< 1200ms)
    performance.now = () => t0 + 1150;
    UI.tickMinigame(h);
    ok(UI._state().flushFx.on, 'flushFx still running at 1150ms');

    // Ends at 1200ms -> clears sel=-1 and starts 3000ms single-sun happy pose
    performance.now = () => t0 + UI.FLUSH_MS + 10;
    drawSnap(h);
    const pf = UI._state().poseFx;
    ok(!UI._state().flushFx.on && h.getSel() === -1, 'flush finishes at 1200ms and clears sel=-1');
    ok(pf.name === 'happy' && pf.badge === 'sun', 'flush with poop triggers happy sun pose');
    ok(Math.abs((pf.until - pf.startedAt) - UI.POSE_HAPPY_MS) < 1e-6, 'post-flush happy pose lasts 3000ms');
  } finally {
    performance.now = realNow;
  }
}

console.log('4) Empty flush (0 poop) and sleeping flush (no happy pose, no sleep disturbance)');
{
  const realNow = performance.now.bind(performance);
  try {
    // Empty flush: monster waits until wave touches its right edge (monX + 16), then slides left; no happy pose
    const stE = E.defaultState('dmgz_egg_black');
    E.enterForm(stE, 'dmgz_godzilla_1954', false);
    stE.poop = 0;
    UI.resetUi();
    const hE = makeHost(stE);
    drawSnap(hE);
    const monX0 = monDraws[0].x / 4;
    hE.setSel(UI.SELECTABLE.indexOf('FLUSH'));
    UI.pressB(hE);
    const flE = UI._state().flushFx;
    eq([flE.hadPoop, flE.poopCount, flE.trig], [false, 0, Math.min(32, monX0 + 16)],
      'empty flush sets trig to monster right edge (monX + 16)');

    // Before wave hits monster right edge (waveX = 32 - 4 = 28 > trig)
    performance.now = () => flE.startedAt + 120;
    drawSnap(hE);
    eq(monDraws[0].x, monX0 * 4, 'empty flush holds monster in place until wave reaches monster right edge');
    ok(hE.ops.some(o => o.color === '#295dd6' || o.color === '#3a8af7'), 'wave visible entering from right on empty flush');

    // After wave contacts monster (fEl = 600ms -> step = 20, waveX = 12 < trig -> shift = trig - 12)
    performance.now = () => flE.startedAt + 600;
    drawSnap(hE);
    const expectedShift = Math.max(0, flE.trig - 12);
    eq(monDraws[0].x, (monX0 - expectedShift) * 4, 'empty flush slides monster left once wave contacts it');

    // After 1200ms -> returns to play, clears sel, NO happy pose
    performance.now = () => flE.startedAt + UI.FLUSH_MS + 10;
    UI.tickMinigame(hE);
    ok(!UI._state().flushFx.on && hE.getSel() === -1 && !UI._state().poseFx.name,
      'empty flush ends at 1200ms, clears sel=-1, and does NOT trigger happy pose');

    // Sleeping flush with poop and lights=false: does NOT disturb sleep, preserves lights=false, NO happy pose
    const stS = E.defaultState('dmgz_egg_black');
    E.enterForm(stS, 'dmgz_godzilla_1954', false);
    stS.sleeping = true;
    stS.lights = false;
    stS.poop = 2;
    stS.wakeUntilGame = 0;
    UI.resetUi();
    const hS = makeHost(stS);
    hS.setSel(UI.SELECTABLE.indexOf('FLUSH'));
    UI.pressB(hS);
    const flS = UI._state().flushFx;
    ok(stS.sleeping && !stS.lights && stS.wakeUntilGame === 0,
      'flushing while asleep does NOT call disturbSleep or alter lights');
    eq([stS.poop, flS.on, flS.asleep, flS.poopCount, flS.monFrame], [0, true, true, 2, 'sleep0'],
      'sleeping flush clears poop, freezes sleep0 frame, and keeps poop snapshot');

    performance.now = () => flS.startedAt + 300;
    drawSnap(hS);
    ok(monDraws.length === 1 && monDraws[0].frame === 'sleep0' && monDraws[0].x === (8 - 10) * 4,
      'sleeping flush sweeps sleep0 monster leftward with wave');
    ok(hS.ops.some(o => o.color === '#295dd6'), 'sleeping flush renders official wave 534');

    performance.now = () => flS.startedAt + UI.FLUSH_MS + 10;
    drawSnap(hS);
    ok(!UI._state().flushFx.on && hS.getSel() === -1 && !UI._state().poseFx.name,
      'sleeping flush ends at 1200ms without happy pose and clears sel=-1');
    ok(hS.ops.some(o => o.w === 128 && o.h === 64 && o.color === '#000000') && hS.ops.some(o => o.color === UI.SLEEP_Z_DARK_COLOR),
      'after sleeping lights-off flush ends, dark sleeping screen with Zz resumes cleanly');
  } finally {
    performance.now = realNow;
  }
}

console.log('\nGodzilla flush & poop test: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
