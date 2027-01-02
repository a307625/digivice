#!/usr/bin/env node
'use strict';
// v371: Digital Monster COLOR Godzilla 70th Edition —
//   1) All 15 newly added official 96x96 backgrounds (G-Cell BG 2 lv1-4 day/dusk/night,
//      Ocean Floor [default], WarGreymon: G-Erosion Mode [evolve unlock], Shobijin [70 link wins]),
//      sw.js precache inclusion, bgFileName / backdropFor mapping, and cycleActiveBg order
//   2) Age increments +1 every 24h (86400s) of active post-hatch gameTime (per nhoko),
//      independent of clock/midnight changes, continuous across evolution, paused in Cold Mode
//      and Backup Swap, reset on hatchNext, and backward-compatible with old saves.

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
require(path.join(ROOT, 'js/devices/dmc-godzilla/data.js'));
const Sp = require(path.join(ROOT, 'js/devices/dmc-godzilla/sprites.js'));
const E = require(path.join(ROOT, 'js/devices/dmc-godzilla/engine.js'));
const UI = require(path.join(ROOT, 'js/devices/dmc-godzilla/ui.js'));

function setClock(s, hour, min) {
  s.clockOffset = (((hour * 3600 + (min || 0) * 60) - (s.gameTime || 0)) % 86400 + 86400) % 86400;
}

// Advance active simulation seconds safely (keeping needs full so death doesn't interfere)
function advSecSafe(s, totalSec) {
  let rem = totalSec;
  while (rem > 0 && !s.dead) {
    const step = Math.min(1800, rem);
    if (s.stage !== 'egg') {
      s.hunger = 4;
      s.strength = 4;
      s.poop = 0;
      s.injured = false;
      s.lights = false;
      s.dmgz.emptySince = null;
      s.dmgz.injuredSince = null;
    }
    E.tick(s, s.lastReal + step * 1000, { rng: () => 0.99 });
    rem -= step;
  }
}

console.log('1) All 15 newly added official 96x96 Godzilla backgrounds exist on disk & are cached in sw.js');
{
  const bgDir = path.join(ROOT, 'assets/user-sprites/backgrounds');
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  const newFiles = [];
  for (let lv = 1; lv <= 4; lv++) {
    for (const tod of ['day', 'dusk', 'night']) {
      newFiles.push('dmgz_bg2_lv' + lv + '_' + tod + '.png');
    }
  }
  newFiles.push('dmgz_bg_ocean_floor.png', 'dmgz_bg_wargreymon_gerosion.png', 'dmgz_bg_shobijin.png');

  eq(newFiles.length, 15, 'checking all 15 newly added official background PNGs');
  for (const fn of newFiles) {
    const p = path.join(bgDir, fn);
    ok(fs.existsSync(p), fn + ' exists in assets/user-sprites/backgrounds/');
    const buf = fs.readFileSync(p);
    ok(buf.slice(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])), fn + ' is a valid PNG');
    eq([buf.readUInt32BE(16), buf.readUInt32BE(20)], [96, 96], fn + ' dimensions are 96x96');
  }
  ok(sw.includes("backgrounds/dmgz_bg2_lv' + gt + '_day.png"), 'sw.js precaches dmgz_bg2_lv{1..4}_day.png');
  ok(sw.includes("backgrounds/dmgz_bg2_lv' + gt + '_dusk.png"), 'sw.js precaches dmgz_bg2_lv{1..4}_dusk.png');
  ok(sw.includes("backgrounds/dmgz_bg2_lv' + gt + '_night.png"), 'sw.js precaches dmgz_bg2_lv{1..4}_night.png');
  ok(sw.includes("backgrounds/dmgz_bg_ocean_floor.png"), 'sw.js precaches dmgz_bg_ocean_floor.png');
  ok(sw.includes("backgrounds/dmgz_bg_wargreymon_gerosion.png"), 'sw.js precaches dmgz_bg_wargreymon_gerosion.png');
  ok(sw.includes("backgrounds/dmgz_bg_shobijin.png"), 'sw.js precaches dmgz_bg_shobijin.png');
}

console.log('2) bgFileName, backdropFor (G-Cell BG 2 tiers x TOD + static BGs), unlocks & cycleActiveBg');
{
  // Static BG filenames ignore time-of-day
  for (const key of ['dmgz_bg_ocean_floor', 'dmgz_bg_logo', 'dmgz_bg_70th', 'dmgz_bg_wargreymon_gerosion', 'dmgz_bg_shobijin']) {
    eq(Sp.bgFileName(key, 'day'), key + '.png', key + ' day -> static .png');
    eq(Sp.bgFileName(key, 'night'), key + '.png', key + ' night -> static .png');
  }
  // Dynamic G-Cell BG 2 filenames follow tier & TOD
  eq(Sp.bgFileName('dmgz_bg2_lv1', 'day'), 'dmgz_bg2_lv1_day.png', 'bg2 lv1 day');
  eq(Sp.bgFileName('dmgz_bg2_lv3', 'dusk'), 'dmgz_bg2_lv3_dusk.png', 'bg2 lv3 dusk');
  eq(Sp.bgFileName('dmgz_bg2_lv4', 'night'), 'dmgz_bg2_lv4_night.png', 'bg2 lv4 night');

  // Default state: Ocean Floor is unlocked by default alongside gcell!
  const st = E.defaultState('dmgz_egg_black', { now: 1700000000000 });
  eq(st.dmgz.activeBg, 'gcell', 'default activeBg is gcell');
  eq(E.cycleActiveBg(st), 'dmgz_bg_ocean_floor', 'Ocean Floor is unlocked by default');
  eq(E.cycleActiveBg(st), 'gcell', 'wraps back to gcell when nothing else unlocked');

  // Ocean Floor backdropFor returns static key regardless of time of day
  st.dmgz.activeBg = 'dmgz_bg_ocean_floor';
  setClock(st, 22, 0);
  eq(UI.backdropFor(st).key, 'dmgz_bg_ocean_floor', 'Ocean Floor backdropFor key is dmgz_bg_ocean_floor');

  // Area 4 unlocks gcell_bg2, which switches dynamically by G-Cell Tier 1..4 & TOD
  E.completeQuestArea(st, 'area4');
  ok(st.dmgz.unlockedBgs.gcell_bg2, 'Area 4 unlocks gcell_bg2');
  st.dmgz.activeBg = 'gcell_bg2';
  setClock(st, 10, 0); // day
  st.dmgz.gCells = 0;
  eq(UI.backdropFor(st).key, 'dmgz_bg2_lv1_day', 'gcell_bg2 Tier 1 day -> dmgz_bg2_lv1_day');
  E.addGCells(st, 120); // Tier 2
  eq(UI.backdropFor(st).key, 'dmgz_bg2_lv2_day', 'gcell_bg2 Tier 2 day -> dmgz_bg2_lv2_day');
  setClock(st, 17, 0); // dusk
  E.addGCells(st, 120); // 240 -> Tier 3
  eq(UI.backdropFor(st).key, 'dmgz_bg2_lv3_dusk', 'gcell_bg2 Tier 3 dusk -> dmgz_bg2_lv3_dusk');
  setClock(st, 21, 0); // night
  E.addGCells(st, 160); // 400 -> Tier 4
  eq(UI.backdropFor(st).key, 'dmgz_bg2_lv4_night', 'gcell_bg2 Tier 4 night -> dmgz_bg2_lv4_night');

  // Evolving into WarGreymon: G-Erosion Mode unlocks dmgz_bg_wargreymon_gerosion
  ok(!st.dmgz.unlockedBgs.dmgz_bg_wargreymon_gerosion, 'WarGreymon G-Erosion BG locked before evolving into it');
  E.enterForm(st, 'dmgz_wargreymon_g', false);
  ok(st.dmgz.unlockedBgs.dmgz_bg_wargreymon_gerosion, 'entering dmgz_wargreymon_g unlocks dmgz_bg_wargreymon_gerosion');
  st.dmgz.activeBg = 'dmgz_bg_wargreymon_gerosion';
  eq(UI.backdropFor(st).key, 'dmgz_bg_wargreymon_gerosion', 'WarGreymon G-Erosion backdropFor key matches PNG');

  // Old save backfill: album already has dmgz_wargreymon_g -> migrateState unlocks dmgz_bg_wargreymon_gerosion
  const oldWgm = E.defaultState('dmgz_egg_black', { now: 1700000000000 });
  oldWgm.dmgz.album.dmgz_wargreymon_g = true;
  delete oldWgm.dmgz.unlockedBgs.dmgz_bg_wargreymon_gerosion;
  E.migrateState(oldWgm);
  ok(oldWgm.dmgz.unlockedBgs.dmgz_bg_wargreymon_gerosion, 'migrateState backfills WarGreymon G-Erosion BG from album');

  // Shobijin unlocked at 70 link wins is included in cycleActiveBg & backdropFor
  st.dmgz.unlockedBgs.dmgz_bg_shobijin = true;
  st.dmgz.activeBg = 'dmgz_bg_shobijin';
  eq(UI.backdropFor(st).key, 'dmgz_bg_shobijin', 'Shobijin backdropFor key matches PNG');

  // Full cycleActiveBg includes gcell, gcell_bg2, ocean_floor, wargreymon_gerosion, shobijin
  st.dmgz.activeBg = 'gcell';
  const cycle = [st.dmgz.activeBg];
  for (let i = 0; i < 5; i++) cycle.push(E.cycleActiveBg(st));
  eq(cycle, [
    'gcell',
    'gcell_bg2',
    'dmgz_bg_ocean_floor',
    'dmgz_bg_wargreymon_gerosion',
    'dmgz_bg_shobijin',
    'gcell'
  ], 'cycleActiveBg visits all unlocked Godzilla backgrounds in official order');
}

console.log('3) Age increments +1 every 24h (86400s) post-hatch, independent of midnight/clock changes');
{
  const t0 = 1700000000000;
  const st = E.defaultState('dmgz_egg_black', { now: t0 });
  setClock(st, 23, 50); // 23:50 — midnight is only 10 minutes away!

  // 3a) Egg stage (8s) does not accumulate age
  E.tick(st, t0 + 8 * 1000, { rng: () => 0.99 });
  eq([st.mon, st.age, st.dmgz.ageAccum], ['dmgz_botamon', 0, 0],
    'hatching after 8s starts Botamon at age=0, ageAccum=0');

  // 3b) Crossing midnight (23:50 -> 00:10, 20 min elapsed) MUST NOT increment age!
  // (Also evolves Botamon -> Koromon at 10m; evolution MUST NOT reset ageAccum!)
  advSecSafe(st, 20 * 60);
  eq([st.mon, st.age, st.dmgz.ageAccum], ['dmgz_koromon', 0, 20 * 60],
    'crossing midnight after 20m keeps age=0 and preserves ageAccum across Botamon -> Koromon evolution');

  // 3c) Changing clock via SET (jumping clockOffset forward/backward by 24h) MUST NOT affect age!
  st.clockOffset = (st.clockOffset + 12 * 3600) % 86400;
  advSecSafe(st, 60);
  eq([st.age, st.dmgz.ageAccum], [0, 21 * 60], 'clock adjustment does not alter age or ageAccum');

  // 3d) Advance to 23h59m total post-hatch (also passes Koromon -> Stage III evolution at 12h10m!)
  advSecSafe(st, 24 * 3600 - 22 * 60); // total post-hatch = 23h59m = 86340s
  eq([st.stage, st.age, st.dmgz.ageAccum], ['III', 0, 86340],
    'at 23h59m post-hatch (after Stage I -> II -> III evolutions), age is still 0');

  // 3e) Next 60s hits exact 24h00m post-hatch -> age becomes 1!
  advSecSafe(st, 60);
  eq([st.age, st.dmgz.ageAccum], [1, 0], 'exact 24h00m post-hatch increments age 0 -> 1');

  // 3f) Cold Mode pauses age accumulation completely (48h frozen adds 0 age)
  E.setColdMode(st, true);
  E.tick(st, st.lastReal + 48 * 3600 * 1000, { rng: () => 0.99 });
  eq([st.age, st.dmgz.ageAccum], [1, 0], 'Cold Mode completely pauses age accumulation');
  E.setColdMode(st, false);

  // 3g) Next 24h active post-unfreeze -> age becomes 2 (even crossing Stage III -> IV evolution)
  advSecSafe(st, 24 * 3600);
  eq([st.stage, st.age, st.dmgz.ageAccum], ['IV', 2, 0],
    '24h active time after unfreeze increments age 1 -> 2 across Stage III -> IV evolution');

  // 3h) Backup swap pauses stored monster age & ageAccum and restores them intact
  advSecSafe(st, 12 * 3600); // half a day (43200s) toward age 3
  eq([st.age, st.dmgz.ageAccum], [2, 43200], 'half-day progress accumulated before backup swap');
  E.swapBackup(st); // puts Stage IV into backup, starts fresh egg
  eq([st.stage, st.age, st.dmgz.ageAccum], ['egg', 0, 0], 'fresh backup slot egg starts at age=0, ageAccum=0');
  E.tick(st, st.lastReal + 8 * 1000, { rng: () => 0.99 }); // hatch slot 2
  advSecSafe(st, 24 * 3600); // slot 2 reaches age 1
  eq(st.age, 1, 'second monster reaches age 1 independently');
  E.swapBackup(st); // restore Stage IV from backup
  eq([st.age, st.dmgz.ageAccum], [2, 43200], 'restored backup monster retains exact paused age=2 & ageAccum=43200');
  advSecSafe(st, 12 * 3600); // remaining 12h completes age 3!
  eq([st.age, st.dmgz.ageAccum], [3, 0], 'remaining 12h completes age 2 -> 3 after backup restore');

  // 3i) New generation via hatchNext resets age & ageAccum to 0
  E.triggerDeath(st, () => 0.99);
  E.hatchNext(st);
  eq([st.stage, st.age, st.dmgz.ageAccum], ['egg', 0, 0], 'hatchNext resets age and ageAccum to 0');

  // 3j) Backward compatibility with old save lacking ageAccum (no drop, no sudden spike!)
  const oldSave = E.defaultState('dmgz_egg_black', { now: t0 });
  E.enterForm(oldSave, 'dmgz_godzilla_1954', false);
  oldSave.age = 4;
  oldSave.gameTime = 600000; // ~6.9 days old in old save
  oldSave.evoDueAt = Infinity;
  delete oldSave.dmgz.ageAccum;
  E.migrateState(oldSave);
  eq([oldSave.age, oldSave.dmgz.ageAccum], [4, 0],
    'old save without ageAccum migrates cleanly without dropping or spiking age');
  advSecSafe(oldSave, 24 * 3600 - 60);
  eq(oldSave.age, 4, 'old save age stays 4 until 24h more active play elapses');
  advSecSafe(oldSave, 60);
  eq(oldSave.age, 5, 'old save increments smoothly 4 -> 5 after 24h active play');
}

console.log('\nGodzilla v371 backgrounds & 24h age test: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
