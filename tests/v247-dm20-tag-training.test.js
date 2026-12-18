#!/usr/bin/env node
/**
 * v247 (Eric t357u): DM20 tag-training intro & scoreboard parity:
 * 1) Intro opens with both Digimon facing each other (guard x=0, shooter x=16),
 *    then plays the hardware 4-icon wipe into Round 1 standoff.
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

// 1) Intro: 0..499ms shows two Digimon (x=0 flip=true, x=16 flip=false); 500ms+ shows 4-icon wipe
{
  const h1 = makeHost({ train: { mode: 'tag', pattern: 'ABABB', shot: 0, phase: 'intro', phaseAt: 1000, guard: 'gabumon', shooter: 'agumon' } });
  at(1200, () => U.drawTag(h1));
  const ms1 = h1.calls.filter((c) => c.k === 'mon');
  eq(ms1.map((m) => [m.id, m.x, m.flip]), [['gabumon', 0, true], ['agumon', 16, false]], '1a: intro 0..500ms shows both Digimon left & right');
  eq(h1.calls.filter((c) => c.k === 'item').length, 0, '1b: intro face-off has no 4-icon grid yet');

  const h2 = makeHost({ train: { mode: 'tag', pattern: 'ABABB', shot: 0, phase: 'intro', phaseAt: 1000, guard: 'gabumon', shooter: 'agumon' } });
  at(1600, () => U.drawTag(h2));
  const ms2 = h2.calls.filter((c) => c.k === 'mon');
  const shots2 = h2.calls.filter((c) => c.k === 'item');
  eq(ms2.map((m) => [m.id, m.x]), [['gabumon', 0]], '1c: intro 500ms+ transitions to 4-icon wipe with guard whole at x=0 (v248)');
  eq(shots2.map((s) => [s.n, s.x, s.y]), [
    ['atk_agumon_strong', 16, 0], ['atk_agumon_weak', 16, 8],
    ['atk_agumon_strong', 24, 0], ['atk_agumon_weak', 24, 8]
  ], '1d: entrance animation top 2 = shooter (agumon) strong attack, bottom 2 = shooter weak attack (v249 t362u)');

  // 1e) Attack phase uses coloured SHIELD97 and shooter own attack effect
  const hShot = makeHost({ train: { mode: 'tag', pattern: 'ABABB', shot: 0, phase: 'shot', phaseAt: 1000, lastBtn: 'A', lastHit: true, guard: 'gabumon', shooter: 'agumon' } });
  at(1100, () => U.drawTag(hShot));
  eq(hShot.calls.find((c) => c.k === 'shield97'), { k: 'shield97', col: 8, row: 8 }, '1e: attack phase draws coloured SHIELD97');
  eq(hShot.calls.find((c) => c.k === 'item'), { k: 'item', n: 'atk_agumon_strong', x: 16, y: 0, flip: false }, '1f: A fires shooter strong attack on the top row (v249 t362u)');
  const hShotB = makeHost({ train: { mode: 'tag', pattern: 'ABABB', shot: 0, phase: 'shot', phaseAt: 1000, lastBtn: 'B', lastHit: true, guard: 'gabumon', shooter: 'agumon' } });
  at(1100, () => U.drawTag(hShotB));
  eq(hShotB.calls.find((c) => c.k === 'item'), { k: 'item', n: 'atk_agumon_weak', x: 16, y: 8, flip: false }, '1g: B fires shooter weak attack on the bottom row (v249 t362u)');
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
  eq(rm, { k: 'resultMon', id: 'botamon', col: 3, frame: 'idle1' }, '2a: scoreboard left icon is always Botamon at col 3 (v249 t360u)');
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

// 4) 1997 Ver.1 blitResultBotamon97 unchanged
{
  const uiSrc = fs.readFileSync(path.join(root, 'js/ui.js'), 'utf8');
  ok(/var RESULT97_MON = 'botamon';/.test(uiSrc), '4a: 1997 Ver.1 RESULT97_MON remains botamon');
  ok(/blitShield97: blitShield97, blitResultMon: blitResultMon/.test(uiSrc), '4b: dm20Host exposes blitShield97 and blitResultMon');
}

console.log('v247-dm20-tag-training: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
