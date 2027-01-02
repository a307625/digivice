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

// Phase 2 win: projectiles, then full-screen burst frames
tr.phase = 'p2_fire'; tr.p2Won = true;
tr.phaseAt = performance.now() - 450;
shots.length = 0; UI.draw(h);
ok(shots.length >= 2, 'Phase 2 win fires two projectiles from the monster (got ' + shots.length + ')');
tr.phaseAt = performance.now() - 1000;
shots.length = 0; UI.draw(h);
ok(shots.length >= 1, 'Phase 2 win projectiles reach M.O.G.E.R.A. (got ' + shots.length + ')');
tr.phaseAt = performance.now() - 1200;
h.ops.length = 0; UI.draw(h);
ok(h.ops.some(o => o.color === '#ffd700'), 'Phase 2 win shows full-screen burst frame A');
tr.phaseAt = performance.now() - 1330;
h.ops.length = 0; UI.draw(h);
ok(h.ops.some(o => o.color === '#f7f7ff'), 'Phase 2 win shows full-screen burst frame B');

// v358: Phase 1 failure (p1_fail) plays a single unified gloom segment and returns to play without duplicate poseFx
tr.phase = 'p1_fail';
tr.phaseAt = performance.now() - 900;
h.ops.length = 0; UI.draw(h);
ok(h.ops.some(o => o.color === '#2040a8' || o.color === '#182870'), 'p1_fail draws blue GLOOM_ICON during single gloom segment');
tr.phaseAt = performance.now() - 2000;
UI.tickMinigame(h);
ok(tr.on && tr.phase === 'p1_fail', 'p1_fail stays active through unified gloom duration');
tr.phaseAt = performance.now() - (UI.TRAIN_P1_FAIL_MS + 50);
UI.tickMinigame(h);
ok(!tr.on && h.view === 'play', 'p1_fail exits directly to play after TRAIN_P1_FAIL_MS');
ok(!UI._state().poseFx.name || UI._state().poseFx.until <= performance.now(),
  'p1_fail does NOT replay a duplicate gloom pose on play');

// v358: Phase 2 big win triggers 3000ms (6 beats) single top-right (24, 0) sun happy pose
UI.startTraining(h);
const trW = UI._state().train;
trW.phase = 'p2_result'; trW.p2Won = true;
trW.phaseAt = performance.now() - 1500;
UI.tickMinigame(h);
ok(h.view === 'play' && UI._state().poseFx.name === 'happy' && UI._state().poseFx.badge === 'sun',
  'p2_result win starts everyday happy sun pose');
const happyDur = UI._state().poseFx.until - UI._state().poseFx.startedAt;
ok(Math.abs(happyDur - 3000) <= 20, 'everyday happy pose lasts 3000ms (6 beats, got ' + happyDur + ')');
// Beat 0: idle0, no sun; Beat 1: happy + single sun in top-right (24,0) only
UI._state().poseFx.startedAt = performance.now() - 100;
UI._state().poseFx.until = UI._state().poseFx.startedAt + 3000;
mons.length = 0; h.ops.length = 0; UI.draw(h);
ok(mons.some(m => m.frame === 'idle0' && m.x === 32), 'everyday happy beat 0 draws idle0 at (8,0)');
ok(!h.ops.some(o => o.color === UI.SUN_COLOR), 'everyday happy beat 0 draws no sun');
UI._state().poseFx.startedAt = performance.now() - 600;
UI._state().poseFx.until = UI._state().poseFx.startedAt + 3000;
mons.length = 0; h.ops.length = 0; UI.draw(h);
ok(mons.some(m => m.frame === 'happy' && m.x === 32), 'everyday happy beat 1 draws happy at (8,0)');
const singleSun = h.ops.filter(o => o.color === UI.SUN_COLOR);
ok(singleSun.length > 0 && singleSun.every(o => o.x >= 96 && o.y < 32),
  'everyday happy draws single 8x8 sun strictly in top-right (24,0) quadrant');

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
ok(!h.ops.some(o => o.color === UI.SUN_COLOR || o.color === '#e02020' || o.color === '#2040a8') && h.items.length === 0,
  'refuse draws zero emotion or status icons');
rf.startedAt = performance.now() - 600; rf.until = rf.startedAt + 4000;
mons.length = 0; UI.draw(h);
ok(mons.some(m => m.frame === 'refuse' && m.x === 32 && m.flip === true), 'refuse beat 1 flips right (flip=true)');
// After 4000ms: settles back to play and clears icon selection (sel = -1)
rf.startedAt = performance.now() - 4100; rf.until = rf.startedAt + 4000;
UI.tickMinigame(h);
ok(!UI._state().poseFx.name && h.getSel() === -1, 'refuse completion clears poseFx and cancels icon selection');

// v358: Injured idle stays centered alternating sick/hurt + top-right shared skull at (24, 0)
st.injured = true;
mons.length = 0; h.items.length = 0; UI.draw(h);
ok(mons.some(m => (m.frame === 'sick' || m.frame === 'hurt') && m.x === 32), 'injured idle draws sick/hurt centered at (8,0)');
ok(h.items.some(i => i.name === 'skull' && i.x === 96 && i.y === 0), 'injured idle blits shared skull at (24,0)');

console.log('Training FX regression test: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
