#!/usr/bin/env node
'use strict';

// Verifies 1-to-1 Bandai DM20 hardware training UI & layout against real hardware videos
// (PQgFMuwkpow, hu5ibonk64E, 3ZHCI8jMrDI) on latest main (6e49e15):
// 1) Single training ready/go: Digimon on right (x=16), B/W stacked power bar at x=8, no wall, no "!".
// 2) Single training result 2-stage cut:
//    - 0-360ms launch: Digimon on right fires shot (double stacked for tier>=2), no wall yet.
//    - 360-720ms wall cut: Digimon gone, 8x16 brick wall alone on left (col 0), shot flies in from right.
//    - 720-1100ms impact: alternates 7x7 diamond spark & 16x16 hit burst, no Digimon.
//    - 1100ms+: damaged/rubble wall alone on left (col 0), no Digimon.
// 3) Pure B/W drawPowerBar (5 dots wide, row-15 baseline + stacked bars, no translucent rgba).
// 4) Tag training: official 8x8 ringed shield during shot/block AND top-right of X VS Y scoreboard
//    (pet x=3, shield x=21, hits x=5, V x=11, S x=17, blocks x=23).
// 5) Dual-pet sleeping guard, C-cancel dm20TagRound sync, and C-skip completed training pose timer.

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
global.window = global;
global.EvolutionData = require(path.join(ROOT, 'js/evolution-data.js'));
global.Evolution = require(path.join(ROOT, 'js/evolution.js'));
global.Devices = require(path.join(ROOT, 'js/devices/registry.js'));
global.Dm20Data = require(path.join(ROOT, 'js/devices/dm20/data.js'));
global.Dm20Slots = require(path.join(ROOT, 'js/devices/dm20/slots.js'));
global.Dm20Engine = require(path.join(ROOT, 'js/devices/dm20/engine.js'));
const Engine = require(path.join(ROOT, 'js/engine.js'));
const Dm20UI = require(path.join(ROOT, 'js/devices/dm20/ui.js'));

let passed = 0, failed = 0;
function ok(cond, msg) {
  if (cond) passed++;
  else { failed++; console.error('FAIL:', msg); }
}

const DOT = 4;
function makeHost(extra) {
  const calls = [];
  const ctx = { fillStyle: '', fillRect() {}, save() {}, restore() {}, beginPath() {}, rect() {}, clip() {} };
  const h = Object.assign({
    DOT, MON: 1, ITEM: 1, INK: '#000', ctx,
    fx: (d) => d * DOT, fy: (d) => d * DOT,
    blitMon: (id, x, y, s, fr, flip) => calls.push({ k: 'mon', id, x: x / DOT, y: y / DOT, fr, flip: !!flip }),
    blitItem: (n, x, y) => calls.push({ k: 'item', n, x: x / DOT, y: y / DOT }),
    drawDots: (rows, col, row) => calls.push({ k: 'dots', rows, col, row }),
    drawBang: (x, y) => calls.push({ k: 'bang', x: x / DOT, y: y / DOT }),
    drawPowerBar: (x, p, full) => calls.push({ k: 'bar', x: x / DOT, p, full }),
    items: () => ({}), animTick: () => 0, lcdBg() {},
    attackItem: (m, v) => 'atk_' + (v || 'weak'),
    state: { mon: 'agumon' }, train: {}, charge: {}, battleFx: {}
  }, extra || {});
  h.calls = calls;
  return h;
}

const realNow = Date.now;
function at(ms, fn) { Date.now = () => ms; try { return fn(); } finally { Date.now = realNow; } }

// 1. Single training ready / go layout
{
  const hReady = makeHost({ train: { mode: 'wall', phase: 'ready', presses: 0 } });
  Dm20UI.drawWall(hReady);
  ok(!hReady.calls.some((c) => c.k === 'dots' || (c.k === 'item' && c.n === 'wall')), '1a: ready phase does not draw wall');
  ok(hReady.calls.some((c) => c.k === 'mon' && c.x === 16 && c.flip === false), '1b: ready puts Digimon on right facing left');

  const hGo = makeHost({ train: { mode: 'wall', phase: 'go', presses: 5 } });
  Dm20UI.drawWall(hGo);
  ok(!hGo.calls.some((c) => c.k === 'dots' || (c.k === 'item' && c.n === 'wall')), '1c: go phase does not draw wall');
  ok(hGo.calls.some((c) => c.k === 'bar' && c.x === 8), '1d: go phase draws stacked power bar beside Digimon at x=8');
  ok(!hGo.calls.some((c) => c.k === 'bang'), '1e: go phase has no "!" during wall mashing (matches hardware videos)');
}

// 2. Single training 2-stage result cut (Launch -> Wall Impact -> Explosion -> Rubble)
{
  const t0 = 10000;
  // Launch cut (dt = 100ms): Digimon right, double strong shot, no wall yet
  const hLaunch = makeHost({ train: { mode: 'wall', phase: 'result', done: true, doneAt: t0, tier: 3 } });
  at(t0 + 100, () => Dm20UI.drawWall(hLaunch));
  ok(hLaunch.calls.some((c) => c.k === 'mon' && c.x === 16 && c.fr === 'attack'), '2a: launch cut keeps Digimon on right in attack pose');
  ok(!hLaunch.calls.some((c) => c.k === 'dots'), '2b: launch cut does not draw wall yet');
  ok(hLaunch.calls.filter((c) => c.k === 'item' && c.n === 'atk_strong').length === 2, '2c: tier 2-3 fires double stacked strong blast');

  // Wall incoming cut (dt = 500ms): NO Digimon, 8x16 brick wall on left (col 0), shot flying in
  const hWall = makeHost({ train: { mode: 'wall', phase: 'result', done: true, doneAt: t0, tier: 3 } });
  at(t0 + 500, () => Dm20UI.drawWall(hWall));
  ok(!hWall.calls.some((c) => c.k === 'mon'), '2d: wall cut removes Digimon (camera pans to wall)');
  ok(hWall.calls.some((c) => c.k === 'dots' && c.col === 0 && c.row === 0 && c.rows.length === 16 && c.rows[0].length === 8), '2e: wall cut draws 8x16 brick wall at col 0');
  ok(hWall.calls.filter((c) => c.k === 'item' && c.n === 'atk_strong').length === 2, '2f: double blast flies in across wall screen');

  // Impact cut (dt = 750ms -> spark, dt = 850ms -> hit)
  const hSpark = makeHost({ train: { mode: 'wall', phase: 'result', done: true, doneAt: t0, tier: 3 } });
  at(t0 + 750, () => Dm20UI.drawWall(hSpark));
  ok(!hSpark.calls.some((c) => c.k === 'mon'), '2g: impact cut has no Digimon');
  ok(hSpark.calls.some((c) => c.k === 'dots' && c.col === 4 && c.row === 4 && c.rows.length === 7), '2h: impact alternates 7x7 diamond spark');

  const hHit = makeHost({ train: { mode: 'wall', phase: 'result', done: true, doneAt: t0, tier: 3 } });
  at(t0 + 850, () => Dm20UI.drawWall(hHit));
  ok(hHit.calls.some((c) => c.k === 'item' && c.n === 'hit' && c.x === 0 && c.y === 0), '2i: impact alternates 16x16 hit burst at (0,0)');

  // After-damage wall cut (dt = 1200ms): rubble alone on left, no Digimon
  const hRubble = makeHost({ train: { mode: 'wall', phase: 'result', done: true, doneAt: t0, tier: 2 } });
  at(t0 + 1200, () => Dm20UI.drawWall(hRubble));
  ok(!hRubble.calls.some((c) => c.k === 'mon'), '2j: post-impact rubble screen has no Digimon');
  ok(hRubble.calls.some((c) => c.k === 'dots' && c.col === 0 && c.row === 0 && c.rows.length === 16), '2k: post-impact draws damaged wall tier at col 0');
}

// 3. Pure B/W drawPowerBar in js/ui.js
{
  const uiSrc = fs.readFileSync(path.join(ROOT, 'js/ui.js'), 'utf8');
  const barFn = (uiSrc.match(/function drawPowerBar\([\s\S]*?\n  \}/) || [''])[0];
  ok(!/rgba\(/.test(barFn), '3a: drawPowerBar uses pure B/W INK with no translucent rgba background');
  ok(/5 \* DOT/.test(barFn) && /fy\(15\)/.test(barFn), '3b: drawPowerBar draws 5-dot wide stacked bar with row-15 baseline');
}

// 4. Tag training official 8x8 ringed shield & scoreboard spacing
{
  const hShot = makeHost({ train: { mode: 'tag', pattern: 'ABABB', shot: 0, phase: 'shot', phaseAt: Date.now(), lastBtn: 'A', lastHit: true, guard: 'gabumon', shooter: 'agumon' } });
  Dm20UI.drawTag(hShot);
  ok(hShot.calls.some((c) => c.k === 'dots' && c.col === 8 && c.row === 8 && c.rows.length === 8), '4a: tag shot draws 8x8 ringed shield on guard opposite row');

  const hScore = makeHost({ train: { mode: 'tag', pattern: 'ABABB', shot: 5, hits: 3, done: true, doneAt: Date.now() - 1000, guard: 'gabumon', shooter: 'agumon' } });
  Dm20UI.drawTag(hScore);
  ok(hScore.calls.some((c) => c.k === 'dots' && c.col === 3 && c.row === 0 && c.rows.length === 6), '4b: scoreboard top-left draws 8x6 Botamon mark at x=3, row 0');
  ok(hScore.calls.some((c) => c.k === 'dots' && c.col === 23 && c.row === 0 && c.rows.length === 8), '4c: scoreboard top-right draws full 8x8 pointed shield at x=23, row 0');
  ok(hScore.calls.some((c) => c.k === 'dots' && c.col === 6 && c.row === 10 && c.rows.length === 5), '4d: scoreboard hits 3x5 digit at x=6, row 10');
  ok(hScore.calls.some((c) => c.k === 'dots' && c.col === 13 && c.row === 10) &&
     hScore.calls.some((c) => c.k === 'dots' && c.col === 18 && c.row === 10), '4e: scoreboard small V / S at x=13, 18, row 10');
  ok(!hScore.calls.some((c) => c.k === 'item' && c.n === 'shot'), '4f: scoreboard no longer uses missile shot icon');
}

// 5. Dual-pet sleeping guard, C-cancel tag round sync, C-skip completed pose
{
  const s = Engine.defaultState(1, 'zuba');
  s.mon = 'agumon';
  s.sleeping = false;
  s.dead = false;
  Engine.migrateState(s);
  s.secondEggUnlocked = true;
  const h = Engine.dm20HatchSecond(s, 2, null);
  ok(h && h.ok, '5_setup: hatch second egg succeeds');
  Engine.dm20WithPet(s, 1, (p) => {
    p.mon = 'gabumon';
    p.sleeping = false;
    p.dead = false;
    Engine.applySpeciesCare(p, { setWeight: true });
  });
  s.activeView = 'both';
  ok(Engine.dm20CanTagTrain(s) === true, '5a: two awake rookies can tag train');

  s.slots[1].sleeping = true;
  ok(Engine.dm20CanTagTrain(s) === false, '5b: cannot tag train when partner is sleeping');
  s.slots[1].sleeping = false;

  s.dm20TagActive = true;
  s.dm20TagRound = 2;
  s.slots[0].dm20TagRound = 2;
  s.slots[1].dm20TagRound = 2;
  Engine.cancelTraining(s);
  ok(s.dm20TagRound === 3 && s.slots[0].dm20TagRound === 3 && s.slots[1].dm20TagRound === 3,
    '5c: C-cancel advances and syncs dm20TagRound to both slots');

  const uiSrc = fs.readFileSync(path.join(ROOT, 'js/ui.js'), 'utf8');
  ok(/if \(view === 'train'\) \{[\s\S]{0,260}if \(train && train\.done\) nextTrainGen\(\);/.test(uiSrc),
    '5d: C on completed training calls nextTrainGen() to cancel pending pose timer');
}

console.log(`DM20 training audit test: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
