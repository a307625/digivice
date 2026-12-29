#!/usr/bin/env node
/**
 * v247 (Eric t357u): DM20 tag-training intro & scoreboard parity:
 * 1) Intro matches 1997 Ver.1: 500ms hold then a continuous 8-dot/250ms slide,
 *    lineup L→R other / you (facing left) / 4 cells = shooter strong (top) /
 *    weak (bottom); camera pans right→left.
 * 2) Inter-round break keeps the hardware 2x2 4-icon wipe.
 * 3) Scoreboard draws the coloured 1997 Ver.1 shield (blitShield97 at col 23)
 *    and the coloured baby1 sprite of the player-controlled Digimon (shooter)
 *    at col 3 (blitResultMon).
 * 4) dm20Baby1For maps every DM20 species (Ver.1-5 + all 10 special eggs +
 *    multi-lineage Jogress/Mega via slot eggKind) to its baby1 form.
 * 5) 1997 Ver.1 blitResultBotamon97 stays fixed Botamon.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = path.join(__dirname, '..');

let passed = 0, failed = 0;
function ok(c, m) { if (c) passed++; else { failed++; console.log('  FAIL  ' + m); } }
function eq(a, b, m) { ok(JSON.stringify(a) === JSON.stringify(b), m + ' (got ' + JSON.stringify(a) + ', want ' + JSON.stringify(b) + ')'); }

const ctx = { window: {}, console, Date };
ctx.window = ctx; ctx.self = ctx;
for (const f of ['js/evolution-data.js', 'js/devices/dm20/slots.js', 'js/devices/dm20/ui.js']) {
  vm.runInNewContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f });
}
const U = ctx.Dm20UI;
const ED = ctx.EvolutionData;

function makeHost(over) {
  const calls = [];
  const h = Object.assign({
    ctx: null, DOT: 4, ITEM: 4, MON: 2, INK: '#000', EMO20_MS: 4000,
    state: { mon: 'agumon', eggKind: 'ver1' },
    train: {}, charge: { on: false }, battleFx: { t: 0 }, view: 'train',
    fx: (c) => c, fy: (r) => r,
    blitMon: (id, x, y, sc, fr, flip) => calls.push({ k: 'mon', id, x, y, fr, flip }),
    blitItem: (n, x, y, sc, flip) => calls.push({ k: 'item', n, x, y, flip }),
    blitShield97: (col, row) => calls.push({ k: 'shield97', col, row }),
    blitResultMon: (id, col, frame) => calls.push({ k: 'resultMon', id, col, frame }),
    drawDots: (rows, col, row) => calls.push({ k: 'dots', rows, col, row }),
    attackItem: (id, v) => 'atk_' + id + (v ? '_' + v : ''),
    shotDot97: (c, from, to) => {
      const lo = Math.min(from, to), hi = Math.max(from, to);
      const n = Math.round(c);
      return n < lo ? lo : (n > hi ? hi : n);
    },
    items: () => ({ ITEMS: {} }), animTick: () => 0,
    calls
  }, over || {});
  return h;
}

const realNow = Date.now;
function at(ms, fn) {
  ctx.Date.now = () => ms;
  try { return fn(); } finally { ctx.Date.now = realNow; }
}

// 1) Intro: Ver.1 500ms hold then continuous slide; 4 cells = shooter strong/weak
{
  const h1 = makeHost({ train: { mode: 'tag', pattern: 'ABABB', shot: 0, phase: 'intro', phaseAt: 1000, guard: 'gabumon', shooter: 'agumon' } });
  at(1200, () => U.drawTag(h1));
  const ms1 = h1.calls.filter((c) => c.k === 'mon');
  eq(ms1.map((m) => [m.id, m.x, m.flip]), [['gabumon', -32, true], ['agumon', 0, false]], '1a: intro hold starts already spaced at standoff slots shifted left by 24 (guard=-32, shooter=0)');
  eq(h1.calls.filter((c) => c.k === 'item').map((s) => [s.n, s.x, s.y]), [
    ['atk_agumon_strong', 16, 0], ['atk_agumon_weak', 16, 8],
    ['atk_agumon_strong', 24, 0], ['atk_agumon_weak', 24, 8]
  ], '1b: entrance cells are shooter strong (top) / weak (bottom) at cols 16 & 24');

  const h2 = makeHost({ train: { mode: 'tag', pattern: 'ABABB', shot: 0, phase: 'intro', phaseAt: 1000, guard: 'gabumon', shooter: 'agumon' } });
  at(1000 + 500 + 125, () => U.drawTag(h2));
  const ms2 = h2.calls.filter((c) => c.k === 'mon');
  const you = ms2.find((m) => m.id === 'agumon');
  const other = ms2.find((m) => m.id === 'gabumon');
  ok(ms2.length === 2 && you && you.x > 0 && you.x < 24 && you.flip === false &&
    other && other.x > -32 && other.x < -8 && other.flip === true,
    '1c: after 500ms the lineup slides continuously (camera right→left, you facing left)');

  const hEnd = makeHost({ train: { mode: 'tag', pattern: 'ABABB', shot: 0, phase: 'intro', phaseAt: 1000, guard: 'gabumon', shooter: 'agumon' } });
  at(1000 + 500 + 750, () => U.drawTag(hEnd));
  eq(hEnd.calls.filter((c) => c.k === 'mon').map((m) => [m.id, m.x, m.flip]),
    [['gabumon', -8, true], ['agumon', 24, false]],
    '1d: intro end lands directly on standoff slots (guard=-8, shooter=24) with zero jump');

  const hShot = makeHost({ train: { mode: 'tag', pattern: 'ABABB', shot: 0, phase: 'shot', phaseAt: 1000, lastBtn: 'A', lastHit: true, guard: 'gabumon', shooter: 'agumon' } });
  at(1100, () => U.drawTag(hShot));
  eq(hShot.calls.find((c) => c.k === 'shield97'), { k: 'shield97', col: 8, row: 8 }, '1e: attack phase draws coloured SHIELD97');
  const shotA = hShot.calls.find((c) => c.k === 'item');
  ok(shotA && shotA.n === 'atk_agumon_strong' && shotA.y === 0 && shotA.x <= 16 && shotA.x >= 8,
    '1f: A fires shooter strong attack on the top row and it flies at Ver.1 speed');
  const hShotB = makeHost({ train: { mode: 'tag', pattern: 'ABABB', shot: 0, phase: 'shot', phaseAt: 1000, lastBtn: 'B', lastHit: true, guard: 'gabumon', shooter: 'agumon' } });
  at(1100, () => U.drawTag(hShotB));
  const shotB = hShotB.calls.find((c) => c.k === 'item');
  ok(shotB && shotB.n === 'atk_agumon_weak' && shotB.y === 8, '1g: B fires shooter weak attack on the bottom row');
}

// 2) Scoreboard: coloured baby1 of player-controlled Digimon (shooter) + coloured SHIELD97
{
  const h = makeHost({
    state: { mon: 'agumon', eggKind: 'ver1' },
    train: { mode: 'tag', pattern: 'ABABB', shot: 5, hits: 3, done: true, doneAt: 1000, guard: 'agumon', shooter: 'gabumon' }
  });
  at(2200, () => U.drawTag(h));
  const rm = h.calls.find((c) => c.k === 'resultMon');
  const sh = h.calls.find((c) => c.k === 'shield97');
  eq(rm, { k: 'resultMon', id: 'botamon', col: 3, frame: 'age' }, '2a: scoreboard left icon uses Age-page Botamon at col 3');
  eq(sh, { k: 'shield97', col: 23, row: 0 }, '2b: scoreboard right icon uses coloured SHIELD97 at col 23, row 0');
}

// 3) dm20Baby1For across all DM20 lines + multi-lineage Digimon
{
  const cases = [
    ['agumon', null, 'botamon'],
    ['gabumon', null, 'punimon'],
    ['patamon', null, 'poyomon'],
    ['palmon', null, 'yuramon'],
    ['gazimon', null, 'zurumon'],
    ['hackmon', null, 'sakumon'],
    ['zubamon', null, 'sakumon'],
    ['dracomon', null, 'petitmon'],
    ['dorumon', null, 'dodomon'],
    ['coronamon', null, 'pichimon'],
    ['lunamon', null, 'pichimon'],
    ['meicoomon', null, 'yukimibotamon'],
    ['wargreymon', { mon: 'wargreymon', eggKind: 'dra_blue' }, 'petitmon'],
    ['wargreymon', { mon: 'wargreymon', eggKind: 'anime_agumon' }, 'botamon'],
    ['metalgarurumon', { mon: 'metalgarurumon', eggKind: 'dra_green' }, 'petitmon'],
    ['metalgarurumon', { mon: 'metalgarurumon', eggKind: 'anime_gabumon' }, 'punimon']
  ];
  for (const [mon, st, want] of cases) {
    eq(U.dm20Baby1For(mon, st), want, '3: baby1(' + mon + ')');
  }
  // Every non-egg monster in EvolutionData.MONSTERS resolves to a valid baby1
  let allValid = true;
  for (const id of Object.keys(ED.MONSTERS)) {
    const b = U.dm20Baby1For(id, null);
    if (!ED.MONSTERS[b] || ED.MONSTERS[b].stage !== 'baby1') { allValid = false; break; }
  }
  ok(allValid, '3: every monster in EvolutionData resolves to a valid baby1');
}

// 4) 1997 Ver.1 blitResultBotamon97 unchanged + runtime check that DM20 Tag scoreboard Botamon matches Status Age page
{
  const uiSrc = fs.readFileSync(path.join(root, 'js/ui.js'), 'utf8');
  ok(/var RESULT97_MON = 'botamon';/.test(uiSrc), '4a: 1997 Ver.1 RESULT97_MON remains botamon');
  ok(/blitShield97: blitShield97, blitResultMon: blitResultMon/.test(uiSrc), '4b: dm20Host exposes blitShield97 and blitResultMon');

  const S = require(path.join(root, 'js/devices/dm20/status-jp.js'));
  const start = uiSrc.indexOf('function blitResultMon(');
  const end = uiSrc.indexOf('function ver1TrainScene(');
  const fnCode = uiSrc.slice(start, end);
  const drawn = [];
  let fellBackToBlitMon = false;
  const ctx = {
    fillStyle: '',
    save() {}, restore() {}, beginPath() {}, rect() {}, clip() {},
    fillRect(x, y, w, h) { drawn.push([x / 4, y / 4, this.fillStyle]); }
  };
  const fn = new Function('window', 'ctx', 'DOT', 'MON', 'RESULT97_MON', 'fx', 'fy', 'spriteCanvas', 'monInkBox', 'blitMon',
    fnCode + '\nreturn blitResultMon;');
  const blitResultMon = fn(
    { Dm20StatusJp: S }, ctx, 4, 1, 'botamon',
    (c) => c * 4, (r) => r * 4,
    () => null, () => null,
    () => { fellBackToBlitMon = true; }
  );
  blitResultMon('botamon', 3, 'age');
  const wantAgeDots = S.colourDots({ k: 'item', name: 'pet', col: 0, row: 0 }, 1)
    .filter((d) => !(d[1] === 4 && (d[0] === 0 || d[0] === 7)))
    .map((d) => [d[0] + 3, d[1] + 1, d[2]]);
  ok(!fellBackToBlitMon, '4c: blitResultMon(botamon, 3, age) renders Dm20StatusJp Age Botamon without falling back to idle0');
  eq(drawn, wantAgeDots, '4d: Tag scoreboard Botamon pixels & colours match DM20 Status Age page dot-for-dot');
}

console.log('v247-dm20-tag-training: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
