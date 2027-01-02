#!/usr/bin/env node
/**
 * Digital Monster COLOR Godzilla 70th Edition — Phase 2 tests:
 *  - G-Cells 4-tier thresholds (0-112 / 112-232 / 232-352 / 352-472) & dynamic #screen97 backgrounds
 *  - G-Cells persistence across evolution & exact gain/loss deltas
 *  - Official evolution timers (8s -> 10m -> 12h -> 24h -> 36h -> 48h -> 48h) & Cold Mode pause
 *  - Complete 34-character reachability check (every single monster has a valid evolution path)
 *  - 15% G-Cell Fragment drop on exact 7 species, Fragment reincarnation, Power bonus & Burning Godzilla unlock
 */
'use strict';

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
const S = require(path.join(ROOT, 'js/devices/dmc-godzilla/sprites.js'));
const E = require(path.join(ROOT, 'js/devices/dmc-godzilla/engine.js'));
const UI = require(path.join(ROOT, 'js/devices/dmc-godzilla/ui.js'));

console.log('1) G-Cells 4-tier meter, breakdown & 4-tier dynamic background mapping');
{
  eq(D.gCellsTier(0), 1, '0 pts -> Tier 1 (Wilderness)');
  eq(D.gCellsTier(111), 1, '111 pts -> Tier 1');
  eq(D.gCellsTier(112), 2, '112 pts -> Tier 2 (Ocean)');
  eq(D.gCellsTier(231), 2, '231 pts -> Tier 2');
  eq(D.gCellsTier(232), 3, '232 pts -> Tier 3 (City Seaside)');
  eq(D.gCellsTier(351), 3, '351 pts -> Tier 3');
  eq(D.gCellsTier(352), 4, '352 pts -> Tier 4 (Inside City)');
  eq(D.gCellsTier(472), 4, '472 pts -> Tier 4');

  const b1 = D.gCellsBreakdown(112);
  eq([b1.blue, b1.yellow, b1.red], [14, 0, 0], '112 pts = 14 Blue cells');
  const b2 = D.gCellsBreakdown(232);
  eq([b2.blue, b2.yellow, b2.red], [14, 10, 0], '232 pts = 14 Blue + 10 Yellow cells');
  const b3 = D.gCellsBreakdown(352);
  eq([b3.blue, b3.yellow, b3.red], [14, 10, 10], '352 pts = 14 Blue + 10 Yellow + 10 Red cells');
  const b4 = D.gCellsBreakdown(472);
  eq([b4.blue, b4.yellow, b4.red, b4.totalCells], [14, 10, 20, 44], '472 pts = full 44 cells');

  const st = E.defaultState('dmgz_egg_black', { now: 1700000000000 });
  st.clockOffset = 10 * 3600; // 10:00 AM (day)
  eq(UI.backdropFor(st).key, 'dmgz_bg_lv1_day', 'Tier 1 day -> dmgz_bg_lv1_day');
  E.addGCells(st, 120);
  eq(st.dmgz.gTier, 2, '120 pts updates gTier to 2');
  eq(UI.backdropFor(st).key, 'dmgz_bg_lv2_day', 'Tier 2 day -> dmgz_bg_lv2_day');
  st.clockOffset = 17 * 3600; // 5:00 PM (dusk)
  E.addGCells(st, 120); // 240 -> Tier 3
  eq(UI.backdropFor(st).key, 'dmgz_bg_lv3_dusk', 'Tier 3 dusk -> dmgz_bg_lv3_dusk');
  st.clockOffset = 21 * 3600; // 9:00 PM (night)
  E.addGCells(st, 200); // 440 -> Tier 4
  eq(UI.backdropFor(st).key, 'dmgz_bg_lv4_night', 'Tier 4 night -> dmgz_bg_lv4_night');
  E.addGCells(st, 500);
  eq(st.dmgz.gCells, 472, 'G-Cells clamps at max 472');
  E.addGCells(st, -999);
  eq(st.dmgz.gCells, 0, 'G-Cells clamps at min 0');
}

console.log('2) Evolution timers (8s -> 10m -> 12h), Cold Mode pause & G-Cell persistence across evolution');
{
  const t0 = 1700000000000;
  const st = E.defaultState('dmgz_egg_black', { now: t0 });
  st.clockOffset = 9 * 3600; // 9:00 AM
  eq(st.stage, 'egg', 'starts as egg');
  E.tick(st, t0 + 8 * 1000);
  eq(st.mon, 'dmgz_botamon', 'egg hatches to dmgz_botamon in 8 seconds');
  eq(st.stage, 'I', 'stage I after hatch');
  E.addGCells(st, 60); // 7 blue cells -> Baby Godzilla target

  // Cold Mode pauses timer completely
  E.setColdMode(st, true);
  E.tick(st, t0 + 8000 + 20 * 60 * 1000);
  eq(st.mon, 'dmgz_botamon', 'Cold Mode freezes evolution timer');
  E.setColdMode(st, false);

  // Advance 10 minutes -> Koromon, G-Cells preserved!
  E.tick(st, t0 + 8000 + 30 * 60 * 1000);
  eq(st.mon, 'dmgz_koromon', 'Botamon evolves to Koromon after 10 minutes');
  eq(st.dmgz.gCells, 60, 'G-Cells persist across evolution (not reset)');

  // Protein reduces G-Cells by -4
  const fp = E.feed(st, 'protein');
  ok(fp.ok && fp.gDelta === -4, 'Protein applies -4 G-Cells');
  eq(st.dmgz.gCells, 56, 'G-Cells dropped from 60 to 56');
}

console.log('3) G-Cell Fragment 15% death drop (exact 7 monsters), reincarnation & Burning Godzilla unlock');
{
  const droppers = D.MONSTER_LIST.filter((m) => m.dropFragment).map((m) => m.id).sort();
  eq(droppers, [
    'dmgz_godzilla_1954',
    'dmgz_godzilla_1994',
    'dmgz_godzilla_1999',
    'dmgz_godzilla_jr',
    'dmgz_metalgreymon_g',
    'dmgz_skullgreymon_g',
    'dmgz_wargreymon_g'
  ], 'exact 7 G-Cell Fragment dropper species match official hardware');

  // Test 15% drop boundary on Godzilla (1994)
  const s1 = E.defaultState('dmgz_egg_black');
  E.enterForm(s1, 'dmgz_godzilla_1994', false);
  const dFrag = E.triggerDeath(s1, () => 0.14);
  ok(dFrag.pendingFragment && !dFrag.pendingTraited, 'roll 0.14 (<0.15) leaves G-Cell Fragment');

  // Preserve Quest Area 7 & Album across Fragment reincarnation
  s1.dmgz.area7Cleared = true;
  s1.dmgz.questCleared.area7 = true;
  E.hatchNext(s1);
  eq(s1.mon, 'dmgz_frag', 'hatchNext uses dmgz_frag sprite when pendingFragment was set');
  ok(s1.dmgz.fromFragment, 'next gen marked fromFragment = true');
  eq(s1.dmgz.gCells, 0, 'new generation starts at 0 G-Cells');
  ok(s1.dmgz.area7Cleared && s1.dmgz.album.dmgz_godzilla_1994, 'permanent Quest & Album progress preserved');

  // Power bonus from G-Cell Fragment (+25 at Stage VI, +50 with full strength)
  E.enterForm(s1, 'dmgz_godzilla_1994', false);
  s1.strength = 0;
  eq(E.effectivePower(s1), 170 + 25, 'Fragment reincarnation grants +25 Power bonus at Stage VI');
  s1.strength = 4;
  eq(E.effectivePower(s1), 170 + 25 + 25, 'Full strength + Fragment grants +50 Power bonus at Stage VI');

  // Burning Godzilla requires fromFragment = true
  s1.careMistakes = 0;
  s1.battles = 15;
  s1.last15 = new Array(15).fill(true);
  eq(E.evaluateEvolution(s1, () => 0.1), 'dmgz_burning_godzilla', 'Fragment Godzilla (1994) evolves to Burning Godzilla');

  // Non-fragment Godzilla (1994) CANNOT evolve to Burning Godzilla
  const sNoFrag = E.defaultState('dmgz_egg_black');
  E.enterForm(sNoFrag, 'dmgz_godzilla_1994', false);
  sNoFrag.dmgz.fromFragment = false;
  sNoFrag.careMistakes = 0;
  sNoFrag.battles = 15;
  sNoFrag.last15 = new Array(15).fill(true);
  eq(E.evaluateEvolution(sNoFrag, () => 0.1), null, 'Non-fragment Godzilla (1994) cannot evolve to Burning Godzilla');

  // Roll between 0.15 and 0.30 gives Traited Egg (not Fragment); >=0.30 gives normal egg
  const s2 = E.defaultState('dmgz_egg_black');
  E.enterForm(s2, 'dmgz_wargreymon_g', false);
  const dTrait = E.triggerDeath(s2, () => 0.22);
  ok(!dTrait.pendingFragment && dTrait.pendingTraited, 'roll 0.22 gives Traited Egg');
  const s3 = E.defaultState('dmgz_egg_black');
  E.enterForm(s3, 'dmgz_wargreymon_g', false);
  const dNorm = E.triggerDeath(s3, () => 0.50);
  ok(!dNorm.pendingFragment && !dNorm.pendingTraited, 'roll 0.50 gives normal egg');
}

console.log('4) Complete 34-character evolution tree reachability verification');
{
  // Explore all reachable species from dmgz_botamon across combinations of (fromFragment, area7, CM, G-Cells, battles/WR, rng)
  const reachable = new Set(['dmgz_botamon']);
  const queue = ['dmgz_botamon'];
  const gSamples = [0, 40, 80, 112, 160, 232, 300, 352, 472];
  const cmSamples = [0, 2, 3, 5];

  while (queue.length) {
    const cur = queue.shift();
    for (const frag of [false, true]) {
      for (const area7 of [false, true]) {
        for (const cm of cmSamples) {
          for (const g of gSamples) {
            for (const r of [0.1, 0.9]) {
              const s = E.defaultState('dmgz_egg_black');
              E.enterForm(s, cur, false);
              s.dmgz.fromFragment = frag;
              s.dmgz.area7Cleared = area7;
              s.careMistakes = cm;
              E.addGCells(s, g);
              s.battles = 15;
              s.last15 = new Array(15).fill(true);
              const nxt = E.evaluateEvolution(s, () => r);
              if (nxt && !reachable.has(nxt)) {
                reachable.add(nxt);
                queue.push(nxt);
              }
            }
          }
        }
      }
    }
  }
  const missing = D.MONSTER_LIST.map((m) => m.id).filter((id) => !reachable.has(id));
  eq(missing, [], 'all 34 Godzilla 70th Edition characters are reachable via valid evolution paths');
  eq(reachable.size, 34, 'reachable count is exactly 34');
}

console.log('5) Lifetime Win Ratio (wins / (wins + losses), not 1997 last-15 window)');
{
  const st = E.defaultState('dmgz_egg_black');
  E.enterForm(st, 'dmgz_godzilla_1994', false);
  eq(E.winRatio(st), 0, '0 battles -> 0% winRatio');

  // 15 losses followed by 15 wins -> last15 is 100%, but lifetime record is 15/30 = 50%
  st.wins = 15;
  st.losses = 15;
  st.last15 = new Array(15).fill(true);
  eq(E.winRatio(st), 50, 'winRatio prioritizes lifetime wins/(wins+losses) = 50% over all-true last15');

  // 10 wins, 10 losses with all-true last15 -> 50%
  st.wins = 10;
  st.losses = 10;
  eq(E.winRatio(st), 50, '10 wins + 10 losses with all-true last15 returns 50% (not 100%)');

  // Evolution preserves lifetime wins/losses and winRatio
  E.enterForm(st, 'dmgz_burning_godzilla', false);
  eq([st.wins, st.losses, E.winRatio(st)], [10, 10, 50], 'evolution preserves lifetime wins, losses, and winRatio');

  // Evolution probability check uses lifetime winRatio (50% -> 0.25 chance, fails at rng=0.30 even if last15 is 100%)
  const stEvo = E.defaultState('dmgz_egg_black');
  E.enterForm(stEvo, 'dmgz_godzilla_1994', false);
  stEvo.dmgz.fromFragment = true;
  stEvo.careMistakes = 0;
  stEvo.battles = 15;
  stEvo.wins = 10;
  stEvo.losses = 10;
  stEvo.last15 = new Array(15).fill(true);
  eq(E.evaluateEvolution(stEvo, () => 0.30), null, 'evolution chance uses lifetime 50% (0.25) rather than last15 100%');
  eq(E.evaluateEvolution(stEvo, () => 0.20), 'dmgz_burning_godzilla', 'evolution succeeds within lifetime 50% (0.25) chance');

  // Legacy fallback: when wins === 0 && losses === 0, non-empty last15 is still supported
  const stLegacy = E.defaultState('dmgz_egg_black');
  stLegacy.wins = 0;
  stLegacy.losses = 0;
  stLegacy.last15 = [true, true, true, false];
  eq(E.winRatio(stLegacy), 75, 'legacy fallback computes last15 when wins and losses are both 0');
}

console.log('\nGodzilla Phase 2 test: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
