#!/usr/bin/env node
'use strict';

// DM20 wall training matches 1997 Ver.3 (Power 14-bar, coloured brick, 0.012 shot,
// official hit burst). Tag training matches 1997 Ver.1 slots / intro / flight,
// with the other pet as the left Digimon and the 4 entrance cells unchanged.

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
    drawPowerHeader: () => calls.push({ k: 'power' }),
    drawV25Bar14: (level, col, row) => calls.push({ k: 'bar14', level, col, row }),
    drawV25Target: (ver, frame, col) => calls.push({ k: 'target', ver, frame, col }),
    drawHitBurst: (dark) => calls.push({ k: 'burst', dark: !!dark }),
    shotDot97: (c) => Math.round(c),
    items: () => ({}), animTick: () => 0, lcdBg() {},
    attackItem: (m, v) => 'atk_' + (v || 'weak'),
    state: { mon: 'agumon' }, train: {}, charge: {}, battleFx: {}
  }, extra || {});
  h.calls = calls;
  return h;
}

const realNow = Date.now;
function at(ms, fn) { Date.now = () => ms; try { return fn(); } finally { Date.now = realNow; } }

// 1. Single training ready / go layout (Ver.3 Power 14-bar, no pet on mash screen)
{
  const hReady = makeHost({ train: { mode: 'wall', phase: 'ready', presses: 0 } });
  Dm20UI.drawWall(hReady);
  ok(!hReady.calls.some((c) => c.k === 'target' || c.k === 'dots'), '1a: ready phase does not draw wall');
  ok(hReady.calls.some((c) => c.k === 'mon' && c.x === 16 && c.flip === false), '1b: ready puts Digimon on right facing left');

  const hGo = makeHost({ train: { mode: 'wall', phase: 'go', presses: 5 } });
  Dm20UI.drawWall(hGo);
  ok(!hGo.calls.some((c) => c.k === 'mon'), '1c: go phase is the Ver.3 Power meter (no Digimon)');
  ok(hGo.calls.some((c) => c.k === 'power') && hGo.calls.some((c) => c.k === 'bar14'), '1d: go phase draws Power header + 14-bar');
  ok(!hGo.calls.some((c) => c.k === 'bang'), '1e: go phase has no "!" during wall mashing');
}

// 2. Single training Ver.3 result: hold → 0.012 shot → hit burst → broken wall
{
  const t0 = 10000;
  const SHOT_MS = Math.round(8 / 0.012); // 667
  const hHold = makeHost({ train: { mode: 'wall', phase: 'result', done: true, doneAt: t0, tier: 3 } });
  at(t0 + 100, () => Dm20UI.drawWall(hHold));
  ok(hHold.calls.some((c) => c.k === 'mon' && c.x === 24 && c.fr === 'idle0'), '2a: hold keeps Digimon at Ver.3 slot x=24 idle');
  ok(hHold.calls.some((c) => c.k === 'target' && c.ver === 3 && c.frame === 'idle0'), '2b: hold draws Ver.3 coloured brick wall');
  ok(!hHold.calls.some((c) => c.k === 'item'), '2c: hold has not fired yet');

  const hFly = makeHost({ train: { mode: 'wall', phase: 'result', done: true, doneAt: t0, tier: 3 } });
  at(t0 + 500 + 100, () => Dm20UI.drawWall(hFly));
  ok(hFly.calls.some((c) => c.k === 'mon' && c.x === 24 && c.fr === 'attack'), '2d: flight keeps Digimon at x=24 in attack pose');
  ok(hFly.calls.filter((c) => c.k === 'item' && c.n === 'atk_strong').length === 2, '2e: tier 2-3 fires double stacked strong blast');
  ok(hFly.calls.some((c) => c.k === 'item' && c.y === 0) && hFly.calls.some((c) => c.k === 'item' && c.y === 8), '2e2: stacked pair sits on rows 0 and 8');
  ok(hFly.calls.every((c) => c.k !== 'item' || c.x === Math.round(c.x)), '2e3: shot column is a whole LCD 格');
  ok(hFly.calls.some((c) => c.k === 'target' && c.ver === 3), '2f: wall stays on screen during the shot');

  const hSingle = makeHost({ train: { mode: 'wall', phase: 'result', done: true, doneAt: t0, tier: 1 } });
  at(t0 + 500 + 100, () => Dm20UI.drawWall(hSingle));
  const singleShots = hSingle.calls.filter((c) => c.k === 'item' && String(c.n).indexOf('atk_') === 0);
  ok(singleShots.length === 1 && singleShots[0].y === 4, '2e4: a single wall shot is centred on row 4 like DM20 battle');

  const hBurst = makeHost({ train: { mode: 'wall', phase: 'result', done: true, doneAt: t0, tier: 3 } });
  at(t0 + 500 + SHOT_MS + 100, () => Dm20UI.drawWall(hBurst));
  ok(hBurst.calls.some((c) => c.k === 'burst'), '2g: impact uses official drawHitBurst');
  ok(!hBurst.calls.some((c) => c.k === 'mon'), '2h: burst cut has no Digimon');

  const hBroken = makeHost({ train: { mode: 'wall', phase: 'result', done: true, doneAt: t0, tier: 2 } });
  at(t0 + 500 + SHOT_MS + 1000 + 100, () => Dm20UI.drawWall(hBroken));
  ok(hBroken.calls.some((c) => c.k === 'target' && c.frame === 'broken'), '2i: post-impact draws Ver.3 broken wall');
  ok(hBroken.calls.some((c) => c.k === 'mon' && c.x === 24 && c.fr === 'idle0'), '2j: broken wall keeps Digimon at x=24');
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
  ok(hShot.calls.some((c) => c.k === 'mon' && c.id === 'gabumon' && c.x === -8 && c.flip === true), '4a: tag shot puts the other pet at Ver.1 shadow slot x=-8');
  ok(hShot.calls.some((c) => c.k === 'mon' && c.id === 'agumon' && c.x === 24 && c.flip === false), '4a2: tag shot puts the shooter at Ver.1 self slot x=24');
  ok(hShot.calls.some((c) => c.k === 'dots' && c.col === 8 && c.row === 8 && c.rows.length === 8), '4a3: tag shot draws 8x8 shield on the opposite row');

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
