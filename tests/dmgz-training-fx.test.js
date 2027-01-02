'use strict';
// v355 regression: Phase 1 hit must show the projectile flight, then the 2-frame
// local explosion; Phase 2 win must show projectiles and the full-screen burst.
const D = require('../js/devices/dmc-godzilla/data.js');
const E = require('../js/devices/dmc-godzilla/engine.js');
const Sp = require('../js/devices/dmc-godzilla/sprites.js');
const UI = require('../js/devices/dmc-godzilla/ui.js');
global.DmgzData = D; global.DmgzEngine = E; global.DmgzSprites = Sp;

let passed = 0, failed = 0;
function ok(c, m) { if (c) passed++; else { failed++; console.error('FAIL:', m); } }

function makeHost(st) {
  const ops = [];
  const items = [];
  const ctx = {
    fillStyle: '#000', clearRect() {},
    fillRect(x, y, w, h) { ops.push({ kind: 'rect', color: this.fillStyle, x, y, w, h }); },
    drawImage() { ops.push({ kind: 'img' }); },
    save() {}, restore() {}, translate() {}, scale() {}
  };
  let view = 'play', sel = -1;
  return {
    ops, items, ctx, state: st,
    get view() { return view; }, setView(v) { view = v; },
    getSel() { return sel; }, setSel(v) { sel = v; },
    DOT: 4, LCD_W: 128, LCD_H: 64, ITEM: 4, MON: 4, ANIM_MS: 500,
    fx(c) { return c * 4; }, fy(r) { return r * 4; },
    animTick() { return 0; },
    blitItem(name, x, y) { items.push({ name, x, y }); },
    blitMon() {}, persist() {}, isSoundOn() { return false; }
  };
}

// Record shot and monster draws by wrapping the sprite module.
const shots = [];
const mons = [];
const origBlit = Sp.blitShot;
Sp.blitShot = function (ctx, name, x, y, sc, flip) { shots.push({ name, x, y }); return origBlit ? origBlit.apply(this, arguments) : true; };
Sp.blit = function (ctx, id, frame, x, y, sc, flip) { mons.push({ id, frame, x, y, flip: !!flip }); return true; };

const st = E.defaultState('dmgz_egg_black');
E.enterForm(st, 'dmgz_agumon', false);
st.dp = 30; st.strength = 4;
const h = makeHost(st);
UI.resetUi();
UI.startTraining(h);
const tr = UI._state().train;

// v373: Phase 1 Anti-G weapon advances rightward x = Math.min(10, Math.floor((el / 1800) * 10))
tr.phase = 'p1_wave'; tr.wave = 0; tr.waves[0] = 0; // high
for (const [sampleEl, expCol] of [[50, 0], [900, 5], [1800, 10]]) {
  tr.phaseAt = performance.now() - sampleEl;
  mons.length = 0; UI.draw(h);
  const wDraw = mons.find(m => m.id === 'dmgz_antig_high');
  ok(wDraw && wDraw.x === expCol * 4 && wDraw.y === 4,
    'Phase 1 high Anti-G advances to col ' + expCol + ' at ' + sampleEl + 'ms (got ' + JSON.stringify(wDraw) + ')');
}
tr.waves[0] = 1; // low
tr.phaseAt = performance.now() - 1440; // col 8
mons.length = 0; UI.draw(h);
const wLow = mons.find(m => m.id === 'dmgz_antig_low');
ok(wLow && wLow.x === 8 * 4 && wLow.y === 32,
  'Phase 1 low Anti-G advances to col 8 at 1440ms');

// Phase 1 hit: projectile during the first 280 ms
tr.phase = 'p1_hit'; tr.shotHeight = 0; tr.wave = 0;
tr.phaseAt = performance.now() - 120;
shots.length = 0; UI.draw(h);
ok(shots.length >= 1, 'Phase 1 hit draws the attack projectile at 120ms (got ' + shots.length + ')');

// then explosion frame 1 (small spark) and frame 2 (larger star)
tr.phaseAt = performance.now() - 500;
shots.length = 0; h.ops.length = 0; UI.draw(h);
const spark = h.ops.filter(o => o.kind === 'rect' && ['#d82018', '#ff7018', '#ffe838', '#ffffff'].includes(o.color)).length;
ok(shots.length === 0 && spark > 0, 'Phase 1 hit shows explosion frame 1 after the projectile (spark px ' + spark + ')');
tr.phaseAt = performance.now() - 1000;
h.ops.length = 0; UI.draw(h);
const star = h.ops.filter(o => o.kind === 'rect' && ['#d82018', '#ff7018', '#ffe838', '#ffffff'].includes(o.color)).length;
ok(star > spark, 'Phase 1 hit shows larger explosion frame 2 (spark ' + spark + ', star ' + star + ')');

// Phase 1 hit lasts through flight + 2 x 500ms explosion
tr.phaseAt = performance.now() - 1200;
UI.tickMinigame(h);
ok(tr.phase === 'p1_hit', 'Phase 1 hit still running at 1200ms');
tr.phaseAt = performance.now() - 1300;
UI.tickMinigame(h);
ok(tr.phase !== 'p1_hit', 'Phase 1 hit ends after flight + 1000ms explosion');

// v359: Phase 2 intro (~1400-1500ms), full 4-bar '!' stays visible until Cut 1, and two-cut + 750ms burst pacing
tr.phase = 'p2_intro';
tr.phaseAt = performance.now() - 1200;
UI.tickMinigame(h);
ok(tr.phase === 'p2_intro', 'Phase 2 intro still showing M.O.G.E.R.A. at 1200ms');
tr.phaseAt = performance.now() - (UI.TRAIN_P2_INTRO_MS + 50);
UI.tickMinigame(h);
ok(tr.phase === 'p2_ready', 'Phase 2 intro advances to p2_ready after TRAIN_P2_INTRO_MS (' + UI.TRAIN_P2_INTRO_MS + 'ms)');

// v374: p2_mash shows red '!' at 0..3 bars and hides it as soon as the 4th bar fills (mash === 12)
tr.phase = 'p2_mash';
for (const mCount of [0, 3, 6, 9]) {
  tr.mash = mCount;
  h.ops.length = 0; UI.draw(h);
  ok(h.ops.some(o => o.color === '#e82020'), 'Phase 2 mash shows red "!" at ' + (mCount / 3) + ' bars');
}
tr.mash = 12;
h.ops.length = 0; mons.length = 0; UI.draw(h);
ok(!h.ops.some(o => o.color === '#e82020'), 'Phase 2 mash hides red "!" as soon as 4th segment fills');
ok(h.ops.some(o => o.color === '#1a1c16') && mons.some(m => m.id === st.mon && m.x === 72),
  'Phase 2 mash keeps 4 black charge bars and monster at full 4 bars');

// Phase 2 win: full-bar hold (NO red '!') -> Cut 1 (900ms) -> Cut 2 (800ms) -> full-screen burst (125ms x 6 = 750ms)
tr.phase = 'p2_fire'; tr.p2Won = true;
const p2Hold = UI.TRAIN_P2_FULL_HOLD_MS;
const p2Cut1End = p2Hold + UI.TRAIN_P2_CUT1_MS;
const p2Cut2End = p2Cut1End + UI.TRAIN_P2_CUT2_MS;
// During full-bar hold: only 4-bar gauge + monster, NO red '!' and NO shots yet
tr.phaseAt = performance.now() - Math.floor(p2Hold / 2);
h.ops.length = 0; shots.length = 0; mons.length = 0; UI.draw(h);
ok(!h.ops.some(o => o.color === '#e82020') && shots.length === 0 &&
   h.ops.some(o => o.color === '#1a1c16') && mons.some(m => m.id === st.mon && m.x === 72),
  'Phase 2 win full-bar hold hides red "!" and keeps 4-bar gauge + monster before Cut 1');
// Cut 1: monster on right fires 2 shots, red '!' gone
tr.phaseAt = performance.now() - (p2Hold + Math.floor(UI.TRAIN_P2_CUT1_MS / 2));
h.ops.length = 0; shots.length = 0; mons.length = 0; UI.draw(h);
ok(shots.length >= 2 && !h.ops.some(o => o.color === '#e82020'),
  'Phase 2 win Cut 1 fires two projectiles from monster without "!" (got ' + shots.length + ')');
ok(mons.some(m => m.id === st.mon && m.x === 64), 'Phase 2 win Cut 1 draws monster on right (col 16)');
// Cut 2: M.O.G.E.R.A. on left as 2 shots fly in (stays in Cut 2 for ~800ms, not burst yet)
tr.phaseAt = performance.now() - (p2Cut1End + Math.floor(UI.TRAIN_P2_CUT2_MS * 0.6));
h.ops.length = 0; shots.length = 0; mons.length = 0; UI.draw(h);
ok(shots.length >= 2 && mons.some(m => m.id === 'dmgz_mogera' && m.x === 8),
  'Phase 2 win Cut 2 draws M.O.G.E.R.A. on left with incoming double shots');
ok(!h.ops.some(o => o.color === '#ffd700'), 'Phase 2 win Cut 2 does not cut to burst early');
// Impact burst: 125ms x 6 = 750ms alternating Frame A / Frame B
tr.phaseAt = performance.now() - (p2Cut2End + 50);
h.ops.length = 0; UI.draw(h);
ok(h.ops.some(o => o.color === '#ffd700'), 'Phase 2 win shows full-screen burst frame A');
tr.phaseAt = performance.now() - (p2Cut2End + 180);
h.ops.length = 0; UI.draw(h);
ok(h.ops.some(o => o.color === '#f7f7ff'), 'Phase 2 win shows full-screen burst frame B');
tr.phaseAt = performance.now() - (p2Cut2End + UI.TRAIN_P2_BURST_MS - 50);
UI.tickMinigame(h);
ok(tr.phase === 'p2_fire', 'Phase 2 win burst stays active through 750ms');
tr.phaseAt = performance.now() - (p2Cut2End + UI.TRAIN_P2_BURST_MS + 50);
UI.tickMinigame(h);
ok(tr.phase === 'p2_result', 'Phase 2 win advances to p2_result after hold + Cut 1 + Cut 2 + 750ms burst');

// v382: Phase 2 partial (<4 bars): Cut 1 (single shot) -> Cut 2 (single shot) -> 750ms full-screen burst -> p2_result (wcaiWFnHg4M 06:23-06:26)
tr.phase = 'p2_fire'; tr.p2Won = false;
tr.phaseAt = performance.now() - Math.floor(UI.TRAIN_P2_CUT1_MS / 2);
shots.length = 0; UI.draw(h);
ok(shots.length === 1, 'Phase 2 partial Cut 1 fires single projectile (got ' + shots.length + ')');
tr.phaseAt = performance.now() - (UI.TRAIN_P2_CUT1_MS + Math.floor(UI.TRAIN_P2_CUT2_MS / 2));
shots.length = 0; mons.length = 0; UI.draw(h);
ok(shots.length === 1 && mons.some(m => m.id === 'dmgz_mogera'),
  'Phase 2 partial Cut 2 draws M.O.G.E.R.A. with single incoming projectile');
tr.phaseAt = performance.now() - (UI.TRAIN_P2_CUT1_MS + UI.TRAIN_P2_CUT2_MS + 100);
h.ops.length = 0; UI.draw(h);
ok(h.ops.some(o => o.color === '#ffd700') && h.ops.length === 512,
  'Phase 2 partial plays 750ms full-screen hit burst after Cut 2 (wcaiWFnHg4M 06:25-06:26)');
UI.tickMinigame(h);
ok(tr.phase === 'p2_fire', 'Phase 2 partial stays in p2_fire during 750ms hit burst');
tr.phaseAt = performance.now() - (UI.TRAIN_P2_CUT1_MS + UI.TRAIN_P2_CUT2_MS + UI.TRAIN_P2_BURST_MS + 50);
UI.tickMinigame(h);
ok(tr.phase === 'p2_result', 'Phase 2 partial advances to p2_result after Cut 1 + Cut 2 + 750ms burst');

// v382: Phase 2 win uses official dmgz_mogera 'hurt' sprite from dmc-godzilla.pack (no hand-drawn MOGERA_DEFEATED)
const uiSrc = require('fs').readFileSync(require('path').join(__dirname, '../js/devices/dmc-godzilla/ui.js'), 'utf8');
ok(!uiSrc.includes('MOGERA_DEFEATED'), 'hand-drawn MOGERA_DEFEATED removed from ui.js');
tr.phase = 'p2_result'; tr.p2Won = true;
mons.length = 0; UI.draw(h);
ok(mons.some(m => m.id === 'dmgz_mogera' && m.frame === 'hurt' && m.x === 8 && m.y === 0),
  'Phase 2 win p2_result draws official dmgz_mogera_hurt sprite at (2,0)');

// v383: Phase 1 intro settles at x=16 (64px) fully visible; p1_wave clips monster at x=22 (88px) alternating idle0/idle1 at 2 Hz (manual p.13, MJmjo2MbNQ8)
tr.phase = 'p1_intro'; tr.phaseAt = performance.now() - 650;
mons.length = 0; UI.draw(h);
ok(mons.some(m => m.id === st.mon && m.x === 64 && m.y === 0 && m.flip === false),
  'Phase 1 p1_intro settles monster fully visible at x=16');
tr.phase = 'p1_wave'; tr.phaseAt = performance.now() - 100;
const origTrainTick = h.animTick;
h.animTick = () => 0;
mons.length = 0; UI.draw(h);
ok(mons.some(m => m.id === st.mon && m.x === 88 && m.y === 0 && m.frame === 'idle0' && m.flip === false),
  'Phase 1 p1_wave beat 0 draws monster clipped at x=22 in idle0');
h.animTick = () => 1;
mons.length = 0; UI.draw(h);
ok(mons.some(m => m.id === st.mon && m.x === 88 && m.y === 0 && m.frame === 'idle1' && m.flip === false),
  'Phase 1 p1_wave beat 1 draws monster clipped at x=22 in idle1');
h.animTick = origTrainTick;

// v374: Official DMC 541 & 542 2-frame 8x8 gloom icon (#081c5a), alternating every 500ms (541 first)
const expGloomPal = [null, '#081c5a'];
const expGloom541 = [
  '00000000',
  '00000000',
  '00000000',
  '00000000',
  '00000000',
  '00011000',
  '00011000',
  '00100000'
];
const expGloom542 = [
  '00001100',
  '00001111',
  '00011111',
  '00011110',
  '00000110',
  '00100000',
  '01110000',
  '00100000'
];
ok(!uiSrc.includes('GLOOM_ICON') && !uiSrc.includes('#2040a8') && !uiSrc.includes('#182870'),
  'hand-drawn GLOOM_ICON and invented #2040a8/#182870 removed from ui.js');
ok(!uiSrc.includes('ANGRY_ICON') && !uiSrc.includes('#e02020') && !uiSrc.includes('#f08820'),
  'hand-drawn ANGRY_ICON and invented #e02020/#f08820 removed from ui.js');
ok(JSON.stringify(UI.GLOOM_541_542_PAL) === JSON.stringify(expGloomPal), 'GLOOM_541_542_PAL matches official 541/542 (#081c5a)');
ok(JSON.stringify(UI.GLOOM_541) === JSON.stringify(expGloom541), 'GLOOM_541 8x8 pixels match official /workspace/dmc-ref/v1/541.png');
ok(JSON.stringify(UI.GLOOM_542) === JSON.stringify(expGloom542), 'GLOOM_542 8x8 pixels match official /workspace/dmc-ref/v1/542.png');

function expectGloomPixels(ops, grid, label) {
  const gloomOps = ops.filter(o => o.color === '#081c5a');
  let expCount = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (grid[r][c] === '1') {
        expCount++;
        ok(gloomOps.some(o => o.x === (24 + c) * 4 && o.y === r * 4),
          label + ' pixel (' + c + ',' + r + ') drawn at (' + (24 + c) + ',' + r + ')');
      }
    }
  }
  ok(gloomOps.length === expCount, label + ' draws exact pixel count ' + expCount + ' (got ' + gloomOps.length + ')');
}

// v382: Phase 1 wrong-lane failure (yy2CyRgX2zk 06:16-06:25): 600ms missed shot -> 750ms full-screen hit burst -> 4000ms (8 beats) idle0/angry + 541/542 -> play keeping TRAIN lit (sel=2)
h.setSel(2);
tr.phase = 'p1_fail'; tr.timedOut = false; tr.shotHeight = 0; tr.waves[tr.wave] = 1;
tr.phaseAt = performance.now() - 150;
shots.length = 0; UI.draw(h);
ok(shots.length === 1, 'p1_fail wrong-lane press draws missed shot during first 600ms');
// Full-screen hit burst (600..1350ms)
tr.phaseAt = performance.now() - (UI.TRAIN_P1_MISS_SHOT_MS + 100);
h.ops.length = 0; UI.draw(h);
ok(h.ops.some(o => o.color === '#ffd700') && h.ops.length === 512, 'p1_fail wrong-lane draws 750ms full-screen hit burst before fail reaction');
// Gloom beat 0 (gElapsed=100ms): idle0 + frame 541
const p1GloomBase = UI.TRAIN_P1_MISS_SHOT_MS + UI.TRAIN_P1_BURST_MS;
tr.phaseAt = performance.now() - (p1GloomBase + 100);
mons.length = 0; h.ops.length = 0; UI.draw(h);
ok(mons.some(m => m.frame === 'idle0' && m.x === 32), 'p1_fail wrong-lane beat 0 draws idle0 at (8,0)');
expectGloomPixels(h.ops, expGloom541, 'p1_fail wrong-lane beat 0 (541)');
// Gloom beat 1 (gElapsed=600ms): angry + frame 542
tr.phaseAt = performance.now() - (p1GloomBase + 600);
mons.length = 0; h.ops.length = 0; UI.draw(h);
ok(mons.some(m => m.frame === 'angry' && m.x === 32), 'p1_fail wrong-lane beat 1 draws angry at (8,0)');
expectGloomPixels(h.ops, expGloom542, 'p1_fail wrong-lane beat 1 (542)');
// Gloom beat 2 (gElapsed=1100ms): idle0 + frame 541
tr.phaseAt = performance.now() - (p1GloomBase + 1100);
mons.length = 0; h.ops.length = 0; UI.draw(h);
ok(mons.some(m => m.frame === 'idle0' && m.x === 32), 'p1_fail wrong-lane beat 2 draws idle0 at (8,0)');
expectGloomPixels(h.ops, expGloom541, 'p1_fail wrong-lane beat 2 (541)');
tr.phaseAt = performance.now() - (UI.TRAIN_P1_FAIL_MS - 100);
UI.tickMinigame(h);
ok(tr.on && tr.phase === 'p1_fail', 'p1_fail wrong-lane stays active through full 5350ms duration');
tr.phaseAt = performance.now() - (UI.TRAIN_P1_FAIL_MS + 50);
UI.tickMinigame(h);
ok(!tr.on && h.view === 'play' && h.getSel() === 2, 'p1_fail exits directly to play after TRAIN_P1_FAIL_MS keeping TRAIN icon lit (sel=2)');
ok(!UI._state().poseFx.name || UI._state().poseFx.until <= performance.now(),
  'p1_fail does NOT replay a duplicate gloom pose on play');

// v382: Phase 1 timeout skips missed shot -> 750ms full-screen hit burst -> 4000ms (8 beats) idle0/angry + 541/542 -> play (sel=2)
st.weight = 25; st.dmgz.gCells = 20; st.dp = 0;
const encBeforeTo = st.dmgz.encIdx;
h.setSel(2);
UI.startTraining(h);
const trTo = UI._state().train;
trTo.phase = 'p1_wave'; trTo.wave = 1; trTo.waves[1] = 0; trTo.shotHeight = 0; // stale shotHeight matching wave 1 target!
trTo.phaseAt = performance.now() - 1850;
UI.tickMinigame(h);
ok(trTo.phase === 'p1_fail' && trTo.timedOut === true, 'Phase 1 timeout enters p1_fail with timedOut=true');
ok(st.weight === 24 && st.dmgz.gCells === 18 && st.dmgz.encIdx === (encBeforeTo + 1) % 16 && st.dp === 0,
  'Phase 1 timeout applies -1g weight, -2 G-Cells, advances encIdx, and does not touch DP');
trTo.phaseAt = performance.now() - 150;
shots.length = 0; h.ops.length = 0; mons.length = 0; UI.draw(h);
ok(shots.length === 0, 'Phase 1 timeout skips missed-shot segment and fires ZERO bullets (got ' + shots.length + ')');
ok(h.ops.some(o => o.color === '#ffd700') && h.ops.length === 512, 'Phase 1 timeout immediately plays 750ms full-screen hit burst');
trTo.phaseAt = performance.now() - (UI.TRAIN_P1_BURST_MS + 100);
mons.length = 0; h.ops.length = 0; UI.draw(h);
ok(mons.some(m => m.frame === 'idle0' && m.x === 32), 'Phase 1 timeout gloom beat 0 renders idle0 at (8,0)');
expectGloomPixels(h.ops, expGloom541, 'p1_fail timeout beat 0 (541)');
trTo.phaseAt = performance.now() - (UI.TRAIN_P1_BURST_MS + 600);
mons.length = 0; h.ops.length = 0; UI.draw(h);
ok(mons.some(m => m.frame === 'angry' && m.x === 32), 'Phase 1 timeout gloom beat 1 renders angry at (8,0)');
expectGloomPixels(h.ops, expGloom542, 'p1_fail timeout beat 1 (542)');
const toTotalMs = UI.TRAIN_P1_BURST_MS + UI.TRAIN_P1_GLOOM_MS;
trTo.phaseAt = performance.now() - (toTotalMs - 100);
UI.tickMinigame(h);
ok(trTo.on && trTo.phase === 'p1_fail', 'Phase 1 timeout stays in gloom until burst + TRAIN_P1_GLOOM_MS');
trTo.phaseAt = performance.now() - (toTotalMs + 50);
UI.tickMinigame(h);
ok(!trTo.on && h.view === 'play' && h.getSel() === 2,
  'Phase 1 timeout exits directly to play after burst + TRAIN_P1_GLOOM_MS (4750ms) keeping TRAIN icon lit (sel=2)');

// v374/v380: Low-mood gloom pose on play screen alternates 541 -> 542 every 500ms at (24, 0)
const pfGloom = UI._state().poseFx;
pfGloom.name = 'hurt'; pfGloom.badge = 'gloom';
pfGloom.startedAt = performance.now() - 100; pfGloom.until = pfGloom.startedAt + 2000;
h.setView('play'); h.ops.length = 0; UI.draw(h);
expectGloomPixels(h.ops, expGloom541, 'low-mood gloom pose beat 0 (541)');
pfGloom.startedAt = performance.now() - 600; pfGloom.until = pfGloom.startedAt + 2000;
h.ops.length = 0; UI.draw(h);
expectGloomPixels(h.ops, expGloom542, 'low-mood gloom pose beat 1 (542)');
pfGloom.name = null; pfGloom.badge = null; pfGloom.until = 0;

// v358/v382: Phase 2 big win keeps TRAIN icon lit (sel=2) and triggers 3000ms (6 beats) single top-right (24, 0) sun happy pose
h.setSel(2);
UI.startTraining(h);
const trW = UI._state().train;
trW.phase = 'p2_result'; trW.p2Won = true;
trW.phaseAt = performance.now() - (UI.TRAIN_P2_RESULT_MS - 100);
UI.tickMinigame(h);
ok(trW.on && trW.phase === 'p2_result', 'p2_result stays on wreckage until TRAIN_P2_RESULT_MS');
trW.phaseAt = performance.now() - (UI.TRAIN_P2_RESULT_MS + 50);
UI.tickMinigame(h);
ok(h.view === 'play' && h.getSel() === 2 && UI._state().poseFx.name === 'happy' && UI._state().poseFx.badge === 'sun',
  'p2_result win keeps TRAIN icon lit (sel=2) and starts everyday happy sun pose');

// v382: Phase 2 partial (<4 bars) plays 4000ms 541/542 reaction pose (wcaiWFnHg4M 06:27-06:31) and keeps TRAIN lit;
// C cancel keeps TRAIN lit (wcaiWFnHg4M 05:20) and advances encIdx (Humulos & nhoko)
h.setSel(2);
UI.startTraining(h);
const trL = UI._state().train;
trL.phase = 'p2_result'; trL.p2Won = false;
trL.phaseAt = performance.now() - (UI.TRAIN_P2_RESULT_MS + 50);
UI.tickMinigame(h);
const partPf = UI._state().poseFx;
ok(h.view === 'play' && h.getSel() === 2 && partPf.name === 'angry' && partPf.badge === 'heal' && Math.abs((partPf.until - partPf.startedAt) - 4000) <= 20,
  'p2_result partial keeps TRAIN lit (sel=2) and triggers 4000ms 541/542 angry/heal reaction');
partPf.name = null; partPf.badge = null; partPf.until = 0;

const encBeforeC = st.dmgz.encIdx;
h.setSel(2);
UI.startTraining(h);
UI._state().train.phase = 'p1_wave';
UI.pressC(h);
ok(h.view === 'play' && h.getSel() === 2 && st.dmgz.encIdx === (encBeforeC + 1) % 16,
  'pressing C to cancel training keeps TRAIN icon lit (sel=2) and advances encIdx');
// Restore happy sun pose assertions below
UI.startTraining(h);
const trSun = UI._state().train;
trSun.phase = 'p2_result'; trSun.p2Won = true;
trSun.phaseAt = performance.now() - (UI.TRAIN_P2_RESULT_MS + 50);
UI.tickMinigame(h);
const happyDur = UI._state().poseFx.until - UI._state().poseFx.startedAt;
ok(Math.abs(happyDur - 3000) <= 20, 'everyday happy pose lasts 3000ms (6 beats, got ' + happyDur + ')');
// Beat 0: idle0, no sun; Beat 1: happy + single official 540 sun in top-right (24,0) only
const sunPalette = UI.SUN_540_PAL.filter(Boolean);
const skull544Palette = UI.SKULL_544_PAL.filter(Boolean);
UI._state().poseFx.startedAt = performance.now() - 100;
UI._state().poseFx.until = UI._state().poseFx.startedAt + 3000;
mons.length = 0; h.ops.length = 0; UI.draw(h);
ok(mons.some(m => m.frame === 'idle0' && m.x === 32), 'everyday happy beat 0 draws idle0 at (8,0)');
ok(!h.ops.some(o => sunPalette.includes(o.color)), 'everyday happy beat 0 draws no sun');
UI._state().poseFx.startedAt = performance.now() - 600;
UI._state().poseFx.until = UI._state().poseFx.startedAt + 3000;
mons.length = 0; h.ops.length = 0; UI.draw(h);
ok(mons.some(m => m.frame === 'happy' && m.x === 32), 'everyday happy beat 1 draws happy at (8,0)');
const singleSun = h.ops.filter(o => sunPalette.includes(o.color));
ok(singleSun.length > 0 && singleSun.every(o => o.x >= 96 && o.y < 32),
  'everyday happy draws single 8x8 official 540 sun strictly in top-right (24,0) quadrant');
for (const c of sunPalette) ok(singleSun.some(o => o.color === c), 'everyday happy sun renders 540 color ' + c);

// v358: Refuse head-shake = 4000ms (8 beats), left/right flip from startedAt, no badge, clears sel on finish
UI.resetUi();
h.setView('play'); h.setSel(6); // MEDIC on healthy monster -> refuse!
UI.pressB(h);
const rf = UI._state().poseFx;
ok(rf.name === 'refuse' && !rf.badge, 'refuse sets refuse pose with zero emotion badge');
const refDur = rf.until - rf.startedAt;
ok(Math.abs(refDur - 4000) <= 20, 'refuse lasts 4000ms (8 beats, got ' + refDur + ')');
// Beat 0 (flip=false) vs Beat 1 (flip=true), zero sun/angry/gloom/skull
rf.startedAt = performance.now() - 100; rf.until = rf.startedAt + 4000;
mons.length = 0; h.ops.length = 0; h.items.length = 0; UI.draw(h);
ok(mons.some(m => m.frame === 'refuse' && m.x === 32 && m.flip === false), 'refuse beat 0 faces left (flip=false) at (8,0)');
ok(!h.ops.some(o => sunPalette.includes(o.color) || o.color === '#e02020' || o.color === '#081c5a') && h.items.length === 0,
  'refuse draws zero emotion or status icons');
rf.startedAt = performance.now() - 600; rf.until = rf.startedAt + 4000;
mons.length = 0; UI.draw(h);
ok(mons.some(m => m.frame === 'refuse' && m.x === 32 && m.flip === true), 'refuse beat 1 flips right (flip=true)');
// After 4000ms: settles back to play and clears icon selection (sel = -1)
rf.startedAt = performance.now() - 4100; rf.until = rf.startedAt + 4000;
UI.tickMinigame(h);
ok(!UI._state().poseFx.name && h.getSel() === -1, 'refuse completion clears poseFx and cancels icon selection');

// v373: Injured idle alternates official DMC 543 (ITEMS.skull, beat 0) and 544 (SKULL_544, beat 1) at (24, 0)
st.injured = true;
st.dmgz.healDoses = 0;
let fakeTick = 0;
const origAnimTick = h.animTick;
h.animTick = () => fakeTick;
fakeTick = 0;
mons.length = 0; h.items.length = 0; h.ops.length = 0; UI.draw(h);
ok(mons.some(m => m.frame === 'sick' && m.x === 32), 'injured idle beat 0 draws sick centered at (8,0)');
ok(h.items.some(i => i.name === 'skull' && i.x === 96 && i.y === 0), 'injured idle beat 0 draws official 543 ITEMS.skull at (24,0)');
ok(!h.ops.some(o => skull544Palette.includes(o.color)), 'injured idle beat 0 does not draw 544 skull');

fakeTick = 1;
mons.length = 0; h.items.length = 0; h.ops.length = 0; UI.draw(h);
ok(mons.some(m => m.frame === 'hurt' && m.x === 32), 'injured idle beat 1 draws hurt centered at (8,0)');
ok(!h.items.some(i => i.name === 'skull'), 'injured idle beat 1 replaces 543 with 544 skull');
const sk544Px = h.ops.filter(o => skull544Palette.includes(o.color));
ok(sk544Px.length > 0 && sk544Px.every(o => o.x >= 96 && o.y < 32), 'injured idle beat 1 draws official 544 skull strictly in (24,0)');
h.animTick = origAnimTick;

// v364/v380: MEDIC non-curing dose plays 8x500ms (4000ms) DMC 541/542 heal crosses at (24,0),
// alternating idle0 (even beats + 541) and angry (odd beats + 542) at (8,0) facing left with skull hidden;
// curing dose plays 3000ms happy + sun with no crosses; both clear sel=-1.
const medicIdx = UI.SELECTABLE.indexOf('MEDIC');
h.setView('play'); h.setSel(medicIdx);
UI.pressB(h); // dmgz_agumon requires 2 doses: dose 1 -> uncured (angry + heal badge, 4000ms)
const healPf = UI._state().poseFx;
ok(st.injured && healPf.name === 'angry' && healPf.badge === 'heal' && h.getSel() === -1,
  'MEDIC dose 1 (uncured) clears sel=-1 and starts angry pose with heal badge');
const healDur = healPf.until - healPf.startedAt;
ok(Math.abs(healDur - 4000) <= 20, 'MEDIC uncured heal animation lasts 4000ms (8x500ms, got ' + healDur + ')');

for (let b = 0; b < 8; b++) {
  healPf.startedAt = performance.now() - (b * 500 + 100);
  healPf.until = healPf.startedAt + 4000;
  mons.length = 0; h.items.length = 0; h.ops.length = 0; UI.draw(h);
  const expFrame = (b % 2 === 1) ? 'angry' : 'idle0';
  ok(mons.some(m => m.frame === expFrame && m.x === 32 && m.y === 0 && m.flip === false),
    'MEDIC heal beat ' + b + ' draws ' + expFrame + ' at (8,0) facing left');
  expectGloomPixels(h.ops, (b % 2 === 1) ? expGloom542 : expGloom541,
    'MEDIC heal beat ' + b + ' (' + ((b % 2 === 1) ? '542' : '541') + ' at (24,0))');
  ok(!h.items.some(i => i.name === 'skull') && !h.ops.some(o => skull544Palette.includes(o.color)),
    'MEDIC heal beat ' + b + ' hides injured skull');
  ok(!h.ops.some(o => o.color === '#e02020' || o.color === '#f08820'),
    'MEDIC heal beat ' + b + ' draws no legacy ANGRY_ICON colors');
}

healPf.startedAt = performance.now() - 4100;
healPf.until = healPf.startedAt + 4000;
UI.tickMinigame(h);
ok(!UI._state().poseFx.name && h.getSel() === -1, 'after uncured MEDIC pose settles, sel stays -1');
mons.length = 0; h.items.length = 0; h.ops.length = 0; UI.draw(h);
ok(h.items.some(i => i.name === 'skull' && i.x === 96 && i.y === 0),
  'after uncured MEDIC 4000ms animation finishes, injured skull returns at (24,0)');

h.setSel(medicIdx);
UI.pressB(h); // dose 2 -> cured (happy sun 3000ms, no crosses)
ok(!st.injured && UI._state().poseFx.name === 'happy' && UI._state().poseFx.badge === 'sun' && h.getSel() === -1,
  'MEDIC dose 2 (cured) clears icon selection (sel=-1) and plays 3000ms single-sun happy pose');
UI._state().poseFx.startedAt = performance.now() - 600;
UI._state().poseFx.until = UI._state().poseFx.startedAt + 3000;
h.ops.length = 0; UI.draw(h);
ok(h.ops.some(o => sunPalette.includes(o.color)) && !h.ops.some(o => o.color === '#081c5a'),
  'MEDIC dose 2 (cured) shows happy sun and no heal crosses');
UI._state().poseFx.until = performance.now() - 10;
UI.tickMinigame(h);
ok(!UI._state().poseFx.name && h.getSel() === -1, 'after cured MEDIC pose settles, sel stays -1');

console.log('Training FX regression test: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
