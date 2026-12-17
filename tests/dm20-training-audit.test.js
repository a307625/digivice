#!/usr/bin/env node
'use strict';

// Verifies DM20 Training hardware audit fixes against latest main (f31b05b):
// 1) Single training: no wall drawn during ready/go; power bar always on left during go; wall appears on result.
// 2) Tag training: official 8x8 ringed target/shield during shot/block AND top-right of X VS Y scoreboard.
// 3) Tag training: blocked if either pet is sleeping in dual-pet 'both' view.
// 4) Tag training: C-cancel in dual-pet mode syncs dm20TagRound across both slots.
// 5) Single training: C on finished training result cancels pending pose timer (nextTrainGen).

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
    attackItem: () => 'atk_weak',
    state: { mon: 'agumon' }, train: {}, charge: {}, battleFx: {}
  }, extra || {});
  h.calls = calls;
  return h;
}

// 1. Single training ready/go/result wall & power bar
{
  const hReady = makeHost({ train: { mode: 'wall', phase: 'ready', presses: 0 } });
  Dm20UI.drawWall(hReady);
  ok(!hReady.calls.some((c) => c.k === 'item' && c.n === 'wall'), '1a: ready phase does not draw wall');
  ok(hReady.calls.some((c) => c.k === 'mon' && c.x === 16 && c.flip === false), '1b: ready puts Digimon on right facing left');

  const hGo0 = makeHost({ train: { mode: 'wall', phase: 'go', presses: 0 } });
  Dm20UI.drawWall(hGo0);
  ok(!hGo0.calls.some((c) => c.k === 'item' && c.n === 'wall'), '1c: go phase (0 presses) does not draw wall');
  ok(hGo0.calls.some((c) => c.k === 'bar' && c.x === 4), '1d: go phase (0 presses) draws power bar on left');
  ok(hGo0.calls.some((c) => c.k === 'bang' && c.x === 12), '1e: go phase draws ! clear of Digimon');

  const hRes = makeHost({ train: { mode: 'wall', phase: 'result', done: true, doneAt: Date.now() - 100, tier: 3 } });
  Dm20UI.drawWall(hRes);
  ok(hRes.calls.some((c) => c.k === 'item' && c.n === 'wall' && c.x === 0), '1f: result phase draws wall on left');
}

// 2. Tag training official 8x8 ringed shield on shot, block, and scoreboard
{
  const hShot = makeHost({ train: { mode: 'tag', pattern: 'ABABB', shot: 0, phase: 'shot', phaseAt: Date.now(), lastBtn: 'A', lastHit: true, guard: 'gabumon', shooter: 'agumon' } });
  Dm20UI.drawTag(hShot);
  ok(hShot.calls.some((c) => c.k === 'dots' && c.col === 8 && c.row === 8 && c.rows.length === 8), '2a: tag shot draws 8x8 ringed shield on guard opposite row');

  const hScore = makeHost({ train: { mode: 'tag', pattern: 'ABABB', shot: 5, hits: 3, done: true, doneAt: Date.now() - 1000, guard: 'gabumon', shooter: 'agumon' } });
  Dm20UI.drawTag(hScore);
  ok(hScore.calls.some((c) => c.k === 'dots' && c.col === 21 && c.row === 0 && c.rows.length === 8), '2b: scoreboard top-right draws 8x8 ringed shield');
  ok(!hScore.calls.some((c) => c.k === 'item' && c.n === 'shot'), '2c: scoreboard no longer uses missile shot icon');
}

// 3 & 4. Dual-pet sleeping guard & C-cancel tag round sync
{
  const s = Engine.defaultState(1, 'zuba');
  s.mon = 'agumon';
  s.sleeping = false;
  s.dead = false;
  Engine.migrateState(s);
  s.secondEggUnlocked = true;
  const h = Engine.dm20HatchSecond(s, 2, null);
  ok(h && h.ok, '3_setup: hatch second egg succeeds');
  Engine.dm20WithPet(s, 1, (p) => {
    p.mon = 'gabumon';
    p.sleeping = false;
    p.dead = false;
    Engine.applySpeciesCare(p, { setWeight: true });
  });
  s.activeView = 'both';
  ok(Engine.dm20CanTagTrain(s) === true, '3a: two awake rookies can tag train');

  s.slots[1].sleeping = true;
  ok(Engine.dm20CanTagTrain(s) === false, '3b: cannot tag train when partner is sleeping');
  s.slots[1].sleeping = false;

  s.dm20TagActive = true;
  s.dm20TagRound = 2;
  s.slots[0].dm20TagRound = 2;
  s.slots[1].dm20TagRound = 2;
  Engine.cancelTraining(s);
  ok(s.dm20TagRound === 3 && s.slots[0].dm20TagRound === 3 && s.slots[1].dm20TagRound === 3,
    '4: C-cancel advances and syncs dm20TagRound to both slots');
}

// 5. C on finished training cancels pending pose timer
{
  const uiSrc = fs.readFileSync(path.join(ROOT, 'js/ui.js'), 'utf8');
  ok(/if \(view === 'train'\) \{[\s\S]{0,260}if \(train && train\.done\) nextTrainGen\(\);/.test(uiSrc),
    '5: C on completed training calls nextTrainGen() to cancel pending pose timer');
}

console.log(`DM20 training audit test: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
