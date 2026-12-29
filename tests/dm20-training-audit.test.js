#!/usr/bin/env node
'use strict';

// Verifies DM20 single training against the original 2-cut hardware layout
// (PQgFMuwkpow, hu5ibonk64E, user LCD crops 2026-12-20):
// 1) ready: Digimon on right (x=16), 8x8 "!" at x=8; go: stacked 6/4 bar at x=8, no wall.
// 2) result: launch (no wall) → wall cut → spark/hit → 4-tier B/W damaged wall.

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
  const ctx = { fillStyle: '', fillRect(x, y, w, h) { calls.push({ k: 'rect', x: x / DOT, y: y / DOT, w: w / DOT, h: h / DOT, color: ctx.fillStyle }); }, save() {}, restore() {}, beginPath() {}, rect() {}, clip() {} };
  const h = Object.assign({
    DOT, MON: 1, ITEM: 1, INK: '#000', ctx,
    fx: (d) => d * DOT, fy: (d) => d * DOT,
    blitMon: (id, x, y, s, fr, flip) => calls.push({ k: 'mon', id, x: x / DOT, y: y / DOT, fr, flip: !!flip }),
    blitItem: (n, x, y) => calls.push({ k: 'item', n, x: x / DOT, y: y / DOT }),
    drawDots: (rows, col, row) => calls.push({ k: 'dots', rows, col, row }),
    drawBang: (x, y) => calls.push({ k: 'bang', x: x / DOT, y: y / DOT }),
    drawPowerBar: (x, p, full, remain) => calls.push({ k: 'bar', x: x / DOT, p, full, remain }),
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

// 1. Single training ready / go layout
{
  const hReady = makeHost({ train: { mode: 'wall', phase: 'ready', presses: 0 } });
  Dm20UI.drawWall(hReady);
  ok(!hReady.calls.some((c) => c.k === 'dots' || (c.k === 'item' && c.n === 'wall')), '1a: ready phase does not draw wall');
  ok(hReady.calls.some((c) => c.k === 'mon' && c.x === 16 && c.flip === false && c.fr === 'idle1'), '1b: ready puts Digimon on right facing left, frozen on idle1');
  ok(hReady.calls.some((c) => c.k === 'bang' && c.x === 8 && c.y === 0), '1b2: ready shows the 8x8 "!" cue at x=8, row 0');
  ok(!hReady.calls.some((c) => c.k === 'bar'), '1b3: ready has no stacked power bar yet');

  const hGo = makeHost({ train: { mode: 'wall', phase: 'go', presses: 5 } });
  Dm20UI.drawWall(hGo);
  ok(!hGo.calls.some((c) => c.k === 'dots' || (c.k === 'item' && c.n === 'wall')), '1c: go phase does not draw wall');
  ok(hGo.calls.some((c) => c.k === 'bar' && c.x === 8 && c.p === 5), '1d: go phase draws stacked power bar beside Digimon at x=8');
  ok(hGo.calls.some((c) => c.k === 'mon' && c.x === 16 && c.fr === 'idle1'), '1d2: go phase holds Digimon still on idle1 while mashing');
  ok(!hGo.calls.some((c) => c.k === 'bang'), '1e: go phase has no "!" during wall mashing');
  ok(!hGo.calls.some((c) => c.k === 'power' || c.k === 'bar14'), '1f: go phase is not the 1997 Ver.3 Power 14-bar');
}

// 2. Single training 2-stage result cut (Launch -> Wall Impact -> Explosion -> Rubble)
{
  const t0 = 10000;
  const recoilMs = 500;
  const hHop = makeHost({ train: { mode: 'wall', phase: 'result', done: true, doneAt: t0, tier: 3 } });
  at(t0 + 100, () => Dm20UI.drawWall(hHop));
  ok(hHop.calls.some((c) => c.k === 'mon' && c.x === 20 && c.flip === false), '2a0: launch wind-up hops Digimon back 4 dots to x=20');
  ok(!hHop.calls.some((c) => c.k === 'item' && String(c.n).indexOf('atk_') === 0), '2a1: hop-back has no shot yet');

  const hSlide = makeHost({ train: { mode: 'wall', phase: 'result', done: true, doneAt: t0, tier: 3 } });
  at(t0 + 400, () => Dm20UI.drawWall(hSlide));
  const slideMon = hSlide.calls.find((c) => c.k === 'mon');
  ok(slideMon && slideMon.x > 16 && slideMon.x < 20, '2a2: after the hop, Digimon slides forward from x=20 toward x=16');
  ok(!hSlide.calls.some((c) => c.k === 'item' && String(c.n).indexOf('atk_') === 0), '2a3: slide-home still has no shot');

  const shotsOf = (h) => h.calls.filter((c) => c.k === 'item' && String(c.n).indexOf('atk_') === 0);
  const hLaunch0 = makeHost({ train: { mode: 'wall', phase: 'result', done: true, doneAt: t0, tier: 3 } });
  at(t0 + recoilMs, () => Dm20UI.drawWall(hLaunch0));
  ok(hLaunch0.calls.some((c) => c.k === 'mon' && c.x === 16 && c.fr === 'attack'), '2a0b: attack pose starts with the launch shot');
  ok(shotsOf(hLaunch0).length === 2 && shotsOf(hLaunch0).every((c) => c.x === 7), '2a0c: launch shots appear 1 dot left of the Digimon');

  const hLaunch = makeHost({ train: { mode: 'wall', phase: 'result', done: true, doneAt: t0, tier: 3 } });
  at(t0 + recoilMs + 100, () => Dm20UI.drawWall(hLaunch));
  ok(hLaunch.calls.some((c) => c.k === 'mon' && c.x === 16 && c.fr === 'attack'), '2a: launch cut keeps Digimon on right in attack pose');
  ok(!hLaunch.calls.some((c) => c.k === 'dots'), '2b: launch cut does not draw wall yet');
  ok(shotsOf(hLaunch).length === 2 && shotsOf(hLaunch).every((c) => c.n === 'atk_strong'), '2c: tier 2-3 launch fires two large shots');
  ok(hLaunch.calls.some((c) => c.k === 'item' && c.y === 0) && hLaunch.calls.some((c) => c.k === 'item' && c.y === 8), '2c2: stacked pair sits on rows 0 and 8');

  const hNone = makeHost({ train: { mode: 'wall', phase: 'result', done: true, doneAt: t0, tier: 0 } });
  at(t0 + recoilMs + 100, () => Dm20UI.drawWall(hNone));
  const noneShots = shotsOf(hNone);
  ok(noneShots.length === 1 && noneShots[0].n === 'atk_strong' && noneShots[0].y === 0, '2c3: untouched wall launch fires one large shot at the pair-top height');

  const hWeakLaunch = makeHost({ train: { mode: 'wall', phase: 'result', done: true, doneAt: t0, tier: 1 } });
  at(t0 + recoilMs + 100, () => Dm20UI.drawWall(hWeakLaunch));
  const weakLaunch = shotsOf(hWeakLaunch);
  ok(weakLaunch.length === 2 && weakLaunch.every((c) => c.n === 'atk_weak'), '2c3b: half-broken launch fires two small shots');

  const hMid = makeHost({ train: { mode: 'wall', phase: 'result', done: true, doneAt: t0, tier: 1 } });
  at(t0 + recoilMs + 500, () => Dm20UI.drawWall(hMid));
  ok(hMid.calls.some((c) => c.k === 'mon' && c.fr === 'attack'), '2c4: 500 ms is still the launch cut at 0.012 格/ms (12 dots / 1000 ms)');
  const midShot = shotsOf(hMid)[0];
  ok(midShot && midShot.x === 1 && midShot.x === Math.floor(midShot.x), '2c5: launch shot steps whole LCD dots (col 7-6 at 500 ms)');

  const launchMs = Math.round(7 / 0.012);
  const wallAt = recoilMs + launchMs;
  const waveMs = 20 / 0.012; // first wave exactly 4 dots from the wall
  const pitchMs = 11 / 0.012; // 8-dot shot + 3-dot gap
  const goneMs = 57 / 0.012; // wave 4 fully inside the 16x16
  const blastMs = goneMs - waveMs; // 37 dots
  const blastFrame = blastMs / 8;
  const hWall = makeHost({ train: { mode: 'wall', phase: 'result', done: true, doneAt: t0, tier: 3 } });
  at(t0 + wallAt + 100, () => Dm20UI.drawWall(hWall));
  ok(!hWall.calls.some((c) => c.k === 'mon'), '2d: wall cut removes Digimon (camera pans to wall)');
  ok(hWall.ctx.fillStyle === '#312810' || hWall.ctx.fillStyle === '#a57d3a' || hWall.ctx.fillStyle === '#8c6121' || hWall.ctx.fillStyle === '#735519', '2e: wall cut draws the 1997 complete brick wall');
  ok(shotsOf(hWall).length === 2 && shotsOf(hWall).every((c) => c.n === 'atk_strong'), '2f: first wall wave for a destroyed wall is two large shots');
  ok(shotsOf(hWall).every((c) => c.x === 31 && (c.y === 0 || c.y === 8)), '2f1: first wave slides in from the right edge one dot at a time');

  const hWave2 = makeHost({ train: { mode: 'wall', phase: 'result', done: true, doneAt: t0, tier: 0 } });
  at(t0 + wallAt + pitchMs + 200, () => Dm20UI.drawWall(hWave2));
  const wave2 = shotsOf(hWave2);
  ok(wave2.some((c) => c.n === 'atk_strong') && wave2.filter((c) => c.n === 'atk_weak').length === 2, '2f2: untouched wall second wave is two small, first large may still be flying');
  ok(wave2.filter((c) => c.n === 'atk_strong').every((c) => c.y === 0), '2f2b: single large shot sits at the same height as the top of a pair');
  const firstXs = wave2.filter((c) => c.n === 'atk_strong').map((c) => c.x);
  const secondXs = wave2.filter((c) => c.n === 'atk_weak').map((c) => c.x);
  ok(firstXs.length && secondXs.length && secondXs[0] - firstXs[0] === 11, '2f2c: waves stay 3 empty dots apart');

  const hWave3 = makeHost({ train: { mode: 'wall', phase: 'result', done: true, doneAt: t0, tier: 1 } });
  at(t0 + wallAt + 2 * pitchMs + 200, () => Dm20UI.drawWall(hWave3));
  ok(shotsOf(hWave3).some((c) => c.n === 'atk_strong'), '2f3: half-broken later waves include large shots');

  const hNear = makeHost({ train: { mode: 'wall', phase: 'result', done: true, doneAt: t0, tier: 3 } });
  at(t0 + wallAt + waveMs, () => Dm20UI.drawWall(hNear));
  ok(shotsOf(hNear).filter((c) => c.x === 12).length === 2, '2g0: first wave is exactly 4 dots right of the 8-dot wall');
  const blastRects = (h) => h.calls.filter((c) => c.k === 'rect' && Dm20UI.BLAST_PAL.indexOf(c.color) > 0);
  ok(blastRects(hNear).length === 22 && blastRects(hNear).every((c) => c.x >= 4 && c.x <= 11 && c.y >= 4 && c.y <= 11), '2g1: DMC-coloured 8x8 hollow star small blast starts at that 4-dot mark');

  const hSpark = makeHost({ train: { mode: 'wall', phase: 'result', done: true, doneAt: t0, tier: 3 } });
  at(t0 + wallAt + waveMs + 10, () => Dm20UI.drawWall(hSpark));
  ok(!hSpark.calls.some((c) => c.k === 'mon'), '2g: first blast has no Digimon');
  ok(shotsOf(hSpark).some((c) => c.x === 12), '2g2: first wave stays drawn; only pixels inside the 16x16 vanish');
  ok(blastRects(hSpark).length === 22, '2h: first hit starts the 8x8 DMC-coloured hollow star small blast');

  const firstEatenMs = (32 - 8) / 0.012; // first wave fully inside cols 8-15
  const hFirstEaten = makeHost({ train: { mode: 'wall', phase: 'result', done: true, doneAt: t0, tier: 3 } });
  at(t0 + wallAt + firstEatenMs + 10, () => Dm20UI.drawWall(hFirstEaten));
  ok(!shotsOf(hFirstEaten).some((c) => c.x <= 8 && c.n === 'atk_strong'), '2h2: first wave is gone only after every pixel enters the 16x16');

  const hHit = makeHost({ train: { mode: 'wall', phase: 'result', done: true, doneAt: t0, tier: 3 } });
  at(t0 + wallAt + waveMs + blastFrame + 10, () => Dm20UI.drawWall(hHit));
  ok(blastRects(hHit).length >= 100 && blastRects(hHit).some((c) => c.y === 0) && blastRects(hHit).some((c) => c.y === 15), '2i: small blast switches to the full 16x16 DMC-coloured diagonal-X large blast');
  ok(!hHit.calls.some((c) => c.k === 'item' && c.n === 'hit'), '2i1: wall large blast does not use orange ITEMS.hit crosshair');
  ok(shotsOf(hHit).length > 0, '2i2: second wave is still flying when the first large blast starts');

  const eatMs = (32 - 15 + 11) / 0.012; // wave 2 left edge at col 15, first overlap with 16x16
  const hEat = makeHost({ train: { mode: 'wall', phase: 'result', done: true, doneAt: t0, tier: 3 } });
  at(t0 + wallAt + eatMs + 10, () => Dm20UI.drawWall(hEat));
  ok(shotsOf(hEat).some((c) => c.x === 15), '2i3: wave 2 stays drawn while it eats into the 16x16 one column at a time');

  const eatenMs = (32 - 8 + 11) / 0.012; // wave 2 fully inside cols 8-15
  const hEaten = makeHost({ train: { mode: 'wall', phase: 'result', done: true, doneAt: t0, tier: 3 } });
  at(t0 + wallAt + eatenMs + 10, () => Dm20UI.drawWall(hEaten));
  ok(!shotsOf(hEaten).some((c) => c.x <= 8), '2i4: wave 2 is gone once every column is inside the 16x16');

  const hHit2 = makeHost({ train: { mode: 'wall', phase: 'result', done: true, doneAt: t0, tier: 3 } });
  at(t0 + wallAt + waveMs + 2 * blastFrame + 10, () => Dm20UI.drawWall(hHit2));
  ok(blastRects(hHit2).length === 22, '2i5: third blast frame is the 8x8 small blast again');

  const hLast = makeHost({ train: { mode: 'wall', phase: 'result', done: true, doneAt: t0, tier: 3 } });
  at(t0 + wallAt + goneMs - 1, () => Dm20UI.drawWall(hLast));
  ok(blastRects(hLast).length >= 22, '2i6: blasts continue until wave 4 has fully vanished');

  const rubbleAt = wallAt + goneMs;
  const hRubble = makeHost({ train: { mode: 'wall', phase: 'result', done: true, doneAt: t0, tier: 2 } });
  at(t0 + rubbleAt + 20, () => Dm20UI.drawWall(hRubble));
  ok(!hRubble.calls.some((c) => c.k === 'mon'), '2j: post-impact rubble screen has no Digimon');
  ok(hRubble.ctx.fillStyle === '#312810' || hRubble.ctx.fillStyle === '#735519' || hRubble.ctx.fillStyle === '#a57d3a' || hRubble.ctx.fillStyle === '#8c6121', '2k: wrecked tier draws the 1997 broken wall');

  const hHalf = makeHost({ train: { mode: 'wall', phase: 'result', done: true, doneAt: t0, tier: 1 } });
  at(t0 + rubbleAt + 20, () => Dm20UI.drawWall(hHalf));
  ok(hHalf.ctx.fillStyle === '#312810' || hHalf.ctx.fillStyle === '#a57d3a' || hHalf.ctx.fillStyle === '#8c6121' || hHalf.ctx.fillStyle === '#735519', '2k2: half-broken tier fills the remaining 1997 wall');

  const hDead = makeHost({ train: { mode: 'wall', phase: 'result', done: true, doneAt: t0, tier: 3 } });
  at(t0 + rubbleAt + 20, () => Dm20UI.drawWall(hDead));
  ok(hDead.ctx.fillStyle === '#312810' || hDead.ctx.fillStyle === '#735519', '2l: destroyed leftover dots keep the 1997 broken-wall tones');

  const hHold = makeHost({ train: { mode: 'wall', phase: 'result', done: true, doneAt: t0, tier: 3 } });
  at(t0 + rubbleAt + 2500, () => Dm20UI.drawWall(hHold));
  ok(!hHold.calls.some((c) => c.k === 'mon'), '2m: damaged wall stays on screen 2.5 s after the blast');
  ok(hHold.ctx.fillStyle === '#312810' || hHold.ctx.fillStyle === '#735519', '2m2: 2.5 s later the destroyed leftover dots are still drawn');
}

// 3. Pure B/W drawPowerBar in js/ui.js
{
  const uiSrc = fs.readFileSync(path.join(ROOT, 'js/ui.js'), 'utf8');
  const barFn = (uiSrc.match(/function drawPowerBar\([\s\S]*?\n  \}/) || [''])[0];
  ok(!/rgba\(/.test(barFn), '3a: drawPowerBar uses pure B/W INK with no translucent rgba background');
  ok(/6 \* DOT/.test(barFn) && /4 \* DOT/.test(barFn) && /fy\(bot\)/.test(barFn), '3b: drawPowerBar stacks 2-dot units, bottom 6 wide, top 4 wide');
  const bangFn = (uiSrc.match(/function drawBang\([\s\S]*?\n  \}/) || [''])[0];
  ok(/#\.\.##\.#\./.test(uiSrc) && /DM20_BANG/.test(bangFn), '3c: drawBang uses the 8x8 rayed "!" sprite');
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
